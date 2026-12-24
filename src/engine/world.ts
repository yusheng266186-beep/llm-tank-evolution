import { mapSources, presets } from './maps'
import {
  COLS, DT, HEIGHT, RADIUS, ROWS, TILE, WIDTH, gameModes, isSquadMode, physics, squadTeamCount, squadTeams, startingItems, tiles,
  type GameMode, type ModeConfig, type ScenarioInfo,
  type Bot, type Bullet, type Command, type Grid, type Item, type Point,
  type SandboxRules, type State, type Tank, type Tile, type World,
} from './types'

export const roundPointPool = 400

export function normalizeRoundPoints<T extends { points: number }>(rows: T[], pool = roundPointPool): number[] {
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.points), 0)
  return rows.map(({ points }) => total > 0 ? Number((Math.max(0, points) / total * pool).toFixed(2)) : 0)
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const angleDiff = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
export const solid = (tile: Tile) => tile === 1 || tile === 2
export const itemNames = { heal: '维修包', rapid: '极速', shield: '护盾' }

export function report(w: World, text: string, color?: string) {
  w.reports.unshift({ tick: w.tick, text, color })
  w.observer?.report(w.reports[0])
  w.reports.length = Math.min(w.reports.length, 40)
}

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function makeWorld(map: Grid, mode: GameMode = 'ffa', config: Partial<ModeConfig> = {},
  info: Partial<ScenarioInfo> = {}, seed?: number): World {
  const modeConfig = { ...gameModes[mode].modeConfig, ...config }
  const mapIndex = info.mapIndex ?? mapSources.get(map) ?? -1
  const scenario: ScenarioInfo = { mapIndex, mapName: presets[mapIndex] ?? '自定义地图', matchIndex: 1, totalMatches: 1,
    maxTicks: 0, timeLeftSec: info.maxTicks ? info.maxTicks * DT : null, ...info }
  return {
    rng: seed === undefined ? undefined : mulberry32(seed),
    pickupGrid: seed !== undefined && mode === 'boss' ? map : undefined,
    mode, modeConfig, scenario, rulesVersion: 1, rulesDelta: [],
    hill: { active: mode === 'koth' || isSquadMode(mode), x: WIDTH / 2, y: HEIGHT / 2, radius: modeConfig.hillRadius,
      ...(isSquadMode(mode) && { teamScores: {} }),
      ownerBotId: null, ownerTeam: null, contested: false, scores: Object.create(null),
      targetScore: modeConfig.targetScore, nextShiftTick: Math.ceil(modeConfig.hillShiftSec / DT) },
    tick: 0, grid: map.map(row => row.slice()), durability: map.map(row => row.map(tile => tile === tiles.brick ? tiles.brickMaxHp : 0)),
    tanks: [], bullets: [], effects: [], tracks: [], reports: [], nextId: 1, revision: 0, contested: false,
    pickups: [], zone: { active: false, x: WIDTH / 2, y: HEIGHT / 2, radius: Math.hypot(WIDTH, HEIGHT) / 2 },
  }
}

export function addStartingItems(w: World) {
  for (const item of startingItems(w.mode)) {
    if (!solid(w.grid[Math.floor(item.y / TILE)][Math.floor(item.x / TILE)])) w.pickups.push(item)
  }
}

export function walls(grid: Grid, p: Point, radius: number, resolve: boolean) {
  let collided = false
  const left = Math.max(0, Math.floor((p.x - radius) / TILE))
  const top = Math.max(0, Math.floor((p.y - radius) / TILE))
  for (let r = top; r <= Math.min(ROWS - 1, Math.floor((p.y + radius) / TILE)); r++) {
    for (let c = left; c <= Math.min(COLS - 1, Math.floor((p.x + radius) / TILE)); c++) {
      if (!solid(grid[r][c])) continue
      const dx = p.x - clamp(p.x, c * TILE, (c + 1) * TILE)
      const dy = p.y - clamp(p.y, r * TILE, (r + 1) * TILE)
      const len = Math.hypot(dx, dy)
      if (len >= radius) continue
      if (!resolve || len === 0) return true
      collided = true
      p.x += dx * (radius / len - 1)
      p.y += dy * (radius / len - 1)
    }
  }
  return collided
}

