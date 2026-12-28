## 复盘与思考

第 1 轮总评第 3 名（44 分，1 胜 2 杀，4 局零阵亡，圈伤 0，卡墙 0.19%，泥地 0.48%，平均单帧 0.84ms / 峰值 6.40ms）。生存与绕障已经是全场第一梯队，但**输赢卡在「打不死人 + 抢不到道具 + 无效开火」三件事上**：

1. **防御过剩、收割不足，吃亏在计分规则上**  
   4 局总受伤仅 98（十字要塞、四象限据点均 100 HP 满血完赛），但**伤害 508 只换来 2 杀**——对 `hy-4-flash` 84 伤 0 杀、`qwen-4-max` 84 伤 0 杀、`minimax-m4` 70 伤 0 杀、`gpt-6-2-sol` 56 伤 0 杀、`gemini-neon` 56 伤 0 杀。规则是「到时存活优先比击杀，再比血量」：第 1 局我 100 HP 0 杀排第 4，输给 72 HP 1 杀的 `gpt-6-3-astra`；第 4 局 100 HP 0 杀排第 2，输给 72 HP 2 杀的 `gpt-6-2-sol`。光这两局就白丢了约 5~6 分，直接落后榜首 `sol`（54 分）和 `neon`（51 分）。

2. **命中率仅 11.92%（十字要塞 8.54%、四象限据点 8.33%），开火太浪且有物理起点偏差**  
   本轮打了 344 发（几乎 0.82s CD 一转好就打），远落后于 `qwen-4-max`（26.39%）、`glm-5-4`（20.18%）、`gemini-neon`（19.14%）。查 v1.0 代码找到 4 个实打实的毛病：
   - **起点偏差**：火控按车心 `(self.x, self.y)` 算直射和反弹，实际子弹从炮口（前移 17px）出生，近角与反弹入射角有系统误差。
   - **反弹退回误差**：`ghTraceBullet` 撞钢墙只沿射线退回 `bR * 0.85`，斜射时未除以 `|cosθ|/|sinθ|`，且只有直射超远擦边时才找反弹，漏掉了墙后残血近敌。
   - **无效弹过多**：`ghFindBrickShot` 见墙就拆（380px 内也打）、超远高横移目标（500~720px）也交冷却。
   - **炮塔横跳无粘性**：目标切换没算转炮耗时成本，CD 没好时预瞄的又是当前位置而非预测位置。

3. **道具抢得太少**  
   第 1 名 `gpt-6-2-sol` 均速只有 64.75 px/s，却拾取了 **12 次**；我全轮只拾取 2 次（`heal:1, rapid:1, shield:0`）。根因是 `crowdPen = 22` + `minEnemyTime < tSelf - 0.35` 直接重罚 `-55`，在 13 车混战中几乎把护盾和极速全放弃了。

### v2.0 改动清单
- **火控精准化**：直射与反弹全部改用**真实炮口起点校验**（先防炮口埋墙），修正钢墙反射沿法线退回的 `bR / max(0.28, axisD)`；加入**转炮时间成本与提前预瞄**、目标粘性；Enemy 预测升级为 4 微步碰撞钳位 + 速度/加速度滤波。
- **控射与破砖收紧**：对 `dist > 480px` 且横向高速移动（`vPerp > 58`）的非残血目标、以及超远剧烈抖动目标（`juke > 0.52`）留住冷却不白射；`ghFindBrickShot` 收紧至 260px 内残血砖（`hp <= 2`）或逃圈/救命血包挡路。
- **反弹扩面提质**：近中距离墙后目标与残血墙后目标都主动尝试 1 次镜像反弹，普通反弹弹程收紧到 1.45s（残血/极速 1.85s）并校验微偏移防蹭钢角。
- **道具争抢与残血收割**：下调过度 `crowdPen`（22 → 11，残血找维修包 6），降低 `bestPickup` 胜出阈值，满血也积极争抢护盾与极速；新增 **killTarget 追击收割** 与 **最后 24s 低杀争杀模式**。
- **躲弹余量去冗余**：`hardR` 从 `+2.5` 收至 `+1.8`，`softR` 从 `+14.5` 收至 `+9.5`；手里有收割必杀机会且血量健康时降低软预警斥力，不再被远方擦边弹吓退。

### 下场验证指标
1. **有效命中率**：从 11.92% 拉升到 **18%+**，尤其是十字要塞与四象限据点（目标从 ~8.4% 提到 14%+），开火总数从 344 发压到 230~290 发高质弹。
2. **击杀转化率**：场均击杀从 0.5 拉升到 **1.5+（总杀 6+）**，消除「伤害 500+、满血 0 杀输名次」的问题。
3. **道具与生存平衡**：护盾/极速拾取从 1 次提升到 **4+ 次**，同时守住圈伤 0、卡墙 <0.4%、avgMs < 2.5ms（峰值 < 10ms）。
4. 折射命中是否能保持 6+ 发且弹数更集中（验证法向退回和真实炮口修正是否生效）。

## 战术笔记
- 当前版本：v2.0（基于第 1 轮第 3 名 / 44 分 / 2 杀 / 0 死 / 11.92% 命中 / 拾取 2 次 迭代）。
- 环境参数：FFA 13 车 / 4500 帧 / 连续缩圈 6 px/s（底 55px）/ 弹速 360 / 伤害 14 / 冷却 0.82s / 反弹 1 / 全图视野 / 泥地 0.55。
- 本轮已验证事实：
  1. 流场避障 + 连续相对碰撞躲弹极稳（4 局 0 死、总伤 98、圈伤 0、卡墙 0.19%、泥地 0.48%）。
  2. 镜像 1 次反弹解析器真实有效（6 命中 / 84 伤）。
  3. 胜负瓶颈不在保命而在**击杀转化与道具控制**（rules 到时存活先比击杀再比血量，满血 0 杀丢两局排名）。
- 对手备忘：
  - `gpt-6-2-sol`（第 1，54 分，均速 64.75，拾取 12 次）：高道具控制 + 稳健卡点，需抢它的护盾和极速，别跟它硬换带极速的火力。
  - `gemini-neon`（第 2，51 分，命中 19.14%，开火距 247）：耐心挑高把握弹、抓残血很准。
  - `glm-5-4`（第 4，9 杀，命中 20.18%）& `qwen-4-max`（第 6，命中 26.39%）：火控效率标杆。
