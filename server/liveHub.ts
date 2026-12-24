import type { ServerResponse } from 'node:http'
import { roundTo } from './telemetry'
import type { Bot, GameMode, RuleChange } from '../src/engine/types'
import { applyLiveChunk, emptyStream, outputFields } from '../src/botStream'
import type { ApprovalGate, BattleChatter, GroupChatMessage, LiveBotStream, LiveStreamChunk, LoungeMessage, MatchSummary, RoundEnvironment, RoundSummary, SquadRoster, ThinkingInfo } from './types'

export type Compilation = RoundSummary['iterations'][number] & { round: number; matches: number; folder: string }
type Notice = { round: number } & (
  | { type: 'environment'; delta: RuleChange[]; mutation?: string }
  | { type: 'match'; matchIndex: number; winners: string[]; survivors: number; map: string }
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
  groupChat: GroupChatMessage[]
  squadRoster?: SquadRoster
  eliminatedBotIds?: string[]
  fromCli?: boolean
  running: boolean
  awaiting?: ApprovalGate | null
  status: 'idle' | 'waiting_approval' | 'running' | 'stopping' | 'stopped' | 'finished' | 'failed'
  seasonId: string | null
  mode: GameMode
  phase: RoundSummary['phase'] | 'idle'
  round: number
  rounds: number
  matchIndex: number
  matches: number
  environment?: RoundEnvironment
  activeBotId: string | null
  activeBotIds: string[]
  streams: Record<string, LiveBotStream>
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
    matchIndex: 0, matches: 0, activeBotId: null, activeBotIds: [], streams: {}, thinking: '', text: '', speech: '', competitors: [], mock: false,
    messages: [], groupChat: [], standings: [], replays: [] }
}

function clearActiveBots(state: LiveState) {
  for (const stream of Object.values(state.streams)) stream.active = false
  state.activeBotIds = []
  state.activeBotId = null
}

const packet = (event: string, data: unknown) => 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'

