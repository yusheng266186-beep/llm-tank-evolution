export const template = `function think(state, memory) {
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
`

export const prompt = `为 2D 坦克混战写一个强力、有趣的 JavaScript 控制器，只输出可直接运行的代码。入口 think(state, memory)，每秒调用 60 次。memory 是每辆车独享、每局重置的可写对象，state 是当帧快照。
左上为原点，x 向右、y 向下，角度用弧度，0 朝右，顺时针为正。距离用像素，时间用秒。
state 包含 tick、dt、arena{width:1120,height:720,tileSize:40,cols:28,rows:18,grid}。grid[行][列]：0 空地，1 钢墙，2 砖墙(挨3发碎)，3 泥地(55%)，4 加速带(145%)。
self 和 enemies[] 的字段有 id,botId,name,x,y,vx,vy,angle(底盘),turretAngle,hp,maxHp,shield,rapid,cooldown,hit。车半径18。bullets[] 有 x,y,vx,vy,owner(车id),botId,bounces；pickups[] 有 x,y,type(heal/rapid/shield)；zone{active,x,y,radius} 圈外掉血。
state.rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire,timeout(毫秒)。请控制计算量。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。底盘和炮塔最大转速分别为3.8和6.5弧度/秒。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。参考模板如下：
${template}`