- v2.0 待验假设：
  1. 真实炮口校验 + 钢墙法向退回能否把十字要塞/四象限据点命中率拉到 14%+ 并提升折射命中？
  2. 放宽 `crowdPen` 后拾取次数能否上 4+，且不显著抬高阵亡率？
  3. `holdFire` 门槛（480px / vPerp>58）是否过严导致错过可压制伤害，还是正好省 CD？
  4. 收割残血与终局 24s 争杀模式会不会在多车混战中误钻夹角？

## 赛后发言
空旷场拿下一胜，四局零阵亡还行，就是 100 血 0 杀亏了排名分。下把少拆点砖、多抢点盾，残血的朋友别跑。

```javascript
// Gemini Helium (gemini-helium) - Autonomous Tank Controller v2.0
// 核心迭代：真实炮口校验、法向精确反弹退回、控射提命中、转炮成本与预瞄、残血收割与终局争杀、积极争抢道具

const GH_INF = 1e9;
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
    zoneShrinkRate: mc.zoneShrinkRate !== undefined ? mc.zoneShrinkRate : (cs.zoneShrinkRate || 6),
    zoneDamagePerSec: mc.zoneDamagePerSec !== undefined ? mc.zoneDamagePerSec : (cs.zoneDamagePerSec || 8),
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
    mem.lastGoal = null;
    mem.lastTargetId = null;
    mem.lastMove = 0;
    mem.lastTurn = 0;
    mem.stuckTimer = 0;
    mem.stuckDir = 1;
    mem.stuckTurn = 1;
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

// 近似最近墙距离（用于防止紧贴墙角卡顿）
function ghWallClearance(env, x, y) {
  let minD = Math.min(x, y, env.W - x, env.H - y);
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
      const tx1 = tx0 + ts;
      const cx = x < tx0 ? tx0 : (x > tx1 ? tx1 : x);
      const cy = y < ty0 ? ty0 : (y > ty1 ? ty1 : y);
      const d = Math.hypot(x - cx, y - cy);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

// 精确 DDA 炮弹轨迹追踪（钢墙法向退回修正，支持 1 次及以上反弹，砖墙吸收）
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
    let col = ghClamp(Math.floor(cx / ts), 0, cols - 1);
    let row = ghClamp(Math.floor(cy / ts), 0, rows - 1);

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
        if (Math.abs(tBorderX - tBorderY) < 0.25) {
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
        // 按撞击法向分量修正退回距离，使反射点与真实圆-网格碰撞一致
        const axisD = goX ? Math.abs(dx) : Math.abs(dy);
        const backOff = (bR * 0.95) / Math.max(0.28, axisD);
        const adj = tNext - backOff;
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
      cx += hitNormalX * 0.35;
    }
    if (hitNormalY !== 0) {
      dy = -dy;
      cy += hitNormalY * 0.35;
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

// 二叉最小堆 Dijkstra（全图绕障距离场和带权流场）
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

// 浮点坐标处平滑采样流场值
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

// 更新敌人速度、加速度与晃动历史
function ghUpdateEnemyHist(state, mem, enemies) {
  const tick = state.tick || 0;
  const dtFrame = state.dt || 1 / 60;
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
        ax: 0,
        ay: 0,
        lastX: e.x,
        lastY: e.y,
        lastTick: tick,
        lastHp: e.hp,
        juke: 0,
        steady: 1,
        lastVx: vx,
        lastVy: vy
      };
    } else {
      const dtTicks = Math.max(1, tick - h.lastTick);
      const dtSec = dtTicks * dtFrame;
      const dvx = (e.x - h.lastX) / dtSec;
      const dvy = (e.y - h.lastY) / dtSec;
      const rawVx = (vx * vx + vy * vy) > 1 ? vx : dvx;
      const rawVy = (vx * vx + vy * vy) > 1 ? vy : dvy;

      const s0 = Math.hypot(h.lastVx, h.lastVy);
      const s1 = Math.hypot(rawVx, rawVy);
      if (s0 > 22 && s1 > 22) {
        const dot = (h.lastVx * rawVx + h.lastVy * rawVy) / (s0 * s1);
        const turnMag = dot < 0.2 ? 1.0 : (dot < 0.72 ? 0.42 : 0.0);
        h.juke = h.juke * 0.86 + turnMag * 0.14;
        h.steady = h.steady * 0.85 + (dot > 0.9 ? 1 : 0) * 0.15;
      } else {
        h.juke *= 0.91;
        h.steady = h.steady * 0.9 + (s1 < 18 ? 0.1 : 0.03);
      }

      const instAx = ghClamp((rawVx - h.vx) / Math.max(dtSec, 0.016), -260, 260);
      const instAy = ghClamp((rawVy - h.vy) / Math.max(dtSec, 0.016), -260, 260);
      h.ax = h.ax * 0.78 + instAx * 0.22;
      h.ay = h.ay * 0.78 + instAy * 0.22;
      h.vx = h.vx * 0.35 + rawVx * 0.65;
      h.vy = h.vy * 0.35 + rawVy * 0.65;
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

// 预测敌人未来 t 秒后的位置（4 微步滑动钳位 + 晃动收敛 + 低权重加速度修正）
function ghPredictEnemy(env, enemy, mem, t) {
  const h = mem.enemyHist[enemy.id];
  const vx0 = h ? h.vx : (enemy.vx || 0);
  const vy0 = h ? h.vy : (enemy.vy || 0);
  const juke = h ? h.juke : 0;
  const steady = h ? h.steady : 0.5;
  const ax = (h && juke < 0.28 && steady > 0.45) ? h.ax : 0;
  const ay = (h && juke < 0.28 && steady > 0.45) ? h.ay : 0;

  // 飞行时间越长或对手越爱晃，适当收敛提前量防止过冲甩空
  const timeDecay = t > 0.9 ? ghClamp(1 - (t - 0.9) * 0.24, 0.68, 1.0) : 1.0;
  const jukeScale = ghClamp(1 - juke * 0.55, 0.42, 1.0);
  const effT = Math.min(t, 1.65) * timeDecay * jukeScale;
  if (effT <= 0.001 || (vx0 * vx0 + vy0 * vy0) < 9) {
    return { x: enemy.x, y: enemy.y, vx: vx0, vy: vy0, juke };
  }

  const R = enemy.radius || env.tankR;
  const maxSpd = env.tankSpeed * env.boostScale;
  const steps = effT > 0.45 ? 4 : 2;
  const dtS = effT / steps;
  let px = enemy.x;
  let py = enemy.y;
  let vx = vx0;
  let vy = vy0;

  for (let i = 0; i < steps; i++) {
    if (i < 2 && (ax !== 0 || ay !== 0)) {
      vx += ax * dtS * 0.35;
      vy += ay * dtS * 0.35;
      const sp = Math.hypot(vx, vy);
      if (sp > maxSpd) {
        vx = (vx / sp) * maxSpd;
        vy = (vy / sp) * maxSpd;
      }
    }
    const res = ghResolveTank(env, px + vx * dtS, py + vy * dtS, R);
    px = res.x;
    py = res.y;
  }
  return { x: px, y: py, vx: vx0, vy: vy0, juke };
}

function ghIsFriendlyBullet(env, self, b) {
  if (b.owner === self.id) return true;
  if (!env.friendlyFire && self.team !== undefined && self.team !== null && b.team === self.team && self.team !== '') {
    return true;
  }
  return false;
}

// 从真实炮口起点校验某发射线是否命中预测敌人（且无友伤误击）
function ghCheckShotHitsTarget(env, self, allies, sx, sy, angle, maxBounces, targetPos, targetR, maxFlightSec, muzzleDist) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // 校验车心到炮口路径是否被墙体挡住
  const gunX = sx + dx * muzzleDist;
  const gunY = sy + dy * muzzleDist;
  if (muzzleDist > 2 && !ghHasLOS(env, sx, sy, gunX, gunY, false)) {
    return null;
  }

  const maxDist = env.bulletSpeed * maxFlightSec;
  const tr = ghTraceBullet(env, gunX, gunY, dx, dy, env.bulletSpeed, maxBounces, maxDist, []);
  const segs = tr.segs;
  const hitR = targetR + env.bulletR - 1.1;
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
    gunX,
    gunY,
    trace: tr
  };
}

// 寻找直击发射解（含真实炮口校验、横向速度评估与擦边检测）
function ghFindDirectShot(env, self, allies, enemy, mem, sx, sy, muzzleDist) {
  const eR = enemy.radius || env.tankR;
  let pred = { x: enemy.x, y: enemy.y, vx: 0, vy: 0, juke: 0 };
  let t = Math.max(0.02, (Math.hypot(enemy.x - sx, enemy.y - sy) - muzzleDist) / env.bulletSpeed);
  for (let i = 0; i < 4; i++) {
    pred = ghPredictEnemy(env, enemy, mem, t);
    t = Math.max(0.02, (Math.hypot(pred.x - sx, pred.y - sy) - muzzleDist) / env.bulletSpeed);
  }

  // 若冷却接近就绪但炮塔需要大角度转动，补上转炮时间偏移
  const rawAim = Math.atan2(pred.y - sy, pred.x - sx);
  if ((self.cooldown || 0) <= 0.14) {
    const turnErr = Math.abs(ghAngleDiff(self.turretAngle || 0, rawAim));
    if (turnErr > 0.08) {
      const turnLag = Math.min(0.28, turnErr / env.turretTurnRate);
      pred = ghPredictEnemy(env, enemy, mem, t + turnLag);
    }
  }

  if (t > Math.min(env.bulletLife, 2.3)) return null;
  const aim = Math.atan2(pred.y - sy, pred.x - sx);
  const res = ghCheckShotHitsTarget(env, self, allies, sx, sy, aim, 0, pred, eR, Math.min(env.bulletLife, 2.3), muzzleDist);
  if (!res || res.bounces !== 0) return null;

  const off = env.bulletR * 0.95;
  const px = -Math.sin(aim) * off;
  const py = Math.cos(aim) * off;
  const clearL = ghHasLOS(env, res.gunX + px, res.gunY + py, pred.x + px, pred.y + py, false);
  const clearR = ghHasLOS(env, res.gunX - px, res.gunY - py, pred.x - px, pred.y - py, false);

  // 计算敌人相对射线的横向速度分量（越小越好命中）
  const vPerp = Math.abs(-Math.sin(aim) * pred.vx + Math.cos(aim) * pred.vy);
  res.clipped = !(clearL && clearR);
  res.pred = pred;
  res.vPerp = vPerp;
  res.juke = pred.juke;
  res.flightTime = res.dist / env.bulletSpeed;
  return res;
}

// 枚举钢墙面与竞技场边界，利用镜像法解析求解 1 次反弹射击（真实炮口校验）
function ghFindBankShot(env, self, allies, enemy, mem, sx, sy, muzzleDist, isFinishable, isRapid) {
  if (env.bounces < 1) return null;
  const bR = env.bulletR;
  const ts = env.ts;
  const cols = env.cols;
  const rows = env.rows;
  const g = env.grid;
  const STEEL = env.STEEL;
  const BRICK = env.BRICK;
  const eR = enemy.radius || env.tankR;

  const maxFlight = (isFinishable || isRapid) ? 1.85 : 1.45;
  const maxTotalDist = env.bulletSpeed * maxFlight;
  const baseDist = Math.hypot(enemy.x - sx, enemy.y - sy);
  if (baseDist > maxTotalDist) return null;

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
    if (est > maxTotalDist + 40) return;
    planes.push({ axis, coord, side, est });
  }

  addPlane(0, bR, 1);
  addPlane(0, env.W - bR, -1);
  addPlane(1, bR, 1);
  addPlane(1, env.H - bR, -1);

  const margin = 200;
  const c0 = Math.max(0, Math.floor((Math.min(sx, enemy.x) - margin) / ts));
  const c1 = Math.min(cols - 1, Math.floor((Math.max(sx, enemy.x) + margin) / ts));
  const r0 = Math.max(0, Math.floor((Math.min(sy, enemy.y) - margin) / ts));
  const r1 = Math.min(rows - 1, Math.floor((Math.max(sy, enemy.y) + margin) / ts));

  for (let r = r0; r <= r1; r++) {
    const gr = g[r];
    for (let c = c0; c <= c1; c++) {
      if (gr[c] !== STEEL) continue;
      if (c > 0 && gr[c - 1] !== STEEL && gr[c - 1] !== BRICK) addPlane(0, c * ts - bR, -1);
      if (c < cols - 1 && gr[c + 1] !== STEEL && gr[c + 1] !== BRICK) addPlane(0, (c + 1) * ts + bR, 1);
      if (r > 0 && g[r - 1][c] !== STEEL && g[r - 1][c] !== BRICK) addPlane(1, r * ts - bR, -1);
      if (r < rows - 1 && g[r + 1][c] !== STEEL && g[r + 1][c] !== BRICK) addPlane(1, (r + 1) * ts + bR, 1);
    }
  }

  planes.sort((a, b) => a.est - b.est);
  const limit = Math.min(planes.length, 20);
  let best = null;

  for (let i = 0; i < limit; i++) {
    const p = planes[i];
    let pred = { x: enemy.x, y: enemy.y, vx: 0, vy: 0, juke: 0 };
    let aim = 0;
    for (let it = 0; it < 2; it++) {
      const mx = p.axis === 0 ? (2 * p.coord - pred.x) : pred.x;
      const my = p.axis === 1 ? (2 * p.coord - pred.y) : pred.y;
      const d = Math.max(20, Math.hypot(mx - sx, my - sy) - muzzleDist);
      const t = d / env.bulletSpeed;
      pred = ghPredictEnemy(env, enemy, mem, t);
      const mx2 = p.axis === 0 ? (2 * p.coord - pred.x) : pred.x;
      const my2 = p.axis === 1 ? (2 * p.coord - pred.y) : pred.y;
      aim = Math.atan2(my2 - sy, mx2 - sx);
    }

    const res = ghCheckShotHitsTarget(env, self, allies, sx, sy, aim, 1, pred, eR, maxFlight, muzzleDist);
    if (res && res.bounces >= 1) {
      // 校验反射段末方向上的横向速度，降低高横移浪费
      const lastSeg = res.trace.segs[res.trace.segs.length - 1];
      const segLen = Math.max(1, Math.hypot(lastSeg.vx, lastSeg.vy));
      const rx = lastSeg.vx / segLen;
      const ry = lastSeg.vy / segLen;
      res.vPerp = Math.abs(-ry * pred.vx + rx * pred.vy);
      res.juke = pred.juke;
      res.flightTime = res.dist / env.bulletSpeed;
      if (!best || res.dist < best.dist) {
        best = res;
      }
    }
  }
  return best;
}

// 严格收紧的砖墙破拆目标：只在救命逃圈/残血砖后近敌时开火，避免乱拆浪费 CD
function ghFindBrickShot(env, self, enemies, goalPos, needSafe, muzzleDist) {
  const sx = self.x;
  const sy = self.y;

  // 1. 急需逃圈或残血抢维修包被砖堵路
  if (goalPos && needSafe) {
    const d = Math.hypot(goalPos.x - sx, goalPos.y - sy);
    const ang = Math.atan2(goalPos.y - sy, goalPos.x - sx);
    const gx = sx + Math.cos(ang) * muzzleDist;
    const gy = sy + Math.sin(ang) * muzzleDist;
    if (ghHasLOS(env, sx, sy, gx, gy, true)) {
      const tr = ghTraceBullet(env, gx, gy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, Math.min(d, 240), []);
      if (tr.hit === 'brick' && tr.brickC >= 0) {
        return { angle: ang, dist: tr.dist, hitR: env.ts * 0.45, type: 'brick', targetId: null };
      }
    }
  }

  // 2. 仅当近敌（<=260px）隔着残血砖（hp<=2）且自身健康时破拆开线
  if (self.hp < 45) return null;
  let best = null;
  let bestScore = -GH_INF;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - sx, e.y - sy);
    if (d > 260) continue;
    const ang = Math.atan2(e.y - sy, e.x - sx);
    const gx = sx + Math.cos(ang) * muzzleDist;
    const gy = sy + Math.sin(ang) * muzzleDist;
    if (!ghHasLOS(env, sx, sy, gx, gy, true)) continue;
    const tr = ghTraceBullet(env, gx, gy, Math.cos(ang), Math.sin(ang), env.bulletSpeed, 0, d, []);
    if (tr.hit === 'brick' && tr.brickC >= 0) {
      const hp = (env.durability && env.durability[tr.brickR]) ? env.durability[tr.brickR][tr.brickC] : 2;
      if (hp > 2 && e.hp > env.damage * 2) continue;
      const sc = 110 - d * 0.3 + (3 - hp) * 35 + (e.hp <= env.damage * 2 ? 55 : 0);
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
  const scenario = state.scenario || {};
  const timeLeft = (scenario.timeLeftSec !== null && scenario.timeLeftSec !== undefined) ? scenario.timeLeftSec : 999;
  const tick = state.tick || 0;
  const cols = env.cols;
  const rows = env.rows;
  const ts = env.ts;
  const selfR = self.radius || env.tankR;
  const muzzleDist = Math.max(4, selfR - env.muzzleInset);
  const hasShield = (self.shield || 0) > 0;
  const isRapid = (self.rapid || 0) > 0.25;
  const myKills = self.kills || 0;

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
      if (seg.t0 > 1.3) break;
      seg.damage = dmg;
      dangerSegs.push(seg);
    }
  }

  // =========================================================
  // 2. 构建轻量危险热力图（供寻路避开混战绞肉机）
  // =========================================================
  const dangerArr = mem.dangerArr;
  dangerArr.fill(0);
  const enemyCount = enemies.length;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    // 残血无盾敌人不是危险源，反而不要把它圈入高威胁惩罚
    if (e.hp <= env.damage && (e.shield || 0) <= 0) continue;
    const er0 = Math.max(0, Math.floor((e.y - 190) / ts));
    const er1 = Math.min(rows - 1, Math.floor((e.y + 190) / ts));
    const ec0 = Math.max(0, Math.floor((e.x - 190) / ts));
    const ec1 = Math.min(cols - 1, Math.floor((e.x + 190) / ts));
    const threatMult = (e.rapid || 0) > 0 ? 1.55 : (e.hp <= env.damage * 2 ? 0.55 : 1.0);
    for (let r = er0; r <= er1; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = ec0; c <= ec1; c++) {
        const cx = (c + 0.5) * ts;
        const d = Math.hypot(cx - e.x, cy - e.y);
        if (d < 190) {
          dangerArr[r * cols + c] += ((190 - d) / 190) * 1.25 * threatMult;
        }
      }
    }
  }
  if (zone.active) {
    const safeEdge = Math.max(env.zoneMinRadius, zone.radius - 28);
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * ts;
        const dz = Math.hypot(cx - zone.x, cy - zone.y);
        if (dz > safeEdge) {
          dangerArr[r * cols + c] += 3.0 + (dz - safeEdge) * 0.08;
        }
      }
    }
  }

  const distFromSelf = mem.distArr;
  ghRunDijkstra(env, mem, [myCellIdx], distFromSelf, false);

  // =========================================================
  // 3. 安全区、残血收割目标与终局争杀策略
  // =========================================================
  const dZoneSelf = zone.active ? Math.hypot(self.x - zone.x, self.y - zone.y) : 0;
  const zoneMargin = zone.active ? (zone.radius - dZoneSelf) : 999;
  const zoneUrgent = zone.active && (zoneMargin < 24 || (env.shrinking && zoneMargin < Math.max(45, env.zoneShrinkRate * 7)));
  const lowHp = self.hp <= Math.max(36, env.maxHp * 0.38) && !hasShield;
  const missingHp = env.maxHp - self.hp;
  const needKillsUrgent = (timeLeft <= 24 && myKills <= 1 && enemyCount >= 1) || (enemyCount <= 2 && myKills === 0 && self.hp >= 42);

  // 挑选收割目标（残血无盾敌人，或终局争杀最易解决目标）
  let killTarget = null;
  let killTargetScore = -GH_INF;
  if (!lowHp || self.hp >= 42) {
    for (let i = 0; i < enemyCount; i++) {
      const e = enemies[i];
      const d = Math.hypot(e.x - self.x, e.y - self.y);
      const eNoShield = (e.shield || 0) <= 0;
      const eFinishable = eNoShield && (e.hp <= env.damage * 2 || (isRapid && e.hp <= env.damage * 3));
      if (!eFinishable && !needKillsUrgent) continue;
      if (d > (needKillsUrgent ? 620 : 460)) continue;
      // 跳过深在毒圈外的目标，避免赔命追杀
      if (zone.active) {
        const dzE = Math.hypot(e.x - zone.x, e.y - zone.y);
        if (dzE > zone.radius + 10) continue;
      }
      const s = (eFinishable ? 220 : 60) - e.hp * 2.2 - d * 0.32 + (ghHasLOS(env, self.x, self.y, e.x, e.y, false) ? 55 : 0);
      if (s > killTargetScore) {
        killTargetScore = s;
        killTarget = e;
      }
    }
  }

  let chosenGoal = null;

  // 3a. 紧急回圈
  if (zone.active && zoneMargin < 12) {
    const targetR = Math.max(0, zone.radius - 58);
    let bestIdx = -1;
    let bestCost = GH_INF;
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * ts;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (mem.solidArr[idx]) continue;
        const dz = Math.hypot((c + 0.5) * ts - zone.x, cy - zone.y);
        if (dz > targetR) continue;
        const cost = distFromSelf[idx] + dangerArr[idx] * 0.9 + dz * 0.01;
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
      chosenGoal = { x: zone.x, y: zone.y, cellIdx: ghClamp(Math.floor(zone.y / ts), 0, rows - 1) * cols + ghClamp(Math.floor(zone.x / ts), 0, cols - 1), kind: 'zone', score: 999 };
    }
  }

  // 3b. 积极争抢高价值道具（大幅减轻过度害怕人多的 crowdPen）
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
        const futureR = zone.radius - (env.shrinking ? env.zoneShrinkRate * (tSelf + 1.4) : 0);
        const dpz = Math.hypot(p.x - zone.x, p.y - zone.y);
        if (dpz > futureR - 12) {
          if (!(p.type === 'heal' && self.hp <= 52 && tSelf < 1.8 && dpz < zone.radius + 32)) continue;
        }
      }

      let baseVal = 0;
      if (p.type === 'heal') {
        if (missingHp < 6) continue;
        const gain = Math.min(missingHp, env.maxHp * env.healRatio);
        baseVal = gain * (self.hp < 44 ? 5.2 : (self.hp < 72 ? 3.5 : 1.9));
      } else if (p.type === 'shield') {
        if (hasShield) continue;
        baseVal = lowHp ? 155 : 140;
      } else if (p.type === 'rapid') {
        baseVal = (enemyCount >= 2 && !lowHp) ? 168 : (lowHp ? 96 : 145);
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
      // 只有对手明显快很多才降权，不再因差 0.35s 就放弃争抢或伏击
      if (minEnemyTime < tSelf - 0.65 && !(p.type === 'heal' && self.hp < 36)) {
        score -= 28 + (tSelf - minEnemyTime) * 16;
      }
      const crowdPen = (p.type === 'heal' && self.hp < 44) ? 6 : 11;
      score -= crowd * crowdPen;
      if (mem.lastGoal && mem.lastGoal.kind === 'pickup' && Math.hypot(mem.lastGoal.x - p.x, mem.lastGoal.y - p.y) < 32) {
        score += 22;
      }

      if (score > 14 && (!bestPickup || score > bestPickup.score)) {
        bestPickup = { x: p.x, y: p.y, cellIdx: pIdx, kind: 'pickup', ptype: p.type, score };
      }
    }
  }

  // 3c. 战术站位评估（兼顾残血收割、终局争杀、安全区、防夹击）
  let bestSpot = null;
  if (!chosenGoal) {
    let refEnemy = killTarget;
    if (!refEnemy) {
      let refScore = -GH_INF;
      for (let i = 0; i < enemyCount; i++) {
        const e = enemies[i];
        const d = Math.hypot(e.x - self.x, e.y - self.y);
        const s = -d * 0.42 + (e.hp <= env.damage * 2 ? 120 : 0) + (e.hp < 55 ? 40 : 0);
        if (s > refScore) {
          refScore = s;
          refEnemy = e;
        }
      }
    }

    const optDist = killTarget
      ? 155
      : (isRapid ? 185 : (lowHp ? 315 : (needKillsUrgent ? 175 : 215)));
    const maxSafeR = zone.active ? Math.max(env.zoneMinRadius - 10, zone.radius - 40) : 9999;

    for (let r = 1; r < rows - 1; r += 2) {
      const cy = (r + 0.5) * ts;
      for (let c = 1; c < cols - 1; c += 2) {
        const idx = r * cols + c;
        if (mem.solidArr[idx]) continue;
        const pCost = distFromSelf[idx];
        if (pCost >= GH_INF * 0.5) continue;

        const cx = (c + 0.5) * ts;
        const dz = zone.active ? Math.hypot(cx - zone.x, cy - zone.y) : 0;
        let sc = 0;

        if (zone.active) {
          if (dz > maxSafeR) sc -= 80 + (dz - maxSafeR) * 1.4;
          else if (enemyCount <= 4 || zone.radius < 290) sc += (1 - dz / Math.max(80, zone.radius)) * 28;
          else {
            const ratio = dz / Math.max(120, zone.radius);
            if (ratio >= 0.25 && ratio <= 0.78) sc += 20;
            else if (ratio < 0.25) sc -= 10 * (enemyCount - 4) * 0.2;
          }
        }

        sc -= pCost * 2.1;

        const adj = mem.wallAdjArr[idx];
        if (adj === 1) sc += 12;
        else if (adj === 2) sc += (zone.radius < 220 ? -8 : 3);
        else if (adj >= 3) sc -= 46;

        let nearEnemies = 0;
        let eSumX = 0;
        let eSumY = 0;
        for (let i = 0; i < enemyCount; i++) {
          const e = enemies[i];
          const ed = Math.hypot(cx - e.x, cy - e.y);
          if (ed < 340) {
            nearEnemies++;
            eSumX += (e.x - cx) / Math.max(1, ed);
            eSumY += (e.y - cy) / Math.max(1, ed);
          }
          if (ed < 115 && !lowHp && !(e.hp <= env.damage)) sc -= (115 - ed) * 0.45;
          if (lowHp && ed < 240) sc -= (240 - ed) * 0.58;
        }
        if (nearEnemies >= 2) {
          const spread = Math.hypot(eSumX, eSumY) / nearEnemies;
          const flankPen = (killTarget && self.hp >= 65) ? 26 : 42;
          sc -= (1 - spread) * flankPen * (nearEnemies - 1);
          if (nearEnemies >= 3) sc -= (nearEnemies - 2) * 18;
        }

        if (refEnemy) {
          const rd = Math.hypot(cx - refEnemy.x, cy - refEnemy.y);
          const distW = killTarget ? 0.34 : 0.24;
          sc -= Math.abs(rd - optDist) * distW;
          // 收割目标或终局急需击杀时，优先选择有直射射线的站位
          if ((killTarget || needKillsUrgent) && rd <= 320 && ghHasLOS(env, cx, cy, refEnemy.x, refEnemy.y, false)) {
            sc += killTarget ? 42 : 24;
          }
        }

        if (hill && hill.active) {
          const dh = Math.hypot(cx - hill.x, cy - hill.y);
          if (dh < (hill.radius || 92) - 18) sc += 75;
          else sc -= dh * 0.08;
        }

        if (mem.lastGoal && mem.lastGoal.kind === 'spot' && Math.hypot(mem.lastGoal.x - cx, mem.lastGoal.y - cy) < ts * 1.6) {
          sc += 14;
        }

        if (!bestSpot || sc > bestSpot.score) {
          bestSpot = { x: cx, y: cy, cellIdx: idx, kind: 'spot', score: sc };
        }
      }
    }
  }

  if (!chosenGoal) {
    // 若存在极近的一击必杀残血目标且自身血量健康，先收人头再顺路拿非救命道具
    const pickupBias = (bestPickup && bestPickup.ptype === 'heal' && lowHp) ? -45 : (killTarget ? 28 : -8);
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
  // 4. 火控：真实炮口校验直射 + 扩面精确反弹 + 转炮成本 + 控射
  // =========================================================
  const shotOriginX = self.x;
  const shotOriginY = self.y;
  const curTurret = self.turretAngle || 0;

  let bestShot = null;
  let bestShotScore = -GH_INF;
  const bankCandidates = [];

  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    const eNoShield = (e.shield || 0) <= 0;
    const isOneShot = eNoShield && e.hp <= env.damage;
    const isFinishable = eNoShield && e.hp <= env.damage * 2;
    const direct = ghFindDirectShot(env, self, allies, e, mem, shotOriginX, shotOriginY, muzzleDist);

    if (direct) {
      const turnErr = Math.abs(ghAngleDiff(curTurret, direct.angle));
      const turnTime = turnErr / env.turretTurnRate;
      let sc = 520 - direct.dist * 0.58 - direct.vPerp * 0.85 - turnTime * 68;
      if (isOneShot) sc += 320;
      else if (isFinishable) sc += 155;
      else sc += (1 - ghClamp(e.hp / env.maxHp, 0, 1)) * 85;
      if (!eNoShield) sc -= 28;
      if ((e.rapid || 0) > 0) sc += 48;
      if (direct.clipped) sc -= 68;
      if (mem.lastTargetId === e.id) sc += 48;
      if (d < 240) sc += (240 - d) * 0.6;
      if (direct.dist > 480 && !isRapid && !isFinishable) sc -= 95;
      if (direct.juke > 0.4 && direct.dist > 300) sc -= direct.juke * 85;

      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          angle: direct.angle,
          dist: direct.dist,
          hitR: direct.hitR,
          type: 'direct',
          targetId: e.id,
          clipped: direct.clipped,
          enemyHp: e.hp,
          isFinishable,
          isOneShot,
          vPerp: direct.vPerp,
          juke: direct.juke,
          gunX: direct.gunX,
          gunY: direct.gunY
        };
      }
      // 直射很远且擦边或横移很快时，也允许反弹作为备选比拼
      if (env.bounces >= 1 && d < 460 && (direct.dist > 400 || direct.clipped)) {
        bankCandidates.push({ e, d, isFinishable });
      }
    } else if (d < (isFinishable ? 640 : 520)) {
      bankCandidates.push({ e, d, isFinishable });
    }
  }

  // 对墙后目标（尤其残血近敌）主动解析 1 次反弹射击
  if (env.bounces >= 1 && bankCandidates.length > 0 && (!bestShot || bestShot.dist > 380 || bestShot.clipped || !bestShot.isFinishable)) {
    bankCandidates.sort((a, b) => (a.d - (a.isFinishable ? 190 : 0)) - (b.d - (b.isFinishable ? 190 : 0)));
    const tries = Math.min(bankCandidates.length, 4);
    for (let i = 0; i < tries; i++) {
      const cand = bankCandidates[i];
      const e = cand.e;
      const isOneShot = (e.shield || 0) <= 0 && e.hp <= env.damage;
      const bank = ghFindBankShot(env, self, allies, e, mem, shotOriginX, shotOriginY, muzzleDist, cand.isFinishable, isRapid);
      if (bank) {
        const turnTime = Math.abs(ghAngleDiff(curTurret, bank.angle)) / env.turretTurnRate;
        let sc = 390 - bank.dist * 0.45 - bank.vPerp * 0.65 - turnTime * 60;
        if (isOneShot) sc += 290;
        else if (cand.isFinishable) sc += 140;
        if (mem.lastTargetId === e.id) sc += 38;
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            angle: bank.angle,
            dist: bank.dist,
            hitR: bank.hitR,
            type: 'bank',
            targetId: e.id,
            clipped: false,
            enemyHp: e.hp,
            isFinishable: cand.isFinishable,
            isOneShot,
            vPerp: bank.vPerp,
            juke: bank.juke,
            gunX: bank.gunX,
            gunY: bank.gunY
          };
        }
      }
    }
  }

  // 仅在必要时机破拆砖墙
  if (!bestShot && (self.cooldown || 0) <= 0.08) {
    const needSafe = zoneUrgent || (chosenGoal && chosenGoal.kind === 'pickup' && chosenGoal.ptype === 'heal' && lowHp);
    const brickShot = ghFindBrickShot(env, self, enemies, chosenGoal, needSafe, muzzleDist);
    if (brickShot) bestShot = brickShot;
  }

  // 决策炮塔朝向与控射开火
  let aimAngle = curTurret;
  let fire = false;
  if (bestShot) {
    aimAngle = bestShot.angle;
    mem.lastTargetId = bestShot.targetId || mem.lastTargetId;
    if ((self.cooldown || 0) <= 0.001) {
      const nextTurret = ghMoveAngleToward(curTurret, aimAngle, env.turretTurnRate * env.dt);
      const err = Math.abs(ghAngleDiff(nextTurret, aimAngle));
      const baseTol = bestShot.clipped ? 0.56 : 0.72;
      const tol = ghClamp(Math.atan2(bestShot.hitR * baseTol, Math.max(45, bestShot.dist)), 0.015, 0.13);
      if (err <= tol) {
        if (bestShot.type === 'brick') {
          fire = true;
        } else {
          // 控射：高浪费低把握射击暂留冷却，提高真实命中率
          let holdFire = false;
          if (!isRapid && !bestShot.isFinishable && timeLeft > 12) {
            if (bestShot.type === 'direct') {
              if (bestShot.dist > 480 && bestShot.vPerp > 58) holdFire = true;
              else if (bestShot.dist > 380 && bestShot.juke > 0.52) holdFire = true;
              else if (bestShot.clipped && bestShot.dist > 320 && bestShot.vPerp > 42) holdFire = true;
            } else if (bestShot.type === 'bank') {
              if (bestShot.dist > 440 && bestShot.vPerp > 68) holdFire = true;
            }
          }
          if (!holdFire) {
            const nx = Math.cos(nextTurret);
            const ny = Math.sin(nextTurret);
            const gx = self.x + nx * muzzleDist;
            const gy = self.y + ny * muzzleDist;
            // 确保车心到炮口及极近前方没被墙体直接挡死
            const clearMuzzle = ghHasLOS(env, self.x, self.y, gx, gy, false);
            if (clearMuzzle) {
              const probeLen = Math.min(26, Math.max(10, bestShot.dist * 0.4));
              const wallProbe = ghTraceBullet(env, gx, gy, nx, ny, env.bulletSpeed, 0, probeLen, []);
              if (bestShot.type === 'bank') {
                // 反弹只要不是 0 距离埋墙就可以正常起弹
                if (wallProbe.hit !== 'brick' && (wallProbe.hit !== 'steel' || wallProbe.dist > 6)) {
                  fire = true;
                }
              } else {
                if (wallProbe.hit !== 'steel' && wallProbe.hit !== 'brick') {
                  fire = true;
                }
              }
            }
          }
        }
      }
    }
  } else if (enemyCount > 0) {
    // 无直射反弹时，提前预瞄最近或收割目标的预测位置，缩短 CD 就绪后的转炮延迟
    let preE = killTarget || enemies[0];
    if (!killTarget) {
      let nearD2 = ghDistSq(self.x, self.y, preE.x, preE.y);
      for (let i = 1; i < enemyCount; i++) {
        const d2 = ghDistSq(self.x, self.y, enemies[i].x, enemies[i].y);
        if (d2 < nearD2) {
          nearD2 = d2;
          preE = enemies[i];
        }
      }
    }
    const estT = Math.min(0.6, Math.hypot(preE.x - self.x, preE.y - self.y) / env.bulletSpeed);
    const pred = ghPredictEnemy(env, preE, mem, estT);
    aimAngle = Math.atan2(pred.y - self.y, pred.x - self.x);
  }

  // =========================================================
  // 5. 挑选即将开火的近距威胁（供躲枪线与装填期进掩体用）
  // =========================================================
  const readyThreats = [];
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    const d = Math.hypot(e.x - self.x, e.y - self.y);
    if (d > 460) continue;
    if ((e.cooldown || 0) <= 0.42) readyThreats.push({ e, d });
  }
  readyThreats.sort((a, b) => a.d - b.d);
  const topThreats = readyThreats.slice(0, 3);
  const useCoverMode = (self.cooldown || 0) > 0.24 && topThreats.length > 0 && !(killTarget && killTarget.hp <= env.damage);
  const peekMode = (self.cooldown || 0) <= 0.2 && !bestShot && enemyCount > 0 && !lowHp;
  let peekEnemy = null;
  if (peekMode) {
    peekEnemy = killTarget || null;
    if (!peekEnemy) {
      let pd = 360;
      for (let i = 0; i < enemyCount; i++) {
        const d = Math.hypot(enemies[i].x - self.x, enemies[i].y - self.y);
        if (d < pd) { pd = d; peekEnemy = enemies[i]; }
      }
    }
  }

  // =========================================================
  // 6. 卡顿检测与脱困
  // =========================================================
  const posHist = mem.posHist;
  posHist.push({ x: self.x, y: self.y });
  if (posHist.length > 36) posHist.shift();
  if (mem.stuckTimer > 0) mem.stuckTimer--;
  else if (posHist.length >= 34 && Math.abs(mem.lastMove || 0) > 0.3 && dangerSegs.length === 0) {
    const old = posHist[0];
    if (Math.hypot(self.x - old.x, self.y - old.y) < 13) {
      mem.stuckTimer = 24;
      mem.stuckDir = (mem.lastMove > 0 ? -1 : 1);
      mem.stuckTurn = (tick & 1) ? 1 : -1;
    }
  }

  // =========================================================
  // 7. 局部动力学滚动选择最优 {move, turn}
  // =========================================================
  let bestAction = { move: 0, turn: 0 };
  if (mem.stuckTimer > 0) {
    bestAction.move = mem.stuckDir;
    bestAction.turn = mem.stuckTurn;
  } else {
    const actions = [
      [1, -1], [1, -0.66], [1, -0.33], [1, 0], [1, 0.33], [1, 0.66], [1, 1],
      [-1, -1], [-1, -0.66], [-1, -0.33], [-1, 0], [-1, 0.33], [-1, 0.66], [-1, 1],
      [0.45, 0], [-0.45, 0], [0.45, -1], [0.45, 1], [-0.45, -1], [-0.45, 1],
      [0, 0], [0, -1], [0, 1]
    ];
    const checkTimes = [0.06, 0.14, 0.24, 0.36, 0.50, 0.68, 0.88];
    // 收紧躲弹余量，避免在密集期过于保守错失收割和道具
    const hardR = selfR + env.bulletR + 1.8;
    const hardR2 = hardR * hardR;
    const softR = hardR + 9.5;
    const softR2 = softR * softR;
    const softModeScale = (killTarget && !lowHp && (killTarget.hp <= env.damage || hasShield)) ? 0.65 : 1.0;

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

    let bestActScore = -GH_INF;
    const nSegs = dangerSegs.length;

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
            const timeW = 1.65 - lo * 0.55;
            const lethalW = (!hasShield && self.hp <= b.damage * hitCount) ? 4.2 : 1.0;
            const shieldScale = (hasShield && hitCount === 1) ? 0.55 : 1.0;
            score -= (410 + b.damage * 14) * timeW * lethalW * shieldScale;
          } else if (d2 <= softR2 && lo < 0.75) {
            const d = Math.sqrt(d2);
            const prox = (softR - d) / (softR - hardR);
            score -= prox * prox * 68 * (1.28 - lo * 0.45) * softModeScale;
          }
        }

        if (zone.active) {
          const curZR = zone.radius - (env.shrinking ? env.zoneShrinkRate * curT : 0);
          const dz = Math.hypot(sx - zone.x, sy - zone.y);
          if (dz > curZR) {
            outZoneTime += dtS;
            score -= (dz - curZR) * 3.8 + 145 * dtS;
          } else if (dz > curZR - 34) {
            score -= (dz - (curZR - 34)) * 0.85;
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

      const endFlow = ghSampleFlow(env, flowArr, mem.solidArr, sx, sy);
      if (myFlow < GH_INF * 0.5 && endFlow < GH_INF * 0.5) {
        const flowWeight = (zoneMargin < 15 ? 48 : (chosenGoal.kind === 'pickup' ? 42 : (killTarget ? 35 : 30)));
        score += (myFlow - endFlow) * flowWeight;
      } else {
        score += (Math.hypot(self.x - chosenGoal.x, self.y - chosenGoal.y) - Math.hypot(sx - chosenGoal.x, sy - chosenGoal.y)) * 0.6;
      }

      score -= wallHits * 55;
      const clearEnd = ghWallClearance(env, sx, sy);
      if (clearEnd < selfR + 4) score -= (selfR + 4 - clearEnd) * 3.0;

      if (topThreats.length > 0) {
        for (let k = 0; k < topThreats.length; k++) {
          const te = topThreats[k].e;
          const distE = Math.hypot(sx - te.x, sy - te.y);
          if (distE < 88 && !(te.hp <= env.damage)) {
            score -= (88 - distE) * 0.85;
          }
          const aimToMe = Math.atan2(self.y - te.y, self.x - te.x);
          const diffAim = Math.abs(ghAngleDiff(te.turretAngle !== undefined ? te.turretAngle : aimToMe, aimToMe));
          if (diffAim < 0.25 && distE < 360) {
            const perpDistSq = ghPointSegDistSq(sx, sy, te.x, te.y, te.x + Math.cos(aimToMe) * 450, te.y + Math.sin(aimToMe) * 450);
            if (perpDistSq < 21 * 21) score -= 22 * softModeScale;
            else score += Math.min(18, Math.sqrt(perpDistSq) * 0.32);
          }
          if (useCoverMode && k === 0 && !ghHasLOS(env, sx, sy, te.x, te.y, false)) {
            score += 20;
          }
        }
      }

      if (peekEnemy && ghHasLOS(env, sx, sy, peekEnemy.x, peekEnemy.y, false)) {
        score += (killTarget ? 28 : 18);
      }

      if (mv === mem.lastMove) score += 4.5;
      if (tn === mem.lastTurn) score += 2.5;
      if (mv > 0) score += 1.2;
      if (outZoneTime > 0 && zoneMargin < 0) score -= 35;

      if (score > bestActScore) {
        bestActScore = score;
        bestAction.move = mv;
        bestAction.turn = tn;
      }
    }
  }

  mem.lastMove = bestAction.move;
  mem.lastTurn = bestAction.turn;

  // =========================================================
  // 8. 车载无线电 say（<=24字）
  // =========================================================
  let say;
  if (mem.sayCooldown > 0) mem.sayCooldown--;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;
  if (tick === 0) {
    say = '这把先抢盾，残血别想溜';
    mem.sayCooldown = 240;
  } else if (myKills > (mem.lastKills || 0)) {
    const lines = ['人头收下，反弹算我账上', '控住冷却，刚好带走', '多谢送分，下一位'];
    say = lines[myKills % lines.length];
    mem.sayCooldown = 210;
  } else if (mem.sayCooldown <= 0) {
    if (curRapid > 0 && (mem.lastRapid || 0) <= 0) {
      say = '极速到手，收割时间';
      mem.sayCooldown = 260;
    } else if (curShield > 0 && (mem.lastShield || 0) <= 0) {
      say = '护盾贴上，准备压进';
      mem.sayCooldown = 260;
    } else if (needKillsUrgent && timeLeft <= 20 && myKills === 0) {
      say = '满血零杀太亏，找人算账';
      mem.sayCooldown = 360;
    } else if (enemyCount === 1 && tick > 300) {
      say = '决赛圈单挑，来吧';
      mem.sayCooldown = 360;
    }
  }
  mem.lastKills = myKills;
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
