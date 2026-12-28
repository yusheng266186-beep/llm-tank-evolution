import assert from 'node:assert/strict'
import { execFileSync, spawn as spawnProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { EventEmitter, once } from 'node:events'
import { Readable } from 'node:stream'
import { setTimeout as delay } from 'node:timers/promises'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { emptyMap, makeMap, mapIndex, presets, randomMap, spawns, squadStartPoint, startPoint } from '../src/engine/maps'
import { colors, defaults, DT, gameModes, HEIGHT, physics, RADIUS, startingItems, TILE, WIDTH, tiles, type Bot, type Command } from '../src/engine/types'
import { addStartingItems, distance, getState, hillWon, makeWorld, normalizeRoundPoints, outcome, paint, spawn, step, teamCount, updateZone, walls } from '../src/engine/world'
import { battleAudio } from '../src/renderer/canvas'
import { frameAt, replayTerrain, replayWorld } from '../src/renderer/replay'
import { template } from '../src/sandbox/prompt'
import { commandFor, dispatchReader, readDispatch, stdinFor, watchProcess } from './adapters'
import { lineStream, parseStream } from './adapters/stream'
import { leagueMiddleware } from './apiPlugin'
import { modeSettings, squadTeamCount, squadTeams } from '../src/engine/modes'
import { runSquadGroupChat } from './groupChat'
import type { GroupChatArchive, GroupChatMessage, SquadRoster } from './types'
import { Game } from '../src/game'
import { runRoundMatches, standings } from './headless'
import { runSeason } from './orchestrator'
import { cliReader, runCliSeason } from './cliLive'
import { LiveHub } from './liveHub'
import { applyLiveChunk, displaySpeech } from '../src/botStream'
import { buildFeedbackPrompt, roundEnvironment, Telemetry } from './telemetry'
import { validateConfig } from './config'
import { unifiedDiff } from './diff'
import { runDoctor } from './doctor'
import { exportVideoKit } from './videoKit'
import { extractResponse, invoke, iterate } from './iteration'
import type { AdapterInput, AdapterResult, Competitor, LeagueConfig, LiveStreamChunk, ReplayData, ReplayFrame, RoundSummary, RoundTelemetry, Season, SeasonSummary } from './types'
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

test('codebuddy 多轮续写保留表达式中间的接缝，末轮 result 不重复播出', async () => {
  const first = '## 复盘与思考\n卡墙过多\n## 赛后发言\n下轮绕行！\n```javascript\nfunction think() { return { move: -'
  const last = '1 } }\n```'
  const stdout = [
    ...[first, last].map(text => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } })),
    { type: 'result', num_turns: 6, result: last },
  ].map(event => JSON.stringify(event)).join('\n')
  const parsed = parseStream(stdout)
  assert.equal(parsed.responseText, first + last)
  const { code, reflection, speech } = extractResponse(parsed.responseText)
  assert.equal(code, 'function think() { return { move: -1 } }\n')
  assert.equal(await validateBotCode(code), undefined)
  assert.equal(reflection, '卡墙过多')
  assert.equal(speech, '下轮绕行！')

  const chunks: string[] = []
  const stream = lineStream(event => {
    if (event.kind === 'text') chunks.push(event.text)
  })
  stream.write(Buffer.from(stdout))
  stream.end()
  assert.deepEqual(chunks, [first, last])
})