// 直接落在鼠标位置。墙内或重叠时才找最近的空格。
export function landing(w: Pick<World, 'grid' | 'tanks'>, point: Point, ignore?: Tank, radius = ignore?.radius ?? RADIUS) {
  const target = { x: clamp(point.x, radius, WIDTH - radius), y: clamp(point.y, radius, HEIGHT - radius) }
  const free = (p: Point) => !w.tanks.some(t => t !== ignore && t.hp > 0 && distance(p, t) < radius + t.radius)
  if (!walls(w.grid, target, radius, false) && free(target)) return target
  let nearest: Point | undefined, best = Infinity
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (solid(w.grid[r][c])) continue
      const p = { x: (c + .5) * TILE, y: (r + .5) * TILE }
      const d = distance(p, point)
      if (d < best && p.x >= radius && p.y >= radius && p.x <= WIDTH - radius && p.y <= HEIGHT - radius
        && free(p) && !walls(w.grid, p, radius, false)) {
        nearest = p
        best = d
      }
    }
  }
  return nearest
}

export function paint(w: World, c: number, r: number, tile: Tile) {
  const old = w.grid[r][c]
  if (old === tile && (tile !== 2 || w.durability[r][c] === tiles.brickMaxHp)) return
  w.grid[r][c] = tile
  if (solid(tile)) {
    for (const t of w.tanks) {
      if (t.hp <= 0 || !walls(w.grid, t, t.radius, false)) continue
      const p = landing(w, t, t)
      if (!p) {
        w.grid[r][c] = old
        report(w, '已无空位可安置坦克')
        return
      }
      Object.assign(t, p)
    }
  }
  w.durability[r][c] = tile === tiles.brick ? tiles.brickMaxHp : 0
  w.revision++
}

export function spawn(w: World, bot: Bot, rules: SandboxRules, point: Point,
  boss = w.mode === 'boss' && !w.tanks.some(t => t.role === 'boss' && t.hp > 0), teamOverride?: string) {
  if (isSquadMode(w.mode)) boss = false
  const role = boss ? 'boss' : w.mode === 'boss' ? 'hunter' : 'normal'
  const radius = boss ? w.modeConfig.bossRadius : RADIUS
  const maxHp = rules.maxHp * (boss ? w.modeConfig.bossHpMultiplier : 1)
  const p = landing(w, point, undefined, radius)
  if (!p) {
    report(w, '战场已满，空降失败')
    return
  }
  const angle = Math.atan2(HEIGHT / 2 - p.y, WIDTH / 2 - p.x)
  const tank: Tank = {
    ...p, id: w.nextId++, botId: bot.id, name: bot.name, color: bot.color,
    angle, turretAngle: angle, vx: 0, vy: 0, hp: maxHp, maxHp,
    role, radius, team: boss ? 'boss' : role === 'hunter' ? 'hunters' : bot.id,
    shieldRegen: boss ? w.modeConfig.bossShieldRegenSec : 0, hillScore: 0, recoil: 0,
    cooldown: physics.spawnCooldownSec, rapid: 0, shield: boss, kills: 0, flash: 0, hit: 0, say: '', speechTime: 0, trackDistance: 0,
  }
  if (isSquadMode(w.mode)) {
    tank.team = teamOverride ?? squadTeams[w.tanks.length % squadTeamCount(w.mode)].id
    w.hill.teamScores![tank.team] ??= 0
    w.hill.scores[bot.id] ??= 0
  } else if (w.hill.active) tank.hillScore = w.hill.scores[bot.id] ??= 0
  w.tanks.push(tank)
  return tank
}

const friendlyFire = (w: World, rules: SandboxRules) => rules.friendlyFire && w.mode !== 'boss' && !isSquadMode(w.mode)

