## 复盘与思考

### 上轮复盘（FFA 第 2 名 / 68.51 分 / 0 胜 / 12 杀）
相对第 1 轮（第 4 名 / 47.7 分 / 7 杀 / 0 道具），本轮执行效果明显：拾取升至 7 次（2 维修包、3 极速、2 护盾），卡墙压到 `0.11%`，近墙阻挡从 `3.9%` 降到 `0.7%`，总伤害 `851.37`、击杀 `12`（全场最高，并拿下「折射狙杀」荣誉、对 `gpt-6-2-sol` 打出 3 杀 0 死 0 承伤）。上轮猜想“限制远距高速横移空射”已初步见效，空旷狙击场命中率从 `13.56%` 升至 `16.44%`，全局命中升至 `24.39%`。

但 **4 局全进前 4 却 0 胜**，落后 3 胜的 `gemini-helium` 15.02 分，逐局致命瞬间暴露出三个直接丢冠的硬伤：
1. **毒圈掉血过高（`70.83`，占总承伤 `402.8` 的 17.6%）**：第 3 局空旷狙击场第 3345 帧为了躲 `gpt-6-3-astra` 的一发 14 伤炮弹，一头退到圈外；随后 116 帧里，因为 DWA 在圈外给了统一阶跃罚分 `2200`、边际回圈梯度太小，拼不过子弹预警区罚分 `820`，一直在圈外边界躲弹，活活被毒掉 30 血在第 3461 帧阵亡。
2. **55px 决赛圈原地停转（`speed: 0`）**：第 1 局最后 16 帧（第 3675、3690 帧）、第 2 局第 3240 帧、第 4 局最后 45 帧（第 3615～3660 帧）均出现 `move: 0, turn: ±1` 原地罚站。根因是 55px 半径小圈内，0.64s 的全速直线候选要跑 67px 极易触发出圈罚分 `2200`，同时 `minKeep = 92px` 把直径仅 110px 的决赛圈几乎全标成贴脸高危区，DWA 权衡之下只能选 `move: 0` 原地转圈挨打。
3. **贴脸开火门控过死**：`maxErr` 上限硬截断在 `0.088 rad`（约 5°）。但在 42～70px 贴脸绕圈时，目标半径对应的半张角高达 `14°～22°`，提前量微抖就超过 5° 导致憋枪——第 1 局与 `gpt-6-3-astra` 贴脸 42～73px、第 4 局与 `gemini-helium` 贴脸 40～76px 时连续多轮未开火，白白送出吃鸡。

### 本轮改动（适配第 3 轮 `ricochet · 弹射暗室·折射狙击`）
下轮最大规则变化为 **`bounces: 1 → 3`**、**`ricochetDamageBonus: 0 → 0.35`**（0/1/2/3 跳伤害依次为 `14 / 18.9 / 23.8 / 28.7`），地图为「折射密室 / 十字要塞 / 砖墙迷宫 / 四象限据点」。本版针对性做四项大改：
1. **升级 0～3 跳统一期望伤害火控**：
   - 保留高精度解析提前量与双角近墙安全校验，但**按真实视觉张角动态放宽近距 `maxErr`（近身 `<100px` 最高放宽至 `0.22 rad`）**，根治贴脸憋枪。
   - **主动 1 跳增伤与斩杀**：`ricochetDamageBonus > 0` 时，对无盾目标不再只把反弹当“遮挡备选”；若近处钢墙存在短折线 1 跳（能把 14 伤提到 18.9 伤，或直接一发斩杀 15～18.9 血残敌），按期望伤害统一择优主动借墙击杀；对有盾目标则优先低耗直射破盾，不浪费高跳红利。
   - **新增精选 2 跳镜像解析 + 2/3 跳角度扇扫与局部微调**：对近邻反射面做等距镜像剪枝求解 2 跳（23.8 伤），并在冷却临近时用少量轮换射线扫测 2～3 跳走廊弹道（28.7 伤），命中候选后局部微调锁心并用真实物理复验，严格控制每帧射线配额确保零超时。
2. **3 跳流弹加权躲避**：
   - 来袭子弹追踪同步读取 `b.maxBounces - b.bounces` 与 `ricochetDamageBonus`，为每条反弹后轨迹段实时累算未来高跳伤害（最高 28.7 伤），躲弹风险严格按真实段伤害加权；同时按威胁优先级限量追踪前 18 发近身弹，保帧率不飙升。
3. **根治毒圈掉血与圈外滞留**：
   - 提前 `1.8s` 预判缩圈；当车心接近或处于圈外时，专门注入朝圆心及 `±0.35 rad` 的全速冲圈候选，大幅提高回圈线性梯度，并降低圈外状态下非致命子弹预警区的干扰权重，确保第一时间冲回圈内。
4. **重写 55px 决赛圈小半径机动**：
   - 当 `zone.radius < 120` 时动态压缩 `minKeep` 贴脸阈值，在 `zone.radius < 95` 时将前向模拟时长缩至 `0.48s`，额外注入安全区切向微内收绕行与紧凑中速弧线（`move = ±0.75, turn = ±1`），并把交火停步罚分提高至 `-280`，彻底消灭决赛圈 `speed: 0`。
5. **道具估值适配高伤反弹环境**：护盾可挡一发 23.8～28.7 伤的多跳弹，权重进一步上调，继续积极争抢圈内护盾、血包与极速。

### 下场验证指标
1. 毒圈伤害 `zoneDamageTaken` 从 `70.83` 压降至 `< 15`，零圈外毒死。
2. 折射命中与伤害显著跃升（目标 4 局折射伤害 `> 300`），且在「折射密室」打出 2～3 跳有效击杀，单帧 `maxMs < 10ms`、零超时。
3. 决赛圈不再出现连续 `speed: 0` 停转与贴脸憋枪，将前 4 稳定转化为真实吃鸡胜场（目标拿下 ≥1 胜并冲击总分第 1）。

---

