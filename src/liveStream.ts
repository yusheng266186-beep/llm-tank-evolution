import { useEffect, useState } from 'react'
import type { LiveReplayRef, LiveState } from '../server/liveHub'
import type { LiveStreamChunk } from '../server/types'
import { leagueRequest } from './league'

export type LiveFeed = {
  live?: LiveState
  error: string
  hint: string
}

export const liveStatuses: Record<LiveState['status'], string> = {
  idle: '等待开赛',
  stopping: '正在停止',
  stopped: '已停止',
  finished: '赛季已归档',
  failed: '赛季异常',
  running: '进行中',
}

export function livePhaseLabel(s: LiveState) {
  if (!s.running || s.status === 'stopping') return liveStatuses[s.status]
  if (s.phase === 'seed') return '第 0 轮 · 起跑设计'
  const match = '第 ' + s.matchIndex + ' / ' + s.matches + ' 局'
  if (s.phase === 'verification') return s.matchIndex ? '终局验证 · ' + match : '终局验证 · 正在准备战场'
  if (s.activeBotId || s.compilation?.round === s.round) return '第 ' + s.round + ' 轮 · 赛后复盘进化'
  return s.matchIndex ? '第 ' + s.round + ' 轮实战 · ' + match : '正在准备战场'
}

// 全站共享唯一一条 SSE 实时通道：服务端在重连时推送完整快照，后续仅增量更新。
export function useLiveStream(): LiveFeed {
  const [live, setLive] = useState<LiveState>()
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')

  useEffect(() => {
    if (location.protocol === 'file:') {
      setError('离线单文件仅提供自由沙盒。')
      return
    }
    let source: EventSource | undefined
    let retry = 0
    const controller = new AbortController()

    function normalize(state: LiveState): LiveState {
      return { ...state, replays: Array.isArray(state.replays) ? state.replays : [] }
    }

    function connect() {
      const channel = source = new EventSource('/api/league/live/stream')
      const active = () => !controller.signal.aborted && channel === source
      function receive(e: MessageEvent) {
        if (!active()) return
        const state = normalize(JSON.parse(e.data) as LiveState)
        setLive(state)
        setError('')
        setHint('')
      }
      channel.addEventListener('snapshot', receive)
      channel.addEventListener('state', receive)
      channel.addEventListener('stream', e => {
        if (!active()) return
        const chunk: LiveStreamChunk & { botId: string; round: number } = JSON.parse((e as MessageEvent).data)
        const { kind, text } = chunk
        if (kind === 'status' || kind === 'error' || kind === 'tool') {
          if (text) setHint(text)
        }
        setLive(s => s && s.activeBotId === chunk.botId && s.round === chunk.round
          ? {
            ...s,
            thinkingSource: chunk.thinkingSource,
            thinkingTokens: chunk.thinkingTokens,
            ...((kind === 'thinking' || kind === 'text' || kind === 'speech') && {
              [kind]: chunk.replace ? text : s[kind] + text,
            }),
          }
          : s)
      })
      for (const event of ['chatter', 'lounge', 'notice']) {
        channel.addEventListener(event, e => {
          if (!active()) return
          const entry: LiveState['messages'][number] = JSON.parse((e as MessageEvent).data)
          setLive(s => s && { ...s, messages: [...s.messages.slice(-199), entry] })
        })
      }
      channel.addEventListener('match', e => {
        if (!active()) return
        const { replay, standings }: { standings: LiveState['standings']; replay?: LiveReplayRef } = JSON.parse(e.data)
        setLive(s => {
          if (!s || (replay && replay.seasonId !== s.seasonId)) return s
          const append = replay && !s.replays.some(r => r.folder === replay.folder && r.matchIndex === replay.matchIndex)
          return { ...s, standings, replays: append ? [...s.replays, replay] : s.replays }
        })
      })
      channel.onerror = () => {
        if (!active()) return
        setError('直播信号中断，正在自动重连…')
        if (channel.readyState === EventSource.CLOSED) {
          clearTimeout(retry)
          retry = window.setTimeout(connect, 3000)
        }
      }
    }

    function probe() {
      leagueRequest<LiveState>('/live/state', { signal: controller.signal }).then(state => {
        if (controller.signal.aborted) return
        setLive(normalize(state))
        connect()
      }, err => {
        if (controller.signal.aborted) return
        setError(String(err.message ?? err))
        retry = window.setTimeout(probe, 5000)
      })
    }

    probe()
    return () => {
      controller.abort()
      source?.close()
      clearTimeout(retry)
    }
  }, [])

  return { live, error, hint }
}
