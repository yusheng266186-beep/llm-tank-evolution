## 复盘与思考

### 1. 第 3 轮（弹射暗室）实测复盘
- **总成绩**：第 3 名 / 60.98 分 / 1 胜（十字要塞）/ 7 杀 3 死 / 均存活 56.13 秒（相对第 2 轮名次↓2、积分↓22.55、存活↓5.9 秒）。
- **输出与荣誉**：总伤害 **996.77**（较上轮 853.6 提升 143+），命中率 **25.66%**（68/265，↑1.62 个百分点），拿下**「折射狙杀」**（折射命中 16 发、折射伤害 341.5，占总伤害 34.3%）。折射密室打出 309.77 伤、29.69% 命中率。
- **上轮 4 项假设核验**：
  - 多折 EV 火控守住 22%+ 命中：**达成**（25.66%）。
  - 钢墙绕路判定把毒伤压到 10 以内：**达成**（`zoneDamageTaken` 22.63 → **9.57**）。
  - `avgMs < 3ms`、0 超时：**达成**（1.49ms / max 7.11ms / 0 超时）。
  - 十字要塞卡墙压到 0.5% 以下：**猜错未达成**，反而从 1.9% 升至 **2.22%**（总卡墙 0.57% → 1.04%）。
- **真正拖垮名次的 3 个硬伤**：
  1. **3 次死亡全在决赛圈且全死于 0 折直射**：第 1 局 3488 帧（309.77 伤只拿第 3，astra 0 折收走）、第 3 局 3348 帧（neon 0 折收走）、第 4 局 3173 帧（astra 0 折收走）。致命瞬间里暴露两个问题：贴脸 36~85px 时 `move` 在 `1/-1` 间频繁翻转，且第 3 局 3315/3330 帧贴墙掉速到 **30.27 → 0.38 px/s**；第 1 局 3390~3480 帧 `aimAngle` 在 `gpt-6-3-astra` 与 `gemini-neon` 之间大幅摆动。
  2. **空射阻挡率飙升**：`blockedShotRatio` 从 3.21% 升至 **10.57%**（约 28 发撞在炮口前 120px 钢墙上）。
  3. **道具抢得偏少**：全轮仅拾取 5 次（heal 1 / rapid 2 / shield 2），低于 `gemini-neon`（8）和 `deepseek-v4-1-flash`（8），导致决赛圈血量先天劣势。对 `gpt-6-3-astra` 伤害赢了（174.9:144）却 1-2 丢掉两个人头。

### 2. 第 4 轮（泰坦讨伐）核心改动与原因
下一轮改为 `boss` 模式（`bounces=1`、`ricochetDamageBonus=0`），地图顺序「十字要塞 → 砖墙迷宫 → 空旷狙击场 → 四象限据点」。我当前第 3 名，按规则每局前 4 名轮流当泰坦，预计会有 **1 局泰坦 + 3 局联军**。直接沿用 FFA/弹射逻辑有几处致命错配，这版（v1.3）针对性重构：

1. **修正两大角色数值 Bug**：
   - **血包回血量**：原代码用 `rules.maxHp (100)` 算 `heal`，导致泰坦（`maxHp=900`）会误以为血包只回 40 血。改为读取 `self.maxHp || env.maxHp`，泰坦实际一个维修包能回 **360 血**（抵联军 26 发有效命中！）。
   - **泰坦单发伤害与斩杀线**：改为 `selfDmg = isBoss ? damage * bossDamageMultiplier (18.9) : damage (14)`，同时来袭弹伤按 `b.damage` 及敌方角色补全，避免误算斩杀线与联军躲弹伤。
2. **泰坦专用宽体寻路与卡角战术（`role === 'boss'`）**：
   - 泰坦半径 **24px**（直径 48px > 单格 40px 净宽）。新增 `bossBlockedArr`（左右皆实心或上下皆实心的 1 格窄缝直接判为不可通行，砖墙变化时动态重算），避免卡进窄门。
   - **动态避弹缩放**：联军吃一发 18.9 伤掉 18.9% 血，必须强避弹；泰坦吃一发 14 伤仅掉 **1.56% 血**，按 `damage / selfMaxHp` 缩放避弹权重，只在多发集火或低血危局（`< 260`）强避弹，杜绝在弹幕中原地抽搐。
   - **目标黏性与拔威胁**：黏性权重加至 +68 防 12 人之间乱晃炮塔；斩杀（`<=18.9`）高加权（少一根炮管永久减 DPS），优先拔除 `rapid` 联军。
   - **抢回血与极速**：`missingHp >= 300` 或 `hp <= 580` 时维修包拉满优先级；顺路争抢 `rapid`（防联军双倍火力）；自身每 6 秒补盾，`shield` 道具降权。无盾且 `shieldRegen <= 1.6s`、残血时适当借钢墙等新盾。
3. **联军专用风筝集火战术（`role === 'hunter'`）**：
   - 联军每 100 点有效伤害 **+2 分**（平时翻倍），尾刀 **+3 分**，存活胜利再加分。策略改为：**极限距离拉扯持续输出（空旷场 330~410px，常规 260~330px，泰坦极速时再拉远）+ 侧翼交叉展开（避开队友扎堆方向）+ 尾刀收割（泰坦无盾且 `<=14` 血果断压近开枪）**。
   - 放宽对大体积泰坦（命中半径 `26px`）的远距直射阈值至 `760px`；积极开砖打通对泰坦炮线。
   - **加入队友 `allies` 碰撞避让**：防止 12 辆联军在窄路和 55px 决赛圈互顶卡死。
4. **通用修复与性能瘦身**：
   - `bounces=1` 且无增伤时自动停用 60 射线粗扫（保留 `bounces>=2` 分支备用），仅保留直射 + 稳定 1 折镜像（收紧 `minCorner>=5.0`、`minDot>=0.20`），把 `blockedShotRatio` 和帧耗时压下来。
   - 加大 `move` 前后反转惩罚（`-8.5` → `-14`），强化低速贴墙/互顶脱困检测，修掉十字要塞与砖墙迷宫的贴墙掉速问题。

### 3. 下轮验证指标
1. 泰坦局能否凭借宽体绕路、低避弹抽搐与 360 血维修包争抢拿到高击杀/清场或高额伤害分（不卡死在 1 格窄门）？
2. 联军局能否把 3 局伤害均抬到 250+（即每局 5+ 伤害分）、存活到泰坦倒下并争抢尾刀？
3. 总卡墙率能否压回 **0.5% 以下**、`blockedShotRatio` 能否降回 **5% 以下**？
4. 关闭 60 射线粗扫后 `avgMs` 是否回到 **1ms 以内**、0 超时？

