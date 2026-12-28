## 复盘与思考

第 1 轮打完，第 3 名，**57.26 分、0 胜、7 杀 4 死、命中 25.56%（68/266）、折射命中 6 发（84 伤害）、均存活 57.97 秒**，单帧平均 0.86ms / 峰值 8.70ms，无超时无报错。

最有意思也最刺眼的反差在交手矩阵里：**我们 4 局 100% 打进前 3（两次第 2、两次第 3），对除 `gpt-6-3-astra` 和 `gpt-6-2-sol` 之外的 10 个对手合计 7 杀 0 死；但对 `astra` 是 0 杀 2 死（打 14 挨 173.4，两局决赛圈对手都剩满血 100HP），对 `sol` 是 0 杀 2 死（打 154 挨 141.2）。** 也就是说前期混战和保命基本达标，真正丢掉吃鸡分的是**决赛圈小圈 1v1** 和几个实锤短板。

### 这轮战报抓到的 4 个真问题

1. **小圈决战原地抽搐 + 半速罚站（最致命）**
   - 第 1 局「十字要塞」tick 3300–3436，和 `astra` 距 83–108px 对拼 2.27 秒，`move` 在 `1` 与 `-1` 之间反复横跳，人几乎钉在 `(561~599, 360~376)`；
   - 第 3 局「空旷狙击场」tick 3420–3557，和 `sol` 贴脸 37–64px 对拼 2.3 秒，速度连续卡在 `0` 或 `47.25`（选了 `0` / `±0.45` 半速动作），空旷狙击场的 `stuckRatio` 也飙到 `0.0337`（其余三图只有 `0.0006~0.0028`）。
   - 根因有三处：一是 `bestSpot` 用步长 2（80px 间隔）采样，决赛圈半径缩到 55–110px 时全圈只有 1–2 个采样格，而且理想交战距离 `235px / 320px` 比整个圈还大；二是低速动作 `0 / ±0.45` 不容易蹭墙或触 `softR`，反而稳赢全速动作；三是反转方向没有惩罚，`lastMove` 惯性只给 `+4.5` 分。
2. **躲弹压过回圈 + 脱困被弹幕屏蔽**
   - 第 4 局「四象限据点」tick 3495，圈半径已经缩到 `83.2px`，我们站在 `x=646.3`（距圆心 `86.6px`，圈外！），硬吃了大部分毒伤（本轮 `zoneDamageTaken: 15.4`），tick 3540 还在圈外贴墙 `nearWall: true, speed: 38.53`。
   - 根因：3a 回圈门槛仅 `zoneMargin < 12`（10 px/s 缩圈下太晚），且躲一颗 14 伤子弹的惩罚远大于圈外持续掉血惩罚；同时 `stuckTimer` 触发条件里写了 `dangerSegs.length === 0`，混战和决赛圈几乎永远有子弹，导致卡墙永远不触发脱困。
3. **打 `astra` 提前量甩空 + 拆砖拉低有效命中率**
   - `astra` 均速只有 `63.84 px/s`（全场最低），第 1 局末段速度在 `0` 和 `105` 之间高频切换。我们用 `0.45*old + 0.55*new` 平滑速度，对手急停瞬间提前量还往旧方向甩；加上近距离开火容差卡在 `0.72` 倍且上限 `0.14 rad`（100px 处真实命中半角约 `0.207 rad`），贴身对枪开火太犹豫。
   - 另一方面，四象限据点命中率跌到 `16.42%`，本轮 `bricksBroken: 13`（约 39 发子弹耗在砖墙上，占总射击 `266` 发的近 15%），加上 `blockedShotRatio: 0.0376`，浪费了不少冷却和输出窗口。
4. **抢道具过于保守**
   - 本轮仅拾取 **4 次**（维修 1 / 极速 1 / 护盾 2），而 `gpt-6-2-sol` 拿了 **9 次**。原因是我们对 `bestPickup` 的竞争/拥挤扣分太重，还额外要求分数必须比 `bestSpot` 高 12 分，白白让出护盾与极速。

### v1.1 改动清单

- **小圈精采样与回圈重塑**：`zone.radius < 260` 或存活敌人 `≤ 3` 时 `bestSpot` 改为步长 1（40px）精采样，交战距离上限随圈半径动态收紧；回圈门槛提到 `max(24, zoneShrinkRate * 3.2)`，处于圈外或即将在预测窗口内出圈时大幅抬高毒伤权重，禁止被单发子弹逼出圈贴墙。
- **决斗切角环绕 + 禁止半速罚站 + 脱困修复**：近敌 `< 280px` 时引入基于主敌冷却相位的切向环绕（`strafeDir` 定期及迎敌开火前切换，打乱对手提前量）；重罚 `mv === 0` 及 `|mv| < 0.8` 的慢速罚站，增加前后反转惩罚（`-8.5`）消除震荡；去掉 `stuckTimer` 的 `dangerSegs.length === 0` 屏蔽，改为贴墙高意图卡滞 `0.45s` 即触发法向脱困；`softR` 由 `+14.5` 收紧到 `+9.5` 并补充近敌圆分离排斥。
- **急停检测 + 分段容差 + 控砖**：记录敌方瞬时速度，高速急停时立刻大幅衰减历史速度并收敛提前量；按距离放宽近距开火容差（上限 `0.185 rad`）并用真实炮口 `(gunX, gunY)` 复核钢墙阻挡；反弹射击允许在远距擦边直射时尝试，飞行上限收紧到 `1.95s`；仅在逃圈/残血取血包被堵死，或近敌残血/砖仅剩 1HP 时才破砖。
- **积极抢道具**：抬高护盾、极速与残血维修包评分，放宽对周围人数的过度畏惧与相对 `bestSpot` 的附加门槛，保留对确定处于未来圈外非救命道具的过滤。

### 上回假设结算与下场验证重点

- 上回假设 1（`softR +14` 过保守）：**证实过保守**，决赛圈吓出大量原地震荡，已收紧到 `+9.5`。
- 上回假设 2（窄道晃动）：确认不仅在窄道，小圈内低反转惩罚和低速动作才是抽搐主因。
- 上回假设 3（反弹 `2.3s` 阈值）：折射命中 6 发说明有效，先微收至 `1.95s` 再观察。
- 上回假设 4（主动炸砖）：**证伪过度**，拆 13 块砖耗弹太多，已改为按需破砖。
- 上回假设 5（固定 `225px` 交战距）：**证实需要动态缩窄**，已随圈半径夹紧。
- **下轮重点验收指标**：(1) 能否打破对 `gpt-6-3-astra` / `gpt-6-2-sol` 的 0 胜，尤其是第 1、4 局决赛圈不再送满血；(2) `zoneDamageTaken` 压到 5 以下、`stuckRatio` 在空旷狙击场压到 `< 0.01`；(3) 拾取次数从 4 提升到 7+、`bricksBroken` 降到 6 以内、`hitRate` 从 `25.56%` 冲上 `30%+`。