export class LiveHub {
  state = initial()
  revision = 0
  private clients = new Set<ServerResponse>()
  private controller?: AbortController
  private rawPoints = new Map<string, number>()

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
    state.groupChat ??= []
    const previous = this.state.seasonId === state.seasonId ? this.state.groupChat : []
    for (const msg of state.groupChat) {
      if (!previous.some(old => old.id === msg.id)) this.emit('group_chat', { msg, roster: state.squadRoster })
    }
    if (!state.running && state.streams) clearActiveBots(state)
    this.state = state
    this.emit('state', state)
  }

  update(patch: Partial<LiveState>) {
    Object.assign(this.state, patch)
    this.emit('state', this.state)
  }

  async start(seasonId: string, mode: GameMode, rounds: number, matches: number,
    work: (signal: AbortSignal) => Promise<void>, external?: AbortSignal) {
    if (this.state.running) throw new Error('已有赛季运行中')
    this.controller = new AbortController()
    const signal = external ? AbortSignal.any([external, this.controller.signal]) : this.controller.signal
    this.state = initial()
    this.rawPoints.clear()
    this.update({ running: true, status: 'running', seasonId, mode, rounds, matches })
    let status: LiveState['status'] = 'finished'
    try {
      await work(signal)
      if (this.state.awaiting) status = 'waiting_approval'
    } catch (error) {
      if (!signal.aborted) {
        status = 'failed'
        this.state.error = String(error)
        throw error
      }
    } finally {
      clearActiveBots(this.state)
      this.update({ status: signal.aborted ? 'stopped' : status, running: false })
      this.controller = undefined
      this.onSettled?.()
    }
  }

  stop() {
    if (!this.controller) return
    this.update({ status: 'stopping' })
    this.controller.abort()
  }

  resetStreams() {
    this.update({ activeBotId: null, activeBotIds: [], speakerId: undefined, streams: {},
      ...outputFields(emptyStream('', this.state.round)), compilation: undefined })
  }

  startBot(botId: string) {
    const { round, streams, activeBotIds } = this.state
    const stream = { ...emptyStream(botId, round), active: true }
    this.update({ streams: { ...streams, [botId]: stream }, activeBotIds: [...activeBotIds.filter(id => id !== botId), botId],
      activeBotId: botId, speakerId: botId, ...outputFields(stream) })
  }

  stream(chunk: LiveStreamChunk, botId = this.state.activeBotId) {
    const next = applyLiveChunk(this.state, chunk, botId)
    if (next === this.state) return
    // CLI 最终校准常与已推送的长文本完全相同，此时只补发来源和用量。
    const previous = botId ? this.state.streams[botId] : this.state
    const { kind } = chunk
    if (chunk.replace && (kind === 'text' || kind === 'thinking' || kind === 'speech') && previous[kind] === chunk.text) {
      chunk = { kind: 'status', text: '' }
    }
    this.state = next
    const { thinkingSource, thinkingTokens } = botId ? next.streams[botId] : next
    this.emit('stream', { ...chunk, thinkingSource, thinkingTokens, round: next.round, botId })
  }

  finishBot(botId: string, compilation: Compilation) {
    const { streams } = this.state
    const activeBotIds = this.state.activeBotIds.filter(id => id !== botId)
    const activeBotId = activeBotIds.at(-1) ?? null
    // 断点恢复的车手没有本轮实时流，仍发布编译记录。
    if (Object.hasOwn(streams, botId)) streams[botId].active = false
    this.update({ compilation, activeBotIds, activeBotId,
      ...(activeBotId && { speakerId: activeBotId, ...outputFields(streams[activeBotId]) }) })
  }

  groupChat(msg: GroupChatMessage, roster?: SquadRoster) {
    if (this.state.groupChat.at(-1)?.targetRound !== msg.targetRound) this.state.groupChat = []
    this.state.groupChat.push(msg)
    if (roster) this.state.squadRoster = roster
    this.emit('group_chat', { msg, roster })
  }

  message(message: LoungeMessage | BattleChatter | Notice, restoreRound?: number) {
    const entry = { ...message, round: restoreRound ?? this.state.round }
    this.state.messages.push(entry)
    if (this.state.messages.length > 200) this.state.messages.shift()
    if (restoreRound !== undefined) return
    this.emit('type' in message ? 'notice' : 'tick' in message ? 'chatter' : 'lounge', entry)
  }

  result(match: MatchSummary, restore = false, meta?: Partial<Pick<RoundSummary, 'round' | 'folder' | 'mode' | 'totalMatches' | 'pointScale'>>) {
    const { standings, replays, seasonId } = this.state
    const round = meta?.round ?? this.state.round
    const folder = meta?.folder ?? (this.state.phase === 'verification' ? 'verification' : 'rounds/round-' + String(round).padStart(2, '0'))
    // 恢复断点和实时推送共用一个局次标识，重复推送不能再次累加积分。
    if (replays.some(r => r.folder === folder && r.matchIndex === match.matchIndex)) return
    const winnerBotIds = match.winnerBotIds ?? (match.winnerBotId ? [match.winnerBotId] : [])
    const replay = seasonId ? {
      seasonId, round, folder, mode: meta?.mode ?? this.state.mode, totalMatches: meta?.totalMatches ?? this.state.matches,
      matchIndex: match.matchIndex, mapIndex: match.mapIndex, mapName: match.mapName, durationTicks: match.durationTicks,
      winnerBotIds, standings: match.standings,
    } : undefined
    if (replay) replays.push(replay)
    const scale = meta?.pointScale ?? 1
    for (const row of match.standings) {
      let total = standings.find(t => t.botId === row.botId)
      if (!total) {
        total = { botId: row.botId, matches: 0, points: 0, wins: 0, kills: 0 }
        standings.push(total)
      }
      total.matches++
      // 按本轮累计原始分折算，和归档一样只在轮次合计时取整。
      const key = folder + '/' + row.botId
      const prior = this.rawPoints.get(key) ?? 0
      const raw = prior + row.points
      this.rawPoints.set(key, raw)
      const delta = roundTo(raw * scale, 4) - roundTo(prior * scale, 4)
      total.points = roundTo(total.points + delta, 4)
      total.kills += row.kills
      total.wins += Number(winnerBotIds.includes(row.botId))
    }
    standings.sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)
    this.message({ type: 'match', round, map: match.mapName, survivors: match.standings.filter(t => t.hp > 0).length,
      matchIndex: match.matchIndex, winners: winnerBotIds }, restore ? round : undefined)
    if (restore) return
    this.emit('match', { round, match, standings, replay })
  }
}

export const liveHub = new LiveHub()
