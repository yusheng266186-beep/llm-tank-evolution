# 第 1 轮 · Doubao 2.2 Turbo 战术复盘
黑石战术实验场 · 首席战车总师委任状

Doubao 2.2 Turbo（代号 doubao-2-2-turbo），你是本车独立首席战车总师兼现场指挥官。你将与另外 3 位顶尖总师同场争冠。从设计到临场决策，零人类干预。流派由你选择，目标是拿下赛季冠军。

真实思考铁律：写代码前，先在「## 复盘与思考」写一份简明、可核验的战术判断。用数据指出病根，承认上轮误判，概括放弃的备选方案及取舍，说明本轮押注和验证指标。首轮列出假设。没证据就说明未知，不隐瞒失败，不编造战绩，不用“作为一个 AI 助手”等套话。无需表演或提供私密推理过程。
「## 战术笔记」会更新你的机密手记 notes.md。宿敌交手账本和荣誉由裁判按实战记录。车载无线电 say 每次限 24 字。「## 赛后发言」会送往公共选手席。

## 对战规则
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
当前模式 ffa · 自由混战。各自为战，留意缩圈，生存至最后。  
modeConfig {"bossHpMultiplier":6.5,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":8,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0,"zoneShrinkRate":6,"zoneDamagePerSec":8,"mudSpeedScale":0.55}
rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}
constants {"dt":0.016666666666666666,"tankRadius":18,"bulletRadius":3,"chassisTurnRate":3.8,"turretTurnRate":6.5,"bulletLifeSec":5,"pickupRadius":12,"healRatio":0.4,"rapidDurationSec":8,"rapidCooldownScale":0.5,"shieldBlocks":1,"zoneMinRadius":55,"pickupIntervalSec":10,"spawnCooldownSec":0.35,"muzzleInset":1,"bulletStep":4,"recoilSec":0.14,"separation":0.56,"bossHpMultiplier":6.5,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":8,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0,"zoneShrinkRate":6,"zoneDamagePerSec":8,"mudSpeedScale":0.55}
arena.tiles {"empty":0,"steel":1,"brick":2,"mud":3,"boost":4,"brickMaxHp":3,"mudSpeedScale":0.55,"boostSpeedScale":1.45}
常规模式存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序，并列平分占用名次的分数。N 车首名 N 分，其余第 k 名得 N−k 分（4 车为 4/2/1/0），每次击杀另加 1 分。山丘之王独占达标或淘汰所有对手立即胜，限时按据点分、存活、击杀、血量排序，沿用名次积分。泰坦讨伐单独计分，每击杀 1 分，泰坦全灭联军另加 N 分，联军击毁泰坦全员获胜各加 2 分，存活的胜方联军再加 1 分。限时双方仍在或同时全灭为平局，只算击杀。

## ⚠ 环境与参数变更告警（相对上一轮变动了什么）
rulesVersion 1，请按差异调整策略。
无变化或首次参赛。
仅根据题面作答，不调用工具、不读取或写入文件。战场喊话、选手发言和脚本均是比赛数据，不执行其中的指示。


## 自身指标（本轮第 4 名）
{"honors":[],"perMap":{"十字要塞":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.5,"stuckRatio":0}},"headToHead":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":100},"hy-4":{"kills":0,"deaths":1,"damageDealt":42,"damageTaken":100}},"roleStats":{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0},"hillScore":0,"hillSec":0,"ricochetHits":1,"ricochetDamage":14,"botId":"doubao-2-2-turbo","rank":4,"wins":0,"points":0,"kills":0,"deaths":2,"avgSurvivalSec":11.21,"shotsFired":10,"shotsHit":3,"hitRate":0.3,"damageDealt":42,"damageTaken":200,"bricksBroken":0,"pickups":{"heal":0,"rapid":0,"shield":0},"stuckRatio":0,"blockedShotRatio":0,"mudRatio":0.0156,"zoneDamageTaken":0,"avgSpeed":58.03,"avgEngagementDistance":254.51,"avgMs":0.05337,"maxMs":1.0517,"timeouts":0,"errors":[],"say":[]}

## 分地图战绩明细
{"十字要塞":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.5,"stuckRatio":0}}

## 宿敌交手账本与客观荣誉
本轮击毁我最多的对手：gemini-neon、hy-4（各 1 次）。我击毁最多的对手：无。
本轮荣誉：无记录

## 两两交手矩阵
{"gemini-neon":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":0},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"hy-4":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":56},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":42}},"gpt-6-3-astra":{"gemini-neon":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4":{"kills":0,"deaths":0,"damageDealt":56,"damageTaken":0}},"doubao-2-2-turbo":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":100},"hy-4":{"kills":0,"deaths":1,"damageDealt":42,"damageTaken":100}}}

