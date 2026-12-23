import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { makeMap, spawns } from '../src/engine/maps'
import { defaults } from '../src/engine/types'
import { getState, makeWorld, spawn } from '../src/engine/world'
import { frameAt, replayTerrain } from '../src/renderer/replay'
import { template } from '../src/sandbox/prompt'
import { commandFor, readDispatch } from './adapters'
import { parseStream } from './adapters/stream'
import { leagueMiddleware } from './apiPlugin'
import { unifiedDiff } from './diff'
import { extractResponse, iterate } from './iteration'
import type { AdapterInput, Competitor, LeagueConfig, ReplayFrame, SeasonSummary } from './types'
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

function testApi(root: string) {
  const handler = leagueMiddleware(root)
  return <T = unknown>(path: string, status = 200, method = 'GET') => new Promise<T>((resolve, reject) => {
    const req = { method, url: '/api/league/' + path } as IncomingMessage
    const res = {
      writeHead(code: number, headers: Record<string, string>) {
        assert.equal(code, status, path)
        assert.match(headers['Content-Type'], /^application\/json/)
      },
      end(body: string) {
        const data = JSON.parse(body)
        if (status !== 200) assert.match(data.error, /[\p{Script=Han}]/u)
        resolve(data)
      },
    } as ServerResponse
    Promise.resolve(handler(req, res, reject)).catch(reject)
  })
}

test('档案接口按创建时间倒序，准确返回赛季、战报、录像和选手资料', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-api-'))
  t.after(() => rmSync(root, { recursive: true }))
  const get = testApi(root)
  assert.deepEqual(await get('seasons'), [])
  const dir = join(root, '春季.1')
  const round = join(dir, 'rounds/round-00')
  const bot = join(round, 'agents/codex')
  mkdirSync(bot, { recursive: true })
  mkdirSync(join(dir, 'verification/replays'), { recursive: true })
  mkdirSync(join(root, 'old'))
  mkdirSync(join(root, '无档案'))
  const competitors = [{ ...config.competitors[0], adapter: 'mock' }]
  const season = { id: '春季.1', createdAt: '2026-05-01', config: { competitors },
    rounds: [{ matches: [] }, { matches: [{ matchIndex: 1 }] }] }
  writeFileSync(join(dir, 'season.json'), JSON.stringify(season))
  writeFileSync(join(root, 'old/season.json'), JSON.stringify({ ...season, id: 'old', createdAt: '2026-04-30', config }))
  writeFileSync(join(dir, 'observer-chronicle.md'), '# 实录')
  writeFileSync(join(round, 'telemetry.json'), '{"round":0}')
  writeFileSync(join(round, 'round-summary.md'), '起跑')
  writeFileSync(join(dir, 'verification/replays/match-01.json'), '{"matchIndex":1}')
  writeFileSync(join(bot, 'bot.js'), '()=>({})')
  writeFileSync(join(bot, 'meta.json'), '{"compiled":true}')
  writeFileSync(join(bot, 'raw-stream.jsonl'), '{"type":"import"}\n')
  const list = await get<SeasonSummary[]>('seasons')
  assert.equal(list.length, 2)
  assert.deepEqual(list[0], { id: season.id, createdAt: season.createdAt, finishedAt: null,
    competitors, isMock: true, roundsCount: 2, matchesCount: 1 })
  assert.equal(list[1].isMock, false)
  const url = 'seasons/' + encodeURIComponent(season.id)
  assert.deepEqual(await get(url), { season, chronicle: '# 实录' })
  assert.deepEqual(await get(url + '/round?folder=rounds%2Fround-00'), { telemetry: { round: 0 }, summary: '起跑' })
  assert.deepEqual(await get(url + '/replay?folder=verification&match=1'), { matchIndex: 1 })
  assert.deepEqual(await get(url + '/agent?folder=rounds/round-00&agent=codex'), {
    meta: { compiled: true }, prompt: '', reflection: '', response: '', notes: '', botCode: '()=>({})',
    playedCode: '', diff: '', rawStream: '{"type":"import"}\n',
  })
  await get(url + '/agent?folder=verification&agent=absent', 404)
})

test('档案接口拒绝目录穿越、软链接、非法局次和错误方法', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-path-'))
  t.after(() => rmSync(root, { recursive: true }))
  const get = testApi(root)
  await get('seasons/absent', 404)
  await get('mock-demo', 405)
  await get('seasons', 405, 'POST')
  for (const id of ['..', '%2e%2e%2fsecret', 'a%5Cb', '%00', '%ZZ']) {
    await get('seasons/' + id, 400)
    await get('seasons/s/agent?folder=verification&agent=' + id, 400)
  }
  for (const folder of ['', '../', '/verification', 'rounds/round-1', 'verification%2f..', 'rounds/round-01/../../other']) {
    await get('seasons/s/round?folder=' + folder, 400)
  }
  for (const match of ['', '0', '-1', '1.2', '1e2', '../1', '9007199254740992']) {
    await get('seasons/s/replay?folder=verification&match=' + match, 400)
  }
  writeFileSync(join(root, 'season.json'), '{}')
  symlinkSync(root, join(root, 'alias'), 'dir')
  await get('seasons/alias', 400)
})

test('录像可反复跨帧恢复砖墙与耐久，静态区间复用底图，结尾按真实时间定位', () => {
  const frame = (tick: number, tileDiffs: ReplayFrame['tileDiffs'] = []): ReplayFrame =>
    ({ tick, tileDiffs, zoneRadius: 10, bullets: [], tanks: [], pickups: [] })
  const frames = [frame(0), frame(3, [[0, 0, 2, 2]]), frame(6), frame(9, [[0, 0, 2, 1], [0, 0, 0, 0]]), frame(10)]
  const seek = replayTerrain({ initialGrid: [[2]], frames })
  const read = (index: number) => {
    const w = seek(index)
    return [w.grid[0][0], w.durability[0][0]]
  }
  assert.deepEqual(read(4), [0, 0])
  const revision = seek(4).revision
  assert.equal(seek(3).revision, revision)
  assert.deepEqual(read(2), [2, 2])
  assert.deepEqual(read(0), [2, 3])
  assert.deepEqual(read(3), [0, 0])
  assert.equal(seek(3).revision, revision)
  assert.deepEqual(read(1), [2, 2])
  assert.deepEqual([-90, 0, 5, 9, 9.5, 10, 12].map(tick => frameAt(frames, tick)), [0, 0, 1, 3, 3, 4, 4])
})