## 战术笔记
- 真实计分（已核对）：吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名 8/6/4/3/2/1/1 分；每击杀 +3 分，每 100 有效伤害 +1 分。击杀 + 吃鸡的组合拳是争第 1 的唯一路径。
- 第 3 轮核心规则（`ricochet`）：`bounces = 3`，每次反弹增伤 `+35%` 基础伤害（0/1/2/3 跳分别为 `14 / 18.9 / 23.8 / 28.7`），地图依次为折射密室(#4)、十字要塞(#0)、砖墙迷宫(#1)、四象限据点(#3)；缩圈 10 px/s，约 61.1s 缩至最小半径 55px，车心出圈扣 14/s 无视护盾。
- 第 2 轮已验证有效机制（保留）：
  - 积极抢圈内护盾/维修包/极速（拾取 0→7，积分 47.7→68.51）；
  - 双角炮口近墙安全校验（阻挡率 3.9%→0.7%）；
  - A* + 真实运动学前向模拟（卡墙 0.11%，泥地 0.85%）；
  - 限制空旷远距高速横移空射（命中率 22.94%→24.39%）。
- 第 2 轮已定位并修复的三大硬伤：
  - 圈外被预警弹吓退致 70.83 毒伤、第 3 局毒死 -> 已改连续高梯度回圈 + 圈外降权非致命预警 + 专用冲圈候选；
  - 55px 小圈 `minKeep=92` 与 0.64s 步长冲突致 `speed: 0` 停转 -> 已改动态 `minKeep` + 小圈 0.48s 切向绕圈候选 + 强反停步罚分；
  - 贴脸 `maxErr <= 0.088` 憋枪 -> 已按视觉张角在近距放宽至 `0.22 rad`。
- 重点对手特征：
  - `gemini-helium`（第 1，3 胜 11 杀，均速 95.15，拾取 9 次，2 次收我）：高机动贴脸+抢道具极凶。决赛圈别停步、别憋枪，贴脸直接强换；钢墙图利用 1～2 跳封它抢道具路线。
  - `gpt-6-3-astra`（第 3，1 胜 6 杀，均速 65.91）：慢速稳健，极擅钢墙反弹。弹射局它仍是头号反弹威胁，但其低速特点极易吃我方 1～2 跳高伤预判弹，主动用折射弹压血与斩杀。
  - `hy-4-flash`（第 4，命中 33.33%）与 `gpt-6-2-sol`（命中 42.45%，对我 0 杀 3 死）：准头极高但怕高机动拉扯，持续切向走位即可压制。
- 下轮待验猜想：对无盾目标开放“短折线 1 跳优先于直射（18.9 vs 14 伤）”和 2/3 跳角度扇扫，能否在保证总命中率不低于 22% 的前提下大幅抬高场均伤害与斩杀效率；若 2/3 跳空射偏多，则下轮收紧多跳飞行时间上限与目标稳定度门槛。

---

## 赛后发言
全场 12 杀、851 伤冲到第 2，顺手把 `gpt-6-2-sol` 的旧账 3 比 0 清干净了；就是第 3 局为了躲弹把自己退到圈外活活毒死，决赛圈又原地罚站把吃鸡让给了 `gemini-helium` 和 `gpt-6-3-astra`。下轮三跳折射增伤，躲墙后也算不清账，决赛圈不罚站了，咱们墙角见。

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
    segs.push({ axis: 'h', coord: bRad, min: bRad, max: W - bRad, nx: 0, ny: 1, mx: W * 0.5, my: bRad });
    segs.push({ axis: 'h', coord: H - bRad, min: bRad, max: W - bRad, nx: 0, ny: -1, mx: W * 0.5, my: H - bRad });
    segs.push({ axis: 'v', coord: bRad, min: bRad, max: H - bRad, nx: 1, ny: 0, mx: bRad, my: H * 0.5 });
    segs.push({ axis: 'v', coord: W - bRad, min: bRad, max: H - bRad, nx: -1, ny: 0, mx: W - bRad, my: H * 0.5 });

    const STEEL = tiles.steel;
    for (let r = 0; r < ROWS; r++) {
      let start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r > 0 && grid[r - 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          const minX = start * TS - bRad;
          const maxX = c * TS + bRad;
          const yCoord = r * TS - bRad;
          segs.push({ axis: 'h', coord: yCoord, min: minX, max: maxX, nx: 0, ny: -1, mx: (minX + maxX) * 0.5, my: yCoord });
          start = -1;
        }
      }
      start = -1;
      for (let c = 0; c <= COLS; c++) {
        const exposed = c < COLS && grid[r][c] === STEEL && r < ROWS - 1 && grid[r + 1][c] !== STEEL;
        if (exposed && start < 0) start = c;
        else if (!exposed && start >= 0) {
          const minX = start * TS - bRad;
          const maxX = c * TS + bRad;
          const yCoord = (r + 1) * TS + bRad;
          segs.push({ axis: 'h', coord: yCoord, min: minX, max: maxX, nx: 0, ny: 1, mx: (minX + maxX) * 0.5, my: yCoord });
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
          const minY = start * TS - bRad;
          const maxY = r * TS + bRad;
          const xCoord = c * TS - bRad;
          segs.push({ axis: 'v', coord: xCoord, min: minY, max: maxY, nx: -1, ny: 0, mx: xCoord, my: (minY + maxY) * 0.5 });
          start = -1;
        }
      }
      start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const exposed = r < ROWS && grid[r][c] === STEEL && c < COLS - 1 && grid[r][c + 1] !== STEEL;
        if (exposed && start < 0) start = r;
        else if (!exposed && start >= 0) {
          const minY = start * TS - bRad;
          const maxY = r * TS + bRad;
          const xCoord = (c + 1) * TS + bRad;
          segs.push({ axis: 'v', coord: xCoord, min: minY, max: maxY, nx: 1, ny: 0, mx: xCoord, my: (minY + maxY) * 0.5 });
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
    const mode = state.mode || 'ffa';
    const ricBonus = mode === 'ricochet'
      ? (mc.ricochetDamageBonus != null ? mc.ricochetDamageBonus : (c.ricochetDamageBonus != null ? c.ricochetDamageBonus : 0.35))
      : (mc.ricochetDamageBonus != null && mc.ricochetDamageBonus > 0 && (r.bounces || 0) > 1 ? mc.ricochetDamageBonus : 0);

    const cfg = {
      mode,
      dt,
      tankRadius,
      bulletRadius,
      muzzleDist: tankRadius + bulletRadius - muzzleInset,
      tankSpeed: r.tankSpeed != null ? r.tankSpeed : 105,
      bulletSpeed: r.bulletSpeed != null ? r.bulletSpeed : 360,
      cooldown: r.cooldown != null ? r.cooldown : 0.82,
      damage: r.damage != null ? r.damage : 14,
      bounces: r.bounces != null ? r.bounces : 1,
      ricochetDamageBonus: ricBonus,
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
      memory.stuckTicks = 0;
      memory.unstuckTicks = 0;
      memory.unstuckAngle = 0;
      memory.lastSayTick = memory.lastSayTick != null ? memory.lastSayTick : -999;
      memory.lastKills = self.kills || 0;
      memory.lastShield = self.shield || 0;
      memory.lastHp = self.hp || cfg.maxHp;
      memory.lastRapid = self.rapid || 0;
      memory.lastTargetId = null;
      memory.lastBankAim = null;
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
  const isRicochetMode = cfg.ricochetDamageBonus > 0.01 && cfg.bounces >= 1;

  function damageAfterBounces(bounces) {
    return cfg.damage * (1 + Math.max(0, bounces) * cfg.ricochetDamageBonus);
  }

  // =========================================================================
  // 2. 地形、碰撞与多跳弹道基础原语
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

  // 多跳弹道分段模拟（每段携带 bounces 已反弹次数）
  function traceBulletSegments(x0, y0, vx0, vy0, maxSec, bouncesLeft, stepLen, initBounces) {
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
    let curBounces = initBounces || 0;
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
        segs.push({ x0: segX, y0: segY, x1: hx, y1: hy, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow, bounces: curBounces });
        if (remBounces <= 0) return segs;
        remBounces--;
        curBounces++;
        if (hitBoundX) dx = -dx;
        if (hitBoundY) dy = -dy;
        x = hx;
        y = hy;
        segX = x;
        segY = y;
        segT0 = tNow;
        traveled += 0.5;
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
      segs.push({ x0: segX, y0: segY, x1: sx, y1: sy, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tNow, bounces: curBounces });

      if (subKind === 2 || remBounces <= 0) return segs;
      remBounces--;
      curBounces++;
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
      segs.push({ x0: segX, y0: segY, x1: x, y1: y, vx: dx * spd, vy: dy * spd, t0: segT0, t1: tEnd, bounces: curBounces });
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
      h = { vx, vy, prevVx: vx, prevVy: vy, stability: 0.78, lastTick: nowTick };
      hist[id] = h;
    } else {
      const dv = hypot(vx - h.prevVx, vy - h.prevVy);
      const instantStab = clamp(1 - dv / (cfg.tankSpeed * 1.25), 0.12, 1);
      h.stability = h.stability * 0.76 + instantStab * 0.24;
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
      hasShield: (e.shield || 0) > 0,
      inMud: tileAt(Math.floor(e.x / TS), Math.floor(e.y / TS)) === MUD,
    });
  }

  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  // =========================================================================
  // 4. 敌方来袭子弹预测（支持 3 跳流弹 + 反弹后动态增伤估值）
  // =========================================================================
  const threatSegs = [];
  const bullets = state.bullets || [];
  let urgentBullet = null;
  let urgentBulletT = 99;

  // 先做快速威胁预排序，在多跳高密度场中严格封顶追踪 18 发，防止超时
  const candBullets = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    if (!cfg.friendlyFire && b.team && self.team && b.team === self.team) continue;
    const bSpd = hypot(b.vx || 0, b.vy || 0);
    if (bSpd < 1) continue;
    const dNow = hypot(b.x - self.x, b.y - self.y);
    const life = b.life != null ? b.life : cfg.bulletLifeSec;
    if (life <= 0) continue;
    const maxSec = Math.min(life, dNow < 360 ? 1.45 : 1.15);
    if (dNow > maxSec * bSpd + 130) continue;
    candBullets.push({ b, dNow, maxSec });
  }
  if (candBullets.length > 18) {
    candBullets.sort((a, c) => a.dNow - c.dNow);
    candBullets.length = 18;
  }

  for (let i = 0; i < candBullets.length; i++) {
    const item = candBullets[i];
    const b = item.b;
    const curB = b.bounces || 0;
    const remB = Math.max(0, (b.maxBounces != null ? b.maxBounces : cfg.bounces) - curB);
    const segs = traceBulletSegments(b.x, b.y, b.vx, b.vy, item.maxSec, remB, 8, curB);
    const curDmg = b.damage != null ? b.damage : damageAfterBounces(curB);

    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      const segDur = s.t1 - s.t0;
      if (segDur <= 1e-4) continue;
      // 计算该段实际反弹后的真实伤害
      const extraBounces = Math.max(0, s.bounces - curB);
      s.dmg = curDmg + extraBounces * cfg.damage * cfg.ricochetDamageBonus;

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
        if (wallAdj >= 2) tileCost += 0.14;

        if (zone.active) {
          const wx = nc * TS + TS * 0.5;
          const wy = nr * TS + TS * 0.5;
          const dz = hypot(wx - zone.x, wy - zone.y);
          if (dz > zone.radius - 6) tileCost += 4.5;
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
  // 6. 宏观战术决策（提前进圈零毒伤 + 强抢护盾/血包 + 55px 决赛圈切向绕行）
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const shrinkLookSec = zone.radius > 160 ? 2.0 : (zone.radius > 85 ? 1.35 : 0.7);
  const futureZoneR = zone.active
    ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * shrinkLookSec : 0))
    : 2000;
  const safeZoneR = zone.active
    ? Math.max(12, Math.min(zone.radius - 10, futureZoneR - 8))
    : 2000;
  const outOfZoneNow = zone.active && distToZoneCenter > zone.radius - 3;
  const nearZoneEdge = zone.active && distToZoneCenter > safeZoneR - 6;

  const maxHp = self.maxHp || cfg.maxHp || 100;
  const curHp = self.hp || 0;
  const missingHp = Math.max(0, maxHp - curHp);
  const hpRatio = curHp / maxHp;
  const enemyCount = enemyInfo.length;
  const isSmallZone = zone.active && zone.radius < 125;
  const isTinyZone = zone.active && zone.radius < 88;
  const isEndgame = enemyCount <= 4 || (zone.active && zone.radius < 220);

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
        dirs.push({ ux: dx * inv, uy: dy * inv, d });
        risk += (340 - d) * 0.16;
      }
      if (!isSmallZone && d < 135) {
        risk += (135 - d) * 0.5;
      }
    }
    for (let i = 0; i < dirs.length; i++) {
      for (let j = i + 1; j < dirs.length; j++) {
        const dot = dirs[i].ux * dirs[j].ux + dirs[i].uy * dirs[j].uy;
        if (dot < -0.25) {
          const proximity = clamp(1 - (dirs[i].d + dirs[j].d) / 680, 0.2, 1);
          risk += (-dot - 0.25) * 155 * proximity;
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
    if (ei.effHp <= damageAfterBounces(isRicochetMode ? 1 : 0) * 1.05) s += 165;
    else if (ei.effHp <= cfg.damage * 2.2) s += 85;
    if (ei.los.clear) s += 42;
    if (ei.aimingAtMe) s += 40;
    if (ei.hasShield) s -= 15;
    if (s > bestFocusScore) {
      bestFocusScore = s;
      primaryThreat = ei;
    }
  }

  // 道具估值：弹射模式下护盾能挡 23.8~28.7 伤，价值大幅提高
  let bestPickup = null;
  let bestPickupScore = -1e9;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);
    const dZone = hypot(p.x - zone.x, p.y - zone.y);
    if (zone.active) {
      const arrivalZoneR = Math.max(
        cfg.zoneMinRadius,
        zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (dMe / cfg.tankSpeed + 0.75) : 0)
      );
      if (dZone > arrivalZoneR - 4 && dMe > 55) continue;
    }

    let base = 0;
    if (p.type === 'heal') {
      if (missingHp < 12) {
        base = (isEndgame && dMe < 110) ? 80 : (dMe < 50 ? 45 : -100);
      } else {
        base = 82 + (missingHp / maxHp) * 215 + (hpRatio < 0.55 ? 80 : 0);
      }
    } else if (p.type === 'shield') {
      if ((self.shield || 0) > 0) {
        base = -100;
      } else {
        base = (isRicochetMode ? 198 : 170) + (hpRatio < 0.7 ? 38 : 0) + (isEndgame ? 35 : 0);
      }
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.4 ? 15 : (152 + (isEndgame ? 25 : 0));
    }
    if (base <= 0) continue;

    let rivalThreatPenalty = 0;
    let closeHostiles = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      const ed = hypot(p.x - ei.e.x, p.y - ei.e.y);
      if (ed < 160) closeHostiles++;
      const toPx = p.x - ei.e.x;
      const toPy = p.y - ei.e.y;
      const towardSpeed = ed > 1 ? (ei.vx * toPx + ei.vy * toPy) / ed : 0;
      const effEnemyDist = ed - clamp(towardSpeed * 0.45, -25, 45);
      if (effEnemyDist + 55 < dMe) {
        rivalThreatPenalty = Math.max(rivalThreatPenalty, 65);
      } else if (effEnemyDist + 20 < dMe && towardSpeed > 45) {
        rivalThreatPenalty = Math.max(rivalThreatPenalty, 34);
      }
    }

    let score = base - dMe * 0.16 - rivalThreatPenalty;
    if (!isEndgame && closeHostiles >= 3 && !(p.type === 'heal' && hpRatio < 0.45)) {
      score -= 60;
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

  if (nowTick - memory.lastStrafeFlip > (isSmallZone ? 65 : 85)) {
    memory.strafeSign = -memory.strafeSign;
    memory.lastStrafeFlip = nowTick;
  }

  // 优先级 1：出圈或逼近毒边 -> 强硬回圈
  if (zone.active && (outOfZoneNow || distToZoneCenter > safeZoneR + 4)) {
    const dirIn = Math.atan2(zone.y - self.y, zone.x - self.x);
    const inset = Math.min(42, safeZoneR * 0.55);
    const targetR = Math.max(0, safeZoneR - inset);
    macroGoalX = zone.x - Math.cos(dirIn) * targetR;
    macroGoalY = zone.y - Math.sin(dirIn) * targetR;
    if (bestPickup && bestPickupScore > 50 && hypot(bestPickup.x - zone.x, bestPickup.y - zone.y) <= safeZoneR - 8) {
      macroGoalX = bestPickup.x;
      macroGoalY = bestPickup.y;
      chasingPickup = true;
    }
  } else if (hill.active && !(bestPickup && bestPickupScore > 95)) {
    macroGoalX = hill.x;
    macroGoalY = hill.y;
  } else if (bestPickup && bestPickupScore > 28) {
    // 优先级 2：抢夺圈内护盾/维修包/极速
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (isTinyZone && primaryThreat) {
    // 优先级 3A：极小决赛圈（半径 < 88px）切向绕心高速游走，彻底杜绝原地停转
    const orbitR = clamp(zone.radius - 18, 22, 42);
    const angCenter = Math.atan2(self.y - zone.y, self.x - zone.x);
    const aheadAng = angCenter + memory.strafeSign * 1.15;
    macroGoalX = clamp(zone.x + Math.cos(aheadAng) * orbitR, TS, W - TS);
    macroGoalY = clamp(zone.y + Math.sin(aheadAng) * orbitR, TS, H - TS);
  } else if (primaryThreat) {
    // 优先级 3B：中大圈反夹角走位 + 掩体借墙
    const te = primaryThreat.e;
    const killMode = primaryThreat.effHp <= damageAfterBounces(isRicochetMode ? 1 : 0) * 1.3 && hpRatio > 0.45 && enemyCount <= 5;
    const hideMode = hpRatio < 0.35 && enemyCount >= 3;
    const idealDist = hideMode
      ? Math.min(370, safeZoneR * 1.35)
      : killMode
        ? 180
        : isEndgame
          ? Math.min(215, Math.max(75, safeZoneR * 1.15))
          : 275;
    const needPeek = (self.cooldown || 0) <= 0.25 && !hideMode;

    const baseAng = Math.atan2(self.y - te.y, self.x - te.x);
    const candSpots = [];
    const offsets = [0.48 * memory.strafeSign, -0.48 * memory.strafeSign, 1.05 * memory.strafeSign, -1.05 * memory.strafeSign, 0];
    for (let i = 0; i < offsets.length; i++) {
      const a = baseAng + offsets[i];
      candSpots.push({
        x: clamp(te.x + Math.cos(a) * idealDist, TS, W - TS),
        y: clamp(te.y + Math.sin(a) * idealDist, TS, H - TS),
      });
    }
    if (zone.active) {
      const ringR = Math.max(18, Math.min(safeZoneR - 10, zone.radius * 0.74));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TWO_PI + (nowTick * 0.006);
        candSpots.push({
          x: clamp(zone.x + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(zone.y + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }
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
      if (dToSelf < 35) sc -= 32;
      else sc -= dToSelf * 0.07;

      sc -= evalPositionDanger(sp.x, sp.y) * (hideMode ? 1.45 : isEndgame ? 1.2 : 1.0);

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 72;
      else if (t === BOOST) sc += 24;

      const losFromSpot = raycastLine(sp.x, sp.y, te.x, te.y, cfg.bulletRadius);
      if (needPeek) {
        sc += losFromSpot.clear ? 30 : (isRicochetMode ? 8 : -14);
      } else {
        sc += losFromSpot.clear ? -24 : 36;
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
  // 7. 真实运动学前向模拟 DWA（强回圈 + 55px 小圈紧凑弧线 + 3 跳流弹加权闪避）
  // =========================================================================
  const SIM_DTS = isTinyZone
    ? [0.04, 0.06, 0.08, 0.09, 0.10, 0.11] // 小圈总长 0.48s (~50px)，完美贴合 55px 半径
    : [0.05, 0.07, 0.09, 0.11, 0.14, 0.18]; // 正常总长 0.64s (~67px)
  const simTotalSec = isTinyZone ? 0.48 : 0.64;
  const hitR = cfg.tankRadius + cfg.bulletRadius + 4.5;
  const warnR = hitR + (isTinyZone ? 16 : 22);

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    let totalRisk = 0;
    // 在圈外回圈时降低非致命擦边预警的干扰，避免被逼滞留毒圈
    const warnScale = outOfZoneNow ? 0.35 : 1.0;

    for (let s = 0; s < threatSegs.length; s++) {
      const b = threatSegs[s];
      let maxSegRisk = 0;
      const dmgFactor = b.dmg / 14;
      const lethalBoost = (b.dmg >= curHp && (self.shield || 0) <= 0) ? 1.55 : 1.0;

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
          const r = (9500 + (hitR - dMin) * 340) * dmgFactor * lethalBoost / (0.18 + tHit);
          if (r > maxSegRisk) maxSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 760 * dmgFactor * warnScale / (0.25 + tHit);
          if (r > maxSegRisk) maxSegRisk = r;
        }
      }
      totalRisk += maxSegRisk;
    }
    return totalRisk;
  }

  function steerStep(curAng, targetAng, reverse) {
    const desiredHeading = reverse ? wrapAngle(targetAng + PI) : targetAng;
    const err = wrapAngle(desiredHeading - curAng);
    const absErr = Math.abs(err);
    const turn = clamp(err / (cfg.chassisTurnRate * 0.12), -1, 1);
    let mag = 1.0;
    if (absErr > 1.48) mag = 0.0;
    else if (absErr > 0.65) mag = clamp(Math.cos(absErr) * 1.18, 0.30, 1.0);
    return { move: reverse ? -mag : mag, turn };
  }

  const inCombat = enemyInfo.length > 0 && (primaryThreat && primaryThreat.dist < 620);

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

      if (bestPickup && chasingPickup && pickupBonus === 0) {
        if (hypot(x - bestPickup.x, y - bestPickup.y) <= cfg.tankRadius + cfg.pickupRadius) {
          pickupBonus = 230;
        }
      }

      t += dtStep;
      pts.push({ x, y, t });
    }

    let score = pickupBonus;

    // 1. 来袭子弹 CPA（含 3 跳增伤）
    score -= evalTrajectoryBulletRisk(pts);

    // 2. 强梯度车心安全区约束（根治圈外毒死）
    if (zone.active) {
      const rMid = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (simTotalSec * 0.5) : 0));
      const rEnd = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * simTotalSec : 0));
      const dzMid = hypot(pts[3].x - zone.x, pts[3].y - zone.y);
      const dzEnd = hypot(x - zone.x, y - zone.y);

      const safeLimitEnd = rEnd - 3;
      const safeLimitMid = rMid - 2;
      if (dzEnd > safeLimitEnd) {
        score -= 2600 + (dzEnd - safeLimitEnd) * 110;
      } else if (dzEnd > rEnd - 12 && zone.radius > 90) {
        score -= (dzEnd - (rEnd - 12)) * 22;
      }
      if (dzMid > safeLimitMid) {
        score -= 1150 + (dzMid - safeLimitMid) * 55;
      }
      // 已经出圈或贴毒边时，给朝圆心推进极大单调正奖励
      if (outOfZoneNow) {
        score += (distToZoneCenter - dzEnd) * 75;
        if (dzEnd <= safeLimitEnd) score += 900; // 能在半秒内一口气冲回圈内直接给重奖
      } else if (nearZoneEdge) {
        score += (distToZoneCenter - dzEnd) * 26;
      }
    }

    // 3. 敌方枪线横向闪避 + 动态小圈防贴脸
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);
      let minKeep = (ei.effHp <= cfg.damage * 1.4 && hpRatio > 0.5) ? 68 : (isEndgame ? 88 : 138);
      if (isSmallZone) {
        minKeep = Math.min(minKeep, Math.max(44, zone.radius * 0.72));
      }
      if (dEnd < minKeep) {
        score -= (minKeep - dEnd) * (isTinyZone ? 1.8 : 3.2);
      }
      if (dEnd < cfg.tankRadius * 2 + 5) {
        score -= isTinyZone ? 160 : 340;
      }
      if (ei.aimingAtMe && !outOfZoneNow) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 700) {
          const perp = Math.abs(vx * ty - vy * tx);
          if (perp < cfg.tankRadius + 24) {
            score -= (cfg.tankRadius + 24 - perp) * 9.5;
          }
        }
      }
    }

    // 4. 导航向战术目标推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * (chasingPickup ? 3.5 : isTinyZone ? 2.8 : 2.3);

    // 5. 地形、碰撞与强力反站桩约束
    const movedDist = hypot(x - self.x, y - self.y);
    score -= blockedCount * 68;
    score -= mudSteps * 18;
    score += boostSteps * 12;

    if (movedDist < (isTinyZone ? 9 : 13)) {
      // 严禁在交火或决赛圈原地停转
      score -= (inCombat || threatSegs.length > 0 || isTinyZone) ? 280 : (distToNavNow > 18 ? 75 : 14);
    } else if (inCombat || isTinyZone) {
      score += Math.min(movedDist, 52) * 0.72;
    }

    if (!urgentBullet && !outOfZoneNow) {
      score -= Math.abs(firstMove - memory.lastMoveCmd) * 5;
      score -= Math.abs(firstTurn - memory.lastTurnCmd) * 3.5;
    }

    return { score, move: firstMove, turn: firstTurn };
  }

  const candidates = [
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
    ['const', 0, 0],
    ['steer', navAngle, false],
    ['steer', navAngle, true],
  ];

  // 小圈紧凑弧线与安全区切向绕行（彻底解决 55px 圈内冲出边界或停转问题）
  if (isSmallZone) {
    candidates.push(
      ['const', 0.72, 1],
      ['const', 0.72, -1],
      ['const', -0.72, 1],
      ['const', -0.72, -1]
    );
    const angFromCenter = Math.atan2(self.y - zone.y, self.x - zone.x);
    const orbitAngs = [
      wrapAngle(angFromCenter + 1.72), // 顺时针切向微内收
      wrapAngle(angFromCenter - 1.72), // 逆时针切向微内收
    ];
    for (let i = 0; i < orbitAngs.length; i++) {
      const a = orbitAngs[i];
      const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
      candidates.push(['steer', a, rev]);
    }
  }

  // 出圈或逼近毒边：注入全速直冲圆心的多角度候选
  if (zone.active && (outOfZoneNow || nearZoneEdge)) {
    const angToCenter = Math.atan2(zone.y - self.y, zone.x - self.x);
    const inAngs = [angToCenter, wrapAngle(angToCenter + 0.36), wrapAngle(angToCenter - 0.36)];
    for (let i = 0; i < inAngs.length; i++) {
      const a = inAngs[i];
      candidates.push(['steer', a, false], ['steer', a, true]);
    }
  }

  // 8 个罗盘方向
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TWO_PI - PI;
    const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
    candidates.push(['steer', a, rev]);
  }

  // 紧急来弹垂直逃逸角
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
  // 8. 卡墙检测与自动脱困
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
  // 9. 火控系统（0 跳精准直狙 + 1/2 跳镜像解析 + 2/3 跳折射扇扫与微调 + 贴脸果断开火）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  function predictEnemyAtTime(ei, t) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    if (vSpd < 7 || t < 0.02) return { x: e.x, y: e.y };
    const timeAtten = 1 - clamp((t - 0.65) * 0.42, 0, 0.48);
    const stabScale = ei.inMud ? 0.96 : clamp(0.45 + ei.stability * 0.55, 0.45, 1.0);
    const leadT = t * clamp(stabScale * timeAtten, 0.30, 1.0);
    let px = e.x;
    let py = e.y;
    const eRad = (e.radius || cfg.tankRadius) * 0.92;
    const subDt = leadT / 3;
    for (let s = 0; s < 3; s++) {
      const res = stepTankSlide(px, py, vx, vy, subDt, eRad);
      px = res.x;
      py = res.y;
    }
    return { x: px, y: py };
  }

  function predictTargetPos(ei, extraDist) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    const bSpd = cfg.bulletSpeed;
    const extra = extraDist || 0;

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

    const pos = predictEnemyAtTime(ei, t);
    return { x: pos.x, y: pos.y, t };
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

  function hitsAllyOnPath(segs) {
    if (allies.length === 0) return false;
    for (let i = 0; i < segs.length; i++) {
      if (hitsAllyOnSegment(segs[i].x0, segs[i].y0, segs[i].x1, segs[i].y1)) return true;
    }
    return false;
  }

  // 统一评分函数：按真实期望伤害（含反弹增伤）+ 斩杀收益 + 命中概率打分
  function scoreShotCandidate(ei, bounces, pathDist, aimAng, isDirect) {
    const dmg = damageAfterBounces(bounces);
    const angDiff = Math.abs(wrapAngle(aimAng - curTurret));
    // 对有盾敌人，反弹增伤不生效（盾只抵挡一发），优先直射破盾
    const effDmg = ei.hasShield ? cfg.damage : dmg;
    const dmgBonus = (effDmg - cfg.damage) * 6.5;

    let sc = (isDirect ? 235 : 210) + dmgBonus - pathDist * (isDirect ? 0.29 : 0.25);

    // 精确斩杀线评分：无盾且本发伤害 >= 敌血直接给超高击杀分
    if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) {
      sc += 255;
    } else if (ei.effHp <= dmg * 2 + 0.1) {
      sc += 110;
    }

    // 命中率特征
    sc += ei.stability * (bounces === 0 ? 48 : 62);
    if (ei.inMud) sc += 52;
    if (ei.spd < 28) sc += 48;
    if (ei.vPerp < 32 && bounces === 0) sc += 32;
    if (ei.aimingAtMe && ei.dist < 420 && bounces === 0) sc += 50;
    if (ei.hasShield) sc -= (bounces > 0 ? 45 : 12);

    // 多跳距离与速度衰减
    if (bounces >= 2) {
      sc -= (bounces - 1) * 18;
      if (ei.spd > 65 && !ei.inMud) sc -= (ei.spd - 65) * 0.45;
    }

    sc -= angDiff * (bounces === 0 ? 44 : 34);
    if (memory.lastTargetId === ei.id) sc += 16;
    if (bounces === 0 && pathDist > 380 && ei.vPerp > 55 && !ei.inMud) {
      sc -= (pathDist - 380) * 0.45;
    }
    return sc;
  }

  function mirrorPoint(x, y, seg) {
    if (seg.axis === 'h') return { x, y: 2 * seg.coord - y };
    return { x: 2 * seg.coord - x, y };
  }

  // 一跳钢墙反弹解析（支持增伤主动借墙与遮挡狙杀）
  function findBankShot(ei, maxDistLimit) {
    if (cfg.bounces < 1) return null;
    const segs = memory.steelSegs;
    if (!segs || segs.length === 0) return null;

    const e = ei.e;
    const eRad = e.radius || cfg.tankRadius;
    let bestBank = null;
    let bestBankDist = maxDistLimit;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      let tx = e.x;
      let ty = e.y;
      let ix = 0;
      let iy = 0;
      let pathDist = 1e9;

      for (let pass = 0; pass < 2; pass++) {
        if (s.axis === 'h') {
          if ((self.y - s.coord) * s.ny <= 6 || (ty - s.coord) * s.ny <= 6) {
            pathDist = 1e9;
            break;
          }
          const my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.02 || f >= 0.98) { pathDist = 1e9; break; }
          ix = self.x + (tx - self.x) * f;
          iy = s.coord;
          if (ix < s.min + 3 || ix > s.max - 3) { pathDist = 1e9; break; }
        } else {
          if ((self.x - s.coord) * s.nx <= 6 || (tx - s.coord) * s.nx <= 6) {
            pathDist = 1e9;
            break;
          }
          const mx = 2 * s.coord - tx;
          const denom = mx - self.x;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.x) / denom;
          if (f <= 0.02 || f >= 0.98) { pathDist = 1e9; break; }
          ix = s.coord;
          iy = self.y + (ty - self.y) * f;
          if (iy < s.min + 3 || iy > s.max - 3) { pathDist = 1e9; break; }
        }
        pathDist = hypot(ix - self.x, iy - self.y) + hypot(tx - ix, ty - iy);
        if (pathDist >= bestBankDist) { pathDist = 1e9; break; }
        if (pass === 0) {
          const pred = predictEnemyAtTime(ei, pathDist / cfg.bulletSpeed);
          tx = pred.x;
          ty = pred.y;
        }
      }

      if (pathDist >= bestBankDist) continue;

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
        5,
        0
      );
      if (simSegs.length < 2 || hitsAllyOnPath(simSegs)) continue;

      const seg1Len = hypot(simSegs[0].x1 - simSegs[0].x0, simSegs[0].y1 - simSegs[0].y0);
      if (seg1Len < 14) continue;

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
        bestBank = { aimAngle: aim, dist: pathDist, seg1Dist: seg1Len, bounces: 1 };
      }
    }
    return bestBank;
  }

  // 二跳精选镜像解析（23.8 伤折射杀招，利用等距镜像极速剪枝）
  function findDoubleBankShot(ei, maxDistLimit) {
    if (cfg.bounces < 2) return null;
    const allSegs = memory.steelSegs;
    if (!allSegs || allSegs.length < 2) return null;

    const e = ei.e;
    const eRad = e.radius || cfg.tankRadius;
    const midX = (self.x + e.x) * 0.5;
    const midY = (self.y + e.y) * 0.5;

    // 仅挑离我与目标中点最近的 10 条钢墙反射面做组合（最多 90 对纯算术）
    const scored = [];
    for (let i = 0; i < allSegs.length; i++) {
      const s = allSegs[i];
      const d = s.axis === 'h'
        ? Math.abs(midY - s.coord) + (midX < s.min ? s.min - midX : midX > s.max ? midX - s.max : 0)
        : Math.abs(midX - s.coord) + (midY < s.min ? s.min - midY : midY > s.max ? midY - s.max : 0);
      if (d < 360) scored.push({ s, d });
    }
    if (scored.length < 2) return null;
    scored.sort((a, b) => a.d - b.d);
    const lim = Math.min(10, scored.length);

    const geomHits = [];
    for (let i = 0; i < lim; i++) {
      const s1 = scored[i].s;
      // 起点必须在 s1 法线正侧
      if (s1.axis === 'h' ? (self.y - s1.coord) * s1.ny <= 6 : (self.x - s1.coord) * s1.nx <= 6) continue;

      for (let j = 0; j < lim; j++) {
        if (i === j) continue;
        const s2 = scored[j].s;
        if (s2.axis === 'h' ? (e.y - s2.coord) * s2.ny <= 6 : (e.x - s2.coord) * s2.nx <= 6) continue;

        // 先用当前目标位置快速等距剪枝
        const t1a = mirrorPoint(e.x, e.y, s2);
        const t2a = mirrorPoint(t1a.x, t1a.y, s1);
        const rawDist = hypot(t2a.x - self.x, t2a.y - self.y);
        if (rawDist > maxDistLimit || rawDist < 55) continue;

        // 按折线飞行时间外推目标预测位置
        const pred = predictEnemyAtTime(ei, rawDist / cfg.bulletSpeed);
        const tx = pred.x;
        const ty = pred.y;
        if (s2.axis === 'h' ? (ty - s2.coord) * s2.ny <= 6 : (tx - s2.coord) * s2.nx <= 6) continue;

        const t1 = mirrorPoint(tx, ty, s2);
        const t2 = mirrorPoint(t1.x, t1.y, s1);
        const pathDist = hypot(t2.x - self.x, t2.y - self.y);
        if (pathDist > maxDistLimit) continue;

        // 求 P1 (Self -> t2 与 s1 交点)
        let p1x, p1y;
        if (s1.axis === 'h') {
          const den = t2.y - self.y;
          if (Math.abs(den) < 1e-3) continue;
          const f1 = (s1.coord - self.y) / den;
          if (f1 <= 0.02 || f1 >= 0.96) continue;
          p1x = self.x + (t2.x - self.x) * f1;
          p1y = s1.coord;
          if (p1x < s1.min + 3 || p1x > s1.max - 3) continue;
        } else {
          const den = t2.x - self.x;
          if (Math.abs(den) < 1e-3) continue;
          const f1 = (s1.coord - self.x) / den;
          if (f1 <= 0.02 || f1 >= 0.96) continue;
          p1x = s1.coord;
          p1y = self.y + (t2.y - self.y) * f1;
          if (p1y < s1.min + 3 || p1y > s1.max - 3) continue;
        }

        // 求 P2 (P1 -> t1 与 s2 交点)
        let p2x, p2y;
        if (s2.axis === 'h') {
          if ((p1y - s2.coord) * s2.ny <= 4) continue;
          const den = t1.y - p1y;
          if (Math.abs(den) < 1e-3) continue;
          const f2 = (s2.coord - p1y) / den;
          if (f2 <= 0.02 || f2 >= 0.96) continue;
          p2x = p1x + (t1.x - p1x) * f2;
          p2y = s2.coord;
          if (p2x < s2.min + 3 || p2x > s2.max - 3) continue;
        } else {
          if ((p1x - s2.coord) * s2.nx <= 4) continue;
          const den = t1.x - p1x;
          if (Math.abs(den) < 1e-3) continue;
          const f2 = (s2.coord - p1x) / den;
          if (f2 <= 0.02 || f2 >= 0.96) continue;
          p2x = s2.coord;
          p2y = p1y + (t1.y - p1y) * f2;
          if (p2y < s2.min + 3 || p2y > s2.max - 3) continue;
        }

        geomHits.push({ p1x, p1y, tx, ty, pathDist });
      }
    }

    if (geomHits.length === 0) return null;
    geomHits.sort((a, b) => a.pathDist - b.pathDist);
    const maxVerify = Math.min(4, geomHits.length);

    for (let k = 0; k < maxVerify; k++) {
      const gh = geomHits[k];
      const aim = Math.atan2(gh.p1y - self.y, gh.p1x - self.x);
      const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
      const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius) !== 0) continue;

      const simSegs = traceBulletSegments(
        muzX,
        muzY,
        Math.cos(aim) * cfg.bulletSpeed,
        Math.sin(aim) * cfg.bulletSpeed,
        gh.pathDist / cfg.bulletSpeed + 0.14,
        2,
        5,
        0
      );
      if (simSegs.length < 3 || hitsAllyOnPath(simSegs)) continue;
      const seg1Len = hypot(simSegs[0].x1 - simSegs[0].x0, simSegs[0].y1 - simSegs[0].y0);
      if (seg1Len < 14) continue;

      const seg3 = simSegs[2];
      const sdx = seg3.x1 - seg3.x0;
      const sdy = seg3.y1 - seg3.y0;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1) continue;
      const fHit = clamp(((gh.tx - seg3.x0) * sdx + (gh.ty - seg3.y0) * sdy) / slen2, 0, 1);
      const hx = seg3.x0 + sdx * fHit;
      const hy = seg3.y0 + sdy * fHit;
      if (hypot(gh.tx - hx, gh.ty - hy) <= eRad - 2.5) {
        return { aimAngle: aim, dist: gh.pathDist, seg1Dist: seg1Len, bounces: 2 };
      }
    }
    return null;
  }

  // 2~3 跳智能角度扇扫 + 局部精准微调（专克折射密室三连跳走廊）
  function scanMultiBounceShot(maxBounces) {
    if (enemyInfo.length === 0) return null;
    const maxSec = maxBounces >= 3 ? 1.72 : 1.55;
    const scanAngles = [];
    // 若上一帧锁定过反弹角，优先围绕该角微调追踪
    if (memory.lastBankAim != null) {
      scanAngles.push(
        memory.lastBankAim,
        wrapAngle(memory.lastBankAim + 0.045),
        wrapAngle(memory.lastBankAim - 0.045)
      );
    }
    // 14 条随帧旋转覆盖全周的角度射线，几帧内扫遍 360° 无死角
    const nRay = 14;
    const phase = (nowTick % 6) * (TWO_PI / (nRay * 6));
    for (let i = 0; i < nRay; i++) {
      scanAngles.push(wrapAngle((i / nRay) * TWO_PI + phase - PI));
    }

    function evalRayAngle(ang, stepLen) {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const muzX = self.x + ca * cfg.muzzleDist;
      const muzY = self.y + sa * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius) !== 0) return null;

      const segs = traceBulletSegments(
        muzX,
        muzY,
        ca * cfg.bulletSpeed,
        sa * cfg.bulletSpeed,
        maxSec,
        maxBounces,
        stepLen,
        0
      );
      if (segs.length < 2 || hitsAllyOnPath(segs)) return null;
      const seg1Len = hypot(segs[0].x1 - segs[0].x0, segs[0].y1 - segs[0].y0);
      if (seg1Len < 14) return null;

      let bestHit = null;
      for (let s = 1; s < segs.length; s++) {
        const seg = segs[s];
        const sdx = seg.x1 - seg.x0;
        const sdy = seg.y1 - seg.y0;
        const slen2 = sdx * sdx + sdy * sdy;
        if (slen2 < 1) continue;

        for (let k = 0; k < enemyInfo.length; k++) {
          const ei = enemyInfo[k];
          const tMid = (seg.t0 + seg.t1) * 0.5;
          if (tMid > maxSec) continue;
          const pred = predictEnemyAtTime(ei, tMid);
          const f = clamp(((pred.x - seg.x0) * sdx + (pred.y - seg.y0) * sdy) / slen2, 0, 1);
          const hx = seg.x0 + sdx * f;
          const hy = seg.y0 + sdy * f;
          const miss = hypot(pred.x - hx, pred.y - hy);
          const eRad = ei.e.radius || cfg.tankRadius;
          if (miss <= eRad + 22) {
            const tHit = seg.t0 + (seg.t1 - seg.t0) * f;
            const pathDist = tHit * cfg.bulletSpeed;
            const sc = scoreShotCandidate(ei, seg.bounces, pathDist, ang, false) - miss * 2.5;
            if (!bestHit || sc > bestHit.sc) {
              bestHit = { ei, ang, bounces: seg.bounces, dist: pathDist, seg1Dist: seg1Len, miss, sc, eRad };
            }
          }
        }
      }
      return bestHit;
    }

    let seed = null;
    for (let i = 0; i < scanAngles.length; i++) {
      const h = evalRayAngle(scanAngles[i], 9);
      if (h && (!seed || h.sc > seed.sc)) {
        seed = h;
      }
    }
    if (!seed) return null;

    // 在种子角附近做 5 点精细复验锁定目标中心
    let refined = null;
    const offsets = [0, -0.025, 0.025, -0.055, 0.055];
    for (let i = 0; i < offsets.length; i++) {
      const a = wrapAngle(seed.ang + offsets[i]);
      const h = evalRayAngle(a, 5);
      if (h && h.miss <= h.eRad - 2.5) {
        if (!refined || h.sc > refined.sc) {
          refined = h;
        }
      }
    }
    return refined;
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
      const predDist = hypot(pred.x - self.x, pred.y - self.y);
      const sc = scoreShotCandidate(ei, 0, predDist, aim, true);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'direct',
          bounces: 0,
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
      // 弹射增伤模式下，中距无盾目标也加入 1 跳借墙增伤/斩杀竞争！
      if (isRicochetMode && !ei.hasShield && predDist > 85 && predDist < 420) {
        bankCandidates.push({ ei, directDist: predDist, hasDirect: true });
      }
    } else if (ray.hitBrick && ei.dist < 320 && ray.brickHp <= 2 && ray.brickDist < 230) {
      const sc = 52 - ei.dist * 0.1 - ray.brickHp * 16 + (ei.effHp <= cfg.damage * 2 ? 45 : 0);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'brick',
          bounces: 0,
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
      if (ei.dist < 520) bankCandidates.push({ ei, directDist: ei.dist, hasDirect: false });
    } else if (ei.dist < 560) {
      bankCandidates.push({ ei, directDist: ei.dist, hasDirect: false });
    }
  }

  // 反弹检索（1 跳 + 2 跳镜像解析）
  const cooldownLeft = self.cooldown || 0;
  const wantBankSearch =
    cfg.bounces >= 1 &&
    bankCandidates.length > 0 &&
    (isRicochetMode || !bestShot || bestShot.kind === 'brick' || (bestShotScore < 215 && cooldownLeft < 0.38));

  if (wantBankSearch) {
    bankCandidates.sort((a, b) => {
      const sa = a.ei.effHp * 2.0 + a.directDist * 0.35 + (a.hasDirect ? 55 : 0);
      const sb = b.ei.effHp * 2.0 + b.directDist * 0.35 + (b.hasDirect ? 55 : 0);
      return sa - sb;
    });
    const maxCheck1 = Math.min(isRicochetMode ? 5 : 4, bankCandidates.length);
    for (let i = 0; i < maxCheck1; i++) {
      const item = bankCandidates[i];
      const ei = item.ei;
      const limit1 = item.hasDirect ? Math.min(460, item.directDist + 135) : 620;
      const bk1 = findBankShot(ei, limit1);
      if (bk1) {
        const sc = scoreShotCandidate(ei, 1, bk1.dist, bk1.aimAngle, false);
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            kind: 'bank',
            bounces: 1,
            targetId: ei.id,
            aimAngle: bk1.aimAngle,
            dist: bk1.dist,
            seg1Dist: bk1.seg1Dist,
            targetRad: (ei.e.radius || cfg.tankRadius) * 0.84,
            stability: ei.stability,
            vPerp: ei.vPerp,
            spd: ei.spd,
            inMud: ei.inMud,
            effHp: ei.effHp,
          };
        }
      }
    }

    // 2 跳精选镜像解析（仅在 bounces >= 2 且即将开火或无高分射击时运行，最多查 3 个目标）
    if (cfg.bounces >= 2 && (cooldownLeft <= 0.32 || !bestShot || bestShot.kind === 'brick')) {
      const maxCheck2 = Math.min(3, bankCandidates.length);
      for (let i = 0; i < maxCheck2; i++) {
        const item = bankCandidates[i];
        const ei = item.ei;
        if (item.hasDirect && ei.hasShield) continue;
        const limit2 = item.hasDirect ? Math.min(540, item.directDist + 180) : 680;
        const bk2 = findDoubleBankShot(ei, limit2);
        if (bk2) {
          const sc = scoreShotCandidate(ei, 2, bk2.dist, bk2.aimAngle, false);
          if (sc > bestShotScore) {
            bestShotScore = sc;
            bestShot = {
              kind: 'bank',
              bounces: 2,
              targetId: ei.id,
              aimAngle: bk2.aimAngle,
              dist: bk2.dist,
              seg1Dist: bk2.seg1Dist,
              targetRad: (ei.e.radius || cfg.tankRadius) * 0.78,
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
  }

  // 2~3 跳全向角度扇扫（当 bounces >= 2 且尚未锁定绝杀射击、冷却临近时触发）
  if (cfg.bounces >= 2 && cooldownLeft <= 0.24 && (!bestShot || bestShotScore < 270)) {
    const scanHit = scanMultiBounceShot(Math.min(cfg.bounces, 3));
    if (scanHit && scanHit.sc > bestShotScore) {
      bestShotScore = scanHit.sc;
      bestShot = {
        kind: 'bank',
        bounces: scanHit.bounces,
        targetId: scanHit.ei.id,
        aimAngle: scanHit.ang,
        dist: scanHit.dist,
        seg1Dist: scanHit.seg1Dist,
        targetRad: scanHit.eRad * 0.75,
        stability: scanHit.ei.stability,
        vPerp: scanHit.ei.vPerp,
        spd: scanHit.ei.spd,
        inMud: scanHit.ei.inMud,
        effHp: scanHit.ei.effHp,
      };
    }
  }

  // 炮塔瞄准与动态开火门控（贴脸果断、远距克制、多跳严格防近墙误撞）
  let aimAngle = curTurret;
  let fire = false;
  const hasRapid = (self.rapid || 0) > 0.1;

  if (bestShot) {
    memory.lastTargetId = bestShot.targetId;
    if (bestShot.kind === 'bank') memory.lastBankAim = bestShot.aimAngle;
    aimAngle = bestShot.aimAngle;
    const err = Math.abs(wrapAngle(aimAngle - curTurret));
    const angularRad = Math.atan2(bestShot.targetRad * 0.78, Math.max(24, bestShot.dist));
    // 修复贴脸憋枪：近距按真实视觉张角放宽至 0.22 rad，中远距依然保持高精度
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.020, bestShot.bounces >= 2 ? 0.042 : 0.062)
      : clamp(angularRad, 0.028, bestShot.dist < 105 ? 0.22 : 0.095);

    if (cooldownLeft <= 0.02 && err <= maxErr) {
      const checkDist = bestShot.kind === 'bank'
        ? Math.min(Math.max(10, bestShot.seg1Dist - 10), 110)
        : Math.min(Math.max(14, bestShot.dist - 20), 150);
      const safeCur = isMuzzleAngleSafe(curTurret, checkDist);
      const safeAim = isMuzzleAngleSafe(aimAngle, checkDist);

      if (safeCur && safeAim) {
        let skipLowProb = false;
        if (bestShot.kind === 'direct' && !hasRapid && bestShot.effHp > cfg.damage * 2.05) {
          if (bestShot.dist > 395 && bestShot.vPerp > 58 && !bestShot.inMud && bestShot.stability < 0.82) {
            skipLowProb = true;
          } else if (bestShot.dist > 525 && bestShot.vPerp > 42 && !bestShot.inMud) {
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
  // 10. 车载无线电（简短、应景、不刷屏）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;

  if (nowTick === 12) {
    say = isRicochetMode ? '三跳增伤，墙后也别藏' : '进圈收盾，这把不罚站';
    memory.lastSayTick = nowTick;
  } else if (curKills > memory.lastKills) {
    memory.lastKills = curKills;
    if (nowTick - memory.lastSayTick > 160) {
      const lines = ['三分到手，下一位', '墙角折射，躲不掉吧', '贴脸不憋枪，谢了'];
      say = lines[curKills % lines.length];
      memory.lastSayTick = nowTick;
    }
  } else if ((curShield > memory.lastShield || curHp > memory.lastHp + 20 || curRapid > memory.lastRapid + 3) && nowTick - memory.lastSayTick > 240) {
    if (curHp > memory.lastHp + 20) say = '血包归我，满血再战';
    else if (curShield > memory.lastShield) say = '护盾贴上，专挡高跳炮';
    else say = '极速到手，火力全开';
    memory.lastSayTick = nowTick;
  } else if (fire && bestShot && bestShot.kind === 'bank' && bestShot.bounces >= 2 && nowTick - memory.lastSayTick > 280) {
    say = bestShot.bounces >= 3 ? '三连折射，接好这发' : '双跳加伤，墙后问好';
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
