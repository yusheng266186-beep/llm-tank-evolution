import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AdapterInput, AdapterResult } from '../types'
import { mock } from './mock'
import { parseStream } from './stream'

const dispatch = '/Users/yusheng/.gemini/config/skills/codex-commander/scripts/dispatch-codex.sh'
const localBin = '/Users/yusheng/.local/bin'

export function commandFor({ competitor: c, promptFile, workspaceDir }: AdapterInput, outputDir: string) {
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
      return [c.binary ?? join(localBin, 'agy'), '--print', ...stream, '--disable-slash-commands',
        '--mode', 'plan', ...model, ...effort]
    case 'doubao':
      return [c.binary ?? join(localBin, 'doubao'), '-C', workspaceDir, '-p', '-', ...stream, ...model, ...effort]
    case 'codebuddy':
      return [c.binary ?? join(localBin, 'codebuddy'), '--print', ...stream, '--tools', '', '--strict-mcp-config',
        '--no-session-persistence', ...model]
    case 'command': {
      if (!c.cmd) throw new Error('command 适配器缺少 cmd')
      const vars: Record<string, string> = { promptFile, workspace: workspaceDir, model: c.model ?? '', effort: c.effort ?? '' }
      return [c.cmd, ...(c.args ?? []).map(arg => arg.replace(/\{\{(\w+)\}\}/g, (match, key) => vars[key] ?? match))]
    }
    default: throw new Error(`未知外部适配器 ${c.adapter}`)
  }
}

// 临时工作区只有当前题面。由系统阻止 CLI 及其子进程访问仓库，输出文件另存到独立临时目录。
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

function execute(input: AdapterInput, command: string[], out: string) {
  const { workspaceDir, timeoutMs, prompt } = input
  const [file, ...args] = isolatedCommand(command, workspaceDir, out)
  const env = { ...process.env, PWD: workspaceDir, INIT_CWD: workspaceDir, CODEX_LOG_ROOT: out, TMPDIR: out }
  const child = spawn(file, args, { cwd: workspaceDir, env, detached: true })
  return new Promise<{ stdout: string; stderr: string; exitCode: number; error?: string }>(resolve => {
    let stdout = '', stderr = '', error: string | undefined
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk })
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk })
    child.once('error', err => { error = err.message })
    child.stdin.on('error', err => { error ??= err.message })
    child.stdin.end(command[0] === dispatch ? '' : prompt)
    const timer = setTimeout(() => {
      error = `CLI 调用超时（${timeoutMs} ms）`
      // 终止整个独立进程组，等管道关闭后才允许调度下一位。
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL') }
        catch (err) { error += '，结束进程失败：' + String(err) }
      }
    }, timeoutMs)
    child.once('close', (code, signal) => {
      clearTimeout(timer)
      const exitCode = code ?? -1
      if (exitCode !== 0) error ??= `CLI 异常退出（${signal ?? code}）${stderr.trim()}`
      resolve({ stdout, stderr, exitCode, error })
    })
  })
}

function readOutput(dir: string, file: string) {
  const path = join(dir, file)
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

export function readDispatch(dir: string, stdout: string, stderr: string) {
  // 调度器每次创建唯一运行目录。只从本次指定的日志根读取，不信任 stdout 给出的任意路径。
  const run = readdirSync(dir).find(name => /^\d{8}-\d{6}-\d+$/.test(name))
  if (!run) return parseStream(stdout, stderr)
  const folder = join(dir, run)
  const attempts = readdirSync(folder).filter(f => /^attempt-\d+\.events\.jsonl$/.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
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
  if (input.competitor.adapter === 'mock') return mock(input)
  const start = Date.now()
  const dir = await mkdtemp(join(realpathSync(tmpdir()), 'tank-output-'))
  try {
    const command = commandFor(input, dir)
    const { stdout, stderr, exitCode, error } = await execute(input, command, dir)
    const parsed = command[0] === dispatch ? readDispatch(dir, stdout, stderr) : parseStream(stdout, stderr)
    if (input.competitor.adapter === 'codex' && input.competitor.binary) {
      parsed.responseText = readOutput(dir, 'last-message.md') || parsed.responseText
    }
    const commandLine = command.map(arg => /^[\w./=-]+$/.test(arg) ? arg : JSON.stringify(arg)).join(' ')
    return { ...parsed, error: error ?? parsed.error, exitCode, durationMs: Date.now() - start, commandLine }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