test('增量续写保留完整正文，非末段回显仍以最终规范文本为准', () => {
  const deltas = '{"delta":{"text":"向左"}}\n{"delta":{"text":"绕行\\n"}}\n'
  assert.equal(parseStream(deltas + '{"type":"result","result":"绕行"}').responseText, '向左绕行\n')
  assert.equal(parseStream(deltas + '{"type":"result","result":"左转"}').responseText, '左转')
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

test('完整控制器优先于文末局部补丁，自检文字不进入赛后发言', () => {
  const controller = 'function think(state, memory) { return { fire: true } }'
  const reply = [
    '## 赛后发言', '下轮见！', '```javascript', controller, '```',
    '**交付前发现一处笔误**：请用下面这段替换整个 rayClear 函数',
    '```js', 'function rayClear(x0, y0, x1, y1) { return true }', '```',
  ].join('\n')
  const { code, speech } = extractResponse(reply)
  assert.equal(code, controller + '\n')
  assert.equal(speech, '下轮见！')
})

test('多个控制器取最后一个显式入口，无入口时保留匿名函数回退', () => {
  for (const controller of ['const step = () => ({})', 'let update = () => ({})', 'var think = () => ({})',
    'export default () => ({})', 'export function update() {}']) {
    const reply = ['```', 'function think() {}', '```', '```', controller, '```', '```', 'function helper() {}', '```'].join('\r\n')
    assert.equal(extractResponse(reply).code, controller + '\n')
  }
  assert.equal(extractResponse('```js\n旧版\n```\n```js\n() => ({})\n```').code, '() => ({})\n')
})

test('未闭合围栏截断各章节，残稿中的标题也不参与归档', () => {
  const draft = '\n  ```javascript\nfunction think() {\n## 赛后发言\n残稿'
  for (const [title, field] of [['复盘与思考', 'reflection'], ['战术笔记', 'notes'], ['赛后发言', 'speech']] as const) {
    const result = extractResponse('## ' + title + '\n绕行' + draft)
    assert.equal(result[field], '绕行')
    assert.equal(result.code, '')
    if (field !== 'speech') assert.equal(result.speech, undefined)
  }
  assert.equal(displaySpeech('绕行' + draft), '绕行')
  assert.equal(displaySpeech(draft), '暂无发言')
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

function testApi(root: string, hub?: LiveHub) {
  const handler = leagueMiddleware(root, hub)
  return <T = unknown>(path: string, status = 200, method = 'GET', input?: unknown) => new Promise<T>((resolve, reject) => {
    const req = Object.assign(Readable.from(input ? [JSON.stringify(input)] : []),
      { method, url: '/api/league/' + path, headers: {} }) as IncomingMessage
    const res = {
      writeHead(code: number, headers: Record<string, string>) {
        assert.equal(code, status, path)
        assert.match(headers['Content-Type'], /^application\/json/)
      },
      end(body: string) {
        const data = JSON.parse(body)
        if (status >= 400) assert.match(data.error, /[\p{Script=Han}]/u)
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
  const competitors = [{ ...config.competitors[0], id: 'codex', adapter: 'mock' }]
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

test('档案接口透明解压录像和原始流，有裸文件时优先读取最新的本地内容', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-gzip-'))
  t.after(() => rmSync(root, { recursive: true }))
  const get = testApi(root)
  const round = join(root, 's/verification')
  const replay = join(round, 'replays/match-01.json')
  const agent = join(round, 'agents/bot')
  mkdirSync(join(round, 'replays'), { recursive: true })
  mkdirSync(agent, { recursive: true })
  const stream = '{"text":"开始推演"}\n{"text":"结束"}\n'
  writeFileSync(replay + '.gz', gzipSync('{"mapName":"折射密室"}'))
  writeFileSync(join(agent, 'bot.js'), 'function think(){}')
  writeFileSync(join(agent, 'raw-stream.jsonl.gz'), gzipSync(stream))
  const url = 'seasons/s/replay?folder=verification&match=1'
  assert.deepEqual(await get(url), { mapName: '折射密室' })
  assert.equal((await get<{ rawStream: string }>('seasons/s/agent?folder=verification&agent=bot')).rawStream, stream)
  writeFileSync(replay, '{"mapName":"本地战场"}')
  assert.deepEqual(await get(url), { mapName: '本地战场' })
  await get('seasons/s/replay?folder=verification&match=2', 404)
})

test('档案接口拒绝压缩录像和可选原始流中的软链接', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'league-gzip-link-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const root = join(dir, 'seasons')
  const get = testApi(root)
  const round = join(root, 's/verification')
  const agent = join(round, 'agents/bot')
  mkdirSync(agent, { recursive: true })
  writeFileSync(join(agent, 'bot.js'), 'function think(){}')
  writeFileSync(join(dir, 'match-01.json.gz'), gzipSync('{}'))
  symlinkSync(dir, join(round, 'replays'), 'dir')
  symlinkSync(join(dir, 'match-01.json.gz'), join(agent, 'raw-stream.jsonl.gz'))
  await get('seasons/s/replay?folder=verification&match=1', 400)
  await get('seasons/s/agent?folder=verification&agent=bot', 400)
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

const bots: Bot[] = config.competitors.map(c => ({ ...c, wins: 0, code: '()=>({say:"准备战斗"})' }))
const blank = () => makeMap(emptyMap)

test('地图编号迁移、自由混战缩圈淘汰与实时砖墙耐久', () => {
  assert.deepEqual(presets.slice(0, 5), ['十字要塞', '砖墙迷宫', '空旷狙击场', '四象限据点', '折射密室'])
  assert.deepEqual(makeMap('折射密室'), makeMap(4))
  assert.equal(mapIndex('随机对称地图'), randomMap)
  assert.equal(mapIndex('空白地图'), emptyMap)
  const old = { ...config, mode: undefined, mapVersion: undefined, mapIndices: [0, 4, 5] }
  assert.deepEqual(validateConfig(old).mapIndices, [0, 5, 6])
  assert.ok(makeMap(4).flat().filter(t => t === 1).length > makeMap(0).flat().filter(t => t === 1).length)
  const w = makeWorld(blank())
  const rules = { ...defaults, shrinking: true, autoPickups: false }
  const a = spawn(w, bots[0], rules, { x: 560, y: 360 })!
  const b = spawn(w, bots[1], rules, spawns[1])!
  updateZone(w, rules)
  w.zone.radius = 120
  b.hp = .1
  paint(w, 15, 9, 2)
  a.cooldown = a.turretAngle = 0
  assert.equal(w.durability[9][15], 3)
  step(w, rules, new Map([[a.id, { fire: true }]]))
  assert.equal(w.zone.radius, 120 - 10 * DT)
  assert.equal(b.hp, 0)
  assert.deepEqual(outcome(w).winners, [a])
  for (let n = 0; n < 4; n++) step(w, rules, new Map())
  assert.equal(getState(w, a, rules).arena.durability[9][15], 2)
  paint(w, 15, 9, 0)
  assert.equal(w.durability[9][15], 0)
})

test('推挤结束后按车心距离抢道具，同距按帧轮换且不依赖数组顺序', () => {
  const w = makeWorld(blank())
  const a = spawn(w, bots[0], defaults, { x: 200, y: 200 })!
  const b = spawn(w, bots[1], defaults, { x: 240, y: 200 })!
  function contest(x: number) {
    a.shield = b.shield = false
    w.pickups.push({ type: 'shield', x, y: 200 })
    step(w, defaults, new Map())
    assert.equal(w.pickups.length, 0)
    return [a.shield, b.shield]
  }
  assert.deepEqual(contest(228), [false, true])
  w.tanks.reverse()
  assert.deepEqual(contest(220), [true, false])
  assert.deepEqual(contest(220), [false, true])
  assert.deepEqual(contest(220 + 1e-10), [true, false])
  w.tanks.reverse()
  b.x = 210
  assert.deepEqual(contest(224), [false, true])
  assert.ok(a.x < 194 && b.x > 224)
})

test('三车同时推挤使用同一组位置计算位移', () => {
  const positions = (reverse: boolean) => {
    const w = makeWorld(blank())
    const cars = bots.slice(0, 3).map((bot, i) => spawn(w, bot, defaults, spawns[i])!)
    cars.forEach((t, i) => Object.assign(t, { x: 200 + 20 * i, y: 200 }))
    if (reverse) w.tanks.reverse()
    step(w, defaults, new Map())
    return cars.map(t => t.x)
  }
  assert.deepEqual(positions(false), positions(true))
  assert.equal(positions(true)[1], 220)
})

test('泰坦维修包默认回复 12%，联军保持 40%，旧世界缺少比例时兼容原值', () => {
  const w = makeWorld(blank(), 'boss', { bossHpMultiplier: 15 })
  const boss = spawn(w, bots[0], defaults, spawns[0])!
  const hunter = spawn(w, bots[1], defaults, spawns[1])!
  const heal = () => {
    for (const t of w.tanks) {
      t.hp = 10
      w.pickups.push({ type: 'heal', x: t.x, y: t.y })
    }
    step(w, defaults, new Map())
    return [boss.hp, hunter.hp]
  }
  assert.deepEqual(heal(), [190, 50])
  w.modeConfig.bossHealRatio = .2
  assert.deepEqual(heal(), [310, 50])
  delete (w.modeConfig as Partial<typeof w.modeConfig>).bossHealRatio
  assert.deepEqual(heal(), [610, 50])
  const brief = buildFeedbackPrompt({ ...config, mode: 'boss', modeConfig: { bossHpMultiplier: 15, bossHealRatio: .2 } }, bots[0], '', [])
  assert.match(brief, /bossHealRatio.*20%（300 HP）.*40%（40 HP）/)
})

test('同种子泰坦空投的帧、类型和坐标独立于车位、拆墙与道具余量', () => {
  for (const shrinking of [false, true]) {
    const timeline = (seed: number, changed: boolean) => {
      const rules = { ...defaults, shrinking }
      const w = makeWorld(makeMap(1), 'boss', {}, {}, seed)
      updateZone(w, rules)
      addStartingItems(w)
      if (changed) {
        w.grid.forEach(row => row.fill(0))
        spawn(w, bots[0], rules, { x: WIDTH / 2, y: HEIGHT / 2 })
      }
      const drops = []
      for (let i = 1; i <= 10; i++) {
        if (changed) w.pickups.length = 0
        w.tick = i * 420 - 1
        step(w, rules, new Map())
        assert.equal(w.reports[0].tick, w.tick)
        assert.ok(w.pickups.length <= physics.maxPickups)
        drops.push([w.tick, w.pickups.at(-1)])
      }
      return drops
    }
    const first = timeline(0, false)
    assert.deepEqual(timeline(0, false), first)
    assert.deepEqual(timeline(0, true), first)
    assert.notDeepEqual(timeline(1, false), first)
  }
  assert.equal(makeWorld(blank()).rng, undefined)
})

test('固定分池逐车保留两位，零分和负分不参与分配，舍入同分仍按原始表现排名', () => {
  assert.deepEqual(normalizeRoundPoints([{ points: -2 }, { points: 0 }]), [0, 0])
  assert.deepEqual(normalizeRoundPoints([{ points: -1 }, { points: 2 }, { points: 1 }], 100), [0, 66.67, 33.33])
  const telemetry = new Telemetry(bots.slice(0, 2))
  const w = makeWorld(blank())
  for (const [i, bot] of bots.slice(0, 2).entries()) spawn(w, bot, defaults, spawns[i])
  telemetry.track(w, 1, new Map())
  const state = telemetry.checkpoint()
  state.totals[0].wins = 1
  telemetry.restore(state)
  assert.deepEqual(telemetry.summarize(1).metrics.map(m => m.points), [0, 0])
  state.totals[0].points = 500
  state.totals[1].points = 500.01
  telemetry.restore(state)
  assert.deepEqual(telemetry.summarize(1).metrics.map(m => [m.rank, m.rawPoints, m.points, m.wins]),
    [[1, 500.01, 200, 0], [2, 500, 200, 1]])
})

function checkRoundPool(round: Pick<RoundTelemetry, 'metrics' | 'matches' | 'mode'>) {
  const total = round.metrics.reduce((sum, m) => sum + m.rawPoints!, 0)
  const pool = round.metrics.reduce((sum, m) => sum + m.points, 0)
  assert.ok(Math.abs(pool - (total ? 400 : 0)) <= .05, round.mode + ' 总分 ' + pool)
  for (const m of round.metrics) {
    const raw = round.matches.reduce((sum, match) => sum + match.standings.find(r => r.botId === m.botId)!.points, 0)
    assert.equal(m.rawPoints, Number(raw.toFixed(2)))
    assert.equal(m.points, total ? Number((raw / total * 400).toFixed(2)) : 0)
  }
}

test('2、3、12、13 车在各模式的非零战局都按全场原始分共享 400 分', async t => {
  const runner = new WorkerRunner('()=>({})')
  t.after(() => runner.stop())
  for (const mode of ['ffa', 'boss', 'squad2', 'squad4', 'ricochet', 'koth', 'mutator'] as const) {
    for (const count of [2, 3, 12, 13]) {
      const entrants = bots.slice(0, count)
      const w = makeWorld(blank(), mode)
      entrants.forEach((bot, i) => spawn(w, bot, defaults, spawns[i]))
      const telemetry = new Telemetry(entrants)
      telemetry.track(w, 1, new Map())
      const { rows, winners } = standings(w, () => 1, defaults, tank => tank.id * 10)
      for (const tank of w.tanks) {
        const row = rows.find(r => r.botId === tank.botId)!
        telemetry.finishTank(tank, runner, row.points, winners.includes(tank), w.scenario.mapName)
      }
      const { metrics } = telemetry.summarize(1)
      assert.equal(metrics.length, count)
      assert.ok(metrics[0].points > 0)
      checkRoundPool({ mode, metrics, matches: [{ matchIndex: 1, mapIndex: emptyMap, mapName: w.scenario.mapName,
        winnerBotId: winners[0]?.botId ?? null, winnerBotIds: winners.map(t => t.botId), durationTicks: 1, standings: rows }] })
    }
  }
})

test('三车泰坦同图同空投，单局保留原始积分，实时、恢复与归档同按 400 分池兑换', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-boss-'))
  t.after(() => rmSync(root, { recursive: true }))
  const competitors = config.competitors.slice(0, 3)
  const settings: LeagueConfig = { ...config, competitors, mode: 'boss', matches: 4, mapIndices: [emptyMap, 0],
    rules: { ...defaults, timeout: 250 }, maxTicks: 840 }
  writeFileSync(join(root, 'config.json'), JSON.stringify(settings))
  for (const bot of competitors) {
    const path = join(root, 'competitors', bot.id)
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'bot.js'), 's=>({fire:s.self.role==="hunter"})')
  }
  const hub = new LiveHub()
  const directory = join(root, 'seasons')
  await runSeason({ season: 'scale', rounds: 1, mock: true, evalOnly: true }, directory, hub)
  const folder = join(directory, 'scale')
  const season: Season = JSON.parse(readFileSync(join(folder, 'season.json'), 'utf8'))
  const round = season.rounds[0]
  assert.deepEqual(round.mapIndices, [emptyMap])
  assert.deepEqual(round.environmentDelta.find(d => d.key === 'mapIndices')?.to, [emptyMap])
  assert.deepEqual([round.totalMatches, round.matches.length, hub.state.matches, round.pointScale], [3, 3, 3, undefined])
  checkRoundPool(round)
  const restored = new LiveHub()
  const sequences = round.matches.map(m => {
    restored.result(m, true, round)
    const path = join(folder, round.folder, 'replays', 'match-' + String(m.matchIndex).padStart(2, '0') + '.json')
    const replay: ReplayData = JSON.parse(readFileSync(path, 'utf8'))
    assert.equal(replay.mapIndex, emptyMap)
    assert.equal(replay.totalMatches, 3)
    assert.deepEqual(replay.standings, m.standings)
    assert.deepEqual(hub.state.replays[m.matchIndex - 1].standings, m.standings)
    return replay.frames.filter(f => f.tick && f.tick % 420 === 0).map(f => [f.tick, f.pickups.at(-1)])
  })
  assert.equal(sequences[0].length, 2)
  assert.deepEqual(sequences[1], sequences[0])
  assert.deepEqual(sequences[2], sequences[0])
  for (const m of round.metrics) {
    assert.deepEqual([m.roleStats.bossMatches, m.roleStats.hunterMatches], [1, 2])
    const rows = round.matches.map(match => match.standings.find(r => r.botId === m.botId)!)
    const raw = rows.reduce((sum, r) => sum + r.points, 0)
    assert.ok(raw > 0)
    for (const row of rows) assert.equal(row.points, Number((row.damageDealt! / 100 * 2).toFixed(2)))
    assert.equal(m.rawPoints, Number(raw.toFixed(2)))
    assert.equal(hub.state.standings.find(s => s.botId === m.botId)!.points, m.points)
  }
  restored.result(round.matches[0], true, round)
  assert.deepEqual(restored.state.standings, hub.state.standings)

  // 旧档案中的 pointScale 不再生效，后续 13 局均分同一个分池。
  for (let matchIndex = 1; matchIndex <= 13; matchIndex++) {
    const match = round.matches[0]
    restored.result({ ...match, matchIndex, standings: match.standings.map(row => ({ ...row, points: 1 })) },
      true, { round: 2, pointScale: 4 / 13 })
  }
  for (const row of restored.state.standings) {
    const first = round.metrics.find(m => m.botId === row.botId)!
    assert.equal(row.points, Number((first.points + 133.33).toFixed(2)))
  }
})

test('常规联赛逐局使用独立种子，同一轮重跑可复现随机地图和空投', async () => {
  const settings = { ...config, matches: 2, mapIndices: [randomMap], maxTicks: 420, rules: { ...defaults, timeout: 250 } }
  async function play() {
    const results: Pick<ReplayFrame, 'pickups'>[] = []
    const maps: ReplayData['initialGrid'][] = []
    const r = await runRoundMatches(settings, bots.slice(0, 2), 2, data => {
      results.push({ pickups: data.frames.at(-1)!.pickups })
      assert.ok(spawns.every(p => !walls(data.initialGrid, p, RADIUS + 3, false)))
      maps.push(data.initialGrid)
    })
    assert.equal(r.pointScale, undefined)
    assert.notDeepEqual(results[0], results[1])
    assert.notDeepEqual(maps[0], maps[1])
    return { results, maps }
  }
  assert.deepEqual(await play(), await play())
})

test('13 个 Worker 每帧轮换起点、限制并发，所有同帧指令完整生效', async t => {
  const run = WorkerRunner.prototype.run
  let active = 0, peak = 0
  const order: number[] = []
  t.mock.method(WorkerRunner.prototype, 'run', async function(this: WorkerRunner, state: ReturnType<typeof getState>) {
    order.push(state.self.id)
    peak = Math.max(peak, ++active)
    try { return await run.call(this, state) } finally { active-- }
  })
  const scripts = bots.map(bot => ({ ...bot, code: 's=>({say:s.self.id+"帧"+s.tick+"敌"+s.enemies.length})' }))
  const data = await runRoundMatches({ ...config, matches: 1, maxTicks: 13, rules: { ...defaults, timeout: 250 } }, scripts, 1, replay => {
    for (const f of replay.frames.slice(1)) {
      const tick = f.tick - 1
      assert.deepEqual(order.slice(tick * 13, f.tick * 13), bots.map((_, i) => (tick + i) % 13 + 1))
      for (const tank of f.tanks) assert.equal(tank[12], tank[0] + '帧' + tick + '敌12')
    }
  })
  assert.equal(peak, Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2))))
  assert.equal(order.length, 13 * 13)
  assert.ok(data.metrics.every(m => !m.timeouts && !m.errors.length))
})

test('泰坦专属冷却与移速不影响联军，极速道具继续减半冷却', () => {
  const w = makeWorld(blank(), 'boss', { bossSpeedMultiplier: 1.25 })
  const boss = spawn(w, bots[0], defaults, { x: 200, y: 200 })!
  const hunter = spawn(w, bots[1], defaults, { x: 800, y: 500 })!
  boss.angle = hunter.angle = boss.cooldown = hunter.cooldown = 0
  const cmd = { move: 1, fire: true }
  step(w, defaults, new Map([[boss.id, cmd], [hunter.id, cmd]]))
  assert.equal(boss.vx, defaults.tankSpeed * w.modeConfig.bossSpeedMultiplier)
  assert.equal(hunter.vx, defaults.tankSpeed)
  const cooldown = defaults.cooldown * w.modeConfig.bossCooldownMultiplier
  assert.equal(boss.cooldown, cooldown)
  assert.equal(hunter.cooldown, defaults.cooldown)

  w.pickups.push({ type: 'rapid', x: boss.x, y: boss.y })
  step(w, defaults, new Map())
  boss.cooldown = 0
  step(w, defaults, new Map([[boss.id, { fire: true }]]))
  assert.equal(boss.cooldown, cooldown * 0.5)
})

test('旧存档缺少泰坦冷却与移速倍率时均按 1 倍计算', () => {
  const w = makeWorld(blank(), 'boss')
  const legacy: Partial<typeof w.modeConfig> = w.modeConfig
  delete legacy.bossCooldownMultiplier
  delete legacy.bossSpeedMultiplier
  const boss = spawn(w, bots[0], defaults, { x: 200, y: 200 })!
  boss.angle = boss.cooldown = 0
  step(w, defaults, new Map([[boss.id, { move: 1, fire: true }]]))
  assert.equal(boss.vx, defaults.tankSpeed)
  assert.equal(boss.cooldown, defaults.cooldown)
})

test('泰坦赛前简报按默认和自定义倍率列出实际射击冷却与移速', () => {
  const settings: LeagueConfig = { ...config, mode: 'boss', rules: defaults, modeConfig: {} }
  const brief = () => buildFeedbackPrompt(settings, bots[0], '', [])
  assert.ok(brief().includes('射击冷却 0.49 秒，移速 117.6 px/s'))
  settings.modeConfig = { bossCooldownMultiplier: 0.5, bossSpeedMultiplier: 1.2 }
  assert.ok(brief().includes('射击冷却 0.41 秒，移速 126 px/s'))
})

test('泰坦护盾周期、独立碰撞半径、联军免友伤和全量感知', () => {
  const rules = { ...defaults, friendlyFire: true, autoPickups: false }
  const w = makeWorld(blank(), 'boss', {}, { mapName: '空白地图', mapIndex: 6, matchIndex: 2, totalMatches: 4, maxTicks: 1200 })
  const boss = spawn(w, bots[0], rules, { x: 0, y: 100 })!
  const a = spawn(w, bots[1], rules, { x: 140, y: 100 })!
  const b = spawn(w, bots[2], rules, { x: 230, y: 100 })!
  assert.deepEqual([boss.role, boss.team, boss.x, boss.radius, boss.hp, boss.shield], ['boss', 'boss', 24, 24, 320, true])
  assert.deepEqual([a.role, a.team, a.radius], ['hunter', 'hunters', 18])
  const s = getState(w, a, { ...rules, vision: 5 })
  assert.deepEqual(s.allies, [b])
  assert.deepEqual(s.enemies, [])
  assert.deepEqual(getState(w, a, rules).enemies, [boss])
  assert.equal(s.scenario.timeLeftSec, 20)
  assert.equal(s.mode, 'boss')
  assert.equal(s.modeConfig.bossHpMultiplier, 3.2)
  assert.deepEqual(s.arena.tiles, tiles)
  assert.equal(s.arena.durability.flat().every(n => !n), true)
  assert.equal(s.hill.active, false)
  assert.deepEqual([s.rulesVersion, s.rulesDelta], [1, []])
  for (const key of ['dt','tankRadius','bossRadius','bulletRadius','chassisTurnRate','turretTurnRate','bulletLifeSec',
    'pickupRadius','healRatio','rapidDurationSec','rapidCooldownScale','shieldBlocks','bossShieldRegenSec',
    'zoneShrinkRate','zoneDamagePerSec','zoneMinRadius','kothPointsPerSec']) assert.ok(key in s.constants, key)
  a.turretAngle = a.cooldown = boss.turretAngle = boss.cooldown = 0
  step(w, rules, new Map([[a.id, { fire: true }], [boss.id, { fire: true }]]))
  assert.equal(w.bullets[0].damage, 14 * 1.35)
  assert.equal(boss.recoil, 1)
  boss.shield = false
  while (w.tick < 839) step(w, rules, new Map())
  assert.equal(boss.shield, false)
  step(w, rules, new Map())
  assert.equal(boss.shield, true)
  assert.equal(w.scenario.timeLeftSec, 6)
  assert.equal(b.hp, 100)
  assert.equal(a.hp, 100 - 14 * 1.35)
  paint(w, 1, 2, 1)
  assert.equal(walls(w.grid, boss, boss.radius, false), false)
  b.hp = 0
  assert.deepEqual(outcome(w).winners, [])
  boss.hp = 0
  assert.deepEqual(outcome(w).winners, [a, b])
  a.kills = 1
  assert.deepEqual(standings(w, () => 0).rows.map(r => r.points), [8, 4, 0])
  boss.hp = 1
  a.hp = 0
  assert.deepEqual(outcome(w).winners, [boss])
})

test('四车四局轮任泰坦，录像保留身份且旧格式仍可播放', async () => {
  const replays: ReplayData[] = []
  const data = await runRoundMatches({ ...config, mode: 'boss', maxTicks: 3, competitors: config.competitors.slice(0, 4) },
    bots.slice(0, 4), 1, r => { replays.push(r) })
  assert.equal(data.battleChatter.length, 4)
  for (const m of data.metrics) {
    assert.deepEqual([m.roleStats.bossMatches, m.roleStats.hunterMatches], [1, 3])
    assert.deepEqual(Object.keys(m.perMap), [presets[0]])
    assert.equal(Object.keys(m.headToHead).length, 3)
  }
  for (const [i, r] of replays.entries()) {
    assert.equal(r.mode, 'boss')
    assert.deepEqual(r.bots.filter(b => b.role === 'boss').map(b => b.id), [bots[i].id])
    assert.equal(replayWorld(r)(0).tanks[i].maxHp, 900)
    assert.equal(replayWorld(r)(0).tanks[i].shieldRegen, 6)
    assert.equal(replayWorld(r)(0).tanks[i].radius, 24)
  }
  const old = { ...replays[0], mode: undefined, modeConfig: undefined,
    bots: replays[0].bots.map(({ id, tankId, name, color }) => ({ id, tankId, name, color })) }
  const tank = replayWorld(old)(1).tanks[0]
  assert.deepEqual([tank.team, tank.radius, tank.role], [tank.botId, 18, 'normal'])
})

test('山丘未达标清场时唯一存活方优先，达标或全灭时按据点分判胜', () => {
  const w = makeWorld(blank(), 'koth')
  const a = spawn(w, bots[0], defaults, spawns[0])!
  const b = spawn(w, bots[1], defaults, spawns[1])!
  a.hillScore = 75
  a.hp = 0
  b.hillScore = 25
  const clear = standings(w, () => 0, defaults)
  assert.deepEqual(clear.winners, [b])
  assert.deepEqual(clear.rows.map(r => [r.botId, r.points]), [[b.botId, 13], [a.botId, 3]])
  b.hp = 0
  assert.deepEqual(outcome(w).winners, [a])
  b.hp = 10
  a.hillScore = 100
  assert.deepEqual(outcome(w).winners, [a])
  assert.equal(standings(w, () => 0).rows[0].points, 16)
})

test('山丘独占、争夺停分、转移、限时排序和达标提前结算', async () => {
  const w = makeWorld(blank(), 'koth', { hillShiftSec: 2 }, { maxTicks: 120 })
  const a = spawn(w, bots[0], defaults, w.hill)!
  const b = spawn(w, bots[1], defaults, spawns[0])!
  while (w.tick < 60) step(w, defaults, new Map())
  assert.equal(w.hill.ownerBotId, a.botId)
  assert.ok(Math.abs(a.hillScore - 10) < 1e-8)
  const score = a.hillScore
  b.x = a.x + 50
  b.y = a.y
  while (w.tick < 119) step(w, defaults, new Map())
  assert.equal(w.hill.contested, true)
  assert.equal(w.hill.ownerTeam, null)
  assert.equal(a.hillScore, score)
  assert.equal(b.hillScore, 0)
  step(w, defaults, new Map())
  assert.notEqual(w.hill.x, a.x)
  assert.equal(w.hill.nextShiftTick, 240)
  b.kills = 3
  assert.deepEqual(outcome(w).winners, [a])
  assert.equal(standings(w, () => 0).rows[0].points, 12.4)
  b.hillScore = a.hillScore
  assert.deepEqual(outcome(w).winners, [])
  assert.equal(standings(w, () => 0).rows[0].points, 9.4 + 3 * b.kills)
  const data = await runRoundMatches({ ...config, mode: 'koth', matches: 1, maxTicks: 700,
    modeConfig: { hillRadius: 600 } }, bots.slice(0, 1), 1, replay => {
    const seek = replayWorld(replay)
    assert.equal(hillWon(seek(replay.frames.length - 1)), true)
    assert.equal(seek(0).hill.scores[bots[0].id], 0)
  })
  assert.equal(data.matches[0].durationTicks, 600)
  assert.deepEqual([data.metrics[0].hillScore, data.metrics[0].hillSec, data.metrics[0].wins], [100, 10, 1])
})

test('折射击杀按反弹次数线性增伤，同步交手矩阵与事件', () => {
  const { rules } = modeSettings('ricochet', 1)
  assert.equal(rules.bounces, 3)
  assert.equal(modeSettings('ricochet', 1, { ...defaults, bounces: 5 }).rules.bounces, 5)
  const w = makeWorld(blank(), 'ricochet')
  const a = spawn(w, bots[0], rules, { x: 60, y: 100 })!
  const b = spawn(w, bots[1], rules, { x: 170, y: 100 })!
  a.turretAngle = Math.PI
  a.cooldown = 0
  b.hp = 18
  a.hp = 9
  const telemetry = new Telemetry(bots.slice(0, 2))
  const commands = new Map<number, Command>([[a.id, { fire: true }], [b.id, {}]])
  const { events, afterStep, lookup } = telemetry.track(w, 1, commands)
  const amounts: number[] = []
  w.observer = { ...events, report() {}, bounce(b) { amounts.push(b.damage) } }
  for (let n = 0; n < 40; n++) {
    step(w, rules, commands)
    afterStep()
  }
  assert.deepEqual(w.effects.map(e => e.kind), ['shot', 'bounce', 'hit', 'blast'])
  const hit = w.effects[2]
  assert.ok(hit.kind === 'hit' && hit.damage === 14 * 1.35 && hit.count === 1)
  assert.deepEqual(amounts, [14 * 1.35])
  assert.deepEqual(outcome(w).winners, [a])
  const { rows } = standings(w, () => w.tick, rules, t => lookup.get(t.id)!.matchDamageDealt)
  assert.deepEqual(rows.map(r => [r.damageDealt, r.points]), [[18, 15.18], [0, 0]])
  const [m, victim] = telemetry.summarize(1).metrics
  assert.deepEqual([m.ricochetHits, m.ricochetDamage, m.headToHead[b.botId].kills], [1, 18, 1])
  assert.equal(victim.headToHead[a.botId].damageTaken, 18)
  assert.equal(victim.headToHead[a.botId].deaths, 1)
  assert.deepEqual(m.honors, ['首杀', '折射狙杀', '10HP 以下残血反杀', '零阵亡完赛'])
  assert.deepEqual(victim.honors, [])
  const facts = telemetry.summarize(1)
  const prompt = buildFeedbackPrompt(config, bots[0], '', [], {
    ...roundEnvironment(config, 1), ...facts, round: 1, lounge: [], matches: [],
  })
  assert.ok(prompt.includes('我击毁最多的对手：' + b.botId))
  assert.match(prompt, /本轮荣誉：首杀、折射狙杀、10HP 以下残血反杀、零阵亡完赛/)
  paint(w, 4, 2, 1)
  a.cooldown = 0
  step(w, rules, commands)
  while (amounts.length < 4 && w.tick < 200) step(w, rules, new Map())
  assert.deepEqual(amounts.slice(1), [1, 2, 3].map(n => 14 * (1 + n * .35)))
})

test('沙盒切换模式与实时改参同步到车、炮弹和版本差异', t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '[]' } })
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const game = new Game()
  game.setMode('boss')
  const w = game.world
  assert.ok(w.rulesDelta.some(d => d.key === 'mode' && d.from === 'ffa' && d.to === 'boss'))
  const boss = spawn(w, bots[0], game.rules, spawns[0])!
  boss.cooldown = 0
  step(w, game.rules, new Map([[boss.id, { fire: true }]]))
  const version = w.rulesVersion
  const next = { ...game.rules, maxHp: 200, damage: 20, bounces: 4 }
  game.changeRules(next, { bossDamageMultiplier: 2 })
  game.changeRules(next)
  const state = getState(w, boss, game.rules)
  assert.equal(state.rulesVersion, version + 1)
  assert.deepEqual(state.rulesDelta.find(d => d.key === 'damage'), { key: 'damage', from: 14, to: 20 })
  assert.ok(state.rulesDelta.some(d => d.key === 'bossDamageMultiplier'))
  assert.deepEqual([boss.hp, state.bullets[0].damage, state.bullets[0].maxBounces], [640, 40, 4])
  game.setMode('ricochet')
  assert.equal(game.rules.bounces, 3)
  game.setMode('mutator')
  const mutation = game.world.scenario.mutatorName
  game.round()
  assert.notEqual(game.world.scenario.mutatorName, mutation)
  const field = game.world
  const v = field.rulesVersion
  game.nextMutation()
  assert.equal(game.roundNumber, 2)
  assert.equal(game.world, field)
  assert.equal(game.world.scenario.mutatorName, '迷雾雷达')
  assert.equal(game.rules.maxHp, defaults.maxHp)
  assert.equal(game.rules.vision, 230)
  assert.equal(field.rulesVersion, v + 1)
  assert.ok(field.rulesDelta.some(d => d.key === 'mutatorName' && d.from === '重甲近战'))
  game.changeRules(game.rules, { zoneShrinkRate: 12 })
  game.round()
  game.round()
  assert.equal(game.world.scenario.mutatorName, '急速缩圈')
  assert.equal(game.world.modeConfig.zoneShrinkRate, 12)
  assert.equal(game.world.modeConfig.zoneDamagePerSec, 17)
  game.dispose()
})

