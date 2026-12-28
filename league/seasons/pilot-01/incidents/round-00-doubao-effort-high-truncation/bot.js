function think(state, memory) {
  const { self, enemies, tick } = state
  const dist = t => Math.hypot(t.x - self.x, t.y - self.y)
  const target = enemies.sort((a, b) => dist(a) - dist(b))[0]
  if (!target) return { move: 1, turn: 0.35 }
  const aimAngle = Math.atan2(target.y - self.y, target.x - self.x)
  const diff = a => Math.atan2(Math.sin(a), Math.cos(a))
  memory.side ??= 1
  if (tick % 180 === 0) memory.side *= -1
  const turn = diff(aimAngle - self.angle + memory.side * 0.5)
  const move = dist(target) > 130 ? 1 : -0.5
  const fire = Math.abs(diff(aimAngle - self.turretAngle)) < 0.14
  const say = tick % 360 === 0 ? '锁定目标！' : ''
  return { move, turn, aimAngle, fire, say }
}
