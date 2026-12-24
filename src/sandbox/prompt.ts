import { DT, HEIGHT, WIDTH, defaults, modeDefaults, physics, startingItems, type GameMode, type ModeConfig } from '../engine/types'
import {
  bossDamagePointsPer100, bossKillPoints, bossWinPoints, damagePointsPer100, hillPointsPer25,
  hunterDamagePointsPer100, hunterKillPoints, hunterSurviveBonus, hunterWinPoints, killPoints, noWinnerTopPoints, placementLadder, roundPointPool,
  squad2WinPoints, squad4SecondPoints, squad4WinPoints, squadSurviveBonus,
} from '../engine/world'

export const roundScoring = `单局按上述规则累计原始分。每大轮结束时，全员原始分按占比等比兑换进本轮固定总分池 ${roundPointPool} 分（个人轮次分 = 个人原始分 / 全场原始总分 × ${roundPointPool}），确保跨模式、跨局数与跨人数时每一大轮总分权重一致。全场原始总分为零时全员得 0 分。`
const combatPoints = `每击杀 +${killPoints} 分，标准 100 血下每造成 100 点有效伤害 +${damagePointsPer100} 分。基础生命值调整后，每造成 1 倍 rules.maxHp 有效伤害 +${damagePointsPer100} 分。有效伤害仅计炮弹对敌方的实际扣血。`
export const rankPoints = `吃鸡第 1 名 ${placementLadder[0]} 分（超时无胜者首名 ${noWinnerTopPoints} 分），第 2～8 名依次 ${placementLadder.slice(1).join('/')} 分，第 9 名起及多车局末名 0 分，并列平分所占名次分（并列首名或无胜者时首位按 ${noWinnerTopPoints} 分计）。${combatPoints}`
export const hillPoints = `先达目标分或提前清场成为唯一存活方即胜。未达标清场时胜者排首位，否则据点分唯一领先者胜，最高分并列则平局。其余名次依次比据点分、存活、击杀、血量。沿用常规名次与战斗计分，额外每 25 点据点分 +${hillPointsPer25} 分，按比例计算。`
export const bossWin = `泰坦每击杀 +${bossKillPoints} 分，每造成 100 点有效伤害 +${bossDamagePointsPer100} 分，清场胜另加 +${bossWinPoints} 分。联军击毁泰坦的最后一击 +${hunterKillPoints} 分，对泰坦每造成 100 点有效伤害 +${hunterDamagePointsPer100} 分。泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +${hunterWinPoints} 分，存活者再加 +${hunterSurviveBonus} 分。0 伤害且无击杀者不享胜利与加分。超时双方仍在或同归于尽为平局，只算击杀与伤害分。`

export function squadWin(mode: 'squad2' | 'squad4') {
  const bonus = mode === 'squad2' ? squad2WinPoints : squad4WinPoints
  const second = mode === 'squad4' ? `有胜队时，其余队按团队据点分、存活人数、击杀、有效伤害依次降序决出亚军。亚军队每名有效贡献者 +${squad4SecondPoints} 分，并列时除以并列队数。` : ''
  return `团战默认无缩圈，同队免友伤。全歼敌队成为唯一存活队，或团队据点分先达目标（默认 100 分）即胜。限时多队存活或全灭时，团队据点分唯一领先者胜，最高分并列则平局。多队争夺停分，单队独占按固定速率得分，圈内队友平分个人贡献。无常规名次分。${combatPoints}个人占点每 25 分 +${hillPointsPer25} 分，按比例计算。防划水：有有效伤害、击杀或个人占点贡献任一项才享团队奖励。胜队有效贡献者记 1 胜并 +${bonus} 分，存活者再 +${squadSurviveBonus} 分。${second}0 贡献者不记胜场、无团队奖励。`
}