export function getState(w: World, self: Tank, rules: SandboxRules): State {
  const ally = (t: Tank) => t.team === self.team && !friendlyFire(w, rules)
  const visible = (p: Point) => !rules.vision || distance(self, p) <= rules.vision
  return {
    mode: w.mode, modeConfig: w.modeConfig, scenario: w.scenario, hill: w.hill,
    rulesVersion: w.rulesVersion, rulesDelta: w.rulesDelta, constants: { ...physics, ...w.modeConfig },
    tick: w.tick, dt: DT, arena: { width: WIDTH, height: HEIGHT, tileSize: TILE, cols: COLS, rows: ROWS, grid: w.grid,
      durability: w.durability, tiles: { ...tiles, mudSpeedScale: w.modeConfig.mudSpeedScale } },
    allies: w.tanks.filter(t => t.hp > 0 && t !== self && ally(t)),
    zone: w.zone, self, enemies: w.tanks.filter(t => t.hp > 0 && t !== self && !ally(t) && visible(t)),
    bullets: w.bullets.filter(visible), pickups: w.pickups.filter(visible), rules,
  }
}

function hurt(w: World, t: Tank, damage: number, bullet?: Bullet) {
  if (bullet && t.shield) {
    t.shield = false
    w.observer?.hit(t, 0, bullet)
    w.effects.push({ tick: w.tick, x: bullet.x, y: bullet.y, kind: 'shield' })
    report(w, t.name + ' 的护盾吸收了一发炮弹', t.color)
    return
  }
  const before = t.hp
  t.hp = Math.max(0, t.hp - damage)
  w.observer?.hit(t, before - t.hp, bullet)
  if (bullet) {
    t.hit = .12
    w.effects.push({ tick: w.tick, x: bullet.x, y: bullet.y, kind: 'hit', damage, count: bullet.bounces })
  }
  if (!t.hp) {
    const killer = w.tanks.find(k => k.id === bullet?.owner)
    if (killer && killer !== t) killer.kills++
    report(w, killer ? killer.name + ' 击毁了 ' + t.name : t.name + ' 在安全区外被摧毁', killer?.color ?? t.color)
    w.effects.push({ tick: w.tick, x: t.x, y: t.y, kind: 'blast', text: w.reports[0].text })
  }
}

function shift(w: World, t: Tank, dx: number, dy: number) {
  const { x, y } = t
  t.x = clamp(t.x + dx, t.radius, WIDTH - t.radius)
  t.y = clamp(t.y + dy, t.radius, HEIGHT - t.radius)
  // 宽车在窄缝两侧同时接触时，第二面墙可能把车推回第一面。
  if (walls(w.grid, t, t.radius, true) && walls(w.grid, t, t.radius - 1e-8, false)) {
    t.x = x
    t.y = y
  }
}

