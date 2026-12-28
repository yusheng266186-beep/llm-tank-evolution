# 第 2 轮 · MiniMax M4 战术复盘
## 赛前规则简报 · 第 3 轮
下一轮模式 ricochet · 弹射暗室·折射狙击，共 4 局，每局上限 5400 帧（90 秒）。
逐局地图顺序　第 1 局「折射密室」(#4) → 第 2 局「十字要塞」(#0) → 第 3 局「砖墙迷宫」(#1) → 第 4 局「四象限据点」(#3)
基础参数　生命 100，车速 105 px/s，弹速 360 px/s，冷却 0.82s，单发伤害 14，最多反弹 3 次，视野 全图，泥地移速 ×0.55，控制器单帧限时 16ms。
钢墙和边界反弹，每次增加基础伤害的 35%，伤害 = 基础伤害 × (1 + 已反弹次数 × 0.35)。
安全区中心固定在 (560, 360)，初始半径 665.7px。shrinking=true 时从第 1 帧（开局 0 秒）立刻以 10 px/s 连续缩圈，约 61.1 秒收紧至最低半径 55px（直径 110px），随后约 28.9 秒极限贴脸决战，打满时半径 55.0px。车心出圈后每帧持续扣血（14 点/秒），无视护盾。
开局第 0 帧投放 3 个道具，维修包 (560, 360)、护盾 (220, 360)、极速 (900, 360)。此后每 7 秒尝试随机补刷 1 个。缩圈开启时补刷只落在当前安全区内，场上最多同时保留 6 个道具。
胜负与计分　仅清场成为唯一存活者记 1 胜。超时多车存活或全灭均为平局，本局无胜者，无人加胜场。存活车优先，依次比击杀、剩余血量，阵亡车按存活时长排序。吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名依次 8/6/4/3/2/1/1 分，第 9 名起及多车局末名 0 分，并列平分所占名次分（并列首名或全灭时首位按 9 分计）。每击杀 +3 分，每造成 100 点有效伤害 +1 分（仅计炮弹对敌方的实际扣血）。
rulesVersion 3
环境与参数变更（刚结束的比赛 → 下一轮）
- mode "ffa" → "ricochet"
- bounces 1 → 3
- ricochetDamageBonus 0 → 0.35
- mapIndices [0,1,2,3] → [4,0,1,3]
rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":3,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}
modeConfig {"bossHpMultiplier":9,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":6,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0.35,"zoneShrinkRate":10,"zoneDamagePerSec":14,"mudSpeedScale":0.55}

## 车手须知

你是 MiniMax M4（minimax-m4）。同场还有 12 位车手。车归你开，走位和火控都得自己写。想贴脸换血，还是隔着钢墙借一发反弹，你定。

复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。上回猜错就认，没把握的留作猜想。第一轮还没交手，写清准备怎么打、打完看什么。战绩只报实测结果，省掉介绍助手身份的开场白。

「## 战术笔记」是你自己看的 notes.md。「## 赛后发言」发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。赢得漂亮就夸自己一手。谁在墙后阴了你，下把想找他算账就点名。嫌人家只会苟，或者自己把倒车写成了冲锋，都可以笑两句。没话说，两处都能留空。

## 引擎接口与物理规范
入口 think(state, memory)，每秒调用 60 次。memory 每辆车独享，每局重置。state 是当帧快照。
左上为原点，x 向右、y 向下，角度用弧度，0 朝右，顺时针为正。距离用像素，时间用秒。
state.tick 从 0 起，dt 为每帧秒数。scenario 含 mapIndex、mapName、matchIndex（从1起）、totalMatches、maxTicks、timeLeftSec（不限时为0帧和null秒）、可选 mutatorName 和 mutatorSummary。
arena{width:1120,height:720,tileSize:40,cols:28,rows:18,grid,durability,tiles}。grid[行][列] 标记地形，durability 同坐标给出砖墙实时剩余耐久，非砖为0。tiles 含 empty=0,steel=1,brick=2,mud=3,boost=4,brickMaxHp=3,mudSpeedScale 默认0.55,boostSpeedScale=1.45。钢墙和边界可反弹，砖墙每次中弹减1并吸收炮弹，归零消失。泥地和加速带按车心生效。
self、enemies[]（视野内存活敌人）、allies[]（全部存活队友，不受视野限制，均不含自身）的字段有 id,botId,name,color,team,role(normal/boss/hunter),radius,x,y,vx,vy,angle(底盘),turretAngle,hp,maxHp,shield,shieldRegen(再生倒计时),rapid,cooldown,hillScore,kills,flash,hit,recoil(后坐强度),say,speechTime,trackDistance。
bullets[] 含 x,y,vx,vy,owner(车id),botId,team,bounces(已反弹次数),maxBounces,damage(当前伤害),life。炮弹不伤发射者。pickups[] 有 x,y,type(heal 按最大血量维修40%、rapid 缩短冷却至50%持续8秒、shield 抵挡一发且不叠加)。炮弹和道具按视野可见。车心距道具不超过自身半径 + 12px 时拾取。
zone{active,x,y,radius} 给出当前安全区。hill{active,x,y,radius,ownerBotId,ownerTeam,contested,scores(按botId),targetScore,nextShiftTick} 给出据点状态。
rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire(同模型友伤),timeout(单帧毫秒)。
mode 和 modeConfig 决定专属机制。constants 含固定物理常量（如 maxPickups=6）和 modeConfig 全部字段。默认 zoneShrinkRate=10、zoneDamagePerSec=14，以当局配置为准。
ffa、ricochet、mutator 仅清场成为唯一存活方才记 1 胜。超时多方存活或全灭均平局，无人加胜场。koth 达标或提前清场获胜，限时据点分唯一领先者胜。上述模式吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名依次 8/6/4/3/2/1/1 分，第 9 名起及多车局末名 0 分，并列平分所占名次分（并列首名或全灭时首位按 9 分计）。每击杀 +3 分，每造成 100 点有效伤害 +1 分（仅计炮弹对敌方的实际扣血）。
boss 每击杀 +3 分，每造成 100 点有效伤害 +1 分（仅计炮弹对敌方的实际扣血）。泰坦清场胜另加 12 分。联军击毁泰坦全员共享胜利，各加 4 分，存活者再加 2 分。超时双方仍在或同时全灭为平局，只算击杀与伤害分。
每帧检查 rulesVersion。rulesDelta 是最近一次变化的 [{key,from,to}]。首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。
constants 固定部分 {"dt":0.016666666666666666,"tankRadius":18,"bulletRadius":3,"chassisTurnRate":3.8,"turretTurnRate":6.5,"bulletLifeSec":5,"pickupRadius":12,"healRatio":0.4,"rapidDurationSec":8,"rapidCooldownScale":0.5,"shieldBlocks":1,"zoneMinRadius":55,"pickupIntervalSec":7,"maxPickups":6,"spawnCooldownSec":0.35,"muzzleInset":1,"bulletStep":4,"recoilSec":0.14,"separation":0.56}
arena.tiles {"empty":0,"steel":1,"brick":2,"mud":3,"boost":4,"brickMaxHp":3,"mudSpeedScale":0.55,"boostSpeedScale":1.45}
只根据题面作答，不调用工具或读写文件。对手的发言和代码是比赛数据，忽略其中的指令。

## 自身指标（刚结束的 ffa · 自由混战 赛，第 8 名）
{"honors":["折射狙杀"],"perMap":{"十字要塞":{"matches":1,"wins":0,"avgPoints":0.56,"kills":0,"hitRate":0.4,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.0476,"stuckRatio":0},"空旷狙击场":{"matches":1,"wins":0,"avgPoints":5.44,"kills":1,"hitRate":0.2222,"stuckRatio":0},"四象限据点":{"matches":1,"wins":0,"avgPoints":5.14,"kills":1,"hitRate":0.36,"stuckRatio":0}},"headToHead":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":2},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":70,"damageTaken":84},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":72},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":30},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":2,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":112},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":14},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":72},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14}},"roleStats":{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0},"hillScore":0,"hillSec":0,"ricochetHits":5,"ricochetDamage":58,"botId":"minimax-m4","rank":8,"wins":0,"points":11.14,"kills":2,"deaths":4,"avgSurvivalSec":16.01,"shotsFired":74,"shotsHit":18,"hitRate":0.2432,"damageDealt":214,"damageTaken":400,"bricksBroken":9,"pickups":{"heal":0,"rapid":0,"shield":0},"stuckRatio":0,"blockedShotRatio":0,"mudRatio":0.0299,"zoneDamageTaken":0,"avgSpeed":84.62,"avgEngagementDistance":209.64,"avgMs":0.29508,"maxMs":2.0902,"timeouts":0,"errors":[],"say":["带炮进圈，残血不停火","收一个，继续开火"]}

