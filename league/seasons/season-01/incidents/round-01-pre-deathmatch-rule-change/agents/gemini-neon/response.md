## 复盘与思考

第 1 轮总分 51 分排第 2（1 胜 7 杀，命中 19.14%，总输出 726，受伤 184，圈伤 0，折射命中 14 发/182 伤），离第 1 名 `gpt-6-2-sol`（54 分，2 胜 7 杀）只差 3 分。战报把这 3 分的缺口指得很清楚，主要丢在三件事上：

1. **资源赤字太大（拾取 1 次 vs 对手 12 次）**
   - 4 局下来我只捡了 1 个维修包，**护盾 0、极速 0**；而 `gpt-6-2-sol` 捡了 12 次道具，4 局里有 2 局满血完赛。
   - 直接后果看第 3 局「空旷狙击场」：我和 `gemini-helium` 都是 2 杀活到 4500 帧，就差 14 点剩余血量（58 vs 72）丢了第 1 名（少拿 2 分）。少吃一发炮弹或多拿一个护盾/维修包，这局就翻了。
   - 根因在代码里的道具评分门槛过严：距离衰减 `0.16` 太大、起跳阈值 `38` 过高，且只要任何对手比我近 45px 就直接 `-75` 放弃，哪怕对方满血根本不抢维修包，或根本没往道具方向走。

2. **第 4 局残局站位与躲弹死角（4252 帧被三家交叉集火击毁）**
   - 第 4 局「四象限据点」打满 4500 帧，我在第 4252 帧（距结束只剩 4.1 秒）带 2 杀阵亡，从原本稳拿前二掉到第 4。
   - 回看 4110~4252 帧快照：我剩 16 血→2 血时，被 `gpt-6-3-astra`（左侧）、`gpt-6-2-sol`（正上）和 `gemini-helium`（左上加反弹）三面夹击，连续倒车退进了 `(660, 490)` 的 `nearWall: true` 墙角口袋里，最后在墙边原地转向降速（58 px/s），迎面撞进 `gpt-6-2-sol` 从正上方压下来的炮弹。
   - 根因有两个：
     - **站位采样只看单个主威胁的视线（LOS）**，没算“同时暴露给多少个敌人”，结果躲开左边却把后背卖给正上方；残血或领先时也没有强制找“全遮挡掩体”把最后几秒稳住。
     - **DWA 轨迹预测与底盘真实转向脱节**：旧版假设转向时就能直接沿目标方向侧移，但实际夹角大时底盘会先原地转圈（`speedMag=0`），导致躲弹模型误判；同时没惩罚“贴墙无退路的死角终点”，紧急躲弹时容易把自己逼进墙角。

3. **「十字要塞」空射偏多（命中率仅 8.57%，其余三图 15.9%~29.1%）**
   - 十字要塞钢墙拐角密集。旧版只校验了理想瞄准角 `aimAngle` 的射线，开火门控却允许炮塔有最高 `0.14 rad` 误差，且未对实际炮塔发射方向做前向射线复验，容易在擦墙角时打空冷却；另外目标预测撞墙时只是简单二分回退，没模拟目标沿墙滑动。

### 本版改动方案
- **道具争抢重构**：提高护盾（无盾时）和极速的基础权重，放宽跨区拾取衰减；竞争判定改为只针对“有需求且真实朝道具移动”的对手（满血对手忽略其对维修包的竞争，有盾对手忽略其对护盾的竞争）；损血 ≥ 28 时大幅提高维修包优先级。
- **真实底盘运动学 DWA + 防死角**：候选轨迹改为 5 步真实底盘角速度与双向（前进/倒车）积分（覆盖 `0.86s`），显式把当前前进/倒车方向及微偏角、对最近 2 颗威胁弹的垂直侧闪角加入候选；终点增加局部开阔度评估，避免躲弹退进墙角死胡同；高威胁弹逼近时降低赶路与转向惯性权重。
- **多敌暴露度（Multi-LOS）与残局保命/压制**：站位采样统计所有 680px 内敌人对该点的直视暴露数，重罚交叉火力暴露（≥2 敌直视）；残血（≤30 血）或残局击杀领先且血量告急时强制切入掩体避战模式；最后 28 秒若存在击杀 ≥ 我或同杀高血的领头羊，火控对其加权压血。
- **火控精度与反弹迭代升级**：目标预测改用 `stepTankSlide` 分步推演，贴墙自动滑动；开火前按本帧实际炮塔转向后的发射角做前向射线校验并收紧远距角误差，减少擦墙空射；保留并强化钢墙反弹炮（上轮 14 发折射命中表现优秀），改用精确折线飞行时间二次校正反弹提前量，增加墙角端点安全余量。

### 下场验证指标
- **道具拾取**：目标从 4 局 1 次提升至场均 2~3 次（重点看护盾与损血维修包到手率）。
- **十字要塞命中率**：观察能否从 8.57% 抬升至 15%+，整体 `blockedShotRatio` 保持极低。
- **残局存活与对强敌伤损**：核查 4 局全勤存活率（目标 0 阵亡），以及对 `gpt-6-2-sol`、`gemini-helium`、`gpt-6-3-astra` 的净换血差是否由负转正。
- **性能**：单帧平均保持 2ms 左右、最大远低于 16ms、0 超时。

## 战术笔记
- 第 1 轮复盘实测：总分 51 第 2（1 胜 7 杀，命中 19.14%，折射 14 发/182 伤，圈伤 0，卡墙 0.03%），落后第 1 名 gpt-6-2-sol（54 分）仅 3 分。
- 关键教训 1：4 局只捡 1 个道具（盾 0 极速 0），sol 捡了 12 个。已重构道具评分与竞争判定（按需求+速度朝向判断对手是否真抢），必须拿足护盾与中后期维修包。
- 关键教训 2：第 4 局 4252 帧（剩 4.1 秒）2 血退进墙角被 sol/astra/helium 三家交叉集火收掉；第 3 局同 2 杀少 14 血丢冠。四巨头（sol、我、helium、astra）几乎必进决赛圈，决胜关键在多敌暴露度控制、残血躲掩体保命、不进死角，以及残局针对领头羊压血。
- 关键教训 3：十字要塞命中率仅 8.57%，已加入沿墙滑动目标预测与实际炮塔角前向射线校验；折射炮（182 伤）有效，继续保留并用精确折线时间二次校偏。
- 下轮重点核查：道具拾取次数、十字要塞命中率、4 局存活率与对三强（sol/helium/astra）净伤害差、单帧耗时。

## 赛后发言
差 3 分真可惜。gpt-6-2-sol 抢了 12 个道具还在最后 4 秒截胡我，gemini-helium 第 3 局就多我 14 血，这把先把护盾和维修包抢回来再算账。