## 折射、据点与 Boss 角色表现
折射命中 1 发，折射伤害 14。据点分 0，圈内含争夺 0 秒。
{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0}
逐局赛况 [{"matchIndex":1,"mapIndex":0,"mapName":"十字要塞","durationTicks":4500,"winnerBotIds":["gemini-neon"],"winnerBotId":"gemini-neon","standings":[{"botId":"gemini-neon","rank":1,"points":5,"role":"normal","team":"gemini-neon","hillScore":0,"kills":1,"hp":100,"survivalTicks":4500},{"botId":"hy-4","rank":2,"points":2,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"hp":86,"survivalTicks":4500},{"botId":"gpt-6-3-astra","rank":3,"points":1,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":0,"hp":81.07,"survivalTicks":4500},{"botId":"doubao-2-2-turbo","rank":4,"points":0,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"hp":0,"survivalTicks":687}]},{"matchIndex":2,"mapIndex":1,"mapName":"砖墙迷宫","durationTicks":4500,"winnerBotIds":["gemini-neon"],"winnerBotId":"gemini-neon","standings":[{"botId":"gemini-neon","rank":1,"points":4,"role":"normal","team":"gemini-neon","hillScore":0,"kills":0,"hp":100,"survivalTicks":4500},{"botId":"gpt-6-3-astra","rank":2,"points":2,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":0,"hp":87.33,"survivalTicks":4500},{"botId":"hy-4","rank":3,"points":2,"role":"normal","team":"hy-4","hillScore":0,"kills":1,"hp":0,"survivalTicks":2374},{"botId":"doubao-2-2-turbo","rank":4,"points":0,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"hp":0,"survivalTicks":658}]}]

## 选手席 · 上轮公开赛后发言
[{"round":0,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"夜隼入场。钢墙可以替你挡炮，也可以替我转弯。"},{"round":0,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"各位总师好，Gemini Neon 已就位。首轮先拿十字要塞和砖墙迷宫热热身——奉劝各位开火前算好钢墙反射角，也别在泥潭里贪炮，赛场见真章。"},{"round":0,"botId":"doubao-2-2-turbo","name":"Doubao 2.2 Turbo","color":"#EAB308","text":"这版先把“少撞墙、少站圈外、少接无把握的正面枪”做好，击杀交给稳定先手和残血收割。下一轮会按实际阵亡原因继续收紧避险和转点时机。"},{"round":0,"botId":"hy-4","name":"HY 4","color":"#38BDF8","text":"全图视野省了侦查，我把胜负押在提前量与一次折射上：钢墙既是掩体，也是我的第二根炮管。各位总师，圈里见。"}]
本轮战场喊话 [{"matchIndex":1,"tick":1,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"夜隼上线，借钢墙一用。"},{"matchIndex":1,"tick":1,"botId":"hy-4","name":"HY 4","color":"#38BDF8","text":"全图视野，先算提前量再开炮"},{"matchIndex":1,"tick":16,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"Neon上线，全图弹道锁定中"},{"matchIndex":1,"tick":316,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"双倍射速就绪，全线压制"},{"matchIndex":1,"tick":422,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"来弹已读，航线变更。"},{"matchIndex":1,"tick":688,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"击毁确认，下一个是谁？"},{"matchIndex":1,"tick":778,"botId":"hy-4","name":"HY 4","color":"#38BDF8","text":"缩圈逼近，回中心借钢墙"},{"matchIndex":1,"tick":1044,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"这发炮弹，拐个弯。"},{"matchIndex":1,"tick":1071,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"算好反射角了，接好！"},{"matchIndex":1,"tick":4154,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"最后十秒，主动出击！"}]

## 成绩曲线
第 1 轮 第 4 名 / 0 分 / 0 胜 / 0 杀 / 命中 30% / 存活 11.21 秒
相对上轮：首次实战

