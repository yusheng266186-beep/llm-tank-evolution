import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { acquireLock, archiveRoot, checkId, nextRoundConfig, positive, replace, seasons, selectConfig, validateConfig, type Options } from './config'
import type { LiveHub } from './liveHub'
import { shortDraw } from '../src/engine/world'
import type { Bot } from '../src/engine/types'
import { runRoundMatches, type MatchProgress } from './headless'
import type { runAdapter } from './adapters'
import { iterate } from './iteration'
import { buildFeedbackPrompt, percent, rivalFacts, roundEnvironment, roundTo, scoring, trend } from './telemetry'
import type { AgentArchive, ApprovalGate, LeagueConfig, RoundSummary, RoundTelemetry, Season } from './types'

export { initLeague, leagueId, positive } from './config'

const number = (n: number) => String(n).padStart(2, '0')
const read = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : ''
const json = (data: unknown) => JSON.stringify(data, null, 2) + '\n'

function title(r: RoundSummary) {
  switch (r.phase) {
    case 'seed': return '第 0 轮 · 起跑 v1'
    case 'evolution': return `第 ${r.round} 轮 · v${r.playedVersion} → v${r.outputVersion}`
    case 'verification': return `终局验证 · v${r.playedVersion}`
    case 'eval': return '独立评测 · 当前脚本'
  }
}

function saveRound(dir: string, season: Season, summary: RoundSummary) {
  const previous = season.rounds.at(-1)
  const { matches, metrics, iterations, folder } = summary
  const table = metrics.map(m => {
    const change = trend(m, previous?.metrics.find(p => p.botId === m.botId))
    return `| ${m.rank} | ${m.botId} | ${m.points} | ${m.wins} | ${m.kills}/${m.deaths} | ${percent(m.hitRate)} | ${m.avgSurvivalSec} | ${percent(m.stuckRatio)} | ${m.timeouts}/${m.errors.length} | ${change} |`
  })
  const results = matches.map(m => `${m.mapName}（${m.durationTicks} 帧）${m.winnerBotIds.join('、') || shortDraw(m.standings.filter(t => t.hp > 0).length)}`)
  const facts = metrics.map(m => `${m.botId} ${m.points} 分 ${m.wins} 胜 ${m.kills} 杀`).join('，')
  const changes = iterations.map(i => `- [${i.botId}](agents/${i.botId}/reflection.md) · ${i.fallback ? '回退：' + i.error : i.changed ? '已更新' : '无变化'}`)
  const heading = title(summary)
  const report = [`# ${heading}`, [summary.mode, summary.mutatorName, summary.mutatorSummary].filter(Boolean).join(' · '), scoring]
  if (summary.pointScale !== undefined) report.push(`单局保留原始积分，本轮总分按 ×(${Math.round(summary.totalMatches * summary.pointScale)}/${summary.totalMatches}) 折算计入赛季总榜。`)
  if (summary.environmentDelta.length) report.push('## 环境与参数变更', json(summary.environmentDelta))
  if (summary.lounge.length) report.push('## 选手席', summary.lounge.map(m => '- ' + m.name + '　' + m.text).join('\n'))
  if (table.length) report.push(results.join('，'), [
    '| 名次 | 选手 | 积分 | 胜 | 击杀/阵亡 | 命中 | 平均存活秒 | 卡墙 | 超时/错误 | 较上轮 |',
    '|---|---|---|---|---|---|---|---|---|---|', ...table,
  ].join('\n'))
  if (metrics.length) report.push('## 宿敌交手账本与客观荣誉', metrics.map(m =>
    `- ${m.botId} · ${rivalFacts(m)} 荣誉：${m.honors?.join('、') || '无记录'}`).join('\n'))
  if (changes.length) report.push('## 版本记录', changes.join('\n'))
  const reportFile = join(dir, folder, 'round-summary.md')
  if (!existsSync(reportFile)) replace(reportFile, report.join('\n\n') + '\n')
  const journal = join(dir, 'observer-chronicle.md')
  if (!read(journal).includes(`](${folder}/round-summary.md)`)) appendFileSync(journal, [
    `\n## [${heading}](${folder}/round-summary.md)`, facts || '首版归档，尚未实战。',
    results.join('，'), `回退次数：${iterations.filter(i => i.fallback).length}。`, '### 观察者深度评注\n\n<!-- 在此补充 -->\n',
  ].filter(Boolean).join('\n\n'))
  season.rounds.push(summary)
  replace(join(dir, 'season.json'), json(season))
  console.log(`${heading}  ${facts || iterations.map(i => i.botId).join('、')}`)
}

