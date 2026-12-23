import { DT, type Layers, type SandboxRules, type Tank, type World } from '../engine/types'
import { distance, getState } from '../engine/world'
import { clock } from '../game'
import { modeLabels } from '../league'
import { createBattleRenderer, LEFT, TOP, viewHeight, viewWidth } from './canvas'

export const videoWidth = 1920, videoHeight = 1080
const left = 1376, top = 48, height = videoHeight - top
const cyan = '#83f7fc', white = '#f4f7fa', grey = '#a4b1bc', edge = '#49555e'
const layers = { grid: true, shake: false, speech: false, vision: false, aim: false }
const pad = (n: number) => String(n).padStart(2, '0')
const screenX = (tank: Tank) => (tank.x + LEFT) * left / viewWidth
const screenY = (tank: Tank) => top + (tank.y + TOP) * height / viewHeight
const degrees = (a: number) => Math.round((a * 180 / Math.PI % 360 + 360) % 360) + '°'

function reticle(ctx: CanvasRenderingContext2D, tank: Tank) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, top, left, height)
  ctx.clip()
  ctx.translate(screenX(tank), screenY(tank))
  ctx.strokeStyle = tank.hp ? cyan : '#ff7767'
  const radius = tank.role === 'boss' ? 141 : 62
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.setLineDash([5, 11])
  ctx.beginPath()
  ctx.arc(0, 0, radius + 7, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  for (let i = 0; i < 24; i++) {
    ctx.moveTo(radius - (i % 6 ? 10 : 22), 0)
    ctx.lineTo(radius + (i % 6 ? -4 : 15), 0)
    ctx.rotate(Math.PI / 12)
  }
  ctx.stroke()
  ctx.restore()
}

