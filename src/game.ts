import { changes, modeSettings } from './engine/modes'
import { builtins, human, reinforcements } from './bots/builtins'
import { makeMap, presets, spawns, squadStartPoint, startPoint } from './engine/maps'
import {
  defaults, DT, WIDTH, HEIGHT, isSquadMode, squadTeamCount, type Bot, type Command, type Layers, type Point,
  type GameMode, type ModeConfig, type SandboxRules, type Tank, type Tool,
} from './engine/types'
import {
  addStartingItems, angleDiff, bulletDamage, clamp, getState, hillWon, landing, makeWorld, outcome, placements, report, resultText, spawn, step, teamCount, updateZone,
} from './engine/world'
import { Runner } from './sandbox/runner'

const STORAGE = 'llm-tank-garage-v1'
const CAREER_STORAGE = 'llm-tank-career-v1'
function loadBots(): Bot[] {
  const raw = localStorage.getItem(STORAGE)
  if (!raw) return structuredClone(builtins)
  try {
    return JSON.parse(raw)
  } catch (error) {
    console.error('无法读取模型车库', error)
    return structuredClone(builtins)
  }
}

export interface CareerRecord {
  botId: string
  name: string
  color: string
  matches: number
  wins: number
  kills: number
  deaths: number
  shots: number
  hits: number
  ricochetHits: number
  damage: number
  points: number
  streak: number
  bestStreak: number
}