test('跨轮突变、地图与模式差异通过真实 Worker 传递，复盘含上轮发言与矩阵', async () => {
  const base: LeagueConfig = { ...config, mode: 'mutator', maxTicks: 3, matches: 1 }
  const first = roundEnvironment(base, 1)
  const scripts = bots.slice(0, 2).map(bot => ({ ...bot, code: `s => {
    if (s.scenario.mutatorName!=="重甲近战" || s.rulesVersion!==2 || !s.rulesDelta.some(d=>d.key==="bulletSpeed" && d.from===610 && d.to===360)) throw Error("差异丢失")
    return {say:"重甲出击"}
  }` }))
  const data = await runRoundMatches({ ...base, mapIndices: [4] }, scripts, 2, replay => {
    assert.equal(replay.rulesVersion, 2)
    assert.equal(replay.mutatorName, '重甲近战')
  }, first)
  assert.equal(data.rules.maxHp, 210)
  assert.equal(data.modeConfig.ricochetDamageBonus, 0)
  assert.equal(data.battleChatter.length, 2)
  assert.ok(data.metrics.every(m => !m.errors.length))
  assert.ok(data.environmentDelta.some(d => d.key === 'mapIndices'))
  const next = roundEnvironment({ ...base, mode: 'ffa', modeConfig: { zoneShrinkRate: 5 } }, 3, data)
  assert.ok(next.environmentDelta.some(d => d.key === 'zoneShrinkRate'))
  assert.ok(next.environmentDelta.some(d => d.key === 'mode'))
  assert.equal(roundEnvironment(base, 7).mutatorName, first.mutatorName)
  assert.equal(roundEnvironment(base, 5).modeConfig.zoneShrinkRate, 18)
  assert.equal(roundEnvironment(base, 6).modeConfig.mudSpeedScale, .22)
  const history: RoundSummary = { ...first, phase: 'evolution', round: 1, folder: '', matches: [], metrics: [],
    lounge: [{ ...bots[1], botId: bots[1].id, round: 1, text: '下次我来截击' }],
    iterations: [], playedVersion: 1, outputVersion: 2, battleChatter: [] }
  const prompt = buildFeedbackPrompt(base, bots[0], '', [history], data)
  for (const term of ['分地图战绩', '两两交手矩阵', '环境与参数变更', 'maxHp 210 → 100', '重甲近战', '迷雾雷达',
    '下次我来截击', '## 赛后发言', '致命瞬间', '折射密室', 'arena.tiles', 'rapidDurationSec', 'zoneMinRadius']) {
    assert.ok(prompt.includes(term), term)
  }
  assert.doesNotMatch(prompt, /bulletSpeed 610 → 360/)
  assert.equal(extractResponse('## 复盘与思考\n绕行\n## 赛后发言\n你好！\n```js\n()=>({})\n```').speech, '你好！')
})

test('多协议逐行回调，调度日志按新增字节读取，跨汉字和重试不重复', t => {
  const chunks: LiveStreamChunk[] = []
  const stream = lineStream(event => chunks.push(event))
  const lines = [
    { type: 'thread.started' },
    { event: { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: '研判' } } },
    { choices: [{ delta: { content: '方案' } }] },
    { type: 'item.started', item: { type: 'command_execution' } },
    { type: 'error', error: { message: '测试异常' } },
    { type: 'result', result: '方案' },
  ].map(e => JSON.stringify(e)).join('\r\n')
  for (const byte of Buffer.from(lines)) stream.write(Buffer.from([byte]))
  stream.end()
  assert.deepEqual(chunks.map(e => e.kind), ['status', 'thinking', 'text', 'tool', 'error'])
  assert.equal(chunks[1].text, '研判')
  const root = mkdtempSync(join(tmpdir(), 'league-tail-'))
  t.after(() => rmSync(root, { recursive: true }))
  const tail = dispatchReader(root, event => chunks.push(event))
  tail()
  const run = join(root, '20261223-121212-42')
  mkdirSync(run)
  const file = join(run, 'attempt-1.events.jsonl')
  const bytes = Buffer.from('{"type":"item.completed","item":{"type":"reasoning","text":"换位"}}\n')
  writeFileSync(file, bytes.subarray(0, -6))
  tail()
  assert.equal(chunks.length, 5)
  appendFileSync(file, bytes.subarray(-6))
  tail()
  tail()
  assert.deepEqual(chunks[5], { kind: 'thinking', text: '换位' })
  writeFileSync(join(run, 'attempt-2.events.jsonl'), '{"type":"item.completed","item":{"type":"agent_message","text":"完成"}}')
  tail(true)
  assert.equal(chunks.length, 7)
  assert.equal(readDispatch(root, '', '').responseText, '完成')
})

test('全部模式演练流完整可编译，发言与输出一致', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'league-modes-'))
  t.after(() => rmSync(dir, { recursive: true }))
  for (const mode of Object.keys(gameModes) as (keyof typeof gameModes)[]) {
    const chunks: LiveStreamChunk[] = []
    const settings = { ...config, mode }
    const prompt = buildFeedbackPrompt(settings, bots[0], '', [])
    const result = await iterate(settings, { ...config.competitors[0], adapter: 'mock' }, join(dir, mode), 0,
      prompt, '', '', { fastMock: true, onStream: e => chunks.push(e) })
    assert.equal(result.iteration.fallback, false, result.iteration.error)
    const text = chunks.filter(e => e.kind === 'text').map(e => e.text).join('')
    assert.ok(chunks.filter(e => e.kind === 'thinking').length > 1)
    assert.equal(extractResponse(text).code, result.code)
    assert.equal(chunks.at(-1)?.text, result.speech)
    assert.equal(chunks.at(-1)?.kind, 'speech')
    assert.ok(result.speech.includes(mode === 'mutator' ? '高速折射' : gameModes[mode].name))
  }
})

test('直播 API 与 SSE 串行开赛、快照重连、归档、实录写入及中途停止', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-live-'))
  const directory = join(root, 'seasons')
  const hub = new LiveHub()
  const handler = leagueMiddleware(directory, hub)
  const streams: ServerResponse[] = []
  t.after(() => {
    hub.stop()
    for (const stream of streams) stream.emit('close')
    rmSync(root, { recursive: true })
  })
  async function request(path: string, method = 'GET', input?: unknown, expected = 200) {
    const req = Object.assign(Readable.from(input ? [JSON.stringify(input)] : []),
      { method, url: '/api/league/' + path, headers: {} }) as IncomingMessage
    const packets: string[] = []
    let status = 0, body = ''
    const res = Object.assign(new EventEmitter(), {
      writeHead(code: number, headers: Record<string, string>) {
        status = code
        if (path === 'live/stream') assert.match(headers['Content-Type'], /text\/event-stream/)
      },
      write(chunk: string) { packets.push(chunk) },
      end(text: string) { body = text },
    }) as ServerResponse
    await handler(req, res, () => assert.fail(path))
    assert.equal(status, expected, body)
    if (path === 'live/stream') {
      streams.push(res)
      return packets
    }
    return JSON.parse(body)
  }
  async function settled() {
    for (let i = 0; i < 500 && hub.state.running; i++) await delay(10)
    assert.equal(hub.state.running, false)
    return request('live/state')
  }
  const original = await request('config')
  const agents = [original.competitors[1].id, original.competitors[3].id]
  const { results } = await request('doctor', 'POST', { agents, mock: true })
  assert.deepEqual(results.map((r: { botId: string }) => r.botId), agents)
  assert.ok(results.every((r: { ok: boolean; durationMs: number }) => r.ok && r.durationMs >= 0))
  await request('doctor', 'POST', { agents: ['无此选手'], mock: true }, 400)
  await request('live/start', 'POST', { schedule: ['bad'] }, 400)
  await request('config', 'PUT', { ...original, matches: -1 }, 400)
  await request('config', 'PUT', { ...original, competitors: [{ ...original.competitors[0], binary: '/tmp/x' }] }, 400)
  await request('config', 'PUT', { ...original, maxTicks: 6, matches: 1 })
  assert.equal((await request('config')).maxTicks, 6)
  assert.equal((await request('live/state')).status, 'idle')
  const events: string[] = await request('live/stream')
  assert.match(events[0], /^event: snapshot/)
  await request('live/start', 'POST', { mode: 'unknown' }, 400)
  await request('live/start', 'POST', { rules: { cooldown: 0 } }, 400)
  const options = { season: '比赛', mode: 'ricochet', agents: ['gpt-6-3-astra', 'doubao-2-2-turbo'], mock: true, fastMock: true,
    rounds: 1, matches: 1, rules: { damage: 16, bounces: 5 } }
  await request('live/start', 'POST', options, 202)
  await request('live/start', 'POST', options, 409)
  const active = await request('live/state')
  assert.equal(active.running, true)
  assert.equal(active.activeBotId, 'gpt-6-3-astra')
  const reconnect: string[] = await request('live/stream')
  assert.ok(reconnect[0].includes('"activeBotId":"gpt-6-3-astra"'))
  await request('config', 'PUT', { ...original, maxTicks: 6, matches: 1, rules: { ...original.rules, tankSpeed: 131 } })
  const final = await settled()
  assert.equal(final.status, 'finished')
  assert.equal(final.standings.length, 2)
  assert.equal(final.mock, true)
  assert.deepEqual(final.competitors.map((c: Bot) => c.id), options.agents)
  assert.equal(final.compilation.botId, 'doubao-2-2-turbo')
  assert.equal(final.compilation.folder, 'rounds/round-01')
  assert.equal(final.compilation.matches, 1)
  assert.equal(final.compilation.fallback, false)
  assert.ok(final.text.includes('## 赛后发言'))
  const notices = events.filter(s => s.startsWith('event: notice')).map(s => JSON.parse(s.split('data: ')[1]))
  assert.equal(notices.filter(s => s.type === 'compile').length, 4)
  assert.equal(notices.filter(s => s.type === 'match').length, 2)
  assert.ok(notices.some(s => s.type === 'environment' && s.delta.some((d: { key: string }) => d.key === 'tankSpeed')))
  assert.equal(final.standings[0].matches, 2)
  assert.deepEqual(final.replays.map((r: {folder: string}) => r.folder), ['rounds/round-01', 'verification'])
  assert.deepEqual(events.filter(e => e.startsWith('event: match')).map(e => JSON.parse(e.split('data: ')[1]).replay), final.replays)
  const snapshot = await request('live/stream')
  assert.deepEqual(JSON.parse(snapshot[0].split('data: ')[1]).replays, final.replays)
  for (const tag of ['event: match', 'event: chatter', 'event: lounge', '"kind":"thinking"', '"kind":"text"', '"kind":"speech"']) {
    assert.ok(events.some(s => s.includes(tag)), tag)
  }
  const messages = events.filter(s => s.startsWith('event: stream')).map(s => JSON.parse(s.split('data: ')[1]))
  const order = messages.map(e => e.botId).filter((id, i) => !i || messages[i - 1].botId !== id)
  assert.deepEqual(order, ['gpt-6-3-astra', 'doubao-2-2-turbo', 'gpt-6-3-astra', 'doubao-2-2-turbo'])
  const path = 'seasons/比赛'
  const { season } = await request(path)
  assert.equal(season.rounds[1].rules.damage, 16)
  assert.ok(season.rounds[1].environmentDelta.some((d: {key: string}) => d.key === 'tankSpeed'))
  assert.equal(season.rounds[1].rules.tankSpeed, 131)
  assert.equal(season.rounds[1].rules.bounces, 5)
  assert.equal(season.rounds[1].lounge.length, 2)
  const agent = await request(path + '/agent?folder=rounds/round-01&agent=gpt-6-3-astra')
  assert.match(agent.prompt, /赛前规则简报 · 第 2 轮（终局验证）/)
  assert.doesNotMatch(agent.prompt, /tankSpeed 105 → 131/)
  assert.equal(agent.meta.speech, season.rounds[1].lounge[0].text)
  assert.ok(agent.prompt.includes(season.rounds[0].lounge[1].text))
  assert.equal(agent.meta.fallback, false)
  assert.notEqual(agent.botCode, agent.playedCode)
  assert.deepEqual(JSON.parse(readFileSync(join(directory, '比赛/rounds/round-01/lounge.json'), 'utf8')), season.rounds[1].lounge)
  await request(path + '/chronicle', 'PUT', { chronicle: '# 新实录' })
  assert.equal((await request(path)).chronicle, '# 新实录')
  const suffix = '\n## [终局验证](verification/round-summary.md)\n'
  appendFileSync(join(directory, '比赛/observer-chronicle.md'), suffix)
  const saved = await request(path + '/chronicle', 'PUT', { base: '# 新实录', chronicle: '# 编辑稿' })
  assert.equal(saved.chronicle, '# 编辑稿' + suffix)
  await request(path + '/chronicle', 'PUT', { base: '# 新实录', chronicle: '# 过期草稿' }, 409)
  assert.equal((await request(path)).chronicle, saved.chronicle)
  await request('seasons/%2e%2e/chronicle', 'PUT', { chronicle: '越界' }, 400)
  await request('live/start', 'POST', { ...options, season: '中断', fastMock: false }, 202)
  await request('live/stop', 'POST')
  assert.equal((await settled()).status, 'stopped')
  assert.ok((await request('seasons/中断')).season.stoppedAt)
  await request('live/resume', 'POST', { season: '比赛' }, 400)
  await request('live/resume', 'POST', { season: '中断' }, 202)
  assert.equal(hub.state.seasonId, '中断')
  await request('live/stop', 'POST')
  await settled()
  const kit = await request(path + '/export-video-kit', 'POST')
  assert.equal(kit.cards, 5)
  assert.match(kit.path, /video-kit$/)
  assert.ok(events.some(e => e.includes('"thinkingSource":"explicit_reflection"')))
})

test('新录像逐帧定位战斗事件，旧录像恢复开火与履带，倒拖无残留', async () => {
  const driver = { ...bots[0], code: '()=>({move:1, fire:true})' }
  await runRoundMatches({ ...config, mapIndices: [emptyMap], matches: 1, maxTicks: 50 }, [driver], 1, data => {
    const shot = data.effects!.find(e => e.kind === 'shot')!
    assert.ok(shot)
    const seek = replayWorld(data)
    const at = (tick: number) => seek(frameAt(data.frames, tick), tick)
    assert.deepEqual(at(shot.tick - .1).effects, [])
    assert.deepEqual(at(shot.tick).effects, [shot])
    assert.ok(at(shot.tick).tracks.length)
    assert.equal(data.frames.length, data.durationTicks + 1)
    assert.ok(data.tracks?.length)
    for (const [i, frame] of data.frames.entries()) {
      assert.equal(frame.tick, i)
      const w = at(i)
      assert.equal(w.tanks[0].trackDistance, frame.tanks[0][15])
      assert.equal(w.tanks[0].recoil, frame.tanks[0][17])
      assert.deepEqual(w.tracks, data.tracks.filter(p => p.tick <= i))
      assert.equal(w.bullets[0]?.life, frame.bullets[0]?.[6])
    }
    const x = at(.5).tanks[0].x
    assert.ok(Math.abs(x - (data.frames[0].tanks[0][1] + data.frames[1].tanks[0][1]) / 2) < .001)
    const legacy = replayWorld({ ...data, effects: undefined, tracks: undefined,
      frames: data.frames.map(f => ({ ...f, tanks: f.tanks.map(t => t.slice(0, 13) as ReplayFrame['tanks'][number]) })) })
    for (const read of [legacy, seek]) {
      const last = read(data.frames.length - 1)
      assert.ok(last.effects.some(e => e.kind === 'shot'))
      assert.ok(last.tanks[0].trackDistance > 0)
      assert.deepEqual(read(0).effects, [])
      assert.deepEqual(read(0).tracks, [])
      assert.equal(read(0).tanks[0].trackDistance, 0)
    }
  })
})

test('维修跳字记录实际恢复量，护盾拦截与砖墙破碎各触发一次', () => {
  const w = makeWorld(blank())
  const a = spawn(w, bots[0], defaults, { x: 100, y: 100 })!
  const b = spawn(w, bots[1], defaults, { x: 160, y: 100 })!
  a.hp = 71
  w.pickups.push({ type: 'heal', x: a.x, y: a.y })
  a.turretAngle = 0
  a.cooldown = 0
  b.shield = true
  const fire = new Map([[a.id, { fire: true }]])
  for (let i = 0; i < 6; i++) step(w, defaults, fire)
  assert.deepEqual(w.effects.map(e => e.kind), ['shot', 'pickup', 'shield'])
  const pickup = w.effects[1]
  assert.ok(pickup.kind === 'pickup' && pickup.heal === 29)
  assert.equal(b.hp, b.maxHp)
  paint(w, 3, 2, 2)
  a.cooldown = 0
  w.durability[2][3] = 1
  step(w, defaults, fire)
  assert.equal(w.effects.at(-1)?.kind, 'break')
})

test('正式阵容精确匹配 13 款模型、涂装与四组 CLI 配额', () => {
  const { competitors } = validateConfig(structuredClone(config))
  assert.deepEqual(competitors.map(c => [c.id, c.name, c.adapter, c.model, c.effort]), [
    ['gpt-6-3-astra', 'GPT-6.3 Astra', 'codex', 'gpt-6.3-astra', 'high'],
    ['gpt-6-2-sol', 'GPT-6.2 Sol', 'codex', 'gpt-6.2-sol', 'high'],
    ['gemini-neon', 'Gemini Neon', 'agy', 'gemini-4-neon-high', undefined],
    ['gemini-helium', 'Gemini Helium', 'agy', 'gemini-helium-high', undefined],
    ['doubao-2-2-turbo', 'Doubao 2.2 Turbo', 'doubao', 'seed-2-2-preview', 'high'],
    ['kimi-k3-1-pro', 'Kimi K3.1 Pro', 'doubao', 'person-kimi-k3-1-pro-261111', 'high'],
    ['kimi-k3-2-flash', 'Kimi K3.2 Flash', 'doubao', 'person-kimi-k3-2-flash', 'high'],
    ['deepseek-v4-1-flash', 'DeepSeek V4.1 Flash', 'doubao', 'person-deepseek-v4-1-flash-261017', 'high'],
    ['hy-4', 'HY 4', 'codebuddy', 'hy4std', undefined],
    ['hy-4-flash', 'HY 4 Flash', 'codebuddy', 'hy4flash', undefined],
    ['minimax-m4', 'MiniMax M4', 'codebuddy', 'minimax-m4', undefined],
    ['qwen-4-max', 'Qwen 4 Max', 'codebuddy', 'qwen4-max', undefined],
    ['glm-5-4', 'GLM 5.4', 'codebuddy', 'glm-5.4', undefined],
  ])
  assert.ok(competitors.every(c => c.enabled))
  assert.equal(new Set(colors).size, 13)
  assert.deepEqual(competitors.map(c => c.color), colors)
  assert.deepEqual(['codex', 'agy', 'doubao', 'codebuddy'].map(id => competitors.filter(c => c.adapter === id).length), [2, 2, 4, 5])
})

test('五张固定地图与全部模式下 13 车原位出生，无卡墙、无重叠并持续交火', () => {
  for (let index = 0; index < randomMap; index++) {
    const grid = makeMap(index)
    for (const p of spawns) {
      assert.equal(grid[Math.floor(p.y / TILE)][Math.floor(p.x / TILE)], 0)
      assert.equal(walls(grid, p, RADIUS + 3, false), false)
    }
    for (const mode of Object.keys(gameModes) as (keyof typeof gameModes)[]) {
      const { rules, modeConfig } = modeSettings(mode, 1)
      const w = makeWorld(grid, mode, modeConfig)
      const commands = new Map<number, Command>()
      const bossSeat = mode === 'boss' ? index : undefined
      for (const [i, bot] of bots.entries()) {
        const point = startPoint(i, bots.length, index, bossSeat)
        const t = spawn(w, bot, rules, point, i === bossSeat)!
        assert.deepEqual({ x: t.x, y: t.y }, point, presets[index] + mode)
        assert.ok(w.tanks.every(b => b === t || Math.hypot(b.x - t.x, b.y - t.y) >= b.radius + t.radius))
        commands.set(t.id, { move: .65, turn: i % 2 ? .3 : -.3, fire: true })
      }
      assert.equal(w.tanks.length, 13)
      if (mode === 'boss') assert.equal(w.tanks.filter(t => t.role === 'hunter').length, 12)
      for (let tick = 0; tick < 180; tick++) {
        step(w, rules, commands)
        for (const t of w.tanks) {
          assert.ok(Number.isFinite(t.x + t.y + t.hp + t.angle))
          assert.ok(!walls(w.grid, t, t.radius - 1e-6, false), presets[index] + mode + ' ' + t.id)
        }
      }
      assert.ok(w.effects.some(e => e.kind === 'shot'))
      assert.equal(w.tick, 180)
    }
  }
})

