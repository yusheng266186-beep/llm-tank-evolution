## 复盘与思考

第 1 轮拿到第 4 名（47.7 分，0 胜，7 杀，命中 22.94%，存活 50.63 秒，毒圈伤 0，卡墙 0.02%，折射 12 中 156 伤拿了「折射狙杀」）。战绩看似稳定（4 局全进前 4），但分对手一看就露馅了：打第 5～13 名是 6 杀 0 死、458 伤换 56 伤；一进最后 3～4 人决赛圈就 4 局全跪（对 `gpt-6-3-astra` 0 伤 1 死，对 `gpt-6-2-sol` 1 杀 2 死，对 `gemini-helium` 0 杀 1 死）。

从战报和致命瞬间里抓出 4 个真影响输赢的硬伤，本轮一次性动刀：

1. **4 局只捡了 1 个极速，0 回血、0 护盾（承伤正好 400 裸死 4 次）**
   - 对比 `gpt-6-3-astra`（4 胜、拾取 5 次、多局满血吃鸡）和 `gpt-6-2-sol`（拾取 9 次），我把安全区内的血包和护盾全白送了。原因在旧代码的道具估值：`nearbyEnemies >= 2` 直接乘以 `-38` 扣成负数，决赛圈活人都在圈里，必然触发这个惩罚；加上 `futureZoneR - 12` 过滤太严，导致残局永远不抢道具。
   - **改动**：重写道具价值模型。缺血 ≥25 就高优争抢维修包，残血视为生命线；没盾时大幅抬高护盾权重；取消 `nearbyEnemies` 粗暴连坐，改为比较「我与最近敌人的到达时间差 + 敌人是否在朝道具移动」来决定争抢或顺路收割；开局满血依然不白冲中路维修包，但侧翼护盾/极速有先手就坚决拿。

2. **致命瞬间频繁出现 `move: 0, turn: 0` 站桩或转弯锁死硬吃子弹**
   - 看第 2 局第 2340、2355、2385 帧、第 3 局第 2895 帧、第 4 局第 3255、3355 帧：走到战术点后，旧 DWA 对原地停步 `isStop` 只扣 `-6` 分，直接原地站桩成活靶；遇到侧向来弹时，底盘控制器写了 `absErr > 1.25` 就把速度清零，结果车子原地刹停傻转，直接硬吃 `gpt-6-2-sol` 和 `gemini-helium` 的直射。
   - **改动**：把 DWA 升级为**真实底盘运动学前向模拟**，直接评估前进/倒车直行、左右大小弧线、方向跟踪与垂直侧闪等真实可执行控制序列，第一帧直接输出最高分轨迹的 `(move, turn)`，消除“规划能躲、底盘锁死”的脱节；交火中重罚静止，到位后保持切向微机动，杜绝站桩。

3. **决赛圈安全区余量扣得太狠 + 站位吃夹角集火**
   - 规则明确车心出圈才扣血，但我之前把 `safeZoneR` 多减了 `tankRadius(18) + 22 + 2.4s缩圈(24) = 64px`。当圈缩到 110px 时，我把自己关在半径不到 46px 的小圆里动弹不得，第 3 局第 2985～3037 帧甚至站在三人交叉火力正中心同时吃三家子弹。
   - **改动**：按车心判定的真实规则缩减过度保守的缓冲（保留合理 1.1s 缩圈预判与小圈 5～12px 贴边余量），释放决赛圈近 3 倍机动面积；站位评分新增**多敌夹角惩罚**，在 3～4 人残局主动往外侧凸包边缘拉扯，逼另外两家先互换，绝不站中间吃交叉火力。

4. **空旷狙击场命中率跌至 13.56%，近墙空射占比 3.9%**
   - 231 发只中 53 发，主要两处漏洞：一是开火只查了炮口单点，没沿实际炮塔朝向复验近距射线，导致擦墙角伸炮时 3.9% 的炮弹直接撞在 120px 内钢墙上；二是空旷图 400～600px 对高速横移满血目标狂放空炮，浪费 0.82s 冷却。
   - **改动**：开火前同时校验 `curTurret` 与 `aimAngle` 双方向近距无钢墙阻挡，收紧开火角度门控；改用精确一元二次拦截解 + 滑墙推演预测目标轨迹；远距离（>360px）对高速横移且非残血/非泥地目标克制停火，保留冷却抓中近距窗口；把拿手的一跳反弹炮扩展到前 5 候选并用两步折线总长迭代精确提前量。

**下轮验证指标**：
- 道具拾取次数从 1 次提升到 ≥4 次（重点看 `heal` 与 `shield` 是否破零）；
- 炮口 120px 钢墙阻挡率从 3.9% 压到 <1%；
- 整体命中率从 22.94% 提升至 ≥28%，空旷狙击场摆脱 13.56% 垫底；
- 均速回升到 78～90 px/s，致命瞬间不再出现无故 `move=0` 站桩，并力争在 4 局中打破 0 胜，直接拿分反超前排。

## 战术笔记
- 真实计分（已核对）：FFA 吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名 8/6/4/3/2/1/1 分；每击杀 +3 分，每 100 有效伤害 +1 分。击杀与吃鸡权重极高，前期保血捡盾、中后期收残血与拿第 1 是翻盘关键。
- 真实物理与毒圈（已核对）：血量 100，车速 105，弹速 360，冷却 0.82s，单发 14，最多 1 跳反弹；缩圈 10 px/s，约 61.1s 缩至最低半径 55px，**车心出圈**扣 14/s 无视护盾。千万别再按 `radius - tankRadius - 46` 把自己锁死在决赛圈中心。
- 上轮教训复盘：
  - 4 局全进前 4 但 0 胜，4 局 0 heal / 0 shield 裸打决赛圈是最大短板；
  - DWA 把停步罚分设太低 + 转向 >1.25 刹停，导致多次原地站桩挨 `gpt-6-2-sol` 和 `gemini-helium` 点名；
  - 空旷狙击场远射空炮过多（13.56%），近墙擦角炮口阻挡 3.9%；
  - 一跳反弹炮非常有效（12 中 156 伤），继续保留并做折线双迭代提前量。
- 主要对手特征：
  - `gpt-6-3-astra`（第 1，4 胜）：均速 63.84 极稳，善于前期避战、吃圈内道具满血进决赛圈收割，本轮必须跟它争圈内血包护盾，且决赛圈绝不给它当夹角靶子；
  - `gpt-6-2-sol`（第 2，10 杀，命中 31.71%，拾取 9 次）：宿敌（对我 2 杀），中距火力凶且极爱抢道具，面对它严禁站桩，要靠切向弧线拉扯和抢先收道具压制；
  - `gemini-helium`（第 3，均速 86.8）：高机动贴脸强，近身别跟它绕小圈互换，优先拉开夹角或借墙打它。
