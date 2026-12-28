# 第 1 轮 · 豆包 战术复盘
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

## 自身指标（本轮第 3 名）
{"botId":"doubao","rank":3,"wins":1,"points":10,"kills":2,"deaths":3,"avgSurvivalSec":11.05,"shotsFired":54,"shotsHit":28,"hitRate":0.5185,"damageDealt":368,"damageTaken":398,"bricksBroken":4,"pickups":{"heal":0,"rapid":0,"shield":1},"stuckRatio":0.0618,"blockedShotRatio":0.1111,"mudRatio":0.0358,"zoneDamageTaken":0,"avgSpeed":84.84,"avgEngagementDistance":233.81,"avgMs":0.00555,"maxMs":0.3213,"timeouts":0,"errors":[],"say":["贴身突击，第 1 版！"]}

## 成绩曲线
第 1 轮 第 3 名 / 10 分 / 1 胜 / 2 杀 / 命中 51.85% / 存活 11.05 秒
相对上轮：首次实战

## 诊断
- 卡墙 6.18%（有移动指令但位移不足），泥地 3.58%。检查转向与倒车脱困。
- 空射风险：54 发命中 28 发，炮口前 120px 钢墙阻挡 11.11%。检查射线与提前量。
- 毒圈伤害 0，总受伤 398。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 531 帧，被 antigravity 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":390,"x":105.34,"y":604.03,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.66,"angle":1.783,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.0032272046652067616,"aimAngle":1.7898402883287694,"turretTurn":0,"fire":true}}
{"tick":405,"x":105.2,"y":603.2,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":93.21,"angle":1.776,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.024890141687184442,"aimAngle":1.7660097408006044,"turretTurn":0,"fire":true}}
{"tick":420,"x":105.07,"y":602.37,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":91.73,"angle":1.771,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.016403932581410242,"aimAngle":1.7596096744721967,"turretTurn":0,"fire":true}}
{"tick":435,"x":104.33,"y":598.59,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":93.04,"angle":1.755,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.025725853849509116,"aimAngle":1.7431258177735303,"turretTurn":0,"fire":true}}
{"tick":450,"x":103.53,"y":594.82,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":97.17,"angle":1.73,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.012041697944644091,"aimAngle":1.740190433505527,"turretTurn":0,"fire":true}}
{"tick":465,"x":103.35,"y":594,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":92.89,"angle":1.741,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.022550261452708064,"aimAngle":1.7271306504117587,"turretTurn":0,"fire":true}}
{"tick":480,"x":103.93,"y":590.28,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.69,"angle":1.73,"speed":105},"incoming":[{"botId":"antigravity","x":99.29,"y":615.28,"vx":58.94,"vy":-355.14}],"command":{"move":-0.72,"turn":0.28711057537341855,"aimAngle":1.7364342305945115,"turretTurn":0,"fire":true}}
{"tick":495,"x":104.36,"y":589.56,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":96.06,"angle":1.74,"speed":75.6},"incoming":[],"command":{"move":1,"turn":0.06193004822188186,"aimAngle":1.7363949266754062,"turretTurn":0,"fire":true}}
{"tick":510,"x":104.78,"y":588.84,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":95.32,"angle":1.727,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.016019128421003614,"aimAngle":1.7112039311725655,"turretTurn":0,"fire":true}}
{"tick":525,"x":105.2,"y":588.11,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.66,"angle":1.713,"speed":75.6},"incoming":[{"botId":"antigravity","x":98.76,"y":640.92,"vx":55.12,"vy":-355.76}],"command":{"move":-0.72,"turn":-0.0343660430747164,"aimAngle":1.6969677710992277,"turretTurn":0,"fire":true}}
{"tick":531,"x":104.45,"y":589.37,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":92.37,"angle":1.694,"speed":105},"incoming":[{"botId":"antigravity","x":103.81,"y":608.3,"vx":55.12,"vy":-355.76}],"command":{"move":1,"turn":0.0033925201590144995,"aimAngle":1.7162598439466945,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 994 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":855,"x":458,"y":114.19,"hp":2,"speed":29.58,"nearWall":true,"nearest":{"botId":"codex","distance":186.06,"angle":3.007,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.04485375163270794,"aimAngle":3.0136281642580065,"turretTurn":0,"fire":true}}
{"tick":870,"x":458,"y":107.34,"hp":2,"speed":25.57,"nearWall":true,"nearest":{"botId":"codex","distance":186.05,"angle":2.968,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.044325916320213356,"aimAngle":2.9742755799451674,"turretTurn":0,"fire":true}}
{"tick":885,"x":458,"y":101.46,"hp":2,"speed":21.84,"nearWall":true,"nearest":{"botId":"codex","distance":186.05,"angle":2.934,"speed":75.6},"incoming":[{"botId":"codex","x":374.63,"y":122.03,"vx":354.8,"vy":-60.97}],"command":{"move":1,"turn":-0.03954130994789959,"aimAngle":2.94041059114634,"turretTurn":0,"fire":true}}
{"tick":900,"x":458,"y":96.45,"hp":2,"speed":18.59,"nearWall":true,"nearest":{"botId":"codex","distance":185.97,"angle":2.906,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.03448092421614628,"aimAngle":2.9114832782580717,"turretTurn":0,"fire":true}}
{"tick":915,"x":458,"y":92.2,"hp":2,"speed":15.74,"nearWall":true,"nearest":{"botId":"codex","distance":185.67,"angle":2.883,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.024891925445247202,"aimAngle":2.888950632619602,"turretTurn":0,"fire":true}}
{"tick":930,"x":458,"y":88.59,"hp":2,"speed":13.39,"nearWall":true,"nearest":{"botId":"codex","distance":185.21,"angle":2.866,"speed":75.6},"incoming":[{"botId":"codex","x":346.06,"y":120.24,"vx":347.51,"vy":94.02}],"command":{"move":1,"turn":-0.015659814288951485,"aimAngle":2.871198250944159,"turretTurn":0,"fire":true}}
{"tick":945,"x":458,"y":95.73,"hp":2,"speed":50.21,"nearWall":true,"nearest":{"botId":"codex","distance":184.39,"angle":2.904,"speed":75.6},"incoming":[{"botId":"codex","x":432.94,"y":143.75,"vx":347.51,"vy":94.02}],"command":{"move":1,"turn":-0.25813567712819346,"aimAngle":2.8975477662493376,"turretTurn":0,"fire":true}}
{"tick":960,"x":458,"y":109.54,"hp":2,"speed":56.22,"nearWall":true,"nearest":{"botId":"codex","distance":185.14,"angle":2.986,"speed":75.6},"incoming":[],"command":{"move":1,"turn":0.02015677846655167,"aimAngle":2.97720893742824,"turretTurn":0,"fire":true}}
{"tick":975,"x":457.62,"y":123.66,"hp":2,"speed":68.87,"nearWall":true,"nearest":{"botId":"codex","distance":183.82,"angle":3.064,"speed":105},"incoming":[{"botId":"codex","x":315.84,"y":134.31,"vx":358.33,"vy":-34.62}],"command":{"move":1,"turn":0.080625471122685,"aimAngle":3.0636154388778274,"turretTurn":0,"fire":true}}
{"tick":990,"x":440.85,"y":139.33,"hp":2,"speed":105,"nearWall":true,"nearest":{"botId":"codex","distance":179.83,"angle":-3.083,"speed":75.6},"incoming":[{"botId":"codex","x":405.42,"y":125.66,"vx":358.33,"vy":-34.62}],"command":{"move":1,"turn":0.12793359499448184,"aimAngle":-3.091312527997988,"turretTurn":0,"fire":true}}
{"tick":994,"x":434.36,"y":141.97,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":177.71,"angle":-3.05,"speed":75.6},"incoming":[{"botId":"codex","x":426.32,"y":123.64,"vx":358.33,"vy":-34.62}],"command":{"move":1,"turn":0.12936805891574785,"aimAngle":-3.05792516247192,"turretTurn":0,"fire":true}}

## 对手外显行为
- antigravity 第 1 名，14 分，2 胜，4 杀，命中 62.96%，均速 76.34 px/s，开火时距最近对手平均 226.98 px，拾取 0 次
- codex 第 2 名，12 分，1 胜，4 杀，命中 50.85%，均速 88.6 px/s，开火时距最近对手平均 223.51 px，拾取 2 次
- workbuddy 第 4 名，4 分，0 胜，2 杀，命中 68.09%，均速 70.41 px/s，开火时距最近对手平均 210.6 px，拾取 0 次

## 私有 notes.md
观察贴身突击能否在缩圈前保持射界。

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
  let heading = bearing(enemy) + side * 0.39
  let move = range > 95 ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13

  if (zone.active && dist(zone) > zone.radius - 45) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '贴身突击，第 1 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。