test('14 席中心对称、远离道具且半径均衡，常规模式完整轮转', () => {
  assert.equal(spawns.length, 14)
  const radii = spawns.map(p => distance(p, { x: WIDTH / 2, y: HEIGHT / 2 }))
  assert.ok(Math.max(...radii) - Math.min(...radii) <= 120)
  const items = [...startingItems('ffa'), ...startingItems('boss')]
  for (const [i, p] of spawns.entries()) {
    assert.deepEqual(spawns[i ^ 1], { x: WIDTH - p.x, y: HEIGHT - p.y })
    assert.ok(items.every(item => distance(p, item) >= 100))
    assert.ok(spawns.every((q, j) => i === j || distance(p, q) >= 120))
    if (i < 12) assert.ok(spawns.slice(0, 12).some(q => q.x === WIDTH - p.x && q.y === p.y))
  }
  for (let count = 2; count <= spawns.length; count++) {
    for (let i = 0; i < count; i++) {
      const visits = Array.from({ length: count }, (_, n) => startPoint(i, count, n))
      assert.equal(new Set(visits).size, count)
      assert.ok(visits.every((p, j) => distance(p, visits[(j + 1) % count]) >= 250))
    }
  }
})

test('任意轮庄顺序都压紧联军席位并逐局轮转，13 车每局占满四向对称环', () => {
  for (const count of [2, 3, 4, 8, 12, 13]) {
    const seats = Array.from({ length: count }, (_, i) => i)
    for (const turn of seats) {
      const boss = count - 1 - turn
      const match = turn + 17
      assert.deepEqual(startPoint(boss, count, match, boss), { x: WIDTH / 2, y: HEIGHT / 2 })
      const ring = seats.filter(i => i !== boss).map(i => startPoint(i, count, match, boss))
      assert.deepEqual(new Set(ring), new Set(spawns.slice(0, count - 1)))
      ring.forEach((p, i) => assert.equal(p, spawns[(i + match) % (count - 1)]))
      if (count === 13) for (const right of [true, false]) for (const lower of [true, false]) {
        assert.equal(ring.filter(p => (p.x > WIDTH / 2) === right && (p.y > HEIGHT / 2) === lower).length, 3)
      }
    }
  }
})

test('13 车清场后第六名靠击杀与真实伤害超过第五名，末五名无名次分', () => {
  const w = makeWorld(blank())
  const tanks = bots.map((bot, i) => spawn(w, bot, defaults, spawns[i])!)
  for (const t of tanks.slice(1)) t.hp = 0
  tanks[5].kills = 3
  const damage = new Map([[tanks[4], 50], [tanks[5], 300]])
  const { rows } = standings(w, t => 100 - t.id, defaults, t => damage.get(t) ?? 0)
  assert.deepEqual(rows.map(r => r.points), [12, 8, 6, 4, 3.5, 14, 1, 1, 0, 0, 0, 0, 0])
  assert.equal(rows[5].damageDealt, 300)
})

test('四车局末名归零后平分并列位置，合计后再取两位小数', () => {
  const w = makeWorld(blank())
  const [a, ...rest] = bots.slice(0, 4).map((bot, i) => spawn(w, bot, defaults, spawns[i])!)
  for (const t of rest) t.hp = 0
  const { rows } = standings(w, () => 1, defaults, t => t === a ? -1 : 1.9)
  assert.deepEqual(rows.map(r => [r.rank, r.points]), [[1, 12], [2, 4.69], [2, 4.69], [2, 4.69]])
})

test('13 车完整轮换与名次分、泰坦胜分、联军共享分', async () => {
  const w = makeWorld(blank())
  for (const [i, bot] of bots.entries()) {
    assert.equal(new Set(bots.map((_, n) => startPoint(i, 13, n))).size, 13)
    spawn(w, bot, defaults, spawns[i])!.hp -= i
  }
  assert.deepEqual(standings(w, () => 0).rows.map(r => r.points), [9, 8, 6, 4, 3, 2, 1, 1, 0, 0, 0, 0, 0])
  const boss = makeWorld(blank(), 'boss')
  for (const [i, bot] of bots.entries()) spawn(boss, bot, defaults, startPoint(i, 13, 0, 0), !i)!.hp = i ? 0 : 100
  assert.equal(standings(boss, () => 0).rows[0].points, 12)
  boss.tanks[0].hp = 0
  boss.tanks[1].hp = 10
  const result = standings(boss, () => 0)
  assert.equal(result.winners.length, 12)
  assert.deepEqual(result.rows.map(r => r.points), [5, ...Array(11).fill(4), 0])
  const data = await runRoundMatches({ ...config, mode: 'boss', maxTicks: 6, matches: 1 }, bots, 13, replay => {
    assert.equal(replay.bots[(12 + replay.matchIndex - 1) % 13].role, 'boss')
    assert.equal(replay.totalMatches, 13)
    assert.equal(replay.mapIndex, 0)
    assert.equal(replay.frames[0].tanks.length, 13)
  })
  assert.equal(data.metrics.length, 13)
  assert.equal(data.matches.length, 13)
  assert.equal(data.pointScale, undefined)
  checkRoundPool(data)
  assert.ok(data.metrics.every(m => m.roleStats.bossMatches === 1 && m.roleStats.hunterMatches === 12))
})

test('13 车模拟赛完成一轮两局与终局验证，全员编译通过且无回退和脚本错误', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-12-'))
  t.after(() => rmSync(root, { recursive: true }))
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, maxTicks: 120 }))
  const dir = join(root, 'seasons')
  await runSeason({ season: 'smoke-12', rounds: 1, matches: 2, mock: true, evalOnly: false }, dir)
  const season = JSON.parse(readFileSync(join(dir, 'smoke-12/season.json'), 'utf8'))
  assert.ok(season.finishedAt)
  const rounds: RoundSummary[] = season.rounds
  assert.deepEqual(rounds.map(r => r.phase), ['seed', 'evolution', 'verification'])
  for (const r of rounds) {
    assert.equal(r.iterations.length, r.phase === 'verification' ? 0 : 13)
    for (const it of r.iterations) {
      assert.ok(!it.fallback && !it.error)
      const file = join(dir, 'smoke-12', r.folder, 'agents', it.botId, 'meta.json')
      assert.equal(JSON.parse(readFileSync(file, 'utf8')).compiled, true)
    }
    assert.equal(r.matches.length, r.phase === 'seed' ? 0 : 2)
    assert.ok(r.matches.every(m => m.standings.length === 13))
    assert.ok(r.metrics.every(m => !m.errors.length && Object.keys(m.headToHead).length === 12))
  }
})

test('四家原生协议、400 KiB 字节边界与回显去重，思考来源和用量单独传递', () => {
  const input: AdapterInput = {
    competitor: { ...config.competitors[0], binary: '/agy', adapter: 'agy', model: '模型', effort: 'high' },
    prompt: '测试', workspaceDir: '/场地', promptFile: '/题面', timeoutMs: 1000,
  }
  assert.deepEqual(commandFor(input, '/输出'), ['/agy', '--output-format', 'stream-json', '--disable-slash-commands',
    '--sandbox', '--model', '模型', '--effort', 'high', '--print', '测试'])
  assert.equal(stdinFor(input), '')
  input.prompt = 'a'.repeat(400 * 1024)
  assert.equal(commandFor(input, '/输出').at(-1), input.prompt)
  input.prompt += '汉字\n第二行'
  const args = commandFor(input, '/输出')
  assert.deepEqual(args.slice(-3), ['--input-format', 'stream-json', '--print'])
  assert.ok(!args.includes(input.prompt))
  assert.equal(stdinFor(input).split('\n').length, 2)
  assert.equal(JSON.parse(stdinFor(input)).message.content, input.prompt)
  const agy = [
    { type: 'step_update', text_delta: '首' },
    { type: 'step_update', text_delta: '杀', usage: { thinking_tokens: 112 } },
    { type: 'result', response: '首杀', usage: { output_tokens: 2 } },
  ].map(e => JSON.stringify(e)).join('\n')
  const parsed = parseStream(agy)
  assert.equal(parsed.responseText, '首杀')
  assert.equal(parsed.thinkingTokens, 112)
  assert.equal(parsed.thinkingSource, 'none')
  const stream: LiveStreamChunk[] = []
  const decoder = lineStream(e => stream.push(e))
  decoder.write(Buffer.from(agy))
  decoder.end()
  assert.equal(stream.filter(e => e.kind === 'text').map(e => e.text).join(''), '首杀')
  assert.ok(stream.some(e => e.thinkingTokens === 112))
  assert.equal(parseStream('{"step_update":{"text_delta":"增量"}}').responseText, '增量')
  assert.equal(parseStream('{"result":{"response":"原生结果"}}').responseText, '原生结果')
  const doubao = [
    { type: 'stream_event', event: { delta: { thinking_delta: '预判' } } },
    { type: 'stream_event', event: { delta: { type: 'text_delta', text: '侧' } } },
    { type: 'stream_event', event: { delta: { text_delta: '移' } } },
  ].map(e => JSON.stringify(e)).join('\n')
  assert.equal(parseStream(doubao).responseText, '侧移')
  const reply = parseStream(doubao + '\n{"type":"result","result":{"content":[{"type":"text","text":"侧移！"}]}}', '[cli-chat] 诊断')
  assert.equal(reply.responseText, '侧移！')
  assert.equal(reply.thinkingText, '预判')
  assert.match(reply.rawStream, /cli-chat/)
  const buddy = parseStream('{"message":{"content":[{"type":"thinking","thinking":"绕行"},{"type":"text","text":"左转"}]}}')
  assert.equal(buddy.thinkingSource, 'raw_cot')
  assert.equal(buddy.thinkingText, '绕行')
  const codex = parseStream('{"type":"turn.completed","usage":{"reasoning_output_tokens":1234}}')
  assert.equal(codex.thinkingTokens, 1234)
  assert.equal(codex.thinkingSource, 'none')
  assert.equal(parseStream('## 复盘与思考\n卡墙率上升').thinkingSource, 'explicit_reflection')
})

function fixtureReply(responseText: string, exitCode = 0): AdapterResult {
  return { commandLine: '模拟命令', durationMs: 3, responseText, exitCode, thinkingText: '',
    rawStream: JSON.stringify({ type: 'result', result: responseText }) + '\n' }
}

test('隔离目录写入两份只读车手须知与完整规则，瞬时失败恰好退避一次，取消立即终止', async () => {
  const c = config.competitors[0]
  const prompt = buildFeedbackPrompt(config, bots[0], '', [])
  assert.match(prompt, /车手须知/)
  assert.doesNotMatch(prompt, /委任状|总师|先热热身|赛场见真章/)
  assert.match(prompt, /12 位车手/)
  assert.match(prompt, /arena.tiles/)
  let count = 0
  const result = await invoke(c, prompt, 1000, 12, { retryDelayMs: 1, adapter: async input => {
    count++
    for (const file of ['AGENTS.md', 'CLAUDE.md', 'prompt.md']) {
      const path = join(input.workspaceDir, file)
      assert.equal(statSync(path).mode & 0o777, 0o400)
      const text = readFileSync(path, 'utf8')
      assert.ok(text.includes(c.id))
      assert.ok(text.includes('notes.md'))
      assert.ok(text.includes('## 赛后发言'))
      if (file === 'prompt.md') assert.equal(text, prompt)
    }
    return count === 1 ? fixtureReply('429 rate limited', 1) : fixtureReply('恢复正常')
  } })
  assert.equal(result.responseText, '恢复正常', result.error)
  assert.equal(count, 2)
  assert.deepEqual(result.rawStream.trim().split('\n').map(s => JSON.parse(s).type), ['result', 'retry', 'result'])
  const abort = new AbortController()
  await assert.rejects(invoke(c, prompt, 1000, 12, { signal: abort.signal, adapter: async () => {
    abort.abort()
    return fixtureReply('', 1)
  } }), /abort/i)
})

test('现场急救带错误栈与失败代码，成功替换，二修失败和缺块均只修一次', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'league-fix-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const c = config.competitors[0], before = '()=>({move:-1})'
  const fixed = '```js\n()=>({fire:true})\n```'
  for (const [index, bad] of ['```js\n()=>{ throw Error("现场异常") }\n```', '```js\nfunction think(\n```', ''].entries()) {
    const folder = join(dir, String(index)), prompts: string[] = []
    const success = index !== 1
    const result = await iterate(config, c, folder, 1, '车手须知', before, '原笔记', {
      adapter: async input => {
        prompts.push(input.prompt)
        return fixtureReply(prompts.length === 1 ? '## 复盘与思考\n卡墙过多\n' + bad : success ? fixed : bad)
      },
    })
    assert.equal(prompts.length, 2)
    assert.match(prompts[1], [/现场异常[\s\S]+at /, /SyntaxError/, /没有完整的 JavaScript/][index])
    assert.ok(prompts[1].includes(bad ? extractResponse(bad).code.trim() : '卡墙过多'))
    assert.equal(result.iteration.fallback, !success)
    assert.equal(result.code, success ? extractResponse(fixed).code : before)
    const meta = JSON.parse(readFileSync(join(folder, 'meta.json'), 'utf8'))
    assert.equal(meta.fixAttempted, true)
    assert.equal(meta.fixSucceeded, success)
    assert.equal(meta.thinkingSource, 'explicit_reflection')
    assert.match(readFileSync(join(folder, 'response.md'), 'utf8'), /卡墙过多[\s\S]+现场编译急救[\s\S]+急救回复/)
    assert.equal(readFileSync(join(folder, 'raw-stream.jsonl'), 'utf8').trim().split('\n').length, 3)
  }
})

test('体检严格按配置顺序、仅勾选项、支持逐项取消，无真实 CLI 调用', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-doctor-'))
  t.after(() => rmSync(root, { recursive: true }))
  const dir = join(root, 'seasons')
  const agents = [bots[3].id, bots[0].id]
  const results = await runDoctor({ mock: true, agents }, dir)
  assert.deepEqual(results.map(r => r.botId), agents.reverse())
  assert.ok(results.every(r => r.ok && r.adapter === 'mock' && r.thinkingSource === 'none' && r.snippet.length === 10))
  const cancel = new AbortController()
  let seen = 0
  await assert.rejects(runDoctor({ mock: true, signal: cancel.signal, onResult() { seen++; cancel.abort() } }, dir), /abort/i)
  assert.equal(seen, 1)
})

test('混合赛程两次中断后 CLI --resume 恢复局次、选手与终局，导出可追溯视频素材', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-resume-'))
  t.after(() => rmSync(root, { recursive: true }))
  const directory = join(root, 'league/seasons'), dir = join(directory, 'mix')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(root, 'league/config.json'), JSON.stringify({ ...config, maxTicks: 60, matches: 2, competitors: config.competitors.slice(0, 3) }))
  const hub = new LiveHub()
  const options = { season: 'mix', rounds: 2, schedule: ['ffa','ricochet','boss'] as LeagueConfig['schedule'],
    fastMock: true, mock: true, evalOnly: false }
  const read = (p: string) => readFileSync(join(dir, p), 'utf8')
  const season = (): Season => JSON.parse(read('season.json'))
  const original = hub.result.bind(hub)
  hub.result = (match, restore, meta) => {
    original(match, restore, meta)
    if (!restore && hub.state.round === 1 && match.matchIndex === 1) hub.stop()
  }
  await runSeason(options, directory, hub)
  assert.ok(season().stoppedAt)
  const files = ['rounds/round-00/round-summary.md', 'rounds/round-01/replays/match-01.json']
  const saved = (p: string) => [statSync(join(dir,p)).mtimeMs, read(p)]
  const snapshot = files.map(saved)
  const resume = new LiveHub()
  const update = resume.update.bind(resume)
  resume.update = patch => {
    update(patch)
    if (patch.compilation?.round === 2 && patch.compilation.botId === bots[0].id) resume.stop()
  }
  await runSeason({ ...options, resume: true }, directory, resume)
  assert.ok(season().stoppedAt)
  assert.equal(season().rounds.length, 2)
  assert.deepEqual(files.map(saved), snapshot)
  assert.ok(resume.state.standings.every(s => s.matches === 4))
  assert.deepEqual(resume.state.replays.map(r => [r.round, r.matchIndex, r.mode]), [
    [1, 1, 'ffa'], [1, 2, 'ffa'], [2, 1, 'ricochet'], [2, 2, 'ricochet'],
  ])
  files.push('rounds/round-01/telemetry.json', 'rounds/round-02/telemetry.json', 'rounds/round-02/replays/match-02.json',
    'rounds/round-02/agents/' + bots[0].id + '/meta.json', 'rounds/round-02/agents/' + bots[0].id + '/bot.js')
  const archived = files.map(saved)
  const battles = JSON.parse(read('rounds/round-02/telemetry.json'))
  const stdout = execFileSync(process.execPath, ['--import', import.meta.resolve('tsx'),
    fileURLToPath(new URL('./cli.ts', import.meta.url)), 'run', '--season', 'mix', '--resume'], { cwd: root, encoding: 'utf8' })
  assert.match(stdout, /续跑 mix/)
  assert.doesNotMatch(stdout, /第 1 轮/)
  const done = season()
  assert.ok(done.finishedAt && !done.stoppedAt)
  assert.deepEqual(done.rounds.map(r => r.mode), ['ffa','ffa','ricochet','boss'])
  assert.deepEqual(done.rounds.map(r => r.phase), ['seed','evolution','evolution','verification'])
  assert.ok(done.rounds[2].environmentDelta.some(d => d.key === 'mode' && d.from === 'ffa' && d.to === 'ricochet'))
  assert.equal(done.rounds[2].iterations.length, 3)
  assert.equal(new Set(done.rounds[2].lounge.map(m => m.botId)).size, 3)
  assert.deepEqual(done.rounds.slice(1).map(r => r.matches.length), [2, 2, 3])
  assert.deepEqual(done.rounds[2].metrics, battles.metrics)
  assert.deepEqual(files.map(saved), archived)
  assert.match(read('verification/round-summary.md'), /"key": "mode"/)
  assert.match(read('rounds/round-01/round-summary.md'), /宿敌交手账本与客观荣誉/)
  assert.equal((read('observer-chronicle.md').match(/round-summary.md/g) ?? []).length, 4)
  assert.throws(() => runSeason({ ...options, resume: true }, directory), /已完成/)
  const result = exportVideoKit('mix', directory)
  assert.ok(result.highlights >= 2)
  const highlights = JSON.parse(read('video-kit/highlights.json'))
  assert.equal(highlights.length, result.highlights)
  for (const h of highlights) {
    const replay: ReplayData = JSON.parse(read(h.replay))
    assert.equal(h.matchIndex, replay.matchIndex)
    assert.ok(h.startSec >= 0 && h.endSec <= replay.durationTicks / 60 && h.endSec > h.startSec)
    assert.ok(h.summary && h.botIds.length && h.category !== '原生 CoT 碎碎念')
    assert.ok(read(h.source))
  }
  const srt = read('video-kit/subtitles.srt')
  assert.match(srt, /无线电/)
  assert.match(srt, /赛后发言/)
  const cues = srt.trim().split('\n\n')
  assert.equal(cues.length, result.subtitles)
  cues.forEach((cue, i) => {
    assert.equal(cue.split('\n')[0], String(i + 1))
    assert.match(cue.split('\n')[1], /^\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}$/)
  })
  const manifest = read('video-kit/edit-manifest.md')
  assert.ok(manifest.includes(highlights[0].summary))
  for (const name of ['leaderboard', 'evolution-curve', 'top-diffs', 'quotes', 'capability-evolution']) {
    const path = 'cards/' + name + '.svg'
    const svg = read('video-kit/' + path)
    assert.ok(manifest.includes(path))
    assert.match(svg, /^<svg .*width="1920" height="1080"[\s\S]*<text [\s\S]*<\/svg>\s*$/)
    assert.doesNotMatch(svg, /NaN|undefined/)
  }
  const dataset = JSON.parse(read('video-kit/evolution-dataset.json'))
  assert.equal(dataset.competitors.length, 3)
  assert.equal(dataset.progression.length, 3)
  assert.ok(read('video-kit/thinking-expression-archive.md').includes('模型思考与表达全纪录'))
})

