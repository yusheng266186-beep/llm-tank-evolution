import { COLS, DT, HEIGHT, RADIUS, ROWS, TILE, WIDTH, type Layers, type Point, type Tank, type World } from '../engine/types'
import { clamp, distance } from '../engine/world'
import type { Game } from '../game'
import { banner, crater, effect, exhaust, field, floatPickup, popup, power, shell } from './fx'
import { sound } from './sound'
import { boostLight, pickup, tankPiece, terrain } from './pieces'

const PAD = 22
export const viewWidth = WIDTH + PAD * 2, viewHeight = HEIGHT + PAD * 2
type Context = CanvasRenderingContext2D
const font = '"PingFang SC", "Microsoft YaHei", sans-serif'

export function toWorld(canvas: HTMLCanvasElement, x: number, y: number): Point | undefined {
  const rect = canvas.getBoundingClientRect()
  const wx = (x - rect.left) * viewWidth / rect.width - PAD
  const wy = (y - rect.top) * viewHeight / rect.height - PAD
  if (wx < 0 || wy < 0 || wx >= WIDTH || wy >= HEIGHT) return
  return { x: wx, y: wy }
}

function circle(ctx: Context, p: Point, radius: number) {
  ctx.beginPath()
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
}

function drawSand(ctx: Context, grid: boolean) {
  ctx.fillStyle = '#E8E1D3'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  // 固定种子的细砂不会随砖墙破损或视口尺寸变化而闪动。
  let seed = 43
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 49000; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(105,78,37,.062)' : 'rgba(255,255,239,.24)'
    ctx.fillRect(noise() * WIDTH, noise() * HEIGHT, .6 + noise() * 1.8, 1.3)
  }
  for (let i = 0; i < 235; i++) {
    const x = noise() * (WIDTH - 15), y = noise() * (HEIGHT - 14)
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k % 2 ? '#afa48955' : '#fff7dfaa'
      ctx.fillRect(x + noise() * 12, y + noise() * 12, noise() * 3.5 + 1, 1.8)
    }
  }
  ctx.font = '11px ui-monospace, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#736b5c'
  if (grid) {
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x < WIDTH; x += TILE) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, HEIGHT)
      const label = String(x / TILE + 1).padStart(2, '0')
      ctx.fillText(label, x + 20, -11)
      ctx.fillText(label, x + 20, HEIGHT + 12)
    }
    for (let y = 0; y < HEIGHT; y += TILE) {
      ctx.moveTo(0, y)
      ctx.lineTo(WIDTH, y)
      const label = String.fromCharCode(65 + y / TILE)
      ctx.fillText(label, -12, y + 20)
      ctx.fillText(label, WIDTH + 12, y + 20)
    }
    ctx.strokeStyle = '#D5CCB9'
    ctx.stroke()
    ctx.fillStyle = '#aa9f88'
    for (let x = 2 * TILE; x < WIDTH; x += TILE * 4) {
      for (let y = TILE; y < HEIGHT; y += TILE * 4) {
        ctx.fillRect(x - 3.5, y - .6, 7, 1.2)
        ctx.fillRect(x - .6, y - 3.5, 1.2, 7)
      }
    }
  }
  ctx.strokeStyle = '#998f7c'
  ctx.lineWidth = 1.3
  ctx.strokeRect(0, 0, WIDTH, HEIGHT)
  ctx.fillStyle = '#5a574d'
  for (const x of [0, WIDTH]) for (const y of [0, HEIGHT]) {
    ctx.fillRect(x - 1.5, y === 0 ? -2 : y - 12, 3, 14)
    ctx.fillRect(x === 0 ? -2 : x - 12, y - 1.5, 14, 3)
  }
}

function drawMap(ctx: Context, w: World, boosts: Point[]) {
  boosts.length = 0
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const tile = w.grid[y][x]
    if (!tile) continue
    if (tile === 4) boosts.push({ x: x * TILE, y: y * TILE })
    ctx.save()
    ctx.translate(x * TILE, y * TILE)
    if (tile === 1 || tile === 2) {
      ctx.fillStyle = '#49392940'
      ctx.fillRect(2, 3, TILE, TILE + 1)
    }
    terrain(ctx, tile, w.durability[y][x], x < COLS / 2 ? 1 : -1, x + y * 5)
    ctx.restore()
  }
}