function drive(w: World, t: Tank, cmd: Command, rules: SandboxRules) {
  const tile = w.grid[Math.floor(t.y / TILE)][Math.floor(t.x / TILE)]
  const bossSpeed = t.role === 'boss' ? (w.modeConfig.bossSpeedMultiplier ?? 1) : 1
  const speed = rules.tankSpeed * bossSpeed * (tile === tiles.mud ? w.modeConfig.mudSpeedScale : tile === tiles.boost ? tiles.boostSpeedScale : 1) * (cmd.move ?? 0)
  t.angle = (t.angle + (cmd.turn ?? 0) * DT * physics.chassisTurnRate) % (2 * Math.PI)
  const max = physics.turretTurnRate * DT
  t.turretAngle += cmd.aimAngle === undefined ? (cmd.turretTurn ?? 0) * max : clamp(angleDiff(cmd.aimAngle, t.turretAngle), -max, max)
  t.turretAngle = angleDiff(t.turretAngle, 0)
  if (t.turretAngle === -Math.PI) t.turretAngle = Math.PI
  const { x, y } = t
  shift(w, t, Math.cos(t.angle) * speed * DT, Math.sin(t.angle) * speed * DT)
  t.vx = (t.x - x) / DT
  t.vy = (t.y - y) / DT
  const previous = t.trackDistance
  t.trackDistance += Math.sign(speed) * Math.hypot(t.x - x, t.y - y)
  if (Math.floor(previous / 6) !== Math.floor(t.trackDistance / 6)) {
    w.tracks.push({ x, y, angle: t.angle, tick: w.tick })
  }
  for (const k of ['flash', 'hit', 'cooldown', 'rapid', 'speechTime'] as const) t[k] = Math.max(0, t[k] - DT)
  t.recoil = Math.max(0, t.recoil - DT / physics.recoilSec)
  if (t.role === 'boss') {
    t.shieldRegen -= DT
    if (t.shieldRegen < 1e-9) {
      t.shieldRegen = w.modeConfig.bossShieldRegenSec
      t.shield = true
    }
  }
  if (cmd.say) {
    t.say = cmd.say
    t.speechTime = 1.9
  }
  if (cmd.fire && t.cooldown <= 0) {
    t.recoil = 1
    t.flash = physics.recoilSec
    const bossCooldown = t.role === 'boss' ? (w.modeConfig.bossCooldownMultiplier ?? 1) : 1
    t.cooldown = rules.cooldown * bossCooldown * (t.rapid > 0 ? physics.rapidCooldownScale : 1)
    const dx = Math.cos(t.turretAngle), dy = Math.sin(t.turretAngle)
    w.bullets.push({
      x: t.x + dx * (t.radius - physics.muzzleInset), y: t.y + dy * (t.radius - physics.muzzleInset), owner: t.id, botId: t.botId,
      vx: dx * rules.bulletSpeed, vy: dy * rules.bulletSpeed, bounces: 0, life: physics.bulletLifeSec,
      team: t.team, damage: bulletDamage(w, rules, t.team, 0), maxBounces: rules.bounces,
    })
    w.effects.push({ tick: w.tick, x: t.x, y: t.y, kind: 'shot', angle: t.turretAngle, boss: t.role === 'boss' })
    w.observer?.shot(t, w.bullets[w.bullets.length - 1])
  }
}

export function bulletDamage(w: World, rules: SandboxRules, team: string, bounces: number) {
  const base = rules.damage * (w.mode === 'boss' && team === 'boss' ? w.modeConfig.bossDamageMultiplier : 1)
  return base * (1 + bounces * w.modeConfig.ricochetDamageBonus)
}

function advanceBullet(w: World, b: Bullet, rules: SandboxRules) {
  b.life -= DT
  const steps = Math.ceil(rules.bulletSpeed * DT / physics.bulletStep)
  for (let i = 0; i < steps; i++) {
    const x = b.x + b.vx * DT / steps, y = b.y + b.vy * DT / steps
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE)
    const boundaryX = c < 0 || c >= COLS, boundaryY = r < 0 || r >= ROWS
    const tile = boundaryX || boundaryY ? 1 : w.grid[r][c]
    if (solid(tile)) {
      if (tile === 2) {
        const hp = --w.durability[r][c]
        w.revision++
        if (!hp) w.grid[r][c] = 0
        w.observer?.brick(b, c, r, hp)
        w.effects.push({ tick: w.tick, x, y, kind: hp ? 'brick' : 'break' })
        return false
      }
      if (b.bounces >= b.maxBounces) {
        w.effects.push({ tick: w.tick, x, y, kind: 'steel' })
        return false
      }
      b.bounces++
      w.effects.push({ tick: w.tick, x, y, kind: 'bounce', count: b.bounces })
      b.damage = bulletDamage(w, rules, b.team, b.bounces)
      w.observer?.bounce?.(b, x, y)
      const oldC = Math.floor(b.x / TILE), oldR = Math.floor(b.y / TILE)
      const hitX = boundaryX || (oldC !== c && solid(w.grid[oldR][c]))
      const hitY = boundaryY || (oldR !== r && solid(w.grid[r][oldC]))
      if (hitX || !hitY) b.vx *= -1
      if (hitY || !hitX) b.vy *= -1
      continue
    }
    // 将车心投影到本段弹道，擦过圆周时也能命中。
    const dx = x - b.x, dy = y - b.y
    let target: Tank | undefined, nearest = Infinity
    for (const t of w.tanks) {
      if (!t.hp || t.id === b.owner || (t.team === b.team && !friendlyFire(w, rules))) continue
      const u = ((t.x - b.x) * dx + (t.y - b.y) * dy) / (dx * dx + dy * dy)
      if (u >= nearest) continue
      const along = clamp(u, 0, 1)
      if (Math.hypot(b.x + along * dx - t.x, b.y + along * dy - t.y) <= t.radius + physics.bulletRadius) {
        target = t
        nearest = u
      }
    }
    b.x = x
    b.y = y
    if (target) {
      hurt(w, target, b.damage, b)
      return false
    }
  }
  return b.life > 0
}

