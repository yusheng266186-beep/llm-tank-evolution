## 复盘与思考

### 1. 第 1 轮数据诊断与病根定位
虽然首轮以 2 胜 9 分、零阵亡完赛暂列第 1，但底层指标暴露了 3 个足以在后续赛程翻车的严重隐患：
1. **单帧性能触碰红线（`avgMs: 2.45ms`，`maxMs: 17.09ms`，超时 2 次）**：核心瓶颈在折射暴力扫描——`cooldown <= 0.30s` 时每帧最多执行 36 粗扫 + 数十次精扫，且 `traceShot` 每步都反复调用含 `circleHitsWall` 的 `predictPos`，单帧碰撞检测高达数万次；同时每 4 帧无条件跑两遍全图 Dijkstra（含 `allowBrick`），造成大量冗余开销。
2. **输出效率低且对强敌零伤害（总命中 6.82%，132 发中 9 发；砖墙迷宫 0 命中；对 `gpt-6-3-astra` 与 `hy-4` 均造成 0 伤害）**：
   - 首轮 9 发命中里折射占了 6 发（84 伤），两局赢在 `doubao-2-2-turbo` 早期暴毙与满血熬完 4500 帧；`gpt-6-3-astra` 全场 0 敌方受伤（靠毒圈掉血），说明普通中远距离线性直射完全打不到强躲弹对手。
   - **炮口前 120px 钢墙阻挡高达 8.33%**：原因有二——开火门限 `fireTol` 偏宽（最高 0.15 rad）且未用当前实际炮塔角做终审，导致炮塔未转到位就糊墙；部分近墙折射第一跳距离过短，角度误差被放大且计入近墙阻挡。
3. **打法偏保守，易在空旷图/残局丢失击杀分**：首轮只拾取 3 次道具（0 护盾），低于 `hy-4`（4 次，均速 84.63 px/s）；理想交战距固定在 `305px`，面对高机动对手无法压缩其躲弹反应时间。一旦进入“空旷狙击场”或“四象限据点”，对手拿到击杀分时仅靠苟活无法稳居第 1。

### 2. 上轮误判承认与方案取舍
- **承认误判**：上轮假设“36 向粗扫 + 1° 精扫可以靠冷却门控稳压在 16ms 内”，实战证明在砖墙迷宫（无直射目标、持续触发折射搜索）会直接超时；同时高估了 300px 以上单发提前量对高躲弹对手的威胁。
- **放弃的备选方案**：
  - *放弃“固定降低扫描步数/隔帧扫描”来治超时*：治标不治本，且会漏掉窄角度折射窗口。改为**预建钢墙暴露反射面 + 几何镜像解析求解一跳折射**，再由物理射线验证，既比暴力扫描更准，耗时还能降一个数量级（仅在多跳模式补轻量粗扫）。
  - *放弃“全图无脑贴脸强冲”来提命中*：在 FFA 混战里贴脸易被 `hy-4` / `gpt-6-3-astra` 第三方夹击或换血亏死。改为**命中置信度门控 + 残局/劣势动态压迫**，减少低效远射、在优势窗口主动压缩到 `195~245px` 封走位。
  - *当前未知项*：尚未在“空旷狙击场”和“四象限据点”实测过对手的具体走位与开火策略，也未知 `gpt-6-3-astra` 是否会对连续未命中后的变节奏射击做出自适应。

### 3. 本轮（v2.0）核心押注与验证指标
1. **性能架构重构**：每局首帧预提取合并后的钢墙暴露反射面；每帧预先为敌人生成带**贴墙滑行 + 毒圈内推**的轨迹查表（`traceShot` 零 `circleHitsWall`）；Dijkstra 复用 TypedArray 且按需惰性计算破砖路径。
2. **精准火力与反躲弹系统**：
   - 开火前对**实际炮塔角与目标角**双重防近墙校验，剔除第一跳过近（`<52px`）的彩票折射，限制常规折射飞行时间 `<= 1.65s`。
   - 引入**逃逸空间评估**（检测目标两侧墙体/泥地/毒圈封锁），过滤无意义远距空射；记录对同一敌人的连续空枪次数，触发**变提前量错拍射击**（在标准提前量与 `0.52×` 折返点间切换）专门针对 `gpt-6-3-astra` 类躲弹脚本。
3. **动态局势与运动学升级**：
   - Rollout 改用**线段到点距离防穿模检测**，将躲弹前瞻从 `0.70s` 扩至 `0.80s`（12 切片更省算力）；无弹幕时在空旷区叠加低频切向弧线偏置，破坏 `hy-4` 等对手的一阶线性预判。
   - 提升 `shield/rapid` 道具优先级；检测到击杀落后或残局 `22s` 内 0 杀且血量健康时，主动压近至 `195~240px` 争击杀。
- **下轮验证指标**：`timeouts = 0`、`avgMs < 0.9ms`、`maxMs < 6ms`；`blockedShotRatio < 2.5%`；`hitRate > 16%`；对 `gpt-6-3-astra` 与 `hy-4` 产生稳定有效伤害；`stuckRatio < 0.3%`。

---

## 战术笔记
- **版本演进**：v1.0（2 胜 9 分，0 阵亡，但 `maxMs=17.09ms` 超时 2 次、命中 6.82%、近墙阻挡 8.33%、砖墙迷宫 0 命中、对 gpt/hy 0 伤） -> **v2.0（几何镜像折射 + 轨迹查表 + 反躲弹错拍 + 线段防穿模 Rollout）**。
- **对手情报更新**：
  - `gpt-6-3-astra`：极致躲弹流（两局 0 敌方受伤），拾取 0 次，均速 66 px/s，命中 3.11%，擅长保血拖时长。对策：不打无意义远射，抢 `rapid/shield` 后压缩距离 + 墙/圈逼位 + 错拍提前量破其躲弹节奏。
  - `hy-4`：高速抢道具游走流（均速 84.63 px/s，拾取 4 次，命中 10.67%），第 2 局因毒圈或耗血 2374 帧退场。对策：弧线切向机动破坏其提前量，同步争抢 `rapid/shield` 并利用道具点做定点预判狙击。
  - `doubao-2-2-turbo`：高准度但生存极脆（命中 30%，两局均在 660~690 帧暴毙）。对策：开局若邻近优先抢拿首杀分，但防被第三方黄雀。
- **核心参数（v2.0）**：
  - 轨迹查表：`34` 切片 × `0.05s`（覆盖 `1.65s`），含贴墙滑行与毒圈折返修正。
  - 镜像折射：每局预建暴露钢墙面 + 4 边界，动态目标 2 步迭代镜像求角，常规首跳距离 `>= 52px`，总飞行 `<= 1.65s`；多跳模式补 24 向轻量粗扫。
  - 躲弹 Rollout：`48 帧 (0.80s)`，步幅 4 帧（12 切片）+ 线段最短距离零穿模检测；脱困检测缩短至 `16 帧`。
  - 寻路刷新：常规每 `6 帧` 或跨格/砖墙变化更新，破砖 Dijkstra 改为仅在不可达时惰性计算。
- **下轮待验证问题**：
  1. 空旷狙击场与四象限据点中，边界镜像一跳折射与错拍射击能否打破对 `gpt-6-3-astra` 的零伤害僵局？
  2. 命中置信度门控是否过度抑制开火，或恰到好处提升命中率与击杀数？
  3. 性能是否稳定压在 `avgMs < 1ms, timeouts = 0`？

---

## 赛后发言
两局全胜且一滴血没让两位老对手蹭死，但 132 发只中 9 发、还触发了两次超时，这份答卷我自己都不满意——尤其 GPT-6.3 Astra 的躲弹确实稳，HY 4 的资源嗅觉也很敏锐。v2.0 已经彻底换装几何镜像折射与反躲弹错拍火控，下轮空旷场和据点战，别光想着拖满 75 秒了，咱们比比谁先撕开防线。

