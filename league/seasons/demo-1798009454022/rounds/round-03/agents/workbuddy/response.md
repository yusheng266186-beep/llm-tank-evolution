## 复盘与思考

第 3 轮，19 分、3 胜，6 杀 1 死。
卡墙 0.14%，保持短距离探测，减少绕行。
140 发命中 34 发（24.29%），命中率不足，增大对移动目标的提前量。钢墙阻挡 4.29%，开火前检查钢墙射线。
平均存活 40.92 秒，圈外受伤 100。损失偏早，扩大躲弹半径，优先抢维修包。

## 战术笔记

绕圈牵制，第 3 轮基线为命中 24.29%、卡墙 0.14%、均存 40.92 秒。下一轮检验 54px 探针、72% 飞行时间预判和 215px 躲弹范围。

```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.72,"probe":54,"dodge":215,"heal":0.68,"checkSteel":true}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = nearest(enemies)
  if (!enemy) return { move: 1, turn: wrap(bearing(zone) - t.angle) }
  const range = dist(enemy)
  const side = Math.floor(tick / 155) % 2 ? -1 : 1
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  const aimAngle = Math.atan2(enemy.y + dt * enemy.vy - t.y, enemy.x + dt * enemy.vx - t.x)
  let heading = bearing(enemy) + side * 1.17
  let move = range > 220 ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13
  const tile = (angle, d) => {
    const x = Math.floor((t.x + d * Math.cos(angle)) / arena.tileSize)
    const y = Math.floor((t.y + d * Math.sin(angle)) / arena.tileSize)
    return arena.grid[y]?.[x] ?? 1
  }
  if (fire && plan.checkSteel) {
    for (let d = 18; d < Math.min(range, 175); d += 6) {
      const wall = tile(aimAngle, d)
      if (wall === 2) break
      if (wall === 1) { fire = false; break }
    }
  }
  const pack = nearest(state.pickups.filter(p => p.type === 'heal'))
  if (pack && t.hp < plan.heal * t.maxHp && dist(pack) < 380) {
    heading = bearing(pack)
    move = 1
  }
  for (const b of state.bullets) {
    if (b.owner === t.id || dist(b) > plan.dodge) continue
    const dx = t.x - b.x, dy = t.y - b.y
    if (dx * b.vx + dy * b.vy <= 0) continue
    const offset = (b.vx * dy - b.vy * dx) / rules.bulletSpeed
    if (Math.abs(offset) > 35) continue
    heading = Math.atan2(b.vy, b.vx) + (offset >= 0 ? 1 : -1) * Math.PI / 2
    move = 1
    break
  }
  if (zone.active && dist(zone) > zone.radius - 85) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7
  const wall = a => [1,2].includes(tile(a, plan.probe))
  const front = t.angle + (move < 0 ? Math.PI : 0)
  if (tick >= (memory.until ?? 0) && (wall(front) || (tick > 5 && Math.hypot(t.vx,t.vy) < 8))) {
    memory.until = tick + 23
    memory.reverse = -Math.sign(move)
    memory.turn = wall(front + .8) ? -1 : 1
  }
  if (tick < memory.until) {
    move = memory.reverse
    turn = memory.turn
  }
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '绕圈牵制，第 4 版！' }
}
```