function drawLayers(ctx: Context, tanks: Tank[], layers: Layers, vision: number) {
  ctx.save()
  for (const t of tanks) {
    if (layers.vision && vision) {
      circle(ctx, t, vision)
      ctx.fillStyle = t.color + '0a'
      ctx.strokeStyle = t.color + '90'
      ctx.setLineDash([8, 5])
      ctx.lineWidth = 1.4
      ctx.fill()
      ctx.stroke()
    }
    if (layers.aim) {
      ctx.beginPath()
      ctx.moveTo(t.x, t.y)
      ctx.lineTo(t.x + Math.cos(t.turretAngle) * 1600, t.y + Math.sin(t.turretAngle) * 1600)
      ctx.setLineDash([6, 5])
      ctx.lineWidth = 1.7
      ctx.strokeStyle = t.color + '9c'
      ctx.stroke()
    }
  }
  ctx.restore()
}

function label(ctx: Context, t: Tank, speech: boolean, scale: number) {
  const s = clamp(1 / scale, .95, 1.55)
  ctx.save()
  const below = t.y < (speech && t.speechTime > 0 ? 86 : 56) * s
  ctx.translate(clamp(t.x, 45 * s, WIDTH - 45 * s), t.y + (below ? 32 : -33) * s)
  ctx.scale(s, s)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 13px ' + font
  ctx.strokeStyle = '#f5f0e5'
  ctx.lineWidth = 3.5
  ctx.strokeText(t.name, 0, below ? 14 : -13, 90)
  ctx.fillStyle = t.color
  ctx.fillText(t.name, 0, below ? 14 : -13, 90)
  ctx.fillStyle = '#292d30'
  ctx.fillRect(-26, -3.5, 52, 7)
  ctx.fillStyle = t.color
  ctx.fillRect(-25, -2.5, 50 * t.hp / t.maxHp, 5)
  ctx.fillStyle = '#ffffff70'
  ctx.fillRect(-25, -2.5, 50 * t.hp / t.maxHp, 1.4)
  if (speech && t.speechTime > 0 && t.say) {
    ctx.font = '600 12px ' + font
    const width = Math.min(240, ctx.measureText(t.say).width + 18)
    const x = clamp(t.x / s, width / 2 + 2, WIDTH / s - width / 2 - 2) - clamp(t.x / s, 45, WIDTH / s - 45)
    ctx.translate(x, below ? 39 : -39)
    ctx.globalAlpha = Math.min(1, t.speechTime * 4)
    ctx.fillStyle = '#fffdf5'
    ctx.strokeStyle = '#504b41'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.roundRect(-width / 2, -12, width, 24, 5)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    const y = below ? -1 : 1
    ctx.moveTo(-x - 4, 11.5 * y)
    ctx.lineTo(-x, 16 * y)
    ctx.lineTo(-x + 4, 11.5 * y)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#302d26'
    ctx.fillText(t.say, 0, .5, width - 12)
  }
  ctx.restore()
}

function preview(ctx: Context, game: Game) {
  const { tool, hover: p } = game
  if (!p) return
  ctx.save()
  if (typeof tool === 'number') {
    const x = Math.floor(p.x / TILE) * TILE, y = Math.floor(p.y / TILE) * TILE
    ctx.translate(x, y)
    ctx.globalAlpha = .62
    if (tool) terrain(ctx, tool, 3, x < WIDTH / 2 ? 1 : -1)
    else {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, TILE, TILE)
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#e0551c'
    ctx.lineWidth = 2
    ctx.strokeRect(0, 0, TILE, TILE)
  } else if (tool !== 'select') {
    ctx.translate(p.x, p.y)
    ctx.globalAlpha = .72
    if (tool === 'drop') {
      const bot = game.bots.find(b => b.id === game.selected)
      if (bot) tankPiece(ctx, bot.color, -.6, -.6)
    } else pickup(ctx, tool)
  }
  ctx.restore()
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const render = createBattleRenderer(canvas)
  let end = 0
  return (game: Game) => {
    if (!game.result) end = 0
    else if (!end) end = performance.now()
    const extra = end && !game.paused ? (performance.now() - end) / 1000 : 0
    render(game.world, game.alive, game.layers, game.rules.vision, game.batch ? 12 : game.speed, extra, game)
  }
}