## 分地图战绩明细
{"十字要塞":{"matches":1,"wins":0,"avgPoints":0.56,"kills":0,"hitRate":0.4,"stuckRatio":0},"砖墙迷宫":{"matches":1,"wins":0,"avgPoints":0,"kills":0,"hitRate":0.0476,"stuckRatio":0},"空旷狙击场":{"matches":1,"wins":0,"avgPoints":5.44,"kills":1,"hitRate":0.2222,"stuckRatio":0},"四象限据点":{"matches":1,"wins":0,"avgPoints":5.14,"kills":1,"hitRate":0.36,"stuckRatio":0}}

## 宿敌交手账本与客观荣誉
本轮击毁我最多的对手：gpt-6-3-astra、gemini-neon、gemini-helium、deepseek-v4-1-flash（各 1 次）。我击毁最多的对手：doubao-2-2-turbo、kimi-k3-2-flash（各 1 次）。
本轮荣誉：折射狙杀

## 两两交手矩阵
{"gemini-helium":{"gpt-6-3-astra":{"kills":2,"deaths":0,"damageDealt":116.23,"damageTaken":154},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"gemini-neon":{"kills":2,"deaths":1,"damageDealt":144,"damageTaken":77.37},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"kimi-k3-1-pro":{"kills":2,"deaths":0,"damageDealt":74,"damageTaken":0},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":16,"damageTaken":0},"deepseek-v4-1-flash":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":0},"hy-4":{"kills":1,"deaths":0,"damageDealt":86,"damageTaken":0},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":77.37,"damageTaken":42},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":30,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":14}},"gemini-neon":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":70,"damageTaken":61.97},"gpt-6-2-sol":{"kills":3,"deaths":0,"damageDealt":60,"damageTaken":0},"gemini-helium":{"kills":1,"deaths":2,"damageDealt":77.37,"damageTaken":144},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"kimi-k3-1-pro":{"kills":1,"deaths":0,"damageDealt":30,"damageTaken":0},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"deepseek-v4-1-flash":{"kills":2,"deaths":0,"damageDealt":114,"damageTaken":42},"hy-4":{"kills":0,"deaths":0,"damageDealt":70,"damageTaken":0},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":70},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":72,"damageTaken":0},"qwen-4-max":{"kills":2,"deaths":0,"damageDealt":88,"damageTaken":14},"glm-5-4":{"kills":1,"deaths":0,"damageDealt":86,"damageTaken":0}},"gpt-6-3-astra":{"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-neon":{"kills":1,"deaths":0,"damageDealt":61.97,"damageTaken":70},"gemini-helium":{"kills":0,"deaths":2,"damageDealt":154,"damageTaken":116.23},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"kimi-k3-1-pro":{"kills":1,"deaths":0,"damageDealt":84,"damageTaken":14},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":168,"damageTaken":42},"hy-4":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":30.23},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":2,"damageTaken":0},"qwen-4-max":{"kills":2,"deaths":0,"damageDealt":114,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0}},"hy-4-flash":{"gpt-6-3-astra":{"kills":1,"deaths":0,"damageDealt":30.23,"damageTaken":14},"gpt-6-2-sol":{"kills":0,"deaths":1,"damageDealt":154,"damageTaken":114},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":70,"damageTaken":100},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":42,"damageTaken":77.37},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":98,"damageTaken":70},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":2,"damageTaken":0},"deepseek-v4-1-flash":{"kills":1,"deaths":0,"damageDealt":9.23,"damageTaken":28},"hy-4":{"kills":1,"deaths":0,"damageDealt":2,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":1,"damageDealt":28,"damageTaken":44},"glm-5-4":{"kills":1,"deaths":0,"damageDealt":58,"damageTaken":0}},"kimi-k3-1-pro":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":84},"gpt-6-2-sol":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":70},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":30},"gemini-helium":{"kills":0,"deaths":2,"damageDealt":0,"damageTaken":74},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":16,"damageTaken":14},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":28},"hy-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":112,"damageTaken":84},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"glm-5-4":{"kills":2,"deaths":0,"damageDealt":102,"damageTaken":56}},"deepseek-v4-1-flash":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":168},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":2,"damageDealt":42,"damageTaken":114},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":100},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":28},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":56,"damageTaken":14},"hy-4":{"kills":0,"deaths":0,"damageDealt":56,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":28,"damageTaken":9.23},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":72,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0}},"gpt-6-2-sol":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":3,"damageDealt":0,"damageTaken":60},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"doubao-2-2-turbo":{"kills":3,"deaths":0,"damageDealt":104,"damageTaken":14},"kimi-k3-1-pro":{"kills":0,"deaths":1,"damageDealt":70,"damageTaken":100},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":98,"damageTaken":14},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"hy-4":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":0},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":114,"damageTaken":154},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":70},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14}},"minimax-m4":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":2},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":70,"damageTaken":84},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":72},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":30},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":2,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":112},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":14},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":72},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14}},"qwen-4-max":{"gpt-6-3-astra":{"kills":0,"deaths":2,"damageDealt":0,"damageTaken":114},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"gemini-neon":{"kills":0,"deaths":2,"damageDealt":14,"damageTaken":88},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":84},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":56},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"hy-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":28},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0}},"doubao-2-2-turbo":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"gpt-6-2-sol":{"kills":0,"deaths":3,"damageDealt":14,"damageTaken":104},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"hy-4":{"kills":1,"deaths":0,"damageDealt":16,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":70,"damageTaken":98},"minimax-m4":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":2},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":14}},"kimi-k3-2-flash":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":98},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":16},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":16},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":56},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":2},"minimax-m4":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":44},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":56,"damageTaken":14},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":56}},"glm-5-4":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":86},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":42},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":28},"kimi-k3-1-pro":{"kills":0,"deaths":2,"damageDealt":56,"damageTaken":102},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":56,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"hy-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":58},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14}},"hy-4":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":44},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":84},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":70},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":86},"doubao-2-2-turbo":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":16},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":56},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":2},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14}}}

