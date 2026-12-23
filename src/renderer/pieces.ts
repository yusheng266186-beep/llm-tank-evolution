import { type Item, type Tank, type Tile } from '../engine/types'

type Context = CanvasRenderingContext2D
type Paint = string | CanvasGradient

function panel(ctx: Context, points: number[], color: Paint, rim?: string, weight = .75) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  if (rim) {
    ctx.strokeStyle = rim
    ctx.lineWidth = weight
    ctx.stroke()
  }
}

function rect(ctx: Context, x: number, y: number, w: number, h: number, color: Paint) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

function metal(ctx: Context, y: number, h: number, ...colors: string[]) {
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}

export function randomSeries(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

export function rubble(ctx: Context, x: number, y: number, size: number, a: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.scale(size, size)
  panel(ctx, [-1, .5, -.4, -.55, .93, -.28, 1, .56, .1, 1], '#06090cc9')
  panel(ctx, [-1, .12, -.55, -.72, .61, -.58, .94, .11, .12, .66], '#363d46', '#0b0e14', .12)
  panel(ctx, [-1, .12, -.55, -.72, .61, -.58, -.35, -.39], '#737b82')
  panel(ctx, [.61, -.58, .94, .11, .12, .66, -.21, .3], '#252a32')
  ctx.restore()
}

function weather(ctx: Context, random: () => number, n: number) {
  for (let i = 0; i < n; i++) {
    rect(ctx, random() * 40, random() * 39, .35 + random() * 1.4, .35 + random(),
      i % 2 ? '#bdcbd51f' : '#03070c40')
  }
}

// 连接的钢墙共用外沿，暗面沿右下方向挤出。缺口和岩屑由格子坐标固定。
export function terrain(ctx: Context, tile: Tile, hp = 3, direction = 1, seed = 0, edges = 15) {
  const random = randomSeries(seed * 7919 + 426)
  if (tile === 1) {
    const top = edges & 1, right = edges & 2, bottom = edges & 4, left = edges & 8
    const l = left ? 1 : 0, r = right ? 38 : 40, b = bottom ? 33 : 40, t = top ? 1 : 0
    rect(ctx, 0, 0, 40, 40, '#0b0f14')
    if (bottom) {
      rect(ctx, 2, 33, 37, 7, metal(ctx, 33, 7, '#1e252e', '#0e1217', '#090c10'))
      rect(ctx, 2, 38, 35, .7, '#59637270')
    }
    const a = left && top ? 4 : 0, k = right && bottom ? 5 : 0
    panel(ctx, [l, t+a, l+a, t, r, t, r, b-k, r-k, b, l, b],
      metal(ctx, 0, b, '#39414b', '#2b3440', '#1e252e'), '#101720')
    const cut = 8 + random() * 16
    panel(ctx, [l, b, cut, b, cut+10, b-15, r, b-17, r-k, b], '#0d121949')
    panel(ctx, [l, b, cut, b-1, cut+10, b-15, cut+.5, b, l, b], '#8593a16b')
    if (top) rect(ctx, l+a, t, r-l-a, 1.1, '#8f99a6')
    if (left) rect(ctx, l, t+a, 1, b-t-a, '#646d77')
    if (bottom) rect(ctx, l, b-1, r-k-l, 1, '#636b70')
    if (right) rect(ctx, r-1, t, 1, b-k-t, '#59636d')
    if (top || bottom) rect(ctx, l+a+1, top ? t : b-1, 9+random()*15, 1.25, '#ca8b3f')
    else if (left || right) rect(ctx, left ? l : r-1, 5+random()*10, 1.2, 20, '#b87f3d')
    weather(ctx, random, 140)
  } else if (tile === 2) {
    rect(ctx, 2, 3, 36, 35, '#11151b')
    const blocks = ['#2c333c', '#3a424d', '#464c54', '#333943', '#414650']
    for (let row = 0; row < 4; row++) {
      const y = row * 9.2
      const seam = row % 2 ? [0, 9, 28, 40] : [0, 19, 40]
      for (let i = 1; i < seam.length; i++) {
        if (hp < 3 && row === 0 && i === 2 || hp === 1 && row + i === 4) continue
        const x = seam[i-1]+random()*1.7, r = seam[i]-.6
        const chip = 1 + random() * (hp === 3 ? 2 : 5)
        rect(ctx, x, y+3, r-x, 8, '#090c10')
        panel(ctx, [x, y+1, r-chip, y, r, y+chip, r-.8, y+8, x+2, y+8.4, x, y+6],
          blocks[Math.floor(random()*5)], '#12171e', .85)
        panel(ctx, [x, y+1, r-chip, y, r-3, y+1, x+1, y+2, x, y+5], '#88909a')
        panel(ctx, [x+1, y+7, r-6, y+6, r, y+chip, r-.8, y+8, x+2, y+8], '#11172088')
      }
    }
    weather(ctx, random, 180)
    if (hp < 3) {
      panel(ctx, [27, 0, 23, 9, 16, 13, 20, 19, 12, 30, 16, 19, 12, 12, 19, 8, 17, 0], '#080b10')
      if (hp === 1) panel(ctx, [0, 28, 10, 29, 20, 17, 28, 21, 39, 12, 32, 24, 18, 25, 9, 37, 0, 39], '#090b10')
      for (let i = 0; i < 14; i++) rubble(ctx, random()*39, random()*38, .7 + random() * 3.2, i)
    }
  } else if (tile === 3) {
    rect(ctx, 0, 0, 40, 40, '#151a1c')
    for (let j = 0; j < 9; j++) {
      const x = random()*38, y = random()*39, len = 5+random()*11
      ctx.beginPath()
      ctx.moveTo(x-len, y)
      ctx.bezierCurveTo(x-3, y+5, x+6, y-6, x+len, y-3)
      ctx.lineWidth = 1+random()*3
      ctx.strokeStyle = '#060b0dc4'
      ctx.stroke()
      ctx.strokeStyle = '#56666c6b'
      ctx.lineWidth = .75
      ctx.stroke()
    }
    weather(ctx, random, 55)
  } else if (tile === 4) {
    ctx.save()
    if (direction < 0) { ctx.translate(40, 0); ctx.scale(-1, 1) }
    rect(ctx, 0, 2, 40, 36, '#0a0f14')
    for (const y of [3, 33]) {
      rect(ctx, 0, y, 40, 4, metal(ctx, y, 4, '#556774', '#202933', '#12171e'))
      rect(ctx, 2, y+1, 8, 1, '#377683')
    }
    for (const x of [5, 21]) arrow(ctx, x, '#215864')
    ctx.restore()
  }
}

function arrow(ctx: Context, x: number, color: string) {
  panel(ctx, [x, 10, x+4, 10, x+12, 20, x+4, 30, x, 30, x+8, 20], color)
}

export function boostLight(ctx: Context, x: number, y: number, direction: number, time: number) {
  ctx.save()
  ctx.translate(x + (direction < 0 ? 40 : 0), y)
  ctx.scale(direction, 1)
  for (const offset of [5, 21]) {
    const wave = .5 + .5 * Math.cos(time * 5 - (x * direction + offset) * .075)
    ctx.globalAlpha = .2 + .7 * wave ** 2
    arrow(ctx, offset, '#3edbd6')
    for (const y of [7, 32]) rect(ctx, offset, y, 10, .85, '#10b981')
  }
  ctx.restore()
}

export const itemColor = { heal: '#ef666b', rapid: '#f59e0b', shield: '#5aceff' }
export function pickup(ctx: Context, type: Item) {
  const color = itemColor[type]
  panel(ctx, [-13, -8, -8, -13, 8, -13, 13, -8, 13, 8, 8, 13, -8, 13, -13, 8], '#0d141b', color, 1)
  if (type === 'heal') {
    rect(ctx, -2, -8, 4, 16, color)
    rect(ctx, -8, -2, 16, 4, color)
  } else if (type === 'rapid') {
    panel(ctx, [0, -9, 6, -9, 2, -1, 7, -1, -4, 10, -1, 2, -6, 2], color)
  } else {
    panel(ctx, [0, -8, 7, -5, 6, 3, 0, 9, -6, 3, -7, -5], '#183045', color, 1.4)
    panel(ctx, [0, -6, 5, -4, 4, 2, 0, 6], color)
  }
}

function hull(ctx: Context, stripe: string, boss: boolean) {
  const dark = '#05080c'
  panel(ctx, [-22,-9,-17,-14,14,-14,22,-8,22,8,14,14,-17,14,-22,9],
    metal(ctx,-14,28,'#606972','#2b3442','#1b212a','#0d1015'), dark, 1.4)
  panel(ctx, [-20,-8,-16,-12,12,-12,19,-7,19,7,12,12,-16,12,-20,8], '#191f26', '#57626c')
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(1, side)
    panel(ctx, [-18,10,-11,7,11,7,19,10,14,14,-15,14], '#262e38','#080b10')
    panel(ctx, [-17,11,-9,9,10,9,17,12,13,13,-12,13], stripe)
    rect(ctx, -11, 12, 18, .5, '#ffffff85')
    ctx.shadowColor = stripe
    ctx.shadowBlur = 5
    rect(ctx, -11, 10.5, 15, 1.2, stripe)
    ctx.shadowBlur = 0
    if (boss) {
      panel(ctx, [-16,14,-12,12,10,12,16,15,12,16,-16,16], '#151a20','#4c5660')
      for (const x of [-14,-6,2]) rect(ctx,x,13,6,1.3,'#67717a')
    }
    ctx.restore()
  }
  for (let x = -20; x <= -13; x += 2.5) {
    rect(ctx, x, -6, 1.7, 12, dark)
    rect(ctx, x, -6, .6, 12, '#697079')
  }
  for (const y of [-6, 0, 6]) rect(ctx,-21,y-1.5,2,3,stripe)
  panel(ctx, [13,-9,21,-6,21,6,13,9,16,4,16,-4], '#353e48','#11151b')
  for (const y of [-7, 5]) {
    rect(ctx,16,y,3.5,2,'#0c1016')
    rect(ctx,17,y,2.5,1.1,'#bfd6e2')
  }
}

