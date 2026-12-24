import { DT, HEIGHT, isSquadMode, squadTeams, TILE, WIDTH, type BattleEvent, type Bullet, type Point, type Tank, type World } from '../engine/types'
import { clamp, solid } from '../engine/world'
import { itemColor, randomSeries, rubble } from './pieces'

type Context = CanvasRenderingContext2D
const tau = 2 * Math.PI
const mono = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace'

function arc(ctx: Context, radius: number, width: number, color: string, start = 0, span = tau) {
  ctx.beginPath()
  ctx.arc(0, 0, radius, start, start + span)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function glow(ctx: Context, x: number, y: number, r: number, color: string, core = color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, core)
  g.addColorStop(.32, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

export function shell(ctx: Context, b: Bullet, grid: World['grid']) {
  ctx.save()
  ctx.translate(b.x,b.y)
  ctx.rotate(Math.atan2(b.vy,b.vx))
  const color = !b.bounces ? '#ff8436' : b.bounces % 2 ? '#22d3ee' : '#b08aff'
  let length = b.bounces ? 85 : 64
  const speed = Math.hypot(b.vx,b.vy)
  for (let d = 3; d < length; d += 4) {
    const x = b.x - d*b.vx/speed, y = b.y - d*b.vy/speed
    if (x<0 || y<0 || x>=WIDTH || y>=HEIGHT || solid(grid[Math.floor(y/TILE)][Math.floor(x/TILE)])) {
      length = d
      break
    }
  }
  const beam = ctx.createLinearGradient(-length,0,5,0)
  beam.addColorStop(0,color + '00')
  beam.addColorStop(.44,color + 'a0')
  beam.addColorStop(.8,b.bounces ? '#d6ffff' : '#ffb476')
  beam.addColorStop(1,'#ffffff')
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = beam
  ctx.fillRect(-length,-.65,length,1.3)
  const tip = Math.min(17,length)
  ctx.fillRect(-tip,-1.2,tip,2.4)
  ctx.scale(2.5,.82)
  glow(ctx,-2,0,9,color+'36',color+'bf')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-5,-.9,6,1.8)
  ctx.restore()
}

function reticle(ctx: Context, radius: number, time: number, color: string) {
  ctx.save()
  arc(ctx,radius,1.15,'#e8eef5c4')
  ctx.setLineDash([5,10])
  ctx.lineDashOffset = -time*7
  arc(ctx,radius+6,.95,color)
  ctx.setLineDash([])
  for (let i=0; i<4; i++) {
    ctx.rotate(tau/4)
    ctx.fillStyle = '#ebf4ffcd'
    ctx.fillRect(radius-24,-.6,39,1.2)
    for (let j=-4; j<=1; j++) ctx.fillRect(radius+j*5,-3,.9,6)
  }
  ctx.rotate(time*.09)
  for (let i = 0; i < 48; i++) {
    ctx.rotate(tau/48)
    ctx.fillStyle = i%4 ? '#9cb6cb88' : color
    ctx.fillRect(radius-13,0,i%4 ? 3 : 9,1)
  }
  ctx.restore()
}

export function field(ctx: Context, w: World, time: number) {
  const { zone, hill: h } = w
  if (zone.active) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(zone.x,zone.y,zone.radius,0,tau)
    ctx.rect(0,0,WIDTH,HEIGHT)
    ctx.clip('evenodd')
    ctx.fillStyle = '#9a182a27'
    ctx.fillRect(0,0,WIDTH,HEIGHT)
    ctx.beginPath()
    for (let x=-HEIGHT+time*9%13; x<WIDTH; x+=13) {
      ctx.moveTo(x,0)
      ctx.lineTo(x+HEIGHT,HEIGHT)
    }
    ctx.strokeStyle = '#ef44442b'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.restore()
    ctx.save()
    ctx.translate(zone.x,zone.y)
    reticle(ctx,zone.radius,time,'#ef7777')
    arc(ctx,zone.radius+2,1.6,'#ef4444be')
    ctx.restore()
  }
  if (!h.active) return
  ctx.save()
  ctx.translate(h.x,h.y)
  const squad = isSquadMode(w.mode)
  const owner = squad ? undefined : w.tanks.find(t => t.botId === h.ownerBotId)
  const team = squad && h.ownerTeam ? squadTeams.find(t => t.id === h.ownerTeam) : undefined
  const color = h.contested ? (Math.sin(time * 6) > 0 ? '#f59e0b' : '#ff6654') : team?.color ?? owner?.color ?? '#22d3ee'
  reticle(ctx,h.radius,time,color)
  const scores = squad ? h.teamScores ?? {} : h.scores
  const score = (team ? scores[team.id] : owner?.hillScore) ?? Math.max(0,...Object.values(scores))
  arc(ctx,h.radius+2,2,color,-tau/4,tau*clamp(score/h.targetScore,0,1))
  const text = (h.contested ? '争夺中' : team ? team.name : owner ? '占领' : '领先') + ' ' + Math.floor(score) + '/' + h.targetScore
    + '  ·  ' + Math.ceil((h.nextShiftTick-w.tick)*DT) + '秒转移'
  ctx.font = '14px '+mono
  ctx.textAlign = 'center'
  ctx.fillStyle = '#090c10d9'
  ctx.fillRect(-100,-h.radius-40,200,21)
  ctx.fillStyle = h.contested ? color : '#e8eef5'
  ctx.fillText(text,0,-h.radius-25,190)
  ctx.restore()
}