export function runSeason(options: Options, directory = seasons, hub?: LiveHub, adapter?: typeof runAdapter) {
  const { season: id, signal } = options
  checkId(id)
  const dir = join(directory, id)
  if (options.resume && !existsSync(dir)) throw new RangeError('找不到待恢复的赛季')
  let saved: Season | undefined
  if (options.resume) {
    const source = read(join(archiveRoot(directory, id), 'season.json'))
    if (!source) throw new RangeError('找不到待恢复的赛季')
    saved = JSON.parse(source) as Season
    if (saved.id !== id || saved.finishedAt) throw new RangeError('赛季不匹配或已完成')
    validateConfig(saved.config)
    const prior = saved.rounds.at(-1)
    const legacy = { ...options, mock: saved.config.competitors.every(c => c.adapter === 'mock'),
      rounds: Math.max(options.rounds, prior?.round ?? 0, 1), matches: saved.config.matches, mode: saved.config.mode }
    options = { ...(saved.plan ?? legacy), season: id, resume: true,
      manualGate: options.manualGate ?? saved.plan?.manualGate ?? false }
    positive(options.rounds, 'rounds')
  } else if (existsSync(dir)) throw new RangeError(`赛季 ${id} 已存在，请使用新的赛季 ID 或 --resume`)
  const config = saved?.config ?? selectConfig(options, directory)
  const release = acquireLock(join(directory, '.' + id + '.lock'))
  let releaseCLI: (() => void) | undefined
  try {
    if (!options.mock && !options.evalOnly) releaseCLI = acquireLock(join(dirname(directory), '.league-run.lock'))
  } catch (error) {
    release()
    throw error
  }
  const work = (signal?: AbortSignal) => play(options, config, dir, signal, hub, saved, adapter)
  const first = roundEnvironment(config, 1)
  const task = hub ? hub.start(id, first.mode, options.rounds, first.totalMatches, work, signal) : work(signal)
  return task.finally(() => { release(); releaseCLI?.() })
}

const roundFolder = (n: number) => 'rounds/round-' + number(n)
const load = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8'))

function restoredAgent(agentDir: string) {
  const { botId, changed, fallback, error, speech } = load<NonNullable<AgentArchive['meta']>>(join(agentDir, 'meta.json'))
  return { code: readFileSync(join(agentDir, 'bot.js'), 'utf8'), notes: read(join(agentDir, 'notes.md')),
    speech, iteration: { botId, changed, fallback, error } }
}

async function runChannels({ competitors }: LeagueConfig, signal: AbortSignal | undefined,
  run: (index: number, signal: AbortSignal) => Promise<void>) {
  const channels = new Map<string, number[]>()
  competitors.forEach(({ adapter, cmd }, i) => {
    const key = adapter === 'command' ? 'command:' + (cmd || '') : adapter
    if (!channels.has(key)) channels.set(key, [])
    channels.get(key)!.push(i)
  })
  const failure = new AbortController()
  const stop = signal ? AbortSignal.any([signal, failure.signal]) : failure.signal
  const tasks = [...channels.values()].map(async queue => {
    // 重试、急救和归档均占用当前通道，完成后才放行下一辆车。
    for (const i of queue) {
      stop.throwIfAborted()
      await run(i, stop)
    }
  })
  try {
    await Promise.all(tasks)
    stop.throwIfAborted()
  } catch (error) {
    // 先停掉其余进程并等待清理，之后才允许写停止断点并释放赛季锁。
    failure.abort(error)
    await Promise.allSettled(tasks)
    throw error
  }
}

// 已完赛待复盘的旧轮次沿用当时的地图、局数和计分，直播快照只发送环境字段。
function archivedEnvironment(data: RoundTelemetry) {
  const { round, metrics, matches, deathMoments, lounge, battleChatter, ...environment } = data
  return environment
}

