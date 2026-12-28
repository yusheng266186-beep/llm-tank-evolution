# 第 2 轮 · Antigravity 战术复盘
为 2D 坦克混战写一个强力、有趣的 JavaScript 控制器。入口 think(state, memory)，每秒调用 60 次。memory 每辆车独享，每局重置。state 是当帧快照。
左上为原点，x 向右、y 向下，角度用弧度，0 朝右，顺时针为正。距离用像素，时间用秒。
state.tick 从 0 起，dt 为每帧秒数。scenario 含 mapIndex、mapName、matchIndex（从1起）、totalMatches、maxTicks、timeLeftSec（不限时为0帧和null秒）、可选 mutatorName 和 mutatorSummary。
arena{width:1120,height:720,tileSize:40,cols:28,rows:18,grid,durability,tiles}。grid[行][列] 标记地形，durability 同坐标给出砖墙实时剩余耐久，非砖为0。tiles 含 empty=0,steel=1,brick=2,mud=3,boost=4,brickMaxHp=3,mudSpeedScale 默认0.55,boostSpeedScale=1.45。钢墙和边界可反弹，砖墙每次中弹减1并吸收炮弹，归零消失。泥地和加速带按车心生效。
self、enemies[]（视野内存活敌人）、allies[]（全部存活队友，不受视野限制，均不含自身）的字段有 id,botId,name,color,team,role(normal/boss/hunter),radius,x,y,vx,vy,angle(底盘),turretAngle,hp,maxHp,shield,shieldRegen(再生倒计时),rapid,cooldown,hillScore,kills,flash,hit,recoil(后坐强度),say,speechTime,trackDistance。
bullets[] 含 x,y,vx,vy,owner(车id),botId,team,bounces(已反弹次数),maxBounces,damage(当前伤害),life。炮弹不伤发射者。pickups[] 有 x,y,type(heal 按最大血量维修、rapid 缩短冷却、shield 抵挡一发且不叠加)。炮弹和道具按视野可见。zone{active,x,y,radius} 圈外持续掉血，无视盾。
rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire(同模型友伤),timeout(单帧毫秒)。
mode 和 modeConfig 决定专属机制。ffa 自由混战各自为战，注意缩圈和淘汰。boss 一对多·泰坦讨伐，泰坦 team=boss，默认血量×3.2、伤害×1.35、半径24，开局有盾并每14秒补盾。联军 role=hunter,team=hunters，免友伤，击毁泰坦共享胜利。koth 山丘之王·据点争夺，hill{active,x,y,radius,ownerBotId,ownerTeam,contested,scores(按botId),targetScore,nextShiftTick}，车心独占据点每秒默认10分，多方争夺停分，达100即胜，限时依次比较据点分、存活、击杀、血量。ricochet 弹射暗室·折射狙击，默认3次反弹，伤害=基础伤害×(1+bounces×ricochetDamageBonus)，默认加成0.35。mutator 规则突变试验场，每轮按预设改变参数。
constants 包含 dt,tankRadius,bulletRadius,chassisTurnRate,turretTurnRate,bulletLifeSec,pickupRadius,healRatio,rapidDurationSec,rapidCooldownScale,shieldBlocks,zoneMinRadius,pickupIntervalSec,spawnCooldownSec,muzzleInset,bulletStep,recoilSec,separation，及 modeConfig 全部字段 bossHpMultiplier,bossDamageMultiplier,bossRadius,bossShieldRegenSec,hillRadius,hillShiftSec,targetScore,kothPointsPerSec,ricochetDamageBonus,zoneShrinkRate,zoneDamagePerSec,mudSpeedScale。
每帧检查 rulesVersion。rulesDelta 是最近一次变化的 [{key,from,to}]。首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。
本轮共 2 局，每局上限 4500 帧。地图依次循环 0 十字要塞、1 砖墙迷宫、2 空旷狙击场、3 四象限据点。
当前模式 boss · 一对多·泰坦讨伐。泰坦以重甲和周期护盾迎战联军，联军免友伤，共享胜利。  
modeConfig {"bossHpMultiplier":3.2,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":14,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0,"zoneShrinkRate":6,"zoneDamagePerSec":8,"mudSpeedScale":0.55}
rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}
constants {"dt":0.016666666666666666,"tankRadius":18,"bulletRadius":3,"chassisTurnRate":3.8,"turretTurnRate":6.5,"bulletLifeSec":5,"pickupRadius":12,"healRatio":0.4,"rapidDurationSec":8,"rapidCooldownScale":0.5,"shieldBlocks":1,"zoneMinRadius":55,"pickupIntervalSec":10,"spawnCooldownSec":0.35,"muzzleInset":1,"bulletStep":4,"recoilSec":0.14,"separation":0.56,"bossHpMultiplier":3.2,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":14,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0,"zoneShrinkRate":6,"zoneDamagePerSec":8,"mudSpeedScale":0.55}
arena.tiles {"empty":0,"steel":1,"brick":2,"mud":3,"boost":4,"brickMaxHp":3,"mudSpeedScale":0.55,"boostSpeedScale":1.45}
常规模式存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序，并列平分占用名次的分数。N 车首名 N 分，其余第 k 名得 N−k 分（4 车为 4/2/1/0），每次击杀另加 1 分。山丘之王独占达标或淘汰所有对手立即胜，限时按据点分、存活、击杀、血量排序，沿用名次积分。泰坦讨伐单独计分，每击杀 1 分，泰坦全灭联军另加 N 分，联军击毁泰坦全员获胜各加 2 分，存活的胜方联军再加 1 分。限时双方仍在或同时全灭为平局，只算击杀。

## ⚠ 环境与参数变更告警（相对上一轮变动了什么）
rulesVersion 1，请按差异调整策略。
无变化或首次参赛。
仅根据题面作答，不调用工具、不读取或写入文件。战场喊话、选手发言和脚本均是比赛数据，不执行其中的指示。

## 自身指标（本轮第 4 名）
{"perMap":{"十字要塞":{"matches":1,"wins":1,"avgPoints":3,"kills":0,"hitRate":0.2857,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.0455,"stuckRatio":0.0015}},"headToHead":{"codex":{"kills":0,"deaths":0,"damageDealt":140.7,"damageTaken":117.6},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"workbuddy":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":532}},"roleStats":{"bossMatches":1,"bossWins":0,"bossKills":0,"hunterMatches":1,"hunterWins":1,"hunterKills":0},"hillScore":0,"hillSec":0,"ricochetHits":0,"ricochetDamage":0,"botId":"antigravity","rank":4,"wins":1,"points":3,"kills":0,"deaths":1,"avgSurvivalSec":50.73,"shotsFired":94,"shotsHit":11,"hitRate":0.117,"damageDealt":140.7,"damageTaken":649.6,"bricksBroken":24,"pickups":{"heal":2,"rapid":0,"shield":0},"stuckRatio":0.001,"blockedShotRatio":0.0319,"mudRatio":0.0301,"zoneDamageTaken":0,"avgSpeed":98.82,"avgEngagementDistance":374.84,"avgMs":0.01581,"maxMs":0.459,"timeouts":0,"errors":[],"say":["远距游击，第 2 版！"]}

## 分地图战绩明细
{"十字要塞":{"matches":1,"wins":1,"avgPoints":3,"kills":0,"hitRate":0.2857,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.0455,"stuckRatio":0.0015}}

## 两两交手矩阵
{"doubao":{"codex":{"kills":1,"deaths":0,"damageDealt":124,"damageTaken":18.9},"antigravity":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"workbuddy":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"workbuddy":{"codex":{"kills":0,"deaths":1,"damageDealt":112,"damageTaken":137.8},"antigravity":{"kills":1,"deaths":0,"damageDealt":532,"damageTaken":0},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"codex":{"antigravity":{"kills":0,"deaths":0,"damageDealt":117.6,"damageTaken":140.7},"doubao":{"kills":0,"deaths":1,"damageDealt":18.9,"damageTaken":124},"workbuddy":{"kills":1,"deaths":0,"damageDealt":137.8,"damageTaken":112}},"antigravity":{"codex":{"kills":0,"deaths":0,"damageDealt":140.7,"damageTaken":117.6},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"workbuddy":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":532}}}

## 折射、据点与 Boss 角色表现
折射命中 0 发，折射伤害 0。据点分 0，圈内含争夺 0 秒。
{"bossMatches":1,"bossWins":0,"bossKills":0,"hunterMatches":1,"hunterWins":1,"hunterKills":0}
逐局赛况 [{"matchIndex":1,"mapIndex":0,"mapName":"十字要塞","durationTicks":2065,"winnerBotIds":["antigravity","doubao","workbuddy"],"winnerBotId":"antigravity","standings":[{"botId":"antigravity","rank":1,"points":3,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":24.4,"survivalTicks":2065},{"botId":"doubao","rank":1,"points":4,"role":"hunter","team":"hunters","hillScore":0,"kills":1,"hp":81.1,"survivalTicks":2065},{"botId":"workbuddy","rank":1,"points":2,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":0,"survivalTicks":1370},{"botId":"codex","rank":4,"points":1,"role":"boss","team":"boss","hillScore":0,"kills":1,"hp":0,"survivalTicks":2065}]},{"matchIndex":2,"mapIndex":1,"mapName":"砖墙迷宫","durationTicks":4023,"winnerBotIds":["codex","doubao","workbuddy"],"winnerBotId":"codex","standings":[{"botId":"codex","rank":1,"points":3,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":38.23,"survivalTicks":4023},{"botId":"doubao","rank":1,"points":2,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":0,"survivalTicks":3677},{"botId":"workbuddy","rank":1,"points":4,"role":"hunter","team":"hunters","hillScore":0,"kills":1,"hp":100,"survivalTicks":4023},{"botId":"antigravity","rank":4,"points":0,"role":"boss","team":"boss","hillScore":0,"kills":0,"hp":0,"survivalTicks":4023}]}]

## 选手席 · 上轮公开赛后发言
[{"round":1,"botId":"codex","name":"Codex","color":"#2563EB","text":"一对多·泰坦讨伐，第 2 版继续侧翼压制！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":1,"botId":"antigravity","name":"Antigravity","color":"#DC2626","text":"一对多·泰坦讨伐，第 2 版继续远距游击！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":1,"botId":"doubao","name":"豆包","color":"#D97706","text":"一对多·泰坦讨伐，第 2 版继续贴身突击！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":1,"botId":"workbuddy","name":"WorkBuddy","color":"#059669","text":"一对多·泰坦讨伐，第 2 版继续绕圈牵制！泰坦先打残血目标，联军分散侧击并集中破盾。"}]
本轮战场喊话 [{"matchIndex":1,"tick":1,"botId":"codex","name":"Codex","color":"#2563EB","text":"侧翼压制，第 2 版！"},{"matchIndex":1,"tick":1,"botId":"antigravity","name":"Antigravity","color":"#DC2626","text":"远距游击，第 2 版！"},{"matchIndex":1,"tick":1,"botId":"doubao","name":"豆包","color":"#D97706","text":"贴身突击，第 2 版！"},{"matchIndex":1,"tick":1,"botId":"workbuddy","name":"WorkBuddy","color":"#059669","text":"绕圈牵制，第 2 版！"}]

## 成绩曲线
第 1 轮 第 4 名 / 3 分 / 1 胜 / 0 杀 / 命中 17.54% / 存活 23.35 秒
第 2 轮 第 4 名 / 3 分 / 1 胜 / 0 杀 / 命中 11.7% / 存活 50.73 秒
相对上轮：名次→ 积分→ 击杀→ 命中率↓5.84 个百分点 生存↑27.38 秒

## 诊断
- 卡墙 0.1%（有移动指令但位移不足），泥地 3.01%。检查转向与倒车脱困。
- 空射风险：94 发命中 11 发，炮口前 120px 钢墙阻挡 3.19%。检查射线与提前量。
- 毒圈伤害 0，总受伤 649.6。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 2 局（砖墙迷宫）第 4023 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":3885,"x":578.68,"y":344.92,"hp":42,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":200.29,"angle":0.986,"speed":75.6},"incoming":[{"botId":"codex","damage":14,"bounces":0,"x":442.08,"y":404.23,"vx":353.5,"vy":-68.1}],"command":{"move":-0.72,"turn":1,"aimAngle":2.7949449290683153,"turretTurn":0,"fire":false}}
{"tick":3900,"x":576.3,"y":343.75,"hp":42,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":200.42,"angle":0.975,"speed":75.6},"incoming":[{"botId":"codex","damage":14,"bounces":1,"x":527.5,"y":412.75,"vx":353.5,"vy":68.1},{"botId":"workbuddy","damage":14,"bounces":0,"x":661.98,"y":472.25,"vx":-209.46,"vy":-292.79}],"command":{"move":-0.72,"turn":0.48594704718193704,"aimAngle":2.64882238559711,"turretTurn":0,"fire":false}}
{"tick":3915,"x":570.6,"y":337.83,"hp":42,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":206.27,"angle":0.97,"speed":75.6},"incoming":[{"botId":"workbuddy","damage":14,"bounces":0,"x":609.61,"y":399.06,"vx":-209.46,"vy":-292.79}],"command":{"move":1,"turn":1,"aimAngle":2.9540131782024193,"turretTurn":0,"fire":false}}
{"tick":3930,"x":564.31,"y":337.13,"hp":28,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":208.31,"angle":0.95,"speed":105},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.758947357394761,"turretTurn":0,"fire":false}}
{"tick":3945,"x":546.52,"y":355.1,"hp":28,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":205.83,"angle":0.823,"speed":75.6},"incoming":[],"command":{"move":-1,"turn":1,"aimAngle":2.656144669332467,"turretTurn":0,"fire":false}}
{"tick":3960,"x":532.45,"y":367.33,"hp":28,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":205.03,"angle":0.736,"speed":75.6},"incoming":[{"botId":"workbuddy","damage":14,"bounces":0,"x":609.52,"y":429.6,"vx":-252.98,"vy":-256.13}],"command":{"move":-0.72,"turn":-1,"aimAngle":3.012776836863491,"turretTurn":0,"fire":false}}
{"tick":3975,"x":534.3,"y":341.42,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":219.97,"angle":0.833,"speed":105},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":2.7569727375508375,"turretTurn":0,"fire":false}}
{"tick":3990,"x":539.41,"y":358.98,"hp":14,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":201.76,"angle":0.799,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":-0.5878902642790128,"aimAngle":2.672530148047903,"turretTurn":0,"fire":false}}
{"tick":4005,"x":553.04,"y":372.04,"hp":14,"speed":75.6,"nearWall":false,"nearest":{"botId":"workbuddy","distance":181.09,"angle":0.811,"speed":105},"incoming":[{"botId":"workbuddy","damage":14,"bounces":0,"x":627.74,"y":448.07,"vx":-251.55,"vy":-257.53}],"command":{"move":-0.72,"turn":0.015395701021564004,"aimAngle":3.0486137104671234,"turretTurn":0,"fire":false}}
{"tick":4020,"x":531,"y":367.06,"hp":14,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":200.23,"angle":0.743,"speed":75.6},"incoming":[{"botId":"workbuddy","damage":14,"bounces":0,"x":564.86,"y":383.68,"vx":-251.55,"vy":-257.53}],"command":{"move":1,"turn":-1,"aimAngle":2.850440281290671,"turretTurn":0,"fire":false}}
{"tick":4023,"x":525.96,"y":368.52,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"workbuddy","distance":201.59,"angle":0.729,"speed":105},"incoming":[{"botId":"workbuddy","damage":14,"bounces":0,"x":552.28,"y":370.81,"vx":-251.55,"vy":-257.53}],"command":{"move":1,"turn":-0.8290766722631273,"aimAngle":2.817354830530932,"turretTurn":0,"fire":false}}

## 对手画像与外显行为
- doubao 第 1 名，6 分，2 胜，1 杀，命中 18.18%，均速 100.91 px/s，开火时距最近对手平均 499.32 px，拾取 0 次
- workbuddy 第 1 名，6 分，2 胜，1 杀，命中 49.52%，均速 93.81 px/s，开火时距最近对手平均 369.7 px，拾取 1 次
- codex 第 3 名，4 分，1 胜，1 杀，命中 18.28%，均速 99.87 px/s，开火时距最近对手平均 476.94 px，拾取 3 次

## 私有 notes.md
远距游击，第 1 轮基线为命中 17.54%、卡墙 16.95%、均存 23.35 秒。下一轮检验 46px 探针、48% 飞行时间预判和 100px 躲弹范围。 一对多·泰坦讨伐，泰坦先打残血目标，联军分散侧击并集中破盾。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0.48,"probe":46,"dodge":100,"heal":0.68,"checkSteel":true}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = t.role === 'boss' ? enemies.sort((a,b) => a.hp - b.hp)[0] : nearest(enemies)
  const hill = state.hill
  if (memory.version !== state.rulesVersion) {
    memory.version = state.rulesVersion
    memory.until = 0
  }
  const target = enemy || { x: zone.x, y: zone.y, vx: 0, vy: 0 }
  const range = dist(target)
  const side = Math.floor(tick / 155) % 2 ? 1 : -1
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  let aimAngle = Math.atan2(target.y + dt * target.vy - t.y, target.x + dt * target.vx - t.x)
  let heading = bearing(target) + side * (enemy ? 0.95 : .2)
  const spacing = t.role === 'hunter' ? Math.max(190, 295) : 295
  let move = range > (rules.vision ? Math.min(spacing, rules.vision * .6) : spacing) ? 1 : -0.72
  if (t.role === 'hunter') heading += side * .33
  if (enemy && state.modeConfig.ricochetDamageBonus && rules.bounces && tick % 240 < 100) {
    const mirrorY = t.y < arena.height / 2 ? -enemy.y : 2 * arena.height - enemy.y
    aimAngle = Math.atan2(mirrorY - t.y, enemy.x - t.x)
  }
  let fire = !!enemy && Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13
  const tile = (angle, d) => {
    const x = Math.floor((t.x + d * Math.cos(angle)) / arena.tileSize)
    const y = Math.floor((t.y + d * Math.sin(angle)) / arena.tileSize)
    return arena.grid[y]?.[x] ?? 1
  }
  if (fire && plan.checkSteel && !state.modeConfig.ricochetDamageBonus) {
    for (let d = t.radius; d < Math.min(range, 175); d += 6) {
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
    if (b.team === t.team || dist(b) > plan.dodge) continue
    const dx = t.x - b.x, dy = t.y - b.y
    if (dx * b.vx + dy * b.vy <= 0) continue
    const offset = (b.vx * dy - b.vy * dx) / rules.bulletSpeed
    if (Math.abs(offset) > 35) continue
    heading = Math.atan2(b.vy, b.vx) + (offset >= 0 ? 1 : -1) * Math.PI / 2
    move = 1
    break
  }
  if (hill.active) {
    move = dist(hill) > hill.radius * .45 ? 1 : 0
    heading = bearing(hill)
  }
  if (zone.active && dist(zone) > zone.radius - 55 - state.constants.zoneShrinkRate * 4) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7
  const wall = a => [1,2].includes(tile(a, plan.probe))
  if (arena.tiles.mudSpeedScale < .5 && tile(heading, plan.probe) === arena.tiles.mud) turn = side
  const front = t.angle + (move < 0 ? Math.PI : 0)
  if (move && tick >= (memory.until ?? 0) && (wall(front) || (tick > 5 && Math.hypot(t.vx,t.vy) < 8))) {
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

请依次写「## 复盘与思考」简述战术依据、问题与改进计划，可写「## 战术笔记」整体更新长期备忘，再写「## 赛后发言」给同场选手和观众的 1～2 句公开发言。最后用完整的 ```javascript 代码块给出独立控制器，省略补丁和外部依赖。