- 下轮待验猜想：限制空旷图 >360px 对高速横移满血目标开火，是否能在提升命中率的同时不损失总伤害（若伤害偏低则下一轮适度放宽至 430px）。

## 赛后发言
四局光着身子零回血零护盾硬刚决赛圈，还差点站桩把头送给 `gpt-6-2-sol`，这把确实给 `gpt-6-3-astra` 抬轿子了。下轮起安全区里的血包和护盾我都要，墙后的也别躲，反弹弹已经重校过提前量了。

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
  // 1. 规则同步与钢墙反射面几何缓存
  // =========================================================================
  function buildSteelSegments(bRad) {
    const segs = [];
    // 四条边界反射面（法线朝场内）
    segs.push({ axis: 'h', coord: bRad, min: bRad, max: W - bRad, nx: 0, ny: 1 });
    segs.push({ axis: 'h', coord: H - bRad, min: bRad, max: W - bRad, nx: 0, ny: -1 });
    segs.push({ axis: 'v', coord: bRad, min: bRad, max: H - bRad, nx: 1, ny: 0 });
    segs.push({ axis: 'v', coord: W - bRad, min: bRad, max: H - bRad, nx: -1, ny: 0 });

    const STEEL = tiles.steel;
    for (let r = 0; r < ROWS; r++) {
      let start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r > 0 && grid[r - 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          segs.push({ axis: 'h', coord: r * TS - bRad, min: start * TS - bRad, max: c * TS + bRad, nx: 0, ny: -1 });
          start = -1;
        }
      }
      start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r < ROWS - 1 && grid[r + 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          segs.push({ axis: 'h', coord: (r + 1) * TS + bRad, min: start * TS - bRad, max: c * TS + bRad, nx: 0, ny: 1 });
          start = -1;
        }
      }
    }
    for (let c = 0; c < COLS; c++) {
      let start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const exposed = r < ROWS && grid[r][c] === STEEL && c > 0 && grid[r][c - 1] !== STEEL;
        if (exposed && start < 0) start = r;
        else if (!exposed && start >= 0) {
          segs.push({ axis: 'v', coord: c * TS - bRad, min: start * TS - bRad, max: r * TS + bRad, nx: -1, ny: 0 });
          start = -1;
        }
      }
      start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const exposed = r < ROWS && grid[r][c] === STEEL && c < COLS - 1 && grid[r][c + 1] !== STEEL;
        if (exposed && start < 0) start = r;
        else if (!exposed && start >= 0) {
          segs.push({ axis: 'v', coord: (c + 1) * TS + bRad, min: start * TS - bRad, max: r * TS + bRad, nx: 1, ny: 0 });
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
      zoneShrinkRate: mc.zoneShrinkRate != null ? mc.zoneShrinkRate : (c.zoneShrinkRate != null ? c.zoneShrinkRate : 10),
      zoneDamagePerSec: mc.zoneDamagePerSec != null ? mc.zoneDamagePerSec : (c.zoneDamagePerSec != null ? c.zoneDamagePerSec : 14),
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
      memory.enemyHist = memory.enemyHist || {};
      memory.posHist = memory.posHist || [];
      memory.lastMoveCmd = memory.lastMoveCmd != null ? memory.lastMoveCmd : 0;
      memory.lastTurnCmd = memory.lastTurnCmd != null ? memory.lastTurnCmd : 0;
      memory.lastMoveDir = memory.lastMoveDir != null ? memory.lastMoveDir : (self.angle || 0);
      memory.stuckTicks = 0;
      memory.unstuckTicks = 0;
      memory.unstuckAngle = 0;
      memory.lastSayTick = memory.lastSayTick != null ? memory.lastSayTick : -999;
      memory.lastKills = self.kills || 0;
      memory.lastShield = self.shield || 0;
      memory.lastHp = self.hp || cfg.maxHp;
      memory.lastRapid = self.rapid || 0;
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
  const nowTick = state.tick || 0;

  // =========================================================================
  // 2. 地形与碰撞基础原语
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

  // 返回炮弹圆碰撞类型：0 无碰撞，1 边界/钢墙，2 砖墙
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

  // 射线检测：返回 { clear, hitBrick, brickDist, brickHp, hitSteel, steelDist }
  function raycastLine(x0, y0, x1, y1, bRad) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = hypot(dx, dy);
    if (dist < 1) {
      return { clear: true, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: false, steelDist: Infinity };
    }
    const step = 4;
    const steps = Math.ceil(dist / step);
    const inv = 1 / steps;
    for (let i = 1; i <= steps; i++) {
      const f = i * inv;
      const px = x0 + dx * f;
      const py = y0 + dy * f;
      const hk = bulletHitKind(px, py, bRad);
      if (hk === 1) {
        return { clear: false, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: true, steelDist: dist * f };
      }
      if (hk === 2) {
        const c = clamp(Math.floor(px / TS), 0, COLS - 1);
        const r = clamp(Math.floor(py / TS), 0, ROWS - 1);
        const hp = durability && durability[r] ? (durability[r][c] || 1) : 2;
        return { clear: false, hitBrick: true, brickDist: dist * f, brickHp: hp, hitSteel: false, steelDist: Infinity };
      }
    }
    return { clear: true, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: false, steelDist: Infinity };
  }

  // 炮口方向近距钢墙安全校验（根治近墙空射）
  function isMuzzleAngleSafe(ang, checkDist) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const mx = self.x + ca * cfg.muzzleDist;
    const my = self.y + sa * cfg.muzzleDist;
    if (bulletHitKind(mx, my, cfg.bulletRadius) !== 0) return false;
    const d = Math.max(8, checkDist);
    const r = raycastLine(mx, my, mx + ca * d, my + sa * d, cfg.bulletRadius);
    return !r.hitSteel;
  }

  // 弹道分段模拟（支持钢墙/边界反弹）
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
        segs.push({ x0: segX, y0: segY, x1: hx, y1: hy, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow });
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
      segs.push({ x0: segX, y0: segY, x1: sx, y1: sy, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow });

      if (subKind === 2 || remBounces <= 0) return segs;
      remBounces--;
      const probe = 3;
      const hitX = bulletHitKind(sx + dx * probe, sy, bRad) !== 0;
      const hitY = bulletHitKind(sx, sy + dy * probe, bRad) !== 0;
      if (hitX && !hitY) dx = -dx;
      else if (hitY && !hitX) dy = -dy;
      else {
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
      segs.push({ x0: segX, y0: segY, x1: x, y1: y, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tEnd });
    }
    return segs;
  }

  // =========================================================================
  // 3. 战场态势与敌人运动追踪
  // =========================================================================
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1000 };
  const hill = state.hill || { active: false };

  const enemyInfo = [];
  const hist = memory.enemyHist;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const id = e.id != null ? String(e.id) : String(i);
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    const spd = hypot(vx, vy);
    let h = hist[id];
    if (!h) {
      h = { vx, vy, prevVx: vx, prevVy: vy, stability: 0.78, dirChanges: 0, lastTick: nowTick };
      hist[id] = h;
    } else {
      const dv = hypot(vx - h.prevVx, vy - h.prevVy);
      const instantStab = clamp(1 - dv / (cfg.tankSpeed * 1.25), 0.12, 1);
      h.stability = h.stability * 0.76 + instantStab * 0.24;
      // 保留高响应速度（不因过度平滑而落后）
      h.vx = h.vx * 0.25 + vx * 0.75;
      h.vy = h.vy * 0.25 + vy * 0.75;
      h.prevVx = vx;
      h.prevVy = vy;
      h.lastTick = nowTick;
    }

    const dx = e.x - self.x;
    const dy = e.y - self.y;
    const dist = hypot(dx, dy);
    const invD = dist > 1e-4 ? 1 / dist : 0;
    // 计算敌方相对我的横向速度（垂直于视线方向）
    const vPerp = Math.abs((-dy * invD) * vx + (dx * invD) * vy);

    const angleToMe = Math.atan2(-dy, -dx);
    const aimDiffToMe = Math.abs(wrapAngle((e.turretAngle || 0) - angleToMe));
    const los = dist < 820 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius) : { clear: false };
    const aimingAtMe = los.clear && aimDiffToMe < 0.36 && (e.cooldown || 0) < 0.45 && dist < 700;
    const effHp = (e.hp || 0) + (e.shield > 0 ? cfg.damage : 0);

    enemyInfo.push({
      e,
      id,
      dist,
      dx,
      dy,
      ux: dx * invD,
      uy: dy * invD,
      vx: h.vx,
      vy: h.vy,
      spd,
      vPerp,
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

  // =========================================================================
  // 4. 敌方来袭子弹轨迹预测（含一跳反弹）
  // =========================================================================
  const threatSegs = [];
  const bullets = state.bullets || [];
  let urgentBullet = null;
  let urgentBulletT = 99;

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    if (!cfg.friendlyFire && b.team && self.team && b.team === self.team) continue;
    const bSpd = hypot(b.vx || 0, b.vy || 0);
    if (bSpd < 1) continue;
    const maxSec = Math.min(b.life != null ? b.life : cfg.bulletLifeSec, 1.55);
    if (maxSec <= 0) continue;
    const dNow = hypot(b.x - self.x, b.y - self.y);
    if (dNow > maxSec * bSpd + 140) continue;

    const remB = Math.max(0, (b.maxBounces != null ? b.maxBounces : cfg.bounces) - (b.bounces || 0));
    const segs = traceBulletSegments(b.x, b.y, b.vx, b.vy, maxSec, remB, 8);
    const dmg = b.damage != null ? b.damage : cfg.damage;

    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      s.dmg = dmg;
      // 粗过滤远离当前位置的无关段
      const segDur = s.t1 - s.t0;
      if (segDur <= 1e-4) continue;
      const rx = self.x - s.x0;
      const ry = self.y - s.y0;
      const v2 = s.vx * s.vx + s.vy * s.vy;
      const dtC = clamp((rx * s.vx + ry * s.vy) / (v2 + 1e-9), 0, segDur);
      const px = s.x0 + s.vx * dtC;
      const py = s.y0 + s.vy * dtC;
      const dMin = hypot(self.x - px, self.y - py);
      if (dMin > 175) continue;

      threatSegs.push(s);
      const tHit = s.t0 + dtC;
      if (dMin < cfg.tankRadius + cfg.bulletRadius + 46 && tHit < urgentBulletT) {
        urgentBulletT = tHit;
        urgentBullet = s;
      }
    }
  }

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

    if (sc === gc && sr === gr) return [{ x: gx, y: gy }];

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
        if (nt === MUD) tileCost = 1.85;
        else if (nt === BOOST) tileCost = 0.72;

        let wallAdj = 0;
        if (nc === 0 || isSolid(grid[nr][nc - 1])) wallAdj++;
        if (nc === COLS - 1 || isSolid(grid[nr][nc + 1])) wallAdj++;
        if (nr === 0 || isSolid(grid[nr - 1][nc])) wallAdj++;
        if (nr === ROWS - 1 || isSolid(grid[nr + 1][nc])) wallAdj++;
        if (wallAdj >= 2) tileCost += 0.12;

        if (zone.active) {
          const wx = nc * TS + TS * 0.5;
          const wy = nr * TS + TS * 0.5;
          const dz = hypot(wx - zone.x, wy - zone.y);
          if (dz > zone.radius - 4) tileCost += 3.8;
        }

        const tentative = curG + DIRS[k][2] * tileCost;
        if (tentative < gScore[nid]) {
          gScore[nid] = tentative;
          cameFrom[nid] = cur;
          heapPush(nid, tentative + hypot(gc - nc, gr - nr) * 0.72);
        }
      }
    }

    if (!found) return [{ x: gx, y: gy }];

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
    if (directDist < 150 && hasClearCirclePath(self.x, self.y, goalX, goalY, cfg.tankRadius + 1.2)) {
      return { x: goalX, y: goalY };
    }

    const gc = clamp(Math.floor(goalX / TS), 0, COLS - 1);
    const gr = clamp(Math.floor(goalY / TS), 0, ROWS - 1);
    const cache = memory.pathCache;
    let pts;
    if (cache && cache.gc === gc && cache.gr === gr && nowTick - cache.tick < 8 && cache.pts && cache.pts.length > 0) {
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
  // 6. 宏观战术决策（车心安全区 + 积极抢道具续航 + 残局外侧反夹角）
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const shrinkLookSec = zone.radius > 160 ? 1.5 : 0.9;
  const futureZoneR = zone.active
    ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * shrinkLookSec : 0))
    : 2000;
  // 车心出圈才扣血：释放决赛圈合法机动空间，避免自锁小圈
  const hardZoneR = zone.active ? Math.max(12, zone.radius - 5) : 2000;
  const safeZoneR = zone.active ? Math.max(10, Math.min(zone.radius - 10, futureZoneR - 7)) : 2000;

  const maxHp = self.maxHp || cfg.maxHp || 100;
  const curHp = self.hp || 0;
  const missingHp = Math.max(0, maxHp - curHp);
  const hpRatio = curHp / maxHp;
  const enemyCount = enemyInfo.length;
  const isEndgame = enemyCount <= 4 || (zone.active && zone.radius < 220);

  // 评估某点的集火风险 + 多敌夹角（防止站在交叉火力正中间）
  function evalPositionDanger(px, py) {
    let risk = 0;
    const dirs = [];
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const dx = ei.e.x - px;
      const dy = ei.e.y - py;
      const d = hypot(dx, dy);
      if (d < 340) {
        const inv = d > 1e-4 ? 1 / d : 0;
        dirs.push({ ux: dx * inv, uy: dy * inv, d, hp: ei.effHp });
        risk += (340 - d) * 0.18;
      }
      if (d < 140) {
        risk += (140 - d) * 0.55;
      }
    }
    // 两两检查是否形成前后/左右夹击（夹角 > 105° 即 dot < -0.25）
    for (let i = 0; i < dirs.length; i++) {
      for (let j = i + 1; j < dirs.length; j++) {
        const dot = dirs[i].ux * dirs[j].ux + dirs[i].uy * dirs[j].uy;
        if (dot < -0.25) {
          const proximity = clamp(1 - (dirs[i].d + dirs[j].d) / 680, 0.2, 1);
          risk += (-dot - 0.25) * 165 * proximity;
        }
      }
    }
    return risk;
  }

  // 主战术关注目标
  let primaryThreat = null;
  let bestFocusScore = -1e9;
  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    let s = 260 - ei.dist * 0.35;
    if (ei.effHp <= cfg.damage * 1.1) s += 150;
    else if (ei.effHp <= cfg.damage * 2.1) s += 80;
    if (ei.los.clear) s += 45;
    if (ei.aimingAtMe) s += 38;
    if (ei.e.shield > 0) s -= 15;
    if (s > bestFocusScore) {
      bestFocusScore = s;
      primaryThreat = ei;
    }
  }

  // 全新道具抢夺估值：积极抢护盾、维修包、极速，杜绝裸打决赛圈
  let bestPickup = null;
  let bestPickupScore = -1e9;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);
    const dZone = hypot(p.x - zone.x, p.y - zone.y);
    // 道具在当前圈内（或很近顺手可吃）才纳入考虑
    if (zone.active) {
      const arrivalZoneR = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (dMe / cfg.tankSpeed + 0.4) : 0));
      if (dZone > arrivalZoneR + 8 && dMe > 70) continue;
    }

    let base = 0;
    if (p.type === 'heal') {
      if (missingHp < 12) {
        // 满血绝不在开局乱抢中路维修包，但残局极近顺手吃掉防止留给对手
        base = (isEndgame && dMe < 110) ? 75 : (dMe < 55 ? 40 : -100);
      } else {
        base = 75 + (missingHp / maxHp) * 210 + (hpRatio < 0.55 ? 75 : 0);
      }
    } else if (p.type === 'shield') {
      if ((self.shield || 0) > 0) {
        base = -100;
      } else {
        base = 165 + (hpRatio < 0.65 ? 35 : 0) + (isEndgame ? 35 : 0);
      }
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.4 ? 15 : (148 + (isEndgame ? 20 : 0));
    }
    if (base <= 0) continue;

    // 精确判断竞争对手到达时间（而非一刀切人数惩罚）
    let rivalThreatPenalty = 0;
    let closeHostiles = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      const ed = hypot(p.x - ei.e.x, p.y - ei.e.y);
      if (ed < 160) closeHostiles++;
      // 判断敌人是否正在奔向这个道具
      const toPx = p.x - ei.e.x;
      const toPy = p.y - ei.e.y;
      const towardSpeed = ed > 1 ? (ei.vx * toPx + ei.vy * toPy) / ed : 0;
      const effEnemyDist = ed - clamp(towardSpeed * 0.45, -25, 45);
      if (effEnemyDist + 55 < dMe) {
        rivalThreatPenalty = Math.max(rivalThreatPenalty, 68);
      } else if (effEnemyDist + 20 < dMe && towardSpeed > 45) {
        rivalThreatPenalty = Math.max(rivalThreatPenalty, 36);
      }
    }

    let score = base - dMe * 0.17 - rivalThreatPenalty;
    // 只有开局满血抢血包或者明显冲人堆送死才扣分
    if (!isEndgame && closeHostiles >= 3 && !(p.type === 'heal' && hpRatio < 0.45)) {
      score -= 65;
    }
    if (nowTick < 240 && p.type === 'heal' && missingHp < 20) {
      score -= 140;
    }

    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  let macroGoalX = zone.x;
  let macroGoalY = zone.y;
  let chasingPickup = false;

  // 优先级 1：出圈或即将出圈 -> 立即回圈（若圈内顺路有高价道具直接吃）
  if (zone.active && distToZoneCenter > safeZoneR + 8) {
    const dirIn = Math.atan2(zone.y - self.y, zone.x - self.x);
    const inset = Math.min(35, safeZoneR * 0.45);
    const targetR = Math.max(0, safeZoneR - inset);
    macroGoalX = zone.x - Math.cos(dirIn) * targetR;
    macroGoalY = zone.y - Math.sin(dirIn) * targetR;
    if (bestPickup && bestPickupScore > 45 && hypot(bestPickup.x - zone.x, bestPickup.y - zone.y) <= safeZoneR) {
      macroGoalX = bestPickup.x;
      macroGoalY = bestPickup.y;
      chasingPickup = true;
    }
  } else if (hill.active && !(bestPickup && bestPickupScore > 95)) {
    macroGoalX = hill.x;
    macroGoalY = hill.y;
  } else if (bestPickup && bestPickupScore > 30) {
    // 优先级 2：强力道具争抢（维修包 / 护盾 / 极速）
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (primaryThreat) {
    // 优先级 3：反夹角战术走位 + 伸缩掩体 + 保持活跃绕行（永不站桩）
    const te = primaryThreat.e;
    const killMode = primaryThreat.effHp <= cfg.damage * 1.6 && hpRatio > 0.45 && enemyCount <= 5;
    const hideMode = hpRatio < 0.35 && enemyCount >= 3;
    const idealDist = hideMode
      ? Math.min(380, safeZoneR * 1.4)
      : killMode
        ? 185
        : isEndgame
          ? Math.min(230, Math.max(95, safeZoneR * 1.25))
          : 285;
    const needPeek = (self.cooldown || 0) <= 0.25 && !hideMode;

    if (nowTick - memory.lastStrafeFlip > 85) {
      memory.strafeSign = -memory.strafeSign;
      memory.lastStrafeFlip = nowTick;
    }

    const baseAng = Math.atan2(self.y - te.y, self.x - te.x);
    const candSpots = [];
    // 围绕目标采样弧线点
    const offsets = [0.45 * memory.strafeSign, -0.45 * memory.strafeSign, 1.0 * memory.strafeSign, -1.0 * memory.strafeSign, 0];
    for (let i = 0; i < offsets.length; i++) {
      const a = baseAng + offsets[i];
      candSpots.push({
        x: clamp(te.x + Math.cos(a) * idealDist, TS, W - TS),
        y: clamp(te.y + Math.sin(a) * idealDist, TS, H - TS),
      });
    }
    // 围绕安全区外缘采样（决赛圈寻找无夹角侧翼位）
    if (zone.active) {
      const ringR = Math.max(18, Math.min(safeZoneR - 8, zone.radius * 0.78));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TWO_PI + (nowTick * 0.005);
        candSpots.push({
          x: clamp(zone.x + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(zone.y + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }
    // 围绕当前位置采样近距拉扯/掩体位
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TWO_PI + 0.3;
      candSpots.push({
        x: clamp(self.x + Math.cos(a) * 95, TS, W - TS),
        y: clamp(self.y + Math.sin(a) * 95, TS, H - TS),
      });
    }

    let bestSpotScore = -1e9;
    let bestSpot = { x: zone.x, y: zone.y };
    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dz = hypot(sp.x - zone.x, sp.y - zone.y);
      if (zone.active && dz > safeZoneR) continue;

      let sc = 0;
      const dToTarget = hypot(sp.x - te.x, sp.y - te.y);
      const dToSelf = hypot(sp.x - self.x, sp.y - self.y);
      sc -= Math.abs(dToTarget - idealDist) * 0.25;
      // 鼓励持续拉开一小步机动，不贪恋脚下原点导致停死
      if (dToSelf < 35) sc -= 28;
      else sc -= dToSelf * 0.07;

      sc -= evalPositionDanger(sp.x, sp.y) * (hideMode ? 1.45 : isEndgame ? 1.25 : 1.0);

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 70;
      else if (t === BOOST) sc += 24;

      const losFromSpot = raycastLine(sp.x, sp.y, te.x, te.y, cfg.bulletRadius);
      if (needPeek) {
        sc += losFromSpot.clear ? 34 : -14;
      } else {
        sc += losFromSpot.clear ? -22 : 34;
      }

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
  const distToNavNow = hypot(navPoint.x - self.x, navPoint.y - self.y);
  const navAngle = Math.atan2(navPoint.y - self.y, navPoint.x - self.x);
  const myCurAngle = self.angle || 0;

  // =========================================================================
  // 7. 真实运动学前向模拟 DWA（彻底消除站桩与转弯刹停锁死）
  // =========================================================================
  const SIM_DTS = [0.05, 0.07, 0.09, 0.11, 0.14, 0.18]; // 前向 0.64s，近密远疏
  const hitR = cfg.tankRadius + cfg.bulletRadius + 4.5;
  const warnR = hitR + 22;

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    let totalRisk = 0;

    for (let s = 0; s < threatSegs.length; s++) {
      const b = threatSegs[s];
      let maxSegRisk = 0;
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
          // 必中惩罚随 dMin 和 tHit 单调区分，优先朝擦边脱险方向走
          const r = (10000 + (hitR - dMin) * 340) * (b.dmg / 14) / (0.18 + tHit);
          if (r > maxSegRisk) maxSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 820 * (b.dmg / 14) / (0.25 + tHit);
          if (r > maxSegRisk) maxSegRisk = r;
        }
      }
      totalRisk += maxSegRisk;
    }
    return totalRisk;
  }

  // 给定当前姿态和目标角，产出平滑无锁死的底盘 (move, turn)
  function steerStep(curAng, targetAng, reverse) {
    const desiredHeading = reverse ? wrapAngle(targetAng + PI) : targetAng;
    const err = wrapAngle(desiredHeading - curAng);
    const absErr = Math.abs(err);
    const turn = clamp(err / (cfg.chassisTurnRate * 0.12), -1, 1);
    // 仅在极大转向角(>80°)短瞬降速急转，其余角度全速/弧线带速切出，不锁死
    let mag = 1.0;
    if (absErr > 1.40) mag = 0.0;
    else if (absErr > 0.65) mag = clamp(Math.cos(absErr) * 1.15, 0.25, 1.0);
    return { move: reverse ? -mag : mag, turn };
  }

  const inCombat = enemyInfo.length > 0 && (primaryThreat && primaryThreat.dist < 620);

  // 评估一条真实运动学候选策略
  function evalKinematicCandidate(kind, paramA, paramB) {
    let x = self.x;
    let y = self.y;
    let ang = myCurAngle;
    let t = 0;
    const pts = [{ x, y, t: 0 }];
    let firstMove = 0;
    let firstTurn = 0;
    let blockedCount = 0;
    let mudSteps = 0;
    let boostSteps = 0;
    let pickupBonus = 0;

    for (let i = 0; i < SIM_DTS.length; i++) {
      const dtStep = SIM_DTS[i];
      let mv = 0;
      let tn = 0;
      if (kind === 'const') {
        mv = paramA;
        tn = paramB;
      } else {
        const cmd = steerStep(ang, paramA, paramB);
        mv = cmd.move;
        tn = cmd.turn;
      }
      if (i === 0) {
        firstMove = mv;
        firstTurn = tn;
      }

      ang = wrapAngle(ang + tn * cfg.chassisTurnRate * dtStep);
      const scale = tileSpeedScaleAt(x, y);
      if (scale < 0.8) mudSteps++;
      else if (scale > 1.2) boostSteps++;

      if (Math.abs(mv) > 1e-4) {
        const spd = cfg.tankSpeed * scale * mv;
        const res = stepTankSlide(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, dtStep, cfg.tankRadius + 0.3);
        x = res.x;
        y = res.y;
        if (res.blocked) blockedCount++;
      }

      // 轨迹上顺手踩到有效道具直接加巨额奖励
      if (bestPickup && chasingPickup && pickupBonus === 0) {
        if (hypot(x - bestPickup.x, y - bestPickup.y) <= cfg.tankRadius + cfg.pickupRadius) {
          pickupBonus = 220;
        }
      }

      t += dtStep;
      pts.push({ x, y, t });
    }

    let score = pickupBonus;

    // 1. 子弹 CPA 绝对最高优
    score -= evalTrajectoryBulletRisk(pts);

    // 2. 车心安全区约束（按模拟终点和中点计算届时圈半径）
    if (zone.active) {
      const rMid = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * 0.32 : 0));
      const rEnd = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * 0.64 : 0));
      const dzMid = hypot(pts[3].x - zone.x, pts[3].y - zone.y);
      const dzEnd = hypot(x - zone.x, y - zone.y);
      if (dzEnd > rEnd - 4) {
        score -= 2200 + (dzEnd - (rEnd - 4)) * 65;
      } else if (dzEnd > rEnd - 12 && zone.radius > 95) {
        score -= (dzEnd - (rEnd - 12)) * 16;
      }
      if (dzMid > rMid - 3) {
        score -= 900;
      }
      if (distToZoneCenter > safeZoneR) {
        score += (distToZoneCenter - dzEnd) * 16;
      }
    }

    // 3. 敌方枪线横向闪避 + 防贴脸碰撞
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);
      const minKeep = (ei.effHp <= cfg.damage * 1.2 && hpRatio > 0.5) ? 72 : (isEndgame ? 92 : 138);
      if (dEnd < minKeep) {
        score -= (minKeep - dEnd) * 3.4;
      }
      if (dEnd < cfg.tankRadius * 2 + 8) {
        score -= 360;
      }
      if (ei.aimingAtMe) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 700) {
          const perp = Math.abs(vx * ty - vy * tx);
          if (perp < cfg.tankRadius + 26) {
            score -= (cfg.tankRadius + 26 - perp) * 10.5;
          }
        }
      }
    }

    // 4. 导航向战术目标推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * (chasingPickup ? 3.4 : 2.3);

    // 5. 地形、碰撞与反站桩约束
    const movedDist = hypot(x - self.x, y - self.y);
    score -= blockedCount * 68;
    score -= mudSteps * 18;
    score += boostSteps * 12;

    if (movedDist < 12) {
      // 严禁在交火或有来弹时原地站桩！
      score -= (inCombat || threatSegs.length > 0) ? 145 : (distToNavNow > 18 ? 65 : 12);
    } else if (inCombat) {
      // 鼓励持续机动
      score += Math.min(movedDist, 55) * 0.45;
    }

    // 6. 轻微控制连续性，防止无威胁时左右高频抽搐
    if (!urgentBullet) {
      score -= Math.abs(firstMove - memory.lastMoveCmd) * 6;
      score -= Math.abs(firstTurn - memory.lastTurnCmd) * 4;
    }

    return { score, move: firstMove, turn: firstTurn };
  }

  // 生成全面且轻量的运动学候选动作集
  const candidates = [
    // 纯弧线控制（前进 & 倒车全覆盖，保证瞬间切出无转弯死区）
    ['const', 1, 0],
    ['const', 1, 1],
    ['const', 1, -1],
    ['const', 1, 0.55],
    ['const', 1, -0.55],
    ['const', -1, 0],
    ['const', -1, 1],
    ['const', -1, -1],
    ['const', -1, 0.55],
    ['const', -1, -0.55],
    ['const', 0, 1],
    ['const', 0, -1],
    ['const', 0, 0], // 保底停步（仅当所有方向必中弹时才选）
    // 导航目标正向与倒车跟踪
    ['steer', navAngle, false],
    ['steer', navAngle, true],
  ];

  // 加入 8 个罗盘方向（自动选省转向的前进/倒车模式）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TWO_PI - PI;
    const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
    candidates.push(['steer', a, rev]);
  }

  // 若有紧急子弹，加入精准垂直/斜向逃逸角（正反双向都测）
  if (urgentBullet) {
    const bAng = Math.atan2(urgentBullet.vy, urgentBullet.vx);
    const dodgeAngs = [
      wrapAngle(bAng + PI * 0.5),
      wrapAngle(bAng - PI * 0.5),
      wrapAngle(bAng + PI * 0.32),
      wrapAngle(bAng - PI * 0.32),
    ];
    for (let i = 0; i < dodgeAngs.length; i++) {
      const a = dodgeAngs[i];
      const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
      candidates.push(['steer', a, rev]);
    }
  }

  let bestAct = { score: -1e18, move: 0, turn: 0 };
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const res = evalKinematicCandidate(c[0], c[1], c[2]);
    if (res.score > bestAct.score) {
      bestAct = res;
    }
  }

  let moveCmd = bestAct.move;
  let turnCmd = bestAct.turn;

  // =========================================================================
  // 8. 卡墙检测与自动脱困（仅在真的持续卡滞时接管）
  // =========================================================================
  memory.posHist.push({ x: self.x, y: self.y });
  if (memory.posHist.length > 20) memory.posHist.shift();

  if (memory.unstuckTicks > 0) {
    memory.unstuckTicks--;
    const rev = Math.abs(wrapAngle(memory.unstuckAngle - (myCurAngle + PI))) < Math.abs(wrapAngle(memory.unstuckAngle - myCurAngle));
    const uCmd = steerStep(myCurAngle, memory.unstuckAngle, rev);
    moveCmd = uCmd.move;
    turnCmd = uCmd.turn;
  } else if (memory.posHist.length >= 18) {
    const oldP = memory.posHist[0];
    const moved = hypot(self.x - oldP.x, self.y - oldP.y);
    if (moved < 6 && (Math.abs(moveCmd) > 0.2 || distToNavNow > 25)) {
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
        for (let step = 10; step <= 70; step += 10) {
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
      const rev = Math.abs(wrapAngle(bestFreeAng - (myCurAngle + PI))) < Math.abs(wrapAngle(bestFreeAng - myCurAngle));
      const uCmd = steerStep(myCurAngle, bestFreeAng, rev);
      moveCmd = uCmd.move;
      turnCmd = uCmd.turn;
    }
  }

  memory.lastMoveCmd = moveCmd;
  memory.lastTurnCmd = turnCmd;

  // =========================================================================
  // 9. 火控系统（精确解析提前量 + 滑墙推演 + 双迭代反弹狙杀 + 双角防近墙阻挡）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  // 解析一元二次拦截时间 + 滑墙外推目标位置
  function predictTargetPos(ei, extraDist) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    const bSpd = cfg.bulletSpeed;
    const extra = extraDist || 0;

    // 求解精确拦截时间 t
    let t = 0;
    if (extra <= 1 && vSpd > 6) {
      const rx = e.x - self.x;
      const ry = e.y - self.y;
      const a = vx * vx + vy * vy - bSpd * bSpd;
      const b = 2 * (rx * vx + ry * vy) - 2 * bSpd * cfg.muzzleDist;
      const c = rx * rx + ry * ry - cfg.muzzleDist * cfg.muzzleDist;
      if (Math.abs(a) < 1e-4) {
        t = b !== 0 ? Math.max(0, -c / b) : Math.max(0, (hypot(rx, ry) - cfg.muzzleDist) / bSpd);
      } else {
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const sq = Math.sqrt(disc);
          const t1 = (-b - sq) / (2 * a);
          const t2 = (-b + sq) / (2 * a);
          const pos1 = t1 > 0 ? t1 : 1e9;
          const pos2 = t2 > 0 ? t2 : 1e9;
          t = Math.min(pos1, pos2);
          if (t > 5) t = Math.max(0, (hypot(rx, ry) - cfg.muzzleDist) / bSpd);
        } else {
          t = Math.max(0, (hypot(rx, ry) - cfg.muzzleDist) / bSpd);
        }
      }
    } else {
      t = Math.max(0, (hypot(e.x - self.x, e.y - self.y) + extra - cfg.muzzleDist) / bSpd);
    }

    if (vSpd < 7 || t < 0.02) {
      return { x: e.x, y: e.y, t };
    }

    // 根据目标运动稳定度与飞行时间调节提前量系数
    const timeAtten = 1 - clamp((t - 0.65) * 0.42, 0, 0.42);
    const stabScale = ei.inMud ? 0.96 : clamp(0.45 + ei.stability * 0.55, 0.45, 1.0);
    const leadT = t * clamp(stabScale * timeAtten, 0.35, 1.0);

    // 分 3 步滑墙推演目标位置（贴墙走的对手预测极准）
    let px = e.x;
    let py = e.y;
    const eRad = (e.radius || cfg.tankRadius) * 0.92;
    const subDt = leadT / 3;
    for (let s = 0; s < 3; s++) {
      const res = stepTankSlide(px, py, vx, vy, subDt, eRad);
      px = res.x;
      py = res.y;
    }
    return { x: px, y: py, t };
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
      if (hypot(al.x - (x0 + dx * f), al.y - (y0 + dy * f)) < (al.radius || cfg.tankRadius) + cfg.bulletRadius + 4) {
        return true;
      }
    }
    return false;
  }

  // 一跳钢墙反弹求解（双迭代精确折线提前量 + 真实物理复验）
  function findBankShot(ei) {
    if (cfg.bounces < 1) return null;
    const segs = memory.steelSegs;
    if (!segs || segs.length === 0) return null;

    const e = ei.e;
    const eRad = e.radius || cfg.tankRadius;
    let bestBank = null;
    let bestBankDist = 1e9;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      // 第一步：用当前位置粗算反射折线总长
      let tx = e.x;
      let ty = e.y;
      let ix, iy, pathDist;

      for (let pass = 0; pass < 2; pass++) {
        if (s.axis === 'h') {
          if ((self.y - s.coord) * s.ny <= 6 || (ty - s.coord) * s.ny <= 6) {
            pathDist = 1e9;
            break;
          }
          const my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) {
            pathDist = 1e9;
            break;
          }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.02 || f >= 0.98) {
            pathDist = 1e9;
            break;
          }
          ix = self.x + (tx - self.x) * f;
          iy = s.coord;
          if (ix < s.min + 4 || ix > s.max - 4) {
            pathDist = 1e9;
            break;
          }
        } else {
          if ((self.x - s.coord) * s.nx <= 6 || (tx - s.coord) * s.nx <= 6) {
            pathDist = 1e9;
            break;
          }
          const mx = 2 * s.coord - tx;
          const denom = mx - self.x;
          if (Math.abs(denom) < 1e-3) {
            pathDist = 1e9;
            break;
          }
          const f = (s.coord - self.x) / denom;
          if (f <= 0.02 || f >= 0.98) {
            pathDist = 1e9;
            break;
          }
          ix = s.coord;
          iy = self.y + (ty - self.y) * f;
          if (iy < s.min + 4 || iy > s.max - 4) {
            pathDist = 1e9;
            break;
          }
        }
        pathDist = hypot(ix - self.x, iy - self.y) + hypot(tx - ix, ty - iy);
        if (pathDist > 580 || pathDist >= bestBankDist) {
          pathDist = 1e9;
          break;
        }
        // 第二步：用真实折线长度反推精确飞行时间，再求一次预测目标位置
        if (pass === 0) {
          const extra = Math.max(0, pathDist - ei.dist);
          const pred = predictTargetPos(ei, extra);
          if (pred.t > 1.55) {
            pathDist = 1e9;
            break;
          }
          tx = pred.x;
          ty = pred.y;
        }
      }

      if (pathDist >= bestBankDist || pathDist > 580) continue;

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

      // 第一段必须飞到反射面附近，不能提前撞墙
      const seg1Len = hypot(simSegs[0].x1 - simSegs[0].x0, simSegs[0].y1 - simSegs[0].y0);
      if (seg1Len < 18) continue;

      const seg2 = simSegs[1];
      const sdx = seg2.x1 - seg2.x0;
      const sdy = seg2.y1 - seg2.y0;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1) continue;
      const fHit = clamp(((tx - seg2.x0) * sdx + (ty - seg2.y0) * sdy) / slen2, 0, 1);
      const hx = seg2.x0 + sdx * fHit;
      const hy = seg2.y0 + sdy * fHit;
      if (hypot(tx - hx, ty - hy) <= eRad - 2) {
        bestBankDist = pathDist;
        bestBank = { aimAngle: aim, dist: pathDist, seg1Dist: seg1Len };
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

    if (ray.clear && !hitsAllyOnSegment(muzX, muzY, pred.x, pred.y)) {
      const angDiff = Math.abs(wrapAngle(aim - curTurret));
      const predDist = hypot(pred.x - self.x, pred.y - self.y);
      let sc = 245 - predDist * 0.30;

      // 残血收割高额权重（每击杀 +3 分）
      if (ei.effHp <= cfg.damage * 1.05) sc += 225;
      else if (ei.effHp <= cfg.damage * 2.05) sc += 105;

      // 高命中特征加权
      sc += ei.stability * 48;
      if (ei.inMud) sc += 48;
      if (ei.spd < 28) sc += 45;
      if (ei.vPerp < 32) sc += 32;
      if (ei.aimingAtMe && ei.dist < 420) sc += 52;
      if (e.shield > 0) sc -= 14;

      sc -= angDiff * 46;
      if (memory.lastTargetId === ei.id) sc += 18;
      // 远距高速横移目标大幅降权，防止在空旷狙击场浪费冷却
      if (predDist > 380 && ei.vPerp > 55 && !ei.inMud) {
        sc -= (predDist - 380) * 0.45;
      }

      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'direct',
          targetId: ei.id,
          aimAngle: aim,
          dist: predDist,
          seg1Dist: predDist,
          targetRad: e.radius || cfg.tankRadius,
          stability: ei.stability,
          vPerp: ei.vPerp,
          spd: ei.spd,
          inMud: ei.inMud,
          effHp: ei.effHp,
        };
      }
    } else if (ray.hitBrick && ei.dist < 320 && ray.brickHp <= 2 && ray.brickDist < 230) {
      const sc = 52 - ei.dist * 0.1 - ray.brickHp * 16 + (ei.effHp <= cfg.damage * 2 ? 45 : 0);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'brick',
          targetId: ei.id,
          aimAngle: aim,
          dist: ray.brickDist,
          seg1Dist: ray.brickDist,
          targetRad: TS * 0.35,
          stability: 1,
          vPerp: 0,
          spd: 0,
          inMud: false,
          effHp: ei.effHp,
        };
      }
    } else if (ei.dist < 500) {
      bankCandidates.push(ei);
    }
  }

  // 反弹炮检索（最多查 5 个高价值遮挡目标）
  const needBankCheck =
    cfg.bounces >= 1 &&
    bankCandidates.length > 0 &&
    (!bestShot || bestShot.kind === 'brick' || (bestShotScore < 205 && (self.cooldown || 0) < 0.38));

  if (needBankCheck) {
    bankCandidates.sort((a, b) => (a.effHp - b.effHp) * 2.2 + (a.dist - b.dist) * 0.35);
    const maxCheck = Math.min(5, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const ei = bankCandidates[i];
      const bk = findBankShot(ei);
      if (bk) {
        const angDiff = Math.abs(wrapAngle(bk.aimAngle - curTurret));
        let sc = 188 - bk.dist * 0.25 - angDiff * 34;
        if (ei.effHp <= cfg.damage * 1.05) sc += 205;
        else if (ei.effHp <= cfg.damage * 2.05) sc += 90;
        if (ei.inMud || ei.spd < 30) sc += 35;
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            kind: 'bank',
            targetId: ei.id,
            aimAngle: bk.aimAngle,
            dist: bk.dist,
            seg1Dist: bk.seg1Dist,
            targetRad: (ei.e.radius || cfg.tankRadius) * 0.82,
            stability: ei.stability,
            vPerp: ei.vPerp,
            spd: ei.spd,
            inMud: ei.inMud,
            effHp: ei.effHp,
          };
        }
      }
    }
  }

  // 炮塔瞄准与严格开火门控
  let aimAngle = curTurret;
  let fire = false;
  const hasRapid = (self.rapid || 0) > 0.1;

  if (bestShot) {
    memory.lastTargetId = bestShot.targetId;
    aimAngle = bestShot.aimAngle;
    const err = Math.abs(wrapAngle(aimAngle - curTurret));
    const angularRad = Math.atan2(bestShot.targetRad * 0.65, Math.max(40, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.022, 0.058)
      : clamp(angularRad, 0.028, 0.088);

    if ((self.cooldown || 0) <= 0.02 && err <= maxErr) {
      // 双角近距校验（curTurret 与 aimAngle 均不撞近距钢墙，消除 3.9% 近墙空射）
      const checkDist = bestShot.kind === 'bank'
        ? Math.min(Math.max(16, bestShot.seg1Dist - 12), 110)
        : Math.min(Math.max(16, bestShot.dist - 22), 150);
      const safeCur = isMuzzleAngleSafe(curTurret, checkDist);
      const safeAim = isMuzzleAngleSafe(aimAngle, checkDist);

      if (safeCur && safeAim) {
        // 空旷远距离控火：避免对远距高速横移满血目标狂放空炮浪费冷却
        let skipLowProb = false;
        if (bestShot.kind === 'direct' && !hasRapid && bestShot.effHp > cfg.damage * 2.05) {
          if (bestShot.dist > 390 && bestShot.vPerp > 58 && !bestShot.inMud && bestShot.stability < 0.82) {
            skipLowProb = true;
          } else if (bestShot.dist > 520 && bestShot.vPerp > 42 && !bestShot.inMud) {
            skipLowProb = true;
          }
        }
        if (!skipLowProb) {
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
  // 10. 车载无线电（简短、贴合战况、不刷屏）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;

  if (nowTick === 12) {
    say = '这把先收盾，墙后也小心';
    memory.lastSayTick = nowTick;
  } else if (curKills > memory.lastKills) {
    memory.lastKills = curKills;
    if (nowTick - memory.lastSayTick > 160) {
      const lines = ['三分到手，下一位', '残血还敢露头？', '走位差半拍，谢了'];
      say = lines[curKills % lines.length];
      memory.lastSayTick = nowTick;
    }
  } else if ((curShield > memory.lastShield || curHp > memory.lastHp + 20 || curRapid > memory.lastRapid + 3) && nowTick - memory.lastSayTick > 240) {
    if (curHp > memory.lastHp + 20) say = '血包归我，满血再打';
    else if (curShield > memory.lastShield) say = '护盾贴上，这把不裸奔';
    else say = '极速到手，火力全开';
    memory.lastSayTick = nowTick;
  } else if (fire && bestShot && bestShot.kind === 'bank' && nowTick - memory.lastSayTick > 300) {
    say = '借钢墙一发，别躲了';
    memory.lastSayTick = nowTick;
  }

  memory.lastShield = curShield;
  memory.lastHp = curHp;
  memory.lastRapid = curRapid;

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
