# 第 3 轮 · Antigravity 战术复盘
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
{"botId":"antigravity","rank":3,"wins":0,"points":6,"kills":2,"deaths":4,"avgSurvivalSec":31.1,"shotsFired":128,"shotsHit":28,"hitRate":0.2188,"damageDealt":340,"damageTaken":440,"bricksBroken":14,"pickups":{"heal":1,"rapid":0,"shield":0},"stuckRatio":0,"blockedShotRatio":0.0313,"mudRatio":0.0186,"zoneDamageTaken":0,"avgSpeed":94.04,"avgEngagementDistance":273.83,"avgMs":0.01346,"maxMs":0.6394,"timeouts":0,"errors":[],"say":["远距游击，第 3 版！"]}

## 成绩曲线
第 1 轮 第 1 名 / 14 分 / 2 胜 / 4 杀 / 命中 62.96% / 存活 11.16 秒
第 2 轮 第 2 名 / 14 分 / 2 胜 / 2 杀 / 命中 46.81% / 存活 21.93 秒
第 3 轮 第 3 名 / 6 分 / 0 胜 / 2 杀 / 命中 21.88% / 存活 31.1 秒
相对上轮：名次↓1 积分↓8 击杀→ 命中率↓24.93 个百分点 生存↑9.17 秒

