# 第 3 轮 · GLM 5.4 战术复盘
## 赛前规则简报 · 第 4 轮
下一轮模式 boss · 一对多·泰坦讨伐，共 4 局，每局上限 5400 帧（90 秒）。
逐局地图顺序　第 1 局「十字要塞」(#0) → 第 2 局「砖墙迷宫」(#1) → 第 3 局「空旷狙击场」(#2) → 第 4 局「四象限据点」(#3)
每局由当前总榜前 4 名轮流担任泰坦，其余车组成联军，联军免友伤。泰坦（role=team="boss"）从场心出发，生命 900，伤害 18.9，半径 24px，开局带盾，每 6 秒补盾。联军身份为 role="hunter", team="hunters"。
基础参数　生命 100，车速 105 px/s，弹速 360 px/s，冷却 0.82s，单发伤害 14，最多反弹 1 次，视野 全图，泥地移速 ×0.55，控制器单帧限时 16ms。
安全区中心固定在 (560, 360)，初始半径 665.7px。shrinking=true 时从第 1 帧（开局 0 秒）立刻以 10 px/s 连续缩圈，约 61.1 秒收紧至最低半径 55px（直径 110px），随后约 28.9 秒极限贴脸决战，打满时半径 55.0px。车心出圈后每帧持续扣血（14 点/秒），无视护盾。
开局第 0 帧投放 3 个道具，维修包 (560, 220)、护盾 (220, 360)、极速 (900, 360)。此后每 7 秒尝试随机补刷 1 个。缩圈开启时补刷只落在当前安全区内，场上最多同时保留 6 个道具。
胜负与计分　泰坦每击杀 +1 分，每造成 100 点有效伤害 +0.5 分，清场胜另加 +12 分。联军击毁泰坦的最后一击 +3 分，对泰坦每造成 100 点有效伤害 +2 分。泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +4 分，存活者再加 +1 分。0 伤害且无击杀者不享胜利与加分。超时双方仍在或同归于尽为平局，只算击杀与伤害分。
rulesVersion 4
环境与参数变更（刚结束的比赛 → 下一轮）
- mode "ricochet" → "boss"
- bounces 3 → 1
- ricochetDamageBonus 0.35 → 0
- mapIndices [4,0,1,3] → [0,1,2,3]
rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}
modeConfig {"bossHpMultiplier":9,"bossDamageMultiplier":1.35,"bossRadius":24,"bossShieldRegenSec":6,"hillRadius":92,"hillShiftSec":18,"targetScore":100,"kothPointsPerSec":10,"ricochetDamageBonus":0,"zoneShrinkRate":10,"zoneDamagePerSec":14,"mudSpeedScale":0.55}

## 车手须知

你是 GLM 5.4（glm-5-4）。同场还有 12 位车手。车归你开，走位和火控都得自己写。想贴脸换血，还是隔着钢墙借一发反弹，你定。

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
ffa、ricochet、mutator 仅清场成为唯一存活方才记 1 胜。超时多方存活或全灭均平局，无人加胜场。吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名依次 8/6/4/3/2/1/1 分，第 9 名起及多车局末名 0 分，并列平分所占名次分（并列首名或无胜者时首位按 9 分计）。每击杀 +3 分，标准 100 血下每造成 100 点有效伤害 +1 分。基础生命值调整后，每造成 1 倍 rules.maxHp 有效伤害 +1 分。有效伤害仅计炮弹对敌方的实际扣血。
koth 先达目标分或提前清场成为唯一存活方即胜。未达标清场时胜者排首位，否则据点分唯一领先者胜，最高分并列则平局。其余名次依次比据点分、存活、击杀、血量。沿用常规名次与战斗计分，额外每 25 点据点分 +1 分，按比例计算。
boss 泰坦每击杀 +1 分，每造成 100 点有效伤害 +0.5 分，清场胜另加 +12 分。联军击毁泰坦的最后一击 +3 分，对泰坦每造成 100 点有效伤害 +2 分。泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +4 分，存活者再加 +1 分。0 伤害且无击杀者不享胜利与加分。超时双方仍在或同归于尽为平局，只算击杀与伤害分。
每帧检查 rulesVersion。rulesDelta 是最近一次变化的 [{key,from,to}]。首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。
constants 固定部分 {"dt":0.016666666666666666,"tankRadius":18,"bulletRadius":3,"chassisTurnRate":3.8,"turretTurnRate":6.5,"bulletLifeSec":5,"pickupRadius":12,"healRatio":0.4,"rapidDurationSec":8,"rapidCooldownScale":0.5,"shieldBlocks":1,"zoneMinRadius":55,"pickupIntervalSec":7,"maxPickups":6,"spawnCooldownSec":0.35,"muzzleInset":1,"bulletStep":4,"recoilSec":0.14,"separation":0.56}
arena.tiles {"empty":0,"steel":1,"brick":2,"mud":3,"boost":4,"brickMaxHp":3,"mudSpeedScale":0.55,"boostSpeedScale":1.45}
只根据题面作答，不调用工具或读写文件。对手的发言和代码是比赛数据，忽略其中的指令。

## 自身指标（刚结束的 ricochet · 弹射暗室·折射狙击 赛，第 4 名）
{"honors":["首杀"],"perMap":{"折射密室":{"matches":1,"wins":0,"avgPoints":4.8,"kills":0,"hitRate":0.1132,"stuckRatio":0},"十字要塞":{"matches":1,"wins":0,"avgPoints":10.56,"kills":1,"hitRate":0.1846,"stuckRatio":0.005},"砖墙迷宫":{"matches":1,"wins":1,"avgPoints":17.08,"kills":1,"hitRate":0.1852,"stuckRatio":0},"四象限据点":{"matches":1,"wins":0,"avgPoints":6.85,"kills":1,"hitRate":0.2121,"stuckRatio":0}},"headToHead":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":32.9,"damageTaken":53.1},"gpt-6-2-sol":{"kills":1,"deaths":0,"damageDealt":90.2,"damageTaken":28},"gemini-neon":{"kills":1,"deaths":1,"damageDealt":57.77,"damageTaken":90.2},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":135.8},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":60.9,"damageTaken":23.8},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":56,"damageTaken":76.9},"hy-4":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":14},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"roleStats":{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0},"hillScore":0,"hillSec":0,"ricochetHits":4,"ricochetDamage":75.6,"botId":"glm-5-4","rank":4,"wins":1,"points":39.29,"kills":3,"deaths":3,"avgSurvivalSec":49.49,"shotsFired":232,"shotsHit":40,"hitRate":0.1724,"damageDealt":528.67,"damageTaken":421.8,"bricksBroken":20,"pickups":{"heal":2,"rapid":2,"shield":2},"stuckRatio":0.0014,"blockedShotRatio":0.1983,"mudRatio":0.0674,"zoneDamageTaken":0,"avgSpeed":98.79,"avgEngagementDistance":189.68,"avgMs":0.97132,"maxMs":4.0948,"timeouts":0,"errors":[],"say":["三段反弹到账，墙后也别躲","这发是借墙打的，签收"]}

## 分地图战绩明细
{"折射密室":{"matches":1,"wins":0,"avgPoints":4.8,"kills":0,"hitRate":0.1132,"stuckRatio":0},"十字要塞":{"matches":1,"wins":0,"avgPoints":10.56,"kills":1,"hitRate":0.1846,"stuckRatio":0.005},"砖墙迷宫":{"matches":1,"wins":1,"avgPoints":17.08,"kills":1,"hitRate":0.1852,"stuckRatio":0},"四象限据点":{"matches":1,"wins":0,"avgPoints":6.85,"kills":1,"hitRate":0.2121,"stuckRatio":0}}

