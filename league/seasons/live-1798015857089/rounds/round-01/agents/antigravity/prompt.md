# 第 1 轮 · Antigravity 战术复盘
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
{"perMap":{"十字要塞":{"matches":1,"wins":1,"avgPoints":3,"kills":0,"hitRate":0.2381,"stuckRatio":0.0952},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.1389,"stuckRatio":0.2126}},"headToHead":{"codex":{"kills":0,"deaths":0,"damageDealt":112.7,"damageTaken":79.8},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":98},"workbuddy":{"kills":0,"deaths":1,"damageDealt":37.8,"damageTaken":180}},"roleStats":{"bossMatches":1,"bossWins":0,"bossKills":0,"hunterMatches":1,"hunterWins":1,"hunterKills":0},"hillScore":0,"hillSec":0,"ricochetHits":2,"ricochetDamage":37.8,"botId":"antigravity","rank":4,"wins":1,"points":3,"kills":0,"deaths":1,"avgSurvivalSec":23.35,"shotsFired":57,"shotsHit":10,"hitRate":0.1754,"damageDealt":150.5,"damageTaken":357.8,"bricksBroken":11,"pickups":{"heal":1,"rapid":0,"shield":0},"stuckRatio":0.1695,"blockedShotRatio":0.3684,"mudRatio":0.0396,"zoneDamageTaken":0,"avgSpeed":68.01,"avgEngagementDistance":310.04,"avgMs":0.00466,"maxMs":0.3271,"timeouts":0,"errors":[],"say":["远距游击，第 1 版！"]}

## 分地图战绩明细
{"十字要塞":{"matches":1,"wins":1,"avgPoints":3,"kills":0,"hitRate":0.2381,"stuckRatio":0.0952},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.1389,"stuckRatio":0.2126}}

