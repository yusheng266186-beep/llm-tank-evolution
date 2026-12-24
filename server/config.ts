import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { mapIndex, presets } from '../src/engine/maps'
import { defaults, gameModes, modeDefaults } from '../src/engine/types'
import type { Competitor, LeagueConfig, SeasonPlan } from './types'

export const adapterKey = ({ adapter, cmd }: Competitor) => adapter === 'command' ? 'command:' + (cmd || '') : adapter

export const seasons = resolve('league/seasons')
export const leagueId = /^[\p{L}\d_-][\p{L}\d_.-]*$/u

export function checkId(id: string) {
  if (typeof id !== 'string' || !leagueId.test(id)) throw new RangeError('赛季或选手 ID 不合法')
}

export function positive(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(name + ' 必须为正整数')
  return value
}

let stagingId = 0
export function replace(path: string, text: string) {
  const staging = `${path}.${process.pid}.${++stagingId}.tmp`
  writeFileSync(staging, text, { flag: 'wx' })
  renameSync(staging, path)
}

function validateParams<T extends object>(input: object, base: T) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RangeError('规则参数必须为对象')
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(base, key) || typeof value !== typeof base[key as keyof T]) throw new RangeError('规则字段不合法：' + key)
    if (typeof value === 'boolean') continue
    const zero = ['bounces', 'vision', 'ricochetDamageBonus', 'zoneShrinkRate', 'zoneDamagePerSec'].includes(key)
    if (!Number.isFinite(value) || (zero ? value < 0 : value <= 0) || (key === 'bounces' && !Number.isInteger(value))) {
      throw new RangeError('规则数值不合法：' + key)
    }
  }
}

export function validateConfig(config: LeagueConfig) {
  if (!config || !Array.isArray(config.competitors) || !config.competitors.length) throw new RangeError('配置缺少选手')
  const ids = new Set<string>()
  for (const c of config.competitors) {
    if (!c || typeof c.name !== 'string' || typeof c.color !== 'string' || typeof c.enabled !== 'boolean'
      || !['codex', 'agy', 'doubao', 'codebuddy', 'command', 'mock'].includes(c.adapter)
      || [c.model, c.effort, c.cmd, c.binary].some(v => v !== undefined && typeof v !== 'string')
      || (c.args !== undefined && (!Array.isArray(c.args) || c.args.some(v => typeof v !== 'string')))) {
      throw new RangeError('选手配置不合法')
    }
    checkId(c.id)
    if (ids.has(c.id.toLowerCase())) throw new RangeError('选手 ID 重复：' + c.id)
    ids.add(c.id.toLowerCase())
  }
  if (config.sessionMode !== 'fresh' || typeof config.revealOpponentCode !== 'boolean') throw new RangeError('会话或公开规则不合法')
  positive(config.matches, 'matches')
  positive(config.maxTicks, 'maxTicks')
  if (!Number.isSafeInteger(config.timeoutMs) || config.timeoutMs < 0) {
    throw new RangeError('timeoutMs 必须为非负整数（0 表示不限时）')
  }
  if (!Array.isArray(config.mapIndices) || !config.mapIndices.length) throw new RangeError('至少选择一张地图')
  const legacy = config.mapVersion === undefined && config.mode === undefined
  config.mapIndices = config.mapIndices.map(i => mapIndex(i, legacy))
  if (config.mapIndices.some(i => !Number.isInteger(i) || !presets[i])) throw new RangeError('预设地图编号不合法')
  config.mapVersion = 2
  if (config.mode === undefined) config.mode = 'ffa'
  if (typeof config.mode !== 'string' || !Object.hasOwn(gameModes, config.mode)) throw new RangeError('游戏模式不合法')
  if (config.schedule !== undefined && (!Array.isArray(config.schedule) ||
    config.schedule.some(m => typeof m !== 'string' || !Object.hasOwn(gameModes, m)))) throw new RangeError('混合赛程模式不合法')
  validateParams(config.rules, defaults)
  if (Object.keys(defaults).some(key => !Object.hasOwn(config.rules, key))) throw new RangeError('规则字段不完整')
  if (config.modeConfig !== undefined) validateParams(config.modeConfig, modeDefaults)
  if (config.modeOverrides !== undefined) validateParams(config.modeOverrides, modeDefaults)
  if (config.ruleOverrides !== undefined) validateParams(config.ruleOverrides, defaults)
  return config
}