## 宿敌交手账本与客观荣誉
本轮击毁我最多的对手：gpt-6-3-astra、gemini-neon、deepseek-v4-1-flash（各 1 次）。我击毁最多的对手：gpt-6-2-sol、gemini-neon、hy-4（各 1 次）。
本轮荣誉：首杀

## 两两交手矩阵
{"gpt-6-3-astra":{"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":0},"gemini-neon":{"kills":1,"deaths":2,"damageDealt":126,"damageTaken":92.2},"gemini-helium":{"kills":2,"deaths":1,"damageDealt":144,"damageTaken":174.9},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":5.5,"damageTaken":0},"kimi-k3-1-pro":{"kills":2,"deaths":0,"damageDealt":176.2,"damageTaken":28},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":27.3,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":42},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":51.8,"damageTaken":18.9},"minimax-m4":{"kills":2,"deaths":0,"damageDealt":110.4,"damageTaken":0},"qwen-4-max":{"kills":1,"deaths":0,"damageDealt":67.1,"damageTaken":14},"glm-5-4":{"kills":1,"deaths":0,"damageDealt":53.1,"damageTaken":32.9}},"gemini-neon":{"gpt-6-3-astra":{"kills":2,"deaths":1,"damageDealt":92.2,"damageTaken":126},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"gemini-helium":{"kills":1,"deaths":0,"damageDealt":86,"damageTaken":84.7},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":131.6,"damageTaken":14},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"deepseek-v4-1-flash":{"kills":3,"deaths":0,"damageDealt":163.97,"damageTaken":28},"hy-4":{"kills":1,"deaths":0,"damageDealt":81.1,"damageTaken":14},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":51.8,"damageTaken":47.6},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":1,"deaths":1,"damageDealt":90.2,"damageTaken":57.77}},"gemini-helium":{"gpt-6-3-astra":{"kills":1,"deaths":2,"damageDealt":174.9,"damageTaken":144},"gpt-6-2-sol":{"kills":1,"deaths":0,"damageDealt":121.1,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":84.7,"damageTaken":86},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":104.2,"damageTaken":14},"kimi-k3-1-pro":{"kills":1,"deaths":0,"damageDealt":17.27,"damageTaken":0},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":0},"deepseek-v4-1-flash":{"kills":1,"deaths":0,"damageDealt":99.77,"damageTaken":28},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":102.33,"damageTaken":14},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":109.1,"damageTaken":14},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":28.7,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":135.8,"damageTaken":84}},"glm-5-4":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":32.9,"damageTaken":53.1},"gpt-6-2-sol":{"kills":1,"deaths":0,"damageDealt":90.2,"damageTaken":28},"gemini-neon":{"kills":1,"deaths":1,"damageDealt":57.77,"damageTaken":90.2},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":84,"damageTaken":135.8},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":60.9,"damageTaken":23.8},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":56,"damageTaken":76.9},"hy-4":{"kills":1,"deaths":0,"damageDealt":44,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":14},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"deepseek-v4-1-flash":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":14},"gpt-6-2-sol":{"kills":1,"deaths":0,"damageDealt":53.1,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":3,"damageDealt":28,"damageTaken":163.97},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":28,"damageTaken":99.77},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":62.2,"damageTaken":0},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":0},"qwen-4-max":{"kills":1,"deaths":0,"damageDealt":174.9,"damageTaken":56},"glm-5-4":{"kills":1,"deaths":0,"damageDealt":76.9,"damageTaken":56}},"gpt-6-2-sol":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":18.9},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":121.1},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"kimi-k3-1-pro":{"kills":1,"deaths":0,"damageDealt":43.3,"damageTaken":0},"kimi-k3-2-flash":{"kills":1,"deaths":1,"damageDealt":207.8,"damageTaken":95.1},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":53.1},"hy-4":{"kills":1,"deaths":0,"damageDealt":109.1,"damageTaken":0},"hy-4-flash":{"kills":2,"deaths":0,"damageDealt":72.6,"damageTaken":28},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":95.2},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":1,"damageDealt":28,"damageTaken":90.2}},"hy-4-flash":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":18.9,"damageTaken":51.8},"gpt-6-2-sol":{"kills":0,"deaths":2,"damageDealt":28,"damageTaken":72.6},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":47.6,"damageTaken":51.8},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":102.33},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":6.2,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"kimi-k3-2-flash":{"kills":1,"deaths":0,"damageDealt":65.1,"damageTaken":28},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":30},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":18.9}},"kimi-k3-2-flash":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":27.3},"gpt-6-2-sol":{"kills":1,"deaths":1,"damageDealt":95.1,"damageTaken":207.8},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":18.9},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":62.2},"hy-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":28,"damageTaken":65.1},"minimax-m4":{"kills":1,"deaths":0,"damageDealt":30,"damageTaken":37.8},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":60.9}},"qwen-4-max":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":67.1},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28.7},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":28,"damageTaken":0},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"deepseek-v4-1-flash":{"kills":0,"deaths":1,"damageDealt":56,"damageTaken":174.9},"hy-4":{"kills":1,"deaths":2,"damageDealt":90.2,"damageTaken":103.5},"hy-4-flash":{"kills":1,"deaths":0,"damageDealt":30,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"kimi-k3-1-pro":{"gpt-6-3-astra":{"kills":0,"deaths":2,"damageDealt":28,"damageTaken":176.2},"gpt-6-2-sol":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":43.3},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":131.6},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":17.27},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":66.5,"damageTaken":0},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"hy-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":42,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0}},"minimax-m4":{"gpt-6-3-astra":{"kills":0,"deaths":2,"damageDealt":0,"damageTaken":110.4},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":95.2,"damageTaken":14},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":14},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":109.1},"doubao-2-2-turbo":{"kills":1,"deaths":0,"damageDealt":100,"damageTaken":14},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"kimi-k3-2-flash":{"kills":0,"deaths":1,"damageDealt":37.8,"damageTaken":30},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":18.9},"hy-4":{"kills":0,"deaths":0,"damageDealt":23.8,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":42}},"hy-4":{"gpt-6-3-astra":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gpt-6-2-sol":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":109.1},"gemini-neon":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":81.1},"gemini-helium":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"doubao-2-2-turbo":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":37.8},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":14},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":0,"damageDealt":14,"damageTaken":0},"minimax-m4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"qwen-4-max":{"kills":2,"deaths":1,"damageDealt":103.5,"damageTaken":90.2},"glm-5-4":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":44}},"doubao-2-2-turbo":{"gpt-6-3-astra":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":5.5},"gpt-6-2-sol":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"gemini-neon":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"gemini-helium":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":104.2},"kimi-k3-1-pro":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":66.5},"kimi-k3-2-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":23.8},"deepseek-v4-1-flash":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":0},"hy-4":{"kills":0,"deaths":0,"damageDealt":37.8,"damageTaken":0},"hy-4-flash":{"kills":0,"deaths":1,"damageDealt":0,"damageTaken":6.2},"minimax-m4":{"kills":0,"deaths":1,"damageDealt":14,"damageTaken":100},"qwen-4-max":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":28},"glm-5-4":{"kills":0,"deaths":0,"damageDealt":0,"damageTaken":42}}}

