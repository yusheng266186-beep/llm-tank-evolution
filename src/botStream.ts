import type { LiveState } from '../server/liveHub'
import type { LiveBotStream, LiveStreamChunk } from '../server/types'

// 旧档案可能把未闭合的代码围栏也存进了发言。
export function displaySpeech(text: string) {
  return text.split(/^[ \t]*```/m, 1)[0].trim() || '暂无发言'
}

export function initialLiveState(): LiveState {
  return { running: false, status: 'idle', seasonId: null, mode: 'ffa', phase: 'idle', round: 0, rounds: 0,
    matchIndex: 0, matches: 0, activeBotId: null, activeBotIds: [], streams: {}, thinking: '', text: '', speech: '', competitors: [], mock: false,
    messages: [], groupChat: [], standings: [], replays: [] }
}

export function emptyStream(botId: string, round: number): LiveBotStream {
  return { botId, round, active: false, thinking: '', text: '', speech: '', status: '', thinkingSource: 'none' }
}

export function outputFields({ thinking, text, speech, thinkingSource, thinkingTokens }: LiveBotStream | LiveState) {
  return { thinking, text, speech, thinkingSource, thinkingTokens }
}

// 服务端快照和浏览器增量共用合并规则。主焦点只在车手开始或结束时切换。
export function applyLiveChunk(state: LiveState, chunk: LiveStreamChunk, botId: string | null): LiveState {
  const { kind, text, thinkingSource, thinkingTokens } = chunk
  const current = botId ? state.streams[botId] : undefined
  if (botId && !current?.active) return state
  // 兼容未绑定车手、直接向 LiveHub 写入的单路输出。
  const stream = current ? { ...current } : { ...emptyStream('', state.round), ...outputFields(state) }
  if (thinkingTokens !== undefined) stream.thinkingTokens = thinkingTokens
  if (thinkingSource) stream.thinkingSource = thinkingSource
  if (kind === 'thinking' || kind === 'text' || kind === 'speech') {
    stream[kind] = chunk.replace ? text : stream[kind] + text
  } else if (text) stream.status = text
  if (kind === 'text' && stream.thinkingSource === 'none' && /^##[ \t]+复盘与(思考|策略)/m.test(stream.text)) {
    stream.thinkingSource = 'explicit_reflection'
  }
  return {
    ...state,
    streams: botId ? { ...state.streams, [botId]: stream } : state.streams,
    ...(botId === state.activeBotId && outputFields(stream)),
  }
}