function turretArmor(ctx: Context, stripe: string, role: Tank['role']) {
  panel(ctx, [-14,-7,-9,-11,5,-11,13,-6,13,7,5,12,-11,12,-14,8], '#07090cb8', '#03060a', 1.8)
  panel(ctx, [-14,-8,-10,-11,5,-11,13,-6,13,6,5,10,-10,10,-14,7],
    metal(ctx,-11,21,'#707981','#3a434e','#202630','#11151a'), '#11151b')
  for (const sign of [-1, 1]) {
    ctx.save()
    ctx.scale(1,sign)
    panel(ctx, [-12,7,-9,5,5,5,12,6,6,10,-10,10], '#11151b')
    panel(ctx, [-12,7,-9,5,2,5,8,9,4,9,0,7,-9,7,-9,10], stripe)
    ctx.restore()
  }
  panel(ctx, [-9,-6,1,-6,9,-3,9,3,1,6,-9,6,-11,4,-11,-4],
    metal(ctx,-6,12,'#646b72','#30373f','#151b21'), '#858e96', .65)
  panel(ctx, [-8,-5,-2,-5,3,4,-8,4], '#363e46')
  rect(ctx,-8,-4,5.5,8,'#11161b')
  for (let x=-7; x<-3; x+=1.5) rect(ctx,x,-3,.65,6,'#535e69')
  ctx.shadowColor = stripe
  ctx.shadowBlur = 4
  rect(ctx,-10,-5,1.4,10,stripe)
  ctx.shadowBlur = 0
  rect(ctx,5,-2,2,4,'#0d1216')
  rect(ctx,5,-1.5,1.2,3,stripe)
  if (role === 'hunter') panel(ctx, [-1,-3,3,0,-1,3,0,0], '#aebec8')
  if (role === 'boss') {
    rect(ctx, -7, -4, 5, 8, '#252b31')
    for (const y of [-3, 2]) rect(ctx, -6, y, 3, 1, '#555d63')
    panel(ctx, [-2,-5,2,-5,6,3,2,3], '#555e67')
    rect(ctx,7,-4,2,8,'#181f27')
  }
}

