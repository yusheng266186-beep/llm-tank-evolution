## 模型公开的思考摘要

一对多·泰坦讨伐，泰坦先打残血目标，联军分散侧击并集中破盾。按弹速 360 校正瞄准。

## 完整回复

## 复盘与思考

采用绕圈牵制。以最近敌人为目标，在 220 像素附近切换进退，炮塔对正后开火。先记录直瞄命中率和受阻时间。
一对多·泰坦讨伐，泰坦先打残血目标，联军分散侧击并集中破盾。弹速 360，反弹上限 1，视野 全图。
环境变更 无变化或首次参赛。

## 战术笔记

观察绕圈牵制能否在缩圈前保持射界。 一对多·泰坦讨伐，泰坦先打残血目标，联军分散侧击并集中破盾。

## 赛后发言

一对多·泰坦讨伐，第 1 版继续绕圈牵制！泰坦先打残血目标，联军分散侧击并集中破盾。

```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0,"probe":0,"dodge":0,"heal":0,"checkSteel":false}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = t.role === 'boss' ? enemies.sort((a,b) => a.hp - b.hp)[0] : nearest(enemies)
  const hill = state.hill
  if (memory.version !== state.rulesVersion) {
    memory.version = state.rulesVersion
    memory.until = 0
  }
  const target = enemy || { x: zone.x, y: zone.y, vx: 0, vy: 0 }
  const range = dist(target)
  const side = Math.floor(tick / 155) % 2 ? -1 : 1
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  let aimAngle = Math.atan2(target.y + dt * target.vy - t.y, target.x + dt * target.vx - t.x)
  let heading = bearing(target) + side * (enemy ? 1.17 : .2)
  const spacing = t.role === 'hunter' ? Math.max(190, 220) : 220
  let move = range > (rules.vision ? Math.min(spacing, rules.vision * .6) : spacing) ? 1 : -0.72
  if (t.role === 'hunter') heading += side * .33
  if (enemy && state.modeConfig.ricochetDamageBonus && rules.bounces && tick % 240 < 100) {
    const mirrorY = t.y < arena.height / 2 ? -enemy.y : 2 * arena.height - enemy.y
    aimAngle = Math.atan2(mirrorY - t.y, enemy.x - t.x)
  }
  let fire = !!enemy && Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13

  if (hill.active) {
    move = dist(hill) > hill.radius * .45 ? 1 : 0
    heading = bearing(hill)
  }
  if (zone.active && dist(zone) > zone.radius - 25 - state.constants.zoneShrinkRate * 4) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '绕圈牵制，第 1 版！' }
}
```
