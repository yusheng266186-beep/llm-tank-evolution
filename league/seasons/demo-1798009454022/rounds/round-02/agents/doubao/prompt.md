# 第 2 轮 · 豆包 战术复盘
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
{"botId":"doubao","rank":3,"wins":0,"points":7,"kills":2,"deaths":4,"avgSurvivalSec":20.59,"shotsFired":46,"shotsHit":22,"hitRate":0.4783,"damageDealt":284,"damageTaken":400,"bricksBroken":2,"pickups":{"heal":0,"rapid":0,"shield":1},"stuckRatio":0,"blockedShotRatio":0.0217,"mudRatio":0.0235,"zoneDamageTaken":100,"avgSpeed":102.19,"avgEngagementDistance":266.57,"avgMs":0.01203,"maxMs":0.4115,"timeouts":0,"errors":[],"say":["贴身突击，第 2 版！"]}

## 成绩曲线
第 1 轮 第 3 名 / 10 分 / 1 胜 / 2 杀 / 命中 51.85% / 存活 11.05 秒
第 2 轮 第 3 名 / 7 分 / 0 胜 / 2 杀 / 命中 47.83% / 存活 20.59 秒
相对上轮：名次→ 积分↓3 击杀→ 命中率↓4.02 个百分点 生存↑9.54 秒