export function updateZone(w: World, rules: SandboxRules) {
  w.zone.active = rules.shrinking
  if (!w.zone.active) w.zone.radius = Math.hypot(WIDTH, HEIGHT) / 2
}

export function dropItem(w: World, type: Item, p: Point) {
  w.pickups.push({ type, x: p.x, y: p.y })
  report(w, itemNames[type] + ' 已投放')
}

export function step(w: World, rules: SandboxRules, commands: Map<number, Command>, dragging?: number) {
  w.tick++
  if (w.scenario.maxTicks) w.scenario.timeLeftSec = Math.max(0, w.scenario.maxTicks - w.tick) * DT
  if (w.zone.active) w.zone.radius = Math.max(physics.zoneMinRadius, w.zone.radius - DT * w.modeConfig.zoneShrinkRate)
  const alive = w.tanks.filter(t => t.hp > 0)
  for (const t of alive) drive(w, t, t.id === dragging ? {} : commands.get(t.id) ?? {}, rules)
  // 所有推力都基于移动结束时的车位，三车相撞也不会先推先得。
  const pushes: Point[] = []
  for (let i = 0; i < alive.length; i++) {
    const t = alive[i]
    for (let j = 0; j < i; j++) {
      const b = alive[j], d = distance(t, b)
      if (d >= t.radius + b.radius) continue
      const force = (t.radius + b.radius - d) * physics.separation
      const dx = d ? (t.x - b.x) / d * force : (t.id > b.id ? force : -force)
      const dy = d ? (t.y - b.y) / d * force : 0
      const aPush = pushes[i] ??= { x: 0, y: 0 }
      const bPush = pushes[j] ??= { x: 0, y: 0 }
      aPush.x += dx
      aPush.y += dy
      bPush.x -= dx
      bPush.y -= dy
    }
  }
  pushes.forEach((push, i) => shift(w, alive[i], push.x, push.y))

  w.pickups = w.pickups.filter(p => {
    const candidates = []
    let nearest = Infinity
    for (const tank of alive) {
      const d = distance(tank, p)
      if (d > tank.radius + physics.pickupRadius) continue
      candidates.push({ tank, d })
      nearest = Math.min(nearest, d)
    }
    if (!candidates.length) return true
    const tied = candidates.filter(c => c.d - nearest <= 1e-9).sort((a, b) => a.tank.id - b.tank.id)
    const t = tied[w.tick % tied.length].tank
    const before = t.hp
    if (p.type === 'heal') {
      const ratio = t.role === 'boss' ? (w.modeConfig.bossHealRatio ?? physics.healRatio) : physics.healRatio
      t.hp = Math.min(t.maxHp, t.hp + t.maxHp * ratio)
    }
    if (p.type === 'rapid') t.rapid = physics.rapidDurationSec
    if (p.type === 'shield') t.shield = true
    w.observer?.pickup(t, p.type)
    report(w, t.name + ' 拾取了' + itemNames[p.type], t.color)
    w.effects.push({ tick: w.tick, x: t.x, y: t.y, kind: 'pickup', item: p.type, heal: t.hp - before })
    return false
  })
  if (w.zone.active) for (const t of alive) {
    if (t.hp > 0 && distance(w.zone, t) > w.zone.radius) hurt(w, t, w.modeConfig.zoneDamagePerSec * DT)
  }
  w.bullets = w.bullets.filter(b => advanceBullet(w, b, rules))
  if (w.hill.active) updateHill(w, rules)
  w.tracks = w.tracks.filter(p => (w.tick - p.tick) * DT < 4.5)
  const pickupInterval = Math.max(1, Math.round(physics.pickupIntervalSec / DT))
  if (rules.autoPickups && w.tick % pickupInterval === 0 && (w.pickupGrid || w.pickups.length < physics.maxPickups)) {
    const rand = w.rng ?? Math.random
    const terrain = w.pickupGrid ? { grid: w.pickupGrid, tanks: [] } : w
    const zone = w.zone
    let p: Point | undefined
    if (zone.active) {
      // 落点修正可能把道具移出圈，重试后仍无空位则跳过本次投放。
      for (let attempt = 0; attempt < 8; attempt++) {
        const r = Math.sqrt(rand()) * Math.max(0, zone.radius - 20)
        const angle = rand() * Math.PI * 2
        const spot = landing(terrain, { x: zone.x + r * Math.cos(angle), y: zone.y + r * Math.sin(angle) })
        if (spot && distance(spot, zone) <= zone.radius) {
          p = spot
          break
        }
      }
    } else p = landing(terrain, { x: rand() * WIDTH, y: rand() * HEIGHT })
    if (p) {
      // 联赛泰坦局满额时替换最早的道具，保持各局投放时刻和随机序列一致。
      if (w.pickups.length >= physics.maxPickups) w.pickups.shift()
      dropItem(w, (['heal', 'rapid', 'shield'] as const)[Math.floor(rand() * 3)], p)
    }
  }
}

