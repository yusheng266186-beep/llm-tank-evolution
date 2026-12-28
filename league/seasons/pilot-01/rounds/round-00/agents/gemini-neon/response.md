## 复盘与思考

### 1. 现状与未知项声明
本轮为第 0 轮冷启动，尚无任何对手行为数据、真实对局录屏与命中率统计。对手的流派（激进莽撞、龟缩保命、纯势场或折射狙击）以及场地 0（十字要塞）与场地 1（砖墙迷宫）的具体地形细节均属未知，因此所有策略均基于规则数值与物理模型建立可验证假设。

### 2. 核心规则拆解与首轮假设
- **积分杠杆（假设 1）**：4 车 FFA 排名分 `4 / 2 / 1 / 0`，击杀 `+1`，第 1 名相对第 2 名领先 2 分（等价于 2 次击杀），阵亡顺序决定保底名次。因此，前期高风险互换是负期望行为；最优路线是**中距离控血 + 抢关键道具（`heal` 价值 40 HP ≈ 3 炮，`rapid` 双倍 DPS）+ 残血收割**，把优势滚雪球到缩圈决战。
- **躲弹收益（假设 2）**：炮弹速度 `360 px/s`，战车速度 `105 px/s`，碰撞半径和 `21 px`。在 `130 px` 以上距离，来弹飞行时间 `> 0.36s`，战车可横移 `> 37 px`，具备物理级稳定躲弹能力；同时本轮允许 `1` 次钢墙/边界反弹，不预测反弹的躲弹逻辑会在十字要塞被弹射打残。
- **窄门卡死风险（假设 3）**：格宽 `40 px`，车径 `36 px`，过单格砖墙通道单侧仅余 `2 px`。普通势场斥力或无宽度检查的路径拉直，极易在砖墙迷宫擦墙角卡死。

### 3. 备选方案与取舍
- **放弃纯人工势场（APF）躲弹与寻路**：势场在多弹夹击、墙角缩圈和迷宫死胡同中极易陷入局部极小值，被推向墙面吃满伤害。改用**全图带权 Dijkstra（504 格）+ 未来 0.65 秒运动学前向 Rollout 躲弹**，直接模拟每组候选 `(move, turn)` 在撞墙、泥地减速、加速带提速下的真实轨迹与时空子弹距离。
- **放弃激进全自动拆砖推进**：随意拆砖会暴露冷却空窗（`0.82s`）并拆掉自己的掩体；改为仅在被砖墙封死进圈/抢关键道具路径，或敌方躲在薄砖后且无其他有效目标时点射破砖。
- **放弃无条件全距离提前量**：若对手高频左右蛇皮变向，100% 线性提前量会持续打偏。在 `memory` 中追踪敌方速度方向抖动率，高抖动目标自动收缩提前量系数至 `0.55~0.75`。

### 4. 本轮押注与下轮验证指标
- **本轮押注**：“高生存反制 + 精确时空躲弹 + 一跳折射补刀 + 残血优先收割”的均衡控场流，并内置对 `rulesVersion` 变动及 `koth / boss / ricochet` 模式的自适应骨架。
- **验证指标**：
  1. 单局承伤次数与前 30 秒掉血率（检验 Rollout 躲弹含 1 跳反弹是否有效）；
  2. 砖墙迷宫是否出现原地擦墙卡顿（检验带宽度通道检测与卡死脱困）；
  3. 实际命中率与击杀转化率（检验自适应提前量与一跳折射是否收益为正）；
  4. 单帧计算耗时是否稳定远低于 `16 ms` 超时红线。

## 战术笔记

- **版本基线**：v1.0（FFA 控场反制流 + 通用多模式骨架）。
- **核心参数（待实战校准）**：
  - 威胁弹道推演窗口：`40 帧 (0.67s)`，含分离轴反弹与砖墙吸收。
  - Rollout 候选动作：`13` 组（航点前进/倒车、多档转向、急停、切向闪避），时间步 `0.05s × 13`。
  - 寻路刷新：每 4 帧或跨格/砖墙变动时重算 504 格 Dijkstra（泥地代价 `1/mudSpeedScale`，加速带 `1/boostSpeedScale`，禁止擦角对角穿行）。
  - 交战理想距离：健康血量 `250~360 px`，低血量（`< 45 HP`）拉扯至 `340~460 px` 并强抢 `heal/shield`。
  - 折射狙击：仅在 `cooldown < 0.28s` 且无直射（或高折射加成模式）时执行两级角度扫描（粗扫 36 向 + 精扫 1°）。
- **下轮重点观察**：
  1. 十字要塞中心钢墙群的卡位效果与一跳反弹实战命中率；
  2. 缩圈后期是否因过于保守让对手白拿击杀分；
  3. 对手是否存在反预判蛇皮走位或专抢道具的激进脚本。

## 赛后发言

