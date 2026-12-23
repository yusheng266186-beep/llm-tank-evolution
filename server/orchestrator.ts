import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { checkId, nextRoundConfig, replace, seasons, selectConfig, type Options } from './config'
import type { LiveHub } from './liveHub'
import type { Bot } from '../src/engine/types'
import { runRoundMatches } from './headless'
import { iterate } from './iteration'
import { buildFeedbackPrompt, percent, roundEnvironment, scoring, trend } from './telemetry'
import type { LeagueConfig, RoundSummary, RoundTelemetry, Season } from './types'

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
  const results = matches.map(m => `${m.mapName}（${m.durationTicks} 帧）${m.winnerBotIds.join('、') || '平局'}`)
  const facts = metrics.map(m => `${m.botId} ${m.points} 分 ${m.wins} 胜 ${m.kills} 杀`).join('，')
  const changes = iterations.map(i => `- [${i.botId}](agents/${i.botId}/reflection.md) · ${i.fallback ? '回退：' + i.error : i.changed ? '已更新' : '无变化'}`)
  const heading = title(summary)
  const report = [`# ${heading}`, [summary.mode, summary.mutatorName, summary.mutatorSummary].filter(Boolean).join(' · '), scoring]
  if (summary.environmentDelta.length) report.push('## 环境与参数变更', json(summary.environmentDelta))
  if (summary.lounge.length) report.push('## 选手席', summary.lounge.map(m => '- ' + m.name + '　' + m.text).join('\n'))
  if (table.length) report.push(results.join('，'), [
    '| 名次 | 选手 | 积分 | 胜 | 击杀/阵亡 | 命中 | 平均存活秒 | 卡墙 | 超时/错误 | 较上轮 |',
    '|---|---|---|---|---|---|---|---|---|---|', ...table,
  ].join('\n'))
  if (changes.length) report.push('## 版本记录', changes.join('\n'))
  writeFileSync(join(dir, folder, 'round-summary.md'), report.join('\n\n') + '\n')
  appendFileSync(join(dir, 'observer-chronicle.md'), [
    `\n## [${heading}](${folder}/round-summary.md)`, facts || '首版归档，尚未实战。',
    results.join('，'), `回退次数：${iterations.filter(i => i.fallback).length}。`, '### 观察者深度评注\n\n<!-- 在此补充 -->\n',
  ].filter(Boolean).join('\n\n'))
  season.rounds.push(summary)
  replace(join(dir, 'season.json'), json(season))
  console.log(`${heading}  ${facts || iterations.map(i => i.botId).join('、')}`)
}

export function runSeason(options: Options, directory = seasons, hub?: LiveHub) {
  const config = selectConfig(options, directory)
  const id = options.season
  const dir = join(directory, id)
  if (existsSync(dir)) throw new RangeError(`赛季 ${id} 已存在，请使用新的赛季 ID，以保留原始档案`)
  const lock = join(dirname(directory), '.league-run.lock')
  const external = !options.mock && !options.evalOnly
  if (external) {
    if (existsSync(lock)) {
      const pid = Number(read(lock))
      try { process.kill(pid, 0) }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
        unlinkSync(lock)
      }
      if (existsSync(lock)) throw new RangeError('已有正式联赛运行中，无法并行调用 CLI')
    }
    writeFileSync(lock, String(process.pid), { flag: 'wx' })
  }
  const work = (signal?: AbortSignal) => play(options, config, dir, signal, hub)
  const task = hub ? hub.start(id, config.mode!, options.rounds, config.matches, work) : work()
  return task.finally(() => { if (external) unlinkSync(lock) })
}

