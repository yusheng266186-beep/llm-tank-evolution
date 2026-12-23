import { useEffect, useState } from 'react'
import type { RoundSummary } from '../server/types'

export function roundName(round: RoundSummary) {
  if (round.phase === 'verification') return '终局验证'
  if (round.phase === 'eval') return '独立评测'
  return `第 ${round.round} 轮`
}

export function versions(round: RoundSummary) {
  switch (round.phase) {
    case 'seed': return '起跑 v1'
    case 'evolution': return `v${round.playedVersion} → v${round.outputVersion}`
    case 'verification': return 'v' + round.playedVersion
    case 'eval': return '当前脚本'
  }
}

export function archivePath(seasonId: string, folder: string, file: string, params: Record<string, string> = {}) {
  return `/seasons/${encodeURIComponent(seasonId)}/${file}?` + new URLSearchParams({ folder, ...params })
}

export async function leagueRequest<T>(path: string, options?: RequestInit): Promise<T> {
  if (location.protocol === 'file:') throw new Error('离线单文件仅提供自由沙盒。')
  const res = await fetch('/api/league' + path, options)
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('当前站点未提供联赛接口。')
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  return body
}

// 快速切换轮次或选手时，旧请求不能覆盖新档案，也不能把上一版脚本误送入车库。
export function useArchive<T>(path: string): { data?: T; error?: string } {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    leagueRequest<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setState({ path, data }) },
      error => {
        if (!controller.signal.aborted) setState({ path, error: error.message })
      },
    )
    return () => controller.abort()
  }, [path])
  return state?.path === path ? state : {}
}