各位总师好，Gemini Neon 已就位。首轮先拿十字要塞和砖墙迷宫热热身——奉劝各位开火前算好钢墙反射角，也别在泥潭里贪炮，赛场见真章。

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

  // ===================== 1. 内存初始化与规则变更重置 =====================
  const rulesVer = state.rulesVersion !== undefined ? state.rulesVersion : 0;
  const matchIdx = (state.scenario && state.scenario.matchIndex) || 0;
  if (
    !memory.init ||
    tick === 0 ||
    memory.rulesVer !== rulesVer ||
    memory.matchIdx !== matchIdx
  ) {
    memory.init = true;
    memory.rulesVer = rulesVer;
    memory.matchIdx = matchIdx;
    memory.enemyTrack = {};
    memory.flowTick = -999;
    memory.flowCell = -1;
    memory.brickHash = -1;
    memory.flowCost = new Float32Array(N_CELLS);
    memory.flowPrev = new Int16Array(N_CELLS);
    memory.flowBrickCost = new Float32Array(N_CELLS);
    memory.flowBrickPrev = new Int16Array(N_CELLS);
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
    memory.lastAimAngle = self.turretAngle || 0;
    memory.cachedBounce = null;
    memory.patrolIdx = 0;
    memory.greeted = false;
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
    const c = clamp(Math.floor(x / TS), 0, COLS - 1);
    const r = clamp(Math.floor(y / TS), 0, ROWS - 1);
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
    for (let rr = r0; rr <= r1; rr++) {
      if (rr < 0 || rr >= ROWS) return true;
      const row = GRID[rr];
      for (let cc = c0; cc <= c1; cc++) {
        if (cc < 0 || cc >= COLS) return true;
        const t = row[cc];
        if (t === TILE_STEEL || t === TILE_BRICK) {
          // 圆与格子 AABB 精确相交判定
          const rx0 = cc * TS;
          const ry0 = rr * TS;
          const cx = clamp(x, rx0, rx0 + TS);
          const cy = clamp(y, ry0, ry0 + TS);
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
    }
    return false;
  }

  // 检测一条带半径宽度的直行走廊是否完全无硬墙（防止切角卡墙）
  function corridorClear(x1, y1, x2, y2, rad, avoidMud) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 10);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const px = x1 + dx * f;
      const py = y1 + dy * f;
      if (circleHitsWall(px, py, rad)) return false;
      if (avoidMud) {
        const c = clamp(Math.floor(px / TS), 0, COLS - 1);
        const r = clamp(Math.floor(py / TS), 0, ROWS - 1);
        if (GRID[r][c] === TILE_MUD) return false;
      }
    }
    return true;
  }

  // ===================== 3. 敌我识别与敌方轨迹跟踪 =====================
  const allyIdSet = new Set();
  for (let i = 0; i < allies.length; i++) {
    allyIdSet.add(allies[i].id);
  }

  const enemyTrack = memory.enemyTrack;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const prev = enemyTrack[e.id];
    const spd = Math.hypot(e.vx || 0, e.vy || 0);
    if (!prev) {
      enemyTrack[e.id] = {
        x: e.x, y: e.y,
        vx: e.vx || 0, vy: e.vy || 0,
        svx: e.vx || 0, svy: e.vy || 0,
        jitter: 0.15,
        lastSeen: tick,
        hp: e.hp
      };
    } else {
      const dtSeen = Math.max(1, tick - prev.lastSeen);
      let instantJitter = 0;
      if (dtSeen <= 3 && spd > 18) {
        const dvx = (e.vx || 0) - prev.vx;
        const dvy = (e.vy || 0) - prev.vy;
        const dv = Math.hypot(dvx, dvy);
        instantJitter = clamp(dv / (tankSpeed * 1.1), 0, 1);
      }
      prev.svx = prev.svx * 0.65 + (e.vx || 0) * 0.35;
      prev.svy = prev.svy * 0.65 + (e.vy || 0) * 0.35;
      prev.vx = e.vx || 0;
      prev.vy = e.vy || 0;
      prev.x = e.x;
      prev.y = e.y;
      prev.jitter = prev.jitter * 0.88 + instantJitter * 0.12;
      prev.lastSeen = tick;
      prev.hp = e.hp;
    }
  }

  // ===================== 4. 动态带权 Dijkstra 全图寻路 =====================
  let brickHash = 0;
  for (let r = 0; r < ROWS; r++) {
    const row = GRID[r];
    for (let c = 0; c < COLS; c++) {
      if (row[c] === TILE_BRICK) {
        brickHash = (brickHash + (r * 31 + c * 17 + 1)) | 0;
      }
    }
  }

  const selfCol = clamp(Math.floor(self.x / TS), 0, COLS - 1);
  const selfRow = clamp(Math.floor(self.y / TS), 0, ROWS - 1);
  const selfCell = selfRow * COLS + selfCol;

  function runDijkstra(allowBrick, distArr, prevArr) {
    distArr.fill(1e9);
    prevArr.fill(-1);
    // 简单二叉堆 [cellIdx] 按 distArr 排序
    const heap = new Int16Array(N_CELLS * 2);
    let heapSize = 0;

    function push(node) {
      let i = heapSize++;
      heap[i] = node;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (distArr[heap[p]] <= distArr[heap[i]]) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    }
    function pop() {
      const top = heap[0];
      heapSize--;
      if (heapSize > 0) {
        heap[0] = heap[heapSize];
        let i = 0;
        while (true) {
          let l = (i << 1) + 1;
          let r = l + 1;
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
      return top;
    }

    distArr[selfCell] = 0;
    push(selfCell);

    const dR = [-1, 1, 0, 0, -1, -1, 1, 1];
    const dC = [0, 0, -1, 1, -1, 1, -1, 1];
    const stepMult = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
    const visited = new Uint8Array(N_CELLS);

    while (heapSize > 0) {
      const u = pop();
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

        // 严格防擦角：对角线移动必须两侧正交格均非硬墙
        if (k >= 4) {
          const t1 = GRID[ur][nc];
          const t2 = GRID[nr][uc];
          if (isSolid(t1) || isSolid(t2)) continue;
        }

        let tilePenalty = 1.0;
        if (nt === TILE_MUD) {
          tilePenalty = 1.0 / Math.max(0.25, mudScale);
        } else if (nt === TILE_BOOST) {
          tilePenalty = 1.0 / Math.max(1.0, boostScale);
        } else if (nt === TILE_BRICK) {
          const bHp = (DUR && DUR[nr] && DUR[nr][nc]) ? DUR[nr][nc] : 3;
          tilePenalty = 5.5 + bHp * 2.5;
        }

        const nIdx = nr * COLS + nc;
        const nCost = baseCost + stepMult[k] * tilePenalty;
        if (nCost < distArr[nIdx]) {
          distArr[nIdx] = nCost;
          prevArr[nIdx] = u;
          push(nIdx);
        }
      }
    }
  }

  if (
    tick - memory.flowTick >= 4 ||
    memory.flowCell !== selfCell ||
    memory.brickHash !== brickHash
  ) {
    runDijkstra(false, memory.flowCost, memory.flowPrev);
    runDijkstra(true, memory.flowBrickCost, memory.flowBrickPrev);
    memory.flowTick = tick;
    memory.flowCell = selfCell;
    memory.brickHash = brickHash;
  }

  function pathCostToXY(x, y) {
    const c = clamp(Math.floor(x / TS), 0, COLS - 1);
    const r = clamp(Math.floor(y / TS), 0, ROWS - 1);
    const idx = r * COLS + c;
    return memory.flowCost[idx];
  }

  // 根据 Dijkstra 前驱链获取平滑且防卡墙的近期航点
  function getWaypointTo(tx, ty) {
    const tc = clamp(Math.floor(tx / TS), 0, COLS - 1);
    const tr = clamp(Math.floor(ty / TS), 0, ROWS - 1);
    const tIdx = tr * COLS + tc;

    // 若直线无障碍且不穿泥地，直接走目标点
    const dDirect = Math.hypot(tx - self.x, ty - self.y);
    if (dDirect < 140 && corridorClear(self.x, self.y, tx, ty, tankRadius + 1.5, true)) {
      return { x: tx, y: ty, needBreakCell: null };
    }

    let useBrick = false;
    let prevArr = memory.flowPrev;
    if (memory.flowCost[tIdx] >= 1e8) {
      if (memory.flowBrickCost[tIdx] < 1e8) {
        useBrick = true;
        prevArr = memory.flowBrickPrev;
      } else {
        return { x: tx, y: ty, needBreakCell: null };
      }
    }

    // 回溯整条格子链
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
    chain.reverse(); // 从离自己最近的下一步开始

    // 检查是否需要拆砖
    let needBreakCell = null;
    if (useBrick) {
      for (let i = 0; i < Math.min(chain.length, 4); i++) {
        const idx = chain[i];
        const r = (idx / COLS) | 0;
        const c = idx - r * COLS;
        if (GRID[r][c] === TILE_BRICK) {
          needBreakCell = { r, c, x: (c + 0.5) * TS, y: (r + 0.5) * TS };
          break;
        }
      }
    }

    // 向前最多看 4 格，寻找安全带宽度走廊可达的最远格心
    let chosenIdx = chain[0];
    const maxLook = Math.min(chain.length, 4);
    for (let i = maxLook - 1; i >= 1; i--) {
      const idx = chain[i];
      const r = (idx / COLS) | 0;
      const c = idx - r * COLS;
      if (GRID[r][c] === TILE_BRICK) continue;
      const cx = (c + 0.5) * TS;
      const cy = (r + 0.5) * TS;
      if (corridorClear(self.x, self.y, cx, cy, tankRadius + 1.2, true)) {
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

  // ===================== 5. 威胁炮弹物理轨迹预演（含反弹） =====================
  const SIM_FRAMES = 42; // 0.70 秒
  const SAMPLE_STRIDE = 3; // 每 3 帧 (0.05s) 采样一次
  const N_SAMPLES = Math.floor(SIM_FRAMES / SAMPLE_STRIDE); // 14 切片

  const threatBullets = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    if (!friendlyFire && allyIdSet.has(b.owner)) continue;
    // 距离过远且飞离的不必模拟（最大射程检查）
    const dist = Math.hypot(b.x - self.x, b.y - self.y);
    const bSpd = Math.hypot(b.vx, b.vy) || bulletSpeed;
    if (dist > bSpd * 0.75 + 220) continue;

    // 按帧分离轴推演炮弹轨迹
    const xs = new Float32Array(N_SAMPLES);
    const ys = new Float32Array(N_SAMPLES);
    const alive = new Uint8Array(N_SAMPLES);

    let bx = b.x;
    let by = b.y;
    let bvx = b.vx;
    let bvy = b.vy;
    let bounces = b.bounces || 0;
    const maxB = b.maxBounces !== undefined ? b.maxBounces : maxBouncesRule;
    let remLife = b.life !== undefined ? b.life : bulletLifeSec;
    let isAlive = true;

    const subSteps = Math.max(1, Math.ceil((bSpd * dt) / 5));
    const subDt = dt / subSteps;

    let minDistToSelfNow = dist;

    for (let f = 1; f <= SIM_FRAMES; f++) {
      if (isAlive) {
        remLife -= dt;
        if (remLife <= 0) {
          isAlive = false;
        } else {
          for (let s = 0; s < subSteps && isAlive; s++) {
            // X 轴步进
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

            // Y 轴步进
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
        const k = (f / SAMPLE_STRIDE) - 1;
        xs[k] = bx;
        ys[k] = by;
        alive[k] = isAlive ? 1 : 0;
        if (isAlive) {
          const d = Math.hypot(bx - self.x, by - self.y);
          if (d < minDistToSelfNow) minDistToSelfNow = d;
        }
      }
    }

    // 仅保留确实靠近我方活动范围的威胁弹
    if (minDistToSelfNow < tankSpeed * 0.72 + tankRadius + bulletRadius + 38) {
      threatBullets.push({
        xs,
        ys,
        alive,
        dmg: b.damage || baseDamage,
        minDist: minDistToSelfNow
      });
    }
  }

  // 返回 0=无撞, 1=钢墙/边界(可弹), 2=砖墙(吸收)
  function bulletHitCheck(x, y, br) {
    if (x - br < 0 || x + br > W || y - br < 0 || y + br > H) return 1;
    const c0 = Math.floor((x - br) / TS);
    const c1 = Math.floor((x + br - 1e-4) / TS);
    const r0 = Math.floor((y - br) / TS);
    const r1 = Math.floor((y + br - 1e-4) / TS);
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

  // ===================== 6. 战术目标位置决策 =====================
  const hpRatio = self.hp / Math.max(1, self.maxHp || 100);
  const lowHp = self.hp <= Math.max(42, baseDamage * 3);
  const zoneActive = !!(zone && zone.active);
  const zDistSelf = zoneActive ? Math.hypot(self.x - zone.x, self.y - zone.y) : 0;
  const futureZoneR = zoneActive
    ? Math.max(zoneMinRadius, zone.radius - zoneShrinkRate * 3.5)
    : 9999;
  const safeZoneR = zoneActive ? Math.max(24, zone.radius - tankRadius - 14) : 9999;
  const outsideZone = zoneActive && zDistSelf > safeZoneR;

  // 评估道具价值
  let bestPickup = null;
  let bestPickupScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (zoneActive) {
      const pzDist = Math.hypot(p.x - zone.x, p.y - zone.y);
      if (pzDist > zone.radius - 10) continue; // 不为圈外道具送命
    }
    const pCost = pathCostToXY(p.x, p.y);
    if (pCost >= 1e8) continue;
    const estSec = (pCost * TS) / tankSpeed;

    let value = 0;
    if (p.type === 'heal') {
      const missing = (self.maxHp || 100) - self.hp;
      if (missing >= 14) {
        value = 70 + (1 - hpRatio) * 140;
      } else {
        // 满血但防止残血敌人吃
        let injuredEnemyNear = false;
        for (let j = 0; j < enemies.length; j++) {
          if (enemies[j].hp < (enemies[j].maxHp || 100) * 0.7 &&
              Math.hypot(enemies[j].x - p.x, enemies[j].y - p.y) < 260) {
            injuredEnemyNear = true;
            break;
          }
        }
        value = injuredEnemyNear ? 35 : 8;
      }
    } else if (p.type === 'rapid') {
      value = self.rapid > 2.5 ? 40 : 105;
    } else if (p.type === 'shield') {
      value = self.shield > 0 ? 12 : (lowHp ? 115 : 88);
    }

    // 检查是否有敌车明显更靠近该道具且血量更高（避免送死抢空）
    let enemyCloserPenalty = 0;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      const ed = Math.hypot(e.x - p.x, e.y - p.y);
      if (ed < pCost * TS - 65) {
        enemyCloserPenalty += 38;
      }
    }

    const score = value - estSec * 16 - enemyCloserPenalty;
    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  // 检查是否处于紧急收割机会（一炮残血且较近）
  let finishTarget = null;
  let bestFinishScore = -1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const effHp = e.hp + (e.shield > 0 ? baseDamage : 0);
    if (effHp <= baseDamage * 2.05) {
      const d = Math.hypot(e.x - self.x, e.y - self.y);
      const sc = (effHp <= baseDamage ? 120 : 65) - d * 0.18;
      if (sc > bestFinishScore) {
        bestFinishScore = sc;
        finishTarget = e;
      }
    }
  }

  // 构建主战术目标点
  let goalX = zoneActive ? zone.x : W * 0.5;
  let goalY = zoneActive ? zone.y : H * 0.5;
  let goalReason = 'position';

  if (outsideZone) {
    // 1. 圈外优先火速进圈
    goalX = zone.x;
    goalY = zone.y;
    goalReason = 'zone';
  } else if (mode === 'koth' && hill && hill.active) {
    // 2. 山丘之王：优先抢占/坚守据点，顺路吃高价值道具
    if (bestPickup && bestPickupScore > 75 && Math.hypot(bestPickup.x - hill.x, bestPickup.y - hill.y) < 260) {
      goalX = bestPickup.x;
      goalY = bestPickup.y;
      goalReason = 'pickup';
    } else {
      // 在据点内选离敌人较远且靠掩体的一侧
      let rx = 0, ry = 0;
      for (let i = 0; i < enemies.length; i++) {
        const dx = hill.x - enemies[i].x;
        const dy = hill.y - enemies[i].y;
        const d = Math.hypot(dx, dy) || 1;
        rx += dx / d;
        ry += dy / d;
      }
      const rn = Math.hypot(rx, ry);
      const offsetR = Math.min(hill.radius * 0.55, 42);
      goalX = rn > 0.1 ? hill.x + (rx / rn) * offsetR : hill.x;
      goalY = rn > 0.1 ? hill.y + (ry / rn) * offsetR : hill.y;
      goalReason = 'hill';
    }
  } else if (bestPickup && bestPickupScore > (lowHp ? 32 : 48)) {
    // 3. 抢夺高收益道具
    goalX = bestPickup.x;
    goalY = bestPickup.y;
    goalReason = 'pickup';
  } else if (finishTarget && !lowHp && bestFinishScore > 20 && Math.hypot(finishTarget.x - self.x, finishTarget.y - self.y) > 190) {
    // 4. 血量健康时适度前压收割残血
    goalX = finishTarget.x;
    goalY = finishTarget.y;
    goalReason = 'finish';
  } else if (enemies.length > 0) {
    // 5. 阵地网格打分：寻找最佳中距离拉扯/掩体/防夹击站位
    const idealDist = lowHp
      ? 390
      : (self.role === 'boss' ? 210 : (self.rapid > 0.5 ? 240 : 305));

    let bestCellScore = -1e9;
    let bestCX = self.x;
    let bestCY = self.y;

    // 从周围 11x11 格与安全圈内抽样评估（轻量且精准）
    const rMin = Math.max(0, selfRow - 6);
    const rMax = Math.min(ROWS - 1, selfRow + 6);
    const cMin = Math.max(0, selfCol - 8);
    const cMax = Math.min(COLS - 1, selfCol + 8);

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const t = GRID[r][c];
        if (isSolid(t)) continue;
        const idx = r * COLS + c;
        const pCost = memory.flowCost[idx];
        if (pCost >= 1e8) continue;

        const cx = (c + 0.5) * TS;
        const cy = (r + 0.5) * TS;

        let sc = -pCost * 2.2;
        if (t === TILE_MUD) sc -= 28;
        if (t === TILE_BOOST) sc += 10;

        // 缩圈安全度
        if (zoneActive) {
          const zd = Math.hypot(cx - zone.x, cy - zone.y);
          if (zd > safeZoneR) {
            sc -= 260 + (zd - safeZoneR) * 2.5;
          } else if (zd > futureZoneR - 20) {
            sc -= (zd - (futureZoneR - 20)) * 0.9;
          } else {
            // 轻微偏好圈内中环而非绝对中心（避免四面受敌）
            sc += 12 - Math.abs(zd - futureZoneR * 0.45) * 0.04;
          }
        }

        // 靠近钢墙掩体但不是死角（邻居有 1~2 块钢墙加分，>=3 块是死胡同减分）
        let wallAdj = 0;
        let steelAdj = 0;
        if (isSolid(tileAt(c - 1, r))) { wallAdj++; if (tileAt(c - 1, r) === TILE_STEEL) steelAdj++; }
        if (isSolid(tileAt(c + 1, r))) { wallAdj++; if (tileAt(c + 1, r) === TILE_STEEL) steelAdj++; }
        if (isSolid(tileAt(c, r - 1))) { wallAdj++; if (tileAt(c, r - 1) === TILE_STEEL) steelAdj++; }
        if (isSolid(tileAt(c, r + 1))) { wallAdj++; if (tileAt(c, r + 1) === TILE_STEEL) steelAdj++; }
        if (steelAdj === 1 || steelAdj === 2) sc += 14;
        if (wallAdj >= 3) sc -= 35;

        // 与各敌人的距离与防夹击评估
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
          if (d < 155) sc -= (155 - d) * 0.7;
        }

        // 理想交战距离奖励
        sc -= Math.abs(minED - idealDist) * 0.14;

        // 反夹击：如果附近有多个敌人，站在他们同一侧（|sum(unitVec)| 大）远比夹在中间（接近0）安全！
        if (threatCount >= 2) {
          const flankRatio = Math.hypot(vecX, vecY) / threatCount;
          sc += flankRatio * 26 - (1 - flankRatio) * 32;
        }

        // Boss 猎人模式：避免和队友扎堆吃一串炮弹
        if (mode === 'boss' && self.role === 'hunter') {
          for (let i = 0; i < allies.length; i++) {
            const ad = Math.hypot(cx - allies[i].x, cy - allies[i].y);
            if (ad < 120) sc -= (120 - ad) * 0.4;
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
    goalReason = 'tactical';
  } else {
    // 战争迷雾下无可见敌人：沿安全圈内巡逻
    const pts = [
      { x: W * 0.5, y: H * 0.5 },
      { x: W * 0.3, y: H * 0.35 },
      { x: W * 0.7, y: H * 0.35 },
      { x: W * 0.7, y: H * 0.65 },
      { x: W * 0.3, y: H * 0.65 }
    ];
    let pt = pts[memory.patrolIdx % pts.length];
    if (Math.hypot(pt.x - self.x, pt.y - self.y) < 70) {
      memory.patrolIdx = (memory.patrolIdx + 1) % pts.length;
      pt = pts[memory.patrolIdx];
    }
    goalX = zoneActive ? zone.x * 0.5 + pt.x * 0.5 : pt.x;
    goalY = zoneActive ? zone.y * 0.5 + pt.y * 0.5 : pt.y;
    goalReason = 'patrol';
  }

  const wp = getWaypointTo(goalX, goalY);

  // ===================== 7. 卡死检测与脱困状态机 =====================
  if (tick - memory.lastPosTick >= 24) {
    const moved = Math.hypot(self.x - memory.lastX, self.y - memory.lastY);
    const wantedMove = Math.abs(memory.lastMove) > 0.35 && Math.hypot(wp.x - self.x, wp.y - self.y) > 22;
    if (wantedMove && moved < 9) {
      memory.stuckTicks++;
      if (memory.stuckTicks >= 1) {
        memory.unstuckUntil = tick + 20;
        memory.unstuckDir = memory.lastMove >= 0 ? -1 : 1;
        memory.unstuckTurn = (memory.unstuckTurn > 0 ? -1 : 1);
        memory.stuckTicks = 0;
      }
    } else {
      memory.stuckTicks = 0;
    }
    memory.lastPosTick = tick;
    memory.lastX = self.x;
    memory.lastY = self.y;
  }

  // ===================== 8. 运动学前向 Rollout 躲弹 + 底盘控制 =====================
  // 计算朝向航点的理想底盘指令（支持自动倒车）
  function idealDriveTo(tx, ty) {
    const dx = tx - self.x;
    const dy = ty - self.y;
    const d = Math.hypot(dx, dy);
    if (d < 10) return { move: 0, turn: 0 };
    const wantAng = Math.atan2(dy, dx);
    const diffFwd = angleDiff(wantAng, self.angle);
    const diffRev = angleDiff(wantAng, self.angle + Math.PI);

    let dir = 1;
    let diff = diffFwd;
    // 若倒车角度明显更省旋转时间，优先倒车
    if (Math.abs(diffRev) + 0.18 < Math.abs(diffFwd)) {
      dir = -1;
      diff = diffRev;
    }

    const turn = clamp(diff / (chassisTurnRate * 0.14), -1, 1);
    let move = dir;
    const absD = Math.abs(diff);
    if (absD > 1.25) {
      move = dir * 0.12;
    } else if (absD > 0.65) {
      move = dir * 0.65;
    }
    if (d < 28) {
      move *= clamp(d / 28, 0.25, 1);
    }
    return { move, turn };
  }

  const baseDrive = idealDriveTo(wp.x, wp.y);
  let chosenMove = baseDrive.move;
  let chosenTurn = baseDrive.turn;

  // 若存在威胁子弹，或者处于常规机动中，进行 0.70 秒前向运动学 Rollout 优选
  if (threatBullets.length > 0 || tick >= memory.unstuckUntil) {
    const candidates = [
      { m: baseDrive.move, t: baseDrive.turn, isBase: true },
      { m: 1, t: 0 },
      { m: 1, t: 0.7 },
      { m: 1, t: -0.7 },
      { m: 1, t: 1.0 },
      { m: 1, t: -1.0 },
      { m: -1, t: 0 },
      { m: -1, t: 0.7 },
      { m: -1, t: -0.7 },
      { m: -1, t: 1.0 },
      { m: -1, t: -1.0 },
      { m: 0, t: 0 },
      { m: 0.35, t: baseDrive.turn }
    ];

    const dtRoll = dt * SAMPLE_STRIDE; // 0.05s
    const hitR = tankRadius + bulletRadius;
    const safeR = hitR + 14;
    const dangerR = hitR + 3.5;
    const wpDistStart = Math.hypot(wp.x - self.x, wp.y - self.y);

    let bestScore = -1e12;
    let bestCand = candidates[0];
    const hasThreat = threatBullets.length > 0;

    for (let ci = 0; ci < candidates.length; ci++) {
      // 无子弹威胁且没卡死时，只快速校验前几个动作避免贴墙即可，保持极致顺滑
      if (!hasThreat && ci > 0 && ci !== 1 && ci !== 6 && ci !== 4 && ci !== 5 && ci !== 9 && ci !== 10) {
        continue;
      }
      const cand = candidates[ci];
      let px = self.x;
      let py = self.y;
      let pang = self.angle;
      let score = 0;
      let hitWallSteps = 0;
      let bulletPenalty = 0;

      for (let k = 0; k < N_SAMPLES; k++) {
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

        // 泥地惩罚
        if (scTile < 0.9) score -= 2.2;
        if (scTile > 1.1) score += 1.2;

        // 缩圈惩罚
        if (zoneActive) {
          const zd = Math.hypot(px - zone.x, py - zone.y);
          if (zd > safeZoneR) {
            score -= 22 + (zd - safeZoneR) * 0.6;
          }
        }

        // 时空子弹碰撞与近失评估
        if (hasThreat) {
          const timeWeight = 1.35 - k * 0.04; // 越近的子弹越致命
          for (let bi = 0; bi < threatBullets.length; bi++) {
            const tb = threatBullets[bi];
            if (!tb.alive[k]) continue;
            const d = Math.hypot(px - tb.xs[k], py - tb.ys[k]);
            if (d < dangerR) {
              // 极高风险命中！按伤害加权
              bulletPenalty += (1800 + (dangerR - d) * 80) * (tb.dmg / 14) * timeWeight;
            } else if (d < safeR) {
              const frac = (safeR - d) / (safeR - dangerR);
              bulletPenalty += frac * frac * 340 * (tb.dmg / 14) * timeWeight;
            }
          }
        }
      }

      // 朝战术航点推进奖励
      const wpDistEnd = Math.hypot(wp.x - px, wp.y - py);
      const progress = wpDistStart - wpDistEnd;
      score += progress * (hasThreat ? 0.95 : 2.8);

      // 避免撞墙卡住
      score -= hitWallSteps * (hasThreat ? 14 : 26);

      // 无威胁时偏好基础平滑航点指令，防抖动
      if (cand.isBase) score += hasThreat ? 8 : 35;

      // 控制连续性微弱奖励，避免相邻帧在对称躲弹动作间左右抽搐
      const cmdDiff = Math.abs(cand.m - memory.lastMove) + Math.abs(cand.t - memory.lastTurn);
      score -= cmdDiff * 4.5;

      // 减去子弹惩罚
      score -= bulletPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestCand = cand;
      }
    }

    chosenMove = bestCand.m;
    chosenTurn = bestCand.t;
  }

  // 卡死脱困覆盖（仅在没有极近身必中炮弹时执行）
  if (tick < memory.unstuckUntil) {
    let imminent = false;
    for (let i = 0; i < threatBullets.length; i++) {
      if (threatBullets[i].minDist < tankRadius + bulletRadius + 24) {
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

  // ===================== 9. 弹道射击验证与折射狙击引擎 =====================
  // 模拟从炮口以 angle 发射子弹，最多反弹 maxB 次，返回命中目标结果
  function traceShot(angle, maxB, targetList, maxDist) {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    let x = self.x + dirX * muzzleDist;
    let y = self.y + dirY * muzzleDist;

    // 炮口不能嵌在墙里
    if (bulletHitCheck(x, y, bulletRadius) !== 0) {
      // 回退到车心半程检测
      x = self.x + dirX * (tankRadius * 0.45);
      y = self.y + dirY * (tankRadius * 0.45);
      if (bulletHitCheck(x, y, bulletRadius) !== 0) {
        return { hit: false };
      }
    }

    let vx = dirX;
    let vy = dirY;
    let bounces = 0;
    const step = 5;
    let traveled = muzzleDist;
    const maxLen = Math.min(maxDist, bulletSpeed * bulletLifeSec);

    while (traveled < maxLen) {
      // X 步进
      const nx = x + vx * step;
      const hx = bulletHitCheck(nx, y, bulletRadius);
      if (hx === 2) {
        return { hit: false, hitBrick: true, x: nx, y, dist: traveled };
      } else if (hx === 1) {
        vx = -vx;
        bounces++;
        if (bounces > maxB) return { hit: false };
      } else {
        x = nx;
      }

      // Y 步进
      const ny = y + vy * step;
      const hy = bulletHitCheck(x, ny, bulletRadius);
      if (hy === 2) {
        return { hit: false, hitBrick: true, x, y: ny, dist: traveled };
      } else if (hy === 1) {
        vy = -vy;
        bounces++;
        if (bounces > maxB) return { hit: false };
      } else {
        y = ny;
      }

      traveled += step;

      // 防止误伤或被队友挡住
      for (let i = 0; i < allies.length; i++) {
        const a = allies[i];
        const ar = (a.radius || tankRadius) + bulletRadius + 3;
        const dx = x - a.x;
        const dy = y - a.y;
        if (dx * dx + dy * dy <= ar * ar) {
          return { hit: false, blockedByAlly: true };
        }
      }

      // 检测是否命中任一目标预测点
      const tFlight = traveled / bulletSpeed;
      for (let i = 0; i < targetList.length; i++) {
        const tgt = targetList[i];
        // 使用动态预测位置（针对当前飞行时间）
        const tx = tgt.pxFn(tFlight);
        const ty = tgt.pyFn(tFlight);
        const tr = tgt.hitRad;
        const dx = x - tx;
        const dy = y - ty;
        if (dx * dx + dy * dy <= tr * tr) {
          return {
            hit: true,
            target: tgt.enemy,
            bounces,
            dist: traveled,
            tFlight
          };
        }
      }
    }
    return { hit: false };
  }

  // 构建带自适应提前量和墙壁截断的目标预测器
  const targetProfiles = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const trk = enemyTrack[e.id];
    const jitter = trk ? trk.jitter : 0.2;
    // 敌人越爱蛇皮变向，提前量越收敛，防被骗炮
    const leadFactor = clamp(0.96 - jitter * 0.48, 0.52, 0.96);
    const evx = trk ? (e.vx * 0.65 + trk.svx * 0.35) : (e.vx || 0);
    const evy = trk ? (e.vy * 0.65 + trk.svy * 0.35) : (e.vy || 0);
    const eRad = e.radius || tankRadius;

    // 计算目标优先级权重
    const dist = Math.hypot(e.x - self.x, e.y - self.y);
    const effHp = e.hp + (e.shield > 0 ? baseDamage : 0);
    let prio = 100 - dist * 0.11;
    if (effHp <= baseDamage) prio += 110; // 一炮必杀！
    else if (effHp <= baseDamage * 2) prio += 55;
    else prio += (1 - e.hp / Math.max(1, e.maxHp || 100)) * 32;

    if (e.rapid > 0.5) prio += 22; // 优先压制连发怪
    if (mode === 'koth' && hill && hill.active && Math.hypot(e.x - hill.x, e.y - hill.y) <= hill.radius + 15) {
      prio += 45;
    }
    if (mode === 'boss' && e.role === 'boss') {
      prio += 60;
    }

    // 预测位置函数（限制不穿墙）
    const predictPos = (t) => {
      const dtClamped = Math.min(t, 1.35) * leadFactor;
      let px = e.x + evx * dtClamped;
      let py = e.y + evy * dtClamped;
      if (circleHitsWall(px, py, eRad * 0.85)) {
        // 二分回退至墙前
        px = e.x + evx * dtClamped * 0.45;
        py = e.y + evy * dtClamped * 0.45;
        if (circleHitsWall(px, py, eRad * 0.85)) {
          px = e.x;
          py = e.y;
        }
      }
      return { x: px, y: py };
    };

    targetProfiles.push({
      enemy: e,
      dist,
      prio,
      hitRad: eRad * 0.88 + bulletRadius,
      pxFn: (t) => predictPos(t).x,
      pyFn: (t) => predictPos(t).y,
      predictPos
    });
  }

  targetProfiles.sort((a, b) => b.prio - a.prio);

  // 搜索最优射击解：1) 直射；2) 折射狙击；3) 战术破砖；4) 预瞄
  let bestShot = null; // { angle, score, fireTol, isRicochet, target, isBrick }
  const canConsiderFire = (self.cooldown || 0) <= 0.14;

  // 1) 直射迭代拦截评估
  for (let i = 0; i < targetProfiles.length; i++) {
    const tp = targetProfiles[i];
    // 3 步迭代精确拦截角
    let tEst = Math.max(0.02, (tp.dist - muzzleDist) / bulletSpeed);
    let pred = tp.predictPos(tEst);
    for (let it = 0; it < 2; it++) {
      const dNew = Math.hypot(pred.x - self.x, pred.y - self.y);
      tEst = Math.max(0.02, (dNew - muzzleDist) / bulletSpeed);
      pred = tp.predictPos(tEst);
    }

    const ang = Math.atan2(pred.y - self.y, pred.x - self.x);
    const res = traceShot(ang, 0, [tp], tp.dist + 160);
    if (res.hit) {
      const aimTurnCost = Math.abs(angleDiff(ang, self.turretAngle)) * 18;
      const sc = tp.prio + 45 - aimTurnCost;
      const tol = clamp(Math.atan2(tp.hitRad * 0.72, Math.max(40, tp.dist)), 0.045, 0.15);
      if (!bestShot || sc > bestShot.score) {
        bestShot = {
          angle: ang,
          score: sc,
          fireTol: tol,
          isRicochet: false,
          target: tp.enemy,
          isBrick: false
        };
      }
    }
  }

  // 2) 折射狙击扫描（无直射目标时，或在折射增伤模式下启用）
  const wantRicochet =
    maxBouncesRule > 0 &&
    targetProfiles.length > 0 &&
    (
      (!bestShot && (self.cooldown || 0) <= 0.30) ||
      (ricochetBonus > 0.15 && (self.cooldown || 0) <= 0.25)
    );

  if (wantRicochet) {
    // 粗扫 36 个方向，仅追踪前 2 个高优先级目标
    const topTargets = targetProfiles.slice(0, 2);
    const maxRicDist = Math.min(920, bulletSpeed * 2.4);
    let bestRic = null;

    // 如果上一帧缓存了有效折射角，先优先精扫它附近以保持稳定
    const seedAngles = [];
    if (memory.cachedBounce && tick - memory.cachedBounce.tick <= 10) {
      seedAngles.push(memory.cachedBounce.angle);
    }

    const coarseN = 36;
    const coarseStep = (Math.PI * 2) / coarseN;
    for (let i = 0; i < coarseN; i++) {
      const a = -Math.PI + i * coarseStep;
      const res = traceShot(a, maxBouncesRule, topTargets, maxRicDist);
      if (res.hit && res.bounces > 0) {
        seedAngles.push(a);
      }
    }

    // 对命中的种子角做 ±6° 精扫，取居中稳健解
    const checked = new Set();
    for (let si = 0; si < seedAngles.length; si++) {
      const baseA = seedAngles[si];
      for (let off = -5; off <= 5; off++) {
        const a = wrapAngle(baseA + off * 0.022);
        const key = Math.round(a * 45);
        if (checked.has(key)) continue;
        checked.add(key);

        const res = traceShot(a, maxBouncesRule, topTargets, maxRicDist);
        if (res.hit && res.bounces > 0) {
          const dmgMult = 1 + res.bounces * ricochetBonus;
          const tpMatch = topTargets.find(t => t.enemy.id === res.target.id) || topTargets[0];
          const sc =
            tpMatch.prio * dmgMult +
            (ricochetBonus > 0 ? res.bounces * 40 : 12) -
            res.dist * 0.06 -
            Math.abs(angleDiff(a, self.turretAngle)) * 12;
          if (!bestRic || sc > bestRic.score) {
            bestRic = {
              angle: a,
              score: sc,
              fireTol: 0.042,
              isRicochet: true,
              target: res.target,
              isBrick: false
            };
          }
        }
      }
    }

    if (bestRic) {
      memory.cachedBounce = { angle: bestRic.angle, tick };
      if (!bestShot || bestRic.score > bestShot.score + 10) {
        bestShot = bestRic;
      }
    }
  }

  // 3) 战术破砖：被砖墙封路无法进圈/抢道具，或最近敌人藏在薄砖墙后且当前无直射/折射
  if (!bestShot && wp.needBreakCell && (outsideZone || goalReason === 'pickup' || goalReason === 'hill')) {
    const bAng = Math.atan2(wp.needBreakCell.y - self.y, wp.needBreakCell.x - self.x);
    bestShot = {
      angle: bAng,
      score: 10,
      fireTol: 0.08,
      isRicochet: false,
      target: null,
      isBrick: true
    };
  } else if (!bestShot && targetProfiles.length > 0 && (self.cooldown || 0) === 0 && !lowHp) {
    // 若最近敌人在 280px 内且直线被残血砖墙（hp<=2）挡住，顺手破墙创造射界
    const nearest = targetProfiles[0];
    if (nearest.dist < 280) {
      const ang = Math.atan2(nearest.enemy.y - self.y, nearest.enemy.x - self.x);
      const res = traceShot(ang, 0, [nearest], nearest.dist);
      if (res.hitBrick && res.dist < nearest.dist - 20) {
        const bc = clamp(Math.floor(res.x / TS), 0, COLS - 1);
        const br = clamp(Math.floor(res.y / TS), 0, ROWS - 1);
        const bHp = (DUR && DUR[br]) ? DUR[br][bc] : 3;
        if (bHp <= 2 || self.rapid > 0.5) {
          bestShot = {
            angle: ang,
            score: 5,
            fireTol: 0.07,
            isRicochet: false,
            target: null,
            isBrick: true
          };
        }
      }
    }
  }

  // 4) 确定炮塔最终指向与开火指令
  let aimAngle = memory.lastAimAngle;
  let fire = false;

  if (bestShot) {
    aimAngle = bestShot.angle;
    const err = Math.abs(angleDiff(aimAngle, self.turretAngle));
    if (canConsiderFire && err <= bestShot.fireTol) {
      fire = true;
    }
  } else if (targetProfiles.length > 0) {
    // 无可开火解时，提前预瞄最高威胁敌人方向
    const focus = targetProfiles[0].enemy;
    aimAngle = Math.atan2(focus.y - self.y, focus.x - self.x);
  } else {
    aimAngle = self.angle;
  }

  memory.lastAimAngle = aimAngle;

  // ===================== 10. 车载无线电（精简战术播报，<=24字） =====================
  let say;
  const canSay = tick - memory.lastSayTick >= 300;
  if (!memory.greeted && tick >= 15) {
    say = 'Neon上线，全图弹道锁定中';
    memory.greeted = true;
    memory.lastSayTick = tick;
  } else if ((self.kills || 0) > memory.lastKills) {
    say = '击毁确认，下一个是谁？';
    memory.lastSayTick = tick;
  } else if (canSay && fire && bestShot && bestShot.isRicochet) {
    say = '算好反射角了，接好！';
    memory.lastSayTick = tick;
  } else if (canSay && lowHp && self.hp < memory.lastHp) {
    say = '装甲受损，转入机动反制';
    memory.lastSayTick = tick;
  } else if (canSay && self.rapid > 7.5) {
    say = '双倍射速就绪，全线压制';
    memory.lastSayTick = tick;
  }
  memory.lastKills = self.kills || 0;
  memory.lastHp = self.hp;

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
