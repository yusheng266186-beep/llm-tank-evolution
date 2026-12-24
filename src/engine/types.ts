export const COLS = 28, ROWS = 18, TILE = 40
export const WIDTH = COLS * TILE, HEIGHT = ROWS * TILE, DT = 1 / 60, RADIUS = 18
export type Tile = 0 | 1 | 2 | 3 | 4
export type Grid = Tile[][]
export type Point = { x: number; y: number }
export type Item = 'heal' | 'rapid' | 'shield'
export type Pickup = Point & { type: Item }
export function startingItems(mode: GameMode): Pickup[] {
  return [
    { type: 'heal', x: WIDTH / 2, y: mode === 'boss' ? 5.5 * TILE : HEIGHT / 2 },
    { type: 'shield', x: 5.5 * TILE, y: HEIGHT / 2 },
    { type: 'rapid', x: WIDTH - 5.5 * TILE, y: HEIGHT / 2 },
  ]
}
export type Tool = 'select' | Tile | Item | 'drop'
export type Layers = Record<'aim' | 'vision' | 'grid' | 'speech' | 'shake', boolean>

export const colors = [
  '#22D3EE', '#F97316', '#3B82F6', '#A855F7', '#EAB308', '#10B981',
  '#F43F5E', '#2DD4BF', '#38BDF8', '#FB7185', '#6366F1', '#84CC16', '#E2E8F0',
]
export interface Bot {
  id: string
  name: string
  color: string
  code: string
  enabled: boolean
  wins: number
}
export interface SandboxRules {
  maxHp: number
  tankSpeed: number
  bulletSpeed: number
  cooldown: number
  damage: number
  bounces: number
  shrinking: boolean
  vision: number
  autoPickups: boolean
  friendlyFire: boolean
  timeout: number
}
export const defaults: SandboxRules = {
  maxHp: 100, tankSpeed: 105, bulletSpeed: 360, cooldown: 0.82,
  damage: 14, bounces: 1, shrinking: false, vision: 0,
  autoPickups: true, friendlyFire: false, timeout: 16,
}
export type GameMode = 'ffa' | 'boss' | 'koth' | 'ricochet' | 'mutator' | 'squad2' | 'squad4'
export const isSquadMode = (mode: GameMode) => mode === 'squad2' || mode === 'squad4'
export const squadTeamCount = (mode: GameMode) => mode === 'squad2' ? 2 : mode === 'squad4' ? 4 : 0
export const squadTeams = [
  { id: 'blue', name: '蓝队', color: '#38BDF8' },
  { id: 'red', name: '红队', color: '#F43F5E' },
  { id: 'green', name: '绿队', color: '#10B981' },
  { id: 'gold', name: '金队', color: '#F59E0B' },
] as const
export const tiles = {
  empty: 0, steel: 1, brick: 2, mud: 3, boost: 4, brickMaxHp: 3, mudSpeedScale: .55, boostSpeedScale: 1.45,
}
export const physics = {
  dt: DT, tankRadius: RADIUS, bulletRadius: 3, chassisTurnRate: 3.8, turretTurnRate: 6.5,
  bulletLifeSec: 5, pickupRadius: 12, healRatio: .4, rapidDurationSec: 8, rapidCooldownScale: .5,
  shieldBlocks: 1, zoneMinRadius: 55, pickupIntervalSec: 7, maxPickups: 6, spawnCooldownSec: .35,
  muzzleInset: 1, bulletStep: 4, recoilSec: .14, separation: .56,
}
export const modeDefaults = {
  bossHpMultiplier: 3.2, bossDamageMultiplier: 1.35, bossRadius: 24, bossShieldRegenSec: 14,
  bossCooldownMultiplier: 0.6, bossSpeedMultiplier: 1.12, bossHealRatio: .12,
  hillRadius: 92, hillShiftSec: 18, targetScore: 100, kothPointsPerSec: 10,
  ricochetDamageBonus: 0, zoneShrinkRate: 10, zoneDamagePerSec: 14, mudSpeedScale: tiles.mudSpeedScale,
}
export type ModeConfig = typeof modeDefaults
export const gameModes: Record<GameMode, {
  name: string; description: string; modeConfig: ModeConfig; rules: Partial<SandboxRules>
}> = {
  ffa: { name: '自由混战', description: '各自为战，留意缩圈，生存至最后。', modeConfig: { ...modeDefaults }, rules: {} },
  boss: { name: '一对多·泰坦讨伐', description: '泰坦以重甲和周期护盾迎战联军，联军免友伤，有伤害或击杀的成员共享胜利。',
    modeConfig: { ...modeDefaults }, rules: { friendlyFire: false } },
  koth: { name: '山丘之王·据点争夺', description: '独占转移中的据点得分，争夺时停分，达标即胜。',
    modeConfig: { ...modeDefaults }, rules: {} },
  ricochet: { name: '弹射暗室·折射狙击', description: '钢墙与边界可连续反弹，每次反弹按基础伤害增伤。',
    modeConfig: { ...modeDefaults, ricochetDamageBonus: .35 }, rules: { bounces: 3 } },
  mutator: { name: '规则突变试验场', description: '按轮次切换预设，实时读取当轮物理参数。', modeConfig: { ...modeDefaults }, rules: {} },
  squad2: { name: '双雄军团·6v6', description: '两队蛇形组队协同作战，无缩圈，全歼敌队或团队占点达标即胜。',
    modeConfig: { ...modeDefaults }, rules: { shrinking: false, friendlyFire: false } },
  squad4: { name: '四方争霸·3v3v3v3', description: '四队蛇形组队四方混战，无缩圈，全歼对手或团队占点达标即胜。',
    modeConfig: { ...modeDefaults }, rules: { shrinking: false, friendlyFire: false } },
}
export interface ScenarioInfo {
  mapIndex: number
  mapName: string
  matchIndex: number
  totalMatches: number
  maxTicks: number
  timeLeftSec: number | null
  mutatorName?: string
  mutatorSummary?: string
}
export type RuleValue = number | boolean | string | number[] | null
export type RuleChange = { key: string; from: RuleValue; to: RuleValue }
export interface HillState extends Point {
  active: boolean
  radius: number
  ownerBotId: string | null
  ownerTeam: string | null
  contested: boolean
  scores: Record<string, number>
  teamScores?: Record<string, number>
  targetScore: number
  nextShiftTick: number
}
export interface Command {
  move?: number
  turn?: number
  aimAngle?: number
  turretTurn?: number
  fire?: boolean
  say?: string
}
export interface Tank extends Point {
  team: string
  role: 'normal' | 'boss' | 'hunter'
  radius: number
  shieldRegen: number
  hillScore: number
  recoil: number
  id: number
  botId: string
  name: string
  color: string
  vx: number
  vy: number
  angle: number
  turretAngle: number
  hp: number
  maxHp: number
  shield: boolean
  rapid: number
  cooldown: number
  kills: number
  flash: number
  hit: number
  say: string
  speechTime: number
  trackDistance: number
}
export interface Bullet extends Point {
  team: string
  damage: number
  maxBounces: number
  owner: number
  botId: string
  vx: number
  vy: number
  bounces: number
  life: number
}
export type BattleEvent = Point & { tick: number } & (
  | { kind: 'shot'; angle: number; boss: boolean }
  | { kind: 'bounce'; count: number }
  | { kind: 'hit'; damage: number; count: number }
  | { kind: 'pickup'; item: Item; heal: number }
  | { kind: 'blast' | 'banner'; text: string }
  | { kind: 'brick' | 'break' | 'steel' | 'shield' }
)
export type Track = Point & { angle: number; tick: number }
export type Zone = Point & { active: boolean; radius: number }
export interface Environment {
  mode: GameMode
  modeConfig: ModeConfig
  scenario: ScenarioInfo
  hill: HillState
  rulesVersion: number
  rulesDelta: RuleChange[]
}
export interface State extends Environment {
  tick: number
  dt: number
  constants: typeof physics & ModeConfig
  arena: { width: number; height: number; tileSize: number; cols: number; rows: number; grid: Grid; durability: number[][]; tiles: typeof tiles }
  zone: Zone
  self: Tank
  enemies: Tank[]
  allies: Tank[]
  bullets: Bullet[]
  pickups: Pickup[]
  rules: SandboxRules
}
export type Report = { tick: number; text: string; color?: string }
export interface World extends Environment {
  rng?: () => number
  // 联赛泰坦局按初始地形修正空投，避免战车占位和砖墙破坏影响落点。
  pickupGrid?: Grid
  // 无头联赛按事件采样，回调只在订阅时触发。
  observer?: {
    report(event: Report): void
    shot(tank: Tank, bullet: Bullet): void
    bounce?(bullet: Bullet, x: number, y: number): void
    hit(tank: Tank, damage: number, bullet?: Bullet): void
    brick(bullet: Bullet, c: number, r: number, hp: number): void
    pickup(tank: Tank, item: Item): void
  }
  tick: number
  grid: Grid
  durability: number[][]
  zone: Zone
  tanks: Tank[]
  bullets: Bullet[]
  pickups: Pickup[]
  effects: BattleEvent[]
  tracks: Track[]
  reports: Report[]
  nextId: number
  contested: boolean
  revision: number
}
