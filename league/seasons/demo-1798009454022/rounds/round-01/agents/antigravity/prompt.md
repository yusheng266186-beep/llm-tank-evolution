# 第 1 轮 · Antigravity 战术复盘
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

## 自身指标（本轮第 1 名）
{"botId":"antigravity","rank":1,"wins":2,"points":14,"kills":4,"deaths":2,"avgSurvivalSec":11.16,"shotsFired":54,"shotsHit":34,"hitRate":0.6296,"damageDealt":414,"damageTaken":368,"bricksBroken":0,"pickups":{"heal":0,"rapid":0,"shield":0},"stuckRatio":0.0284,"blockedShotRatio":0.1111,"mudRatio":0,"zoneDamageTaken":0,"avgSpeed":76.34,"avgEngagementDistance":226.98,"avgMs":0.00573,"maxMs":0.228,"timeouts":0,"errors":[],"say":["远距游击，第 1 版！"]}

## 成绩曲线
第 1 轮 第 1 名 / 14 分 / 2 胜 / 4 杀 / 命中 62.96% / 存活 11.16 秒
相对上轮：首次实战

## 诊断
- 卡墙 2.84%（有移动指令但位移不足），泥地 0%。检查转向与倒车脱困。
- 空射风险：54 发命中 34 发，炮口前 120px 钢墙阻挡 11.11%。检查射线与提前量。
- 毒圈伤害 0，总受伤 368。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 2 局（砖墙迷宫）第 544 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":405,"x":1087.72,"y":119.04,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":186,"angle":1.841,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-1,"aimAngle":1.836907911269553,"turretTurn":0,"fire":true}}
{"tick":420,"x":1086.72,"y":121.08,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":182.08,"angle":1.831,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.8357104846225256,"turretTurn":0,"fire":true}}
{"tick":435,"x":1085.92,"y":123.2,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":182.83,"angle":1.843,"speed":105},"incoming":[{"botId":"codex","x":1064.12,"y":200.99,"vx":93.65,"vy":-347.61}],"command":{"move":1,"turn":1,"aimAngle":1.8469659310447077,"turretTurn":0,"fire":true}}
{"tick":450,"x":1085.29,"y":125.37,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":183.58,"angle":1.856,"speed":75.6},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.8491241137602739,"turretTurn":0,"fire":true}}
{"tick":465,"x":1084.79,"y":127.58,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":183.43,"angle":1.886,"speed":64.76},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":1.877219679494788,"turretTurn":0,"fire":true}}
{"tick":480,"x":1083.62,"y":129.35,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":183.26,"angle":1.913,"speed":28.84},"incoming":[{"botId":"codex","x":1047.27,"y":234.85,"vx":116.93,"vy":-340.48}],"command":{"move":1,"turn":0.58544319388588,"aimAngle":1.917822718088569,"turretTurn":0,"fire":true}}
{"tick":495,"x":1081.68,"y":130.32,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":180.74,"angle":1.889,"speed":20.42},"incoming":[],"command":{"move":1,"turn":0.00841739764943261,"aimAngle":1.897492747302077,"turretTurn":0,"fire":true}}
{"tick":510,"x":1082.47,"y":130.04,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":179.42,"angle":1.86,"speed":26.75},"incoming":[],"command":{"move":-0.72,"turn":0.06786439166157905,"aimAngle":1.8570292811608826,"turretTurn":0,"fire":true}}
{"tick":525,"x":1080.47,"y":130.87,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":176.22,"angle":1.812,"speed":30.25},"incoming":[{"botId":"codex","x":1047.32,"y":262.34,"vx":91.24,"vy":-348.25}],"command":{"move":-0.72,"turn":0.003954970854998852,"aimAngle":1.8086150022299152,"turretTurn":0,"fire":true}}
{"tick":540,"x":1078.46,"y":131.7,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":175.26,"angle":1.739,"speed":63.65},"incoming":[{"botId":"codex","x":1070.13,"y":175.28,"vx":91.24,"vy":-348.25}],"command":{"move":-0.72,"turn":-0.07352829411506293,"aimAngle":1.7386246434700123,"turretTurn":0,"fire":true}}
{"tick":544,"x":1077.57,"y":132.1,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":176.97,"angle":1.711,"speed":72.39},"incoming":[{"botId":"codex","x":1076.22,"y":152.06,"vx":91.24,"vy":-348.25}],"command":{"move":1,"turn":0.01446935597983252,"aimAngle":1.7252204898881403,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 652 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":510,"x":221.77,"y":18.26,"hp":44,"speed":75.6,"nearWall":true,"nearest":{"botId":"codex","distance":186.18,"angle":2.374,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.19497545386625686,"aimAngle":2.3623652183264214,"turretTurn":0,"fire":true}}
{"tick":525,"x":240.42,"y":21.25,"hp":44,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":186,"angle":2.514,"speed":105},"incoming":[{"botId":"codex","x":121.8,"y":107.46,"vx":283.7,"vy":-221.62}],"command":{"move":-0.72,"turn":0.14939542049196375,"aimAngle":2.5022357097837062,"turretTurn":0,"fire":true}}
{"tick":540,"x":258.4,"y":27.01,"hp":44,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.77,"angle":2.655,"speed":105},"incoming":[{"botId":"codex","x":192.73,"y":52.06,"vx":283.7,"vy":-221.62}],"command":{"move":-0.72,"turn":0.14410675062216274,"aimAngle":2.6436534528669657,"turretTurn":0,"fire":true}}
{"tick":555,"x":275.39,"y":35.26,"hp":44,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.54,"angle":2.797,"speed":105},"incoming":[{"botId":"codex","x":261.29,"y":2.2,"vx":283.7,"vy":221.62}],"command":{"move":-0.72,"turn":0.1451296207390399,"aimAngle":2.785303646190494,"turretTurn":0,"fire":true}}
{"tick":570,"x":291.05,"y":45.82,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.32,"angle":2.939,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.1471603743975359,"aimAngle":2.9270656082781996,"turretTurn":0,"fire":true}}
{"tick":585,"x":305.08,"y":58.46,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.09,"angle":3.081,"speed":105},"incoming":[{"botId":"codex","x":208.96,"y":63.55,"vx":353.45,"vy":-68.38}],"command":{"move":-0.72,"turn":0.14916927813406636,"aimAngle":3.068796851225144,"turretTurn":0,"fire":true}}
{"tick":600,"x":317.29,"y":62,"hp":30,"speed":46.02,"nearWall":true,"nearest":{"botId":"codex","distance":184.5,"angle":-3.12,"speed":105},"incoming":[{"botId":"codex","x":297.32,"y":46.46,"vx":353.45,"vy":-68.38}],"command":{"move":-0.72,"turn":0.09415327262456052,"aimAngle":-3.125782472525112,"turretTurn":0,"fire":true}}
{"tick":615,"x":328.85,"y":62,"hp":16,"speed":41.89,"nearWall":true,"nearest":{"botId":"codex","distance":185.34,"angle":-3.072,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.057681901425050496,"aimAngle":-3.0777763432299587,"turretTurn":0,"fire":true}}
{"tick":630,"x":342.12,"y":62,"hp":16,"speed":70.52,"nearWall":true,"nearest":{"botId":"codex","distance":186.23,"angle":-3.044,"speed":105},"incoming":[{"botId":"doubao","x":448.97,"y":47.31,"vx":-359.99,"vy":-3.24},{"botId":"codex","x":219.8,"y":51.49,"vx":358.73,"vy":30.24}],"command":{"move":-0.72,"turn":-1,"aimAngle":-3.0440816994470175,"turretTurn":0,"fire":true}}
{"tick":645,"x":360.2,"y":58.48,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.25,"angle":-3.105,"speed":105},"incoming":[{"botId":"codex","x":309.48,"y":59.05,"vx":358.73,"vy":30.24}],"command":{"move":-0.72,"turn":-0.7038527501188386,"aimAngle":-3.0960920210705467,"turretTurn":0,"fire":true}}
{"tick":652,"x":367.09,"y":53,"hp":0,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":184.67,"angle":3.119,"speed":105},"incoming":[{"botId":"codex","x":348.35,"y":62.32,"vx":358.73,"vy":30.24},{"botId":"doubao","x":541.87,"y":40.4,"vx":-358.17,"vy":36.21}],"command":{"move":-0.72,"turn":-0.39136262120013654,"aimAngle":3.1291375512882564,"turretTurn":0,"fire":true}}

## 对手外显行为
- codex 第 2 名，12 分，1 胜，4 杀，命中 50.85%，均速 88.6 px/s，开火时距最近对手平均 223.51 px，拾取 2 次
- doubao 第 3 名，10 分，1 胜，2 杀，命中 51.85%，均速 84.84 px/s，开火时距最近对手平均 233.81 px，拾取 1 次
- workbuddy 第 4 名，4 分，0 胜，2 杀，命中 68.09%，均速 70.41 px/s，开火时距最近对手平均 210.6 px，拾取 0 次

## 私有 notes.md
观察远距游击能否在缩圈前保持射界。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0,"probe":0,"dodge":0,"heal":0,"checkSteel":false}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = nearest(enemies)
  if (!enemy) return { move: 1, turn: wrap(bearing(zone) - t.angle) }
  const range = dist(enemy)
  const side = Math.floor(tick / 155) % 2 ? 1 : -1
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  const aimAngle = Math.atan2(enemy.y + dt * enemy.vy - t.y, enemy.x + dt * enemy.vx - t.x)
  let heading = bearing(enemy) + side * 0.95
  let move = range > 295 ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13

  if (zone.active && dist(zone) > zone.radius - 45) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '远距游击，第 1 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。