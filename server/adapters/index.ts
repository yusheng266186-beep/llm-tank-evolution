import { spawn } from 'node:child_process'
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, readdirSync, realpathSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AdapterInput, AdapterResult, LiveStreamChunk } from '../types'
import { mock } from './mock'
import { lineStream, parseStream } from './stream'

const dispatch = '/Users/yusheng/.gemini/config/skills/codex-commander/scripts/dispatch-codex.sh'
const localBin = '/Users/yusheng/.local/bin'

const longPrompt = (prompt: string) => Buffer.byteLength(prompt) > 400 * 1024

export function stdinFor({ competitor, prompt }: AdapterInput) {
  if (competitor.adapter === 'agy') return longPrompt(prompt)
    ? JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } }) + '\n' : ''
  if (competitor.adapter === 'codex' && !competitor.binary) return ''
  return prompt
}

export function commandFor({ competitor: c, prompt, promptFile, workspaceDir }: AdapterInput, outputDir: string) {
  const model = c.model ? ['--model', c.model] : []
  const effort = c.effort ? ['--effort', c.effort] : []
  const stream = ['--output-format', 'stream-json']
  switch (c.adapter) {
    case 'codex': {
      const name = c.model ?? 'gpt-6.3-astra', level = c.effort ?? 'high'
      if (!c.binary) return [dispatch, '-s', 'read-only', '--allow-non-git', '-d', workspaceDir,
        '-m', name, '-e', level, '-f', promptFile]
      return [c.binary, 'exec', '-C', workspaceDir, '-m', name, '-s', 'read-only',
        '-c', `model_reasoning_effort="${level}"`, '--disable', 'multi_agent', '--disable', 'multi_agent_v2',
        '--strict-config', '--ignore-user-config', '--skip-git-repo-check', '--json',
        '-o', join(outputDir, 'last-message.md'), '-']
    }
    case 'agy':
      return [c.binary ?? join(localBin, 'agy'), ...stream, '--disable-slash-commands', '--sandbox', ...model, ...effort,
        ...(longPrompt(prompt) ? ['--input-format', 'stream-json', '--print'] : ['--print', prompt])]
    case 'doubao':
      return [c.binary ?? join(localBin, 'doubao'), '-C', workspaceDir, '-p', '-', ...stream, ...model, ...effort]
    case 'codebuddy':
      return [c.binary ?? join(localBin, 'codebuddy'), '--print', ...stream, '--tools', '',
        '--include-partial-messages', '--permission-mode', 'dontAsk', '--strict-mcp-config',
        '--no-session-persistence', ...model]
    case 'command': {
      if (!c.cmd) throw new Error('command 适配器缺少 cmd')
      const vars: Record<string, string> = { promptFile, workspace: workspaceDir, model: c.model ?? '', effort: c.effort ?? '' }
      return [c.cmd, ...(c.args ?? []).map(arg => arg.replace(/\{\{(\w+)\}\}/g, (match, key) => vars[key] ?? match))]
    }
    default: throw new Error(`未知外部适配器 ${c.adapter}`)
  }
}

// 临时工作区只有当前题面与车手须知。由系统阻止 CLI 及其子进程访问仓库，输出文件另存到独立临时目录。
function isolatedCommand(command: string[], workspace: string, out: string) {
  const root = realpathSync(process.cwd())
  if (process.platform === 'darwin') {
    const profile = `(version 1)(allow default)
      (deny file-read* file-write* (subpath (param "REPO")))
      (deny file-write* (subpath (param "WORK")))`
    return ['/usr/bin/sandbox-exec', '-D', 'REPO=' + root, '-D', 'WORK=' + workspace, '-p', profile, ...command]
  }
  if (process.platform === 'linux') {
    return ['bwrap', '--die-with-parent', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc',
      '--tmpfs', root, '--bind', out, out, '--chdir', workspace, '--', ...command]
  }
  throw new Error('外部 CLI 需要 macOS sandbox-exec 或 Linux bubblewrap')
}