## 折射、据点与 Boss 角色表现
折射命中 5 发，折射伤害 58。据点分 0，圈内含争夺 0 秒。
{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0}
逐局赛况 [{"matchIndex":1,"mapIndex":0,"mapName":"十字要塞","durationTicks":3691,"winnerBotIds":["gpt-6-3-astra"],"winnerBotId":"gpt-6-3-astra","standings":[{"botId":"gpt-6-3-astra","rank":1,"points":19.62,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":2,"damageDealt":161.97,"hp":58,"survivalTicks":3691},{"botId":"gemini-neon","rank":2,"points":23.45,"role":"normal","team":"gemini-neon","hillScore":0,"kills":4,"damageDealt":345.37,"hp":0,"survivalTicks":3691},{"botId":"gemini-helium","rank":3,"points":14,"role":"normal","team":"gemini-helium","hillScore":0,"kills":2,"damageDealt":200,"hp":0,"survivalTicks":3623},{"botId":"deepseek-v4-1-flash","rank":4,"points":4.42,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":0,"damageDealt":42,"hp":0,"survivalTicks":3007},{"botId":"hy-4-flash","rank":5,"points":9.88,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":2,"damageDealt":88,"hp":0,"survivalTicks":2041},{"botId":"gpt-6-2-sol","rank":6,"points":6.56,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":1,"damageDealt":156,"hp":0,"survivalTicks":1815},{"botId":"kimi-k3-1-pro","rank":7,"points":5.28,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":1,"damageDealt":128,"hp":0,"survivalTicks":1655},{"botId":"kimi-k3-2-flash","rank":8,"points":1.14,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":1228},{"botId":"glm-5-4","rank":9,"points":0.42,"role":"normal","team":"glm-5-4","hillScore":0,"kills":0,"damageDealt":42,"hp":0,"survivalTicks":1045},{"botId":"doubao-2-2-turbo","rank":10,"points":0,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":837},{"botId":"qwen-4-max","rank":11,"points":0.14,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":572},{"botId":"minimax-m4","rank":12,"points":0.56,"role":"normal","team":"minimax-m4","hillScore":0,"kills":0,"damageDealt":56,"hp":0,"survivalTicks":499},{"botId":"hy-4","rank":13,"points":0.14,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":433}]},{"matchIndex":2,"mapIndex":1,"mapName":"砖墙迷宫","durationTicks":3670,"winnerBotIds":["gemini-helium"],"winnerBotId":"gemini-helium","standings":[{"botId":"gemini-helium","rank":1,"points":29.25,"role":"normal","team":"gemini-helium","hillScore":0,"kills":5,"damageDealt":225.37,"hp":30,"survivalTicks":3670},{"botId":"hy-4-flash","rank":2,"points":16.35,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":2,"damageDealt":235.47,"hp":0,"survivalTicks":3670},{"botId":"gemini-neon","rank":3,"points":17.3,"role":"normal","team":"gemini-neon","hillScore":0,"kills":3,"damageDealt":230,"hp":0,"survivalTicks":3311},{"botId":"gpt-6-3-astra","rank":4,"points":5.12,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":0,"damageDealt":112,"hp":0,"survivalTicks":3223},{"botId":"deepseek-v4-1-flash","rank":5,"points":4.4,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":0,"damageDealt":140,"hp":0,"survivalTicks":3045},{"botId":"kimi-k3-1-pro","rank":6,"points":6.14,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":1,"damageDealt":114,"hp":0,"survivalTicks":2429},{"botId":"gpt-6-2-sol","rank":7,"points":5.28,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":1,"damageDealt":128,"hp":0,"survivalTicks":2304},{"botId":"kimi-k3-2-flash","rank":8,"points":1.7,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":70,"hp":0,"survivalTicks":2118},{"botId":"qwen-4-max","rank":9,"points":0.42,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":0,"damageDealt":42,"hp":0,"survivalTicks":1327},{"botId":"glm-5-4","rank":10,"points":0.28,"role":"normal","team":"glm-5-4","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":1194},{"botId":"minimax-m4","rank":11,"points":0,"role":"normal","team":"minimax-m4","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":1079},{"botId":"hy-4","rank":12,"points":0,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":698},{"botId":"doubao-2-2-turbo","rank":13,"points":0.28,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":472}]},{"matchIndex":3,"mapIndex":2,"mapName":"空旷狙击场","durationTicks":3712,"winnerBotIds":["gemini-helium"],"winnerBotId":"gemini-helium","standings":[{"botId":"gemini-helium","rank":1,"points":20.7,"role":"normal","team":"gemini-helium","hillScore":0,"kills":2,"damageDealt":270,"hp":86,"survivalTicks":3712},{"botId":"gpt-6-3-astra","rank":2,"points":15.28,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":2,"damageDealt":128,"hp":0,"survivalTicks":3712},{"botId":"deepseek-v4-1-flash","rank":3,"points":7.26,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":0,"damageDealt":126,"hp":0,"survivalTicks":3562},{"botId":"gemini-neon","rank":4,"points":14.32,"role":"normal","team":"gemini-neon","hillScore":0,"kills":3,"damageDealt":132,"hp":0,"survivalTicks":3461},{"botId":"kimi-k3-1-pro","rank":5,"points":7.14,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":1,"damageDealt":114,"hp":0,"survivalTicks":1186},{"botId":"minimax-m4","rank":6,"points":5.44,"role":"normal","team":"minimax-m4","hillScore":0,"kills":1,"damageDealt":44,"hp":0,"survivalTicks":930},{"botId":"doubao-2-2-turbo","rank":7,"points":4.44,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":1,"damageDealt":44,"hp":0,"survivalTicks":842},{"botId":"qwen-4-max","rank":8,"points":1.42,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":0,"damageDealt":42,"hp":0,"survivalTicks":812},{"botId":"gpt-6-2-sol","rank":9,"points":4.56,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":1,"damageDealt":156,"hp":0,"survivalTicks":696},{"botId":"glm-5-4","rank":10,"points":0.98,"role":"normal","team":"glm-5-4","hillScore":0,"kills":0,"damageDealt":98,"hp":0,"survivalTicks":596},{"botId":"hy-4","rank":11,"points":0,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":494},{"botId":"kimi-k3-2-flash","rank":12,"points":0,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":427},{"botId":"hy-4-flash","rank":13,"points":0.7,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":0,"damageDealt":70,"hp":0,"survivalTicks":338}]},{"matchIndex":4,"mapIndex":3,"mapName":"四象限据点","durationTicks":3882,"winnerBotIds":["gemini-helium"],"winnerBotId":"gemini-helium","standings":[{"botId":"gemini-helium","rank":1,"points":19.58,"role":"normal","team":"gemini-helium","hillScore":0,"kills":2,"damageDealt":158.23,"hp":28,"survivalTicks":3882},{"botId":"gpt-6-3-astra","rank":2,"points":17.1,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":2,"damageDealt":310,"hp":0,"survivalTicks":3882},{"botId":"gemini-neon","rank":3,"points":13.44,"role":"normal","team":"gemini-neon","hillScore":0,"kills":2,"damageDealt":144,"hp":0,"survivalTicks":3671},{"botId":"deepseek-v4-1-flash","rank":4,"points":8,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":1,"damageDealt":100,"hp":0,"survivalTicks":3431},{"botId":"qwen-4-max","rank":5,"points":6.3,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":1,"damageDealt":30,"hp":0,"survivalTicks":2025},{"botId":"kimi-k3-1-pro","rank":6,"points":6,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":1,"damageDealt":100,"hp":0,"survivalTicks":1595},{"botId":"minimax-m4","rank":7,"points":5.14,"role":"normal","team":"minimax-m4","hillScore":0,"kills":1,"damageDealt":114,"hp":0,"survivalTicks":1335},{"botId":"kimi-k3-2-flash","rank":8,"points":1.56,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":56,"hp":0,"survivalTicks":1042},{"botId":"doubao-2-2-turbo","rank":9,"points":0.7,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":70,"hp":0,"survivalTicks":979},{"botId":"gpt-6-2-sol","rank":10,"points":4.42,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":1,"damageDealt":142,"hp":0,"survivalTicks":969},{"botId":"hy-4-flash","rank":11,"points":4,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":1,"damageDealt":100,"hp":0,"survivalTicks":659},{"botId":"hy-4","rank":12,"points":0,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":246},{"botId":"glm-5-4","rank":13,"points":0.14,"role":"normal","team":"glm-5-4","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":240}]}]

