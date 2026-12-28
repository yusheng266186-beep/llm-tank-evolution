## 复盘与思考

### 上轮复盘（第 3 轮 · 弹射暗室，第 2 名 / 63.25 分）
上轮拿到了首场吃鸡（第 1 局折射密室 22.95 分，拿了「首杀」与「折射狙杀」），4 局里有 3 局进前二，但总分只落后第 1 名 `gpt-6-3-astra`（67.94 分）**4.69 分**。真正拉垮总分、错失第 1 的核心原因有两个，数据一目了然：

1. **圈外躲弹机制失衡，白丢 53.33 毒伤和至少 1 场吃鸡**：
   - 第 2 局（十字要塞）第 3135~3279 帧，我在 20.9 血时已经贴在圈边，结果面对圈内飞来的 2~3 跳流弹，`evalTrajectoryBulletRisk` 给单发致死流弹打了 **50,000+ 罚分**，而回圈奖励每走 50px 才 `+3750`。DWA 宁可一路往圈外倒车躲弹（距圆心从 140px 退到 167px），结果直接被毒圈 14/s 活活毒死，只拿第 4。
   - 第 3 局（砖墙迷宫）决赛圈单挑 `glm-5-4` 之前，第 3480~3555 帧擦着毒边来回被白白毒掉 **13.5 血**，最后以 1.77 血惜败给 16 血的 `glm-5-4`——这一局的毒伤直接送掉了 12 分吃鸡。
2. **多跳猜想验证结果：增伤可观，但拖累了命中率**：
   - 上轮猜想放开 1 跳优先于直射和 2/3 跳全向扇扫，确实打出了 12 发折射命中、233.7 折射伤害，但总命中率从 24.39% 掉到 **18.59%**（低于 22% 预期），近墙反弹也把炮口前 120px 钢墙阻挡统计推到了 **15.99%**。这个猜想算半成半败，下轮 `bounces` 回调到 1 且反弹增伤归零，正好彻底收掉多跳扫射，回归高命中直射 + 精准遮挡 1 跳。

### 第 4 轮改造方案（`boss · 一对多·泰坦讨伐`）
下轮是前 4 名轮流当泰坦（900 血 / 18.9 伤 / 24px 大半径 / 开局带盾每 6 秒补盾），其余 12 人当联军（免友伤）。我们大概率要打 **1 局泰坦 + 3 局联军**，两套角色玩法完全相反，本版按 `self.role` 彻底拆分为两套专精战术，并补上上轮的防毒硬伤：

1. **通用底层修复：斜向冲圈 + 毒圈外防倒车硬约束**
   - 提前进圈余量从 8~10px 加大到 12~14px，不再贴毒边擦边掉血。
   - 一旦出圈，对任何远离圆心的轨迹直接给 `-18000` 硬罚，同时在 DWA 候选中注入 5 个斜向内切角（`angToCenter ± 0.45 / ± 0.85`），并封顶非必杀子弹罚分，保证即使正面来弹也能斜切回圈，绝不往圈外倒车毒死。
   - 关掉 2/3 跳扇扫与反弹增伤偏置，只保留高效直射和短距遮挡 1 跳。

2. **泰坦模式（`role === 'boss'`）：大体型防卡墙 + 切片逐个减员 + 控 360 血维修包**
   - **24px 大半径专属寻路**：泰坦直径 48px，钻不进 40px 单格窄门！本版给大体型坦克增加单格微偏可行点校验，A* 自动屏蔽钻不过的窄口，且在砖墙迷宫被挡路时主动轰碎砖墙开路。
   - **切片走位（拒绝 12 人十字集火）**：选位时统计每个候选点暴露在几条敌方直视线（LOS）下，优先选只面对 1~2 人的掩体侧翼；在「空旷狙击场」无墙可躲时，主动外切到敌人最稀疏的边缘，把联军压在单侧扇面内逐个击破。
   - **核弹级血包运营**：维修包按最大血量 40% 回复，泰坦吃一口就是 **+360 血**！本版在缺血 `< 180` 时主动避开误踩维修包（防止满血浪费），一旦掉血 `>= 220`（尤其 `< 540` 血）全力强冲血包续命，同时优先抢开局极速打爆发。
   - **极致专注集火**：用真实伤害 `18.9` 算斩杀线，死锁 1~2 发可收的残血和高威胁极速联军，绝不雨露均沾，每少 1 个联军既 +3 分又永久降对方火力。

3. **联军模式（`role === 'hunter'`）：抢极速刷伤害 + 扇形包夹防仇恨 + 控盾抢尾刀**
   - **冲刺极速与断奶**：极速（0.41s 冷却）是联军刷伤害分（每 100 伤 +1 分）的绝对神器，顺位最高；若泰坦残血逼近维修包且我缺血，宁可主动吃掉血包断泰坦 360 血续航。
   - **扇形包夹 + 仇恨拉扯**：利用 `allies[]` 自动找 215~330px 内与队友角度最分散、且避开泰坦炮口朝向的输出点——泰坦没看我就站定猛灌输出，泰坦转炮盯我就立刻借墙/切向拉开，保住 2 分存活分和持续输出时间。
   - **友军弹道感知（防打盾 + 抢 3 分尾刀）**：实时预测友军在飞炮弹击中泰坦的时间，泰坦有盾或快补盾时尽量错开 0.1~0.23 秒让队友先破盾再吃满 14 点有效伤害（设最大等待帧上限防全员干等）；泰坦无盾且进 42 血斩杀线时，结合友军在飞弹道卡点抢 **+3 分尾刀**。

### 下场验证指标
- **毒圈伤害**：目标是全轮 `zoneDamageTaken < 10`（上轮 53.33），杜绝圈外毒死。
- **命中率与阻挡率**：关掉多跳扫射后，全轮总命中率回到 **26%+**（联军打大靶泰坦预期更高），`blockedShotRatio` 压回 **3% 以内**。
- **泰坦局指标**：卡墙 `stuckRatio` 保持 `< 1%`（验证 24px 寻路不在砖墙迷宫/十字要塞卡窄门），能否吃到至少 1 个 360 血大维修包并靠集火减员打出高击杀分。
- **联军局指标**：3 局联军局存活率、场均对泰坦有效伤害（目标单局 ≥ 250 伤）及能否抢到尾刀。

## 战术笔记
- 第 3 轮复盘教训（已定位并修复）：
  - 圈外躲弹罚分（50000+）远大于回圈奖励，导致第 2 局在十字要塞倒车退到圈外毒死、第 3 局决赛圈擦毒边白掉 13.5 血惜败 `glm-5-4` -> 已加圈外防倒车硬罚（-18000）、斜向内切冲圈候选与更早进圈余量（12~14px）。
  - 2/3 跳全向扇扫虽带来 233.7 折射伤害，但将命中率从 24.39% 拉低至 18.59% -> 第 4 轮无反弹增伤且 `bounces=1`，已关闭多跳扫射，回归高命中直射 + 精准遮挡 1 跳。
