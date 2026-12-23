import { dirname, join } from 'node:path'
import { acquireLock, seasons, selectConfig } from './config'
import { invoke } from './iteration'
import type { DoctorResult } from './types'

interface DoctorOptions {
  agents?: string[]
  mock?: boolean
  signal?: AbortSignal
  onResult?: (result: DoctorResult) => void
}

export async function runDoctor(options: DoctorOptions, directory = seasons) {
  const { agents, mock = false, signal, onResult } = options
  if (typeof mock !== 'boolean') throw new RangeError('mock 必须为布尔值')
  const { competitors } = selectConfig({ season: 'doctor', rounds: 1, mode: 'ffa', schedule: [], agents, mock, evalOnly: false }, directory)
  const release = !mock ? acquireLock(join(dirname(directory), '.league-run.lock')) : undefined
  const results: DoctorResult[] = []
  try {
    for (const c of competitors) {
      signal?.throwIfAborted()
      const start = performance.now()
      const timeout = c.adapter === 'codex' ? 90000 : 45000
      const result = await invoke(c, '只回十字确认连接正常', timeout, competitors.length, { signal, handshake: true })
      const snippet = Array.from(result.responseText.trim()).slice(0, 100).join('')
      const error = result.error || (result.exitCode ? 'CLI 退出码 ' + result.exitCode : !snippet ? '空响应' : undefined)
      const row: DoctorResult = { botId: c.id, name: c.name, adapter: c.adapter, model: c.model, ok: !error,
        durationMs: Math.round(performance.now() - start), thinkingSource: result.thinkingSource ?? 'none',
        thinkingTokens: result.thinkingTokens, snippet, error }
      results.push(row)
      onResult?.(row)
    }
    return results
  } finally {
    release?.()
  }
}
