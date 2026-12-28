# 第 2 轮 · Codex 战术复盘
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
{"botId":"codex","rank":1,"wins":2,"points":14,"kills":4,"deaths":2,"avgSurvivalSec":21.03,"shotsFired":46,"shotsHit":26,"hitRate":0.5652,"damageDealt":316,"damageTaken":312,"bricksBroken":2,"pickups":{"heal":1,"rapid":1,"shield":0},"stuckRatio":0.0006,"blockedShotRatio":0,"mudRatio":0.0085,"zoneDamageTaken":100,"avgSpeed":102.35,"avgEngagementDistance":281.71,"avgMs":0.0105,"maxMs":0.3249,"timeouts":0,"errors":[],"say":["侧翼压制，第 2 版！"]}

## 成绩曲线
第 1 轮 第 2 名 / 12 分 / 1 胜 / 4 杀 / 命中 50.85% / 存活 11.16 秒
第 2 轮 第 1 名 / 14 分 / 2 胜 / 4 杀 / 命中 56.52% / 存活 21.03 秒
相对上轮：名次↑1 积分↑2 击杀→ 命中率↑5.67 个百分点 生存↑9.87 秒

## 诊断
- 卡墙 0.06%（有移动指令但位移不足），泥地 0.85%。检查转向与倒车脱困。
- 空射风险：46 发命中 26 发，炮口前 120px 钢墙阻挡 0%。检查射线与提前量。
- 毒圈伤害 100，总受伤 312。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 1 局（十字要塞）第 575 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":435,"x":336.48,"y":414.56,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":59.54,"angle":0.446,"speed":57.75},"incoming":[],"command":{"move":1,"turn":-0.006263367240850832,"aimAngle":0.4247640944215762,"turretTurn":0,"fire":true}}
{"tick":450,"x":361.99,"y":408.38,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":54.87,"angle":0.381,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.0012790909412762925,"aimAngle":0.3601852571598891,"turretTurn":0,"fire":true}}
{"tick":465,"x":343.73,"y":403.06,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":88.14,"angle":0.195,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":0.19726444611201788,"turretTurn":0,"fire":true}}
{"tick":480,"x":342.5,"y":396.7,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":66.39,"angle":0.327,"speed":84.41},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":0.3437698356008271,"turretTurn":0,"fire":true}}
{"tick":495,"x":365.81,"y":406.89,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":49.19,"angle":0.442,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.5501025977591854,"aimAngle":0.4313172815141735,"turretTurn":0,"fire":true}}
{"tick":510,"x":383.53,"y":407.27,"hp":16,"speed":22.84,"nearWall":true,"nearest":{"botId":"workbuddy","distance":56.29,"angle":0.374,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.12068275568575734,"aimAngle":0.37736489088941333,"turretTurn":0,"fire":true}}
{"tick":525,"x":391.32,"y":415.77,"hp":16,"speed":88.3,"nearWall":true,"nearest":{"botId":"workbuddy","distance":68.39,"angle":0.033,"speed":83.9},"incoming":[{"botId":"workbuddy","x":414.52,"y":415.51,"vx":-358.07,"vy":-37.27}],"command":{"move":1,"turn":1,"aimAngle":0.025344353537192638,"turretTurn":0,"fire":true}}
{"tick":540,"x":416.32,"y":418,"hp":2,"speed":100.63,"nearWall":true,"nearest":{"botId":"workbuddy","distance":63.1,"angle":0,"speed":83.66},"incoming":[],"command":{"move":1,"turn":-0.1718600602349148,"aimAngle":0,"turretTurn":0,"fire":true}}
{"tick":555,"x":440.96,"y":418,"hp":2,"speed":98.84,"nearWall":true,"nearest":{"botId":"workbuddy","distance":61.45,"angle":-0.192,"speed":105},"incoming":[],"command":{"move":1,"turn":-0.09224464756331235,"aimAngle":-0.18942747396578152,"turretTurn":0,"fire":true}}
{"tick":570,"x":464.76,"y":418,"hp":2,"speed":92.75,"nearWall":true,"nearest":{"botId":"workbuddy","distance":63.63,"angle":-0.454,"speed":105},"incoming":[{"botId":"doubao","x":451.06,"y":573.08,"vx":-241.21,"vy":-267.24}],"command":{"move":1,"turn":-0.09885989184525117,"aimAngle":-0.44478988349521326,"turretTurn":0,"fire":true}}
{"tick":575,"x":472.71,"y":418,"hp":0,"speed":99.97,"nearWall":true,"nearest":{"botId":"workbuddy","distance":65.12,"angle":-0.546,"speed":105},"incoming":[{"botId":"doubao","x":430.96,"y":550.81,"vx":-241.21,"vy":-267.24},{"botId":"workbuddy","x":488.42,"y":407.04,"vx":-318.59,"vy":167.63}],"command":{"move":1,"turn":1,"aimAngle":-0.5330674570714425,"turretTurn":0,"fire":true}}

第 2 局（砖墙迷宫）第 2924 帧，安全区外持续掉血。每 15 帧及致死时的快照按时间排列。
{"tick":2775,"x":938.69,"y":600.26,"hp":19.87,"speed":105,"nearWall":true,"nearest":{"botId":"antigravity","distance":446.63,"angle":-1.557,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.5490230389693165,"turretTurn":0,"fire":false}}
{"tick":2790,"x":946.12,"y":585.63,"hp":17.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":407.65,"angle":-1.59,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-1.6091878243331927,"turretTurn":0,"fire":false}}
{"tick":2805,"x":943.32,"y":573.95,"hp":15.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":413.9,"angle":-1.563,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.559313556005723,"turretTurn":0,"fire":false}}
{"tick":2820,"x":939.91,"y":599,"hp":13.87,"speed":105,"nearWall":true,"nearest":{"botId":"antigravity","distance":447.3,"angle":-1.561,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.5507499245205372,"turretTurn":0,"fire":false}}
{"tick":2835,"x":946.24,"y":587.57,"hp":11.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":411.14,"angle":-1.588,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-1.6045835955734573,"turretTurn":0,"fire":false}}
{"tick":2850,"x":943.12,"y":572.46,"hp":9.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":410.92,"angle":-1.563,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.556750278346477,"turretTurn":0,"fire":false}}
{"tick":2865,"x":941.04,"y":597.66,"hp":7.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":447.86,"angle":-1.564,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.5525194898091328,"turretTurn":0,"fire":false}}
{"tick":2880,"x":946.16,"y":589.44,"hp":5.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":414.65,"angle":-1.585,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-1.599677903478659,"turretTurn":0,"fire":false}}
{"tick":2895,"x":940.95,"y":567.98,"hp":3.87,"speed":105,"nearWall":true,"nearest":{"botId":"antigravity","distance":404.97,"angle":-1.558,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.549256645741441,"turretTurn":0,"fire":false}}
{"tick":2910,"x":943.12,"y":593.17,"hp":1.87,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":445.26,"angle":-1.57,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-1.5563778781216862,"turretTurn":0,"fire":false}}
{"tick":2924,"x":944.32,"y":592.98,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":421.39,"angle":-1.576,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-1.58637897319622,"turretTurn":0,"fire":false}}

## 对手外显行为
- antigravity 第 2 名，14 分，2 胜，2 杀，命中 46.81%，均速 98.55 px/s，开火时距最近对手平均 240.6 px，拾取 1 次
- doubao 第 3 名，7 分，0 胜，2 杀，命中 47.83%，均速 102.19 px/s，开火时距最近对手平均 266.57 px，拾取 1 次
- workbuddy 第 4 名，2 分，0 胜，1 杀，命中 48.57%，均速 95.66 px/s，开火时距最近对手平均 228.44 px，拾取 0 次

## 私有 notes.md
侧翼压制，第 1 轮基线为命中 50.85%、卡墙 0.93%、均存 11.16 秒。下一轮检验 36px 探针、12% 飞行时间预判和 100px 躲弹范围。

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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '侧翼压制，第 2 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。