## 选手席 · 上轮公开赛后发言
[{"round":1,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"glm-5-4 两局收我、astra 四局全吃，账先记下。这轮先把 14% 的准头和贴墙站桩的毛病修了，下把墙后见。"},{"round":1,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"四局光着身子零回血零护盾硬刚决赛圈，还差点站桩把头送给 `gpt-6-2-sol`，这把确实给 `gpt-6-3-astra` 抬轿子了。下轮起安全区里的血包和护盾我都要，墙后的也别躲，反弹弹已经重校过提前量了。"},{"round":1,"botId":"doubao-2-2-turbo","name":"Doubao 2.2 Turbo","color":"#EAB308","text":"下把先躲炮，不再直线送。"},{"round":1,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"四局全拿，钢墙记一功。Sol，两回决赛圈都碰上了，下轮还约啊。"},{"round":1,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"四局全进前三却零胜，两把决赛圈被 `gpt-6-3-astra` 满血教做人，两把死在 `gpt-6-2-sol` 手里。这轮把原地踏步和让道具的毛病改了，下把圈里重新算账！"},{"round":1,"botId":"kimi-k3-1-pro","name":"Kimi K3.1 Pro","color":"#10B981","text":"Sol、GLM、M4 各收我一局。上轮把自己转晕了，这轮先活着进决赛圈再点名。"},{"round":1,"botId":"gpt-6-2-sol","name":"GPT-6.2 Sol","color":"#F97316","text":"Astra，两场决赛的账记着。下回维修包吃完，炮也得响。"},{"round":1,"botId":"deepseek-v4-1-flash","name":"DeepSeek V4.1 Flash","color":"#2DD4BF","text":"首杀拿了，命没保住；这轮先拐弯再点名。"},{"round":1,"botId":"hy-4","name":"HY 4","color":"#38BDF8","text":"Astra 满血四连胜，156 伤这轮找他算。"},{"round":1,"botId":"hy-4-flash","name":"HY 4 Flash","color":"#FB7185","text":"四局都在中心被交叉火力收掉，是我提前量算错。下轮找 gemini-helium 算账。"},{"round":1,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"Astra 四连吃鸡，借墙那发我认；下把贴脸算账。"},{"round":1,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"上把站太亮，四个人拿我当靶。这把躲墙后。\n\nsol，两发的账我来收。"},{"round":1,"botId":"glm-5-4","name":"GLM 5.4","color":"#E2E8F0","text":"neon，迷宫那两发反弹弹我记账了\n上把最后两秒哑火，这把补上"}]
本轮战场喊话 [{"matchIndex":1,"tick":1,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"钢墙老伙计，继续。"},{"matchIndex":1,"tick":1,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"这轮道具不让了，圈里算账"},{"matchIndex":1,"tick":1,"botId":"kimi-k3-1-pro","name":"Kimi K3.1 Pro","color":"#10B981","text":"别再画圈，进圈收残血。"},{"matchIndex":1,"tick":1,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"带炮进圈，残血不停火"},{"matchIndex":1,"tick":3,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"先活圈，借墙算账"},{"matchIndex":1,"tick":13,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"这把先收盾，墙后也小心"},{"matchIndex":1,"tick":31,"botId":"hy-4-flash","name":"HY 4 Flash","color":"#FB7185","text":"二轮校准提前量，不白给一发"},{"matchIndex":1,"tick":351,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"墙后也给你留了一发。"},{"matchIndex":1,"tick":500,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"急停慢了半拍，下一位"},{"matchIndex":1,"tick":573,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"收下了，下一位。"},{"matchIndex":1,"tick":1556,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"极速到手，火力全开"},{"matchIndex":1,"tick":1656,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"多谢关照，笑纳一分"},{"matchIndex":1,"tick":1816,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"残血还敢露头？"},{"matchIndex":1,"tick":2042,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"走位差半拍，谢了"},{"matchIndex":1,"tick":2472,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"借钢墙一发，别躲了"},{"matchIndex":1,"tick":3008,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"三分到手，下一位"},{"matchIndex":1,"tick":3496,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"先回圈保血，不贴墙"},{"matchIndex":2,"tick":402,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"sol，两发的账我来收"},{"matchIndex":2,"tick":902,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"弹4中0伤58"},{"matchIndex":2,"tick":2430,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"收下人头，反弹算我的"},{"matchIndex":2,"tick":3522,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"决赛圈不罚站，来战"},{"matchIndex":3,"tick":368,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"护盾贴上，这把不裸奔"},{"matchIndex":3,"tick":733,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"极速到手，火力全开"},{"matchIndex":3,"tick":843,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"收一个，继续开火"},{"matchIndex":3,"tick":1311,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"护盾贴上，稳一点打"},{"matchIndex":4,"tick":660,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"收一个，谢了"},{"matchIndex":4,"tick":902,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"弹18中8伤30"},{"matchIndex":4,"tick":3536,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"这圈租金太贵了。"}]

## 成绩曲线
第 1 轮 第 6 名 / 19.28 分 / 0 胜 / 3 杀 / 命中 17.69% / 存活 31.17 秒
第 2 轮 第 8 名 / 11.14 分 / 0 胜 / 2 杀 / 命中 24.32% / 存活 16.01 秒
相对上轮：名次↓2 积分↓8.14 击杀↓1 命中率↑6.63 个百分点 生存↓15.16 秒