## 战术笔记
- 第 3 轮战绩：第 3 名 / 60.98 分 / 1 胜（十字要塞）/ 7 杀 3 死 / 命中 25.66% (68/265) / 伤害 996.77 : 393.57 / 均存活 56.13s / 折射 16 命中 (341.5 伤，获「折射狙杀」) / 毒伤 9.57 / 卡墙 1.04%（十字要塞 2.22%）/ 空射阻挡 10.57% / 拾取 5（heal 1, rapid 2, shield 2）/ avgMs 1.49ms（max 7.11ms）。
- 宿敌账本：对 `gpt-6-3-astra` 1-2 (174.9:144，第 1/4 局决赛圈被直射收走)；对 `gemini-neon` 0-1 (84.7:86，第 3 局被直射收走)；对 `glm-5-4` 0-0 (135.8:84)；其余主要交手对手占优。
- 第 4 轮赛制：`boss` 模式（4 局，前 4 轮流泰坦），`bounces=1`，`ricochetDamageBonus=0`，地图「十字要塞」(#0) →「砖墙迷宫」(#1) →「空旷狙击场」(#2) →「四象限据点」(#3)。
- v1.3 核心改动：
  1. 修复 `selfMaxHp`（泰坦 900 血包回 360！）与 `selfDmg`（泰坦 18.9 伤斩杀线）。
  2. 泰坦模式：新增 `bossBlockedArr` 屏蔽直径 48px 过不去的 1 格窄缝；按 `damage/selfMaxHp` 缩放避弹权重避免弹幕抽搐；强化目标黏性（+68）、斩杀（+420）与断 `rapid`；超高权重争抢 360 血维修包，残血无盾且 `shieldRegen<=1.6s` 适当卡墙等盾。
  3. 联军模式：远距风筝持续输出（空旷场 330~410px，常规 260~330px），放宽泰坦远距直射至 760px，侧翼交叉展开避开队友扎堆，新增 `allies` 实体碰撞防互顶，优先抢 `rapid`/`shield` 并争夺尾刀（+3）。
  4. 通用修复：单弹模式跳过 60 射线粗扫、收紧 1 折镜像筛选、加大前后反转阻尼防 `1/-1` 抽搐、强化贴墙掉速脱困。
- 第 4 轮待验假设：
  1. 泰坦不卡窄门且能否靠维修包与稳定火控打出高伤害/清场？
  2. 联军场均有效伤害能否突破 250、减少早死与 0 伤害白板？
  3. 卡墙率是否压回 0.5% 以下、`blockedShotRatio` 压回 5% 以下、`avgMs < 1ms`？

## 赛后发言
第 3 轮拿下折射狙杀、打出近千伤害，可惜三局决赛圈被 `gpt-6-3-astra` 和 `gemini-neon` 直射收割，十字要塞还差点卡在墙缝里。这轮泰坦讨伐，不管谁坐中间当 Boss，咱们四象限和狙击场里再算总账。

```javascript
// Gemini Helium (gemini-helium) - Autonomous Tank Controller v1.3
// 适配 boss 泰坦讨伐模式（同时兼容 ffa / ricochet / koth / mutator）：
// 1. 修复角色 maxHp（泰坦血包回 360！）与单发伤害（泰坦 18.9 / 联军 14）
// 2. 泰坦模式：宽体通行图避开 1 格窄缝、按伤血比缩放避弹防抽搐、强抢维修包与极速、目标黏性卡角逐个击破
// 3. 联军模式：极限风筝持续输出、队友交叉火力展开与碰撞避让、放宽泰坦远距直射、残血抢尾刀
// 4. 通用修复：单弹模式关掉多折粗扫、收紧 1 折镜像过滤、加大前后反转阻尼与贴墙掉速脱困

const GH_INF = 1e9;
const GH_NEG_INF = -1e12;
const GH_TWO_PI = Math.PI * 2;
const GH_SQRT2 = 1.4142135623730951;

function ghClamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function ghWrapAngle(a) {
  a = (a + Math.PI) % GH_TWO_PI;
  if (a <= 0) a += GH_TWO_PI;
  return a - Math.PI;
}

function ghAngleDiff(from, to) {
  return ghWrapAngle(to - from);
}

function ghMoveAngleToward(cur, target, maxStep) {
  const d = ghAngleDiff(cur, target);
  if (Math.abs(d) <= maxStep) return ghWrapAngle(target);
  return ghWrapAngle(cur + (d > 0 ? maxStep : -maxStep));
}

function ghDistSq(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

function ghMinRelDistSq(ax, ay, avx, avy, bx, by, bvx, bvy, dur) {
  const rx = ax - bx;
  const ry = ay - by;
  const rvx = avx - bvx;
  const rvy = avy - bvy;
  const rv2 = rvx * rvx + rvy * rvy;
  let t = 0;
  if (rv2 > 1e-6 && dur > 0) {
    t = -(rx * rvx + ry * rvy) / rv2;
    if (t < 0) t = 0;
    else if (t > dur) t = dur;
  }
  const dx = rx + rvx * t;
  const dy = ry + rvy * t;
  return dx * dx + dy * dy;
}

function ghPointSegDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-8) return ghDistSq(px, py, x1, y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  return ghDistSq(px, py, cx, cy);
}

// 读取环境参数并维护版本感知缓存（含泰坦宽体通行网格）
function ghBuildEnv(state, mem) {
  const arena = state.arena;
  const tiles = arena.tiles || {};
  const rules = state.rules || {};
  const mc = state.modeConfig || {};
  const cs = state.constants || {};
  const self = state.self || {};

  const mode = state.mode || 'ffa';
  const baseDmg = rules.damage !== undefined ? rules.damage : 14;
  const baseMaxHp = rules.maxHp || 100;
  const bossDmgMult = mc.bossDamageMultiplier !== undefined ? mc.bossDamageMultiplier : 1.35;
  const bossHpMult = mc.bossHpMultiplier !== undefined ? mc.bossHpMultiplier : 9;
  const isBoss = self.role === 'boss' || (mode === 'boss' && self.team === 'boss');
  const isHunter = self.role === 'hunter' || (mode === 'boss' && self.team === 'hunters');

  const env = {
    mode,
    isBoss,
    isHunter,
    W: arena.width || 1120,
    H: arena.height || 720,
    ts: arena.tileSize || 40,
    cols: arena.cols || 28,
    rows: arena.rows || 18,
    grid: arena.grid,
    durability: arena.durability,
    EMPTY: tiles.empty !== undefined ? tiles.empty : 0,
    STEEL: tiles.steel !== undefined ? tiles.steel : 1,
    BRICK: tiles.brick !== undefined ? tiles.brick : 2,
    MUD: tiles.mud !== undefined ? tiles.mud : 3,
    BOOST: tiles.boost !== undefined ? tiles.boost : 4,
    mudScale: mc.mudSpeedScale !== undefined ? mc.mudSpeedScale : (tiles.mudSpeedScale !== undefined ? tiles.mudSpeedScale : 0.55),
    boostScale: tiles.boostSpeedScale !== undefined ? tiles.boostSpeedScale : 1.45,
    dt: cs.dt || (state.dt || 1 / 60),
    tankR: self.radius || (isBoss ? (mc.bossRadius || 24) : (cs.tankRadius || 18)),
    baseTankR: cs.tankRadius || 18,
    bulletR: cs.bulletRadius !== undefined ? cs.bulletRadius : 3,
    chassisTurnRate: cs.chassisTurnRate || 3.8,
    turretTurnRate: cs.turretTurnRate || 6.5,
    bulletLife: cs.bulletLifeSec || 5,
    pickupR: cs.pickupRadius !== undefined ? cs.pickupRadius : 12,
    healRatio: cs.healRatio !== undefined ? cs.healRatio : 0.4,
    muzzleInset: cs.muzzleInset !== undefined ? cs.muzzleInset : 1,
    maxHp: baseMaxHp,
    selfMaxHp: self.maxHp || (isBoss ? baseMaxHp * bossHpMult : baseMaxHp),
    tankSpeed: rules.tankSpeed || 105,
    bulletSpeed: rules.bulletSpeed || 360,
    cooldown: rules.cooldown !== undefined ? rules.cooldown : 0.82,
    damage: baseDmg,
    selfDmg: isBoss ? baseDmg * bossDmgMult : baseDmg,
    bossDmgMult,
    bossHpMult,
    bossRadius: mc.bossRadius || 24,
    bossShieldRegenSec: mc.bossShieldRegenSec !== undefined ? mc.bossShieldRegenSec : 6,
    bounces: rules.bounces !== undefined ? rules.bounces : 1,
    shrinking: !!rules.shrinking,
    friendlyFire: !!rules.friendlyFire,
    zoneShrinkRate: mc.zoneShrinkRate !== undefined ? mc.zoneShrinkRate : (cs.zoneShrinkRate || 10),
    zoneDamagePerSec: mc.zoneDamagePerSec !== undefined ? mc.zoneDamagePerSec : (cs.zoneDamagePerSec || 14),
    zoneMinRadius: cs.zoneMinRadius !== undefined ? cs.zoneMinRadius : 55,
    ricochetBonus: mc.ricochetDamageBonus || 0
  };
  env.isRicochet = mode === 'ricochet' || (env.bounces >= 2 && env.ricochetBonus > 0);
  env.useBossGrid = env.tankR > env.ts * 0.5 + 0.5;

  let sig = 0;
  let openCount = 0;
  const g = env.grid;
  const dur = env.durability;
  const cols = env.cols;
  const rows = env.rows;
  for (let r = 0; r < rows; r++) {
    const gr = g[r];
    const dr = dur ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const t = gr[c];
      if (t === env.BRICK) {
        const hp = dr ? dr[c] : 1;
        sig = (sig * 31 + (r * cols + c + 1) * (hp + 1)) | 0;
      } else if (t !== env.STEEL) {
        openCount++;
      }
    }
  }
  env.brickSig = sig;
  env.openRatio = openCount / (cols * rows);

  const rv = state.rulesVersion;
  if (!mem.init || mem.rulesVersion !== rv || mem.cols !== cols || mem.rows !== rows || mem.lastRole !== (self.role || '')) {
    mem.init = true;
    mem.rulesVersion = rv;
    mem.cols = cols;
    mem.rows = rows;
    mem.lastRole = self.role || '';
    mem.enemyHist = Object.create(null);
    mem.posHist = [];
    mem.moveHist = [];
    mem.lastGoal = null;
    mem.lastTargetId = null;
    mem.lastMove = 0;
    mem.lastTurn = 0;
    mem.stuckTimer = 0;
    mem.stuckDir = 1;
    mem.stuckTurn = 1;
    mem.strafeDir = 1;
    mem.strafeSwitchTick = 0;
    mem.lastThreatCd = 1;
    mem.lastKills = self.kills || 0;
    mem.lastShield = self.shield || 0;
    mem.lastRapid = self.rapid || 0;
    mem.sayCooldown = 0;
    mem.brickSig = sig;
    const n = cols * rows;
    mem.distArr = new Float32Array(n);
    mem.flowArr = new Float32Array(n);
    mem.dangerArr = new Float32Array(n);
    mem.solidArr = new Uint8Array(n);
    mem.bossBlockedArr = new Uint8Array(n);
    mem.wallAdjArr = new Uint8Array(n);
    mem.heapIdx = new Int16Array(n + 8);
    mem.heapKey = new Float32Array(n + 8);
    mem.staticReady = false;
  }

  if (!mem.staticReady || mem.brickSig !== sig) {
    mem.brickSig = sig;
    mem.staticReady = true;
    const solid = mem.solidArr;
    const bBlocked = mem.bossBlockedArr;
    const wadj = mem.wallAdjArr;
    for (let r = 0; r < rows; r++) {
      const gr = g[r];
      for (let c = 0; c < cols; c++) {
        const t = gr[c];
        solid[r * cols + c] = (t === env.STEEL || t === env.BRICK) ? 1 : 0;
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const uS = (r === 0 || solid[(r - 1) * cols + c]) ? 1 : 0;
        const dS = (r === rows - 1 || solid[(r + 1) * cols + c]) ? 1 : 0;
        const lS = (c === 0 || solid[r * cols + (c - 1)]) ? 1 : 0;
        const rS = (c === cols - 1 || solid[r * cols + (c + 1)]) ? 1 : 0;
        wadj[idx] = uS + dS + lS + rS;
        // 泰坦直径 48px > 单格 40px，左右同时有墙或上下同时有墙则标记为宽体禁行
        bBlocked[idx] = (!solid[idx] && ((lS && rS) || (uS && dS))) ? 1 : 0;
      }
    }
  }

  return env;
}

function ghTileAt(env, x, y) {
  const c = Math.floor(x / env.ts);
  const r = Math.floor(y / env.ts);
  if (c < 0 || c >= env.cols || r < 0 || r >= env.rows) return env.STEEL;
  return env.grid[r][c];
}

function ghSpeedScaleAt(env, x, y) {
  const t = ghTileAt(env, x, y);
  if (t === env.MUD) return env.mudScale;
  if (t === env.BOOST) return env.boostScale;
  return 1;
}

function ghResolveTank(env, x, y, R) {
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  let hitWall = false;

  if (x < R) { x = R; hitWall = true; }
  else if (x > env.W - R) { x = env.W - R; hitWall = true; }
  if (y < R) { y = R; hitWall = true; }
  else if (y > env.H - R) { y = env.H - R; hitWall = true; }

  const R2 = R * R;
  for (let pass = 0; pass < 2; pass++) {
    const c0 = Math.max(0, Math.floor((x - R) / ts));
    const c1 = Math.min(cols - 1, Math.floor((x + R) / ts));
    const r0 = Math.max(0, Math.floor((y - R) / ts));
    const r1 = Math.min(rows - 1, Math.floor((y + R) / ts));
    for (let r = r0; r <= r1; r++) {
      const gr = g[r];
      const ty0 = r * ts;
      const ty1 = ty0 + ts;
      for (let c = c0; c <= c1; c++) {
        const t = gr[c];
        if (t !== STEEL && t !== BRICK) continue;
        const tx0 = c * ts;
        const tx1 = tx0 + ts;
        const cx = x < tx0 ? tx0 : (x > tx1 ? tx1 : x);
        const cy = y < ty0 ? ty0 : (y > ty1 ? ty1 : y);
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          hitWall = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = R - d;
            x += (dx / d) * push;
            y += (dy / d) * push;
          } else {
            const dl = Math.abs(x - tx0);
            const dr = Math.abs(tx1 - x);
            const dt = Math.abs(y - ty0);
            const db = Math.abs(ty1 - y);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) x = tx0 - R;
            else if (m === dr) x = tx1 + R;
            else if (m === dt) y = ty0 - R;
            else y = ty1 + R;
          }
        }
      }
    }
  }
  if (x < R) { x = R; hitWall = true; }
  else if (x > env.W - R) { x = env.W - R; hitWall = true; }
  if (y < R) { y = R; hitWall = true; }
  else if (y > env.H - R) { y = env.H - R; hitWall = true; }

  return { x, y, hitWall };
}

function ghWallInfo(env, x, y) {
  let minD = x;
  let nx = 1;
  let ny = 0;
  if (y < minD) { minD = y; nx = 0; ny = 1; }
  if (env.W - x < minD) { minD = env.W - x; nx = -1; ny = 0; }
  if (env.H - y < minD) { minD = env.H - y; nx = 0; ny = -1; }

  const ts = env.ts;
  const c0 = Math.floor(x / ts);
  const r0 = Math.floor(y / ts);
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  for (let r = Math.max(0, r0 - 1); r <= Math.min(env.rows - 1, r0 + 1); r++) {
    const gr = g[r];
    const ty0 = r * ts;
    const ty1 = ty0 + ts;
    for (let c = Math.max(0, c0 - 1); c <= Math.min(env.cols - 1, c0 + 1); c++) {
      const t = gr[c];
      if (t !== STEEL && t !== BRICK) continue;
      const tx0 = c * ts;
      const tx1 = c * ts + ts;
      const cx = x < tx0 ? tx0 : (x > tx1 ? tx1 : x);
      const cy = y < ty0 ? ty0 : (y > ty1 ? ty1 : y);
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d < minD) {
        minD = d;
        if (d > 1e-4) {
          nx = dx / d;
          ny = dy / d;
        }
      }
    }
  }
  return { dist: minD, nx, ny };
}

function ghTraceBullet(env, x0, y0, dirX, dirY, speed, maxBounces, maxDist, outSegs) {
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  const bR = env.bulletR;
  const minX = bR;
  const maxX = env.W - bR;
  const minY = bR;
  const maxY = env.H - bR;

  const len = Math.hypot(dirX, dirY);
  if (len < 1e-8) return { segs: outSegs || [], hit: 'none', dist: 0, bounces: 0, brickC: -1, brickR: -1 };
  let dx = dirX / len;
  let dy = dirY / len;

  const segs = outSegs || [];
  let cx = x0;
  let cy = y0;
  let rem = maxDist;
  let tAccum = 0;
  let bounces = 0;
  let totalDist = 0;
  let hit = 'none';
  let brickC = -1;
  let brickR = -1;
  let minCornerSoFar = GH_INF;
  let minDotSoFar = 1;

  const startC = Math.floor(cx / ts);
  const startR = Math.floor(cy / ts);
  if (startC < 0 || startC >= cols || startR < 0 || startR >= rows) {
    return { segs, hit: 'border', dist: 0, bounces: 0, brickC: -1, brickR: -1 };
  }
  const startT = g[startR][startC];
  if (startT === STEEL) return { segs, hit: 'steel', dist: 0, bounces: 0, brickC: -1, brickR: -1 };
  if (startT === BRICK) return { segs, hit: 'brick', dist: 0, bounces: 0, brickC: startC, brickR: startR };

  for (let bIter = 0; bIter <= maxBounces && rem > 0.1; bIter++) {
    let col = Math.floor(cx / ts);
    let row = Math.floor(cy / ts);
    if (col < 0) col = 0;
    else if (col >= cols) col = cols - 1;
    if (row < 0) row = 0;
    else if (row >= rows) row = rows - 1;

    const stepX = dx > 1e-9 ? 1 : (dx < -1e-9 ? -1 : 0);
    const stepY = dy > 1e-9 ? 1 : (dy < -1e-9 ? -1 : 0);
    const tDeltaX = stepX !== 0 ? ts / Math.abs(dx) : GH_INF;
    const tDeltaY = stepY !== 0 ? ts / Math.abs(dy) : GH_INF;

    const tBorderX = stepX > 0 ? (maxX - cx) / dx : (stepX < 0 ? (minX - cx) / dx : GH_INF);
    const tBorderY = stepY > 0 ? (maxY - cy) / dy : (stepY < 0 ? (minY - cy) / dy : GH_INF);
    const tBorder = Math.min(tBorderX, tBorderY);

    let tMaxX = stepX > 0 ? ((col + 1) * ts - cx) / dx : (stepX < 0 ? (col * ts - cx) / dx : GH_INF);
    let tMaxY = stepY > 0 ? ((row + 1) * ts - cy) / dy : (stepY < 0 ? (row * ts - cy) / dy : GH_INF);

    let hitSomething = false;
    let segDist = rem;
    let hitNormalX = 0;
    let hitNormalY = 0;
    let hitType = 'none';
    let hitCornerDist = GH_INF;
    let hitNormalDot = 1;

    for (let step = 0; step < 84; step++) {
      const goX = tMaxX <= tMaxY;
      const tNext = goX ? tMaxX : tMaxY;

      if (tNext >= rem && tBorder >= rem) {
        segDist = rem;
        hitType = 'range';
        break;
      }

      if (tBorder <= tNext) {
        segDist = tBorder > 0 ? tBorder : 0;
        hitType = 'border';
        hitSomething = true;
        const hx = cx + dx * segDist;
        const hy = cy + dy * segDist;
        if (Math.abs(tBorderX - tBorderY) < 0.8) {
          hitNormalX = -stepX;
          hitNormalY = -stepY;
          hitNormalDot = Math.min(Math.abs(dx), Math.abs(dy));
          hitCornerDist = 0;
        } else if (tBorderX <= tBorderY) {
          hitNormalX = -stepX;
          hitNormalDot = Math.abs(dx);
          hitCornerDist = Math.min(hy - minY, maxY - hy);
        } else {
          hitNormalY = -stepY;
          hitNormalDot = Math.abs(dy);
          hitCornerDist = Math.min(hx - minX, maxX - hx);
        }
        break;
      }

      if (goX) {
        col += stepX;
        tMaxX += tDeltaX;
      } else {
        row += stepY;
        tMaxY += tDeltaY;
      }

      if (col < 0 || col >= cols || row < 0 || row >= rows) {
        segDist = tNext > 0 ? tNext : 0;
        hitType = 'border';
        hitSomething = true;
        if (goX) {
          hitNormalX = -stepX;
          hitNormalDot = Math.abs(dx);
        } else {
          hitNormalY = -stepY;
          hitNormalDot = Math.abs(dy);
        }
        hitCornerDist = 4;
        break;
      }

      const cellT = g[row][col];
      if (cellT === BRICK) {
        segDist = tNext > 0 ? tNext : 0;
        hitType = 'brick';
        brickC = col;
        brickR = row;
        hitSomething = true;
        break;
      }
      if (cellT === STEEL) {
        const nd = Math.abs(goX ? dx : dy);
        const backDist = Math.min(tNext, (bR * 0.9) / Math.max(0.25, nd));
        const adj = tNext - backDist;
        segDist = adj > 0 ? adj : 0;
        hitType = 'steel';
        hitSomething = true;
        hitNormalDot = nd;
        const hx = cx + dx * segDist;
        const hy = cy + dy * segDist;
        if (goX) {
          hitNormalX = -stepX;
          const relY = hy - Math.floor(hy / ts) * ts;
          hitCornerDist = Math.min(relY, ts - relY);
        } else {
          hitNormalY = -stepY;
          const relX = hx - Math.floor(hx / ts) * ts;
          hitCornerDist = Math.min(relX, ts - relX);
        }
        break;
      }
    }

    const nx = cx + dx * segDist;
    const ny = cy + dy * segDist;
    const dur = speed > 1e-6 ? segDist / speed : 0;
    segs.push({
      x0: cx,
      y0: cy,
      x1: nx,
      y1: ny,
      vx: dx * speed,
      vy: dy * speed,
      t0: tAccum,
      t1: tAccum + dur,
      dist: segDist,
      bounceIdx: bounces,
      minCorner: minCornerSoFar,
      minDot: minDotSoFar
    });
    tAccum += dur;
    totalDist += segDist;
    rem -= segDist;
    hit = hitType;

    if (!hitSomething || hitType === 'brick' || hitType === 'range' || bounces >= maxBounces) {
      break;
    }

    if (hitCornerDist < minCornerSoFar) minCornerSoFar = hitCornerDist;
    if (hitNormalDot < minDotSoFar) minDotSoFar = hitNormalDot;

    bounces++;
    cx = nx;
    cy = ny;
    if (hitNormalX !== 0) {
      dx = -dx;
      cx += hitNormalX * 0.45;
    }
    if (hitNormalY !== 0) {
      dy = -dy;
      cy += hitNormalY * 0.45;
    }
    cx = ghClamp(cx, minX + 0.05, maxX - 0.05);
    cy = ghClamp(cy, minY + 0.05, maxY - 0.05);

    const nCol = Math.floor(cx / ts);
    const nRow = Math.floor(cy / ts);
    if (nCol >= 0 && nCol < cols && nRow >= 0 && nRow < rows && g[nRow][nCol] === STEEL) {
      break;
    }
  }

  return { segs, hit, dist: totalDist, bounces, brickC, brickR };
}

function ghHasLOS(env, x1, y1, x2, y2, ignoreBricks) {
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return true;

  let col = Math.floor(x1 / ts);
  let row = Math.floor(y1 / ts);
  const endC = Math.floor(x2 / ts);
  const endR = Math.floor(y2 / ts);
  if (col < 0 || col >= cols || row < 0 || row >= rows) return false;

  const stepX = dx > 1e-9 ? 1 : (dx < -1e-9 ? -1 : 0);
  const stepY = dy > 1e-9 ? 1 : (dy < -1e-9 ? -1 : 0);
  const tDeltaX = stepX !== 0 ? Math.abs(ts / dx) : GH_INF;
  const tDeltaY = stepY !== 0 ? Math.abs(ts / dy) : GH_INF;
  let tMaxX = stepX > 0 ? ((col + 1) * ts - x1) / dx : (stepX < 0 ? (col * ts - x1) / dx : GH_INF);
  let tMaxY = stepY > 0 ? ((row + 1) * ts - y1) / dy : (stepY < 0 ? (row * ts - y1) / dy : GH_INF);

  for (let i = 0; i < 64; i++) {
    if (col === endC && row === endR) return true;
    if (tMaxX < tMaxY) {
      col += stepX;
      tMaxX += tDeltaX;
    } else {
      row += stepY;
      tMaxY += tDeltaY;
    }
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
    const t = g[row][col];
    if (t === STEEL || (!ignoreBricks && t === BRICK)) return false;
    if (tMaxX > 1.001 && tMaxY > 1.001 && col === endC && row === endR) return true;
  }
  return false;
}

// 二叉最小堆 Dijkstra（支持泰坦宽体避障）
function ghRunDijkstra(env, mem, startIndices, outDist, useDanger, useBossGrid) {
  const cols = env.cols;
  const rows = env.rows;
  const n = cols * rows;
  const solid = mem.solidArr;
  const bBlocked = useBossGrid ? mem.bossBlockedArr : null;
  const wadj = mem.wallAdjArr;
  const wallPen = useBossGrid ? 0.42 : 0.16;
  const g = env.grid;
  const MUD = env.MUD;
  const BOOST = env.BOOST;
  const mudCost = 1 / Math.max(0.25, env.mudScale);
  const boostCost = 1 / Math.max(1.0, env.boostScale);
  const danger = useDanger ? mem.dangerArr : null;

  outDist.fill(GH_INF);

  const hIdx = mem.heapIdx;
  const hKey = mem.heapKey;
  let hSize = 0;

  function push(idx, key) {
    let i = hSize++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hKey[p] <= key) break;
      hIdx[i] = hIdx[p];
      hKey[i] = hKey[p];
      i = p;
    }
    hIdx[i] = idx;
    hKey[i] = key;
  }

  function pop() {
    const top = hIdx[0];
    hSize--;
    if (hSize > 0) {
      const li = hIdx[hSize];
      const lk = hKey[hSize];
      let i = 0;
      while (true) {
        const l = (i << 1) + 1;
        if (l >= hSize) break;
        const r = l + 1;
        const m = (r < hSize && hKey[r] < hKey[l]) ? r : l;
        if (lk <= hKey[m]) break;
        hIdx[i] = hIdx[m];
        hKey[i] = hKey[m];
        i = m;
      }
      hIdx[i] = li;
      hKey[i] = lk;
    }
    return top;
  }

  for (let i = 0; i < startIndices.length; i++) {
    const s = startIndices[i];
    if (s >= 0 && s < n && outDist[s] > 0) {
      outDist[s] = 0;
      push(s, 0);
    }
  }

  const dC = [1, -1, 0, 0, 1, 1, -1, -1];
  const dR = [0, 0, 1, -1, 1, -1, 1, -1];

  while (hSize > 0) {
    const u = pop();
    const du = outDist[u];
    const ur = (u / cols) | 0;
    const uc = u - ur * cols;

    for (let k = 0; k < 8; k++) {
      const nc = uc + dC[k];
      const nr = ur + dR[k];
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const v = nr * cols + nc;
      if (solid[v] || (bBlocked && bBlocked[v])) continue;
      const isDiag = k >= 4;
      if (isDiag) {
        if (solid[ur * cols + nc] || solid[nr * cols + uc]) continue;
        if (bBlocked && (bBlocked[ur * cols + nc] || bBlocked[nr * cols + uc])) continue;
      }
      const ct = g[nr][nc];
      let mult = 1;
      if (ct === MUD) mult = mudCost;
      else if (ct === BOOST) mult = boostCost;
      let stepCost = (isDiag ? GH_SQRT2 : 1) * mult;
      stepCost += wadj[v] * wallPen;
      if (danger) stepCost += danger[v];

      const nd = du + stepCost;
      if (nd < outDist[v]) {
        outDist[v] = nd;
        push(v, nd);
      }
    }
  }
}

function ghSampleFlow(env, flowArr, solidArr, x, y) {
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const c = ghClamp(Math.floor(x / ts), 0, cols - 1);
  const r = ghClamp(Math.floor(y / ts), 0, rows - 1);
  const baseVal = flowArr[r * cols + c];
  if (baseVal >= GH_INF * 0.5) return GH_INF;

  const fx = (x / ts) - (c + 0.5);
  const fy = (y / ts) - (r + 0.5);
  let val = baseVal;
  if (fx !== 0) {
    const nc = c + (fx > 0 ? 1 : -1);
    if (nc >= 0 && nc < cols && !solidArr[r * cols + nc]) {
      const nv = flowArr[r * cols + nc];
      if (nv < GH_INF * 0.5) val += (nv - baseVal) * Math.abs(fx) * 0.5;
    }
  }
  if (fy !== 0) {
    const nr = r + (fy > 0 ? 1 : -1);
    if (nr >= 0 && nr < rows && !solidArr[nr * cols + c]) {
      const nv = flowArr[nr * cols + c];
      if (nv < GH_INF * 0.5) val += (nv - baseVal) * Math.abs(fy) * 0.5;
    }
  }
  return val;
}

function ghUpdateEnemyHist(state, mem, enemies) {
  const tick = state.tick || 0;
  const dt = state.dt || 1 / 60;
  const hist = mem.enemyHist;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const h = hist[e.id];
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    if (!h || tick - h.lastTick > 10) {
      hist[e.id] = {
        vx,
        vy,
        lastX: e.x,
        lastY: e.y,
        lastTick: tick,
        lastHp: e.hp,
        juke: 0,
        lastVx: vx,
        lastVy: vy,
        stopTicks: 0
      };
    } else {
      const dtTicks = Math.max(1, tick - h.lastTick);
      const dvx = (e.x - h.lastX) / (dtTicks * dt);
      const dvy = (e.y - h.lastY) / (dtTicks * dt);
      const hasVel = Math.hypot(vx, vy) > 0.5;
      const rawVx = hasVel ? vx : dvx;
      const rawVy = hasVel ? vy : dvy;

      const sPrev = Math.hypot(h.vx, h.vy);
      const s0 = Math.hypot(h.lastVx, h.lastVy);
      const s1 = Math.hypot(rawVx, rawVy);

      if (s1 < 16) {
        h.stopTicks = Math.min(60, (h.stopTicks || 0) + dtTicks);
      } else {
        h.stopTicks = 0;
      }

      if ((s0 > 42 || sPrev > 45) && s1 < 18) {
        h.vx = rawVx * 0.65 + h.vx * 0.15;
        h.vy = rawVy * 0.65 + h.vy * 0.15;
        h.juke = Math.max(h.juke, 0.72);
      } else if (s0 > 22 && s1 > 22) {
        const dot = (h.lastVx * rawVx + h.lastVy * rawVy) / (s0 * s1);
        if (dot < 0.25) {
          h.vx = h.vx * 0.25 + rawVx * 0.75;
          h.vy = h.vy * 0.25 + rawVy * 0.75;
          h.juke = Math.min(1.0, h.juke * 0.65 + 0.42);
        } else {
          const turnMag = dot < 0.72 ? 0.35 : 0;
          h.juke = h.juke * 0.88 + turnMag * 0.12;
          h.vx = h.vx * 0.42 + rawVx * 0.58;
          h.vy = h.vy * 0.42 + rawVy * 0.58;
        }
      } else {
        h.juke *= 0.90;
        h.vx = h.vx * 0.35 + rawVx * 0.65;
        h.vy = h.vy * 0.35 + rawVy * 0.65;
      }

      h.lastVx = rawVx;
      h.lastVy = rawVy;
      h.lastX = e.x;
      h.lastY = e.y;
      h.lastTick = tick;
      h.lastHp = e.hp;
    }
  }
  if (tick % 180 === 0) {
    for (const k in hist) {
      if (tick - hist[k].lastTick > 180) delete hist[k];
    }
  }
}

function ghPredictEnemy(env, enemy, mem, t) {
  const h = mem.enemyHist[enemy.id];
  const vx = h ? h.vx : (enemy.vx || 0);
  const vy = h ? h.vy : (enemy.vy || 0);
  const juke = h ? h.juke : 0;
  const stopTicks = h ? (h.stopTicks || 0) : 0;

  if (stopTicks >= 6 && Math.hypot(vx, vy) < 22) {
    return { x: enemy.x, y: enemy.y };
  }

  let leadScale = ghClamp(1 - juke * 0.52, 0.44, 1.0);
  if (t > 0.35 && juke > 0.35) leadScale *= 0.82;
  if (t > 1.2 && juke > 0.25) leadScale *= 0.78;
  const effT = Math.min(t, 2.2) * leadScale;
  if (effT <= 0.001 || (vx * vx + vy * vy) < 12) {
    return { x: enemy.x, y: enemy.y };
  }

  const R = enemy.radius || env.baseTankR;
  let px = enemy.x + vx * (effT * 0.5);
  let py = enemy.y + vy * (effT * 0.5);
  let res = ghResolveTank(env, px, py, R);
  px = res.x + vx * (effT * 0.5);
  py = res.y + vy * (effT * 0.5);
  res = ghResolveTank(env, px, py, R);
  return { x: res.x, y: res.y };
}

function ghIsFriendlyBullet(env, self, b) {
  if (b.owner === self.id) return true;
  if (!env.friendlyFire && self.team !== undefined && self.team !== null && b.team === self.team && self.team !== '') {
    return true;
  }
  return false;
}

// 统一射击评分（针对泰坦 18.9 伤/目标黏性与联军打大泰坦/抢尾刀分别优化）
function ghScoreShot(env, self, mem, enemy, dist, bounces, clipped, minCorner, minDot, turnTime) {
  const h = mem.enemyHist[enemy.id];
  const juke = h ? h.juke : 0;
  const stopTicks = h ? (h.stopTicks || 0) : 0;
  const shield = enemy.shield || 0;
  const eMaxHp = enemy.maxHp || env.maxHp;
  const totalDmg = env.selfDmg * (1 + bounces * env.ricochetBonus);
  const dToE = Math.hypot(enemy.x - self.x, enemy.y - self.y);
  const enemyIsBoss = enemy.role === 'boss' || enemy.team === 'boss';

  let pHit;
  if (bounces === 0) {
    const distScale = enemyIsBoss ? 1150 : 920;
    const sizeBonus = enemyIsBoss ? 0.05 : 0;
    pHit = 0.96 + sizeBonus - (dist / distScale) * 0.44 - juke * 0.22 - (clipped ? 0.16 : 0);
    if (stopTicks >= 6) pHit += 0.10;
    pHit = ghClamp(pHit, 0.30, 0.97);
  } else {
    const bounceDecay = Math.pow(env.isRicochet ? 0.80 : 0.74, bounces);
    const cornerPen = minCorner < 5.5 ? 0.14 : (minCorner < 8.5 ? 0.05 : 0);
    const dotPen = minDot < 0.20 ? 0.12 : (minDot < 0.28 ? 0.05 : 0);
    pHit = (0.91 - (dist / 880) * 0.46 - juke * 0.28) * bounceDecay - cornerPen - dotPen;
    if (enemyIsBoss) pHit += 0.06;
    if (stopTicks >= 6) pHit += 0.12;
    pHit = ghClamp(pHit, 0.14, 0.88);
  }

  let sc = totalDmg * pHit * 18.0;
  if (shield <= 0 && totalDmg >= enemy.hp) {
    sc += (env.isBoss ? 420 : (enemyIsBoss ? 520 : 280)) * pHit;
  } else if (shield <= 0 && totalDmg * 2 >= enemy.hp) {
    sc += (env.isBoss ? 170 : 120) * pHit;
  } else {
    sc += (1 - ghClamp(enemy.hp / eMaxHp, 0, 1)) * (env.isBoss ? 90 : 55);
  }

  if (shield > 0) sc -= (enemyIsBoss ? 10 : 22);
  if ((enemy.rapid || 0) > 0) sc += (env.isBoss ? 115 : 46);
  if (mem.lastTargetId === enemy.id) sc += (env.isBoss ? 68 : 34);

  if (dToE < 160) sc += (160 - dToE) * (env.isBoss ? 1.4 : 1.1);
  else if (dToE < 240) sc += (240 - dToE) * 0.5;

  sc -= turnTime * (env.isBoss ? 62 : 55);

  // 联军打大泰坦放宽远距射程；非反弹模式下远距 0 折直射仍轻微控准度
  if (bounces === 0 && !enemyIsBoss && dist > 560 && (self.rapid || 0) <= 0) sc -= 65;
  if (bounces === 0 && enemyIsBoss && dist > 760 && (self.rapid || 0) <= 0) sc -= 40;
  if (bounces >= 1 && dist > (env.isRicochet ? 780 : 620) && totalDmg < enemy.hp) sc -= 60;
  return sc;
}

function ghCheckShotHitsTarget(env, self, allies, angle, maxBounces, targetPos, targetR, maxFlightSec) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const muzzleDist = Math.max(4, (self.radius || env.tankR) - env.muzzleInset);
  const sx = self.x + dx * muzzleDist;
  const sy = self.y + dy * muzzleDist;
  const maxDist = env.bulletSpeed * maxFlightSec;
  const tr = ghTraceBullet(env, sx, sy, dx, dy, env.bulletSpeed, maxBounces, maxDist, []);
  const segs = tr.segs;
  const hitR = targetR + env.bulletR - 1.0;
  const hitR2 = hitR * hitR;
  let hitDist = GH_INF;
  let bounceCountAtHit = -1;
  let minCorner = GH_INF;
  let minDot = 1;

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const d2 = ghPointSegDistSq(targetPos.x, targetPos.y, s.x0, s.y0, s.x1, s.y1);
    if (d2 <= hitR2) {
      const sdx = s.x1 - s.x0;
      const sdy = s.y1 - s.y0;
      const sl2 = sdx * sdx + sdy * sdy;
      const t = sl2 > 1e-6 ? ghClamp(((targetPos.x - s.x0) * sdx + (targetPos.y - s.y0) * sdy) / sl2, 0, 1) : 0;
      const partial = Math.sqrt(sl2) * t;
      hitDist = s.t0 * env.bulletSpeed + partial;
      bounceCountAtHit = s.bounceIdx;
      minCorner = s.minCorner;
      minDot = s.minDot;
      break;
    }
  }

  if (hitDist >= GH_INF) return null;

  if (env.friendlyFire && allies && allies.length > 0) {
    for (let a = 0; a < allies.length; a++) {
      const al = allies[a];
      const aR = (al.radius || env.baseTankR) + env.bulletR + 4;
      const aR2 = aR * aR;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s.t0 * env.bulletSpeed >= hitDist) break;
        if (ghPointSegDistSq(al.x, al.y, s.x0, s.y0, s.x1, s.y1) <= aR2) {
          return null;
        }
      }
    }
  }

  return {
    angle,
    dist: hitDist,
    bounces: bounceCountAtHit,
    hitR,
    minCorner,
    minDot,
    trace: tr
  };
}

function ghFindDirectShot(env, self, allies, enemy, mem) {
  const eR = enemy.radius || env.baseTankR;
  const sx = self.x;
  const sy = self.y;
  const maxFlight = Math.min(env.bulletLife, env.isHunter ? 3.0 : 2.8);
  let pred = { x: enemy.x, y: enemy.y };
  let t = Math.hypot(enemy.x - sx, enemy.y - sy) / env.bulletSpeed;
  for (let i = 0; i < 4; i++) {
    pred = ghPredictEnemy(env, enemy, mem, t);
    t = Math.hypot(pred.x - sx, pred.y - sy) / env.bulletSpeed;
  }
  if (t > maxFlight) return null;
  const aim = Math.atan2(pred.y - sy, pred.x - sx);
  const res = ghCheckShotHitsTarget(env, self, allies, aim, 0, pred, eR, maxFlight);
  if (!res || res.bounces !== 0) return null;

  const off = env.bulletR * 0.9;
  const px = -Math.sin(aim) * off;
  const py = Math.cos(aim) * off;
  const clearL = ghHasLOS(env, sx + px, sy + py, pred.x + px, pred.y + py, false);
  const clearR = ghHasLOS(env, sx - px, sy - py, pred.x - px, pred.y - py, false);
  res.clipped = !(clearL && clearR);
  res.pred = pred;
  return res;
}

function ghFindBankShot(env, self, allies, enemy, mem) {
  if (env.bounces < 1) return null;
  const sx = self.x;
  const sy = self.y;
  const bR = env.bulletR;
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  const eR = enemy.radius || env.baseTankR;

  const maxBaseDist = env.isRicochet ? 780 : 620;
  const maxEst = env.isRicochet ? 840 : 680;
  const baseDist = Math.hypot(enemy.x - sx, enemy.y - sy);
  if (baseDist > maxBaseDist) return null;

  const planes = [];
  const seen = Object.create(null);
  function addPlane(axis, coord, side) {
    const sc = axis === 0 ? sx : sy;
    const ec = axis === 0 ? enemy.x : enemy.y;
    if (side < 0 ? (sc >= coord || ec >= coord) : (sc <= coord || ec <= coord)) return;
    const key = axis * 200000 + (side > 0 ? 100000 : 0) + Math.round(coord);
    if (seen[key]) return;
    seen[key] = 1;
    const mc = 2 * coord - ec;
    const est = axis === 0 ? Math.hypot(mc - sx, enemy.y - sy) : Math.hypot(enemy.x - sx, mc - sy);
    if (est > maxEst) return;
    planes.push({ axis, coord, side, est });
  }

  addPlane(0, bR, 1);
  addPlane(0, env.W - bR, -1);
  addPlane(1, bR, 1);
  addPlane(1, env.H - bR, -1);

  const margin = env.isRicochet ? 230 : 185;
  const c0 = Math.max(0, Math.floor((Math.min(sx, enemy.x) - margin) / ts));
  const c1 = Math.min(cols - 1, Math.floor((Math.max(sx, enemy.x) + margin) / ts));
  const r0 = Math.max(0, Math.floor((Math.min(sy, enemy.y) - margin) / ts));
  const r1 = Math.min(rows - 1, Math.floor((Math.max(sy, enemy.y) + margin) / ts));

  for (let r = r0; r <= r1; r++) {
    const gr = g[r];
    for (let c = c0; c <= c1; c++) {
      if (gr[c] !== STEEL) continue;
      if (c > 0 && gr[c - 1] !== STEEL && gr[c - 1] !== BRICK) addPlane(0, c * ts - bR * 0.9, -1);
      if (c < cols - 1 && gr[c + 1] !== STEEL && gr[c + 1] !== BRICK) addPlane(0, (c + 1) * ts + bR * 0.9, 1);
      if (r > 0 && g[r - 1][c] !== STEEL && g[r - 1][c] !== BRICK) addPlane(1, r * ts - bR * 0.9, -1);
      if (r < rows - 1 && g[r + 1][c] !== STEEL && g[r + 1][c] !== BRICK) addPlane(1, (r + 1) * ts + bR * 0.9, 1);
    }
  }

  planes.sort((a, b) => a.est - b.est);
  const limit = Math.min(planes.length, env.isRicochet ? 24 : 16);
  const minCornerReq = env.isRicochet ? 4.0 : 5.0;
  const minDotReq = env.isRicochet ? 0.15 : 0.20;
  let best = null;

  for (let i = 0; i < limit; i++) {
    const p = planes[i];
    let pred = { x: enemy.x, y: enemy.y };
    let aim = 0;
    for (let it = 0; it < 2; it++) {
      const mx = p.axis === 0 ? (2 * p.coord - pred.x) : pred.x;
      const my = p.axis === 1 ? (2 * p.coord - pred.y) : pred.y;
      const d = Math.hypot(mx - sx, my - sy);
      const t = d / env.bulletSpeed;
      pred = ghPredictEnemy(env, enemy, mem, t);
      const mx2 = p.axis === 0 ? (2 * p.coord - pred.x) : pred.x;
      const my2 = p.axis === 1 ? (2 * p.coord - pred.y) : pred.y;
      aim = Math.atan2(my2 - sy, mx2 - sx);
    }

    const res = ghCheckShotHitsTarget(env, self, allies, aim, 1, pred, eR, env.isRicochet ? 2.25 : 1.9);
    if (res && res.bounces >= 1 && res.minCorner >= minCornerReq && res.minDot >= minDotReq) {
      if (!best || res.dist < best.dist) best = res;
    }
  }
  return best;
}

// 粗扫 + 精修多折反弹（仅 bounces >= 2 时启用，本轮单弹模式自动跳过以省算力）
function ghFindMultiBounceShots(env, self, allies, enemies, mem) {
  const results = [];
  if (env.bounces < 2 || enemies.length === 0) return results;

  const targets = enemies.slice().sort((a, b) => {
    const da = Math.hypot(a.x - self.x, a.y - self.y) - (a.hp <= env.selfDmg * 2.1 ? 160 : 0);
    const db = Math.hypot(b.x - self.x, b.y - self.y) - (b.hp <= env.selfDmg * 2.1 ? 160 : 0);
    return da - db;
  }).slice(0, 6);
  const tCount = targets.length;

  const tBuckets = [0.22, 0.55, 0.92, 1.32, 1.75, 2.20];
  const nB = tBuckets.length;
  const predX = [];
  const predY = [];
  const targetR = [];
  for (let i = 0; i < tCount; i++) {
    const e = targets[i];
    const px = new Float32Array(nB);
    const py = new Float32Array(nB);
    for (let bi = 0; bi < nB; bi++) {
      const p = ghPredictEnemy(env, e, mem, tBuckets[bi]);
      px[bi] = p.x;
      py[bi] = p.y;
    }
    predX.push(px);
    predY.push(py);
    targetR.push(e.radius || env.baseTankR);
  }

  function interpPred(ei, t) {
    if (t <= tBuckets[0]) return { x: predX[ei][0], y: predY[ei][0] };
    const last = nB - 1;
    if (t >= tBuckets[last]) return { x: predX[ei][last], y: predY[ei][last] };
    for (let bi = 0; bi < last; bi++) {
      const t0 = tBuckets[bi];
      const t1 = tBuckets[bi + 1];
      if (t <= t1) {
        const u = (t - t0) / (t1 - t0);
        return {
          x: predX[ei][bi] + (predX[ei][bi + 1] - predX[ei][bi]) * u,
          y: predY[ei][bi] + (predY[ei][bi + 1] - predY[ei][bi]) * u
        };
      }
    }
    return { x: predX[ei][last], y: predY[ei][last] };
  }

  const maxBounces = Math.min(3, env.bounces);
  const maxFlightSec = 2.25;
  const maxDist = env.bulletSpeed * maxFlightSec;
  const muzzleDist = Math.max(4, (self.radius || env.tankR) - env.muzzleInset);
  const numRays = 60;
  const stepAng = GH_TWO_PI / numRays;
  const cands = [];
  const segBuf = [];
  const nearThresh2 = 46 * 46;

  for (let ri = 0; ri < numRays; ri++) {
    const ang = -Math.PI + ri * stepAng;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    segBuf.length = 0;
    ghTraceBullet(env, self.x + dx * muzzleDist, self.y + dy * muzzleDist, dx, dy, env.bulletSpeed, maxBounces, maxDist, segBuf);

    for (let si = 0; si < segBuf.length; si++) {
      const s = segBuf[si];
      if (s.bounceIdx < 1) continue;
      if (s.minCorner < 3.8 || s.minDot < 0.14) break;
      const midT = (s.t0 + s.t1) * 0.5;
      for (let ei = 0; ei < tCount; ei++) {
        const ep = interpPred(ei, midT);
        const d2 = ghPointSegDistSq(ep.x, ep.y, s.x0, s.y0, s.x1, s.y1);
        if (d2 <= nearThresh2) {
          const scoreHint = (1 + s.bounceIdx * env.ricochetBonus) * 140 - Math.sqrt(d2) * 1.4 - midT * 28;
          cands.push({ ang, ei, approxT: midT, bounces: s.bounceIdx, scoreHint });
        }
      }
    }
  }

  if (cands.length === 0) return results;
  cands.sort((a, b) => b.scoreHint - a.scoreHint);

  const picked = [];
  for (let i = 0; i < cands.length && picked.length < 8; i++) {
    const c = cands[i];
    let dup = false;
    for (let j = 0; j < picked.length; j++) {
      if (picked[j].ei === c.ei && Math.abs(ghAngleDiff(picked[j].ang, c.ang)) < 0.10) {
        dup = true;
        break;
      }
    }
    if (!dup) picked.push(c);
  }

  const coarseOffs = [-0.042, -0.021, 0, 0.021, 0.042];
  const fineOffs = [-0.010, -0.004, 0.004, 0.010];

  for (let pi = 0; pi < picked.length; pi++) {
    const cand = picked[pi];
    const e = targets[cand.ei];
    const eR = targetR[cand.ei];
    const hitR = eR + env.bulletR - 1.0;
    const pred0 = ghPredictEnemy(env, e, mem, cand.approxT);

    let bestHit = null;
    let bestErr = GH_INF;
    let bestRefineAng = cand.ang;

    for (let oi = 0; oi < coarseOffs.length; oi++) {
      const a = ghWrapAngle(cand.ang + coarseOffs[oi]);
      const res = ghCheckShotHitsTarget(env, self, allies, a, maxBounces, pred0, eR, maxFlightSec);
      if (res && res.bounces >= 1 && res.minCorner >= 4.2 && res.minDot >= 0.15) {
        const predExact = ghPredictEnemy(env, e, mem, res.dist / env.bulletSpeed);
        const verify = ghCheckShotHitsTarget(env, self, allies, a, maxBounces, predExact, eR, maxFlightSec);
        if (verify && verify.bounces >= 1 && verify.minCorner >= 4.2 && verify.minDot >= 0.15) {
          if (!bestHit || verify.bounces > bestHit.bounces || (verify.bounces === bestHit.bounces && verify.dist < bestHit.dist)) {
            bestHit = verify;
            bestErr = 0;
            bestRefineAng = a;
          }
        }
      } else if (!bestHit) {
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        segBuf.length = 0;
        ghTraceBullet(env, self.x + dx * muzzleDist, self.y + dy * muzzleDist, dx, dy, env.bulletSpeed, maxBounces, maxDist, segBuf);
        for (let si = 0; si < segBuf.length; si++) {
          const s = segBuf[si];
          if (s.bounceIdx < 1 || s.minCorner < 4.2 || s.minDot < 0.15) continue;
          const d = Math.sqrt(ghPointSegDistSq(pred0.x, pred0.y, s.x0, s.y0, s.x1, s.y1));
          if (d < bestErr) {
            bestErr = d;
            bestRefineAng = a;
          }
        }
      }
    }

    if (!bestHit && bestErr < 36) {
      for (let oi = 0; oi < fineOffs.length; oi++) {
        const a = ghWrapAngle(bestRefineAng + fineOffs[oi]);
        const res = ghCheckShotHitsTarget(env, self, allies, a, maxBounces, pred0, eR, maxFlightSec);
        if (res && res.bounces >= 1 && res.minCorner >= 4.2 && res.minDot >= 0.15) {
          const predExact = ghPredictEnemy(env, e, mem, res.dist / env.bulletSpeed);
          const verify = ghCheckShotHitsTarget(env, self, allies, a, maxBounces, predExact, eR, maxFlightSec);
          if (verify && verify.bounces >= 1 && verify.minCorner >= 4.2 && verify.minDot >= 0.15) {
            bestHit = verify;
            break;
          }
        }
      }
    }

    if (bestHit) {
      bestHit.enemy = e;
      bestHit.hitR = hitR;
      results.push(bestHit);
    }
  }

  return results;
}

// 控砖开路/打通对泰坦炮线
function ghFindBrickShot(env, self, enemies, goalPos, needSafe) {
  const sx = self.x;
  const sy = self.y;

  if (goalPos && (needSafe || env.isBoss)) {
    const d = Math.hypot(goalPos.x - sx, goalPos.y - sy);
    const ang = Math.atan2(goalPos.y - sy, goalPos.x - sx);
    const tr = ghTraceBullet(env, sx, sy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, Math.min(d, 220), []);
    if (tr.hit === 'brick' && tr.brickC >= 0) {
      return { angle: ang, dist: tr.dist, hitR: env.ts * 0.45, type: 'brick', bounces: 0, targetId: null };
    }
  }

  if (self.hp < env.selfMaxHp * (env.isBoss ? 0.20 : 0.40)) return null;
  let best = null;
  let bestScore = -GH_INF;
  const maxD = env.isHunter ? 480 : (env.isBoss ? 290 : 240);
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - sx, e.y - sy);
    if (d > maxD) continue;
    const ang = Math.atan2(e.y - sy, e.x - sx);
    const tr = ghTraceBullet(env, sx, sy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, d, []);
    if (tr.hit === 'brick' && tr.brickC >= 0) {
      const hp = (env.durability && env.durability[tr.brickR]) ? env.durability[tr.brickR][tr.brickC] : 2;
      const canFinish = e.hp <= env.selfDmg * 2 && (e.shield || 0) <= 0;
      if (hp > 1 && !canFinish && !env.isHunter && !env.isBoss) continue;
      const sc = 120 - d * 0.28 + (hp === 1 ? 50 : 0) + (canFinish ? 70 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        best = { angle: ang, dist: tr.dist, hitR: env.ts * 0.45, type: 'brick', bounces: 0, targetId: null };
      }
    }
  }
  return best;
}

// 核心主入口
function think(state, memory) {
  const mem = memory || {};
  const self = state.self;
  if (!self) {
    return { move: 0, turn: 0, aimAngle: 0, fire: false };
  }

  const env = ghBuildEnv(state, mem);
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: env.W * 0.5, y: env.H * 0.5, radius: env.W };
  const hill = state.hill || { active: false };
  const tick = state.tick || 0;
  const cols = env.cols;
  const rows = env.rows;
  const ts = env.ts;
  const selfR = env.tankR;
  const selfMaxHp = env.selfMaxHp;
  const missingHp = Math.max(0, selfMaxHp - self.hp);
  const hpRatio = ghClamp(self.hp / selfMaxHp, 0, 1);
  const enemyCount = enemies.length;
  const allyCount = allies.length;
  const useBossGrid = env.useBossGrid;

  ghUpdateEnemyHist(state, mem, enemies);

  // =========================================================
  // 1. 来袭危险炮弹轨迹预处理
  // =========================================================
  const dangerSegs = [];
  const myCellC = ghClamp(Math.floor(self.x / ts), 0, cols - 1);
  const myCellR = ghClamp(Math.floor(self.y / ts), 0, rows - 1);
  const myCellIdx = myCellR * cols + myCellC;
  const lookSecCap = env.isRicochet ? 1.95 : (env.isBoss ? 1.35 : 1.75);
  const segTimeCap = env.isRicochet ? 1.50 : (env.isBoss ? 1.05 : 1.30);

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (ghIsFriendlyBullet(env, self, b)) continue;
    const bSpeed = Math.hypot(b.vx, b.vy);
    if (bSpeed < 1) continue;
    const dToMe = Math.hypot(b.x - self.x, b.y - self.y);
    const maxLookSec = Math.min(b.life !== undefined ? b.life : env.bulletLife, lookSecCap);
    const maxLookDist = bSpeed * maxLookSec;
    if (dToMe > maxLookDist + 160) continue;

    const curBounces = b.bounces || 0;
    const remBounces = Math.max(0, (b.maxBounces !== undefined ? b.maxBounces : env.bounces) - curBounces);
    const fallbackDmg = (env.isHunter ? env.damage * env.bossDmgMult : env.damage);
    const baseDmg = b.damage !== undefined ? b.damage : fallbackDmg;
    const segs = [];
    ghTraceBullet(env, b.x, b.y, b.vx / bSpeed, b.vy / bSpeed, bSpeed, remBounces, maxLookDist, segs);

    const envR2 = 240 * 240;
    let relevant = false;
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      if (ghPointSegDistSq(self.x, self.y, seg.x0, seg.y0, seg.x1, seg.y1) <= envR2) {
        relevant = true;
        break;
      }
    }
    if (!relevant) continue;

    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      if (seg.t0 > segTimeCap) break;
      const futureTotalBounces = curBounces + seg.bounceIdx;
      const bounceDmg = fallbackDmg * (1 + futureTotalBounces * env.ricochetBonus);
      seg.damage = Math.max(baseDmg, bounceDmg);
      dangerSegs.push(seg);
    }
  }

  // =========================================================
  // 2. 轻量危险热力图 + 自身可达距离图
  // =========================================================
  const dangerArr = mem.dangerArr;
  dangerArr.fill(0);
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const eIsBoss = e.role === 'boss' || e.team === 'boss';
    const radius = eIsBoss ? 250 : (env.isBoss ? 175 : 190);
    const er0 = Math.max(0, Math.floor((e.y - radius) / ts));
    const er1 = Math.min(rows - 1, Math.floor((e.y + radius) / ts));
    const ec0 = Math.max(0, Math.floor((e.x - radius) / ts));
    const ec1 = Math.min(cols - 1, Math.floor((e.x + radius) / ts));
    const threatMult = ((e.rapid || 0) > 0 ? 1.55 : 1.0) * (eIsBoss ? 1.65 : (env.isBoss ? 0.65 : 1.0));
    for (let r = er0; r <= er1; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = ec0; c <= ec1; c++) {
        const cx = (c + 0.5) * ts;
        const d = Math.hypot(cx - e.x, cy - e.y);
        if (d < radius) {
          dangerArr[r * cols + c] += ((radius - d) / radius) * 1.35 * threatMult;
        }
      }
    }
  }
  if (zone.active) {
    const safeEdge = Math.max(env.zoneMinRadius - 8, zone.radius - Math.max(36, env.zoneShrinkRate * 3.2));
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * ts;
        const dz = Math.hypot(cx - zone.x, cy - zone.y);
        if (dz > safeEdge) {
          dangerArr[r * cols + c] += (env.isBoss ? 3.2 : 4.8) + (dz - safeEdge) * 0.14;
        }
      }
    }
  }

  const distFromSelf = mem.distArr;
  ghRunDijkstra(env, mem, [myCellIdx], distFromSelf, false, useBossGrid);

  // =========================================================
  // 3. 安全区（含钢墙绕路判定）、道具争抢与角色化站位
  // =========================================================
  const dZoneSelf = zone.active ? Math.hypot(self.x - zone.x, self.y - zone.y) : 0;
  const zoneMargin = zone.active ? (zone.radius - dZoneSelf) : 999;
  const endgame = (zone.active && zone.radius < 260) || (enemyCount <= 3 && !env.isHunter);
  const finalCircle = zone.active && zone.radius < 150;
  const enterThreshold = finalCircle ? 22 : Math.max(28, env.shrinking ? env.zoneShrinkRate * 3.8 : 16);

  let needZoneDetour = false;
  if (zone.active && env.shrinking && zoneMargin < 110 && zoneMargin >= enterThreshold) {
    if (!ghHasLOS(env, self.x, self.y, zone.x, zone.y, true)) {
      const targetCheckR = Math.max(env.zoneMinRadius * 0.6, zone.radius - 28);
      let minSafeCells = GH_INF;
      for (let r = 0; r < rows; r++) {
        const cy = (r + 0.5) * ts;
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (mem.solidArr[idx] || (useBossGrid && mem.bossBlockedArr[idx])) continue;
          if (Math.hypot((c + 0.5) * ts - zone.x, cy - zone.y) <= targetCheckR) {
            if (distFromSelf[idx] < minSafeCells) minSafeCells = distFromSelf[idx];
          }
        }
      }
      const pathTimeSec = (minSafeCells * ts) / Math.max(45, env.tankSpeed);
      const marginTimeSec = zoneMargin / Math.max(1, env.zoneShrinkRate);
      if (pathTimeSec + 0.65 > marginTimeSec) {
        needZoneDetour = true;
      }
    }
  }

  const zoneUrgent = zone.active && (zoneMargin < enterThreshold || needZoneDetour || (env.shrinking && zoneMargin < Math.max(55, env.zoneShrinkRate * 7.5)));
  const lowHp = hpRatio <= (env.isBoss ? 0.36 : 0.44);

  // 定位参考目标（联军模式下唯一目标就是泰坦）
  let refEnemy = null;
  let refScore = GH_NEG_INF;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    let s = -d * 0.55;
    if (e.role === 'boss' || e.team === 'boss') s += 500;
    else {
      if (e.hp <= env.selfDmg * 2.1 && (e.shield || 0) <= 0) s += 135;
      if ((e.rapid || 0) > 0) s += 85;
      if (e.hp < 50) s += 40;
    }
    if (s > refScore) {
      refScore = s;
      refEnemy = e;
    }
  }

  // 联军模式预计算队友相对泰坦的聚集方向，便于我方侧翼交叉展开
  let allyDirAvgX = 0;
  let allyDirAvgY = 0;
  let activeNearAllies = 0;
  if (env.isHunter && refEnemy && allyCount > 0) {
    for (let i = 0; i < allyCount; i++) {
      const a = allies[i];
      const adx = a.x - refEnemy.x;
      const ady = a.y - refEnemy.y;
      const ad = Math.hypot(adx, ady);
      if (ad > 1 && ad < 480) {
        allyDirAvgX += adx / ad;
        allyDirAvgY += ady / ad;
        activeNearAllies++;
      }
    }
    if (activeNearAllies > 0) {
      allyDirAvgX /= activeNearAllies;
      allyDirAvgY /= activeNearAllies;
    }
  }

  let chosenGoal = null;

  if (zone.active && (zoneMargin < enterThreshold || needZoneDetour)) {
    const targetR = finalCircle ? Math.min(28, zone.radius * 0.45) : Math.max(0, zone.radius - Math.max(52, env.zoneShrinkRate * 3.8));
    let bestIdx = -1;
    let bestCost = GH_INF;
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (mem.solidArr[idx] || (useBossGrid && mem.bossBlockedArr[idx])) continue;
        const dz = Math.hypot((c + 0.5) * ts - zone.x, cy - zone.y);
        if (dz > targetR) continue;
        const cost = distFromSelf[idx] + dangerArr[idx] * 0.7 + dz * 0.015;
        if (cost < bestCost) {
          bestCost = cost;
          bestIdx = idx;
        }
      }
    }
    if (bestIdx >= 0) {
      const gr = (bestIdx / cols) | 0;
      const gc = bestIdx - gr * cols;
      chosenGoal = { x: (gc + 0.5) * ts, y: (gr + 0.5) * ts, cellIdx: bestIdx, kind: 'zone', score: 999 };
    } else {
      chosenGoal = {
        x: zone.x,
        y: zone.y,
        cellIdx: ghClamp(Math.floor(zone.y / ts), 0, rows - 1) * cols + ghClamp(Math.floor(zone.x / ts), 0, cols - 1),
        kind: 'zone',
        score: 999
      };
    }
  }

  // 道具争抢（关键修正：用 selfMaxHp 计算 heal 回血量！泰坦一个血包回 360 血！）
  let bestPickup = null;
  if (!chosenGoal) {
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pc = ghClamp(Math.floor(p.x / ts), 0, cols - 1);
      const pr = ghClamp(Math.floor(p.y / ts), 0, rows - 1);
      const pIdx = pr * cols + pc;
      const pathCells = distFromSelf[pIdx];
      if (pathCells >= GH_INF * 0.5) continue;

      const tSelf = (pathCells * ts) / Math.max(40, env.tankSpeed);
      if (zone.active) {
        const futureR = zone.radius - (env.shrinking ? env.zoneShrinkRate * (tSelf + 1.8) : 0);
        const dpz = Math.hypot(p.x - zone.x, p.y - zone.y);
        if (dpz > futureR - 10) {
          const rushHeal = p.type === 'heal' && ((env.isBoss && missingHp >= 300) || (!env.isBoss && self.hp <= 55));
          if (!(rushHeal && tSelf < 2.2 && dpz < zone.radius + 25)) continue;
        }
      }

      let baseVal = 0;
      if (p.type === 'heal') {
        const minMiss = env.isBoss ? 80 : 6;
        if (missingHp < minMiss) continue;
        const gain = Math.min(missingHp, selfMaxHp * env.healRatio);
        if (env.isBoss) {
          // 泰坦血包最多回 360 血，优先级断层最高
          baseVal = gain * (self.hp <= 580 ? 2.15 : 1.05);
          if (self.hp <= 360) baseVal += 260;
        } else {
          baseVal = gain * (self.hp < 45 ? 5.8 : (self.hp < 75 ? 4.0 : 2.3));
          // 防止残血泰坦吃到维修包回 360 血
          if (env.isHunter && refEnemy && refEnemy.hp < (refEnemy.maxHp || 900) * 0.78 && missingHp >= 12) {
            baseVal += 68;
          }
        }
      } else if (p.type === 'shield') {
        if ((self.shield || 0) >= 1) continue;
        if (env.isBoss) baseVal = 72; // 泰坦每 6 秒自带补盾
        else if (env.isHunter) baseVal = 172; // 可整发吞掉泰坦 18.9 伤
        else baseVal = (lowHp ? 154 : 138) + (env.isRicochet ? 18 : 0);
      } else if (p.type === 'rapid') {
        if (env.isBoss) baseVal = 290; // 双倍火力扫联军 + 断对方极速
        else if (env.isHunter) baseVal = 248; // 8 秒双倍输出泰坦 = +2.8 分
        else baseVal = (enemyCount >= 2 && !lowHp) ? 165 : (lowHp ? 105 : 142);
      } else {
        baseVal = 90;
      }

      let minEnemyTime = GH_INF;
      let crowd = 0;
      for (let j = 0; j < enemyCount; j++) {
        const e = enemies[j];
        const ed = Math.hypot(e.x - p.x, e.y - p.y);
        const et = ed / Math.max(40, env.tankSpeed);
        if (et < minEnemyTime) minEnemyTime = et;
        if (ed < 220) crowd++;
      }

      let score = baseVal - tSelf * (env.isBoss ? 19 : 14.5);
      if (!env.isBoss && minEnemyTime < tSelf - 0.5 && !(p.type === 'heal' && self.hp < 40)) {
        score -= 36 + (tSelf - minEnemyTime) * 16;
      }
      const crowdPen = env.isBoss ? (p.type === 'heal' && self.hp <= 580 ? 4 : 10) : (p.type === 'heal' && self.hp < 45 ? 6 : 13);
      score -= crowd * crowdPen;
      if (mem.lastGoal && mem.lastGoal.kind === 'pickup' && Math.hypot(mem.lastGoal.x - p.x, mem.lastGoal.y - p.y) < 35) {
        score += 24;
      }

      if (score > 16 && (!bestPickup || score > bestPickup.score)) {
        bestPickup = { x: p.x, y: p.y, cellIdx: pIdx, kind: 'pickup', ptype: p.type, score };
      }
    }
  }

  // 战术站位评估（按泰坦 / 联军 / 常规分治）
  let bestSpot = null;
  if (!chosenGoal) {
    let optDist = 230;
    if (env.isBoss) {
      optDist = (self.rapid || 0) > 0.6 ? 165 : (lowHp ? 245 : 195);
    } else if (env.isHunter && refEnemy) {
      const openBonus = env.openRatio > 0.85 ? 55 : 0;
      const rapidPush = (refEnemy.rapid || 0) > 0.4 ? 65 : 0;
      if (refEnemy.hp <= env.selfDmg * 3 && (refEnemy.shield || 0) <= 0 && !lowHp) optDist = 215;
      else optDist = (lowHp ? 360 : 300) + openBonus + rapidPush;
    } else {
      optDist = (self.rapid || 0) > 0.6 ? 190 : (lowHp ? 295 : ((refEnemy && refEnemy.hp <= env.selfDmg * 2.1) ? 160 : 230));
    }
    if (zone.active) {
      optDist = Math.min(optDist, Math.max(68, zone.radius * 1.12));
    }
    const maxSafeR = zone.active ? Math.max(env.zoneMinRadius * 0.5, zone.radius - (finalCircle ? 18 : 40)) : 9999;

    const bossWaitShield = env.isBoss && (self.shield || 0) <= 0 && self.shieldRegen > 0 && self.shieldRegen <= 1.6 && hpRatio < 0.42;
    const step = (endgame || env.isHunter) ? 1 : 2;
    const rStart = endgame ? Math.max(1, Math.floor((zone.y - zone.radius - 60) / ts)) : 1;
    const rEnd = endgame ? Math.min(rows - 2, Math.ceil((zone.y + zone.radius + 60) / ts)) : rows - 2;
    const cStart = endgame ? Math.max(1, Math.floor((zone.x - zone.radius - 60) / ts)) : 1;
    const cEnd = endgame ? Math.min(cols - 2, Math.ceil((zone.x + zone.radius + 60) / ts)) : cols - 2;

    for (let r = rStart; r <= rEnd; r += step) {
      const cy = (r + 0.5) * ts;
      for (let c = cStart; c <= cEnd; c += step) {
        const idx = r * cols + c;
        if (mem.solidArr[idx] || (useBossGrid && mem.bossBlockedArr[idx])) continue;
        const pCost = distFromSelf[idx];
        if (pCost >= GH_INF * 0.5) continue;

        const cx = (c + 0.5) * ts;
        const dz = zone.active ? Math.hypot(cx - zone.x, cy - zone.y) : 0;
        let sc = 0;

        if (zone.active) {
          if (dz > maxSafeR) sc -= (env.isBoss ? 72 : 98) + (dz - maxSafeR) * 1.85;
          else if (enemyCount <= 4 || zone.radius < 290) sc += (1 - dz / Math.max(65, zone.radius)) * 30;
          else {
            const ratio = dz / Math.max(120, zone.radius);
            if (ratio >= 0.28 && ratio <= 0.78) sc += 20;
            else if (ratio < 0.25 && env.isBoss) sc -= 28; // 泰坦不坐场心吃 12 人集火
            else if (ratio < 0.25) sc -= 10 * (enemyCount - 4) * 0.18;
          }
        }

        sc -= pCost * (finalCircle ? 1.0 : 2.1);

        const adj = mem.wallAdjArr[idx];
        if (env.isBoss) {
          if (adj === 1) sc += 18;
          else if (adj === 2) sc -= 14;
          else if (adj >= 3) sc -= 85;
        } else {
          if (adj === 1) sc += (finalCircle ? 2 : (env.isRicochet ? 9 : 12));
          else if (adj === 2) sc += (finalCircle ? -14 : (env.isRicochet ? -4 : 3));
          else if (adj >= 3) sc -= (env.isRicochet ? 68 : 52);
        }

        let nearEnemies = 0;
        let eSumX = 0;
        let eSumY = 0;
        for (let i = 0; i < enemyCount; i++) {
          const e = enemies[i];
          const ed = Math.hypot(cx - e.x, cy - e.y);
          if (ed < (env.isBoss ? 420 : 360)) {
            nearEnemies++;
            eSumX += (e.x - cx) / Math.max(1, ed);
            eSumY += (e.y - cy) / Math.max(1, ed);
          }
          if (env.isBoss) {
            if (ed < 320 && bossWaitShield && !ghHasLOS(env, cx, cy, e.x, e.y, false)) sc += 28;
          } else if (env.isHunter && !finalCircle) {
            if (ed < 165 && !(e.hp <= env.selfDmg && (e.shield || 0) <= 0)) sc -= (165 - ed) * 0.72;
            if (lowHp && ed < 290) sc -= (290 - ed) * 0.55;
          } else if (!finalCircle) {
            if (ed < 130 && !lowHp && !(e.hp <= env.selfDmg)) sc -= (130 - ed) * 0.42;
            if (lowHp && ed < 240) sc -= (240 - ed) * 0.5;
          }
        }
        if (nearEnemies >= 2) {
          const spread = Math.hypot(eSumX, eSumY) / nearEnemies;
          // 泰坦极度偏好把敌人放在同一侧（spread 高）而惩罚被四面夹击
          sc -= (1 - spread) * (env.isBoss ? 58 : 44) * (nearEnemies - 1);
          if (nearEnemies >= 3) sc -= (nearEnemies - 2) * (env.isBoss ? 24 : 18);
        }

        if (refEnemy) {
          const rd = Math.hypot(cx - refEnemy.x, cy - refEnemy.y);
          sc -= Math.abs(rd - optDist) * (env.isHunter ? 0.30 : 0.24);
          // 联军保持对泰坦有清晰射击线（空旷/风筝时确保不断输出赚伤害分）
          if (env.isHunter && rd < 680 && !lowHp && !bossWaitShield) {
            if (ghHasLOS(env, cx, cy, refEnemy.x, refEnemy.y, false)) sc += 32;
          }
          // 联军侧翼交叉展开：偏向队友稀疏的方向，且别挨队友太近
          if (env.isHunter && activeNearAllies >= 2 && rd > 40) {
            const mx = (cx - refEnemy.x) / rd;
            const my = (cy - refEnemy.y) / rd;
            const dotAlly = mx * allyDirAvgX + my * allyDirAvgY;
            if (dotAlly < 0.2) sc += 22;
            else if (dotAlly > 0.7) sc -= 14;
          }
        }

        if (env.isHunter && allyCount > 0) {
          for (let i = 0; i < allyCount; i++) {
            const a = allies[i];
            const ad = Math.hypot(cx - a.x, cy - a.y);
            if (ad < 58) sc -= (58 - ad) * 0.55;
          }
        }

        if (hill && hill.active) {
          const dh = Math.hypot(cx - hill.x, cy - hill.y);
          if (dh < (hill.radius || 92) - 18) sc += 75;
          else sc -= dh * 0.08;
        }

        if (mem.lastGoal && mem.lastGoal.kind === 'spot' && Math.hypot(mem.lastGoal.x - cx, mem.lastGoal.y - cy) < ts * 1.4) {
          sc += 12;
        }

        if (!bestSpot || sc > bestSpot.score) {
          bestSpot = { x: cx, y: cy, cellIdx: idx, kind: 'spot', score: sc };
        }
      }
    }
  }

  if (!chosenGoal) {
    let pickupBias = -6;
    if (bestPickup && bestPickup.ptype === 'heal' && (lowHp || (env.isBoss && missingHp >= 300))) pickupBias = -85;
    if (bestPickup && (!bestSpot || bestPickup.score >= bestSpot.score + pickupBias)) {
      chosenGoal = bestPickup;
    } else if (bestSpot) {
      chosenGoal = bestSpot;
    } else {
      const zc = ghClamp(Math.floor(zone.x / ts), 0, cols - 1);
      const zr = ghClamp(Math.floor(zone.y / ts), 0, rows - 1);
      chosenGoal = { x: zone.x, y: zone.y, cellIdx: zr * cols + zc, kind: 'zone', score: 0 };
    }
  }
  mem.lastGoal = { x: chosenGoal.x, y: chosenGoal.y, kind: chosenGoal.kind, cellIdx: chosenGoal.cellIdx };

  const flowArr = mem.flowArr;
  ghRunDijkstra(env, mem, [chosenGoal.cellIdx], flowArr, true, useBossGrid);
  const myFlow = ghSampleFlow(env, flowArr, mem.solidArr, self.x, self.y);

  // =========================================================
  // 4. 火控（直射 + 稳定 1 折镜像；bounces >= 2 时才开 60 射线粗扫）
  // =========================================================
  const muzzleDist = Math.max(4, selfR - env.muzzleInset);
  const curTurret = self.turretAngle || 0;
  let bestShot = null;
  let bestShotScore = GH_NEG_INF;
  const blockedCandidates = [];

  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    const direct = ghFindDirectShot(env, self, allies, e, mem);
    if (direct) {
      const turnTime = Math.abs(ghAngleDiff(curTurret, direct.angle)) / env.turretTurnRate;
      const sc = ghScoreShot(env, self, mem, e, direct.dist, 0, direct.clipped, GH_INF, 1, turnTime);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          angle: direct.angle,
          dist: direct.dist,
          hitR: direct.hitR,
          bounces: 0,
          type: 'direct',
          targetId: e.id,
          clipped: direct.clipped,
          enemyHp: e.hp,
          targetIsBoss: e.role === 'boss' || e.team === 'boss'
        };
      }
    } else if (d < (env.isRicochet ? 780 : 620)) {
      blockedCandidates.push({ e, d });
    }
  }

  if (env.bounces >= 1 && (env.isRicochet || !bestShot || (bestShot.dist > 440 && bestShot.clipped))) {
    const bankPool = env.isRicochet
      ? enemies.slice().sort((a, b) => Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y)).slice(0, 6)
      : blockedCandidates.sort((a, b) => (a.d - (a.e.hp <= env.selfDmg * 2 ? 150 : 0)) - (b.d - (b.e.hp <= env.selfDmg * 2 ? 150 : 0))).slice(0, 4).map(x => x.e);

    for (let i = 0; i < bankPool.length; i++) {
      const e = bankPool[i];
      const bank = ghFindBankShot(env, self, allies, e, mem);
      if (bank) {
        const turnTime = Math.abs(ghAngleDiff(curTurret, bank.angle)) / env.turretTurnRate;
        const sc = ghScoreShot(env, self, mem, e, bank.dist, bank.bounces, false, bank.minCorner, bank.minDot, turnTime);
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            angle: bank.angle,
            dist: bank.dist,
            hitR: bank.hitR,
            bounces: bank.bounces,
            type: 'bank',
            targetId: e.id,
            clipped: false,
            enemyHp: e.hp,
            targetIsBoss: e.role === 'boss' || e.team === 'boss'
          };
        }
      }
    }
  }

  if (env.bounces >= 2 && (self.cooldown || 0) <= 0.25 && enemyCount > 0) {
    const mbShots = ghFindMultiBounceShots(env, self, allies, enemies, mem);
    for (let i = 0; i < mbShots.length; i++) {
      const s = mbShots[i];
      const e = s.enemy;
      const turnTime = Math.abs(ghAngleDiff(curTurret, s.angle)) / env.turretTurnRate;
      const sc = ghScoreShot(env, self, mem, e, s.dist, s.bounces, false, s.minCorner, s.minDot, turnTime);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          angle: s.angle,
          dist: s.dist,
          hitR: s.hitR,
          bounces: s.bounces,
          type: 'bank',
          targetId: e.id,
          clipped: false,
          enemyHp: e.hp,
          targetIsBoss: e.role === 'boss' || e.team === 'boss'
        };
      }
    }
  }

  if (!bestShot && (self.cooldown || 0) <= 0.08) {
    const needSafe = zoneUrgent || (chosenGoal && chosenGoal.kind === 'pickup' && chosenGoal.ptype === 'heal' && (lowHp || env.isBoss));
    const brickShot = ghFindBrickShot(env, self, enemies, chosenGoal, needSafe);
    if (brickShot) bestShot = brickShot;
  }

  let aimAngle = curTurret;
  let fire = false;
  if (bestShot) {
    aimAngle = bestShot.angle;
    if (bestShot.targetId) mem.lastTargetId = bestShot.targetId;
    if ((self.cooldown || 0) <= 0.001) {
      const nextTurret = ghMoveAngleToward(curTurret, aimAngle, env.turretTurnRate * env.dt);
      const err = Math.abs(ghAngleDiff(nextTurret, aimAngle));
      let tolScale;
      let maxTol;
      if (bestShot.bounces >= 2) {
        tolScale = bestShot.bounces >= 3 ? 0.42 : 0.50;
        maxTol = 0.075;
      } else if (bestShot.bounces === 1) {
        tolScale = 0.58;
        maxTol = 0.105;
      } else {
        tolScale = bestShot.dist < 170 ? 0.86 : (bestShot.dist < 350 ? 0.76 : 0.68);
        maxTol = 0.185;
      }
      const tol = ghClamp(Math.atan2(bestShot.hitR * tolScale, Math.max(40, bestShot.dist)), 0.014, maxTol);
      if (err <= tol) {
        if (bestShot.type === 'brick') {
          fire = true;
        } else {
          const gnx = self.x + Math.cos(nextTurret) * muzzleDist;
          const gny = self.y + Math.sin(nextTurret) * muzzleDist;
          const probeDist = Math.min(60, Math.max(12, bestShot.dist * 0.55));
          const wallProbe = ghTraceBullet(env, gnx, gny, Math.cos(nextTurret), Math.sin(nextTurret), env.bulletSpeed, 0, probeDist, []);
          const clearMuzzle = (bestShot.type === 'bank') || (bestShot.dist <= 75 && wallProbe.hit !== 'steel') || (wallProbe.hit !== 'steel' && wallProbe.hit !== 'brick');
          if (clearMuzzle) {
            const maxDirectRange = bestShot.targetIsBoss ? 780 : 680;
            if (!(bestShot.type === 'direct' && bestShot.dist > maxDirectRange && (self.rapid || 0) <= 0 && bestShot.enemyHp > env.selfDmg * 2)) {
              fire = true;
            }
          }
        }
      }
    }
  } else if (refEnemy) {
    aimAngle = Math.atan2(refEnemy.y - self.y, refEnemy.x - self.x);
  }

  // =========================================================
  // 5. 近距威胁与切向环绕方向
  // =========================================================
  const readyThreats = [];
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    if (d > (env.isHunter ? 560 : 480)) continue;
    if ((e.cooldown || 0) <= 0.45) readyThreats.push({ e, d });
  }
  readyThreats.sort((a, b) => a.d - b.d);
  const topThreats = readyThreats.slice(0, 3);
  const useCoverMode = !env.isBoss && (self.cooldown || 0) > 0.24 && topThreats.length > 0 && !finalCircle;

  const peekMode = (self.cooldown || 0) <= 0.22 && !bestShot && enemyCount > 0 && !lowHp;
  let peekEnemy = null;
  if (peekMode) {
    let pd = env.isHunter ? 520 : 360;
    for (let i = 0; i < enemyCount; i++) {
      const d = Math.hypot(enemies[i].x - self.x, enemies[i].y - self.y);
      if (d < pd) { pd = d; peekEnemy = enemies[i]; }
    }
  }

  const primaryDuelEnemy = (topThreats.length > 0 ? topThreats[0].e : refEnemy);
  const primaryDuelDist = primaryDuelEnemy ? Math.hypot(primaryDuelEnemy.x - self.x, primaryDuelEnemy.y - self.y) : GH_INF;
  if (primaryDuelEnemy && primaryDuelDist < (env.isHunter ? 440 : 320)) {
    const curCd = primaryDuelEnemy.cooldown !== undefined ? primaryDuelEnemy.cooldown : 1;
    const justFired = (mem.lastThreatCd < 0.25 && curCd > 0.55);
    const aboutToFire = (curCd <= 0.20 && mem.lastThreatCd > 0.20);
    if (justFired || aboutToFire || tick >= (mem.strafeSwitchTick || 0)) {
      mem.strafeDir = -(mem.strafeDir || 1);
      mem.strafeSwitchTick = tick + 34 + (tick % 25);
    }
    mem.lastThreatCd = curCd;
  } else if (tick >= (mem.strafeSwitchTick || 0)) {
    mem.strafeSwitchTick = tick + 45;
  }

  let strafeTx = 0;
  let strafeTy = 0;
  if (primaryDuelEnemy && primaryDuelDist < (env.isHunter ? 420 : 290) && primaryDuelDist > 1) {
    const ex = (primaryDuelEnemy.x - self.x) / primaryDuelDist;
    const ey = (primaryDuelEnemy.y - self.y) / primaryDuelDist;
    strafeTx = -ey * (mem.strafeDir || 1);
    strafeTy = ex * (mem.strafeDir || 1);
    if (zone.active && zoneMargin < 54) {
      const toCenterX = zone.x - self.x;
      const toCenterY = zone.y - self.y;
      if (strafeTx * toCenterX + strafeTy * toCenterY < -0.25) {
        mem.strafeDir = -(mem.strafeDir || 1);
        strafeTx = -strafeTx;
        strafeTy = -strafeTy;
      }
    }
  }

  // =========================================================
  // 6. 卡顿检测（强化贴墙掉速 + 敌我坦克互顶）
  // =========================================================
  const posHist = mem.posHist;
  const moveHist = mem.moveHist;
  posHist.push({ x: self.x, y: self.y });
  moveHist.push(Math.abs(mem.lastMove || 0));
  if (posHist.length > 22) posHist.shift();
  if (moveHist.length > 22) moveHist.shift();

  const wInfo = ghWallInfo(env, self.x, self.y);
  let nearestTankDist = GH_INF;
  let sepTx = 0;
  let sepTy = 0;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(self.x - e.x, self.y - e.y) - (e.radius || env.baseTankR);
    if (d < nearestTankDist) {
      nearestTankDist = d;
      const fullD = Math.max(1e-4, Math.hypot(self.x - e.x, self.y - e.y));
      sepTx = (self.x - e.x) / fullD;
      sepTy = (self.y - e.y) / fullD;
    }
  }
  for (let i = 0; i < allyCount; i++) {
    const a = allies[i];
    const d = Math.hypot(self.x - a.x, self.y - a.y) - (a.radius || env.baseTankR);
    if (d < nearestTankDist) {
      nearestTankDist = d;
      const fullD = Math.max(1e-4, Math.hypot(self.x - a.x, self.y - a.y));
      sepTx = (self.x - a.x) / fullD;
      sepTy = (self.y - a.y) / fullD;
    }
  }

  if (mem.stuckTimer > 0) {
    mem.stuckTimer--;
  } else if (posHist.length >= 20) {
    let avgCmd = 0;
    for (let i = 0; i < moveHist.length; i++) avgCmd += moveHist[i];
    avgCmd /= moveHist.length;
    const netDisp = Math.hypot(self.x - posHist[0].x, self.y - posHist[0].y);
    const blockedByTank = nearestTankDist < selfR + 10;
    if (avgCmd > 0.45 && netDisp < 11.5 && (wInfo.dist < selfR + 10 || blockedByTank)) {
      mem.stuckTimer = 18;
      let escX = wInfo.dist < selfR + 12 ? wInfo.nx : 0;
      let escY = wInfo.dist < selfR + 12 ? wInfo.ny : 0;
      if (blockedByTank) {
        escX += sepTx * 0.95;
        escY += sepTy * 0.95;
      }
      if (zone.active && zoneMargin < 58) {
        const zLen = Math.max(1, dZoneSelf);
        escX += ((zone.x - self.x) / zLen) * 1.25;
        escY += ((zone.y - self.y) / zLen) * 1.25;
      }
      if (Math.hypot(escX, escY) < 0.05) {
        escX = Math.cos(self.angle + Math.PI * 0.5);
        escY = Math.sin(self.angle + Math.PI * 0.5);
      }
      const escAng = Math.atan2(escY, escX);
      const diffFwd = Math.abs(ghAngleDiff(self.angle, escAng));
      const diffBack = Math.abs(ghAngleDiff(ghWrapAngle(self.angle + Math.PI), escAng));
      if (diffFwd <= diffBack) {
        mem.stuckDir = 1;
        mem.stuckTurn = ghAngleDiff(self.angle, escAng) >= 0 ? 1 : -1;
      } else {
        mem.stuckDir = -1;
        mem.stuckTurn = ghAngleDiff(ghWrapAngle(self.angle + Math.PI), escAng) >= 0 ? 1 : -1;
      }
    }
  }

  // =========================================================
  // 7. 局部动力学滚动选择最优 {move, turn}
  // =========================================================
  let bestAction = { move: 1, turn: 0 };
  const actions = [
    [1, -1], [1, -0.66], [1, -0.33], [1, 0], [1, 0.33], [1, 0.66], [1, 1],
    [-1, -1], [-1, -0.66], [-1, -0.33], [-1, 0], [-1, 0.33], [-1, 0.66], [-1, 1],
    [0.45, 0], [-0.45, 0], [0.45, -1], [0.45, 1], [-0.45, -1], [-0.45, 1],
    [0, 0], [0, -1], [0, 1]
  ];
  const checkTimes = [0.06, 0.14, 0.24, 0.36, 0.50, 0.68, 0.88];
  const hasShield = (self.shield || 0) > 0;
  const hardR = selfR + env.bulletR + (env.isHunter ? 2.5 : 2.0);
  const hardR2 = hardR * hardR;
  const softR = hardR + (env.isBoss ? 6.0 : 9.5);
  const softR2 = softR * softR;

  let snapPickup = null;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (p.type === 'heal' && missingHp < (env.isBoss ? 80 : 6)) continue;
    if (p.type === 'shield' && hasShield) continue;
    const d = Math.hypot(p.x - self.x, p.y - self.y);
    if (d < 140) {
      if (!snapPickup || d < snapPickup.d) snapPickup = { x: p.x, y: p.y, d, r: selfR + env.pickupR, ptype: p.type };
    }
  }

  let bestActScore = GH_NEG_INF;
  const nSegs = dangerSegs.length;
  const duelActive = primaryDuelEnemy && primaryDuelDist < (env.isHunter ? 400 : 280);
  const lastMove = mem.lastMove || 0;
  const lastTurn = mem.lastTurn || 0;
  // 按伤害占自身最大血量比例动态缩放避弹权重（泰坦不因 1.56% 单发伤害而抽搐罚站）
  const dodgeRoleScale = env.isBoss ? (hpRatio < 0.30 ? 0.55 : 0.28) : 1.0;

  for (let ai = 0; ai < actions.length; ai++) {
    const mv = actions[ai][0];
    const tn = actions[ai][1];
    let sx = self.x;
    let sy = self.y;
    let ang = self.angle;
    let prevT = 0;
    let score = 0;
    let wallHits = 0;
    let hitCount = 0;
    let pickedSnap = false;
    let outZoneTime = 0;
    const baseSpeed = env.tankSpeed * Math.abs(mv);
    const dirSign = mv >= 0 ? 1 : -1;

    for (let ti = 0; ti < checkTimes.length; ti++) {
      const curT = checkTimes[ti];
      const dtS = curT - prevT;
      const pPrevX = sx;
      const pPrevY = sy;

      ang = ghWrapAngle(ang + tn * env.chassisTurnRate * dtS);
      const speed = baseSpeed * ghSpeedScaleAt(env, sx, sy);
      const nx = sx + Math.cos(ang) * speed * dirSign * dtS;
      const ny = sy + Math.sin(ang) * speed * dirSign * dtS;
      const res = ghResolveTank(env, nx, ny, selfR);
      sx = res.x;
      sy = res.y;
      if (res.hitWall && Math.abs(mv) > 0.2) wallHits += dtS;

      for (let ei = 0; ei < enemyCount; ei++) {
        const e = enemies[ei];
        const minSep = selfR + (e.radius || env.baseTankR) + 2;
        const edx = sx - e.x;
        const edy = sy - e.y;
        const ed2 = edx * edx + edy * edy;
        if (ed2 < minSep * minSep && ed2 > 1e-4) {
          const ed = Math.sqrt(ed2);
          const push = (minSep - ed) * 0.5;
          sx += (edx / ed) * push;
          sy += (edy / ed) * push;
          score -= push * 4.2;
        }
      }

      // 避让友军防止 12 联军互顶卡死
      for (let ali = 0; ali < allyCount; ali++) {
        const a = allies[ali];
        const minSep = selfR + (a.radius || env.baseTankR) + 1.5;
        const adx = sx - a.x;
        const ady = sy - a.y;
        const ad2 = adx * adx + ady * ady;
        if (ad2 < minSep * minSep && ad2 > 1e-4) {
          const ad = Math.sqrt(ad2);
          const push = (minSep - ad) * 0.5;
          sx += (adx / ad) * push;
          sy += (ady / ad) * push;
          score -= push * 3.8;
        }
      }

      const tvx = (sx - pPrevX) / dtS;
      const tvy = (sy - pPrevY) / dtS;

      for (let bi = 0; bi < nSegs; bi++) {
        const b = dangerSegs[bi];
        const lo = prevT > b.t0 ? prevT : b.t0;
        const hi = curT < b.t1 ? curT : b.t1;
        if (hi < lo) continue;

        const txLo = pPrevX + tvx * (lo - prevT);
        const tyLo = pPrevY + tvy * (lo - prevT);
        const bxLo = b.x0 + b.vx * (lo - b.t0);
        const byLo = b.y0 + b.vy * (lo - b.t0);
        const d2 = ghMinRelDistSq(txLo, tyLo, tvx, tvy, bxLo, byLo, b.vx, b.vy, hi - lo);

        if (d2 <= hardR2) {
          hitCount++;
          const timeW = 1.68 - lo * 0.56;
          const lethalW = (!hasShield && self.hp <= b.damage * hitCount) ? 4.2 : 1.0;
          const shieldScale = (hasShield && hitCount === 1) ? (env.isBoss ? 0.35 : 0.56) : 1.0;
          score -= (400 + b.damage * 16) * timeW * lethalW * shieldScale * dodgeRoleScale;
        } else if (d2 <= softR2) {
          const d = Math.sqrt(d2);
          const prox = (softR - d) / (softR - hardR);
          score -= prox * prox * 62 * (1.3 - lo * 0.4) * dodgeRoleScale;
        }
      }

      if (zone.active) {
        const curZR = Math.max(env.zoneMinRadius, zone.radius - (env.shrinking ? env.zoneShrinkRate * curT : 0));
        const dz = Math.hypot(sx - zone.x, sy - zone.y);
        if (dz > curZR) {
          outZoneTime += dtS;
          const zPen = env.isBoss ? 0.55 : 1.0;
          score -= ((dz - curZR) * 14.5 + 430 * dtS) * zPen;
        } else if (dz > curZR - (finalCircle ? 18 : 36)) {
          score -= (dz - (curZR - (finalCircle ? 18 : 36))) * 2.2;
        }
      }

      if (snapPickup && !pickedSnap) {
        if (ghDistSq(sx, sy, snapPickup.x, snapPickup.y) <= snapPickup.r * snapPickup.r) {
          pickedSnap = true;
          score += (env.isBoss && snapPickup.ptype === 'heal' && self.hp <= 580) ? 280 : 125;
        }
      }

      prevT = curT;
    }

    if (mem.stuckTimer > 0) {
      if (mv === mem.stuckDir) score += 235;
      if (tn === mem.stuckTurn) score += 105;
    }

    const endFlow = ghSampleFlow(env, flowArr, mem.solidArr, sx, sy);
    if (myFlow < GH_INF * 0.5 && endFlow < GH_INF * 0.5) {
      const flowWeight = (zoneMargin < 20 || needZoneDetour ? 64 : (chosenGoal.kind === 'pickup' ? 46 : 30));
      score += (myFlow - endFlow) * flowWeight;
    } else {
      score += (Math.hypot(self.x - chosenGoal.x, self.y - chosenGoal.y) - Math.hypot(sx - chosenGoal.x, sy - chosenGoal.y)) * 0.9;
    }

    if (zone.active && zoneMargin < 10) {
      const endDz = Math.hypot(sx - zone.x, sy - zone.y);
      score += (dZoneSelf - endDz) * 8.5;
    }

    score -= wallHits * (env.isBoss ? 105 : 86);
    const clearEnd = ghWallInfo(env, sx, sy).dist;
    if (clearEnd < selfR + 5) score -= (selfR + 5 - clearEnd) * (env.isBoss ? 5.2 : 4.2);

    if (duelActive || finalCircle) {
      const dispX = sx - self.x;
      const dispY = sy - self.y;
      const strafeProj = dispX * strafeTx + dispY * strafeTy;
      score += strafeProj * (finalCircle ? 1.25 : 0.85);

      if (primaryDuelEnemy) {
        const endDistE = Math.hypot(sx - primaryDuelEnemy.x, sy - primaryDuelEnemy.y);
        const canFinish = primaryDuelEnemy.hp <= env.selfDmg && (primaryDuelEnemy.shield || 0) <= 0;
        if (canFinish && primaryDuelDist < 240) {
          score += (primaryDuelDist - endDistE) * 0.45;
        } else if (env.isHunter && !finalCircle && endDistE < 155) {
          score -= (155 - endDistE) * 1.1;
        } else if (!finalCircle && endDistE < 110 && !env.isBoss) {
          score -= (110 - endDistE) * 0.85;
        }
      }

      if (Math.abs(mv) < 0.1) score -= (finalCircle ? 115 : 88);
      else if (Math.abs(mv) < 0.8) score -= (finalCircle && enemyCount >= 2 ? 98 : 65);
    } else {
      if (Math.abs(mv) < 0.1) score -= 24;
      else if (Math.abs(mv) < 0.8) score -= 14;
    }

    if (topThreats.length > 0) {
      for (let k = 0; k < topThreats.length; k++) {
        const te = topThreats[k].e;
        const distE = Math.hypot(sx - te.x, sy - te.y);
        if (env.isHunter && distE < 140 && !(te.hp <= env.selfDmg) && !finalCircle) {
          score -= (140 - distE) * 0.9;
        } else if (!env.isBoss && distE < 88 && !(te.hp <= env.selfDmg) && !finalCircle) {
          score -= (88 - distE) * 0.85;
        }
        const aimToMe = Math.atan2(self.y - te.y, self.x - te.x);
        const diffAim = Math.abs(ghAngleDiff(te.turretAngle !== undefined ? te.turretAngle : aimToMe, aimToMe));
        if (diffAim < 0.28 && distE < (env.isHunter ? 460 : 360)) {
          const perpDist2 = ghPointSegDistSq(sx, sy, te.x, te.y, te.x + Math.cos(aimToMe) * 480, te.y + Math.sin(aimToMe) * 480);
          const aimPen = env.isBoss ? 10 : 30;
          if (perpDist2 < (selfR + 6) * (selfR + 6)) score -= aimPen;
          else score += Math.min(22, Math.sqrt(perpDist2) * 0.38) * (env.isBoss ? 0.45 : 1.0);
        }
        if (useCoverMode && k === 0 && !ghHasLOS(env, sx, sy, te.x, te.y, false)) {
          score += 24;
        }
      }
    }

    if (peekEnemy && ghHasLOS(env, sx, sy, peekEnemy.x, peekEnemy.y, false)) {
      score += 18;
    }

    // 增大前后反转阻尼，消除决赛圈 1/-1 原地反复震荡
    if (mv === lastMove) score += 7.5;
    else if (mv * lastMove < -0.5) score -= 14.0;
    if (tn === lastTurn) score += 3.0;
    if (mv > 0) score += 1.4;
    if (outZoneTime > 0 && zoneMargin < 0) score -= 95;

    if (score > bestActScore) {
      bestActScore = score;
      bestAction.move = mv;
      bestAction.turn = tn;
    }
  }

  mem.lastMove = bestAction.move;
  mem.lastTurn = bestAction.turn;

  // =========================================================
  // 8. 车载无线电 say（<=24字）
  // =========================================================
  let say;
  if (mem.sayCooldown > 0) mem.sayCooldown--;
  const curKills = self.kills || 0;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;
  if (tick === 0) {
    if (env.isBoss) say = '900血泰坦出列，别想围死我';
    else if (env.isHunter) say = '散开交叉打泰坦，尾刀我拿';
    else if (env.isRicochet) say = '三连反弹上线，钢墙后别躲';
    else say = '这轮道具不让了，圈里算账';
    mem.sayCooldown = 240;
  } else if (curKills > (mem.lastKills || 0)) {
    const lines = env.isBoss
      ? ['清掉一门炮，下一个', '少一个围殴的，谢了', '别扎堆，炮弹不长眼']
      : (env.isHunter
        ? ['泰坦尾刀笑纳三分', '讨伐成功，收工结算']
        : ['收下人头，反弹算我的', '急停慢了半拍，下一位', '多谢关照，笑纳一分']);
    say = lines[curKills % lines.length];
    mem.sayCooldown = 210;
  } else if (mem.sayCooldown <= 0) {
    if (curRapid > 0 && (mem.lastRapid || 0) <= 0) {
      say = env.isBoss ? '泰坦极速，站住别跑' : (env.isHunter ? '极速到手，火力全开打Boss' : '极速到手，火力全开');
      mem.sayCooldown = 260;
    } else if (curShield > 0 && (mem.lastShield || 0) <= 0 && !env.isBoss) {
      say = env.isHunter ? '护盾贴上，安心风筝' : '护盾贴上，稳一点打';
      mem.sayCooldown = 260;
    } else if (env.isBoss && hpRatio < 0.35 && curKills >= 3) {
      say = '先找血包，三百六不让';
      mem.sayCooldown = 360;
    } else if (env.isHunter && refEnemy && refEnemy.hp < 180 && (refEnemy.hp > 0)) {
      say = '泰坦见底，准备抢尾刀';
      mem.sayCooldown = 360;
    } else if (lowHp && zoneUrgent) {
      say = '先绕钢墙回圈，不吃毒';
      mem.sayCooldown = 300;
    }
  }
  mem.lastKills = curKills;
  mem.lastShield = curShield;
  mem.lastRapid = curRapid;

  const out = {
    move: ghClamp(bestAction.move, -1, 1),
    turn: ghClamp(bestAction.turn, -1, 1),
    aimAngle: ghWrapAngle(aimAngle),
    fire: !!fire
  };
  if (say && say.length <= 24) out.say = say;
  return out;
}
```
