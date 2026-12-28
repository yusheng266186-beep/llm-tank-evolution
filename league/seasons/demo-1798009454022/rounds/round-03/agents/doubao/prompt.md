# 第 3 轮 · 豆包 战术复盘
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
{"botId":"doubao","rank":4,"wins":0,"points":5,"kills":1,"deaths":4,"avgSurvivalSec":26.32,"shotsFired":60,"shotsHit":20,"hitRate":0.3333,"damageDealt":268,"damageTaken":440,"bricksBroken":4,"pickups":{"heal":1,"rapid":1,"shield":1},"stuckRatio":0.0019,"blockedShotRatio":0.0333,"mudRatio":0.0184,"zoneDamageTaken":100,"avgSpeed":103.1,"avgEngagementDistance":289.91,"avgMs":0.01208,"maxMs":0.9218,"timeouts":0,"errors":[],"say":["贴身突击，第 3 版！"]}

## 成绩曲线
第 1 轮 第 3 名 / 10 分 / 1 胜 / 2 杀 / 命中 51.85% / 存活 11.05 秒
第 2 轮 第 3 名 / 7 分 / 0 胜 / 2 杀 / 命中 47.83% / 存活 20.59 秒
第 3 轮 第 4 名 / 5 分 / 0 胜 / 1 杀 / 命中 33.33% / 存活 26.32 秒
相对上轮：名次↓1 积分↓2 击杀↓1 命中率↓14.5 个百分点 生存↑5.73 秒