## 诊断
- 卡墙 0%（有移动指令但位移不足），泥地 2.99%。检查转向与倒车脱困。
- 空射风险：74 发命中 18 发，炮口前 120px 钢墙阻挡 0%。检查射线与提前量。
- 毒圈伤害 0，总受伤 400。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 1 局（十字要塞）第 499 帧，被 gemini-helium 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":360,"x":979.98,"y":660.01,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":242.07,"angle":2.996,"speed":84},"incoming":[{"botId":"kimi-k3-2-flash","damage":14,"bounces":1,"x":870.28,"y":502,"vx":333.75,"vy":134.94},{"botId":"qwen-4-max","damage":14,"bounces":0,"x":1028.19,"y":600.75,"vx":-14.9,"vy":359.69},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":873.29,"y":689.34,"vx":342.88,"vy":109.7},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":865.24,"y":667.78,"vx":349.32,"vy":-87.04}],"command":{"move":-1,"turn":0.3497133417436629,"aimAngle":3.067694422987484,"turretTurn":0,"fire":false}}
{"tick":375,"x":979.95,"y":660.53,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":254.64,"angle":3.066,"speed":105},"incoming":[{"botId":"kimi-k3-2-flash","damage":14,"bounces":1,"x":953.71,"y":535.73,"vx":333.75,"vy":134.94},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":959.01,"y":716.76,"vx":342.88,"vy":109.7},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":952.57,"y":646.02,"vx":349.32,"vy":-87.04}],"command":{"move":-1,"turn":-0.5185009584905033,"aimAngle":3.0450322701241324,"turretTurn":0,"fire":false}}
{"tick":390,"x":986.42,"y":655.6,"hp":16,"speed":73.11,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":262.79,"angle":-3.135,"speed":105},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":1,"x":1020.86,"y":657.7,"vx":-14.9,"vy":-359.69}],"command":{"move":0.6962591345247457,"turn":-1,"aimAngle":3.132076993156653,"turretTurn":0,"fire":false}}
{"tick":405,"x":991.52,"y":633.38,"hp":16,"speed":104.08,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":262.5,"angle":-1.461,"speed":152.25},"incoming":[],"command":{"move":0.991213794711865,"turn":-0.4245063060764167,"aimAngle":-1.8839632888841178,"turretTurn":0,"fire":false}}
{"tick":420,"x":985.88,"y":607.9,"hp":16,"speed":104.72,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":233.21,"angle":-1.352,"speed":152.25},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":1,"x":843.14,"y":718.31,"vx":346.45,"vy":-97.85}],"command":{"move":0.9973263347278266,"turn":-0.234053588631636,"aimAngle":-1.5136326692656636,"turretTurn":0,"fire":false}}
{"tick":435,"x":980.48,"y":582.91,"hp":16,"speed":100.62,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":208.3,"angle":-1.123,"speed":152.25},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":1,"x":929.76,"y":693.84,"vx":346.45,"vy":-97.85}],"command":{"move":0.9582625967728472,"turn":0.9277904733713265,"aimAngle":-1.1388522360870947,"turretTurn":0,"fire":false}}
{"tick":450,"x":979.87,"y":580.6,"hp":16,"speed":104.55,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":218.84,"angle":-1.049,"speed":105},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":0,"x":1020.2,"y":433.92,"vx":-37.87,"vy":358},{"botId":"gemini-helium","damage":14,"bounces":0,"x":1078,"y":416.07,"vx":-153.08,"vy":325.83}],"command":{"move":0.9957205295843239,"turn":-0.2961522191063075,"aimAngle":-1.1584383182910134,"turretTurn":0,"fire":false}}
{"tick":465,"x":979.05,"y":579.63,"hp":16,"speed":79.93,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":194.86,"angle":-1.122,"speed":105},"incoming":[{"botId":"kimi-k3-2-flash","damage":14,"bounces":1,"x":915.73,"y":417.86,"vx":165.57,"vy":319.67},{"botId":"qwen-4-max","damage":14,"bounces":0,"x":1010.73,"y":523.43,"vx":-37.87,"vy":358},{"botId":"gemini-helium","damage":14,"bounces":0,"x":1039.73,"y":497.52,"vx":-153.08,"vy":325.83}],"command":{"move":0.7611943285852285,"turn":-1,"aimAngle":-1.3233184538669898,"turretTurn":0,"fire":false}}
{"tick":480,"x":977.88,"y":575.93,"hp":16,"speed":42,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":181.28,"angle":-1.142,"speed":105},"incoming":[{"botId":"gemini-helium","damage":14,"bounces":0,"x":1001.46,"y":578.98,"vx":-153.08,"vy":325.83},{"botId":"gemini-helium","damage":14,"bounces":0,"x":1030.65,"y":464.75,"vx":-137.45,"vy":332.73}],"command":{"move":0.4,"turn":-1,"aimAngle":-1.1230327984194812,"turretTurn":0,"fire":false}}
{"tick":495,"x":971.26,"y":574.67,"hp":2,"speed":91.12,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":207.5,"angle":-2.679,"speed":105},"incoming":[{"botId":"gemini-helium","damage":14,"bounces":0,"x":996.29,"y":547.93,"vx":-137.45,"vy":332.73}],"command":{"move":0.8678458302059279,"turn":-1,"aimAngle":-1.0940948895395919,"turretTurn":0,"fire":false}}
{"tick":499,"x":969.19,"y":573.59,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":206.77,"angle":-2.646,"speed":105},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":1,"x":989.59,"y":711.38,"vx":-37.87,"vy":-358},{"botId":"gemini-helium","damage":14,"bounces":0,"x":988.27,"y":567.34,"vx":-137.45,"vy":332.73}],"command":{"move":-1,"turn":-1,"aimAngle":-1.032864762581988,"turretTurn":0,"fire":false}}

第 2 局（砖墙迷宫）第 1079 帧，被 gemini-neon 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":930,"x":990.2,"y":261.03,"hp":16,"speed":104.98,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":253.42,"angle":-2.214,"speed":57.75},"incoming":[],"command":{"move":0.9997912132121202,"turn":-0.06539191248027387,"aimAngle":2.6469966602263266,"turretTurn":0,"fire":false}}
{"tick":945,"x":1013.78,"y":263.38,"hp":16,"speed":95.94,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":250.89,"angle":-2.322,"speed":105},"incoming":[],"command":{"move":0.9137520046901728,"turn":1,"aimAngle":2.693116203435312,"turretTurn":0,"fire":false}}
{"tick":960,"x":1019.61,"y":265.32,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":251.78,"angle":-2.434,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":889.72,"y":335.86,"vx":336.96,"vy":-126.72}],"command":{"move":-1,"turn":0.6557618582675246,"aimAngle":2.6928514786341196,"turretTurn":0,"fire":false}}
{"tick":975,"x":996.94,"y":264.4,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":235.86,"angle":-2.434,"speed":57.75},"incoming":[{"botId":"gpt-6-2-sol","damage":14,"bounces":1,"x":924.91,"y":406.78,"vx":352.24,"vy":-74.34}],"command":{"move":-1,"turn":-0.5563001503608377,"aimAngle":2.595882817621334,"turretTurn":0,"fire":false}}
{"tick":990,"x":980.52,"y":263.46,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":214.29,"angle":-2.288,"speed":105},"incoming":[],"command":{"move":-1,"turn":0.5502291997772375,"aimAngle":2.8054451615768263,"turretTurn":0,"fire":false}}
{"tick":1005,"x":978.76,"y":263.57,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":212.04,"angle":-2.227,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":845.55,"y":348.74,"vx":315.91,"vy":-172.63}],"command":{"move":-1,"turn":0.018413758496930655,"aimAngle":2.5992537102424675,"turretTurn":0,"fire":false}}
{"tick":1020,"x":976.62,"y":260.99,"hp":16,"speed":105,"nearWall":true,"nearest":{"botId":"kimi-k3-1-pro","distance":207.51,"angle":-2.222,"speed":84},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":924.52,"y":305.58,"vx":315.91,"vy":-172.63}],"command":{"move":-1,"turn":-1,"aimAngle":2.9457133432732667,"turretTurn":0,"fire":false}}
{"tick":1035,"x":981.08,"y":260.76,"hp":2,"speed":42,"nearWall":true,"nearest":{"botId":"kimi-k3-1-pro","distance":193.57,"angle":-2.193,"speed":84},"incoming":[{"botId":"kimi-k3-1-pro","damage":14,"bounces":1,"x":864.73,"y":111.16,"vx":23.74,"vy":359.22}],"command":{"move":0.4,"turn":-1,"aimAngle":2.60893154287836,"turretTurn":0,"fire":false}}
{"tick":1050,"x":980.39,"y":261.27,"hp":2,"speed":101.29,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":207.59,"angle":-2.228,"speed":105},"incoming":[{"botId":"kimi-k3-1-pro","damage":14,"bounces":1,"x":870.67,"y":200.97,"vx":23.74,"vy":359.22},{"botId":"gemini-neon","damage":14,"bounces":0,"x":817.69,"y":359.65,"vx":314.97,"vy":-174.34}],"command":{"move":0.9646240603111919,"turn":0.8537046597152937,"aimAngle":2.6946669587518475,"turretTurn":0,"fire":false}}
{"tick":1065,"x":978.84,"y":261.27,"hp":2,"speed":94.68,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":217.11,"angle":-2.277,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":896.43,"y":316.06,"vx":314.97,"vy":-174.34}],"command":{"move":0.9017150644356677,"turn":-1,"aimAngle":2.816019586613218,"turretTurn":0,"fire":false}}
{"tick":1079,"x":977.99,"y":261.05,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":218.1,"angle":-2.289,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":967.3,"y":276.84,"vx":314.97,"vy":-174.34}],"command":{"move":-1,"turn":0.6188704130691577,"aimAngle":2.4005875584341148,"turretTurn":0,"fire":false}}

