import { type Item, type Tank, type Tile } from '../engine/types'

type Context = CanvasRenderingContext2D

function box(ctx: Context, x: number, y: number, w: number, h: number, color: string | CanvasGradient, r = 0, border = '', weight = 1) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = color
  ctx.fill()
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = weight
    ctx.stroke()
  }
}
function disk(ctx: Context, x: number, y: number, radius: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}
function polygon(ctx: Context, points: number[], color: string) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function gradient(ctx: Context, x: number, y: number, w: number, h: number, ...stops: string[]) {
  const paint = ctx.createLinearGradient(x, y, x + w, y + h)
  stops.forEach((color, i) => paint.addColorStop(i / (stops.length - 1), color))
  return paint
}

export function terrain(ctx: Context, tile: Tile, hp = 3, direction = 1, seed = 0) {
  if (tile === 1) {
    box(ctx, .5, .5, 39, 39, gradient(ctx, 0, 0, 28, 42, '#c7cfd0', '#788189', '#3b434c', '#212a30'), 3, '#242b31')
    polygon(ctx, [2, 2, 38, 2, 32, 7, 7, 7, 7, 32, 2, 37], '#ebf3ea70')
    polygon(ctx, [2, 37, 7, 31, 33, 31, 38, 37], '#232930')
    box(ctx, 5, 5, 30, 29, gradient(ctx, 5, 2, 11, 32, '#939ea2', '#636f78', '#56616a', '#47525a', '#687178'), 2, '#313b43')
    for (let y = 6; y < 34; y++) {
      ctx.fillStyle = y % 3 ? '#ffffff16' : '#1d212725'
      ctx.fillRect(6 + y * 7 % 9, y, 15 + y * 3 % 5, .55)
    }
    for (const dy of [1, 0]) {
      ctx.fillStyle = dy ? '#c8d2d388' : '#27333bc4'
      ctx.fillRect(12, 18 + dy, 16, 2)
      ctx.fillRect(19, 11 + dy, 2, 16)
    }
    for (const x of [9, 31]) for (const y of [9, 30]) {
      disk(ctx, x, y + .9, 2.2, '#ffffff6b')
      disk(ctx, x, y, 2.2, '#222b33')
      disk(ctx, x, y + .4, 1.5, '#879298')
      disk(ctx, x - .4, y - .2, .85, '#d6dbd6')
    }
  } else if (tile === 2) {
    box(ctx, .5, 2, 39, 38, '#633729', 1, '#553426')
    box(ctx, 0, 0, 40, 37, '#975740')
    const clay = ['#ba5536', '#ca6543', '#b95035', '#d67651', '#b3553d', '#c96044']
    for (let row = 0; row < 3; row++) {
      const ends = row === 1 ? [0, 10, 30, 40] : [0, 20, 40]
      for (let i = 1; i < ends.length; i++) {
        const x = ends[i - 1] + .8, y = row * 12.5 + .6, w = ends[i] - x - .7
        box(ctx, x, y, w, 11, clay[(seed + row * 2 + i) % clay.length], 1, '#5f3026')
        box(ctx, x + .4, y, w - .8, 1.6, '#ffbf8bb8')
        polygon(ctx, [x, y + 11, x + 1, y + 9, x + w - 1, y + 9, x + w, y, x + w, y + 11], '#6a292380')
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = k % 2 ? '#f5bb8970' : '#75321f75'
          ctx.fillRect(x + (k * 13 + seed) % (w - 2), y + 2 + k, 1.4, .9)
        }
      }
    }
    if (hp < 3) {
      polygon(ctx, [8, 0, 21, 10, 17, 17, 27, 23, 21, 38, 22, 24, 12, 18, 17, 10], '#462e26')
      polygon(ctx, [40, 0, 40, 10, 33, 8, 31, 4, 26, 0], '#553125')
      polygon(ctx, [14, 2, 23, 10, 18, 17, 21, 10], '#ffb18c')
      if (hp === 1) {
        polygon(ctx, [0, 35, 10, 23, 12, 16, 24, 14, 30, 7, 40, 5, 40, 17, 32, 15, 24, 24, 16, 22, 12, 29], '#382623')
        polygon(ctx, [40, 38, 25, 30, 21, 18, 29, 24, 40, 31], '#562e23')
        polygon(ctx, [0, 40, 0, 23, 5, 26, 9, 33, 13, 33, 18, 40], '#422b22')
      }
      for (let k = 0; k < (3 - hp) * 5; k++) {
        const x = k < 5 ? 31 + k * 7 % 8 : k * 7 % 12, y = k < 5 ? k * 4 % 7 : 31 + k * 5 % 7
        polygon(ctx, [x, y, x + 3, y + 1, x + 1, y + 3], k % 2 ? '#ee9468' : '#a44e32')
      }
    }
  } else if (tile === 3) {
    box(ctx, 0, 0, 40, 40, gradient(ctx, 0, 0, 22, 40, '#b39b78', '#866b50', '#ab906b', '#896f55'))
    ctx.save()
    ctx.clip()
    for (let i = -40; i < 40; i += 8) {
      polygon(ctx, [i, 0, i + 2, 0, i + 43, 40, i + 39, 40], '#5338274a')
      polygon(ctx, [i + 2, 0, i + 4, 0, i + 44, 40], '#ffdfaa80')
    }
    for (let i = 0; i < 69; i++) {
      ctx.fillStyle = i % 2 ? '#47332659' : '#ffdc9b68'
      ctx.fillRect((i * 17 + seed) % 41, i * 11 % 39, i % 4 + 1, 1)
    }
    for (const [x, y, r] of [[11, 12, 9], [29, 26, 13], [8, 34, 4]]) {
      ctx.beginPath()
      ctx.ellipse(x, y, r, r * .42, -.12, 0, Math.PI * 2)
      ctx.fillStyle = gradient(ctx, x, y - 4, 0, 8, '#48382d', '#7b7060', '#b4a688')
      ctx.fill()
      ctx.fillStyle = '#fff2ceae'
      ctx.fillRect(x - r * .5, y - 1, r * .7, 1.2)
    }
    ctx.restore()
  } else if (tile === 4) {
    ctx.save()
    if (direction < 0) {
      ctx.translate(40, 0)
      ctx.scale(-1, 1)
    }
    box(ctx, 0, 0, 40, 40, gradient(ctx, 0, 0, 0, 40, '#124342', '#268a76', '#145654'))
    for (const y of [0, 35]) {
      box(ctx, 0, y, 40, 5, gradient(ctx, 0, y, 0, 5, '#253e40', '#bdd0c9', '#657676', '#233e42'))
      disk(ctx, 4, y + 2.5, 1.3, '#344549')
      disk(ctx, 36, y + 2.5, 1.3, '#344549')
    }
    for (const x of [5, 19]) arrow(ctx, x, '#80cdb0')
    ctx.restore()
  }
}