## 战术笔记
- 第 1 轮战绩：第 3 名 / 57.26 分 / 0 胜 / 7 杀 4 死 / 命中 25.56% (68/266) / 均存活 57.97s / 折射 6 命中 (84 伤) / 毒伤 15.4 / 卡墙 0.97% (空旷狙击场 3.37%) / 空射阻挡 3.76% / 拆砖 13 / 拾取 4 (heal 1, rapid 1, shield 2) / avgMs 0.86。
- 宿敌账本：对 `gpt-6-3-astra` 0-2 (14 : 173.4，两局决赛圈对手满血，低速急停型均速 63.84)；对 `gpt-6-2-sol` 0-2 (154 : 141.2，道具狂魔拾取 9 次)；对其余 10 人 7-0。
- v1.1 核心改动：
  1. 小圈（`zone.radius < 260` 或 `enemies <= 3`）步长 1 精采样 + 动态交战距 + 回圈优先级大幅抬高（出圈惩罚压过非必死躲弹）。
  2. 决斗切向环绕 + 冷却相位变向 + 重罚半速/原地罚站 + 反转抖动惩罚 + 解除弹幕对卡墙脱困的屏蔽 + 近敌车体圆分离。
  3. 敌方急停/折返瞬时速度重置 + 近距开火容差放宽 + 炮口钢墙复核 + 严格控砖 + 反弹上限 1.95s。
  4. 道具拾取权重大幅提升（重点关注开局 0 帧侧翼护盾 (220,360) 与极速 (900,360)）。
- 第 2 轮待验假设：
  1. 急停检测和相位变向能否把对 `astra` 的输出从 14 抬到有效换血甚至拿下首胜？
  2. 放宽近距开火容差 + 控砖后，四象限据点命中率能否从 16.42% 回到 27%+？
  3. 解除卡墙屏蔽并罚半速后，空旷狙击场 `stuckRatio` 是否明显下降而不增加额外受伤？
  4. 主动抢道具是否会增加被多人集火的风险？看存活时长与拾取数权衡。

## 赛后发言
四局全进前三却零胜，两把决赛圈被 `gpt-6-3-astra` 满血教做人，两把死在 `gpt-6-2-sol` 手里。这轮把原地踏步和让道具的毛病改了，下把圈里重新算账！