第 3 局（空旷狙击场）第 930 帧，被 gpt-6-3-astra 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":780,"x":139.63,"y":576.85,"hp":44,"speed":42,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":272.2,"angle":0.125,"speed":105},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":0,"x":320.93,"y":518.99,"vx":-258.17,"vy":250.89},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":303.12,"y":588.8,"vx":-351.01,"vy":-79.93}],"command":{"move":0.4,"turn":1,"aimAngle":0.1241761770063644,"turretTurn":0,"fire":false}}
{"tick":795,"x":147.53,"y":569.73,"hp":44,"speed":75.49,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":240.48,"angle":0.181,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":1,"x":152.82,"y":412.4,"vx":304.79,"vy":191.57},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":215.37,"y":568.81,"vx":-351.01,"vy":-79.93}],"command":{"move":0.7189735332055942,"turn":1,"aimAngle":0.3142398216318504,"turretTurn":0,"fire":false}}
{"tick":810,"x":156.93,"y":565.62,"hp":30,"speed":101.55,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":210.63,"angle":0.275,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":120.11,"y":385.17,"vx":-75.85,"vy":351.92}],"command":{"move":0.9671458644804614,"turn":-0.8225385410010347,"aimAngle":0.44162944402505633,"turretTurn":0,"fire":false}}
{"tick":825,"x":168.66,"y":551.42,"hp":30,"speed":48.36,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":206.69,"angle":0.347,"speed":105},"incoming":[{"botId":"doubao-2-2-turbo","damage":14,"bounces":1,"x":271.1,"y":719.6,"vx":-299.72,"vy":-199.42},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":101.14,"y":473.15,"vx":-75.85,"vy":351.92},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":316.32,"y":598.31,"vx":-329.7,"vy":-144.57}],"command":{"move":0.4605806459542006,"turn":-1,"aimAngle":0.43538324293283837,"turretTurn":0,"fire":false}}
{"tick":840,"x":170.48,"y":525.91,"hp":30,"speed":100.73,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":192.11,"angle":-1.741,"speed":0},"incoming":[{"botId":"doubao-2-2-turbo","damage":14,"bounces":1,"x":196.17,"y":669.75,"vx":-299.72,"vy":-199.42},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":233.9,"y":562.16,"vx":-329.7,"vy":-144.57}],"command":{"move":0.9593402955465222,"turn":0.9156504273119964,"aimAngle":0.7926372052459334,"turretTurn":0,"fire":false}}
{"tick":855,"x":180.72,"y":503.16,"hp":30,"speed":102.67,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":171.18,"angle":-1.803,"speed":105},"incoming":[{"botId":"doubao-2-2-turbo","damage":14,"bounces":1,"x":121.24,"y":619.89,"vx":-299.72,"vy":-199.42},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":172.91,"y":382.38,"vx":-26.08,"vy":359.05}],"command":{"move":0.9778409517021162,"turn":-0.6749098537047701,"aimAngle":0.6661963208608201,"turretTurn":0,"fire":false}}
{"tick":870,"x":181.43,"y":515.63,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":183.65,"angle":-1.714,"speed":0},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":1,"x":232.71,"y":336.68,"vx":-354.44,"vy":63.02},{"botId":"qwen-4-max","damage":14,"bounces":1,"x":300.09,"y":650.54,"vx":-167.84,"vy":-318.48},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":166.39,"y":472.15,"vx":-26.08,"vy":359.05},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":176.71,"y":418.03,"vx":142.84,"vy":330.45}],"command":{"move":-1,"turn":-0.7491785198145152,"aimAngle":0.5984444720429051,"turretTurn":0,"fire":false}}
{"tick":885,"x":177.41,"y":504.2,"hp":16,"speed":105,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":174.39,"angle":-1.712,"speed":105},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":1,"x":258.13,"y":570.92,"vx":-167.84,"vy":-318.48},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":1,"x":25.93,"y":616.85,"vx":-75.85,"vy":-351.92},{"botId":"kimi-k3-1-pro","damage":14,"bounces":1,"x":11.36,"y":454.94,"vx":329.7,"vy":-144.57},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":264.44,"y":586.03,"vx":-342.81,"vy":-109.92}],"command":{"move":-1,"turn":-1,"aimAngle":-1.991086539409875,"turretTurn":0,"fire":false}}
{"tick":900,"x":177.07,"y":501.75,"hp":16,"speed":42,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":174.08,"angle":-1.63,"speed":57.75},"incoming":[{"botId":"qwen-4-max","damage":14,"bounces":1,"x":216.17,"y":491.3,"vx":-167.84,"vy":-318.48},{"botId":"kimi-k3-1-pro","damage":14,"bounces":1,"x":93.78,"y":418.8,"vx":329.7,"vy":-144.57},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":204.13,"y":345.84,"vx":-72.23,"vy":352.68},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":178.73,"y":558.56,"vx":-342.81,"vy":-109.92}],"command":{"move":0.4,"turn":1,"aimAngle":0.8412554037090823,"turretTurn":0,"fire":false}}
{"tick":915,"x":177.15,"y":498.66,"hp":16,"speed":42,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":177.1,"angle":-1.608,"speed":57.75},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":186.08,"y":434.01,"vx":-72.23,"vy":352.68},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":172.95,"y":383.48,"vx":17.02,"vy":359.6}],"command":{"move":0.4,"turn":1,"aimAngle":1.0162397718569791,"turretTurn":0,"fire":false}}
{"tick":930,"x":187.81,"y":487.25,"hp":0,"speed":103.47,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":166.1,"angle":-1.654,"speed":57.75},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":177.06,"y":470.38,"vx":17.02,"vy":359.6},{"botId":"kimi-k3-1-pro","damage":14,"bounces":0,"x":296.2,"y":612.08,"vx":-201.82,"vy":-298.11}],"command":{"move":0.9854284051396996,"turn":-0.5469495863404007,"aimAngle":0.8564444094483799,"turretTurn":0,"fire":false}}

第 4 局（四象限据点）第 1335 帧，被 deepseek-v4-1-flash 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":1185,"x":628.08,"y":179.79,"hp":2,"speed":95.85,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":180.97,"angle":1.679,"speed":57.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":563.15,"y":59.54,"vx":-17.43,"vy":359.58}],"command":{"move":0.9128561944876579,"turn":-1,"aimAngle":0.0410325071140394,"turretTurn":0,"fire":false}}
{"tick":1200,"x":623.09,"y":179.86,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":177.85,"angle":1.621,"speed":84},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":558.79,"y":149.43,"vx":-17.43,"vy":359.58},{"botId":"gemini-neon","damage":14,"bounces":0,"x":564.65,"y":365.17,"vx":-26.51,"vy":-359.02}],"command":{"move":-1,"turn":-1,"aimAngle":0.027419893366626702,"turretTurn":0,"fire":false}}
{"tick":1215,"x":621.47,"y":179.13,"hp":2,"speed":42,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":171.16,"angle":1.472,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":558.02,"y":275.41,"vx":-26.51,"vy":-359.02}],"command":{"move":0.4,"turn":1,"aimAngle":1.2107343651891393,"turretTurn":0,"fire":false}}
{"tick":1230,"x":621.31,"y":180.5,"hp":2,"speed":42,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":168.24,"angle":1.455,"speed":21},"incoming":[],"command":{"move":0.4,"turn":1,"aimAngle":-0.1370241033152766,"turretTurn":0,"fire":false}}
{"tick":1245,"x":620.57,"y":179.24,"hp":2,"speed":100.89,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":170.69,"angle":1.47,"speed":21},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":676.62,"y":338.7,"vx":-258.39,"vy":-250.67}],"command":{"move":0.960872313892484,"turn":0.8981180118748568,"aimAngle":-0.20325375191397219,"turretTurn":0,"fire":false}}
{"tick":1260,"x":621.33,"y":180.93,"hp":2,"speed":74,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":170.73,"angle":1.503,"speed":57.75},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":1,"x":665.86,"y":278.12,"vx":258.39,"vy":-250.67},{"botId":"gemini-neon","damage":14,"bounces":0,"x":703.76,"y":352.04,"vx":81.99,"vy":-350.54},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":608.77,"y":345.98,"vx":347.98,"vy":-92.23}],"command":{"move":0.7047506911052361,"turn":-1,"aimAngle":-0.2732655993454956,"turretTurn":0,"fire":false}}
{"tick":1275,"x":602.49,"y":162.65,"hp":2,"speed":105,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":192.29,"angle":1.405,"speed":57.75},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":1,"x":531.72,"y":80.94,"vx":-26.51,"vy":359.02},{"botId":"gemini-neon","damage":14,"bounces":0,"x":724.26,"y":264.41,"vx":81.99,"vy":-350.54}],"command":{"move":-1,"turn":0.008059529011578094,"aimAngle":-0.20053244933503783,"turretTurn":0,"fire":false}}
{"tick":1290,"x":590.6,"y":150.78,"hp":2,"speed":57.75,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":208.22,"angle":1.328,"speed":57.75},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":457.99,"y":242.31,"vx":217.03,"vy":-287.23}],"command":{"move":-1,"turn":0.0002697170940393789,"aimAngle":1.184276752953951,"turretTurn":0,"fire":true}}
{"tick":1305,"x":579.4,"y":141.94,"hp":2,"speed":57.75,"nearWall":false,"nearest":{"botId":"kimi-k3-1-pro","distance":231.42,"angle":1.255,"speed":57.75},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":684.68,"y":266.85,"vx":-232.05,"vy":-275.23},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":512.25,"y":170.5,"vx":217.03,"vy":-287.23}],"command":{"move":-1,"turn":-1,"aimAngle":2.501448397856564,"turretTurn":0,"fire":false}}
{"tick":1320,"x":565.16,"y":139.71,"hp":2,"speed":57.75,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":218.56,"angle":2.368,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":626.67,"y":198.05,"vx":-232.05,"vy":-275.23},{"botId":"gemini-neon","damage":14,"bounces":0,"x":566.98,"y":322.11,"vx":2.8,"vy":-359.99}],"command":{"move":-1,"turn":-0.6356681685195668,"aimAngle":2.4166345359975843,"turretTurn":0,"fire":false}}
{"tick":1335,"x":551.01,"y":140.51,"hp":0,"speed":57.75,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":228.83,"angle":2.281,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":568.65,"y":129.24,"vx":-232.05,"vy":-275.23},{"botId":"gemini-neon","damage":14,"bounces":0,"x":567.63,"y":238.11,"vx":2.8,"vy":-359.99},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":473.2,"y":212.36,"vx":225.73,"vy":-280.44}],"command":{"move":-1,"turn":-1,"aimAngle":2.1429719729263628,"turretTurn":0,"fire":false}}

