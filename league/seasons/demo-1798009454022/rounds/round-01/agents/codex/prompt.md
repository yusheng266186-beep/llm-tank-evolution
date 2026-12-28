# 第 1 轮 · Codex 战术复盘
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
{"botId":"codex","rank":2,"wins":1,"points":12,"kills":4,"deaths":3,"avgSurvivalSec":11.16,"shotsFired":59,"shotsHit":30,"hitRate":0.5085,"damageDealt":372,"damageTaken":398,"bricksBroken":3,"pickups":{"heal":0,"rapid":1,"shield":1},"stuckRatio":0.0093,"blockedShotRatio":0.0678,"mudRatio":0.0847,"zoneDamageTaken":0,"avgSpeed":88.6,"avgEngagementDistance":223.51,"avgMs":0.00498,"maxMs":0.2876,"timeouts":0,"errors":[],"say":["侧翼压制，第 1 版！"]}

## 成绩曲线
第 1 轮 第 2 名 / 12 分 / 1 胜 / 4 杀 / 命中 50.85% / 存活 11.16 秒
相对上轮：首次实战

## 诊断
- 卡墙 0.93%（有移动指令但位移不足），泥地 8.47%。检查转向与倒车脱困。
- 空射风险：59 发命中 30 发，炮口前 120px 钢墙阻挡 6.78%。检查射线与提前量。
- 毒圈伤害 0，总受伤 398。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 2 局（砖墙迷宫）第 546 帧，被 antigravity 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":405,"x":1038.13,"y":298.31,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":186,"angle":-1.301,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.009620828419532346,"aimAngle":-1.3046847423202403,"turretTurn":0,"fire":true}}
{"tick":420,"x":1039.89,"y":297.04,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":182.08,"angle":-1.311,"speed":105},"incoming":[],"command":{"move":1,"turn":0.0010656484823609036,"aimAngle":-1.3058821689672677,"turretTurn":0,"fire":true}}
{"tick":435,"x":1036.77,"y":299.3,"hp":30,"speed":105,"nearWall":true,"nearest":{"botId":"antigravity","distance":182.83,"angle":-1.299,"speed":105},"incoming":[{"botId":"antigravity","x":1060.3,"y":219.08,"vx":-93.65,"vy":347.61}],"command":{"move":1,"turn":0.013023575627545468,"aimAngle":-1.2946267225450856,"turretTurn":0,"fire":true}}
{"tick":450,"x":1033.64,"y":301.54,"hp":16,"speed":75.6,"nearWall":true,"nearest":{"botId":"antigravity","distance":183.58,"angle":-1.286,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.005528934783872873,"aimAngle":-1.2924685398295195,"turretTurn":0,"fire":true}}
{"tick":465,"x":1028,"y":302,"hp":16,"speed":64.76,"nearWall":true,"nearest":{"botId":"antigravity","distance":183.43,"angle":-1.256,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.021405320307121212,"aimAngle":-1.2643729740950054,"turretTurn":0,"fire":true}}
{"tick":480,"x":1022.17,"y":302,"hp":16,"speed":28.84,"nearWall":true,"nearest":{"botId":"antigravity","distance":183.26,"angle":-1.229,"speed":105},"incoming":[{"botId":"antigravity","x":1061.68,"y":194.96,"vx":-116.93,"vy":340.48}],"command":{"move":-0.72,"turn":-0.7418386296677923,"aimAngle":-1.2237699355012244,"turretTurn":0,"fire":true}}
{"tick":495,"x":1025.2,"y":302,"hp":16,"speed":20.42,"nearWall":true,"nearest":{"botId":"antigravity","distance":180.74,"angle":-1.253,"speed":105},"incoming":[{"botId":"antigravity","x":1032.45,"y":280.08,"vx":-116.93,"vy":340.48}],"command":{"move":-0.72,"turn":-0.15203696788049806,"aimAngle":-1.2440999062877163,"turretTurn":0,"fire":true}}
{"tick":510,"x":1031.27,"y":302,"hp":2,"speed":26.75,"nearWall":true,"nearest":{"botId":"antigravity","distance":179.42,"angle":-1.281,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.06108359144995636,"aimAngle":-1.2845633724289107,"turretTurn":0,"fire":true}}
{"tick":525,"x":1038.43,"y":302,"hp":2,"speed":30.25,"nearWall":true,"nearest":{"botId":"antigravity","distance":176.22,"angle":-1.33,"speed":75.6},"incoming":[{"botId":"antigravity","x":1069.36,"y":170.81,"vx":-91.24,"vy":348.25}],"command":{"move":-0.72,"turn":-0.05826535063358629,"aimAngle":-1.3329776513598781,"turretTurn":0,"fire":true}}
{"tick":540,"x":1049.13,"y":304.49,"hp":2,"speed":63.65,"nearWall":true,"nearest":{"botId":"antigravity","distance":175.26,"angle":-1.403,"speed":75.6},"incoming":[{"botId":"antigravity","x":1046.55,"y":257.88,"vx":-91.24,"vy":348.25}],"command":{"move":-0.72,"turn":-0.08426408451230127,"aimAngle":-1.402968010119781,"turretTurn":0,"fire":true}}
{"tick":546,"x":1050.86,"y":304.4,"hp":0,"speed":105,"nearWall":true,"nearest":{"botId":"doubao","distance":935.27,"angle":-3.01,"speed":97.32},"incoming":[{"botId":"antigravity","x":1038.18,"y":289.8,"vx":-91.24,"vy":348.25}],"command":{"move":1,"turn":-1,"aimAngle":-3.009197325941555,"turretTurn":0,"fire":false}}

第 3 局（空旷狙击场）第 445 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":300,"x":944.59,"y":379.7,"hp":30,"speed":41.58,"nearWall":false,"nearest":{"botId":"workbuddy","distance":184.37,"angle":0.548,"speed":41.55},"incoming":[],"command":{"move":-0.72,"turn":-0.06690204061506208,"aimAngle":0.5530618738477034,"turretTurn":0,"fire":true}}
{"tick":315,"x":939.18,"y":380.31,"hp":30,"speed":57.75,"nearWall":false,"nearest":{"botId":"workbuddy","distance":183.92,"angle":0.484,"speed":23.13},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":0.4840284568645509,"turretTurn":0,"fire":true}}
{"tick":330,"x":939.55,"y":381.82,"hp":30,"speed":57.75,"nearWall":false,"nearest":{"botId":"workbuddy","distance":184.56,"angle":0.494,"speed":45.09},"incoming":[{"botId":"workbuddy","x":1038.99,"y":432.62,"vx":-319.48,"vy":-165.93}],"command":{"move":1,"turn":0.4286829916284182,"aimAngle":0.4931108021536612,"turretTurn":0,"fire":true}}
{"tick":345,"x":943.77,"y":390.29,"hp":16,"speed":57.75,"nearWall":false,"nearest":{"botId":"workbuddy","distance":184.88,"angle":0.544,"speed":75.07},"incoming":[],"command":{"move":1,"turn":0.11801966969022097,"aimAngle":0.5407877141488105,"turretTurn":0,"fire":true}}
{"tick":360,"x":947.71,"y":400.69,"hp":16,"speed":57.75,"nearWall":false,"nearest":{"botId":"workbuddy","distance":185.33,"angle":0.596,"speed":75.6},"incoming":[],"command":{"move":1,"turn":0.06640601680905822,"aimAngle":0.5932860410515433,"turretTurn":0,"fire":true}}
{"tick":375,"x":951,"y":411.39,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":184.63,"angle":0.652,"speed":75.6},"incoming":[{"botId":"workbuddy","x":1065.69,"y":495.18,"vx":-288.75,"vy":-214.99}],"command":{"move":1,"turn":0.0625242006150152,"aimAngle":0.6511375865470723,"turretTurn":0,"fire":true}}
{"tick":390,"x":952.95,"y":419.35,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":186.12,"angle":0.717,"speed":75.6},"incoming":[{"botId":"workbuddy","x":993.5,"y":441.43,"vx":-288.75,"vy":-214.99}],"command":{"move":-0.72,"turn":0.056644390091610375,"aimAngle":0.7070712067372672,"turretTurn":0,"fire":true}}
{"tick":405,"x":954.99,"y":430.36,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":185.16,"angle":0.773,"speed":75.6},"incoming":[],"command":{"move":1,"turn":0.06807402545159459,"aimAngle":0.7729216577377594,"turretTurn":0,"fire":true}}
{"tick":420,"x":956.3,"y":441.48,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":184.19,"angle":0.829,"speed":75.6},"incoming":[],"command":{"move":1,"turn":0.060963020225768515,"aimAngle":0.829009736675841,"turretTurn":0,"fire":true}}
{"tick":435,"x":956.76,"y":449.65,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":185.63,"angle":0.895,"speed":75.6},"incoming":[{"botId":"workbuddy","x":1012.26,"y":504.46,"vx":-240.35,"vy":-268.01}],"command":{"move":1,"turn":0.07167405706094414,"aimAngle":0.8948539298267177,"turretTurn":0,"fire":true}}
{"tick":445,"x":954.03,"y":463.72,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":860.52,"angle":2.988,"speed":75.6},"incoming":[{"botId":"workbuddy","x":974.2,"y":462.02,"vx":-240.35,"vy":-268.01}],"command":{"move":1,"turn":1,"aimAngle":2.985158855036931,"turretTurn":0,"fire":false}}

## 对手外显行为
- antigravity 第 1 名，14 分，2 胜，4 杀，命中 62.96%，均速 76.34 px/s，开火时距最近对手平均 226.98 px，拾取 0 次
- doubao 第 3 名，10 分，1 胜，2 杀，命中 51.85%，均速 84.84 px/s，开火时距最近对手平均 233.81 px，拾取 1 次
- workbuddy 第 4 名，4 分，0 胜，2 杀，命中 68.09%，均速 70.41 px/s，开火时距最近对手平均 210.6 px，拾取 0 次

## 私有 notes.md
观察侧翼压制能否在缩圈前保持射界。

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
  let heading = bearing(enemy) + side * 0.68
  let move = range > 185 ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13

  if (zone.active && dist(zone) > zone.radius - 45) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '侧翼压制，第 1 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。