async function play(options: Options, config: LeagueConfig, dir: string, signal?: AbortSignal, hub?: LiveHub) {
  const id = options.season
  const directory = dirname(dir)
  const competitorDir = (id: string) => join(dirname(directory), 'competitors', id)
  const bots: Bot[] = config.competitors.map(({ id, name, color }) => ({
    id, name, color, wins: 0, enabled: true, code: read(join(competitorDir(id), 'bot.js')),
  }))
  const notes = bots.map(bot => read(join(competitorDir(bot.id), 'notes.md')))
  if (options.evalOnly) {
    const missing = bots.filter(b => !b.code.trim()).map(b => b.id)
    if (missing.length) throw new Error(`以下选手缺少 bot.js，无法评测：${missing.join('、')}`)
  }

  mkdirSync(dir)
  const season: Season = { id, config, createdAt: new Date().toISOString(), rounds: [] }
  replace(join(dir, 'season.json'), json(season))
  writeFileSync(join(dir, 'observer-chronicle.md'), `# ${id} · 观察者实录\n\n${scoring}\n`)
  console.log(`赛季 ${id} · ${config.mode} · ${bots.length} 车 · 每轮 ${config.matches} 局${options.mock ? ' · 本地模拟' : ''}`)
  const last = options.evalOnly ? 1 : options.rounds + 1
  try {
    for (let round = options.evalOnly ? 1 : 0; round <= last; round++) {
      const phase = options.evalOnly ? 'eval' : !round ? 'seed' : round === last ? 'verification' : 'evolution'
      const folder = phase === 'verification' ? 'verification' : 'rounds/round-' + number(round)
      const path = join(dir, folder)
      mkdirSync(path, { recursive: true })
      signal?.throwIfAborted()
      const previous = season.rounds.at(-1)
      if (previous) config = nextRoundConfig(season.config, options, directory)
      const environment = roundEnvironment(config, round, previous)
      hub?.update({ phase, round, environment, mock: options.mock,
        competitors: bots.map(({ id, name, color }) => ({ id, name, color })), mode: environment.mode, matches: config.matches, matchIndex: 0,
        activeBotId: null })
      if (environment.mutatorName || environment.environmentDelta.length) {
        hub?.message({ type: 'environment', round, mutation: environment.mutatorName, delta: environment.environmentDelta })
      }
      let data: RoundTelemetry = { ...environment, round, matches: [], metrics: [], deathMoments: {}, lounge: [], battleChatter: [] }
      if (round) {
        mkdirSync(join(path, 'replays'))
        data = await runRoundMatches(config, bots, round, replay => {
          writeFileSync(join(path, 'replays', `match-${number(replay.matchIndex)}.json`), JSON.stringify(replay))
        }, previous, {
          completedMatches: season.rounds.reduce((sum,r) => sum + r.matches.length, 0),
          signal, match: matchIndex => hub?.update({ matchIndex }), result: summary => hub?.result(summary),
          chatter: msg => hub?.message(msg),
        })
      }
      const saveTelemetry = () => {
        replace(join(path, 'telemetry.json'), json(data))
        replace(join(path, 'lounge.json'), json(data.lounge))
      }
      saveTelemetry()
      const iterations: RoundSummary['iterations'] = []
      const upgrade = phase === 'seed' || phase === 'evolution'
      // 以同一份参赛脚本组装本轮所有题面。即使公开源码也不会看到本轮先完成的新版。
      const played = bots.map(b => ({ ...b }))
      for (const [i, bot] of bots.entries()) {
        signal?.throwIfAborted()
        const agentDir = join(path, 'agents', bot.id)
        if (!upgrade) {
          mkdirSync(agentDir, { recursive: true })
          writeFileSync(join(agentDir, 'bot.js'), bot.code)
          continue
        }
        const prompt = buildFeedbackPrompt(config, played[i], notes[i], season.rounds, round ? data : undefined, played)
        hub?.update({ activeBotId: bot.id, speakerId: bot.id, thinking: '', text: '', speech: '' })
        const result = await iterate(config, config.competitors[i], agentDir, round, prompt, bot.code, notes[i], {
          signal, fastMock: options.fastMock, onStream: hub && (event => hub.stream(event)),
        })
        if (result.speech) {
          const msg = { round, botId: bot.id, name: bot.name, color: bot.color, text: result.speech }
          data.lounge.push(msg)
          hub?.message(msg)
          saveTelemetry()
        }
        const compilation = { ...result.iteration, round, matches: data.matches.length, folder }
        hub?.message({ type: 'compile', round, result: compilation })
        hub?.update({ activeBotId: null, compilation })
        iterations.push(result.iteration)
        if (result.iteration.fallback) console.warn(`${bot.id} 回退：${result.iteration.error}`)
        // 演练只写入赛季档案，不替换正式选手的代码或笔记。
        if (!options.mock) {
          if (result.code !== bot.code) replace(join(competitorDir(bot.id), 'bot.js'), result.code)
          if (notes[i] !== result.notes) replace(join(competitorDir(bot.id), 'notes.md'), result.notes)
        }
        bot.code = result.code
        notes[i] = result.notes
      }
      const { deathMoments: _moments, ...summary } = data
      saveRound(dir, season, {
        ...summary, folder, phase, iterations,
        playedVersion: options.evalOnly || !round ? null : round, outputVersion: upgrade ? round + 1 : null,
      })
    }
  } catch (error) {
    if (signal?.aborted) {
      season.stoppedAt = new Date().toISOString()
      replace(join(dir, 'season.json'), json(season))
    }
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
    console.log(`赛季 ${s.id} · ${s.stoppedAt ? '已停止' : s.finishedAt ? '已完成' : '尚未完成'} · ${s.rounds.flatMap(r => r.matches).length} 局`)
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