function loadCareer(): Record<string, CareerRecord> {
  if (typeof localStorage === 'undefined') return {}
  const raw = localStorage.getItem(CAREER_STORAGE)
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

export interface MatchRow {
  botId: string
  name: string
  color: string
  role: Tank['role']
  rank: number
  points: number
  kills: number
  deaths: number
  shots: number
  hits: number
  ricochetHits: number
  damage: number
  taken: number
  hp: number
  maxHp: number
  hillScore: number
  survivalSec: number
  won: boolean
  firstBlood: boolean
  badge: string
}

export interface MatchHonor {
  label: string
  botId: string
  name: string
  color: string
  value: string
}

export interface MatchSettlement {
  title: string
  subtitle: string
  durationSec: number
  mode: GameMode
  mapName: string
  winners: MatchRow[]
  rows: MatchRow[]
  honors: MatchHonor[]
}

export function tierOf(r: { matches: number; wins: number; kills: number; deaths: number; points: number; damage: number }) {
  if (!r.matches) return { code: 'C', label: '未定级', cls: 'tier-c', rating: 0 }
  const winRate = r.wins / r.matches
  const avgPts = r.points / r.matches
  const kd = r.kills / Math.max(1, r.deaths)
  const rating = Math.round(winRate * 55 + Math.min(25, avgPts * 3.2) + Math.min(20, kd * 7))
  if (rating >= 74 && r.matches >= 2) return { code: 'S+', label: '传奇统帅', cls: 'tier-sp', rating }
  if (rating >= 58) return { code: 'S', label: '王牌指挥', cls: 'tier-s', rating }
  if (rating >= 42) return { code: 'A', label: '精锐战车', cls: 'tier-a', rating }
  if (rating >= 26) return { code: 'B', label: '标准列装', cls: 'tier-b', rating }
  return { code: 'C', label: '见习列装', cls: 'tier-c', rating }
}

export const clock = (tick: number) => [Math.floor(tick * DT / 60), Math.floor(tick * DT) % 60]
  .map(v => String(v).padStart(2, '0')).join(':')

export interface SeriesScore {
  bot: Bot
  wins: number
  kills: number
  damage: number
  points: number
  shots: number
  hits: number
}
interface Series { completed: number; scores: SeriesScore[] }
interface LiveTracker {
  shots: number; hits: number; ricochetHits: number; damage: Map<number, number>; taken: number; deathTick: number; firstBlood: boolean
}

export class Game {
  rules = { ...defaults }
  mode: GameMode = 'ffa'
  private baseRules = { ...defaults }
  private modeOverrides: Partial<ModeConfig> = {}
  private ruleOverrides: Partial<SandboxRules> = {}
  bossId?: string
  private roundIndex = 0
  private extraMutations = 0
  decisions = new Map<number, Command>()

  mapIndex = 0
  map = makeMap(0)
  world = makeWorld(this.map)
  bots = loadBots()
  player = { ...human }
  runners = new Map<number, Runner>()
  layers: Layers = { aim: false, vision: false, grid: true, speech: true, shake: true }
  tool: Tool = 'select'
  selected = this.bots[0]?.id
  hover?: Point
  dragging?: number
  keys = new Set<string>()
  firing = false
  broadcasting = false
  paused = false
  speed = 1
  series?: Series
  result = ''
  settlement: MatchSettlement | null = null
  holdResult = false
  career: Record<string, CareerRecord> = loadCareer()
  autoNext = 0
  private tracker = new Map<string, LiveTracker>()
  private firstBloodTaken = false
  private frames = 0
  private generation = 0
  private running = false
  private lastTime = 0
  private singleSteps = 0

  get roundNumber() { return this.series ? this.world.scenario.matchIndex : this.roundIndex }
  get batch() { return !!this.series && this.series.completed < 5 }
  get alive() { return this.world.tanks.filter(t => t.hp > 0) }
  get entrants() { return [...this.bots, this.player].filter(b => b.enabled) }

  toggleLayer(key: keyof Layers) {
    this.layers[key] = !this.layers[key]
    if (key === 'vision' && this.layers.vision && !this.rules.vision) {
      report(this.world, '当前全图可见，在规则中设置视野半径可显示视野圈')
    }
  }

  persist() { localStorage.setItem(STORAGE, JSON.stringify(this.bots)) }
  persistCareer() {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CAREER_STORAGE, JSON.stringify(this.career))
  }
  resetCareer() {
    this.career = {}
    for (const bot of this.bots) bot.wins = 0
    this.player.wins = 0
    this.persist()
    this.persistCareer()
  }
  holdSettlement() {
    this.holdResult = true
    this.autoNext = 0
  }
  nextRound() {
    this.holdResult = false
    this.settlement = null
    this.round()
  }

  private invalidate() {
    this.generation++
    this.frames = 0
    this.singleSteps = 0
  }

  dispose() {
    this.invalidate()
    this.runners.forEach(runner => runner.stop())
    this.runners.clear()
    this.decisions.clear()
  }

  round() {
    this.dispose()
    const old = this.world
    const n = this.roundIndex
    const { mode, rules, modeConfig, mutatorName, mutatorSummary } = modeSettings(this.mode, n + this.extraMutations + 1,
      this.baseRules, {}, this.ruleOverrides, this.modeOverrides)
    const mapIndex = this.mapIndex
    const maxTicks = this.batch ? 90 / DT : 0
    const w = this.world = makeWorld(this.map, mode, modeConfig, { mapIndex, mapName: presets[mapIndex],
      matchIndex: this.batch ? this.series!.completed + 1 : 1, totalMatches: this.batch ? 5 : 1, maxTicks, mutatorName, mutatorSummary })
    w.rulesDelta = changes(
      { ...this.rules, ...old.modeConfig, mode: old.mode, mapIndex: old.scenario.mapIndex, maxTicks: old.scenario.maxTicks,
        totalMatches: old.scenario.totalMatches, mutatorName: old.scenario.mutatorName ?? null },
      { ...rules, ...modeConfig, mode, mapIndex, maxTicks, totalMatches: w.scenario.totalMatches, mutatorName: mutatorName ?? null })
    w.rulesVersion = old.rulesVersion + Number(!!w.rulesDelta.length)
    this.rules = rules
    this.roundIndex = n + 1
    this.dragging = undefined
    this.result = ''
    this.settlement = null
    this.holdResult = false
    this.autoNext = 0
    this.tracker.clear()
    this.firstBloodTaken = false
    const touch = (botId: string) => {
      let item = this.tracker.get(botId)
      if (!item) {
        item = { shots: 0, hits: 0, ricochetHits: 0, damage: new Map(), taken: 0, deathTick: 0, firstBlood: false }
        this.tracker.set(botId, item)
      }
      return item
    }
    w.observer = {
      report: () => {},
      shot: t => { touch(t.botId).shots++ },
      hit: (t, damage, b) => {
        const victim = touch(t.botId)
        victim.taken += damage
        if (b) {
          const attacker = touch(b.botId)
          attacker.hits++
          // 同一模型可空降多辆车，按炮弹所属车辆记分，结算时再汇总。
          if (b.botId !== t.botId) attacker.damage.set(b.owner, (attacker.damage.get(b.owner) ?? 0) + damage)
          if (b.bounces > 0) attacker.ricochetHits++
          if (t.hp <= 0 && !this.firstBloodTaken && b.botId !== t.botId) {
            this.firstBloodTaken = true
            attacker.firstBlood = true
          }
        }
        if (t.hp <= 0 && !victim.deathTick) victim.deathTick = w.tick
      },
      brick: () => {},
      pickup: () => {},
    }
    updateZone(this.world, this.rules)
    if (this.rules.autoPickups) addStartingItems(this.world)
    const entrants = this.entrants
    const assigned = entrants.findIndex(b => b.id === this.bossId)
    const bossSeat = mode === 'boss' ? (assigned < 0 ? n % entrants.length : assigned) : undefined
    const teams = squadTeamCount(mode)
    entrants.forEach((bot, i) => {
      const point = teams ? squadStartPoint(i % teams, teams, Math.floor(i / teams), n) : startPoint(i, entrants.length, n, bossSeat)
      this.addTank(bot, point, i === bossSeat)
    })
    report(this.world, presets[this.mapIndex] + ' · ' + this.alive.length + ' 辆坦克入场')
    this.checkTeams()
  }

  setLineup(count: 4 | 12) {
    // 保留用户的脚本、名字与历史战绩。自建模型只撤场，缺席的基准车才补入。
    const lineup = reinforcements.slice(0, count).map(base => ({
      ...(this.bots.find(bot => bot.id === base.id) ?? base), enabled: true, color: base.color,
    }))
    const reserve = this.bots.filter(bot => !lineup.some(b => b.id === bot.id))
    this.bots = [...lineup, ...reserve.map(bot => ({ ...bot, enabled: false }))]
    this.player.enabled = false
    this.selected = lineup[0].id
    this.bossId = undefined
    this.roundIndex = 0
    this.extraMutations = 0
    this.useTool('select')
    this.persist()
    this.restart()
  }

  restart() {
    this.series = undefined
    this.round()
  }

  setMode(mode: GameMode, config: Partial<ModeConfig> = {}) {
    this.mode = mode
    this.modeOverrides = config
    this.ruleOverrides = {}
    this.roundIndex = 0
    this.extraMutations = 0
    this.restart()
  }

  assignBoss(bot: Bot) {
    bot.enabled = true
    this.bossId = bot.id
    this.persist()
    this.restart()
  }

  nextMutation() {
    const w = this.world
    this.extraMutations++
    const next = modeSettings('mutator', this.roundIndex + this.extraMutations, this.baseRules)
    const previous = w.scenario.mutatorName!
    const version = w.rulesVersion
    this.changeRules(next.rules, next.modeConfig)
    this.ruleOverrides = {}
    this.modeOverrides = {}
    Object.assign(w.scenario, { mutatorName: next.mutatorName, mutatorSummary: next.mutatorSummary })
    if (version === w.rulesVersion) {
      w.rulesVersion++
      w.rulesDelta = []
    }
    w.rulesDelta.push({ key: 'mutatorName', from: previous, to: next.mutatorName! })
    const text = '规则突变 · ' + next.mutatorName
    w.effects.push({ tick: w.tick, x: 0, y: 0, kind: 'banner', text })
    report(w, text)
  }

  resetRules() {
    this.baseRules = { ...defaults }
    const { rules, modeConfig } = modeSettings(this.mode, this.roundIndex + this.extraMutations)
    this.changeRules(rules, modeConfig)
    this.ruleOverrides = {}
    this.modeOverrides = {}
  }

  setMap(index: number) {
    this.mapIndex = index
    this.map = makeMap(index)
    this.restart()
  }

  startSeries() {
    this.series = {
      completed: 0,
      scores: this.entrants.map(bot => ({ bot, wins: 0, kills: 0, damage: 0, points: 0, shots: 0, hits: 0 })),
    }
    this.paused = false
    this.round()
  }

  stopSeries() {
    const w = this.world
    if (this.batch) {
      w.rulesDelta = changes({ maxTicks: w.scenario.maxTicks, totalMatches: w.scenario.totalMatches },
        { maxTicks: 0, totalMatches: 1 })
      w.rulesVersion++
      Object.assign(w.scenario, { maxTicks: 0, timeLeftSec: null, matchIndex: 1, totalMatches: 1 })
    }
    this.series = undefined
    this.settlement = null
    this.paused = true
    this.invalidate()
  }

  private checkTeams() {
    const live = this.alive
    this.world.contested = teamCount(this.world, this.rules, live) > 1
  }

  private addTank(bot: Bot, point: Point, boss?: boolean) {
    const t = spawn(this.world, bot, this.rules, point, boss)
    if (t && bot.id !== human.id) this.runners.set(t.id, new Runner(bot.code, this.rules.timeout))
    if (t && this.batch && !this.series!.scores.some(s => s.bot.id === bot.id))
      this.series!.scores.push({ bot, wins: 0, kills: 0, damage: 0, points: 0, shots: 0, hits: 0 })
    return t
  }

  drop(bot: Bot, point: Point) {
    if (!bot.enabled) {
      bot.enabled = true
      this.persist()
    }
    if (this.addTank(bot, point)) {
      report(this.world, bot.name + ' 空降战场', bot.color)
      this.checkTeams()
      if (this.world.contested) this.result = ''
    }
  }

  useTool(tool: Tool) {
    this.tool = tool
    this.firing = false
    this.dragging = undefined
  }

  toggleBot(bot: Bot) {
    bot.enabled = !bot.enabled
    if (bot.enabled) {
      this.drop(bot, spawns[this.alive.length % spawns.length])
      if (bot.id === human.id) this.useTool('select')
    } else {
      this.removeTanks(bot.id)
      report(this.world, bot.name + ' 已撤离', bot.color)
    }
    this.persist()
  }

  private removeTanks(id: string) {
    for (const t of this.world.tanks) {
      if (t.botId !== id) continue
      this.runners.get(t.id)?.stop()
      this.runners.delete(t.id)
    }
    if (this.bossId === id) this.bossId = undefined
    const lostBoss = this.world.tanks.some(t => t.botId === id && t.role === 'boss')
    this.world.tanks = this.world.tanks.filter(t => t.botId !== id)
    if (lostBoss && this.entrants.length) return this.restart()
    this.world.bullets = this.world.bullets.filter(b => b.botId !== id)
    this.checkTeams()
    this.invalidate()
  }

  deleteBot(bot: Bot) {
    this.bots = this.bots.filter(b => b.id !== bot.id)
    this.removeTanks(bot.id)
    if (this.selected === bot.id) {
      this.selected = this.bots[0]?.id
      this.useTool('select')
    }
    this.persist()
  }

  save(bot: Bot) {
    const existing = this.bots.find(b => b.id === bot.id)
    if (existing) Object.assign(existing, bot)
    else this.bots.push(bot)
    this.selected = bot.id
    this.invalidate()
    const tanks = this.world.tanks.filter(t => t.botId === bot.id && t.hp > 0)
    for (const t of tanks) {
      t.name = bot.name
      t.color = bot.color
      t.say = ''
      this.runners.get(t.id)?.stop()
      this.runners.set(t.id, new Runner(bot.code, this.rules.timeout))
    }
    if (!tanks.length) this.drop(bot, spawns[this.alive.length % spawns.length])
    else report(this.world, bot.name + ' 脚本已更新', bot.color)
    this.persist()
  }

  changeRules(next: SandboxRules, config: Partial<ModeConfig> = {}) {
    const w = this.world
    if (w.mode === 'boss' || isSquadMode(w.mode)) next = { ...next, friendlyFire: false }
    const modeConfig = { ...w.modeConfig, ...config }
    const delta = changes({ ...this.rules, ...w.modeConfig }, { ...next, ...modeConfig })
    if (!delta.length) return
    for (const t of w.tanks) {
      if (t.role === 'boss' && t.radius !== modeConfig.bossRadius && t.hp > 0) {
        const pos = landing(w, t, t, modeConfig.bossRadius)
        if (!pos) return report(w, '场地无法容纳新尺寸的泰坦')
        Object.assign(t, pos, { radius: modeConfig.bossRadius })
      }
    }
    for (const t of w.tanks) {
      const maxHp = next.maxHp * (t.role === 'boss' ? modeConfig.bossHpMultiplier : 1)
      t.hp *= maxHp / t.maxHp
      t.maxHp = maxHp
      t.shieldRegen *= modeConfig.bossShieldRegenSec / w.modeConfig.bossShieldRegenSec
      t.cooldown *= next.cooldown / this.rules.cooldown
    }
    if (modeConfig.hillShiftSec !== w.modeConfig.hillShiftSec) w.hill.nextShiftTick = w.tick + Math.ceil(modeConfig.hillShiftSec / DT)
    w.hill.radius = modeConfig.hillRadius
    w.hill.targetScore = modeConfig.targetScore
    w.modeConfig = modeConfig
    w.rulesDelta = delta
    w.rulesVersion++
    for (const b of w.bullets) {
      b.vx *= next.bulletSpeed / this.rules.bulletSpeed
      b.vy *= next.bulletSpeed / this.rules.bulletSpeed
      b.maxBounces = next.bounces
      b.damage = bulletDamage(w, next, b.team, b.bounces)
    }
    for (const key of Object.keys(next) as (keyof SandboxRules)[]) {
      if (next[key] !== this.rules[key]) Object.assign(this.ruleOverrides, { [key]: next[key] })
    }
    if (w.mode === 'ffa') this.baseRules = next
    Object.assign(this.modeOverrides, config)
    this.rules = next
    updateZone(w, next)
    this.checkTeams()
    this.invalidate()
  }

  private controls(t: Tank): Command {
    const held = (key: string) => Number(this.keys.has(key))
    const dx = held('KeyD') - held('KeyA'), dy = held('KeyS') - held('KeyW')
    const diff = angleDiff(Math.atan2(dy, dx), t.angle)
    const reverse = Math.abs(diff) > Math.PI / 2
    const turn = reverse ? angleDiff(diff, Math.PI) : diff
    const aim = this.hover && this.tool === 'select' ? Math.atan2(this.hover.y - t.y, this.hover.x - t.x) : t.turretAngle
    return {
      move: dx || dy ? Math.cos(diff) : 0, turn: dx || dy ? clamp(turn * 5, -1, 1) : 0,
      aimAngle: aim, fire: this.firing && this.tool === 'select',
    }
  }

  pause() {
    this.paused = !this.paused
    this.invalidate()
  }

  singleStep() {
    if (!this.paused) this.pause()
    if (this.result) this.restart()
    this.singleSteps++
    void this.pump()
  }

  // 渲染只累积时间，物理帧依次等待所有活跃控制器返回。
  animate(now: number) {
    const elapsed = this.lastTime ? Math.min(100, now - this.lastTime) : 0
    this.lastTime = now
    if (this.paused) return
    if (this.result) {
      if (this.holdResult) return
      this.autoNext -= elapsed
      if (this.autoNext <= 0) this.round()
      return
    }
    this.frames = Math.min(60, this.frames + elapsed / (DT * 1000) * this.speed)
    void this.pump()
  }

  private async pump() {
    if (this.running || this.result) return
    this.running = true
    const start = performance.now()
    try {
      while (this.singleSteps || (!this.paused && ((this.batch && !this.broadcasting) || this.frames >= 1))) {
        if (this.singleSteps) this.singleSteps--
        else if (!this.batch || this.broadcasting) this.frames--
        const gen = this.generation, w = this.world
        const commands = new Map<number, Command>()
        const actors = this.alive
        await Promise.all(actors.map(async t => {
          const cmd = t.botId === human.id ? this.controls(t) : await this.runners.get(t.id)!.run(getState(w, t, this.rules))
          commands.set(t.id, cmd)
        }))
        if (gen !== this.generation) continue
        this.decisions = commands
        step(w, this.rules, commands, this.dragging)
        if (w.tick % 30 === 0) w.effects = w.effects.filter(e => (w.tick - e.tick) * DT < (e.kind === 'blast' ? 9 : e.kind === 'banner' ? 2.5 : 1.5))
        for (const t of actors) if (t.hp <= 0) this.runners.get(t.id)?.stop()
        const live = this.alive
        const teams = teamCount(w, this.rules, live)
        if (hillWon(w) || (w.contested && teams < 2) || (this.batch && (teams < 2 || w.tick >= w.scenario.maxTicks))) {
          this.finishRound()
          break
        }
        // 快速测分也要为绘制和输入留出时间。
        if (performance.now() - start > 13 && !this.singleSteps) break
      }
    } finally {
      this.running = false
    }
  }

  private finishRound() {
    const w = this.world
    const damageDealt = (t: Tank) => this.tracker.get(t.botId)?.damage.get(t.id) ?? 0
    const result = outcome(w, t => this.tracker.get(t.botId)?.deathTick || w.tick, this.rules, damageDealt)
    const { winners, live } = result
    const wonId = new Set(winners.map(t => t.botId))
    this.result = resultText(winners, live.length)
    report(w, this.result, winners[0]?.color)

    // 按 botId 汇总本局明细并排定名次与积分
    const grouped = new Map<string, ReturnType<typeof placements>>()
    for (const row of placements(w, result, damageDealt, this.rules)) {
      const id = row.tank.botId
      const list = grouped.get(id) ?? []
      list.push(row)
      grouped.set(id, list)
    }
    const rows: MatchRow[] = [...grouped.entries()].map(([botId, places]) => {
      const list = places.map(p => p.tank)
      const rank = places[0].rank
      const damage = list.reduce((sum, t) => sum + damageDealt(t), 0)
      const points = Number(places.reduce((sum, p) => sum + p.points, 0).toFixed(2))
      const stat = this.tracker.get(botId)
      const hp = Math.ceil(list.reduce((s, t) => s + Math.max(0, t.hp), 0))
      const maxHp = Math.ceil(list.reduce((s, t) => s + t.maxHp, 0))
      const kills = list.reduce((s, t) => s + t.kills, 0)
      const deaths = list.filter(t => t.hp <= 0).length
      const hillScore = Math.round(list.reduce((s, t) => s + t.hillScore, 0))
      const role = list.some(t => t.role === 'boss') ? 'boss' : list[0].role
      const survivalTicks = hp > 0 ? w.tick : (stat?.deathTick || w.tick)
      return {
        botId, name: list[0].name, color: list[0].color, role, rank, points, kills, deaths,
        shots: stat?.shots ?? 0, hits: stat?.hits ?? 0, ricochetHits: stat?.ricochetHits ?? 0,
        damage: Math.round(damage), taken: Math.round(stat?.taken ?? 0),
        hp, maxHp, hillScore, survivalSec: Number((survivalTicks * DT).toFixed(1)),
        won: wonId.has(botId), firstBlood: Boolean(stat?.firstBlood), badge: '',
      }
    })
    rows.forEach(row => {
      if (row.won && row.role === 'boss') row.badge = '不败泰坦'
      else if (row.won && w.mode === 'boss') row.badge = '泰坦终结者'
      else if (row.ricochetHits >= 2) row.badge = '折射狙神'
      else if (row.kills >= 3) row.badge = '无双杀神'
      else if (row.won && row.taken === 0 && row.hp === row.maxHp) row.badge = '无伤完胜'
      else if (row.won && row.hp <= row.maxHp * 0.25) row.badge = '残血绝杀'
      else if (row.won && w.mode === 'koth') row.badge = '山丘霸主'
      else if (row.won) row.badge = '战局主宰'
      else if (row.firstBlood) row.badge = '先发制人'
    })

    // 提取本局 4 项竞技荣誉条
    const honors: MatchHonor[] = []
    const fb = rows.find(r => r.firstBlood)
    if (fb) honors.push({ label: '首杀', botId: fb.botId, name: fb.name, color: fb.color, value: 'FIRST BLOOD' })
    const topDmg = [...rows].sort((a, b) => b.damage - a.damage)[0]
    if (topDmg && topDmg.damage > 0) honors.push({ label: '最高输出', botId: topDmg.botId, name: topDmg.name, color: topDmg.color, value: topDmg.damage + ' DMG' })
    const deadeye = [...rows].filter(r => r.shots >= 3).sort((a, b) => (b.hits / b.shots) - (a.hits / a.shots))[0]
    if (deadeye && deadeye.hits > 0) honors.push({ label: '神枪手', botId: deadeye.botId, name: deadeye.name, color: deadeye.color, value: Math.round((deadeye.hits / deadeye.shots) * 100) + '% 命中' })
    const rico = [...rows].sort((a, b) => b.ricochetHits - a.ricochetHits)[0]
    if (rico && rico.ricochetHits > 0) honors.push({ label: '折射之王', botId: rico.botId, name: rico.name, color: rico.color, value: rico.ricochetHits + ' 次折击' })

    const modeNames: Record<GameMode, string> = {
      squad2: '双雄军团·6v6', squad4: '四方争霸·3v3v3v3',
      ffa: '自由混战', boss: '泰坦讨伐 1vN', koth: '山丘之王', ricochet: '弹射暗室', mutator: '规则突变场',
    }
    this.settlement = {
      title: this.result,
      subtitle: `${modeNames[w.mode]}${w.scenario.mutatorName ? ' · ' + w.scenario.mutatorName : ''} · ${w.scenario.mapName} · ${clock(w.tick)}`,
      durationSec: Number((w.tick * DT).toFixed(1)),
      mode: w.mode,
      mapName: w.scenario.mapName,
      winners: rows.filter(r => r.won),
      rows,
      honors,
    }

    // 累加持久化生涯荣誉数据
    for (const row of rows) {
      const rec = this.career[row.botId] ?? {
        botId: row.botId, name: row.name, color: row.color,
        matches: 0, wins: 0, kills: 0, deaths: 0, shots: 0, hits: 0, ricochetHits: 0, damage: 0, points: 0, streak: 0, bestStreak: 0,
      }
      rec.name = row.name
      rec.color = row.color
      rec.matches++
      if (row.won) {
        rec.wins++
        rec.streak++
        rec.bestStreak = Math.max(rec.bestStreak, rec.streak)
      } else {
        rec.streak = 0
      }
      rec.kills += row.kills
      rec.deaths += row.deaths
      rec.shots += row.shots
      rec.hits += row.hits
      rec.ricochetHits += row.ricochetHits
      rec.damage += row.damage
      rec.points = Number((rec.points + row.points).toFixed(2))
      this.career[row.botId] = rec
    }
    this.persistCareer()

    for (const bot of this.entrants) if (wonId.has(bot.id)) bot.wins++
    if (winners.length) this.persist()
    this.autoNext = 5500
    if (this.series && this.batch) {
      for (const score of this.series.scores) {
        const row = rows.find(r => r.botId === score.bot.id)
        if (!row) continue
        if (row.won) score.wins++
        score.kills += row.kills
        score.damage += row.damage
        score.points = Number((score.points + row.points).toFixed(2))
        score.shots += row.shots
        score.hits += row.hits
      }
      if (++this.series.completed < 5) this.round()
      else {
        this.paused = true
        this.holdResult = true
      }
    }
  }
}

export function randomPoint(): Point {
  return { x: Math.random() * WIDTH, y: Math.random() * HEIGHT }
}
