import { COLS, DT, HEIGHT, isSquadMode, RADIUS, ROWS, squadTeamCount, squadTeams, TILE, WIDTH, type Layers, type Point, type Tank, type World } from '../engine/types'
import { clamp, distance } from '../engine/world'
import type { Game } from '../game'
import { banner, crater, effect, exhaust, field, floatPickup, popup, power, shell, trailSmoke, type Bounds } from './fx'
import { sound } from './sound'
import { boostLight, pickup, randomSeries, rubble, tankPiece, terrain } from './pieces'

export const LEFT = 47, TOP = 32
export const viewWidth = WIDTH + LEFT + 9, viewHeight = HEIGHT + TOP + 8
type Context = CanvasRenderingContext2D
const mono = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace'
const font = '"PingFang SC", "Microsoft YaHei", sans-serif'

export function toWorld(canvas: HTMLCanvasElement, x: number, y: number): Point | undefined {
  const rect = canvas.getBoundingClientRect()
  const wx = (x - rect.left) * viewWidth / rect.width - LEFT
  const wy = (y - rect.top) * viewHeight / rect.height - TOP
  if (wx < 0 || wy < 0 || wx >= WIDTH || wy >= HEIGHT) return
  return { x: wx, y: wy }
}

function circle(ctx: Context, p: Point, radius: number) {
  ctx.beginPath()
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
}

// 对平滑高程场沿等值线插值，等高线跨格连续。只在尺寸或网格开关变化时绘制。
function contours(ctx: Context) {
  const { sin, cos } = Math
  function elevation(x: number, y: number) {
    const u = x + 21*sin(y/43) + 7*cos((x-y)/27) + 3*sin((x+2*y)/12)
    const v = y + 23*cos(x/66) + 10*sin((x+y)/34) + 4*sin(x/9)
    return 1220 + 23*sin(u/91)*cos(v/103) + 16*cos((u-v)/62) + 10*sin((u+v)/46)
  }
  const d = 5
  const heights = Array.from({length: HEIGHT/d+1}, (_, row) =>
    Array.from({length: WIDTH/d+1}, (_, col) => elevation(col*d,row*d)))
  const lines = [new Path2D(), new Path2D()]
  for (let y=0; y<HEIGHT; y+=d) for (let x=0; x<WIDTH; x+=d) {
    const i = x/d, j = y/d
    const a = heights[j][i], b = heights[j][i+1], c = heights[j+1][i+1], f = heights[j+1][i]
    for (let h = Math.ceil(Math.min(a,b,c,f)/5)*5; h <= Math.max(a,b,c,f); h+=5) {
      const path = lines[Number(h % 20 === 0)]
      let move = true
      function cross(px: number, py: number) {
        if (move) path.moveTo(px, py)
        else path.lineTo(px, py)
        move = !move
      }
      if ((a<h) !== (b<h)) cross(x+d*(h-a)/(b-a), y)
      if ((b<h) !== (c<h)) cross(x+d, y+d*(h-b)/(c-b))
      if ((f<h) !== (c<h)) cross(x+d*(h-f)/(c-f), y+d)
      if ((a<h) !== (f<h)) cross(x, y+d*(h-a)/(f-a))
    }
  }
  ctx.lineWidth = .9
  ctx.strokeStyle = '#72899432'
  ctx.stroke(lines[0])
  ctx.strokeStyle = '#849aa646'
  ctx.stroke(lines[1])
  ctx.font = '12px ' + mono
  ctx.fillStyle = '#8b9aa6'
  for (const [x,y] of [[62,73],[454,89],[977,196],[126,411],[720,322],[863,612],[302,521],[531,664]]) {
    ctx.fillText('+' + Math.round(elevation(x,y)/20)*20, x,y)
  }
}

