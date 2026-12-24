import type { BattleEvent, Bot, Command, GameMode, Grid, Item, ModeConfig, Report, RuleChange, SandboxRules, Tank, Tile, Track } from '../src/engine/types'

export interface Competitor extends Pick<Bot, 'id' | 'name' | 'color' | 'enabled'> {
  adapter: 'codex' | 'agy' | 'doubao' | 'codebuddy' | 'command' | 'mock'
  model?: string
  effort?: string
  binary?: string
  cmd?: string
  args?: string[]
}

export interface LeagueConfig {
  schedule?: GameMode[]
  mode?: GameMode
  modeConfig?: Partial<ModeConfig>
  mapVersion?: 2
  ruleOverrides?: Partial<SandboxRules>
  modeOverrides?: Partial<ModeConfig>
  matches: number
  mapIndices: number[]
  maxTicks: number
  rules: SandboxRules
  timeoutMs: number
  revealOpponentCode: boolean
  sessionMode: 'fresh'
  competitors: Competitor[]
}

export type ThinkingSource = 'raw_cot' | 'explicit_reflection' | 'none'
export interface SquadTeam {
  id: string
  name: string
  color: string
  captainId: string
  memberIds: string[]
}
export interface SquadRoster {
  targetRound: number
  mode: 'squad2' | 'squad4'
  teams: SquadTeam[]
  draftOrder: { pick: number; teamId: string; captainId: string; pickedBotId: string; auto?: boolean }[]
}
export interface GroupChatMessage extends ThinkingInfo {
  id: string
  round: number
  targetRound: number
  channel: string
  channelName: string
  phase: 'pitch' | 'pick' | 'system' | 'briefing' | 'discuss' | 'decision'
  botId: string
  name: string
  color: string
  teamId?: string
  isCaptain?: boolean
  pickedBotId?: string
  auto?: boolean
  text: string
  durationMs?: number
  createdAt: string
}
export interface GroupChatArchive {
  round: number
  targetRound: number
  mode: SquadRoster['mode']
  roster: SquadRoster
  messages: GroupChatMessage[]
}
export interface EliminationRecord {
  botId: string
  afterRound: number
  reason?: string
}
export interface ThinkingInfo {
  thinkingSource?: ThinkingSource
  thinkingTokens?: number
}
export interface LiveBotStream extends ThinkingInfo {
  botId: string
  round: number
  thinking: string
  text: string
  speech: string
  status: string
  active: boolean
}
export interface DoctorResult extends ThinkingInfo {
  botId: string
  name: string
  adapter: Competitor['adapter']
  model?: string
  ok: boolean
  durationMs: number
  snippet: string
  error?: string
}
export type LiveStreamChunk = ThinkingInfo & { replace?: boolean; kind: 'thinking' | 'text' | 'speech' | 'status' | 'tool' | 'error'; text: string }
export interface StreamOptions {
  onStream?: (event: LiveStreamChunk) => void
  signal?: AbortSignal
  fastMock?: boolean
  retryDelayMs?: number
}
export interface AdapterInput extends StreamOptions {
  competitor: Competitor
  prompt: string
  promptFile: string
  workspaceDir: string
  timeoutMs: number
}

export interface AdapterResult extends ThinkingInfo {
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
  hill?: [x: number, y: number, radius: number, ownerBotId: string | null, contested: boolean, scores: Record<string, number>,
    ownerTeam?: string | null, teamScores?: Record<string, number>]
  tanks: [id: number, x: number, y: number, angle: number, turretAngle: number, hp: number,
    shield: number, rapid: number, cooldown: number, kills: number, flash: number, hit: number, say: string,
    vx?: number, vy?: number, trackDistance?: number, shieldRegen?: number, recoil?: number, speechTime?: number][]
  bullets: [owner: number, x: number, y: number, vx: number, vy: number, bounces: number, life?: number][]
  pickups: [type: Item, x: number, y: number][]
  tileDiffs: TileDiff[]
}