function arrow(ctx: Context, x: number, color: string) {
  polygon(ctx, [x, 9, x + 7, 9, x + 15, 20, x + 7, 31, x, 31, x + 8, 20], color)
}

export function boostLight(ctx: Context, x: number, y: number, direction: number, time: number) {
  ctx.save()
  ctx.translate(x + (direction < 0 ? 40 : 0), y)
  ctx.scale(direction, 1)
  for (const offset of [5, 19]) {
    const wave = .5 + .5 * Math.cos(time * 6 - (x * direction + offset) * .07)
    ctx.globalAlpha = wave * wave
    arrow(ctx, offset, '#c7fff0')
    ctx.fillStyle = '#57ffd2'
    ctx.fillRect(offset, 5, 12, 1.5)
    ctx.fillRect(offset, 33, 12, 1.5)
  }
  ctx.restore()
}

export function pickup(ctx: Context, type: Item) {
  const color = { heal: '#ca4132', rapid: '#e18514', shield: '#2879b6' }[type]
  ctx.save()
  ctx.shadowColor = '#523d3377'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2
  box(ctx, -14, -14, 28, 28, '#fffcf1', 6, color, 2)
  ctx.restore()
  if (type === 'heal') {
    box(ctx, -4, -10, 8, 20, color, 1)
    box(ctx, -10, -4, 20, 8, color, 1)
  } else if (type === 'rapid') {
    polygon(ctx, [0, -11, 8, -11, 2, -2, 9, -2, -5, 12, -2, 2, -9, 2], color)
  } else {
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(9, -7)
    ctx.quadraticCurveTo(10, 5, 0, 11)
    ctx.quadraticCurveTo(-10, 5, -9, -7)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    polygon(ctx, [0, -7, 6, -5, 5, 2, 0, 7], '#96d4f5')
  }
}