async function play(options: Options, config: LeagueConfig, dir: string, signal?: AbortSignal, hub?: LiveHub,
  saved?: Season, adapter?: typeof runAdapter) {
  const { season: id, resume: _resume, agents: _agents, signal: _signal, ...plan } = options
  const directory = dirname(dir)
  const competitorDir = (id: string) => join(dirname(directory), 'competitors', id)
  const season: Season = saved ?? { id, config, createdAt: new Date().toISOString(), rounds: [] }
  const approvedGate = saved?.awaiting
  season.plan = { ...plan, manualGate: plan.manualGate ?? false }
  const lastRound = season.rounds.at(-1)
  const startFile = join(dir, 'start.json')
  const initial = saved && existsSync(startFile) ? load<{ code: string; notes: string }[]>(startFile)
    : config.competitors.map(c => ({ code: read(join(competitorDir(c.id), 'bot.js')), notes: read(join(competitorDir(c.id), 'notes.md')) }))
  const entrants = lastRound?.outputVersion ? config.competitors.map(c =>
    restoredAgent(join(dir, roundFolder(lastRound.round), 'agents', c.id))) : initial
  const bots: Bot[] = config.competitors.map(({ id, name, color }, i) => ({
    id, name, color, wins: 0, enabled: true, code: entrants[i].code,
  }))
  const notes = entrants.map(c => c.notes)
  if (options.evalOnly) {
    const missing = bots.filter(b => !b.code.trim()).map(b => b.id)
    if (missing.length) throw new Error(`以下选手缺少 bot.js，无法评测：${missing.join('、')}`)
  }
  if (!saved) {
    mkdirSync(dir)
    replace(startFile, json(initial))
    writeFileSync(join(dir, 'observer-chronicle.md'), `# ${id} · 观察者实录\n\n${scoring}\n`)
  }
  for (const r of season.rounds) {
    for (const match of r.matches) hub?.result(match, true, r)
    for (const msg of [...(r.battleChatter ?? []), ...(r.lounge ?? [])]) hub?.message(msg, r.round)
  }
  delete season.awaiting
  delete season.stoppedAt
  replace(join(dir, 'season.json'), json(season))
  console.log(`${saved ? '续跑' : '赛季'} ${id} · ${config.schedule?.join(' → ') || config.mode} · ${bots.length} 车 · 基础局数 ${config.matches}${options.mock ? ' · 本地模拟' : ''}`)
  function pause(round: number, stage: ApprovalGate['stage'], reason: string) {
    season.awaiting = { round, stage, reason, pausedAt: new Date().toISOString() }
    replace(join(dir, 'season.json'), json(season))
    hub?.update({ awaiting: season.awaiting })
    console.log(reason)
  }

  const last = options.evalOnly ? 1 : options.rounds + 1
  const first = lastRound ? lastRound.round + 1 : options.evalOnly ? 1 : 0
  try {
    for (let round = first; round <= last; round++) {
      const phase = options.evalOnly ? 'eval' : !round ? 'seed' : round === last ? 'verification' : 'evolution'
      const upgrade = phase === 'seed' || phase === 'evolution'
      const folder = phase === 'verification' ? 'verification' : roundFolder(round)
      const path = join(dir, folder)
      mkdirSync(path, { recursive: true })
      signal?.throwIfAborted()
      const previous = season.rounds.at(-1)
      const frozen = join(path, 'settings.json')
      if (existsSync(frozen)) {
        const { mode, rules, ruleOverrides, modeConfig, modeOverrides, mapIndices, maxTicks, matches } = load<LeagueConfig>(frozen)
        config = validateConfig({ ...season.config, mode, rules, ruleOverrides, modeConfig, modeOverrides, mapIndices, maxTicks, matches })
      } else {
        if (previous) config = nextRoundConfig(season.config, options, directory)
        replace(frozen, json(config))
      }
      const telemetry = join(path, 'telemetry.json')
      const progressFile = join(path, 'progress.json')
      const pending = join(path, '.pending-match.json')
      const replayPath = (i: number) => join(path, 'replays', `match-${number(i)}.json`)
      const archived = existsSync(telemetry) ? load<RoundTelemetry>(telemetry) : undefined
      const progress = !archived && existsSync(progressFile) ? load<MatchProgress>(progressFile) : undefined
      const already = archived?.matches ?? progress?.matches ?? []
      if (progress && existsSync(pending) && !existsSync(replayPath(already.length))) renameSync(pending, replayPath(already.length))
      const environment = archived ? archivedEnvironment(archived) : roundEnvironment(config, round, previous)
      const replayInfo = { round, folder, mode: environment.mode, totalMatches: environment.totalMatches, pointScale: environment.pointScale }
      for (const match of already) hub?.result(match, true, replayInfo)
      for (const msg of archived?.battleChatter ?? progress?.counters.chatter ?? []) hub?.message(msg, round)
      // 终局验证没有新一批推演，保留最后一轮的输出供观摩。
      if (upgrade) hub?.resetStreams()
      hub?.update({ phase, round, environment, mock: options.mock,
        competitors: bots.map(({ id, name, color }) => ({ id, name, color })), mode: environment.mode, matches: environment.totalMatches,
        matchIndex: already.length, activeBotId: null })
      if (environment.mutatorName || environment.environmentDelta.length) {
        hub?.message({ type: 'environment', round, mutation: environment.mutatorName, delta: environment.environmentDelta })
      }
      let data: RoundTelemetry = archived ?? { ...environment, round, matches: [], metrics: [], deathMoments: {}, lounge: [], battleChatter: [] }
      if (!archived && round) {
        mkdirSync(join(path, 'replays'), { recursive: true })
        const playedRounds = season.rounds.filter(r => r.metrics.length > 0)
        const bossOrder = environment.mode === 'boss' && playedRounds.length
          ? bots.map((b, idx) => ({
            idx,
            pts: roundTo(playedRounds.reduce((s, r) => s + (r.metrics.find(m => m.botId === b.id)?.points ?? 0), 0), 4),
          })).sort((a, b) => b.pts - a.pts || a.idx - b.idx).map(item => item.idx)
          : undefined
        data = await runRoundMatches(config, bots, round, replay => {
          replace(pending, JSON.stringify(replay))
        }, previous, {
          progress,
          bossOrder,
          checkpoint: snapshot => {
            const target = replayPath(snapshot.matches.length)
            if (existsSync(target)) throw new Error('缺少对应遥测断点，已保留现有录像：' + target)
            replace(progressFile, JSON.stringify(snapshot))
            renameSync(pending, target)
          },
          completedMatches: season.rounds.reduce((sum,r) => sum + r.matches.length, 0),
          signal, match: matchIndex => hub?.update({ matchIndex }),
          result: summary => hub?.result(summary, false, replayInfo),
          chatter: msg => hub?.message(msg),
        })
      }
      const lounge = join(path, 'lounge.json')
      if (archived && existsSync(lounge)) data.lounge = load(lounge)
      if (archived) for (const msg of data.lounge) hub?.message(msg, round)
      if (!archived) replace(telemetry, json(data))
      if (!archived || !existsSync(lounge)) replace(lounge, json(data.lounge))
      rmSync(progressFile, { force: true })
      signal?.throwIfAborted()
      const approved = approvedGate?.round === round && approvedGate.stage === 'evolution'
      if (plan.manualGate && upgrade && round > 0 && !approved) {
        return pause(round, 'evolution', `第 ${round} 轮对战已完赛，等待人工审阅战况后放行大模型复盘`)
      }
      const iterations: RoundSummary['iterations'] = []
      if (!upgrade) {
        for (const bot of bots) {
          signal?.throwIfAborted()
          const agentDir = join(path, 'agents', bot.id)
          mkdirSync(agentDir, { recursive: true })
          if (!existsSync(join(agentDir, 'bot.js'))) replace(join(agentDir, 'bot.js'), bot.code)
        }
      } else {
        // 同轮题面只读赛前脚本、笔记和往轮记录。续跑也隔离本轮已归档的发言。
        const upcoming = nextRoundConfig(season.config, options, directory)
        const played = bots.map(b => ({ ...b }))
        const snapshot = { ...data, lounge: [] }
        const results: ReturnType<typeof restoredAgent>[] = []
        await runChannels(config, signal, async (i, stop) => {
          const bot = played[i]
          const agentDir = join(path, 'agents', bot.id)
          const done = existsSync(join(agentDir, 'meta.json'))
          if (!done) hub?.startBot(bot.id)
          const result = done ? restoredAgent(agentDir) : await iterate(upcoming, config.competitors[i], agentDir, round,
            buildFeedbackPrompt(upcoming, bot, notes[i], season.rounds, round ? snapshot : undefined, played, options.rounds),
            bot.code, notes[i], {
              adapter, signal: stop, previous: snapshot, fastMock: options.fastMock,
              onStream: hub && (event => hub.stream(event, bot.id)),
            })
          // 去重、追加和两次原子替换全程同步，通道之间不会交错读写同一份发言列表。
          if (result.speech && !data.lounge.some(m => m.botId === bot.id)) {
            const msg = { round, botId: bot.id, name: bot.name, color: bot.color, text: result.speech }
            data.lounge.push(msg)
            replace(lounge, json(data.lounge))
            // 已存档的实战快照保持原样，续跑发言由 lounge.json 与赛季摘要补齐。
            if (!archived) replace(telemetry, json(data))
            hub?.message(msg)
          }
          const compilation = { ...result.iteration, round, matches: data.matches.length, folder }
          hub?.message({ type: 'compile', round, result: compilation }, done ? round : undefined)
          hub?.finishBot(bot.id, compilation)
          results[i] = result
          if (result.iteration.fallback) console.warn(`${bot.id} 回退：${result.iteration.error}`)
          if (!options.mock) {
            const garage = competitorDir(bot.id)
            mkdirSync(garage, { recursive: true })
            if (read(join(garage, 'bot.js')) !== result.code) replace(join(garage, 'bot.js'), result.code)
            if (read(join(garage, 'notes.md')) !== result.notes) replace(join(garage, 'notes.md'), result.notes)
          }
        })
        results.forEach((result, i) => {
          iterations.push(result.iteration)
          bots[i].code = result.code
          notes[i] = result.notes
        })
      }
      const { deathMoments: _moments, ...summary } = data
      saveRound(dir, season, {
        ...summary, folder, phase, iterations,
        playedVersion: options.evalOnly || !round ? null : round, outputVersion: upgrade ? round + 1 : null,
      })
      // 包括第 0 轮生成 v1 后的首次开赛，以及进化完成后的终局验证。
      if (plan.manualGate && round < last) {
        return pause(round + 1, 'next_round', `第 ${round} 轮已归档，等待人工审阅后放行开打第 ${round + 1} 轮`)
      }
    }
  } catch (error) {
    season.stoppedAt = new Date().toISOString()
    replace(join(dir, 'season.json'), json(season))
    throw error
  }
  season.finishedAt = new Date().toISOString()
  replace(join(dir, 'season.json'), json(season))
  console.log(`已归档 ${directory === seasons ? 'league/seasons/' + id : dir}/`)
}