function updateHill(w: World, rules: SandboxRules) {
  const h = w.hill
  const interval = Math.ceil(w.modeConfig.hillShiftSec / DT)
  if (w.tick >= h.nextShiftTick) {
    const locations = [[14, 9], [7, 5], [21, 13], [7, 13], [21, 5]]
    const [x, y] = locations[Math.floor(w.tick / interval) % locations.length]
    const p = landing(w, { x: x * TILE, y: y * TILE })
    if (p) Object.assign(h, p)
    h.nextShiftTick += interval
    report(w, '能量据点转移')
  }
  const inside = w.tanks.filter(t => t.hp > 0 && distance(t, h) <= h.radius)
  h.contested = inside.some(t => t !== inside[0] && (friendlyFire(w, rules) || t.team !== inside[0].team))
  const owner = h.contested ? undefined : inside[0]
  h.ownerTeam = owner?.team ?? null
  h.ownerBotId = owner?.botId ?? null
  if (!owner) return
  const delta = w.modeConfig.kothPointsPerSec * DT
  if (isSquadMode(w.mode)) {
    const scores = h.teamScores!
    const score = scores[owner.team] + delta
    scores[owner.team] = score >= h.targetScore - 1e-9 ? h.targetScore : score
    const share = delta / inside.length
    for (const t of inside) {
      t.hillScore += share
      h.scores[t.botId] += share
    }
    return
  }
  const score = owner.hillScore + delta
  const exact = Math.abs(score - Math.round(score)) < 1e-9 ? Math.round(score) : score
  h.scores[owner.botId] = score >= h.targetScore - 1e-9 ? h.targetScore : exact
  for (const t of w.tanks) if (t.botId === owner.botId) t.hillScore = h.scores[owner.botId]
}

export function teamCount(w: World, rules: SandboxRules, live: Tank[]) {
  return friendlyFire(w, rules) ? live.length : new Set(live.map(t => t.team)).size
}

export function hillWon(w: World) {
  if (isSquadMode(w.mode)) return Object.values(w.hill.teamScores ?? {}).some(v => v >= w.hill.targetScore)
  return w.hill.active && w.tanks.some(t => t.hillScore >= w.hill.targetScore)
}

