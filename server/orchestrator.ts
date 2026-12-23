import {
  appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { presets } from '../src/engine/maps'
import type { Bot } from '../src/engine/types'
import { runRoundMatches } from './headless'
import { iterate } from './iteration'
import { buildFeedbackPrompt, percent, scoring, trend } from './telemetry'
import type { LeagueConfig, RoundSummary, RoundTelemetry, Season } from './types'

const league = resolve('league')
const configPath = join(league, 'config.json')
const seasons = join(league, 'seasons')
const competitorDir = (id: string) => join(league, 'competitors', id)
const number = (n: number) => String(n).padStart(2, '0')
const read = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : ''
const json = (data: unknown) => JSON.stringify(data, null, 2) + '\n'

function replace(path: string, text: string) {
  const staging = path + '.' + process.pid + '.tmp'
  writeFileSync(staging, text)
  renameSync(staging, path)
}

export const leagueId = /^[\p{L}\d_-][\p{L}\d_.-]*$/u

function checkId(id: string) {
  if (!leagueId.test(id)) throw new Error(`不合法的赛季或选手 ID：${id}`)
}

export function initLeague() {
  if (!existsSync(configPath)) copyFileSync(join(league, 'config.example.json'), configPath)
  const config: LeagueConfig = JSON.parse(read(configPath))
  const ids = new Set<string>()
  for (const { id } of config.competitors) {
    checkId(id)
    if (ids.has(id.toLowerCase())) throw new Error(`选手 ID 重复：${id}`)
    ids.add(id.toLowerCase())
    mkdirSync(competitorDir(id), { recursive: true })
  }
  mkdirSync(seasons, { recursive: true })
  return config
}

export function positive(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} 必须为正整数`)
  return value
}

type Options = { season: string; rounds: number; matches?: number; agents?: string[]; mock: boolean; evalOnly: boolean }

function selectConfig(options: Options) {
  const config = initLeague()
  if (options.agents) {
    for (const id of options.agents) {
      if (!config.competitors.some(c => c.id === id && c.enabled)) throw new Error('选手不存在或已禁用：' + id)
    }
  }
  config.competitors = config.competitors.filter(c => c.enabled && (!options.agents || options.agents.includes(c.id)))
  if (!config.competitors.length) throw new Error('请至少启用一名选手')
  if (options.mock) for (const c of config.competitors) c.adapter = 'mock'
  config.matches = positive(options.matches ?? config.matches, 'matches')
  positive(config.maxTicks, 'maxTicks')
  positive(config.timeoutMs, 'timeoutMs')
  if (!config.mapIndices.length || config.mapIndices.some(i => !Number.isInteger(i) || !presets[i])) {
    throw new Error('mapIndices 需要至少一个有效的预设地图编号')
  }
  if (config.rules.maxHp <= 0 || config.rules.timeout <= 0) throw new Error('最大血量与单帧超时须大于零')
  return config
}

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
  const results = matches.map(m => `${m.mapName}（${m.durationTicks} 帧）${m.winnerBotId ?? '平局'}`)
  const facts = metrics.map(m => `${m.botId} ${m.points} 分 ${m.wins} 胜 ${m.kills} 杀`).join('，')
  const changes = iterations.map(i => `- [${i.botId}](agents/${i.botId}/reflection.md) · ${i.fallback ? '回退：' + i.error : i.changed ? '已更新' : '无变化'}`)
  const heading = title(summary)
  const report = [`# ${heading}`, scoring]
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

export async function runSeason(options: Options) {
  const id = options.season
  checkId(id)
  const config = selectConfig(options)
  const dir = join(seasons, id)
  if (existsSync(dir)) throw new Error(`赛季 ${id} 已存在，请使用新的赛季 ID，以保留原始档案`)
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
  console.log(`赛季 ${id} · ${bots.length} 车 · 每轮 ${config.matches} 局${options.mock ? ' · 本地模拟' : ''}`)
  const last = options.evalOnly ? 1 : options.rounds + 1
  for (let round = options.evalOnly ? 1 : 0; round <= last; round++) {
    const phase = options.evalOnly ? 'eval' : !round ? 'seed' : round === last ? 'verification' : 'evolution'
    const folder = phase === 'verification' ? 'verification' : 'rounds/round-' + number(round)
    const path = join(dir, folder)
    mkdirSync(path, { recursive: true })
    let data: RoundTelemetry = { round, matches: [], metrics: [], deathMoments: {} }
    if (round) {
      mkdirSync(join(path, 'replays'))
      data = await runRoundMatches(config, bots, round, replay => {
        writeFileSync(join(path, 'replays', `match-${number(replay.matchIndex)}.json`), JSON.stringify(replay))
      })
    }
    writeFileSync(join(path, 'telemetry.json'), json(data))
    const iterations: RoundSummary['iterations'] = []
    const upgrade = phase === 'seed' || phase === 'evolution'
    // 以同一份参赛脚本组装本轮所有题面。即使公开源码也不会看到本轮先完成的新版。
    const played = bots.map(b => ({ ...b }))
    for (const [i, bot] of bots.entries()) {
      const agentDir = join(path, 'agents', bot.id)
      if (!upgrade) {
        mkdirSync(agentDir, { recursive: true })
        writeFileSync(join(agentDir, 'bot.js'), bot.code)
        continue
      }
      const prompt = buildFeedbackPrompt(config, played[i], notes[i], season.rounds, round ? data : undefined, played)
      const result = await iterate(config, config.competitors[i], agentDir, round, prompt, bot.code, notes[i])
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
    saveRound(dir, season, {
      round, folder, phase, iterations, metrics: data.metrics, matches: data.matches,
      playedVersion: options.evalOnly || !round ? null : round, outputVersion: upgrade ? round + 1 : null,
    })
  }
  season.finishedAt = new Date().toISOString()
  replace(join(dir, 'season.json'), json(season))
  console.log(`已归档 league/seasons/${id}/`)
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
    console.log(`赛季 ${s.id} · ${s.finishedAt ? '已完成' : '尚未完成'} · ${s.rounds.flatMap(r => r.matches).length} 局`)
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