export function printStatus(id?: string) {
  if (id !== undefined) checkId(id)
  const ids = id !== undefined ? [id] : existsSync(seasons)
    ? readdirSync(seasons).filter(name => existsSync(join(seasons, name, 'season.json'))).sort() : []
  if (!ids.length) console.log('暂无赛季')
  for (const name of ids) {
    const path = join(seasons, name, 'season.json')
    if (!existsSync(path)) throw new Error('找不到赛季：' + name)
    const s: Season = JSON.parse(read(path))
    const bots = s.config.competitors.map(c => c.id)
    const count = s.rounds.flatMap(r => r.matches).length
    const pending = s.awaiting?.stage === 'evolution'
      ? load<RoundTelemetry>(join(seasons, name, roundFolder(s.awaiting.round), 'telemetry.json')).matches.length : 0
    console.log(`赛季 ${s.id} · ${s.awaiting ? '待审批暂停' : s.stoppedAt ? '已停止' : s.finishedAt ? '已完成' : '尚未完成'} · ${count + pending} 局`)
    if (s.awaiting) console.log(`${s.awaiting.reason}（${s.awaiting.stage} · ${s.awaiting.pausedAt}）`)
    console.log(['轮次（名次/积分/胜/杀）', ...bots, '回退'].join(' | '))
    for (const r of s.rounds) {
      const scores = bots.map(bot => {
        const m = r.metrics.find(m => m.botId === bot)
        return m ? `${m.rank}/${m.points}/${m.wins}/${m.kills}` : '—'
      })
      console.log([title(r), ...scores, r.iterations.filter(i => i.fallback).length].join(' | '))
    }
  }
}