function ground(ctx: Context, grid: boolean) {
  ctx.fillStyle = '#0d1116'
  ctx.fillRect(-LEFT,-TOP,viewWidth,viewHeight)
  const light = ctx.createRadialGradient(540,330,50,555,360,685)
  light.addColorStop(0,'#151b22')
  light.addColorStop(1,'#0f141a')
  ctx.fillStyle = light
  ctx.fillRect(0,0,WIDTH,HEIGHT)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,WIDTH,HEIGHT)
  ctx.clip()
  const random = randomSeries(686)
  const grain = document.createElement('canvas')
  grain.width = grain.height = 256
  const pixels = grain.getContext('2d')!
  const data = pixels.createImageData(256,256)
  for (let i=0; i<data.data.length; i+=4) {
    const tone = random() > .5 ? 255 : 0
    data.data.set([tone,tone,tone,random() * (tone ? 8 : 60)], i)
  }
  pixels.putImageData(data,0,0)
  ctx.fillStyle = ctx.createPattern(grain, 'repeat')!
  ctx.fillRect(0,0,WIDTH,HEIGHT)
  contours(ctx)
  for (let i=0; i<100; i++) {
    const x = random()*WIDTH, y = random()*HEIGHT
    for (let j=0; j<5; j++) rubble(ctx,x+random()*27,y+random()*16,random()*2.2,j)
  }
  if (grid) {
    ctx.beginPath()
    for (let x=0; x<WIDTH; x+=TILE) { ctx.moveTo(x,0); ctx.lineTo(x,HEIGHT) }
    for (let y=0; y<HEIGHT; y+=TILE) { ctx.moveTo(0,y); ctx.lineTo(WIDTH,y) }
    ctx.lineWidth = .75
    ctx.strokeStyle = '#53697e4a'
    ctx.stroke()
    ctx.fillStyle = '#8c9daa91'
    for (let x=80; x<WIDTH; x+=160) for (let y=80; y<HEIGHT; y+=160) {
      ctx.fillRect(x-6,y-.5,12,1)
      ctx.fillRect(x-.5,y-6,1,12)
    }
  }
  ctx.restore()
  ctx.strokeStyle = '#4e5e70'
  ctx.lineWidth = 1
  ctx.strokeRect(0,0,WIDTH,HEIGHT)
  if (!grid) return
  ctx.font = '13px ' + mono
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#b8c5d1'
  for (const vertical of [false, true]) {
    for (let n=0; n<=(vertical ? HEIGHT : WIDTH); n+=20) {
      const major = n%100 === 0
      ctx.fillStyle = major ? '#b7c3cf' : '#4e5e70'
      const len = major ? 7 : 3
      if (vertical) ctx.fillRect(-len,n-.6,len*1.6,1.2)
      else ctx.fillRect(n-.6,-len,1.2,len*1.6)
      if (major) ctx.fillText(String(n).padStart(3,'0'),vertical ? -25 : n,vertical ? n+1 : -19)
    }
  }
}

function drawMap(ctx: Context, w: World, boosts: Point[]) {
  boosts.length = 0
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,WIDTH,HEIGHT)
  ctx.clip()
  const grid = w.grid
  // 先画地面和统一方向的投影，再铺设墙面，避免相邻格投影遮住墙顶。
  for (let y=0; y<ROWS; y++) for (let x=0; x<COLS; x++) {
    const tile = grid[y][x]
    if (!tile) continue
    const px = x*TILE, py = y*TILE
    if (tile === 4) boosts.push({ x: px, y: py })
    if (tile >= 3) {
      ctx.save()
      ctx.translate(px,py)
      terrain(ctx,tile,3,x<COLS/2 ? 1 : -1,x+y*COLS)
      ctx.restore()
    }
  }
  ctx.save()
  ctx.shadowColor = '#000000eb'
  ctx.shadowOffsetY = 8
  ctx.shadowOffsetX = 3
  ctx.shadowBlur = 10
  ctx.fillStyle = '#030508bc'
  ctx.beginPath()
  for (let y=0; y<ROWS; y++) for (let x=0; x<COLS; x++) {
    if ([1,2].includes(grid[y][x])) ctx.rect(x*TILE+2,y*TILE+4,40,40)
  }
  ctx.fill()
  ctx.restore()
  for (let y=0; y<ROWS; y++) for (let x=0; x<COLS; x++) {
    const tile = grid[y][x]
    if (tile !== 2 && tile !== 1) continue
    const seed = x+y*COLS
    const random = randomSeries(seed*11939)
    if (tile === 2 && (grid[y-1]?.[x] !== tile || grid[y][x-1] !== tile)) {
      const px = x*TILE + (random()<.5 ? -3 : 41), py = y*TILE + (random()<.5 ? 0 : 37)
      for (let j=0; j<16; j++) {
        const a = j*2.4, d = random()*28
        rubble(ctx,px+d*Math.cos(a),py+d*Math.sin(a),1+random()**2*10,a)
      }
    }
    const n = tile === 2 ? 22+(3-w.durability[y][x])*10 : 4
    for (let i=0; i<n; i++) {
      const angle = random()*Math.PI*2, d = 19+random()**2*30
      rubble(ctx,x*TILE+20+Math.cos(angle)*d,y*TILE+20+Math.sin(angle)*d, .6+random()**3*(tile === 2 ? 7 : 4), i)
    }
  }
  for (let y=0; y<ROWS; y++) for (let x=0; x<COLS; x++) {
    const tile = grid[y][x]
    if (tile !== 1 && tile !== 2) continue
    const edges = Number(grid[y-1]?.[x] !== tile) + 2*Number(grid[y][x+1] !== tile)
      + 4*Number(grid[y+1]?.[x] !== tile) + 8*Number(grid[y][x-1] !== tile)
    ctx.save()
    ctx.translate(x*TILE,y*TILE)
    terrain(ctx,tile,w.durability[y][x],1,x+y*COLS,edges)
    ctx.restore()
  }
  ctx.restore()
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

