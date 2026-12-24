import type { ReplayData, ReplayFrame, TileDiff } from '../../server/types'
import { DT, physics, RADIUS, TILE, type BattleEvent, type Track } from '../engine/types'
import { angleDiff, bulletDamage, makeWorld } from '../engine/world'

// 只在跨过变更帧时更新底图。倒放时按相反顺序恢复，同帧多次命中同一块砖也能还原。
export function replayTerrain({ initialGrid, frames, mode, modeConfig }: Pick<ReplayData, 'initialGrid' | 'frames' | 'mode' | 'modeConfig'>) {
  const world = makeWorld(initialGrid, mode, modeConfig)
  const undo: TileDiff[] = []
  let cursor = -1
  function apply([c, r, tile, hp]: TileDiff) {
    world.grid[r][c] = tile
    world.durability[r][c] = hp
    world.revision = undo.length
  }
  return (index: number) => {
    while (cursor < index) {
      for (const diff of frames[++cursor].tileDiffs) {
        const [c, r] = diff
        undo.push([c, r, world.grid[r][c], world.durability[r][c]])
        apply(diff)
      }
    }
    while (cursor > index) {
      for (let n = frames[cursor--].tileDiffs.length; n; n--) apply(undo.pop()!)
    }
    return world
  }
}

// 旧录像可能每 3 帧采样一次，按实际 tick 定位到该时刻已经录下的最后一帧。
export function frameAt(frames: ReplayFrame[], tick: number) {
  let lo = 0, hi = frames.length
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (frames[mid].tick <= tick) lo = mid
    else hi = mid
  }
  return lo
}

// 早期录像没有逐帧事件，依据相邻采样的状态变化还原能确认的动作。
function legacyEffects(data: ReplayData) {
  const effects: BattleEvent[] = []
  for (let i = 1; i < data.frames.length; i++) {
    const frame = data.frames[i], prev = data.frames[i - 1]
    const { tick } = frame
    for (const [id, x, y, , angle, hp, shield, , , , flash, hit] of frame.tanks) {
      const before = prev.tanks.find(t => t[0] === id)!
      const bot = data.bots.find(b => b.tankId === id)!
      if (flash > before[10]) effects.push({ kind: 'shot', tick, x, y, angle, boss: bot.role === 'boss' })
      if (before[6] && !shield) effects.push({ kind: 'shield', tick, x, y })
      if (hp < before[5] && hit > 0) {
        const incoming = prev.bullets.find(b => b[0] !== id && Math.hypot(x - b[1], y - b[2]) < 26 + data.rules.bulletSpeed * DT * 3)
        effects.push({ kind: 'hit', tick, x, y, damage: before[5] - hp, count: incoming?.[5] ?? 0 })
      }
      if (before[5] && !hp) {
        const report = data.reports.find(r => r.tick > prev.tick && r.tick <= tick && r.text.includes(bot.name) && /击毁|摧毁/.test(r.text))
        effects.push({ kind: 'blast', tick, x, y, text: report?.text ?? bot.name + ' 被击毁' })
      }
    }
    for (const [owner, x, y, , , count] of frame.bullets) {
      if (count && !prev.bullets.some(b => b[0] === owner && b[5] === count &&
        Math.hypot(x - b[1], y - b[2]) <= data.rules.bulletSpeed * DT * (tick - prev.tick) + 1)) {
        effects.push({ kind: 'bounce', tick, x, y, count })
      }
    }
    for (const [c, r, , hp] of frame.tileDiffs) effects.push({ kind: hp ? 'brick' : 'break', tick, x: (c + .5) * TILE, y: (r + .5) * TILE })
    for (const [item, x, y] of prev.pickups) {
      if (frame.pickups.some(p => p[1] === x && p[2] === y && p[0] === item)) continue
      const tank = frame.tanks.find(t => Math.hypot(x - t[1], y - t[2]) < 52)
      const heal = tank ? tank[5] - prev.tanks.find(t => t[0] === tank[0])![5] : 0
      effects.push({ kind: 'pickup', tick, x, y, item, heal: Math.max(0, heal) })
    }
  }
  return effects
}

function recent<T extends { tick: number }>(list: T[], tick: number, seconds: number) {
  let lo = 0, hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].tick <= tick) lo = mid + 1
    else hi = mid
  }
  while (lo && list[lo - 1].tick > tick - seconds / DT) lo--
  return list.slice(lo, hi)
}

// 只有旧档需要预先推算速度和履带。新档可直接按帧读数。
function legacyMotion(data: ReplayData) {
  const tracks: Track[] = []
  const motion = data.frames.map((frame, i) => frame.tanks.map(([id, x, y, angle]) => {
    const prev = data.frames[i - 1]
    const old = prev?.tanks.find(t => t[0] === id)
    if (!old) return { vx: 0, vy: 0, trackDistance: 0 }
    const dt = (frame.tick - prev.tick) * DT
    const dx = x - old[1], dy = y - old[2]
    return { vx: dx / dt, vy: dy / dt, trackDistance: dx * Math.cos(angle) + dy * Math.sin(angle) }
  }))
  for (let i = 1; i < motion.length; i++) {
    data.frames[i].tanks.forEach(([, x, y, angle], j) => {
      const before = motion[i - 1][j].trackDistance
      const phase = motion[i][j].trackDistance += before
      // 旧录像每三帧采样一次。按经过的履带节距重建中间位置，保留高速段的尾烟。
      const count = Math.abs(Math.floor(phase / 6) - Math.floor(before / 6))
      const prev = data.frames[i - 1]
      const [,px,py,pa] = prev.tanks[j]
      for (let n = 1; n <= count; n++) {
        const u = n / count
        tracks.push({ x: px + (x-px)*u, y: py + (y-py)*u, angle: pa + angleDiff(angle,pa)*u,
          tick: prev.tick + (data.frames[i].tick-prev.tick)*u })
      }
    })
  }
  tracks.sort((a,b) => a.tick - b.tick)
  return { tracks, motion }
}

