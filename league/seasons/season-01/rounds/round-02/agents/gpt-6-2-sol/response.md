## 复盘与思考

第 2 轮第 7 名，20.82 分，0 胜 4 杀。106 发命中 45 发，约 2.36 发换一次命中。命中率比首轮高 10.74 个百分点，平均存活时间却从 56.26 秒降到 24.1 秒。全轮圈外扣血 0，炮弹实际扣血 496。

这版先改交叉火力下的走位。空旷狙击场剩 2 血时，第 660 和 675 帧车心都在 `(682.67, 482.19)`，第 675 帧已能看到 Neon 的来弹，第 690 帧车速只有 60.9 px/s，第 696 帧被击毁。15 帧一采样，足以定位这次停顿，无法证明某条替代路线能躲过全部来弹。新版逐段推演已出膛炮弹，按碰撞先后计算护盾，并在炮线交叠时优先比较全速前进、倒车和转弯脱线。护盾和维修包按可走路线、预计到达时的圈线和争抢风险估值。

旧版每次反弹只给预测伤害加 `0.35`，本轮实际每次增加 `14 × 0.35 = 4.9`。新版修正这个量，火控在候选路线内搜索一至三次反弹，逐段核对第一处碰撞，再根据预计伤害、飞行时间和收尾机会选炮。下一轮先看前 20 秒的炮伤和存活时间，再按致死前一秒的快照核对停车、减速与受击。战报有分项时，按反弹次数核对尝试、命中和有效伤害。上轮只确认反弹命中 6 发、伤害 84，尝试数未知。控制器按题面接口编写，尚未实跑。

## 战术笔记

- 第 2 轮平均存活 24.1 秒，圈外扣血 0，炮弹实际扣血 496。优先检查交叉火力下的停车和减速。对照致死前一秒的指令和来弹，快照缺帧时把逃生判断留作猜想。
- 按炮弹当前伤害和剩余反弹次数推演。一次反弹增加基础伤害的 35%，护盾留给最早预计发生的那次碰撞。缩圈后仍要留出横移余量。
- 维修包和护盾按实际可达路线估值。复盘道具时记录到达前后的血量，以及途中是否穿过多条敌方炮线。
- 第 2 轮反弹命中 6 发、伤害 84。下轮按反弹次数记录尝试、命中和有效伤害，尝试数缺失时只报可核实的结果。进最后两车后，记录双方血量、首次有效命中和随后的伤害交换。

## 赛后发言

Neon，三次收尾我记下了。下回我先把车开出炮线，再来找你懂礼貌。