test('原生思考与手记并存时，归档、直播和七类高光分别保留证据，不混入模拟推演', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'league-kit-'))
  t.after(() => rmSync(directory, { recursive: true }))
  const root = join(directory, 'facts')
  const [a, b] = config.competitors
  const hub = new LiveHub()
  const bot = { ...a, adapter: 'codebuddy' as const }
  const agent = join(root, 'rounds/round-01/agents', bot.id)
  const reply = '## 复盘与思考\n弹道受阻\n```js\n()=>({})\n```'
  const stdout = JSON.stringify({ type: 'assistant', usage: { thinking_tokens: 32 }, message: { content: [
    { type: 'thinking', thinking: '侧翼还有空位' }, { type: 'text', text: reply },
  ] } })
  await iterate(config, bot, agent, 1, '复盘', '()=>({})', '', {
    adapter: async () => ({ ...fixtureReply(reply), ...parseStream(stdout) }), onStream: event => hub.stream(event),
  })
  assert.equal(hub.state.thinkingSource, 'raw_cot')
  assert.equal(hub.state.thinkingTokens, 32)
  assert.equal(hub.state.thinking, '侧翼还有空位')
  assert.equal(hub.state.text, reply)
  assert.equal(readFileSync(join(agent, 'reflection.md'), 'utf8').trim(), '弹道受阻')
  const rounds = [1, 2].map(round => {
    const folder = 'rounds/round-0' + round
    const path = join(root, folder)
    mkdirSync(join(path, 'replays'), { recursive: true })
    const match = { matchIndex: 1, winnerBotIds: [a.id], durationTicks: 300 }
    const tape = { ...match, mapName: '靶场', bots: [
      { ...a, tankId: 1 }, { ...b, tankId: 2, role: round === 2 ? 'boss' : 'normal' },
    ], frames: [] }
    const telemetry = {
      battleChatter: [{ botId: b.id, name: b.name, matchIndex: 1, tick: 20, text: '我必胜' }],
      deathMoments: { [b.id]: [{ matchIndex: 1, tick: 200, cause: '炮击', killerId: a.id, bounces: 1, firstKill: true }] },
    }
    writeFileSync(join(path, 'replays/match-01.json'), JSON.stringify(tape))
    writeFileSync(join(path, 'telemetry.json'), JSON.stringify(telemetry))
    return { round, folder, matches: [match], mode: round === 1 ? 'ffa' : 'boss',
      environmentDelta: round === 2 ? [{ key: 'mode', from: 'ffa', to: 'boss' }] : [],
      metrics: [a,b].map((c,i) => ({ botId: c.id, rank: i ? round : 3 - round, kills: 1-i, wins: 1-i, points: 2-i })) }
  })
  writeFileSync(join(root, 'season.json'), JSON.stringify({ id: 'facts', rounds, config: { competitors: [bot, b] } }))
  const { path } = exportVideoKit('facts', directory)
  const events: { category: string; source: string; summary: string }[] = JSON.parse(readFileSync(join(path, 'highlights.json'), 'utf8'))
  assert.equal(new Set(events.map(e => e.category)).size, 7)
  const cot = events.find(e => e.category === '原生 CoT 碎碎念')!
  assert.match(cot.summary, /侧翼还有空位/)
  assert.doesNotMatch(cot.summary, /弹道受阻/)
  assert.match(cot.source, /thinking.md$/)
  assert.match(readFileSync(join(path, 'subtitles.srt'), 'utf8'), /首杀/)
})

test('正式赛 0 表示不限时，正常命令可结束，手动停止立即中断，正超时仍生效', async () => {
  assert.equal(validateConfig(structuredClone(config)).timeoutMs, 0)
  for (const timeoutMs of [-1, .5, Infinity, NaN]) assert.throws(() => validateConfig({ ...config, timeoutMs }), /timeoutMs/)
  assert.equal(validateConfig({ ...config, timeoutMs: 123 }).timeoutMs, 123)
  const run = async (timeout: number, stop = false) => {
    const abort = new AbortController()
    const child = spawnProcess(process.execPath, ['-e', 'setTimeout(() => {}, ' + (stop ? 5000 : 70) + ')'], { detached: true })
    const finish = watchProcess(child.pid!, timeout, abort.signal)
    const closed = once(child, 'close')
    if (stop) abort.abort()
    const [code, signal] = await closed
    return [code, signal, finish()]
  }
  assert.deepEqual(await run(0), [0, null, undefined])
  assert.deepEqual(await run(0, true), [null, 'SIGTERM', '赛季已停止'])
  assert.deepEqual(await run(10), [null, 'SIGTERM', 'CLI 调用超时（10 ms）'])
})

test('长连接残稿和显式超时均只降档急救一次，Kimi Flash 跳过 medium，正常回复不降档', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'league-effort-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const correct = '```js\nfunction think(){return {fire:true}}\n```'
  const partial = '## 复盘与思考\n准备绕后\n```javascript\nfunction think('
  const seed = 'seed-2-2-preview', flash = 'person-kimi-k3-2-flash'
  const cases = [
    [seed, 543277, partial, '', 'medium'],
    [flash, 360000, '## 复盘与思考\n刚开口', '', 'low'],
    [flash, 480000, '', 'CLI 调用超时', 'low'],
    [seed, 480000, 'function think(){', '', 'medium'],
    [seed, 359999, partial, '', 'high'],
    [seed, 540000, correct, '', undefined],
  ] as const
  for (const [i, [model, durationMs, response, error, expected]] of cases.entries()) {
    const c = config.competitors.find(c => c.model === model)!
    const folder = join(dir, String(i)), efforts: string[] = []
    const result = await iterate(config, c, folder, 0, '起跑', '', '', {
      retryDelayMs: 1, adapter: async input => {
        efforts.push(commandFor(input, dir).at(-1)!)
        return efforts.length === 1 ? { ...fixtureReply(response, error ? 1 : 0), durationMs, error: error || undefined }
          : fixtureReply(correct)
      },
    })
    assert.equal(c.effort, 'high')
    assert.deepEqual(efforts, expected ? ['high', expected] : ['high'])
    assert.equal(result.iteration.fallback, false, result.iteration.error)
    const meta = JSON.parse(readFileSync(join(folder, 'meta.json'), 'utf8'))
    const events = readFileSync(join(folder, 'raw-stream.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
    const fallback = expected === 'high' ? undefined : expected
    assert.equal(meta.effortFallback, fallback)
    assert.deepEqual(events.filter(e => e.type === 'effort_fallback').map(e => [e.from, e.to, e.durationMs]),
      fallback ? [['high', fallback, durationMs]] : [])
    assert.equal(events.find(e => e.type === 'compile_fix')?.effort, fallback)
    if (expected) assert.equal(meta.fixSucceeded, true)
  }
})

test('起跑、跨模式和终局简报只预告下一轮环境，逐局列图并按真实帧数计算缩圈', async () => {
  const settings: LeagueConfig = { ...config, schedule: ['ffa', 'ricochet', 'boss', 'mutator', 'ffa'],
    mapIndices: [1, 0, 2], matches: 4, modeConfig: { zoneShrinkRate: 7, zoneDamagePerSec: 11 } }
  const one = await runRoundMatches({ ...settings, maxTicks: 1, matches: 1 }, bots.slice(0, 2), 1, () => {})
  let previous: RoundTelemetry | undefined
  for (let round = 1; round <= 6; round++) {
    const prompt = buildFeedbackPrompt(settings, bots[0], '', [], previous, [], 4)
    const brief = prompt.split('## 车手须知')[0]
    const next = roundEnvironment(settings, round, previous)
    assert.equal(prompt.match(/赛前规则简报/g)?.length, 1)
    assert.ok(brief.includes('赛前规则简报 · 第 ' + round + ' 轮'))
    assert.equal(brief.includes('终局验证'), round === 5)
    assert.ok(brief.includes('下一轮模式 ' + next.mode))
    assert.ok(brief.includes(`共 ${round === 3 ? 13 : 4} 局，每局上限 5400 帧（90 秒）`))
    if (round === 2) assert.match(brief, /第 1 局「折射密室」.*第 2 局「砖墙迷宫」.*第 3 局「十字要塞」.*第 4 局「折射密室」/)
    else if (round === 3) assert.ok(brief.includes('全轮锁定「砖墙迷宫」(#1)'))
    else assert.match(brief, /第 1 局「砖墙迷宫」.*第 2 局「十字要塞」.*第 3 局「空旷狙击场」.*第 4 局「砖墙迷宫」/)
    assert.match(brief, /\(560, 360\).*665.7px.*shrinking=true.*第 1 帧（开局 0 秒）.*7 px\/s.*87.2 秒.*55px.*2.8 秒.*55.0px.*11 点\/秒.*无视护盾/)
    assert.ok(brief.includes(next.mode === 'boss' ? '维修包 (560, 220)' : '维修包 (560, 360)'))
    assert.match(brief, /护盾 \(220, 360\).*极速 \(900, 360\).*每 7 秒/)
    assert.match(brief, /基础参数.*车速.*弹速.*冷却.*伤害/)
    assert.match(brief, /胜负与计分/)
    assert.ok(brief.includes('个人原始分 / 全场原始总分 × 400'))
    if (round === 2) assert.match(brief, /最多反弹 3 次[\s\S]*35%/)
    if (round === 3) {
      assert.match(brief, /全员 13 车.*每人担任 1 次泰坦.*12 局担任联军.*共享同一空投随机序列.*免友伤[\s\S]*共享胜利/)
      assert.ok(brief.includes('12%（38.4 HP）'))
    }
    if (round === 4) assert.match(brief, /狂暴连射[\s\S]*冷却 0.23s/)
    if (round === 6) assert.doesNotMatch(brief, /→ "ffa"|狂暴连射/)
    for (const d of next.environmentDelta) {
      assert.equal(prompt.split(d.key + ' ' + JSON.stringify(d.from) + ' → ' + JSON.stringify(d.to)).length, 2)
    }
    previous = { ...one, ...next, round }
  }
  const fast = buildFeedbackPrompt({ ...settings, modeConfig: { zoneShrinkRate: 20 } }, bots[0], '', [])
  assert.match(fast, /打满时半径 55.0px/)
  const off = buildFeedbackPrompt({ ...config, rules: { ...defaults, shrinking: false, autoPickups: false } }, bots[0], '', [])
  assert.match(off, /不缩圈[\s\S]*没有初始道具/)
  assert.doesNotMatch(off, /连续缩圈|每 7 秒/)
})

test('固定地图、随机图开局三件道具位置与简报一致，第一帧收圈，第 420 帧补刷', () => {
  for (const map of presets) for (const mode of ['ffa', 'boss'] as const) {
    const w = makeWorld(makeMap(map), mode)
    addStartingItems(w)
    assert.deepEqual(w.pickups.map(p => [p.type, p.x, p.y]), [
      ['heal', 560, mode === 'boss' ? 220 : 360], ['shield', 220, 360], ['rapid', 900, 360],
    ], map)
    updateZone(w, config.rules)
    const radius = w.zone.radius
    step(w, config.rules, new Map())
    assert.equal(w.zone.radius, radius - 10 * DT)
    while (w.tick < 419) step(w, config.rules, new Map())
    assert.equal(w.pickups.length, 3)
    step(w, config.rules, new Map())
    assert.equal(w.pickups.length, 4)
  }
})

test('音效仅播放连续跨过的事件，静默定位、回跳、重绘和换局均重置游标', () => {
  const played: number[] = []
  const audio = battleAudio(e => played.push(e.tick))
  const world = makeWorld(blank())
  world.effects = [1, 4, 7, 100].map(tick => ({ kind: 'steel', x: 20, y: 20, tick }))
  for (const [tick, speed] of [[0, 0], [1, 1], [1, 1], [7, 8], [100, 0], [0, 1], [1, 1], [100, 1]]) {
    world.tick = tick
    audio(world, speed)
  }
  const next = { ...world, tick: 0 }
  audio(next, 1)
  next.tick = 4
  audio(next, 4)
  assert.deepEqual(played, [1, 4, 7, 1, 1, 4])
})

test('LiveHub 常规四局、泰坦两局连发按落盘顺序入队，重复局不重复加分，重连快照包含终局', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-queue-'))
  t.after(() => rmSync(root, { recursive: true }))
  const directory = join(root, 'seasons')
  const hub = new LiveHub()
  const packets: string[] = []
  const connect = () => {
    const client = Object.assign(new EventEmitter(), {
      writeHead() {}, write(packet: string) { packets.push(packet) },
    }) as unknown as ServerResponse
    hub.subscribe(client)
    t.after(() => { client.emit('close') })
  }
  connect()
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, maxTicks: 3, competitors: config.competitors.slice(0, 2) }))
  await runSeason({ season: 'queue', rounds: 1, schedule: ['ffa', 'boss'], mock: true, fastMock: true, evalOnly: false }, directory, hub)
  const matches = packets.filter(e => e.startsWith('event: match')).map(s => JSON.parse(s.split('data: ')[1]))
  assert.deepEqual(matches.map(m => m.replay), hub.state.replays)
  assert.deepEqual(hub.state.replays.map(m => m.matchIndex), [1, 2, 3, 4, 1, 2])
  assert.equal(hub.state.matches, 2)
  assert.ok(hub.state.replays.every(m => m.totalMatches === (m.mode === 'boss' ? 2 : 4) && (m.folder === 'verification') === (m.mode === 'boss')))
  hub.result(matches[0].match, true, matches[0].replay)
  connect()
  const restored = JSON.parse(packets.at(-1)!.split('data: ')[1])
  assert.deepEqual(restored.replays, matches.map(m => m.replay))
  assert.ok(hub.state.standings.every(s => s.matches === 6))
  await hub.start('next', 'ffa', 1, 4, async () => {
    assert.deepEqual(hub.state.replays, [])
    assert.deepEqual(hub.state.standings, [])
  })
})

test('终端赛季快照跨进程恢复，收尾补齐末局，历史档案不会占用首页，Ctrl+C 能停止', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-cli-'))
  t.after(() => rmSync(root, { recursive: true }))
  const directory = join(root, 'seasons')
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, maxTicks: 2, matches: 1, competitors: config.competitors.slice(0, 2) }))
  const viewer = new LiveHub(), refresh = cliReader(viewer, directory)
  const plan = { season: 'cli', rounds: 1, mock: true, fastMock: true, evalOnly: false }
  const run = runCliSeason(plan, directory)
  refresh()
  assert.equal(viewer.state.running, true)
  assert.equal(viewer.state.phase, 'seed')
  await run
  refresh()
  assert.equal(viewer.state.status, 'finished')
  assert.deepEqual(viewer.state.replays.map(r => r.folder), ['rounds/round-01', 'verification'])
  const idle = new LiveHub()
  cliReader(idle, directory)()
  assert.equal(idle.state.status, 'idle')
  const abort = new AbortController()
  const stopped = runCliSeason({ ...plan, season: 'stop', signal: abort.signal }, directory)
  refresh()
  abort.abort()
  await assert.rejects(stopped, /abort/i)
  refresh()
  assert.equal(viewer.state.status, 'stopped')
})

function parallelLeague(t: import('node:test').TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'league-parallel-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const directory = join(root, 'seasons')
  const options = { season: 'parallel', rounds: 1, mock: false, evalOnly: false }
  const competitors = [0, 1, 2, 3, 4, 5, 8, 9].map(i => config.competitors[i])
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, maxTicks: 2, matches: 1, revealOpponentCode: true, competitors }))
  const dir = join(directory, options.season)
  const season = (): Season => JSON.parse(readFileSync(join(dir, 'season.json'), 'utf8'))
  return { directory, dir, options, competitors, season, hub: new LiveHub() }
}

function parallelReply(id: string, round: number) {
  return fixtureReply(['## 战术笔记', '笔记-' + id + '-' + round, '## 赛后发言', '发言-' + id + '-' + round,
    '```js', 'function think(){ return {} } // 版本-' + id + '-' + round, '```'].join('\n'))
}

test('起跑与复盘四通道并行，同一 CLI 严格串行，快照隔离且发言和版本归档完整', async t => {
  const { directory, dir, options, competitors, season, hub } = parallelLeague(t)
  const runs: { id: string; adapter: string; round: number; start: number; end: number; prompt: string }[] = []
  const active = new Set<string>()
  let peak = 0
  const streams: string[][] = []
  await runSeason(options, directory, hub, async ({ competitor: { id, adapter }, prompt, onStream }) => {
    const run = { id, adapter, round: hub.state.round, start: performance.now(), end: 0, prompt }
    runs.push(run)
    active.add(id)
    peak = Math.max(peak, active.size)
    onStream!({ kind: 'thinking', text: '推演-' + id, thinkingSource: 'raw_cot' })
    await delay(adapter === 'codex' ? 220 : 160)
    onStream!({ kind: 'text', text: '回复-' + id })
    const stream = hub.state.streams[id]
    streams.push([id, stream.thinking, stream.text])
    active.delete(id)
    run.end = performance.now()
    return parallelReply(id, run.round)
  })
  assert.equal(peak, 4)
  assert.equal(streams.length, 2 * competitors.length)
  for (const [id, thinking, text] of streams) {
    assert.equal(thinking, '推演-' + id)
    assert.equal(text, '回复-' + id)
  }
  const ids = competitors.map(c => c.id)
  for (const round of [0, 1]) {
    const batch = runs.filter(r => r.round === round)
    const span = Math.max(...batch.map(r => r.end)) - batch[0].start
    const serial = batch.reduce((ms, r) => ms + r.end - r.start, 0)
    assert.ok(span < serial * .75, '实际耗时 ' + span + ' ms，串行调用累计 ' + serial + ' ms')
    for (const adapter of ['codex', 'agy', 'doubao', 'codebuddy']) {
      const queue = batch.filter(r => r.adapter === adapter)
      assert.deepEqual(queue.map(r => r.id), competitors.filter(c => c.adapter === adapter).map(c => c.id))
      assert.ok(queue[1].start >= queue[0].end)
    }
    if (round) for (const { prompt, id } of batch) {
      assert.ok(prompt.includes('笔记-' + id + '-0'))
      for (const rival of ids) {
        assert.ok(prompt.includes('版本-' + rival + '-0'))
        assert.ok(!prompt.includes('版本-' + rival + '-1'))
        assert.ok(!prompt.includes('发言-' + rival + '-1'))
      }
    }
    const summary = season().rounds[round]
    const path = join(dir, summary.folder)
    assert.deepEqual(summary.iterations.map(i => i.botId), ids)
    assert.ok(summary.iterations.every(i => !i.fallback))
    assert.deepEqual(summary.lounge.map(m => m.text).sort(), ids.map(id => '发言-' + id + '-' + round).sort())
    assert.deepEqual(JSON.parse(readFileSync(join(path, 'lounge.json'), 'utf8')), summary.lounge)
    assert.deepEqual(JSON.parse(readFileSync(join(path, 'telemetry.json'), 'utf8')).lounge, summary.lounge)
  }
})

