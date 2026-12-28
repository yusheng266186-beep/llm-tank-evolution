## 复盘与思考

首轮是 13 人自由混战（4 局，依次为「十字要塞」「砖墙迷宫」「空旷狙击场」「四象限据点」）。在当前计分规则下，**首名 13 分、次名 11 分、第 k 名 13−k 分、每击杀 +1 分**，这意味着**活到残局比开局换命划算得多**，同时残血补刀性价比极高。

### 本版核心打法与设计
1. **生存优先 + 联合弹道躲避（DWA + 解析 CPA）**
   - 对所有敌弹做带钢墙/边界反弹的分段轨迹推演（前瞻 1.65s），在 20+ 个候选运动方向（含 16 均匀角、导航角、正交过门角、垂直于最近威胁弹的左右侧闪角及原地停止）上进行多时间步前向物理模拟（含贴墙滑动、泥地 0.55× 减速、加速带 1.45× 加速和真实转向耗时）。
   - 用解析最近距离（CPA）一次性规避多颗交叉来弹，叠加敌方预瞄枪线惩罚与安全区硬边界，避免在「空旷狙击场」吃交叉火力或出圈白掉 8 HP/s 真实伤害。
2. **双向驾驶 + A* 精确过窄门**
   - 车体半径 18px、格宽 40px，单格通道单侧余量仅 2px。内置 28×18 轻量二叉堆 A*（规避泥地、偏好加速带、禁止斜切墙角），配合圆扫掠视线平滑与双向倒车驾驶（底盘最多转 90°），保证在「砖墙迷宫」和「十字要塞」里既不卡墙也能瞬间反向/侧向躲弹。
3. **混战控场与道具博弈**
   - 开局全员满血，绝不盲目扎堆抢中路维修包（`(560, 360)`），优先评估左护盾 `(220, 360)` 与右极速 `(900, 360)` 的先手距离与周围敌人密度，抢得过就吃，抢不过就侧翼架枪。
   - 场上人数多时远离敌人高密度区，主打中远距离侧翼消耗 + 冷却期掩体伸缩；遇到残血目标（1~2 发可秒且无盾）自动切入收割模式拉近补刀。
4. **精准火控 + 钢墙一跳反弹**
   - 二阶拦截提前量，结合目标历史速度稳定性（防远距离蛇皮空枪）与墙体落点夹紧（防贴墙目标把炮弹预判进墙里）。
   - 预提取全图合并后的钢墙外露反射面与边界，在直射受阻时用镜像法+真实弹道校验打出 1 次反弹炮，专治墙后残血。
   - 严格按 `rulesVersion` 同步参数，所有物理量均由 `state.rules / constants / modeConfig / arena.tiles` 动态驱动。

### 首轮打完重点验证项
- **圈外掉血**：目标全程接近 0，检查迷宫/据点缩圈时 A* 进圈是否足够提前。
- **命中率与反弹收益**：统计总开火数/命中数、残血收割转化率、以及钢墙反弹炮的实战命中情况。
- **地形适配与存活时长**：对比「砖墙迷宫」有没有窄道卡顿、「空旷狙击场」的躲弹率与集火承受能力，以及开局抢护盾/极速是赚还是送。

## 战术笔记

- 计分重心：13人FFA名次分权重极大（第1=13分，第2=11分），击杀+1分；前期保血避集火，中后期靠血量/护盾/极速优势收割。
- 物理关键数：tankRadius=18，tileSize=40（单格过道仅2px余量，必须格心对齐），bulletSpeed=360，tankSpeed=105，mud=0.55×，boost=1.45×，zoneDamage=8/s无视护盾。
- 开局固定道具：中维修(560,360)、左护盾(220,360)、右极速(900,360)；满血不抢中维修，视出生点争护盾/极速，若多人聚堆则侧翼打靶。
- 下轮重点核查指标：各图存活名次、圈外损血、命中率、被集火阵亡比例、窄道卡滞次数、反弹炮有效率。

## 赛后发言

