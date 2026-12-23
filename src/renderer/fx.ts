import { DT, HEIGHT, WIDTH, type BattleEvent, type Bullet, type Point, type Tank, type World } from '../engine/types'
import { clamp } from '../engine/world'

type Context = CanvasRenderingContext2D
const tau = 2 * Math.PI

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
  g.addColorStop(.4, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

export function shell(ctx: Context, b: Bullet) {
  ctx.save()
  ctx.translate(b.x, b.y)
  ctx.rotate(Math.atan2(b.vy, b.vx))
  const hot = b.bounces > 0
  const length = hot ? 52 : 35
  const trail = ctx.createLinearGradient(-length, 0, 0, 0)
  trail.addColorStop(0, hot ? '#8645e500' : '#d8551500')
  trail.addColorStop(.65, hot ? '#a24bee' : '#ee6610')
  trail.addColorStop(1, '#ffca47')
  ctx.fillStyle = trail
  ctx.beginPath()
  ctx.moveTo(-length, 0)
  ctx.lineTo(0, hot ? 6 : 4)
  ctx.lineTo(0, hot ? -6 : -4)
  ctx.fill()
  glow(ctx, 0, 0, hot ? 16 : 11, hot ? '#ff641dd9' : '#ffab18d9', '#fffbe2')
  arc(ctx, hot ? 5 : 4, 1.7, hot ? '#7532bc' : '#99350e')
  ctx.fillStyle = '#fff8be'
  ctx.fill()
  ctx.fillStyle = '#ffffffd9'
  ctx.fillRect(-length * .53, -1, length * .53, 2)
  ctx.restore()
}

export function field(ctx: Context, w: World, time: number) {
  const { zone, hill: h } = w
  if (zone.active) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(zone.x, zone.y, zone.radius, 0, tau)
    ctx.rect(0, 0, WIDTH, HEIGHT)
    ctx.clip('evenodd')
    ctx.fillStyle = '#d82a2221'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    ctx.beginPath()
    for (let x = -HEIGHT; x < WIDTH; x += 15) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x + HEIGHT, HEIGHT)
    }
    ctx.strokeStyle = '#962d2730'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.translate(zone.x, zone.y)
    arc(ctx, zone.radius, 21 + 8 * Math.sin(time * 4), '#ff452e38')
    arc(ctx, zone.radius, 6, '#c53a2d')
    ctx.setLineDash([10, 8])
    arc(ctx, zone.radius + 4, 2, '#fff6d5')
    ctx.restore()
  }
  if (!h.active) return
  ctx.save()
  ctx.translate(h.x, h.y)
  const owner = w.tanks.find(t => t.botId === h.ownerBotId)
  const color = h.contested ? '#de7909' : owner?.color ?? '#147c72'
  const pulse = Math.sin(time * (h.contested ? 9 : 3))
  ctx.globalAlpha = .77 + .23 * pulse
  arc(ctx, h.radius, 2.5, color)
  ctx.fillStyle = color + '22'
  ctx.fill()
  arc(ctx, h.radius - 4, 11 + 4 * pulse, color + '45')
  ctx.save()
  ctx.rotate(time * .27)
  for (let i = 0; i < 48; i++) {
    ctx.rotate(tau / 48)
    ctx.fillStyle = color
    ctx.fillRect(-1, -h.radius, 2, i % 4 ? 5 : 11)
  }
  ctx.restore()
  ctx.globalAlpha = 1
  const score = owner?.hillScore ?? Math.max(0, ...Object.values(h.scores))
  arc(ctx, h.radius + 5, 5, '#fff7e4bd')
  arc(ctx, h.radius + 5, 5, color, -tau / 4, tau * clamp(score / h.targetScore, 0, 1))
  const text = (h.contested ? '争夺中' : owner ? '占领' : '领先') + ' ' + Math.floor(score) + '/' + h.targetScore
    + '  ·  ' + Math.ceil((h.nextShiftTick - w.tick) * DT) + '秒转移'
  ctx.font = 'bold 14px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#273034ed'
  ctx.beginPath()
  ctx.roundRect(-94, -h.radius - 36, 188, 24, 5)
  ctx.fill()
  ctx.fillStyle = h.contested ? '#ffd27b' : '#fff7e3'
  ctx.fillText(text, 0, -h.radius - 19, 178)
  ctx.restore()
}