test('四路 SSE 交错增量、替换、状态、重连快照和主焦点相互隔离', t => {
  const hub = new LiveHub()
  const packets: string[] = []
  const connect = () => {
    const client = Object.assign(new EventEmitter(), {
      writeHead() {}, write(packet: string) { packets.push(packet) },
    }) as unknown as ServerResponse
    hub.subscribe(client)
    t.after(() => { client.emit('close') })
  }
  const ids = ['甲', '乙', '丙', '丁']
  ids.forEach(id => hub.startBot(id))
  assert.deepEqual(hub.state.activeBotIds, ids)
  connect()
  const snapshot = () => JSON.parse(packets.at(-1)!.split('data: ')[1])
  let browser = snapshot()
  ids.forEach((id, i) => hub.stream({ kind: 'thinking', text: id, thinkingSource: 'raw_cot', thinkingTokens: i }, id))
  for (const id of [...ids].reverse()) {
    hub.stream({ kind: 'tool', text: '状态' + id }, id)
    hub.stream({ kind: 'thinking', text: '思考' }, id)
    hub.stream({ kind: 'text', text: '草稿' }, id)
    hub.stream({ kind: 'text', text: id + '代码', replace: true }, id)
    hub.stream({ kind: 'speech', text: id + '发言' }, id)
  }
  for (const packet of packets.slice(1)) {
    assert.match(packet, /^event: stream/)
    const chunk = JSON.parse(packet.split('data: ')[1])
    browser = applyLiveChunk(browser, chunk, chunk.botId)
  }
  connect()
  assert.deepEqual(snapshot(), browser)
  ids.forEach((id, i) => assert.deepEqual(browser.streams[id], {
    botId: id, round: 0, active: true, thinking: id + '思考', thinkingSource: 'raw_cot', thinkingTokens: i,
    status: '状态' + id, text: id + '代码', speech: id + '发言',
  }))
  for (const botId of ['乙', '丁', '丙', '甲']) {
    hub.finishBot(botId, { botId, round: 0, matches: 0, folder: 'seed', changed: true, fallback: false })
    ids.splice(ids.indexOf(botId), 1)
    assert.deepEqual(hub.state.activeBotIds, ids)
    assert.equal(hub.state.streams[botId].active, false)
    assert.equal(hub.state.activeBotId, ids.at(-1) ?? null)
    assert.equal(hub.state.speakerId, ids.at(-1) ?? botId)
    assert.equal(hub.state.text, hub.state.speakerId + '代码')
  }
  hub.startBot('甲')
  assert.equal(hub.state.streams.甲.text, '')
  hub.resetStreams()
  assert.deepEqual(hub.state.activeBotIds, [])
  assert.deepEqual(hub.state.streams, {})
  assert.equal(hub.state.text, '')
})

test('外部 AbortSignal 同步终止四路并阻止后续排队车手启动', async t => {
  const { directory, options, hub, season } = parallelLeague(t)
  const controller = new AbortController()
  const started: string[] = [], cancelled: string[] = [], exits: string[] = []
  const task = runSeason({ ...options, signal: controller.signal }, directory, hub, async ({ competitor, signal }) => {
    const child = spawnProcess(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { detached: true })
    const finish = watchProcess(child.pid!, 0, signal)
    started.push(competitor.id)
    signal!.addEventListener('abort', () => cancelled.push(competitor.id), { once: true })
    const [, exitSignal] = await once(child, 'close')
    finish()
    exits.push(exitSignal)
    return parallelReply(competitor.id, 0)
  })
  await delay(0)
  controller.abort()
  assert.equal(started.length, 4)
  assert.deepEqual(cancelled, started)
  await task
  assert.deepEqual(exits, Array(4).fill('SIGTERM'))
  assert.equal(hub.state.status, 'stopped')
  assert.deepEqual(hub.state.activeBotIds, [])
  assert.ok(Object.values(hub.state.streams).every(stream => !stream.active))
  assert.ok(season().stoppedAt)
  assert.equal(season().rounds.length, 0)
  assert.equal(started.length, 4)
})

test('归档失败时中止并等待其他通道退出，续跑跳过已提交车手并补齐发言', async t => {
  const { dir, directory, options, hub, season, competitors } = parallelLeague(t)
  const committed = competitors[0].id
  const broken = join(dir, 'rounds/round-00/agents', competitors[1].id, 'meta.json')
  let cleaned = 0
  await assert.rejects(runSeason(options, directory, hub, async ({ competitor: { id, adapter }, signal }) => {
    if (adapter !== 'codex') {
      try { await delay(5000, undefined, { signal }) }
      finally { await delay(20); cleaned++ }
    }
    if (id !== committed) mkdirSync(broken)
    return parallelReply(id, 0)
  }), /EISDIR|ENOTDIR/)
  assert.equal(cleaned, 3)
  assert.equal(hub.state.status, 'failed')
  assert.ok(season().stoppedAt)
  rmSync(broken, { recursive: true })
  const resumed: string[] = []
  await runSeason({ ...options, resume: true }, directory, hub, async ({ competitor }) => {
    if (!hub.state.round) resumed.push(competitor.id)
    return parallelReply(competitor.id, hub.state.round)
  })
  assert.ok(!resumed.includes(committed))
  assert.equal(resumed.length, competitors.length - 1)
  assert.deepEqual(season().rounds[0].lounge.map(m => m.botId).sort(), competitors.map(c => c.id).sort())
  assert.ok(season().finishedAt)
})

test('自由混战实战仅清场记胜，超时领先、同帧全灭均无吃鸡分', async () => {
  // 首帧安全区边界恰好切过两处出生位，前进的车能进圈，静止的车会受伤。
  const center = { x: WIDTH / 2, y: HEIGHT / 2 }
  const rate = (Math.hypot(center.x, center.y) - distance(center, spawns[0]) + .5) / DT
  async function battle(maxHp: number, move: number) {
    const participants = [{ ...bots[0], code: `()=>({move:${move}})` }, bots[1]]
    const replay: ReplayData[] = []
    const data = await runRoundMatches({ ...config, matches: 1, maxTicks: 1, mapIndices: [emptyMap],
      rules: { ...config.rules, maxHp }, modeConfig: { zoneShrinkRate: rate, zoneDamagePerSec: 60 } },
    participants, 1, r => { replay.push(r) })
    return { metrics: data.metrics, match: data.matches[0], report: replay[0].reports.at(-1)!.text }
  }
  const draw = await battle(100, 1)
  assert.deepEqual(draw.match.winnerBotIds, [])
  assert.deepEqual(draw.metrics.map(t => [t.wins, t.rawPoints, t.points]), [[0, 9, 400], [0, 0, 0]])
  assert.equal(draw.report, '超时仍有 2 车存活 · 本局平局（无胜者）')
  const clear = await battle(1, 1)
  assert.deepEqual(clear.match.winnerBotIds, [bots[0].id])
  assert.deepEqual(clear.metrics.map(t => [t.wins, t.rawPoints, t.points]), [[1, 12, 400], [0, 0, 0]])
  assert.equal(clear.report, bots[0].name + ' 获胜')
  const dead = await battle(1, 0)
  assert.deepEqual(dead.match.winnerBotIds, [])
  assert.deepEqual(dead.metrics.map(t => [t.wins, t.rawPoints, t.points]), [[0, 4.5, 200], [0, 4.5, 200]])
  assert.equal(dead.report, '全员阵亡 · 本局平局')
})

test('常规模式按存活方清场，友伤分队、单车测试、并列和击杀分相互独立', () => {
  for (const mode of ['ffa', 'ricochet', 'mutator'] as const) {
    const w = makeWorld(blank(), mode, {}, { maxTicks: 10 })
    w.tick = 10
    const a = spawn(w, bots[0], defaults, spawns[0])!
    assert.deepEqual(outcome(w).winners, [a])
    const b = spawn(w, bots[1], defaults, spawns[1])!
    const c = spawn(w, bots[2], defaults, spawns[2])!
    c.hp = 0
    a.kills = 2
    assert.deepEqual(outcome(w).winners, [])
    assert.deepEqual(standings(w, () => 0).rows.map(r => r.points), [15, 8, 0])
    b.kills = 2
    assert.deepEqual(standings(w, () => 0).rows.map(r => [r.rank, r.points]), [[1, 14.5], [1, 14.5], [3, 0]])
    b.team = a.team
    assert.deepEqual(outcome(w).winners, [a, b])
    assert.deepEqual(standings(w, () => 0, { ...defaults, friendlyFire: true }).winners, [])
    b.hp = 0
    assert.deepEqual(standings(w, t => t.id, defaults).rows.map(r => [r.botId, r.points]),
      [[a.botId, 18], [c.botId, 8], [b.botId, 6]])
  }
})

test('泰坦与联军分别计战斗分，胜场只给有效参战者，贡献优先于存活', () => {
  const w = makeWorld(blank(), 'boss')
  const [boss, carry, front, idle] = bots.map((bot, i) => spawn(w, bot, defaults, startPoint(i, 13, 0, 0), !i)!)
  for (const t of w.tanks.slice(1)) t.hp = 0
  boss.kills = 12
  const settle = () => standings(w, () => 0, defaults,
    t => t === boss ? boss.kills * 100 : t === carry ? 250 : t === front ? 150 : 0)
  assert.equal(settle().rows[0].points, 30)
  boss.hp = 0
  boss.kills = 6
  carry.hp = idle.hp = 100
  carry.kills = 1
  const win = settle()
  assert.deepEqual(win.winners, [carry, front])
  assert.deepEqual(win.rows.slice(0, 4).map(r => [r.botId, r.points]),
    [[carry.botId, 13], [front.botId, 7], [boss.botId, 9], [idle.botId, 0]])
  idle.kills = 1
  assert.ok(settle().winners.includes(idle))
  idle.kills = 0
  boss.hp = 10
  const draw = settle()
  assert.deepEqual(draw.winners, [])
  assert.deepEqual(draw.rows.slice(0, 4).map(r => r.points), [9, 8, 3, 0])
})

test('突变按基础血量归一化，标准血量沿用原始战斗分和舍入顺序', () => {
  for (const mode of ['ffa', 'ricochet', 'mutator'] as const) {
    const w = makeWorld(blank(), mode)
    const t = spawn(w, bots[0], defaults, spawns[0])!
    if (mode === 'ricochet') {
      // R3 首局第 12 名的实际扣血合计，先把伤害舍入到 73.5 会少算 0.01 分。
      t.hp = 0
      t.kills = 1
      spawn(w, bots[1], defaults, spawns[1])
      assert.equal(standings(w, () => 0, defaults, tank => tank === t ? 73.50000000000001 : 0).rows[1].points, 3.74)
      t.hp = 100
      w.tanks[1].hp = 0
    }
    t.kills = 2
    if (mode === 'mutator') assert.equal(standings(w, () => 0, { ...defaults, maxHp: 210 }, () => 210).rows[0].points, 19)
    for (const damage of [0, 100, 161.97, 186, 194.77, 210]) {
      const expected = Number((12 + t.kills * 3 + damage / 100).toFixed(2))
      assert.equal(standings(w, () => 0, defaults, () => damage).rows[0].points, expected)
    }
  }
})

test('无伤害记录时泰坦讨伐按存活、击杀、血量、存活时长细分联军名次且阵亡队友共享胜场', () => {
  const w = makeWorld(blank(), 'boss')
  const [boss, a, b, c, d, e] = bots.slice(0, 6).map((bot, i) => spawn(w, bot, defaults, spawns[i])!)
  boss.hp = b.hp = d.hp = 0
  b.kills = d.kills = 3
  c.hp = 20
  e.kills = 1
  const { winners, rows } = standings(w, t => t.id, defaults)
  assert.deepEqual(winners, [a, b, c, d, e])
  assert.deepEqual(rows.map(r => r.botId), [e, a, c, d, b, boss].map(t => t.botId))
  assert.deepEqual(rows.map(r => [r.rank, r.points]), [[1, 8], [2, 5], [3, 5], [4, 13], [5, 13], [6, 0]])
  boss.hp = 1
  assert.deepEqual(standings(w, t => t.id).winners, [])
  assert.ok(standings(w, t => t.id).rows.every(r => r.points === 3 * r.kills))
})

test('突变覆盖赛季基线，手动改参优先，折射密室仅替换符合条件的多图池', () => {
  assert.deepEqual(config.modeConfig, { bossHpMultiplier: 9, bossShieldRegenSec: 6, zoneShrinkRate: 10, zoneDamagePerSec: 14 })
  const fast = modeSettings('mutator', 5, config.rules, config.modeConfig)
  assert.deepEqual([fast.mutatorName, fast.modeConfig.zoneShrinkRate, fast.modeConfig.zoneDamagePerSec], ['急速缩圈', 18, 17])
  const manual = modeSettings('mutator', 5, config.rules, config.modeConfig, {}, { zoneShrinkRate: 3 })
  assert.deepEqual([manual.modeConfig.zoneShrinkRate, manual.modeConfig.zoneDamagePerSec], [3, 17])
  const ricochet: LeagueConfig = { ...config, mode: 'ricochet' }
  const env = roundEnvironment(ricochet, 1)
  assert.equal(env.modeConfig.ricochetDamageBonus, .35)
  assert.deepEqual(env.mapIndices, [4, 0, 1, 3])
  assert.deepEqual(env.environmentDelta.find(d => d.key === 'mapIndices'),
    { key: 'mapIndices', from: [0, 1, 2, 3], to: [4, 0, 1, 3] })
  assert.deepEqual(config.mapIndices, [0, 1, 2, 3])
  for (const mapIndices of [[2], [1, 3], [2, 4, 3]]) {
    assert.deepEqual(roundEnvironment({ ...ricochet, mapIndices }, 1).mapIndices, mapIndices)
  }
  const brief = buildFeedbackPrompt(ricochet, bots[0], '', [])
  assert.match(brief, /第 1 局「折射密室」.*第 2 局「十字要塞」.*第 3 局「砖墙迷宫」.*第 4 局「四象限据点」/)
  assert.match(brief, /约 61.1 秒收紧至最低半径 55px（直径 110px），随后约 28.9 秒极限贴脸决战，打满时半径 55.0px/)
  assert.match(brief, /只落在当前安全区内.*最多同时保留 6 个道具/)
  assert.match(brief, /胜负与计分.*仅清场.*无人加胜场.*吃鸡第 1 名 12 分.*超时无胜者首名 9 分.*8\/6\/4\/3\/2\/1\/1 分.*并列平分.*每击杀 \+3 分.*每造成 100 点有效伤害 \+1 分/)
  const bossBrief = buildFeedbackPrompt({ ...config, mode: 'boss' }, bots[0], '', [])
  assert.match(brief, /每造成 1 倍 rules\.maxHp 有效伤害 \+1 分/)
  assert.match(bossBrief, /胜负与计分.*泰坦每击杀 \+1 分.*100 点有效伤害 \+0\.5 分.*清场胜另加 \+12 分.*最后一击 \+3 分.*100 点有效伤害 \+2 分.*有效伤害或完成击杀.*各加 \+4 分.*存活者再加 \+1 分.*0 伤害且无击杀者不享胜利与加分.*平局，只算击杀与伤害分/)
  const hillBrief = buildFeedbackPrompt({ ...config, mode: 'koth' }, bots[0], '', [])
  assert.match(hillBrief, /胜负与计分.*先达目标分或提前清场成为唯一存活方.*沿用常规名次与战斗计分.*每 25 点据点分 \+1 分/)
})

test('整数帧空投只在末圈内补到六件，圈内全是墙则跳过投放', () => {
  const w = makeWorld(blank())
  updateZone(w, config.rules)
  w.zone.radius = physics.zoneMinRadius
  const commands = new Map<number, Command>()
  assert.equal(physics.maxPickups, 6)
  for (let i = 1; i <= 10; i++) {
    w.tick = i * 420 - 2
    step(w, config.rules, commands)
    assert.equal(w.pickups.length, Math.min(i - 1, 6))
    step(w, config.rules, commands)
    assert.equal(w.pickups.length, Math.min(i, 6))
    assert.ok(w.pickups.every(p => distance(p, w.zone) <= w.zone.radius))
  }
  w.pickups = []
  for (const row of w.grid.slice(7, 11)) row.fill(1, 12, 16)
  w.tick = 419
  step(w, config.rules, commands)
  assert.equal(w.pickups.length, 0)
})

test('同一微步先命中沿弹道靠前的敌车，与数组顺序无关', () => {
  const w = makeWorld(blank())
  const shooter = spawn(w, bots[0], defaults, spawns[0])!
  const back = spawn(w, bots[1], defaults, { x: 203, y: 119 })!
  const front = spawn(w, bots[2], defaults, { x: 201, y: 81 })!
  w.bullets.push({ x: 200, y: 100, vx: defaults.bulletSpeed, vy: 0, owner: shooter.id, botId: shooter.botId,
    team: shooter.team, bounces: 0, maxBounces: 1, life: 1, damage: 17 })
  step(w, defaults, new Map())
  assert.deepEqual([front.hp, back.hp, w.bullets.length], [83, 100, 0])
})

test('全体推挤后结算圈伤，已阵亡的车不再推挤，炮塔角持续归一化', () => {
  const w = makeWorld(blank())
  updateZone(w, config.rules)
  w.zone.radius = 55
  const a = spawn(w, bots[0], config.rules, { x: 616, y: 360 })!
  const b = spawn(w, bots[1], config.rules, { x: 665, y: 360 })!
  b.x = 640
  a.hp = .1
  step(w, config.rules, new Map())
  assert.ok(a.x < 615 && a.hp > 0, '先推回圈内，不能提前判死')
  a.x = 633
  step(w, config.rules, new Map())
  assert.equal(a.hp, 0)
  b.x = a.x + 1
  const start = b.x
  b.turretAngle = -Math.PI
  w.zone.active = false
  for (let i = 0; i < 360; i++) {
    step(w, config.rules, new Map([[b.id, { turretTurn: i === 0 ? 0 : i < 180 ? 1 : -1 }]]))
    assert.ok(b.turretAngle > -Math.PI && b.turretAngle <= Math.PI)
  }
  assert.equal(b.x, start)
})