export function createBattleRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const base = document.createElement('canvas'), sand = document.createElement('canvas')
  const boosts: Point[] = []
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let cachedWorld: World | undefined, revision = -1, grid = false, previousTick = 0
  return (w: World, alive: Tank[], layers: Layers, vision: number, speed: number, extra = 0, editor?: Game) => {
    const scale = canvas.clientWidth / viewWidth
    const dpr = window.devicePixelRatio
    const width = Math.round(canvas.clientWidth * dpr), height = Math.round(canvas.clientHeight * dpr)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      cachedWorld = undefined
    }
    const sx = width / viewWidth, sy = height / viewHeight
    if (cachedWorld !== w) previousTick = Math.max(0, w.tick - 1)
    if (sand.width !== width || sand.height !== height || layers.grid !== grid) {
      sand.width = width
      sand.height = height
      const paper = sand.getContext('2d')!
      paper.setTransform(sx, 0, 0, sy, PAD * sx, PAD * sy)
      drawSand(paper, layers.grid)
      grid = layers.grid
      revision = -1
    }
    if (cachedWorld !== w || w.revision !== revision) {
      base.width = width
      base.height = height
      const bg = base.getContext('2d')!
      bg.drawImage(sand, 0, 0)
      bg.setTransform(sx, 0, 0, sy, PAD * sx, PAD * sy)
      drawMap(bg, w, boosts)
      cachedWorld = w
      revision = w.revision
    }
    const time = w.tick * DT + extra
    const notice = w.effects.filter(e => e.kind === 'blast' || e.kind === 'banner').at(-1)
    const since = time - (notice?.tick ?? 0) * DT
    if (speed && w.tick > previousTick) {
      for (const e of w.effects) if (e.tick > previousTick) sound(e, speed)
    }
    previousTick = w.tick
    const shake = notice?.kind === 'blast' && layers.shake && !motion.matches ? Math.max(0, 1 - since * 3.6) * 3.4 : 0
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.translate(Math.sin(time * 113) * shake * sx, Math.cos(time * 147) * shake * sy)
    ctx.drawImage(base, 0, 0)
    ctx.scale(sx, sy)
    ctx.translate(PAD, PAD)
    ctx.beginPath()
    ctx.rect(0, 0, WIDTH, HEIGHT)
    ctx.clip()
    for (const { x, y } of boosts) boostLight(ctx, x, y, x < WIDTH / 2 ? 1 : -1, time)
    for (const e of w.effects) if (e.kind === 'blast') crater(ctx, e, time - e.tick * DT)
    for (const p of w.tracks) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle)
      ctx.fillStyle = 'rgba(100,78,44,' + Math.max(0, 4.5 - time + p.tick * DT) * .041 + ')'
      ctx.fillRect(-2, -17, 4, 6)
      ctx.fillRect(-2, 11, 4, 6)
      ctx.restore()
    }
    field(ctx, w, time)
    drawLayers(ctx, alive, layers, vision)
    for (const p of w.pickups) {
      ctx.save()
      floatPickup(ctx, p, time)
      pickup(ctx, p.type)
      ctx.restore()
    }
    for (const b of w.bullets) shell(ctx, b)
    for (const t of alive) {
      if (editor?.dragging === t.id || (editor?.tool === 'select' && editor.hover && distance(editor.hover, t) < t.radius + 5)) {
        circle(ctx, t, t.radius + 10)
        ctx.fillStyle = t.color + '22'
        ctx.fill()
        ctx.strokeStyle = t.color
        ctx.lineWidth = 2
        ctx.stroke()
      }
      ctx.save()
      ctx.translate(t.x, t.y)
      power(ctx, t, time, w.modeConfig.bossShieldRegenSec)
      ctx.scale(t.radius / RADIUS, t.radius / RADIUS)
      tankPiece(ctx, t.hit - extra > .07 ? '#ffbf85' : t.color, t.angle, t.turretAngle, Math.max(0, t.recoil - extra / .14), t.trackDistance, t.role)
      ctx.restore()
    }
    for (const t of alive) exhaust(ctx, t, time)
    for (const e of w.effects) effect(ctx, e, time - e.tick * DT)
    for (const t of alive) label(ctx, t, layers.speech, scale)
    for (const e of w.effects) popup(ctx, e, time - e.tick * DT)
    const boss = w.tanks.find(t => t.role === 'boss')
    const intro = boss ? '泰坦登场 · ' + boss.name : w.scenario.mutatorName ? '规则突变 · ' + w.scenario.mutatorName : ''
    banner(ctx, notice && 'text' in notice ? notice.text : intro, since, motion.matches)
    if (editor) preview(ctx, editor)
    ctx.restore()
  }
}