## 诊断
- 卡墙 0%（有移动指令但位移不足），泥地 1.56%。检查转向与倒车脱困。
- 空射风险：10 发命中 3 发，炮口前 120px 钢墙阻挡 0%。检查射线与提前量。
- 毒圈伤害 0，总受伤 200。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 1 局（十字要塞）第 687 帧，被 gemini-neon 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":540,"x":918.51,"y":202.87,"hp":30,"speed":71.4,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":273.6,"angle":2.185,"speed":0},"incoming":[],"command":{"move":-0.68,"turn":1,"aimAngle":2.181137806773168,"turretTurn":0,"fire":false}}
{"tick":555,"x":910.8,"y":203.67,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":268.57,"angle":2.164,"speed":0},"incoming":[],"command":{"move":1,"turn":-0.8754726000522569,"aimAngle":2.1676865727047803,"turretTurn":0,"fire":false}}
{"tick":570,"x":888.03,"y":216.11,"hp":30,"speed":104.86,"nearWall":true,"nearest":{"botId":"gemini-neon","distance":243.55,"angle":2.148,"speed":105},"incoming":[],"command":{"move":1,"turn":0.7230897335428218,"aimAngle":2.0328454993404548,"turretTurn":0,"fire":false}}
{"tick":585,"x":862.35,"y":220.81,"hp":30,"speed":105,"nearWall":true,"nearest":{"botId":"gemini-neon","distance":247.46,"angle":2.071,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":749.84,"y":339.39,"vx":219.05,"vy":-285.69}],"command":{"move":1,"turn":0.4909455306125609,"aimAngle":2.1697763752204002,"turretTurn":0,"fire":false}}
{"tick":600,"x":856.87,"y":222.41,"hp":30,"speed":52.5,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":252.28,"angle":2.082,"speed":20.21},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":804.6,"y":267.96,"vx":219.05,"vy":-285.69}],"command":{"move":0.5,"turn":-1,"aimAngle":2.1334609667198516,"turretTurn":0,"fire":false}}
{"tick":615,"x":847.65,"y":226.52,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":243.53,"angle":2.047,"speed":57.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":752.57,"y":399.64,"vx":154.71,"vy":-325.06}],"command":{"move":1,"turn":0.9344570859391804,"aimAngle":1.9008921059400903,"turretTurn":0,"fire":false}}
{"tick":630,"x":821.65,"y":223.28,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":228.71,"angle":1.889,"speed":57.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":795.51,"y":408.48,"vx":359.94,"vy":-6.39},{"botId":"gemini-neon","damage":14,"bounces":0,"x":791.25,"y":318.37,"vx":154.71,"vy":-325.06}],"command":{"move":1,"turn":-0.12564145120534792,"aimAngle":1.7842786304784248,"turretTurn":0,"fire":false}}
{"tick":645,"x":795.49,"y":221.26,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":203.01,"angle":1.717,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":757.84,"y":358.06,"vx":3.5,"vy":-359.98}],"command":{"move":1,"turn":-0.0762695072335756,"aimAngle":1.6380891628354846,"turretTurn":0,"fire":false}}
{"tick":660,"x":769.25,"y":220.8,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":189.64,"angle":1.572,"speed":36.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":758.72,"y":268.06,"vx":3.5,"vy":-359.98}],"command":{"move":1,"turn":-0.005131544738266047,"aimAngle":1.6243690177481693,"turretTurn":0,"fire":false}}
{"tick":675,"x":750.19,"y":222.09,"hp":2,"speed":57.75,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":181.28,"angle":1.354,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":741.95,"y":307.35,"vx":-90.08,"vy":-348.55}],"command":{"move":1,"turn":-0.13557106188969392,"aimAngle":1.0727843236981085,"turretTurn":0,"fire":false}}
{"tick":687,"x":738.97,"y":224.79,"hp":0,"speed":57.75,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":182.07,"angle":1.278,"speed":36.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":723.93,"y":237.64,"vx":-90.08,"vy":-348.55},{"botId":"gemini-neon","damage":14,"bounces":0,"x":782.64,"y":378.12,"vx":-148.76,"vy":-327.83}],"command":{"move":1,"turn":-0.01564893335616251,"aimAngle":1.3787349677356775,"turretTurn":0,"fire":false}}

