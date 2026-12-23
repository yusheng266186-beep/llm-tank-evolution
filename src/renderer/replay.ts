import type { ReplayData, ReplayFrame, TileDiff } from '../../server/types'
import { makeWorld } from '../engine/world'

// 只在跨过变更帧时更新底图。倒放时按相反顺序恢复，同帧多次命中同一块砖也能还原。
export function replayTerrain({ initialGrid, frames }: Pick<ReplayData, 'initialGrid' | 'frames'>) {
  const world = makeWorld(initialGrid)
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
    w.zone.active = data.rules.shrinking
    w.zone.radius = frame.zoneRadius
    w.pickups = frame.pickups.map(([type, x, y]) => ({ type, x, y }))
    w.bullets = frame.bullets.map(([owner, x, y, vx, vy, bounces]) => ({
      owner, x, y, vx, vy, bounces, botId: bots.get(owner)!.id, life: 0,
    }))
    w.tanks = frame.tanks.map(([id, x, y, angle, turretAngle, hp, shield, rapid, cooldown, kills, flash, hit, say]) => {
      const { id: botId, name, color } = bots.get(id)!
      return {
        id, botId, name, color, x, y, angle, turretAngle, hp, shield: !!shield, rapid, cooldown,
        kills, flash, hit, say, speechTime: say ? 1 : 0, maxHp: data.rules.maxHp, vx: 0, vy: 0, trackDistance: 0,
      }
    })
    return w
  }
}