## 诊断
- 卡墙 0%（有移动指令但位移不足），泥地 1.86%。检查转向与倒车脱困。
- 空射风险：128 发命中 28 发，炮口前 120px 钢墙阻挡 3.13%。检查射线与提前量。
- 毒圈伤害 0，总受伤 440。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 3 局（空旷狙击场）第 2523 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":2385,"x":222.12,"y":250.5,"hp":42,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":216.95,"angle":-0.133,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.6986553974534904,"aimAngle":-0.16316007297914736,"turretTurn":0,"fire":false}}
{"tick":2400,"x":245.88,"y":260.72,"hp":42,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":205.14,"angle":-0.281,"speed":75.6},"incoming":[{"botId":"workbuddy","x":384.11,"y":226.45,"vx":-347.7,"vy":93.3}],"command":{"move":1,"turn":-1,"aimAngle":-0.3157482333207788,"turretTurn":0,"fire":false}}
{"tick":2415,"x":250.9,"y":259.75,"hp":42,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":208.64,"angle":-0.366,"speed":75.6},"incoming":[{"botId":"workbuddy","x":297.18,"y":249.77,"vx":-347.7,"vy":93.3}],"command":{"move":-1,"turn":1,"aimAngle":-0.4062507843823223,"turretTurn":0,"fire":false}}
{"tick":2430,"x":227.41,"y":250.41,"hp":28,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":225.27,"angle":-0.256,"speed":105},"incoming":[{"botId":"workbuddy","x":78.14,"y":345.45,"vx":347.6,"vy":93.67}],"command":{"move":-1,"turn":1,"aimAngle":-0.20292332815289005,"turretTurn":0,"fire":false}}
{"tick":2445,"x":240.87,"y":259.47,"hp":28,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":215.51,"angle":-0.316,"speed":75.6},"incoming":[{"botId":"workbuddy","x":165.04,"y":368.86,"vx":347.6,"vy":93.67},{"botId":"workbuddy","x":418.39,"y":203.91,"vx":-337.35,"vy":125.66}],"command":{"move":1,"turn":-1,"aimAngle":-0.34974982904055785,"turretTurn":0,"fire":false}}
{"tick":2460,"x":266.1,"y":257.98,"hp":28,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":199.69,"angle":-0.436,"speed":75.6},"incoming":[{"botId":"workbuddy","x":334.05,"y":235.32,"vx":-337.35,"vy":125.66}],"command":{"move":1,"turn":-1,"aimAngle":-0.474758542590203,"turretTurn":0,"fire":false}}
{"tick":2475,"x":240.83,"y":257.87,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":224.51,"angle":-0.403,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":-0.3494422533637282,"turretTurn":0,"fire":false}}
{"tick":2490,"x":239.57,"y":256.79,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":218.39,"angle":-0.324,"speed":75.6},"incoming":[],"command":{"move":1,"turn":-0.5598558113924692,"aimAngle":-0.3455833620983967,"turretTurn":0,"fire":false}}
{"tick":2505,"x":264.32,"y":262.58,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":209.82,"angle":-0.406,"speed":105},"incoming":[{"botId":"workbuddy","x":368.39,"y":218.86,"vx":-330.59,"vy":142.52}],"command":{"move":1,"turn":-1,"aimAngle":-0.42675993386446753,"turretTurn":0,"fire":false}}
{"tick":2520,"x":255.41,"y":262.14,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":218.45,"angle":-0.365,"speed":75.6},"incoming":[{"botId":"workbuddy","x":285.75,"y":254.49,"vx":-330.59,"vy":142.52}],"command":{"move":-1,"turn":1,"aimAngle":-0.33334290314320947,"turretTurn":0,"fire":true}}
{"tick":2523,"x":250.33,"y":260.87,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":221.64,"angle":-0.361,"speed":105},"incoming":[{"botId":"workbuddy","x":269.22,"y":261.62,"vx":-330.59,"vy":142.52}],"command":{"move":-1,"turn":1,"aimAngle":-0.42063397111254297,"turretTurn":0,"fire":false}}

第 4 局（四象限据点）第 3128 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":2985,"x":310.76,"y":343.56,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":281.57,"angle":0.521,"speed":57.75},"incoming":[],"command":{"move":-0.72,"turn":0.005008084746925268,"aimAngle":0.5525554368685686,"turretTurn":0,"fire":true}}
{"tick":3000,"x":309.18,"y":324.73,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":290.9,"angle":0.623,"speed":57.75},"incoming":[],"command":{"move":-0.72,"turn":0.08826912757980625,"aimAngle":0.654152975694883,"turretTurn":0,"fire":true}}
{"tick":3015,"x":308.99,"y":311.86,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":294.49,"angle":0.704,"speed":57.75},"incoming":[],"command":{"move":-0.72,"turn":0.0773060804823736,"aimAngle":0.734569075284852,"turretTurn":0,"fire":true}}
{"tick":3030,"x":309.49,"y":305.02,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":295.5,"angle":0.77,"speed":57.75},"incoming":[],"command":{"move":-0.72,"turn":0.06783380783989547,"aimAngle":0.8019239907623865,"turretTurn":0,"fire":true}}
{"tick":3045,"x":309.21,"y":307.17,"hp":16,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":295.39,"angle":0.845,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":0.07530843638447997,"aimAngle":0.9048057168856815,"turretTurn":0,"fire":true}}
{"tick":3060,"x":310.63,"y":324.06,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":278.68,"angle":0.889,"speed":105},"incoming":[{"botId":"workbuddy","x":196.3,"y":165.75,"vx":343.34,"vy":-108.26},{"botId":"workbuddy","x":402.93,"y":419.14,"vx":-264.23,"vy":-244.51}],"command":{"move":1,"turn":-1,"aimAngle":0.9654340769864983,"turretTurn":0,"fire":true}}
{"tick":3075,"x":329.95,"y":340.36,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":273.07,"angle":0.845,"speed":105},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":0.8238270581653976,"turretTurn":0,"fire":true}}
{"tick":3090,"x":316.81,"y":327.77,"hp":2,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":289.55,"angle":0.844,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":1,"aimAngle":0.8582925016797891,"turretTurn":0,"fire":true}}
{"tick":3105,"x":316.09,"y":314.95,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":279.61,"angle":0.928,"speed":105},"incoming":[{"botId":"workbuddy","x":432.08,"y":455.74,"vx":-237.61,"vy":-270.45}],"command":{"move":1,"turn":-1,"aimAngle":0.9725569097727195,"turretTurn":0,"fire":true}}
{"tick":3120,"x":333.65,"y":333.14,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":276.69,"angle":0.937,"speed":105},"incoming":[{"botId":"workbuddy","x":372.68,"y":388.13,"vx":-237.61,"vy":-270.45}],"command":{"move":1,"turn":-1,"aimAngle":0.9493686530329509,"turretTurn":0,"fire":true}}
{"tick":3128,"x":347.46,"y":334.18,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":279.56,"angle":1.003,"speed":105},"incoming":[{"botId":"workbuddy","x":342.98,"y":354.32,"vx":-237.61,"vy":-270.45}],"command":{"move":1,"turn":-1,"aimAngle":1.037252942115486,"turretTurn":0,"fire":false}}

## 对手外显行为
- workbuddy 第 1 名，19 分，3 胜，6 杀，命中 24.29%，均速 96.96 px/s，开火时距最近对手平均 302.89 px，拾取 3 次
- codex 第 2 名，8 分，1 胜，1 杀，命中 22.69%，均速 100.38 px/s，开火时距最近对手平均 401.92 px，拾取 3 次
- doubao 第 4 名，5 分，0 胜，1 杀，命中 33.33%，均速 103.1 px/s，开火时距最近对手平均 289.91 px，拾取 3 次

## 私有 notes.md
远距游击，第 2 轮基线为命中 46.81%、卡墙 0.02%、均存 21.93 秒。下一轮检验 40px 探针、24% 飞行时间预判和 200px 躲弹范围。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.24,"probe":40,"dodge":200,"heal":0.68,"checkSteel":true}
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
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '远距游击，第 3 版！' }
}

```

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。