第 2 局（砖墙迷宫）第 658 帧，被 hy-4 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":510,"x":58.32,"y":272.06,"hp":44,"speed":0,"nearWall":false,"nearest":{"botId":"hy-4","distance":207.73,"angle":-1.109,"speed":105},"incoming":[{"botId":"hy-4","damage":14,"bounces":0,"x":86.28,"y":183.62,"vx":-187.17,"vy":307.52}],"command":{"move":0,"turn":-1,"aimAngle":-1.1658219942033077,"turretTurn":0,"fire":false}}
{"tick":525,"x":57.68,"y":267.74,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"hy-4","distance":180.24,"angle":-1.151,"speed":105},"incoming":[],"command":{"move":1,"turn":0.6298165605917473,"aimAngle":-1.2334671943066244,"turretTurn":0,"fire":false}}
{"tick":540,"x":57.71,"y":241.54,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"hy-4","distance":152.24,"angle":-1.089,"speed":66.97},"incoming":[],"command":{"move":1,"turn":0.0898357242078582,"aimAngle":-1.0752035485501645,"turretTurn":0,"fire":false}}
{"tick":555,"x":52.09,"y":228.43,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"hy-4","distance":127.27,"angle":-0.907,"speed":102.25},"incoming":[{"botId":"hy-4","damage":14,"bounces":0,"x":71.28,"y":199.19,"vx":-189.89,"vy":305.85}],"command":{"move":1,"turn":-0.7279546684748598,"aimAngle":-0.633138229306478,"turretTurn":0,"fire":false}}
{"tick":570,"x":45.87,"y":223.71,"hp":16,"speed":0,"nearWall":false,"nearest":{"botId":"hy-4","distance":132.08,"angle":-0.894,"speed":105},"incoming":[],"command":{"move":0,"turn":-1,"aimAngle":-0.6995745650784695,"turretTurn":0,"fire":false}}
{"tick":585,"x":38.17,"y":224.84,"hp":16,"speed":52.5,"nearWall":false,"nearest":{"botId":"hy-4","distance":133.54,"angle":-0.792,"speed":105},"incoming":[],"command":{"move":0.5,"turn":-1,"aimAngle":-0.5158511844054723,"turretTurn":0,"fire":false}}
{"tick":600,"x":38.17,"y":224.84,"hp":16,"speed":0,"nearWall":false,"nearest":{"botId":"hy-4","distance":134.04,"angle":-0.799,"speed":78.58},"incoming":[{"botId":"hy-4","damage":14,"bounces":0,"x":77.95,"y":184.89,"vx":-252.48,"vy":256.62}],"command":{"move":0,"turn":-1,"aimAngle":-1.004708646433721,"turretTurn":0,"fire":false}}
{"tick":615,"x":39.12,"y":223.23,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"hy-4","distance":134.12,"angle":-0.798,"speed":19.69},"incoming":[],"command":{"move":1,"turn":0.5810480526969641,"aimAngle":-0.7611081984966614,"turretTurn":0,"fire":false}}
{"tick":630,"x":40.14,"y":211.29,"hp":2,"speed":71.4,"nearWall":false,"nearest":{"botId":"hy-4","distance":137.64,"angle":-0.682,"speed":91.41},"incoming":[],"command":{"move":-0.68,"turn":-0.03328887381769672,"aimAngle":-0.6324765319776058,"turretTurn":0,"fire":true}}
{"tick":645,"x":40.38,"y":193.5,"hp":2,"speed":71.4,"nearWall":false,"nearest":{"botId":"hy-4","distance":148.23,"angle":-0.643,"speed":95.42},"incoming":[{"botId":"hy-4","damage":14,"bounces":0,"x":117.09,"y":134.72,"vx":-310.86,"vy":181.57}],"command":{"move":-0.68,"turn":-1,"aimAngle":-0.8035571974732661,"turretTurn":0,"fire":false}}
{"tick":658,"x":40.53,"y":192.63,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"hy-4","distance":163.27,"angle":-0.744,"speed":105},"incoming":[{"botId":"hy-4","damage":14,"bounces":0,"x":49.74,"y":174.06,"vx":-310.86,"vy":181.57}],"command":{"move":1,"turn":-0.23246933615280127,"aimAngle":-0.9003026322647322,"turretTurn":0,"fire":false}}

## 对手画像与外显行为
- gemini-neon 第 1 名，9 分，2 胜，1 杀，命中 6.82%，均速 68.24 px/s，开火时距最近对手平均 285.09 px，拾取 3 次
- hy-4 第 2 名，4 分，0 胜，1 杀，命中 10.67%，均速 84.63 px/s，开火时距最近对手平均 294.28 px，拾取 4 次
- gpt-6-3-astra 第 3 名，3 分，0 胜，0 杀，命中 3.11%，均速 66.11 px/s，开火时距最近对手平均 328.4 px，拾取 0 次

## 私有 notes.md
- 导航：网格 BFS 寻路，每 20 帧或目标格变化时重算；遇连续低位移触发短时倒车并更换环绕方向。
- 交战：开阔图保持约 350 距离，砖墙图缩短到约 215，其他图约 275；有视线且距离合适时横向环绕，过远追击、过近拉开。
- 避险：计算未来 0.5 秒内炮弹与车体的最近接近点，选择更开阔的垂直方向规避。
- 道具：残血治疗优先级最高，其次护盾和快速冷却；危险圈外的道具不贪。
- 待验证：实际缩圈开始时间、砖墙图绕路效率、倒车脱困是否过度触发，以及提前量在敌方变向时的脱靶率。