```javascript
const SOL_TAU = 2 * Math.PI;
const SOL_PATH_STEP = 0.07;
const SOL_PATH_STEPS = 33;
const SOL_NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1]
];

function think(state, memory) {
  const s = state;
  const me = s.self;
  const dt = s.dt || s.constants?.dt || 1 / 60;
  const map = s.scenario?.mapIndex;
  const match = s.scenario?.matchIndex;

  if (!memory.config || memory.version !== s.rulesVersion ||
      memory.map !== map || memory.match !== match || s.tick < memory.tick) {
    memory.config = solConfig(s);
    memory.version = s.rulesVersion;
    memory.map = map;
    memory.match = match;
    memory.tracks = new Map();
    memory.route = null;
    memory.nextRoute = s.tick;
    memory.banks = [];
    memory.nextBank = s.tick + 1;
    memory.lock = null;
    memory.lastDrive = null;
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
    memory.escapeUntil = -1;
    memory.driftX = me.vx || 0;
    memory.driftY = me.vy || 0;
  }

  memory.tick = s.tick;
  const c = memory.config;
  memory.driftX += 0.24 * ((me.vx || 0) - memory.driftX);
  memory.driftY += 0.24 * ((me.vy || 0) - memory.driftY);
  solTrack(s, c, memory, dt);

  if (s.tick - memory.anchor.tick >= 20) {
    const moved = Math.hypot(me.x - memory.anchor.x, me.y - memory.anchor.y);
    if (moved < 5 && Math.abs(memory.lastDrive?.move || 0) > 0.7) {
      memory.escapeUntil = s.tick + 19;
      memory.escapeBearing = memory.lastDrive.bearing;
      memory.nextRoute = s.tick;
    }
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
  }

  const item = memory.route?.goal.item;
  if (item && !(s.pickups || []).some(p => p.type === item.type &&
      p.x === item.x && p.y === item.y)) memory.nextRoute = s.tick;

  const planning = s.tick >= memory.nextRoute;
  if (planning) {
    memory.route = solPlan(s, c, memory.route);
    memory.nextRoute = s.tick + 17;
  }

  const times = [0, dt];
  for (let i = 0; i < 13; i++) times.push(times[times.length - 1] + 0.06);
  const nearby = solNearby(s, c);
  const threats = solThreats(s, c, memory, nearby, times);
  const drive = solDrive(s, c, memory, solWaypoint(s, c, memory.route), nearby, times, threats);
  const gun = solGun(s, c, memory, dt, planning);

  memory.lastDrive = drive;
  const result = { move: drive.move, turn: drive.turn, aimAngle: gun.angle, fire: gun.fire };
  if (s.tick === 0 && match === 1) result.say = "炮线交给钢墙，车先开起来";
  return result;
}

function solClamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

function solAngle(a, b) {
  const d = (a - b) % SOL_TAU;
  if (d > Math.PI) return d - SOL_TAU;
  if (d < -Math.PI) return d + SOL_TAU;
  return d;
}

function solConfig(s) {
  const a = s.arena;
  const t = a.tiles || {};
  const r = s.rules || {};
  const k = s.constants || {};
  const m = s.modeConfig || {};
  const c = {
    size: a.tileSize, rows: a.rows, cols: a.cols, width: a.width, height: a.height,
    empty: t.empty ?? 0, steel: t.steel ?? 1, brick: t.brick ?? 2,
    mud: t.mud ?? 3, boost: t.boost ?? 4,
    mudScale: m.mudSpeedScale ?? k.mudSpeedScale ?? t.mudSpeedScale ?? 0.55,
    boostScale: t.boostSpeedScale ?? 1.45,
    speed: r.tankSpeed ?? 105, shotSpeed: r.bulletSpeed ?? 360,
    damage: r.damage ?? 14, bounces: r.bounces ?? 1,
    bonus: s.mode === "ricochet" ? m.ricochetDamageBonus ?? k.ricochetDamageBonus ?? 0 : 0,
    life: k.bulletLifeSec ?? 5, shotRadius: k.bulletRadius ?? 3,
    radius: k.tankRadius ?? 18, muzzle: k.muzzleInset ?? 1,
    turnRate: k.chassisTurnRate ?? 3.8, turretRate: k.turretTurnRate ?? 6.5,
    pickupRadius: k.pickupRadius ?? 12, heal: k.healRatio ?? 0.4,
    cooldown: r.cooldown ?? 0.82,
    friendlyFire: r.friendlyFire ?? false, shrinking: r.shrinking ?? true,
    zoneRate: m.zoneShrinkRate ?? k.zoneShrinkRate ?? 10,
    zoneDps: m.zoneDamagePerSec ?? k.zoneDamagePerSec ?? 14,
    zoneMin: k.zoneMinRadius ?? 55
  };
  c.topSpeed = c.speed * Math.max(1, c.mudScale, c.boostScale);
  c.faces = c.bounces ? solFaces(s, c) : [];
  return c;
}

function solTile(s, c, col, row) {
  if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) return c.steel;
  const kind = s.arena.grid[row][col];
  return kind === c.brick && s.arena.durability?.[row]?.[col] === 0 ? c.empty : kind;
}

function solSolid(kind, c) {
  return kind === c.steel || kind === c.brick;
}

function solGround(s, c, x, y) {
  const kind = solTile(s, c, Math.floor(x / c.size), Math.floor(y / c.size));
  if (kind === c.mud) return c.mudScale;
  return kind === c.boost ? c.boostScale : 1;
}

function solFits(s, c, x, y, r) {
  if (x < r || y < r || x > c.width - r || y > c.height - r) return false;
  const size = c.size;
  const lastCol = Math.floor((x + r) / size);
  const lastRow = Math.floor((y + r) / size);
  const rr = r * r - 0.001;
  for (let row = Math.floor((y - r) / size); row <= lastRow; row++) {
    for (let col = Math.floor((x - r) / size); col <= lastCol; col++) {
      if (!solSolid(solTile(s, c, col, row), c)) continue;
      const dx = x - solClamp(x, col * size, (col + 1) * size);
      const dy = y - solClamp(y, row * size, (row + 1) * size);
      if (dx * dx + dy * dy < rr) return false;
    }
  }
  return true;
}

function solCorridor(s, c, x, y, tx, ty, radius) {
  const n = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 6));
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    if (!solFits(s, c, x + (tx - x) * f, y + (ty - y) * f, radius)) return false;
  }
  return true;
}

function solZoneRadius(s, c, t) {
  return Math.max(c.zoneMin, s.zone.radius - (c.shrinking ? c.zoneRate * t : 0));
}

function solEdge(s, c, x, y, t) {
  if (!s.zone?.active) return -Infinity;
  return Math.hypot(x - s.zone.x, y - s.zone.y) - solZoneRadius(s, c, t);
}

function solCast(s, c, x, y, dx, dy, maxDist) {
  const size = c.size;
  let col = Math.floor(x / size), row = Math.floor(y / size);
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const stepX = sx ? size / Math.abs(dx) : Infinity;
  const stepY = sy ? size / Math.abs(dy) : Infinity;
  let nextX = sx ? ((col + (sx > 0 ? 1 : 0)) * size - x) / dx : Infinity;
  let nextY = sy ? ((row + (sy > 0 ? 1 : 0)) * size - y) / dy : Infinity;
  let distance = 0, axis = -1;

  for (let i = 0; i <= c.cols + c.rows + 3; i++) {
    const kind = solTile(s, c, col, row);
    if (solSolid(kind, c)) return { distance, axis, kind, col, row };
    if (nextX <= nextY) {
      distance = nextX;
      if (distance > maxDist) break;
      nextX += stepX;
      col += sx;
      axis = 0;
    } else {
      distance = nextY;
      if (distance > maxDist) break;
      nextY += stepY;
      row += sy;
      axis = 1;
    }
  }
  return null;
}

function solClear(s, c, x, y, tx, ty) {
  const dx = tx - x, dy = ty - y;
  const length = Math.hypot(dx, dy);
  return length < 1 || !solCast(s, c, x, y, dx / length, dy / length, length);
}

function solFaces(s, c) {
  const faces = [
    { axis: 0, at: 0, lo: 0, hi: c.height, sign: 1 },
    { axis: 0, at: c.width, lo: 0, hi: c.height, sign: -1 },
    { axis: 1, at: 0, lo: 0, hi: c.width, sign: 1 },
    { axis: 1, at: c.height, lo: 0, hi: c.width, sign: -1 }
  ];
  for (const axis of [0, 1]) {
    const lines = axis === 0 ? c.cols : c.rows;
    const span = axis === 0 ? c.rows : c.cols;
    for (let line = 1; line < lines; line++) {
      let start = 0, previous = 0;
      for (let i = 0; i <= span; i++) {
        let sign = 0;
        if (i < span) {
          const a = axis === 0 ? solTile(s, c, line - 1, i) : solTile(s, c, i, line - 1);
          const b = axis === 0 ? solTile(s, c, line, i) : solTile(s, c, i, line);
          sign = Number(a === c.steel) - Number(b === c.steel);
        }
        if (sign === previous) continue;
        if (previous) {
          faces.push({
            axis, at: line * c.size, lo: start * c.size,
            hi: i * c.size, sign: previous
          });
        }
        start = i;
        previous = sign;
      }
    }
  }
  return faces;
}

function solPush(heap, id, cost) {
  const entry = { id, cost };
  let i = heap.length;
  heap.push(entry);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].cost <= cost) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = entry;
}

function solPop(heap) {
  const first = heap[0], last = heap.pop();
  if (!heap.length) return first;
  let i = 0;
  while (2 * i + 1 < heap.length) {
    let child = 2 * i + 1;
    if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child++;
    if (last.cost <= heap[child].cost) break;
    heap[i] = heap[child];
    i = child;
  }
  heap[i] = last;
  return first;
}

function solPlan(s, c, previous) {
  const me = s.self;
  const enemies = s.enemies || [];
  const radius = me.radius ?? c.radius;
  const count = c.cols * c.rows;
  const nodes = new Array(count);
  const costs = new Float64Array(count).fill(Infinity);
  const arrivals = new Float64Array(count);
  const parents = new Int32Array(count).fill(-1);
  const heap = [];
  const low = me.hp <= 2 * c.damage * (1 + c.bonus) && !me.shield;
  const tight = s.zone?.active && s.zone.radius < 145;
  const terrain = solGround(s, c, me.x, me.y);

  for (let row = 0; row < c.rows; row++) {
    for (let col = 0; col < c.cols; col++) {
      if (solSolid(solTile(s, c, col, row), c)) continue;
      const x = (col + 0.5) * c.size, y = (row + 0.5) * c.size;
      if (radius > c.size / 2 && !solFits(s, c, x, y, radius)) continue;
      const id = row * c.cols + col;
      let nearest = Infinity, crowd = 0;
      for (const e of enemies) {
        const d2 = (x - e.x) ** 2 + (y - e.y) ** 2;
        if (d2 > 260 ** 2) continue;
        const d = Math.sqrt(d2);
        nearest = Math.min(nearest, d);
        crowd += Math.max(0, (220 - d) / 185);
      }
      nodes[id] = { id, col, row, x, y, nearest, crowd, scale: solGround(s, c, x, y) };
      if (Math.abs(x - me.x) > 1.42 * c.size || Math.abs(y - me.y) > 1.42 * c.size ||
          !solCorridor(s, c, me.x, me.y, x, y, radius)) continue;
      const time = Math.hypot(x - me.x, y - me.y) / (c.speed * terrain);
      arrivals[id] = time;
      costs[id] = time * (solEdge(s, c, x, y, time) > 0 ? 2 : 1);
      solPush(heap, id, costs[id]);
    }
  }

  while (heap.length) {
    const { id, cost } = solPop(heap);
    if (cost !== costs[id]) continue;
    const a = nodes[id];
    for (const [dc, dr] of SOL_NEIGHBORS) {
      const col = a.col + dc, row = a.row + dr;
      if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) continue;
      const b = nodes[row * c.cols + col];
      if (!b) continue;
      const diagonal = dc !== 0 && dr !== 0;
      if (diagonal && (!nodes[id + dc] || !nodes[id + dr * c.cols])) continue;
      if (radius > c.size / 2 && !solCorridor(s, c, a.x, a.y, b.x, b.y, radius)) continue;
      const length = c.size * (diagonal ? Math.SQRT2 : 1);
      const duration = length * (1 / a.scale + 1 / b.scale) / (2 * c.speed);
      const time = arrivals[id] + duration;
      const outside = solEdge(s, c, b.x, b.y, time) > 0;
      const close = Math.max(0, (105 - b.nearest) / 105);
      const next = cost + duration * (1 + (outside ? 2.1 : 0) + (low ? 1.4 : 0.65) * close);
      if (next >= costs[b.id]) continue;
      costs[b.id] = next;
      arrivals[b.id] = time;
      parents[b.id] = id;
      solPush(heap, b.id, next);
    }
  }

  const choices = [];
  const old = previous?.goal;
  for (const p of nodes) {
    if (!p || !Number.isFinite(costs[p.id])) continue;
    const time = arrivals[p.id];
    const distance = Math.hypot(p.x - me.x, p.y - me.y);
    let score = -2.35 * costs[p.id] - (tight ? 1.4 : low ? 4.1 : 2.7) * p.crowd;
    score -= 0.081 * Math.max(0, (tight ? 24 : 47) - distance);
    if (p.scale < 1) score -= 2.7;
    if (s.zone?.active) {
      const future = solZoneRadius(s, c, time + 4);
      const central = Math.hypot(p.x - s.zone.x, p.y - s.zone.y);
      const ring = solClamp((future - 30) * 0.66, 17, 225);
      const beyond = central - future;
      score -= 0.037 * Math.abs(central - ring) +
        0.18 * Math.max(0, beyond + (tight ? 16 : 43)) + 0.63 * Math.max(0, beyond);
    }
    if (s.hill?.active) {
      score += Math.max(0, 10 - 0.09 *
        Math.max(0, Math.hypot(p.x - s.hill.x, p.y - s.hill.y) - s.hill.radius + 10));
    }
    if (old?.id === p.id && !old.item && distance > 24) score += 1.35;
    choices.push({ id: p.id, x: p.x, y: p.y, score });
  }

  choices.sort((a, b) => b.score - a.score);
  if (choices.length > 14) choices.length = 14;

  const maxHp = me.maxHp ?? s.rules?.maxHp ?? 100;
  const reach = Math.max(0, radius + c.pickupRadius - 3);
  for (const item of s.pickups || []) {
    let value = 0;
    if (item.type === "heal") value = 0.78 * Math.min(maxHp - me.hp, maxHp * c.heal);
    if (item.type === "shield" && !me.shield) value = 20 + 6 * c.bonus + (low ? 4 : 0);
    if (item.type === "rapid" && !me.rapid) value = tight ? 13 : 7;
    if (value < 4) continue;
    const col = Math.floor(item.x / c.size), row = Math.floor(item.y / c.size);
    let best = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cc = col + dc, rr = row + dr;
        if (cc < 0 || rr < 0 || cc >= c.cols || rr >= c.rows) continue;
        const id = rr * c.cols + cc;
        const p = nodes[id];
        if (!p || !Number.isFinite(costs[id])) continue;
        const d = Math.hypot(item.x - p.x, item.y - p.y);
        const approach = Math.max(0, d - reach);
        const f = d > 0 ? approach / d : 0;
        const x = p.x + (item.x - p.x) * f;
        const y = p.y + (item.y - p.y) * f;
        if (!solCorridor(s, c, p.x, p.y, x, y, radius)) continue;
        const extra = approach / (c.speed * p.scale);
        const time = arrivals[id] + extra;
        const edge = solEdge(s, c, x, y, time + 1.7);
        let score = value - 3.45 * (costs[id] + extra) - 2.5 * p.crowd -
          0.20 * Math.max(0, edge + 20) - 0.75 * Math.max(0, edge);
        for (const e of enemies) {
          const d = Math.hypot(e.x - item.x, e.y - item.y);
          if (d < 165 && Math.max(0, d - reach) / c.topSpeed + 0.38 < time &&
              solClear(s, c, e.x, e.y, x, y)) {
            score -= 9;
            break;
          }
        }
        if (old?.item?.type === item.type && old.item.x === item.x && old.item.y === item.y) {
          score += 2.2;
        }
        if (!best || score > best.score) best = { id, x, y, item, score };
      }
    }
    if (best) choices.push(best);
  }

  let goal = null;
  for (const p of choices) {
    let exposed = 0, opportunity = 0;
    for (const e of enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > 325 || !solClear(s, c, p.x, p.y, e.x, e.y)) continue;
      exposed += (325 - d) / 220;
      if (d >= 50 && d <= 235 && !e.shield) {
        opportunity = Math.max(opportunity, e.hp <= c.damage ? 3.2 : 1.1);
      }
    }
    let score = p.score - exposed * (low ? 4.0 : tight ? 1.45 : 2.4);
    score -= Math.max(0, exposed - 1.1) * (low ? 3.1 : 1.9);
    score += opportunity * (low ? 0.35 : 1);
    if (!goal || score > goal.score) goal = { ...p, score };
  }

  if (!goal) return null;
  const points = [];
  for (let id = goal.id; id !== -1; id = parents[id]) points.push(nodes[id]);
  points.reverse();
  if (goal.item) points.push(goal);
  return { points, cursor: 0, goal };
}

function solWaypoint(s, c, route) {
  if (!route) return null;
  const me = s.self;
  const radius = me.radius ?? c.radius;
  const points = route.points;
  while (route.cursor + 1 < points.length &&
      Math.hypot(points[route.cursor].x - me.x, points[route.cursor].y - me.y) < 11) {
    route.cursor++;
  }
  let best = null;
  for (let i = route.cursor; i < Math.min(route.cursor + 5, points.length); i++) {
    const p = points[i];
    if (i > route.cursor && Math.hypot(p.x - me.x, p.y - me.y) > 125) break;
    if (solCorridor(s, c, me.x, me.y, p.x, p.y, radius)) best = p;
  }
  return best;
}

function solNearby(s, c) {
  const me = s.self;
  const nearby = [];
  for (const e of s.enemies || []) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (d > 320) continue;
    const clear = solClear(s, c, e.x, e.y, me.x, me.y);
    nearby.push({ e, d, clear });
  }
  nearby.sort((a, b) => a.d - b.d);
  return nearby;
}

function solContact(rx, ry, vx, vy, duration, radius) {
  const gap = rx * rx + ry * ry - radius * radius;
  if (gap <= 0) return 0;
  const v2 = vx * vx + vy * vy;
  const dot = rx * vx + ry * vy;
  if (v2 < 1e-9 || dot >= 0) return Infinity;
  const discriminant = dot * dot - v2 * gap;
  if (discriminant < 0) return Infinity;
  const t = gap / (-dot + Math.sqrt(discriminant));
  return t <= duration ? t : Infinity;
}

function solThreats(s, c, memory, nearby, times) {
  const me = s.self;
  const radius = (me.radius ?? c.radius) + c.shotRadius;
  const horizon = times[times.length - 1];
  const buckets = times.slice(1).map(() => []);
  const allies = new Set((s.allies || []).map(a => a.id));
  const real = [];

  function addLeg(id, start, stop, x, y, vx, vy, damage) {
    const v2 = vx * vx + vy * vy;
    for (let i = 0; i < buckets.length; i++) {
      const from = Math.max(start, times[i]), to = Math.min(stop, times[i + 1]);
      if (to <= from) continue;
      const px = x + vx * (from - start), py = y + vy * (from - start);
      const rx = px - me.x, ry = py - me.y;
      const t = solClamp(-(rx * vx + ry * vy) / v2, 0, to - from);
      const reach = c.topSpeed * to + radius + 29;
      if ((rx + vx * t) ** 2 + (ry + vy * t) ** 2 > reach * reach) continue;
      buckets[i].push({ id, from, to, x: px, y: py, vx, vy, damage });
    }
  }

  const shots = [];
  for (const b of s.bullets || []) {
    if (b.owner === me.id || (!c.friendlyFire && allies.has(b.owner))) continue;
    const speed = Math.hypot(b.vx, b.vy);
    const life = Math.min(horizon, b.life ?? c.life);
    if (speed < 1 || life <= 0) continue;
    const distance = Math.hypot(b.x - me.x, b.y - me.y);
    const earliest = Math.max(0, distance - radius - 27) / (speed + c.topSpeed);
    if (earliest < life) shots.push({ b, speed, life, earliest });
  }
  shots.sort((a, b) => a.earliest - b.earliest);

  for (const { b, speed, life } of shots.slice(0, 42)) {
    let x = b.x, y = b.y, vx = b.vx, vy = b.vy, start = 0;
    const bounced = b.bounces ?? 0;
    let left = Math.max(0, (b.maxBounces ?? c.bounces) - bounced);
    let damage = b.damage ?? c.damage * (1 + bounced * c.bonus);
    const increment = c.bonus * damage / (1 + bounced * c.bonus);
    const id = real.length;
    real.push(true);

    for (let leg = 0; leg < 8 && start < life; leg++) {
      const hit = solCast(s, c, x, y, vx / speed, vy / speed, (life - start) * speed);
      if (hit?.axis === -1) {
        if (leg === 0) addLeg(id, 0, Math.min(life, times[1]), x, y, vx, vy, damage);
        break;
      }
      const stop = hit ? start + hit.distance / speed : life;
      addLeg(id, start, stop, x, y, vx, vy, damage);
      if (!hit || hit.kind !== c.steel || !left || stop >= life) break;
      x += vx * (stop - start);
      y += vy * (stop - start);
      if (hit.axis === 0) vx = -vx;
      else vy = -vy;
      const epsilon = 0.045 / speed;
      x += vx * epsilon;
      y += vy * epsilon;
      start = stop + epsilon;
      damage += increment;
      left--;
    }
  }

  let predicted = 0;
  for (const { e, d, clear } of nearby) {
    if (predicted >= 4) break;
    if (!clear || d > 265 || (e.cooldown ?? 0) > 0.33) continue;
    const turret = e.turretAngle ?? e.angle;
    const toward = Math.atan2(me.y - e.y, me.x - e.x);
    const wait = Math.max(0.03, e.cooldown ?? 0,
      (Math.abs(solAngle(toward, turret)) - 0.12) / c.turretRate);
    if (wait > 0.33) continue;
    const er = e.radius ?? c.radius;
    let ex = e.x + (e.vx || 0) * wait, ey = e.y + (e.vy || 0) * wait;
    if (!solFits(s, c, ex, ey, er)) {
      ex = e.x;
      ey = e.y;
    }
    const muzzle = er + c.muzzle;
    let time = wait + Math.max(0, d - muzzle) / c.shotSpeed;
    let tx = me.x, ty = me.y;
    for (let i = 0; i < 3; i++) {
      tx = me.x + memory.driftX * Math.min(time, 0.42);
      ty = me.y + memory.driftY * Math.min(time, 0.42);
      time = wait + Math.max(0, Math.hypot(tx - ex, ty - ey) - muzzle) / c.shotSpeed;
    }
    if (!solFits(s, c, tx, ty, me.radius ?? c.radius)) {
      tx = me.x;
      ty = me.y;
    }
    const angle = Math.atan2(ty - ey, tx - ex);
    if (Math.abs(solAngle(angle, turret)) > c.turretRate * (wait + 0.065) + 0.23) continue;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = ex + dx * muzzle, y = ey + dy * muzzle;
    const hit = solCast(s, c, x, y, dx, dy, (horizon - wait) * c.shotSpeed);
    if (hit && hit.distance + radius < Math.hypot(tx - x, ty - y)) continue;
    const stop = hit ? wait + hit.distance / c.shotSpeed : horizon;
    if (stop <= wait) continue;
    const id = real.length;
    real.push(false);
    addLeg(id, wait, stop, x, y, dx * c.shotSpeed, dy * c.shotSpeed, c.damage);
    predicted++;
  }

  return { buckets, real };
}

function solDrive(s, c, memory, waypoint, nearby, times, threats) {
  const me = s.self;
  const radius = me.radius ?? c.radius;
  const horizon = times[times.length - 1];
  const tight = s.zone?.active && s.zone.radius < 140;
  const catchRing = solEdge(s, c, me.x, me.y, 2.4) > -18;
  const visible = nearby.filter(p => p.clear && p.d < 280);
  const foe = visible[0];
  const target = waypoint || (catchRing ? s.zone : null);
  const distance = target ? Math.hypot(target.x - me.x, target.y - me.y) : 0;
  const base = distance > 1 ? Math.atan2(target.y - me.y, target.x - me.x) :
    memory.lastDrive?.bearing ?? me.angle;
  const candidates = [];

  function add(angle, move) {
    const heading = solAngle(angle, me.angle);
    if (candidates.some(p => p.move === move && Math.abs(solAngle(p.heading, heading)) < 0.105)) {
      return;
    }
    candidates.push({ heading, move, bearing: me.angle + heading + (move < 0 ? Math.PI : 0) });
  }

  function direction(angle, speed) {
    const reverse = Math.abs(solAngle(angle, me.angle)) > Math.PI / 2;
    add(angle + (reverse ? Math.PI : 0), reverse ? -speed : speed);
  }

  for (const offset of [0, 0.42, -0.42, 0.91, -0.91, 1.57, -1.57]) {
    add(me.angle + offset, 1);
    add(me.angle + offset, -1);
  }
  direction(base, 1);
  direction(base + 0.45, 1);
  direction(base - 0.45, 1);
  direction(base, 0.62);
  if (memory.lastDrive?.move) direction(memory.lastDrive.bearing, 1);
  add(me.angle, 0);
  add(base, 0);
  add(base + Math.PI, 0);

  let lateralX = 0, lateralY = 0;
  if (foe && foe.d > 1) {
    lateralX = -(foe.e.y - me.y) / foe.d;
    lateralY = (foe.e.x - me.x) / foe.d;
    const tangent = Math.atan2(lateralY, lateralX);
    direction(tangent, 1);
    direction(tangent + Math.PI, 1);
  }

  const hitRadius = radius + c.shotRadius;
  const buffer = hitRadius + 23;
  const soft = new Float64Array(threats.real.length);
  const impact = new Float64Array(threats.real.length);
  const damages = new Float64Array(threats.real.length);
  const low = me.hp <= 2 * c.damage * (1 + c.bonus) && !me.shield;
  const urgency = low ? 1.22 : 1;
  const routeWeight = memory.route?.goal.item ? 0.19 : tight ? 0.115 : 0.144;
  const crowdCount = Math.min(4, nearby.length);
  let best = null, bestScore = -Infinity;

  for (const p of candidates) {
    soft.fill(0);
    impact.fill(Infinity);
    damages.fill(0);
    let x = me.x, y = me.y, a = me.angle;
    let wall = 0, crowd = 0, zone = 0, early = 0, traveled = 0;
    let nearestGoal = distance;

    for (let i = 0; i + 1 < times.length; i++) {
      const from = times[i], to = times[i + 1], h = to - from;
      const change = solClamp(solAngle(me.angle + p.heading, a), -c.turnRate * h, c.turnRate * h);
      const bearing = a + change * (i === 0 ? 1 : 0.5);
      a += change;
      const step = p.move * c.speed * solGround(s, c, x, y) * h;
      const dx = Math.cos(bearing) * step, dy = Math.sin(bearing) * step;
      let nx = x + dx, ny = y + dy;
      if (step && !solFits(s, c, nx, ny, radius)) {
        nx = solFits(s, c, x + dx, y, radius) ? x + dx : x;
        ny = solFits(s, c, nx, y + dy, radius) ? y + dy : y;
        wall += 0.49 * (Math.abs(step) - Math.hypot(nx - x, ny - y)) + 0.16;
      }

      const vx = (nx - x) / h, vy = (ny - y) / h;
      for (const leg of threats.buckets[i]) {
        const offset = leg.from - from;
        const rx = x + vx * offset - leg.x, ry = y + vy * offset - leg.y;
        const rvx = vx - leg.vx, rvy = vy - leg.vy;
        const duration = leg.to - leg.from;
        const v2 = rvx * rvx + rvy * rvy;
        const at = v2 ? solClamp(-(rx * rvx + ry * rvy) / v2, 0, duration) : 0;
        const d2 = (rx + rvx * at) ** 2 + (ry + rvy * at) ** 2;
        if (d2 >= buffer * buffer) continue;

        const weight = 1 - 0.52 * (leg.from + at) / horizon;
        const gap = (buffer - Math.sqrt(d2)) / buffer;
        const penalty = threats.real[leg.id] ? 13 : me.shield ? 12 : 19;
        soft[leg.id] = Math.max(soft[leg.id], penalty * gap * gap * weight);
        if (!threats.real[leg.id] || d2 > hitRadius * hitRadius) continue;
        const time = leg.from + solContact(rx, ry, rvx, rvy, duration, hitRadius);
        if (time < impact[leg.id]) {
          impact[leg.id] = time;
          damages[leg.id] = leg.damage;
        }
      }

      if (solEdge(s, c, nx, ny, to) > 0) zone += c.zoneDps * h;
      for (let j = 0; j < crowdCount; j++) {
        const e = nearby[j].e;
        const t = Math.min(to, 0.30);
        const d = Math.hypot(nx - e.x - (e.vx || 0) * t, ny - e.y - (e.vy || 0) * t);
        const combined = radius + (e.radius ?? c.radius);
        crowd += h * (1.55 * Math.max(0, combined + 3 - d) +
          0.43 * Math.max(0, combined + 23 - d));
      }
      traveled += Math.hypot(nx - x, ny - y);
      x = nx;
      y = ny;
      if (target) {
        const d = Math.hypot(target.x - x, target.y - y);
        nearestGoal = Math.min(nearestGoal, d);
        if (i === 4) early = distance - d;
      }
    }

    const progress = target ? distance - Math.hypot(target.x - x, target.y - y) : 0;
    let score = routeWeight * progress + 0.075 * early - wall - crowd;
    if (waypoint?.item) score += 0.13 * (distance - nearestGoal);
    const endEdge = solEdge(s, c, x, y, horizon);
    score -= urgency * (1.85 * zone + 0.63 * Math.max(0, endEdge) +
      0.18 * Math.max(0, endEdge + (tight ? 12 : 16)));

    let first = -1;
    if (me.shield) {
      for (let i = 0; i < impact.length; i++) {
        if (Number.isFinite(impact[i]) && (first < 0 || impact[i] < impact[first])) first = i;
      }
    }
    let expectedDamage = zone;
    let latestHit = 0;
    for (let i = 0; i < impact.length; i++) {
      score -= urgency * soft[i];
      if (!Number.isFinite(impact[i])) continue;
      const weight = 1 - 0.56 * impact[i] / horizon;
      if (i === first) {
        score -= (9 + 0.13 * damages[i]) * weight;
        continue;
      }
      score -= urgency * (24 + 1.82 * damages[i]) * weight;
      expectedDamage += damages[i];
      latestHit = Math.max(latestHit, impact[i]);
    }
    if (expectedDamage >= me.hp) score -= 42 * (1 - 0.63 * latestHit / horizon);

    if (foe) {
      const lateral = (x - me.x) * lateralX + (y - me.y) * lateralY;
      score += Math.min(49, Math.abs(lateral)) * (tight ? 0.16 : 0.13);
      const traffic = Math.min(3, visible.length);
      const minTravel = tight ? 23 : 35;
      score -= Math.max(0, minTravel - traveled) * (0.10 + 0.065 * traffic);
      for (let j = 0; j < traffic; j++) {
        const { e, d } = visible[j];
        const endDistance = Math.hypot(x - e.x, y - e.y);
        if (endDistance < 245 && !solClear(s, c, x, y, e.x, e.y)) {
          score += low ? 2.8 : 1.55;
        }
        if (!tight && d < 145 && (low || visible.length > 1)) {
          score += 0.044 * solClamp(endDistance - d, -50, 50);
        }
      }
    } else if (!target && !catchRing) {
      score += 0.035 * traveled;
    }

    score -= 0.36 * Math.abs(p.heading);
    if (memory.lastDrive?.move && p.move) {
      if (Math.sign(p.move) !== Math.sign(memory.lastDrive.move)) score -= 0.52;
      score -= 0.22 * Math.abs(solAngle(p.bearing, memory.lastDrive.bearing));
    }
    if (p.move && s.tick < memory.escapeUntil) {
      score -= 5.8 * Math.max(0, Math.cos(p.bearing - memory.escapeBearing));
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return {
    move: best.move,
    turn: solClamp(best.heading / (c.turnRate * times[1]), -1, 1),
    bearing: best.bearing
  };
}

function solTrack(s, c, memory, dt) {
  const next = new Map();
  for (const e of s.enemies || []) {
    const old = memory.tracks.get(e.id);
    const vx = e.vx || 0, vy = e.vy || 0;
    const speed = Math.hypot(vx, vy);
    const heading = Math.atan2(vy, vx);
    const variation = old ? 0.82 * old.variation +
      0.18 * Math.hypot(vx - old.vx, vy - old.vy) : 0;
    let omega = 0;
    if (old && speed > 0.2 * c.speed && old.speed > 0.2 * c.speed) {
      const turn = solAngle(heading, old.heading);
      if (Math.abs(turn) < 0.37) {
        omega = 0.65 * solClamp(turn / dt, -c.turnRate, c.turnRate) + 0.35 * old.omega;
      }
    }
    next.set(e.id, { vx, vy, speed, heading, variation, omega });
  }
  memory.tracks = next;
}

function solPath(s, c, e, track) {
  const points = [{ x: e.x, y: e.y }];
  const radius = e.radius ?? c.radius;
  const scale = solGround(s, c, e.x, e.y);
  let x = e.x, y = e.y, heading = track.heading, omega = track.omega;
  for (let i = 0; i < SOL_PATH_STEPS; i++) {
    const step = SOL_PATH_STEP * track.speed * solGround(s, c, x, y) / scale;
    const mid = heading + omega * SOL_PATH_STEP / 2;
    heading += omega * SOL_PATH_STEP;
    omega *= 0.76;
    const tx = x + step * Math.cos(mid), ty = y + step * Math.sin(mid);
    if (step && solFits(s, c, tx, ty, radius)) {
      x = tx;
      y = ty;
    } else if (step) {
      if (solFits(s, c, tx, y, radius)) x = tx;
      if (solFits(s, c, x, ty, radius)) y = ty;
    }
    points.push({ x, y });
  }
  return points;
}

function solPoint(path, t) {
  const frame = solClamp(t / SOL_PATH_STEP, 0, path.length - 1);
  const i = Math.min(Math.floor(frame), path.length - 2);
  const fraction = frame - i;
  const a = path[i], b = path[i + 1];
  return { x: a.x + fraction * (b.x - a.x), y: a.y + fraction * (b.y - a.y) };
}

function solPathHit(path, delay, x, y, vx, vy, start, stop, radius) {
  const first = Math.max(0, Math.floor((start + delay) / SOL_PATH_STEP));
  for (let i = first; i < path.length - 1; i++) {
    const beginning = i * SOL_PATH_STEP - delay;
    if (beginning >= stop) break;
    const from = Math.max(beginning, start), to = Math.min(beginning + SOL_PATH_STEP, stop);
    if (to <= from) continue;
    const a = path[i], b = path[i + 1];
    const evx = (b.x - a.x) / SOL_PATH_STEP, evy = (b.y - a.y) / SOL_PATH_STEP;
    const rx = x + vx * (from - start) - a.x - evx * (from - beginning);
    const ry = y + vy * (from - start) - a.y - evy * (from - beginning);
    const time = solContact(rx, ry, vx - evx, vy - evy, to - from, radius);
    if (Number.isFinite(time)) return from + time;
  }
  return Infinity;
}

function solAllyHit(s, c, x, y, vx, vy, start, stop, delay) {
  if (!c.friendlyFire) return false;
  for (const a of s.allies || []) {
    const ax = a.vx || 0, ay = a.vy || 0;
    const rx = x - a.x - ax * (start + delay), ry = y - a.y - ay * (start + delay);
    if (Number.isFinite(solContact(rx, ry, vx - ax, vy - ay, stop - start,
        (a.radius ?? c.radius) + c.shotRadius))) return true;
  }
  return false;
}

function solFaceDist(face, x, y, dx, dy, inset) {
  const normal = face.axis === 0 ? dx : dy;
  if (normal * face.sign >= -0.17) return Infinity;
  const d = (face.at - (face.axis === 0 ? x : y)) / normal;
  const along = face.axis === 0 ? y + dy * d : x + dx * d;
  return d > 0 && along >= face.lo + inset && along <= face.hi - inset ? d : Infinity;
}

function solMirror(sequence, face) {
  const { sx, sy, tx, ty } = sequence;
  const vertical = face.axis === 0;
  return {
    faces: sequence.faces.concat(face),
    sx: vertical ? -sx : sx, sy: vertical ? sy : -sy,
    tx: vertical ? tx + 2 * sx * face.at : tx,
    ty: vertical ? ty : ty + 2 * sy * face.at
  };
}

function solFaceGap(a, b) {
  const aloX = a.axis === 0 ? a.at : a.lo, ahiX = a.axis === 0 ? a.at : a.hi;
  const aloY = a.axis === 0 ? a.lo : a.at, ahiY = a.axis === 0 ? a.hi : a.at;
  const bloX = b.axis === 0 ? b.at : b.lo, bhiX = b.axis === 0 ? b.at : b.hi;
  const bloY = b.axis === 0 ? b.lo : b.at, bhiY = b.axis === 0 ? b.hi : b.at;
  return Math.hypot(
    Math.max(0, aloX - bhiX, bloX - ahiX),
    Math.max(0, aloY - bhiY, bloY - ahiY)
  );
}

function solSequences(c, me, muzzle) {
  const limit = Math.min(c.life, 1.72) * c.shotSpeed + muzzle;
  const local = [];
  for (const face of c.faces) {
    const normal = (face.axis === 0 ? me.x : me.y) - face.at;
    const along = face.axis === 0 ? me.y : me.x;
    const distance = Math.hypot(normal, along - solClamp(along, face.lo, face.hi));
    if (distance < limit) local.push({ face, normal, distance });
  }
  local.sort((a, b) => a.distance - b.distance);
  const first = local.filter(p => p.normal * p.face.sign > 1).slice(0, 14);
  const next = local.slice(0, 14);
  const identity = { faces: [], sx: 1, sy: 1, tx: 0, ty: 0 };
  const sequences = [];
  for (let i = 0; i < first.length; i++) {
    const a = first[i].face;
    const single = solMirror(identity, a);
    sequences.push(single);
    if (c.bounces < 2) continue;
    for (let j = 0; j < next.length; j++) {
      const b = next[j].face;
      if (a === b || (a.axis === b.axis && a.sign === b.sign)) continue;
      const traveled = first[i].distance + solFaceGap(a, b);
      if (traveled >= limit) continue;
      const pair = solMirror(single, b);
      sequences.push(pair);
      if (c.bounces < 3 || i >= 8 || j >= 9) continue;
      for (let k = 0; k < Math.min(next.length, 9); k++) {
        const d = next[k].face;
        if (b === d || (b.axis === d.axis && b.sign === d.sign)) continue;
        if (traveled + solFaceGap(b, d) < limit) sequences.push(solMirror(pair, d));
      }
    }
  }
  return sequences;
}

function solGeometry(faces, x, y, dx, dy, length, muzzle, inset) {
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    const d = solFaceDist(face, x, y, dx, dy, inset);
    if (d <= (i === 0 ? muzzle + 1 : 1) || d >= length - 7) return false;
    x += dx * d;
    y += dy * d;
    length -= d;
    if (face.axis === 0) dx = -dx;
    else dy = -dy;
  }
  return true;
}

function solFlightLimit(c, target, n) {
  if (n) return Math.min(c.life, target.track.speed < 0.22 * c.speed ? 1.70 : 1.48);
  return Math.min(c.life, target.track.speed < 0.22 * c.speed ? 1.47 : 1.22);
}

function solSolution(s, c, target, sequence, muzzle, dt, locked) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  const count = sequence?.faces.length ?? 0;
  const limit = solFlightLimit(c, target, count);
  let point = target.path[0], angle = 0, length = 0, time = 0, settle = 0;
  let dx = 0, dy = 0;
  for (let i = 0; i < 5; i++) {
    dx = (sequence ? point.x * sequence.sx + sequence.tx : point.x) - me.x;
    dy = (sequence ? point.y * sequence.sy + sequence.ty : point.y) - me.y;
    length = Math.hypot(dx, dy);
    if (length < 1) return null;
    time = Math.max(0, length - muzzle) / c.shotSpeed;
    if (time > limit + 0.34) return null;
    angle = Math.atan2(dy, dx);
    settle = Math.max(0, Math.abs(solAngle(angle, turret)) / c.turretRate - dt);
    if (i < 4) point = solPoint(target.path, time + settle);
  }
  if (time > limit || time + settle >= SOL_PATH_STEP * SOL_PATH_STEPS - 0.04) return null;
  if (count && !solGeometry(sequence.faces, me.x, me.y, dx / length, dy / length,
      length, muzzle, 7)) return null;

  const e = target.e;
  const damage = c.damage * (1 + count * c.bonus);
  let score = 36 - 22 * time - 4.1 * Math.abs(solAngle(angle, turret));
  score -= time * (0.080 * target.track.variation + 4.6 * target.track.speed / c.speed);
  score += count * (13 * c.bonus - 1.65);
  if (e.shield) score -= 8 + count * 2.1;
  else if (e.hp <= damage + 1e-6) score += 24;
  else if (e.hp <= 2 * damage + 1e-6) score += 7;
  if (!count && target.distance < 128) score += 4;
  if (e.id === locked) score += 2.65;
  return { e, path: target.path, faces: sequence?.faces || [], angle, time, settle, score };
}

function solRayHits(s, c, shot, angle, delay, muzzle, margin) {
  const me = s.self, speed = c.shotSpeed;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let x = me.x + dx * muzzle, y = me.y + dy * muzzle;
  let start = 0;
  const limit = Math.min(c.life, shot.time + 0.20, SOL_PATH_STEP * SOL_PATH_STEPS - delay);
  const radius = Math.max(2, (shot.e.radius ?? c.radius) + c.shotRadius - margin);

  for (let i = 0; i <= shot.faces.length; i++) {
    if (start >= limit) return false;
    const hit = solCast(s, c, x, y, dx, dy, (limit - start) * speed);
    if (hit?.axis === -1) return false;
    if (i === shot.faces.length) {
      const stop = hit ? start + Math.max(0, hit.distance - 0.55) / speed : limit;
      const impact = solPathHit(shot.path, delay, x, y, dx * speed, dy * speed, start, stop, radius);
      return Number.isFinite(impact) &&
        !solAllyHit(s, c, x, y, dx * speed, dy * speed, start, impact, delay);
    }

    const face = shot.faces[i];
    const distance = solFaceDist(face, x, y, dx, dy, 6);
    if (!hit || hit.kind !== c.steel || hit.axis !== face.axis ||
        !Number.isFinite(distance) || Math.abs(distance - hit.distance) > 0.45) return false;
    const stop = start + distance / speed;
    if (solAllyHit(s, c, x, y, dx * speed, dy * speed, start, stop, delay)) return false;
    if (Number.isFinite(solPathHit(shot.path, delay, x, y, dx * speed, dy * speed,
        start, stop, radius))) return false;
    x += dx * distance;
    y += dy * distance;
    if (face.axis === 0) dx = -dx;
    else dy = -dy;
    x += dx * 0.045;
    y += dy * 0.045;
    start = stop + 0.045 / speed;
  }
  return false;
}

function solScanBanks(s, c, targets, muzzle, dt, locked) {
  const me = s.self;
  const sequences = solSequences(c, me, muzzle);
  const options = [];
  for (const target of targets.slice(0, 4)) {
    const limit = solFlightLimit(c, target, 1);
    const range = limit * c.shotSpeed + muzzle;
    const rough = [];
    const e = target.e;
    for (const sequence of sequences) {
      let dx = e.x * sequence.sx + sequence.tx - me.x;
      let dy = e.y * sequence.sy + sequence.ty - me.y;
      let length = Math.sqrt(dx * dx + dy * dy);
      if (length < 1 || length > range + 1.45 * target.track.speed + 45) continue;
      const point = solPoint(target.path, Math.max(0, length - muzzle) / c.shotSpeed + 0.10);
      dx = point.x * sequence.sx + sequence.tx - me.x;
      dy = point.y * sequence.sy + sequence.ty - me.y;
      length = Math.sqrt(dx * dx + dy * dy);
      if (length < 1 || length > range + 50 || !solGeometry(sequence.faces, me.x, me.y,
          dx / length, dy / length, length, muzzle, -12)) continue;
      const n = sequence.faces.length;
      const damage = c.damage * (1 + n * c.bonus);
      const priority = length - n * (150 * c.bonus - 19) -
        (!e.shield && e.hp <= damage ? 100 : 0);
      rough.push({ sequence, priority });
    }

    rough.sort((a, b) => a.priority - b.priority);
    const checked = [];
    for (const { sequence } of rough.slice(0, 16)) {
      const shot = solSolution(s, c, target, sequence, muzzle, dt, locked);
      if (shot) checked.push({ sequence, shot });
    }
    checked.sort((a, b) => b.shot.score - a.shot.score);
    let kept = 0;
    for (const { sequence, shot } of checked) {
      if (!solRayHits(s, c, shot, shot.angle, shot.settle, muzzle, 4.7)) continue;
      options.push({ id: e.id, sequence, score: shot.score });
      if (++kept >= 2) break;
    }
  }
  options.sort((a, b) => b.score - a.score);
  return options.slice(0, 6);
}

function solGun(s, c, memory, dt, planning) {
  const me = s.self;
  const turret = me.turretAngle ?? me.angle;
  const muzzle = (me.radius ?? c.radius) + c.muzzle;
  const cooldown = me.cooldown ?? 0;
  const ranked = [];
  for (const e of s.enemies || []) {
    const distance = Math.hypot(e.x - me.x, e.y - me.y);
    let priority = distance;
    if (!e.shield && e.hp <= c.damage) priority -= 107;
    else if (!e.shield && e.hp <= c.damage * (1 + c.bonus * Math.min(c.bounces, 3))) priority -= 65;
    else if (!e.shield && e.hp <= 2 * c.damage) priority -= 34;
    if (e.id === memory.lock) priority -= 20;
    ranked.push({ e, distance, priority });
  }
  ranked.sort((a, b) => a.priority - b.priority);
  const targets = [], shots = [];
  let closeFinish = false;

  for (const entry of ranked.slice(0, 7)) {
    if (entry.distance > Math.min(c.life, 1.85) * (c.shotSpeed + c.topSpeed) + muzzle) continue;
    const track = memory.tracks.get(entry.e.id);
    const target = { ...entry, track, path: solPath(s, c, entry.e, track) };
    targets.push(target);
    const direct = solSolution(s, c, target, null, muzzle, dt, memory.lock);
    if (!direct || !solRayHits(s, c, direct, direct.angle, direct.settle, muzzle, 2.25)) continue;
    shots.push(direct);
    if (!target.e.shield && target.e.hp <= c.damage &&
        direct.time < 0.21 && direct.settle < 0.12) closeFinish = true;
  }

  if (c.bounces > 0 && cooldown <= Math.min(0.48, 0.69 * c.cooldown) && !closeFinish) {
    if (!planning && s.tick >= memory.nextBank) {
      memory.banks = solScanBanks(s, c, targets, muzzle, dt, memory.lock);
      memory.nextBank = s.tick + 9;
    }
    for (const { id, sequence } of memory.banks) {
      const target = targets.find(p => p.e.id === id);
      if (!target) continue;
      const bank = solSolution(s, c, target, sequence, muzzle, dt, memory.lock);
      if (bank && solRayHits(s, c, bank, bank.angle, bank.settle, muzzle, 4.7)) shots.push(bank);
    }
  }

  shots.sort((a, b) => b.score - a.score);
  if (cooldown <= dt + 1e-6) {
    for (const shot of shots) {
      const error = solAngle(shot.angle, turret);
      const step = solClamp(error, -c.turretRate * dt, c.turretRate * dt);
      const margin = shot.faces.length ? 4.7 : 2.25;
      const spread = ((shot.e.radius ?? c.radius) + c.shotRadius) /
        Math.max(1, muzzle + shot.time * c.shotSpeed);
      if (Math.abs(error) > 1.5 * spread + 0.035) continue;
      if (!solRayHits(s, c, shot, turret, 0, muzzle, margin)) continue;
      if (Math.abs(step) > 1e-5 &&
          !solRayHits(s, c, shot, turret + step, 0, muzzle, margin)) {
        memory.lock = shot.e.id;
        return { angle: turret, fire: true };
      }
      memory.lock = shot.e.id;
      return { angle: shot.angle, fire: true };
    }
  }

  if (shots.length) {
    memory.lock = shots[0].e.id;
    return { angle: shots[0].angle, fire: false };
  }
  memory.lock = null;

  const enemy = ranked[0]?.e;
  return {
    angle: enemy ? Math.atan2(enemy.y - me.y, enemy.x - me.x) : turret,
    fire: false
  };
}
```