export function tankPiece(ctx: Context, color: string, angle: number, turret: number, recoil = 0, phase = 0, role: Tank['role'] = 'normal') {
  const ink = '#20262a'
  ctx.save()
  const boss = role === 'boss'
  ctx.shadowColor = '#45331e77'
  ctx.shadowBlur = 6
  ctx.translate(1.5, 3)
  ctx.rotate(angle)
  box(ctx, -22, -18, 45, 37, '#4f402b66', 6)
  ctx.restore()
  ctx.save()
  ctx.rotate(angle)
  for (const y of [-18, 10]) {
    box(ctx, -21, y, 42, 8, '#37393a', 2.5, '#171b1e', 1.8)
    ctx.save()
    ctx.clip()
    const tread = gradient(ctx, 0, y, 0, 8, '#434744', '#b2b3a9', '#676861', '#3e423f')
    for (let x = -26 - phase % 5; x <= 21; x += 5) {
      ctx.fillStyle = tread
      ctx.fillRect(x, y + .5, 3.8, 7)
      ctx.fillStyle = '#272a2a'
      ctx.fillRect(x + 1, y + 3.3, 1.7, 2)
    }
    ctx.restore()
  }
  box(ctx, -20, -13, 39, 26, color, 4, ink, 2)
  polygon(ctx, [-19, -10, -16, -12, 15, -12, 18, -9, 18, 9, 12, 5, 12, -6], '#ffffff52')
  polygon(ctx, [-19, -10, -14, -6, -14, 7, -19, 11], '#19243055')
  if (boss) for (const y of [-16, 10]) {
    box(ctx, -18, y, 36, 6, '#323d47', 1.5, '#161c20')
    for (const x of [-17, -5, 7]) box(ctx, x, y + 1, 10, 4, color, 1, '#eac06f', .8)
  }
  box(ctx, -18, 7, 35, 5, '#151c2b55', 1)
  box(ctx, -18, -12, 34, 3, '#ffffff66', 1)
  for (const x of [-17, -14, -11]) box(ctx, x, -7, 2, 14, '#192738aa', .6)
  for (const y of [-12, 6]) {
    box(ctx, 11, y, 3.5, 6, '#fdf2d9', .3)
    box(ctx, 16, y + 1.5, 3, 3.5, '#e7c17d', .5, ink, .8)
  }
  ctx.restore()
  ctx.save()
  ctx.rotate(turret)
  for (const y of boss ? [-5, 5] : [0]) {
    ctx.save()
    ctx.translate(-recoil * recoil * 6, y)
    box(ctx, 4, -3.6, 28, 7.2, gradient(ctx, 0, -4, 0, 8, '#343d41', '#acb8b9', '#525e64', '#222b32'), 1, ink, 1.6)
    box(ctx, 14, -4, 3, 8, boss ? '#e4b45b' : '#353e47')
    box(ctx, 26, -4.4, 7, 8.8, '#454e52', 1, '#171f24', 1.4)
    box(ctx, 27, -3, 4, 2, '#aeb4ac')
    if (recoil > .2) {
      ctx.translate(33, 0)
      ctx.scale(recoil, recoil)
      polygon(ctx, [0, -3, 10, -13, 9, -5, 20, -8, 15, -3, 33, 0, 14, 4, 19, 9, 8, 5, 10, 12, 0, 3], '#f86818cf')
      polygon(ctx, [0, -3, 9, -6, 24, 0, 8, 6, 0, 3], '#fff4a0')
      polygon(ctx, [0, -2, 16, 0, 0, 2], '#fff')
    }
    ctx.restore()
  }
  disk(ctx, -.5, 1.5, 12.6, '#18202999')
  box(ctx, -11, -10.5, 22, 21, color, 6, '#172029', 1.8)
  box(ctx, -9, -8.9, 17.5, 2.8, '#ffffff60', 1.3)
  box(ctx, -8, 6.3, 16, 3, '#101c3055', 1.5)
  disk(ctx, -1.3, 0, 6.3, '#18202999')
  disk(ctx, -1.3, -.8, 5.1, color)
  disk(ctx, -1.3, -.8, 5.1, '#ffffff26')
  box(ctx, -4.5, -4, 6.5, 1.6, '#ffffffaa', .5)
  if (boss) {
    ctx.rotate(-turret)
    disk(ctx, 0, 0, 8, '#3b3225')
    polygon(ctx, [-7, -5, -3, -1, 0, -6, 3, -1, 7, -5, 5, 4, -5, 4], '#ffda73')
    box(ctx, -4, 5, 8, 1.3, '#ffda73')
  } else if (role === 'hunter') {
    polygon(ctx, [-6, -3, 0, 0, 5, -3, 5, .5, 0, 4, -6, .5], '#f4fff0')
  }
  ctx.restore()
}