export function power(ctx: Context, t: Tank, time: number, regen: number, showReticle = true) {
  const r = t.radius*(t.role === 'boss' ? 4.1 : 2.05)
  if (t.role === 'boss') {
    if (showReticle) reticle(ctx,r,time,'#d5e3ec')
    arc(ctx,r-3,1.8,'#f59e0b',.25*tau,tau*clamp(1-t.shieldRegen/regen,0,1))
  }
  if (t.shield) {
    arc(ctx,r+2,1,'#22d3ee91')
    for (let i=0; i<4; i++) arc(ctx,r+3,1.8,'#8be9ff',time*1.2+i*tau/4,.65)
  }
  if (t.rapid) {
    ctx.save()
    ctx.rotate(t.angle)
    for (const y of [-11,11]) {
      glow(ctx,-t.radius,y,9,'#ff8120a0','#fff')
      ctx.fillStyle = '#f59e0bbd'
      ctx.fillRect(-t.radius-18,y,16,1.6)
    }
    ctx.restore()
  }
}

let cloud: HTMLCanvasElement
function smoke(ctx: Context, x: number, y: number, r: number, opacity: number) {
  if (!cloud) {
    cloud = document.createElement('canvas')
    cloud.width = cloud.height = 96
    const painter = cloud.getContext('2d')!, random = randomSeries(941)
    for (let i=0; i<170; i++) {
      const a = random()*tau, d = 30*random()
      glow(painter,48+Math.cos(a)*d,48+Math.sin(a)*d,3+random()*14,i%2 ? '#757d891e' : '#bbc3cb24')
    }
  }
  ctx.globalAlpha = opacity
  ctx.drawImage(cloud,x-r,y-r,r*2,r*2)
}

export function trailSmoke(ctx: Context, age: number, tick: number) {
  const u = age/.7
  smoke(ctx,-22+Math.sin(tick)*4,Math.cos(tick*3)*(4+u*8),11+u*16,.26*(1-u))
}

export function exhaust(ctx: Context, t: Tank, time: number) {
  if (t.hp >= t.maxHp*.35) return
  ctx.save()
  ctx.translate(t.x-Math.cos(t.angle)*t.radius*1.25,t.y-Math.sin(t.angle)*t.radius*1.25)
  for (let i=0; i<7; i++) {
    const u = (time*1.3+i/7+t.id*.38)%1
    const x = Math.sin(i*7+u*3)*(2+u*9)-t.vx*u*.45
    smoke(ctx,x,-u*45-t.vy*u*.45,9+u*19,.55*(1-u))
  }
  ctx.restore()
}

export function floatPickup(ctx: Context, p: Point, time: number) {
  ctx.translate(p.x,p.y+Math.sin(time*3+p.x)*1.1)
  ctx.scale(.9,.9)
}

// 用事件时间计算位置和亮度，暂停或倒拖后仍能复现同一帧。
export function crater(ctx: Context, e: BattleEvent, age: number) {
  ctx.save()
  ctx.translate(e.x,e.y)
  ctx.globalAlpha = Math.max(0,1-age/9)
  glow(ctx,0,0,50,'#030506ec','#010204')
  for (let i=0; i<25; i++) {
    const a = i*2.4+e.tick
    const d = 11+i*17%31
    rubble(ctx,Math.cos(a)*d,Math.sin(a)*d,1+i%5,a)
  }
  ctx.restore()
}

