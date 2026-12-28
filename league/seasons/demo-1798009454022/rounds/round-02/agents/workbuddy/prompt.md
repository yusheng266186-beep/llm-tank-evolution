# 第 2 轮 · WorkBuddy 战术复盘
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

## 自身指标（本轮第 4 名）
{"botId":"workbuddy","rank":4,"wins":0,"points":2,"kills":1,"deaths":4,"avgSurvivalSec":16.89,"shotsFired":35,"shotsHit":17,"hitRate":0.4857,"damageDealt":226,"damageTaken":400,"bricksBroken":2,"pickups":{"heal":0,"rapid":0,"shield":0},"stuckRatio":0.0353,"blockedShotRatio":0,"mudRatio":0.0158,"zoneDamageTaken":100,"avgSpeed":95.66,"avgEngagementDistance":228.44,"avgMs":0.01297,"maxMs":0.3438,"timeouts":0,"errors":[],"say":["绕圈牵制，第 2 版！"]}

## 成绩曲线
第 1 轮 第 4 名 / 4 分 / 0 胜 / 2 杀 / 命中 68.09% / 存活 9.61 秒
第 2 轮 第 4 名 / 2 分 / 0 胜 / 1 杀 / 命中 48.57% / 存活 16.89 秒
相对上轮：名次→ 积分↓2 击杀↓1 命中率↓19.52 个百分点 生存↑7.28 秒