export function power(ctx: Context, t: Tank, time: number, regen: number) {
  if (t.shield) {
    const r = t.radius + 10 + 1.4 * Math.sin(time * 5)
    arc(ctx, r, 2, '#199deabc')
    ctx.fillStyle = '#2ba6ef24'
    ctx.fill()
    for (let i = 0; i < 6; i++) arc(ctx, r + 2, 3, '#b1f6ff', time * 1.5 + i * tau / 6, .7)
  }
  if (t.role === 'boss') {
    arc(ctx, t.radius + 9, 4, '#283642', .22 * tau, .56 * tau)
    arc(ctx, t.radius + 9, 3, '#ffd265', .22 * tau, .56 * tau * clamp(1 - t.shieldRegen / regen, 0, 1))
  }
  if (t.rapid) {
    for (const lag of [.18, .1]) {
      ctx.save()
      ctx.translate(-t.vx * lag, -t.vy * lag)
      ctx.rotate(t.angle)
      ctx.globalAlpha = .27 - lag
      ctx.fillStyle = '#cd6316'
      ctx.beginPath()
      ctx.roundRect(-t.radius - 3, -t.radius, t.radius * 2 + 6, t.radius * 2, 5)
      ctx.fill()
      ctx.restore()
    }
    ctx.save()
    ctx.rotate(t.angle)
    for (const y of [-11, 11]) {
      glow(ctx, -t.radius, y, 14, '#ff8a13cc', '#fff0bc')
      const len = 12 + 5 * Math.sin(time * 29 + y)
      const trail = ctx.createLinearGradient(-t.radius - len * 2, 0, -t.radius, 0)
      trail.addColorStop(0, '#ff8d1e00')
      trail.addColorStop(1, '#ff8d1e')
      ctx.fillStyle = trail
      ctx.fillRect(-t.radius - len * 2, y - 4, len * 2, 8)
      ctx.fillStyle = '#fff5b0'
      ctx.fillRect(-t.radius - len, y - 1, len, 2)
    }
    ctx.restore()
  }
}

export function exhaust(ctx: Context, t: Tank, time: number) {
  if (t.hp >= t.maxHp * .35) return
  ctx.save()
  ctx.translate(t.x - Math.cos(t.angle) * t.radius, t.y - Math.sin(t.angle) * t.radius)
  for (let i = 0; i < 7; i++) {
    const u = (time * 1.1 + i / 7 + t.id * .38) % 1
    ctx.globalAlpha = 1 - u
    const x = Math.sin(i * 7 + u * 3) * (3 + u * 9) - t.vx * u * .3
    const y = -u * 46 - t.vy * u * .3
    glow(ctx, x, y, 6 + 12 * u, '#383333ad')
    if (i === 2) {
      ctx.fillStyle = '#ff721b'
      ctx.fillRect(x + 6, y, 2.5, 5)
    }
  }
  ctx.restore()
}

export function floatPickup(ctx: Context, p: Point, time: number) {
  const pulse = Math.sin(time * 3 + p.x)
  ctx.translate(p.x, p.y)
  glow(ctx, 0, 0, 27 + pulse * 3, '#fff5b8cf')
  ctx.translate(0, pulse * 2 - 2)
  ctx.scale(1 + .045 * pulse, 1 + .045 * pulse)
}

// 用事件时间解析轨迹，暂停、倍速、倒拖后同一帧仍有相同的碎片位置。
export function crater(ctx: Context, e: BattleEvent, age: number) {
  ctx.save()
  ctx.translate(e.x, e.y)
  ctx.globalAlpha = Math.max(0, 1 - age / 9)
  glow(ctx, 0, 0, 43, '#4a392fc9', '#26211e')
  for (let i = 0; i < 14; i++) {
    ctx.rotate(2.4)
    ctx.fillStyle = i % 2 ? '#322d29ab' : '#17191d98'
    ctx.fillRect(8 + i * 17 % 31, 1, 3 + i % 6, 2 + i % 3)
  }
  ctx.restore()
}