export function initLeague(directory = seasons) {
  const league = dirname(directory)
  const file = join(league, 'config.json')
  mkdirSync(directory, { recursive: true })
  if (!existsSync(file)) copyFileSync(resolve('league/config.example.json'), file)
  const config = validateConfig(JSON.parse(readFileSync(file, 'utf8')))
  for (const { id } of config.competitors) mkdirSync(join(league, 'competitors', id), { recursive: true })
  return config
}

// 续跑时保留 manualGate 的缺省状态，由存档决定是否需要逐阶段放行。
export type Options = SeasonPlan & {
  season: string
  resume?: boolean
  agents?: string[]
  signal?: AbortSignal
}

export function selectConfig(options: Options, directory = seasons) {
  checkId(options.season)
  positive(options.rounds, 'rounds')
  const config = initLeague(directory)
  if (options.agents !== undefined) {
    if (!Array.isArray(options.agents)) throw new RangeError('agents 必须为选手 ID 数组')
    for (const id of options.agents) {
      if (!config.competitors.some(c => c.id === id && c.enabled)) throw new RangeError('选手不存在或已禁用：' + id)
    }
  }
  config.competitors = config.competitors.filter(c => c.enabled && (!options.agents || options.agents.includes(c.id)))
  if (!config.competitors.length) throw new RangeError('请至少启用一名选手')
  if (options.mock) for (const c of config.competitors) c.adapter = 'mock'
  return applyOptions(config, options)
}

// 每轮固定一份环境快照。选手与调用方式在开赛时确定，配置更新只影响下一轮的比赛参数。
export function nextRoundConfig(start: LeagueConfig, options: Options, directory: string) {
  const file = join(dirname(directory), 'config.json')
  const saved = existsSync(file) ? validateConfig(JSON.parse(readFileSync(file, 'utf8'))) : start
  const { mode, modeConfig, modeOverrides, rules, ruleOverrides, mapIndices, maxTicks, matches } = saved
  return applyOptions({ ...start, mode, modeConfig, modeOverrides, rules, ruleOverrides, mapIndices, maxTicks, matches }, options)
}

function applyOptions(config: LeagueConfig, options: Options) {
  if (options.mode !== undefined) config.mode = options.mode
  if (options.schedule !== undefined) config.schedule = options.schedule
  if (options.matches !== undefined) config.matches = options.matches
  if (options.rules !== undefined) {
    validateParams(options.rules, defaults)
    config.ruleOverrides = { ...config.ruleOverrides, ...options.rules }
    Object.assign(config.rules, options.rules)
  }
  if (options.modeConfig !== undefined) {
    validateParams(options.modeConfig, modeDefaults)
    config.modeOverrides = { ...config.modeOverrides, ...options.modeConfig }
  }
  validateConfig(config)
  if ((config.schedule?.length ? config.schedule.includes('boss') : config.mode === 'boss') && config.competitors.length < 2) throw new RangeError('泰坦讨伐至少需要两辆车')
  return config
}

// 同一赛季只允许一个写入者。正式联赛与真机体检还共享 CLI 配额锁。
export function acquireLock(lock: string) {
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'))
    try { process.kill(pid, 0) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
      unlinkSync(lock)
    }
    if (existsSync(lock)) throw new RangeError('已有联赛或体检运行中，无法并行调用')
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx' })
  return () => unlinkSync(lock)
}

// 续跑和导出会写入档案，禁止通过档案内的链接访问其他路径。
export function archiveRoot(directory: string, id: string) {
  checkId(id)
  const root = join(realpathSync(directory), id)
  if (realpathSync(root) !== root || readdirSync(root, { recursive: true, withFileTypes: true }).some(entry => entry.isSymbolicLink())) {
    throw new RangeError('档案路径不能包含软链接')
  }
  return root
}
