import {
  COLS, DT, HEIGHT, RADIUS, ROWS, TILE, WIDTH,
  type Bot, type Bullet, type Command, type Grid, type Item, type Point,
  type SandboxRules, type State, type Tank, type Tile, type World,
} from './types'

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

export function makeWorld(map: Grid): World {
  return {
    tick: 0, grid: map.map(row => row.slice()), durability: map.map(row => row.map(() => 3)),
    tanks: [], bullets: [], particles: [], tracks: [], reports: [], nextId: 1, revision: 0, contested: false,
    pickups: [], zone: { active: false, x: WIDTH / 2, y: HEIGHT / 2, radius: Math.hypot(WIDTH, HEIGHT) / 2 },
  }
}

export function addStartingItems(w: World) {
  for (const [type, x, y] of [['heal', 14, 9], ['shield', 5.5, 9], ['rapid', 22.5, 9]] as const) {
    if (!solid(w.grid[Math.floor(y)][Math.floor(x)])) w.pickups.push({ type, x: x * TILE, y: y * TILE })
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
export function landing(w: World, point: Point, ignore?: Tank) {
  const target = { x: clamp(point.x, RADIUS, WIDTH - RADIUS), y: clamp(point.y, RADIUS, HEIGHT - RADIUS) }
  const free = (p: Point) => !w.tanks.some(t => t !== ignore && t.hp > 0 && distance(p, t) < 2 * RADIUS)
  if (!walls(w.grid, target, RADIUS, false) && free(target)) return target
  let nearest: Point | undefined, best = Infinity
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (solid(w.grid[r][c])) continue
      const p = { x: (c + .5) * TILE, y: (r + .5) * TILE }
      const d = distance(p, point)
      if (d < best && free(p)) {
        nearest = p
        best = d
      }
    }
  }
  return nearest
}

export function paint(w: World, c: number, r: number, tile: Tile) {
  const old = w.grid[r][c]
  if (old === tile && (tile !== 2 || w.durability[r][c] === 3)) return
  w.grid[r][c] = tile
  if (solid(tile)) {
    for (const t of w.tanks) {
      if (t.hp <= 0 || !walls(w.grid, t, RADIUS, false)) continue
      const p = landing(w, t, t)
      if (!p) {
        w.grid[r][c] = old
        report(w, '已无空位可安置坦克')
        return
      }
      Object.assign(t, p)
    }
  }
  w.durability[r][c] = 3
  w.revision++
}

export function spawn(w: World, bot: Bot, rules: SandboxRules, point: Point) {
  const p = landing(w, point)
  if (!p) {
    report(w, '战场已满，空降失败')
    return
  }
  const angle = Math.atan2(HEIGHT / 2 - p.y, WIDTH / 2 - p.x)
  const tank: Tank = {
    ...p, id: w.nextId++, botId: bot.id, name: bot.name, color: bot.color,
    angle, turretAngle: angle, vx: 0, vy: 0, hp: rules.maxHp, maxHp: rules.maxHp,
    cooldown: .35, rapid: 0, shield: false, kills: 0, flash: 0, hit: 0, say: '', speechTime: 0, trackDistance: 0,
  }
  w.tanks.push(tank)
  return tank
}

export function getState(w: World, self: Tank, rules: SandboxRules): State {
  const visible = (p: Point) => !rules.vision || distance(self, p) <= rules.vision
  return {
    tick: w.tick, dt: DT, arena: { width: WIDTH, height: HEIGHT, tileSize: TILE, cols: COLS, rows: ROWS, grid: w.grid },
    zone: w.zone, self, enemies: w.tanks.filter(t => t.hp > 0 && t !== self && (rules.friendlyFire || t.botId !== self.botId) && visible(t)),
    bullets: w.bullets.filter(visible), pickups: w.pickups.filter(visible), rules,
  }
}

function burst(w: World, p: Point, count: number, color: string, size: number) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, speed = 35 + Math.random() * 150
    const duration = .18 + Math.random() * .36
    w.particles.push({
      x: p.x, y: p.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: duration, duration,
      color: i % 4 === 0 ? '#ffe288' : color, size: 1 + Math.random() * size,
    })
  }
}

function hurt(w: World, t: Tank, damage: number, bullet?: Bullet) {
  if (bullet && t.shield) {
    t.shield = false
    w.observer?.hit(t, 0, bullet)
    burst(w, t, 16, '#3ca5e2', 3)
    report(w, t.name + ' 的护盾吸收了一发炮弹', t.color)
    return
  }
  const before = t.hp
  t.hp = Math.max(0, t.hp - damage)
  w.observer?.hit(t, before - t.hp, bullet)
  if (bullet) {
    t.hit = .12
    burst(w, bullet, 12, '#ed6c21', 4)
  }
  if (!t.hp) {
    const killer = w.tanks.find(k => k.id === bullet?.owner)
    if (killer && killer !== t) killer.kills++
    report(w, killer ? killer.name + ' 击毁了 ' + t.name : t.name + ' 在安全区外被摧毁', killer?.color ?? t.color)
    burst(w, t, 36, '#ef6721', 9)
    burst(w, t, 24, '#484343', 7)
  }
}

function shift(w: World, t: Tank, dx: number, dy: number) {
  t.x = clamp(t.x + dx, RADIUS, WIDTH - RADIUS)
  t.y = clamp(t.y + dy, RADIUS, HEIGHT - RADIUS)
  walls(w.grid, t, RADIUS, true)
}

