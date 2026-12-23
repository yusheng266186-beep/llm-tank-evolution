import { COLS, HEIGHT, RADIUS, ROWS, TILE, WIDTH, type Layers, type Point, type Tank, type Zone, type World } from '../engine/types'
import { clamp, distance } from '../engine/world'
import type { Game } from '../game'
import { pickup, tankPiece, terrain } from './pieces'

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

function drawMap(ctx: Context, w: World, grid: boolean) {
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
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const tile = w.grid[y][x]
    if (!tile) continue
    ctx.save()
    ctx.translate(x * TILE, y * TILE)
    if (tile === 1 || tile === 2) {
      ctx.fillStyle = '#49392940'
      ctx.fillRect(2, 3, TILE, TILE + 1)
    }
    terrain(ctx, tile, w.durability[y][x], x < COLS / 2 ? 1 : -1)
    ctx.restore()
  }
}

function drawLayers(ctx: Context, zone: Zone, tanks: Tank[], layers: Layers, vision: number) {
  ctx.save()
  if (zone.active) {
    circle(ctx, zone, zone.radius)
    ctx.rect(0, 0, WIDTH, HEIGHT)
    ctx.fillStyle = '#dc262621'
    ctx.fill('evenodd')
    circle(ctx, zone, zone.radius)
    ctx.strokeStyle = '#c8372b'
    ctx.lineWidth = 2.3
    ctx.setLineDash([10, 6])
    ctx.stroke()
  }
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
  return (game: Game) => render(game.world, game.alive, game.layers, game.rules.vision, game)
}

export function createBattleRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const base = document.createElement('canvas')
  let cachedWorld: World | undefined, revision = -1, grid = false
  return (w: World, alive: Tank[], layers: Layers, vision: number, editor?: Game) => {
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
    if (cachedWorld !== w || w.revision !== revision || layers.grid !== grid) {
      base.width = width
      base.height = height
      const bg = base.getContext('2d')!
      bg.setTransform(sx, 0, 0, sy, PAD * sx, PAD * sy)
      drawMap(bg, w, layers.grid)
      cachedWorld = w
      revision = w.revision
      grid = layers.grid
    }
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(base, 0, 0)
    ctx.save()
    ctx.setTransform(sx, 0, 0, sy, PAD * sx, PAD * sy)
    ctx.beginPath()
    ctx.rect(0, 0, WIDTH, HEIGHT)
    ctx.clip()
    for (const p of w.tracks) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle)
      ctx.fillStyle = 'rgba(100,78,44,' + p.life * .041 + ')'
      ctx.fillRect(-2, -17, 4, 6)
      ctx.fillRect(-2, 11, 4, 6)
      ctx.restore()
    }
    if (w.hill.active) {
      circle(ctx, w.hill, w.hill.radius)
      ctx.strokeStyle = w.hill.contested ? '#b45309' : alive.find(t => t.botId === w.hill.ownerBotId)?.color ?? '#0891B2'
      ctx.fillStyle = ctx.strokeStyle + '22'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
    }
    drawLayers(ctx, w.zone, alive, layers, vision)
    for (const p of w.pickups) {
      ctx.save()
      ctx.translate(p.x, p.y)
      pickup(ctx, p.type)
      ctx.restore()
    }
    for (const b of w.bullets) {
      const length = Math.hypot(b.vx, b.vy)
      const x = b.x - b.vx / length * 32, y = b.y - b.vy / length * 32
      const trail = ctx.createLinearGradient(x, y, b.x, b.y)
      trail.addColorStop(0, '#ed772100')
      trail.addColorStop(1, '#f58b17')
      ctx.strokeStyle = trail
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
      circle(ctx, b, 4.4)
      ctx.fillStyle = '#ffbd32'
      ctx.fill()
      ctx.strokeStyle = '#773411'
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    for (const t of alive) {
      if (t.shield || t.rapid || editor?.dragging === t.id || (editor?.tool === 'select' && editor.hover && distance(editor.hover, t) < t.radius + 5)) {
        circle(ctx, t, t.radius + 10)
        const color = t.shield ? '#189eec' : t.rapid ? '#f89212' : t.color
        ctx.fillStyle = color + '22'
        ctx.fill()
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.stroke()
      }
      ctx.save()
      ctx.translate(t.x, t.y)
      ctx.scale(t.radius / RADIUS, t.radius / RADIUS)
      tankPiece(ctx, t.hit > .07 ? '#ffbf85' : t.color, t.angle, t.turretAngle, t.flash / .14)
      ctx.restore()
    }
    for (const p of w.particles) {
      ctx.fillStyle = p.color
      ctx.globalAlpha = p.life / p.duration
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    ctx.globalAlpha = 1
    for (const t of alive) label(ctx, t, layers.speech, scale)
    if (editor) preview(ctx, editor)
    ctx.restore()
  }
}