function contributed(t: Tank, damageDealt?: (tank: Tank) => number) {
  return !damageDealt || damageDealt(t) > 0 || t.kills > 0 || t.hillScore > 0
}

function squadOutcome(w: World, winningTeam: string | null, survival: (t: Tank) => number,
  damageDealt?: (tank: Tank) => number) {
  const scores = w.hill.teamScores!
  const stats = new Map<string, { score: number; alive: number; kills: number; damage: number }>()
  for (const t of w.tanks) {
    const team = stats.get(t.team) ?? { score: scores[t.team] ?? 0, alive: 0, kills: 0, damage: 0 }
    team.alive += Number(t.hp > 0)
    team.kills += t.kills
    team.damage += damageDealt?.(t) ?? 0
    stats.set(t.team, team)
  }
  const byTeam = (a: string, b: string) => {
    const x = stats.get(a)!, y = stats.get(b)!
    return y.score - x.score || y.alive - x.alive || y.kills - x.kills || y.damage - x.damage
  }
  // 存活数等只参与名次比较，不能打破限时据点分平局。
  const teams = [...stats.keys()].sort(byTeam)
  const [first, second] = teams
  const leader = first && (!second || scores[first] > scores[second]) ? first : null
  const winTeam = hillWon(w) ? first : winningTeam ?? leader
  const winners = w.tanks.filter(t => t.team === winTeam && contributed(t, damageDealt))
  const secondTeams = new Set<string>()
  if (w.mode === 'squad4' && winTeam !== null) {
    const rest = teams.filter(id => id !== winTeam)
    for (const id of rest) if (byTeam(id, rest[0]) === 0) secondTeams.add(id)
  }
  const contribution = (t: Tank) => t.kills + (damageDealt?.(t) ?? 0) + t.hillScore
  const compare = (a: Tank, b: Tank) => Number(winners.includes(b)) - Number(winners.includes(a))
    || Number(b.team === winTeam) - Number(a.team === winTeam) || byTeam(a.team, b.team)
    || contribution(b) - contribution(a) || Number(b.hp > 0) - Number(a.hp > 0) || survival(b) - survival(a)
  return { winners, sorted: [...w.tanks].sort(compare), compare, winTeam, secondTeams }
}

// 网页和联赛共用胜负顺序。没有伤害记录时保留联军全员共享胜场的旧行为。
export function outcome(w: World, survival: (t: Tank) => number = () => 0, rules?: SandboxRules,
  damageDealt?: (tank: Tank) => number) {
  const live = w.tanks.filter(t => t.hp > 0)
  const boss = w.mode === 'boss'
  const teams = rules ? teamCount(w, rules, live) : new Set(live.map(t => t.team)).size
  const winningTeam = teams === 1 ? live[0].team : null
  if (isSquadMode(w.mode)) return { ...squadOutcome(w, winningTeam, survival, damageDealt), live }
  const hillClear = w.mode === 'koth' && winningTeam !== null && !hillWon(w)
  let winners = winningTeam !== null ? live : []
  if (boss) winners = w.tanks.filter(t => t.team === winningTeam
    && (winningTeam !== 'hunters' || !damageDealt || damageDealt(t) > 0 || t.kills > 0))
  const compare = (a: Tank, b: Tank) => {
    const alive = Number(b.hp > 0) - Number(a.hp > 0)
    const strength = b.kills - a.kills || b.hp - a.hp
    if (boss) return Number(winners.includes(b)) - Number(winners.includes(a))
      || (damageDealt && (b.kills - a.kills || damageDealt(b) - damageDealt(a)))
      || alive || strength || survival(b) - survival(a)
    if (w.mode === 'koth') return (hillClear && alive) || b.hillScore - a.hillScore || alive || strength
    return alive || (a.hp ? strength : survival(b) - survival(a))
  }
  const sorted = [...w.tanks].sort(compare)
  if (w.mode === 'koth' && !hillClear) {
    const first = sorted[0]
    const tie = sorted.some(t => t.botId !== first.botId && t.hillScore === first.hillScore)
    winners = first && !tie ? [first] : []
  }
  return { winners, sorted, compare, live, winTeam: winners[0]?.team ?? null, secondTeams: new Set<string>() }
}