test('预编译单独计时，不运行 think、不计入帧数、超时或决策耗时', async () => {
  const w = makeWorld(blank())
  const state = getState(w, spawn(w, bots[0], defaults, spawns[0])!, defaults)
  const runner = new WorkerRunner(`
    const start = performance.now()
    while (performance.now() - start < 60) {}
    let count = 0
    function think(){ return { say: String(++count) } }
  `)
  const invalid = new WorkerRunner('function think(')
  const hanging = new WorkerRunner('while (true) {}')
  try {
    assert.equal((await runner.run(state)).say, '1')
    assert.equal((await runner.run(state)).say, '2')
    assert.deepEqual([runner.frames, runner.timeouts, runner.errors.size], [2, 0, 0])
    assert.ok(runner.totalMs < 60 && runner.maxMs < 60)
    for (const other of [invalid, hanging]) {
      await other.run(state)
      assert.deepEqual([other.frames, other.timeouts, other.totalMs, other.maxMs], [0, 0, 0, 0])
    }
    assert.match([...invalid.errors][0], /SyntaxError/)
    assert.match([...hanging.errors][0], /预编译超时/)
  } finally {
    await Promise.all([runner.stop(), invalid.stop(), hanging.stop()])
  }
})

test('实弹冒烟覆盖第 2 帧至第 12 帧，跨帧异常触发一次现场急救', async t => {
  const faulty = `function think(s,m) {
    if (s.tick === 0) m.x = s.enemies[0].x
    if (s.bullets.some(b => b.owner === s.enemies[0].id) && s.enemies[0].x < m.x) throw Error("首发来袭")
  }`
  const error = await validateBotCode(faulty, config.rules)
  assert.match(error!, /第 2 帧（tick=1）.*首发来袭/)
  const last = await validateBotCode(`(s,m) => {
    m.n = (m.n || 0) + 1
    if (m.n === 12 && s.tick === 11 && s.bullets.length && s.zone.active && s.pickups.length) throw Error("末帧")
  }`, config.rules)
  assert.match(last!, /第 12 帧（tick=11）.*末帧/)
  assert.match((await validateBotCode('() => { while (true) {} }'))!, /第 3 帧.*连续 3 帧超时/)
  const dir = mkdtempSync(join(tmpdir(), 'league-smoke-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const prompts: string[] = []
  const result = await iterate(config, config.competitors[0], dir, 1, '复盘', '()=>({})', '', {
    adapter: async ({ prompt }) => {
      prompts.push(prompt)
      return fixtureReply(['```js', prompts.length === 1 ? faulty : 'function think(){return {fire:true}}', '```'].join('\n'))
    },
  })
  assert.equal(prompts.length, 2)
  assert.match(prompts[1], /现场编译急救[\s\S]*第 2 帧.*首发来袭/)
  assert.equal(result.iteration.fallback, false)
  assert.match(result.code, /fire:true/)
})

test('人工审批通过 API 逐阶段放行，四局后不调用模型，复盘不重赛，终局正常结束', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-approval-'))
  const directory = join(root, 'seasons')
  const hub = new LiveHub()
  t.after(() => { hub.stop(); rmSync(root, { recursive: true, force: true }) })
  const call = testApi(directory, hub)
  const season = '逐阶段'
  const dir = join(directory, season)
  const round = join(dir, 'rounds/round-01')
  const saved = (): Season => JSON.parse(readFileSync(join(dir, 'season.json'), 'utf8'))
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, competitors: config.competitors.slice(0, 2), maxTicks: 3 }))
  const started: number[] = []
  const start = hub.startBot.bind(hub)
  hub.startBot = id => { started.push(hub.state.round); start(id) }
  async function settled(stage?: 'evolution' | 'next_round', target?: number) {
    for (let i = 0; hub.state.running && i < 500; i++) await delay(10)
    const snapshot = saved()
    assert.equal(hub.state.running, false)
    assert.equal(hub.state.status, stage ? 'waiting_approval' : 'finished', hub.state.error)
    assert.equal(existsSync(join(directory, '.' + season + '.lock')), false)
    assert.equal(snapshot.stoppedAt, undefined)
    assert.equal(!!snapshot.finishedAt, !stage)
    assert.equal(snapshot.plan?.manualGate, true)
    assert.deepEqual(snapshot.awaiting, hub.state.awaiting)
    assert.equal(snapshot.awaiting?.stage, stage)
    assert.equal(snapshot.awaiting?.round, target)
    if (stage) assert.ok(Date.parse(snapshot.awaiting!.pausedAt))
  }
  await call('live/start', 400, 'POST', { season, manualGate: 'false' })
  await call('live/start', 202, 'POST', { season, rounds: 1, mock: true, fastMock: true, manualGate: true })
  await settled('next_round', 1)
  assert.deepEqual(started, [0, 0])
  assert.equal(hub.state.replays.length, 0)
  assert.equal(existsSync(round), false)
  await call('live/resume', 202, 'POST', { season })
  await settled('evolution', 1)
  assert.deepEqual(started, [0, 0])
  assert.equal(saved().rounds.length, 1)
  assert.equal(hub.state.replays.length, 4)
  const review = await call<{ telemetry: RoundTelemetry; summary: string }>('seasons/' + season + '/round?folder=rounds/round-01')
  assert.equal(review.telemetry.matches.length, 4)
  assert.equal(review.summary, '')
  assert.equal(existsSync(join(round, 'agents')), false)
  assert.deepEqual(JSON.parse(readFileSync(join(round, 'lounge.json'), 'utf8')), [])
  const files = ['telemetry.json', ...[1,2,3,4].map(i => 'replays/match-0' + i + '.json')]
  const replayStats = () => files.map(f => statSync(join(round, f)).mtimeMs)
  const before = replayStats()
  await call('live/resume', 202, 'POST', { season })
  await settled('next_round', 2)
  assert.deepEqual(started, [0, 0, 1, 1])
  assert.deepEqual(replayStats(), before)
  assert.equal(saved().rounds[1].iterations.length, 2)
  assert.equal(saved().rounds[1].lounge.length, 2)
  assert.equal(hub.state.replays.length, 4)
  assert.equal(existsSync(join(dir, 'verification')), false)
  await call('live/resume', 202, 'POST', { season })
  await settled()
  assert.equal(hub.state.replays.length, 8)
  assert.ok(hub.state.standings.every(r => r.matches === 8))
  assert.deepEqual(saved().rounds.map(r => r.phase), ['seed', 'evolution', 'verification'])
  assert.deepEqual(replayStats(), before)
  assert.deepEqual(started, [0, 0, 1, 1])
})

test('已有赛季可动态开关审批，放行只对当前阶段有效', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-approval-toggle-'))
  const directory = join(root, 'seasons')
  const hub = new LiveHub()
  const call = testApi(directory, hub)
  t.after(() => { hub.stop(); rmSync(root, { recursive: true, force: true }) })
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...config, competitors: config.competitors.slice(0, 2), maxTicks: 2, matches: 1 }))
  const season = '断点'
  const plan = { season, rounds: 2, mock: true, evalOnly: false, fastMock: true }
  const running = runSeason(plan, directory, hub)
  hub.stop()
  await running
  assert.ok((await call<{ season: Season }>('seasons/' + season)).season.stoppedAt)
  async function resume(manualGate?: boolean) {
    await call('live/resume', 202, 'POST', { season, manualGate })
    for (let i = 0; hub.state.running && i < 500; i++) await delay(10)
    return (await call<{ season: Season }>('seasons/' + season)).season
  }
  const enabled = await resume(true)
  assert.equal(enabled.plan?.manualGate, true)
  assert.equal(enabled.stoppedAt, undefined)
  assert.equal(enabled.awaiting?.stage, 'next_round')
  assert.equal((await resume()).awaiting?.stage, 'evolution')
  assert.equal((await resume()).awaiting?.round, 2)
  const second = await resume()
  assert.equal(second.awaiting?.stage, 'evolution')
  assert.equal(second.awaiting?.round, 2)
  const done = await resume(false)
  assert.equal(done.plan?.manualGate, false)
  assert.ok(done.finishedAt && !done.awaiting)
})

test('正式赛在两处审批暂停都释放 CLI 和赛季锁，命令行可查看待放行阶段', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-gate-cli-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const directory = join(root, 'league/seasons')
  const season = '审批'
  const dir = join(directory, season)
  const competitor = config.competitors[0]
  const garage = join(root, 'league/competitors', competitor.id)
  mkdirSync(garage, { recursive: true })
  writeFileSync(join(garage, 'bot.js'), 'function think(){return {}}')
  writeFileSync(join(root, 'league/config.json'), JSON.stringify({ ...config, maxTicks: 2, matches: 1, competitors: [competitor] }))
  const cli = (cmd: string, ...args: string[]) => execFileSync(process.execPath, ['--import', import.meta.resolve('tsx'),
    fileURLToPath(new URL('./cli.ts', import.meta.url)), cmd, '--season', season, ...args], { cwd: root, encoding: 'utf8' })
  for (const [args, stage] of [[['--manual-gate'], 'next_round'], [['--resume'], 'evolution']] as const) {
    cli('run', ...args)
    assert.match(cli('status'), new RegExp('待审批暂停[\\s\\S]*' + stage))
    assert.equal(existsSync(join(root, 'league/.league-run.lock')), false)
    assert.equal(existsSync(join(directory, '.' + season + '.lock')), false)
    const live = JSON.parse(readFileSync(join(dir, 'live.json'), 'utf8'))
    assert.equal(live.status, 'waiting_approval')
    assert.equal(live.awaiting.stage, stage)
    assert.equal(live.running, false)
  }
})

test('网页五局限时、名次、平局、胜场与泰坦积分和无头联赛一致', t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => key.includes('garage') ? '[]' : null, setItem() {},
  } })
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const game = new Game()
  game.startSeries()
  assert.equal(game.world.scenario.maxTicks, 5400)
  game.stopSeries()
  for (const scenario of ['ffa', 'koth', '联军胜', '泰坦胜', '超时', '全灭'] as const) {
    const mode = scenario === 'ffa' || scenario === 'koth' ? scenario : 'boss'
    game.bots = []
    game.setMode(mode)
    game.bots = structuredClone(bots.slice(0, 3))
    const w = game.world
    w.tick = w.scenario.maxTicks = 5400
    const [a, b, c] = game.bots.map((bot, i) => spawn(w, bot, game.rules, spawns[i])!)
    const bullet = { ...a, owner: a.id, damage: 100, maxBounces: 0, bounces: 0, life: 1 }
    w.observer!.hit(c, 100, bullet)
    w.observer!.hit(b, 0, bullet)
    w.observer!.hit(a, 8, bullet)
    w.observer!.hit(b, 5)
    c.hp = 0
    a.kills = 1
    if (scenario === '联军胜') w.observer!.hit(a, 150, { ...bullet, owner: c.id, botId: c.botId })
    if (scenario === '联军胜' || scenario === '全灭') a.hp = 0
    if (scenario === '泰坦胜' || scenario === '全灭') b.hp = 0
    if (mode === 'koth') b.hillScore = 8
    const { rows, winners } = standings(w, () => w.tick, game.rules, t => t === a ? 100 : scenario === '联军胜' && t === c ? 150 : 0)
    if (mode === 'boss') {
      const expected = scenario === '泰坦胜' ? [13.5, 0, 0] : [1.5, 0, scenario === '联军胜' ? 7 : 0]
      assert.deepEqual(w.tanks.map(t => rows.find(r => r.botId === t.botId)!.points), expected)
    }
    game['finishRound']()
    assert.deepEqual(game.settlement!.rows.map(r => [r.botId, r.rank, r.points]), rows.map(r => [r.botId, r.rank, r.points]))
    assert.deepEqual(game.bots.map(b => b.wins), w.tanks.map(t => Number(winners.includes(t))))
    if (mode === 'ffa') assert.equal(game.result, '超时仍有 2 车存活 · 本局平局（无胜者）')
  }
  // 同一模型空降两辆车，平分前两位的 9 + 8 分，100 点输出只计一次。
  game.bots = []
  game.setMode('ffa')
  game.bots = structuredClone(bots.slice(0, 2))
  const w = game.world
  const [a, b, target] = [game.bots[0], ...game.bots].map((bot, i) => spawn(w, bot, game.rules, spawns[i])!)
  target.hp = 1
  for (const t of [a, b]) {
    w.observer!.hit(target, 50, { ...t, owner: t.id, damage: 50, maxBounces: 0, bounces: 0, life: 1 })
  }
  game['finishRound']()
  assert.deepEqual(game.settlement!.rows.map(r => [r.damage, r.points]), [[100, 18], [0, 0]])
  game.dispose()
})

test('团战默认无缩圈，五图四局严格镜像换边或顺时针轮转，同队免伤且全图可见', () => {
  for (const mode of ['squad2', 'squad4'] as const) {
    const k = squadTeamCount(mode), size = 12 / k
    const base = { ...defaults, shrinking: true, friendlyFire: true, vision: 15 }
    const { rules } = modeSettings(mode, 1, base)
    assert.equal(rules.shrinking, false)
    assert.equal(modeSettings(mode, 1, base, {}, { shrinking: true }).rules.shrinking, true)
    assert.equal(modeSettings(mode, 1, base, {}, { friendlyFire: true }).rules.friendlyFire, false)
    const areas = k === 2 ? [[0, 4, 8, 3, 7, 11], [2, 6, 10, 1, 5, 9]] : [[0, 4, 8], [2, 6, 10], [1, 5, 9], [3, 7, 11]]
    for (let map = 0; map < randomMap; map++) for (let n = 0; n < 4; n++) {
      const w = makeWorld(makeMap(map), mode)
      updateZone(w, rules)
      assert.equal(w.zone.active, false)
      assert.equal(w.hill.active, true)
      for (const [i, bot] of bots.slice(0, 12).entries()) {
        const team = i % k, member = Math.floor(i / k)
        const p = squadStartPoint(team, k, member, n)
        assert.deepEqual(p, spawns[areas[(team + n) % k][(member + n) % size]])
        assert.ok(!walls(w.grid, p, RADIUS + 3, false))
        assert.ok(startingItems(mode).every(item => distance(item, p) >= 105))
        const t = spawn(w, bot, rules, p)!
        assert.deepEqual([t.x, t.y, t.team, t.role], [p.x, p.y, squadTeams[team].id, 'normal'])
      }
      assert.equal(teamCount(w, base, w.tanks), k)
      for (const t of w.tanks) {
        const { allies, enemies } = getState(w, t, base)
        assert.equal(allies.length, size - 1)
        assert.ok(allies.every(a => a.team === t.team && a !== t))
        assert.equal(enemies.length, 0)
      }
    }
    assert.ok(spawns.includes(squadStartPoint(0, k, size, 3)))
    const w = makeWorld(blank(), mode)
    const [shooter, ally, enemy] = ['blue', 'blue', 'red'].map((team, i) =>
      spawn(w, bots[i], base, { x: 100 + 80 * i, y: 80 }, false, team)!)
    shooter.cooldown = shooter.turretAngle = 0
    for (let i = 0; i < 30; i++) step(w, base, new Map([[shooter.id, { fire: true }]]))
    assert.equal(ally.hp, base.maxHp)
    assert.equal(enemy.hp, base.maxHp - base.damage)
  }
})

test('团战同队占点不加速，个人贡献均分，争夺停分，满 100 分胜过清场', () => {
  for (const mode of ['squad2', 'squad4'] as const) {
    const w = makeWorld(blank(), mode)
    const [a, b, enemy] = ['blue', 'blue', 'red'].map((team, i) =>
      spawn(w, bots[i], defaults, { x: 510 + i * 50, y: 360 }, false, team)!)
    const h = w.hill
    step(w, defaults, new Map())
    assert.deepEqual([h.contested, h.ownerTeam, h.ownerBotId, h.teamScores], [true, null, null, { blue: 0, red: 0 }])
    enemy.y = 120
    for (let i = 0; i < 599; i++) step(w, defaults, new Map())
    assert.equal(hillWon(w), false)
    step(w, defaults, new Map())
    assert.deepEqual([h.contested, h.ownerTeam, h.ownerBotId, h.teamScores!.blue], [false, 'blue', a.botId, 100])
    for (const t of [a, b]) {
      assert.ok(Math.abs(t.hillScore - 50) < 1e-9)
      assert.equal(h.scores[t.botId], t.hillScore)
    }
    assert.equal(hillWon(w), true)
    assert.deepEqual(outcome(w, undefined, defaults, () => 0).winners, [a, b])
    a.hp = b.hp = 0
    assert.equal(outcome(w).winTeam, 'blue')
    h.teamScores!.blue = 99
    assert.equal(outcome(w).winTeam, 'red')
    enemy.hp = 0
    assert.equal(outcome(w).winTeam, 'blue')
    h.teamScores!.red = 99
    assert.equal(outcome(w).winTeam, null)
  }
})

test('双雄清场胜、超时唯一领先与并列平局，伤害按基础血量折算，阵亡贡献者记胜，挂机零分', () => {
  const w = makeWorld(blank(), 'squad2')
  const rules = { ...defaults, maxHp: 200 }
  const [gun, killer, hill, idle, rival] = ['blue', 'blue', 'blue', 'blue', 'red'].map((team, i) =>
    spawn(w, bots[i], rules, spawns[i], false, team)!)
  killer.kills = 1
  killer.hp = 0
  hill.hillScore = 25
  rival.hp = 0
  w.hill.teamScores = { blue: 25, red: 30 }
  const settle = () => standings(w, () => 60, rules, t => t === gun ? 100 : 0)
  const result = settle()
  assert.deepEqual(result.winners, [gun, killer, hill])
  assert.deepEqual(result.rows.map(r => [r.botId, r.points]),
    [[gun.botId, 6.5], [hill.botId, 7], [killer.botId, 8], [idle.botId, 0], [rival.botId, 0]])
  rival.hp = 100
  rival.hillScore = 30
  assert.deepEqual(settle().winners, [rival])
  w.hill.teamScores.red = 25
  assert.deepEqual(settle().winners, [])
  assert.deepEqual(settle().rows.map(r => r.points).sort((a,b) => a - b), [0, .5, 1, 1.2, 3])
})

test('四方胜者 +8 存活 +1，亚军按团队据点、存活数、击杀和伤害逐项破平，并列均分 +3', () => {
  const w = makeWorld(blank(), 'squad4')
  const [blue, red, green, gold, idle] = ['blue', 'red', 'green', 'gold', 'red'].map((team, i) =>
    spawn(w, bots[i], defaults, spawns[i], false, team)!)
  w.hill.teamScores = { blue: 50, red: 25, green: 25, gold: 0 }
  blue.hillScore = 50
  red.hillScore = green.hillScore = 25
  gold.kills = 10
  let damage = 0
  const dealt = (t: typeof red) => t === green ? damage : 0
  const settle = () => standings(w, () => 0, defaults, dealt)
  const second = () => [...outcome(w, undefined, defaults, dealt).secondTeams]
  assert.deepEqual(second(), ['red'])
  assert.deepEqual(settle().rows.map(r => r.points), [11, 4, 0, 1, 30])
  idle.hp = 0
  assert.deepEqual(second(), ['red', 'green'])
  assert.deepEqual(settle().rows.map(r => r.points), [11, 2.5, 2.5, 0, 30])
  damage = 50
  assert.deepEqual(second(), ['green'])
  red.kills = 1
  assert.deepEqual(second(), ['red'])
  w.hill.teamScores.green = 50
  assert.deepEqual(second(), [])
  assert.deepEqual(settle().winners, [])
})