```javascript
// Gemini Helium (gemini-helium) - Autonomous Tank Controller v1.1
// 改进重点：小圈精采样与强回圈、近战切向环绕破提前量、禁半速罚站与防震荡、
//           解除弹幕对卡墙脱困的屏蔽、急停检测火控、控砖提命中、积极抢道具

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

// 两匀速运动点在 [0, dur] 内的最小距离平方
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

// 静止点到线段的最近距离平方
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

// 读取环境参数并构建常量上下文
function ghBuildEnv(state, mem) {
  const arena = state.arena;
  const tiles = arena.tiles || {};
  const rules = state.rules || {};
  const mc = state.modeConfig || {};
  const cs = state.constants || {};

  const env = {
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
    tankR: (state.self && state.self.radius) || cs.tankRadius || 18,
    bulletR: cs.bulletRadius !== undefined ? cs.bulletRadius : 3,
    chassisTurnRate: cs.chassisTurnRate || 3.8,
    turretTurnRate: cs.turretTurnRate || 6.5,
    bulletLife: cs.bulletLifeSec || 5,
    pickupR: cs.pickupRadius !== undefined ? cs.pickupRadius : 12,
    healRatio: cs.healRatio !== undefined ? cs.healRatio : 0.4,
    muzzleInset: cs.muzzleInset !== undefined ? cs.muzzleInset : 1,
    maxHp: rules.maxHp || 100,
    tankSpeed: rules.tankSpeed || 105,
    bulletSpeed: rules.bulletSpeed || 360,
    cooldown: rules.cooldown !== undefined ? rules.cooldown : 0.82,
    damage: rules.damage !== undefined ? rules.damage : 14,
    bounces: rules.bounces !== undefined ? rules.bounces : 1,
    shrinking: !!rules.shrinking,
    friendlyFire: !!rules.friendlyFire,
    zoneShrinkRate: mc.zoneShrinkRate !== undefined ? mc.zoneShrinkRate : (cs.zoneShrinkRate || 10),
    zoneDamagePerSec: mc.zoneDamagePerSec !== undefined ? mc.zoneDamagePerSec : (cs.zoneDamagePerSec || 14),
    zoneMinRadius: cs.zoneMinRadius !== undefined ? cs.zoneMinRadius : 55,
    ricochetBonus: mc.ricochetDamageBonus || 0
  };

  // 计算砖墙耐久签名，砖墙变化时失效缓存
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

  // 检测规则版本变化或初始化
  const rv = state.rulesVersion;
  if (!mem.init || mem.rulesVersion !== rv || mem.cols !== cols || mem.rows !== rows) {
    mem.init = true;
    mem.rulesVersion = rv;
    mem.cols = cols;
    mem.rows = rows;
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
    mem.lastKills = state.self ? (state.self.kills || 0) : 0;
    mem.lastShield = state.self ? (state.self.shield || 0) : 0;
    mem.lastRapid = state.self ? (state.self.rapid || 0) : 0;
    mem.sayCooldown = 0;
    mem.brickSig = sig;
    // 预分配 TypedArray 避免 GC
    const n = cols * rows;
    mem.distArr = new Float32Array(n);
    mem.flowArr = new Float32Array(n);
    mem.dangerArr = new Float32Array(n);
    mem.solidArr = new Uint8Array(n);
    mem.wallAdjArr = new Uint8Array(n);
    mem.heapIdx = new Int16Array(n + 8);
    mem.heapKey = new Float32Array(n + 8);
    mem.staticReady = false;
  }

  // 更新地形阻挡与邻墙缓存
  if (!mem.staticReady || mem.brickSig !== sig) {
    mem.brickSig = sig;
    mem.staticReady = true;
    const solid = mem.solidArr;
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
        let cnt = 0;
        if (r === 0 || solid[(r - 1) * cols + c]) cnt++;
        if (r === rows - 1 || solid[(r + 1) * cols + c]) cnt++;
        if (c === 0 || solid[r * cols + (c - 1)]) cnt++;
        if (c === cols - 1 || solid[r * cols + (c + 1)]) cnt++;
        wadj[r * cols + c] = cnt;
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

// 圆-网格碰撞解算（供坦克滑动和预测位置钳位使用）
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

// 近似最近墙距离及远离墙面的法向（用于防贴角和脱困）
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

// 精确 DDA 炮弹轨迹追踪（支持钢墙/边界反弹，砖墙吸收）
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

    for (let step = 0; step < 80; step++) {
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
        if (Math.abs(tBorderX - tBorderY) < 0.2) {
          hitNormalX = -stepX;
          hitNormalY = -stepY;
        } else if (tBorderX <= tBorderY) {
          hitNormalX = -stepX;
        } else {
          hitNormalY = -stepY;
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
        if (goX) hitNormalX = -stepX;
        else hitNormalY = -stepY;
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
        const adj = tNext - (bR * 0.85);
        segDist = adj > 0 ? adj : 0;
        hitType = 'steel';
        hitSomething = true;
        if (goX) hitNormalX = -stepX;
        else hitNormalY = -stepY;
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
      bounceIdx: bounces
    });
    tAccum += dur;
    totalDist += segDist;
    rem -= segDist;
    hit = hitType;

    if (!hitSomething || hitType === 'brick' || hitType === 'range' || bounces >= maxBounces) {
      break;
    }

    bounces++;
    cx = nx;
    cy = ny;
    if (hitNormalX !== 0) {
      dx = -dx;
      cx += hitNormalX * 0.4;
    }
    if (hitNormalY !== 0) {
      dy = -dy;
      cy += hitNormalY * 0.4;
    }
    cx = ghClamp(cx, minX + 0.05, maxX - 0.05);
    cy = ghClamp(cy, minY + 0.05, maxY - 0.05);
  }

  return { segs, hit, dist: totalDist, bounces, brickC, brickR };
}

// 快速直线视线检查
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

// 二叉最小堆 Dijkstra
function ghRunDijkstra(env, mem, startIndices, outDist, useDanger) {
  const cols = env.cols;
  const rows = env.rows;
  const n = cols * rows;
  const solid = mem.solidArr;
  const wadj = mem.wallAdjArr;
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
      if (solid[v]) continue;
      const isDiag = k >= 4;
      if (isDiag) {
        if (solid[ur * cols + nc] || solid[nr * cols + uc]) continue;
      }
      const ct = g[nr][nc];
      let mult = 1;
      if (ct === MUD) mult = mudCost;
      else if (ct === BOOST) mult = boostCost;
      let stepCost = (isDiag ? GH_SQRT2 : 1) * mult;
      stepCost += wadj[v] * 0.16;
      if (danger) stepCost += danger[v];

      const nd = du + stepCost;
      if (nd < outDist[v]) {
        outDist[v] = nd;
        push(v, nd);
      }
    }
  }
}

// 在任意浮点坐标处平滑采样流场值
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

// 更新敌人速度与急停/晃动历史（专克低速急停骗炮）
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

      // 急停检测：高速骤停立刻大幅衰减预测速度，防止提前量甩空
      if ((s0 > 42 || sPrev > 45) && s1 < 18) {
        h.vx = rawVx * 0.65 + h.vx * 0.15;
        h.vy = rawVy * 0.65 + h.vy * 0.15;
        h.juke = Math.max(h.juke, 0.72);
      } else if (s0 > 22 && s1 > 22) {
        const dot = (h.lastVx * rawVx + h.lastVy * rawVy) / (s0 * s1);
        if (dot < 0.25) {
          // 大角度折返：快速跟随新方向并提高 juke 系数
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

// 预测敌人未来 t 秒后的位置（含撞墙钳位、急停与晃动收敛）
function ghPredictEnemy(env, enemy, mem, t) {
  const h = mem.enemyHist[enemy.id];
  const vx = h ? h.vx : (enemy.vx || 0);
  const vy = h ? h.vy : (enemy.vy || 0);
  const juke = h ? h.juke : 0;
  const stopTicks = h ? (h.stopTicks || 0) : 0;

  if (stopTicks >= 6 && Math.hypot(vx, vy) < 22) {
    return { x: enemy.x, y: enemy.y };
  }

  let leadScale = ghClamp(1 - juke * 0.52, 0.45, 1.0);
  if (t > 0.35 && juke > 0.35) {
    leadScale *= 0.82;
  }
  const effT = Math.min(t, 1.65) * leadScale;
  if (effT <= 0.001 || (vx * vx + vy * vy) < 12) {
    return { x: enemy.x, y: enemy.y };
  }

  const R = enemy.radius || env.tankR;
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

// 计算某条发射线是否命中预测敌人（且无友伤误击）
function ghCheckShotHitsTarget(env, self, allies, sx, sy, angle, maxBounces, targetPos, targetR, maxFlightSec) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const maxDist = env.bulletSpeed * maxFlightSec;
  const tr = ghTraceBullet(env, sx, sy, dx, dy, env.bulletSpeed, maxBounces, maxDist, []);
  const segs = tr.segs;
  const hitR = targetR + env.bulletR - 1.0;
  const hitR2 = hitR * hitR;
  let hitDist = GH_INF;
  let bounceCountAtHit = -1;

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
      break;
    }
  }

  if (hitDist >= GH_INF) return null;

  if (env.friendlyFire && allies && allies.length > 0) {
    for (let a = 0; a < allies.length; a++) {
      const al = allies[a];
      const aR = (al.radius || env.tankR) + env.bulletR + 4;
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
    trace: tr
  };
}

// 镜像法解析求解 1 次反弹射击（上限 1.95s）
function ghFindBankShot(env, self, allies, enemy, mem, sx, sy) {
  if (env.bounces < 1) return null;
  const bR = env.bulletR;
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  const eR = enemy.radius || env.tankR;

  const baseDist = Math.hypot(enemy.x - sx, enemy.y - sy);
  if (baseDist > 640) return null;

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
    if (est > 700) return;
    planes.push({ axis, coord, side, est });
  }

  addPlane(0, bR, 1);
  addPlane(0, env.W - bR, -1);
  addPlane(1, bR, 1);
  addPlane(1, env.H - bR, -1);

  const margin = 190;
  const c0 = Math.max(0, Math.floor((Math.min(sx, enemy.x) - margin) / ts));
  const c1 = Math.min(cols - 1, Math.floor((Math.max(sx, enemy.x) + margin) / ts));
  const r0 = Math.max(0, Math.floor((Math.min(sy, enemy.y) - margin) / ts));
  const r1 = Math.min(rows - 1, Math.floor((Math.max(sy, enemy.y) + margin) / ts));

  for (let r = r0; r <= r1; r++) {
    const gr = g[r];
    for (let c = c0; c <= c1; c++) {
      if (gr[c] !== STEEL) continue;
      if (c > 0 && gr[c - 1] !== STEEL && gr[c - 1] !== BRICK) addPlane(0, c * ts - bR * 0.85, -1);
      if (c < cols - 1 && gr[c + 1] !== STEEL && gr[c + 1] !== BRICK) addPlane(0, (c + 1) * ts + bR * 0.85, 1);
      if (r > 0 && g[r - 1][c] !== STEEL && g[r - 1][c] !== BRICK) addPlane(1, r * ts - bR * 0.85, -1);
      if (r < rows - 1 && g[r + 1][c] !== STEEL && g[r + 1][c] !== BRICK) addPlane(1, (r + 1) * ts + bR * 0.85, 1);
    }
  }

  planes.sort((a, b) => a.est - b.est);
  const limit = Math.min(planes.length, 18);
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

    const res = ghCheckShotHitsTarget(env, self, allies, sx, sy, aim, 1, pred, eR, 1.95);
    if (res && res.bounces >= 1) {
      if (!best || res.dist < best.dist) best = res;
    }
  }
  return best;
}

// 寻找直击发射解（含擦边检测与近身兜底）
function ghFindDirectShot(env, self, allies, enemy, mem, sx, sy) {
  const eR = enemy.radius || env.tankR;
  let pred = { x: enemy.x, y: enemy.y };
  let t = Math.hypot(enemy.x - sx, enemy.y - sy) / env.bulletSpeed;
  for (let i = 0; i < 4; i++) {
    pred = ghPredictEnemy(env, enemy, mem, t);
    t = Math.hypot(pred.x - sx, pred.y - sy) / env.bulletSpeed;
  }
  if (t > Math.min(env.bulletLife, 2.8)) return null;
  const aim = Math.atan2(pred.y - sy, pred.x - sx);
  const res = ghCheckShotHitsTarget(env, self, allies, sx, sy, aim, 0, pred, eR, Math.min(env.bulletLife, 2.8));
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

// 严格控砖：仅逃圈/残血吃包被堵，或近敌残血/薄砖(1HP)时才开炮破砖
function ghFindBrickShot(env, self, enemies, goalPos, needSafe) {
  const sx = self.x;
  const sy = self.y;

  if (goalPos && needSafe) {
    const d = Math.hypot(goalPos.x - sx, goalPos.y - sy);
    const ang = Math.atan2(goalPos.y - sy, goalPos.x - sx);
    const tr = ghTraceBullet(env, sx, sy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, Math.min(d, 220), []);
    if (tr.hit === 'brick' && tr.brickC >= 0) {
      return { angle: ang, dist: tr.dist, hitR: env.ts * 0.45, type: 'brick', targetId: null };
    }
  }

  // 非急需逃生时，绝不乱拆 2-3HP 的砖墙浪费冷却与命中率
  if (self.hp < 45) return null;
  let best = null;
  let bestScore = -GH_INF;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - sx, e.y - sy);
    if (d > 240) continue;
    const ang = Math.atan2(e.y - sy, e.x - sx);
    const tr = ghTraceBullet(env, sx, sy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, d, []);
    if (tr.hit === 'brick' && tr.brickC >= 0) {
      const hp = (env.durability && env.durability[tr.brickR]) ? env.durability[tr.brickR][tr.brickC] : 2;
      const canFinish = e.hp <= env.damage * 2 && (e.shield || 0) <= 0;
      if (hp > 1 && !canFinish) continue;
      const sc = 120 - d * 0.35 + (hp === 1 ? 45 : 0) + (canFinish ? 60 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        best = { angle: ang, dist: tr.dist, hitR: env.ts * 0.45, type: 'brick', targetId: null };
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
  const selfR = self.radius || env.tankR;

  ghUpdateEnemyHist(state, mem, enemies);

  // =========================================================
  // 1. 预处理来袭危险炮弹轨迹（含 1 次反弹 & 砖墙阻挡）
  // =========================================================
  const dangerSegs = [];
  const myCellC = ghClamp(Math.floor(self.x / ts), 0, cols - 1);
  const myCellR = ghClamp(Math.floor(self.y / ts), 0, rows - 1);
  const myCellIdx = myCellR * cols + myCellC;

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (ghIsFriendlyBullet(env, self, b)) continue;
    const bSpeed = Math.hypot(b.vx, b.vy);
    if (bSpeed < 1) continue;
    const dToMe = Math.hypot(b.x - self.x, b.y - self.y);
    const maxLookSec = Math.min(b.life !== undefined ? b.life : env.bulletLife, 1.8);
    const maxLookDist = bSpeed * maxLookSec;
    if (dToMe > maxLookDist + 130) continue;

    const remBounces = Math.max(0, (b.maxBounces !== undefined ? b.maxBounces : env.bounces) - (b.bounces || 0));
    const dmg = b.damage !== undefined ? b.damage : env.damage;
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
      if (seg.t0 > 1.35) break;
      seg.damage = dmg;
      dangerSegs.push(seg);
    }
  }

  // =========================================================
  // 2. 构建轻量危险热力图（供寻路绕开多人混战中心与毒圈边缘）
  // =========================================================
  const dangerArr = mem.dangerArr;
  dangerArr.fill(0);
  const enemyCount = enemies.length;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const er0 = Math.max(0, Math.floor((e.y - 190) / ts));
    const er1 = Math.min(rows - 1, Math.floor((e.y + 190) / ts));
    const ec0 = Math.max(0, Math.floor((e.x - 190) / ts));
    const ec1 = Math.min(cols - 1, Math.floor((e.x + 190) / ts));
    const threatMult = e.rapid > 0 ? 1.5 : 1.0;
    for (let r = er0; r <= er1; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = ec0; c <= ec1; c++) {
        const cx = (c + 0.5) * ts;
        const d = Math.hypot(cx - e.x, cy - e.y);
        if (d < 190) {
          dangerArr[r * cols + c] += ((190 - d) / 190) * 1.3 * threatMult;
        }
      }
    }
  }
  if (zone.active) {
    const safeEdge = Math.max(env.zoneMinRadius - 8, zone.radius - Math.max(32, env.zoneShrinkRate * 3.0));
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * ts;
        const dz = Math.hypot(cx - zone.x, cy - zone.y);
        if (dz > safeEdge) {
          dangerArr[r * cols + c] += 4.5 + (dz - safeEdge) * 0.14;
        }
      }
    }
  }

  const distFromSelf = mem.distArr;
  ghRunDijkstra(env, mem, [myCellIdx], distFromSelf, false);

  // =========================================================
  // 3. 安全区状态 & 目标选择
  // =========================================================
  const dZoneSelf = zone.active ? Math.hypot(self.x - zone.x, self.y - zone.y) : 0;
  const zoneMargin = zone.active ? (zone.radius - dZoneSelf) : 999;
  const enterThreshold = Math.max(24, env.shrinking ? env.zoneShrinkRate * 3.2 : 16);
  const zoneUrgent = zone.active && (zoneMargin < enterThreshold || (env.shrinking && zoneMargin < Math.max(55, env.zoneShrinkRate * 7.5)));
  const endgame = (zone.active && zone.radius < 260) || enemyCount <= 3;
  const finalCircle = zone.active && zone.radius < 150;
  const lowHp = self.hp <= Math.max(38, env.maxHp * 0.42);
  const missingHp = env.maxHp - self.hp;

  // 选一个主参考敌人（用于决斗切向、交战距离与防夹角）
  let refEnemy = null;
  let refDist = GH_INF;
  let refScore = GH_NEG_INF;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    const s = -d * 0.55 + (e.hp <= env.damage * 2 && (e.shield || 0) <= 0 ? 110 : 0) + (e.hp < 50 ? 35 : 0);
    if (s > refScore) {
      refScore = s;
      refEnemy = e;
      refDist = d;
    }
  }

  let chosenGoal = null;

  // 3a. 强回圈（提前触发，防止第 4 局那种圈边撞墙吃毒）
  if (zone.active && zoneMargin < enterThreshold) {
    const targetR = finalCircle ? Math.min(28, zone.radius * 0.45) : Math.max(0, zone.radius - Math.max(50, env.zoneShrinkRate * 3.8));
    let bestIdx = -1;
    let bestCost = GH_INF;
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (mem.solidArr[idx]) continue;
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

  // 3b. 道具评估（提升护盾/极速/残血血包权重，补齐装备差距）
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
          if (!(p.type === 'heal' && self.hp <= 55 && tSelf < 1.5 && dpz < zone.radius + 20)) continue;
        }
      }

      let baseVal = 0;
      if (p.type === 'heal') {
        if (missingHp < 6) continue;
        const gain = Math.min(missingHp, env.maxHp * env.healRatio);
        baseVal = gain * (self.hp < 45 ? 5.6 : (self.hp < 75 ? 3.8 : 2.1));
      } else if (p.type === 'shield') {
        if ((self.shield || 0) >= 1) continue;
        baseVal = lowHp ? 152 : 136;
      } else if (p.type === 'rapid') {
        baseVal = (enemyCount >= 2 && !lowHp) ? 162 : (lowHp ? 105 : 140);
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

      let score = baseVal - tSelf * 14.5;
      // 对手确实更近才适度降权，避免过度胆小全让给别人
      if (minEnemyTime < tSelf - 0.5 && !(p.type === 'heal' && self.hp < 40)) {
        score -= 36 + (tSelf - minEnemyTime) * 16;
      }
      const crowdPen = (p.type === 'heal' && self.hp < 45) ? 6 : 13;
      score -= crowd * crowdPen;
      if (mem.lastGoal && mem.lastGoal.kind === 'pickup' && Math.hypot(mem.lastGoal.x - p.x, mem.lastGoal.y - p.y) < 35) {
        score += 22;
      }

      if (score > 14 && (!bestPickup || score > bestPickup.score)) {
        bestPickup = { x: p.x, y: p.y, cellIdx: pIdx, kind: 'pickup', ptype: p.type, score };
      }
    }
  }

  // 3c. 战术站位评估（小圈/少人时切换步长 1 精采样！）
  let bestSpot = null;
  if (!chosenGoal) {
    let optDist = (self.rapid || 0) > 0.6 ? 185 : (lowHp ? 290 : ((refEnemy && refEnemy.hp <= env.damage * 2) ? 155 : 225));
    if (zone.active) {
      // 关键修复：绝不让理想交战距大于当前安全区直径
      optDist = Math.min(optDist, Math.max(68, zone.radius * 1.1));
    }
    const maxSafeR = zone.active ? Math.max(env.zoneMinRadius * 0.5, zone.radius - (finalCircle ? 18 : 38)) : 9999;

    const step = endgame ? 1 : 2;
    const rStart = endgame ? Math.max(1, Math.floor((zone.y - zone.radius - 60) / ts)) : 1;
    const rEnd = endgame ? Math.min(rows - 2, Math.ceil((zone.y + zone.radius + 60) / ts)) : rows - 2;
    const cStart = endgame ? Math.max(1, Math.floor((zone.x - zone.radius - 60) / ts)) : 1;
    const cEnd = endgame ? Math.min(cols - 2, Math.ceil((zone.x + zone.radius + 60) / ts)) : cols - 2;

    for (let r = rStart; r <= rEnd; r += step) {
      const cy = (r + 0.5) * ts;
      for (let c = cStart; c <= cEnd; c += step) {
        const idx = r * cols + c;
        if (mem.solidArr[idx]) continue;
        const pCost = distFromSelf[idx];
        if (pCost >= GH_INF * 0.5) continue;

        const cx = (c + 0.5) * ts;
        const dz = zone.active ? Math.hypot(cx - zone.x, cy - zone.y) : 0;
        let sc = 0;

        if (zone.active) {
          if (dz > maxSafeR) sc -= 95 + (dz - maxSafeR) * 1.9;
          else if (enemyCount <= 4 || zone.radius < 290) sc += (1 - dz / Math.max(65, zone.radius)) * 34;
          else {
            const ratio = dz / Math.max(120, zone.radius);
            if (ratio >= 0.25 && ratio <= 0.78) sc += 20;
            else if (ratio < 0.25) sc -= 10 * (enemyCount - 4) * 0.18;
          }
        }

        sc -= pCost * (finalCircle ? 1.0 : 2.1);

        const adj = mem.wallAdjArr[idx];
        if (adj === 1) sc += (finalCircle ? 2 : 12);
        else if (adj === 2) sc += (finalCircle ? -14 : 3);
        else if (adj >= 3) sc -= 52;

        let nearEnemies = 0;
        let eSumX = 0;
        let eSumY = 0;
        for (let i = 0; i < enemyCount; i++) {
          const e = enemies[i];
          const ed = Math.hypot(cx - e.x, cy - e.y);
          if (ed < 360) {
            nearEnemies++;
            eSumX += (e.x - cx) / Math.max(1, ed);
            eSumY += (e.y - cy) / Math.max(1, ed);
          }
          if (!finalCircle) {
            if (ed < 130 && !lowHp && !(e.hp <= env.damage)) sc -= (130 - ed) * 0.42;
            if (lowHp && ed < 240) sc -= (240 - ed) * 0.5;
          }
        }
        if (nearEnemies >= 2) {
          const spread = Math.hypot(eSumX, eSumY) / nearEnemies;
          sc -= (1 - spread) * 44 * (nearEnemies - 1);
          if (nearEnemies >= 3) sc -= (nearEnemies - 2) * 18;
        }

        if (refEnemy) {
          const rd = Math.hypot(cx - refEnemy.x, cy - refEnemy.y);
          sc -= Math.abs(rd - optDist) * 0.24;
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
    const pickupBias = bestPickup && bestPickup.ptype === 'heal' && lowHp ? -42 : -6;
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
  ghRunDijkstra(env, mem, [chosenGoal.cellIdx], flowArr, true);
  const myFlow = ghSampleFlow(env, flowArr, mem.solidArr, self.x, self.y);

  // =========================================================
  // 4. 火控：直射（急停收敛提前量） + 1 次反弹 + 严格控砖
  // =========================================================
  const muzzleDist = Math.max(4, selfR - env.muzzleInset);
  const shotOriginX = self.x;
  const shotOriginY = self.y;

  let bestShot = null;
  let bestShotScore = GH_NEG_INF;
  const blockedCandidates = [];

  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    const direct = ghFindDirectShot(env, self, allies, e, mem, shotOriginX, shotOriginY);
    if (direct) {
      let sc = 500 - direct.dist * 0.55;
      if (e.hp <= env.damage && (e.shield || 0) <= 0) sc += 270;
      else if (e.hp <= env.damage * 2 && (e.shield || 0) <= 0) sc += 130;
      else sc += (1 - ghClamp(e.hp / env.maxHp, 0, 1)) * 75;
      if ((e.shield || 0) > 0) sc -= 24;
      if ((e.rapid || 0) > 0) sc += 48;
      if (direct.clipped) sc -= 48;
      if (mem.lastTargetId === e.id && d > 160) sc += 28;
      // 贴脸敌最高还击优先级
      if (d < 160) sc += (160 - d) * 1.15;
      else if (d < 240) sc += (240 - d) * 0.55;
      if (direct.dist > 560 && (self.rapid || 0) <= 0) sc -= 75;

      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          angle: direct.angle,
          dist: direct.dist,
          hitR: direct.hitR,
          type: 'direct',
          targetId: e.id,
          clipped: direct.clipped,
          enemyHp: e.hp
        };
      }
    } else if (d < 640) {
      blockedCandidates.push({ e, d });
    }
  }

  // 无直射或直射为远距擦边时尝试 1 次镜像反弹
  if (env.bounces >= 1 && (!bestShot || (bestShot.dist > 430 && bestShot.clipped)) && blockedCandidates.length > 0) {
    blockedCandidates.sort((a, b) => (a.d - (a.e.hp <= env.damage * 2 ? 150 : 0)) - (b.d - (b.e.hp <= env.damage * 2 ? 150 : 0)));
    const tries = Math.min(blockedCandidates.length, 4);
    for (let i = 0; i < tries; i++) {
      const e = blockedCandidates[i].e;
      const bank = ghFindBankShot(env, self, allies, e, mem, shotOriginX, shotOriginY);
      if (bank) {
        let sc = 345 - bank.dist * 0.44 + (e.hp <= env.damage && (e.shield || 0) <= 0 ? 225 : 0) + (e.hp <= env.damage * 2 ? 95 : 0);
        if (mem.lastTargetId === e.id) sc += 24;
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            angle: bank.angle,
            dist: bank.dist,
            hitR: bank.hitR,
            type: 'bank',
            targetId: e.id,
            clipped: false,
            enemyHp: e.hp
          };
        }
      }
    }
  }

  if (!bestShot && (self.cooldown || 0) <= 0.08) {
    const needSafe = zoneUrgent || (chosenGoal && chosenGoal.kind === 'pickup' && chosenGoal.ptype === 'heal' && lowHp);
    const brickShot = ghFindBrickShot(env, self, enemies, chosenGoal, needSafe);
    if (brickShot) bestShot = brickShot;
  }

  let aimAngle = self.turretAngle || 0;
  let fire = false;
  if (bestShot) {
    aimAngle = bestShot.angle;
    mem.lastTargetId = bestShot.targetId || mem.lastTargetId;
    if ((self.cooldown || 0) <= 0.001) {
      const nextTurret = ghMoveAngleToward(self.turretAngle, aimAngle, env.turretTurnRate * env.dt);
      const err = Math.abs(ghAngleDiff(nextTurret, aimAngle));
      // 分段容差：近战果断压开火，远距收紧控命中
      const tolScale = bestShot.dist < 170 ? 0.86 : (bestShot.dist < 350 ? 0.76 : 0.68);
      const tol = ghClamp(Math.atan2(bestShot.hitR * tolScale, Math.max(40, bestShot.dist)), 0.015, 0.185);
      if (err <= tol) {
        if (bestShot.type === 'brick') {
          fire = true;
        } else {
          const gnx = self.x + Math.cos(nextTurret) * muzzleDist;
          const gny = self.y + Math.sin(nextTurret) * muzzleDist;
          const probeDist = Math.min(58, Math.max(12, bestShot.dist * 0.55));
          const wallProbe = ghTraceBullet(env, gnx, gny, Math.cos(nextTurret), Math.sin(nextTurret), env.bulletSpeed, 0, probeDist, []);
          const clearMuzzle = (bestShot.type === 'bank') || (bestShot.dist <= 75 && wallProbe.hit !== 'steel') || (wallProbe.hit !== 'steel' && wallProbe.hit !== 'brick');
          if (clearMuzzle) {
            if (!(bestShot.type === 'direct' && bestShot.dist > 680 && (self.rapid || 0) <= 0 && bestShot.enemyHp > env.damage * 2)) {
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
  // 5. 近距威胁与切向环绕方向（破提前量预判）
  // =========================================================
  const readyThreats = [];
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    if (d > 480) continue;
    if ((e.cooldown || 0) <= 0.45) readyThreats.push({ e, d });
  }
  readyThreats.sort((a, b) => a.d - b.d);
  const topThreats = readyThreats.slice(0, 3);
  const useCoverMode = (self.cooldown || 0) > 0.24 && topThreats.length > 0 && !finalCircle;

  const peekMode = (self.cooldown || 0) <= 0.22 && !bestShot && enemyCount > 0 && !lowHp;
  let peekEnemy = null;
  if (peekMode) {
    let pd = 360;
    for (let i = 0; i < enemyCount; i++) {
      const d = Math.hypot(enemies[i].x - self.x, enemies[i].y - self.y);
      if (d < pd) { pd = d; peekEnemy = enemies[i]; }
    }
  }

  // 更新切向环绕方向：定时切换，或在主敌开火前夕变向骗炮
  const primaryDuelEnemy = (topThreats.length > 0 ? topThreats[0].e : refEnemy);
  const primaryDuelDist = primaryDuelEnemy ? Math.hypot(primaryDuelEnemy.x - self.x, primaryDuelEnemy.y - self.y) : GH_INF;
  if (primaryDuelEnemy && primaryDuelDist < 320) {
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

  // 切向单位向量（基于主敌方向，偏向圈内一侧加分）
  let strafeTx = 0;
  let strafeTy = 0;
  if (primaryDuelEnemy && primaryDuelDist < 290 && primaryDuelDist > 1) {
    const ex = (primaryDuelEnemy.x - self.x) / primaryDuelDist;
    const ey = (primaryDuelEnemy.y - self.y) / primaryDuelDist;
    strafeTx = -ey * (mem.strafeDir || 1);
    strafeTy = ex * (mem.strafeDir || 1);
    // 若环绕方向明显把我们往毒圈外推且距圈边较近，翻转方向
    if (zone.active && zoneMargin < 48) {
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
  // 6. 卡顿检测（移除弹幕屏蔽！专治贴墙卡死吃毒）
  // =========================================================
  const posHist = mem.posHist;
  const moveHist = mem.moveHist;
  posHist.push({ x: self.x, y: self.y });
  moveHist.push(Math.abs(mem.lastMove || 0));
  if (posHist.length > 28) posHist.shift();
  if (moveHist.length > 28) moveHist.shift();

  const wInfo = ghWallInfo(env, self.x, self.y);
  if (mem.stuckTimer > 0) {
    mem.stuckTimer--;
  } else if (posHist.length >= 26) {
    let avgCmd = 0;
    for (let i = 0; i < moveHist.length; i++) avgCmd += moveHist[i];
    avgCmd /= moveHist.length;
    const netDisp = Math.hypot(self.x - posHist[0].x, self.y - posHist[0].y);
    if (avgCmd > 0.45 && netDisp < 11.5 && wInfo.dist < selfR + 6) {
      mem.stuckTimer = 20;
      // 优先选择朝向墙法向（同时兼顾安全区方向）的脱困方向
      let escX = wInfo.nx;
      let escY = wInfo.ny;
      if (zone.active && zoneMargin < 50) {
        const zLen = Math.max(1, dZoneSelf);
        escX += ((zone.x - self.x) / zLen) * 1.1;
        escY += ((zone.y - self.y) / zLen) * 1.1;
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
  const hardR = selfR + env.bulletR + 2.0;
  const hardR2 = hardR * hardR;
  const softR = hardR + 9.5;
  const softR2 = softR * softR;

  let snapPickup = null;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (p.type === 'heal' && missingHp < 6) continue;
    if (p.type === 'shield' && hasShield) continue;
    const d = Math.hypot(p.x - self.x, p.y - self.y);
    if (d < 135) {
      if (!snapPickup || d < snapPickup.d) snapPickup = { x: p.x, y: p.y, d, r: selfR + env.pickupR };
    }
  }

  let bestActScore = GH_NEG_INF;
  const nSegs = dangerSegs.length;
  const duelActive = primaryDuelEnemy && primaryDuelDist < 280;
  const lastMove = mem.lastMove || 0;
  const lastTurn = mem.lastTurn || 0;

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

      // 近敌车体圆分离排斥（避免贴脸卡死降速）
      for (let ei = 0; ei < enemyCount; ei++) {
        const e = enemies[ei];
        const minSep = selfR + (e.radius || env.tankR) + 2;
        const edx = sx - e.x;
        const edy = sy - e.y;
        const ed2 = edx * edx + edy * edy;
        if (ed2 < minSep * minSep && ed2 > 1e-4) {
          const ed = Math.sqrt(ed2);
          const push = (minSep - ed) * 0.5;
          sx += (edx / ed) * push;
          sy += (edy / ed) * push;
          score -= push * 4.0;
        }
      }

      const tvx = (sx - pPrevX) / dtS;
      const tvy = (sy - pPrevY) / dtS;

      // 连续碰撞检测：躲避来袭炮弹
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
          const timeW = 1.65 - lo * 0.58;
          const lethalW = (!hasShield && self.hp <= b.damage * hitCount) ? 4.0 : 1.0;
          const shieldScale = (hasShield && hitCount === 1) ? 0.58 : 1.0;
          score -= (400 + b.damage * 14) * timeW * lethalW * shieldScale;
        } else if (d2 <= softR2) {
          const d = Math.sqrt(d2);
          const prox = (softR - d) / (softR - hardR);
          score -= prox * prox * 58 * (1.3 - lo * 0.4);
        }
      }

      // 安全区高权重罚分（绝不能被子弹逼出圈吃毒撞墙）
      if (zone.active) {
        const curZR = Math.max(env.zoneMinRadius, zone.radius - (env.shrinking ? env.zoneShrinkRate * curT : 0));
        const dz = Math.hypot(sx - zone.x, sy - zone.y);
        if (dz > curZR) {
          outZoneTime += dtS;
          score -= (dz - curZR) * 14.0 + 420 * dtS;
        } else if (dz > curZR - (finalCircle ? 18 : 34)) {
          score -= (dz - (curZR - (finalCircle ? 18 : 34))) * 2.1;
        }
      }

      if (snapPickup && !pickedSnap) {
        if (ghDistSq(sx, sy, snapPickup.x, snapPickup.y) <= snapPickup.r * snapPickup.r) {
          pickedSnap = true;
          score += 125;
        }
      }

      prevT = curT;
    }

    // 脱困加分：处于 stuckTimer 时强力偏向远离墙面方向，同时仍保留基础躲弹能力
    if (mem.stuckTimer > 0) {
      if (mv === mem.stuckDir) score += 210;
      if (tn === mem.stuckTurn) score += 95;
    }

    // 终点流场推进
    const endFlow = ghSampleFlow(env, flowArr, mem.solidArr, sx, sy);
    if (myFlow < GH_INF * 0.5 && endFlow < GH_INF * 0.5) {
      const flowWeight = (zoneMargin < 18 ? 62 : (chosenGoal.kind === 'pickup' ? 42 : 30));
      score += (myFlow - endFlow) * flowWeight;
    } else {
      score += (Math.hypot(self.x - chosenGoal.x, self.y - chosenGoal.y) - Math.hypot(sx - chosenGoal.x, sy - chosenGoal.y)) * 0.9;
    }

    // 如果已经在圈外或极其靠近圈边，额外重奖往圈心移动、重罚外逃
    if (zone.active && zoneMargin < 8) {
      const endDz = Math.hypot(sx - zone.x, sy - zone.y);
      score += (dZoneSelf - endDz) * 8.5;
    }

    // 防止撞墙蹭角
    score -= wallHits * 68;
    const clearEnd = ghWallInfo(env, sx, sy).dist;
    if (clearEnd < selfR + 4) score -= (selfR + 4 - clearEnd) * 3.5;

    // 近身决斗：全速切向环绕破提前量 + 禁止半速原地罚站
    if (duelActive) {
      const dispX = sx - self.x;
      const dispY = sy - self.y;
      const strafeProj = dispX * strafeTx + dispY * strafeTy;
      score += strafeProj * (finalCircle ? 1.15 : 0.78);

      const endDistE = Math.hypot(sx - primaryDuelEnemy.x, sy - primaryDuelEnemy.y);
      const canFinish = primaryDuelEnemy.hp <= env.damage && (primaryDuelEnemy.shield || 0) <= 0;
      if (canFinish && primaryDuelDist < 200) {
        score += (primaryDuelDist - endDistE) * 0.35;
      } else if (!finalCircle && endDistE < 110) {
        score -= (110 - endDistE) * 0.85;
      }

      // 关键修复：近战绝不当慢速活靶子
      if (Math.abs(mv) < 0.1) score -= 58;
      else if (Math.abs(mv) < 0.8) score -= 34;
    } else {
      if (Math.abs(mv) < 0.1) score -= 18;
      else if (Math.abs(mv) < 0.8) score -= 10;
    }

    // 敌方即将开火时：垂直闪避枪线 + 装填期躲掩体
    if (topThreats.length > 0) {
      for (let k = 0; k < topThreats.length; k++) {
        const te = topThreats[k].e;
        const distE = Math.hypot(sx - te.x, sy - te.y);
        if (distE < 88 && !(te.hp <= env.damage) && !finalCircle) {
          score -= (88 - distE) * 0.85;
        }
        const aimToMe = Math.atan2(self.y - te.y, self.x - te.x);
        const diffAim = Math.abs(ghAngleDiff(te.turretAngle !== undefined ? te.turretAngle : aimToMe, aimToMe));
        if (diffAim < 0.28 && distE < 360) {
          const perpDist2 = ghPointSegDistSq(sx, sy, te.x, te.y, te.x + Math.cos(aimToMe) * 450, te.y + Math.sin(aimToMe) * 450);
          if (perpDist2 < 23 * 23) score -= 28;
          else score += Math.min(22, Math.sqrt(perpDist2) * 0.38);
        }
        if (useCoverMode && k === 0 && !ghHasLOS(env, sx, sy, te.x, te.y, false)) {
          score += 22;
        }
      }
    }

    if (peekEnemy && ghHasLOS(env, sx, sy, peekEnemy.x, peekEnemy.y, false)) {
      score += 18;
    }

    // 动作惯性 & 抑制前后反转抽搐
    if (mv === lastMove) score += 6.0;
    else if (mv * lastMove < -0.5) score -= 8.5;
    if (tn === lastTurn) score += 2.8;
    if (mv > 0) score += 1.4;
    if (outZoneTime > 0 && zoneMargin < 0) score -= 90;

    if (score > bestActScore) {
      bestActScore = score;
      bestAction.move = mv;
      bestAction.turn = tn;
    }
  }

  mem.lastMove = bestAction.move;
  mem.lastTurn = bestAction.turn;

  // =========================================================
  // 8. 车载无线电 say（简短克制，<=24字）
  // =========================================================
  let say;
  if (mem.sayCooldown > 0) mem.sayCooldown--;
  const curKills = self.kills || 0;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;
  if (tick === 0) {
    say = '这轮道具不让了，圈里算账';
    mem.sayCooldown = 240;
  } else if (curKills > (mem.lastKills || 0)) {
    const lines = ['收下人头，反弹算我的', '急停慢了半拍，下一位', '多谢关照，笑纳一分'];
    say = lines[curKills % lines.length];
    mem.sayCooldown = 210;
  } else if (mem.sayCooldown <= 0) {
    if (curRapid > 0 && (mem.lastRapid || 0) <= 0) {
      say = '极速到手，火力全开';
      mem.sayCooldown = 260;
    } else if (curShield > 0 && (mem.lastShield || 0) <= 0) {
      say = '护盾贴上，稳一点打';
      mem.sayCooldown = 260;
    } else if (enemyCount === 1 && tick > 300) {
      say = '决赛圈不罚站，来战';
      mem.sayCooldown = 360;
    } else if (lowHp && zoneUrgent) {
      say = '先回圈保血，不贴墙';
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
