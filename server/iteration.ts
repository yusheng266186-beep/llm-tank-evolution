import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { template } from '../src/sandbox/prompt'
import { runAdapter } from './adapters'
import { unifiedDiff } from './diff'
import { roundEnvironment } from './telemetry'
import { validateBotCode } from './workerPool'
import type { AdapterResult, Competitor, LeagueConfig, StreamOptions } from './types'

export function extractResponse(text: string) {
  const fence = /^[ \t]*```[ \t]*([^\r\n]*)\r?\n([\s\S]*?)^[ \t]*```[ \t]*\r?$/gm
  const blocks = [...text.matchAll(fence)]
  const block = blocks.filter(b => /^(javascript|js)$/i.test(b[1].trim())).at(-1)
    ?? blocks.filter(b => !b[1].trim()).at(-1)
  const prose = text.replace(fence, '').trim()
  const sections = prose.split(/^##[ \t]+/m)
  const section = (title: RegExp) => sections.find(s => title.test(s))?.split('\n').slice(1).join('\n').trim()
  const reflection = section(/^复盘与(思考|策略)/) || (blocks.length ? prose : '')
  const speech = section(/^赛后发言/)
  const notes = section(/^战术笔记/)
  // 纯代码也交给同一个 Worker 试编译，未闭合的围栏不作为代码。
  const code = block ? block[2] : !text.includes('```') && !/^##/m.test(text) ? text : ''
  return { reflection, notes, ...(speech && { speech }), code: code.trim() ? code.replace(/\r\n/g, '\n').trimEnd() + '\n' : '' }
}

async function invoke(competitor: Competitor, prompt: string, timeoutMs: number, stream: StreamOptions): Promise<AdapterResult> {
  const workspaceDir = mkdtempSync(join(realpathSync(tmpdir()), 'tank-' + competitor.id + '-'))
  const promptFile = join(workspaceDir, 'prompt.md')
  try {
    writeFileSync(promptFile, prompt, { mode: 0o400 })
    chmodSync(workspaceDir, 0o500)
    return await runAdapter({ competitor, prompt, promptFile, workspaceDir, timeoutMs, ...stream })
  } catch (err) {
    stream.signal?.throwIfAborted()
    const error = String(err)
    stream.onStream?.({ kind: 'error', text: error })
    return { commandLine: competitor.adapter, exitCode: -1, durationMs: 0, error,
      responseText: '', thinkingText: '', rawStream: JSON.stringify({ type: 'error', error }) + '\n' }
  } finally {
    chmodSync(workspaceDir, 0o700)
    rmSync(workspaceDir, { recursive: true, force: true })
  }
}

export async function iterate(config: LeagueConfig, competitor: Competitor, dir: string, round: number,
  prompt: string, current: string, previousNotes: string, stream: StreamOptions = {}) {
  stream.signal?.throwIfAborted()
  mkdirSync(dir, { recursive: true })
  const write = (name: string, value: string) => writeFileSync(join(dir, name), value)
  const existing = !round && !!current.trim()
  write('prompt.md', existing ? '第 0 轮沿用已有脚本，未调用模型。\n' : prompt)
  if (round) write('played.js', current)
  const result: AdapterResult = existing ? {
    commandLine: '本地导入', exitCode: 0, durationMs: 0, thinkingText: '',
    rawStream: JSON.stringify({ type: 'import', code: current }) + '\n', responseText: current,
  } : await invoke(competitor, prompt, config.timeoutMs, stream)
  const { responseText, thinkingText, rawStream, ...meta } = result
  const extracted = extractResponse(responseText)
  const speech = existing ? '' : extracted.speech ?? ''
  if (speech && competitor.adapter !== 'mock') stream.onStream?.({ kind: 'speech', text: speech })
  const environment = roundEnvironment(config, round + 1)
  const candidate = existing ? current : extracted.code
  const validation = candidate ? await validateBotCode(candidate, environment.rules, environment) : '回复中没有完整的 JavaScript 控制器'
  stream.signal?.throwIfAborted()
  const error = meta.error ?? (meta.exitCode ? 'CLI 退出码 ' + meta.exitCode : validation)
  const fallback = error !== undefined
  const before = round ? current : ''
  const code = fallback ? before || template : candidate
  const notes = !existing && !fallback && extracted.notes ? extracted.notes : previousNotes
  const changed = code !== before
  const response = thinkingText ? `## 模型公开的思考摘要\n\n${thinkingText}\n\n## 完整回复\n\n${responseText}` : responseText
  const reflection = existing ? '第 0 轮导入已有脚本。' : extracted.reflection || thinkingText
  write('raw-stream.jsonl', rawStream || JSON.stringify({ type: 'empty', error }) + '\n')
  write('response.md', response || `未收到文本回复。${error}\n`)
  write('reflection.md', (reflection || error || '仅返回了代码，未附复盘。') + '\n')
  write('bot.js', code)
  if (notes) write('notes.md', notes)
  write('diff.patch', unifiedDiff(before, code))
  write('meta.json', JSON.stringify({
    botId: competitor.id, adapter: competitor.adapter, model: competitor.model, round, outputVersion: round + 1,
    source: existing ? 'import' : 'adapter', ...meta, speech, compiled: !validation, validation, changed, fallback, error,
  }, null, 2) + '\n')
  return { code, notes, speech, iteration: { botId: competitor.id, changed, fallback, error } }
}