export function effect(ctx: Context, e: BattleEvent, age: number) {
  if (age >= 1.45 || e.kind === 'banner') return
  ctx.save()
  ctx.translate(e.x, e.y)
  const blast = e.kind === 'blast', bounce = e.kind === 'bounce', shot = e.kind === 'shot'
  const brick = e.kind === 'brick' || e.kind === 'break'
  const energy = e.kind === 'shield' || e.kind === 'pickup'
  const tint = e.kind === 'pickup' ? { heal: '#249068', shield: '#228ad9', rapid: '#ef8f12' }[e.item] : '#229fe3'
  if (shot) {
    ctx.rotate(e.angle)
    ctx.translate(e.boss ? 42 : 31, 0)
  }
  if (blast && age > .07) {
    const u = (age - .07) / 1.38
    ctx.globalAlpha = 1 - u
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + u
      glow(ctx, Math.sin(a) * (12 + u * 24), Math.cos(a) * 22 - u * 47, 16 + u * 28, '#3c3632da')
    }
  }
  const u = Math.min(1, age / (blast ? .7 : shot ? .25 : .43))
  if (u < 1) {
    ctx.globalAlpha = 1 - u
    if (blast || energy || shot || bounce) {
      const r = (1 - (1 - u) ** 3) * (blast ? 84 : shot ? 16 : 44)
      arc(ctx, r + (energy ? 17 : 4), blast ? 5 : 2.5, energy ? tint : bounce ? '#a372ff' : '#fff')
      if (blast || bounce) glow(ctx, 0, 0, (blast ? 61 : 24) * (1 - u), '#ff922a', '#fff')
      if (blast && u < .36) glow(ctx, 0, 0, 40 * (1 - u), '#fffcd8', '#fff')
    }
    const n = blast ? 29 : e.kind === 'break' ? 19 : shot ? 6 : 10
    for (let i = 0; i < n; i++) {
      const a = shot ? (i - 2.5) * .45 : i * 2.4 + e.tick
      const d = (1 - (1 - u) ** 2) * (17 + i * 23 % 40) * (blast ? 1.75 : shot ? .64 : 1)
      ctx.save()
      ctx.translate(Math.cos(a) * d, Math.sin(a) * d + u * u * (brick ? 36 : 11))
      ctx.rotate(a + (brick ? 6 * u : 0))
      if (bounce) {
        ctx.beginPath()
        ctx.moveTo(-10, 0)
        ctx.lineTo(-4, 2)
        ctx.lineTo(-6, -2)
        ctx.lineTo(7, 0)
        ctx.strokeStyle = i % 2 ? '#8142ea' : '#ff8028'
        ctx.lineWidth = 2
        ctx.stroke()
      }
      ctx.fillStyle = brick ? i % 2 ? '#ab4227' : '#d17550' : energy ? tint : i % 3 ? '#ff8a1a' : '#fffbd2'
      ctx.fillRect(0, -1, 3 + i % 5, brick ? 5 : 2.3)
      ctx.restore()
    }
  }
  ctx.restore()
}

export function popup(ctx: Context, e: BattleEvent, age: number) {
  if (age >= .93) return
  let text = '', color = '#ffeecb'
  if (e.kind === 'hit') {
    text = (e.count ? '反弹! ' : '') + '-' + Math.round(e.damage)
    color = e.count ? '#ffb145' : '#fff6e0'
  } else if (e.kind === 'shield') {
    text = '护盾抵挡'
    color = '#89eaff'
  } else if (e.kind === 'pickup') {
    text = { heal: e.heal ? '+' + Math.ceil(e.heal) + ' 维修' : '装甲已满', rapid: '极速×2', shield: '能量护盾' }[e.item]
    color = '#a9ffcf'
  } else return
  ctx.save()
  ctx.globalAlpha = Math.min(1, (.93 - age) * 3)
  ctx.translate(clamp(e.x + 31, 57, WIDTH - 57), e.y < 95 ? e.y + 25 + age * 54 : e.y - 24 - age * 54)
  ctx.font = 'bold 19px sans-serif'
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#302622ed'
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
  ctx.fillStyle = '#252b30ec'
  ctx.beginPath()
  ctx.roundRect(-width / 2, 0, width, 32, 5)
  ctx.fill()
  ctx.fillStyle = '#f49556'
  ctx.fillRect(-width / 2, 5, 4, 22)
  ctx.fillStyle = '#fff5dc'
  ctx.fillText(text, 0, 22, width - 30)
  ctx.restore()
}