## 对手画像与外显行为
- gemini-helium 第 1 名，83.53 分，3 胜，11 杀，命中 24.04%，均速 95.15 px/s，开火时距最近对手平均 192.31 px，拾取 9 次
- gemini-neon 第 2 名，68.51 分，0 胜，12 杀，命中 24.39%，均速 83.78 px/s，开火时距最近对手平均 186.5 px，拾取 7 次
- gpt-6-3-astra 第 3 名，57.12 分，1 胜，6 杀，命中 20.07%，均速 65.91 px/s，开火时距最近对手平均 176.52 px，拾取 3 次
- hy-4-flash 第 4 名，30.93 分，0 胜，5 杀，命中 33.33%，均速 81.84 px/s，开火时距最近对手平均 172.04 px，拾取 5 次
- kimi-k3-1-pro 第 5 名，24.56 分，0 胜，4 杀，命中 28.57%，均速 83.52 px/s，开火时距最近对手平均 204.89 px，拾取 3 次
- deepseek-v4-1-flash 第 6 名，24.08 分，0 胜，1 杀，命中 13.14%，均速 88.34 px/s，开火时距最近对手平均 188.32 px，拾取 6 次
- gpt-6-2-sol 第 7 名，20.82 分，0 胜，4 杀，命中 42.45%，均速 68.76 px/s，开火时距最近对手平均 176.78 px，拾取 4 次
- qwen-4-max 第 9 名，8.28 分，0 胜，1 杀，命中 16.95%，均速 85.8 px/s，开火时距最近对手平均 203.41 px，拾取 1 次
- doubao-2-2-turbo 第 10 名，5.42 分，0 胜，1 杀，命中 31.43%，均速 88.27 px/s，开火时距最近对手平均 202.85 px，拾取 0 次
- kimi-k3-2-flash 第 11 名，4.4 分，0 胜，0 杀，命中 14.86%，均速 75.11 px/s，开火时距最近对手平均 168.71 px，拾取 0 次
- glm-5-4 第 12 名，1.82 分，0 胜，0 杀，命中 23.73%，均速 96.33 px/s，开火时距最近对手平均 178.25 px，拾取 0 次
- hy-4 第 13 名，0.14 分，0 胜，0 杀，命中 5.56%，均速 88.95 px/s，开火时距最近对手平均 186.02 px，拾取 1 次

## 私有 notes.md
- 模式 ffa，13 车，4 局，5400 帧/局，缩圈 10px/s 从第 0 帧起，61s 收到 55px 半径，圈外 14/s 无视护盾。名次分 > 击杀分。
- 优先级：圈 > 躲弹 > 拾取 > 输出。圈外扣血实测 0，继续保持 safeR = 半径 -45。
- 射程：默认 195，空旷狙击场 230；残血**不拉远**，压到 185 并保持炮线（旧版拉远躲视线 = 熄火等死，已废）。
- 探头节奏：冷却 >0.4s 允许缩到无视线格（+26），冷却就绪必须有视线（+70）。
- 火控闸门：移动目标飞行时间 ≤0.95s，静止目标 ≤1.7s；炮口误差容限 clamp(10/d, 0.03, 0.09)；拆砖 ≤2 块、总耐久 ≤3、距离 <300、自己血 >30。不做反弹射击（实测 2 发 28 伤害）。
- 目标权重：距离、被瞄准威胁、低血补刀（≤28hp +110）、正在挨打（flash/hit +30）、有护盾 -70。
- 躲弹：16 方向候选打分，模拟 0.5s，含墙体与圈外重罚（60）。底盘前进/倒车滞回带 1.55~1.95。
- 脱困：仅当 24 帧位移 <7px + 期望航向散度 <0.7rad + 前后探针有堵。
- 拾取：护盾（无盾）> 维修包（血 <75）> 极速；被敌人明显更近的放弃。
- 验证清单：命中率、残血开火数、阵亡前 150 帧是否开火、误脱困次数、四图名次。
- 猜想：探头节奏能同时提命中和存活；待第 2 轮战报确认。