## 诊断
- 卡墙 3.53%（有移动指令但位移不足），泥地 1.58%。检查转向与倒车脱困。
- 空射风险：35 发命中 17 发，炮口前 120px 钢墙阻挡 0%。检查射线与提前量。
- 毒圈伤害 100，总受伤 400。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 366 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":225,"x":1057.9,"y":399.95,"hp":72,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.81,"angle":2.976,"speed":105},"incoming":[{"botId":"codex","x":912.88,"y":424.06,"vx":355.44,"vy":-57.1}],"command":{"move":-0.72,"turn":-1,"aimAngle":2.977457813782112,"turretTurn":0,"fire":true}}
{"tick":240,"x":1062.02,"y":404.47,"hp":72,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":166.32,"angle":3.005,"speed":105},"incoming":[{"botId":"codex","x":1001.74,"y":409.79,"vx":355.44,"vy":-57.1}],"command":{"move":1,"turn":-1,"aimAngle":2.9960776444632122,"turretTurn":0,"fire":true}}
{"tick":255,"x":1059.81,"y":401.48,"hp":58,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":177.34,"angle":2.978,"speed":75.6},"incoming":[{"botId":"codex","x":965.18,"y":421.94,"vx":358.93,"vy":-27.68}],"command":{"move":-0.72,"turn":-0.34708524700408366,"aimAngle":2.9793638093725696,"turretTurn":0,"fire":true}}
{"tick":270,"x":1050.32,"y":411.66,"hp":44,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":182.79,"angle":2.974,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-1,"aimAngle":2.9680709965255376,"turretTurn":0,"fire":true}}
{"tick":285,"x":1059.54,"y":395.39,"hp":44,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":183.91,"angle":2.946,"speed":105},"incoming":[{"botId":"codex","x":967.49,"y":424.91,"vx":353.62,"vy":-67.48}],"command":{"move":-0.72,"turn":-0.2430368231567576,"aimAngle":2.9695780351985537,"turretTurn":0,"fire":true}}
{"tick":300,"x":1051.08,"y":406.46,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":169.09,"angle":3.076,"speed":75.6},"incoming":[{"botId":"codex","x":924.16,"y":413.86,"vx":360,"vy":0.14}],"command":{"move":-0.72,"turn":-0.8427180131382059,"aimAngle":3.063985046424926,"turretTurn":0,"fire":true}}
{"tick":315,"x":1043.75,"y":410.49,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":173.44,"angle":3.012,"speed":75.6},"incoming":[{"botId":"codex","x":1014.16,"y":413.89,"vx":360,"vy":0.14}],"command":{"move":1,"turn":1,"aimAngle":2.999190250146772,"turretTurn":0,"fire":true}}
{"tick":330,"x":1056.29,"y":413.58,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":186.18,"angle":3.016,"speed":105},"incoming":[{"botId":"codex","x":933.99,"y":426.51,"vx":356.67,"vy":-48.86}],"command":{"move":-0.72,"turn":1,"aimAngle":3.0232000501901637,"turretTurn":0,"fire":true}}
{"tick":345,"x":1045.35,"y":410.89,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":160.23,"angle":2.873,"speed":105},"incoming":[{"botId":"codex","x":1023.16,"y":414.29,"vx":356.67,"vy":-48.86}],"command":{"move":1,"turn":-1,"aimAngle":2.853755258824767,"turretTurn":0,"fire":true}}
{"tick":360,"x":1045.83,"y":411.91,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":170,"angle":2.738,"speed":105},"incoming":[{"botId":"codex","x":988.57,"y":426.83,"vx":343.97,"vy":-106.23}],"command":{"move":1,"turn":-1,"aimAngle":2.7282475773594754,"turretTurn":0,"fire":true}}
{"tick":366,"x":1035.43,"y":410.59,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":170.64,"angle":2.681,"speed":105},"incoming":[{"botId":"codex","x":1020.1,"y":417.1,"vx":343.97,"vy":-106.23}],"command":{"move":1,"turn":1,"aimAngle":2.6791454468227167,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 426 帧，被 doubao 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":285,"x":872.64,"y":156.42,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":87.29,"angle":1.302,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.2865526986900624,"turretTurn":0,"fire":true}}
{"tick":300,"x":871.43,"y":181.67,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":39.86,"angle":1.014,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.048967869332591,"turretTurn":0,"fire":true}}
{"tick":315,"x":871.55,"y":163.5,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":51.5,"angle":1.246,"speed":105},"incoming":[],"command":{"move":-1,"turn":-1,"aimAngle":1.2371795825624874,"turretTurn":0,"fire":true}}
{"tick":330,"x":866.93,"y":152.4,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":88.76,"angle":1.219,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.2190225524976965,"turretTurn":0,"fire":true}}
{"tick":345,"x":868.01,"y":177.66,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":49.83,"angle":1.041,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.0662411144170028,"turretTurn":0,"fire":true}}
{"tick":360,"x":869.04,"y":165.34,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":52.4,"angle":1.216,"speed":105},"incoming":[],"command":{"move":-1,"turn":-1,"aimAngle":1.2043534305217916,"turretTurn":0,"fire":true}}
{"tick":375,"x":863.89,"y":150.17,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":93.68,"angle":1.229,"speed":105},"incoming":[{"botId":"doubao","x":879.39,"y":195.53,"vx":-142.21,"vy":-330.72}],"command":{"move":1,"turn":-1,"aimAngle":1.2228384948521684,"turretTurn":0,"fire":true}}
{"tick":390,"x":884.98,"y":164.75,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":58.78,"angle":1.452,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.4397237302697306,"turretTurn":0,"fire":true}}
{"tick":405,"x":887.69,"y":185.28,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":36.05,"angle":1.636,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.6588966830991965,"turretTurn":0,"fire":true}}
{"tick":420,"x":880.11,"y":194.5,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":52.7,"angle":1.346,"speed":105},"incoming":[],"command":{"move":-1,"turn":-1,"aimAngle":1.3185964318455459,"turretTurn":0,"fire":true}}
{"tick":426,"x":884.25,"y":184.92,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":61.3,"angle":1.452,"speed":105},"incoming":[{"botId":"doubao","x":883.68,"y":205.84,"vx":-58.97,"vy":-355.14}],"command":{"move":-1,"turn":-1,"aimAngle":1.4370062178759184,"turretTurn":0,"fire":true}}

## 对手外显行为
- codex 第 1 名，14 分，2 胜，4 杀，命中 56.52%，均速 102.35 px/s，开火时距最近对手平均 281.71 px，拾取 2 次
- antigravity 第 2 名，14 分，2 胜，2 杀，命中 46.81%，均速 98.55 px/s，开火时距最近对手平均 240.6 px，拾取 1 次
- doubao 第 3 名，7 分，0 胜，2 杀，命中 47.83%，均速 102.19 px/s，开火时距最近对手平均 266.57 px，拾取 1 次

## 私有 notes.md
绕圈牵制，第 1 轮基线为命中 68.09%、卡墙 6.37%、均存 9.61 秒。下一轮检验 46px 探针、12% 飞行时间预判和 100px 躲弹范围。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.12,"probe":46,"dodge":100,"heal":0.68,"checkSteel":true}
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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '绕圈牵制，第 2 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。