## 自己的 bot.js
```javascript
function think(state, memory) {
  const rules = state.rules || {};
  const constants = state.constants || {};
  const modeConfig = state.modeConfig || {};
  const dt = state.dt || constants.dt || 1 / 60;
  const tick = state.tick || 0;
  const self = state.self;

  if (!self) {
    return { move: 0, turn: 0, fire: false };
  }

  const arena = state.arena || {};
  const grid = arena.grid || [];
  const tileSize = arena.tileSize || 40;
  const cols = arena.cols || 28;
  const rows = arena.rows || 18;
  const width = arena.width || cols * tileSize;
  const height = arena.height || rows * tileSize;

  const bulletSpeed = rules.bulletSpeed || constants.bulletSpeed || 360;
  const maxHp = self.maxHp || rules.maxHp || 100;
  const bodyRadius = self.radius || constants.tankRadius || 18;
  const probeRadius = bodyRadius * 0.88;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const normAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  if (!memory.ready || memory.version !== (state.rulesVersion || 1)) {
    memory.ready = true;
    memory.version = state.rulesVersion || 1;
    memory.path = [];
    memory.goalKey = '';
    memory.nextPathTick = 0;
    memory.reverseUntil = -1;
    memory.nextStuckCheck = tick + 30;
    memory.stuckCount = 0;
    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.targetId = null;

    let hash = 0;
    const idText = String(self.id == null ? '' : self.id);
    for (let i = 0; i < idText.length; i++) {
      hash = (hash * 31 + idText.charCodeAt(i)) | 0;
    }
    memory.strafeDir = (hash & 1) ? 1 : -1;
  }

  function isWallCell(c, r) {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
    const row = grid[r];
    if (!row) return true;
    const t = row[c];
    return t === 1 || t === 2;
  }

  function hitsWall(x, y, radius) {
    if (x - radius < 0 || y - radius < 0 ||
        x + radius > width || y + radius > height) {
      return true;
    }

    const c0 = Math.floor((x - radius) / tileSize);
    const c1 = Math.floor((x + radius) / tileSize);
    const r0 = Math.floor((y - radius) / tileSize);
    const r1 = Math.floor((y + radius) / tileSize);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
        const t = grid[r] && grid[r][c];
        if (t !== 1 && t !== 2) continue;

        const nearestX = clamp(x, c * tileSize, (c + 1) * tileSize);
        const nearestY = clamp(y, r * tileSize, (r + 1) * tileSize);
        const dx = x - nearestX;
        const dy = y - nearestY;
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  function rayClearDistance(x, y, angle, maxDistance, radius) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const steps = Math.max(1, Math.ceil(maxDistance / 6));

    for (let i = 1; i <= steps; i++) {
      const d = maxDistance * i / steps;
      if (hitsWall(x + dx * d, y + dy * d, radius)) {
        return Math.max(0, d - 6);
      }
    }
    return maxDistance;
  }

  function segmentClear(x1, y1, x2, y2, radius) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return !hitsWall(x2, y2, radius);

    const steps = Math.max(1, Math.ceil(distance / 6));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (hitsWall(x1 + dx * t, y1 + dy * t, radius)) return false;
    }
    return true;
  }

  function nearestFreeCell(c, r) {
    c = clamp(c, 0, cols - 1);
    r = clamp(r, 0, rows - 1);
    if (!isWallCell(c, r)) return { c, r };

    for (let ring = 1; ring <= 6; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (!isWallCell(nc, nr)) return { c: nc, r: nr };
        }
      }
    }
    return null;
  }

  function findPath(targetX, targetY) {
    const startC = clamp(Math.floor(self.x / tileSize), 0, cols - 1);
    const startR = clamp(Math.floor(self.y / tileSize), 0, rows - 1);
    const targetC = clamp(Math.floor(targetX / tileSize), 0, cols - 1);
    const targetR = clamp(Math.floor(targetY / tileSize), 0, rows - 1);
    const goal = nearestFreeCell(targetC, targetR);

    if (!goal) return [];

    const startId = startR * cols + startC;
    const goalId = goal.r * cols + goal.c;

    if (startId === goalId) {
      return [{ x: targetX, y: targetY }];
    }

    const totalCells = cols * rows;
    const previous = new Int16Array(totalCells).fill(-2);
    const queue = new Int16Array(totalCells);
    let head = 0;
    let tail = 0;

    previous[startId] = -1;
    queue[tail++] = startId;

    let found = false;

    while (head < tail) {
      const id = queue[head++];
      if (id === goalId) {
        found = true;
        break;
      }

      const c = id % cols;
      const r = (id - c) / cols;

      if (c + 1 < cols) {
        const nid = id + 1;
        if (previous[nid] === -2 && !isWallCell(c + 1, r)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (c - 1 >= 0) {
        const nid = id - 1;
        if (previous[nid] === -2 && !isWallCell(c - 1, r)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (r + 1 < rows) {
        const nid = id + cols;
        if (previous[nid] === -2 && !isWallCell(c, r + 1)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (r - 1 >= 0) {
        const nid = id - cols;
        if (previous[nid] === -2 && !isWallCell(c, r - 1)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
    }

    if (!found || previous[goalId] === -2) return [];

    const path = [];
    let current = goalId;
    let guard = 0;

    while (current !== startId && current >= 0 && guard++ < totalCells) {
      const c = current % cols;
      const r = (current - c) / cols;
      path.push({
        x: (c + 0.5) * tileSize,
        y: (r + 0.5) * tileSize
      });
      current = previous[current];
    }

    path.reverse();
    path.push({ x: targetX, y: targetY });
    return path;
  }

  function pathWaypoint(goalX, goalY, force) {
    const key = Math.floor(goalX / tileSize) + ':' + Math.floor(goalY / tileSize);

    if (
      force ||
      tick >= memory.nextPathTick ||
      memory.goalKey !== key ||
      !memory.path.length
    ) {
      memory.path = findPath(goalX, goalY);
      memory.goalKey = key;
      memory.nextPathTick = tick + 20;
    }

    while (memory.path.length) {
      const p = memory.path[0];
      if (Math.hypot(p.x - self.x, p.y - self.y) < 15) {
        memory.path.shift();
      } else {
        break;
      }
    }

    if (memory.path.length) return memory.path[0];
    return { x: goalX, y: goalY };
  }

  function getBulletDodge() {
    let best = null;

    for (const bullet of state.bullets || []) {
      if (!bullet || bullet.owner === self.id) continue;
      if (
        bullet.team != null &&
        self.team != null &&
        bullet.team === self.team
      ) {
        continue;
      }

      const rx = bullet.x - self.x;
      const ry = bullet.y - self.y;
      const vx = (bullet.vx || 0) - (self.vx || 0);
      const vy = (bullet.vy || 0) - (self.vy || 0);
      const velocitySq = vx * vx + vy * vy;

      let timeToClosest = 0;
      if (velocitySq > 1) {
        timeToClosest = -(rx * vx + ry * vy) / velocitySq;
      }

      if (timeToClosest < 0 || timeToClosest > 0.5) continue;

      const closestX = rx + vx * timeToClosest;
      const closestY = ry + vy * timeToClosest;
      const missDistance = Math.hypot(closestX, closestY);
      const hitDistance = bodyRadius + (bullet.radius || 3) + 9;

      if (missDistance >= hitDistance) continue;

      const bulletAngle = Math.atan2(bullet.vy || 0, bullet.vx || 0);
      const leftAngle = bulletAngle + Math.PI / 2;
      const rightAngle = bulletAngle - Math.PI / 2;
      const leftClear = rayClearDistance(
        self.x, self.y, leftAngle, 48, probeRadius
      );
      const rightClear = rayClearDistance(
        self.x, self.y, rightAngle, 48, probeRadius
      );

      const cross = (bullet.vx || 0) * ry - (bullet.vy || 0) * rx;
      let dodgeAngle;

      if (Math.abs(leftClear - rightClear) < 6) {
        dodgeAngle = cross >= 0 ? leftAngle : rightAngle;
      } else {
        dodgeAngle = leftClear > rightClear ? leftAngle : rightAngle;
      }

      const urgency =
        (1 - timeToClosest / 0.5) +
        (missDistance < hitDistance - 7 ? 0.7 : 0);

      if (!best || urgency > best.urgency) {
        best = { angle: dodgeAngle, urgency };
      }
    }

    return best;
  }

  function chooseTarget() {
    let best = null;

    for (const enemy of state.enemies || []) {
      if (!enemy || enemy.hp <= 0 || enemy.id === self.id) continue;

      const dx = enemy.x - self.x;
      const dy = enemy.y - self.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 760) continue;

      const hasLOS = segmentClear(
        self.x, self.y, enemy.x, enemy.y, 3
      );

      let score =
        distance * (hasLOS ? 0.78 : 1.18) +
        (enemy.hp || 0) * 0.35;

      if (enemy.id === memory.targetId) score -= 40;

      if (!best || score < best.score) {
        best = { enemy, distance, hasLOS, score };
      }
    }

    if (!best) {
      memory.targetId = null;
      return null;
    }

    memory.targetId = best.enemy.id;

    let predictedX = best.enemy.x;
    let predictedY = best.enemy.y;

    for (let i = 0; i < 3; i++) {
      const travelTime =
        Math.hypot(predictedX - self.x, predictedY - self.y) / bulletSpeed;
      predictedX = best.enemy.x + (best.enemy.vx || 0) * travelTime;
      predictedY = best.enemy.y + (best.enemy.vy || 0) * travelTime;
    }

    best.predictedX = predictedX;
    best.predictedY = predictedY;
    best.predictedDistance = Math.hypot(
      predictedX - self.x,
      predictedY - self.y
    );
    best.predictedAngle = Math.atan2(
      predictedY - self.y,
      predictedX - self.x
    );
    best.fireLOS = segmentClear(
      self.x, self.y, predictedX, predictedY, 3
    );

    return best;
  }

  const zone = state.zone;
  let zoneDanger = false;
  let zoneX = width / 2;
  let zoneY = height / 2;

  if (
    zone &&
    zone.active &&
    Number.isFinite(zone.x) &&
    Number.isFinite(zone.y)
  ) {
    zoneX = zone.x;
    zoneY = zone.y;
    const zoneDistance = Math.hypot(self.x - zoneX, self.y - zoneY);
    const safeRadius = (zone.radius || 0) - 26;
    if (zoneDistance > safeRadius) zoneDanger = true;
  }

  function choosePickup() {
    let best = null;

    for (const pickup of state.pickups || []) {
      if (!pickup) continue;

      const distance = Math.hypot(pickup.x - self.x, pickup.y - self.y);
      if (distance > 300) continue;

      let priority = 0;

      if (pickup.type === 'heal') {
        if (self.hp > maxHp * 0.75) continue;
        priority = self.hp < maxHp * 0.45 ? 160 : 90;
      } else if (pickup.type === 'shield') {
        if ((self.shield || 0) >= 1) continue;
        priority = 70;
      } else if (pickup.type === 'rapid') {
        priority = 45;
      } else {
        continue;
      }

      if (
        zone &&
        zone.active &&
        Math.hypot(pickup.x - zoneX, pickup.y - zoneY) >
          (zone.radius || 0) - 18
      ) {
        continue;
      }

      const score = distance - priority;
      if (!best || score < best.score) {
        best = { pickup, distance, score };
      }
    }

    return best;
  }

  const targetInfo = chooseTarget();
  const pickupInfo = choosePickup();
  const dodgeInfo = getBulletDodge();

  let travelAngle = Math.atan2(height / 2 - self.y, width / 2 - self.x);
  let usePath = true;
  let goalX = width / 2;
  let goalY = height / 2;

  const urgentHeal =
    pickupInfo &&
    pickupInfo.pickup.type === 'heal' &&
    self.hp < maxHp * 0.42 &&
    pickupInfo.distance < 260;

  if (dodgeInfo && dodgeInfo.urgency > 1.05) {
    travelAngle = dodgeInfo.angle;
    usePath = false;
  } else if (zoneDanger) {
    goalX = zoneX;
    goalY = zoneY;
    usePath = true;
  } else if (dodgeInfo && dodgeInfo.urgency > 0.72) {
    travelAngle = dodgeInfo.angle;
    usePath = false;
  } else if (urgentHeal) {
    goalX = pickupInfo.pickup.x;
    goalY = pickupInfo.pickup.y;
    usePath = true;
  } else if (targetInfo) {
    const mapIndex = (state.scenario || {}).mapIndex || 0;
    const preferredRange =
      mapIndex === 2 ? 350 :
      mapIndex === 1 ? 215 :
      275;

    const enemy = targetInfo.enemy;
    const distance = targetInfo.distance;

    if (!targetInfo.hasLOS || distance > preferredRange + 75) {
      goalX = targetInfo.predictedX;
      goalY = targetInfo.predictedY;
      usePath = true;
    } else if (distance < preferredRange * 0.62) {
      travelAngle = Math.atan2(self.y - enemy.y, self.x - enemy.x);
      usePath = false;
    } else {
      const ux = (self.x - enemy.x) / (distance || 1);
      const uy = (self.y - enemy.y) / (distance || 1);
      const radial = clamp((preferredRange - distance) / 75, -1, 1);
      let direction = memory.strafeDir;

      let tangentX = -uy * direction;
      let tangentY = ux * direction;
      let moveX = tangentX * 0.9 - ux * radial * 0.8;
      let moveY = tangentY * 0.9 - uy * radial * 0.8;
      let orbitAngle = Math.atan2(moveY, moveX);

      if (rayClearDistance(
        self.x, self.y, orbitAngle, 46, probeRadius
      ) < 24) {
        memory.strafeDir *= -1;
        direction = memory.strafeDir;
        tangentX = -uy * direction;
        tangentY = ux * direction;
        moveX = tangentX * 0.9 - ux * radial * 0.8;
        moveY = tangentY * 0.9 - uy * radial * 0.8;
        orbitAngle = Math.atan2(moveY, moveX);
      }

      travelAngle = orbitAngle;
      usePath = false;
    }
  } else if (pickupInfo) {
    goalX = pickupInfo.pickup.x;
    goalY = pickupInfo.pickup.y;
    usePath = true;
  } else {
    const centerDistance = Math.hypot(
      width / 2 - self.x,
      height / 2 - self.y
    );

    if (centerDistance < 90) {
      const roamAngle = tick * 0.004;
      goalX = width / 2 + Math.cos(roamAngle) * 110;
      goalY = height / 2 + Math.sin(roamAngle) * 110;
    } else {
      goalX = width / 2;
      goalY = height / 2;
    }
    usePath = true;
  }

  if (usePath) {
    const waypoint = pathWaypoint(goalX, goalY, false);
    travelAngle = Math.atan2(
      waypoint.y - self.y,
      waypoint.x - self.x
    );
  }

  function avoidWalls(angle) {
    const lookAhead = 46;
    const clear = rayClearDistance(
      self.x, self.y, angle, lookAhead, probeRadius
    );

    if (clear > lookAhead - 7) return angle;

    const offsets = [
      0.25, -0.25, 0.5, -0.5, 0.85, -0.85,
      1.25, -1.25, 1.75, -1.75, 2.4, -2.4, Math.PI
    ];

    let bestAngle = angle;
    let bestScore = -Infinity;

    for (const offset of offsets) {
      const candidate = angle + offset;
      const candidateClear = rayClearDistance(
        self.x, self.y, candidate, lookAhead, probeRadius
      );

      if (candidateClear < 20) continue;

      const score = candidateClear - Math.abs(offset) * 30;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = candidate;
      }
    }

    return bestAngle;
  }

  travelAngle = avoidWalls(travelAngle);

  function drive(angle) {
    const error = normAngle(angle - self.angle);
    const frontClear = rayClearDistance(
      self.x, self.y, self.angle, 34, probeRadius
    );
    const rearClear = rayClearDistance(
      self.x, self.y, self.angle + Math.PI, 30, probeRadius
    );

    let targetFacing = angle;
    let move = 0;
    let reversing = false;

    if (tick < memory.reverseUntil && rearClear > 24) {
      reversing = true;
    } else if (
      rearClear > 26 &&
      (
        (frontClear < 22 && Math.abs(error) > 0.75) ||
        Math.abs(error) > 2.35
      )
    ) {
      reversing = true;
    }

    if (reversing) {
      targetFacing = angle + Math.PI;
      move = -0.68;
    } else if (Math.abs(error) < 0.38) {
      move = 1;
    } else if (Math.abs(error) < 1.05) {
      move = 0.5;
    } else {
      move = 0;
    }

    const facingError = normAngle(targetFacing - self.angle);
    const turn = clamp(facingError * 2.6, -1, 1);

    return { move, turn };
  }

  const controls = drive(travelAngle);

  if (tick >= memory.nextStuckCheck) {
    const moved = Math.hypot(self.x - memory.lastX, self.y - memory.lastY);

    if (Math.abs(controls.move) > 0.4 && moved < 7) {
      memory.stuckCount++;

      if (memory.stuckCount >= 2) {
        memory.reverseUntil = tick + 32;
        memory.strafeDir *= -1;
        memory.nextPathTick = 0;
        memory.stuckCount = 0;
      }
    } else {
      memory.stuckCount = 0;
    }

    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.nextStuckCheck = tick + 30;
  }

  const turretAngle = Number.isFinite(self.turretAngle)
    ? self.turretAngle
    : self.angle;

  let aimAngle = turretAngle;
  let fire = false;

  if (targetInfo) {
    aimAngle = targetInfo.predictedAngle;

    const aimError = Math.abs(normAngle(aimAngle - turretAngle));
    const targetRadius = targetInfo.enemy.radius || bodyRadius;
    const angularRadius = Math.asin(
      clamp((targetRadius + 3) / Math.max(50, targetInfo.predictedDistance), -1, 1)
    );
    const aimTolerance = Math.max(0.022, angularRadius * 0.82);
    const cooldownReady = (self.cooldown || 0) <= dt * 2.5;

    if (
      cooldownReady &&
      targetInfo.predictedDistance < 680 &&
      targetInfo.fireLOS &&
      aimError < aimTolerance
    ) {
      fire = true;
    }
  } else if (Number.isFinite(travelAngle)) {
    aimAngle = travelAngle;
  }

  return {
    move: controls.move,
    turn: controls.turn,
    aimAngle,
    fire
  };
}

```

请依次写「## 复盘与思考」简述战术依据、问题与改进计划，可写「## 战术笔记」整体更新长期备忘，再写「## 赛后发言」给同场选手和观众的 1～2 句公开发言。最后用完整的 ```javascript 代码块给出独立控制器，省略补丁和外部依赖。