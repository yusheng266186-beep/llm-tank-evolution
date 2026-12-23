import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { makeMap, spawns } from '../src/engine/maps'
import { defaults } from '../src/engine/types'
import { getState, makeWorld, spawn } from '../src/engine/world'
import { template } from '../src/sandbox/prompt'
import { commandFor, readDispatch } from './adapters'
import { parseStream } from './adapters/stream'
import { unifiedDiff } from './diff'
import { extractResponse, iterate } from './iteration'
import type { AdapterInput, Competitor, LeagueConfig } from './types'
import { validateBotCode, WorkerRunner } from './workerPool'

const config: LeagueConfig = JSON.parse(readFileSync(new URL('../league/config.example.json', import.meta.url), 'utf8'))

test('兼容前端脚本入口，拒绝语法错误、首帧异常及死循环', async () => {
  for (const code of ['function think(){}', 'const step=()=>({})', 'export function update(){}',
    'export default (s)=>({})', 'function(){}', '说明\n```js\n()=>({})\n```']) {
    assert.equal(await validateBotCode(code), undefined)
  }
  assert.match((await validateBotCode('function think('))!, /SyntaxError/)
  assert.match((await validateBotCode('()=>{throw Error("故障")}'))!, /故障/)
  assert.match((await validateBotCode('()=>{while(true){}}'))!, /超时/)
})

test('三次连续超时沿用旧指令，重启后能继续执行', async () => {
  const world = makeWorld(makeMap(0))
  const bot = { ...config.competitors[0], code: '', wins: 0 }
  const state = getState(world, spawn(world, bot, defaults, spawns[0])!, defaults)
  const runner = new WorkerRunner('(s,m)=>{ if(s.tick===1) while(true){}; return {move:s.tick ? -3 : 2, say: String(m.n ??= s.tick)} }')
  try {
    const first = await runner.run(state)
    assert.equal(first.move, 1)
    for (let i = 0; i < 3; i++) assert.deepEqual(await runner.run({ ...state, tick: 1 }), first)
    const next = await runner.run({ ...state, tick: 4 })
    assert.equal(next.move, -1)
    assert.equal(next.say, '4')
    assert.equal(runner.timeouts, 3)
  } finally {
    await runner.stop()
  }
})

test('多围栏回复选最后一段完整 JS，复盘和笔记分别归档', () => {
  const reply = '## 复盘与思考\n命中偏低\n```js\n旧版\n```\n```json\n{}\n```\n## 战术笔记\n提前瞄准\n```JavaScript\n新版\n```'
  assert.deepEqual(extractResponse(reply), { code: '新版\n', reflection: '命中偏低', notes: '提前瞄准' })
  assert.equal(extractResponse(reply + '\n```js\n未结束').code, '新版\n')
  assert.equal(extractResponse('## 复盘与思考\n没有脚本').code, '')
  assert.equal(unifiedDiff('a\n', 'a\n'), '')
  assert.match(unifiedDiff('', 'a\n'), /@@ -0,0 \+1,1 @@\n\+a\n$/)
  assert.match(unifiedDiff('a', 'a\n'), /-a\n\\ No newline at end of file\n\+a\n$/)
})

test('首版出错启用模板，后续失败保留旧版及笔记，错误可追溯', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'league-fallback-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const c: Competitor = { ...config.competitors[0], adapter: 'command' }
  const first = await iterate(config, c, join(dir, 'seed'), 0, '', 'function think(', '')
  assert.equal(first.code, template)
  assert(first.iteration.fallback)
  const second = await iterate(config, c, join(dir, 'next'), 1, '复盘', '()=>({})', '记住')
  assert.equal(second.code, '()=>({})')
  assert.equal(second.notes, '记住')
  assert(second.iteration.fallback)
  assert.match(readFileSync(join(dir, 'next/meta.json'), 'utf8'), /缺少 cmd/)
})

test('调度脚本、直连模式、三家流式 CLI 与自定义模板参数', () => {
  const args = (adapter: Competitor['adapter'], options: Partial<Competitor> = {}) => {
    const input: AdapterInput = {
      competitor: { ...config.competitors[0], adapter, model: '模型', effort: 'high', ...options },
      prompt: '测试', promptFile: '/场地/题面', workspaceDir: '/场地', timeoutMs: 2000,
    }
    return commandFor(input, '/输出')
  }
  assert.deepEqual(args('codex').slice(1), ['-s', 'read-only', '--allow-non-git', '-d', '/场地', '-m', '模型', '-e', 'high', '-f', '/场地/题面'])
  assert.deepEqual(args('codex', { binary: '/codex' }).slice(-4), ['--json', '-o', '/输出/last-message.md', '-'])
  assert(args('agy').includes('--disable-slash-commands'))
  assert.deepEqual(args('doubao').slice(1, 7), ['-C', '/场地', '-p', '-', '--output-format', 'stream-json'])
  assert.deepEqual(args('codebuddy').slice(4, 6), ['--tools', ''])
  assert.deepEqual(args('command', { cmd: '自定义', args: ['{{promptFile}}', '{{workspace}}', '{{model}}:{{effort}}'] }),
    ['自定义', '/场地/题面', '/场地', '模型:high'])
})

test('解析完整消息、增量事件和调度日志，保留原始事件及用量', t => {
  const stream = [
    { type: 'user', message: { content: '题面' } },
    { type: 'assistant', message: { content: [{ type: 'thinking', thinking: '摘要' }, { type: 'text', text: '答案' }] } },
    { type: 'result', result: '答案', usage: { output_tokens: 3 } },
  ].map(e => JSON.stringify(e)).join('\n') + '\n'
  const parsed = parseStream(stream)
  assert.equal(parsed.responseText, '答案')
  assert.equal(parsed.thinkingText, '摘要')
  assert.equal(parsed.rawStream, stream)
  assert.deepEqual(parsed.tokenUsage, { output_tokens: 3 })
  const delta = parseStream('{"delta":{"thinking":"推演"}}\n{"delta":{"text":"上"}}\n{"delta":{"text":"下"}}')
  assert.equal(delta.responseText, '上下')
  assert.equal(delta.thinkingText, '推演')
  const root = mkdtempSync(join(tmpdir(), 'league-log-'))
  t.after(() => rmSync(root, { recursive: true }))
  const log = join(root, '20261223-121212-42')
  mkdirSync(log)
  writeFileSync(join(log, 'events.jsonl'), '{"type":"item.completed","item":{"type":"reasoning","text":"复盘"}}\n{"type":"turn.completed","usage":{"input_tokens":5}}')
  writeFileSync(join(log, 'last-message.md'), '结论')
  const result = readDispatch(root, '执行结束', '')
  assert.equal(result.responseText, '结论')
  assert.equal(result.thinkingText, '复盘')
  assert.deepEqual(result.tokenUsage, { input_tokens: 5 })
})
