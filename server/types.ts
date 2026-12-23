import type { Bot, Command, Grid, Item, Report, SandboxRules, Tile } from '../src/engine/types'

export interface Competitor extends Pick<Bot, 'id' | 'name' | 'color' | 'enabled'> {
  adapter: 'codex' | 'agy' | 'doubao' | 'codebuddy' | 'command' | 'mock'
  model?: string
  effort?: string
  binary?: string
  cmd?: string
  args?: string[]
}

export interface LeagueConfig {
  matches: number
  mapIndices: number[]
  maxTicks: number
  rules: SandboxRules
  timeoutMs: number
  revealOpponentCode: boolean
  sessionMode: 'fresh'
  competitors: Competitor[]
}

export interface AdapterInput {
  competitor: Competitor
  prompt: string
  promptFile: string
  workspaceDir: string
  timeoutMs: number
}

export interface AdapterResult {
  rawStream: string
  responseText: string
  thinkingText: string
  exitCode: number
  durationMs: number
  commandLine: string
  tokenUsage?: Record<string, unknown>
  error?: string
}

export type TileDiff = [c: number, r: number, tile: Tile, durability: number]
export interface ReplayFrame {
  tick: number
  zoneRadius: number
  tanks: [id: number, x: number, y: number, angle: number, turretAngle: number, hp: number,
    shield: number, rapid: number, cooldown: number, kills: number, flash: number, hit: number, say: string][]
  bullets: [owner: number, x: number, y: number, vx: number, vy: number, bounces: number][]
  pickups: [type: Item, x: number, y: number][]
  tileDiffs: TileDiff[]
}

export interface MatchSummary {
  matchIndex: number
  mapIndex: number
  mapName: string
  winnerBotId: string | null
  durationTicks: number
  standings: { botId: string; rank: number; points: number; kills: number; hp: number; survivalTicks: number }[]
}

export interface ReplayData extends MatchSummary {
  rules: SandboxRules
  initialGrid: Grid
  bots: (Pick<Bot, 'id' | 'name' | 'color'> & { tankId: number })[]
  reports: Report[]
  frames: ReplayFrame[]
}

export interface Snapshot {
  tick: number
  x: number
  y: number
  hp: number
  speed: number
  nearWall: boolean
  nearest: { botId: string; distance: number; angle: number; speed: number } | null
  incoming: { botId: string; x: number; y: number; vx: number; vy: number }[]
  command: Command
}

export interface DeathMoment {
  matchIndex: number
  tick: number
  cause: string
  samples: Snapshot[]
}

export interface Metrics {
  botId: string
  rank: number
  wins: number
  points: number
  kills: number
  deaths: number
  avgSurvivalSec: number
  shotsFired: number
  shotsHit: number
  hitRate: number
  damageDealt: number
  damageTaken: number
  bricksBroken: number
  pickups: Record<Item, number>
  stuckRatio: number
  blockedShotRatio: number
  mudRatio: number
  zoneDamageTaken: number
  avgSpeed: number
  avgEngagementDistance: number
  avgMs: number
  maxMs: number
  timeouts: number
  errors: string[]
  say: string[]
}

export interface RoundTelemetry {
  round: number
  matches: MatchSummary[]
  metrics: Metrics[]
  deathMoments: Record<string, DeathMoment[]>
}

export interface RoundSummary extends Omit<RoundTelemetry, 'deathMoments'> {
  phase: 'seed' | 'evolution' | 'verification' | 'eval'
  folder: string
  playedVersion: number | null
  outputVersion: number | null
  iterations: { botId: string; fallback: boolean; changed: boolean; error?: string }[]
}

export interface Season {
  id: string
  createdAt: string
  finishedAt?: string
  config: LeagueConfig
  rounds: RoundSummary[]
}

export interface SeasonSummary extends Pick<Season, 'id' | 'createdAt'> {
  finishedAt: string | null
  roundsCount: number
  matchesCount: number
  competitors: Competitor[]
  isMock: boolean
}

export interface AgentArchive {
  meta: (Omit<AdapterResult, 'rawStream' | 'responseText' | 'thinkingText'> & {
    botId: string
    adapter: Competitor['adapter']
    model?: string
    round: number
    outputVersion: number
    source: 'import' | 'adapter'
    compiled: boolean
    validation?: string
    changed: boolean
    fallback: boolean
  }) | null
  prompt: string
  reflection: string
  response: string
  notes: string
  botCode: string
  playedCode: string
  diff: string
  rawStream: string
}