// HUD 使用棋盘上方的坐标轴留白，战报始终在棋盘内。
function squadHud(ctx: Context, w: World, alive: Tank[]) {
  const count = squadTeamCount(w.mode)
  const { teamScores, targetScore } = w.hill
  const width = count === 2 ? 220 : 240
  ctx.save()
  ctx.translate((WIDTH - count * width) / 2, -TOP)
  ctx.textAlign = 'center'
  ctx.font = '600 16px ' + font
  for (let i = 0; i < count; i++) {
    const team = squadTeams[i]
    const living = alive.filter(t => t.team === team.id).length
    const score = teamScores?.[team.id] ?? 0
    ctx.fillStyle = '#090e14'
    ctx.fillRect(0, 0, width, TOP - 3)
    ctx.fillStyle = '#2c3945'
    ctx.fillRect(4, TOP - 7, width - 8, 4)
    ctx.fillStyle = team.color
    ctx.fillRect(4, TOP - 7, (width - 8) * clamp(score / targetScore, 0, 1), 4)
    ctx.fillText(`${team.name} ${living}活 · 据点 ${Math.floor(score)}/${targetScore}`, width / 2, 19, width - 14)
    ctx.translate(width, 0)
  }
  ctx.restore()
}

function label(ctx: Context, t: Tank, speech: boolean, s: number, occupied: Bounds[], teamColor?: string) {
  const name = t.name.replace(/ (Astra|Sol|Flash|Pro|Turbo|Max)$/, '').slice(0, 15)
  const talk = speech && t.speechTime > 0 && t.say
  const gap = (t.role === 'boss' ? 4.55 : teamColor ? 2.05 : 1.85) * t.radius
  const muzzle = Math.sin(t.turretAngle) * t.radius * 2.8
  ctx.save()
  ctx.scale(s,s)
  ctx.textBaseline = 'middle'
  ctx.font = '600 11px ' + font
  const width = Math.ceil(Math.min(90,Math.max(51,ctx.measureText(name).width+15)))
  const x = clamp(t.x/s, width/2+2, WIDTH/s-width/2-2)
  const talkWidth = talk ? Math.min(178,ctx.measureText(talk).width+14) : 0
  const half = Math.max(width, talkWidth)/2
  const height = talk ? 40 : 20
  // 优先贴近车体上方，密集交战时再移到下方或错开一行。
  const left = clamp(x-half,2,WIDTH/s-2*half-2), right = left+2*half
  let position: Bounds | undefined
  for (const offset of [0,22,42]) {
    const above = (t.y-Math.max(gap,-muzzle))/s-height-offset
    const below = (t.y+Math.max(gap,muzzle))/s+offset
    const top = [above,below].find(y => y >= 0 && y+height <= HEIGHT/s &&
      !occupied.some(b => left<b.right && right>b.left && y<b.bottom && y+height>b.top))
    if (top === undefined) continue
    position = { left,right,top,bottom: top+height }
    break
  }
  if (!position) {
    const top = t.y < HEIGHT/2 ? (t.y+gap)/s : (t.y-gap)/s-height
    position = { left,right,top,bottom: top+height }
  }
  occupied.push(position)
  const below = position.top > t.y/s
  const y = below ? position.top : position.bottom-18
  ctx.translate(Math.round(x-width/2), Math.round(y))
  ctx.fillStyle = '#060a10bb'
  ctx.fillRect(0,0,width,18)
  ctx.lineWidth = .7
  ctx.strokeStyle = '#60718488'
  ctx.strokeRect(0,0,width,18)
  ctx.fillStyle = teamColor ?? t.color
  if (teamColor) ctx.fillRect(0,0,4,18)
  else ctx.fillRect(2,2,3,10)
  ctx.fillStyle = '#e8eef5'
  ctx.fillText(name,8,7,width-10)
  const start = teamColor ? 6 : 2
  const unit = (width-start-2)/10
  for (let i=0; i<10; i++) {
    ctx.fillStyle = i >= t.hp/t.maxHp*10 ? '#34414f' : t.hp/t.maxHp <= .25 ? '#ef4444' : t.color
    ctx.fillRect(start+i*unit,14,unit-1,2)
  }
  if (talk) {
    ctx.font = '11px ' + font
    const w = talkWidth
    ctx.translate(clamp(x-w/2,2,WIDTH/s-w-2)-x+width/2,below ? 20 : -20)
    ctx.globalAlpha = Math.min(1,t.speechTime*4)
    ctx.fillStyle = '#080e15e6'
    ctx.fillRect(0,0,w,18)
    ctx.fillStyle = '#cfdee9'
    ctx.fillText(talk,7,9,w-14)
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
      ctx.fillStyle = '#536474'
      ctx.fillRect(0, 0, TILE, TILE)
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#22d3ee'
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
    render(game.world, game.alive, game.layers, game.rules.vision, game.paused ? 0 : game.batch ? 12 : game.speed, extra, game)
  }
}