## 诊断
- 卡墙 0.19%（有移动指令但位移不足），泥地 1.84%。检查转向与倒车脱困。
- 空射风险：60 发命中 20 发，炮口前 120px 钢墙阻挡 3.33%。检查射线与提前量。
- 毒圈伤害 100，总受伤 440。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 529 帧，被 antigravity 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":390,"x":108.17,"y":451.64,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":96.51,"angle":2.246,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.32016886782740467,"aimAngle":2.217030233815382,"turretTurn":0,"fire":true}}
{"tick":405,"x":104.22,"y":462.1,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":96.55,"angle":2.115,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.16469926565364867,"aimAngle":2.0901249802145374,"turretTurn":0,"fire":true}}
{"tick":420,"x":101.71,"y":476.07,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.85,"angle":2.006,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.12950778938863997,"aimAngle":1.9725942899775128,"turretTurn":0,"fire":true}}
{"tick":435,"x":102.8,"y":484.06,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":76.53,"angle":2.25,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.7670605381270111,"aimAngle":2.2982373777628773,"turretTurn":0,"fire":true}}
{"tick":450,"x":104.42,"y":465.28,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":90.6,"angle":2.142,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.05488200702749506,"aimAngle":2.1326985011823254,"turretTurn":0,"fire":true}}
{"tick":465,"x":105.58,"y":458.52,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.7,"angle":2.118,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.008321385387087243,"aimAngle":2.162551984540019,"turretTurn":0,"fire":true}}
{"tick":480,"x":103.11,"y":466.29,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":73.5,"angle":2.198,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":1,"aimAngle":2.255450258207675,"turretTurn":0,"fire":true}}
{"tick":495,"x":109.25,"y":455.09,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":92.82,"angle":2.153,"speed":105},"incoming":[],"command":{"move":1,"turn":0.30265438917933746,"aimAngle":2.1826206700255812,"turretTurn":0,"fire":true}}
{"tick":510,"x":112.26,"y":452.7,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.75,"angle":2.152,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.05621276739871965,"aimAngle":2.192143419039232,"turretTurn":0,"fire":true}}
{"tick":525,"x":108.41,"y":456.16,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":85.9,"angle":2.098,"speed":105},"incoming":[{"botId":"antigravity","x":81.19,"y":496.61,"vx":184.74,"vy":-308.98}],"command":{"move":1,"turn":-1,"aimAngle":2.06483957911835,"turretTurn":0,"fire":true}}
{"tick":529,"x":104.37,"y":461.85,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":73.26,"angle":2.036,"speed":105},"incoming":[{"botId":"antigravity","x":91.97,"y":478.58,"vx":184.74,"vy":-308.98}],"command":{"move":1,"turn":-1,"aimAngle":2.01140282829585,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 1099 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":960,"x":500.91,"y":210.64,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":211.34,"angle":2.474,"speed":105},"incoming":[{"botId":"antigravity","x":316.63,"y":257.72,"vx":194.14,"vy":303.17}],"command":{"move":1,"turn":-1,"aimAngle":2.470496965934138,"turretTurn":0,"fire":true}}
{"tick":975,"x":493.14,"y":207.01,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":232.09,"angle":2.403,"speed":105},"incoming":[{"botId":"codex","x":400.52,"y":280.22,"vx":262.62,"vy":-246.23}],"command":{"move":-1,"turn":1,"aimAngle":2.3625302672425215,"turretTurn":0,"fire":true}}
{"tick":990,"x":509.27,"y":226.47,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":256.62,"angle":2.484,"speed":105},"incoming":[{"botId":"codex","x":466.18,"y":218.66,"vx":262.62,"vy":-246.23}],"command":{"move":-1,"turn":1,"aimAngle":2.484606187181348,"turretTurn":0,"fire":true}}
{"tick":1005,"x":500.61,"y":213.4,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":283.54,"angle":2.449,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":2.466188940187253,"turretTurn":0,"fire":true}}
{"tick":1020,"x":493.09,"y":209.29,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":299.86,"angle":2.476,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.5248474484986874,"turretTurn":0,"fire":true}}
{"tick":1035,"x":507.95,"y":229.73,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":302.01,"angle":2.644,"speed":105},"incoming":[{"botId":"codex","x":379.58,"y":288.96,"vx":257.02,"vy":-252.07}],"command":{"move":-1,"turn":1,"aimAngle":2.7022600925113975,"turretTurn":0,"fire":true}}
{"tick":1050,"x":500.14,"y":216.14,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":286.68,"angle":2.662,"speed":105},"incoming":[{"botId":"codex","x":441.69,"y":253.25,"vx":257.02,"vy":252.07}],"command":{"move":1,"turn":-1,"aimAngle":2.7091329934924153,"turretTurn":0,"fire":true}}
{"tick":1065,"x":489.75,"y":210.09,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":255.57,"angle":2.655,"speed":105},"incoming":[{"botId":"antigravity","x":438.74,"y":376.89,"vx":187,"vy":-307.62}],"command":{"move":-1,"turn":1,"aimAngle":2.6799788754555345,"turretTurn":0,"fire":false}}
{"tick":1080,"x":505.88,"y":229.56,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":245.9,"angle":2.83,"speed":105},"incoming":[{"botId":"workbuddy","x":617.37,"y":265.62,"vx":-329.03,"vy":-146.07}],"command":{"move":-1,"turn":1,"aimAngle":2.8828289322811718,"turretTurn":0,"fire":true}}
{"tick":1095,"x":499.6,"y":218.96,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":249.03,"angle":2.881,"speed":105},"incoming":[{"botId":"workbuddy","x":535.11,"y":229.1,"vx":-329.03,"vy":-146.07}],"command":{"move":1,"turn":-1,"aimAngle":2.9348942001144134,"turretTurn":0,"fire":false}}
{"tick":1099,"x":494.35,"y":214.35,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":250.37,"angle":2.876,"speed":105},"incoming":[{"botId":"workbuddy","x":513.18,"y":219.36,"vx":-329.03,"vy":-146.07}],"command":{"move":1,"turn":-1,"aimAngle":2.9178647837386436,"turretTurn":0,"fire":false}}

## 对手外显行为
- workbuddy 第 1 名，19 分，3 胜，6 杀，命中 24.29%，均速 96.96 px/s，开火时距最近对手平均 302.89 px，拾取 3 次
- codex 第 2 名，8 分，1 胜，1 杀，命中 22.69%，均速 100.38 px/s，开火时距最近对手平均 401.92 px，拾取 3 次
- antigravity 第 3 名，6 分，0 胜，2 杀，命中 21.88%，均速 94.04 px/s，开火时距最近对手平均 273.83 px，拾取 1 次

## 私有 notes.md
贴身突击，第 2 轮基线为命中 47.83%、卡墙 0%、均存 20.59 秒。下一轮检验 50px 探针、24% 飞行时间预判和 200px 躲弹范围。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.24,"probe":50,"dodge":200,"heal":0.68,"checkSteel":true}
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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '贴身突击，第 3 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。