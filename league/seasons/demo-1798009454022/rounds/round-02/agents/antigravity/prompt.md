# 第 2 轮 · Antigravity 战术复盘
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
{"botId":"antigravity","rank":2,"wins":2,"points":14,"kills":2,"deaths":2,"avgSurvivalSec":21.93,"shotsFired":47,"shotsHit":22,"hitRate":0.4681,"damageDealt":270,"damageTaken":370,"bricksBroken":4,"pickups":{"heal":1,"rapid":0,"shield":0},"stuckRatio":0.0002,"blockedShotRatio":0,"mudRatio":0.0146,"zoneDamageTaken":86,"avgSpeed":98.55,"avgEngagementDistance":240.6,"avgMs":0.01143,"maxMs":0.3673,"timeouts":0,"errors":[],"say":["远距游击，第 2 版！"]}

## 成绩曲线
第 1 轮 第 1 名 / 14 分 / 2 胜 / 4 杀 / 命中 62.96% / 存活 11.16 秒
第 2 轮 第 2 名 / 14 分 / 2 胜 / 2 杀 / 命中 46.81% / 存活 21.93 秒
相对上轮：名次↓1 积分→ 击杀↓2 命中率↓16.15 个百分点 生存↑10.77 秒

## 诊断
- 卡墙 0.02%（有移动指令但位移不足），泥地 1.46%。检查转向与倒车脱困。
- 空射风险：47 发命中 22 发，炮口前 120px 钢墙阻挡 0%。检查射线与提前量。
- 毒圈伤害 86，总受伤 370。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 531 帧，被 doubao 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":390,"x":54.21,"y":577.28,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":87.91,"angle":-1.106,"speed":75.6},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":-1.1266013162380466,"turretTurn":0,"fire":true}}
{"tick":405,"x":51.7,"y":552.12,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":84.5,"angle":-1.025,"speed":75.6},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":-1.0330067043861346,"turretTurn":0,"fire":true}}
{"tick":420,"x":54.55,"y":547.77,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":94.08,"angle":-1.095,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-1,"aimAngle":-1.0759221227986213,"turretTurn":0,"fire":true}}
{"tick":435,"x":57.88,"y":543.85,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":85.17,"angle":-1.069,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-1,"aimAngle":-1.0751143765335998,"turretTurn":0,"fire":true}}
{"tick":450,"x":57.94,"y":544.73,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":91.69,"angle":-1.116,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":-1.1369979371599863,"turretTurn":0,"fire":true}}
{"tick":465,"x":58.5,"y":545.69,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":95.86,"angle":-1.142,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":-1,"aimAngle":-1.1535403050190072,"turretTurn":0,"fire":true}}
{"tick":480,"x":67.11,"y":534.8,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":71.89,"angle":-1.228,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.5028034097997787,"aimAngle":-1.2672841267430375,"turretTurn":0,"fire":true}}
{"tick":495,"x":61.03,"y":537.99,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":94.53,"angle":-1.082,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.08325828984487851,"aimAngle":-1.0655146086376341,"turretTurn":0,"fire":true}}
{"tick":510,"x":60.19,"y":538.1,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"doubao","distance":95.81,"angle":-1.072,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.18245988492806983,"aimAngle":-1.1006842551747638,"turretTurn":0,"fire":true}}
{"tick":525,"x":68.23,"y":536.72,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":86.69,"angle":-1.175,"speed":105},"incoming":[{"botId":"codex","x":228.04,"y":455.91,"vx":-359.74,"vy":-13.73},{"botId":"doubao","x":85.85,"y":489.58,"vx":-177.57,"vy":313.16}],"command":{"move":1,"turn":1,"aimAngle":-1.1646662323755614,"turretTurn":0,"fire":true}}
{"tick":531,"x":78.62,"y":538.06,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":643.29,"angle":-0.192,"speed":105},"incoming":[{"botId":"codex","x":192.06,"y":454.54,"vx":-359.74,"vy":-13.73},{"botId":"doubao","x":68.1,"y":520.9,"vx":-177.57,"vy":313.16}],"command":{"move":1,"turn":0.5446147669610151,"aimAngle":-0.1772007427011305,"turretTurn":0,"fire":false}}

第 4 局（四象限据点）第 1018 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":870,"x":290.57,"y":296.19,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":382.84,"angle":0.222,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.013472270774298287,"aimAngle":0.24530193123853028,"turretTurn":0,"fire":true}}
{"tick":885,"x":300.86,"y":320.33,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":377.55,"angle":0.165,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.05701270106853553,"aimAngle":0.16738409175489313,"turretTurn":0,"fire":true}}
{"tick":900,"x":312.21,"y":344,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":379.98,"angle":0.128,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.038529252201743254,"aimAngle":0.10941461506138458,"turretTurn":0,"fire":true}}
{"tick":915,"x":324.75,"y":367.06,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":341.14,"angle":0.048,"speed":105},"incoming":[{"botId":"codex","x":427.23,"y":342.03,"vx":-354.86,"vy":-60.62}],"command":{"move":1,"turn":-0.07307954989906815,"aimAngle":0.054159210759529064,"turretTurn":0,"fire":true}}
{"tick":930,"x":338.8,"y":389.23,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":301.44,"angle":-0.027,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.08458434651668392,"aimAngle":-0.033251848061603764,"turretTurn":0,"fire":true}}
{"tick":945,"x":328.52,"y":387.79,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":288.88,"angle":-0.065,"speed":105},"incoming":[{"botId":"codex","x":522.93,"y":386.71,"vx":-359.65,"vy":15.8}],"command":{"move":-0.72,"turn":-1,"aimAngle":-0.08221839474345835,"turretTurn":0,"fire":true}}
{"tick":960,"x":312.09,"y":395.94,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":289.69,"angle":-0.155,"speed":105},"incoming":[{"botId":"codex","x":433.02,"y":390.66,"vx":-359.65,"vy":15.8}],"command":{"move":-0.72,"turn":-0.5473187475601404,"aimAngle":-0.1797426707488165,"turretTurn":0,"fire":true}}
{"tick":975,"x":319.45,"y":387.64,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":269.09,"angle":-0.212,"speed":105},"incoming":[{"botId":"codex","x":343.11,"y":394.61,"vx":-359.65,"vy":15.8}],"command":{"move":1,"turn":-1,"aimAngle":-0.24012294950087737,"turretTurn":0,"fire":true}}
{"tick":990,"x":313.31,"y":402.29,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":260.72,"angle":-0.331,"speed":105},"incoming":[{"botId":"codex","x":490.49,"y":348.84,"vx":-348.91,"vy":88.66}],"command":{"move":-0.72,"turn":-0.11515892403958827,"aimAngle":-0.3474459053407089,"turretTurn":0,"fire":true}}
{"tick":1005,"x":307.61,"y":420.3,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"codex","distance":273.79,"angle":-0.353,"speed":105},"incoming":[{"botId":"codex","x":403.26,"y":371,"vx":-348.91,"vy":88.66}],"command":{"move":-0.72,"turn":-0.023392661436306115,"aimAngle":-0.32150514852163375,"turretTurn":0,"fire":true}}
{"tick":1018,"x":318.38,"y":404.27,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":254.7,"angle":-0.224,"speed":105},"incoming":[{"botId":"codex","x":330.57,"y":389.47,"vx":-348.91,"vy":88.66}],"command":{"move":1,"turn":1,"aimAngle":-0.20046458179498852,"turretTurn":0,"fire":true}}

## 对手外显行为
- codex 第 1 名，14 分，2 胜，4 杀，命中 56.52%，均速 102.35 px/s，开火时距最近对手平均 281.71 px，拾取 2 次
- doubao 第 3 名，7 分，0 胜，2 杀，命中 47.83%，均速 102.19 px/s，开火时距最近对手平均 266.57 px，拾取 1 次
- workbuddy 第 4 名，2 分，0 胜，1 杀，命中 48.57%，均速 95.66 px/s，开火时距最近对手平均 228.44 px，拾取 0 次

## 私有 notes.md
远距游击，第 1 轮基线为命中 62.96%、卡墙 2.84%、均存 11.16 秒。下一轮检验 36px 探针、12% 飞行时间预判和 100px 躲弹范围。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.12,"probe":36,"dodge":100,"heal":0.68,"checkSteel":true}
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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '远距游击，第 2 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。