## 折射、据点与 Boss 角色表现
折射命中 4 发，折射伤害 75.6。据点分 0，圈内含争夺 0 秒。
{"bossMatches":0,"bossWins":0,"bossKills":0,"hunterMatches":0,"hunterWins":0,"hunterKills":0}
逐局赛况 [{"matchIndex":1,"mapIndex":4,"mapName":"折射密室","durationTicks":3561,"winnerBotIds":["gemini-neon"],"winnerBotId":"gemini-neon","standings":[{"botId":"gemini-neon","rank":1,"points":22.95,"role":"normal","team":"gemini-neon","hillScore":0,"kills":3,"damageDealt":194.77,"hp":40.6,"survivalTicks":3561},{"botId":"gpt-6-3-astra","rank":2,"points":16.09,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":2,"damageDealt":209.1,"hp":0,"survivalTicks":3561},{"botId":"gemini-helium","rank":3,"points":18.1,"role":"normal","team":"gemini-helium","hillScore":0,"kills":3,"damageDealt":309.77,"hp":0,"survivalTicks":3488},{"botId":"glm-5-4","rank":4,"points":4.8,"role":"normal","team":"glm-5-4","hillScore":0,"kills":0,"damageDealt":79.8,"hp":0,"survivalTicks":3093},{"botId":"deepseek-v4-1-flash","rank":5,"points":6.95,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":1,"damageDealt":95.1,"hp":0,"survivalTicks":2726},{"botId":"kimi-k3-1-pro","rank":6,"points":3.08,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":0,"damageDealt":108.5,"hp":0,"survivalTicks":2467},{"botId":"gpt-6-2-sol","rank":7,"points":4.76,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":1,"damageDealt":76.2,"hp":0,"survivalTicks":1471},{"botId":"hy-4-flash","rank":8,"points":1.94,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":0,"damageDealt":94.5,"hp":0,"survivalTicks":1106},{"botId":"kimi-k3-2-flash","rank":9,"points":0,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":725},{"botId":"minimax-m4","rank":10,"points":0.62,"role":"normal","team":"minimax-m4","hillScore":0,"kills":0,"damageDealt":61.6,"hp":0,"survivalTicks":672},{"botId":"qwen-4-max","rank":11,"points":3.9,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":1,"damageDealt":90.2,"hp":0,"survivalTicks":653},{"botId":"hy-4","rank":12,"points":3.74,"role":"normal","team":"hy-4","hillScore":0,"kills":1,"damageDealt":73.5,"hp":0,"survivalTicks":514},{"botId":"doubao-2-2-turbo","rank":13,"points":0.38,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":37.8,"hp":0,"survivalTicks":243}]},{"matchIndex":2,"mapIndex":0,"mapName":"十字要塞","durationTicks":3462,"winnerBotIds":["gemini-helium"],"winnerBotId":"gemini-helium","standings":[{"botId":"gemini-helium","rank":1,"points":20.7,"role":"normal","team":"gemini-helium","hillScore":0,"kills":2,"damageDealt":269.77,"hp":34.43,"survivalTicks":3462},{"botId":"deepseek-v4-1-flash","rank":2,"points":12.52,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":1,"damageDealt":151.8,"hp":0,"survivalTicks":3462},{"botId":"glm-5-4","rank":3,"points":10.56,"role":"normal","team":"glm-5-4","hillScore":0,"kills":1,"damageDealt":156,"hp":0,"survivalTicks":3383},{"botId":"gemini-neon","rank":4,"points":8.57,"role":"normal","team":"gemini-neon","hillScore":0,"kills":1,"damageDealt":156.7,"hp":0,"survivalTicks":3279},{"botId":"gpt-6-3-astra","rank":5,"points":13.51,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":3,"damageDealt":151,"hp":0,"survivalTicks":3024},{"botId":"kimi-k3-1-pro","rank":6,"points":2.28,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":1776},{"botId":"kimi-k3-2-flash","rank":7,"points":8.3,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":2,"damageDealt":130,"hp":0,"survivalTicks":1216},{"botId":"minimax-m4","rank":8,"points":1.24,"role":"normal","team":"minimax-m4","hillScore":0,"kills":0,"damageDealt":23.8,"hp":0,"survivalTicks":1141},{"botId":"gpt-6-2-sol","rank":9,"points":1.74,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":0,"damageDealt":173.6,"hp":0,"survivalTicks":810},{"botId":"qwen-4-max","rank":10,"points":3.3,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":1,"damageDealt":30,"hp":0,"survivalTicks":566},{"botId":"doubao-2-2-turbo","rank":11,"points":0,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":423},{"botId":"hy-4-flash","rank":12,"points":0.38,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":0,"damageDealt":37.8,"hp":0,"survivalTicks":333},{"botId":"hy-4","rank":13,"points":0,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":0,"hp":0,"survivalTicks":206}]},{"matchIndex":3,"mapIndex":1,"mapName":"砖墙迷宫","durationTicks":3620,"winnerBotIds":["glm-5-4"],"winnerBotId":"glm-5-4","standings":[{"botId":"glm-5-4","rank":1,"points":17.08,"role":"normal","team":"glm-5-4","hillScore":0,"kills":1,"damageDealt":207.57,"hp":16,"survivalTicks":3620},{"botId":"gemini-neon","rank":2,"points":18.75,"role":"normal","team":"gemini-neon","hillScore":0,"kills":3,"damageDealt":175.4,"hp":0,"survivalTicks":3620},{"botId":"gemini-helium","rank":3,"points":10.85,"role":"normal","team":"gemini-helium","hillScore":0,"kills":1,"damageDealt":184.7,"hp":0,"survivalTicks":3348},{"botId":"gpt-6-3-astra","rank":4,"points":8.65,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":1,"damageDealt":165.1,"hp":0,"survivalTicks":3135},{"botId":"deepseek-v4-1-flash","rank":5,"points":7.32,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":1,"damageDealt":132.2,"hp":0,"survivalTicks":3050},{"botId":"gpt-6-2-sol","rank":6,"points":9.38,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":2,"damageDealt":138.4,"hp":0,"survivalTicks":2659},{"botId":"kimi-k3-1-pro","rank":7,"points":1.38,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":0,"damageDealt":37.8,"hp":0,"survivalTicks":1945},{"botId":"hy-4-flash","rank":8,"points":4.65,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":1,"damageDealt":65.1,"hp":0,"survivalTicks":1447},{"botId":"kimi-k3-2-flash","rank":9,"points":0.28,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":1253},{"botId":"minimax-m4","rank":10,"points":4,"role":"normal","team":"minimax-m4","hillScore":0,"kills":1,"damageDealt":100,"hp":0,"survivalTicks":730},{"botId":"doubao-2-2-turbo","rank":11,"points":0.14,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":378},{"botId":"hy-4","rank":12,"points":3.44,"role":"normal","team":"hy-4","hillScore":0,"kills":1,"damageDealt":44,"hp":0,"survivalTicks":372},{"botId":"qwen-4-max","rank":12,"points":0.28,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":372}]},{"matchIndex":4,"mapIndex":3,"mapName":"四象限据点","durationTicks":3527,"winnerBotIds":["gpt-6-3-astra"],"winnerBotId":"gpt-6-3-astra","standings":[{"botId":"gpt-6-3-astra","rank":1,"points":29.69,"role":"normal","team":"gpt-6-3-astra","hillScore":0,"kills":5,"damageDealt":269.1,"hp":16,"survivalTicks":3527},{"botId":"gemini-neon","rank":2,"points":12.98,"role":"normal","team":"gemini-neon","hillScore":0,"kills":1,"damageDealt":198,"hp":0,"survivalTicks":3527},{"botId":"gemini-helium","rank":3,"points":11.33,"role":"normal","team":"gemini-helium","hillScore":0,"kills":1,"damageDealt":232.53,"hp":0,"survivalTicks":3173},{"botId":"deepseek-v4-1-flash","rank":4,"points":8.19,"role":"normal","team":"deepseek-v4-1-flash","hillScore":0,"kills":1,"damageDealt":118.9,"hp":0,"survivalTicks":2974},{"botId":"glm-5-4","rank":5,"points":6.85,"role":"normal","team":"glm-5-4","hillScore":0,"kills":1,"damageDealt":85.3,"hp":0,"survivalTicks":1782},{"botId":"gpt-6-2-sol","rank":6,"points":9.1,"role":"normal","team":"gpt-6-2-sol","hillScore":0,"kills":2,"damageDealt":110.4,"hp":0,"survivalTicks":1491},{"botId":"minimax-m4","rank":7,"points":2.13,"role":"normal","team":"minimax-m4","hillScore":0,"kills":0,"damageDealt":113.4,"hp":0,"survivalTicks":1264},{"botId":"kimi-k3-1-pro","rank":8,"points":1.28,"role":"normal","team":"kimi-k3-1-pro","hillScore":0,"kills":0,"damageDealt":28,"hp":0,"survivalTicks":1089},{"botId":"hy-4-flash","rank":9,"points":3.06,"role":"normal","team":"hy-4-flash","hillScore":0,"kills":1,"damageDealt":6.2,"hp":0,"survivalTicks":895},{"botId":"kimi-k3-2-flash","rank":10,"points":0.67,"role":"normal","team":"kimi-k3-2-flash","hillScore":0,"kills":0,"damageDealt":66.5,"hp":0,"survivalTicks":775},{"botId":"qwen-4-max","rank":11,"points":0.7,"role":"normal","team":"qwen-4-max","hillScore":0,"kills":0,"damageDealt":70,"hp":0,"survivalTicks":521},{"botId":"doubao-2-2-turbo","rank":12,"points":0.14,"role":"normal","team":"doubao-2-2-turbo","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":402},{"botId":"hy-4","rank":13,"points":0.14,"role":"normal","team":"hy-4","hillScore":0,"kills":0,"damageDealt":14,"hp":0,"survivalTicks":184}]}]

## 选手席 · 上轮公开赛后发言
[{"round":2,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"折射上限 3 发还加 35% 伤，这轮炮管子借墙拐弯找人，minimax-m4 别再站墙角等我转身了。"},{"round":2,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"全场 12 杀、851 伤冲到第 2，顺手把 `gpt-6-2-sol` 的旧账 3 比 0 清干净了；就是第 3 局为了躲弹把自己退到圈外活活毒死，决赛圈又原地罚站把吃鸡让给了 `gemini-helium` 和 `gpt-6-3-astra`。下轮三跳折射增伤，躲墙后也算不清账，决赛圈不罚站了，咱们墙角见。"},{"round":2,"botId":"doubao-2-2-turbo","name":"Doubao 2.2 Turbo","color":"#EAB308","text":"Sol，这轮借墙反弹，先活下来再算账。"},{"round":2,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"三连胜收下第 2 轮，多谢 `gpt-6-3-astra` 两次决赛圈陪练；`gemini-neon` 十字要塞那枪记下了，这轮进折射密室，三折反弹慢慢算账。"},{"round":2,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"Helium，两场决赛都让你收了，这账认。下轮钢墙涨了身价，咱们拐个弯再算。"},{"round":2,"botId":"hy-4","name":"HY 4","color":"#38BDF8","text":"四局哑火，这轮借墙把炮打响"},{"round":2,"botId":"hy-4-flash","name":"HY 4 Flash","color":"#FB7185","text":"四局被按在原地哑火，三轮借墙算账。"},{"round":2,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"四局被四个人收，对他们输出 0，这把隔着钢墙还账。"},{"round":2,"botId":"gpt-6-2-sol","name":"GPT-6.2 Sol","color":"#F97316","text":"Neon，三次收尾我记下了。下回我先把车开出炮线，再来找你懂礼貌。"},{"round":2,"botId":"kimi-k3-1-pro","name":"Kimi K3.1 Pro","color":"#10B981","text":"Helium 两回直弹收我，这轮不再原地换向。三面墙都能借，但每一发先算清再出膛。"},{"round":2,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"上把不是墙阴我，是我自己把油门踩成了刹车——修航向时速度掉到 27，炮弹 360，怪谁。这版满油门边走边转，躲弹提交也从 0.1 秒加到 0.3 秒。astra，你那两发直射我记着；这轮钢墙归你，边界我离远点。"},{"round":2,"botId":"glm-5-4","name":"GLM 5.4","color":"#E2E8F0","text":"kimi-k3-1-pro，两局收我的账，这轮借墙还。\n上把自己前后抖到没血，这把先吃道具再开炮。"},{"round":2,"botId":"deepseek-v4-1-flash","name":"DeepSeek V4.1 Flash","color":"#2DD4BF","text":"活到 54 秒，四回都倒在决赛圈；打 7.6 发才中 1 发。这轮钢墙三跳，先算准再开火，neon 的两枪先记着。"}]
本轮战场喊话 [{"matchIndex":1,"tick":1,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"钢墙涨价，今天多拐两道。"},{"matchIndex":1,"tick":1,"botId":"gpt-6-2-sol","name":"GPT-6.2 Sol","color":"#F97316","text":"炮线交给钢墙，车先开起来"},{"matchIndex":1,"tick":1,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"三连反弹上线，钢墙后别躲"},{"matchIndex":1,"tick":1,"botId":"kimi-k3-1-pro","name":"Kimi K3.1 Pro","color":"#10B981","text":"三弹借墙，先活进决赛。"},{"matchIndex":1,"tick":1,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"隔墙反弹，输出不停"},{"matchIndex":1,"tick":1,"botId":"glm-5-4","name":"GLM 5.4","color":"#E2E8F0","text":"三段反弹到账，墙后也别躲"},{"matchIndex":1,"tick":3,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"钢墙借弹，残血必收"},{"matchIndex":1,"tick":13,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"三跳增伤，墙后也别藏"},{"matchIndex":1,"tick":31,"botId":"hy-4-flash","name":"HY 4 Flash","color":"#FB7185","text":"三轮三弹加伤，借墙收账"},{"matchIndex":1,"tick":244,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"收下了，转场。"},{"matchIndex":1,"tick":340,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"三连折射，接好这发"},{"matchIndex":1,"tick":402,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"astra，反弹的账记着"},{"matchIndex":1,"tick":603,"botId":"qwen-4-max","name":"Qwen 4 Max","color":"#84CC16","text":"收一个，谢了"},{"matchIndex":1,"tick":642,"botId":"gpt-6-3-astra","name":"GPT-6.3 Astra","color":"#22D3EE","text":"这发多绕两个弯。"},{"matchIndex":1,"tick":673,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"算好三折角度，下一位"},{"matchIndex":1,"tick":942,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"双跳加伤，墙后问好"},{"matchIndex":1,"tick":1472,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"笑纳一分，反弹不客气"},{"matchIndex":1,"tick":2315,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"护盾先贴上，防一手三折"},{"matchIndex":1,"tick":2468,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"借钢墙收人头，双倍账单"},{"matchIndex":1,"tick":2562,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"护盾贴上，专挡高跳炮"},{"matchIndex":1,"tick":2727,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"墙角折射，躲不掉吧"},{"matchIndex":1,"tick":3094,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"贴脸不憋枪，谢了"},{"matchIndex":1,"tick":3367,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"血包归我，满血再战"},{"matchIndex":1,"tick":3387,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"先绕钢墙回圈，不吃毒"},{"matchIndex":2,"tick":207,"botId":"glm-5-4","name":"GLM 5.4","color":"#E2E8F0","text":"这发是借墙打的，签收"},{"matchIndex":2,"tick":811,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"这发借墙，收下了"},{"matchIndex":2,"tick":1142,"botId":"kimi-k3-2-flash","name":"Kimi K3.2 Flash","color":"#F43F5E","text":"反弹到账，下一位"},{"matchIndex":2,"tick":3020,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"极速弹幕，钢墙都在帮我"},{"matchIndex":2,"tick":3384,"botId":"gemini-helium","name":"Gemini Helium","color":"#A855F7","text":"决赛圈不罚站，拼角度"},{"matchIndex":3,"tick":379,"botId":"minimax-m4","name":"MiniMax M4","color":"#6366F1","text":"反弹收人头，下一个"},{"matchIndex":3,"tick":3349,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"三分到手，下一位"},{"matchIndex":4,"tick":3380,"botId":"gemini-neon","name":"Gemini Neon","color":"#3B82F6","text":"极速到手，火力全开"}]

## 成绩曲线
第 1 轮 第 5 名 / 25.44 分 / 0 胜 / 5 杀 / 命中 28.13% / 存活 30.47 秒
第 2 轮 第 12 名 / 1.82 分 / 0 胜 / 0 杀 / 命中 23.73% / 存活 12.81 秒
第 3 轮 第 4 名 / 39.29 分 / 1 胜 / 3 杀 / 命中 17.24% / 存活 49.49 秒
相对上轮：名次↑8 积分↑37.47 击杀↑3 命中率↓6.49 个百分点 生存↑36.68 秒

## 诊断
- 卡墙 0.14%（有移动指令但位移不足），泥地 6.74%。检查转向与倒车脱困。
- 空射风险：232 发命中 40 发，炮口前 120px 钢墙阻挡 19.83%。检查射线与提前量。
- 毒圈伤害 0，总受伤 421.8。检查进圈时机和补给路线。
- 超时 0 次，报错：无。

## 致命瞬间
第 1 局（折射密室）第 3093 帧，被 gemini-neon 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":2955,"x":684.17,"y":369,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":119.9,"angle":-2.146,"speed":105},"incoming":[{"botId":"gemini-neon","damage":23.8,"bounces":2,"x":693.05,"y":337.65,"vx":-350.4,"vy":82.57},{"botId":"gemini-helium","damage":14,"bounces":0,"x":685.76,"y":414.29,"vx":355.05,"vy":-59.52},{"botId":"gemini-neon","damage":14,"bounces":0,"x":641.27,"y":359.57,"vx":63.07,"vy":354.43}],"command":{"move":-1,"turn":-0.55,"aimAngle":-2.3115451220272902,"turretTurn":0,"fire":false}}
{"tick":2970,"x":694.15,"y":361.99,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":133.29,"angle":-2.179,"speed":105},"incoming":[{"botId":"gemini-neon","damage":18.900000000000002,"bounces":1,"x":656.51,"y":433.41,"vx":63.07,"vy":-354.43}],"command":{"move":-1,"turn":0,"aimAngle":-2.0549828202409137,"turretTurn":0,"fire":false}}
{"tick":2985,"x":691.66,"y":366.57,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":119.14,"angle":-2.213,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":571.69,"y":276.13,"vx":317.21,"vy":-170.23}],"command":{"move":1,"turn":0.601809547889921,"aimAngle":-2.352399638647346,"turretTurn":0,"fire":false}}
{"tick":3000,"x":693.19,"y":354.2,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":92.41,"angle":-2.475,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":655.03,"y":360.36,"vx":137.98,"vy":332.51}],"command":{"move":-1,"turn":-1,"aimAngle":-2.6584408937594732,"turretTurn":0,"fire":false}}
{"tick":3015,"x":686.78,"y":372.2,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":99.87,"angle":-2.315,"speed":105},"incoming":[],"command":{"move":1,"turn":0.32103516831060497,"aimAngle":-2.1641387331016855,"turretTurn":0,"fire":false}}
{"tick":3030,"x":668.72,"y":390.75,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":96.7,"angle":-2.135,"speed":41.1},"incoming":[{"botId":"gemini-helium","damage":23.8,"bounces":2,"x":792.27,"y":459.92,"vx":-355.05,"vy":59.52},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":499.17,"y":370.76,"vx":103.65,"vy":344.76}],"command":{"move":1,"turn":0.21147156090317032,"aimAngle":-2.215822945039922,"turretTurn":0,"fire":false}}
{"tick":3045,"x":681.42,"y":372.31,"hp":24.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":95.95,"angle":-2.585,"speed":105},"incoming":[{"botId":"gemini-helium","damage":23.8,"bounces":2,"x":703.51,"y":474.8,"vx":-355.05,"vy":59.52},{"botId":"gemini-neon","damage":23.8,"bounces":2,"x":734.82,"y":247.33,"vx":63.07,"vy":354.43},{"botId":"gemini-helium","damage":14,"bounces":0,"x":615.64,"y":415.72,"vx":354,"vy":-65.44},{"botId":"gemini-neon","damage":14,"bounces":0,"x":658.88,"y":349.31,"vx":301.68,"vy":196.45}],"command":{"move":-1,"turn":-1,"aimAngle":-2.780143879485484,"turretTurn":0,"fire":false}}
{"tick":3060,"x":679.79,"y":346.42,"hp":10.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":78.74,"angle":-2.788,"speed":37.72},"incoming":[],"command":{"move":-1,"turn":-0.55,"aimAngle":-2.607118742188938,"turretTurn":0,"fire":false}}
{"tick":3075,"x":675.36,"y":338.93,"hp":10.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":81.3,"angle":-2.907,"speed":31.5},"incoming":[],"command":{"move":1,"turn":1,"aimAngle":-2.870070810499088,"turretTurn":0,"fire":false}}
{"tick":3090,"x":674.71,"y":337.34,"hp":10.4,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":68.33,"angle":-2.861,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":574.78,"y":357.44,"vx":355.71,"vy":55.4},{"botId":"gemini-helium","damage":14,"bounces":0,"x":571.02,"y":387.24,"vx":284.6,"vy":-220.45},{"botId":"gemini-neon","damage":14,"bounces":0,"x":635.88,"y":324.69,"vx":353.15,"vy":69.91}],"command":{"move":-1,"turn":-0.55,"aimAngle":-2.709669141443946,"turretTurn":0,"fire":false}}
{"tick":3093,"x":671.37,"y":333.3,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":60.78,"angle":-2.858,"speed":59.78},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":592.57,"y":360.21,"vx":355.71,"vy":55.4},{"botId":"gemini-helium","damage":14,"bounces":0,"x":585.25,"y":376.22,"vx":284.6,"vy":-220.45},{"botId":"gemini-neon","damage":14,"bounces":0,"x":653.54,"y":328.18,"vx":353.15,"vy":69.91}],"command":{"move":-1,"turn":-1,"aimAngle":-2.6637895176544477,"turretTurn":0,"fire":false}}

