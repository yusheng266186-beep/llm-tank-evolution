export const COLS = 28, ROWS = 18, TILE = 40
export const WIDTH = COLS * TILE, HEIGHT = ROWS * TILE, DT = 1 / 60, RADIUS = 18
export type Tile = 0 | 1 | 2 | 3 | 4
export type Grid = Tile[][]
export type Point = { x: number; y: number }
export type Item = 'heal' | 'rapid' | 'shield'
export type Pickup = Point & { type: Item }
export type Tool = 'select' | Tile | Item | 'drop'
export type Layers = Record<'aim' | 'vision' | 'grid' | 'speech', boolean>

export const colors = ['#2563EB', '#DC2626', '#D97706', '#059669', '#7C3AED', '#DB2777', '#0891B2', '#27272A']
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
export interface Command {
  move?: number
  turn?: number
  aimAngle?: number
  turretTurn?: number
  fire?: boolean
  say?: string
}
export interface Tank extends Point {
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
  owner: number
  botId: string
  vx: number
  vy: number
  bounces: number
  life: number
}
export type Particle = Point & {
  vx: number; vy: number; color: string; size: number; life: number; duration: number
}
export type Track = Point & { angle: number; life: number }
export type Zone = Point & { active: boolean; radius: number }
export interface State {
  tick: number
  dt: number
  arena: { width: number; height: number; tileSize: number; cols: number; rows: number; grid: Grid }
  zone: Zone
  self: Tank
  enemies: Tank[]
  bullets: Bullet[]
  pickups: Pickup[]
  rules: SandboxRules
}
export type Report = { tick: number; text: string; color?: string }
export interface World {
  // 无头联赛按事件采样，回调只在订阅时触发。
  observer?: {
    report(event: Report): void
    shot(tank: Tank, bullet: Bullet): void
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
  particles: Particle[]
  tracks: Track[]
  reports: Report[]
  nextId: number
  contested: boolean
  revision: number
}
