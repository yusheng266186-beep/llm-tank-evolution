import type { ReplayData, ReplayFrame, TileDiff } from '../../server/types'
import { DT, physics, RADIUS } from '../engine/types'
import { bulletDamage, makeWorld } from '../engine/world'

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

// 最后一帧可能不足 3 个物理帧，按实际 tick 定位到该时刻已经录下的最后一帧。
export function frameAt(frames: ReplayFrame[], tick: number) {
  let lo = 0, hi = frames.length
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (frames[mid].tick <= tick) lo = mid
    else hi = mid
  }
  return lo
}

export function replayWorld(data: ReplayData) {
  const terrain = replayTerrain(data)
  const bots = new Map(data.bots.map(b => [b.tankId, b]))
  return (index: number) => {
    const w = terrain(index)
    const frame = data.frames[index]
    w.tick = frame.tick
    w.rulesVersion = data.rulesVersion ?? 1
    w.rulesDelta = data.rulesDelta ?? []
    w.scenario = { mapIndex: data.mapIndex, mapName: data.mapName, matchIndex: data.matchIndex,
      totalMatches: data.totalMatches ?? data.matchIndex, maxTicks: data.maxTicks ?? 0,
      timeLeftSec: data.maxTicks ? (data.maxTicks - frame.tick) * DT : null,
      mutatorName: data.mutatorName, mutatorSummary: data.mutatorSummary }
    if (frame.hill) {
      const [x, y, radius, ownerBotId, contested, scores] = frame.hill
      const interval = Math.ceil(w.modeConfig.hillShiftSec / DT)
      Object.assign(w.hill, { active: true, x, y, radius, ownerBotId, ownerTeam: ownerBotId, contested, scores,
        nextShiftTick: (Math.floor(frame.tick / interval) + 1) * interval })
    }
    w.zone.active = data.rules.shrinking
    w.zone.radius = frame.zoneRadius
    w.pickups = frame.pickups.map(([type, x, y]) => ({ type, x, y }))
    w.bullets = frame.bullets.map(([owner, x, y, vx, vy, bounces]) => {
      const { id: botId, team = botId } = bots.get(owner)!
      return { owner, x, y, vx, vy, bounces, botId, team, life: 0, maxBounces: data.rules.bounces,
        damage: bulletDamage(w, data.rules, team, bounces) }
    })
    w.tanks = frame.tanks.map(([id, x, y, angle, turretAngle, hp, shield, rapid, cooldown, kills, flash, hit, say]) => {
      const { id: botId, name, color, role = 'normal', team = botId, radius = RADIUS } = bots.get(id)!
      const maxHp = data.rules.maxHp * (role === 'boss' ? w.modeConfig.bossHpMultiplier : 1)
      return {
        id, botId, name, color, role, team, radius, hillScore: w.hill.scores[botId] ?? 0,
        shieldRegen: role === 'boss' ? w.modeConfig.bossShieldRegenSec - frame.tick * DT % w.modeConfig.bossShieldRegenSec : 0,
        recoil: flash / physics.recoilSec, x, y, angle, turretAngle, hp, shield: !!shield, rapid, cooldown,
        kills, flash, hit, say, speechTime: say ? 1 : 0, maxHp, vx: 0, vy: 0, trackDistance: 0,
      }
    })
    return w
  }
}