// 车体和炮塔分别缓存为高分辨率贴图，履带相位、转角、后坐和炮口闪焰逐帧计算。
const armor = new Map<string, HTMLCanvasElement>()
function armorSheet(color: string, role: Tank['role']) {
  const key = color + role
  const saved = armor.get(key)
  if (saved) return saved
  const sheet = document.createElement('canvas')
  sheet.width = 240
  sheet.height = 128
  const ctx = sheet.getContext('2d')!
  ctx.setTransform(3,0,0,3,72,64)
  ctx.lineJoin = 'bevel'
  hull(ctx, color, role === 'boss')
  const random = randomSeries(32)
  for (let i = 0; i < 160; i++) rect(ctx, random()*38-19,random()*25-12.5,.68,.45,i%2 ? '#0008' : '#b3bbc445')
  ctx.translate(40,0)
  turretArmor(ctx, color, role)
  for (let i = 0; i < 80; i++) rect(ctx, random()*20-10,random()*16-8,.5,.4,i%2 ? '#0006' : '#ced2d54a')
  if (armor.size >= 64) armor.delete(armor.keys().next().value!)
  armor.set(key,sheet)
  return sheet
}

export function tankPiece(ctx: Context, color: string, angle: number, turret: number, recoil = 0, phase = 0, role: Tank['role'] = 'normal') {
  const boss = role === 'boss'
  const stripe = boss ? '#f5ac27' : color
  const sheet = armorSheet(stripe, role)
  ctx.save()
  const size = boss ? 1.56 : 1.2
  ctx.scale(size, size)
  ctx.save()
  ctx.translate(2, 5)
  ctx.rotate(angle)
  ctx.shadowColor = '#000000f0'
  ctx.shadowBlur = 7
  rect(ctx, -21, -17, 43, 36, '#03060bba')
  ctx.restore()
  ctx.save()
  ctx.rotate(angle)
  ctx.scale(1.12, 1)
  const breadth = boss ? 9 : 7.5
  for (const y of [-11-breadth, 11]) {
    rect(ctx, -21.5, y-.6, 43, breadth+1.2, '#04070a')
    const tread = metal(ctx,y,breadth,'#85898e','#393f47','#272d32','#545a5e','#181c21')
    for (let x = -24 + phase % 4; x < 21; x += 4) {
      const left = Math.max(-21, x)
      const w = Math.min(x+3.35,21)-left
      if (w <= 0) continue
      rect(ctx,left,y,w,breadth,tread)
      rect(ctx,left,y+.8,.55,breadth-2,'#909598a6')
      rect(ctx,left,y+2,w,1,'#090d13')
    }
  }
  ctx.drawImage(sheet,0,0,144,128,-24,-64/3,48,128/3)
  ctx.restore()

  ctx.rotate(turret)
  ctx.scale(1.06, 1)
  const length = boss ? 43 : 37
  for (const y of boss ? [-4.6,4.6] : [0]) {
    ctx.save()
    ctx.translate(-recoil*recoil*5, y)
    rect(ctx,5,-1,length-4,4,'#0000008a')
    rect(ctx,6,-1.9,length-6,3.8,metal(ctx,-1.9,3.8,'#16191e','#c0c6cb','#444c56','#0a0e13'))
    rect(ctx,9,-2.7,10,5.4,metal(ctx,-3,6,'#1e242c','#8c96a0','#272e37','#090b0f'))
    rect(ctx,15,-2.5,1.6,5,stripe)
    rect(ctx,length-4,-2,4.5,4,metal(ctx,-2,4,'#10151c','#969fa9','#10151c'))
    rect(ctx,length-.7,-1.75,.85,3.5,boss ? '#ffbf4b' : '#c8d3dd')
    if (recoil > .35) {
      ctx.translate(length,0)
      ctx.scale(recoil,recoil)
      ctx.shadowColor = '#ff711b'
      ctx.shadowBlur = 6
      panel(ctx,[0,-2,9,-3,24,0,9,3,0,2],'#ff963a')
      panel(ctx,[0,-1,18,0,0,1],'white')
    }
    ctx.restore()
  }
  ctx.drawImage(sheet,144,0,96,128,-16,-64/3,32,128/3)
  ctx.restore()
}
