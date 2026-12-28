## 复盘与思考

第 5 轮 6v6 拿到第 1 名（50.93 分，3 胜 1 负，0 阵亡，占点 112.77，伤害 326，受伤仅 98，卡墙 0.23%），上轮两个猜想一成一过头，外加暴露出三个直接影响第 6 轮四方争霸输赢的问题：

1. **已验证成功：6 帧换向阻尼彻底治好了原地抽搐。** 4 局零阵亡，全轮只吃 98 血（其中 70 血来自第 4 局与 `minimax-m4` 换血），空旷狙击场也以 86 HP、35.71% 命中稳赢，没有出现躲弹迟钝的问题。这套 DWA 阻尼继续保留。
2. **验证过头：全轮道具 0 拾取。** 上轮为了给伤员留血包、给 6 号让盾/极速，加上据点激活时 `>360px` 直接过滤，结果自己连护盾和极速也 1 个没拿到（对比 `kimi-k3-2-flash` 拿 6 个、`minimax-m4` 拿 5 个）。唯一输掉的第 4 局「四象限据点」，我在 44 HP 时没拿到维修包回血，最终被红队双人控圈翻盘。
3. **有效转化与钢墙擦边：** 全轮 88 发中 27 发（30.68%，其中折射 8 发 98 伤），但「十字要塞」命中仅 18.75% 且占点 0，且全轮炮口前 120px 钢墙阻挡 3.41%。原因是开火前只校验了当前静止位置，没校验本帧车体移动后的炮口偏移，在钢墙拐角边移动边开火容易擦墙；同时 326 伤害只换到 2 个人头，残血收割权重不够狠。

### 第 6 轮（squad4 · 3v3v3v3 四方争霸）核心改动

本轮变为 4 队 3v3v3v3 四象限对称出生，多队进圈即停分，胜队 +8 分（存活 +9）、亚军 +3 分、击杀 +3 分。结合绿队（我、`deepseek-v4-1-flash`、`kimi-k3-1-pro`）分工，本版做 5 项针对性改造：

- **重构四方态势与四态状态机（落实「观虎」→「锁圈」节奏）：** 废弃东西两队的 `spawnSide`，改为四象限识别与全队比分/圈内队伍数追踪。开局前 18 秒中圈阶段默认执行「观虎」，稳守中轴外缘掩体、绝不盲冲场心吃 3 队集火；仅当某一支敌队独自偷分超警戒线（>= 22 分）且无其他敌队干扰时才切入破占。换点前 3.2 秒提前收拢，18 秒转点后立刻切入「锁圈」主占点模式，抢占新点内侧掩体沿冲 100 分；残血 `< 38%` 且有队友接应时切「退换」撤出回血。
- **反夹击走位（Crossfire Penalty）：** 四方混战最怕被两支敌队夹在中间。选位与 DWA 评估新增敌方视线夹角惩罚——当 >= 2 名敌人的直射方位夹角超过 115° 时重罚，迫使自己始终背靠墙体或外缘，把敌人放在同一侧扇形内。
- **道具先手 + 队内让路：** 开局前 7 秒按半场就近分工——西半场护盾 `(220,360)` 优先让给 Kimi，东半场极速 `(900,360)` 优先让给 Flash；自己走中轴外缘伺机控中场维修包（受伤 `>= 20` 血立刻吃，满血时避让 34px 留伤员，但敌方残血在 140px 内要抢时果断截胡）。7 秒后补刷的护盾/极速/维修包放宽到 460px 积极抢控，扭转 0 拾取短板。
- **「合火」领跑队集火与收残：** 射击评分引入 `leaderEnemyTeam`（当前据点分最高的敌队）与 1~2 炮斩杀线强加权，观虎期不帮领跑队清弱队，优先集火领跑队前排与残血目标，配合无线电同步转火。
- **双帧炮口安全校验：** 用本帧算出的移动指令前推 1 帧炮口位置，并以 `bulletRadius + 1.5` 对前 115px 钢墙做双重校验，同时提高 1 跳反弹离墙角的安全边距，压低钢墙空射。

### 下轮验证重点

- 道具拾取是否从 0 提升至每轮 >= 3 次，且开局未误抢队友专属护盾/极速；
- 炮口 120px 钢墙阻挡率是否从 3.41% 降到 1.5% 以下，全轮命中率回到 34%+；
- 开局前 18 秒是否做到中圈 0 无谓掉血、18 秒转点后是否能抢下独占分锁定胜队或保底亚军。

## 战术笔记

- **第 6 轮模式 `squad4`（四方争霸·3v3v3v3 终局验证）**：4 局 4 图（#0 十字要塞、#1 砖墙迷宫、#2 空旷狙击场、#3 四象限据点），无缩圈（`shrinking=false`），同队免友伤，四象限顺时针轮换出生。
- **计分核心**：胜队有贡献者 **+8 分**（存活再 +1），亚军队 **+3 分**（按团队据点分 > 存活人数 > 击杀 > 有效伤害决出），击杀 +3 分，每 100 有效伤 +1 分，个人占点每 25 分 +1 分。抢胜队收益巨大，逆风必保团队据点分与存活人数争亚军。
- **绿队阵容与分工**：
  - `gemini-neon`（我，队长）：主占点 + 节奏指挥，走中轴外缘伺机控维修包/补刷道具，18 秒转点后第一时间进新圈主占。
  - `kimi-k3-1-pro`（保命主输出）：贴掩体线抢护盾（西半场前 7 秒主动让盾），与我交叉集火领跑队，残血即撤。
  - `deepseek-v4-1-flash`（侧翼收割兼补点）：外侧快道抢极速（东半场前 7 秒主动让极速），专抢首杀收残，转点后进圈补占。
- **队内无线电暗号**：
  - `观虎`：前 18 秒放中圈避混战，外缘控道具观望收利。
  - `合火`：齐射前排、领跑队核心或圈内低血目标。
  - `锁圈`：换点前 3 秒收拢，18 秒转点后强占新点独占。
  - `退换`：自身残血撤出呼队友接防，或听队友呼救高血顶上。
- **三支敌队重点提防**：
  - 红队（`gemini-helium` + `kimi-k3-2-flash` + `qwen-4-max`）：双核强攻、高命中高抢道具，最爱抢中圈和极速/护盾，必防其偷鸡独占。
  - 蓝队（`gpt-6-3-astra` + `minimax-m4` + `hy-4`）：Astra 抢点极凶，MiniMax 稳健零死换血猛，但 `hy-4` 易卡墙可作突破口。
  - 金队（`gpt-6-2-sol` + `hy-4-flash` + `glm-5-4`）：Sol 与 GLM 枪法极准、守点韧性高，切忌在窄道与金队正面对换。