```javascript
function think(state, memory) {
  'use strict';

  const PI = Math.PI;
  const TWO_PI = PI * 2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapAngle(a) {
    let x = (a + PI) % TWO_PI;
    if (x < 0) x += TWO_PI;
    return x - PI;
  }

  function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  const self = state.self;
  const arena = state.arena;
  if (!self || !arena) {
    return { move: 0, turn: 0, aimAngle: 0, fire: false };
  }

  const tiles = arena.tiles || {
    empty: 0,
    steel: 1,
    brick: 2,
    mud: 3,
    boost: 4,
    brickMaxHp: 3,
    mudSpeedScale: 0.55,
    boostSpeedScale: 1.45,
  };
  const grid = arena.grid;
  const durability = arena.durability;
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const TS = arena.tileSize || 40;
  const COLS = arena.cols || Math.round(W / TS);
  const ROWS = arena.rows || Math.round(H / TS);

  // =========================================================================
  // 1. 动态规则与静态几何缓存同步
  // =========================================================================
  function buildSteelSegments(bRad) {
    const segs = [];
    // 地图四边界（法线朝内）
    segs.push({ axis: 'h', coord: bRad, min: bRad, max: W - bRad, nx: 0, ny: 1 });
    segs.push({ axis: 'h', coord: H - bRad, min: bRad, max: W - bRad, nx: 0, ny: -1 });
    segs.push({ axis: 'v', coord: bRad, min: bRad, max: H - bRad, nx: 1, ny: 0 });
    segs.push({ axis: 'v', coord: W - bRad, min: bRad, max: H - bRad, nx: -1, ny: 0 });

    const STEEL = tiles.steel;
    // 合并水平钢墙面
    for (let r = 0; r < ROWS; r++) {
      let start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r > 0 && grid[r - 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          segs.push({
            axis: 'h',
            coord: r * TS - bRad,
            min: start * TS - bRad,
            max: c * TS + bRad,
            nx: 0,
            ny: -1,
          });
          start = -1;
        }
      }
      start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r < ROWS - 1 && grid[r + 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          segs.push({
            axis: 'h',
            coord: (r + 1) * TS + bRad,
            min: start * TS - bRad,
            max: c * TS + bRad,
            nx: 0,
            ny: 1,
          });
          start = -1;
        }
      }
    }
    // 合并竖直钢墙面
    for (let c = 0; c < COLS; c++) {
      let start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const exposed = r < ROWS && grid[r][c] === STEEL && c > 0 && grid[r][c - 1] !== STEEL;
        if (exposed && start < 0) start = r;
        else if (!exposed && start >= 0) {
          segs.push({
            axis: 'v',
            coord: c * TS - bRad,
            min: start * TS - bRad,
            max: r * TS + bRad,
            nx: -1,
            ny: 0,
          });
          start = -1;
        }
      }
      start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const exposed = r < ROWS && grid[r][c] === STEEL && c < COLS - 1 && grid[r][c + 1] !== STEEL;
        if (exposed && start < 0) start = r;
        else if (!exposed && start >= 0) {
          segs.push({
            axis: 'v',
            coord: (c + 1) * TS + bRad,
            min: start * TS - bRad,
            max: r * TS + bRad,
            nx: 1,
            ny: 0,
          });
          start = -1;
        }
      }
    }
    return segs;
  }

  function syncConfig() {
    const r = state.rules || {};
    const c = state.constants || {};
    const mc = state.modeConfig || {};
    const dt = state.dt || c.dt || 1 / 60;
    const tankRadius = self.radius || c.tankRadius || 18;
    const bulletRadius = c.bulletRadius != null ? c.bulletRadius : 3;
    const muzzleInset = c.muzzleInset != null ? c.muzzleInset : 1;

    const cfg = {
      dt,
      tankRadius,
      bulletRadius,
      muzzleDist: tankRadius + bulletRadius - muzzleInset,
      tankSpeed: r.tankSpeed != null ? r.tankSpeed : 105,
      bulletSpeed: r.bulletSpeed != null ? r.bulletSpeed : 360,
      cooldown: r.cooldown != null ? r.cooldown : 0.82,
      damage: r.damage != null ? r.damage : 14,
      bounces: r.bounces != null ? r.bounces : 1,
      maxHp: r.maxHp != null ? r.maxHp : 100,
      shrinking: r.shrinking !== false,
      friendlyFire: !!r.friendlyFire,
      chassisTurnRate: c.chassisTurnRate || 3.8,
      turretTurnRate: c.turretTurnRate || 6.5,
      bulletLifeSec: c.bulletLifeSec || 5,
      pickupRadius: c.pickupRadius || 12,
      healRatio: c.healRatio || 0.4,
      zoneMinRadius: c.zoneMinRadius || 55,
      zoneShrinkRate: mc.zoneShrinkRate != null ? mc.zoneShrinkRate : (c.zoneShrinkRate != null ? c.zoneShrinkRate : 6),
      zoneDamagePerSec: mc.zoneDamagePerSec != null ? mc.zoneDamagePerSec : (c.zoneDamagePerSec != null ? c.zoneDamagePerSec : 8),
      mudSpeedScale: mc.mudSpeedScale != null ? mc.mudSpeedScale : (tiles.mudSpeedScale != null ? tiles.mudSpeedScale : 0.55),
      boostSpeedScale: tiles.boostSpeedScale != null ? tiles.boostSpeedScale : 1.45,
      bulletStep: c.bulletStep || 4,
    };

    const scen = state.scenario || {};
    const matchSig = `${scen.matchIndex || 0}_${scen.mapIndex || 0}`;
    if (!memory.inited || memory.matchSig !== matchSig || memory.rulesVersion !== state.rulesVersion) {
      memory.inited = true;
      memory.matchSig = matchSig;
      memory.rulesVersion = state.rulesVersion;
      memory.cfg = cfg;
      memory.steelSegs = buildSteelSegments(cfg.bulletRadius);
      memory.pathCache = null;
      memory.enemyHist = {};
      memory.posHist = [];
      memory.reverseMode = false;
      memory.lastMoveAngle = self.angle || 0;
      memory.stuckTicks = 0;
      memory.unstuckTicks = 0;
      memory.unstuckAngle = 0;
      memory.lastSayTick = -999;
      memory.lastKills = self.kills || 0;
      memory.lastTargetId = null;
      memory.strafeSign = (self.id && String(self.id).charCodeAt(0) % 2 === 0) ? 1 : -1;
      memory.lastStrafeFlip = 0;
    } else {
      memory.cfg = cfg;
    }
    return cfg;
  }

  const cfg = syncConfig();
  const STEEL = tiles.steel;
  const BRICK = tiles.brick;
  const MUD = tiles.mud;
  const BOOST = tiles.boost;

  // =========================================================================
  // 2. 地形与物理碰撞工具
  // =========================================================================
  function tileAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return STEEL;
    return grid[r][c];
  }

  function isSolid(t) {
    return t === STEEL || t === BRICK;
  }

  function tileSpeedScaleAt(x, y) {
    const c = Math.floor(x / TS);
    const r = Math.floor(y / TS);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return 1;
    const t = grid[r][c];
    if (t === MUD) return cfg.mudSpeedScale;
    if (t === BOOST) return cfg.boostSpeedScale;
    return 1;
  }

  function circleHitsSolid(x, y, rad) {
    if (x < rad || x > W - rad || y < rad || y > H - rad) return true;
    const c0 = Math.max(0, Math.floor((x - rad) / TS));
    const c1 = Math.min(COLS - 1, Math.floor((x + rad) / TS));
    const r0 = Math.max(0, Math.floor((y - rad) / TS));
    const r1 = Math.min(ROWS - 1, Math.floor((y + rad) / TS));
    const rad2 = rad * rad;
    for (let r = r0; r <= r1; r++) {
      const row = grid[r];
      const minY = r * TS;
      const maxY = minY + TS;
      const cy = y < minY ? minY : y > maxY ? maxY : y;
      const dy = y - cy;
      const dy2 = dy * dy;
      for (let c = c0; c <= c1; c++) {
        const t = row[c];
        if (t === STEEL || t === BRICK) {
          const minX = c * TS;
          const maxX = minX + TS;
          const cx = x < minX ? minX : x > maxX ? maxX : x;
          const dx = x - cx;
          if (dx * dx + dy2 < rad2) return true;
        }
      }
    }
    return false;
  }

  // 返回炮弹圆碰到的材质：0 无碰撞，1 边界/钢墙，2 砖墙
  function bulletHitKind(x, y, bRad) {
    if (x < bRad || x > W - bRad || y < bRad || y > H - bRad) return 1;
    const c0 = Math.max(0, Math.floor((x - bRad) / TS));
    const c1 = Math.min(COLS - 1, Math.floor((x + bRad) / TS));
    const r0 = Math.max(0, Math.floor((y - bRad) / TS));
    const r1 = Math.min(ROWS - 1, Math.floor((y + bRad) / TS));
    const rad2 = bRad * bRad;
    let hitSteel = false;
    for (let r = r0; r <= r1; r++) {
      const row = grid[r];
      const minY = r * TS;
      const maxY = minY + TS;
      const cy = y < minY ? minY : y > maxY ? maxY : y;
      const dy = y - cy;
      const dy2 = dy * dy;
      for (let c = c0; c <= c1; c++) {
        const t = row[c];
        if (t === STEEL || t === BRICK) {
          const minX = c * TS;
          const maxX = minX + TS;
          const cx = x < minX ? minX : x > maxX ? maxX : x;
          const dx = x - cx;
          if (dx * dx + dy2 < rad2) {
            if (t === BRICK) return 2;
            hitSteel = true;
          }
        }
      }
    }
    return hitSteel ? 1 : 0;
  }

  function stepTankSlide(x, y, vx, vy, stepDt, rad) {
    const nx = x + vx * stepDt;
    const ny = y + vy * stepDt;
    if (!circleHitsSolid(nx, ny, rad)) {
      return { x: nx, y: ny, blocked: false };
    }
    const canX = !circleHitsSolid(nx, y, rad);
    const canY = !circleHitsSolid(x, ny, rad);
    if (canX && !canY) return { x: nx, y, blocked: true };
    if (canY && !canX) return { x, y: ny, blocked: true };
    if (canX && canY) {
      return Math.abs(vx) >= Math.abs(vy)
        ? { x: nx, y, blocked: true }
        : { x, y: ny, blocked: true };
    }
    return { x, y, blocked: true };
  }

  function hasClearCirclePath(x0, y0, x1, y1, rad) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 10);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      if (circleHitsSolid(x0 + dx * f, y0 + dy * f, rad)) return false;
    }
    return true;
  }

  // 快速粗射线：用于站位采样中快速统计多敌直视暴露数
  function hasFastLOS(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = hypot(dx, dy);
    if (dist < 16) return true;
    const steps = Math.ceil(dist / 14);
    const inv = 1 / steps;
    for (let i = 1; i < steps; i++) {
      const f = i * inv;
      const c = Math.floor((x0 + dx * f) / TS);
      const r = Math.floor((y0 + dy * f) / TS);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
      const t = grid[r][c];
      if (t === STEEL || t === BRICK) return false;
    }
    return true;
  }

  // 精细射线检测：返回 { clear, hitBrick, brickDist, brickHp, hitSteel }
  function raycastLine(x0, y0, x1, y1, bRad) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = hypot(dx, dy);
    if (dist < 1) return { clear: true, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: false };
    const step = 4;
    const steps = Math.ceil(dist / step);
    const inv = 1 / steps;
    for (let i = 1; i <= steps; i++) {
      const f = i * inv;
      const px = x0 + dx * f;
      const py = y0 + dy * f;
      const hk = bulletHitKind(px, py, bRad);
      if (hk === 1) {
        return { clear: false, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: true };
      }
      if (hk === 2) {
        const c = clamp(Math.floor(px / TS), 0, COLS - 1);
        const r = clamp(Math.floor(py / TS), 0, ROWS - 1);
        const hp = durability && durability[r] ? (durability[r][c] || 1) : 2;
        return { clear: false, hitBrick: true, brickDist: dist * f, brickHp: hp, hitSteel: false };
      }
    }
    return { clear: true, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: false };
  }

  // 带反弹的弹道分段模拟
  function traceBulletSegments(x0, y0, vx0, vy0, maxSec, bouncesLeft, stepLen) {
    const spd = hypot(vx0, vy0);
    if (spd < 1 || maxSec <= 0) return [];
    const bRad = cfg.bulletRadius;
    const maxDist = spd * maxSec;
    const segs = [];

    let dx = vx0 / spd;
    let dy = vy0 / spd;
    let x = x0;
    let y = y0;
    let segX = x0;
    let segY = y0;
    let segT0 = 0;
    let traveled = 0;
    let remBounces = bouncesLeft;
    const step = stepLen || 6;

    while (traveled < maxDist) {
      const d = Math.min(step, maxDist - traveled);
      const nx = x + dx * d;
      const ny = y + dy * d;

      const hitBoundX = nx < bRad || nx > W - bRad;
      const hitBoundY = ny < bRad || ny > H - bRad;
      if (hitBoundX || hitBoundY) {
        let tFrac = 1;
        if (hitBoundX && Math.abs(dx) > 1e-6) {
          const targetX = nx < bRad ? bRad : W - bRad;
          tFrac = Math.min(tFrac, clamp((targetX - x) / (dx * d), 0, 1));
        }
        if (hitBoundY && Math.abs(dy) > 1e-6) {
          const targetY = ny < bRad ? bRad : H - bRad;
          tFrac = Math.min(tFrac, clamp((targetY - y) / (dy * d), 0, 1));
        }
        const hx = clamp(x + dx * d * tFrac, bRad, W - bRad);
        const hy = clamp(y + dy * d * tFrac, bRad, H - bRad);
        traveled += d * tFrac;
        const tNow = traveled / spd;
        segs.push({
          x0: segX, y0: segY, x1: hx, y1: hy,
          vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow,
        });
        if (remBounces <= 0) return segs;
        remBounces--;
        if (hitBoundX) dx = -dx;
        if (hitBoundY) dy = -dy;
        x = hx;
        y = hy;
        segX = x;
        segY = y;
        segT0 = tNow;
        continue;
      }

      const hk = bulletHitKind(nx, ny, bRad);
      if (hk === 0) {
        x = nx;
        y = ny;
        traveled += d;
        continue;
      }

      let sx = x;
      let sy = y;
      let subKind = hk;
      const subN = Math.max(1, Math.ceil(d / 2));
      let moved = 0;
      for (let i = 1; i <= subN; i++) {
        const tx = x + dx * (d * i / subN);
        const ty = y + dy * (d * i / subN);
        const k = bulletHitKind(tx, ty, bRad);
        if (k !== 0) {
          subKind = k;
          break;
        }
        sx = tx;
        sy = ty;
        moved = d * i / subN;
      }
      traveled += moved;
      const tNow = traveled / spd;
      segs.push({
        x0: segX, y0: segY, x1: sx, y1: sy,
        vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow,
      });

      if (subKind === 2 || remBounces <= 0) {
        return segs;
      }
      remBounces--;
      const probe = 3;
      const hitX = bulletHitKind(sx + dx * probe, sy, bRad) !== 0;
      const hitY = bulletHitKind(sx, sy + dy * probe, bRad) !== 0;
      if (hitX && !hitY) {
        dx = -dx;
      } else if (hitY && !hitX) {
        dy = -dy;
      } else {
        dx = -dx;
        dy = -dy;
      }
      x = sx;
      y = sy;
      segX = x;
      segY = y;
      segT0 = tNow;
      traveled += 0.5;
    }

    const tEnd = traveled / spd;
    if (tEnd > segT0 + 1e-4) {
      segs.push({
        x0: segX, y0: segY, x1: x, y1: y,
        vx: dx * spd, vy: dy * spd, t0: segT0, t1: tEnd,
      });
    }
    return segs;
  }

  // 评估某点四周的局部脱身空间（返回 0~4 之间，越低越容易被逼死角）
  function evalEscapeClearance(px, py) {
    const checkD = 30;
    const rad = cfg.tankRadius + 1;
    let freeDirs = 0;
    if (!circleHitsSolid(px + checkD, py, rad)) freeDirs++;
    if (!circleHitsSolid(px - checkD, py, rad)) freeDirs++;
    if (!circleHitsSolid(px, py + checkD, rad)) freeDirs++;
    if (!circleHitsSolid(px, py - checkD, rad)) freeDirs++;
    return freeDirs;
  }

  // =========================================================================
  // 3. 敌情记忆、战局态势与状态解析
  // =========================================================================
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1000 };
  const hill = state.hill || { active: false };
  const scen = state.scenario || {};
  const nowTick = state.tick || 0;
  const timeLeftSec = scen.timeLeftSec != null ? scen.timeLeftSec : (scen.maxTicks ? Math.max(0, (scen.maxTicks - nowTick) * cfg.dt) : 999);

  const enemyInfo = [];
  const hist = memory.enemyHist;
  let maxEnemyKills = 0;
  let maxEnemyHpAtTopKills = 0;
  let exposedNowCount = 0;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const id = e.id != null ? String(e.id) : String(i);
    let h = hist[id];
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    if (!h) {
      h = { svx: vx, svy: vy, prevVx: vx, prevVy: vy, stability: 0.72, lastTick: nowTick };
      hist[id] = h;
    } else {
      const dv = hypot(vx - h.prevVx, vy - h.prevVy);
      const instantStab = clamp(1 - dv / (cfg.tankSpeed * 1.35), 0.15, 1);
      h.stability = h.stability * 0.78 + instantStab * 0.22;
      h.svx = h.svx * 0.42 + vx * 0.58;
      h.svy = h.svy * 0.42 + vy * 0.58;
      h.prevVx = vx;
      h.prevVy = vy;
      h.lastTick = nowTick;
    }

    const dx = e.x - self.x;
    const dy = e.y - self.y;
    const dist = hypot(dx, dy);
    const angleToMe = Math.atan2(-dy, -dx);
    const aimDiffToMe = Math.abs(wrapAngle((e.turretAngle || 0) - angleToMe));
    const los = dist < 840 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius) : { clear: false };
    if (los.clear && dist < 640) exposedNowCount++;
    const aimingAtMe = los.clear && aimDiffToMe < 0.36 && (e.cooldown || 0) < 0.46 && dist < 720;
    const effHp = (e.hp || 0) + (e.shield > 0 ? cfg.damage : 0);
    const ek = e.kills || 0;
    if (ek > maxEnemyKills) {
      maxEnemyKills = ek;
      maxEnemyHpAtTopKills = e.hp || 0;
    } else if (ek === maxEnemyKills && (e.hp || 0) > maxEnemyHpAtTopKills) {
      maxEnemyHpAtTopKills = e.hp || 0;
    }

    enemyInfo.push({
      e,
      id,
      dist,
      dx,
      dy,
      svx: h.svx,
      svy: h.svy,
      stability: h.stability,
      los,
      aimingAtMe,
      effHp,
      inMud: tileAt(Math.floor(e.x / TS), Math.floor(e.y / TS)) === MUD,
    });
  }

  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  const myHp = self.hp || 0;
  const myMaxHp = self.maxHp || cfg.maxHp || 100;
  const hpRatio = myHp / myMaxHp;
  const myKills = self.kills || 0;
  const enemyCount = enemyInfo.length;
  const lateGame = timeLeftSec <= 28 || enemyCount <= 4;
  // 判定残局保命锁：极低血量，或者残局已领跑且血量不充裕时，全力找全遮挡掩体保名次
  const leadingInLate = lateGame && (myKills > maxEnemyKills || (myKills === maxEnemyKills && myHp >= maxEnemyHpAtTopKills + 14));
  const survivalLock =
    (myHp <= 30 && enemyCount >= 2) ||
    (myHp <= 44 && enemyCount >= 3 && exposedNowCount >= 2) ||
    (lateGame && timeLeftSec <= 16 && leadingInLate && myHp <= 60);

  // =========================================================================
  // 4. 敌方子弹轨迹预测与紧急威胁提取
  // =========================================================================
  const threatSegs = [];
  const bullets = state.bullets || [];
  const urgentBullets = [];

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    if (!cfg.friendlyFire && b.team && self.team && b.team === self.team) continue;
    const bSpd = hypot(b.vx || 0, b.vy || 0);
    if (bSpd < 1) continue;
    const maxSec = Math.min(b.life != null ? b.life : cfg.bulletLifeSec, 1.75);
    if (maxSec <= 0) continue;
    const dNow = hypot(b.x - self.x, b.y - self.y);
    if (dNow > maxSec * bSpd + 160) continue;

    const remB = Math.max(0, (b.maxBounces != null ? b.maxBounces : cfg.bounces) - (b.bounces || 0));
    const segs = traceBulletSegments(b.x, b.y, b.vx, b.vy, maxSec, remB, 8);
    const dmg = b.damage != null ? b.damage : cfg.damage;
    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      s.dmg = dmg;
      threatSegs.push(s);

      const rx = self.x - s.x0;
      const ry = self.y - s.y0;
      const segDur = s.t1 - s.t0;
      if (segDur > 1e-4) {
        const v2 = s.vx * s.vx + s.vy * s.vy;
        const dtC = clamp((rx * s.vx + ry * s.vy) / (v2 + 1e-9), 0, segDur);
        const px = s.x0 + s.vx * dtC;
        const py = s.y0 + s.vy * dtC;
        const dMin = hypot(self.x - px, self.y - py);
        const tHit = s.t0 + dtC;
        if (dMin < cfg.tankRadius + cfg.bulletRadius + 56 && tHit < 1.1) {
          urgentBullets.push({ seg: s, tHit, dMin });
        }
      }
    }
  }
  urgentBullets.sort((a, b) => a.tHit - b.tHit);
  const hasUrgentThreat = urgentBullets.length > 0 && urgentBullets[0].tHit < 0.78;

  // =========================================================================
  // 5. 轻量二叉堆 A* 寻路
  // =========================================================================
  function cellIdx(c, r) {
    return r * COLS + c;
  }

  function findNearestWalkable(c0, r0) {
    c0 = clamp(c0, 0, COLS - 1);
    r0 = clamp(r0, 0, ROWS - 1);
    if (!isSolid(grid[r0][c0])) return { c: c0, r: r0 };
    for (let rad = 1; rad <= 4; rad++) {
      let best = null;
      let bestD = 999;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c0 + dc;
          const nr = r0 + dr;
          if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && !isSolid(grid[nr][nc])) {
            const d = dc * dc + dr * dr;
            if (d < bestD) {
              bestD = d;
              best = { c: nc, r: nr };
            }
          }
        }
      }
      if (best) return best;
    }
    return { c: c0, r: r0 };
  }

  function computePathAStar(sx, sy, gx, gy) {
    const sc = clamp(Math.floor(sx / TS), 0, COLS - 1);
    const sr = clamp(Math.floor(sy / TS), 0, ROWS - 1);
    const goalCell = findNearestWalkable(Math.floor(gx / TS), Math.floor(gy / TS));
    const gc = goalCell.c;
    const gr = goalCell.r;

    if (sc === gc && sr === gr) {
      return [{ x: gx, y: gy }];
    }

    const total = COLS * ROWS;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int16Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const startId = cellIdx(sc, sr);
    const goalId = cellIdx(gc, gr);
    gScore[startId] = 0;

    const heapNode = [];
    const heapF = [];
    function heapPush(node, f) {
      let i = heapNode.length;
      heapNode.push(node);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapNode[i] = heapNode[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapNode[i] = node;
      heapF[i] = f;
    }
    function heapPop() {
      const top = heapNode[0];
      const lastNode = heapNode.pop();
      const lastF = heapF.pop();
      if (heapNode.length > 0) {
        let i = 0;
        const n = heapNode.length;
        while (true) {
          const l = i * 2 + 1;
          const r = l + 1;
          let smallest = i;
          if (l < n && heapF[l] < (smallest === i ? lastF : heapF[smallest])) smallest = l;
          if (r < n && heapF[r] < (smallest === i ? lastF : heapF[smallest])) smallest = r;
          if (smallest === i) break;
          heapNode[i] = heapNode[smallest];
          heapF[i] = heapF[smallest];
          i = smallest;
        }
        heapNode[i] = lastNode;
        heapF[i] = lastF;
      }
      return top;
    }

    heapPush(startId, hypot(gc - sc, gr - sr) * 0.72);

    const DIRS = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
    ];

    let found = false;
    while (heapNode.length > 0) {
      const cur = heapPop();
      if (cur === goalId) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cc = cur % COLS;
      const cr = (cur - cc) / COLS;
      const curG = gScore[cur];

      for (let k = 0; k < 8; k++) {
        const dc = DIRS[k][0];
        const dr = DIRS[k][1];
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        const nt = grid[nr][nc];
        if (nt === STEEL || nt === BRICK) continue;
        if (dc !== 0 && dr !== 0) {
          if (isSolid(grid[cr][nc]) || isSolid(grid[nr][cc])) continue;
        }
        const nid = cellIdx(nc, nr);
        if (closed[nid]) continue;

        let tileCost = 1.0;
        if (nt === MUD) tileCost = 1.9;
        else if (nt === BOOST) tileCost = 0.72;

        let wallAdj = 0;
        if (nc === 0 || isSolid(grid[nr][nc - 1])) wallAdj++;
        if (nc === COLS - 1 || isSolid(grid[nr][nc + 1])) wallAdj++;
        if (nr === 0 || isSolid(grid[nr - 1][nc])) wallAdj++;
        if (nr === ROWS - 1 || isSolid(grid[nr + 1][nc])) wallAdj++;
        if (wallAdj >= 2) tileCost += 0.14;

        if (zone.active) {
          const wx = nc * TS + TS * 0.5;
          const wy = nr * TS + TS * 0.5;
          const dz = hypot(wx - zone.x, wy - zone.y);
          if (dz > zone.radius - cfg.tankRadius - 12) {
            tileCost += 3.8;
          }
        }

        const tentative = curG + DIRS[k][2] * tileCost;
        if (tentative < gScore[nid]) {
          gScore[nid] = tentative;
          cameFrom[nid] = cur;
          heapPush(nid, tentative + hypot(gc - nc, gr - nr) * 0.72);
        }
      }
    }

    if (!found) {
      return [{ x: gx, y: gy }];
    }

    const rev = [];
    let cur = goalId;
    while (cur !== -1 && cur !== startId) {
      const cc = cur % COLS;
      const cr = (cur - cc) / COLS;
      rev.push({ x: cc * TS + TS * 0.5, y: cr * TS + TS * 0.5 });
      cur = cameFrom[cur];
    }
    rev.reverse();
    if (rev.length > 0 && !circleHitsSolid(gx, gy, cfg.tankRadius + 0.5)) {
      rev[rev.length - 1] = { x: gx, y: gy };
    }
    return rev;
  }

  function getNavWaypoint(goalX, goalY) {
    const directDist = hypot(goalX - self.x, goalY - self.y);
    if (directDist < 140 && hasClearCirclePath(self.x, self.y, goalX, goalY, cfg.tankRadius + 1.2)) {
      return { x: goalX, y: goalY };
    }

    const gc = clamp(Math.floor(goalX / TS), 0, COLS - 1);
    const gr = clamp(Math.floor(goalY / TS), 0, ROWS - 1);
    const cache = memory.pathCache;
    let pts;
    if (
      cache &&
      cache.gc === gc &&
      cache.gr === gr &&
      nowTick - cache.tick < 10 &&
      cache.pts &&
      cache.pts.length > 0
    ) {
      pts = cache.pts;
    } else {
      pts = computePathAStar(self.x, self.y, goalX, goalY);
      memory.pathCache = { gc, gr, tick: nowTick, pts };
    }

    while (pts.length > 1 && hypot(pts[0].x - self.x, pts[0].y - self.y) < 16) {
      pts.shift();
    }

    let chosen = pts[0] || { x: goalX, y: goalY };
    const maxLook = Math.min(pts.length, 5);
    for (let i = maxLook - 1; i >= 1; i--) {
      if (hasClearCirclePath(self.x, self.y, pts[i].x, pts[i].y, cfg.tankRadius + 1.4)) {
        chosen = pts[i];
        break;
      }
    }
    return chosen;
  }

  // =========================================================================
  // 6. 宏观战术决策（保圈 / 积极抢道具 / 多敌掩体防集火 / 残局保名次）
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const futureZoneR = zone.active
    ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * 2.4 : 0))
    : 2000;
  const safeZoneR = Math.max(24, futureZoneR - cfg.tankRadius - 20);
  const hardZoneR = zone.active ? Math.max(20, zone.radius - cfg.tankRadius - 8) : 2000;

  // 评估某点的敌人近距围剿与多线暴露危险度
  function evalSpotExposureAndCrowd(px, py) {
    let crowdRisk = 0;
    let closeCnt = 0;
    let exposedCnt = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const d = hypot(px - ei.e.x, py - ei.e.y);
      if (d < 280) {
        closeCnt++;
        crowdRisk += (280 - d) * 0.22;
      }
      if (d < 150) {
        crowdRisk += (150 - d) * 0.55;
      }
      if (d < 680 && hasFastLOS(px, py, ei.e.x, ei.e.y)) {
        exposedCnt++;
      }
    }
    if (closeCnt >= 2) crowdRisk += (closeCnt - 1) * 44;
    return { crowdRisk, exposedCnt };
  }

  // 选择主要战术关注目标
  let primaryThreat = null;
  let bestFocusScore = -1e9;
  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    let s = 260 - ei.dist * 0.34;
    if (ei.effHp <= cfg.damage * 1.1) s += 145;
    else if (ei.effHp <= cfg.damage * 2.1) s += 80;
    if (ei.los.clear) s += 45;
    if (ei.aimingAtMe) s += 38;
    if (lateGame && ((ei.e.kills || 0) > myKills || ((ei.e.kills || 0) === myKills && (ei.e.hp || 0) >= myHp))) {
      s += 42;
    }
    if (ei.e.shield > 0) s -= 15;
    if (s > bestFocusScore) {
      bestFocusScore = s;
      primaryThreat = ei;
    }
  }

  // 道具评分重构：精准判断需求与对手真实竞争意图，扭转道具赤字
  let bestPickup = null;
  let bestPickupScore = -1e9;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);
    const dZone = hypot(p.x - zone.x, p.y - zone.y);
    // 允许极近或未来圈内道具，避免出圈吃毒
    const arrivalSec = dMe / cfg.tankSpeed;
    const zoneRAtArrival = zone.active
      ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (arrivalSec + 1.0) : 0))
      : 2000;
    if (zone.active && dZone > zoneRAtArrival - cfg.tankRadius - 4 && dMe > 70) continue;

    let base = 0;
    if (p.type === 'heal') {
      const missing = myMaxHp - myHp;
      if (missing < 12) {
        // 满血绝不专门抢中路维修包，极近顺路才吃（断对手补给）
        base = dMe < 72 ? 42 : -100;
      } else {
        base = 115 + (missing / myMaxHp) * 140 + (myHp <= 58 ? 55 : 0) + (myHp <= 36 ? 70 : 0);
      }
    } else if (p.type === 'shield') {
      if ((self.shield || 0) > 0) {
        base = -100;
      } else {
        base = 162 + (hpRatio < 0.75 ? 24 : 0) + (lateGame ? 26 : 0);
      }
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.5 ? 20 : (148 + (hpRatio > 0.6 ? 18 : 0));
    }

    if (base <= 0) continue;

    // 真实竞争评估：忽略没需求或背向移动的对手
    let genuineRivalCloser = false;
    let closeHostiles = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      const e = ei.e;
      const ed = hypot(p.x - e.x, p.y - e.y);
      if (ed < 175) closeHostiles++;

      // 判断对手是否真需要这个道具
      let rivalWants = true;
      if (p.type === 'heal' && (e.hp || 0) >= (e.maxHp || cfg.maxHp) - 10) rivalWants = false;
      if (p.type === 'shield' && (e.shield || 0) > 0) rivalWants = false;
      if (!rivalWants) continue;

      // 判断对手是否在朝道具靠近
      const toPx = p.x - e.x;
      const toPy = p.y - e.y;
      const approachSpd = ed > 1 ? ((e.vx || 0) * toPx + (e.vy || 0) * toPy) / ed : 0;
      if (ed < 65 && dMe > 180) {
        genuineRivalCloser = true;
      } else if (ed + 70 < dMe && approachSpd > 28) {
        genuineRivalCloser = true;
      }
    }

    let score = base - dMe * 0.115;
    if (genuineRivalCloser) score -= 72;
    if (closeHostiles >= 2 && !(p.type === 'heal' && myHp <= 44)) {
      score -= (closeHostiles - 1) * 32;
    }
    if (survivalLock && closeHostiles >= 1 && p.type === 'rapid') {
      score -= 100; // 极残血时不冒死抢极速，只抢回血和护盾
    }
    if (nowTick < 220 && p.type === 'heal' && myHp >= myMaxHp - 10) {
      score -= 130; // 开局满血不进中路维修包绞肉机
    }

    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  let macroGoalX = zone.x;
  let macroGoalY = zone.y;
  let chasingPickup = false;

  // 优先级 1：出圈或极临近毒圈 -> 立刻向圈内转移
  if (zone.active && distToZoneCenter > safeZoneR + 10) {
    const dirIn = Math.atan2(zone.y - self.y, zone.x - self.x);
    const targetDistFromCenter = Math.max(0, safeZoneR - 48);
    macroGoalX = zone.x - Math.cos(dirIn) * targetDistFromCenter;
    macroGoalY = zone.y - Math.sin(dirIn) * targetDistFromCenter;
    if (bestPickup && bestPickupScore > 45 && hypot(bestPickup.x - zone.x, bestPickup.y - zone.y) < safeZoneR) {
      macroGoalX = bestPickup.x;
      macroGoalY = bestPickup.y;
      chasingPickup = true;
    }
  } else if (hill.active && (!bestPickup || bestPickupScore < 95)) {
    macroGoalX = hill.x;
    macroGoalY = hill.y;
  } else if (bestPickup && bestPickupScore > 26) {
    // 优先级 2：高价值道具积极争抢
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (primaryThreat) {
    // 优先级 3：多敌视野隔离 + 控距拉扯 + 掩体伸缩
    const te = primaryThreat.e;
    const killMode = !survivalLock && primaryThreat.effHp <= cfg.damage * 2.05 && hpRatio > 0.45;
    const idealDist = survivalLock ? 460 : killMode ? 210 : (enemyCount >= 5 ? 350 : 285);
    const needPeek = (self.cooldown || 0) <= 0.24 && !survivalLock;

    if (nowTick - memory.lastStrafeFlip > 105) {
      memory.strafeSign = -memory.strafeSign;
      memory.lastStrafeFlip = nowTick;
    }

    const candSpots = [];
    // 围绕主威胁采弧线拉扯点
    const baseAng = Math.atan2(self.y - te.y, self.x - te.x);
    const offsets = [0, 0.52 * memory.strafeSign, -0.52 * memory.strafeSign, 1.15 * memory.strafeSign];
    for (let i = 0; i < offsets.length; i++) {
      const a = baseAng + offsets[i];
      candSpots.push({
        x: clamp(te.x + Math.cos(a) * idealDist, TS, W - TS),
        y: clamp(te.y + Math.sin(a) * idealDist, TS, H - TS),
      });
    }
    // 围绕自身两圈采样（近圈 115px 找快速掩体，外圈 220px 找残局转移点）
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TWO_PI + 0.2;
      candSpots.push({
        x: clamp(self.x + Math.cos(a) * 115, TS, W - TS),
        y: clamp(self.y + Math.sin(a) * 115, TS, H - TS),
      });
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TWO_PI + 0.5;
      candSpots.push({
        x: clamp(self.x + Math.cos(a) * 215, TS, W - TS),
        y: clamp(self.y + Math.sin(a) * 215, TS, H - TS),
      });
    }

    let bestSpotScore = -1e9;
    let bestSpot = { x: zone.x, y: zone.y };
    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 2)) continue;
      const dz = hypot(sp.x - zone.x, sp.y - zone.y);
      if (zone.active && dz > safeZoneR) continue;

      let sc = 0;
      const dToTarget = hypot(sp.x - te.x, sp.y - te.y);
      const dToSelf = hypot(sp.x - self.x, sp.y - self.y);
      sc -= Math.abs(dToTarget - idealDist) * (survivalLock ? 0.14 : 0.25);
      sc -= dToSelf * 0.08;

      const exp = evalSpotExposureAndCrowd(sp.x, sp.y);
      sc -= exp.crowdRisk * (survivalLock ? 1.8 : 1.05);

      // 严禁交叉火力暴露（同时暴露给 2 个及以上敌人重罚）
      if (survivalLock) {
        if (exp.exposedCnt === 0) sc += 145;
        else sc -= exp.exposedCnt * 115;
      } else {
        if (exp.exposedCnt >= 2) {
          sc -= (exp.exposedCnt - 1) * 92;
        }
        const canSeePrimary = hasFastLOS(sp.x, sp.y, te.x, te.y);
        if (needPeek) {
          sc += canSeePrimary ? 38 : -16;
        } else {
          sc += canSeePrimary ? -18 : 34;
        }
      }

      // 防止主动选在无退路的墙角死胡同
      const freeDirs = evalEscapeClearance(sp.x, sp.y);
      if (freeDirs <= 1) sc -= 85;
      else if (freeDirs === 2) sc -= 22;

      if (zone.active) {
        sc -= Math.max(0, dz - safeZoneR * 0.72) * 0.28;
      }

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 65;
      else if (t === BOOST) sc += 20;

      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  } else {
    macroGoalX = zone.x;
    macroGoalY = zone.y;
  }

  const navPoint = getNavWaypoint(macroGoalX, macroGoalY);

  // =========================================================================
  // 7. 真实底盘运动学 DWA（躲交叉弹 + 防进死角 + 躲枪线 + 保圈 + 赶路）
  // =========================================================================
  const myCurAngle = self.angle || 0;
  const navAngle = Math.atan2(navPoint.y - self.y, navPoint.x - self.x);
  const candAngles = [];

  for (let i = 0; i < 16; i++) {
    candAngles.push((i / 16) * TWO_PI - PI);
  }
  candAngles.push(navAngle);
  // 显式加入当前底盘最快瞬时起步角（直进/直倒及微偏角）
  candAngles.push(myCurAngle);
  candAngles.push(wrapAngle(myCurAngle + PI));
  candAngles.push(wrapAngle(myCurAngle + 0.35));
  candAngles.push(wrapAngle(myCurAngle - 0.35));
  candAngles.push(wrapAngle(myCurAngle + PI + 0.35));
  candAngles.push(wrapAngle(myCurAngle + PI - 0.35));

  // 为最多 2 颗最紧急炮弹加入精准垂直左右侧闪角
  const urgentN = Math.min(2, urgentBullets.length);
  for (let u = 0; u < urgentN; u++) {
    const ub = urgentBullets[u].seg;
    const bAng = Math.atan2(ub.vy, ub.vx);
    candAngles.push(wrapAngle(bAng + PI * 0.5));
    candAngles.push(wrapAngle(bAng - PI * 0.5));
  }

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    const hitR = cfg.tankRadius + cfg.bulletRadius + 4.5;
    const warnR = hitR + 22;
    let totalRisk = 0;

    for (let s = 0; s < threatSegs.length; s++) {
      const b = threatSegs[s];
      let minSegRisk = 0;
      for (let p = 0; p < pts.length - 1; p++) {
        const p0 = pts[p];
        const p1 = pts[p + 1];
        const ta = p0.t > b.t0 ? p0.t : b.t0;
        const tb = p1.t < b.t1 ? p1.t : b.t1;
        if (ta > tb + 1e-5) continue;

        const segDt = p1.t - p0.t;
        const mvx = segDt > 1e-5 ? (p1.x - p0.x) / segDt : 0;
        const mvy = segDt > 1e-5 ? (p1.y - p0.y) / segDt : 0;

        const sx = p0.x + mvx * (ta - p0.t);
        const sy = p0.y + mvy * (ta - p0.t);
        const bx = b.x0 + b.vx * (ta - b.t0);
        const by = b.y0 + b.vy * (ta - b.t0);

        const rx = sx - bx;
        const ry = sy - by;
        const rvx = mvx - b.vx;
        const rvy = mvy - b.vy;
        const rv2 = rvx * rvx + rvy * rvy;
        const dtC = rv2 > 1e-7 ? clamp(-(rx * rvx + ry * rvy) / rv2, 0, tb - ta) : 0;
        const dx = rx + rvx * dtC;
        const dy = ry + rvy * dtC;
        const dMin = hypot(dx, dy);
        const tHit = ta + dtC;

        if (dMin < hitR) {
          const r = (10500 + (hitR - dMin) * 300) * (b.dmg / 14) / (0.20 + tHit);
          if (r > minSegRisk) minSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 850 * (b.dmg / 14) / (0.28 + tHit);
          if (r > minSegRisk) minSegRisk = r;
        }
      }
      totalRisk += minSegRisk;
    }
    return totalRisk;
  }

  // 5 步真实底盘角速度与前/倒车积分（覆盖 0.86s，近距 0.08s 细粒度，兼顾中远距提前变线）
  const SIM_DTS = [0.08, 0.12, 0.16, 0.22, 0.28];
  const distToNavNow = hypot(navPoint.x - self.x, navPoint.y - self.y);

  function evaluateMotionCandidate(dirAngle, isStop) {
    let x = self.x;
    let y = self.y;
    let ang = myCurAngle;
    let t = 0;
    const pts = [{ x, y, t: 0 }];
    let blockedCount = 0;
    let mudSteps = 0;
    let boostSteps = 0;

    // 决定该候选方向的实际行驶档位（与执行器滞后规则一致）
    let useRev = memory.reverseMode;
    if (!isStop) {
      const fErr = Math.abs(wrapAngle(dirAngle - myCurAngle));
      const rErr = Math.abs(wrapAngle(dirAngle - (myCurAngle + PI)));
      if (useRev) {
        if (fErr + 0.26 < rErr) useRev = false;
      } else {
        if (rErr + 0.26 < fErr) useRev = true;
      }
    }

    for (let i = 0; i < SIM_DTS.length; i++) {
      const dtStep = SIM_DTS[i];
      if (!isStop) {
        const targetChassisAng = useRev ? wrapAngle(dirAngle + PI) : dirAngle;
        const err = wrapAngle(targetChassisAng - ang);
        const maxTurn = cfg.chassisTurnRate * dtStep;
        const turnDelta = clamp(err, -maxTurn, maxTurn);
        const midAng = ang + turnDelta * 0.5;
        ang = wrapAngle(ang + turnDelta);

        const absErr = Math.abs(err);
        let speedMag = 1.0;
        if (absErr > 1.25) speedMag = 0.0;
        else if (absErr > 0.55) speedMag = Math.cos(absErr);

        const scale = tileSpeedScaleAt(x, y);
        if (scale < 0.8) mudSteps++;
        else if (scale > 1.2) boostSteps++;

        const moveDir = useRev ? midAng + PI : midAng;
        const spd = cfg.tankSpeed * scale * speedMag;
        const res = stepTankSlide(x, y, Math.cos(moveDir) * spd, Math.sin(moveDir) * spd, dtStep, cfg.tankRadius + 0.3);
        x = res.x;
        y = res.y;
        if (res.blocked) blockedCount++;
      } else {
        const scale = tileSpeedScaleAt(x, y);
        if (scale < 0.8) mudSteps++;
      }
      t += dtStep;
      pts.push({ x, y, t });
    }

    let score = 0;
    // 1. 子弹 CPA 躲避（绝对最高优）
    score -= evalTrajectoryBulletRisk(pts);

    // 2. 安全区约束
    if (zone.active) {
      const dzEnd = hypot(x - zone.x, y - zone.y);
      const dzMid = hypot(pts[2].x - zone.x, pts[2].y - zone.y);
      if (dzEnd > hardZoneR) {
        score -= 2000 + (dzEnd - hardZoneR) * 48;
      } else if (dzEnd > safeZoneR) {
        score -= (dzEnd - safeZoneR) * 20;
      }
      if (distToZoneCenter > safeZoneR) {
        score += (distToZoneCenter - dzEnd) * 15;
      }
      if (dzMid > hardZoneR) {
        score -= 550;
      }
    }

    // 3. 敌方预瞄枪线规避 + 防近身贴脸
    let closeEnemiesEnd = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);

      const minKeep = (!survivalLock && ei.effHp <= cfg.damage * 1.4 && hpRatio > 0.48) ? 80 : 145;
      if (dEnd < minKeep) {
        score -= (minKeep - dEnd) * 3.5;
      }
      if (dEnd < cfg.tankRadius * 2 + 12) {
        score -= 380;
      }
      if (dEnd < 270) closeEnemiesEnd++;

      if (ei.aimingAtMe) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 720) {
          const perp = Math.abs(vx * ty - vy * tx);
          if (perp < cfg.tankRadius + 26) {
            score -= (cfg.tankRadius + 26 - perp) * 9.5;
          }
        }
      }
    }

    // 4. 防进墙角死胡同惩罚（避免躲弹退到无路可走的口袋）
    if (threatSegs.length > 0 || closeEnemiesEnd > 0 || survivalLock) {
      const freeDirs = evalEscapeClearance(x, y);
      if (freeDirs <= 1) score -= 180;
      else if (freeDirs === 2) score -= 42;
    }

    // 5. 导航向目标推进（有紧急子弹时主动降权让位给躲弹）
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    const navWeight = hasUrgentThreat ? 0.95 : (chasingPickup ? 2.85 : 2.35);
    score += navGain * navWeight;

    // 6. 碰撞与地形代价
    score -= blockedCount * 75;
    score -= mudSteps * 20;
    score += boostSteps * 10;

    // 7. 惯性平滑（非紧急躲弹时防止左右抖动）
    if (!isStop) {
      if (!hasUrgentThreat) {
        const diffPrev = Math.abs(wrapAngle(dirAngle - memory.lastMoveAngle));
        score -= diffPrev * 6.5;
      }
    } else {
      score -= distToNavNow > 24 ? 36 : 5;
    }

    return score;
  }

  let bestMotionScore = evaluateMotionCandidate(0, true);
  let bestIsStop = true;
  let bestMoveAngle = memory.lastMoveAngle;

  for (let i = 0; i < candAngles.length; i++) {
    const a = candAngles[i];
    const sc = evaluateMotionCandidate(a, false);
    if (sc > bestMotionScore) {
      bestMotionScore = sc;
      bestIsStop = false;
      bestMoveAngle = a;
    }
  }

  // =========================================================================
  // 8. 卡墙检测与自动脱困
  // =========================================================================
  memory.posHist.push({ x: self.x, y: self.y });
  if (memory.posHist.length > 20) memory.posHist.shift();

  if (memory.unstuckTicks > 0) {
    memory.unstuckTicks--;
    bestIsStop = false;
    bestMoveAngle = memory.unstuckAngle;
  } else if (!bestIsStop && memory.posHist.length >= 18) {
    const oldP = memory.posHist[0];
    const moved = hypot(self.x - oldP.x, self.y - oldP.y);
    if (moved < 6) {
      memory.stuckTicks++;
    } else {
      memory.stuckTicks = 0;
    }
    if (memory.stuckTicks >= 12) {
      memory.stuckTicks = 0;
      memory.pathCache = null;
      let bestFreeAng = wrapAngle(myCurAngle + PI);
      let bestFreeDist = -1;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TWO_PI - PI;
        let d = 0;
        for (let step = 10; step <= 60; step += 10) {
          if (circleHitsSolid(self.x + Math.cos(a) * step, self.y + Math.sin(a) * step, cfg.tankRadius + 1)) break;
          d = step;
        }
        if (d > bestFreeDist) {
          bestFreeDist = d;
          bestFreeAng = a;
        }
      }
      memory.unstuckAngle = bestFreeAng;
      memory.unstuckTicks = 15;
      bestMoveAngle = bestFreeAng;
    }
  }

  // =========================================================================
  // 9. 双向驾驶控制器（前进 / 倒车带滞后切换）
  // =========================================================================
  let moveCmd = 0;
  let turnCmd = 0;

  if (!bestIsStop) {
    memory.lastMoveAngle = bestMoveAngle;
    const fwdErr = wrapAngle(bestMoveAngle - myCurAngle);
    const revErr = wrapAngle(bestMoveAngle - (myCurAngle + PI));
    const absFwd = Math.abs(fwdErr);
    const absRev = Math.abs(revErr);

    if (memory.reverseMode) {
      if (absFwd + 0.26 < absRev) memory.reverseMode = false;
    } else {
      if (absRev + 0.26 < absFwd) memory.reverseMode = true;
    }

    const activeErr = memory.reverseMode ? revErr : fwdErr;
    const absErr = Math.abs(activeErr);
    turnCmd = clamp(activeErr / (cfg.chassisTurnRate * 0.14), -1, 1);

    let speedMag = 1.0;
    if (absErr > 1.25) speedMag = 0.0;
    else if (absErr > 0.55) speedMag = Math.cos(absErr);

    if (threatSegs.length === 0 && distToNavNow < 22 && !chasingPickup) {
      speedMag *= clamp(distToNavNow / 22, 0.25, 1);
    }

    moveCmd = memory.reverseMode ? -speedMag : speedMag;
  }

  // =========================================================================
  // 10. 火控系统（沿墙滑动预测 + 实际炮口射线复验 + 精确反弹炮 + 残局压制）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  // 沿墙滑动目标位置预测
  function predictTargetAtTime(ei, t) {
    const e = ei.e;
    const vx = ei.svx;
    const vy = ei.svy;
    const vSpd = hypot(vx, vy);
    if (vSpd < 8 || t <= 0.01) {
      return { x: e.x, y: e.y, t: Math.max(0, t) };
    }
    const leadScale = clamp(ei.stability * (1 - clamp((t - 0.52) * 0.42, 0, 0.42)), 0.36, 1.0);
    const pvx = vx * leadScale;
    const pvy = vy * leadScale;
    const eRad = (e.radius || cfg.tankRadius) * 0.92;
    const steps = t > 0.35 ? 4 : 2;
    const stepDt = t / steps;
    let px = e.x;
    let py = e.y;
    for (let s = 0; s < steps; s++) {
      const res = stepTankSlide(px, py, pvx, pvy, stepDt, eRad);
      px = res.x;
      py = res.y;
    }
    return { x: px, y: py, t };
  }

  function predictTargetPos(ei, extraDist) {
    const e = ei.e;
    const bSpd = cfg.bulletSpeed;
    const d0 = hypot(e.x - self.x, e.y - self.y) + (extraDist || 0);
    let t = Math.max(0, (d0 - cfg.muzzleDist) / bSpd);
    let pred = { x: e.x, y: e.y, t };
    for (let it = 0; it < 2; it++) {
      pred = predictTargetAtTime(ei, t);
      const d = hypot(pred.x - self.x, pred.y - self.y) + (extraDist || 0);
      t = Math.max(0, (d - cfg.muzzleDist) / bSpd);
    }
    return predictTargetAtTime(ei, t);
  }

  function hitsAllyOnSegment(x0, y0, x1, y1) {
    if (allies.length === 0) return false;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) return false;
    for (let i = 0; i < allies.length; i++) {
      const al = allies[i];
      const f = clamp(((al.x - x0) * dx + (al.y - y0) * dy) / len2, 0, 1);
      const cx = x0 + dx * f;
      const cy = y0 + dy * f;
      if (hypot(al.x - cx, al.y - cy) < (al.radius || cfg.tankRadius) + cfg.bulletRadius + 4) {
        return true;
      }
    }
    return false;
  }

  // 一跳反弹求解（镜像法 + 精确折线飞行时间二次校正 + 真实物理复验）
  function findBankShot(ei) {
    if (cfg.bounces < 1) return null;
    const segs = memory.steelSegs;
    if (!segs || segs.length === 0) return null;

    const e = ei.e;
    const eRad = e.radius || cfg.tankRadius;
    const roughPred = predictTargetPos(ei, 110);
    if (roughPred.t > 1.48) return null;

    let bestBank = null;
    let bestBankDist = 1e9;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];

      // 最多做 2 次迭代：第 1 次用粗预测算折线距离，第 2 次用真实折线时间校正目标位置
      let tx = roughPred.x;
      let ty = roughPred.y;
      let ix = 0;
      let iy = 0;
      let pathDist = 1e9;
      let validGeom = false;

      for (let iter = 0; iter < 2; iter++) {
        let mx, my;
        if (s.axis === 'h') {
          if ((self.y - s.coord) * s.ny <= 8 || (ty - s.coord) * s.ny <= 8) {
            validGeom = false;
            break;
          }
          mx = tx;
          my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) {
            validGeom = false;
            break;
          }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.04 || f >= 0.96) {
            validGeom = false;
            break;
          }
          ix = self.x + (mx - self.x) * f;
          iy = s.coord;
          // 离墙角端点留足 8px 余量，避免擦角弹飞
          if (ix < s.min + 8 || ix > s.max - 8) {
            validGeom = false;
            break;
          }
        } else {
          if ((self.x - s.coord) * s.nx <= 8 || (tx - s.coord) * s.nx <= 8) {
            validGeom = false;
            break;
          }
          mx = 2 * s.coord - tx;
          my = ty;
          const denom = mx - self.x;
          if (Math.abs(denom) < 1e-3) {
            validGeom = false;
            break;
          }
          const f = (s.coord - self.x) / denom;
          if (f <= 0.04 || f >= 0.96) {
            validGeom = false;
            break;
          }
          ix = s.coord;
          iy = self.y + (my - self.y) * f;
          if (iy < s.min + 8 || iy > s.max - 8) {
            validGeom = false;
            break;
          }
        }

        const seg1Dist = hypot(ix - self.x, iy - self.y);
        if (seg1Dist < 26) {
          validGeom = false;
          break;
        }
        pathDist = seg1Dist + hypot(tx - ix, ty - iy);
        if (pathDist > 580 || pathDist >= bestBankDist) {
          validGeom = false;
          break;
        }
        validGeom = true;
        if (iter === 0) {
          const exactT = Math.max(0, (pathDist - cfg.muzzleDist) / cfg.bulletSpeed);
          const refined = predictTargetAtTime(ei, exactT);
          tx = refined.x;
          ty = refined.y;
        }
      }

      if (!validGeom) continue;

      const aim = Math.atan2(iy - self.y, ix - self.x);
      const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
      const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius) !== 0) continue;

      const simSegs = traceBulletSegments(
        muzX,
        muzY,
        Math.cos(aim) * cfg.bulletSpeed,
        Math.sin(aim) * cfg.bulletSpeed,
        pathDist / cfg.bulletSpeed + 0.14,
        1,
        5
      );
      if (simSegs.length < 2) continue;

      const seg1 = simSegs[0];
      const seg2 = simSegs[1];
      if (hitsAllyOnSegment(seg1.x0, seg1.y0, seg1.x1, seg1.y1)) continue;
      if (hitsAllyOnSegment(seg2.x0, seg2.y0, seg2.x1, seg2.y1)) continue;

      const sdx = seg2.x1 - seg2.x0;
      const sdy = seg2.y1 - seg2.y0;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1) continue;
      const fHit = clamp(((tx - seg2.x0) * sdx + (ty - seg2.y0) * sdy) / slen2, 0, 1);
      const hx = seg2.x0 + sdx * fHit;
      const hy = seg2.y0 + sdy * fHit;
      if (hypot(tx - hx, ty - hy) <= eRad - 2.5) {
        bestBankDist = pathDist;
        bestBank = { aimAngle: aim, dist: pathDist, predT: pathDist / cfg.bulletSpeed };
      }
    }
    return bestBank;
  }

  let bestShot = null;
  let bestShotScore = -1e9;
  const bankCandidates = [];

  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    const e = ei.e;
    const pred = predictTargetPos(ei, 0);
    const aim = Math.atan2(pred.y - self.y, pred.x - self.x);
    const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
    const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
    const muzzleClear = bulletHitKind(muzX, muzY, cfg.bulletRadius) === 0;
    const ray = muzzleClear
      ? raycastLine(muzX, muzY, pred.x, pred.y, cfg.bulletRadius)
      : { clear: false, hitBrick: false, hitSteel: true };

    const isLeaderRival =
      lateGame &&
      ((e.kills || 0) > myKills || ((e.kills || 0) === myKills && (e.hp || 0) >= myHp));

    if (ray.clear && !hitsAllyOnSegment(muzX, muzY, pred.x, pred.y)) {
      const angDiff = Math.abs(wrapAngle(aim - curTurret));
      const predDist = hypot(pred.x - self.x, pred.y - self.y);
      let sc = 245 - predDist * 0.29;
      if (ei.effHp <= cfg.damage * 1.05) sc += 225;
      else if (ei.effHp <= cfg.damage * 2.05) sc += 100;
      if (isLeaderRival) sc += 62;
      sc += ei.stability * 48;
      if (ei.inMud) sc += 44;
      if (ei.aimingAtMe && ei.dist < 420) sc += 52;
      if (e.shield > 0) sc -= 14;
      sc -= angDiff * 48;
      if (memory.lastTargetId === ei.id) sc += 18;
      if (predDist > 520 && ei.stability < 0.62) sc -= 75;

      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'direct',
          targetId: ei.id,
          aimAngle: aim,
          dist: predDist,
          targetRad: e.radius || cfg.tankRadius,
          stability: ei.stability,
          effHp: ei.effHp,
          inMud: ei.inMud,
          isLeaderRival,
        };
      }
    } else if (ray.hitBrick && ei.dist < 300 && ray.brickHp <= 2 && ray.brickDist < 220) {
      const sc = 42 - ei.dist * 0.1 - ray.brickHp * 18;
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'brick',
          targetId: ei.id,
          aimAngle: aim,
          dist: ray.brickDist,
          targetRad: TS * 0.35,
          stability: 1,
          effHp: ei.effHp,
          inMud: false,
          isLeaderRival,
        };
      }
    } else if (ei.dist < 500) {
      bankCandidates.push(ei);
    }
  }

  // 当无高优直射，或存在可反弹收割的残血/近距对手时，计算钢墙反弹炮
  const needBankCheck =
    cfg.bounces >= 1 &&
    bankCandidates.length > 0 &&
    (!bestShot || bestShot.kind === 'brick' || (bestShotScore < 210 && (self.cooldown || 0) < 0.38));

  if (needBankCheck) {
    bankCandidates.sort((a, b) => (a.effHp - b.effHp) * 2.2 + (a.dist - b.dist) * 0.45);
    const maxCheck = Math.min(3, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const ei = bankCandidates[i];
      const bk = findBankShot(ei);
      if (bk) {
        const angDiff = Math.abs(wrapAngle(bk.aimAngle - curTurret));
        const isLeaderRival =
          lateGame &&
          ((ei.e.kills || 0) > myKills || ((ei.e.kills || 0) === myKills && (ei.e.hp || 0) >= myHp));
        let sc = 182 - bk.dist * 0.24 - angDiff * 34;
        if (ei.effHp <= cfg.damage * 1.05) sc += 205;
        else if (ei.effHp <= cfg.damage * 2.05) sc += 88;
        if (isLeaderRival) sc += 52;
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            kind: 'bank',
            targetId: ei.id,
            aimAngle: bk.aimAngle,
            dist: bk.dist,
            targetRad: (ei.e.radius || cfg.tankRadius) * 0.78,
            stability: ei.stability,
            effHp: ei.effHp,
            inMud: ei.inMud,
            isLeaderRival,
          };
        }
      }
    }
  }

  // 炮塔预瞄与严格开火门控（对实际发射方向做前向防擦墙复验）
  let aimAngle = curTurret;
  let fire = false;

  if (bestShot) {
    memory.lastTargetId = bestShot.targetId;
    aimAngle = bestShot.aimAngle;
    const rawErr = wrapAngle(aimAngle - curTurret);
    const maxStepTurret = cfg.turretTurnRate * cfg.dt;
    // 估计本帧炮塔实际对准角（兼容先转后射与当前角直接射）
    const nextTurret = wrapAngle(curTurret + clamp(rawErr, -maxStepTurret, maxStepTurret));
    const err = Math.abs(rawErr);
    const angularRad = Math.atan2(bestShot.targetRad * 0.65, Math.max(45, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.022, 0.052)
      : clamp(angularRad, 0.028, 0.11);

    if ((self.cooldown || 0) <= 0.02 && err <= maxErr) {
      const fireDir = Math.abs(wrapAngle(aimAngle - nextTurret)) < err ? nextTurret : curTurret;
      const fireMuzX = self.x + Math.cos(fireDir) * cfg.muzzleDist;
      const fireMuzY = self.y + Math.sin(fireDir) * cfg.muzzleDist;
      if (bulletHitKind(fireMuzX, fireMuzY, cfg.bulletRadius) === 0) {
        let shotSafe = true;
        if (bestShot.kind === 'direct') {
          // 校验实际炮口方向的前方直段是否会擦碰墙角（彻底消灭十字要塞擦角空射）
          const checkLen = Math.max(30, bestShot.dist - bestShot.targetRad * 0.6);
          const checkEndX = fireMuzX + Math.cos(fireDir) * checkLen;
          const checkEndY = fireMuzY + Math.sin(fireDir) * checkLen;
          const actualRay = raycastLine(fireMuzX, fireMuzY, checkEndX, checkEndY, cfg.bulletRadius);
          if (!actualRay.clear) shotSafe = false;
          // 远距离打蛇皮高血目标时克制，省冷却抓高命中窗口
          const lowProb =
            bestShot.dist > 510 &&
            bestShot.stability < 0.56 &&
            !bestShot.inMud &&
            bestShot.effHp > cfg.damage * 2 &&
            !bestShot.isLeaderRival;
          if (lowProb) shotSafe = false;
        } else if (bestShot.kind === 'bank') {
          // 反弹炮要求极高对准度，防止差几度打偏墙面
          if (err > 0.055) shotSafe = false;
        }

        if (shotSafe) {
          fire = true;
        }
      }
    }
  } else if (primaryThreat) {
    aimAngle = Math.atan2(primaryThreat.e.y - self.y, primaryThreat.e.x - self.x);
  } else {
    aimAngle = Math.atan2(zone.y - self.y, zone.x - self.x);
  }

  // =========================================================================
  // 11. 车载无线电（简短、克制、不刷屏）
  // =========================================================================
  let say;
  if (nowTick === 12) {
    say = '这把护盾和榜首我都要';
    memory.lastSayTick = nowTick;
  } else if (myKills > memory.lastKills) {
    memory.lastKills = myKills;
    if (nowTick - memory.lastSayTick > 180) {
      const lines = ['算账时间到', '走位不错，下把注意', '残血还敢露头？'];
      say = lines[myKills % lines.length];
      memory.lastSayTick = nowTick;
    }
  } else if (fire && bestShot && bestShot.kind === 'bank' && nowTick - memory.lastSayTick > 300) {
    say = '墙后也不安全，借墙一发';
    memory.lastSayTick = nowTick;
  }

  const out = {
    move: isFiniteNum(moveCmd) ? clamp(moveCmd, -1, 1) : 0,
    turn: isFiniteNum(turnCmd) ? clamp(turnCmd, -1, 1) : 0,
    aimAngle: isFiniteNum(aimAngle) ? aimAngle : 0,
    fire: !!fire,
  };
  if (say) out.say = say.slice(0, 24);
  return out;
}
```
