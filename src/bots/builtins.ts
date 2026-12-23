import { colors, type Bot } from '../engine/types'

const start = `function think(state, memory) {
  const { self: me, enemies, bullets, pickups, zone, rules, tick, arena } = state
  const dist = p => Math.hypot(p.x - me.x, p.y - me.y)
  const angle = p => Math.atan2(p.y - me.y, p.x - me.x)
  const diff = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a, b) => dist(a) - dist(b))[0]
  const target = nearest(enemies)
  const loot = nearest(pickups)
  const to = target ? angle(target) : me.angle
  const range = target ? dist(target) : Infinity
  let aim = to, heading = to, speed = 1, say = ''

  // 看前方的格子，用左右两条探针给履带留出余量。
  function tile(a, d, side = 0) {
    const x = me.x + Math.cos(a) * d - Math.sin(a) * side
    const y = me.y + Math.sin(a) * d + Math.cos(a) * side
    return arena.grid[Math.floor(y / 40)]?.[Math.floor(x / 40)] ?? 1
  }
  function wall(a, limit) {
    for (let d = 18; d < limit; d += 9) {
      const v = tile(a, d)
      if (v === 1 || v === 2) return v
    }
    return 0
  }
`

const steer = `
  // 遇阻时优先沿同一侧绕行，连续不动时倒车脱困。
  if (tick % 42 === 0) {
    if (memory.pos && dist(memory.pos) < 8) {
      memory.back = tick + 27
      memory.side = -(memory.side || 1)
    }
    memory.pos = { x: me.x, y: me.y }
  }
  const clear = a => [-16, 0, 16].every(s => [19, 36, 51].every(d => {
    const v = tile(a, d, s)
    return v !== 1 && v !== 2
  }))
  if (!clear(heading)) {
    const side = memory.side || 1
    for (const offset of [.45, -.45, .9, -.9, 1.5, -1.5, 2, -2, 3]) {
      const a = heading + side * offset
      if (clear(a)) { heading = a; break }
    }
  }
  const turn = diff(heading - me.angle) * 2.4
  const move = tick < memory.back ? -.8 : Math.abs(turn) > 2.8 ? .22 : speed
  const fire = (!!target || wall(aim, 100) === 2) && Math.abs(diff(aim - me.turretAngle)) < .16
  return { move, turn, aimAngle: aim, fire, say }
}`

const patrol = start + `
  if (memory.patrol === undefined || tick % 140 === 0 || wall(memory.patrol, 52)) {
    memory.patrol = angle(zone) + (Math.random() - .5) * 2.8
  }
  heading = memory.patrol
  speed = .76
  if (tick % 540 === 120) say = '巡逻中…'
` + steer

const charge = start + `
  if (loot && dist(loot) < Math.min(range * .65, 210)) heading = angle(loot)
  else if (range < 78) {
    heading += 1.15
    aim += .1 * Math.sin(tick * .18)
  }
  if (tick % 360 === 34) say = range < 140 ? '别跑！' : '正面来战！'
` + steer

const ambush = start + `
  const heal = nearest(pickups.filter(p => p.type === 'heal'))
  const side = Math.sin(tick / 92) > 0 ? 1 : -1
  const cover = [1, -1].find(s => wall(me.angle + s * 1.57, 75))
  if (me.hp < me.maxHp * .62 && heal) {
    heading = angle(heal)
    if (tick % 300 === 0) say = '先补一口'
  } else if (cover) {
    heading = me.angle - cover * .1
    speed = .65
  } else {
    heading = to + side * (range > 270 ? .65 : 1.74)
  }
  if (wall(heading, 90) === 2) aim = heading
  if (tick % 500 === 260) say = '这儿没人吧？'
` + steer

const falcon = start + `
  if (target) {
    const time = range / rules.bulletSpeed
    aim = angle({ x: target.x + target.vx * time, y: target.y + target.vy * time })
    heading = to + (range > 340 ? .48 : range < 170 ? 2.24 : 1.45)
  } else if (loot) heading = angle(loot)
  for (const b of bullets) {
    if (b.owner === me.id || dist(b) > 205) continue
    const dx = me.x - b.x, dy = me.y - b.y
    const cross = (dx * b.vy - dy * b.vx) / rules.bulletSpeed
    if (dx * b.vx + dy * b.vy > 0 && Math.abs(cross) < 45) {
      memory.evade = Math.atan2(b.vy, b.vx) + (cross > 0 ? -1.57 : 1.57)
      memory.until = tick + 22
      break
    }
  }
  if (tick < memory.until) heading = memory.evade
  if (zone.active && dist(zone) > zone.radius - 58) heading = angle(zone)
  if (tick % 480 === 380 && target) say = '提前量就绪'
` + steer


// 增援车共用避障探针，各自按射程、侧翼方向与提前量调整交战节奏。
function flank(range: number, side: number, lead: number) {
  return start + `
  if (target) {
    const flight = range / rules.bulletSpeed * ${lead}
    aim = angle({ x: target.x + flight * target.vx, y: target.y + flight * target.vy })
    heading = to + ${side} * (range < ${range} ? 1.95 : .62)
  } else heading = angle(zone)
  if (me.hp < me.maxHp * .55 && loot && dist(loot) < 270) heading = angle(loot)
  if (state.hill.active && dist(state.hill) > state.hill.radius * .6) heading = angle(state.hill)
  if (zone.active && dist(zone) > zone.radius - 60) heading = angle(zone)
` + steer
}

const strategies: [string, string][] = [
  ['铁卫巡弋', patrol], ['赤焰突击', charge], ['暗礁伏击', ambush], ['猎隼预判', falcon],
  ['金雕侧袭', flank(160, 1, .7)], ['青锋穿插', flank(125, -1, .85)],
  ['红隼游击', flank(230, 1, .9)], ['流影迂回', flank(260, -1, .6)],
  ['蔷薇近卫', flank(95, 1, .4)], ['夜枭狙击', flank(360, -1, 1)],
  ['苍狼追击', flank(80, -1, .3)], ['白刃压制', flank(195, 1, 1)],
]

export const reinforcements: Bot[] = strategies.map(([name, code], index) => ({
  id: 'ai-' + index, name, code, color: colors[index], enabled: true, wins: 0,
}))
export const builtins = reinforcements.slice(0, 4)

export const human: Bot = { id: 'human', name: '人类玩家', code: '', color: colors[4], enabled: false, wins: 0 }