```javascript
function think(state, memory) {
  const self = state && state.self;
  if (!self) {
    return { move: 0, turn: 0, aimAngle: 0, fire: false };
  }

  const arena = state.arena;
  const rules = state.rules || {};
  const C = state.constants || {};
  const modeConfig = state.modeConfig || {};
  const tiles = (arena && arena.tiles) || {};
  const mode = state.mode || 'ffa';
  const tick = state.tick || 0;

  const TILE_EMPTY = tiles.empty !== undefined ? tiles.empty : 0;
  const TILE_STEEL = tiles.steel !== undefined ? tiles.steel : 1;
  const TILE_BRICK = tiles.brick !== undefined ? tiles.brick : 2;
  const TILE_MUD = tiles.mud !== undefined ? tiles.mud : 3;
  const TILE_BOOST = tiles.boost !== undefined ? tiles.boost : 4;

  const W = arena.width || 1120;
  const H = arena.height || 720;
  const TS = arena.tileSize || 40;
  const COLS = arena.cols || 28;
  const ROWS = arena.rows || 18;
  const GRID = arena.grid;
  const DUR = arena.durability;
  const N_CELLS = COLS * ROWS;

  const dt = state.dt || C.dt || (1 / 60);
  const tankRadius = self.radius || C.tankRadius || 18;
  const bulletRadius = C.bulletRadius || 3;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpeed = rules.bulletSpeed || 360;
  const baseDamage = rules.damage || 14;
  const maxBouncesRule = rules.bounces !== undefined ? rules.bounces : 1;
  const chassisTurnRate = C.chassisTurnRate || 3.8;
  const turretTurnRate = C.turretTurnRate || 6.5;
  const bulletLifeSec = C.bulletLifeSec || 5;
  const muzzleInset = C.muzzleInset !== undefined ? C.muzzleInset : 1;
  const muzzleDist = Math.max(8, tankRadius + bulletRadius - muzzleInset);
  const mudScale = modeConfig.mudSpeedScale || C.mudSpeedScale || tiles.mudSpeedScale || 0.55;
  const boostScale = tiles.boostSpeedScale || 1.45;
  const zoneShrinkRate = modeConfig.zoneShrinkRate || C.zoneShrinkRate || 6;
  const zoneMinRadius = C.zoneMinRadius || 55;
  const ricochetBonus = modeConfig.ricochetDamageBonus || C.ricochetDamageBonus || 0;
  const friendlyFire = !!rules.friendlyFire;

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: W * 0.5, y: H * 0.5, radius: 1000 };
  const hill = state.hill || null;
  const scenario = state.scenario || {};

  // ===================== 1. 内存初始化与静态几何预构建 =====================
  const rulesVer = state.rulesVersion !== undefined ? state.rulesVersion : 0;
  const matchIdx = scenario.matchIndex || 0;
  const mapIdx = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;

  if (
    !memory.init ||
    tick === 0 ||
    memory.rulesVer !== rulesVer ||
    memory.matchIdx !== matchIdx ||
    memory.mapIdx !== mapIdx
  ) {
    memory.init = true;
    memory.rulesVer = rulesVer;
    memory.matchIdx = matchIdx;
    memory.mapIdx = mapIdx;
    memory.enemyTrack = {};
    memory.shotLog = {};
    memory.flowTick = -999;
    memory.flowCell = -1;
    memory.brickHash = -1;
    memory.flowBrickTick = -999;
    memory.flowBrickCell = -1;
    memory.flowBrickHash = -1;
    memory.flowCost = new Float32Array(N_CELLS);
    memory.flowPrev = new Int16Array(N_CELLS);
    memory.flowBrickCost = new Float32Array(N_CELLS);
    memory.flowBrickPrev = new Int16Array(N_CELLS);
    memory.dijkHeap = new Int16Array(N_CELLS * 4);
    memory.dijkVisited = new Uint8Array(N_CELLS);
    memory.lastPosTick = tick;
    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.stuckTicks = 0;
    memory.unstuckUntil = -1;
    memory.unstuckDir = 1;
    memory.unstuckTurn = 1;
    memory.lastMove = 0;
    memory.lastTurn = 0;
    memory.lastSayTick = -999;
    memory.lastKills = self.kills || 0;
    memory.lastHp = self.hp;
    memory.lastShield = self.shield || 0;
    memory.lastAimAngle = self.turretAngle || 0;
    memory.cachedBounce = null;
    memory.patrolIdx = 0;
    memory.greeted = false;
    memory.strafeSign = (self.x > W * 0.5) ? -1 : 1;
    memory.nextStrafeFlip = tick + 55;
    memory.reflectors = buildReflectors();
  }

  // 构建并合并全图静态钢墙与外边界反射面（每局仅运行一次）
  function buildReflectors() {
    const planes = [];
    // 4 条外边界
    planes.push({ axis: 'h', pos: bulletRadius, side: 1, min: 0, max: W });
    planes.push({ axis: 'h', pos: H - bulletRadius, side: -1, min: 0, max: W });
    planes.push({ axis: 'v', pos: bulletRadius, side: 1, min: 0, max: H });
    planes.push({ axis: 'v', pos: W - bulletRadius, side: -1, min: 0, max: H });

    // 按行扫描合并水平暴露钢墙面
    for (let r = 0; r < ROWS; r++) {
      // 上表面 (side = -1, 炮弹在上方反弹)
      if (r > 0) {
        let start = -1;
        for (let c = 0; c <= COLS; c++) {
          const exposed = c < COLS && GRID[r][c] === TILE_STEEL && GRID[r - 1][c] !== TILE_STEEL;
          if (exposed && start === -1) start = c;
          else if (!exposed && start !== -1) {
            planes.push({ axis: 'h', pos: r * TS - bulletRadius, side: -1, min: start * TS, max: c * TS });
            start = -1;
          }
        }
      }
      // 下表面 (side = 1, 炮弹在下方反弹)
      if (r < ROWS - 1) {
        let start = -1;
        for (let c = 0; c <= COLS; c++) {
          const exposed = c < COLS && GRID[r][c] === TILE_STEEL && GRID[r + 1][c] !== TILE_STEEL;
          if (exposed && start === -1) start = c;
          else if (!exposed && start !== -1) {
            planes.push({ axis: 'h', pos: (r + 1) * TS + bulletRadius, side: 1, min: start * TS, max: c * TS });
            start = -1;
          }
        }
      }
    }

    // 按列扫描合并垂直暴露钢墙面
    for (let c = 0; c < COLS; c++) {
      // 左表面 (side = -1)
      if (c > 0) {
        let start = -1;
        for (let r = 0; r <= ROWS; r++) {
          const exposed = r < ROWS && GRID[r][c] === TILE_STEEL && GRID[r][c - 1] !== TILE_STEEL;
          if (exposed && start === -1) start = r;
          else if (!exposed && start !== -1) {
            planes.push({ axis: 'v', pos: c * TS - bulletRadius, side: -1, min: start * TS, max: r * TS });
            start = -1;
          }
        }
      }
      // 右表面 (side = 1)
      if (c < COLS - 1) {
        let start = -1;
        for (let r = 0; r <= ROWS; r++) {
          const exposed = r < ROWS && GRID[r][c] === TILE_STEEL && GRID[r][c + 1] !== TILE_STEEL;
          if (exposed && start === -1) start = r;
          else if (!exposed && start !== -1) {
            planes.push({ axis: 'v', pos: (c + 1) * TS + bulletRadius, side: 1, min: start * TS, max: r * TS });
            start = -1;
          }
        }
      }
    }
    return planes;
  }

  // ===================== 2. 数学与地形基础工具 =====================
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function angleDiff(target, current) {
    return wrapAngle(target - current);
  }
  function tileAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return TILE_STEEL;
    return GRID[r][c];
  }
  function isSolid(t) {
    return t === TILE_STEEL || t === TILE_BRICK;
  }
  function speedScaleAtXY(x, y) {
    const c = clamp((x / TS) | 0, 0, COLS - 1);
    const r = clamp((y / TS) | 0, 0, ROWS - 1);
    const t = GRID[r][c];
    if (t === TILE_MUD) return mudScale;
    if (t === TILE_BOOST) return boostScale;
    return 1.0;
  }
  function circleHitsWall(x, y, r) {
    if (x - r < 0 || x + r > W || y - r < 0 || y + r > H) return true;
    const c0 = Math.floor((x - r) / TS);
    const c1 = Math.floor((x + r - 1e-4) / TS);
    const r0 = Math.floor((y - r) / TS);
    const r1 = Math.floor((y + r - 1e-4) / TS);
    const rSq = r * r;
    for (let rr = r0; rr <= r1; rr++) {
      if (rr < 0 || rr >= ROWS) return true;
      const row = GRID[rr];
      const ry0 = rr * TS;
      const ry1 = ry0 + TS;
      const cy = y < ry0 ? ry0 : (y > ry1 ? ry1 : y);
      const dy = y - cy;
      const dySq = dy * dy;
      for (let cc = c0; cc <= c1; cc++) {
        if (cc < 0 || cc >= COLS) return true;
        const t = row[cc];
        if (t === TILE_STEEL || t === TILE_BRICK) {
          const rx0 = cc * TS;
          const rx1 = rx0 + TS;
          const cx = x < rx0 ? rx0 : (x > rx1 ? rx1 : x);
          const dx = x - cx;
          if (dx * dx + dySq < rSq) return true;
        }
      }
    }
    return false;
  }

  // 返回 0=无撞, 1=钢墙/边界(可反弹), 2=砖墙(吸收)
  function bulletHitCheck(x, y, br) {
    if (x - br < 0 || x + br > W || y - br < 0 || y + br > H) return 1;
    const c0 = ((x - br) / TS) | 0;
    const c1 = ((x + br - 1e-4) / TS) | 0;
    const r0 = ((y - br) / TS) | 0;
    const r1 = ((y + br - 1e-4) / TS) | 0;
    let hitType = 0;
    for (let rr = r0; rr <= r1; rr++) {
      if (rr < 0 || rr >= ROWS) return 1;
      const row = GRID[rr];
      for (let cc = c0; cc <= c1; cc++) {
        if (cc < 0 || cc >= COLS) return 1;
        const t = row[cc];
        if (t === TILE_BRICK) return 2;
        if (t === TILE_STEEL) hitType = 1;
      }
    }
    return hitType;
  }

  // 点到线段最短距离平方（防止步进躲弹穿模漏检）
  function pointToSegDistSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const abLenSq = abx * abx + aby * aby;
    let t = abLenSq > 1e-6 ? (apx * abx + apy * aby) / abLenSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = px - (ax + abx * t);
    const dy = py - (ay + aby * t);
    return dx * dx + dy * dy;
  }

  function corridorClear(x1, y1, x2, y2, rad, avoidMud) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 12);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const px = x1 + dx * f;
      const py = y1 + dy * f;
      if (circleHitsWall(px, py, rad)) return false;
      if (avoidMud) {
        const c = clamp((px / TS) | 0, 0, COLS - 1);
        const r = clamp((py / TS) | 0, 0, ROWS - 1);
        if (GRID[r][c] === TILE_MUD) return false;
      }
    }
    return true;
  }

  // ===================== 3. 敌我状态追踪与空枪反馈学习 =====================
  const allyIdSet = new Set();
  for (let i = 0; i < allies.length; i++) {
    allyIdSet.add(allies[i].id);
  }

  const enemyTrack = memory.enemyTrack;
  const shotLog = memory.shotLog;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const prev = enemyTrack[e.id];
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    const spd = Math.hypot(vx, vy);

    if (!prev) {
      enemyTrack[e.id] = {
        x: e.x, y: e.y,
        vx, vy,
        svx: vx, svy: vy,
        jitter: 0.18,
        lastSeen: tick,
        hp: e.hp,
        shield: e.shield || 0
      };
    } else {
      const dtSeen = Math.max(1, tick - prev.lastSeen);
      let instantJitter = 0;
      if (dtSeen <= 3 && spd > 15) {
        const dv = Math.hypot(vx - prev.vx, vy - prev.vy);
        instantJitter = clamp(dv / (tankSpeed * 1.05), 0, 1);
      }
      prev.svx = prev.svx * 0.62 + vx * 0.38;
      prev.svy = prev.svy * 0.62 + vy * 0.38;
      prev.vx = vx;
      prev.vy = vy;
      prev.x = e.x;
      prev.y = e.y;
      prev.jitter = prev.jitter * 0.87 + instantJitter * 0.13;
      prev.lastSeen = tick;

      // 更新针对该目标的命中/空枪反馈（用于反躲弹错拍）
      const sl = shotLog[e.id];
      if (sl && sl.pending) {
        if (e.hp < sl.hpRef || (e.shield || 0) < sl.shieldRef) {
          sl.missStreak = 0;
          sl.pending = false;
        } else if (tick >= sl.expectTick) {
          sl.missStreak = Math.min(6, (sl.missStreak || 0) + 1);
          sl.pending = false;
        }
      }
      prev.hp = e.hp;
      prev.shield = e.shield || 0;
    }
  }

  // ===================== 4. 惰性复用 Dijkstra 寻路 =====================
  let brickHash = 0;
  for (let r = 0; r < ROWS; r++) {
    const row = GRID[r];
    for (let c = 0; c < COLS; c++) {
      if (row[c] === TILE_BRICK) {
        brickHash = (brickHash + (r * 31 + c * 17 + 1)) | 0;
      }
    }
  }

  const selfCol = clamp((self.x / TS) | 0, 0, COLS - 1);
  const selfRow = clamp((self.y / TS) | 0, 0, ROWS - 1);
  const selfCell = selfRow * COLS + selfCol;

  const dR = [-1, 1, 0, 0, -1, -1, 1, 1];
  const dC = [0, 0, -1, 1, -1, 1, -1, 1];
  const stepMult = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

  function runDijkstra(allowBrick, distArr, prevArr) {
    distArr.fill(1e9);
    prevArr.fill(-1);
    const heap = memory.dijkHeap;
    const visited = memory.dijkVisited;
    visited.fill(0);
    let heapSize = 0;

    distArr[selfCell] = 0;
    heap[heapSize++] = selfCell;

    const mudPen = 1.0 / Math.max(0.25, mudScale);
    const boostPen = 1.0 / Math.max(1.0, boostScale);

    while (heapSize > 0) {
      const u = heap[0];
      heapSize--;
      if (heapSize > 0) {
        heap[0] = heap[heapSize];
        let i = 0;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let smallest = i;
          if (l < heapSize && distArr[heap[l]] < distArr[heap[smallest]]) smallest = l;
          if (r < heapSize && distArr[heap[r]] < distArr[heap[smallest]]) smallest = r;
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }

      if (visited[u]) continue;
      visited[u] = 1;
      const ur = (u / COLS) | 0;
      const uc = u - ur * COLS;
      const baseCost = distArr[u];

      for (let k = 0; k < 8; k++) {
        const nr = ur + dR[k];
        const nc = uc + dC[k];
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const nt = GRID[nr][nc];
        if (nt === TILE_STEEL) continue;
        if (nt === TILE_BRICK && !allowBrick) continue;

        if (k >= 4) {
          if (isSolid(GRID[ur][nc]) || isSolid(GRID[nr][uc])) continue;
        }

        let tilePenalty = 1.0;
        if (nt === TILE_MUD) tilePenalty = mudPen;
        else if (nt === TILE_BOOST) tilePenalty = boostPen;
        else if (nt === TILE_BRICK) {
          const bHp = (DUR && DUR[nr] && DUR[nr][nc]) ? DUR[nr][nc] : 3;
          tilePenalty = 5.5 + bHp * 2.5;
        }

        const nIdx = nr * COLS + nc;
        const nCost = baseCost + stepMult[k] * tilePenalty;
        if (nCost < distArr[nIdx]) {
          distArr[nIdx] = nCost;
          prevArr[nIdx] = u;
          let i = heapSize++;
          heap[i] = nIdx;
          while (i > 0) {
            const p = (i - 1) >> 1;
            if (distArr[heap[p]] <= distArr[heap[i]]) break;
            const tmp = heap[p];
            heap[p] = heap[i];
            heap[i] = tmp;
            i = p;
          }
        }
      }
    }
  }

  if (
    tick - memory.flowTick >= 6 ||
    memory.flowCell !== selfCell ||
    memory.brickHash !== brickHash
  ) {
    runDijkstra(false, memory.flowCost, memory.flowPrev);
    memory.flowTick = tick;
    memory.flowCell = selfCell;
    memory.brickHash = brickHash;
  }

  function ensureBrickFlow() {
    if (
      tick - memory.flowBrickTick >= 8 ||
      memory.flowBrickCell !== selfCell ||
      memory.flowBrickHash !== brickHash
    ) {
      runDijkstra(true, memory.flowBrickCost, memory.flowBrickPrev);
      memory.flowBrickTick = tick;
      memory.flowBrickCell = selfCell;
      memory.flowBrickHash = brickHash;
    }
  }

  function pathCostToXY(x, y) {
    const c = clamp((x / TS) | 0, 0, COLS - 1);
    const r = clamp((y / TS) | 0, 0, ROWS - 1);
    return memory.flowCost[r * COLS + c];
  }

  function getWaypointTo(tx, ty) {
    const tc = clamp((tx / TS) | 0, 0, COLS - 1);
    const tr = clamp((ty / TS) | 0, 0, ROWS - 1);
    const tIdx = tr * COLS + tc;

    const dDirect = Math.hypot(tx - self.x, ty - self.y);
    if (dDirect < 155 && corridorClear(self.x, self.y, tx, ty, tankRadius + 1.8, true)) {
      return { x: tx, y: ty, needBreakCell: null };
    }

    let useBrick = false;
    let prevArr = memory.flowPrev;
    if (memory.flowCost[tIdx] >= 1e8) {
      ensureBrickFlow();
      if (memory.flowBrickCost[tIdx] < 1e8) {
        useBrick = true;
        prevArr = memory.flowBrickPrev;
      } else {
        return { x: tx, y: ty, needBreakCell: null };
      }
    }

    const chain = [];
    let cur = tIdx;
    let guard = 0;
    while (cur !== -1 && cur !== selfCell && guard++ < N_CELLS) {
      chain.push(cur);
      cur = prevArr[cur];
    }
    if (chain.length === 0) {
      return { x: tx, y: ty, needBreakCell: null };
    }
    chain.reverse();

    let needBreakCell = null;
    if (useBrick) {
      const lim = Math.min(chain.length, 4);
      for (let i = 0; i < lim; i++) {
        const idx = chain[i];
        const r = (idx / COLS) | 0;
        const c = idx - r * COLS;
        if (GRID[r][c] === TILE_BRICK) {
          needBreakCell = { r, c, x: (c + 0.5) * TS, y: (r + 0.5) * TS };
          break;
        }
      }
    }

    let chosenIdx = chain[0];
    const maxLook = Math.min(chain.length, 4);
    for (let i = maxLook - 1; i >= 1; i--) {
      const idx = chain[i];
      const r = (idx / COLS) | 0;
      const c = idx - r * COLS;
      if (GRID[r][c] === TILE_BRICK) continue;
      const cx = (c + 0.5) * TS;
      const cy = (r + 0.5) * TS;
      if (corridorClear(self.x, self.y, cx, cy, tankRadius + 1.6, true)) {
        chosenIdx = idx;
        break;
      }
    }

    const cr = (chosenIdx / COLS) | 0;
    const cc = chosenIdx - cr * COLS;
    return {
      x: (cc + 0.5) * TS,
      y: (cr + 0.5) * TS,
      needBreakCell
    };
  }

  // ===================== 5. 威胁炮弹轨迹推演（0.80s 前瞻 + 线段零穿模） =====================
  const SIM_FRAMES = 48;    // 0.80 秒
  const SAMPLE_STRIDE = 4;  // 每 4 帧 (0.0667s) 采样一次
  const N_SAMPLES = 12;     // 48 / 4

  const threatBullets = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    if (!friendlyFire && allyIdSet.has(b.owner)) continue;

    const bSpd = Math.hypot(b.vx, b.vy) || bulletSpeed;
    const dist = Math.hypot(b.x - self.x, b.y - self.y);
    if (dist > bSpd * 0.85 + 210) continue;

    // 快速排除：无剩余反弹且明显飞离我方的子弹
    const bouncesInit = b.bounces || 0;
    const maxB = b.maxBounces !== undefined ? b.maxBounces : maxBouncesRule;
    if (bouncesInit >= maxB) {
      const dot = (self.x - b.x) * b.vx + (self.y - b.y) * b.vy;
      if (dot < -bSpd * (tankRadius + 30)) continue;
    }

    const xs = new Float32Array(N_SAMPLES + 1);
    const ys = new Float32Array(N_SAMPLES + 1);
    const alive = new Uint8Array(N_SAMPLES + 1);
    xs[0] = b.x;
    ys[0] = b.y;
    alive[0] = 1;

    let bx = b.x;
    let by = b.y;
    let bvx = b.vx;
    let bvy = b.vy;
    let bounces = bouncesInit;
    let remLife = b.life !== undefined ? b.life : bulletLifeSec;
    let isAlive = true;

    const subSteps = Math.max(1, Math.ceil((bSpd * dt) / 6));
    const subDt = dt / subSteps;
    let minDist = dist;

    for (let f = 1; f <= SIM_FRAMES; f++) {
      if (isAlive) {
        remLife -= dt;
        if (remLife <= 0) {
          isAlive = false;
        } else {
          for (let s = 0; s < subSteps && isAlive; s++) {
            const nx = bx + bvx * subDt;
            const hitX = bulletHitCheck(nx, by, bulletRadius);
            if (hitX === 2) {
              isAlive = false;
            } else if (hitX === 1) {
              bvx = -bvx;
              bounces++;
              if (bounces > maxB) isAlive = false;
            } else {
              bx = nx;
            }
            if (!isAlive) break;

            const ny = by + bvy * subDt;
            const hitY = bulletHitCheck(bx, ny, bulletRadius);
            if (hitY === 2) {
              isAlive = false;
            } else if (hitY === 1) {
              bvy = -bvy;
              bounces++;
              if (bounces > maxB) isAlive = false;
            } else {
              by = ny;
            }
          }
        }
      }

      if (f % SAMPLE_STRIDE === 0) {
        const k = f / SAMPLE_STRIDE;
        xs[k] = bx;
        ys[k] = by;
        alive[k] = isAlive ? 1 : 0;
        if (isAlive) {
          const d = Math.hypot(bx - self.x, by - self.y);
          if (d < minDist) minDist = d;
        }
      }
    }

    if (minDist < tankSpeed * 0.85 + tankRadius + bulletRadius + 42) {
      threatBullets.push({
        xs,
        ys,
        alive,
        dmg: b.damage || baseDamage,
        minDist
      });
    }
  }

  // ===================== 6. 局势感知与战术目标决策 =====================
  const maxHp = self.maxHp || 100;
  const hpRatio = self.hp / Math.max(1, maxHp);
  const lowHp = self.hp <= Math.max(40, baseDamage * 2.8);
  const zoneActive = !!(zone && zone.active);
  const zDistSelf = zoneActive ? Math.hypot(self.x - zone.x, self.y - zone.y) : 0;
  const futureZoneR = zoneActive
    ? Math.max(zoneMinRadius, zone.radius - zoneShrinkRate * 3.8)
    : 9999;
  const safeZoneR = zoneActive ? Math.max(22, zone.radius - tankRadius - 14) : 9999;
  const outsideZone = zoneActive && zDistSelf > safeZoneR;

  const maxTicks = scenario.maxTicks || 0;
  const remSec =
    scenario.timeLeftSec !== null && scenario.timeLeftSec !== undefined
      ? scenario.timeLeftSec
      : (maxTicks > 0 ? Math.max(0, (maxTicks - tick) * dt) : 999);

  // 检测是否需要主动压迫破局（落后击杀分，或残局 22 秒内 0 杀且血量健康）
  let maxEnemyKills = 0;
  let maxEnemyHp = 0;
  let weakestEnemy = null;
  let weakestScore = 1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if ((e.kills || 0) > maxEnemyKills) maxEnemyKills = e.kills || 0;
    if (e.hp > maxEnemyHp) maxEnemyHp = e.hp;
    const eff = e.hp + (e.shield > 0 ? baseDamage : 0) + Math.hypot(e.x - self.x, e.y - self.y) * 0.08;
    if (eff < weakestScore) {
      weakestScore = eff;
      weakestEnemy = e;
    }
  }

  const behindOnKills = mode === 'ffa' && maxEnemyKills > (self.kills || 0);
  const lateGamePush =
    mode === 'ffa' &&
    remSec <= 22 &&
    !lowHp &&
    ((self.kills || 0) === 0 || behindOnKills || (self.kills === maxEnemyKills && self.hp <= maxEnemyHp + 5));
  const aggressiveMode = !lowHp && (behindOnKills || lateGamePush || (self.rapid > 1.2 && self.hp >= maxHp * 0.65));

  // 低频切向绕行方向翻转（用于空旷区破坏对手一阶线性提前量）
  if (tick >= memory.nextStrafeFlip) {
    memory.strafeSign = -memory.strafeSign;
    memory.nextStrafeFlip = tick + 48 + ((tick * 13) % 35);
  }

  // 评估道具价值（强化 shield 与 rapid 权重）
  let bestPickup = null;
  let bestPickupScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (zoneActive) {
      const pzDist = Math.hypot(p.x - zone.x, p.y - zone.y);
      if (pzDist > zone.radius - 12) continue;
    }
    const pCost = pathCostToXY(p.x, p.y);
    if (pCost >= 1e8) continue;
    const estSec = (pCost * TS) / tankSpeed;

    let value = 0;
    if (p.type === 'heal') {
      const missing = maxHp - self.hp;
      if (missing >= 14) {
        value = 78 + (1 - hpRatio) * 145;
      } else {
        let injuredNear = false;
        for (let j = 0; j < enemies.length; j++) {
          if (enemies[j].hp < (enemies[j].maxHp || 100) * 0.72 &&
              Math.hypot(enemies[j].x - p.x, enemies[j].y - p.y) < 280) {
            injuredNear = true;
            break;
          }
        }
        value = injuredNear ? 42 : 10;
      }
    } else if (p.type === 'rapid') {
      value = self.rapid > 2.5 ? 45 : 118;
    } else if (p.type === 'shield') {
      value = self.shield > 0 ? 14 : (lowHp ? 135 : 108);
    }

    let enemyCloserPenalty = 0;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      const ed = Math.hypot(e.x - p.x, e.y - p.y);
      if (ed < pCost * TS - 60) {
        enemyCloserPenalty += 34;
      }
    }

    const score = value - estSec * 15 - enemyCloserPenalty;
    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  // 检查残血收割目标
  let finishTarget = null;
  let bestFinishScore = -1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const effHp = e.hp + (e.shield > 0 ? baseDamage : 0);
    if (effHp <= baseDamage * 2.1) {
      const d = Math.hypot(e.x - self.x, e.y - self.y);
      const sc = (effHp <= baseDamage ? 135 : 72) - d * 0.16;
      if (sc > bestFinishScore) {
        bestFinishScore = sc;
        finishTarget = e;
      }
    }
  }

  let goalX = zoneActive ? zone.x : W * 0.5;
  let goalY = zoneActive ? zone.y : H * 0.5;
  let goalReason = 'position';

  if (outsideZone) {
    goalX = zone.x;
    goalY = zone.y;
    goalReason = 'zone';
  } else if (mode === 'koth' && hill && hill.active) {
    const hillShiftSoon = hill.nextShiftTick && (hill.nextShiftTick - tick < 95);
    if (bestPickup && bestPickupScore > 72 && Math.hypot(bestPickup.x - hill.x, bestPickup.y - hill.y) < 280) {
      goalX = bestPickup.x;
      goalY = bestPickup.y;
      goalReason = 'pickup';
    } else if (hillShiftSoon && Math.hypot(self.x - hill.x, self.y - hill.y) > hill.radius) {
      goalX = W * 0.5;
      goalY = H * 0.5;
      goalReason = 'hill';
    } else {
      let rx = 0, ry = 0;
      for (let i = 0; i < enemies.length; i++) {
        const dx = hill.x - enemies[i].x;
        const dy = hill.y - enemies[i].y;
        const d = Math.hypot(dx, dy) || 1;
        rx += dx / d;
        ry += dy / d;
      }
      const rn = Math.hypot(rx, ry);
      const offsetR = Math.min(hill.radius * 0.52, 40);
      goalX = rn > 0.1 ? hill.x + (rx / rn) * offsetR : hill.x;
      goalY = rn > 0.1 ? hill.y + (ry / rn) * offsetR : hill.y;
      goalReason = 'hill';
    }
  } else if (bestPickup && bestPickupScore > (lowHp ? 28 : 42)) {
    goalX = bestPickup.x;
    goalY = bestPickup.y;
    goalReason = 'pickup';
  } else if (finishTarget && !lowHp && bestFinishScore > 15 && Math.hypot(finishTarget.x - self.x, finishTarget.y - self.y) > 165) {
    goalX = finishTarget.x;
    goalY = finishTarget.y;
    goalReason = 'finish';
  } else if (enemies.length > 0) {
    // 动态交战理想距离
    let idealDist = 275;
    if (lowHp) idealDist = 385;
    else if (self.role === 'boss') idealDist = 200;
    else if (aggressiveMode) idealDist = 205;
    else if (self.rapid > 0.5 || self.shield > 0) idealDist = 230;

    // 优先压迫对象（用于空旷区切向绕行参考）
    const anchorEnemy = aggressiveMode && weakestEnemy ? weakestEnemy : enemies[0];
    let bestCellScore = -1e9;
    let bestCX = self.x;
    let bestCY = self.y;

    const rMin = Math.max(0, selfRow - 6);
    const rMax = Math.min(ROWS - 1, selfRow + 6);
    const cMin = Math.max(0, selfCol - 8);
    const cMax = Math.min(COLS - 1, selfCol + 8);

    // 计算相对主目标的切向偏好向量（打破直线站桩）
    const aDx = self.x - anchorEnemy.x;
    const aDy = self.y - anchorEnemy.y;
    const aD = Math.hypot(aDx, aDy) || 1;
    const tangX = (-aDy / aD) * memory.strafeSign;
    const tangY = (aDx / aD) * memory.strafeSign;

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const t = GRID[r][c];
        if (isSolid(t)) continue;
        const pCost = memory.flowCost[r * COLS + c];
        if (pCost >= 1e8) continue;

        const cx = (c + 0.5) * TS;
        const cy = (r + 0.5) * TS;

        let sc = -pCost * 2.1;
        if (t === TILE_MUD) sc -= 32;
        if (t === TILE_BOOST) sc += 12;

        if (zoneActive) {
          const zd = Math.hypot(cx - zone.x, cy - zone.y);
          if (zd > safeZoneR) {
            sc -= 270 + (zd - safeZoneR) * 2.6;
          } else if (zd > futureZoneR - 22) {
            sc -= (zd - (futureZoneR - 22)) * 0.95;
          } else {
            sc += 12 - Math.abs(zd - futureZoneR * 0.42) * 0.04;
          }
        }

        // 掩体评估（避免贴死角，保留 1~2 面钢墙掩护）
        let wallAdj = 0;
        let steelAdj = 0;
        const tL = tileAt(c - 1, r);
        const tR = tileAt(c + 1, r);
        const tU = tileAt(c, r - 1);
        const tD = tileAt(c, r + 1);
        if (isSolid(tL)) { wallAdj++; if (tL === TILE_STEEL) steelAdj++; }
        if (isSolid(tR)) { wallAdj++; if (tR === TILE_STEEL) steelAdj++; }
        if (isSolid(tU)) { wallAdj++; if (tU === TILE_STEEL) steelAdj++; }
        if (isSolid(tD)) { wallAdj++; if (tD === TILE_STEEL) steelAdj++; }
        if (steelAdj === 1 || steelAdj === 2) sc += aggressiveMode ? 8 : 14;
        if (wallAdj >= 3) sc -= 38;

        // 避免贴着地图四个最死角落
        if ((c <= 1 || c >= COLS - 2) && (r <= 1 || r >= ROWS - 2)) sc -= 22;

        let minED = 1e9;
        let vecX = 0;
        let vecY = 0;
        let threatCount = 0;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const dx = cx - e.x;
          const dy = cy - e.y;
          const d = Math.hypot(dx, dy);
          if (d < minED) minED = d;
          if (d < 440) {
            threatCount++;
            vecX += dx / (d || 1);
            vecY += dy / (d || 1);
          }
          const minSafe = aggressiveMode ? 125 : 150;
          if (d < minSafe) sc -= (minSafe - d) * 0.75;
        }

        sc -= Math.abs(minED - idealDist) * 0.16;

        // 压迫模式下，额外拉近与最弱目标的距离
        if (aggressiveMode && weakestEnemy) {
          const dw = Math.hypot(cx - weakestEnemy.x, cy - weakestEnemy.y);
          sc -= Math.abs(dw - 195) * 0.14;
        }

        // 反夹击保护
        if (threatCount >= 2) {
          const flankRatio = Math.hypot(vecX, vecY) / threatCount;
          sc += flankRatio * 28 - (1 - flankRatio) * 34;
        }

        // 空旷处叠加轻微切向弧线绕行激励，破坏对手线性提前量
        if (steelAdj === 0) {
          const stepDot = (cx - self.x) * tangX + (cy - self.y) * tangY;
          sc += clamp(stepDot * 0.08, -10, 12);
        }

        // Boss 猎人分散站位
        if (mode === 'boss' && self.role === 'hunter') {
          for (let i = 0; i < allies.length; i++) {
            const ad = Math.hypot(cx - allies[i].x, cy - allies[i].y);
            if (ad < 130) sc -= (130 - ad) * 0.45;
          }
        }

        if (sc > bestCellScore) {
          bestCellScore = sc;
          bestCX = cx;
          bestCY = cy;
        }
      }
    }

    goalX = bestCX;
    goalY = bestCY;
    goalReason = aggressiveMode ? 'press' : 'tactical';
  } else {
    const pts = [
      { x: W * 0.5, y: H * 0.5 },
      { x: W * 0.3, y: H * 0.34 },
      { x: W * 0.7, y: H * 0.34 },
      { x: W * 0.7, y: H * 0.66 },
      { x: W * 0.3, y: H * 0.66 }
    ];
    let pt = pts[memory.patrolIdx % pts.length];
    if (Math.hypot(pt.x - self.x, pt.y - self.y) < 75) {
      memory.patrolIdx = (memory.patrolIdx + 1) % pts.length;
      pt = pts[memory.patrolIdx];
    }
    goalX = zoneActive ? zone.x * 0.5 + pt.x * 0.5 : pt.x;
    goalY = zoneActive ? zone.y * 0.5 + pt.y * 0.5 : pt.y;
    goalReason = 'patrol';
  }

  const wp = getWaypointTo(goalX, goalY);

  // ===================== 7. 快速卡死检测与脱困状态机 =====================
  if (tick - memory.lastPosTick >= 16) {
    const moved = Math.hypot(self.x - memory.lastX, self.y - memory.lastY);
    const wantedMove = Math.abs(memory.lastMove) > 0.3 && Math.hypot(wp.x - self.x, wp.y - self.y) > 20;
    if (wantedMove && moved < 7) {
      memory.stuckTicks++;
      if (memory.stuckTicks >= 1) {
        memory.unstuckUntil = tick + 16;
        memory.unstuckDir = memory.lastMove >= 0 ? -1 : 1;
        memory.unstuckTurn = -memory.unstuckTurn;
        memory.stuckTicks = 0;
      }
    } else {
      memory.stuckTicks = 0;
    }
    memory.lastPosTick = tick;
    memory.lastX = self.x;
    memory.lastY = self.y;
  }

  // ===================== 8. 运动学前向 Rollout（线段防穿模躲弹 + 丝滑避墙） =====================
  function idealDriveTo(tx, ty) {
    const dx = tx - self.x;
    const dy = ty - self.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) return { move: 0, turn: 0 };
    const wantAng = Math.atan2(dy, dx);
    const diffFwd = angleDiff(wantAng, self.angle);
    const diffRev = angleDiff(wantAng, self.angle + Math.PI);

    let dir = 1;
    let diff = diffFwd;
    if (Math.abs(diffRev) + 0.16 < Math.abs(diffFwd)) {
      dir = -1;
      diff = diffRev;
    }

    const turn = clamp(diff / (chassisTurnRate * 0.13), -1, 1);
    let move = dir;
    const absD = Math.abs(diff);
    if (absD > 1.2) move = dir * 0.10;
    else if (absD > 0.6) move = dir * 0.65;
    if (d < 26) move *= clamp(d / 26, 0.25, 1);
    return { move, turn };
  }

  const baseDrive = idealDriveTo(wp.x, wp.y);
  let chosenMove = baseDrive.move;
  let chosenTurn = baseDrive.turn;

  if (threatBullets.length > 0 || tick >= memory.unstuckUntil) {
    const candidates = [
      { m: baseDrive.move, t: baseDrive.turn, isBase: true },
      { m: 1, t: 0 },
      { m: -1, t: 0 },
      { m: 1, t: 1.0 },
      { m: 1, t: -1.0 },
      { m: -1, t: 1.0 },
      { m: -1, t: -1.0 },
      { m: 1, t: 0.65 },
      { m: 1, t: -0.65 },
      { m: -1, t: 0.65 },
      { m: -1, t: -0.65 },
      { m: 0, t: 0 },
      { m: 0, t: 1.0 },
      { m: 0, t: -1.0 }
    ];

    const dtRoll = dt * SAMPLE_STRIDE; // 0.0667s
    const hitR = tankRadius + bulletRadius;
    const dangerR = hitR + 4.0;
    const safeR = hitR + 16.0;
    const dangerRSq = dangerR * dangerR;
    const safeRSq = safeR * safeR;
    const wpDistStart = Math.hypot(wp.x - self.x, wp.y - self.y);
    const hasThreat = threatBullets.length > 0;
    const candCount = hasThreat ? candidates.length : 7;

    let bestScore = -1e12;
    let bestCand = candidates[0];

    for (let ci = 0; ci < candCount; ci++) {
      const cand = candidates[ci];
      let px = self.x;
      let py = self.y;
      let pang = self.angle;
      let score = 0;
      let hitWallSteps = 0;
      let grazeWallSteps = 0;
      let bulletPenalty = 0;

      for (let k = 1; k <= N_SAMPLES; k++) {
        pang = wrapAngle(pang + cand.t * chassisTurnRate * dtRoll);
        const scTile = speedScaleAtXY(px, py);
        const v = cand.m * tankSpeed * scTile;
        const vx = Math.cos(pang) * v;
        const vy = Math.sin(pang) * v;

        let blocked = false;
        const nx = px + vx * dtRoll;
        if (!circleHitsWall(nx, py, tankRadius)) {
          px = nx;
        } else {
          blocked = true;
        }
        const ny = py + vy * dtRoll;
        if (!circleHitsWall(px, ny, tankRadius)) {
          py = ny;
        } else {
          blocked = true;
        }
        if (blocked) hitWallSteps++;
        else if (!hasThreat && circleHitsWall(px, py, tankRadius + 1.2)) grazeWallSteps++;

        if (scTile < 0.9) score -= 2.8;
        if (scTile > 1.1) score += 1.4;

        if (zoneActive) {
          const zd = Math.hypot(px - zone.x, py - zone.y);
          if (zd > safeZoneR) {
            score -= 26 + (zd - safeZoneR) * 0.7;
          }
        }

        if (hasThreat) {
          const timeWeight = 1.45 - k * 0.05;
          for (let bi = 0; bi < threatBullets.length; bi++) {
            const tb = threatBullets[bi];
            if (!tb.alive[k] && !tb.alive[k - 1]) continue;
            const dSq = pointToSegDistSq(px, py, tb.xs[k - 1], tb.ys[k - 1], tb.xs[k], tb.ys[k]);
            if (dSq < safeRSq) {
              const dmgScale = tb.dmg / Math.max(1, baseDamage);
              if (dSq < dangerRSq) {
                const d = Math.sqrt(dSq);
                bulletPenalty += (2200 + (dangerR - d) * 95) * dmgScale * timeWeight;
              } else {
                const d = Math.sqrt(dSq);
                const frac = (safeR - d) / (safeR - dangerR);
                bulletPenalty += frac * frac * 390 * dmgScale * timeWeight;
              }
            }
          }
        }
      }

      const wpDistEnd = Math.hypot(wp.x - px, wp.y - py);
      score += (wpDistStart - wpDistEnd) * (hasThreat ? 0.9 : 2.9);
      score -= hitWallSteps * (hasThreat ? 16 : 34);
      score -= grazeWallSteps * 3.5;

      if (cand.isBase) score += hasThreat ? 8 : 34;
      const cmdDiff = Math.abs(cand.m - memory.lastMove) + Math.abs(cand.t - memory.lastTurn);
      score -= cmdDiff * 4.0;
      score -= bulletPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestCand = cand;
      }
    }

    chosenMove = bestCand.m;
    chosenTurn = bestCand.t;
  }

  if (tick < memory.unstuckUntil) {
    let imminent = false;
    for (let i = 0; i < threatBullets.length; i++) {
      if (threatBullets[i].minDist < tankRadius + bulletRadius + 28) {
        imminent = true;
        break;
      }
    }
    if (!imminent) {
      chosenMove = memory.unstuckDir;
      chosenTurn = memory.unstuckTurn;
    }
  }

  memory.lastMove = chosenMove;
  memory.lastTurn = chosenTurn;

  // ===================== 9. 预计算目标轨迹表（贴墙滑行 + 毒圈内推 + 反躲弹） =====================
  const TRAJ_DT = 0.05;
  const TRAJ_N = 34; // 0 ~ 1.65s

  const targetProfiles = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const trk = enemyTrack[e.id];
    const sl = shotLog[e.id];
    const jitter = trk ? trk.jitter : 0.2;
    const missStreak = sl ? (sl.missStreak || 0) : 0;

    // 结合实时速度和平滑速度，并根据蛇皮程度动态衰减未来速度
    let evx = trk ? (e.vx * 0.65 + trk.svx * 0.35) : (e.vx || 0);
    let evy = trk ? (e.vy * 0.65 + trk.svy * 0.35) : (e.vy || 0);

    // 若敌人在安全圈外，叠加向圈内折返的趋势修正
    if (zoneActive) {
      const ezd = Math.hypot(e.x - zone.x, e.y - zone.y);
      if (ezd > zone.radius - 20) {
        const toZX = (zone.x - e.x) / (ezd || 1);
        const toZY = (zone.y - e.y) / (ezd || 1);
        evx = evx * 0.72 + toZX * tankSpeed * 0.35;
        evy = evy * 0.72 + toZY * tankSpeed * 0.35;
      }
    }

    // 反躲弹错拍：若对同一高机动目标连续空枪，交替使用保守折返提前量
    let leadScale = clamp(0.96 - jitter * 0.44, 0.54, 0.96);
    if (missStreak >= 2 && (self.rapid > 0.3 || (tick & 16) !== 0)) {
      leadScale *= (missStreak % 2 === 0) ? 0.56 : 0.82;
    }

    const eRad = e.radius || tankRadius;
    const simRad = eRad * 0.86;
    const decayRate = 1.0 - clamp(jitter * 0.065, 0.005, 0.045);

    const txArr = new Float32Array(TRAJ_N);
    const tyArr = new Float32Array(TRAJ_N);
    let px = e.x;
    let py = e.y;
    let svx = evx * leadScale;
    let svy = evy * leadScale;
    txArr[0] = px;
    tyArr[0] = py;

    for (let k = 1; k < TRAJ_N; k++) {
      const nx = px + svx * TRAJ_DT;
      if (!circleHitsWall(nx, py, simRad)) {
        px = nx;
      } else {
        svx = 0; // 撞墙仅清零法向速度，保留沿墙切向滑行！
      }
      const ny = py + svy * TRAJ_DT;
      if (!circleHitsWall(px, ny, simRad)) {
        py = ny;
      } else {
        svy = 0;
      }
      svx *= decayRate;
      svy *= decayRate;
      txArr[k] = px;
      tyArr[k] = py;
    }

    const dist = Math.hypot(e.x - self.x, e.y - self.y);
    const effHp = e.hp + (e.shield > 0 ? baseDamage : 0);
    let prio = 100 - dist * 0.11;
    if (effHp <= baseDamage) prio += 120;
    else if (effHp <= baseDamage * 2) prio += 60;
    else prio += (1 - e.hp / Math.max(1, e.maxHp || 100)) * 34;

    if (e.rapid > 0.5) prio += 24;
    if (mode === 'koth' && hill && hill.active && Math.hypot(e.x - hill.x, e.y - hill.y) <= hill.radius + 18) {
      prio += 48;
    }
    if (mode === 'boss' && e.role === 'boss') prio += 65;

    // 若敌人正奔向道具，属于高价值抓时机目标
    for (let pi = 0; pi < pickups.length; pi++) {
      const pd = Math.hypot(e.x - pickups[pi].x, e.y - pickups[pi].y);
      if (pd < 110) {
        prio += 18;
        break;
      }
    }

    targetProfiles.push({
      enemy: e,
      dist,
      prio,
      jitter,
      missStreak,
      hitRad: eRad * 0.86 + bulletRadius,
      txArr,
      tyArr
    });
  }

  targetProfiles.sort((a, b) => b.prio - a.prio);

  function sampleTargetXY(tp, t) {
    const f = clamp(t / TRAJ_DT, 0, TRAJ_N - 1.0001);
    const i0 = f | 0;
    const frac = f - i0;
    return {
      x: tp.txArr[i0] + (tp.txArr[i0 + 1] - tp.txArr[i0]) * frac,
      y: tp.tyArr[i0] + (tp.tyArr[i0 + 1] - tp.tyArr[i0]) * frac
    };
  }

  // 评估目标在预测点两侧被墙/泥地/毒圈封锁的程度（0=完全空旷, 1=一侧封死, 2=两侧受限）
  function targetConfinement(predX, predY, shotAngle, eRad) {
    const perpX = -Math.sin(shotAngle);
    const perpY = Math.cos(shotAngle);
    let score = 0;
    const probe = eRad + 26;
    for (let s = -1; s <= 1; s += 2) {
      const qx = predX + perpX * probe * s;
      const qy = predY + perpY * probe * s;
      if (circleHitsWall(qx, qy, eRad * 0.7)) {
        score += 1.0;
      } else if (zoneActive && Math.hypot(qx - zone.x, qy - zone.y) > zone.radius - 10) {
        score += 0.85;
      } else if (speedScaleAtXY(qx, qy) < 0.8) {
        score += 0.55;
      }
    }
    if (speedScaleAtXY(predX, predY) < 0.8) score += 0.8;
    return score;
  }

  // ===================== 10. O(1) 查表弹道验证与几何镜像折射狙击 =====================
  function traceShot(angle, maxB, targetList, maxDist) {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    let x = self.x + dirX * muzzleDist;
    let y = self.y + dirY * muzzleDist;

    if (bulletHitCheck(x, y, bulletRadius) !== 0) {
      return { hit: false, blockedImmediate: true };
    }

    let vx = dirX;
    let vy = dirY;
    let bounces = 0;
    let firstSteelDist = 9999;
    const step = 5;
    let traveled = muzzleDist;
    const maxLen = Math.min(maxDist, bulletSpeed * bulletLifeSec);
    const invSpd = 1 / bulletSpeed;
    const invDt = 1 / TRAJ_DT;

    while (traveled < maxLen) {
      const nx = x + vx * step;
      const hx = bulletHitCheck(nx, y, bulletRadius);
      if (hx === 2) {
        return { hit: false, hitBrick: true, x: nx, y, dist: traveled, firstSteelDist };
      } else if (hx === 1) {
        if (bounces === 0) firstSteelDist = traveled;
        vx = -vx;
        bounces++;
        if (bounces > maxB) return { hit: false, firstSteelDist };
      } else {
        x = nx;
      }

      const ny = y + vy * step;
      const hy = bulletHitCheck(x, ny, bulletRadius);
      if (hy === 2) {
        return { hit: false, hitBrick: true, x, y: ny, dist: traveled, firstSteelDist };
      } else if (hy === 1) {
        if (bounces === 0) firstSteelDist = traveled;
        vy = -vy;
        bounces++;
        if (bounces > maxB) return { hit: false, firstSteelDist };
      } else {
        y = ny;
      }

      traveled += step;

      // 队友避让
      for (let i = 0; i < allies.length; i++) {
        const a = allies[i];
        const ar = (a.radius || tankRadius) + bulletRadius + 3;
        const dx = x - a.x;
        const dy = y - a.y;
        if (dx * dx + dy * dy <= ar * ar) {
          return { hit: false, blockedByAlly: true };
        }
      }

      // O(1) 轨迹查表命中检测
      const idxF = traveled * invSpd * invDt;
      const i0 = idxF >= TRAJ_N - 1 ? TRAJ_N - 1 : (idxF | 0);
      const frac = i0 < TRAJ_N - 1 ? idxF - i0 : 0;

      for (let i = 0; i < targetList.length; i++) {
        const tgt = targetList[i];
        const tx = i0 < TRAJ_N - 1
          ? tgt.txArr[i0] + (tgt.txArr[i0 + 1] - tgt.txArr[i0]) * frac
          : tgt.txArr[TRAJ_N - 1];
        const ty = i0 < TRAJ_N - 1
          ? tgt.tyArr[i0] + (tgt.tyArr[i0 + 1] - tgt.tyArr[i0]) * frac
          : tgt.tyArr[TRAJ_N - 1];
        const tr = tgt.hitRad;
        const dx = x - tx;
        const dy = y - ty;
        if (dx * dx + dy * dy <= tr * tr) {
          return {
            hit: true,
            target: tgt.enemy,
            tp: tgt,
            bounces,
            dist: traveled,
            tFlight: traveled * invSpd,
            firstSteelDist,
            hitX: tx,
            hitY: ty
          };
        }
      }
    }
    return { hit: false, firstSteelDist };
  }

  let bestShot = null;
  const cd = self.cooldown || 0;
  const canConsiderFire = cd <= 0.08;

  // 1) 直射评估 + 命中置信度门控
  for (let i = 0; i < targetProfiles.length; i++) {
    const tp = targetProfiles[i];
    let tEst = Math.max(0.02, (tp.dist - muzzleDist) / bulletSpeed);
    let pred = sampleTargetXY(tp, tEst);
    for (let it = 0; it < 2; it++) {
      const dNew = Math.hypot(pred.x - self.x, pred.y - self.y);
      tEst = Math.max(0.02, (dNew - muzzleDist) / bulletSpeed);
      pred = sampleTargetXY(tp, tEst);
    }

    const ang = Math.atan2(pred.y - self.y, pred.x - self.x);
    const res = traceShot(ang, 0, [tp], tp.dist + 170);
    if (res.hit) {
      const conf = targetConfinement(pred.x, pred.y, ang, tp.enemy.radius || tankRadius);
      const effHp = tp.enemy.hp + (tp.enemy.shield > 0 ? baseDamage : 0);
      const killShot = effHp <= baseDamage;

      // 过滤超远距离对全空旷高机动敌人的低效空射（减少盲射并保留关键冷却）
      let fireAllowed = true;
      if (
        !killShot &&
        self.rapid <= 0.3 &&
        !aggressiveMode &&
        res.dist > 345 &&
        conf < 0.6 &&
        tp.jitter > 0.22
      ) {
        fireAllowed = false;
      }

      const aimTurnCost = Math.abs(angleDiff(ang, self.turretAngle)) * 18;
      const sc = tp.prio + 52 + conf * 18 - aimTurnCost;
      const tol = clamp(Math.atan2(tp.hitRad * 0.58, Math.max(45, res.dist)), 0.032, 0.095);

      if (!bestShot || sc > bestShot.score) {
        bestShot = {
          angle: ang,
          score: sc,
          fireTol: tol,
          isRicochet: false,
          target: tp.enemy,
          tp,
          tFlight: res.tFlight,
          isBrick: false,
          fireAllowed
        };
      }
    }
  }

  // 2) 几何镜像一跳折射求解器（零暴力扫描，极速且精确）
  const wantRicochet =
    maxBouncesRule > 0 &&
    targetProfiles.length > 0 &&
    (
      (!bestShot && cd <= 0.24) ||
      (bestShot && !bestShot.fireAllowed && cd <= 0.22) ||
      (ricochetBonus > 0.15 && cd <= 0.24)
    );

  if (wantRicochet) {
    const reflectors = memory.reflectors || [];
    const topTargets = targetProfiles.slice(0, 2);
    const maxRicDist = ricochetBonus > 0.15
      ? Math.min(820, bulletSpeed * 2.2)
      : Math.min(600, bulletSpeed * 1.65);
    const minFirstBounceDist = ricochetBonus > 0.15 ? 36 : 52;

    let bestRic = null;

    function evaluateRicochetAngle(a, tList) {
      const res = traceShot(a, maxBouncesRule, tList, maxRicDist);
      if (!res.hit || res.bounces <= 0) return;
      if (res.firstSteelDist < minFirstBounceDist) return;

      // 稳健性校验：检查角度左右微偏 0.014 rad 至少一侧同样命中，避免打针眼角
      const resL = traceShot(wrapAngle(a - 0.014), maxBouncesRule, [res.tp], maxRicDist);
      const resR = traceShot(wrapAngle(a + 0.014), maxBouncesRule, [res.tp], maxRicDist);
      let finalAng = a;
      let marginBonus = 0;
      if (resL.hit && resR.hit) {
        marginBonus = 18;
      } else if (resL.hit) {
        finalAng = wrapAngle(a - 0.007);
        marginBonus = 6;
      } else if (resR.hit) {
        finalAng = wrapAngle(a + 0.007);
        marginBonus = 6;
      } else if (ricochetBonus <= 0) {
        return; // 普通模式下放弃毫无容错的针眼折射
      }

      const dmgMult = 1 + res.bounces * ricochetBonus;
      const sc =
        res.tp.prio * dmgMult +
        marginBonus +
        (ricochetBonus > 0 ? res.bounces * 45 : 16) -
        res.dist * 0.08 -
        Math.abs(angleDiff(finalAng, self.turretAngle)) * 14;

      if (!bestRic || sc > bestRic.score) {
        bestRic = {
          angle: finalAng,
          score: sc,
          fireTol: 0.030,
          isRicochet: true,
          target: res.target,
          tp: res.tp,
          tFlight: res.tFlight,
          isBrick: false,
          fireAllowed: true
        };
      }
    }

    // 先验证上帧缓存角
    if (memory.cachedBounce && tick - memory.cachedBounce.tick <= 8) {
      evaluateRicochetAngle(memory.cachedBounce.angle, topTargets);
    }

    // 遍历预合并的暴露钢墙面与边界，解析求镜像发射角
    for (let ti = 0; ti < topTargets.length; ti++) {
      const tp = topTargets[ti];
      const e = tp.enemy;
      for (let pi = 0; pi < reflectors.length; pi++) {
        const pl = reflectors[pi];
        if (pl.axis === 'h') {
          if (pl.side === 1 ? (self.y <= pl.pos || e.y <= pl.pos) : (self.y >= pl.pos || e.y >= pl.pos)) {
            continue;
          }
          // 2 步迭代精确镜像提前量
          let tx = e.x;
          let ty = e.y;
          let mirY = 2 * pl.pos - ty;
          let dMir = Math.hypot(tx - self.x, mirY - self.y);
          if (dMir > maxRicDist + 80) continue;

          for (let it = 0; it < 2; it++) {
            const p = sampleTargetXY(tp, Math.max(0.03, (dMir - muzzleDist) / bulletSpeed));
            tx = p.x;
            ty = p.y;
            mirY = 2 * pl.pos - ty;
            dMir = Math.hypot(tx - self.x, mirY - self.y);
          }
          if (dMir > maxRicDist) continue;

          const denom = mirY - self.y;
          if (Math.abs(denom) < 1e-4) continue;
          const frac = (pl.pos - self.y) / denom;
          if (frac <= 0 || frac >= 1) continue;
          const hitX = self.x + (tx - self.x) * frac;
          if (hitX < pl.min - 8 || hitX > pl.max + 8) continue;
          if (Math.hypot(hitX - self.x, pl.pos - self.y) < minFirstBounceDist) continue;

          const ang = Math.atan2(mirY - self.y, tx - self.x);
          evaluateRicochetAngle(ang, [tp]);
        } else {
          if (pl.side === 1 ? (self.x <= pl.pos || e.x <= pl.pos) : (self.x >= pl.pos || e.x >= pl.pos)) {
            continue;
          }
          let tx = e.x;
          let ty = e.y;
          let mirX = 2 * pl.pos - tx;
          let dMir = Math.hypot(mirX - self.x, ty - self.y);
          if (dMir > maxRicDist + 80) continue;

          for (let it = 0; it < 2; it++) {
            const p = sampleTargetXY(tp, Math.max(0.03, (dMir - muzzleDist) / bulletSpeed));
            tx = p.x;
            ty = p.y;
            mirX = 2 * pl.pos - tx;
            dMir = Math.hypot(mirX - self.x, ty - self.y);
          }
          if (dMir > maxRicDist) continue;

          const denom = mirX - self.x;
          if (Math.abs(denom) < 1e-4) continue;
          const frac = (pl.pos - self.x) / denom;
          if (frac <= 0 || frac >= 1) continue;
          const hitY = self.y + (ty - self.y) * frac;
          if (hitY < pl.min - 8 || hitY > pl.max + 8) continue;
          if (Math.hypot(pl.pos - self.x, hitY - self.y) < minFirstBounceDist) continue;

          const ang = Math.atan2(ty - self.y, mirX - self.x);
          evaluateRicochetAngle(ang, [tp]);
        }
      }
    }

    // 仅在多跳模式 (bounces >= 2) 且尚未找到优解时，补一次极轻量 24 向扫描抓二/三跳
    if (maxBouncesRule >= 2 && (!bestRic || ricochetBonus > 0.15)) {
      const phaseOffset = (tick & 1) * (Math.PI / 24);
      const stepA = (Math.PI * 2) / 24;
      for (let i = 0; i < 24; i++) {
        evaluateRicochetAngle(wrapAngle(-Math.PI + i * stepA + phaseOffset), topTargets);
      }
    }

    if (bestRic) {
      memory.cachedBounce = { angle: bestRic.angle, tick };
      if (!bestShot || !bestShot.fireAllowed || bestRic.score > bestShot.score + 8) {
        bestShot = bestRic;
      }
    }
  }

  // 3) 战术破砖（仅在必须开路进圈/抢道具/抢点，或极近残砖封死唯一敌人时）
  if (!bestShot && wp.needBreakCell && (outsideZone || goalReason === 'pickup' || goalReason === 'hill')) {
    const bAng = Math.atan2(wp.needBreakCell.y - self.y, wp.needBreakCell.x - self.x);
    const bCheck = traceShot(bAng, 0, [], Math.hypot(wp.needBreakCell.x - self.x, wp.needBreakCell.y - self.y) + 30);
    if (bCheck.hitBrick) {
      bestShot = {
        angle: bAng,
        score: 10,
        fireTol: 0.06,
        isRicochet: false,
        target: null,
        isBrick: true,
        fireAllowed: true
      };
    }
  } else if (!bestShot && targetProfiles.length > 0 && cd <= 0.02 && !lowHp) {
    const nearest = targetProfiles[0];
    if (nearest.dist < 240) {
      const ang = Math.atan2(nearest.enemy.y - self.y, nearest.enemy.x - self.x);
      const res = traceShot(ang, 0, [nearest], nearest.dist);
      if (res.hitBrick && res.dist < nearest.dist - 24 && res.firstSteelDist > 125) {
        const bc = clamp((res.x / TS) | 0, 0, COLS - 1);
        const br = clamp((res.y / TS) | 0, 0, ROWS - 1);
        const bHp = (DUR && DUR[br]) ? DUR[br][bc] : 3;
        if (bHp <= 1 || (bHp <= 2 && self.rapid > 0.5)) {
          bestShot = {
            angle: ang,
            score: 5,
            fireTol: 0.055,
            isRicochet: false,
            target: null,
            isBrick: true,
            fireAllowed: true
          };
        }
      }
    }
  }

  // 4) 炮塔指向与实际朝向终审（彻底杜绝炮口前 120px 钢墙空射）
  let aimAngle = memory.lastAimAngle;
  let fire = false;

  if (bestShot) {
    aimAngle = bestShot.angle;
    const err = Math.abs(angleDiff(aimAngle, self.turretAngle));
    if (canConsiderFire && bestShot.fireAllowed && err <= bestShot.fireTol) {
      if (bestShot.isBrick) {
        fire = true;
      } else {
        // 用当前实际炮塔角做一次物理终审，确保既不糊面前钢墙也不误伤队友
        const curCheck = traceShot(
          self.turretAngle,
          bestShot.isRicochet ? maxBouncesRule : 0,
          bestShot.tp ? [bestShot.tp] : targetProfiles,
          bestShot.isRicochet ? 650 : (bestShot.tp ? bestShot.tp.dist + 180 : 500)
        );
        const safeFromNearWall = bestShot.isRicochet
          ? (curCheck.firstSteelDist >= 42)
          : (curCheck.firstSteelDist > 125 && !curCheck.blockedImmediate && !curCheck.hitBrick);

        if (safeFromNearWall && !curCheck.blockedByAlly) {
          // 如果当前角已经能命中，或者炮塔本帧内可转到位，即刻开火
          if (curCheck.hit || err <= turretTurnRate * dt * 0.95) {
            fire = true;
            // 记录本次开火，用于后续反躲弹学习
            if (bestShot.target) {
              const tid = bestShot.target.id;
              const prevLog = shotLog[tid] || { missStreak: 0 };
              shotLog[tid] = {
                pending: true,
                hpRef: bestShot.target.hp,
                shieldRef: bestShot.target.shield || 0,
                expectTick: tick + Math.ceil((bestShot.tFlight || 0.6) / dt) + 8,
                missStreak: prevLog.missStreak
              };
            }
          }
        }
      }
    }
  } else if (targetProfiles.length > 0) {
    const focus = targetProfiles[0].enemy;
    aimAngle = Math.atan2(focus.y - self.y, focus.x - self.x);
  } else {
    aimAngle = self.angle;
  }

  memory.lastAimAngle = aimAngle;

  // ===================== 11. 车载无线电（精简 <=24 字） =====================
  let say;
  const canSay = tick - memory.lastSayTick >= 300;
  if (!memory.greeted && tick >= 15) {
    say = 'Neon v2就位，镜像弹道校准完毕';
    memory.greeted = true;
    memory.lastSayTick = tick;
  } else if ((self.kills || 0) > memory.lastKills) {
    say = '击毁确认，锁定下一个目标';
    memory.lastSayTick = tick;
  } else if (canSay && fire && bestShot && bestShot.isRicochet) {
    say = '镜像反射角锁定，接炮！';
    memory.lastSayTick = tick;
  } else if (canSay && (self.shield || 0) > memory.lastShield) {
    say = '护盾上线，准备压进换血';
    memory.lastSayTick = tick;
  } else if (canSay && self.rapid > 7.5) {
    say = '双倍射速启动，压缩走位';
    memory.lastSayTick = tick;
  } else if (canSay && lateGamePush && remSec <= 18) {
    say = '残局收网，全速压制！';
    memory.lastSayTick = tick;
  } else if (canSay && lowHp && self.hp < memory.lastHp) {
    say = '装甲告急，转入拉扯寻医';
    memory.lastSayTick = tick;
  }

  memory.lastKills = self.kills || 0;
  memory.lastHp = self.hp;
  memory.lastShield = self.shield || 0;

  const out = {
    move: clamp(chosenMove, -1, 1),
    turn: clamp(chosenTurn, -1, 1),
    aimAngle: wrapAngle(aimAngle),
    fire
  };
  if (say) out.say = say;
  return out;
}
```