export function effect(ctx: Context, e: BattleEvent, age: number) {
  const blast = e.kind === 'blast', shot = e.kind === 'shot', brick = e.kind === 'brick' || e.kind === 'break'
  const duration = blast ? 1.45 : shot ? .68 : .54
  if (age >= duration || e.kind === 'banner') return
  const energy = e.kind === 'shield' || e.kind === 'pickup'
  const tint = e.kind === 'pickup' ? itemColor[e.item] : energy ? '#22d3ee' : '#ff8737'
  ctx.save()
  ctx.translate(e.x,e.y)
  if (shot) {
    ctx.rotate(e.angle)
    ctx.translate(e.boss ? 91 : 46,0)
  }
  const life = age/duration
  if (!energy) for (let i=0; i<(blast ? 10 : 4); i++) {
    const a = i*2.4+life
    const d = (blast ? 42 : 18)*life
    smoke(ctx,Math.sin(a)*d+(shot ? life*24 : 0),Math.cos(a)*d-life*(blast ? 49 : 10),
      (blast ? 23 : 9)*(1+life*1.8), (blast ? .68 : .24)*(1-life))
  }
  const u = age/(blast ? .7 : shot ? .18 : .42)
  if (u < 1) {
    ctx.globalAlpha = 1-u
    const radius = (1-(1-u)**3)*(blast ? 78 : 33)
    if (!shot) arc(ctx,radius+5,1,energy ? tint : '#e5eefa57')
    ctx.globalCompositeOperation = 'lighter'
    glow(ctx,0,0,(blast ? 61 : 23)*(1-u),tint+'80','#ffffff')
    if (blast && u<.3) glow(ctx,0,0,36*(1-u),'#ffa020','#fff')
    const n = blast ? 72 : shot ? 9 : energy ? 12 : 30
    for (let i=0; i<n; i++) {
      const a = shot ? (i-4)*.31 : i*2.4+e.tick+Math.sin(i*7)*.65
      const d = (1-(1-u)**2)*(12+i*23%46)*(blast ? 1.72 : shot ? .45 : 1)
      const x = Math.cos(a)*d, y = Math.sin(a)*d+u*u*(brick ? 29 : 15)
      const len = (2+i%10)*(1-u)
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len)
      ctx.strokeStyle = energy ? tint : u+i%4*.09 < .34 ? '#fff6df' : u<.57 ? '#ff9b43' : '#ff4d1f'
      ctx.lineWidth = .55+i%4*.22
      ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
    if (brick || blast) for (let i=0; i<10; i++) {
      rubble(ctx,Math.cos(i*4)*u*54,Math.sin(i*4)*u*54+u*u*25,1+i%4,i+u*5)
    }
  }
  ctx.restore()
}

export type Bounds = { left: number; right: number; top: number; bottom: number }
export function popup(ctx: Context, e: BattleEvent, age: number, s: number, occupied: Bounds[]) {
  if (age >= .93) return
  let text = '', color = '#e8eef5'
  if (e.kind === 'hit') {
    text = (e.count ? '反弹! ' : '') + '-' + Math.round(e.damage)
    color = e.count ? '#22d3ee' : '#e8eef5'
  } else if (e.kind === 'shield') {
    text = '护盾抵挡'
    color = '#89eaff'
  } else if (e.kind === 'pickup') {
    text = { heal: e.heal ? '+' + Math.ceil(e.heal) + ' 维修' : '装甲已满', rapid: '极速×2', shield: '能量护盾' }[e.item]
    color = '#a9ffcf'
  } else return
  ctx.save()
  ctx.globalAlpha = Math.min(1, (.93 - age) * 3)
  ctx.font = '600 14px ' + mono
  const half = ctx.measureText(text).width/2 + 3
  const x = clamp(e.x + (e.x > WIDTH - 95 ? -35 : 35), half, WIDTH - half)
  const left = (x-half)/s, right = (x+half)/s
  const dir = e.y < 125 ? 1 : -1
  let y = e.y + dir*(21+age*46)
  while (occupied.some(b => left<b.right && right>b.left && (y-14)/s<b.bottom && (y+3)/s>b.top)) {
    const next = y + 17*dir
    if (next < 14 || next > HEIGHT-3) break
    y = next
  }
  occupied.push({ left, right, top: (y-14)/s, bottom: (y+3)/s })
  ctx.translate(x,y)
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#090c10'
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = color
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

export function banner(ctx: Context, text: string, age: number, reduced: boolean) {
  if (!text || age >= 2.5) return
  ctx.save()
  ctx.globalAlpha = Math.min(1, (2.5 - age) * 3)
  ctx.translate(WIDTH / 2, 12 - (reduced ? 0 : 44 * Math.max(0, 1 - age * 4) ** 2))
  ctx.textAlign = 'center'
  ctx.font = 'bold 16px sans-serif'
  const width = Math.min(390, ctx.measureText(text).width + 48)
  ctx.fillStyle = '#090c10e8'
  ctx.beginPath()
  ctx.roundRect(-width / 2, 0, width, 32, 1)
  ctx.fill()
  ctx.fillStyle = text.startsWith('泰坦登场') ? '#f59e0b' : text.startsWith('规则突变') ? '#22d3ee' : '#ef4444'
  ctx.fillRect(-width / 2, 5, 4, 22)
  ctx.fillStyle = '#e8eef5'
  ctx.fillText(text, 0, 22, width - 30)
  ctx.restore()
}