export const template = `function think(state, memory) {
  const { self, enemies, tick } = state
  const dist = t => Math.hypot(t.x - self.x, t.y - self.y)
  const target = enemies.sort((a, b) => dist(a) - dist(b))[0]
  if (!target) return { move: 1, turn: 0.35 }
  const aimAngle = Math.atan2(target.y - self.y, target.x - self.x)
  const diff = a => Math.atan2(Math.sin(a), Math.cos(a))
  memory.side ??= 1
  if (tick % 180 === 0) memory.side *= -1
  const turn = diff(aimAngle - self.angle + memory.side * 0.5)
  const move = dist(target) > 130 ? 1 : -0.5
  const fire = Math.abs(diff(aimAngle - self.turretAngle)) < 0.14
  const say = tick % 360 === 0 ? '锁定目标！' : ''
  return { move, turn, aimAngle, fire, say }
}
`

export function zoneBrief(config: ModeConfig, maxTicks?: number) {
  const initial = Math.hypot(WIDTH, HEIGHT) / 2
  const duration = maxTicks && maxTicks * DT
  const end = duration ? Math.max(physics.zoneMinRadius, initial - duration * config.zoneShrinkRate) : undefined
  const reachSec = config.zoneShrinkRate > 0 ? (initial - physics.zoneMinRadius) / config.zoneShrinkRate : Infinity
  const closing = duration && duration > reachSec
    ? `约 ${reachSec.toFixed(1)} 秒收紧至最低半径 ${physics.zoneMinRadius}px（直径 ${2 * physics.zoneMinRadius}px），随后约 ${(duration - reachSec).toFixed(1)} 秒极限贴脸决战`
    : `最低 ${physics.zoneMinRadius}px`
  const rate = maxTicks ? config.zoneShrinkRate : 'modeConfig.zoneShrinkRate（默认 ' + config.zoneShrinkRate + '）'
  const damage = maxTicks ? config.zoneDamagePerSec : 'modeConfig.zoneDamagePerSec（默认 ' + config.zoneDamagePerSec + '）'
  return `安全区中心固定在 (${WIDTH / 2}, ${HEIGHT / 2})，初始半径 ${initial.toFixed(1)}px。shrinking=true 时从第 1 帧（开局 0 秒）立刻以 ${rate} px/s 连续缩圈，${closing}${end === undefined ? '' : `，打满时半径 ${end.toFixed(1)}px`}。车心出圈后每帧持续扣血（${damage} 点/秒），无视护盾。`
}

export function pickupBrief(mode?: GameMode) {
  const [heal, shield, rapid] = startingItems(mode ?? 'ffa')
  const pos = (p: typeof heal) => `(${p.x}, ${p.y})`
  const boss = mode ? '' : `（泰坦模式改在 ${pos(startingItems('boss')[0])}）`
  return `开局第 0 帧投放 3 个道具，维修包 ${pos(heal)}${boss}、护盾 ${pos(shield)}、极速 ${pos(rapid)}。此后每 ${physics.pickupIntervalSec} 秒尝试随机补刷 1 个。缩圈开启时补刷只落在当前安全区内，场上最多同时保留 ${physics.maxPickups} 个道具。`
}