export function createBroadcast(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const board = document.createElement('canvas')
  board.width = left
  board.height = height
  const render = createBattleRenderer(board, true)
  let visible: Tank[] = [], tanks: Tank[] = [], focus: number | undefined
  let rowHeight = 36
  let lastTick = -1, lastWorld: World | undefined, tracked: number | undefined
  let log: string[] = [], wave: number[] = []
  let lastHp = 0, lastKills = 0, lastFlash = 0, lastRadio = ''
  function select(x: number, y: number) {
    const tank = x > left && y >= 108 && y < 540 ? visible[Math.floor((y - 108) / rowHeight)]
      : tanks.find(t => t.hp > 0 && Math.hypot(screenX(t) - x, screenY(t) - y) <= t.radius * 1.9)
    if (tank) focus = tank.id
  }
  function box(x: number, y: number, w: number, h: number, fill = edge) {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }
  function text(s: string, x: number, y: number, size: number, color = white, weight = 500, max = 500, mono = false) {
    ctx.font = weight + ' ' + size + 'px ' + (mono ? 'Menlo, monospace' : 'Arial, "PingFang SC", sans-serif')
    ctx.fillStyle = color
    ctx.fillText(s, x, y, max)
  }
  function border(x: number, y: number, w: number, h: number, stroke = edge) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1)
  }

  function draw(w: World, rules: SandboxRules, speed: number, round: number, extra = 0, overlays: Layers = layers) {
    const alive = w.tanks.filter(t => t.hp > 0)
    render(w, alive, overlays, rules.vision, speed, extra)
    box(0, 0, videoWidth, videoHeight, '#090e12')
    ctx.drawImage(board, 0, top)
    border(0, top, left, height)
    border(0, 0, videoWidth, 44)
    border(1380, top, 540, 510)
    border(1380, 562, 540, 518)
    const { scenario } = w
    text('TANK EVOLUTION', 36, 31, 27, white, 800)
    box(330, 9, 2, 26, grey)
    text([w.tanks.length + ' 车', modeLabels[w.mode], scenario.mutatorName, scenario.mapName].filter(Boolean).join('   /   '), 370, 30, 22, white, 550, 990)
    text('存活 ' + pad(alive.length), 1396, 30, 21, cyan)
    text(clock(w.tick), 1540, 31, 28, white, 700, 140, true)
    box(1669, 9, 2, 26, grey)
    text('第 ' + pad(round) + ' 轮' + (scenario.totalMatches > 1 ? '  /  ' + pad(scenario.matchIndex) + ' 局' : ''), 1700, 30, 22, white, 600, 204)
    text('实时战况', 1410, 88, 32, white, 750)
    text('装甲', 1650, 86, 18, grey)
    text('击毁', 1836, 86, 18, grey)
    tanks = w.tanks
    const rows = [...w.tanks].sort((a,b) => Number(!!b.hp) - Number(!!a.hp) || b.hillScore - a.hillScore || b.kills - a.kills || b.hp - a.hp || a.id - b.id)
    const tank = rows.find(t => t.id === focus) ?? rows.find(t => t.role === 'boss') ?? rows[0]
    focus = tank?.id
    visible = rows.slice(0, 14)
    if (tank && !visible.includes(tank)) visible[visible.length - 1] = tank
    rowHeight = 432 / Math.max(12, visible.length)
    visible.forEach((t,i) => {
      const y = 108 + i * rowHeight, mid = y + rowHeight / 2
      if (t === tank) {
        box(1391, y, 516, rowHeight, '#102e34')
        border(1391, y, 516, rowHeight, cyan)
      } else box(1398, y + rowHeight - 1, 501, 1, '#394249')
      const ink = t.hp ? white : '#85929c'
      text(pad(rows.indexOf(t) + 1), 1402, mid + 7, 20, ink, 500, 35, true)
      box(1447, mid - 11, 10, 22, t.color)
      text(t.name, 1476, mid + 7, 21, ink, 650, 155)
      for (let j = 0; j < 18; j++) box(1650 + j * 10, mid - 4, 8, 8, j < 18 * t.hp / t.maxHp ? ink : '#344048')
      text(pad(t.kills), 1850, mid + 7, 21, ink, 650, 50, true)
    })
    if (!tank) { text('等待部署', 1410, 630, 28, grey); return }
    reticle(ctx, tank)
    box(1399, 578, 6, 38, cyan)
    text(tank.name, 1428, 609, 34, white, 750, 325)
    text(Math.ceil(tank.hp) + ' HP', 1772, 605, 23, cyan, 600, 126, true)
    const speedPx = Math.hypot(tank.vx, tank.vy)
    const radio = tank.speechTime > 0 ? tank.say : ''
    const { enemies, bullets } = getState(w, tank, rules)
    const near = enemies.sort((a,b) => distance(a, tank) - distance(b, tank))[0]
    const range = near ? Math.round(distance(tank, near)) : 0
    // 波形和推演日志只使用观测到的运动、弹道与无线电信号。
    if (lastWorld !== w || tracked !== tank.id || w.tick < lastTick) {
      wave = []
      log = []
      lastHp = tank.hp
      lastFlash = 0
      lastKills = tank.kills
      lastRadio = ''
      lastTick = -1
      lastWorld = w
      tracked = tank.id
    }
    if (lastTick < 0 || w.tick - lastTick >= 1) {
      const entry = (s: string) => {
        log.push('[' + clock(w.tick) + '.' + pad(Math.floor(w.tick % 60 * 100 / 60)) + ']  ' + s)
        log = log.slice(-5)
      }
      if (!log.length) entry('跟踪  ' + tank.name)
      if (lastHp !== tank.hp) entry('装甲  ' + Math.ceil(lastHp) + ' → ' + Math.ceil(tank.hp) + ' HP')
      if (tank.flash > lastFlash) entry('开火  炮口方位 ' + degrees(tank.turretAngle))
      if (tank.kills > lastKills) entry('击毁  累计 ' + tank.kills + ' 车')
      if (radio && radio !== lastRadio) entry('电台  ' + radio)
      if (tank.hp && Math.floor(w.tick / 120) !== Math.floor(lastTick / 120)) {
        entry(near ? '近敌  ' + near.name + ' · ' + range + ' px' : '视野内无敌车')
      }
      lastHp = tank.hp
      lastKills = tank.kills
      lastFlash = tank.flash
      lastRadio = radio
      lastTick = w.tick
      const signal = tank.hp ? Math.min(1, .04 + speedPx / rules.tankSpeed * .22 + tank.recoil + tank.hit * 4 + (radio ? .25 : 0)) : 0
      wave.push(signal * (.72 + .28 * Math.sin(w.tick * 1.75)))
      if (wave.length > 100) wave.shift()
    }
    for (let i = 0; i < 50; i++) box(1398 + i * 10, 630, 1, 100, '#19242b')
    for (let i = 0; i < 10; i++) box(1398, 630 + i * 10, 500, 1, '#19242b')
    border(1398, 630, 502, 100)
    box(1399, 680, 500, 1, '#4da3ab')
    ctx.shadowBlur = 5
    ctx.shadowColor = '#56d7e5'
    for (let i = 0; i < wave.length; i++) {
      const amplitude = 1 + 43 * wave[i]
      box(1895 + (i + 1 - wave.length) * 5, 680 - amplitude, 2.4, 2 * amplitude, cyan)
    }
    ctx.shadowBlur = 0
    const fields = [
      ['战术状态', !tank.hp ? '已阵亡' : (speedPx < 1 ? '驻车' : Math.round(speedPx) + ' px/s') + '   /   炮塔 ' + degrees(tank.turretAngle)],
      ['火控', !tank.hp ? '离线' : '冷却 ' + tank.cooldown.toFixed(2) + ' s   /   可见弹体 ' + bullets.length],
      ['无线电', radio || '静默'],
    ]
    for (const [i, [title, value]] of fields.entries()) {
      const y = 764 + i * 36
      text(title, 1404, y, 19, grey, 600)
      text(value, 1548, y, 21, radio && i === 2 ? cyan : white, 550, 342)
      box(1398, y + 10, 502, 1)
    }
    box(1528, 742, 1, 104)
    text('推演日志', 1404, 890, 21, white, 700)
    text('战术遥测  /  ' + (1 / DT) + ' Hz', 1712, 889, 17, grey)
    box(1398, 904, 502, 1)
    log.forEach((line, i) => text(line, 1402, 933 + i * 28, 18, i === log.length - 1 ? cyan : white, 500, 490, true))
    box(1398, 1060, 502, 1)
  }
  return { draw, select }
}