function dispatchFiles(dir: string) {
  const run = readdirSync(dir, { withFileTypes: true }).find(e => e.isDirectory() && /^\d{8}-\d{6}-\d+$/.test(e.name))
  if (!run) return
  const folder = join(dir, run.name)
  const attempts = readdirSync(folder, { withFileTypes: true })
    .filter(e => e.isFile() && /^attempt-\d+\.events\.jsonl$/.test(e.name)).map(e => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  return { folder, attempts }
}

export function dispatchReader(dir: string, emit: (event: LiveStreamChunk) => void) {
  const files = new Map<string, { pos: number; stream: ReturnType<typeof lineStream> }>()
  const bytes = Buffer.alloc(65536)
  return (end = false) => {
    const run = dispatchFiles(dir)
    if (!run) return
    for (const file of run.attempts) {
      const entry = files.get(file) ?? { pos: 0, stream: lineStream(emit) }
      files.set(file, entry)
      const fd = openSync(join(run.folder, file), 'r')
      try {
        const size = fstatSync(fd).size
        while (entry.pos < size) {
          const count = readSync(fd, bytes, 0, Math.min(bytes.length, size - entry.pos), entry.pos)
          if (!count) break
          entry.stream.write(bytes.subarray(0, count))
          entry.pos += count
        }
        if (end) entry.stream.end()
      } finally {
        closeSync(fd)
      }
    }
  }
}

// 调用方先检查取消信号，再同步启动并监控独立进程组。不限时仍监听手动停止。
export function watchProcess(pid: number, timeoutMs: number, signal?: AbortSignal) {
  let error: string | undefined
  let force: NodeJS.Timeout | undefined
  function kill(sig: NodeJS.Signals) {
    try { process.kill(-pid, sig) }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ESRCH') error += '，结束进程失败：' + String(err) }
  }
  function cancel() {
    if (force) return
    error = signal?.aborted ? '赛季已停止' : `CLI 调用超时（${timeoutMs} ms）`
    // 给调度器的退出钩子留出释放锁的时间，关闭管道后才允许下一次调用。
    kill('SIGTERM')
    force = setTimeout(() => kill('SIGKILL'), 1500)
  }
  const timer = timeoutMs > 0 ? setTimeout(cancel, timeoutMs) : undefined
  signal?.addEventListener('abort', cancel, { once: true })
  return () => {
    if (force) kill('SIGKILL')
    clearTimeout(timer)
    clearTimeout(force)
    signal?.removeEventListener('abort', cancel)
    return error
  }
}

function execute(input: AdapterInput, command: string[], out: string) {
  const { workspaceDir, timeoutMs, onStream, signal } = input
  signal?.throwIfAborted()
  const [file, ...args] = isolatedCommand(command, workspaceDir, out)
  const env = { ...process.env, PWD: workspaceDir, INIT_CWD: workspaceDir, CODEX_LOG_ROOT: out, TMPDIR: out }
  const child = spawn(file, args, { cwd: workspaceDir, env, detached: true })
  const dispatched = command[0] === dispatch
  const stream = onStream && !dispatched ? lineStream(onStream) : undefined
  const poll = onStream && dispatched ? dispatchReader(out, onStream) : undefined
  return new Promise<{ stdout: string; stderr: string; exitCode: number; error?: string }>(resolve => {
    const output: Buffer[] = []
    let stderr = '', error: string | undefined
    function readEvents(end = false) {
      try { poll?.(end) }
      catch (err) {
        clearInterval(interval)
        onStream?.({ kind: 'error', text: '读取实时日志失败：' + String(err) })
      }
    }
    const interval = poll ? setInterval(readEvents, 250) : undefined
    child.stdout.on('data', (chunk: Buffer) => {
      output.push(chunk)
      stream?.write(chunk)
      if (dispatched) onStream?.({ kind: 'status', text: '调度器更新了执行状态' })
    })
    child.stderr.setEncoding('utf8').on('data', chunk => {
      stderr += chunk
      if (input.competitor.adapter !== 'doubao') onStream?.({ kind: 'error', text: chunk })
    })
    child.once('error', err => { error = err.message })
    child.stdin.on('error', err => { error ??= err.message })
    child.stdin.end(stdinFor(input))
    const finish = child.pid && watchProcess(child.pid, timeoutMs, signal)
    child.once('close', (code, sig) => {
      if (finish) error = finish() ?? error
      clearInterval(interval)
      readEvents(true)
      stream?.end()
      const exitCode = code ?? -1
      const diagnostic = input.competitor.adapter === 'doubao' ? stderr.split('\n').filter(s => !s.includes('[cli-chat]')).join('\n') : stderr
      if (exitCode !== 0) error ??= `CLI 异常退出（${sig ?? code}）${diagnostic.trim()}`
      if (error) onStream?.({ kind: 'error', text: error })
      resolve({ stdout: Buffer.concat(output).toString(), stderr, exitCode, error })
    })
  })
}

function readOutput(dir: string, file: string) {
  const path = join(dir, file)
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

export function readDispatch(dir: string, stdout: string, stderr: string) {
  // 调度器每次创建唯一运行目录。只从本次指定的日志根读取，不信任 stdout 给出的任意路径。
  const run = dispatchFiles(dir)
  if (!run) return parseStream(stdout, stderr)
  const { folder, attempts } = run
  const parts = attempts.map(f => parseStream(readOutput(folder, f), readOutput(folder, f.replace('events.jsonl', 'stderr.log'))))
  const final = parts.at(-1) ?? parseStream(readOutput(folder, 'events.jsonl'), readOutput(folder, 'stderr.log'))
  const last = readOutput(folder, 'last-message.md')
  return {
    ...final, responseText: last || final.responseText,
    rawStream: parts.slice(0, -1).map(p => p.rawStream).join('') + final.rawStream
      + JSON.stringify({ type: 'dispatch', stdout, stderr }) + '\n',
  }
}

export async function runAdapter(input: AdapterInput): Promise<AdapterResult> {
  input.signal?.throwIfAborted()
  if (input.competitor.adapter === 'mock') return mock(input)
  const start = Date.now()
  const dir = await mkdtemp(join(realpathSync(tmpdir()), 'tank-output-'))
  try {
    const command = commandFor(input, dir)
    const { stdout, stderr, exitCode, error } = await execute(input, command, dir)
    input.signal?.throwIfAborted()
    const parsed = command[0] === dispatch ? readDispatch(dir, stdout, stderr) : parseStream(stdout, stderr)
    if (input.competitor.adapter === 'codex' && input.competitor.binary) {
      parsed.responseText = readOutput(dir, 'last-message.md') || parsed.responseText
    }
    const commandLine = command.map(arg => {
      if (input.competitor.adapter === 'agy' && arg === input.prompt) return '<prompt.md>'
      return /^[\w./=-]+$/.test(arg) ? arg : JSON.stringify(arg)
    }).join(' ')
    return { ...parsed, error: error ?? parsed.error, exitCode, durationMs: Date.now() - start, commandLine }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