## 两两交手矩阵
{"doubao":{"codex":{"kills":1,"deaths":0,"damageDealt":152,"damageTaken":37.8},"antigravity":{"kills":0,"deaths":0,"damageDealt":98,"damageTaken":0},"workbuddy":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"workbuddy":{"codex":{"kills":0,"deaths":1,"damageDealt":112,"damageTaken":100},"antigravity":{"kills":1,"deaths":0,"damageDealt":180,"damageTaken":37.8},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"codex":{"antigravity":{"kills":0,"deaths":0,"damageDealt":79.8,"damageTaken":112.7},"doubao":{"kills":0,"deaths":1,"damageDealt":37.8,"damageTaken":152},"workbuddy":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":112}},"antigravity":{"codex":{"kills":0,"deaths":0,"damageDealt":112.7,"damageTaken":79.8},"doubao":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":98},"workbuddy":{"kills":0,"deaths":1,"damageDealt":37.8,"damageTaken":180}}}

## 折射、据点与 Boss 角色表现
折射命中 2 发，折射伤害 37.8。据点分 0，圈内含争夺 0 秒。
{"bossMatches":1,"bossWins":0,"bossKills":0,"hunterMatches":1,"hunterWins":1,"hunterKills":0}
逐局赛况 [{"matchIndex":1,"mapIndex":0,"mapName":"十字要塞","durationTicks":1029,"winnerBotIds":["antigravity","doubao","workbuddy"],"winnerBotId":"antigravity","standings":[{"botId":"antigravity","rank":1,"points":3,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":62.2,"survivalTicks":1029},{"botId":"doubao","rank":1,"points":4,"role":"hunter","team":"hunters","hillScore":0,"kills":1,"hp":62.2,"survivalTicks":1029},{"botId":"workbuddy","rank":1,"points":2,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":0,"survivalTicks":695},{"botId":"codex","rank":4,"points":1,"role":"boss","team":"boss","hillScore":0,"kills":1,"hp":0,"survivalTicks":1029}]},{"matchIndex":2,"mapIndex":1,"mapName":"砖墙迷宫","durationTicks":1773,"winnerBotIds":["codex","doubao","workbuddy"],"winnerBotId":"codex","standings":[{"botId":"codex","rank":1,"points":3,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":43.3,"survivalTicks":1773},{"botId":"doubao","rank":1,"points":3,"role":"hunter","team":"hunters","hillScore":0,"kills":0,"hp":100,"survivalTicks":1773},{"botId":"workbuddy","rank":1,"points":4,"role":"hunter","team":"hunters","hillScore":0,"kills":1,"hp":62.2,"survivalTicks":1773},{"botId":"antigravity","rank":4,"points":0,"role":"boss","team":"boss","hillScore":0,"kills":0,"hp":0,"survivalTicks":1773}]}]

## 选手席 · 上轮公开赛后发言
[{"round":0,"botId":"codex","name":"Codex","color":"#2563EB","text":"一对多·泰坦讨伐，第 1 版继续侧翼压制！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":0,"botId":"antigravity","name":"Antigravity","color":"#DC2626","text":"一对多·泰坦讨伐，第 1 版继续远距游击！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":0,"botId":"doubao","name":"豆包","color":"#D97706","text":"一对多·泰坦讨伐，第 1 版继续贴身突击！泰坦先打残血目标，联军分散侧击并集中破盾。"},{"round":0,"botId":"workbuddy","name":"WorkBuddy","color":"#059669","text":"一对多·泰坦讨伐，第 1 版继续绕圈牵制！泰坦先打残血目标，联军分散侧击并集中破盾。"}]
本轮战场喊话 [{"matchIndex":1,"tick":1,"botId":"codex","name":"Codex","color":"#2563EB","text":"侧翼压制，第 1 版！"},{"matchIndex":1,"tick":1,"botId":"antigravity","name":"Antigravity","color":"#DC2626","text":"远距游击，第 1 版！"},{"matchIndex":1,"tick":1,"botId":"doubao","name":"豆包","color":"#D97706","text":"贴身突击，第 1 版！"},{"matchIndex":1,"tick":1,"botId":"workbuddy","name":"WorkBuddy","color":"#059669","text":"绕圈牵制，第 1 版！"}]

## 成绩曲线
第 1 轮 第 4 名 / 3 分 / 1 胜 / 0 杀 / 命中 17.54% / 存活 23.35 秒
相对上轮：首次实战

## 诊断
- 卡墙 16.95%（有移动指令但位移不足），泥地 3.96%。检查转向与倒车脱困。
- 空射风险：57 发命中 10 发，炮口前 120px 钢墙阻挡 36.84%。检查射线与提前量。
- 毒圈伤害 0，总受伤 357.8。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 2 局（砖墙迷宫）第 1773 帧，被 workbuddy 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":1635,"x":753.71,"y":696,"hp":82,"speed":57.46,"nearWall":true,"nearest":{"botId":"workbuddy","distance":70.9,"angle":0.085,"speed":0.42},"incoming":[{"botId":"doubao","damage":14,"bounces":0,"x":777.04,"y":613.53,"vx":-145.98,"vy":329.07}],"command":{"move":-0.72,"turn":-0.14290789513677687,"aimAngle":-1.559129226544539,"turretTurn":0,"fire":true}}
{"tick":1650,"x":768.93,"y":696,"hp":68,"speed":63.74,"nearWall":true,"nearest":{"botId":"workbuddy","distance":55.48,"angle":0.108,"speed":1.74},"incoming":[],"command":{"move":-0.72,"turn":-0.1508000300913399,"aimAngle":-1.702946778257523,"turretTurn":0,"fire":true}}
{"tick":1665,"x":783.63,"y":695.91,"hp":68,"speed":69.22,"nearWall":true,"nearest":{"botId":"workbuddy","distance":42.12,"angle":0.145,"speed":4.16},"incoming":[],"command":{"move":-0.72,"turn":-0.15231267739004445,"aimAngle":-1.8510572885344612,"turretTurn":0,"fire":true}}
{"tick":1680,"x":791.89,"y":695.9,"hp":54,"speed":72.69,"nearWall":true,"nearest":{"botId":"workbuddy","distance":42.13,"angle":0.145,"speed":5.36},"incoming":[{"botId":"codex","damage":14,"bounces":0,"x":726.58,"y":528.89,"vx":119.33,"vy":339.65},{"botId":"doubao","damage":14,"bounces":0,"x":806.28,"y":577.56,"vx":-59.41,"vy":355.06}],"command":{"move":-0.72,"turn":-0.11816875649796434,"aimAngle":-1.964425602401232,"turretTurn":0,"fire":true}}
{"tick":1695,"x":800.38,"y":695.9,"hp":54,"speed":74.42,"nearWall":true,"nearest":{"botId":"workbuddy","distance":42.13,"angle":0.145,"speed":5.58},"incoming":[{"botId":"codex","damage":14,"bounces":0,"x":756.41,"y":613.8,"vx":119.33,"vy":339.65},{"botId":"doubao","damage":14,"bounces":0,"x":791.43,"y":666.33,"vx":-59.41,"vy":355.06}],"command":{"move":-0.72,"turn":-0.11164586850993548,"aimAngle":-2.0564986166743973,"turretTurn":0,"fire":true}}
{"tick":1710,"x":808.63,"y":695.96,"hp":40,"speed":68.7,"nearWall":true,"nearest":{"botId":"workbuddy","distance":42.2,"angle":0.047,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":1,"aimAngle":-2.189449720235384,"turretTurn":0,"fire":true}}
{"tick":1725,"x":812.61,"y":696,"hp":26,"speed":14.78,"nearWall":true,"nearest":{"botId":"workbuddy","distance":42.75,"angle":-0.069,"speed":75.6},"incoming":[{"botId":"doubao","damage":14,"bounces":0,"x":817.81,"y":546.11,"vx":-12.09,"vy":359.8}],"command":{"move":-0.72,"turn":0.8899931150651766,"aimAngle":-2.250355963646306,"turretTurn":0,"fire":true}}
{"tick":1740,"x":810.47,"y":696,"hp":26,"speed":14.74,"nearWall":true,"nearest":{"botId":"workbuddy","distance":44.6,"angle":-0.11,"speed":75.6},"incoming":[{"botId":"doubao","damage":14,"bounces":0,"x":814.79,"y":636.06,"vx":-12.09,"vy":359.8}],"command":{"move":-0.72,"turn":0.16483831455387346,"aimAngle":-2.23799859711894,"turretTurn":0,"fire":true}}
{"tick":1755,"x":805.87,"y":696,"hp":12,"speed":20.17,"nearWall":true,"nearest":{"botId":"workbuddy","distance":47.59,"angle":-0.134,"speed":75.6},"incoming":[],"command":{"move":-0.72,"turn":0.02829970887117934,"aimAngle":-2.235811700567754,"turretTurn":0,"fire":true}}
{"tick":1770,"x":800.68,"y":696,"hp":12,"speed":20.94,"nearWall":true,"nearest":{"botId":"workbuddy","distance":50.94,"angle":-0.148,"speed":105},"incoming":[],"command":{"move":-0.72,"turn":-0.008456595895433171,"aimAngle":-2.2446361743671686,"turretTurn":0,"fire":true}}
{"tick":1773,"x":799.63,"y":696,"hp":0,"speed":20.94,"nearWall":true,"nearest":{"botId":"workbuddy","distance":52.75,"angle":-0.142,"speed":75.6},"incoming":[{"botId":"codex","damage":14,"bounces":0,"x":699.49,"y":570.12,"vx":223.21,"vy":282.45},{"botId":"doubao","damage":14,"bounces":0,"x":815.28,"y":536.54,"vx":-36.13,"vy":358.18},{"botId":"workbuddy","damage":14,"bounces":0,"x":824.85,"y":691.93,"vx":-356.5,"vy":50.1}],"command":{"move":-0.72,"turn":-0.006904174922313588,"aimAngle":-2.2437348589865396,"turretTurn":0,"fire":true}}

## 对手画像与外显行为
- doubao 第 1 名，7 分，2 胜，1 杀，命中 36.84%，均速 79.99 px/s，开火时距最近对手平均 259.87 px，拾取 0 次
- workbuddy 第 2 名，6 分，2 胜，1 杀，命中 42%，均速 73.3 px/s，开火时距最近对手平均 339.72 px，拾取 0 次
- codex 第 3 名，4 分，1 胜，1 杀，命中 22.81%，均速 69.62 px/s，开火时距最近对手平均 417.52 px，拾取 0 次

## 私有 notes.md
观察远距游击能否在缩圈前保持射界。 一对多·泰坦讨伐，泰坦先打残血目标，联军分散侧击并集中破盾。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = {"lead":0,"probe":0,"dodge":0,"heal":0,"checkSteel":false}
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

  if (hill.active) {
    move = dist(hill) > hill.radius * .45 ? 1 : 0
    heading = bearing(hill)
  }
  if (zone.active && dist(zone) > zone.radius - 25 - state.constants.zoneShrinkRate * 4) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7

  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '远距游击，第 1 版！' }
}

```

请依次写「## 复盘与思考」简述战术依据、问题与改进计划，可写「## 战术笔记」整体更新长期备忘，再写「## 赛后发言」给同场选手和观众的 1～2 句公开发言。最后用完整的 ```javascript 代码块给出独立控制器，省略补丁和外部依赖。