test('团战无选秀名单时蛇形分队，录像逐帧隔离团队分并兼容旧六元组', async () => {
  const fallback = await runRoundMatches({ ...config, mode: 'squad4', matches: 1, maxTicks: 1 }, bots.slice(0, 12), 1, () => {})
  assert.deepEqual(fallback.roster!.teams.map(team => team.memberIds),
    [[0, 4, 11], [1, 5, 10], [2, 6, 9], [3, 7, 8]].map(ids => ids.map(i => bots[i].id)))
  const data = await runRoundMatches({ ...config, mode: 'squad2', matches: 1, maxTicks: 2,
    modeConfig: { hillRadius: 800 } }, bots.slice(0, 1), 1, replay => {
    assert.deepEqual(replay.roster?.teams[0].memberIds, [bots[0].id])
    const seek = replayWorld(replay)
    assert.equal(seek(2).hill.ownerTeam, 'blue')
    assert.equal(seek(2).hill.teamScores!.blue, 20 * DT)
    assert.equal(seek(0).hill.teamScores!.blue, 0)
    const old = replay.frames[2].hill!
    old.length = 6
    const legacy = replayWorld({ ...replay, mode: 'koth', roster: undefined })(2)
    assert.equal(legacy.hill.ownerTeam, bots[0].id)
    assert.equal(legacy.hill.teamScores, undefined)
  })
  assert.equal(data.matches[0].standings[0].team, 'blue')
})

test('两种蛇形选秀按总榜定队长，逐条提交后断点续聊，升级题面只含公共记录与本队密聊', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-chat-'))
  t.after(() => rmSync(root, { recursive: true }))
  const competitors = config.competitors.slice(0, 12)
  const telemetry = await runRoundMatches({ ...config, competitors, maxTicks: 1, matches: 1 }, bots.slice(0, 12), 2, () => {})
  const prior: RoundSummary = { ...structuredClone(telemetry), round: 1, phase: 'evolution', folder: 'rounds/round-01',
    playedVersion: 1, outputVersion: 2, iterations: [] }
  for (const m of [...prior.metrics, ...telemetry.metrics]) m.points = 0
  prior.metrics[7].points = 10
  for (const i of [6, 8, 9, 10]) telemetry.metrics[i].points = 9
  telemetry.metrics[8].wins = 1
  telemetry.metrics[9].kills = 2
  for (const mode of ['squad2', 'squad4'] as const) {
    const file = join(root, mode + '.json')
    const settings = { ...config, competitors, mode }
    const params = { file, mode, config: settings, history: [prior], telemetry, options: { mock: true },
      adapter: async () => { throw new Error('模拟群聊不应调用外部适配器') } }
    const ids: string[] = []
    const saved = (): GroupChatArchive => JSON.parse(readFileSync(file, 'utf8'))
    let stopAt = 'pick'
    function onMessage(msg: GroupChatMessage, roster: SquadRoster) {
      const data = saved()
      assert.deepEqual(data.roster, roster)
      assert.deepEqual(data.messages.at(-1), msg)
      assert.equal(data.messages.length, ids.push(msg.id))
      if (msg.phase === stopAt && (stopAt !== 'pick' || roster.draftOrder.length === 3)) throw new Error('中断测试')
    }
    await assert.rejects(runSquadGroupChat({ ...params, onMessage }), /中断测试/)
    assert.equal(saved().roster.draftOrder.length, 3)
    stopAt = 'discuss'
    await assert.rejects(runSquadGroupChat({ ...params, onMessage }), /中断测试/)
    stopAt = ''
    const archive = await runSquadGroupChat({ ...params, onMessage })
    assert.deepEqual(saved(), archive)
    const { roster, messages } = archive
    assert.equal(new Set(ids).size, messages.length)
    assert.deepEqual(ids, messages.map(m => m.id))
    const k = squadTeamCount(mode)
    assert.equal(messages.length, 2 + 2 * (12 - k) + 12 + k)
    assert.deepEqual(roster.teams.map(t => t.captainId), [7, 8, 9, 6].slice(0, k).map(i => bots[i].id))
    assert.deepEqual(roster.teams.flatMap(t => t.memberIds).sort(), competitors.map(c => c.id).sort())
    assert.deepEqual(roster.draftOrder.map(p => p.teamId), (k === 2 ? [0,1,1,0,0,1,1,0,0,1] : [0,1,2,3,3,2,1,0]).map(i => squadTeams[i].id))
    assert.deepEqual(roster.draftOrder.map(p => p.pick), Array.from({ length: 12 - k }, (_, i) => i + 1))
    assert.ok(roster.draftOrder.at(-1)!.auto)
    const draft = messages.filter(m => m.channel === 'draft')
    assert.match(draft[0].text, /无缩圈.*4 图.*队长.*蛇形签序/)
    assert.match(draft.at(-1)!.text, /最终分队名单/)
    assert.ok(draft.filter(m => m.phase === 'pitch').every(m => m.text.length <= 80 && m.text.includes('上轮')))
    assert.deepEqual(draft.filter(m => m.phase === 'pick').map(m => m.pickedBotId), roster.draftOrder.map(p => p.pickedBotId))
    for (const team of roster.teams) {
      const same = messages.filter(m => m.channel === 'team:' + team.id)
      assert.deepEqual(same.map(m => m.phase), ['briefing', ...team.memberIds.slice(1).map(() => 'discuss'), 'decision'])
      assert.deepEqual(same.map(m => m.botId), [...team.memberIds, team.captainId])
      assert.ok(team.memberIds.every(id => same.at(-1)!.text.includes(id)))
      const bot = bots.find(b => b.id === team.memberIds[1])!
      const prompt = buildFeedbackPrompt(settings, bot, '', [prior], telemetry, [], 3, archive)
      assert.match(prompt, /对称出生[^\n]*轮转[\s\S]*hill\.teamScores[\s\S]*无缩圈.*全歼.*防划水/)
      assert.match(prompt, /公共选秀记录[\s\S]*最终分队名单/)
      for (const m of messages.filter(m => m.channel !== 'draft')) {
        assert.equal(prompt.includes(m.text), m.teamId === team.id, m.text)
      }
    }
    const before = readFileSync(file, 'utf8')
    assert.deepEqual(await runSquadGroupChat({ ...params, onMessage: () => assert.fail('不应重发') }), archive)
    assert.equal(readFileSync(file, 'utf8'), before)
    await assert.rejects(runSquadGroupChat({ ...params, mode: k === 2 ? 'squad4' : 'squad2' }), /不匹配/)
    await assert.rejects(runSquadGroupChat({ ...params, telemetry: { ...telemetry, round: 3 } }), /不匹配/)
  }
})

test('群聊走真实调度路径，同命令互斥、四通道并行，点将支持大小写和姓名，异常回退，讨论逐条承接', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-channels-'))
  t.after(() => rmSync(root, { recursive: true }))
  const competitors: Competitor[] = config.competitors.slice(0, 10).map((c, i) => ({ ...c, id: 'p' + i,
    adapter: (['codex', 'agy', 'command', 'command'] as const)[i % 4], cmd: i % 4 === 2 ? '甲' : '乙' }))
  const settings: LeagueConfig = { ...config, mode: 'squad2', competitors }
  const telemetry: RoundTelemetry = { ...roundEnvironment(settings, 0), round: 0, battleChatter: [], metrics: [],
    deathMoments: {}, lounge: [], matches: [] }
  const requests: string[] = [], picks: string[] = []
  const warnings = t.mock.method(console, 'warn', () => {})
  const guides: string[] = [], submitted: string[] = []
  const active = new Set<string>()
  let peak = 0, overlap = false
  const file = join(root, 'group-chat.json')
  const adapter = async (input: AdapterInput) => {
    const { competitor: c, prompt } = input
    requests.push(prompt)
    guides.push(readFileSync(join(input.workspaceDir, 'AGENTS.md'), 'utf8'))
    submitted.push(readFileSync(input.promptFile, 'utf8'))
    const key = c.adapter === 'command' ? c.cmd! : c.adapter
    if (active.has(key)) overlap = true
    active.add(key)
    peak = Math.max(peak, active.size)
    await delay(3)
    active.delete(key)
    if (prompt.includes('公共选秀群聊全文')) {
      const i = picks.push(prompt)
      if (i === 4) throw new Error('测试断线')
      return fixtureReply(i === 1 ? 'PICK: P9\n强援入列' : i === 2 ? 'PICK：' + competitors[8].name : i === 3 ? 'PICK: p7' : 'PICK: 无效')
    }
    const team = prompt.match(/你正在(.队)的私密战术群/)?.[1]
    return { ...fixtureReply(team ? `${team}密令-${c.id}` : `自荐-${c.id}`), thinkingSource: 'none' as const, thinkingTokens: 12 }
  }
  const params = { file, telemetry, config: settings, history: [], mode: 'squad2' as const, options: { mock: false }, adapter }
  const { messages, roster } = await runSquadGroupChat(params)
  assert.equal(overlap, false)
  assert.equal(peak, 4)
  assert.deepEqual(requests, submitted)
  assert.ok(guides.every(s => s.includes('仅参加联赛群聊') && !s.includes('交付复盘和完整控制器')))
  assert.equal(warnings.mock.callCount(), 1)
  assert.match(String(warnings.mock.calls[0].arguments[0]), /测试断线/)
  assert.equal(picks.length, 7)
  assert.ok(picks.every(p => p.includes('自荐-p9') && p.includes('自荐-p2')))
  assert.match(picks[1], /强援入列/)
  assert.deepEqual(roster.draftOrder.map(p => p.pickedBotId), ['p9', 'p8', 'p7', 'p2', 'p3', 'p4', 'p5', 'p6'])
  assert.deepEqual(roster.draftOrder.map(p => !!p.auto), [false, false, false, true, true, true, true, true])
  assert.ok(messages.filter(m => m.phase === 'pitch').every(m => m.thinkingTokens === 12 && m.durationMs === 3))
  for (const team of roster.teams) {
    const chat = requests.filter(p => p.includes('你正在' + team.name))
    const rival = roster.teams.find(t => t !== team)!
    assert.equal(chat.length, team.memberIds.length + 1)
    for (const [i, prompt] of chat.entries()) {
      assert.ok(!prompt.includes(rival.name + '密令'))
      assert.deepEqual(team.memberIds.filter(id => prompt.includes(team.name + '密令-' + id)), team.memberIds.slice(0, i))
    }
  }
  const calls = requests.length
  await runSquadGroupChat(params)
  assert.equal(requests.length, calls)
})

test('群聊取消时等待占用通道退出，停止排队请求，恢复后跳过已提交的拉票', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-chat-stop-'))
  t.after(() => rmSync(root, { recursive: true }))
  const file = join(root, 'group-chat.json')
  const competitors = config.competitors.slice(0, 8).map(c => ({ ...c, adapter: 'codex' as const }))
  const settings: LeagueConfig = { ...config, mode: 'squad2', competitors }
  const telemetry: RoundTelemetry = { ...roundEnvironment(settings, 0), round: 0, battleChatter: [], metrics: [],
    deathMoments: {}, lounge: [], matches: [] }
  const controller = new AbortController()
  const called: string[] = []
  let cleaned = false
  const params = { file, telemetry, config: settings, history: [], mode: 'squad2' as const, options: { mock: false } }
  await assert.rejects(runSquadGroupChat({ ...params, signal: controller.signal, adapter: async ({ competitor }) => {
    called.push(competitor.id)
    if (called.length === 2) {
      controller.abort()
      await delay(5)
      cleaned = true
    }
    return fixtureReply('我来带路。')
  } }), /abort/i)
  assert.ok(cleaned)
  assert.deepEqual(called, [competitors[2].id, competitors[3].id])
  const archive = await runSquadGroupChat({ ...params, options: { mock: true } })
  const pitches = archive.messages.filter(m => m.phase === 'pitch')
  assert.equal(pitches.length, 6)
  assert.equal(pitches[0].text, '我来带路。')
  assert.equal(pitches[1].botId, competitors[3].id)
})

test('季中淘汰后走完 boss → squad2 → squad4，群聊 SSE 和重连、归档接口、分队录像、剪辑包一致', async t => {
  const root = mkdtempSync(join(tmpdir(), 'league-elimination-'))
  t.after(() => rmSync(root, { recursive: true }))
  const directory = join(root, 'seasons'), season = 'midseason', dir = join(directory, season)
  const configText = JSON.stringify({ ...config, maxTicks: 90, rules: { ...config.rules, bulletSpeed: 720 } })
  writeFileSync(join(root, 'config.json'), configText)
  const load = <T>(path: string): T => JSON.parse(readFileSync(join(dir, path), 'utf8'))
  const options = { season, rounds: 2, matches: 4, schedule: ['boss', 'squad2', 'squad4'] as LeagueConfig['schedule'],
    manualGate: true, mock: true, fastMock: true, evalOnly: false }
  const hub = new LiveHub(), get = testApi(directory, hub)
  const events: { msg: GroupChatMessage; roster: SquadRoster }[] = []
  function connect() {
    const client = Object.assign(new EventEmitter(), {
      writeHead() {}, write(packet: string) {
        if (packet.startsWith('event: group_chat')) events.push(JSON.parse(packet.split('data: ')[1]))
      },
    }) as unknown as ServerResponse
    hub.subscribe(client)
    t.after(() => { client.emit('close') })
  }
  connect()
  const resume = () => runSeason({ ...options, resume: true }, directory, hub)
  await runSeason(options, directory, hub)
  await resume()
  assert.equal(hub.state.awaiting?.stage, 'evolution')
  const first = 'rounds/round-01'
  const boss = load<RoundTelemetry>(first + '/telemetry.json')
  assert.equal(boss.matches.length, 13)
  assert.ok(boss.metrics[0].points > boss.metrics.at(-1)!.points)
  const eliminated = boss.metrics.at(-1)!.botId
  const saved = load<Season>('season.json')
  saved.eliminated = [{ botId: eliminated, afterRound: 1, reason: '末位淘汰' }]
  writeFileSync(join(dir, 'season.json'), JSON.stringify(saved))
  const active = bots.map(b => b.id).filter(id => id !== eliminated)
  for (const [i, mode] of (['squad2', 'squad4'] as const).entries()) {
    const folder = i ? 'rounds/round-02' : first
    const next = i ? 'verification' : 'rounds/round-02'
    events.length = 0
    await resume()
    const chat = load<GroupChatArchive>(folder + '/group-chat.json')
    const roster = load<SquadRoster>(next + '/roster.json')
    assert.deepEqual(roster, chat.roster)
    assert.equal(roster.mode, mode)
    assert.deepEqual(roster.teams.flatMap(t => t.memberIds).sort(), [...active].sort())
    assert.deepEqual(events.map(e => e.msg), chat.messages)
    assert.deepEqual(events.at(-1)!.roster, roster)
    assert.equal(events[0].roster.draftOrder.length, 0)
    assert.equal(hub.state.awaiting?.stage, 'next_round')
    assert.deepEqual(hub.state.eliminatedBotIds, [eliminated])
    const review = await get<{ groupChat: GroupChatArchive; telemetry: RoundTelemetry }>(`seasons/${season}/round?folder=${folder}`)
    assert.deepEqual(review.groupChat, chat)
    assert.equal(review.telemetry.metrics.length, i ? 12 : 13)
    assert.equal(existsSync(join(dir, folder, 'agents', eliminated)), false)
    assert.ok(chat.messages.every(m => m.botId !== eliminated))
    for (const team of roster.teams) for (const id of team.memberIds) {
      const prompt = readFileSync(join(dir, folder, 'agents', id, 'prompt.md'), 'utf8')
      assert.ok(prompt.includes('下一轮模式 ' + mode))
      for (const m of chat.messages.filter(m => m.phase === 'decision')) assert.equal(prompt.includes(m.text), m.teamId === team.id)
    }
    await resume()
    assert.deepEqual(hub.state.groupChat, chat.messages)
    assert.deepEqual(hub.state.squadRoster, roster)
    const played = load<RoundTelemetry>(next + '/telemetry.json')
    assert.deepEqual(played.roster, roster)
    assert.deepEqual(played.metrics.map(m => m.botId).sort(), [...active].sort())
    assert.ok(played.metrics.every(m => !m.errors.length))
    assert.equal(played.matches.length, 4)
    assert.equal(played.rules.shrinking, false)
    for (let n = 0; n < 4; n++) {
      const replay = load<ReplayData>(next + '/replays/match-0' + (n + 1) + '.json')
      assert.deepEqual(replay.roster, roster)
      const w = replayWorld(replay)(0)
      assert.equal(w.tanks.length, 12)
      for (const [index, team] of roster.teams.entries()) {
        assert.equal(team.memberIds.length, i ? 3 : 6)
        for (const [member, id] of team.memberIds.entries()) {
          const tank = w.tanks.find(t => t.botId === id)!
          assert.equal(tank.team, team.id)
          assert.deepEqual({ x: tank.x, y: tank.y }, squadStartPoint(index, roster.teams.length, member, n))
        }
      }
    }
  }
  const final = load<Season>('season.json')
  assert.equal(hub.state.status, 'finished')
  // 整轮恢复和中途接入逐局推送应与归档逐分一致，包括已淘汰选手。
  const resumed = new LiveHub()
  resumed.update({ seasonId: season })
  const expected = new Map<string, number>()
  for (const round of final.rounds.filter(r => r.matches.length)) {
    checkRoundPool(round)
    const raw = new Map<string, number>()
    for (const match of round.matches) {
      resumed.result(match, match.matchIndex <= 2, round)
      for (const row of match.standings) raw.set(row.botId, (raw.get(row.botId) ?? 0) + row.points)
      const total = [...raw.values()].reduce((s, v) => s + v, 0)
      for (const row of resumed.state.standings) {
        const share = total ? Number(((raw.get(row.botId) ?? 0) / total * 400).toFixed(2)) : 0
        assert.equal(row.points, Number(((expected.get(row.botId) ?? 0) + share).toFixed(2)))
      }
    }
    for (const m of round.metrics) expected.set(m.botId, (expected.get(m.botId) ?? 0) + m.points)
  }
  assert.deepEqual(resumed.state.standings, hub.state.standings)
  for (const row of hub.state.standings) assert.equal(row.points, Number(expected.get(row.botId)!.toFixed(2)))
  assert.deepEqual((await get<{ chatFolders: string[] }>(`seasons/${season}`)).chatFolders, [first, 'rounds/round-02'])
  assert.deepEqual(final.eliminated, saved.eliminated)
  assert.deepEqual(final.config.competitors, saved.config.competitors)
  assert.deepEqual(final.rounds.map(r => r.iterations.length), [13, 12, 12, 0])
  assert.deepEqual(final.rounds.map(r => r.roster?.mode), [undefined, undefined, 'squad2', 'squad4'])
  assert.deepEqual(load(first + '/telemetry.json'), boss)
  assert.equal(readFileSync(join(root, 'config.json'), 'utf8'), configText)
  const kit = await get<{ path: string; cards: number }>(`seasons/${season}/export-video-kit`, 200, 'POST')
  assert.equal(kit.cards, 5)
  assert.ok(!readFileSync(join(kit.path, 'cards/capability-evolution.svg'), 'utf8').includes('NaN'))
  const dataset = load<{ rounds: { agents: { botId: string; metric: unknown }[] }[] }>('video-kit/evolution-dataset.json')
  assert.equal(dataset.rounds[3].agents.find(a => a.botId === eliminated)!.metric, null)
})