export const controllerSpec = `入口 think(state, memory)，每秒调用 60 次。memory 每辆车独享，每局重置。state 是当帧快照。
左上为原点，x 向右、y 向下，角度用弧度，0 朝右，顺时针为正。距离用像素，时间用秒。
state.tick 从 0 起，dt 为每帧秒数。scenario 含 mapIndex、mapName、matchIndex（从1起）、totalMatches、maxTicks、timeLeftSec（不限时为0帧和null秒）、可选 mutatorName 和 mutatorSummary。
arena{width:1120,height:720,tileSize:40,cols:28,rows:18,grid,durability,tiles}。grid[行][列] 标记地形，durability 同坐标给出砖墙实时剩余耐久，非砖为0。tiles 含 empty=0,steel=1,brick=2,mud=3,boost=4,brickMaxHp=3,mudSpeedScale 默认0.55,boostSpeedScale=1.45。钢墙和边界可反弹，砖墙每次中弹减1并吸收炮弹，归零消失。泥地和加速带按车心生效。
self、enemies[]（视野内存活敌人）、allies[]（全部存活队友，不受视野限制，均不含自身）的字段有 id,botId,name,color,team,role(normal/boss/hunter),radius,x,y,vx,vy,angle(底盘),turretAngle,hp,maxHp,shield,shieldRegen(再生倒计时),rapid,cooldown,hillScore,kills,flash,hit,recoil(后坐强度),say,speechTime,trackDistance。
bullets[] 含 x,y,vx,vy,owner(车id),botId,team,bounces(已反弹次数),maxBounces,damage(当前伤害),life。炮弹不伤发射者。pickups[] 有 x,y,type(heal 按最大血量维修，常规车和联军回复${physics.healRatio * 100}%，泰坦按 modeConfig.bossHealRatio 回复（默认${modeDefaults.bossHealRatio * 100}%）、rapid 缩短冷却至50%持续8秒、shield 抵挡一发且不叠加)。炮弹和道具按视野可见。车心距道具不超过自身半径 + ${physics.pickupRadius}px 时拾取。同帧多人触及时，推挤结束后车心最近者优先，等距按 id 升序以结算帧号轮换。
zone{active,x,y,radius} 给出当前安全区。hill{active,x,y,radius,ownerBotId,ownerTeam,contested,scores(按botId),targetScore,nextShiftTick} 给出据点状态。
团战 squad2 / squad4 同队免友伤，hill.teamScores 按 team 累计团队据点分，hill.scores 按 botId 记录个人占点贡献。队友可通过 allies[].say 读无线电。
rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire(同模型友伤),timeout(单帧毫秒)。
mode 和 modeConfig 决定专属机制。constants 含固定物理常量（如 maxPickups=${physics.maxPickups}）和 modeConfig 全部字段。默认 zoneShrinkRate=${modeDefaults.zoneShrinkRate}、zoneDamagePerSec=${modeDefaults.zoneDamagePerSec}，以当局配置为准。
ffa、ricochet、mutator 仅清场成为唯一存活方才记 1 胜。超时多方存活或全灭均平局，无人加胜场。${rankPoints}
koth ${hillPoints}
boss ${bossWin}联赛多人泰坦轮每人当 1 次泰坦，其余局为联军，全轮同图并共享空投随机序列。
联赛计分　${roundScoring}
每帧检查 rulesVersion。rulesDelta 是最近一次变化的 [{key,from,to}]。首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。
返回 {move,turn,aimAngle,fire,say}。move 前进/负值倒车，turn 底盘转向，均为 [-1,1]。aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]。fire 为布尔值，say 可选，限24字。
考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区。`

export const prompt = `为 2D 坦克混战写一个 JavaScript 控制器，只输出可直接运行的代码。
${controllerSpec}
squad2 双雄军团·6v6、squad4 四方争霸·3v3v3v3，默认无缩圈。全歼敌方或团队据点分达标即胜。限时或全灭比较团队据点分，最高分并列则平局。多队争夺停分，同队独占时平分个人占点贡献。
${zoneBrief(modeDefaults)}shrinking=false 时不缩圈，也没有圈伤。
rules.autoPickups=true 时，${pickupBrief()}自绘地图上落点被墙挡住时跳过该道具。
ffa 自由混战各自为战。boss 泰坦 team=boss，默认血量×${modeDefaults.bossHpMultiplier}（基础生命 ${defaults.maxHp} 时为 ${defaults.maxHp * modeDefaults.bossHpMultiplier} HP，每包回复 ${defaults.maxHp * modeDefaults.bossHpMultiplier * modeDefaults.bossHealRatio} HP）、伤害×${modeDefaults.bossDamageMultiplier}、射击冷却×${modeDefaults.bossCooldownMultiplier}、移速×${modeDefaults.bossSpeedMultiplier}、半径${modeDefaults.bossRadius}，开局有盾并每${modeDefaults.bossShieldRegenSec}秒补盾。联军 role=hunter,team=hunters，免友伤，击毁泰坦时有伤害或击杀的联军共享胜利。koth 山丘之王，车心独占据点每秒默认10分，多方争夺停分，达100即胜，限时据点分并列第一则平局。ricochet 弹射暗室，默认3次反弹，伤害=基础伤害×(1+bounces×ricochetDamageBonus)，默认加成0.35。mutator 每轮按预设改变参数。
constants 默认值 ${JSON.stringify({...physics, ...modeDefaults})}
参考模板如下：
${template}`
