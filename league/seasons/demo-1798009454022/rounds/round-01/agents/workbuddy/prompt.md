# 第 1 轮 · WorkBuddy 战术复盘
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
{"botId":"workbuddy","rank":4,"wins":0,"points":4,"kills":2,"deaths":4,"avgSurvivalSec":9.61,"shotsFired":47,"shotsHit":32,"hitRate":0.6809,"damageDealt":410,"damageTaken":400,"bricksBroken":1,"pickups":{"heal":0,"rapid":0,"shield":0},"stuckRatio":0.0637,"blockedShotRatio":0.0638,"mudRatio":0.0572,"zoneDamageTaken":0,"avgSpeed":70.41,"avgEngagementDistance":210.6,"avgMs":0.00536,"maxMs":0.2547,"timeouts":0,"errors":[],"say":["绕圈牵制，第 1 版！"]}

## 成绩曲线
第 1 轮 第 4 名 / 4 分 / 0 胜 / 2 杀 / 命中 68.09% / 存活 9.61 秒
相对上轮：首次实战

## 诊断
- 卡墙 6.37%（有移动指令但位移不足），泥地 5.72%。检查转向与倒车脱困。
- 空射风险：47 发命中 32 发，炮口前 120px 钢墙阻挡 6.38%。检查射线与提前量。
- 毒圈伤害 0，总受伤 400。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 438 帧，被 codex 的炮弹击毁（反弹 1 次）。每 15 帧及致死时的快照按时间排列。
{"tick":300,"x":1102,"y":475.69,"hp":58,"speed":41.55,"nearWall":true,"nearest":{"botId":"codex","distance":184.37,"angle":-2.594,"speed":41.58},"incoming":[{"botId":"codex","x":979.66,"y":401.57,"vx":304.27,"vy":192.4}],"command":{"move":-0.72,"turn":-0.0669033113740097,"aimAngle":-2.58853077974209,"turretTurn":0,"fire":true}}
{"tick":315,"x":1102,"y":465.85,"hp":58,"speed":23.13,"nearWall":true,"nearest":{"botId":"codex","distance":183.92,"angle":-2.658,"speed":57.75},"incoming":[{"botId":"codex","x":1055.73,"y":449.67,"vx":304.27,"vy":192.4}],"command":{"move":-0.72,"turn":1,"aimAngle":-2.657564196725242,"turretTurn":0,"fire":true}}
{"tick":330,"x":1102,"y":469.39,"hp":44,"speed":45.09,"nearWall":true,"nearest":{"botId":"codex","distance":184.56,"angle":-2.647,"speed":57.75},"incoming":[{"botId":"codex","x":1000.77,"y":412.49,"vx":319.48,"vy":165.93}],"command":{"move":-0.72,"turn":1,"aimAngle":-2.648481851436132,"turretTurn":0,"fire":true}}
{"tick":345,"x":1102,"y":485.91,"hp":44,"speed":75.07,"nearWall":true,"nearest":{"botId":"codex","distance":184.88,"angle":-2.598,"speed":57.75},"incoming":[{"botId":"codex","x":1080.64,"y":453.98,"vx":319.48,"vy":165.93}],"command":{"move":-0.72,"turn":0.49232174542461565,"aimAngle":-2.600804939440983,"turretTurn":0,"fire":true}}
{"tick":360,"x":1101.06,"y":504.75,"hp":30,"speed":75.6,"nearWall":true,"nearest":{"botId":"codex","distance":185.33,"angle":-2.545,"speed":57.75},"incoming":[{"botId":"codex","x":1029.89,"y":443.46,"vx":306.62,"vy":188.63}],"command":{"move":-0.72,"turn":0.13419029605897295,"aimAngle":-2.54830661253825,"turretTurn":0,"fire":true}}
{"tick":375,"x":1097.8,"y":523.37,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":184.63,"angle":-2.49,"speed":105},"incoming":[{"botId":"codex","x":1106.55,"y":490.62,"vx":306.62,"vy":188.63},{"botId":"codex","x":983.28,"y":433.72,"vx":288.75,"vy":214.99}],"command":{"move":-0.72,"turn":0.07479960278695187,"aimAngle":-2.490455067042721,"turretTurn":0,"fire":true}}
{"tick":390,"x":1093.2,"y":541.69,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":186.12,"angle":-2.424,"speed":75.6},"incoming":[{"botId":"codex","x":1055.47,"y":487.47,"vx":288.75,"vy":214.99}],"command":{"move":-0.72,"turn":0.058867405518642536,"aimAngle":-2.434521446852526,"turretTurn":0,"fire":true}}
{"tick":405,"x":1087.47,"y":559.7,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.16,"angle":-2.368,"speed":105},"incoming":[{"botId":"codex","x":1110.81,"y":539.42,"vx":-288.75,"vy":214.99},{"botId":"codex","x":1006.62,"y":473.32,"vx":265.9,"vy":242.68}],"command":{"move":-0.72,"turn":0.06847660269669016,"aimAngle":-2.3686709958520336,"turretTurn":0,"fire":true}}
{"tick":420,"x":1080.67,"y":577.33,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":184.19,"angle":-2.312,"speed":105},"incoming":[{"botId":"codex","x":1073.1,"y":533.99,"vx":265.9,"vy":242.68}],"command":{"move":-0.72,"turn":0.06103592500020106,"aimAngle":-2.3125829169139522,"turretTurn":0,"fire":true}}
{"tick":435,"x":1072.83,"y":594.53,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.63,"angle":-2.246,"speed":105},"incoming":[{"botId":"codex","x":1101.9,"y":592.64,"vx":-265.9,"vy":242.68},{"botId":"codex","x":1023.77,"y":517.16,"vx":240.35,"vy":268.01}],"command":{"move":-0.72,"turn":0.07168725975980406,"aimAngle":-2.2467387237630754,"turretTurn":0,"fire":true}}
{"tick":438,"x":1071.13,"y":597.9,"hp":0,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":185.44,"angle":-2.235,"speed":105},"incoming":[{"botId":"codex","x":1090.82,"y":602.75,"vx":-265.9,"vy":242.68},{"botId":"codex","x":1031.78,"y":526.09,"vx":240.35,"vy":268.01}],"command":{"move":-0.72,"turn":0.06973692574513424,"aimAngle":-2.235525806716056,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 433 帧，被 doubao 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":285,"x":858,"y":145.26,"hp":30,"speed":35.2,"nearWall":true,"nearest":{"botId":"doubao","distance":94.95,"angle":0.651,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.06635828268862147,"aimAngle":0.6508069665757398,"turretTurn":0,"fire":true}}
{"tick":300,"x":858,"y":154.55,"hp":30,"speed":38.86,"nearWall":true,"nearest":{"botId":"doubao","distance":93.05,"angle":0.588,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":-0.054644912599017555,"aimAngle":0.601494065833046,"turretTurn":0,"fire":true}}
{"tick":315,"x":858,"y":164.52,"hp":30,"speed":29.65,"nearWall":true,"nearest":{"botId":"doubao","distance":94.05,"angle":0.526,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":1,"aimAngle":0.5290931222920378,"turretTurn":0,"fire":true}}
{"tick":330,"x":858,"y":162.12,"hp":30,"speed":41.86,"nearWall":true,"nearest":{"botId":"doubao","distance":96.12,"angle":0.549,"speed":75.6},"incoming":[{"botId":"doubao","x":877.27,"y":176.84,"vx":-313.13,"vy":-177.62}],"command":{"move":-0.72,"turn":1,"aimAngle":0.5465308675600457,"turretTurn":0,"fire":true}}
{"tick":345,"x":858,"y":145.3,"hp":16,"speed":75.59,"nearWall":true,"nearest":{"botId":"doubao","distance":95.96,"angle":0.736,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.631172014549662,"aimAngle":0.7184307750126022,"turretTurn":0,"fire":true}}
{"tick":360,"x":862.13,"y":126.98,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.57,"angle":0.968,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.3099865570617462,"aimAngle":0.9473692804578957,"turretTurn":0,"fire":true}}
{"tick":375,"x":871.58,"y":110.67,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.73,"angle":1.194,"speed":105},"incoming":[{"botId":"doubao","x":890.61,"y":163.09,"vx":-154.16,"vy":-325.32}],"command":{"move":-0.72,"turn":0.25191669080178897,"aimAngle":1.1738030146211693,"turretTurn":0,"fire":true}}
{"tick":390,"x":884.66,"y":97.08,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.7,"angle":1.423,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.24273829298628935,"aimAngle":1.402165064342598,"turretTurn":0,"fire":true}}
{"tick":405,"x":900.49,"y":86.83,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.64,"angle":1.652,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.24142597775192018,"aimAngle":1.6310017065753568,"turretTurn":0,"fire":true}}
{"tick":420,"x":918.24,"y":80.46,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.58,"angle":1.881,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.24135351209121567,"aimAngle":1.860043215408989,"turretTurn":0,"fire":true}}
{"tick":433,"x":934.45,"y":78.32,"hp":0,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":96.27,"angle":2.069,"speed":75.6},"incoming":[{"botId":"doubao","x":916.86,"y":85.42,"vx":111.42,"vy":-342.33}],"command":{"move":-0.72,"turn":0.25057368609315805,"aimAngle":2.064049157216286,"turretTurn":0,"fire":true}}

## 对手外显行为
- antigravity 第 1 名，14 分，2 胜，4 杀，命中 62.96%，均速 76.34 px/s，开火时距最近对手平均 226.98 px，拾取 0 次
- codex 第 2 名，12 分，1 胜，4 杀，命中 50.85%，均速 88.6 px/s，开火时距最近对手平均 223.51 px，拾取 2 次
- doubao 第 3 名，10 分，1 胜，2 杀，命中 51.85%，均速 84.84 px/s，开火时距最近对手平均 233.81 px，拾取 1 次

## 私有 notes.md
观察绕圈牵制能否在缩圈前保持射界。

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
  const side = Math.floor(tick / 155) % 2 ? -1 : 1
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  const aimAngle = Math.atan2(enemy.y + dt * enemy.vy - t.y, enemy.x + dt * enemy.vx - t.x)
  let heading = bearing(enemy) + side * 1.17
  let move = range > 220 ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13

  if (zone.active && dist(zone) > zone.radius - 45) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '绕圈牵制，第 1 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。