// 音频游标只跟随播放时钟。换局、暂停和静默定位时以当前帧为基准，缩放不影响它。
export function battleAudio(play = sound) {
  let world: World | undefined
  let previousTick = 0
  return (w: World, speed: number) => {
    if (world === w && speed > 0 && w.tick > previousTick && w.tick - previousTick <= Math.ceil(speed * 0.1 / DT) + 1) {
      for (const e of w.effects) if (e.tick > previousTick && e.tick <= w.tick) play(e, speed)
    }
    world = w
    previousTick = w.tick
  }
}

export function createBattleRenderer(canvas: HTMLCanvasElement, broadcast = false) {
  const ctx = canvas.getContext('2d')!
  const base = document.createElement('canvas'), board = document.createElement('canvas')
  const boosts: Point[] = []
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let cachedWorld: World | undefined, revision = -1, grid = false
  const audio = battleAudio()
  return (w: World, alive: Tank[], layers: Layers, vision: number, speed: number, extra = 0, editor?: Game) => {
    const scale = (broadcast ? canvas.width : canvas.clientWidth) / viewWidth
    const dpr = Math.max(1.5, window.devicePixelRatio)
    const width = broadcast ? canvas.width : Math.round(canvas.clientWidth * dpr)
    const height = broadcast ? canvas.height : Math.round(canvas.clientHeight * dpr)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      cachedWorld = undefined
    }
    const sx = width / viewWidth, sy = height / viewHeight
    if (board.width !== width || board.height !== height || layers.grid !== grid) {
      board.width = width
      board.height = height
      const floor = board.getContext('2d')!
      floor.setTransform(sx, 0, 0, sy, LEFT * sx, TOP * sy)
      ground(floor, layers.grid)
      grid = layers.grid
      revision = -1
    }
    if (cachedWorld !== w || w.revision !== revision) {
      base.width = width
      base.height = height
      const bg = base.getContext('2d')!
      bg.drawImage(board, 0, 0)
      bg.setTransform(sx, 0, 0, sy, LEFT * sx, TOP * sy)
      drawMap(bg, w, boosts)
      cachedWorld = w
      revision = w.revision
    }
    const time = w.tick * DT + extra
    const notice = w.effects.filter(e => e.kind === 'blast' || e.kind === 'banner').at(-1)
    const since = time - (notice?.tick ?? 0) * DT
    audio(w, speed)
    const shake = notice?.kind === 'blast' && layers.shake && !motion.matches ? Math.max(0, 1 - since * 3.6) * 3.4 : 0
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.translate(Math.sin(time * 113) * shake * sx, Math.cos(time * 147) * shake * sy)
    ctx.drawImage(base, 0, 0)
    ctx.scale(sx, sy)
    ctx.translate(LEFT, TOP)
    const squad = isSquadMode(w.mode)
    if (squad) squadHud(ctx, w, alive)
    ctx.beginPath()
    ctx.rect(0, 0, WIDTH, HEIGHT)
    ctx.clip()
    for (const { x, y } of boosts) boostLight(ctx, x, y, x < WIDTH / 2 ? 1 : -1, time)
    for (const e of w.effects) if (e.kind === 'blast') crater(ctx, e, time - e.tick * DT)
    for (const p of w.tracks) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle)
      ctx.fillStyle = 'rgba(0,3,7,' + Math.max(0, 4.5 - time + p.tick * DT) * .092 + ')'
      ctx.fillRect(-2, -17, 4, 6)
      ctx.fillRect(-2, 11, 4, 6)
      const age = time - p.tick * DT
      if (age < .7) trailSmoke(ctx, age, p.tick)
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
    for (const t of alive) exhaust(ctx, t, time)
    for (const b of w.bullets) shell(ctx, b, w.grid)
    for (const t of alive) {
      if (editor?.dragging === t.id || (editor?.tool === 'select' && editor.hover && distance(editor.hover, t) < t.radius + 5)) {
        circle(ctx, t, t.radius + 10)
        ctx.fillStyle = t.color + '22'
        ctx.fill()
        ctx.strokeStyle = t.color
        ctx.lineWidth = 2
        ctx.stroke()
      }
      if (squad) {
        circle(ctx, t, t.radius + 15)
        ctx.lineWidth = 5
        ctx.strokeStyle = '#060a10cc'
        ctx.stroke()
        ctx.lineWidth = 2.8
        ctx.strokeStyle = squadTeams.find(team => team.id === t.team)!.color
        ctx.stroke()
      }
      ctx.save()
      ctx.translate(t.x, t.y)
      power(ctx, t, time, w.modeConfig.bossShieldRegenSec, !broadcast)
      ctx.scale(t.radius / RADIUS, t.radius / RADIUS)
      tankPiece(ctx, t.hit - extra > .07 ? '#ffffff' : t.color, t.angle, t.turretAngle, Math.max(0, t.recoil - extra / .14), t.trackDistance, t.role)
      ctx.restore()
    }
    for (const e of w.effects) effect(ctx, e, time - e.tick * DT)
    const boss = w.tanks.find(t => t.role === 'boss')
    const intro = boss ? '泰坦登场 · ' + boss.name : w.scenario.mutatorName ? '规则突变 · ' + w.scenario.mutatorName : ''
    const message = notice && 'text' in notice ? notice.text : intro
    // 车标使用屏幕尺寸，先在同一坐标系中预留车体与战报的位置。
    const s = clamp(1 / scale, .9, 1.6)
    const occupied = alive.map(t => {
      const r = t.radius * (t.role === 'boss' ? 3.35 : squad ? 1.9 : 1.5)
      return { left: (t.x-r)/s, right: (t.x+r)/s, top: (t.y-r)/s, bottom: (t.y+r)/s }
    })
    if (message && since < 2.5) occupied.push({ left: (WIDTH/2-195)/s, right: (WIDTH/2+195)/s, top: 0, bottom: 46/s })
    if (!broadcast || squad) for (const t of alive) {
      label(ctx, t, layers.speech, s, occupied, squad ? squadTeams.find(team => team.id === t.team)!.color : undefined)
    }
    for (const e of w.effects) popup(ctx, e, time - e.tick * DT, s, occupied)
    banner(ctx, message, since, motion.matches)
    if (editor) preview(ctx, editor)
    ctx.restore()
  }
}