export interface MatchSummary {
  matchIndex: number
  mapIndex: number
  mapName: string
  winnerBotId: string | null
  winnerBotIds: string[]
  durationTicks: number
  standings: { botId: string; rank: number; points: number; kills: number; damageDealt?: number; hp: number; survivalTicks: number; hillScore: number; role: Tank['role']; team: string }[]
}

export interface ReplayData extends Omit<MatchSummary, 'standings' | 'winnerBotIds'> {
  roster?: SquadRoster
  winnerBotIds?: string[]
  standings: (Omit<MatchSummary['standings'][number], 'role' | 'team' | 'hillScore'> &
    Partial<Pick<Tank, 'role' | 'team' | 'hillScore'>>)[]
  mode?: GameMode
  modeConfig?: ModeConfig
  mutatorName?: string
  mutatorSummary?: string
  rulesVersion?: number
  rulesDelta?: RuleChange[]
  maxTicks?: number
  totalMatches?: number
  rules: SandboxRules
  initialGrid: Grid
  bots: (Pick<Bot, 'id' | 'name' | 'color'> & { tankId: number } & Partial<Pick<Tank, 'role' | 'team' | 'radius'>>)[]
  reports: Report[]
  effects?: BattleEvent[]
  tracks?: Track[]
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
  incoming: { bounces: number; damage: number; botId: string; x: number; y: number; vx: number; vy: number }[]
  command: Command
}

export interface DeathMoment {
  killerId?: string
  killerHp?: number
  bounces?: number
  firstKill?: boolean
  matchIndex: number
  tick: number
  cause: string
  samples: Snapshot[]
}

export interface Metrics {
  honors: string[]
  ricochetHits: number
  ricochetDamage: number
  hillScore: number
  hillSec: number
  perMap: Record<string, { matches: number; wins: number; avgPoints: number; kills: number; hitRate: number; stuckRatio: number }>
  headToHead: Record<string, { kills: number; deaths: number; damageDealt: number; damageTaken: number }>
  roleStats: { bossMatches: number; bossWins: number; bossKills: number; hunterMatches: number; hunterWins: number; hunterKills: number }
  botId: string
  rank: number
  wins: number
  rawPoints?: number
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

export type Message = Pick<Bot, 'name' | 'color'> & { botId: string; text: string }
export type LoungeMessage = Message & { round: number }
export type BattleChatter = Message & { matchIndex: number; tick: number }
export interface RoundEnvironment {
  mode: GameMode
  modeConfig: ModeConfig
  rules: SandboxRules
  mutatorName?: string
  mutatorSummary?: string
  mapIndices: number[]
  maxTicks: number
  totalMatches: number
  pointScale?: number
  environmentDelta: RuleChange[]
  rulesVersion: number
}
export interface RoundTelemetry extends RoundEnvironment {
  roster?: SquadRoster
  battleChatter: BattleChatter[]
  lounge: LoungeMessage[]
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

export type ApprovalGate = {
  round: number
  stage: 'evolution' | 'next_round'
  reason: string
  pausedAt: string
}

export interface SeasonPlan {
  manualGate?: boolean
  rounds: number
  matches?: number
  mode?: GameMode
  schedule?: GameMode[]
  rules?: Partial<SandboxRules>
  modeConfig?: Partial<ModeConfig>
  mock: boolean
  evalOnly: boolean
  fastMock?: boolean
}

export interface Season {
  eliminated?: EliminationRecord[]
  awaiting?: ApprovalGate | null
  id: string
  createdAt: string
  finishedAt?: string
  stoppedAt?: string
  plan?: SeasonPlan
  config: LeagueConfig
  rounds: RoundSummary[]
}

export interface SeasonSummary extends Pick<Season, 'id' | 'createdAt' | 'awaiting'> {
  finishedAt: string | null
  stoppedAt?: string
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
    speech?: string
    fixAttempted?: boolean
    fixSucceeded?: boolean
    effortFallback?: string
    compiled: boolean
    validation?: string
    changed: boolean
    fallback: boolean
  }) | null
  prompt: string
  thinking?: string
  reflection: string
  response: string
  notes: string
  botCode: string
  playedCode: string
  diff: string
  rawStream: string
}