export const placementLadder = [12, 8, 6, 4, 3, 2, 1, 1] as const
export const noWinnerTopPoints = 9
export const killPoints = 3
export const damagePointsPer100 = 1
export const bossKillPoints = 1
export const bossDamagePointsPer100 = 0.5
export const bossWinPoints = 12
export const hunterKillPoints = 3
export const hunterDamagePointsPer100 = 2
export const hunterWinPoints = 4
export const hunterSurviveBonus = 1
export const hillPointsPer25 = 1
export const squad2WinPoints = 5
export const squad4WinPoints = 8
export const squad4SecondPoints = 3
export const squadSurviveBonus = 1

export function placements(w: World, { sorted, compare, winners, secondTeams }: ReturnType<typeof outcome>,
  damageDealt?: (tank: Tank) => number, rules?: SandboxRules) {
  const hpUnit = Math.max(1, rules?.maxHp ?? 100)
  const rows: { tank: Tank; rank: number; points: number }[] = []
  for (let i = 0; i < sorted.length;) {
    let end = i + 1
    while (end < sorted.length && compare(sorted[i], sorted[end]) === 0) end++
    // 先按位置将多车局末名归零，再平分并列占用的名次分。
    let pool = 0
    if (w.mode !== 'boss' && !isSquadMode(w.mode)) {
      const won = i === 0 && end === 1 && winners.includes(sorted[0])
      for (let pos = i; pos < end; pos++) {
        if (sorted.length > 1 && pos === sorted.length - 1) break
        pool += pos === 0 && !won ? noWinnerTopPoints : placementLadder[pos] ?? 0
      }
    }
    for (const tank of sorted.slice(i, end)) {
      const damage = Math.max(0, damageDealt?.(tank) ?? 0)
      let raw: number
      if (isSquadMode(w.mode)) {
        raw = tank.kills * killPoints + damage / hpUnit * damagePointsPer100 + tank.hillScore / 25 * hillPointsPer25
        if (contributed(tank, damageDealt)) {
          if (winners.includes(tank)) raw += (w.mode === 'squad2' ? squad2WinPoints : squad4WinPoints) + (tank.hp > 0 ? squadSurviveBonus : 0)
          else if (secondTeams.has(tank.team)) raw += squad4SecondPoints / secondTeams.size
        }
      } else if (w.mode !== 'boss') {
        raw = pool / (end - i) + tank.kills * killPoints + damage / hpUnit * damagePointsPer100
        if (w.mode === 'koth') raw += tank.hillScore / 25 * hillPointsPer25
      } else if (tank.role === 'boss') {
        const bonus = winners.includes(tank) ? bossWinPoints : 0
        raw = bonus + tank.kills * bossKillPoints + damage / 100 * bossDamagePointsPer100
      } else {
        const active = !damageDealt || damage > 0 || tank.kills > 0
        const bonus = winners.includes(tank) && active ? hunterWinPoints + (tank.hp > 0 ? hunterSurviveBonus : 0) : 0
        raw = bonus + tank.kills * hunterKillPoints + damage / 100 * hunterDamagePointsPer100
      }
      rows.push({ tank, rank: i + 1, points: Number(raw.toFixed(2)) })
    }
    i = end
  }
  return rows
}

export function resultText(winners: Tank[], survivors: number) {
  if (winners.length) return winners.map(t => t.name).join('、') + ' 获胜'
  return survivors ? `超时仍有 ${survivors} 车存活 · 本局平局（无胜者）` : '全员阵亡 · 本局平局'
}

export function shortDraw(survivors: number) {
  return survivors ? `超时余 ${survivors} 车 · 平局无胜者` : '全灭平局'
}
