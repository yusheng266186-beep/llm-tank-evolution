# 第 3 轮 · Codex 战术复盘
为 2D 坦克混战写一个强力、有趣的 JavaScript 控制器。入口 think(state, memory)，每秒调用 60 次。memory 是每辆车独享、每局重置的可写对象，state 是当帧快照。
左上为原点，x 向右、y 向下，角度用弧度，0 朝右，顺时针为正。距离用像素，时间用秒。
state 包含 tick、dt、arena{width:1120,height:720,tileSize:40,cols:28,rows:18,grid}。grid[行][列]：0 空地，1 钢墙，2 砖墙(挨3发碎)，3 泥地(55%)，4 加速带(145%)。
self 和 enemies[] 的字段有 id,botId,name,x,y,vx,vy,angle(底盘),turretAngle,hp,maxHp,shield,rapid,cooldown,hit。车半径18。bullets[] 有 x,y,vx,vy,owner(车id),botId,bounces；pickups[] 有 x,y,type(heal/rapid/shield)；zone{active,x,y,radius} 圈外掉血。
state.rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire,timeout(毫秒)。请控制计算量。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。底盘和炮塔最大转速分别为3.8和6.5弧度/秒。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。
本轮共 4 局，每局上限 4500 帧。规则 {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}
存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序，并列平分占用名次的分数。N 车首名 N 分，其余第 k 名得 N−k 分（4 车为 4/2/1/0），每次击杀另加 1 分。
仅根据题面作答，不调用工具、不读取或写入文件。请把完整的独立控制器放在最后一个 ```javascript 代码块中，省略补丁和外部依赖。

## 自身指标（本轮第 2 名）
{"botId":"codex","rank":2,"wins":1,"points":8,"kills":1,"deaths":3,"avgSurvivalSec":26.34,"shotsFired":119,"shotsHit":27,"hitRate":0.2269,"damageDealt":366,"damageTaken":356,"bricksBroken":12,"pickups":{"heal":0,"rapid":1,"shield":2},"stuckRatio":0.0002,"blockedShotRatio":0.0084,"mudRatio":0.025,"zoneDamageTaken":0,"avgSpeed":100.38,"avgEngagementDistance":401.92,"avgMs":0.01223,"maxMs":0.3835,"timeouts":0,"errors":[],"say":["侧翼压制，第 3 版！"]}

## 成绩曲线
第 1 轮 第 2 名 / 12 分 / 1 胜 / 4 杀 / 命中 50.85% / 存活 11.16 秒
第 2 轮 第 1 名 / 14 分 / 2 胜 / 4 杀 / 命中 56.52% / 存活 21.03 秒
第 3 轮 第 2 名 / 8 分 / 1 胜 / 1 杀 / 命中 22.69% / 存活 26.34 秒
相对上轮：名次↓1 积分↓6 击杀↓3 命中率↓33.83 个百分点 生存↑5.31 秒

## 诊断
- 卡墙 0.02%（有移动指令但位移不足），泥地 2.5%。检查转向与倒车脱困。
- 空射风险：119 发命中 27 发，炮口前 120px 钢墙阻挡 0.84%。检查射线与提前量。
- 毒圈伤害 0，总受伤 356。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 858 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":720,"x":726.32,"y":372.27,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":337.91,"angle":-0.274,"speed":105},"incoming":[{"botId":"workbuddy","x":759.83,"y":371.46,"vx":-359.82,"vy":11.41}],"command":{"move":1,"turn":-1,"aimAngle":-0.3408275452356308,"turretTurn":0,"fire":true}}
{"tick":735,"x":729.01,"y":377.83,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":335.54,"angle":-0.37,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-0.4293351040228206,"turretTurn":0,"fire":true}}
{"tick":750,"x":734.22,"y":399.28,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":333.53,"angle":-0.51,"speed":105},"incoming":[{"botId":"workbuddy","x":864.88,"y":323.19,"vx":-349.64,"vy":85.74}],"command":{"move":1,"turn":-1,"aimAngle":-0.5777895084737878,"turretTurn":0,"fire":true}}
{"tick":765,"x":736.65,"y":373.61,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":313.07,"angle":-0.523,"speed":105},"incoming":[{"botId":"workbuddy","x":777.47,"y":344.62,"vx":-349.64,"vy":85.74}],"command":{"move":1,"turn":1,"aimAngle":-0.5904683640116044,"turretTurn":0,"fire":true}}
{"tick":780,"x":748.94,"y":350.94,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":292.06,"angle":-0.567,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-0.6350084944088571,"turretTurn":0,"fire":true}}
{"tick":795,"x":743.06,"y":325.64,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":270.71,"angle":-0.557,"speed":105},"incoming":[{"botId":"workbuddy","x":862.67,"y":286.39,"vx":-312.24,"vy":179.18}],"command":{"move":1,"turn":-0.22031519168306693,"aimAngle":-0.6049186802346694,"turretTurn":0,"fire":true}}
{"tick":810,"x":727.65,"y":305.1,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":248.85,"angle":-0.462,"speed":105},"incoming":[{"botId":"workbuddy","x":784.61,"y":331.19,"vx":-312.24,"vy":179.18}],"command":{"move":1,"turn":-1,"aimAngle":-0.44350629487604265,"turretTurn":0,"fire":true}}
{"tick":825,"x":702.07,"y":302.71,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":258.31,"angle":-0.33,"speed":105},"incoming":[{"botId":"antigravity","x":624,"y":439.78,"vx":357.69,"vy":-40.71}],"command":{"move":1,"turn":-0.3820164618672384,"aimAngle":-0.267401008101708,"turretTurn":0,"fire":true}}
{"tick":840,"x":704.44,"y":303.96,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":254.01,"angle":-0.235,"speed":105},"incoming":[{"botId":"antigravity","x":713.42,"y":429.6,"vx":357.69,"vy":-40.71},{"botId":"workbuddy","x":822.07,"y":258.03,"vx":-339.04,"vy":121.05}],"command":{"move":-1,"turn":1,"aimAngle":-0.17043794589239672,"turretTurn":0,"fire":true}}
{"tick":855,"x":725.07,"y":318.57,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":227.57,"angle":-0.213,"speed":105},"incoming":[{"botId":"workbuddy","x":737.31,"y":288.29,"vx":-339.04,"vy":121.05}],"command":{"move":-1,"turn":1,"aimAngle":-0.1512528580583533,"turretTurn":0,"fire":true}}
{"tick":858,"x":721.95,"y":314.36,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":226.22,"angle":-0.175,"speed":105},"incoming":[{"botId":"workbuddy","x":720.36,"y":294.35,"vx":-339.04,"vy":121.05}],"command":{"move":1,"turn":-1,"aimAngle":-0.13382044914555719,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 1343 帧，被 antigravity 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":1200,"x":211.61,"y":291.11,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":152.95,"angle":-2.026,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.7914532064417319,"aimAngle":-2.0426663655415203,"turretTurn":0,"fire":true}}
{"tick":1215,"x":229.96,"y":295.42,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":148.58,"angle":-2.125,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.05985130455169523,"aimAngle":-2.1150172238052276,"turretTurn":0,"fire":true}}
{"tick":1230,"x":224.49,"y":297.63,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":131.71,"angle":-2.003,"speed":75.6},"incoming":[{"botId":"antigravity","x":201.32,"y":235.05,"vx":201.27,"vy":298.48}],"command":{"move":1,"turn":-0.8099114062680864,"aimAngle":-2.0495858805252967,"turretTurn":0,"fire":true}}
{"tick":1245,"x":205.74,"y":305.03,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":146.68,"angle":-1.934,"speed":75.6},"incoming":[{"botId":"antigravity","x":351.37,"y":419,"vx":140.83,"vy":-331.31},{"botId":"workbuddy","x":394.71,"y":313.74,"vx":-358.72,"vy":-30.35}],"command":{"move":1,"turn":-1,"aimAngle":-1.9673511230769445,"turretTurn":0,"fire":true}}
{"tick":1260,"x":189.94,"y":327.94,"hp":2,"speed":152.25,"nearWall":false,"nearest":{"botId":"antigravity","distance":166.73,"angle":-1.811,"speed":105},"incoming":[{"botId":"workbuddy","x":305.03,"y":306.15,"vx":-358.72,"vy":-30.35}],"command":{"move":1,"turn":-0.43744481330552387,"aimAngle":-1.8657086259498397,"turretTurn":0,"fire":true}}
{"tick":1275,"x":190.11,"y":339.43,"hp":2,"speed":152.25,"nearWall":false,"nearest":{"botId":"antigravity","distance":173.16,"angle":-1.685,"speed":105},"incoming":[{"botId":"workbuddy","x":215.35,"y":298.56,"vx":-358.72,"vy":-30.35},{"botId":"antigravity","x":170.85,"y":208.39,"vx":50.33,"vy":356.46}],"command":{"move":1,"turn":-1,"aimAngle":-1.6227614638553984,"turretTurn":0,"fire":true}}
{"tick":1290,"x":216.32,"y":365.07,"hp":2,"speed":152.25,"nearWall":false,"nearest":{"botId":"antigravity","distance":203.61,"angle":-1.773,"speed":75.6},"incoming":[{"botId":"workbuddy","x":388.04,"y":335,"vx":-351.6,"vy":-77.3},{"botId":"antigravity","x":183.43,"y":297.51,"vx":50.33,"vy":356.46}],"command":{"move":1,"turn":-0.908283664856474,"aimAngle":-1.8040265651439007,"turretTurn":0,"fire":true}}
{"tick":1305,"x":249.44,"y":363.65,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":222.59,"angle":-1.999,"speed":75.6},"incoming":[{"botId":"workbuddy","x":300.14,"y":315.67,"vx":-351.6,"vy":-77.3}],"command":{"move":1,"turn":-1,"aimAngle":-2.0246314777115355,"turretTurn":0,"fire":true}}
{"tick":1320,"x":264.6,"y":342.86,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":201.65,"angle":-2.077,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.3620265809116731,"aimAngle":-2.039795669151598,"turretTurn":0,"fire":true}}
{"tick":1335,"x":263.2,"y":317.59,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":154.33,"angle":-2.165,"speed":105},"incoming":[{"botId":"workbuddy","x":140.62,"y":268.46,"vx":358.72,"vy":-30.35},{"botId":"workbuddy","x":418.48,"y":380.79,"vx":-359.17,"vy":-24.49},{"botId":"antigravity","x":223.49,"y":254.18,"vx":192.75,"vy":304.05}],"command":{"move":1,"turn":-1,"aimAngle":-2.197462281479102,"turretTurn":0,"fire":true}}
{"tick":1343,"x":253.45,"y":307.75,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":144.62,"angle":-2.137,"speed":75.6},"incoming":[{"botId":"workbuddy","x":188.45,"y":264.42,"vx":358.72,"vy":-30.35},{"botId":"workbuddy","x":370.59,"y":377.52,"vx":-359.17,"vy":-24.49},{"botId":"antigravity","x":247.59,"y":292.18,"vx":192.75,"vy":304.05}],"command":{"move":1,"turn":-1,"aimAngle":-2.125173846324649,"turretTurn":0,"fire":true}}

## 对手外显行为
- workbuddy 第 1 名，19 分，3 胜，6 杀，命中 24.29%，均速 96.96 px/s，开火时距最近对手平均 302.89 px，拾取 3 次
- antigravity 第 3 名，6 分，0 胜，2 杀，命中 21.88%，均速 94.04 px/s，开火时距最近对手平均 273.83 px，拾取 1 次
- doubao 第 4 名，5 分，0 胜，1 杀，命中 33.33%，均速 103.1 px/s，开火时距最近对手平均 289.91 px，拾取 3 次

## 私有 notes.md
侧翼压制，第 2 轮基线为命中 56.52%、卡墙 0.06%、均存 21.03 秒。下一轮检验 40px 探针、24% 飞行时间预判和 200px 躲弹范围。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.24,"probe":40,"dodge":200,"heal":0.68,"checkSteel":true}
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
  let heading = bearing(enemy) + side * 0.68
  let move = range > 185 ? 1 : -0.72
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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '侧翼压制，第 3 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。