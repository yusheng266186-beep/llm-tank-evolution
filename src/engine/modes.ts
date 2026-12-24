import {
  defaults, gameModes, isSquadMode, type GameMode, type ModeConfig, type RuleChange, type RuleValue, type SandboxRules,
} from './types'

export { isSquadMode, squadTeamCount, squadTeams } from './types'

export const mutators: {
  name: string; summary: string; rules: Partial<SandboxRules>; config?: Partial<ModeConfig>
}[] = [
  { name: '高速折射', summary: '高速炮弹可多次折射，反弹带来额外伤害。',
    rules: { bulletSpeed: 610, bounces: 4 }, config: { ricochetDamageBonus: .45 } },
  { name: '重甲近战', summary: '增厚装甲、缩短视距，近身重炮交锋。',
    rules: { maxHp: 210, tankSpeed: 88, vision: 320, damage: 38, bounces: 0 } },
  { name: '迷雾雷达', summary: '短视距高速侦察，主动寻找目标。', rules: { vision: 230, tankSpeed: 165 } },
  { name: '狂暴连射', summary: '单发伤害降低，冷却大幅缩短。', rules: { cooldown: .23, damage: 8 } },
  { name: '急速缩圈', summary: '安全区快速收缩，圈外伤害提高。', rules: { shrinking: true },
    config: { zoneShrinkRate: 18, zoneDamagePerSec: 17 } },
  { name: '泥潭风暴', summary: '平地提速，泥地严重减速。', rules: { tankSpeed: 155 }, config: { mudSpeedScale: .22 } },
]

// 每轮从赛季基线重算，避免上轮突变残留。显式的单次开赛参数可以覆盖预设。
export function modeSettings(mode: GameMode, round: number, base = defaults,
  config: Partial<ModeConfig> = {}, overrides: Partial<SandboxRules> = {}, modeOverrides: Partial<ModeConfig> = {}) {
  const preset = gameModes[mode]
  const mutation = mode === 'mutator' ? mutators[(Math.max(1, round) - 1) % mutators.length] : undefined
  const rules = { ...base, ...preset.rules, ...mutation?.rules, ...overrides }
  if (mode === 'ricochet' && base.bounces !== defaults.bounces && overrides.bounces === undefined) rules.bounces = base.bounces
  if (mode === 'boss' || isSquadMode(mode)) rules.friendlyFire = false
  if (isSquadMode(mode) && overrides.shrinking === undefined) rules.shrinking = false
  return { mode, rules, modeConfig: { ...preset.modeConfig, ...config, ...mutation?.config, ...modeOverrides },
    mutatorName: mutation?.name, mutatorSummary: mutation?.summary }
}

export function changes(before: Record<string, RuleValue>, after: Record<string, RuleValue>): RuleChange[] {
  const delta: RuleChange[] = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const from = before[key] ?? null, to = after[key] ?? null
    if (JSON.stringify(from) !== JSON.stringify(to)) delta.push({ key, from, to })
  }
  return delta
}