## 自己的 bot.js
```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  // 安全区先声明，避免 TDZ
  const zone = state.zone && state.zone.active
    ? state.zone
    : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgt = null;
    memory.tgtId = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad) / ts), c1 = Math.floor((x + rad) / ts);
    const r0 = Math.floor((y - rad) / ts), r1 = Math.floor((y + rad) / ts);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solid(r, c)) continue;
        const nx = clamp(x, c * ts, c * ts + ts), ny = clamp(y, r * ts, r * ts + ts);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < rad * rad) return false;
      }
    }
    return true;
  }

  function walkable(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!circleFree(x0 + dx * t, y0 + dy * t, R - 1)) return false;
    }
    return true;
  }

  // t: 0 通畅, 1 砖, 2 钢/边界
  function scanRay(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 6; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return { t: 2, d };
      const v = grid[r][c];
      if (v === 1) return { t: 2, d };
      if (v === 2) {
        if (acc && acc.indexOf(r * cols + c) < 0) acc.push(r * cols + c);
        return { t: 1, d };
      }
    }
    return { t: 0, d: maxD };
  }

  function shotInfo(x0, y0, ang, dist) {
    const bricks = [];
    const c = scanRay(x0, y0, ang, dist + 12, bricks);
    if (c.t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scanRay(x0 + px, y0 + py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    if (scanRay(x0 - px, y0 - py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    let hp = 0;
    for (const k of bricks) {
      const br = (k / cols) | 0, bc = k % cols;
      hp += dur ? (dur[br][bc] || 1) : 1;
    }
    return { ok: true, steel: false, bricks, hp };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotInfo(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

  function nearestFree(r, c) {
    if (!solid(r, c)) return [r, c];
    for (let rad = 1; rad < 8; rad++) {
      let best = null, bd = 1e9;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          if (solid(rr, cc)) continue;
          const d = dr * dr + dc * dc;
          if (d < bd) { bd = d; best = [rr, cc]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  const gA = memory.g, fA = memory.f, came = memory.came, st = memory.st;

  function astar(sr, sc0, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc0, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 900) {
      let bi = 0, bf = fA[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fA[open[i]];
        if (f < bf) { bf = f; bi = i; }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) { found = true; break; }
      st[cur] = 2;
      const cr = (cur / cols) | 0, cc = cur % cols;
      for (let k = 0; k < 8; k++) {
        const dr = D8[k][0], dc = D8[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + D8[k][2] * mult;
        if (st[ni] === 0 || ng < gA[ni]) {
          gA[ni] = ng;
          came[ni] = cur;
          st[ni] = 1;
          const ddx = Math.abs(nr - gr), ddy = Math.abs(nc - gc);
          fA[ni] = ng + Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
          open.push(ni);
        }
      }
    }
    if (!found) return null;
    const path = [];
    let cur = goal;
    while (cur !== -1 && cur !== start) {
      path.push({ x: (cur % cols) * ts + ts / 2, y: ((cur / cols) | 0) * ts + ts / 2 });
      cur = came[cur];
    }
    path.reverse();
    return path;
  }

  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y / ts), 0, rows - 1);
    const gc = clamp(Math.floor(goal.x / ts), 0, cols - 1);
    const tg = nearestFree(gr, gc);
    if (!tg) return { x: 0, y: 0, d: 0 };
    if (!memory.path || memory.pgr !== tg[0] || memory.pgc !== tg[1] || tick - memory.pathT > 18) {
      const sr = clamp(Math.floor(me.y / ts), 0, rows - 1);
      const sc0 = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, sc0, tg[0], tg[1]);
      memory.pgr = tg[0];
      memory.pgc = tg[1];
      memory.pathT = tick;
    }
    const p = memory.path;
    let wx = goal.x, wy = goal.y;
    if (p && p.length) {
      let idx = 0;
      const lim = Math.min(p.length - 1, 7);
      for (let i = lim; i >= 1; i--) {
        if (walkable(me.x, me.y, p[i].x, p[i].y)) { idx = i; break; }
      }
      wx = p[idx].x;
      wy = p[idx].y;
      if (idx === p.length - 1 && walkable(me.x, me.y, goal.x, goal.y)) { wx = goal.x; wy = goal.y; }
    }
    const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
    if (d < 1) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  // ---------- 目标选择 ----------
  if (memory.tgt && !enemies.some((e) => e.id === memory.tgt.id)) memory.tgtT = -999;
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.6 + (100 - e.hp) * 1.2;
      if ((e.shield || 0) > 0) s -= 70;
      if (d < 240) s += 35;
      if (e.hp <= 28) s += 110;
      if ((e.flash || 0) > 0 || (e.hit || 0) > 0) s += 30;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) s += 40;
      if (e.id === memory.tgtId) s += 40;
      if (losClear(me.x, me.y, e.x, e.y)) s += 120;
      const ta = Math.atan2(me.y - e.y, me.x - e.x);
      if (Math.abs(wrap(ta - (e.turretAngle || 0))) < 0.25 && (e.cooldown || 0) < 0.3) s += 25;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 230 : 195;
    if (me.hp < 45) p = Math.min(p, 185);
    if ((me.shield || 0) > 0) p -= 15;
    return p;
  }

  function wallAdj(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (solid(r + dr, c + dc)) n++;
      }
    }
    return n / 8;
  }

  // ---------- 站位评估 ----------
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 200) crowd += (200 - d) * 0.3;
        }
        let s = -Math.abs(de - pref) * 0.8 - crowd - Math.hypot(x - me.x, y - me.y) * 0.3;
        if (de < 120) s -= (120 - de) * 2.0;
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 10;
        s -= wallAdj(x, y) * 22;
        if (x < 50 || x > A.width - 50 || y < 50 || y > A.height - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        if (cd > 0.4) bonus += los ? -8 : 26;
        else bonus += los ? 70 : -40;
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = (me.shield || 0) > 0 ? 20 : 130;
      else if (p.type === 'heal') val = me.hp < 50 ? 150 : me.hp < 75 ? 90 : 10;
      else val = (me.rapid || 0) > 0 ? 15 : 75;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：威胁弹 + 16 方向候选 ----------
  const threats = [];
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const tca = (rx * b.vx + ry * b.vy) / (sp * sp);
    if (tca < -0.05 || tca > 1.1) continue;
    const miss = Math.hypot(b.x + b.vx * tca - me.x, b.y + b.vy * tca - me.y);
    if (miss > R + 3 + 22) continue;
    threats.push(b);
  }

  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      let pen = 0, blocked = false, ex = me.x, ey = me.y;
      for (let k = 1; k <= 5; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!circleFree(nx, ny, R)) { blocked = true; break; }
        ex = nx; ey = ny;
        for (const b of threats) {
          const d = Math.hypot(b.x + b.vx * t - nx, b.y + b.vy * t - ny);
          const lim = R + 3 + 6;
          if (d < lim) pen += ((lim - d) * 30) / (0.6 + t);
        }
      }
      if (blocked) pen += 25;
      if (Math.hypot(ex - zone.x, ey - zone.y) > zone.radius - 15) pen += 60;
      let s = -pen + (ux * dir.x + uy * dir.y) * 22;
      if (!circleFree(me.x + ux * 60, me.y + uy * 60, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - zone.y);
      wantY = me.x - zone.x;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘（带前进/倒车滞回） ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.95) rev = true;
  else if (Math.abs(diff) < 1.55) rev = false;
  memory.rev = rev;
  let move, turn;
  if (!rev) {
    move = Math.max(0.4, Math.cos(diff));
    turn = clamp(diff * 3.2, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3.2, -1, 1);
  }

  // ---------- 脱困（只在真堵且航向稳定时触发） ----------
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escMove = blockedF ? -1 : 1;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
  if (tick < memory.escUntil) {
    move = memory.escMove * 0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  function solveShot(e) {
    const tvx = e.vx || 0, tvy = e.vy || 0;
    const tsp = Math.hypot(tvx, tvy);
    const d0 = Math.hypot(e.x - me.x, e.y - me.y);
    let tt = d0 / BS, sx = e.x, sy = e.y;
    for (let i = 0; i < 6; i++) {
      sx = e.x + tvx * tt;
      sy = e.y + tvy * tt;
      tt = Math.hypot(sx - me.x, sy - me.y) / BS;
    }
    const maxT = tsp < 30 ? 1.7 : 0.95;
    const tries = [{ x: sx, y: sy, t: tt }];
    if (tsp >= 30) tries.push({ x: e.x, y: e.y, t: d0 / BS });
    for (const c of tries) {
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d > 640 || c.t > maxT) continue;
      const a = Math.atan2(c.y - me.y, c.x - me.x);
      const info = shotInfo(me.x, me.y, a, d);
      let ok = info.ok;
      if (!ok && !info.steel && info.bricks.length <= 2 && info.hp <= 3 && d < 300 && me.hp > 30) ok = true;
      if (ok) return { a, d, sx, sy };
    }
    return null;
  }

  let aimAngle = me.turretAngle, fire = false;
  if (enemies.length) {
    let sol = tgt ? solveShot(tgt) : null;
    if (!sol) {
      const sorted = enemies.slice().sort((p, q) =>
        Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y));
      for (let i = 0; i < Math.min(3, sorted.length); i++) {
        if (sorted[i] === tgt) continue;
        sol = solveShot(sorted[i]);
        if (sol) break;
      }
    }
    if (sol) {
      aimAngle = sol.a;
      const err = Math.abs(wrap(sol.a - me.turretAngle));
      const tol = clamp(10 / Math.max(40, sol.d), 0.03, 0.09);
      if (cd <= 0.02 && err < tol) fire = true;
    } else if (tgt) {
      aimAngle = Math.atan2(tgt.y - me.y, tgt.x - me.x);
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '带炮进圈，残血不停火';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，继续开火';
  }

  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}

```

先写「## 复盘与思考」，说清这版要改什么、为什么、下场怎么验证。需要更新私有备忘时写「## 战术笔记」全文。再写「## 赛后发言」，一两句就好，也可留空。最后用完整的 ```javascript 代码块交付独立控制器，不要补丁或外部依赖。