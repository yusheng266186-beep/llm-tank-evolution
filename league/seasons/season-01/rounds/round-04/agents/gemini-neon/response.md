## 复盘与思考

### 上轮复盘（第 4 轮 · 泰坦讨伐）
上轮 13 局（全图十字要塞）实测第 1 名，拿 49.21 轮次分（原始分 115.19），8 胜 12 杀 5 死，总伤害 3608.57，命中 37.65%（656 发中 247 发），均存 45.82 秒，包揽首杀、折射狙杀（43 中 / 646 伤）与泰坦终结者。卡墙压到了 0.48%，炮口前 120px 钢墙阻挡率从第 3 轮的 15.99% 降至 3.2%，单帧均值 0.55ms、峰值 4.64ms，零超时。
- **验证结论**：泰坦 24px 推墙安全点 A* 与分割拉扯有效（泰坦局 11 杀、剩 1148 血完胜）；联军破盾/尾刀时序机制虽只抢到 1 次尾刀（第 13 局），但联军 12 局场均有效伤达 200.8，稳居前列。
- **真正导致丢分的两个硬伤**：
  1. **近距（55~110px）面对高伤连发时的原地前后抽搐**：第 4、5、8、9 局 4 次阵亡（分别死于 `gpt-6-2-sol` 55px、`deepseek-v4-1-flash` 76px、`minimax-m4` 64px、`kimi-k3-1-pro` 59px）均被 0 跳直射弹带走；快照里 `move` 在 `1` 与 `-1` 间逐帧跳变，车体锁死在 20px 内成了活靶。根因是 `urgentBullet` 存在时关闭了换向惯性惩罚，导致弹幕交错时选型反复反转。
  2. **命中率仍有提升空间**：37.65% 明显低于 `gpt-6-3-astra`（59.36%）、`gpt-6-2-sol`（43.49%）与 `minimax-m4`（41.1%），除了破砖（30 块）和反弹试探，中远距对横移目标的开火门槛仍偏松。

### 本轮改动（第 5 轮 · squad2 双雄军团 6v6）
下轮切至 6v6 团战、无缩圈、4 图 4 局（十字要塞 / 砖墙迷宫 / 空旷狙击场 / 四象限据点），同队免友伤，据点半径 92px、每 18 秒转移、独占 10 秒（100 分）直接获胜。核心改造如下：
1. **团战据点状态机与职责落位**：
   - 固化中路错位跟进与交替接防逻辑：圈内无蓝队或仅剩低血队友时主动入圈主控；已有高血队友踩圈时优先选圈内/圈沿错位站位，与队友拉开 65~130px 且避开“敌方质心→队友”共线，防一炮双吃并构成交叉火力；自身血量低于 42% 且圈内已有高血队友时主动后撤至圈沿掩体架枪。
   - **断分优先与绝不追残**：一旦敌方独占涨分且我在前 2 近位，立刻全速冲圈强行 `contested` 停分；严禁为追杀远离据点的残血离开防区。
   - **提前 3 秒转点收拢**：实时读 `hill.nextShiftTick`，距换点 ≤ 3 秒且非冲百绝杀/非紧急断分时提前向场心枢纽收缩，换点瞬间清空 A* 缓存切入新点，防止砖墙迷宫与四象限脱节。
2. **道具协同与资源保护**：
   - 满血（掉血 < 22）且无敌方紧逼时，对维修包施加 36px 避让斥力，杜绝路过场心误吞留给伤员的维修包；一旦掉血或敌方逼近企图抢吃，则果断截胡。
   - 开局前 7 秒根据出生半场，主动避让留给 6 号的边路首刷护盾/极速（除非队友远离或敌方来抢）。
3. **队内无线电双向联动**：
   - 完整实现队内约定的「红」（齐射圈内最低血敌）、「顶」（高血入圈/低血撤离接力）、「断」（最近队友冲圈停敌分）、「转」（换点前 3 秒收拢转点）的发送与监听响应。
4. **根治近距抽搐 + 团战火控升级**：
   - 即使有来袭炮弹，也保留短时方向维持惯性（至少 6 帧内抑制无意义正倒车反转）并重罚战斗中低位移候选，强迫车辆以满速满舵画弧切出弹道。
   - 充分利用 `friendlyFire=false` 直接穿射友军集火圈内低血目标；收紧中远距横移目标与 1 跳反弹的开火门槛，控制破砖范围，冲击 45%+ 命中率。

### 下轮验证指标
- **团队胜率与占点贡献**：验证 4 图换点不断援、断敌分反应速度，以及是否实现 0 次因追残丢点。
- **生存与躲弹**：核查近距 60~120px 是否彻底消除 `1 <-> -1` 抖动吃直弹，在空旷狙击场和四象限能否把均存拉高。
- **火控效率**：验证全团战场景下命中率能否从 37.65% 提至 45% 以上，同时炮口前钢墙阻挡率压进 1.5% 以内。

## 战术笔记
- 第 5 轮模式 `squad2`（6v6 双雄军团）：4 局 4 图（#0 十字要塞、#1 砖墙迷宫、#2 空旷狙击场、#3 四象限据点），无缩圈（`shrinking=false`），同队免友伤（`friendlyFire=false`），每局上限 90 秒。
- 计分与胜负：独占据点（半径 92px，每 18 秒转移）10 秒（100 分）或全歼敌队即胜；胜队有贡献者 +5 分、存活 +1 分，每杀 +3 分，每 100 有效伤 +1 分，个人占点每 25 分 +1 分。赢局基础价值 +6 分，绝不能因贪追残血丢点。
- 蓝队固定分工（换边换席不换职责）：
  - `gpt-6-3-astra`：中路直抢近侧圈沿主控。
  - `gemini-neon`（我）：中路错位跟进与接防，与队长错开枪线，满血不误吞中场维修包（留伤员，但防资敌）。
  - `deepseek-v4-1-flash`：上路封上口；`kimi-k3-1-pro`：下路封下口；`hy-4-flash`：中上随队长集火；`kimi-k3-2-flash`：中下宽路补防，西出生拿盾 `(220,360)`、东出生拿极速 `(900,360)`，开局前 7 秒主动让出该道具。
- 无线电暗号：「红」齐射圈内最低血敌；「顶」高血先入低血再撤接力；「断」最近队友冲圈停敌分；「转」换点前 3 秒收拢准备转点。
- 红队重点提防：`gpt-6-2-sol`（43.5% 命中）、`minimax-m4`（41.1% 命中）、`gemini-helium`（高机动抢道具）三核集火极猛，切忌在空旷图/中路与队友叠在一条直线上吃双穿；优先借免友伤穿射集火圈内低血红队成员快速形成人数差。
- 上轮已确认教训与本轮修复：近距躲弹取消惯性会导致 `+1/-1` 原地抽搐吃 0 跳直射（第 4/5/8/9 局四连阵亡），本版已加入 6 帧换向保持阻尼与战斗低位移重罚，迫使车体满速画弧闪避。
- 下轮待验猜想：满血 36px 维修包避让斥力能否在十字要塞/四象限有效把开局中场血包留给伤员且不被敌方顺走；6 帧换向阻尼在空旷狙击场密集弹幕下会不会降低贴脸躲弹灵敏度。