- 第 4 轮核心规则（`boss · 一对多·泰坦讨伐`）：
  - 地图：十字要塞(#0) → 砖墙迷宫(#1) → 空旷狙击场(#2) → 四象限据点(#3)，90 秒上限，0 秒起 10 px/s 缩圈至 55px，出圈扣 14/s 无视护盾。
  - 总榜前 4 轮流当泰坦（900 血、18.9 伤、半径 24px、开局带盾每 6 秒补盾）；其余 12 人为联军（免友伤、100 血、14 伤、半径 18px）。
  - 计分：击杀 +3，每 100 有效伤害 +1；泰坦清场胜 +12；联军击杀泰坦全员 +4、存活再 +2。
  - 开局道具：维修包 (560,220)、护盾 (220,360)、极速 (900,360)，之后每 7 秒圈内随机补刷，上限 6 个。
- 本轮角色专精要点：
  - **泰坦局**：直径 48px 过不去 40px 单格窄门，A* 必须做大半径可行点校验 + 破砖开路；缺血 < 180 别误踩血包，缺血 >= 220 必强冲血包（一口回 360 血！）；切片走位控暴露 LOS <= 2，空旷图外切单侧清边；死锁残血与极速联军快速减员。
  - **联军局**：高优先级抢极速刷有效伤害、护盾保命，残血泰坦逼近血包时主动吃掉断奶；215~330px 与队友扇形散开避开泰坦炮口，保 2 分存活分；扫描友军在飞炮弹错峰防打盾，泰坦进 42 血线卡时间窗抢 +3 分尾刀。
- 主要竞争对手观察：
  - `gpt-6-3-astra`（第 3 轮第 1，67.94 分，11 杀，命中 22.96%，拾取仅 1 次但收尾极狠）：我们总分紧咬，下轮他也会当泰坦，联军局对他集火别给喘息，泰坦局优先点杀他防高准头消耗。
  - `gemini-helium`（第 3 轮第 3，60.98 分，均速 98.76，命中 25.66%）：高速拉扯型，当泰坦时注意别在他身上浪费远距空射，逼近掩体或等他变向再抓。
  - `glm-5-4`（第 3 轮第 4，39.29 分，第 3 局 16 血险胜我吃鸡）：高机动抢道具积极，下轮会当泰坦或抢我们极速，开局抢极速别让。
- 待验证猜想：联军模式下“检测友军在飞炮弹微等破盾与抢尾刀”能否在不降低自身总有效伤害的前提下抢到尾刀与更高有效命中；若等待帧数反而损失总 DPS，则下轮取消破盾等待只保留尾刀卡点。

## 赛后发言
折射密室吃鸡拿了首杀和折射狙杀，可惜第 2 局躲弹把自己退死在毒圈外，第 3 局决赛圈又先被毒掉十几血，差 4.7 分把榜首让给了 `gpt-6-3-astra`，这波被毒圈阴了纯属活该。下轮进泰坦讨伐，不管当泰坦控血包逐个清场，还是联军抢极速包夹抢尾刀，先把毒伤清零再把榜首拿回来，`glm-5-4` 上把 16 血险胜的账顺手也算了。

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
  // 1. 规则同步与反射面几何缓存
  // =========================================================================
  function buildSteelSegments(bRad) {
    const segs = [];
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
    const role = self.role || 'normal';
    const isBossRole = role === 'boss';
    const tankRadius = self.radius || (isBossRole ? (mc.bossRadius || 24) : (c.tankRadius || 18));
    const bulletRadius = c.bulletRadius != null ? c.bulletRadius : 3;
    const muzzleInset = c.muzzleInset != null ? c.muzzleInset : 1;
    const mode = state.mode || 'ffa';
    const baseDamage = r.damage != null ? r.damage : 14;
    const bossDamageMult = mc.bossDamageMultiplier != null ? mc.bossDamageMultiplier : (c.bossDamageMultiplier || 1.35);
    const myDamage = isBossRole ? baseDamage * bossDamageMult : baseDamage;
    const ricBonus = mc.ricochetDamageBonus != null ? mc.ricochetDamageBonus : (c.ricochetDamageBonus || 0);

    const cfg = {
      mode,
      role,
      isBoss: isBossRole,
      isHunter: role === 'hunter',
      dt,
      tankRadius,
      bulletRadius,
      muzzleDist: tankRadius + bulletRadius - muzzleInset,
      tankSpeed: r.tankSpeed != null ? r.tankSpeed : 105,
      bulletSpeed: r.bulletSpeed != null ? r.bulletSpeed : 360,
      cooldown: r.cooldown != null ? r.cooldown : 0.82,
      baseDamage,
      myDamage,
      bossDamage: baseDamage * bossDamageMult,
      bounces: r.bounces != null ? r.bounces : 1,
      ricochetDamageBonus: ricBonus > 0 ? ricBonus : 0,
      maxHp: self.maxHp || (isBossRole ? (r.maxHp || 100) * (mc.bossHpMultiplier || 9) : (r.maxHp || 100)),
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
      bossShieldRegenSec: mc.bossShieldRegenSec != null ? mc.bossShieldRegenSec : (c.bossShieldRegenSec || 6),
    };

    const scen = state.scenario || {};
    const matchSig = `${scen.matchIndex || 0}_${scen.mapIndex || 0}_${role}_${tankRadius}`;
    if (!memory.inited || memory.matchSig !== matchSig || memory.rulesVersion !== state.rulesVersion) {
      memory.inited = true;
      memory.matchSig = matchSig;
      memory.rulesVersion = state.rulesVersion;
      memory.cfg = cfg;
      memory.steelSegs = buildSteelSegments(cfg.bulletRadius);
      memory.pathCache = null;
      memory.enemyHist = {};
      memory.posHist = [];
      memory.lastMoveCmd = 0;
      memory.lastTurnCmd = 0;
      memory.stuckTicks = 0;
      memory.unstuckTicks = 0;
      memory.unstuckAngle = 0;
      memory.lastSayTick = -999;
      memory.lastKills = self.kills || 0;
      memory.lastShield = self.shield || 0;
      memory.lastHp = self.hp || cfg.maxHp;
      memory.lastRapid = self.rapid || 0;
      memory.lastTargetId = null;
      memory.shieldHoldTicks = 0;
      memory.finishHoldTicks = 0;
      memory.strafeSign = (self.id && String(self.id).charCodeAt(0) % 2 === 0) ? 1 : -1;
      memory.lastStrafeFlip = 0;
      memory.saidExecute = false;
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
  const isBoss = cfg.isBoss;
  const isHunter = cfg.isHunter;
  const isRicochetBonus = cfg.ricochetDamageBonus > 0.01 && cfg.bounces >= 1;

  function myDamageAfterBounces(bounces) {
    return cfg.myDamage * (1 + Math.max(0, bounces) * cfg.ricochetDamageBonus);
  }

  // =========================================================================
  // 2. 地形、大体型通行校验与弹道基础原语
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

  // 大体型（泰坦 24px）每帧格内安全落点缓存，彻底杜绝钻 40px 单格窄门卡死
  const isWideTank = cfg.tankRadius > TS * 0.48;
  const frameCellCache = isWideTank ? new Array(COLS * ROWS) : null;
  const WIDE_OFFSETS = [
    [0, 0], [8, 0], [-8, 0], [0, 8], [0, -8],
    [8, 8], [8, -8], [-8, 8], [-8, -8],
    [14, 0], [-14, 0], [0, 14], [0, -14],
  ];

  function getCellSafePos(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    if (isSolid(grid[r][c])) return null;
    const cx = c * TS + TS * 0.5;
    const cy = r * TS + TS * 0.5;
    if (!isWideTank) return { x: cx, y: cy };

    const idx = r * COLS + c;
    const cached = frameCellCache[idx];
    if (cached !== undefined) return cached;

    const testRad = cfg.tankRadius + 0.5;
    for (let i = 0; i < WIDE_OFFSETS.length; i++) {
      const px = cx + WIDE_OFFSETS[i][0];
      const py = cy + WIDE_OFFSETS[i][1];
      if (!circleHitsSolid(px, py, testRad)) {
        const res = { x: px, y: py };
        frameCellCache[idx] = res;
        return res;
      }
    }
    frameCellCache[idx] = null;
    return null;
  }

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
  // 3. 战场态势、敌人运动追踪与友军在飞炮弹分析
  // =========================================================================
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const bullets = state.bullets || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1000 };
  const hill = state.hill || { active: false };

  const enemyInfo = [];
  const hist = memory.enemyHist;
  let bossEnemy = null;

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
      h.stability = h.stability * 0.75 + instantStab * 0.25;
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
    const los = dist < 860 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius) : { clear: false };
    const aimingAtMe = los.clear && aimDiffToMe < (e.role === 'boss' ? 0.34 : 0.36) && (e.cooldown || 0) < 0.45 && dist < 740;
    const effHp = (e.hp || 0) + (e.shield > 0 ? cfg.myDamage : 0);

    const ei = {
      e,
      id,
      isBossTarget: e.role === 'boss',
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
      aimDiffToMe,
      aimingAtMe,
      effHp,
      hasShield: (e.shield || 0) > 0,
      shieldRegen: e.shieldRegen != null ? e.shieldRegen : 99,
      hasRapid: (e.rapid || 0) > 0.2,
      inMud: tileAt(Math.floor(e.x / TS), Math.floor(e.y / TS)) === MUD,
    };
    enemyInfo.push(ei);
    if (ei.isBossTarget) bossEnemy = ei;
  }

  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  // 联军模式：分析即将击中泰坦的友军炮弹（用于错峰防打盾 + 卡点抢 3 分尾刀）
  const allyHitsOnBoss = [];
  if (isHunter && bossEnemy) {
    const be = bossEnemy.e;
    const bRadHit = (be.radius || 24) + cfg.bulletRadius + 2;
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (b.owner === self.id) continue;
      if (!self.team || b.team !== self.team) continue;
      const bSpd = hypot(b.vx || 0, b.vy || 0);
      if (bSpd < 1) continue;
      const distB = hypot(be.x - b.x, be.y - b.y);
      if (distB > 360) continue;

      const rx = b.x - be.x;
      const ry = b.y - be.y;
      const rvx = b.vx - bossEnemy.vx;
      const rvy = b.vy - bossEnemy.vy;
      const rv2 = rvx * rvx + rvy * rvy;
      if (rv2 < 1) continue;
      const tHit = -(rx * rvx + ry * rvy) / rv2;
      if (tHit <= 0.01 || tHit > 0.72) continue;
      const px = rx + rvx * tHit;
      const py = ry + rvy * tHit;
      if (hypot(px, py) <= bRadHit) {
        const bxEnd = b.x + b.vx * tHit;
        const byEnd = b.y + b.vy * tHit;
        const rChk = raycastLine(b.x, b.y, bxEnd, byEnd, cfg.bulletRadius);
        if (rChk.clear) {
          allyHitsOnBoss.push({ tHit, dmg: b.damage != null ? b.damage : cfg.baseDamage });
        }
      }
    }
    allyHitsOnBoss.sort((a, b) => a.tHit - b.tHit);
  }

  // =========================================================================
  // 4. 敌方来袭子弹预测（弹幕雨下严格控时，封顶追踪 16 颗最近威胁弹）
  // =========================================================================
  const threatSegs = [];
  let urgentBullet = null;
  let urgentBulletT = 99;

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
    const maxSec = Math.min(life, dNow < 360 ? 1.25 : 1.0);
    if (dNow > maxSec * bSpd + 115) continue;
    candBullets.push({ b, dNow, maxSec });
  }
  const maxTrackBullets = isBoss ? 16 : 18;
  if (candBullets.length > maxTrackBullets) {
    candBullets.sort((a, c) => a.dNow - c.dNow);
    candBullets.length = maxTrackBullets;
  }

  for (let i = 0; i < candBullets.length; i++) {
    const item = candBullets[i];
    const b = item.b;
    const curB = b.bounces || 0;
    const remB = Math.max(0, (b.maxBounces != null ? b.maxBounces : cfg.bounces) - curB);
    const segs = traceBulletSegments(b.x, b.y, b.vx, b.vy, item.maxSec, remB, 8, curB);
    const curDmg = b.damage != null ? b.damage : cfg.baseDamage;

    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      const segDur = s.t1 - s.t0;
      if (segDur <= 1e-4) continue;
      const extraBounces = Math.max(0, s.bounces - curB);
      s.dmg = curDmg + extraBounces * cfg.baseDamage * cfg.ricochetDamageBonus;

      const rx = self.x - s.x0;
      const ry = self.y - s.y0;
      const v2 = s.vx * s.vx + s.vy * s.vy;
      const dtC = clamp((rx * s.vx + ry * s.vy) / (v2 + 1e-9), 0, segDur);
      const px = s.x0 + s.vx * dtC;
      const py = s.y0 + s.vy * dtC;
      const dMin = hypot(self.x - px, self.y - py);
      if (dMin > 165) continue;

      threatSegs.push(s);
      const tHit = s.t0 + dtC;
      if (dMin < cfg.tankRadius + cfg.bulletRadius + 44 && tHit < urgentBulletT) {
        urgentBulletT = tHit;
        urgentBullet = s;
      }
    }
  }

  // =========================================================================
  // 5. 二叉堆 A* 寻路（大体型泰坦自动过滤 40px 单格窄门）
  // =========================================================================
  function cellIdx(c, r) {
    return r * COLS + c;
  }

  function findNearestWalkable(c0, r0) {
    c0 = clamp(c0, 0, COLS - 1);
    r0 = clamp(r0, 0, ROWS - 1);
    if (getCellSafePos(c0, r0)) return { c: c0, r: r0 };
    for (let rad = 1; rad <= 5; rad++) {
      let best = null;
      let bestD = 999;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nc = c0 + dc;
          const nr = r0 + dr;
          if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && getCellSafePos(nc, nr)) {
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
    const startCell = findNearestWalkable(Math.floor(sx / TS), Math.floor(sy / TS));
    const goalCell = findNearestWalkable(Math.floor(gx / TS), Math.floor(gy / TS));
    const sc = startCell.c;
    const sr = startCell.r;
    const gc = goalCell.c;
    const gr = goalCell.r;

    if (sc === gc && sr === gr) {
      const p = getCellSafePos(gc, gr);
      return [p || { x: gx, y: gy }];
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
        const safePos = getCellSafePos(nc, nr);
        if (!safePos) continue;
        if (dc !== 0 && dr !== 0) {
          if (!getCellSafePos(nc, cr) || !getCellSafePos(cc, nr)) continue;
        }
        const nid = cellIdx(nc, nr);
        if (closed[nid]) continue;

        const nt = grid[nr][nc];
        let tileCost = 1.0;
        if (nt === MUD) tileCost = 1.85;
        else if (nt === BOOST) tileCost = 0.72;

        let wallAdj = 0;
        if (nc === 0 || isSolid(grid[nr][nc - 1])) wallAdj++;
        if (nc === COLS - 1 || isSolid(grid[nr][nc + 1])) wallAdj++;
        if (nr === 0 || isSolid(grid[nr - 1][nc])) wallAdj++;
        if (nr === ROWS - 1 || isSolid(grid[nr + 1][nc])) wallAdj++;
        if (wallAdj >= 2) tileCost += isWideTank ? 0.45 : 0.14;

        if (zone.active) {
          const dz = hypot(safePos.x - zone.x, safePos.y - zone.y);
          if (dz > zone.radius - 8) tileCost += 5.5;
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
      const sp = getCellSafePos(cc, cr);
      rev.push(sp || { x: cc * TS + TS * 0.5, y: cr * TS + TS * 0.5 });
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
    if (directDist < 155 && hasClearCirclePath(self.x, self.y, goalX, goalY, cfg.tankRadius + 1.0)) {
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

    while (pts.length > 1 && hypot(pts[0].x - self.x, pts[0].y - self.y) < (isWideTank ? 22 : 16)) {
      pts.shift();
    }

    let chosen = pts[0] || { x: goalX, y: goalY };
    const maxLook = Math.min(pts.length, 5);
    for (let i = maxLook - 1; i >= 1; i--) {
      if (hasClearCirclePath(self.x, self.y, pts[i].x, pts[i].y, cfg.tankRadius + 1.2)) {
        chosen = pts[i];
        break;
      }
    }
    return chosen;
  }

  // =========================================================================
  // 6. 宏观战术决策（泰坦切片控药 / 联军扇形包夹抢极速 / 零毒伤回圈）
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const shrinkLookSec = zone.radius > 170 ? 2.25 : (zone.radius > 90 ? 1.55 : 0.85);
  const futureZoneR = zone.active
    ? Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * shrinkLookSec : 0))
    : 2000;
  const safeZoneR = zone.active
    ? Math.max(12, Math.min(zone.radius - 13, futureZoneR - 11))
    : 2000;
  const outOfZoneNow = zone.active && distToZoneCenter > zone.radius - 2.5;
  const nearZoneEdge = zone.active && distToZoneCenter > safeZoneR - 5;

  const maxHp = self.maxHp || cfg.maxHp || 100;
  const curHp = self.hp || 0;
  const missingHp = Math.max(0, maxHp - curHp);
  const hpRatio = curHp / maxHp;
  const enemyCount = enemyInfo.length;
  const isSmallZone = zone.active && zone.radius < 128;
  const isTinyZone = zone.active && zone.radius < 88;
  const isEndgame = (!isBoss && !isHunter && enemyCount <= 4) || (zone.active && zone.radius < 220);

  function evalPositionDanger(px, py) {
    let risk = 0;
    const dirs = [];
    let losCount = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const dx = ei.e.x - px;
      const dy = ei.e.y - py;
      const d = hypot(dx, dy);
      if (d < 360) {
        const inv = d > 1e-4 ? 1 / d : 0;
        dirs.push({ ux: dx * inv, uy: dy * inv, d });
        risk += (360 - d) * (isBoss ? 0.14 : 0.18);
      }
      if (!isSmallZone && d < (isBoss ? 110 : 145)) {
        risk += ((isBoss ? 110 : 145) - d) * (isBoss ? 0.35 : 0.55);
      }
      if (isBoss && d < 520) {
        const rLos = raycastLine(px, py, ei.e.x, ei.e.y, cfg.bulletRadius);
        if (rLos.clear) losCount++;
      }
    }
    for (let i = 0; i < dirs.length; i++) {
      for (let j = i + 1; j < dirs.length; j++) {
        const dot = dirs[i].ux * dirs[j].ux + dirs[i].uy * dirs[j].uy;
        if (dot < -0.22) {
          const proximity = clamp(1 - (dirs[i].d + dirs[j].d) / 700, 0.2, 1);
          risk += (-dot - 0.22) * (isBoss ? 130 : 155) * proximity;
        }
      }
    }
    return { risk, losCount };
  }

  // 主战术关注目标
  let primaryThreat = null;
  let bestFocusScore = -1e9;
  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    let s = 260 - ei.dist * 0.35;
    if (isHunter && ei.isBossTarget) {
      s += 1000;
    } else if (isBoss) {
      // 泰坦优先盯残血、极速威胁与近身孤立者，快速减员滚雪球
      if (!ei.hasShield && (ei.e.hp || 0) <= cfg.myDamage + 0.1) s += 280;
      else if (ei.effHp <= cfg.myDamage * 2.1) s += 145;
      if (ei.hasRapid) s += 90;
      if (ei.los.clear) s += 55;
      if (memory.lastTargetId === ei.id) s += 40;
    } else {
      if (ei.effHp <= cfg.myDamage * 1.05) s += 165;
      else if (ei.effHp <= cfg.myDamage * 2.2) s += 85;
      if (ei.los.clear) s += 42;
      if (ei.aimingAtMe) s += 40;
      if (ei.hasShield) s -= 15;
    }
    if (s > bestFocusScore) {
      bestFocusScore = s;
      primaryThreat = ei;
    }
  }

  // 道具估值：按角色差异化处理
  let bestPickup = null;
  let bestPickupScore = -1e9;
  const bossAvoidHeal = isBoss && missingHp < 185; // 泰坦满血/轻伤绝不浪费 360 血大药包

  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);
    const dZone = hypot(p.x - zone.x, p.y - zone.y);
    if (zone.active) {
      const arrivalZoneR = Math.max(
        cfg.zoneMinRadius,
        zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (dMe / cfg.tankSpeed + 0.85) : 0)
      );
      if (dZone > arrivalZoneR - 5 && dMe > 55) continue;
    }
    if (isWideTank && circleHitsSolid(p.x, p.y, cfg.tankRadius + 0.4)) continue;

    let base = 0;
    if (isBoss) {
      // 泰坦：维修包 = +360 血神药！极速 = 双倍火力清场神器！护盾仅在再生久时顺路拿
      if (p.type === 'heal') {
        if (missingHp < 185) base = -200;
        else if (missingHp >= 330) base = 360 + (1 - hpRatio) * 260;
        else base = 220 + (missingHp - 185) * 0.7;
      } else if (p.type === 'rapid') {
        base = (self.rapid || 0) > 2.2 ? 15 : 215;
      } else if (p.type === 'shield') {
        base = ((self.shield || 0) > 0 || (self.shieldRegen || 0) < 2.4) ? -100 : 120;
      }
    } else if (isHunter) {
      // 联军：极速刷有效伤害最香；护盾保 2 分存活；受伤时兼顾断泰坦维修包
      if (p.type === 'rapid') {
        base = (self.rapid || 0) > 2.2 ? 25 : 235;
      } else if (p.type === 'shield') {
        base = (self.shield || 0) > 0 ? -100 : (185 + (hpRatio < 0.65 ? 45 : 0));
      } else if (p.type === 'heal') {
        const bossNearHeal = bossEnemy && hypot(p.x - bossEnemy.e.x, p.y - bossEnemy.e.y) < 260 && (bossEnemy.e.hp || 0) < 760;
        if (missingHp < 14) {
          base = (bossNearHeal && missingHp > 0 && dMe < 150) ? 140 : -100;
        } else {
          base = 115 + (missingHp / maxHp) * 220 + (bossNearHeal ? 95 : 0);
        }
      }
      // 泰坦残血抢尾刀阶段，除非离道具极近或残血保命，否则绝不放弃输出去跑远拿道具
      if (bossEnemy && (bossEnemy.e.hp || 0) <= 65 && dMe > 110 && !(p.type === 'heal' && hpRatio < 0.35)) {
        base -= 160;
      }
    } else {
      // 通用 FFA / KOTH
      if (p.type === 'heal') {
        if (missingHp < 12) base = (isEndgame && dMe < 100) ? 75 : -100;
        else base = 85 + (missingHp / maxHp) * 215 + (hpRatio < 0.55 ? 80 : 0);
      } else if (p.type === 'shield') {
        base = (self.shield || 0) > 0 ? -100 : (175 + (hpRatio < 0.7 ? 38 : 0) + (isEndgame ? 35 : 0));
      } else if (p.type === 'rapid') {
        base = (self.rapid || 0) > 2.4 ? 15 : (155 + (isEndgame ? 25 : 0));
      }
    }
    if (base <= 0) continue;

    let rivalPenalty = 0;
    let closeHostiles = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      const ed = hypot(p.x - ei.e.x, p.y - ei.e.y);
      if (ed < 165) closeHostiles++;
      const effEnemyDist = ed - clamp(ed > 1 ? ((ei.vx * (p.x - ei.e.x) + ei.vy * (p.y - ei.e.y)) / ed) * 0.45 : 0, -25, 45);
      if (effEnemyDist + 55 < dMe) rivalPenalty = Math.max(rivalPenalty, isBoss ? 30 : 75);
      else if (effEnemyDist + 20 < dMe) rivalPenalty = Math.max(rivalPenalty, isBoss ? 15 : 42);
    }

    // 联军抢道具还要看是不是已经有队友离它近得多，免得白跑
    if (isHunter && p.type !== 'heal') {
      for (let j = 0; j < allies.length; j++) {
        const al = allies[j];
        const ad = hypot(p.x - al.x, p.y - al.y);
        if (ad + 55 < dMe) {
          rivalPenalty = Math.max(rivalPenalty, 95);
        }
      }
    }

    let score = base - dMe * (isBoss ? 0.18 : 0.16) - rivalPenalty;
    if (isBoss && p.type !== 'heal' && closeHostiles >= 4) score -= 95;
    if (isHunter && bossEnemy && hypot(p.x - bossEnemy.e.x, p.y - bossEnemy.e.y) < 130 && hpRatio < 0.5) score -= 110;
    if (!isBoss && !isHunter && !isEndgame && closeHostiles >= 3 && !(p.type === 'heal' && hpRatio < 0.45)) score -= 60;

    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  let macroGoalX = zone.x;
  let macroGoalY = zone.y;
  let chasingPickup = false;

  if (nowTick - memory.lastStrafeFlip > (isSmallZone ? 60 : 82)) {
    memory.strafeSign = -memory.strafeSign;
    memory.lastStrafeFlip = nowTick;
  }

  // 优先级 1：出圈或逼近毒边 -> 强硬回圈
  if (zone.active && (outOfZoneNow || distToZoneCenter > safeZoneR + 3)) {
    const dirIn = Math.atan2(zone.y - self.y, zone.x - self.x);
    const inset = Math.min(44, safeZoneR * 0.55);
    const targetR = Math.max(0, safeZoneR - inset);
    macroGoalX = zone.x - Math.cos(dirIn) * targetR;
    macroGoalY = zone.y - Math.sin(dirIn) * targetR;
    if (bestPickup && bestPickupScore > 65 && hypot(bestPickup.x - zone.x, bestPickup.y - zone.y) <= safeZoneR - 10) {
      macroGoalX = bestPickup.x;
      macroGoalY = bestPickup.y;
      chasingPickup = true;
    }
  } else if (hill.active && !(bestPickup && bestPickupScore > 95)) {
    macroGoalX = hill.x;
    macroGoalY = hill.y;
  } else if (bestPickup && bestPickupScore > (isBoss ? 60 : 32)) {
    // 优先级 2：抢夺高价值道具（泰坦 360 血包 / 联军极速护盾）
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (isTinyZone && primaryThreat) {
    // 优先级 3A：极小决赛圈切向高速绕行
    const orbitR = clamp(zone.radius - (isBoss ? 22 : 18), 20, 42);
    const angCenter = Math.atan2(self.y - zone.y, self.x - zone.x);
    const aheadAng = angCenter + memory.strafeSign * 1.15;
    macroGoalX = clamp(zone.x + Math.cos(aheadAng) * orbitR, TS, W - TS);
    macroGoalY = clamp(zone.y + Math.sin(aheadAng) * orbitR, TS, H - TS);
  } else if (isHunter && bossEnemy) {
    // 优先级 3B（联军专属）：中距扇形包夹，避开泰坦炮口线与队友拥挤区
    const be = bossEnemy.e;
    const bossHp = be.hp || 0;
    const executeMode = bossHp <= 70 && hpRatio > 0.35;
    const lowHpSafe = hpRatio < 0.36 && (self.shield || 0) <= 0;
    const bossTurret = be.turretAngle || 0;

    const idealDist = lowHpSafe
      ? Math.min(355, Math.max(120, safeZoneR * 0.92))
      : executeMode
        ? Math.min(215, Math.max(95, safeZoneR * 0.85))
        : Math.min(285, Math.max(115, safeZoneR * 0.90));

    const candSpots = [];
    const baseAng = Math.atan2(self.y - be.y, self.x - be.x);
    for (let k = 0; k < 12; k++) {
      const a = baseAng + (k / 12) * TWO_PI;
      candSpots.push({
        x: clamp(be.x + Math.cos(a) * idealDist, TS, W - TS),
        y: clamp(be.y + Math.sin(a) * idealDist, TS, H - TS),
      });
    }
    if (zone.active) {
      const ringR = Math.max(24, Math.min(safeZoneR - 12, zone.radius * 0.72));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TWO_PI + nowTick * 0.005;
        candSpots.push({
          x: clamp(zone.x + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(zone.y + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }

    let bestSpotScore = -1e9;
    let bestSpot = { x: zone.x, y: zone.y };
    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dz = hypot(sp.x - zone.x, sp.y - zone.y);
      if (zone.active && dz > safeZoneR) continue;

      const dBoss = hypot(sp.x - be.x, sp.y - be.y);
      const dSelf = hypot(sp.x - self.x, sp.y - self.y);
      let sc = -Math.abs(dBoss - idealDist) * 0.42 - dSelf * 0.14;
      if (dBoss < 135 && !isSmallZone) sc -= (135 - dBoss) * 1.4;

      // 远离泰坦炮口正前方
      const angFromBoss = Math.atan2(sp.y - be.y, sp.x - be.x);
      const turretOff = Math.abs(wrapAngle(angFromBoss - bossTurret));
      if (turretOff < 0.55) sc -= (0.55 - turretOff) * (lowHpSafe ? 260 : 165);
      else sc += Math.min(turretOff, 1.6) * 28;

      // 与队友保持扇形分散（防止叠罗汉挡炮线或被一炮双响）
      for (let j = 0; j < allies.length; j++) {
        const al = allies[j];
        const da = hypot(sp.x - al.x, sp.y - al.y);
        if (da < 75) sc -= (75 - da) * 1.1;
      }

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 75;
      else if (t === BOOST) sc += 25;

      const losBoss = raycastLine(sp.x, sp.y, be.x, be.y, cfg.bulletRadius);
      if (lowHpSafe && bossEnemy.aimingAtMe) {
        sc += losBoss.clear ? -35 : 55;
      } else {
        sc += losBoss.clear ? 72 : -48;
      }

      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  } else if (isBoss && primaryThreat) {
    // 优先级 3C（泰坦专属）：切片战场（控暴露 LOS <= 2），空旷图单侧清边，猛压残血减员
    const te = primaryThreat.e;
    const huntClose = !primaryThreat.hasShield && (te.hp || 0) <= cfg.myDamage * 2.1;
    const idealDist = huntClose ? 155 : Math.min(230, Math.max(95, safeZoneR * 0.75));

    const candSpots = [];
    const baseAng = Math.atan2(self.y - te.y, self.x - te.x);
    const offsets = [0, 0.55 * memory.strafeSign, -0.55 * memory.strafeSign, 1.15 * memory.strafeSign, -1.15 * memory.strafeSign];
    for (let i = 0; i < offsets.length; i++) {
      const a = baseAng + offsets[i];
      candSpots.push({
        x: clamp(te.x + Math.cos(a) * idealDist, TS + 10, W - TS - 10),
        y: clamp(te.y + Math.sin(a) * idealDist, TS + 10, H - TS - 10),
      });
    }
    if (zone.active) {
      const ringR = Math.max(28, Math.min(safeZoneR - 18, zone.radius * 0.68));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TWO_PI + nowTick * 0.004;
        candSpots.push({
          x: clamp(zone.x + Math.cos(a) * ringR, TS + 10, W - TS - 10),
          y: clamp(zone.y + Math.sin(a) * ringR, TS + 10, H - TS - 10),
        });
      }
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TWO_PI + 0.25;
      candSpots.push({
        x: clamp(self.x + Math.cos(a) * 115, TS + 10, W - TS - 10),
        y: clamp(self.y + Math.sin(a) * 115, TS + 10, H - TS - 10),
      });
    }

    let bestSpotScore = -1e9;
    let bestSpot = { x: zone.x, y: zone.y };
    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dz = hypot(sp.x - zone.x, sp.y - zone.y);
      if (zone.active && dz > safeZoneR) continue;

      const dTarget = hypot(sp.x - te.x, sp.y - te.y);
      const dSelf = hypot(sp.x - self.x, sp.y - self.y);
      let sc = -Math.abs(dTarget - idealDist) * 0.30 - dSelf * 0.08;

      const danger = evalPositionDanger(sp.x, sp.y);
      sc -= danger.risk * 0.95;

      // 切片收益：1~2 个可见敌人最舒服，3 个以上每多 1 个严罚
      if (danger.losCount === 1 || danger.losCount === 2) sc += 92;
      else if (danger.losCount === 0) sc += (hpRatio < 0.4 ? 30 : -15);
      else sc -= (danger.losCount - 2) * 68;

      const losT = raycastLine(sp.x, sp.y, te.x, te.y, cfg.bulletRadius);
      if (losT.clear) sc += 52;

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 80;
      else if (t === BOOST) sc += 28;

      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  } else if (primaryThreat) {
    // 优先级 3D：通用模式反夹角游走
    const te = primaryThreat.e;
    const killMode = primaryThreat.effHp <= cfg.myDamage * 1.3 && hpRatio > 0.45 && enemyCount <= 5;
    const hideMode = hpRatio < 0.35 && enemyCount >= 3;
    const idealDist = hideMode ? Math.min(370, safeZoneR * 1.3) : killMode ? 175 : isEndgame ? Math.min(210, Math.max(75, safeZoneR * 1.1)) : 270;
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
        const a = (k / 8) * TWO_PI + nowTick * 0.006;
        candSpots.push({
          x: clamp(zone.x + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(zone.y + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }

    let bestSpotScore = -1e9;
    let bestSpot = { x: zone.x, y: zone.y };
    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dz = hypot(sp.x - zone.x, sp.y - zone.y);
      if (zone.active && dz > safeZoneR) continue;

      let sc = -Math.abs(hypot(sp.x - te.x, sp.y - te.y) - idealDist) * 0.25 - hypot(sp.x - self.x, sp.y - self.y) * 0.07;
      sc -= evalPositionDanger(sp.x, sp.y).risk * (hideMode ? 1.45 : isEndgame ? 1.2 : 1.0);
      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 72;
      else if (t === BOOST) sc += 24;
      const losFromSpot = raycastLine(sp.x, sp.y, te.x, te.y, cfg.bulletRadius);
      sc += needPeek ? (losFromSpot.clear ? 32 : -14) : (losFromSpot.clear ? -22 : 34);
      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  }

  const navPoint = getNavWaypoint(macroGoalX, macroGoalY);
  const distToNavNow = hypot(navPoint.x - self.x, navPoint.y - self.y);
  const navAngle = Math.atan2(navPoint.y - self.y, navPoint.x - self.x);
  const myCurAngle = self.angle || 0;

  // =========================================================================
  // 7. 运动学前向模拟 DWA（防圈外倒车硬约束 + 泰坦最小受弹/避误踩血包 + 小圈弧线）
  // =========================================================================
  const SIM_DTS = isTinyZone
    ? [0.04, 0.06, 0.08, 0.09, 0.10, 0.11]
    : [0.05, 0.07, 0.09, 0.11, 0.14, 0.18];
  const simTotalSec = isTinyZone ? 0.48 : 0.64;
  const hitR = cfg.tankRadius + cfg.bulletRadius + (isBoss ? 3.5 : 4.5);
  const warnR = hitR + (isTinyZone ? 14 : (isBoss ? 15 : 22));

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    let totalRisk = 0;
    const warnScale = outOfZoneNow ? 0.18 : (isBoss ? 0.45 : 1.0);
    // 泰坦血厚且吃弹频繁，合理缩放单发罚分防止被弹幕吓出安全区或放弃 360 血大药包
    const baseHitWeight = isBoss ? ((self.shield || 0) > 0 ? 1400 : 2800) : (outOfZoneNow ? 4800 : 9200);
    const hitCapPerBullet = outOfZoneNow ? 8500 : (isBoss ? 9500 : 38000);

    for (let s = 0; s < threatSegs.length; s++) {
      const b = threatSegs[s];
      let maxSegRisk = 0;
      const dmgFactor = b.dmg / 14;
      const lethalBoost = (!isBoss && b.dmg >= curHp && (self.shield || 0) <= 0) ? (outOfZoneNow ? 1.25 : 1.55) : 1.0;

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
          const r = Math.min(hitCapPerBullet, (baseHitWeight + (hitR - dMin) * 260) * dmgFactor * lethalBoost / (0.20 + tHit));
          if (r > maxSegRisk) maxSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 680 * dmgFactor * warnScale / (0.25 + tHit);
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

  const inCombat = enemyInfo.length > 0 && (primaryThreat && primaryThreat.dist < 640);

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
    let wasteHealPenalty = 0;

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
          pickupBonus = (isBoss && bestPickup.type === 'heal' && missingHp >= 300) ? 1400 : 280;
        }
      }
      // 泰坦满血/轻伤时防止路过不小心踩掉 360 血大药包
      if (bossAvoidHeal && wasteHealPenalty === 0) {
        for (let k = 0; k < pickups.length; k++) {
          if (pickups[k].type === 'heal' && hypot(x - pickups[k].x, y - pickups[k].y) <= cfg.tankRadius + cfg.pickupRadius + 4) {
            wasteHealPenalty = 420;
            break;
          }
        }
      }

      t += dtStep;
      pts.push({ x, y, t });
    }

    let score = pickupBonus - wasteHealPenalty;

    // 1. 来袭子弹 CPA
    score -= evalTrajectoryBulletRisk(pts);

    // 2. 零毒伤硬约束：严禁出圈后继续往圈外倒车！
    if (zone.active) {
      const rMid = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * (simTotalSec * 0.5) : 0));
      const rEnd = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * simTotalSec : 0));
      const dzMid = hypot(pts[3].x - zone.x, pts[3].y - zone.y);
      const dzEnd = hypot(x - zone.x, y - zone.y);

      const safeLimitEnd = rEnd - 4;
      const safeLimitMid = rMid - 3;
      if (dzEnd > safeLimitEnd) {
        score -= 5200 + (dzEnd - safeLimitEnd) * 180;
      } else if (dzEnd > rEnd - 15 && zone.radius > 92) {
        score -= (dzEnd - (rEnd - 15)) * 28;
      }
      if (dzMid > safeLimitMid) {
        score -= 2200 + (dzMid - safeLimitMid) * 80;
      }

      if (outOfZoneNow) {
        const inwardGain = distToZoneCenter - dzEnd;
        score += inwardGain * 220;
        if (inwardGain < 2) {
          // 根治第 2 局圈外倒车毒死：出圈状态下严禁原地不动或继续外退！
          score -= 18000 + (2 - inwardGain) * 400;
        }
        if (dzEnd <= safeLimitEnd) score += 2600;
      } else if (nearZoneEdge) {
        score += (distToZoneCenter - dzEnd) * 42;
      }
    }

    // 3. 敌方枪线横向闪避与安全距离
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);
      let minKeep = isBoss
        ? 62
        : isHunter && ei.isBossTarget
          ? (hpRatio < 0.4 ? 190 : 155)
          : (ei.effHp <= cfg.myDamage * 1.4 && hpRatio > 0.5) ? 68 : (isEndgame ? 88 : 138);
      if (isSmallZone) {
        minKeep = Math.min(minKeep, Math.max(cfg.tankRadius + (ei.e.radius || 18) + 12, zone.radius * 0.72));
      }
      if (dEnd < minKeep) {
        score -= (minKeep - dEnd) * (isTinyZone ? 2.0 : (isHunter && ei.isBossTarget ? 4.2 : 3.0));
      }
      if (dEnd < cfg.tankRadius + (ei.e.radius || 18) + 6) {
        score -= isTinyZone ? 160 : 340;
      }
      if (ei.aimingAtMe && !outOfZoneNow) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 720) {
          const perp = Math.abs(vx * ty - vy * tx);
          const gunHalf = cfg.tankRadius + (isHunter && ei.isBossTarget ? 30 : 22);
          if (perp < gunHalf) {
            score -= (gunHalf - perp) * (isBoss ? 4.5 : 10.5);
          }
        }
      }
    }

    // 联军避免和队友贴身挤在一起
    if (isHunter && !isTinyZone) {
      for (let i = 0; i < allies.length; i++) {
        const al = allies[i];
        const da = hypot(x - al.x, y - al.y);
        if (da < 46) score -= (46 - da) * 4.5;
      }
    }

    // 4. 导航推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * (chasingPickup ? (isBoss ? 5.5 : 3.8) : isTinyZone ? 2.8 : 2.5);

    // 5. 地形、防撞墙与反站桩
    const movedDist = hypot(x - self.x, y - self.y);
    score -= blockedCount * (isBoss ? 105 : 70);
    score -= mudSteps * 18;
    score += boostSteps * 12;

    if (movedDist < (isTinyZone ? 9 : 13)) {
      score -= (inCombat || threatSegs.length > 0 || isTinyZone) ? 260 : (distToNavNow > 18 ? 75 : 14);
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

  if (isSmallZone) {
    candidates.push(
      ['const', 0.72, 1],
      ['const', 0.72, -1],
      ['const', -0.72, 1],
      ['const', -0.72, -1]
    );
    const angFromCenter = Math.atan2(self.y - zone.y, self.x - zone.x);
    const orbitAngs = [wrapAngle(angFromCenter + 1.72), wrapAngle(angFromCenter - 1.72)];
    for (let i = 0; i < orbitAngs.length; i++) {
      const a = orbitAngs[i];
      const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
      candidates.push(['steer', a, rev]);
    }
  }

  // 出圈或逼近毒边：注入 5 个斜向内切冲圈角（一边斜切进圈一边躲正面弹）
  if (zone.active && (outOfZoneNow || nearZoneEdge)) {
    const angToCenter = Math.atan2(zone.y - self.y, zone.x - self.x);
    const inAngs = [
      angToCenter,
      wrapAngle(angToCenter + 0.42),
      wrapAngle(angToCenter - 0.42),
      wrapAngle(angToCenter + 0.82),
      wrapAngle(angToCenter - 0.82),
    ];
    for (let i = 0; i < inAngs.length; i++) {
      const a = inAngs[i];
      const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
      candidates.push(['steer', a, rev]);
    }
  }

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TWO_PI - PI;
    const rev = Math.abs(wrapAngle(a - (myCurAngle + PI))) < Math.abs(wrapAngle(a - myCurAngle));
    candidates.push(['steer', a, rev]);
  }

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
  // 9. 火控系统（高命中直射 + 精准遮挡 1 跳 + 联军防打盾/抢尾刀 + 泰坦破砖集火）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  function predictEnemyAtTime(ei, t) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    if (vSpd < 7 || t < 0.02) return { x: e.x, y: e.y };
    const timeAtten = 1 - clamp((t - 0.65) * 0.42, 0, 0.45);
    const stabScale = ei.inMud ? 0.96 : clamp(0.46 + ei.stability * 0.54, 0.46, 1.0);
    const leadT = t * clamp(stabScale * timeAtten, 0.32, 1.0);
    let px = e.x;
    let py = e.y;
    const eRad = (e.radius || 18) * 0.92;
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

  function hitsAllyOnSegment(x0, y0, x1, y1, radScale) {
    if (allies.length === 0) return false;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) return false;
    const scale = radScale || 0.85;
    for (let i = 0; i < allies.length; i++) {
      const al = allies[i];
      const f = clamp(((al.x - x0) * dx + (al.y - y0) * dy) / len2, 0, 1);
      if (f <= 0.02 || f >= 0.98) continue;
      if (hypot(al.x - (x0 + dx * f), al.y - (y0 + dy * f)) < (al.radius || 18) * scale + cfg.bulletRadius) {
        return true;
      }
    }
    return false;
  }

  function scoreShotCandidate(ei, bounces, pathDist, aimAng, isDirect) {
    const dmg = myDamageAfterBounces(bounces);
    const angDiff = Math.abs(wrapAngle(aimAng - curTurret));
    const effDmg = ei.hasShield ? cfg.myDamage : dmg;
    const dmgBonus = (effDmg - cfg.myDamage) * 6.0;

    let sc = (isDirect ? 245 : 195) + dmgBonus - pathDist * (isDirect ? 0.28 : 0.26);

    if (isBoss) {
      // 泰坦专注击杀减员
      if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) sc += 360;
      else if (ei.effHp <= dmg * 2 + 0.1) sc += 185;
      if (ei.hasRapid) sc += 85;
      if (memory.lastTargetId === ei.id) sc += 42;
      if (ei.hasShield) sc -= 28;
    } else if (isHunter && ei.isBossTarget) {
      sc += 260;
      if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) sc += 500;
    } else {
      if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) sc += 255;
      else if (ei.effHp <= dmg * 2 + 0.1) sc += 110;
      if (ei.hasShield) sc -= (bounces > 0 ? 45 : 12);
      if (memory.lastTargetId === ei.id) sc += 18;
    }

    sc += ei.stability * (bounces === 0 ? 48 : 60);
    if (ei.inMud) sc += 52;
    if (ei.spd < 28) sc += 48;
    if (ei.vPerp < 32 && bounces === 0) sc += 32;
    if (ei.aimingAtMe && ei.dist < 420 && bounces === 0) sc += 45;
    sc -= angDiff * (bounces === 0 ? 44 : 36);

    if (bounces === 0 && !ei.isBossTarget && pathDist > 380 && ei.vPerp > 55 && !ei.inMud) {
      sc -= (pathDist - 380) * 0.45;
    }
    return sc;
  }

  function findBankShot(ei, maxDistLimit) {
    if (cfg.bounces < 1) return null;
    const segs = memory.steelSegs;
    if (!segs || segs.length === 0) return null;

    const e = ei.e;
    const eRad = e.radius || 18;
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
          if ((self.y - s.coord) * s.ny <= 6 || (ty - s.coord) * s.ny <= 6) { pathDist = 1e9; break; }
          const my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.02 || f >= 0.98) { pathDist = 1e9; break; }
          ix = self.x + (tx - self.x) * f;
          iy = s.coord;
          if (ix < s.min + 3 || ix > s.max - 3) { pathDist = 1e9; break; }
        } else {
          if ((self.x - s.coord) * s.nx <= 6 || (tx - s.coord) * s.nx <= 6) { pathDist = 1e9; break; }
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
      if (simSegs.length < 2) continue;
      if (hitsAllyOnSegment(simSegs[0].x0, simSegs[0].y0, simSegs[0].x1, simSegs[0].y1, 0.7) ||
          hitsAllyOnSegment(simSegs[1].x0, simSegs[1].y0, simSegs[1].x1, simSegs[1].y1, 0.7)) {
        continue;
      }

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
        bestBank = { aimAngle: aim, dist: pathDist, seg1Dist: seg1Len, bounces: 1 };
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

    const allyBlockScale = (isHunter && ei.isBossTarget && (e.hp || 0) <= 30) ? 0.35 : 0.65;
    // 联军免友伤，炮弹穿不穿友军不确定，仅避开极靠近中心线遮挡
    const blockedByAlly = !cfg.friendlyFire && isHunter ? false : hitsAllyOnSegment(muzX, muzY, pred.x, pred.y, allyBlockScale);

    if (ray.clear && !blockedByAlly) {
      const predDist = hypot(pred.x - self.x, pred.y - self.y);
      const sc = scoreShotCandidate(ei, 0, predDist, aim, true);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'direct',
          bounces: 0,
          ei,
          targetId: ei.id,
          aimAngle: aim,
          dist: predDist,
          seg1Dist: predDist,
          targetRad: e.radius || 18,
          flightT: pred.t,
        };
      }
      if (isRicochetBonus && !ei.hasShield && predDist > 90 && predDist < 400) {
        bankCandidates.push({ ei, directDist: predDist, hasDirect: true });
      }
    } else if (ray.hitBrick && ei.dist < (isBoss ? 380 : 320) && ray.brickHp <= (isBoss ? 3 : 2) && ray.brickDist < 240) {
      // 泰坦在砖墙迷宫里积极轰碎挡路/掩体砖墙
      const sc = (isBoss ? 92 : 52) - ei.dist * 0.1 - ray.brickHp * 14 + (ei.effHp <= cfg.myDamage * 2 ? 45 : 0);
      if (sc > bestShotScore) {
        bestShotScore = sc;
        bestShot = {
          kind: 'brick',
          bounces: 0,
          ei,
          targetId: ei.id,
          aimAngle: aim,
          dist: ray.brickDist,
          seg1Dist: ray.brickDist,
          targetRad: TS * 0.35,
          flightT: ray.brickDist / cfg.bulletSpeed,
        };
      }
      if (ei.dist < 500) bankCandidates.push({ ei, directDist: ei.dist, hasDirect: false });
    } else if (ei.dist < 520) {
      bankCandidates.push({ ei, directDist: ei.dist, hasDirect: false });
    }
  }

  // 1 跳精准遮挡反弹（无增伤时仅在无直射或极优机会下使用，严控距离保命中率）
  const cooldownLeft = self.cooldown || 0;
  if (cfg.bounces >= 1 && bankCandidates.length > 0 && (!bestShot || bestShot.kind === 'brick' || isRicochetBonus)) {
    bankCandidates.sort((a, b) => (a.ei.effHp * 2 + a.directDist * 0.35) - (b.ei.effHp * 2 + b.directDist * 0.35));
    const maxCheck = Math.min(4, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const item = bankCandidates[i];
      const ei = item.ei;
      if (!ei.isBossTarget && ei.spd > 85 && !ei.inMud && !isRicochetBonus) continue;
      const limit1 = ei.isBossTarget ? 540 : 470;
      const bk1 = findBankShot(ei, limit1);
      if (bk1) {
        const sc = scoreShotCandidate(ei, 1, bk1.dist, bk1.aimAngle, false);
        if (sc > bestShotScore) {
          bestShotScore = sc;
          bestShot = {
            kind: 'bank',
            bounces: 1,
            ei,
            targetId: ei.id,
            aimAngle: bk1.aimAngle,
            dist: bk1.dist,
            seg1Dist: bk1.seg1Dist,
            targetRad: (ei.e.radius || 18) * 0.82,
            flightT: bk1.dist / cfg.bulletSpeed,
          };
        }
      }
    }
  }

  // 泰坦开路破砖：如果没有可打目标且前进方向 95px 内被砖墙堵死，顺手轰开通道
  if (!bestShot && isBoss && distToNavNow > 40) {
    const dirRay = raycastLine(
      self.x + Math.cos(navAngle) * cfg.muzzleDist,
      self.y + Math.sin(navAngle) * cfg.muzzleDist,
      self.x + Math.cos(navAngle) * (cfg.muzzleDist + 95),
      self.y + Math.sin(navAngle) * (cfg.muzzleDist + 95),
      cfg.bulletRadius
    );
    if (dirRay.hitBrick && dirRay.brickDist < 90) {
      bestShot = {
        kind: 'brick',
        bounces: 0,
        ei: null,
        targetId: 'brick',
        aimAngle: navAngle,
        dist: dirRay.brickDist,
        seg1Dist: dirRay.brickDist,
        targetRad: TS * 0.4,
        flightT: dirRay.brickDist / cfg.bulletSpeed,
      };
    }
  }

  // 炮塔瞄准与动态开火门控
  let aimAngle = curTurret;
  let fire = false;
  const hasRapid = (self.rapid || 0) > 0.1;

  if (bestShot) {
    if (bestShot.ei) memory.lastTargetId = bestShot.targetId;
    aimAngle = bestShot.aimAngle;
    const err = Math.abs(wrapAngle(aimAngle - curTurret));
    const angularRad = Math.atan2(bestShot.targetRad * 0.80, Math.max(24, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.022, 0.058)
      : clamp(angularRad, 0.028, bestShot.dist < 110 ? 0.22 : (bestShot.ei && bestShot.ei.isBossTarget ? 0.12 : 0.095));

    if (cooldownLeft <= 0.02 && err <= maxErr) {
      const checkDist = bestShot.kind === 'bank'
        ? Math.min(Math.max(12, bestShot.seg1Dist - 10), 110)
        : Math.min(Math.max(14, bestShot.dist - 20), 150);
      const safeCur = isMuzzleAngleSafe(curTurret, checkDist);
      const safeAim = isMuzzleAngleSafe(aimAngle, checkDist);

      if (safeCur && safeAim) {
        let holdFire = false;
        const ei = bestShot.ei;

        // 1. 低概率远距高速横移节弹（针对小体型普通车，打 24px 大泰坦不限速）
        if (bestShot.kind === 'direct' && ei && !ei.isBossTarget && !hasRapid && ei.effHp > cfg.myDamage * 2.05) {
          if (bestShot.dist > (isBoss ? 360 : 395) && ei.vPerp > 55 && !ei.inMud && ei.stability < 0.82) {
            holdFire = true;
          } else if (bestShot.dist > (isBoss ? 470 : 520) && ei.vPerp > 40 && !ei.inMud) {
            holdFire = true;
          }
        }

        // 2. 联军对泰坦专属：防打盾浪费有效伤害 + 残血卡点抢 +3 分尾刀
        if (!holdFire && isHunter && ei && ei.isBossTarget && bestShot.kind !== 'brick') {
          const bossHp = ei.e.hp || 0;
          const myT = bestShot.flightT || (bestShot.dist / cfg.bulletSpeed);

          if (ei.hasShield) {
            // 泰坦当前有盾：若友军有炮弹即将命中但晚于我，微等最多 13 帧让友军先破盾
            if (!hasRapid && bossHp > 75 && allyHitsOnBoss.length > 0 && allyHitsOnBoss[0].tHit >= myT - 0.02 && allyHitsOnBoss[0].tHit - myT < 0.22 && memory.shieldHoldTicks < 13) {
              holdFire = true;
              memory.shieldHoldTicks++;
            } else {
              memory.shieldHoldTicks = 0;
            }
          } else if (ei.shieldRegen > 0.02 && ei.shieldRegen < myT + 0.03 && ei.shieldRegen < 0.35 && bossHp > 75 && !hasRapid && memory.shieldHoldTicks < 12) {
            // 我这发飞过去正好撞在新再生出的护盾上，稍等新盾出来再打
            holdFire = true;
            memory.shieldHoldTicks++;
          } else {
            memory.shieldHoldTicks = 0;
            // 无盾斩杀区（15~28 血）：若有友军炮弹将在 0.22s 内命中但比我晚一点，微等让友军先打残我收尾刀
            if (bossHp > cfg.myDamage + 0.2 && bossHp <= cfg.myDamage * 2.05 && allyHitsOnBoss.length > 0) {
              const firstAllyT = allyHitsOnBoss[0].tHit;
              if (firstAllyT >= myT - 0.02 && firstAllyT - myT < 0.22 && memory.finishHoldTicks < 11) {
                holdFire = true;
                memory.finishHoldTicks++;
              } else {
                memory.finishHoldTicks = 0;
              }
            } else {
              memory.finishHoldTicks = 0;
            }
          }
        } else {
          memory.shieldHoldTicks = 0;
          memory.finishHoldTicks = 0;
        }

        if (!holdFire) {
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
  // 10. 车载无线电（按泰坦/联军角色定制，<= 24 字，低频不刷屏）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;
  const curShield = self.shield || 0;
  const curRapid = self.rapid || 0;

  if (nowTick === 12) {
    if (isBoss) say = '泰坦进场，逐个清场';
    else if (isHunter) say = '分散包夹，先抢极速';
    else say = '进圈控盾，精准收人';
    memory.lastSayTick = nowTick;
  } else if (curKills > memory.lastKills) {
    memory.lastKills = curKills;
    if (nowTick - memory.lastSayTick > 150) {
      if (isBoss) {
        const lines = ['减员一个，下一个', '别扎堆，照样收', '三分到手，继续清'];
        say = lines[curKills % lines.length];
      } else if (isHunter) {
        say = '泰坦尾刀归我，谢了';
      } else {
        say = '三分到手，下一位';
      }
      memory.lastSayTick = nowTick;
    }
  } else if (isHunter && bossEnemy && !memory.saidExecute && (bossEnemy.e.hp || 0) <= 95 && nowTick - memory.lastSayTick > 160) {
    memory.saidExecute = true;
    say = '泰坦残血，尾刀我来收';
    memory.lastSayTick = nowTick;
  } else if ((curHp > memory.lastHp + (isBoss ? 120 : 20) || curRapid > memory.lastRapid + 3 || (!isBoss && curShield > memory.lastShield)) && nowTick - memory.lastSayTick > 240) {
    if (curHp > memory.lastHp + (isBoss ? 120 : 20)) say = isBoss ? '一口回满，继续来' : '血包归我，顺手断奶';
    else if (curRapid > memory.lastRapid + 3) say = '极速到手，火力全开';
    else say = '护盾贴上，稳吃输出';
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