首轮热身，先保血再算账。中路维修包你们先抢，我在侧面架好炮了。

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
      // 上外露面 (ny = -1)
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
      // 下外露面 (ny = +1)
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
      // 左外露面 (nx = -1)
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
      // 右外露面 (nx = +1)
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
      if (memory.enemyHist == null) memory.enemyHist = {};
      if (memory.posHist == null) memory.posHist = [];
      if (memory.reverseMode == null) memory.reverseMode = false;
      if (memory.lastMoveAngle == null) memory.lastMoveAngle = self.angle || 0;
      if (memory.stuckTicks == null) memory.stuckTicks = 0;
      if (memory.unstuckTicks == null) memory.unstuckTicks = 0;
      if (memory.unstuckAngle == null) memory.unstuckAngle = 0;
      if (memory.lastSayTick == null) memory.lastSayTick = -999;
      if (memory.lastKills == null) memory.lastKills = self.kills || 0;
      if (memory.lastTargetId == null) memory.lastTargetId = null;
      if (memory.strafeSign == null) memory.strafeSign = (self.id && String(self.id).charCodeAt(0) % 2 === 0) ? 1 : -1;
      if (memory.lastStrafeFlip == null) memory.lastStrafeFlip = 0;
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
    // 尝试单轴滑动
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

  // 射线检测：返回 { clear, hitBrick, brickDist, brickHp, hitSteel }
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

      // 优先检查边界碰撞
      let hitBoundX = nx < bRad || nx > W - bRad;
      let hitBoundY = ny < bRad || ny > H - bRad;
      if (hitBoundX || hitBoundY) {
        // 细化到边界点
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

      // 细分回退以更准确定位墙面撞击点
      let sx = x;
      let sy = y;
      let subKind = hk;
      const subStep = 2;
      const subN = Math.max(1, Math.ceil(d / subStep));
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
      // 判定反射轴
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

  // =========================================================================
  // 3. 敌情记忆与状态解析
  // =========================================================================
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1000 };
  const hill = state.hill || { active: false };

  const enemyInfo = [];
  const hist = memory.enemyHist;
  const nowTick = state.tick || 0;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const id = e.id != null ? String(e.id) : String(i);
    let h = hist[id];
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    if (!h) {
      h = { svx: vx, svy: vy, prevVx: vx, prevVy: vy, stability: 0.75, lastTick: nowTick };
      hist[id] = h;
    } else {
      const dv = hypot(vx - h.prevVx, vy - h.prevVy);
      const instantStab = clamp(1 - dv / (cfg.tankSpeed * 1.4), 0.15, 1);
      h.stability = h.stability * 0.8 + instantStab * 0.2;
      h.svx = h.svx * 0.45 + vx * 0.55;
      h.svy = h.svy * 0.45 + vy * 0.55;
      h.prevVx = vx;
      h.prevVy = vy;
      h.lastTick = nowTick;
    }

    const dx = e.x - self.x;
    const dy = e.y - self.y;
    const dist = hypot(dx, dy);
    const angleToMe = Math.atan2(-dy, -dx);
    const aimDiffToMe = Math.abs(wrapAngle((e.turretAngle || 0) - angleToMe));
    const los = dist < 820 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius) : { clear: false };
    const aimingAtMe = los.clear && aimDiffToMe < 0.34 && (e.cooldown || 0) < 0.42 && dist < 720;
    const effHp = (e.hp || 0) + (e.shield > 0 ? cfg.damage : 0);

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

  // 清理已消失敌人的旧历史
  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  // =========================================================================
  // 4. 敌方子弹轨迹预测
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
    const maxSec = Math.min(b.life != null ? b.life : cfg.bulletLifeSec, 1.65);
    if (maxSec <= 0) continue;
    const dNow = hypot(b.x - self.x, b.y - self.y);
    if (dNow > maxSec * bSpd + 150) continue;

    const remB = Math.max(0, (b.maxBounces != null ? b.maxBounces : cfg.bounces) - (b.bounces || 0));
    const segs = traceBulletSegments(b.x, b.y, b.vx, b.vy, maxSec, remB, 8);
    const dmg = b.damage != null ? b.damage : cfg.damage;
    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      s.dmg = dmg;
      threatSegs.push(s);

      // 粗查是否直接威胁当前位置，用于生成垂直侧闪候选角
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
        if (dMin < cfg.tankRadius + cfg.bulletRadius + 48 && tHit < urgentBulletT) {
          urgentBulletT = tHit;
          urgentBullet = s;
        }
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

    // 简易二叉堆（存 nodeId 与 fScore）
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
          let l = i * 2 + 1;
          let r = l + 1;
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
        // 对角线禁止切墙角
        if (dc !== 0 && dr !== 0) {
          if (isSolid(grid[cr][nc]) || isSolid(grid[nr][cc])) continue;
        }
        const nid = cellIdx(nc, nr);
        if (closed[nid]) continue;

        let tileCost = 1.0;
        if (nt === MUD) tileCost = 1.9;
        else if (nt === BOOST) tileCost = 0.72;

        // 轻微避开极窄贴墙格（但不阻断）
        let wallAdj = 0;
        if (nc === 0 || isSolid(grid[nr][nc - 1])) wallAdj++;
        if (nc === COLS - 1 || isSolid(grid[nr][nc + 1])) wallAdj++;
        if (nr === 0 || isSolid(grid[nr - 1][nc])) wallAdj++;
        if (nr === ROWS - 1 || isSolid(grid[nr + 1][nc])) wallAdj++;
        if (wallAdj >= 2) tileCost += 0.12;

        // 圈外额外高惩罚（优先从圈内绕）
        if (zone.active) {
          const wx = nc * TS + TS * 0.5;
          const wy = nr * TS + TS * 0.5;
          const dz = hypot(wx - zone.x, wy - zone.y);
          if (dz > zone.radius - cfg.tankRadius - 12) {
            tileCost += 3.5;
          }
        }

        const tentative = curG + DIRS[k][2] * tileCost;
        if (tentative < gScore[nid]) {
          gScore[nid] = tentative;
          cameFrom[nid] = cur;
          const h = hypot(gc - nc, gr - nr) * 0.72;
          heapPush(nid, tentative + h);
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
    // 直线极近且无遮挡时直接走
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

    // 消耗已到达的路径点
    while (pts.length > 1 && hypot(pts[0].x - self.x, pts[0].y - self.y) < 16) {
      pts.shift();
    }

    // 视线前瞻平滑（确保半径 19px 能安全直过，防止切墙角卡住）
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
  // 6. 宏观战术决策（保圈 / 抢道具 / 控距拉扯 / 伸缩掩体）
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const futureZoneR = zone.active
    ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * 2.4 : 0))
    : 2000;
  const safeZoneR = Math.max(24, futureZoneR - cfg.tankRadius - 22);
  const hardZoneR = zone.active ? Math.max(20, zone.radius - cfg.tankRadius - 8) : 2000;
  const hpRatio = (self.hp || 0) / (self.maxHp || cfg.maxHp || 100);
  const enemyCount = enemyInfo.length;

  // 评估某点的敌人集火危险度
  function evalCrowdRisk(px, py) {
    let risk = 0;
    let closeCnt = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const d = hypot(px - ei.e.x, py - ei.e.y);
      if (d < 280) {
        closeCnt++;
        risk += (280 - d) * 0.22;
      }
      if (d < 150) {
        risk += (150 - d) * 0.55;
      }
    }
    if (closeCnt >= 2) risk += (closeCnt - 1) * 42;
    return risk;
  }

  // 选择主要战术关注目标（用于走位拉扯）
  let primaryThreat = null;
  let bestFocusScore = -1e9;
  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    let s = 260 - ei.dist * 0.35;
    if (ei.effHp <= cfg.damage * 1.1) s += 140;
    else if (ei.effHp <= cfg.damage * 2.1) s += 75;
    if (ei.los.clear) s += 45;
    if (ei.aimingAtMe) s += 35;
    if (ei.e.shield > 0) s -= 18;
    if (s > bestFocusScore) {
      bestFocusScore = s;
      primaryThreat = ei;
    }
  }

  // 评估道具价值
  let bestPickup = null;
  let bestPickupScore = -1e9;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);
    const dZone = hypot(p.x - zone.x, p.y - zone.y);
    if (zone.active && dZone > futureZoneR - 12 && dMe > 85) continue;

    let base = 0;
    if (p.type === 'heal') {
      const missing = (self.maxHp || cfg.maxHp) - (self.hp || 0);
      if (missing < 14) {
        // 满血绝不专门去抢中心回血，只极近顺手吃掉
        base = dMe < 55 ? 25 : -100;
      } else {
        base = (missing / (self.maxHp || 100)) * 165 + (hpRatio < 0.45 ? 70 : 0);
      }
    } else if (p.type === 'shield') {
      if ((self.shield || 0) > 0) {
        base = -100;
      } else {
        base = 108 + (hpRatio < 0.6 ? 25 : 0);
      }
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.8 ? 15 : 112;
    }

    if (base <= 0) continue;

    // 竞争判断：看是否有敌人离得更近
    let minEnDist = 9999;
    let nearbyEnemies = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ed = hypot(p.x - enemyInfo[j].e.x, p.y - enemyInfo[j].e.y);
      if (ed < minEnDist) minEnDist = ed;
      if (ed < 220) nearbyEnemies++;
    }

    let score = base - dMe * 0.16;
    if (minEnDist + 45 < dMe) score -= 75;
    if (nearbyEnemies >= 2 && !(p.type === 'heal' && hpRatio < 0.4)) {
      score -= nearbyEnemies * 38;
    }
    if (nowTick < 240 && p.type === 'heal' && hpRatio > 0.85) {
      score -= 120; // 开局绝不白冲中心维修包
    }

    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  let macroGoalX = zone.x;
  let macroGoalY = zone.y;

  // 优先级 1：出圈或极临近毒圈 -> 立刻向圈内安全区转移
  if (zone.active && distToZoneCenter > safeZoneR + 12) {
    const dirIn = Math.atan2(zone.y - self.y, zone.x - self.x);
    const targetDistFromCenter = Math.max(0, safeZoneR - 45);
    macroGoalX = zone.x - Math.cos(dirIn) * targetDistFromCenter;
    macroGoalY = zone.y - Math.sin(dirIn) * targetDistFromCenter;
    // 如果圈内刚好顺路有高价值道具，微调过去
    if (bestPickup && bestPickupScore > 65 && hypot(bestPickup.x - zone.x, bestPickup.y - zone.y) < safeZoneR) {
      macroGoalX = bestPickup.x;
      macroGoalY = bestPickup.y;
    }
  } else if (hill.active && !bestPickup) {
    // 兼容据点模式
    macroGoalX = hill.x;
    macroGoalY = hill.y;
  } else if (bestPickup && bestPickupScore > 38) {
    // 优先级 2：高价值道具
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
  } else if (primaryThreat) {
    // 优先级 3：战术站位（残血收割 / 中远控距 / 冷却期掩体伸缩 / 远离人堆）
    const te = primaryThreat.e;
    const killMode = primaryThreat.effHp <= cfg.damage * 2.1 && hpRatio > 0.42;
    const hideMode = hpRatio < 0.34 && enemyCount >= 3;
    const idealDist = hideMode ? 430 : killMode ? 205 : (enemyCount >= 5 ? 345 : 275);
    const needPeek = (self.cooldown || 0) <= 0.24 && !hideMode;

    // 定期切换绕行方向，避免被预判
    if (nowTick - memory.lastStrafeFlip > 110) {
      memory.strafeSign = -memory.strafeSign;
      memory.lastStrafeFlip = nowTick;
    }

    const baseAng = Math.atan2(self.y - te.y, self.x - te.x);
    const candSpots = [];
    // 在自身周围与目标周围采样 10 个战术站位点
    const offsets = [0, 0.55 * memory.strafeSign, -0.55 * memory.strafeSign, 1.15 * memory.strafeSign, -1.15 * memory.strafeSign];
    for (let i = 0; i < offsets.length; i++) {
      const a = baseAng + offsets[i];
      candSpots.push({
        x: clamp(te.x + Math.cos(a) * idealDist, TS, W - TS),
        y: clamp(te.y + Math.sin(a) * idealDist, TS, H - TS),
      });
    }
    // 也加入围绕当前位置的近距拉扯/找掩体点
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TWO_PI;
      candSpots.push({
        x: clamp(self.x + Math.cos(a) * 110, TS, W - TS),
        y: clamp(self.y + Math.sin(a) * 110, TS, H - TS),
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
      sc -= Math.abs(dToTarget - idealDist) * 0.28;
      sc -= dToSelf * 0.08;
      sc -= evalCrowdRisk(sp.x, sp.y) * (hideMode ? 1.5 : 1.0);

      // 圈内居中一点更有安全余量
      if (zone.active) {
        sc -= Math.max(0, dz - safeZoneR * 0.72) * 0.25;
      }

      // 地形奖惩
      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 65;
      else if (t === BOOST) sc += 22;

      // 伸缩炮掩体节奏
      const losFromSpot = raycastLine(sp.x, sp.y, te.x, te.y, cfg.bulletRadius);
      if (needPeek) {
        sc += losFromSpot.clear ? 38 : -18;
      } else {
        // 冷却期间或残血保守期偏好有掩体遮挡的位置
        sc += losFromSpot.clear ? -16 : 28;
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

  // =========================================================================
  // 7. 局部 DWA 动态窗口评估（躲弹 + 躲枪线 + 防撞墙 + 保圈 + 赶路）
  // =========================================================================
  // 构建候选移动方向集
  const candAngles = [];
  for (let i = 0; i < 16; i++) {
    candAngles.push((i / 16) * TWO_PI - PI);
  }
  const navAngle = Math.atan2(navPoint.y - self.y, navPoint.x - self.x);
  candAngles.push(navAngle);
  // 若有紧急炮弹，显式加入精准垂直左右侧闪角
  if (urgentBullet) {
    const bAng = Math.atan2(urgentBullet.vy, urgentBullet.vx);
    candAngles.push(wrapAngle(bAng + PI * 0.5));
    candAngles.push(wrapAngle(bAng - PI * 0.5));
    candAngles.push(wrapAngle(bAng + PI * 0.35));
    candAngles.push(wrapAngle(bAng - PI * 0.35));
  }

  // 解析评估一段折线运动对所有敌弹的最小距离风险
  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    const hitR = cfg.tankRadius + cfg.bulletRadius + 4;
    const warnR = hitR + 20;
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
          const r = (9000 + (hitR - dMin) * 260) * (b.dmg / 14) / (0.22 + tHit);
          if (r > minSegRisk) minSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 750 * (b.dmg / 14) / (0.3 + tHit);
          if (r > minSegRisk) minSegRisk = r;
        }
      }
      totalRisk += minSegRisk;
    }
    return totalRisk;
  }

  // 评估某个候选动作（isStop=true 代表原地停步）
  const SIM_DTS = [0.14, 0.16, 0.20, 0.22]; // 共前向预测 0.72s
  const myCurAngle = self.angle || 0;
  const distToNavNow = hypot(navPoint.x - self.x, navPoint.y - self.y);

  function evaluateMotionCandidate(dirAngle, isStop) {
    let x = self.x;
    let y = self.y;
    let t = 0;
    const pts = [{ x, y, t: 0 }];
    let blockedCount = 0;
    let mudSteps = 0;
    let boostSteps = 0;

    // 计算双向转向耗时
    let turnErr = 0;
    if (!isStop) {
      const fwdErr = Math.abs(wrapAngle(dirAngle - myCurAngle));
      const revErr = Math.abs(wrapAngle(dirAngle - (myCurAngle + PI)));
      turnErr = Math.min(fwdErr, revErr);
    }
    const turnLag = turnErr / cfg.chassisTurnRate;
    const ux = isStop ? 0 : Math.cos(dirAngle);
    const uy = isStop ? 0 : Math.sin(dirAngle);

    for (let i = 0; i < SIM_DTS.length; i++) {
      const dtStep = SIM_DTS[i];
      if (!isStop) {
        // 考虑转向完成前的有效速度系数
        const tMid = t + dtStep * 0.5;
        const effFactor = tMid < turnLag ? clamp(Math.cos(turnErr * (1 - tMid / (turnLag + 1e-4))), 0.15, 1) : 1;
        const scale = tileSpeedScaleAt(x, y);
        if (scale < 0.8) mudSteps++;
        else if (scale > 1.2) boostSteps++;
        const spd = cfg.tankSpeed * scale * effFactor;
        const res = stepTankSlide(x, y, ux * spd, uy * spd, dtStep, cfg.tankRadius + 0.3);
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
        score -= 1800 + (dzEnd - hardZoneR) * 45;
      } else if (dzEnd > safeZoneR) {
        score -= (dzEnd - safeZoneR) * 18;
      }
      if (distToZoneCenter > safeZoneR) {
        score += (distToZoneCenter - dzEnd) * 14;
      }
      if (dzMid > hardZoneR) {
        score -= 500;
      }
    }

    // 3. 敌方预瞄枪线规避 + 避免与其他车相撞/被贴脸
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);

      // 物理防碰撞/防近身贴死
      const minKeep = (ei.effHp <= cfg.damage * 1.5 && hpRatio > 0.45) ? 75 : 135;
      if (dEnd < minKeep) {
        score -= (minKeep - dEnd) * 3.2;
      }
      if (dEnd < cfg.tankRadius * 2 + 10) {
        score -= 350;
      }

      // 敌方正在瞄准我 -> 横向离开其炮口射线
      if (ei.aimingAtMe) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 720) {
          const perp = Math.abs(vx * ty - vy * tx);
          if (perp < cfg.tankRadius + 24) {
            score -= (cfg.tankRadius + 24 - perp) * 8.5;
          }
        }
      }
    }

    // 4. 导航向目标推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * 2.4;

    // 5. 地形与碰撞代价
    score -= blockedCount * 65;
    score -= mudSteps * 22;
    score += boostSteps * 10;

    // 6. 惯性平滑，防止两对称方向抖动
    if (!isStop) {
      const diffPrev = Math.abs(wrapAngle(dirAngle - memory.lastMoveAngle));
      score -= diffPrev * 7;
      // 略微惩罚高转向角以便瞬时反应
      score -= turnErr * 5;
    } else {
      // 非必要尽量保持机动（防被静态预瞄打中），除非已经到位且非常安全
      score -= distToNavNow > 24 ? 38 : 6;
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
      // 找一个最空旷可走的方向脱困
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
      memory.unstuckTicks = 16;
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

    // 带滞后选择正向或倒车
    if (memory.reverseMode) {
      if (absFwd + 0.28 < absRev) memory.reverseMode = false;
    } else {
      if (absRev + 0.28 < absFwd) memory.reverseMode = true;
    }

    const activeErr = memory.reverseMode ? revErr : fwdErr;
    const absErr = Math.abs(activeErr);
    turnCmd = clamp(activeErr / (cfg.chassisTurnRate * 0.14), -1, 1);

    let speedMag = 1.0;
    if (absErr > 1.25) speedMag = 0.0;
    else if (absErr > 0.55) speedMag = Math.cos(absErr);
    else speedMag = 1.0;

    // 接近最终目标且非躲弹时平稳减速
    if (threatSegs.length === 0 && distToNavNow < 22) {
      speedMag *= clamp(distToNavNow / 22, 0.25, 1);
    }

    moveCmd = memory.reverseMode ? -speedMag : speedMag;
  }

  // =========================================================================
  // 10. 火控系统（解析提前量 + 直射校验 + 钢墙一跳反弹 + 破砖兜底）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  // 预测目标位置（二次迭代 + 稳定性缩放 + 墙体夹紧）
  function predictTargetPos(ei, extraDist) {
    const e = ei.e;
    const vx = ei.svx;
    const vy = ei.svy;
    const vSpd = hypot(vx, vy);
    const bSpd = cfg.bulletSpeed;
    const d0 = hypot(e.x - self.x, e.y - self.y) + (extraDist || 0);
    let t = Math.max(0, (d0 - cfg.muzzleDist) / bSpd);

    for (let it = 0; it < 2; it++) {
      // 远距离且不稳定时保守收敛提前量，避免被蛇皮晃飞
      const leadScale = clamp(ei.stability * (1 - clamp((t - 0.55) * 0.45, 0, 0.45)), 0.35, 1.0);
      const px = e.x + vx * t * leadScale;
      const py = e.y + vy * t * leadScale;
      const d = hypot(px - self.x, py - self.y) + (extraDist || 0);
      t = Math.max(0, (d - cfg.muzzleDist) / bSpd);
    }

    const finalScale = vSpd < 8 ? 0 : clamp(ei.stability * (1 - clamp((t - 0.55) * 0.45, 0, 0.45)), 0.35, 1.0);
    let px = e.x + vx * t * finalScale;
    let py = e.y + vy * t * finalScale;

    // 若预测点落入墙体，沿移动方向回退至墙边缘，防止向墙内打空炮
    const eRad = e.radius || cfg.tankRadius;
    if (circleHitsSolid(px, py, eRad * 0.85)) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 5; k++) {
        const mid = (lo + hi) * 0.5;
        const tx = e.x + (px - e.x) * mid;
        const ty = e.y + (py - e.y) * mid;
        if (circleHitsSolid(tx, ty, eRad * 0.85)) hi = mid;
        else lo = mid;
      }
      px = e.x + (px - e.x) * lo;
      py = e.y + (py - e.y) * lo;
    }
    return { x: px, y: py, t };
  }

  // 检查射击线是否会误伤/被队友挡住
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

  // 一跳反弹求解（镜像法 + 真实物理复验）
  function findBankShot(ei) {
    if (cfg.bounces < 1) return null;
    const segs = memory.steelSegs;
    if (!segs || segs.length === 0) return null;

    const e = ei.e;
    const eRad = e.radius || cfg.tankRadius;
    // 先用估计折线时间预判目标位置
    const pred = predictTargetPos(ei, 120);
    if (pred.t > 1.45) return null;
    const tx = pred.x;
    const ty = pred.y;

    let bestBank = null;
    let bestBankDist = 1e9;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      let mx, my, ix, iy;

      if (s.axis === 'h') {
        // 双方必须在反射面法线正侧
        if ((self.y - s.coord) * s.ny <= 6 || (ty - s.coord) * s.ny <= 6) continue;
        mx = tx;
        my = 2 * s.coord - ty;
        const denom = my - self.y;
        if (Math.abs(denom) < 1e-3) continue;
        const f = (s.coord - self.y) / denom;
        if (f <= 0.02 || f >= 0.98) continue;
        ix = self.x + (mx - self.x) * f;
        iy = s.coord;
        if (ix < s.min + 4 || ix > s.max - 4) continue;
      } else {
        if ((self.x - s.coord) * s.nx <= 6 || (tx - s.coord) * s.nx <= 6) continue;
        mx = 2 * s.coord - tx;
        my = ty;
        const denom = mx - self.x;
        if (Math.abs(denom) < 1e-3) continue;
        const f = (s.coord - self.x) / denom;
        if (f <= 0.02 || f >= 0.98) continue;
        ix = s.coord;
        iy = self.y + (my - self.y) * f;
        if (iy < s.min + 4 || iy > s.max - 4) continue;
      }

      const pathDist = hypot(ix - self.x, iy - self.y) + hypot(tx - ix, ty - iy);
      if (pathDist > 560 || pathDist >= bestBankDist) continue;

      const aim = Math.atan2(iy - self.y, ix - self.x);
      const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
      const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius) !== 0) continue;

      // 用真实弹道模拟器检验是否真的能反弹命中目标预测点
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

      // 检查第 2 段（反弹后）是否命中预测位置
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

    if (ray.clear && !hitsAllyOnSegment(muzX, muzY, pred.x, pred.y)) {
      const angDiff = Math.abs(wrapAngle(aim - curTurret));
      let sc = 240 - ei.dist * 0.28;
      // 残血收割高额加权
      if (ei.effHp <= cfg.damage * 1.05) sc += 210;
      else if (ei.effHp <= cfg.damage * 2.05) sc += 95;
      // 命中率修正
      sc += ei.stability * 45;
      if (ei.inMud) sc += 40;
      if (ei.aimingAtMe && ei.dist < 420) sc += 55;
      if (e.shield > 0) sc -= 15;
      // 炮塔转动成本与目标粘性
      sc -= angDiff * 48;
      if (memory.lastTargetId === ei.id) sc += 18;
      // 极远且目标极不稳定时降低射击意愿
      if (ei.dist > 580 && ei.stability < 0.55) sc -= 65;

      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'direct',
          targetId: ei.id,
          aimAngle: aim,
          dist: hypot(pred.x - self.x, pred.y - self.y),
          targetRad: e.radius || cfg.tankRadius,
          stability: ei.stability,
          effHp: ei.effHp,
        };
      }
    } else if (ray.hitBrick && ei.dist < 320 && ray.brickHp <= 2 && ray.brickDist < 240) {
      // 隔薄砖墙打穿（低优先级兜底）
      const sc = 45 - ei.dist * 0.1 - ray.brickHp * 18;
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
        };
      }
    } else if (ei.dist < 480) {
      bankCandidates.push(ei);
    }
  }

  // 当没有极优直射目标时，对最多 3 个高优先被遮挡敌人尝试钢墙反弹炮
  const needBankCheck =
    cfg.bounces >= 1 &&
    bankCandidates.length > 0 &&
    (!bestShot || bestShot.kind === 'brick' || (bestShotScore < 180 && (self.cooldown || 0) < 0.35));

  if (needBankCheck) {
    bankCandidates.sort((a, b) => (a.effHp - b.effHp) * 2 + (a.dist - b.dist) * 0.4);
    const maxCheck = Math.min(3, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const ei = bankCandidates[i];
      const bk = findBankShot(ei);
      if (bk) {
        const angDiff = Math.abs(wrapAngle(bk.aimAngle - curTurret));
        let sc = 175 - bk.dist * 0.25 - angDiff * 35;
        if (ei.effHp <= cfg.damage * 1.05) sc += 190;
        else if (ei.effHp <= cfg.damage * 2.05) sc += 80;
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            kind: 'bank',
            targetId: ei.id,
            aimAngle: bk.aimAngle,
            dist: bk.dist,
            targetRad: (ei.e.radius || cfg.tankRadius) * 0.8,
            stability: ei.stability,
            effHp: ei.effHp,
          };
        }
      }
    }
  }

  // 炮塔预瞄与开火门控
  let aimAngle = curTurret;
  let fire = false;

  if (bestShot) {
    memory.lastTargetId = bestShot.targetId;
    aimAngle = bestShot.aimAngle;
    const err = Math.abs(wrapAngle(aimAngle - curTurret));
    const angularRad = Math.atan2(bestShot.targetRad * 0.72, Math.max(40, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.025, 0.065)
      : clamp(angularRad, 0.035, 0.14);

    // 炮口安全校验 + 冷却归零 + 精度达标
    if ((self.cooldown || 0) <= 0.02 && err <= maxErr) {
      const fireMuzX = self.x + Math.cos(curTurret) * cfg.muzzleDist;
      const fireMuzY = self.y + Math.sin(curTurret) * cfg.muzzleDist;
      if (bulletHitKind(fireMuzX, fireMuzY, cfg.bulletRadius) === 0) {
        // 远距离打高速不稳目标时略微克制，避免浪费冷却
        const skipLowProb = bestShot.kind === 'direct' && bestShot.dist > 640 && bestShot.stability < 0.45 && bestShot.effHp > cfg.damage * 2;
        if (!skipLowProb) {
          fire = true;
        }
      }
    }
  } else if (primaryThreat) {
    // 暂无可射路径时，预瞄主威胁方向
    aimAngle = Math.atan2(primaryThreat.e.y - self.y, primaryThreat.e.x - self.x);
  } else {
    aimAngle = Math.atan2(zone.y - self.y, zone.x - self.x);
  }

  // =========================================================================
  // 11. 车载无线电（简短、克制、不刷屏）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;
  if (nowTick === 12) {
    say = '先保血，侧面架炮等你';
    memory.lastSayTick = nowTick;
  } else if (curKills > memory.lastKills) {
    memory.lastKills = curKills;
    if (nowTick - memory.lastSayTick > 180) {
      const lines = ['收下这分，谢谢配合', '残血还敢露头？', '走位不错，下把注意'];
      say = lines[curKills % lines.length];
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