function drive(w: World, t: Tank, cmd: Command, rules: SandboxRules) {
  const tile = w.grid[Math.floor(t.y / TILE)][Math.floor(t.x / TILE)]
  const speed = rules.tankSpeed * (tile === 3 ? .55 : tile === 4 ? 1.45 : 1) * (cmd.move ?? 0)
  t.angle = (t.angle + (cmd.turn ?? 0) * DT * 3.8) % (2 * Math.PI)
  const max = 6.5 * DT
  t.turretAngle += cmd.aimAngle === undefined ? (cmd.turretTurn ?? 0) * max : clamp(angleDiff(cmd.aimAngle, t.turretAngle), -max, max)
  const { x, y } = t
  shift(w, t, Math.cos(t.angle) * speed * DT, Math.sin(t.angle) * speed * DT)
  t.vx = (t.x - x) / DT
  t.vy = (t.y - y) / DT
  t.trackDistance += Math.hypot(t.x - x, t.y - y)
  if (t.trackDistance >= 6) {
    w.tracks.push({ x, y, angle: t.angle, life: 4.5 })
    t.trackDistance = 0
  }
  for (const k of ['flash', 'hit', 'cooldown', 'rapid', 'speechTime'] as const) t[k] = Math.max(0, t[k] - DT)
  if (cmd.say) {
    t.say = cmd.say
    t.speechTime = 1.9
  }
  if (cmd.fire && t.cooldown <= 0) {
    t.flash = .14
    t.cooldown = rules.cooldown * (t.rapid > 0 ? .5 : 1)
    const dx = Math.cos(t.turretAngle), dy = Math.sin(t.turretAngle)
    w.bullets.push({
      x: t.x + dx * (RADIUS - 1), y: t.y + dy * (RADIUS - 1), owner: t.id, botId: t.botId,
      vx: dx * rules.bulletSpeed, vy: dy * rules.bulletSpeed, bounces: 0, life: 5,
    })
    w.observer?.shot(t, w.bullets[w.bullets.length - 1])
  }
}

function advanceBullet(w: World, b: Bullet, rules: SandboxRules) {
  b.life -= DT
  const steps = Math.ceil(rules.bulletSpeed * DT / 4)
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
        burst(w, b, hp ? 7 : 24, '#ae4a32', hp ? 4 : 7)
        return false
      }
      burst(w, b, 5, '#e79839', 3)
      if (b.bounces >= rules.bounces) return false
      b.bounces++
      const oldC = Math.floor(b.x / TILE), oldR = Math.floor(b.y / TILE)
      const hitX = boundaryX || (oldC !== c && solid(w.grid[oldR][c]))
      const hitY = boundaryY || (oldR !== r && solid(w.grid[r][oldC]))
      if (hitX || !hitY) b.vx *= -1
      if (hitY || !hitX) b.vy *= -1
      continue
    }
    b.x = x
    b.y = y
    for (const t of w.tanks) {
      if (!t.hp || t.id === b.owner || (!rules.friendlyFire && t.botId === b.botId)) continue
      if (distance(t, b) < RADIUS + 3) {
        hurt(w, t, rules.damage, b)
        return false
      }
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
  if (w.zone.active) w.zone.radius = Math.max(55, w.zone.radius - DT * 6)
  const alive = w.tanks.filter(t => t.hp > 0)
  for (const t of alive) drive(w, t, t.id === dragging ? {} : commands.get(t.id) ?? {}, rules)
  for (let i = 0; i < alive.length; i++) {
    const t = alive[i]
    for (let j = 0; j < i; j++) {
      const b = alive[j], d = distance(t, b)
      if (d >= RADIUS * 2) continue
      const force = (2 * RADIUS - d) * .56
      const dx = d ? (t.x - b.x) / d * force : force, dy = d ? (t.y - b.y) / d * force : 0
      shift(w, t, dx, dy)
      shift(w, b, -dx, -dy)
    }
    w.pickups = w.pickups.filter(p => {
      if (distance(t, p) > RADIUS + 12) return true
      if (p.type === 'heal') t.hp = Math.min(t.maxHp, t.hp + t.maxHp * .4)
      if (p.type === 'rapid') t.rapid = 8
      if (p.type === 'shield') t.shield = true
      w.observer?.pickup(t, p.type)
      report(w, t.name + ' 拾取了' + itemNames[p.type], t.color)
      burst(w, t, 9, t.color, 3)
      return false
    })
    if (w.zone.active && distance(w.zone, t) > w.zone.radius) hurt(w, t, 8 * DT)
  }
  w.bullets = w.bullets.filter(b => advanceBullet(w, b, rules))
  w.tracks = w.tracks.filter(p => (p.life -= DT) > 0)
  w.particles = w.particles.filter(p => {
    p.x += p.vx * DT
    p.y += p.vy * DT
    p.vx *= .94
    p.vy *= .94
    return (p.life -= DT) > 0
  })
  if (rules.autoPickups && w.tick % 600 === 0) {
    const p = landing(w, { x: Math.random() * WIDTH, y: Math.random() * HEIGHT })
    if (p) dropItem(w, (['heal', 'rapid', 'shield'] as const)[Math.floor(Math.random() * 3)], p)
  }
}