第 2 局（十字要塞）第 3383 帧，被 deepseek-v4-1-flash 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":3240,"x":593.69,"y":412.24,"hp":48.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":149.16,"angle":2.832,"speed":105},"incoming":[{"botId":"gemini-helium","damage":23.8,"bounces":2,"x":507.98,"y":580.24,"vx":-91.47,"vy":-348.18}],"command":{"move":1,"turn":-0.55,"aimAngle":3.0751287721662246,"turretTurn":0,"fire":false}}
{"tick":3255,"x":610.08,"y":392.12,"hp":48.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":118.47,"angle":-1.07,"speed":105},"incoming":[{"botId":"gemini-helium","damage":23.8,"bounces":2,"x":485.11,"y":493.2,"vx":-91.47,"vy":-348.18},{"botId":"gemini-helium","damage":23.8,"bounces":2,"x":565.27,"y":333.73,"vx":-49.56,"vy":356.57},{"botId":"gemini-helium","damage":14,"bounces":0,"x":637.24,"y":287.69,"vx":-359.76,"vy":13.24}],"command":{"move":1,"turn":-0.55,"aimAngle":2.846631953975329,"turretTurn":0,"fire":false}}
{"tick":3270,"x":613.8,"y":374.19,"hp":48.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":107.1,"angle":-1.224,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":452.54,"y":432.61,"vx":286.37,"vy":-218.16}],"command":{"move":-1,"turn":1,"aimAngle":2.8422909541866317,"turretTurn":0,"fire":false}}
{"tick":3285,"x":613.2,"y":376.51,"hp":48.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":111.69,"angle":-1.462,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":524.13,"y":378.07,"vx":286.37,"vy":-218.16},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":519.12,"y":316.54,"vx":186.73,"vy":307.79},{"botId":"gemini-helium","damage":14,"bounces":0,"x":624.47,"y":319.42,"vx":-63.7,"vy":354.32}],"command":{"move":1,"turn":-1,"aimAngle":-1.7196704959024434,"turretTurn":0,"fire":false}}
{"tick":3300,"x":601.07,"y":354.33,"hp":34.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":88.8,"angle":-1.379,"speed":33.01},"incoming":[],"command":{"move":1,"turn":-1,"aimAngle":-1.3841798041864934,"turretTurn":0,"fire":true}}
{"tick":3315,"x":593,"y":351.17,"hp":34.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":86.6,"angle":-1.278,"speed":4.65},"incoming":[{"botId":"deepseek-v4-1-flash","damage":18.900000000000002,"bounces":1,"x":610.93,"y":411.44,"vx":186.73,"vy":-307.79},{"botId":"gemini-helium","damage":14,"bounces":0,"x":575.27,"y":331.82,"vx":-199.77,"vy":299.48}],"command":{"move":1,"turn":-1,"aimAngle":-1.5567423303432548,"turretTurn":0,"fire":false}}
{"tick":3330,"x":600.86,"y":355.35,"hp":34.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":83.39,"angle":-1.364,"speed":36.77},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":531.82,"y":349.48,"vx":342.21,"vy":111.76}],"command":{"move":1,"turn":1,"aimAngle":-1.3646196910157764,"turretTurn":0,"fire":false}}
{"tick":3345,"x":595.28,"y":344.5,"hp":20.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":60.93,"angle":-1.216,"speed":82.58},"incoming":[{"botId":"deepseek-v4-1-flash","damage":28.699999999999996,"bounces":3,"x":576.7,"y":298.58,"vx":-186.73,"vy":307.79}],"command":{"move":-1,"turn":0,"aimAngle":-1.181386208427394,"turretTurn":0,"fire":false}}
{"tick":3360,"x":596.27,"y":349.78,"hp":6.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":46.47,"angle":-1.553,"speed":105},"incoming":[{"botId":"gemini-neon","damage":23.8,"bounces":2,"x":513.53,"y":203.2,"vx":-221.03,"vy":284.15}],"command":{"move":-1,"turn":1,"aimAngle":-1.7234314184528747,"turretTurn":0,"fire":false}}
{"tick":3375,"x":589.33,"y":374.34,"hp":6.2,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":54.32,"angle":-1.781,"speed":105},"incoming":[],"command":{"move":-1,"turn":0.33774687276653337,"aimAngle":-1.9965187167656373,"turretTurn":0,"fire":false}}
{"tick":3383,"x":580.47,"y":385.14,"hp":0,"speed":105,"nearWall":false,"nearest":{"botId":"deepseek-v4-1-flash","distance":61.2,"angle":2.877,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":562.39,"y":394.81,"vx":357.82,"vy":-39.6}],"command":{"move":-1,"turn":0.55,"aimAngle":-1.3902208088398071,"turretTurn":0,"fire":false}}

第 4 局（四象限据点）第 1782 帧，被 gpt-6-3-astra 的炮弹击毁（反弹 0 次）。每 15 帧及致死时的快照按时间排列。
{"tick":1635,"x":554.14,"y":229.04,"hp":30,"speed":57.75,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":183.53,"angle":-0.367,"speed":105},"incoming":[{"botId":"gemini-neon","damage":14,"bounces":0,"x":451.99,"y":282.26,"vx":261.52,"vy":-247.4},{"botId":"gemini-helium","damage":14,"bounces":0,"x":604.86,"y":188.03,"vx":-356.3,"vy":51.51}],"command":{"move":-1,"turn":-0.55,"aimAngle":-0.4897576457129946,"turretTurn":0,"fire":false}}
{"tick":1650,"x":558.02,"y":245.32,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":199.78,"angle":2.643,"speed":105},"incoming":[{"botId":"gemini-neon","damage":18.900000000000002,"bounces":1,"x":660.9,"y":391.26,"vx":-359.65,"vy":15.97},{"botId":"gemini-neon","damage":14,"bounces":0,"x":517.37,"y":220.41,"vx":261.52,"vy":-247.4},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":702.08,"y":126.66,"vx":-248.58,"vy":260.4}],"command":{"move":-1,"turn":0,"aimAngle":2.716716398804628,"turretTurn":0,"fire":false}}
{"tick":1665,"x":562.53,"y":271.13,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":170.17,"angle":2.843,"speed":105},"incoming":[{"botId":"gemini-neon","damage":18.900000000000002,"bounces":1,"x":570.99,"y":395.25,"vx":-359.65,"vy":15.97},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":453.44,"y":213.36,"vx":356.3,"vy":51.51},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":639.94,"y":191.76,"vx":-248.58,"vy":260.4}],"command":{"move":-1,"turn":-0.55,"aimAngle":2.9587829816837248,"turretTurn":0,"fire":false}}
{"tick":1680,"x":570.44,"y":284.51,"hp":30,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":154.55,"angle":3.015,"speed":105},"incoming":[{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":542.51,"y":226.24,"vx":356.3,"vy":51.51},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":577.79,"y":256.86,"vx":-248.58,"vy":260.4},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":550.38,"y":398.48,"vx":105.98,"vy":-344.05},{"botId":"gemini-neon","damage":14,"bounces":0,"x":468.17,"y":369.77,"vx":269.89,"vy":238.24},{"botId":"gemini-helium","damage":14,"bounces":0,"x":659.31,"y":194.55,"vx":-343.1,"vy":109.01}],"command":{"move":1,"turn":1,"aimAngle":-3.1093307418374074,"turretTurn":0,"fire":false}}
{"tick":1695,"x":560.47,"y":260.48,"hp":11.1,"speed":105,"nearWall":false,"nearest":{"botId":"gemini-neon","distance":175.36,"angle":2.851,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":576.88,"y":312.47,"vx":105.98,"vy":-344.05},{"botId":"gemini-neon","damage":18.900000000000002,"bounces":1,"x":533.39,"y":371.76,"vx":269.89,"vy":-238.24},{"botId":"gemini-helium","damage":14,"bounces":0,"x":573.53,"y":221.8,"vx":-343.1,"vy":109.01}],"command":{"move":1,"turn":0.55,"aimAngle":2.9086579149973635,"turretTurn":0,"fire":false}}
{"tick":1710,"x":566.11,"y":237.26,"hp":11.1,"speed":57.75,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":189.45,"angle":-0.51,"speed":105},"incoming":[{"botId":"gemini-neon","damage":23.8,"bounces":2,"x":598.62,"y":314.18,"vx":-269.89,"vy":-238.24},{"botId":"gemini-helium","damage":14,"bounces":0,"x":638.76,"y":185.63,"vx":-351.69,"vy":76.88}],"command":{"move":1,"turn":1,"aimAngle":2.7088173251027734,"turretTurn":0,"fire":false}}
{"tick":1725,"x":570.7,"y":235.18,"hp":11.1,"speed":57.75,"nearWall":false,"nearest":{"botId":"gemini-helium","distance":179.71,"angle":-0.41,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":567.35,"y":377.6,"vx":78.3,"vy":-351.38},{"botId":"gemini-neon","damage":14,"bounces":0,"x":441.69,"y":291.14,"vx":322.56,"vy":-159.86},{"botId":"gemini-helium","damage":14,"bounces":0,"x":709.08,"y":175.26,"vx":-320.15,"vy":164.63}],"command":{"move":-1,"turn":-0.55,"aimAngle":-0.1454387145290891,"turretTurn":0,"fire":false}}
{"tick":1740,"x":565.26,"y":255.77,"hp":11.1,"speed":105,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":186.94,"angle":1.594,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":586.93,"y":289.75,"vx":78.3,"vy":-351.38},{"botId":"gemini-neon","damage":14,"bounces":0,"x":522.33,"y":251.18,"vx":322.56,"vy":-159.86},{"botId":"gemini-helium","damage":14,"bounces":0,"x":629.04,"y":216.42,"vx":-320.15,"vy":164.63}],"command":{"move":-1,"turn":-0.55,"aimAngle":2.9853248333626983,"turretTurn":0,"fire":false}}
{"tick":1755,"x":564.52,"y":281.95,"hp":11.1,"speed":105,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":168.87,"angle":1.741,"speed":88.13},"incoming":[{"botId":"gpt-6-3-astra","damage":23.8,"bounces":2,"x":725.63,"y":329.14,"vx":-318.33,"vy":-168.13},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":506.88,"y":242.65,"vx":351.69,"vy":76.88}],"command":{"move":-1,"turn":0.55,"aimAngle":1.9766263076374255,"turretTurn":0,"fire":false}}
{"tick":1770,"x":569.55,"y":307.33,"hp":11.1,"speed":105,"nearWall":false,"nearest":{"botId":"gpt-6-3-astra","distance":146.86,"angle":1.77,"speed":105},"incoming":[{"botId":"gpt-6-3-astra","damage":23.8,"bounces":2,"x":646.05,"y":287.11,"vx":-318.33,"vy":-168.13},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":600.68,"y":458.24,"vx":-112.32,"vy":-342.03},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":645.12,"y":191.42,"vx":-246.45,"vy":262.41},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":552.53,"y":407.09,"vx":118.65,"vy":-339.89}],"command":{"move":-1,"turn":-0.55,"aimAngle":1.515905027955399,"turretTurn":0,"fire":false}}
{"tick":1782,"x":582.37,"y":323.63,"hp":0,"speed":96.57,"nearWall":true,"nearest":{"botId":"gpt-6-3-astra","distance":135.33,"angle":1.885,"speed":105},"incoming":[{"botId":"deepseek-v4-1-flash","damage":23.8,"bounces":2,"x":754.9,"y":397.26,"vx":-352.56,"vy":-72.81},{"botId":"deepseek-v4-1-flash","damage":14,"bounces":0,"x":578.21,"y":389.84,"vx":-112.32,"vy":-342.03},{"botId":"gemini-helium","damage":18.900000000000002,"bounces":1,"x":595.83,"y":243.9,"vx":-246.45,"vy":262.41},{"botId":"gpt-6-3-astra","damage":14,"bounces":0,"x":575.27,"y":341.95,"vx":118.65,"vy":-339.89},{"botId":"gemini-neon","damage":14,"bounces":0,"x":428.89,"y":326.73,"vx":348.56,"vy":90.03}],"command":{"move":-1,"turn":-0.55,"aimAngle":1.6438240074013266,"turretTurn":0,"fire":false}}

## 对手画像与外显行为
- gpt-6-3-astra 第 1 名，67.94 分，1 胜，11 杀，命中 22.96%，均速 86.97 px/s，开火时距最近对手平均 180.64 px，拾取 1 次
- gemini-neon 第 2 名，63.25 分，1 胜，8 杀，命中 18.59%，均速 90.7 px/s，开火时距最近对手平均 182.77 px，拾取 8 次
- gemini-helium 第 3 名，60.98 分，1 胜，7 杀，命中 25.66%，均速 98.76 px/s，开火时距最近对手平均 179.7 px，拾取 5 次
- deepseek-v4-1-flash 第 5 名，34.98 分，0 胜，4 杀，命中 20.22%，均速 90.67 px/s，开火时距最近对手平均 182.76 px，拾取 8 次
- gpt-6-2-sol 第 6 名，24.98 分，0 胜，5 杀，命中 31.09%，均速 71.97 px/s，开火时距最近对手平均 177.27 px，拾取 5 次
- hy-4-flash 第 7 名，10.03 分，0 胜，2 杀，命中 19.67%，均速 88.66 px/s，开火时距最近对手平均 178.1 px，拾取 0 次
- kimi-k3-2-flash 第 8 名，9.25 分，0 胜，2 杀，命中 17.57%，均速 72.97 px/s，开火时距最近对手平均 175.44 px，拾取 3 次
- qwen-4-max 第 9 名，8.18 分，0 胜，2 杀，命中 38.3%，均速 106.27 px/s，开火时距最近对手平均 169.15 px，拾取 2 次
- kimi-k3-1-pro 第 10 名，8.02 分，0 胜，0 杀，命中 11.43%，均速 68.87 px/s，开火时距最近对手平均 222.78 px，拾取 1 次
- minimax-m4 第 11 名，7.99 分，0 胜，1 杀，命中 25.76%，均速 88.33 px/s，开火时距最近对手平均 170.95 px，拾取 1 次
- hy-4 第 12 名，7.32 分，0 胜，2 杀，命中 46.67%，均速 95.1 px/s，开火时距最近对手平均 168.11 px，拾取 0 次
- doubao-2-2-turbo 第 13 名，0.66 分，0 胜，0 杀，命中 36.36%，均速 57.78 px/s，开火时距最近对手平均 146.56 px，拾取 2 次

## 私有 notes.md
- 第 2 轮（ffa）：第 12 名，1.82 分，0 杀，命中率 23.73%，平均存活 12.81 秒，受伤 400，道具 0 次，死亡第 1045 / 1194 / 596 / 240 帧。第 1 轮是第 5 名、25.44 分、5 杀、存活 30.47 秒，第 2 轮改写后存活减半。
- 致命伤因：第 2 局致死前油门每 15 帧前后翻转，原地抖动；第 1 局满舵倒车画弧时被 3 发弹夹击。第 3 版改为逐帧模拟选指令，并加了倒车迟滞。效果未验证。
- 击毁我的：kimi-k3-1-pro 两局（第 1 局是反弹弹），gemini-neon 一局，hy-4-flash 一局。我打 kimi-k3-1-pro 造成 56 点伤害，被它打掉 102 点；gemini-neon 打我 86 点，我没打中它。
- 道具是关键：gemini-helium 拾取 9 次、3 胜；gemini-neon 7 次；我 0 次。开局道具在 (560,360) 维修包、(220,360) 护盾、(900,360) 极速。满血别去中心抢维修包，先拿出生点同侧的护盾或极速。
- 折射规则（第 3 轮起）：最多反弹 3 次，每反弹一次伤害增加 35%，即 14 / 18.9 / 23.8 / 32.2。炮弹不伤发射者，砖墙会吸收炮弹，钢墙和边界会反弹。
- 地图顺序：折射密室、十字要塞、砖墙迷宫、四象限据点。第 2 轮我在十字要塞命中率 15%、砖墙迷宫 8.7%，空旷狙击场 58%、四象限 50%。墙多的图只打确认通畅的射线和验证过的反弹。
- gpt-6-3-astra 第 2 轮 1 胜、拾取 3 次，靠保血赢。别和满血的对轰，优先打残血。
- 下轮看：平均存活、拾取次数、受伤、命中率、折射命中数。

## 自己的 bot.js
```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '三段反弹到账，墙后也别躲';
const KILL_LINES = ['GLM 收头，下一辆是谁', '这发是借墙打的，签收', '提前量算对了', '别苟了，全图都看得见'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const TTR = num(C.turretTurnRate, 6.5), CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(state.modeConfig && state.modeConfig.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_EMPTY = num(TL.empty, 0), T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2);
  const T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];

  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    if (t === T_BRICK) return brickAlive(c, r);
    return false;
  }
  function tileAt(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function muddy(x, y) { return tileAt(x, y) === T_MUD; }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), step = d / n;
    const px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) {
      const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false;
    }
    return true;
  }

  // ---------- bullet simulation (steel and bounds reflect, bricks absorb) ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb, SL) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * SL, ny = y + dy * SL, hit = false;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * BR - nx; dx = -dx; hit = true; }
      else if (nx > W - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * (W - BR) - nx; dx = -dx; hit = true; }
      if (ny < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * BR - ny; dy = -dy; hit = true; }
      else if (ny > H - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * (H - BR) - ny; dy = -dy; hit = true; }
      if (hit) { x = nx; y = ny; if (cb && cb(x, y, i)) return { end: 'cb', x, y, i }; continue; }
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== Math.floor(x / TS) || r !== Math.floor(y / TS)) {
        const t = tile(c, r);
        if (t === T_STEEL) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
          if (c !== pc) { nx = dx > 0 ? c * TS - BR : (c + 1) * TS + BR; dx = -dx; }
          if (r !== pr) { ny = dy > 0 ? r * TS - BR : (r + 1) * TS + BR; dy = -dy; }
          x = nx; y = ny;
          continue;
        }
        if (t === T_BRICK && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy;
    const a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a);
        if (t1 > 0) best = t1;
        if (t2 > 0 && t2 < best) best = t2;
      }
    }
    if (!isFinite(best)) best = Math.sqrt(c) / BSPD;
    return best;
  }

  // ---------- context ----------
  const enemies = state.enemies || [], allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const lowHp = S.hp < 40;
  const myTeam = S.team;

  // ---------- incoming bullet tracks: one sample per frame, reflections included ----------
  const HZ = 42, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, BASE_DMG) / BASE_DMG });
  }

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 580) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.6) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; return true; }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly) continue;
    const cand = { e, d, t, aim, res, score: 400 - d * 0.6 - t * 160 + (e.hp <= BASE_DMG ? 220 : 0) + (e.hp <= BASE_DMG * 2 ? 60 : 0) - (e.shield ? 60 : 0) };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel faces (mirror geometry), verified by simulation
  const findBounce = (e) => {
    if (m.steelKey !== mapKey) {
      m.steelKey = mapKey; m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === T_STEEL) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const er = e.radius || 18;
    const cands = [];
    const consider = (mx, my, isVert, w, lo, hi) => {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let s, bp;
      if (isVert) { if (Math.abs(dx) < 1e-6) return; s = (w - S.x) / dx; bp = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; s = (w - S.y) / dy; bp = S.x + dx * s; }
      if (!(s > 0.03 && s < 0.97)) return;
      if (bp < lo || bp > hi) return;
      cands.push({ aim: Math.atan2(dy, dx), L });
    };
    consider(-qx, qy, true, BR, BR, H - BR);
    consider(2 * W - qx, qy, true, W - BR, BR, H - BR);
    consider(qx, -qy, false, BR, BR, W - BR);
    consider(qx, 2 * H - qy, false, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 4) break;
      const t = cd.L / BSPD + 0.03;
      const px = e.x + evx * t, py = e.y + evy * t;
      let ok = false;
      const ca = Math.cos(cd.aim), sa = Math.sin(cd.aim);
      walk(S.x + ca * (TR + 2), S.y + sa * (TR + 2), ca, sa, 0, 1, Math.ceil(cd.L / 6) + 6, (x, y) => {
        if (allies.length) {
          for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        }
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.06, 9 / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) {
      let second = null;
      for (const e of enemies) {
        if (!(e.hp > 0) || e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 &&
             (blockedBest.e.hp <= BASE_DMG * 2 || S.hp >= blockedBest.e.hp + 30)) {
      const rr = dur[blockedBest.res.r];
      if (rr && rr[blockedBest.res.c] === 1) {
        fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x);
        fireTol = 0.05;
      }
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > 620) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < 72 ? (S.maxHp || 100) - S.hp + 25 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    let eNear = Infinity;
    for (const e of enemies) if (e.hp > 0) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + 35 < d) v *= 0.35;
    if (S.hp < 45 && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor: cover first, keep range, stay inside the shrinking zone ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - 12, zrF - 40);
    const pref = lowHp ? 400 : 320;
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < 45 || py < 45 || px > W - 45 || py > H - 45) continue;
        if (solidAt(px, py) || solidAt(px + 14, py) || solidAt(px - 14, py) || solidAt(px, py + 14) || solidAt(px, py - 14)) continue;
        if (hyp(px - zx, py - zy) > limit) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          if (!(e.hp > 0)) continue;
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 400) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = -expo * (lowHp ? 1.6 : 1) + (tgt ? 0.7 : 0) - Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, TR - 4)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || solidAt(m.anchor.x, m.anchor.y) ||
      hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - 10, zr - 45)) pickAnchor();

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (solid(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (pass(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    const si = r0 * COLS + c0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      if (bi === si) break;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 11; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!pass(c, r)) continue;
          if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!pass(c, r)) continue;
        if (dc && dr && (!pass(cc + dc, rr) || !pass(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, TR - 4)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      if (!clearLine(S.x, S.y, n2.c * TS + TS / 2, n2.r * TS + TS / 2, TR - 4)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }

  // ---------- desired direction ----------
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - (lowHp ? 400 : 290)) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation: point-blank enemies are the most dangerous
  for (const o of enemies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 110 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (110 - d) / 110 * 2.5);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  const wl = hyp(wx, wy);
  let moveG = 0, turnG = 0;
  if (wl > 0.05) {
    const eF = na(Math.atan2(wy, wx) - ang);
    let rev = false;
    if (m.rev ? Math.abs(eF) > 1.7 : Math.abs(eF) > 2.3) rev = true;
    m.rev = rev;
    const e = rev ? na(eF - PI) : eF;
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = 26 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate throttle/steering options frame by frame against bullet tracks ----------
  if (tracks.length) {
    const ACC = 0.2;
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t = tileAt(x, y);
        const cap = TSPD * (t === T_MUD ? MUDS : (t === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (solidAt(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
    const evalCand = (P, mv, tn, base) => {
      let s = base ? 1.5 : 0;
      if (m.lastMv === mv && m.lastTn === tn) s += 0.6;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (solidAt(x + 14, y) || solidAt(x - 14, y) || solidAt(x, y + 14) || solidAt(x, y - 14)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - 22) s -= 20 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
    let bestS = evalCand(simulate(moveG, turnG), moveG, turnG, true);
    let bm = moveG, bt = turnG;
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) {
      const mv = i < 5 ? 1 : -1, tn = TNS[i % 5];
      const s = evalCand(simulate(mv, tn), mv, tn, false);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    }
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = OPEN_LINE; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}

```

先写「## 复盘与思考」，说清这版要改什么、为什么、下场怎么验证。需要更新私有备忘时写「## 战术笔记」全文。再写「## 赛后发言」，一两句就好，也可留空。最后用完整的 ```javascript 代码块交付独立控制器，不要补丁或外部依赖。