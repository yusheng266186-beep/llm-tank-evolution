import { type Item, type Tile } from '../engine/types'

type Context = CanvasRenderingContext2D

function box(ctx: Context, x: number, y: number, w: number, h: number, color: string, r = 0, border = '', weight = 1) {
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

export function terrain(ctx: Context, tile: Tile, hp = 3, direction = 1) {
  if (tile === 1) {
    box(ctx, .5, .5, 39, 39, '#30373e', 2, '#22282c')
    polygon(ctx, [2, 2, 38, 2, 33, 7, 7, 7, 7, 32, 2, 37], '#808a91')
    polygon(ctx, [2, 37, 7, 31, 33, 31, 38, 37], '#414951')
    box(ctx, 5, 5, 30, 28, '#4A525A', 1, '#333b44')
    box(ctx, 6, 6, 28, 1, '#758089')
    for (const x of [9, 31]) for (const y of [9, 29]) {
      disk(ctx, x, y + .7, 1.55, '#262e35')
      disk(ctx, x, y, 1.22, '#9ba0a2')
    }
  } else if (tile === 2) {
    box(ctx, 0, 0, 40, 40, '#713c2f', 1)
    for (let row = 0; row < 3; row++) {
      const ends = row === 1 ? [0, 10, 30, 40] : [0, 20, 40]
      for (let i = 1; i < ends.length; i++) {
        const x = ends[i - 1] + 1, y = row * 12.5 + 1, w = ends[i] - x - .5
        box(ctx, x, y, w, 11, (row + i) % 2 ? '#B5533C' : '#c36549', 1)
        box(ctx, x + .5, y, w - 1, 1.6, '#df9070')
        box(ctx, x, y + 9, w, 2, '#974432')
      }
    }
    if (hp < 3) {
      polygon(ctx, [11, 0, 21, 10, 17, 17, 27, 23, 21, 37, 22, 24, 13, 18, 17, 10], '#462e26')
      if (hp === 1) {
        polygon(ctx, [0, 29, 11, 23, 14, 16, 24, 14, 33, 9, 40, 11, 34, 12, 25, 20, 17, 20, 12, 27], '#432d25')
        polygon(ctx, [40, 35, 25, 27, 21, 18, 29, 24, 40, 31], '#562e23')
      }
    }
  } else if (tile === 3) {
    box(ctx, 0, 0, 40, 40, '#C6B38E')
    ctx.save()
    ctx.clip()
    for (let i = -40; i < 40; i += 8)
      polygon(ctx, [i, 0, i + 3, 0, i + 43, 40, i + 40, 40], '#ad956f99')
    ctx.restore()
    box(ctx, .5, .5, 39, 39, '#0000', 0, '#ab976c88')
  } else if (tile === 4) {
    ctx.save()
    if (direction < 0) {
      ctx.translate(40, 0)
      ctx.scale(-1, 1)
    }
    box(ctx, 0, 0, 40, 40, '#2D7D6F')
    box(ctx, 0, 1, 40, 38, '#59a692')
    box(ctx, 0, 4, 40, 32, '#348575')
    for (const x of [6, 20]) polygon(ctx, [x, 9, x + 7, 9, x + 15, 20, x + 7, 31, x, 31, x + 8, 20], '#b1dfbf')
    ctx.restore()
  }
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

export function tankPiece(ctx: Context, color: string, angle: number, turret: number, recoil = 0) {
  const ink = '#20262a'
  ctx.save()
  ctx.translate(1.5, 3)
  ctx.rotate(angle)
  box(ctx, -22, -18, 45, 37, '#4f402b66', 6)
  ctx.restore()
  ctx.save()
  ctx.rotate(angle)
  for (const y of [-18, 10]) {
    box(ctx, -21, y, 42, 8, '#37393a', 2.5, '#171b1e', 1.8)
    for (let x = -18; x <= 18; x += 4) {
      box(ctx, x, y + 1, 2.5, 6, '#686864', .4)
      box(ctx, x, y + 1, 2.5, 1.5, '#9c9a8e')
    }
  }
  box(ctx, -20, -13, 39, 26, color, 4, ink, 2)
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
  ctx.translate(-recoil * 3, 0)
  box(ctx, 4, -3.8, 28, 7.6, '#343d41', 1, '#171f24', 1.6)
  box(ctx, 10, -2.4, 19, 2.4, '#8c9999')
  box(ctx, 26, -4.6, 7, 9.2, '#454e52', 1, '#171f24', 1.5)
  box(ctx, 27, -3, 4, 2, '#aeb4ac')
  disk(ctx, -.5, 1.5, 12.6, '#18202999')
  box(ctx, -11, -10.5, 22, 21, color, 6, '#172029', 1.8)
  box(ctx, -9, -8.9, 17.5, 2.8, '#ffffff60', 1.3)
  box(ctx, -8, 6.3, 16, 3, '#101c3055', 1.5)
  disk(ctx, -1.3, 0, 6.3, '#18202999')
  disk(ctx, -1.3, -.8, 5.1, color)
  disk(ctx, -1.3, -.8, 5.1, '#ffffff26')
  box(ctx, -4.5, -4, 6.5, 1.6, '#ffffffaa', .5)
  if (recoil > .3) {
    polygon(ctx, [32, 0, 38, -10, 39, -4, 55, 0, 41, 4, 38, 10], '#f88023')
    polygon(ctx, [32, -3, 38, -5, 47, 0, 37, 5, 32, 2], '#fff7ad')
  }
  ctx.restore()
}