export function replayWorld(data: ReplayData) {
  const terrain = replayTerrain(data)
  const effects = data.effects ?? legacyEffects(data)
  const { tracks, motion } = data.tracks ? { tracks: data.tracks, motion: [] } : legacyMotion(data)
  const bots = new Map(data.bots.map(b => [b.tankId, b]))
  return (index: number, tick = data.frames[index].tick) => {
    const w = terrain(index)
    const frame = data.frames[index], next = data.frames[index + 1]
    // 在采样点之间只插值运动，生命、击杀和地图按实际采样帧切换。
    const u = next ? (tick - frame.tick) / (next.tick - frame.tick) : 0
    const elapsed = (tick - frame.tick) * DT
    w.tick = tick
    w.effects = recent(effects, tick, 9).filter(e => e.kind === 'blast' || (tick - e.tick) * DT < (e.kind === 'banner' ? 2.5 : 1.5))
    w.tracks = recent(tracks, tick, 4.5)
    w.rulesVersion = data.rulesVersion ?? 1
    w.rulesDelta = data.rulesDelta ?? []
    w.scenario = { mapIndex: data.mapIndex, mapName: data.mapName, matchIndex: data.matchIndex,
      totalMatches: data.totalMatches ?? data.matchIndex, maxTicks: data.maxTicks ?? 0,
      timeLeftSec: data.maxTicks ? (data.maxTicks - tick) * DT : null,
      mutatorName: data.mutatorName, mutatorSummary: data.mutatorSummary }
    if (frame.hill) {
      const [x, y, radius, ownerBotId, contested, scores, ownerTeam = ownerBotId, teamScores] = frame.hill
      const interval = Math.ceil(w.modeConfig.hillShiftSec / DT)
      Object.assign(w.hill, { active: true, x, y, radius, ownerBotId, ownerTeam, contested, scores, teamScores,
        nextShiftTick: (Math.floor(frame.tick / interval) + 1) * interval })
    }
    w.zone.active = data.rules.shrinking
    w.zone.radius = u ? frame.zoneRadius + (next.zoneRadius - frame.zoneRadius) * u : frame.zoneRadius
    w.pickups = frame.pickups.map(([type, x, y]) => ({ type, x, y }))
    w.bullets = frame.bullets.map(([owner, x, y, vx, vy, bounces, life = 0]) => {
      const { id: botId, team = botId } = bots.get(owner)!
      if (u && next.bullets.some(b => b[0] === owner && b[5] === bounces &&
        Math.hypot(b[1] - x, b[2] - y) <= data.rules.bulletSpeed * DT * (next.tick - frame.tick) + 1)) {
        x += vx * elapsed
        y += vy * elapsed
      }
      return { owner, x, y, vx, vy, bounces, botId, team, life: Math.max(0, life - elapsed), maxBounces: data.rules.bounces,
        damage: bulletDamage(w, data.rules, team, bounces) }
    })
    w.tanks = frame.tanks.map((tank, i) => {
      let [id, x, y, angle, turretAngle, hp, shield, rapid, cooldown, kills, flash, hit, say,
        , , , regen, recoil, speechTime] = tank
      const { id: botId, name, color, role = 'normal', team = botId, radius = RADIUS } = bots.get(id)!
      let vx = tank[13] ?? motion[index][i].vx
      let vy = tank[14] ?? motion[index][i].vy
      let trackDistance = tank[15] ?? motion[index][i].trackDistance
      if (u) {
        const target = next.tanks[i]
        x += (target[1] - x) * u
        y += (target[2] - y) * u
        angle += angleDiff(target[3], angle) * u
        turretAngle += angleDiff(target[4], turretAngle) * u
        vx += ((target[13] ?? motion[index + 1][i].vx) - vx) * u
        vy += ((target[14] ?? motion[index + 1][i].vy) - vy) * u
        trackDistance += ((target[15] ?? motion[index + 1][i].trackDistance) - trackDistance) * u
        flash = Math.max(0, flash - elapsed)
        hit = Math.max(0, hit - elapsed)
      }
      const maxHp = data.rules.maxHp * (role === 'boss' ? w.modeConfig.bossHpMultiplier : 1)
      return {
        id, botId, name, color, role, team, radius, hillScore: w.hill.scores[botId] ?? 0,
        shieldRegen: regen === undefined ? (role === 'boss' ? w.modeConfig.bossShieldRegenSec - tick * DT % w.modeConfig.bossShieldRegenSec : 0)
          : Math.max(0, regen - elapsed),
        recoil: recoil === undefined ? flash / physics.recoilSec : Math.max(0, recoil - elapsed / physics.recoilSec),
        speechTime: speechTime === undefined ? (say ? 1 : 0) : Math.max(0, speechTime - elapsed),
        x, y, angle, turretAngle, hp, shield: !!shield, rapid, cooldown, kills, flash, hit, say, maxHp, vx, vy, trackDistance,
      }
    })
    return w
  }
}