- **已验证经验与本轮猜想**：
  - 6 帧换向保持阻尼 + 战斗低位移重罚已验证有效（第 5 轮 0 阵亡）。
  - 本轮待验：双帧移动炮口钢墙校验能否将 3.41% 钢墙阻挡压到 1.5% 以下；前 18 秒「观虎」避中策略在「空旷狙击场」是否会被红/蓝队趁虚单队偷满 40+ 分（已加 22 分单队偷分破占保险阀，赛后重点核查）。

## 赛后发言

上轮零阵亡拿了第一，可惜四象限没抢到血包被 MiniMax 换掉 70 血输了一局，全轮道具挂零纯属让过头了。这轮 3v3v3v3 绿队三人组齐整，红蓝金三家先打着，据点和人头咱们终局见真章！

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
    const mode = state.mode || 'squad4';
    const selfIsBoss = self.role === 'boss' || self.team === 'boss';
    const selfIsHunter = self.role === 'hunter' || self.team === 'hunters';
    const isSquad4 = mode === 'squad4';
    const isSquadMode = isSquad4 || mode === 'squad2' ||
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
      isSquad4,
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
      memory.spawnX = self.x;
      memory.spawnY = self.y;
      memory.spawnHalfX = self.x < W * 0.5 ? 'west' : 'east';
      memory.spawnHalfY = self.y < H * 0.5 ? 'north' : 'south';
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
      memory.lastSignalTick = { focus: -999, lock: -999, swap: -999, watch: -999 };
      memory.radioRx = { focus: -999, lock: -999, swap: -999, watch: -999 };
      memory.lastKills = self.kills || 0;
      memory.lastHp = self.hp || cfg.maxHp;
      memory.lastTargetId = null;
      memory.strafeSign = (scen.matchIndex && scen.matchIndex % 2 === 0) ? -1 : 1;
      memory.lastStrafeFlip = 0;
      memory.lastHillX = null;
      memory.lastHillY = null;
      memory.hillShiftCount = 0;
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

  // 据点发生换点时立即清除过期寻路缓存并记录转点次数
  if (hill.active) {
    if (memory.lastHillX !== null && (Math.abs(hill.x - memory.lastHillX) > 10 || Math.abs(hill.y - memory.lastHillY) > 10)) {
      memory.pathCache = null;
      memory.hillShiftCount++;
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

  function isMuzzleAngleSafeAt(ox, oy, ang, checkDist, extraRad) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const mx = ox + ca * cfg.muzzleDist;
    const my = oy + sa * cfg.muzzleDist;
    const bRad = cfg.bulletRadius + (extraRad || 0);
    if (bulletHitKind(mx, my, bRad) !== 0) return false;
    const d = Math.max(10, checkDist);
    const r = raycastLine(mx, my, mx + ca * d, my + sa * d, bRad, 4);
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
  // 3. 四方争霸战场态势、绿队无线电暗号（合火/锁圈/退换/观虎）与四态机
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

  // 绿队队友扫描与无线电监听
  let kimiAlly = null;
  let flashAlly = null;
  let alliesInHill = 0;
  let highHpAlliesInHill = 0;
  let lowHpAlliesInHill = 0;
  let allyNearHillReady = 0;
  let myHillDistRank = 0;

  for (let i = 0; i < allies.length; i++) {
    const al = allies[i];
    if (al.botId === 'kimi-k3-1-pro') kimiAlly = al;
    else if (al.botId === 'deepseek-v4-1-flash') flashAlly = al;

    const alMaxHp = al.maxHp || maxHp;
    const alHp = al.hp || 0;
    const alRatio = alHp / alMaxHp;

    if (hillActive) {
      const ad = hypot(al.x - hillX, al.y - hillY);
      if (ad + 12 < myDistToHill) myHillDistRank++;
      if (ad <= hillR - 1) {
        alliesInHill++;
        if (alRatio >= 0.50) highHpAlliesInHill++;
        if (alRatio < 0.44) lowHpAlliesInHill++;
      } else if (ad <= hillR + 135 && alRatio >= 0.52) {
        allyNearHillReady++;
      }
    }

    if (al.say && typeof al.say === 'string' && (al.speechTime == null || al.speechTime > 0)) {
      const s = al.say;
      if (s.indexOf('合火') >= 0) memory.radioRx.focus = nowTick;
      if (s.indexOf('锁圈') >= 0) memory.radioRx.lock = nowTick;
      if (s.indexOf('退换') >= 0) memory.radioRx.swap = nowTick;
      if (s.indexOf('观虎') >= 0) memory.radioRx.watch = nowTick;
    }
  }

  const radioFocusActive = nowTick - memory.radioRx.focus <= 150;
  const radioLockActive = nowTick - memory.radioRx.lock <= 150;
  const radioSwapActive = nowTick - memory.radioRx.swap <= 150;

  // 四方队伍比分与领跑敌队识别
  const myTeamScore = (hillActive && hill.teamScores && self.team) ? (hill.teamScores[self.team] || 0) : 0;
  const targetScore = hill.targetScore || cfg.targetScore || 100;
  const myScoreLeft = Math.max(0, targetScore - myTeamScore);

  const enemyTeamStats = {};
  let leaderEnemyTeam = null;
  let maxEnemyTeamScore = -1;
  let secondEnemyTeamScore = -1;

  if (hillActive && hill.teamScores) {
    for (const tKey in hill.teamScores) {
      if (tKey === self.team) continue;
      const sc = hill.teamScores[tKey] || 0;
      enemyTeamStats[tKey] = { score: sc, alive: 0, inHill: 0, nearHill: 0 };
      if (sc > maxEnemyTeamScore) {
        secondEnemyTeamScore = maxEnemyTeamScore;
        maxEnemyTeamScore = sc;
        leaderEnemyTeam = tKey;
      } else if (sc > secondEnemyTeamScore) {
        secondEnemyTeamScore = sc;
      }
    }
  }

  const enemyInfo = [];
  const hist = memory.enemyHist;
  let enemiesInHill = 0;
  let enemyTeamsInHillSet = {};
  let enemyTeamsInHillCount = 0;
  let enemyTeamsNearHillCount = 0;
  let enemyTeamsNearHillSet = {};
  let lowestHillEnemy = null;
  let lowestHillEffHp = 1e9;
  let bestFocusEnemy = null;
  let bestFocusScore = -1e9;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const tKey = e.team || ('solo_' + i);
    if (!enemyTeamStats[tKey]) enemyTeamStats[tKey] = { score: 0, alive: 0, inHill: 0, nearHill: 0 };
    enemyTeamStats[tKey].alive++;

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
    const los = dist < 940 ? raycastLine(self.x, self.y, e.x, e.y, cfg.bulletRadius, 5) : { clear: false };
    const aimingAtMe = los.clear && aimDiffToMe < 0.34 && (e.cooldown || 0) < 0.50 && dist < 760;
    const effHp = (e.hp || 0) + ((e.shield || 0) > 0 ? cfg.myDamage : 0);
    const distToHill = hillActive ? hypot(e.x - hillX, e.y - hillY) : 999;
    const inHill = hillActive && distToHill <= hillR + 6;
    const nearHill = hillActive && distToHill <= hillR + 65;

    if (inHill) {
      enemiesInHill++;
      enemyTeamStats[tKey].inHill++;
      if (!enemyTeamsInHillSet[tKey]) {
        enemyTeamsInHillSet[tKey] = true;
        enemyTeamsInHillCount++;
      }
    }
    if (nearHill) {
      enemyTeamStats[tKey].nearHill++;
      if (!enemyTeamsNearHillSet[tKey]) {
        enemyTeamsNearHillSet[tKey] = true;
        enemyTeamsNearHillCount++;
      }
    }

    const isCoreThreat = e.botId === 'gemini-helium' || e.botId === 'gpt-6-3-astra' ||
      e.botId === 'gpt-6-2-sol' || e.botId === 'kimi-k3-2-flash' ||
      e.botId === 'minimax-m4' || e.botId === 'glm-5-4';

    const info = {
      e,
      id,
      team: tKey,
      teamScore: enemyTeamStats[tKey].score,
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
      isCoreThreat,
      isLeaderTeam: false,
    };
    enemyInfo.push(info);
  }

  // 如果开局各队均为 0 分，以圈内或红/蓝/金存活最多的强队作为动态领跑参考
  if (maxEnemyTeamScore <= 0) {
    let bestT = null;
    let bestRank = -1;
    for (const tKey in enemyTeamStats) {
      const st = enemyTeamStats[tKey];
      const rank = st.inHill * 10 + st.alive * 3 + (tKey === 'red' ? 1.5 : tKey === 'blue' ? 1.2 : 1.0);
      if (rank > bestRank) {
        bestRank = rank;
        bestT = tKey;
      }
    }
    leaderEnemyTeam = bestT;
  }

  let aliveEnemyTeams = 0;
  for (const tKey in enemyTeamStats) {
    if (enemyTeamStats[tKey].alive > 0) aliveEnemyTeams++;
  }

  for (let i = 0; i < enemyInfo.length; i++) {
    const ei = enemyInfo[i];
    ei.isLeaderTeam = !!leaderEnemyTeam && ei.team === leaderEnemyTeam;
    if ((ei.inHill || ei.nearHill) && ei.effHp < lowestHillEffHp) {
      lowestHillEffHp = ei.effHp;
      lowestHillEnemy = ei;
    }
    const fSc = (ei.inHill ? 120 : ei.nearHill ? 55 : 0) + (ei.isLeaderTeam ? 70 : 0) - ei.effHp * 1.4 - ei.dist * 0.12;
    if (fSc > bestFocusScore) {
      bestFocusScore = fSc;
      bestFocusEnemy = ei;
    }
  }

  if (nowTick % 60 === 0) {
    for (const k in hist) {
      if (nowTick - hist[k].lastTick > 90) delete hist[k];
    }
  }

  // 据点状态与换点倒计时
  const enemyOwnsHill = hillActive && !!hill.ownerTeam && !!self.team && hill.ownerTeam !== self.team && !hill.contested;
  const allyOwnsHill = hillActive && !!hill.ownerTeam && !!self.team && hill.ownerTeam === self.team && !hill.contested;
  const ownerScore = (enemyOwnsHill && hill.teamScores) ? (hill.teamScores[hill.ownerTeam] || 0) : 0;
  const ownerScoreLeft = Math.max(0, targetScore - ownerScore);
  const shiftLeftSec = (hillActive && hill.nextShiftTick != null && hill.nextShiftTick > nowTick)
    ? (hill.nextShiftTick - nowTick) * cfg.dt
    : 99;

  // 判定是否处于开局前 18 秒初始中圈阶段
  const isCenterHill = hillActive && hypot(hillX - W * 0.5, hillY - H * 0.5) < 28;
  const isInitialCenterPhase = cfg.isSquad4 && hillActive && memory.hillShiftCount === 0 && isCenterHill && nowTick < 1075 && aliveEnemyTeams >= 2;

  // 若我方独占且在本轮换点前即可直接冲百获胜，死守不撤
  const closingWinNow = allyOwnsHill && myScoreLeft <= Math.min(38, shiftLeftSec * cfg.kothPointsPerSec + 4);

  // 判断当前是否其他敌队即将去打断占点者（开局观虎防误冲）
  let otherEnemyInterrupting = false;
  if (enemyOwnsHill) {
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      if (ei.team !== hill.ownerTeam && ei.distToHill < hillR + 85) {
        otherEnemyInterrupting = true;
        break;
      }
    }
  }

  // 紧急断分判定：
  // - 开局前 18 秒：仅当某敌队独占且分数已 >= 22 且没有其他敌队逼近去断时，才介入打断防偷鸡
  // - 18 秒转点后：只要有敌队独占且分数威胁（或我方是最近前排），坚决断分
  const mustBreakEnemyCap = hillActive && enemyOwnsHill && (
    isInitialCenterPhase
      ? (ownerScore >= 22 && !otherEnemyInterrupting && (myHillDistRank === 0 || ownerScore >= 38))
      : (ownerScoreLeft <= 55 || hill.ownerTeam === leaderEnemyTeam || myHillDistRank <= 1 || !otherEnemyInterrupting)
  );

  // 「观虎」阶段：开局前 18 秒默认放中圈避混战（除非必须防偷鸡或敌方全跑空了可白嫖）
  const watchTigerMode = isInitialCenterPhase && !mustBreakEnemyCap && !closingWinNow && shiftLeftSec > 3.3 && (enemyTeamsNearHillCount >= 1 || nowTick < 260);

  // 「转点前收拢」：换点前 3.2 秒准备冲新点
  const preShiftGather = hillActive && !closingWinNow && !mustBreakEnemyCap && (
    (shiftLeftSec <= 3.2 && shiftLeftSec > 0.15) ||
    (radioLockActive && shiftLeftSec <= 4.2 && shiftLeftSec > 0.15)
  );

  // 「退换」：我方残血且队友可接防时撤出保命（亚军与胜队存活都极值钱）
  const shouldRotateOut = hillActive && amInHill && hpRatio < 0.38 && !closingWinNow && (
    highHpAlliesInHill >= 1 ||
    (allyNearHillReady >= 1 && !mustBreakEnemyCap) ||
    (hpRatio < 0.24 && enemiesInHill >= 2 && myScoreLeft > 15)
  );

  // 「锁圈」：作为绿队主占点手，18 秒转点后或收到退换呼救时主动主占
  const mustLockHill = hillActive && !watchTigerMode && !preShiftGather && !shouldRotateOut && (
    mustBreakEnemyCap ||
    closingWinNow ||
    memory.hillShiftCount >= 1 ||
    !isInitialCenterPhase ||
    (radioSwapActive && hpRatio >= 0.48 && highHpAlliesInHill === 0)
  );

  // =========================================================================
  // 4. 来袭敌方炮弹轨迹预测（3v3v3v3 9 敌上限 20 颗按距截断）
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
    const maxSec = Math.min(life, dNow < 350 ? 1.25 : 0.95);
    if (dNow > maxSec * bSpd + 115) continue;
    candBullets.push({ b, dNow, maxSec });
  }
  if (candBullets.length > 20) {
    candBullets.sort((a, c) => a.dNow - c.dNow);
    candBullets.length = 20;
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
  // 5. 高效 A* 寻路（避泥地、借加速带、防双墙夹角）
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
        else if (nt === BOOST) tileCost = 0.70;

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
    if (directDist < 175 && hasClearCirclePath(self.x, self.y, goalX, goalY, cfg.tankRadius + 1.2)) {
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
  // 6. 道具先手估值（绿队开局让路 + 积极抢控补刷道具）与反夹击宏观站位
  // =========================================================================
  const distToZoneCenter = hypot(self.x - zone.x, self.y - zone.y);
  const outOfZoneNow = zone.active && distToZoneCenter > zone.radius - 3;

  const avoidHeals = [];
  let bestPickup = null;
  let bestPickupScore = -1e9;

  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    const dMe = hypot(p.x - self.x, p.y - self.y);

    let minEnemyDist = 9999;
    let injuredEnemyNear = false;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      const ed = hypot(p.x - ei.e.x, p.y - ei.e.y);
      if (ed < minEnemyDist) minEnemyDist = ed;
      if (ed < 145 && (ei.e.hp || 0) < 82) injuredEnemyNear = true;
    }

    let minAllyDist = 9999;
    let injuredAllyCloser = false;
    for (let j = 0; j < allies.length; j++) {
      const al = allies[j];
      const ad = hypot(p.x - al.x, p.y - al.y);
      if (ad < minAllyDist) minAllyDist = ad;
      if (((al.maxHp || maxHp) - (al.hp || 0)) >= 22 && ad < dMe + 80) {
        injuredAllyCloser = true;
      }
    }

    // 绿队开局前 7 秒道具分工让路：西半场护盾留给 Kimi，东半场极速留给 Flash
    if (cfg.isSquad4 && nowTick < 420) {
      if (p.type === 'shield' && p.x < 330 && kimiAlly && (kimiAlly.shield || 0) <= 0) {
        const dKimi = hypot(p.x - kimiAlly.x, p.y - kimiAlly.y);
        if (dKimi < dMe + 95 && minEnemyDist > dKimi - 35) continue;
      }
      if (p.type === 'rapid' && p.x > W - 330 && flashAlly && (flashAlly.rapid || 0) <= 1.5) {
        const dFlash = hypot(p.x - flashAlly.x, p.y - flashAlly.y);
        if (dFlash < dMe + 95 && minEnemyDist > dFlash - 35) continue;
      }
    }

    // 开局前 18 秒中圈维修包若混战太凶且自己高血，避免白送进场心
    const isCenterPickup = hypot(p.x - W * 0.5, p.y - H * 0.5) < 60;
    if (watchTigerMode && isCenterPickup && enemyTeamsNearHillCount >= 2 && hpRatio > 0.65 && minEnemyDist < 170) {
      if (missingHp < 18) avoidHeals.push(p);
      continue;
    }

    let base = 0;
    if (p.type === 'heal') {
      const enemyWillSteal = injuredEnemyNear && dMe < minEnemyDist + 55;
      if (missingHp < 18) {
        // 满血留伤员，但敌方残血贴脸要抢时主动截胡
        if (enemyWillSteal && (!watchTigerMode || !isCenterPickup)) {
          base = 125;
        } else {
          if (cfg.isSquadMode && minEnemyDist > 130) avoidHeals.push(p);
          continue;
        }
      } else {
        base = 120 + (missingHp / maxHp) * 310 + (hpRatio < 0.52 ? 130 : 0);
        if (injuredAllyCloser && hpRatio > 0.72 && minEnemyDist > 160) base -= 85;
        if (enemyWillSteal) base += 60;
      }
    } else if (p.type === 'shield') {
      base = (self.shield || 0) > 0 ? -100 : (235 + (watchTigerMode ? 55 : 0) + (hpRatio < 0.70 ? 50 : 0));
    } else if (p.type === 'rapid') {
      base = (self.rapid || 0) > 2.2 ? 15 : (240 + (watchTigerMode ? 45 : 0));
    }

    if (base <= 0) continue;

    // 紧要关头（紧急断分或冲百绝杀）只顺手吃极近道具
    if ((mustBreakEnemyCap || closingWinNow) && dMe > 105) continue;
    // 转点锁圈期不跑太远脱节，观虎期积极控 460px 内所有高价值道具
    const maxDistFromHill = watchTigerMode ? 520 : (hpRatio < 0.48 ? 500 : 420);
    if (hillActive && !shouldRotateOut && hypot(p.x - hillX, p.y - hillY) > maxDistFromHill) continue;

    let rivalPenalty = 0;
    if (minAllyDist + 45 < dMe && p.type !== 'heal') rivalPenalty += 85;
    if (minEnemyDist + 55 < dMe) rivalPenalty += 65;

    // 评估道具点位是否暴露在过密集的交叉火力下
    let exposedEnemies = 0;
    for (let j = 0; j < enemyInfo.length; j++) {
      const ei = enemyInfo[j];
      if (hypot(p.x - ei.e.x, p.y - ei.e.y) < 300) exposedEnemies++;
    }
    const dangerPenalty = exposedEnemies >= 3 ? exposedEnemies * 42 : 0;

    const score = base - dMe * 0.21 - rivalPenalty - dangerPenalty;
    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  // 评估候选点位暴露门数与【多向夹击惩罚】
  function countSpotExposure(px, py) {
    let exposed = 0;
    let risk = 0;
    const angles = [];
    for (let i = 0; i < enemyInfo.length; i++) {
      const ei = enemyInfo[i];
      const d = hypot(ei.e.x - px, ei.e.y - py);
      if (d < 560) {
        const r = raycastLine(px, py, ei.e.x, ei.e.y, cfg.bulletRadius, 14);
        if (r.clear) {
          exposed++;
          angles.push(Math.atan2(ei.e.y - py, ei.e.x - px));
          risk += (560 - d) * (ei.isCoreThreat ? 0.16 : 0.11);
        }
      }
    }
    if (exposed >= 3) risk += (exposed - 2) * (exposed - 2) * 58;
    // 多向夹击检测：若有两门敌炮夹角超过 115°（约 2.0 rad），重罚防前后夹击
    if (angles.length >= 2) {
      let maxSpan = 0;
      for (let i = 0; i < angles.length; i++) {
        for (let j = i + 1; j < angles.length; j++) {
          const span = Math.abs(wrapAngle(angles[i] - angles[j]));
          if (span > maxSpan) maxSpan = span;
        }
      }
      if (maxSpan > 2.0) {
        risk += (maxSpan - 1.9) * 145 + (exposed >= 3 ? 90 : 0);
      }
    }
    return { exposed, risk };
  }

  // 计算安全回撤/依托象限方向（指向己方出生象限或队友群方向）
  let safeAnchorX = memory.spawnX;
  let safeAnchorY = memory.spawnY;
  if (allies.length > 0) {
    let ax = memory.spawnX * 0.4;
    let ay = memory.spawnY * 0.4;
    const wEach = 0.6 / allies.length;
    for (let i = 0; i < allies.length; i++) {
      ax += allies[i].x * wEach;
      ay += allies[i].y * wEach;
    }
    safeAnchorX = ax;
    safeAnchorY = ay;
  }

  let macroGoalX = hillActive ? hillX : zone.x;
  let macroGoalY = hillActive ? hillY : zone.y;
  let chasingPickup = false;

  if (nowTick - memory.lastStrafeFlip > 85) {
    memory.strafeSign = -memory.strafeSign;
    memory.lastStrafeFlip = nowTick;
  }

  const pickupThreshold = watchTigerMode ? 25 : (shouldRotateOut ? 20 : (mustLockHill ? 95 : 42));

  if (zone.active && outOfZoneNow) {
    macroGoalX = zone.x;
    macroGoalY = zone.y;
  } else if (mustBreakEnemyCap) {
    // 紧急断分：从最安全且靠近自身的一侧切入据点内沿
    const angFromHill = Math.atan2(self.y - hillY, self.x - hillX);
    let bestIn = { x: hillX, y: hillY };
    let bestInSc = -1e9;
    for (let k = -2; k <= 2; k++) {
      const a = angFromHill + k * 0.42;
      const radIn = hillR - 20;
      const sx = clamp(hillX + Math.cos(a) * radIn, TS, W - TS);
      const sy = clamp(hillY + Math.sin(a) * radIn, TS, H - TS);
      if (circleHitsSolid(sx, sy, cfg.tankRadius + 1.5)) continue;
      const exp = countSpotExposure(sx, sy);
      let sc = -exp.risk * 0.55 - hypot(sx - self.x, sy - self.y) * 0.35;
      if (tileAt(Math.floor(sx / TS), Math.floor(sy / TS)) === MUD) sc -= 45;
      for (let j = 0; j < avoidHeals.length; j++) {
        if (hypot(sx - avoidHeals[j].x, sy - avoidHeals[j].y) < 35) sc -= 90;
      }
      if (sc > bestInSc) {
        bestInSc = sc;
        bestIn = { x: sx, y: sy };
      }
    }
    macroGoalX = bestIn.x;
    macroGoalY = bestIn.y;
  } else if (bestPickup && bestPickupScore > pickupThreshold) {
    macroGoalX = bestPickup.x;
    macroGoalY = bestPickup.y;
    chasingPickup = true;
  } else if (watchTigerMode) {
    // 【观虎】开局前 18 秒：走中轴外缘掩体位（距场心 165~250px，偏己方象限一侧），绝不深入中圈
    const angAnchor = Math.atan2(safeAnchorY - hillY, safeAnchorX - hillX);
    const candOuter = [];
    const rings = [175, 235];
    for (let ri = 0; ri < rings.length; ri++) {
      const rRing = rings[ri];
      for (let k = -3; k <= 3; k++) {
        const a = angAnchor + k * 0.36;
        candOuter.push({
          x: clamp(hillX + Math.cos(a) * rRing, TS * 1.5, W - TS * 1.5),
          y: clamp(hillY + Math.sin(a) * rRing, TS * 1.5, H - TS * 1.5),
        });
      }
    }

    let bestOut = { x: clamp(hillX + Math.cos(angAnchor) * 205, TS * 1.5, W - TS * 1.5), y: clamp(hillY + Math.sin(angAnchor) * 205, TS * 1.5, H - TS * 1.5) };
    let bestOutSc = -1e9;
    const focusT = bestFocusEnemy || lowestHillEnemy;

    for (let i = 0; i < candOuter.length; i++) {
      const sp = candOuter[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dH = hypot(sp.x - hillX, sp.y - hillY);
      if (dH < hillR + 42) continue; // 坚决留在中圈外缘
      const exp = countSpotExposure(sp.x, sp.y);
      let sc = -exp.risk - hypot(sp.x - self.x, sp.y - self.y) * 0.14;

      // 稍微偏向中轴线附近方便 18 秒转点与伺机拿中场维修包
      sc -= Math.abs(sp.y - H * 0.5) * 0.08;

      // 保持与队友错位且呼应
      for (let j = 0; j < allies.length; j++) {
        const al = allies[j];
        const da = hypot(sp.x - al.x, sp.y - al.y);
        if (da < 64) sc -= (64 - da) * 2.2;
        else if (da >= 80 && da <= 210) sc += 24;
      }

      // 偏好对领跑队或圈边有单一安全射界的掩体角
      if (focusT) {
        const losF = raycastLine(sp.x, sp.y, focusT.e.x, focusT.e.y, cfg.bulletRadius, 12);
        if (losF.clear && exp.exposed <= 2) sc += 52;
        else if (!losF.clear && exp.exposed === 0) sc += 18;
      }

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 80;
      else if (t === BOOST) sc += 26;

      if (sc > bestOutSc) {
        bestOutSc = sc;
        bestOut = sp;
      }
    }
    macroGoalX = bestOut.x;
    macroGoalY = bestOut.y;
  } else if (preShiftGather) {
    // 换点前 3.2 秒：向靠近己方半场的中枢安全位收拢，准备第一时间抢新点
    const sxDir = memory.spawnHalfX === 'west' ? -1 : 1;
    const syDir = memory.spawnHalfY === 'north' ? -1 : 1;
    const candHubs = [
      { x: W * 0.5 + sxDir * 95, y: H * 0.5 + syDir * 60 },
      { x: W * 0.5 + sxDir * 120, y: H * 0.5 },
      { x: W * 0.5, y: H * 0.5 + syDir * 105 },
      { x: (hillX + W * 0.5) * 0.5, y: (hillY + H * 0.5) * 0.5 },
    ];
    let bestH = { x: W * 0.5 + sxDir * 85, y: H * 0.5 };
    let bestHSc = -1e9;
    for (let i = 0; i < candHubs.length; i++) {
      const sp = candHubs[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const exp = countSpotExposure(sp.x, sp.y);
      let sc = -exp.risk - hypot(sp.x - self.x, sp.y - self.y) * 0.14;
      if (tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS)) === MUD) sc -= 65;
      for (let j = 0; j < avoidHeals.length; j++) {
        if (hypot(sp.x - avoidHeals[j].x, sp.y - avoidHeals[j].y) < 36) sc -= 110;
      }
      if (sc > bestHSc) {
        bestHSc = sc;
        bestH = sp;
      }
    }
    macroGoalX = bestH.x;
    macroGoalY = bestH.y;
  } else if (hillActive) {
    // 【锁圈】主占点 / 【退换】残血撤沿架枪
    const wantInside = mustLockHill && !shouldRotateOut;
    const candSpots = [];
    // 计算圈内敌群质心，优先站在背离敌群、靠近己方掩体的一侧圈沿
    let threatX = W - safeAnchorX;
    let threatY = H - safeAnchorY;
    let tCnt = 0;
    let txSum = 0;
    let tySum = 0;
    for (let i = 0; i < enemyInfo.length; i++) {
      if (enemyInfo[i].distToHill < 380) {
        txSum += enemyInfo[i].e.x;
        tySum += enemyInfo[i].e.y;
        tCnt++;
      }
    }
    if (tCnt > 0) {
      threatX = txSum / tCnt;
      threatY = tySum / tCnt;
    }
    const safeSideAng = wrapAngle(Math.atan2(threatY - hillY, threatX - hillX) + PI);

    if (wantInside) {
      const radii = [hillR - 20, hillR * 0.48];
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = radii[ri];
        for (let k = 0; k < 6; k++) {
          const a = safeSideAng + (k - 2.5) * 0.56 + (ri === 1 ? 0.25 * memory.strafeSign : 0);
          candSpots.push({
            x: clamp(hillX + Math.cos(a) * rad, TS, W - TS),
            y: clamp(hillY + Math.sin(a) * rad, TS, H - TS),
          });
        }
      }
    } else {
      const ringR = shouldRotateOut ? hillR + 82 : hillR + 40;
      for (let k = 0; k < 8; k++) {
        const a = safeSideAng + (k - 3.5) * 0.55;
        candSpots.push({
          x: clamp(hillX + Math.cos(a) * ringR, TS, W - TS),
          y: clamp(hillY + Math.sin(a) * ringR, TS, H - TS),
        });
      }
    }

    let bestSpot = { x: hillX, y: hillY };
    let bestSpotScore = -1e9;
    const focusEnemy = lowestHillEnemy || bestFocusEnemy;

    for (let i = 0; i < candSpots.length; i++) {
      const sp = candSpots[i];
      if (circleHitsSolid(sp.x, sp.y, cfg.tankRadius + 1.5)) continue;
      const dHill = hypot(sp.x - hillX, sp.y - hillY);
      const exp = countSpotExposure(sp.x, sp.y);
      let sc = -exp.risk - hypot(sp.x - self.x, sp.y - self.y) * 0.12;

      if (wantInside) {
        sc += dHill <= hillR - 8 ? 175 : -150;
      } else if (shouldRotateOut) {
        sc += dHill > hillR + 30 ? 90 : -55;
      }

      // 与队友保持错位防吃双穿
      for (let j = 0; j < allies.length; j++) {
        const al = allies[j];
        const da = hypot(sp.x - al.x, sp.y - al.y);
        if (da < 58) sc -= (58 - da) * 2.2;
        else if (da >= 72 && da <= 165) sc += 26;
      }

      if (focusEnemy) {
        const losF = raycastLine(sp.x, sp.y, focusEnemy.e.x, focusEnemy.e.y, cfg.bulletRadius, 12);
        if (shouldRotateOut) sc += losF.clear ? -20 : 42;
        else sc += losF.clear ? 48 : -16;
      }

      for (let j = 0; j < avoidHeals.length; j++) {
        if (hypot(sp.x - avoidHeals[j].x, sp.y - avoidHeals[j].y) < 36) sc -= 150;
      }

      const t = tileAt(Math.floor(sp.x / TS), Math.floor(sp.y / TS));
      if (t === MUD) sc -= 80;
      else if (t === BOOST) sc += 26;

      if (sc > bestSpotScore) {
        bestSpotScore = sc;
        bestSpot = sp;
      }
    }
    macroGoalX = bestSpot.x;
    macroGoalY = bestSpot.y;
  } else if (enemyInfo.length > 0) {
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
  // 7. 运动学前向模拟 DWA（保留 6 帧换向阻尼 + 反夹击 + 精确抢包）
  // =========================================================================
  const SIM_DTS = [0.05, 0.07, 0.09, 0.11, 0.12, 0.14];
  const simTotalSec = 0.58;
  const hitR = cfg.tankRadius + cfg.bulletRadius + 4.3;
  const warnR = hitR + 20;

  function evalTrajectoryBulletRisk(pts) {
    if (threatSegs.length === 0) return 0;
    let totalRisk = 0;
    const warnScale = mustBreakEnemyCap ? 0.38 : 1.0;

    for (let s = 0; s < threatSegs.length; s++) {
      const b = threatSegs[s];
      let maxSegRisk = 0;
      const dmgFactor = b.dmg / 14;
      const lethalBoost = (b.dmg >= curHp && (self.shield || 0) <= 0) ? 1.60 : 1.0;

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
          const r = (9400 + (hitR - dMin) * 320) * dmgFactor * lethalBoost / (0.17 + tHit);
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
          pickupBonus = 380;
        }
      }
      if (avoidHeals.length > 0 && avoidHealPenalty === 0) {
        for (let ah = 0; ah < avoidHeals.length; ah++) {
          if (hypot(x - avoidHeals[ah].x, y - avoidHeals[ah].y) <= cfg.tankRadius + cfg.pickupRadius + 4) {
            avoidHealPenalty = 420;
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

    // 2. 安全区约束（若启用缩圈）
    if (zone.active) {
      const rEnd = Math.max(cfg.zoneMinRadius, zone.radius - (cfg.shrinking ? cfg.zoneShrinkRate * simTotalSec : 0));
      const dzEnd = hypot(x - zone.x, y - zone.y);
      if (dzEnd > rEnd - 3) score -= 4200 + (dzEnd - (rEnd - 3)) * 180;
      if (outOfZoneNow) {
        if (dzEnd > distToZoneCenter - 2) score -= 16000;
        else score += (distToZoneCenter - dzEnd) * 240;
      }
    }

    // 3. 据点维持 / 观虎避中 / 紧急断分
    if (hillActive) {
      const dHillEnd = hypot(x - hillX, y - hillY);
      if (mustBreakEnemyCap) {
        if (dHillEnd <= hillR - 6) score += 500;
        else score += (myDistToHill - dHillEnd) * 6.5;
      } else if (watchTigerMode) {
        // 观虎期禁止误踩进中圈吃集火
        if (dHillEnd < hillR + 12) score -= 340;
      } else if (mustLockHill && !chasingPickup) {
        if (dHillEnd <= hillR - 8) score += 175;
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

      const minKeep = mustBreakEnemyCap ? 74 : (watchTigerMode ? 165 : 132);
      if (dEnd < minKeep) score -= (minKeep - dEnd) * 2.7;
      if (dEnd < sumRad + 6) score -= 330;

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
            score -= (avoidBand - perp) * (ei.isCoreThreat ? 10.5 : 7.5);
          }
        }
      }
    }

    // 避免紧贴队友互卡
    for (let i = 0; i < allies.length; i++) {
      const al = allies[i];
      const da = hypot(x - al.x, y - al.y);
      const minA = cfg.tankRadius * 2 + 12;
      if (da < minA) score -= (minA - da) * 5.2;
    }

    // 5. 导航向战术目标推进
    const dNavEnd = hypot(navPoint.x - x, navPoint.y - y);
    const navGain = distToNavNow - dNavEnd;
    score += navGain * (mustBreakEnemyCap ? 5.2 : chasingPickup ? 4.2 : 2.9);

    // 6. 地形、碰墙、反站桩与 6 帧换向保持阻尼
    const movedDist = hypot(x - self.x, y - self.y);
    score -= blockedCount * 78;
    score -= mudSteps * 22;
    score += boostSteps * 16;

    if (inCombat || threatSegs.length > 0) {
      if (movedDist < 22) {
        score -= 380;
      } else {
        score += Math.min(movedDist, 56) * 0.95;
      }
    } else if (movedDist < 12 && distToNavNow > 20) {
      score -= 85;
    }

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
    if (memory.stuckTicks >= 10) {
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

  // 计算本帧移动后的预估车体中心，用于根除贴钢墙开火自撞
  const nextAngEst = wrapAngle(myCurAngle + turnCmd * cfg.chassisTurnRate * cfg.dt);
  const myTileScale = tileSpeedScaleAt(self.x, self.y);
  const myStepSpd = cfg.tankSpeed * myTileScale * moveCmd;
  const nextSelfPos = stepTankSlide(
    self.x,
    self.y,
    Math.cos(nextAngEst) * myStepSpd,
    Math.sin(nextAngEst) * myStepSpd,
    cfg.dt,
    cfg.tankRadius
  );

  // =========================================================================
  // 9. 火控系统（领跑队集火 + 「合火」残血斩杀 + 双帧炮口钢墙校验）
  // =========================================================================
  const curTurret = self.turretAngle || 0;

  function predictEnemyAtTime(ei, t) {
    const e = ei.e;
    const vx = ei.vx;
    const vy = ei.vy;
    const vSpd = hypot(vx, vy);
    if (vSpd < 6 || t < 0.02) return { x: e.x, y: e.y };
    const timeAtten = 1 - clamp((t - 0.52) * 0.44, 0, 0.48);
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
    let sc = (isDirect ? 255 : 180) - pathDist * (isDirect ? 0.30 : 0.35);

    // 1. 强收割斩杀线（3v3v3v3 击杀 +3 分且直接削减该队 1/3 火力）
    if (!ei.hasShield && (ei.e.hp || 0) <= dmg + 0.1) {
      sc += 410;
    } else if (ei.effHp <= dmg * 2 + 0.1) {
      sc += 215;
    } else if (ei.effHp <= dmg * 3 + 0.1) {
      sc += 95;
    }

    // 2. 四方争霸领跑队压制 & 圈内集火 & 无线电「合火」
    if (ei.isLeaderTeam) {
      sc += (maxEnemyTeamScore >= 25 ? 115 : 48);
    }
    if (enemyOwnsHill && ei.team === hill.ownerTeam && ei.inHill) {
      sc += 165;
    }
    if (hillActive) {
      if (ei.inHill) sc += 125;
      else if (ei.nearHill) sc += 55;
      if (lowestHillEnemy && ei.id === lowestHillEnemy.id) {
        sc += radioFocusActive ? 260 : 125;
      }
    }

    // 观虎期不帮领跑队清弱队满血车，优先打领跑队或残血收割
    if (watchTigerMode && !ei.isLeaderTeam && ei.effHp > 65 && enemyTeamsInHillCount >= 2) {
      sc -= 70;
    }

    // 3. 威胁度与命中率质量评分
    if (ei.isCoreThreat) sc += 32;
    if (ei.aimingAtMe && ei.dist < 440 && bounces === 0) sc += 60;
    sc += ei.stability * (bounces === 0 ? 58 : 74);
    if (ei.inMud) sc += 65;
    if (ei.spd < 28) sc += 52;
    if (ei.vPerp < 32 && bounces === 0) sc += 38;
    if (ei.hasShield) sc -= (bounces > 0 ? 50 : 20);

    sc -= angDiff * (bounces === 0 ? 45 : 38);
    if (memory.lastTargetId === ei.id) sc += 22;

    if (bounces === 0 && pathDist > 340 && ei.vPerp > 48 && !ei.inMud) {
      sc -= (pathDist - 340) * 0.58;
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
          if ((self.y - s.coord) * s.ny <= 16 || (ty - s.coord) * s.ny <= 12) {
            pathDist = 1e9;
            break;
          }
          const my = 2 * s.coord - ty;
          const denom = my - self.y;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.y) / denom;
          if (f <= 0.06 || f >= 0.94) { pathDist = 1e9; break; }
          ix = self.x + (tx - self.x) * f;
          iy = s.coord;
          // 留足 10px 墙角安全边距，降低擦角失误
          if (ix < s.min + 10 || ix > s.max - 10) { pathDist = 1e9; break; }
        } else {
          if ((self.x - s.coord) * s.nx <= 16 || (tx - s.coord) * s.nx <= 12) {
            pathDist = 1e9;
            break;
          }
          const mx = 2 * s.coord - tx;
          const denom = mx - self.x;
          if (Math.abs(denom) < 1e-3) { pathDist = 1e9; break; }
          const f = (s.coord - self.x) / denom;
          if (f <= 0.06 || f >= 0.94) { pathDist = 1e9; break; }
          ix = s.coord;
          iy = self.y + (ty - self.y) * f;
          if (iy < s.min + 10 || iy > s.max - 10) { pathDist = 1e9; break; }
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
      if (hypot(ix - self.x, iy - self.y) < cfg.muzzleDist + 42) continue;

      const aim = Math.atan2(iy - self.y, ix - self.x);
      const muzX = self.x + Math.cos(aim) * cfg.muzzleDist;
      const muzY = self.y + Math.sin(aim) * cfg.muzzleDist;
      if (bulletHitKind(muzX, muzY, cfg.bulletRadius + 1) !== 0) continue;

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
      if (seg1Len < 42) continue;

      const seg2 = simSegs[1];
      const sdx = seg2.x1 - seg2.x0;
      const sdy = seg2.y1 - seg2.y0;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1) continue;
      const fHit = clamp(((tx - seg2.x0) * sdx + (ty - seg2.y0) * sdy) / slen2, 0, 1);
      const hx = seg2.x0 + sdx * fHit;
      const hy = seg2.y0 + sdy * fHit;
      if (hypot(tx - hx, ty - hy) <= eRad - 3.5) {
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
    const muzzleClear = bulletHitKind(muzX, muzY, cfg.bulletRadius + 1) === 0;
    const ray = muzzleClear
      ? raycastLine(muzX, muzY, pred.x, pred.y, cfg.bulletRadius + 0.6, 4)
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
    } else if (ray.hitBrick && ei.dist < 245 && ray.brickDist < 175 && ray.brickHp <= 2 && (ei.inHill || ei.effHp <= cfg.myDamage * 2.1)) {
      const sc = 40 - ei.dist * 0.10 - ray.brickHp * 12 + (ei.inHill ? 35 : 0);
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
      if (ei.dist < 470) bankCandidates.push({ ei, directDist: ei.dist });
    } else if (ei.dist < 480) {
      bankCandidates.push({ ei, directDist: ei.dist });
    }
  }

  // 无直射视线时尝试 1 跳精准反弹
  const cooldownLeft = self.cooldown || 0;
  if (cfg.bounces >= 1 && bankCandidates.length > 0 && (!bestShot || bestShot.kind === 'brick')) {
    bankCandidates.sort((a, b) => {
      const sa = (a.ei.inHill ? -110 : 0) + (a.ei.isLeaderTeam ? -55 : 0) + a.ei.effHp * 1.5 + a.directDist * 0.35;
      const sb = (b.ei.inHill ? -110 : 0) + (b.ei.isLeaderTeam ? -55 : 0) + b.ei.effHp * 1.5 + b.directDist * 0.35;
      return sa - sb;
    });
    const maxCheck = Math.min(3, bankCandidates.length);
    for (let i = 0; i < maxCheck; i++) {
      const ei = bankCandidates[i].ei;
      if (ei.stability < 0.56 && !ei.inHill && ei.effHp > cfg.myDamage * 2.1) continue;
      const bk1 = findBankShot(ei, 495);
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
            targetRad: (ei.e.radius || 18) * 0.78,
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
    const angularRad = Math.atan2(bestShot.targetRad * 0.76, Math.max(24, bestShot.dist));
    const maxErr = bestShot.kind === 'bank'
      ? clamp(angularRad, 0.020, 0.048)
      : clamp(angularRad, 0.026, bestShot.dist < 115 ? 0.19 : 0.082);

    if (cooldownLeft <= 0.02 && err <= maxErr) {
      const isBank = bestShot.kind === 'bank';
      const checkDist = isBank
        ? Math.min(Math.max(16, bestShot.seg1Dist - 14), 115)
        : Math.min(Math.max(16, bestShot.dist - 18), 140);
      const extraMargin = isBank ? 0.5 : 1.5;

      // 双帧炮口安全校验：当前帧 + 本帧微移后位置都必须无钢墙阻挡
      const safeNow = isMuzzleAngleSafeAt(self.x, self.y, curTurret, checkDist, extraMargin) &&
        isMuzzleAngleSafeAt(self.x, self.y, aimAngle, checkDist, extraMargin);
      const safeNext = isMuzzleAngleSafeAt(nextSelfPos.x, nextSelfPos.y, aimAngle, Math.min(checkDist, 115), extraMargin);

      if (safeNow && safeNext) {
        let shouldFire = true;
        const isPriorityKill = (!bestShot.ei.hasShield && (bestShot.ei.e.hp || 0) <= cfg.myDamage * 2.05) ||
          (lowestHillEnemy && bestShot.targetId === lowestHillEnemy.id && bestShot.ei.inHill);

        // 严控中远距高横向移速空射，拉高全轮命中率
        if (bestShot.kind === 'direct' && !hasRapid && !isPriorityKill) {
          if (bestShot.dist > 345 && bestShot.vPerp > 48 && !bestShot.inMud && bestShot.stability < 0.85) {
            shouldFire = false;
          } else if (bestShot.dist > 485 && bestShot.vPerp > 35 && !bestShot.inMud) {
            shouldFire = false;
          }
        }
        if (shouldFire) fire = true;
      }
    }
  } else if (bestFocusEnemy) {
    aimAngle = Math.atan2(bestFocusEnemy.e.y - self.y, bestFocusEnemy.e.x - self.x);
  } else if (enemyInfo.length > 0) {
    aimAngle = Math.atan2(enemyInfo[0].e.y - self.y, enemyInfo[0].e.x - self.x);
  } else {
    aimAngle = Math.atan2(hillY - self.y, hillX - self.x);
  }

  // =========================================================================
  // 10. 绿队车载无线电（严格落实：观虎 / 合火 / 锁圈 / 退换，限 24 字）
  // =========================================================================
  let say;
  const curKills = self.kills || 0;

  if (nowTick === 6 && cfg.isSquadMode) {
    say = '观虎 先控道具避中混战';
    memory.lastSayTick = nowTick;
    memory.lastSignalTick.watch = nowTick;
  } else if (cfg.isSquadMode && hillActive && nowTick - memory.lastSayTick >= 115) {
    if (preShiftGather && shiftLeftSec <= 3.1 && shiftLeftSec >= 2.1 && nowTick - memory.lastSignalTick.lock >= 260) {
      say = '锁圈 3秒转点全员抢新圈';
      memory.lastSignalTick.lock = nowTick;
      memory.lastSayTick = nowTick;
    } else if (mustLockHill && memory.hillShiftCount >= 1 && nowTick - memory.lastSignalTick.lock >= 320) {
      say = mustBreakEnemyCap ? '锁圈 断敌独占速补点' : '锁圈 我主占圈速控边';
      memory.lastSignalTick.lock = nowTick;
      memory.lastSayTick = nowTick;
    } else if (shouldRotateOut && nowTick - memory.lastSignalTick.swap >= 210) {
      say = '退换 我残血撤出请接圈';
      memory.lastSignalTick.swap = nowTick;
      memory.lastSayTick = nowTick;
    } else if (radioSwapActive && mustLockHill && hpRatio >= 0.50 && nowTick - memory.lastSignalTick.swap >= 210) {
      say = '退换 我满血顶圈你先撤';
      memory.lastSignalTick.swap = nowTick;
      memory.lastSayTick = nowTick;
    } else if (bestFocusEnemy && bestFocusEnemy.effHp <= 60 && (bestFocusEnemy.inHill || bestFocusEnemy.isLeaderTeam) && nowTick - memory.lastSignalTick.focus >= 220) {
      say = '合火 集火领跑前排残血';
      memory.lastSignalTick.focus = nowTick;
      memory.lastSayTick = nowTick;
    } else if (watchTigerMode && enemyTeamsInHillCount >= 2 && nowTick - memory.lastSignalTick.watch >= 360) {
      say = '观虎 敌队互殴稳外收利';
      memory.lastSignalTick.watch = nowTick;
      memory.lastSayTick = nowTick;
    }
  }

  if (!say && curKills > memory.lastKills && nowTick - memory.lastSayTick >= 165) {
    say = (curKills % 2 === 1) ? '合火 收掉一个别追深' : '减员一个，稳控据点';
    memory.lastSayTick = nowTick;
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