## 诊断
- 卡墙 0%（有移动指令但位移不足），泥地 2.35%。检查转向与倒车脱困。
- 空射风险：46 发命中 22 发，炮口前 120px 钢墙阻挡 2.17%。检查射线与提前量。
- 毒圈伤害 100，总受伤 400。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 530 帧，被 antigravity 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":390,"x":93.65,"y":498.71,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":87.91,"angle":2.036,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":-0.030055719336401655,"aimAngle":2.0559664404504074,"turretTurn":0,"fire":true}}
{"tick":405,"x":95.58,"y":479.91,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":84.5,"angle":2.117,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.05215021063191445,"aimAngle":2.1282136415440016,"turretTurn":0,"fire":true}}
{"tick":420,"x":97.67,"y":464.16,"hp":30,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.08,"angle":2.047,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.03963482419077697,"aimAngle":2.0531120747325105,"turretTurn":0,"fire":true}}
{"tick":435,"x":98.86,"y":469.19,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":85.17,"angle":2.073,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.5478539789143265,"aimAngle":2.083179039955742,"turretTurn":0,"fire":true}}
{"tick":450,"x":98.22,"y":462.36,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":91.69,"angle":2.026,"speed":105},"incoming":[],"command":{"move":1,"turn":0.05787387211080845,"aimAngle":2.009200644202723,"turretTurn":0,"fire":true}}
{"tick":465,"x":98.36,"y":458.51,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":95.86,"angle":2,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.01351523264219141,"aimAngle":1.9906089913324148,"turretTurn":0,"fire":true}}
{"tick":480,"x":91.3,"y":467.1,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":71.89,"angle":1.914,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.30483400311020625,"aimAngle":1.8718418402634647,"turretTurn":0,"fire":true}}
{"tick":495,"x":105.39,"y":454.51,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":94.53,"angle":2.059,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.059529409131102405,"aimAngle":2.0849404998930847,"turretTurn":0,"fire":true}}
{"tick":510,"x":106.03,"y":453.97,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"antigravity","distance":95.81,"angle":2.07,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":-0.0038938326199883474,"aimAngle":2.0279940097382756,"turretTurn":0,"fire":true}}
{"tick":525,"x":101.65,"y":456.73,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":86.69,"angle":1.967,"speed":105},"incoming":[{"botId":"codex","x":228.04,"y":455.91,"vx":-359.74,"vy":-13.73},{"botId":"antigravity","x":82.91,"y":501.46,"vx":174.61,"vy":-314.82}],"command":{"move":1,"turn":1,"aimAngle":1.9660579924316761,"turretTurn":0,"fire":true}}
{"tick":530,"x":93.36,"y":459.42,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"antigravity","distance":79.95,"angle":1.778,"speed":105},"incoming":[{"botId":"codex","x":198.06,"y":454.77,"vx":-359.74,"vy":-13.73},{"botId":"antigravity","x":96,"y":477.85,"vx":174.61,"vy":-314.82}],"command":{"move":1,"turn":1,"aimAngle":1.7848161651401124,"turretTurn":0,"fire":true}}

第 4 局（四象限据点）第 732 帧，被 codex 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":585,"x":878.75,"y":226.45,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":411.89,"angle":2.863,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.8424966911265694,"turretTurn":0,"fire":true}}
{"tick":600,"x":882.11,"y":251.5,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":385.97,"angle":2.893,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.873688094386625,"turretTurn":0,"fire":true}}
{"tick":615,"x":882.4,"y":239.18,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":367.2,"angle":2.826,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":2.8139725534937754,"turretTurn":0,"fire":true}}
{"tick":630,"x":877.48,"y":228.21,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":348.42,"angle":2.739,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.7127646069494142,"turretTurn":0,"fire":true}}
{"tick":645,"x":879.25,"y":253.43,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":320.49,"angle":2.76,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.7364867114652385,"turretTurn":0,"fire":true}}
{"tick":660,"x":880.31,"y":241.15,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":307.95,"angle":2.667,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":2.6468693117656144,"turretTurn":0,"fire":true}}
{"tick":675,"x":874.21,"y":226.98,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":288.21,"angle":2.574,"speed":102.87},"incoming":[{"botId":"codex","x":768.18,"y":304.76,"vx":337.47,"vy":-125.37}],"command":{"move":-1,"turn":1,"aimAngle":2.551830573055065,"turretTurn":0,"fire":true}}
{"tick":690,"x":877.57,"y":252.04,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":257.08,"angle":2.601,"speed":105},"incoming":[{"botId":"codex","x":852.54,"y":273.42,"vx":337.47,"vy":-125.37}],"command":{"move":-1,"turn":1,"aimAngle":2.577822709041782,"turretTurn":0,"fire":true}}
{"tick":705,"x":878.12,"y":243.14,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":246.69,"angle":2.492,"speed":105},"incoming":[{"botId":"codex","x":733.95,"y":346.87,"vx":310.36,"vy":-182.42}],"command":{"move":1,"turn":-1,"aimAngle":2.470338972068615,"turretTurn":0,"fire":true}}
{"tick":720,"x":872.92,"y":228.61,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":237.31,"angle":2.345,"speed":105},"incoming":[{"botId":"codex","x":811.54,"y":301.26,"vx":310.36,"vy":-182.42}],"command":{"move":-1,"turn":1,"aimAngle":2.31605605232024,"turretTurn":0,"fire":true}}
{"tick":732,"x":876.29,"y":248.83,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"codex","distance":210.01,"angle":2.355,"speed":105},"incoming":[{"botId":"codex","x":871.02,"y":266.3,"vx":310.36,"vy":-182.42}],"command":{"move":-1,"turn":1,"aimAngle":2.3316813382404273,"turretTurn":0,"fire":true}}

## 对手外显行为
- codex 第 1 名，14 分，2 胜，4 杀，命中 56.52%，均速 102.35 px/s，开火时距最近对手平均 281.71 px，拾取 2 次
- antigravity 第 2 名，14 分，2 胜，2 杀，命中 46.81%，均速 98.55 px/s，开火时距最近对手平均 240.6 px，拾取 1 次
- workbuddy 第 4 名，2 分，0 胜，1 杀，命中 48.57%，均速 95.66 px/s，开火时距最近对手平均 228.44 px，拾取 0 次

## 私有 notes.md
贴身突击，第 1 轮基线为命中 51.85%、卡墙 6.18%、均存 11.05 秒。下一轮检验 46px 探针、12% 飞行时间预判和 100px 躲弹范围。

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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '贴身突击，第 2 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。