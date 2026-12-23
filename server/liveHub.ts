import type { ServerResponse } from 'node:http'
import type { Bot, GameMode, RuleChange } from '../src/engine/types'
import type { BattleChatter, LiveStreamChunk, LoungeMessage, MatchSummary, RoundEnvironment, RoundSummary, ThinkingInfo } from './types'

export type Compilation = RoundSummary['iterations'][number] & { round: number; matches: number; folder: string }
type Notice = { round: number } & (
  | { type: 'environment'; delta: RuleChange[]; mutation?: string }
  | { type: 'match'; matchIndex: number; winners: string[]; map: string }
  | { type: 'compile'; result: Compilation }
)
type Standing = { botId: string; matches: number; wins: number; points: number; kills: number }
export interface LiveReplayRef {
  seasonId: string
  round: number
  folder: string
  matchIndex: number
  totalMatches: number
  mapIndex: number
  mapName: string
  mode: GameMode
  durationTicks: number
  winnerBotIds: string[]
  standings: MatchSummary['standings']
}
export interface LiveState extends ThinkingInfo {
  fromCli?: boolean
  running: boolean
  status: 'idle' | 'running' | 'stopping' | 'stopped' | 'finished' | 'failed'
  seasonId: string | null
  mode: GameMode
  phase: RoundSummary['phase'] | 'idle'
  round: number
  rounds: number
  matchIndex: number
  matches: number
  environment?: RoundEnvironment
  activeBotId: string | null
  speakerId?: string
  thinking: string
  text: string
  speech: string
  competitors: Pick<Bot, 'id' | 'color' | 'name'>[]
  mock: boolean
  compilation?: Compilation
  messages: (Notice | LoungeMessage | (BattleChatter & { round: number }))[]
  standings: Standing[]
  replays: LiveReplayRef[]
  error?: string
}

function initial(): LiveState {
  return { running: false, status: 'idle', seasonId: null, mode: 'ffa', phase: 'idle', round: 0, rounds: 0,
    matchIndex: 0, matches: 0, activeBotId: null, thinking: '', text: '', speech: '', competitors: [], mock: false,
    messages: [], standings: [], replays: [] }
}

const packet = (event: string, data: unknown) => 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'

export class LiveHub {
  state = initial()
  revision = 0
  private clients = new Set<ServerResponse>()
  private controller?: AbortController

  constructor(private readonly onSettled?: () => void) {}

  subscribe(res: ServerResponse) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    res.write(packet('snapshot', this.state))
    this.clients.add(res)
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000)
    res.once('close', () => {
      clearInterval(heartbeat)
      this.clients.delete(res)
    })
  }

  private emit(event: string, data: unknown) {
    this.revision++
    if (!this.clients.size) return
    const chunk = packet(event, data)
    for (const client of this.clients) {
      if (client.writableLength > 2 ** 20) client.destroy()
      else client.write(chunk)
    }
  }

  acceptSnapshot(state: LiveState) {
    this.state = state
    this.emit('state', state)
  }

  update(patch: Partial<LiveState>) {
    Object.assign(this.state, patch)
    this.emit('state', this.state)
  }

  async start(seasonId: string, mode: GameMode, rounds: number, matches: number,
    work: (signal: AbortSignal) => Promise<void>) {
    if (this.state.running) throw new Error('已有赛季运行中')
    this.controller = new AbortController()
    const { signal } = this.controller
    this.state = initial()
    this.update({ running: true, status: 'running', seasonId, mode, rounds, matches })
    try {
      await work(signal)
      this.update({ status: signal.aborted ? 'stopped' : 'finished', running: false, activeBotId: null })
    } catch (error) {
      if (signal.aborted) {
        this.update({ status: 'stopped', running: false, activeBotId: null })
      } else {
        this.update({ status: 'failed', error: String(error), running: false, activeBotId: null })
        throw error
      }
    } finally {
      this.controller = undefined
      this.onSettled?.()
    }
  }

  stop() {
    if (!this.controller) return
    this.update({ status: 'stopping' })
    this.controller.abort()
  }

  stream(chunk: LiveStreamChunk) {
    const { kind, text } = chunk
    if (chunk.thinkingTokens !== undefined) this.state.thinkingTokens = chunk.thinkingTokens
    if (chunk.thinkingSource) this.state.thinkingSource = chunk.thinkingSource
    if (kind === 'thinking' || kind === 'text' || kind === 'speech') {
      if (chunk.replace && text === this.state[kind]) chunk = { kind: 'status', text: '' }
      else this.state[kind] = chunk.replace ? text : this.state[kind] + text
    }
    if (kind === 'text' && this.state.thinkingSource === 'none' && /^##[ \t]+复盘与(思考|策略)/m.test(this.state.text)) {
      this.state.thinkingSource = 'explicit_reflection'
    }
    this.emit('stream', { ...chunk, thinkingSource: this.state.thinkingSource ?? 'none', thinkingTokens: this.state.thinkingTokens, round: this.state.round, botId: this.state.activeBotId })
  }

  message(message: LoungeMessage | BattleChatter | Notice, restoreRound?: number) {
    const entry = { ...message, round: restoreRound ?? this.state.round }
    this.state.messages.push(entry)
    if (this.state.messages.length > 200) this.state.messages.shift()
    if (restoreRound !== undefined) return
    this.emit('type' in message ? 'notice' : 'tick' in message ? 'chatter' : 'lounge', entry)
  }

  result(match: MatchSummary, restore = false, meta?: Partial<Pick<RoundSummary, 'round' | 'folder' | 'mode' | 'totalMatches'>>) {
    const { standings, replays, seasonId } = this.state
    const round = meta?.round ?? this.state.round
    const folder = meta?.folder ?? (this.state.phase === 'verification' ? 'verification' : 'rounds/round-' + String(round).padStart(2, '0'))
    // 恢复断点和实时推送共用一个局次标识，重复推送不能再次累加积分。
    if (replays.some(r => r.folder === folder && r.matchIndex === match.matchIndex)) return
    const replay = seasonId ? {
      seasonId, round, folder, mode: meta?.mode ?? this.state.mode, totalMatches: meta?.totalMatches ?? this.state.matches,
      matchIndex: match.matchIndex, mapIndex: match.mapIndex, mapName: match.mapName, durationTicks: match.durationTicks,
      winnerBotIds: match.winnerBotIds, standings: match.standings,
    } : undefined
    if (replay) replays.push(replay)
    for (const row of match.standings) {
      let total = standings.find(t => t.botId === row.botId)
      if (!total) {
        total = { botId: row.botId, matches: 0, points: 0, wins: 0, kills: 0 }
        standings.push(total)
      }
      total.matches++
      total.points += row.points
      total.kills += row.kills
      total.wins += Number(match.winnerBotIds.includes(row.botId))
    }
    standings.sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)
    if (restore) return
    this.message({ type: 'match', round: this.state.round, map: match.mapName,
      matchIndex: match.matchIndex, winners: match.winnerBotIds })
    this.emit('match', { round, match, standings, replay })
  }
}

export const liveHub = new LiveHub()
