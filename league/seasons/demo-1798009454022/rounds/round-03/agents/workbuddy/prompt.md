# 第 3 轮 · WorkBuddy 战术复盘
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
{"botId":"workbuddy","rank":1,"wins":3,"points":19,"kills":6,"deaths":1,"avgSurvivalSec":40.92,"shotsFired":140,"shotsHit":34,"hitRate":0.2429,"damageDealt":414,"damageTaken":352,"bricksBroken":6,"pickups":{"heal":3,"rapid":0,"shield":0},"stuckRatio":0.0014,"blockedShotRatio":0.0429,"mudRatio":0.0938,"zoneDamageTaken":100,"avgSpeed":96.96,"avgEngagementDistance":302.89,"avgMs":0.01239,"maxMs":0.4283,"timeouts":0,"errors":[],"say":["绕圈牵制，第 3 版！"]}

## 成绩曲线
第 1 轮 第 4 名 / 4 分 / 0 胜 / 2 杀 / 命中 68.09% / 存活 9.61 秒
第 2 轮 第 4 名 / 2 分 / 0 胜 / 1 杀 / 命中 48.57% / 存活 16.89 秒
第 3 轮 第 1 名 / 19 分 / 3 胜 / 6 杀 / 命中 24.29% / 存活 40.92 秒
相对上轮：名次↑3 积分↑17 击杀↑5 命中率↓24.28 个百分点 生存↑24.03 秒

## 诊断
- 卡墙 0.14%（有移动指令但位移不足），泥地 9.38%。检查转向与倒车脱困。
- 空射风险：140 发命中 34 发，炮口前 120px 钢墙阻挡 4.29%。检查射线与提前量。
- 毒圈伤害 100，总受伤 352。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 2 局（砖墙迷宫）第 2565 帧，安全区外持续掉血。每 15 帧及致死时的快照按时间排列。
{"tick":2415,"x":173.29,"y":103.8,"hp":20,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":459.26,"angle":1.571,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.5817633254950032,"turretTurn":0,"fire":false}}
{"tick":2430,"x":169.11,"y":128.73,"hp":18,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":411.81,"angle":1.539,"speed":65.55},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.5216314622594225,"turretTurn":0,"fire":false}}
{"tick":2445,"x":168.99,"y":119.79,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":443.94,"angle":1.563,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":1.5642491149251463,"turretTurn":0,"fire":false}}
{"tick":2460,"x":176.98,"y":102.79,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":462.43,"angle":1.579,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.5944626857298576,"turretTurn":0,"fire":false}}
{"tick":2475,"x":171.01,"y":127.35,"hp":12,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":414.62,"angle":1.544,"speed":73.94},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.4919355292092884,"turretTurn":0,"fire":false}}
{"tick":2490,"x":171.31,"y":121.85,"hp":10,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":440.52,"angle":1.569,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":1.5734725048400091,"turretTurn":0,"fire":false}}
{"tick":2505,"x":180.73,"y":101.89,"hp":8,"speed":105,"nearWall":true,"nearest":{"botId":"doubao","distance":465.5,"angle":1.586,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.6067646817874885,"turretTurn":0,"fire":false}}
{"tick":2520,"x":173.03,"y":125.96,"hp":6,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":417.52,"angle":1.55,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.5037374593632138,"turretTurn":0,"fire":false}}
{"tick":2535,"x":173.62,"y":120.51,"hp":4,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":440.5,"angle":1.574,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":1.5820143253728642,"turretTurn":0,"fire":false}}
{"tick":2550,"x":180.65,"y":101.18,"hp":2,"speed":105,"nearWall":true,"nearest":{"botId":"doubao","distance":468.31,"angle":1.585,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.6098914416847236,"turretTurn":0,"fire":false}}
{"tick":2565,"x":171.45,"y":124.73,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"doubao","distance":420.41,"angle":1.549,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":1.5064901764392022,"turretTurn":0,"fire":false}}

## 对手外显行为
- codex 第 2 名，8 分，1 胜，1 杀，命中 22.69%，均速 100.38 px/s，开火时距最近对手平均 401.92 px，拾取 3 次
- antigravity 第 3 名，6 分，0 胜，2 杀，命中 21.88%，均速 94.04 px/s，开火时距最近对手平均 273.83 px，拾取 1 次
- doubao 第 4 名，5 分，0 胜，1 杀，命中 33.33%，均速 103.1 px/s，开火时距最近对手平均 289.91 px，拾取 3 次

## 私有 notes.md
绕圈牵制，第 2 轮基线为命中 48.57%、卡墙 3.53%、均存 16.89 秒。下一轮检验 50px 探针、24% 飞行时间预判和 200px 躲弹范围。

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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '绕圈牵制，第 3 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。