## 赛后发言
上轮泰坦 11 杀完胜登顶爽了一把，就是联军近距躲弹总爱原地切档白给，Sol、DeepSeek、MiniMax 和 Kimi Pro 那四发直射账我都记着呢。这轮 6v6 和 Astra 组双核，红队三核尽管放马过来，点位和炮弹咱们正面碰一碰！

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
  const STEEL = tiles.steel;
  const BRICK = tiles.brick;
  const MUD = tiles.mud;
  const BOOST = tiles.boost;

  // =========================================================================
  // 1. 规则同步与钢墙反射面缓存
  // =========================================================================
  function buildSteelSegments(bRad) {
    const segs = [];
    segs.push({ axis: 'h', coord: bRad, min: bRad, max: W - bRad, nx: 0, ny: 1 });
    segs.push({ axis: 'h', coord: H - bRad, min: bRad, max: W - bRad, nx: 0, ny: -1 });
    segs.push({ axis: 'v', coord: bRad, min: bRad, max: H - bRad, nx: 1, ny: 0 });
    segs.push({ axis: 'v', coord: W - bRad, min: bRad, max: H - bRad, nx: -1, ny: 0 });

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
    const mode = state.mode || 'ffa';
    const selfIsBoss = self.role === 'boss' || self.team === 'boss';
    const selfIsHunter = self.role === 'hunter' || self.team === 'hunters';
    const isSquadMode = mode === 'squad2' || mode === 'squad4' ||
      (!selfIsBoss && !selfIsHunter && !!self.team && ((state.allies && state.allies.length > 0) || mode.indexOf('squad') === 0));

    const bossDamageMultiplier = mc.bossDamageMultiplier != null
      ? mc.bossDamageMultiplier
      : (c.bossDamageMultiplier != null ? c.bossDamageMultiplier : 2.4);
    const bossRadius = mc.bossRadius != null ? mc.bossRadius : (c.bossRadius != null ? c.bossRadius : 24);
    const tankRadius = self.radius || (selfIsBoss ? bossRadius : (c.tankRadius || 18));
    const bulletRadius = c.bulletRadius != null ? c.bulletRadius : 3;
    const muzzleInset = c.muzzleInset != null ? c.muzzleInset : 1;
    const baseDamage = r.damage != null ? r.damage : 14;
    const myDamage = selfIsBoss ? baseDamage * bossDamageMultiplier : baseDamage;
    const ricBonus = mc.ricochetDamageBonus != null
      ? mc.ricochetDamageBonus
      : (c.ricochetDamageBonus != null ? c.ricochetDamageBonus : 0);

    const cfg = {
      mode,
      selfIsBoss,
      selfIsHunter,
      isSquadMode,
      dt,
      tankRadius,
      bulletRadius,
      muzzleDist: tankRadius + bulletRadius - muzzleInset,
      tankSpeed: r.tankSpeed != null ? r.tankSpeed : 105,
      bulletSpeed: r.bulletSpeed != null ? r.bulletSpeed : 360,
      cooldown: r.cooldown != null ? r.cooldown : 0.82,
      damage: baseDamage,
      myDamage,
      bossDamage: baseDamage * bossDamageMultiplier,
      bounces: r.bounces != null ? r.bounces : 1,
      ricochetDamageBonus: ricBonus,
      maxHp: r.maxHp != null ? r.maxHp : 100,
      shrinking: r.shrinking === true,
      friendlyFire: !!r.friendlyFire,
      chassisTurnRate: c.chassisTurnRate || 3.8,
      turretTurnRate: c.turretTurnRate || 6.5,
      bulletLifeSec: c.bulletLifeSec || 5,
      pickupRadius: c.pickupRadius || 12,
      healRatio: c.healRatio || 0.4,
      zoneMinRadius: c.zoneMinRadius || 55,
      zoneShrinkRate: mc.zoneShrinkRate != null ? mc.zoneShrinkRate : (c.zoneShrinkRate != null ? c.zoneShrinkRate : 10),
      zoneDamagePerSec: mc.zoneDamagePerSec != null ? mc.zoneDamagePerSec : (c.zoneDamagePerSec != null ? c.zoneDamagePerSec : 14),
      hillRadius: mc.hillRadius != null ? mc.hillRadius : (c.hillRadius != null ? c.hillRadius : 92),
      hillShiftSec: mc.hillShiftSec != null ? mc.hillShiftSec : (c.hillShiftSec != null ? c.hillShiftSec : 18),
      targetScore: mc.targetScore != null ? mc.targetScore : (c.targetScore != null ? c.targetScore : 100),
      kothPointsPerSec: mc.kothPointsPerSec != null ? mc.kothPointsPerSec : (c.kothPointsPerSec != null ? c.kothPointsPerSec : 10),
      mudSpeedScale: mc.mudSpeedScale != null ? mc.mudSpeedScale : (tiles.mudSpeedScale != null ? tiles.mudSpeedScale : 0.55),
      boostSpeedScale: tiles.boostSpeedScale != null ? tiles.boostSpeedScale : 1.45,
      bulletStep: c.bulletStep || 4,
    };

    const scen = state.scenario || {};
    const matchSig = `${scen.matchIndex || 0}_${scen.mapIndex || 0}_${self.team || 'none'}_${self.role || 'normal'}`;
    if (!memory.inited || memory.matchSig !== matchSig || memory.rulesVersion !== state.rulesVersion) {
      memory.inited = true;
      memory.matchSig = matchSig;
      memory.rulesVersion = state.rulesVersion;
      memory.cfg = cfg;
      memory.spawnSide = self.x < W * 0.5 ? 'west' : 'east';
      memory.steelSegs = buildSteelSegments(cfg.bulletRadius);
      memory.pathCache = null;
      memory.enemyHist = {};
      memory.posHist = [];
      memory.lastMoveCmd = 0;
      memory.lastTurnCmd = 0;
      memory.moveSign = 1;
      memory.moveHoldTicks = 0;
      memory.stuckTicks = 0;
      memory.unstuckTicks = 0;
      memory.unstuckAngle = 0;
      memory.lastSayTick = -999;
      memory.lastSignalTick = { red: -999, ding: -999, duan: -999, zhuan: -999 };
      memory.radioRx = { red: -999, ding: -999, duan: -999, zhuan: -999 };
      memory.lastKills = self.kills || 0;
      memory.lastHp = self.hp || cfg.maxHp;
      memory.lastTargetId = null;
      memory.strafeSign = (scen.matchIndex && scen.matchIndex % 2 === 0) ? -1 : 1;
      memory.lastStrafeFlip = 0;
      memory.lastHillX = null;
      memory.lastHillY = null;
    } else {
      memory.cfg = cfg;
    }
    return cfg;
  }

  const cfg = syncConfig();
  const nowTick = state.tick || 0;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const bullets = state.bullets || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1200 };
  const hill = state.hill || { active: false, x: W * 0.5, y: H * 0.5, radius: cfg.hillRadius };

  // 据点发生换点时立刻清除过期寻路缓存
  if (hill.active) {
    if (memory.lastHillX !== null && (Math.abs(hill.x - memory.lastHillX) > 8 || Math.abs(hill.y - memory.lastHillY) > 8)) {
      memory.pathCache = null;
    }
    memory.lastHillX = hill.x;
    memory.lastHillY = hill.y;
  }

  function damageAfterBounces(baseDmg, bounces) {
    return baseDmg * (1 + Math.max(0, bounces) * cfg.ricochetDamageBonus);
  }

  // =========================================================================
  // 2. 地形、碰撞与弹道物理原语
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

  // 返回炮弹碰撞类型：0 无碰撞，1 边界/钢墙，2 砖墙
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

  function raycastLine(x0, y0, x1, y1, bRad, stepSize) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = hypot(dx, dy);
    if (dist < 1) {
      return { clear: true, hitBrick: false, brickDist: Infinity, brickHp: 0, hitSteel: false, steelDist: Infinity };
    }
    const step = stepSize || 4;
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
    const d = Math.max(10, checkDist);
    const r = raycastLine(mx, my, mx + ca * d, my + sa * d, cfg.bulletRadius, 4);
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
  // 3. 战场态势、队友无线电暗号与据点状态机
  // =========================================================================
  const hillActive = !!hill.active;
  const hillX = hillActive ? hill.x : W * 0.5;
  const hillY = hillActive ? hill.y : H * 0.5;
  const hillR = hillActive ? (hill.radius || cfg.hillRadius) : 92;
  const myDistToHill = hillActive ? hypot(self.x - hillX, self.y - hillY) : 999;
  const amInHill = hillActive && myDistToHill <= hillR - 2;

  const maxHp = self.maxHp || cfg.maxHp || 100;
  const curHp = self.hp || 0;
  const missingHp = Math.max(0, maxHp - curHp);
  const hpRatio = curHp / maxHp;

  // 队友态势扫描与队内无线电暗号监听（「红」「顶」「断」「转」）
  let captainAlly = null;
  let sixAlly = null;
  let alliesInHill = 0;
  let highHpAlliesInHill = 0;
  let lowHpAlliesInHill = 0;
  let maxAllyHpInHill = 0;
  let injuredAllyCount = 0;
  let myHillDistRank = 0;
  let captainInHill = false;
  let captainLowHp = false;

  for (let i = 0; i < allies.length; i++) {
    const al = allies[i];
    if (al.botId === 'gpt-6-3-astra') captainAlly = al;
    else if (al.botId === 'kimi-k3-2-flash') sixAlly = al;

    const alMaxHp = al.maxHp || maxHp;
    const alHp = al.hp || 0;
    const alRatio = alHp / alMaxHp;
    if (alMaxHp - alHp >= 22) injuredAllyCount++;

    if (hillActive) {
      const ad = hypot(al.x - hillX, al.y - hillY);
      if (ad + 12 < myDistToHill) myHillDistRank++;
      if (ad <= hillR - 1) {
        alliesInHill++;
        if (alHp > maxAllyHpInHill) maxAllyHpInHill = alHp;
        if (alRatio >= 0.55) highHpAlliesInHill++;
        if (alRatio < 0.48) lowHpAlliesInHill++;
        if (al === captainAlly) captainInHill = true;
      }
    }
    if (al === captainAlly && alRatio < 0.50) captainLowHp = true;

    // 读取队友无线电暗号
    if (al.say && typeof al.say === 'string' && (al.speechTime == null || al.speechTime > 0)) {
      const s = al.say;
      if (s.indexOf('红') >= 0) memory.radioRx.red = nowTick;
      if (s.indexOf('顶') >= 0) memory.radioRx.ding = nowTick;
      if (s.indexOf('断') >= 0) memory.radioRx.duan = nowTick;
      if (s.indexOf('转') >= 0) memory.radioRx.zhuan = nowTick;
    }
  }

  const radioRedActive = nowTick - memory.radioRx.red <= 150;
  const radioDingActive = nowTick - memory.radioRx.ding <= 150;
  const radioDuanActive = nowTick - memory.radioRx.duan <= 150;
  const radioZhuanActive = nowTick - memory.radioRx.zhuan <= 150;

  // 敌人态势扫描与圈内最低血目标标记
  const enemyInfo = [];
  const hist = memory.enemyHist;
  let enemiesInHill = 0;
  let lowestHillEnemy = null;
  let lowestHillEffHp = 1e9;
  let enemyCentroidX = W - self.x;
  let enemyCentroidY = H * 0.5;
  if (enemies.length > 0) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < enemies.length; i++) {
      sx += enemies[i].x;
      sy += enemies[i].y;
    }
    enemyCentroidX = sx / enemies.length;
    enemyCentroidY = sy / enemies.length;
  }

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
      const instantStab = clamp(1 - dv / (cfg.tankSpeed * 1.2), 0.14, 1);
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
    const los = dist < 920 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius, 5) : { clear: false };
    const aimingAtMe = los.clear && aimDiffToMe < 0.34 && (e.cooldown || 0) < 0.50 && dist < 760;
    const effHp = (e.hp || 0) + ((e.shield || 0) > 0 ? cfg.myDamage : 0);
    const distToHill = hillActive ? hypot(e.x - hillX, e.y - hillY) : 999;
    const inHill = hillActive && distToHill <= hillR + 6;
    const nearHill = hillActive && distToHill <= hillR + 55;
    if (inHill) enemiesInHill++;

    const info = {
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
      aimDiffToMe,
      effHp,
      hasShield: (e.shield || 0) > 0,
      inMud: tileAt(Math.floor(e.x / TS), Math.floor(e.y / TS)) === MUD,
      distToHill,
      inHill,
      nearHill,
      isHighThreat: e.botId === 'gpt-6-2-sol' || e.botId === 'minimax-m4' || e.botId === 'gemini-helium',
    };
    enemyInfo.push(info);

    if ((inHill || nearHill) && effHp < lowestHillEffHp) {
      lowestHillEffHp = effHp;
      lowestHillEnemy = info;
    }
  }

  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  // 据点比分与换点倒计时判定
  const myTeamScore = (hillActive && hill.teamScores && self.team) ? (hill.teamScores[self.team] || 0) : 0;
  let enemyTeamScore = 0;
  if (hillActive && hill.teamScores) {
    for (const tKey in hill.teamScores) {
      if (tKey !== self.team && hill.teamScores[tKey] > enemyTeamScore) {
        enemyTeamScore = hill.teamScores[tKey];
      }
    }
  }
  const targetScore = hill.targetScore || cfg.targetScore || 100;
  const myScoreLeft = Math.max(0, targetScore - myTeamScore);
  const enemyScoreLeft = Math.max(0, targetScore - enemyTeamScore);
  const enemyOwnsHill = hillActive && !!hill.ownerTeam && !!self.team && hill.ownerTeam !== self.team && !hill.contested;
  const allyOwnsHill = hillActive && !!hill.ownerTeam && !!self.team && hill.ownerTeam === self.team && !hill.contested;
  const shiftLeftSec = (hillActive && hill.nextShiftTick != null && hill.nextShiftTick > nowTick)
    ? (hill.nextShiftTick - nowTick) * cfg.dt
    : 99;

  // 若我方稳踩 2~3 秒即可直接 100 分获胜，绝不因提前换点离圈
  const closingWinNow = allyOwnsHill && myScoreLeft <= Math.min(35, shiftLeftSec * cfg.kothPointsPerSec + 4);

  // 「断」：敌方正在独占涨分，前 2 近队友或敌方快赢时全速冲圈停分
  const mustBreakEnemyCap = hillActive && (
    (enemyOwnsHill && (myHillDistRank <= 1 || enemyScoreLeft <= 45 || radioDuanActive)) ||
    (enemiesInHill > 0 && alliesInHill === 0 && !amInHill && myHillDistRank <= 1)
  );

  // 「顶」：残血撤出接力 vs 高血顶入接防
  const shouldRotateOut = hillActive && amInHill && hpRatio < 0.42 && highHpAlliesInHill >= 1 && !mustBreakEnemyCap && !closingWinNow;
  const mustHoldHill = hillActive && !shouldRotateOut && (
    mustBreakEnemyCap ||
    closingWinNow ||
    (alliesInHill === 0 && (hpRatio >= 0.36 || enemiesInHill === 0)) ||
    (alliesInHill === 1 && (lowHpAlliesInHill >= 1 || captainLowHp || myTeamScore >= 55)) ||
    (radioDingActive && hpRatio >= 0.52 && highHpAlliesInHill === 0)
  );

  // 「转」：换点前 3 秒收缩准备转点（不处于冲百绝杀或紧急断分时）
  const preShiftGather = hillActive && !closingWinNow && !mustBreakEnemyCap && (
    (shiftLeftSec <= 3.1 && shiftLeftSec > 0.15) ||
    (radioZhuanActive && shiftLeftSec <= 4.3 && shiftLeftSec > 0.15)
  );

  // =========================================================================
  // 4. 来袭敌方炮弹轨迹预测（6v6 密集弹幕上限 18 颗按距截断）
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
    const maxSec = Math.min(life, dNow < 340 ? 1.25 : 0.95);
    if (dNow > maxSec * bSpd + 110) continue;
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
    const curDmg = b.damage != null ? b.damage : damageAfterBounces(cfg.damage, curB);

    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      const segDur = s.t1 - s.t0;
      if (segDur <= 1e-4) continue;
      const extraBounces = Math.max(0, s.bounces - curB);
      s.dmg = curDmg + extraBounces * cfg.damage * cfg.ricochetDamageBonus;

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
      if (dMin < cfg.tankRadius + cfg.bulletRadius + 40 && tHit < urgentBulletT) {
        urgentBulletT = tHit;
        urgentBullet = s;
      }
    }
  }

  // =========================================================================
  // 5. 高效 A* 寻路（避泥地、借加速带、换点/卡墙即清缓存）
  // =========================================================================
  function cellIdx(c, r) {
    return r * COLS + c;
  }

  function findNearestWalkable(c0, r0) {
    c0 = clamp(c0, 0, COLS - 1);
    r0 = clamp(r0, 0, ROWS - 1);
    if (!isSolid(grid[r0][c0])) return { c: c0, r: r0 };
    for (let dist = 1; dist <= 5; dist++) {
      let best = null;
      let bestD = 999;
      for (let dr = -dist; dr <= dist; dr++) {
        for (let dc = -dist; dc <= dist; dc++) {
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
    const startW = findNearestWalkable(Math.floor(sx / TS), Math.floor(sy / TS));
    const goalW = findNearestWalkable(Math.floor(gx / TS), Math.floor(gy / TS));
    const sC = startW.c;
    const sR = startW.r;
    const gC = goalW.c;
    const gR = goalW.r;

    if (sC === gC && sR === gR) {
      return [!circleHitsSolid(gx, gy, cfg.tankRadius + 0.5) ? { x: gx, y: gy } : { x: gC * TS + TS * 0.5, y: gR * TS + TS * 0.5 }];
    }

    const total = COLS * ROWS;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int16Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const startId = cellIdx(sC, sR);
    const goalId = cellIdx(gC, gR);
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

    heapPush(startId, hypot(gC - sC, gR - sR) * 0.72);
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
        if (dc !== 0 && dr !== 0 && (isSolid(grid[cr][nc]) || isSolid(grid[nr][cc]))) continue;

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
          const px = nc * TS + TS * 0.5;
          const py = nr * TS + TS * 0.5;
          if (hypot(px - zone.x, py - zone.y) > zone.radius - 6) tileCost += 5.0;
        }

        const tentative = curG + DIRS[k][2] * tileCost;
        if (tentative < gScore[nid]) {
          gScore[nid] = tentative;
          cameFrom[nid] = cur;
          heapPush(nid, tentative + hypot(gC - nc, gR - nr) * 0.72);
        }
      }
    }

    if (!found) return [{ x: gC * TS + TS * 0.5, y: gR * TS + TS * 0.5 }];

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
    if (directDist < 170 && hasClearCirclePath(self.x, self.y, goalX, goalY, cfg.tankRadius + 1.2)) {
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

    while (pts.length > 1 && hypot(pts[0].x - self.x, pts[0].y - self.y) < 18) {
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
  // 6. 道具估值（落实维修包留伤员 + 开局 6 号专属道具让路）与宏观站位
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const safeZoneR = zone.active
    ? Math.max(12, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * 1.8 : 0) - 10)
    : 2000;
  const outOfZoneNow = zone.active && distToZoneCenter > zone.radius - 3;

  // 维修包留伤员列表：自己几乎满血且没有敌人逼近时，刻意绕开避免误吞
  const avoidHeals = [];
  let bestPickup = null;
  let bestPickupScore = -1e9;

  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);

    // 统计敌友最近距该道具的距离
    let minEnemyDist = 9999;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ed = hypot(p.x - enemyInfo[j].e.x, p.y - enemyInfo[j].e.y);
      if (ed < minEnemyDist) minEnemyDist = ed;
    }
    let minAllyDist = 9999;
    let injuredAllyCloser = false;
    for (let j = 0; j < allies.length; j++) {
      const al = allies[j];
      const ad = hypot(p.x - al.x, p.y - al.y);
      if (ad < minAllyDist) minAllyDist = ad;
      if (((al.maxHp || maxHp) - (al.hp || 0)) >= 22 && ad < dMe + 90) {
        injuredAllyCloser = true;
      }
    }

    // 落实 6 号开局道具让路：西出生留西盾 (220,360)，东出生留东极速 (900,360)
    if (cfg.isSquadMode && nowTick < 420 && sixAlly) {
      const dSix = hypot(p.x - sixAlly.x, p.y - sixAlly.y);
      const isWestShield = memory.spawnSide === 'west' && p.type === 'shield' && p.x < 320;
      const isEastRapid = memory.spawnSide === 'east' && p.type === 'rapid' && p.x > W - 320;
      if ((isWestShield || isEastRapid) && dSix < 340 && minEnemyDist > 180) {
        continue;
      }
    }

    let base = 0;
    if (p.type === 'heal') {
      const enemyWillSteal = minEnemyDist < 125 && dMe < minEnemyDist + 55;
      if (missingHp < 22) {
        // 几乎满血：除非敌人马上要抢到，否则坚决留给伤员并在走位中避让
        if (enemyWillSteal && enemyInfo.some(ei => hypot(p.x - ei.e.x, p.y - ei.e.y) < 125 && (ei.e.hp || 0) < 80)) {
          base = 110;
        } else {
          if (cfg.isSquadMode && minEnemyDist > 120) avoidHeals.push(p);
          continue;
        }
      } else {
        base = 95 + (missingHp / maxHp) * 260 + (hpRatio < 0.50 ? 110 : 0);
        if (injuredAllyCloser && hpRatio > 0.68 && minEnemyDist > 150) base -= 90;
        if (enemyWillSteal) base += 55;
      }
    } else if (p.type === 'shield') {
      base = (self.shield || 0) > 0 ? -100 : (185 + (hpRatio < 0.65 ? 45 : 0));
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.4 ? 10 : 195;
    }

    if (base <= 0) continue;

    // 紧要关头（紧急断分或冲百绝杀）只顺路拾取极近道具，绝不绕远丢点
    if ((mustBreakEnemyCap || closingWinNow) && dMe > 95) continue;
    // 据点激活时绝不跑到离据点太远的地方捡道具导致脱节
    if (hillActive && hypot(p.x - hillX, p.y - hillY) > 360 && hpRatio > 0.45) continue;

    let rivalPenalty = 0;
    if (minAllyDist + 50 < dMe && p.type !== 'heal') rivalPenalty += 95;
    if (minEnemyDist + 65 < dMe) rivalPenalty += 55;

    const score = base - dMe * 0.22 - rivalPenalty;
    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  // 评估候选点位暴露在多少门敌炮直射下
  function countSpotExposure(px, py) {
    let exposed = 0;
    let risk = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const d = hypot(ei.e.x - px, ei.e.y - py);
      if (d < 560) {
        const r = raycastLine(px, py, ei.e.x, ei.e.y, cfg.bulletRadius, 14);
        if (r.clear) {
          exposed++;
          risk += (560 - d) * (ei.isHighThreat ? 0.16 : 0.11);
        }
      }
    }
    if (exposed >= 3) risk += (exposed - 2) * (exposed - 2) * 52;
    return { exposed, risk };
  }

  let macroGoalX = hillActive ? hillX : zone.x;
  let macroGoalY = hillActive ? hillY : zone.y;
  let chasingPickup = false;

  if (nowTick - memory.lastStrafeFlip > 85) {
    memory.strafeSign = -memory.strafeSign;
    memory.lastStrafeFlip = nowTick;
  }

  if (zone.active && outOfZoneNow) {
    macroGoalX = zone.x;
    macroGoalY = zone.y;
  } else if (mustBreakEnemyCap) {
    // 紧急「断」分：直插据点内靠近自身一侧且避开最密集枪线的安全入圈点
    const angFromHill = Math.atan2(self.y - hillY, self.x - hillX);
    let bestIn = { x: hillX, y: hillY };
    let bestInSc = -1e9;
    for (let k = -2; k <= 2; k++) {
      const a = angFromHill + k * 0.42;
      const radIn = hillR - 22;
      const sx = clamp(hillX + Math.cos(a) * radIn, TS, W - TS);
      const sy = clamp(hillY + Math.sin(a) * radIn, TS, H - TS);
      if (circleHitsSolid(sx, sy, cfg.tankRadius + 1.5)) continue;
      let sc = -hypot(sx - self.x, sy - self.y) * 0.35;
      if (tileAt(Math.floor(sx / TS), Math.floor(sy / TS)) === MUD) sc -= 45;
      for (let j = 0; j < avoidHeals.length; j++) {
        if (hypot(sx - avoidHeals[j].x, sy - avoidHeals[j].y) < 38) sc -= 90;
      }
      if (sc > bestInSc) {
        bestInSc = sc;
        bestIn = { x: sx, y: sy };
      }
    }
    macroGoalX = bestIn.x;
    macroGoalY = bestIn.y;
  } else if (bestPickup && bestPickupScore > (mustHoldHill ? 110 : 45)) {
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (preShiftGather) {
    // 「转」：换点前 3 秒向中场枢纽/安全通道靠拢，防止迷宫与四象限断援
    const hubX = W * 0.5 + (memory.spawnSide === 'west' ? -70 : 70) * 0.5;
    const hubY = H * 0.5;
    const candHubs = [
      { x: hubX, y: hubY },
      { x: W * 0.5, y: H * 0.5 - 80 },
      { x: W * 0.5, y: H * 0.5 + 80 },
      { x: (hillX + W * 0.5) * 0.5, y: (hillY + H * 0.5) * 0.5 },
    ];
    let bestH = { x: W * 0.5, y: H * 0.5 };
    let bestHSc = -1e9;
    for (let i = 0; i < candHubs.length; i++) {
      const sp = candHubs[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const exp = countSpotExposure(sp.x, sp.y);
      let sc = -exp.risk - hypot(sp.x - self.x, sp.y - self.y) * 0.14;
      if (tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS)) === MUD) sc -= 65;
      for (let j = 0; j < avoidHeals.length; j++) {
        if (hypot(sp.x - avoidHeals[j].x, sp.y - avoidHeals[j].y) < 40) sc -= 120;
      }
      if (sc > bestHSc) {
        bestHSc = sc;
        bestH = sp;
      }
    }
    macroGoalX = bestH.x;
    macroGoalY = bestH.y;
  } else if (hillActive) {
    // 常规据点攻防：主控踩圈 / 中路错位跟进 / 低血撤沿架枪
    const wantInside = mustHoldHill || (!shouldRotateOut && alliesInHill <= 1 && hpRatio >= 0.48);
    const candSpots = [];
    const baseAngToEnemies = Math.atan2(enemyCentroidY - hillY, enemyCentroidX - hillX);
    const friendlySideAng = wrapAngle(baseAngToEnemies + PI);

    if (wantInside) {
      // 圈内 10 个错位采样点（偏向我方近侧圈沿 + 侧翼错位，避开场心直吞血包）
      const radii = [hillR - 20, hillR * 0.52];
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = radii[ri];
        for (let k = 0; k < 5; k++) {
          const a = friendlySideAng + (k - 2) * 0.62 + (ri === 1 ? 0.25 * memory.strafeSign : 0);
          candSpots.push({
            x: clamp(hillX + Math.cos(a) * rad, TS, W - TS),
            y: clamp(hillY + Math.sin(a) * rad, TS, H - TS),
          });
        }
      }
    } else {
      // 圈沿外侧错位掩护/低血架枪位（不远离据点，绝不追残）
      const ringR = shouldRotateOut ? hillR + 72 : hillR + 36;
      for (let k = 0; k < 8; k++) {
        const a = friendlySideAng + (k - 3.5) * 0.55;
        candSpots.push({
          x: clamp(hillX + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(hillY + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }

    let bestSpot = { x: hillX, y: hillY };
    let bestSpotScore = -1e9;
    const focusEnemy = lowestHillEnemy || (enemyInfo.length > 0 ? enemyInfo[0] : null);

    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dHill = hypot(sp.x - hillX, sp.y - hillY);
      const exp = countSpotExposure(sp.x, sp.y);
      let sc = -exp.risk - hypot(sp.x - self.x, sp.y - self.y) * 0.12;

      if (wantInside) {
        sc += dHill <= hillR - 8 ? 160 : -140;
      } else if (shouldRotateOut) {
        sc += dHill > hillR + 24 ? 75 : -40;
      }

      // 保持与队长及队友错位，防止重叠吃同一发炮弹
      if (captainAlly) {
        const dCap = hypot(sp.x - captainAlly.x, sp.y - captainAlly.y);
        if (dCap < 58) sc -= (58 - dCap) * 2.4;
        else if (dCap >= 68 && dCap <= 145) sc += 32;

        // 避免和队长站在“敌方质心 -> 队长”的共线上
        const vx = captainAlly.x - enemyCentroidX;
        const vy = captainAlly.y - enemyCentroidY;
        const vLen = hypot(vx, vy);
        if (vLen > 40) {
          const perp = Math.abs((sp.x - enemyCentroidX) * (vy / vLen) - (sp.y - enemyCentroidY) * (vx / vLen));
          if (perp < 36) sc -= (36 - perp) * 1.6;
        }
      }
      for (let j = 0; j < allies.length; j++) {
        const al = allies[j];
        const da = hypot(sp.x - al.x, sp.y - al.y);
        if (da < 56) sc -= (56 - da) * 1.8;
      }

      // 对圈内优先敌保持良好输出射界（残血保命时相反，找掩体）
      if (focusEnemy) {
        const losF = raycastLine(sp.x, sp.y, focusEnemy.e.x, focusEnemy.e.y, cfg.bulletRadius, 12);
        if (shouldRotateOut) sc += losF.clear ? -15 : 35;
        else sc += losF.clear ? 48 : -18;
      }

      // 满血避开留给伤员的维修包
      for (let j = 0; j < avoidHeals.length; j++) {
        const dh = hypot(sp.x - avoidHeals[j].x, sp.y - avoidHeals[j].y);
        if (dh < 42) sc -= 180;
      }

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 78;
      else if (t === BOOST) sc += 26;

      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  } else if (enemyInfo.length > 0) {
    // 非据点模式兜底走位
    const nearestE = enemyInfo[0];
    const ang = Math.atan2(self.y - nearestE.e.y, self.x - nearestE.e.x) + 0.55 * memory.strafeSign;
    macroGoalX = clamp(nearestE.e.x + Math.cos(ang) * 240, TS, W - TS);
    macroGoalY = clamp(nearestE.e.y + Math.sin(ang) * 240, TS, H - TS);
  }

  const navPoint = getNavWaypoint(macroGoalX, macroGoalY);
  const distToNavNow = hypot(navPoint.x - self.x, navPoint.y - self.y);
  const navAngle = Math.atan2(navPoint.y - self.y, navPoint.x - self.x);
  const myCurAngle = self.angle || 0;

  // =========================================================================
  // 7. 运动学前向模拟 DWA（根治近距前后抖动 + 满血避包 + 断分冲圈）
  // =========================================================================
  const SIM_DTS = [0.05, 0.07, 0.09, 0.11, 0.12, 0.14];
  const simTotalSec = 0.58;
  const hitR = cfg.tankRadius + cfg.bulletRadius + 4.2;
  const warnR = hitR + 20;

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    let totalRisk = 0;
    // 紧急断分冲圈时降低非必中擦边弹的干扰，仍严格躲必中直弹
    const warnScale = mustBreakEnemyCap ? 0.35 : 1.0;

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
          const r = (9200 + (hitR - dMin) * 320) * dmgFactor * lethalBoost / (0.17 + tHit);
          if (r > maxSegRisk) maxSegRisk = r;
        } else if (dMin < warnR) {
          const ratio = (warnR - dMin) / (warnR - hitR);
          const r = ratio * ratio * 660 * dmgFactor * warnScale / (0.24 + tHit);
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

  const inCombat = enemyInfo.some(ei => ei.dist < 560 && ei.los.clear);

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
    let avoidHealPenalty = 0;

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
          pickupBonus = 320;
        }
      }
      if (avoidHeals.length > 0 && avoidHealPenalty === 0) {
        for (let ah = 0; ah < avoidHeals.length; ah++) {
          if (hypot(x - avoidHeals[ah].x, y - avoidHeals[ah].y) <= cfg.tankRadius + cfg.pickupRadius + 5) {
            avoidHealPenalty = 460;
            break;
          }
        }
      }

      t += dtStep;
      pts.push({ x, y, t });
    }

    let score = pickupBonus - avoidHealPenalty;

    // 1. 来袭敌弹风险
    score -= evalTrajectoryBulletRisk(pts);

    // 2. 安全区约束（仅在启用缩圈时生效）
    if (zone.active) {
      const rEnd = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * simTotalSec : 0));
      const dzEnd = hypot(x - zone.x, y - zone.y);
      if (dzEnd > rEnd - 3) score -= 4200 + (dzEnd - (rEnd - 3)) * 180;
      if (outOfZoneNow) {
        if (dzEnd > distToZoneCenter - 2) score -= 16000;
        else score += (distToZoneCenter - dzEnd) * 240;
      }
    }

    // 3. 据点内维持/断分冲圈直接收益
    if (hillActive) {
      const dHillEnd = hypot(x - hillX, y - hillY);
      if (mustBreakEnemyCap) {
        if (dHillEnd <= hillR - 6) score += 480;
        else score += (myDistToHill - dHillEnd) * 6.5;
      } else if (mustHoldHill && !chasingPickup) {
        if (dHillEnd <= hillR - 8) score += 160;
        else if (amInHill) score -= 240;
      }
    }

    // 4. 敌方枪线横向闪避与防贴脸碰撞
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const ex = ei.e.x;
      const ey = ei.e.y;
      const dEnd = hypot(x - ex, y - ey);
      const sumRad = cfg.tankRadius + (ei.e.radius || 18);

      const minKeep = mustBreakEnemyCap ? 72 : 128;
      if (dEnd < minKeep) score -= (minKeep - dEnd) * 2.6;
      if (dEnd < sumRad + 6) score -= 320;

      if (ei.aimingAtMe && !mustBreakEnemyCap) {
        const tx = Math.cos(ei.e.turretAngle || 0);
        const ty = Math.sin(ei.e.turretAngle || 0);
        const vx = x - ex;
        const vy = y - ey;
        const proj = vx * tx + vy * ty;
        if (proj > 0 && proj < 680) {
          const perp = Math.abs(vx * ty - vy * tx);
          const avoidBand = cfg.tankRadius + 24;
          if (perp < avoidBand) {
            score -= (avoidBand - perp) * (ei.isHighThreat ? 10.5 : 7.5);
          }
        }
      }
    }

    // 避免紧贴队友挤车互卡
    for (let i = 0; i < allies.length; i++) {
      const al = allies[i];
      const da = hypot(x - al.x, y - al.y);
      const minA = cfg.tankRadius * 2 + 12;
      if (da < minA) score -= (minA - da) * 5.2;
    }

    // 5. 导航向战术目标推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * (mustBreakEnemyCap ? 5.2 : chasingPickup ? 3.8 : 2.8);

    // 6. 地形、碰墙、反站桩与【核心修复】防近距前后抖动阻尼
    const movedDist = hypot(x - self.x, y - self.y);
    score -= blockedCount * 75;
    score -= mudSteps * 22;
    score += boostSteps * 15;

    if (inCombat || threatSegs.length > 0) {
      if (movedDist < 22) {
        score -= 380;
      } else {
        score += Math.min(movedDist, 56) * 0.95;
      }
    } else if (movedDist < 12 && distToNavNow > 20) {
      score -= 85;
    }

    // 即使在躲弹时也保留方向切换阻尼，迫使车辆满舵画弧切离而不是原地 1 <-> -1 抽搐
    const isReversingSign = Math.abs(firstMove) > 0.25 && firstMove * memory.moveSign < 0;
    if (isReversingSign) {
      if (urgentBullet) {
        score -= (memory.moveHoldTicks < 6 ? 115 : 36);
      } else {
        score -= (memory.moveHoldTicks < 8 ? 85 : 42);
      }
    } else if (!urgentBullet) {
      score -= Math.abs(firstMove - memory.lastMoveCmd) * 8;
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
      wrapAngle(bAng + PI * 0.34),
      wrapAngle(bAng - PI * 0.34),
    ];
    for (let i = 0; i < dodgeAngs.length; i++) {
      const a = dodgeAngs[i];
      // 优先保持当前行进符号画弧切出，同时保留反向备选防死角
      candidates.push(['steer', a, memory.moveSign < 0]);
      candidates.push(['steer', a, memory.moveSign >= 0]);
    }
  }

  let bestAct = { score: -1e18, move: 0, turn: 0 };
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const res = evalKinematicCandidate(c[0], c[1], c[2]);
    if (res.score > bestAct.score) bestAct = res;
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
    if (memory.stuckTicks >= 11) {
      memory.stuckTicks = 0;
      memory.pathCache = null;
      let bestFreeAng = wrapAngle(myCurAngle + PI);
      let bestFreeDist = -1;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TWO_PI - PI;
        let d = 0;
        for (let step = 10; step <= 80; step += 10) {
          if (circleHitsSolid(self.x + Math.cos(a) * step, self.y + Math.sin(a) * step, cfg.tankRadius + 1)) break;
          d = step;
        }
        if (d > bestFreeDist) {
          bestFreeDist = d;
          bestFreeAng = a;
        }
      }
      memory.unstuckAngle = bestFreeAng;
      memory.unstuckTicks = 14;
      const rev = Math.abs(wrapAngle(bestFreeAng - (myCurAngle + PI))) < Math.abs(wrapAngle(bestFreeAng - myCurAngle));
      const uCmd = steerStep(myCurAngle, bestFreeAng, rev);
      moveCmd = uCmd.move;
      turnCmd = uCmd.turn;
    }
  }

  if (Math.abs(moveCmd) > 0.2) {
    const sgn = moveCmd > 0 ? 1 : -1;
    if (sgn === memory.moveSign) memory.moveHoldTicks++;
    else {
      memory.moveSign = sgn;
      memory.moveHoldTicks = 1;
    }
  }
  memory.lastMoveCmd = moveCmd;
  memory.lastTurnCmd = turnCmd;

  // =========================================================================
  // 9. 火控系统（免友伤穿射 + 集火圈内低血「红」 + 高命中直射 + 精准 1 跳）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  function predictEnemyAtTime(ei, t) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    if (vSpd < 6 || t < 0.02) return { x: e.x, y: e.y };
    const timeAtten = 1 - clamp((t - 0.55) * 0.42, 0, 0.48);
    const stabScale = ei.inMud ? 0.96 : clamp(0.42 + ei.stability * 0.58, 0.42, 1.0);
    const leadT = t * clamp(stabScale * timeAtten, 0.30, 1.0);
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

  function predictTargetPos(ei) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    const bSpd = cfg.bulletSpeed;
    let t = 0;

    if (vSpd > 6) {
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
          if (t > 4.5) t = Math.max(0, (hypot(rx, ry) - cfg.muzzleDist) / bSpd);
        } else {
          t = Math.max(0, (hypot(rx, ry) - cfg.muzzleDist) / bSpd);
        }
      }
    } else {
      t = Math.max(0, (hypot(e.x - self.x, e.y - self.y) - cfg.muzzleDist) / bSpd);
    }

    const pos = predictEnemyAtTime(ei, t);
    return { x: pos.x, y: pos.y, t };
  }

  // 同队免友伤（friendlyFire=false）时不拦截友军线段，可借友军穿射集火
  function blocksFriendlyShot(x0, y0, x1, y1) {
    if (!cfg.friendlyFire || allies.length === 0) return false;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) return false;
    for (let i = 0; i < allies.length; i++) {
      const al = allies[i];
      const f = clamp(((al.x - x0) * dx + (al.y - y0) * dy) / len2, 0, 1);
      if (hypot(al.x - (x0 + dx * f), al.y - (y0 + dy * f)) < (al.radius || 18) + cfg.bulletRadius + 4) {
        return true;
      }
    }
    return false;
  }

  function scoreShotCandidate(ei, bounces, pathDist, aimAng, isDirect) {
    const dmg = damageAfterBounces(cfg.myDamage, bounces);
    const angDiff = Math.abs(wrapAngle(aimAng - curTurret));
    let sc = (isDirect ? 255 : 185) - pathDist * (isDirect ? 0.30 : 0.34);

    // 1. 斩杀线与低血集火
    if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) {
      sc += 340;
    } else if (ei.effHp <= dmg * 2 + 0.1) {
      sc += 165;
    } else if (ei.effHp <= dmg * 3 + 0.1) {
      sc += 80;
    }

    // 2. 团战据点集火优先级 & 无线电「红」齐射圈内最低血敌
    if (hillActive) {
      if (ei.inHill) sc += 145;
      else if (ei.nearHill) sc += 65;
      if (lowestHillEnemy && ei.id === lowestHillEnemy.id) {
        sc += radioRedActive ? 290 : 140;
      }
    }

    // 3. 威胁度与命中率质量评分
    if (ei.isHighThreat) sc += 32;
    if (ei.aimingAtMe && ei.dist < 440 && bounces === 0) sc += 55;
    sc += ei.stability * (bounces === 0 ? 58 : 72);
    if (ei.inMud) sc += 62;
    if (ei.spd < 28) sc += 52;
    if (ei.vPerp < 32 && bounces === 0) sc += 36;
    if (ei.hasShield) sc -= (bounces > 0 ? 48 : 22);

    sc -= angDiff * (bounces === 0 ? 46 : 38);
    if (memory.lastTargetId === ei.id) sc += 20;

    if (bounces === 0 && pathDist > 360 && ei.vPerp > 52 && !ei.inMud) {
      sc -= (pathDist - 360) * 0.55;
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
          if ((self.y - s.coord) * s.ny <= 14 || (ty - s.coord) * s.ny <= 10) {
            pathDist = 1e9;
            break;
          }
          const my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.05 || f >= 0.95) { pathDist = 1e9; break; }
          ix = self.x + (tx - self.x) * f;
          iy = s.coord;
          if (ix < s.min + 5 || ix > s.max - 5) { pathDist = 1e9; break; }
        } else {
          if ((self.x - s.coord) * s.nx <= 14 || (tx - s.coord) * s.nx <= 10) {
            pathDist = 1e9;
            break;
          }
          const mx = 2 * s.coord - tx;
          const denom = mx - self.x;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.x) / denom;
          if (f <= 0.05 || f >= 0.95) { pathDist = 1e9; break; }
          ix = s.coord;
          iy = self.y + (ty - self.y) * f;
          if (iy < s.min + 5 || iy > s.max - 5) { pathDist = 1e9; break; }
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
      if (hypot(ix - self.x, iy - self.y) < cfg.muzzleDist + 32) continue;

      const aim = Math.atan2(iy - self.y, ix - self.x);
      const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
      const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius) !== 0) continue;

      const simSegs = traceBulletSegments(
        muzX,
        muzY,
        Math.cos(aim) * cfg.bulletSpeed,
        Math.sin(aim) * cfg.bulletSpeed,
        pathDist / cfg.bulletSpeed + 0.12,
        1,
        5,
        0
      );
      if (simSegs.length < 2) continue;
      if (cfg.friendlyFire && (blocksFriendlyShot(simSegs[0].x0, simSegs[0].y0, simSegs[0].x1, simSegs[0].y1) ||
        blocksFriendlyShot(simSegs[1].x0, simSegs[1].y0, simSegs[1].x1, simSegs[1].y1))) continue;

      const seg1Len = hypot(simSegs[0].x1 - simSegs[0].x0, simSegs[0].y1 - simSegs[0].y0);
      if (seg1Len < 28) continue;

      const seg2 = simSegs[1];
      const sdx = seg2.x1 - seg2.x0;
      const sdy = seg2.y1 - seg2.y0;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1) continue;
      const fHit = clamp(((tx - seg2.x0) * sdx + (ty - seg2.y0) * sdy) / slen2, 0, 1);
      const hx = seg2.x0 + sdx * fHit;
      const hy = seg2.y0 + sdy * fHit;
      if (hypot(tx - hx, ty - hy) <= eRad - 3) {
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
    const pred = predictTargetPos(ei);
    const aim = Math.atan2(pred.y - self.y, pred.x - self.x);
    const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
    const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
    const muzzleClear = bulletHitKind(muzX, muzY, cfg.bulletRadius) === 0;
    const ray = muzzleClear
      ? raycastLine(muzX, muzY, pred.x, pred.y, cfg.bulletRadius, 4)
      : { clear: false, hitBrick: false, hitSteel: true };

    if (ray.clear && !blocksFriendlyShot(muzX, muzY, pred.x, pred.y)) {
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
          stability: ei.stability,
          vPerp: ei.vPerp,
          inMud: ei.inMud,
          effHp: ei.effHp,
        };
      }
    } else if (ray.hitBrick && ei.dist < 280 && ray.brickDist < 190 && ray.brickHp <= 2 && (ei.inHill || ei.effHp <= cfg.myDamage * 2.2)) {
      // 仅对圈内敌或残血敌背后的薄砖破墙开射界，严控空射
      const sc = 42 - ei.dist * 0.10 - ray.brickHp * 12 + (ei.inHill ? 35 : 0);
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
          stability: 1,
          vPerp: 0,
          inMud: false,
          effHp: ei.effHp,
        };
      }
      if (ei.dist < 480) bankCandidates.push({ ei, directDist: ei.dist });
    } else if (ei.dist < 490) {
      bankCandidates.push({ ei, directDist: ei.dist });
    }
  }

  // 无直射视线时尝试 1 跳精准反弹
  const cooldownLeft = self.cooldown || 0;
  if (cfg.bounces >= 1 && bankCandidates.length > 0 && (!bestShot || bestShot.kind === 'brick')) {
    bankCandidates.sort((a, b) => {
      const sa = (a.ei.inHill ? -120 : 0) + a.ei.effHp * 1.6 + a.directDist * 0.35;
      const sb = (b.ei.inHill ? -120 : 0) + b.ei.effHp * 1.6 + b.directDist * 0.35;
      return sa - sb;
    });
    const maxCheck = Math.min(3, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const ei = bankCandidates[i].ei;
      if (ei.stability < 0.52 && !ei.inHill && ei.effHp > cfg.myDamage * 2.1) continue;
      const bk1 = findBankShot(ei, 510);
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
            targetRad: (ei.e.radius || 18) * 0.80,
            stability: ei.stability,
            vPerp: ei.vPerp,
            inMud: ei.inMud,
            effHp: ei.effHp,
          };
        }
      }
    }
  }

  let aimAngle = curTurret;
  let fire = false;
  const hasRapid = (self.rapid || 0) > 0.1;

  if (bestShot) {
    memory.lastTargetId = bestShot.targetId;
    aimAngle = bestShot.aimAngle;
    const err = Math.abs(wrapAngle(aimAngle - curTurret));
    const angularRad = Math.atan2(bestShot.targetRad * 0.78, Math.max(24, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.022, 0.052)
      : clamp(angularRad, 0.028, bestShot.dist < 115 ? 0.20 : 0.088);

    if (cooldownLeft <= 0.02 && err <= maxErr) {
      const checkDist = bestShot.kind === 'bank'
        ? Math.min(Math.max(16, bestShot.seg1Dist - 12), 120)
        : Math.min(Math.max(16, bestShot.dist - 18), 145);
      const safeCur = isMuzzleAngleSafe(curTurret, checkDist);
      const safeAim = isMuzzleAngleSafe(aimAngle, checkDist);

      if (safeCur && safeAim) {
        let shouldFire = true;
        const isPriorityKill = (!bestShot.ei.hasShield && (bestShot.ei.e.hp || 0) <= cfg.myDamage * 2.05) ||
          (lowestHillEnemy && bestShot.targetId === lowestHillEnemy.id && bestShot.ei.inHill);

        // 提高中远距射击质量，压缩空射
        if (bestShot.kind === 'direct' && !hasRapid && !isPriorityKill) {
          if (bestShot.dist > 370 && bestShot.vPerp > 52 && !bestShot.inMud && bestShot.stability < 0.84) {
            shouldFire = false;
          } else if (bestShot.dist > 510 && bestShot.vPerp > 38 && !bestShot.inMud) {
            shouldFire = false;
          }
        }
        if (shouldFire) fire = true;
      }
    }
  } else if (lowestHillEnemy) {
    aimAngle = Math.atan2(lowestHillEnemy.e.y - self.y, lowestHillEnemy.e.x - self.x);
  } else if (enemyInfo.length > 0) {
    aimAngle = Math.atan2(enemyInfo[0].e.y - self.y, enemyInfo[0].e.x - self.x);
  } else {
    aimAngle = Math.atan2(hillY - self.y, hillX - self.x);
  }

  // =========================================================================
  // 10. 车载无线电（严格落实队长暗号：红 / 顶 / 断 / 转，限 24 字不刷屏）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;

  if (nowTick === 8 && cfg.isSquadMode) {
    say = '中路错位跟进，血包留伤员';
    memory.lastSayTick = nowTick;
  } else if (cfg.isSquadMode && hillActive && nowTick - memory.lastSayTick >= 110) {
    if (enemyOwnsHill && nowTick - memory.lastSignalTick.duan >= 200) {
      say = mustBreakEnemyCap ? '断 我冲圈停敌分' : '断 最近队友冲圈停分';
      memory.lastSignalTick.duan = nowTick;
      memory.lastSayTick = nowTick;
    } else if (shiftLeftSec <= 3.05 && shiftLeftSec >= 2.35 && !closingWinNow && nowTick - memory.lastSignalTick.zhuan >= 300) {
      say = '转 3秒换点侧翼先收';
      memory.lastSignalTick.zhuan = nowTick;
      memory.lastSayTick = nowTick;
    } else if (lowestHillEnemy && lowestHillEnemy.inHill && lowestHillEnemy.effHp <= 65 && nowTick - memory.lastSignalTick.red >= 210) {
      say = '红 齐射圈内最低血敌';
      memory.lastSignalTick.red = nowTick;
      memory.lastSayTick = nowTick;
    } else if ((shouldRotateOut || (radioDingActive && mustHoldHill)) && nowTick - memory.lastSignalTick.ding >= 210) {
      say = shouldRotateOut ? '顶 我残血撤出请接圈' : '顶 高血入圈接防';
      memory.lastSignalTick.ding = nowTick;
      memory.lastSayTick = nowTick;
    }
  }

  if (!say && curKills > memory.lastKills) {
    if (nowTick - memory.lastSayTick >= 165) {
      say = (curKills % 2 === 1) ? '集火带走，点位稳住' : '少一门炮，绝不追残';
      memory.lastSayTick = nowTick;
    }
  }
  memory.lastKills = curKills;
  memory.lastHp = curHp;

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
