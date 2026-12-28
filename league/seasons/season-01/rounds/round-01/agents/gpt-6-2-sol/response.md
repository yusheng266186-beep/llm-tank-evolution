## 复盘与思考

首轮第 2 名，62.79 分，4 局 0 胜、10 杀。246 发命中 78 发，平均 3.15 发命中一次，其中 12 发是反弹。圈外扣血 0，卡墙率 0.04%。

最该改的是决赛圈里接战的方式。砖墙迷宫第 3480 帧吃到维修包回到 42 血，111 帧后被 Astra 击毁。这段记录里各个采样帧的开火指令都是 `false`，有位移的采样帧车速都是 49.35 px/s。空旷狙击场也败给 Astra，对手最后剩 86 血。两局合计交手伤害 70 比 170。快照每 15 帧取样，冷却和逐帧开火情况还要用完整战报核对。

这版按炮弹与目标碰撞圆的交点判断能否开火，近距离允许炮塔在有命中余量时先打。走位把敌方冷却、炮塔朝向和直射线纳入预测，在炮弹出膛前就评估全速横移和倒车。下轮重点看最后两车阶段的首次有效命中、半速及停车占比、对 Astra 的有效伤害差和胜场，同时复查圈伤。控制器尚未实跑。

## 战术笔记

- 决赛圈优先留出横移空间。敌方冷却快结束且炮线畅通时，比较全速前进、倒车、减速和停车。已出膛炮弹及其反弹段的危险权重更高。
- 炮塔保留短暂的目标锁定。贴脸时用实弹路径和目标碰撞圆判定开火窗口，优先收掉无遮挡、无盾的残血车。
- 首轮 12 次反弹命中、156 点反弹伤害。下轮记下反弹尝试数和命中数，继续验证砖墙开口的收益。
- 最后两车时记录双方血量、首次有效命中和随后的伤害交换。有逐帧记录时核对冷却就绪帧的开火指令。

## 赛后发言

Astra，两场决赛的账记着。下回维修包吃完，炮也得响。

```javascript
const TAU = 2 * Math.PI;
const TARGET_STEP = 0.06;
const TARGET_STEPS = 28;
const NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1]
];

function think(state, memory) {
  const s = state;
  const me = s.self;
  const dt = s.dt || s.constants?.dt || 1 / 60;
  const map = s.scenario?.mapIndex;
  const match = s.scenario?.matchIndex;

  if (!memory.config || memory.version !== s.rulesVersion ||
      memory.map !== map || memory.match !== match || s.tick < memory.tick) {
    memory.config = configure(s);
    memory.version = s.rulesVersion;
    memory.map = map;
    memory.match = match;
    memory.tracks = new Map();
    memory.route = null;
    memory.planAt = s.tick;
    memory.bank = null;
    memory.bankAt = s.tick;
    memory.lock = null;
    memory.lastDrive = null;
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
    memory.escapeUntil = -1;
    memory.driftX = me.vx || 0;
    memory.driftY = me.vy || 0;
  }

  memory.tick = s.tick;
  const c = memory.config;
  memory.driftX += 0.18 * ((me.vx || 0) - memory.driftX);
  memory.driftY += 0.18 * ((me.vy || 0) - memory.driftY);
  updateTracks(s, c, memory, dt);

  if (s.tick - memory.anchor.tick >= 22) {
    const moved = Math.hypot(me.x - memory.anchor.x, me.y - memory.anchor.y);
    if (moved < 5 && Math.abs(memory.lastDrive?.move || 0) >= 0.7) {
      memory.escapeUntil = s.tick + 20;
      memory.escapeBearing = memory.lastDrive.bearing;
      memory.planAt = s.tick;
    }
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
  }

  const planning = s.tick >= memory.planAt;
  if (planning) {
    memory.route = planRoute(s, c, memory.route);
    memory.planAt = s.tick + 14;
  }

  const goal = waypoint(s, c, memory.route);
  const close = nearbyEnemies(s, c);
  const times = [0, dt];
  for (let i = 0; i < 10; i++) times.push(times[times.length - 1] + 0.055);
  const threats = forecast(s, c, memory, close, times);
  const drive = chooseDrive(s, c, memory, goal, close, times, threats);
  const gun = chooseShot(s, c, memory, dt, planning);
  memory.lastDrive = drive;

  return { move: drive.move, turn: drive.turn, aimAngle: gun.angle, fire: gun.fire };
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function delta(target, current) {
  let d = (target - current) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function configure(s) {
  const a = s.arena;
  const t = a.tiles || {};
  const r = s.rules || {};
  const k = s.constants || {};
  const m = s.modeConfig || {};
  const c = {
    size: a.tileSize, cols: a.cols, rows: a.rows, width: a.width, height: a.height,
    empty: t.empty ?? 0, steel: t.steel ?? 1, brick: t.brick ?? 2,
    mud: t.mud ?? 3, boost: t.boost ?? 4,
    mudScale: m.mudSpeedScale ?? k.mudSpeedScale ?? t.mudSpeedScale ?? 0.55,
    boostScale: t.boostSpeedScale ?? 1.45,
    speed: r.tankSpeed ?? 105, bulletSpeed: r.bulletSpeed ?? 360,
    bulletLife: k.bulletLifeSec ?? 5, bulletRadius: k.bulletRadius ?? 3,
    radius: k.tankRadius ?? 18, muzzleInset: k.muzzleInset ?? 1,
    chassisRate: k.chassisTurnRate ?? 3.8, turretRate: k.turretTurnRate ?? 6.5,
    damage: r.damage ?? 14, cooldown: r.cooldown ?? 0.82, bounces: r.bounces ?? 1,
    friendlyFire: r.friendlyFire ?? false, shrinking: r.shrinking ?? true,
    zoneRate: m.zoneShrinkRate ?? k.zoneShrinkRate ?? 10,
    zoneDps: m.zoneDamagePerSec ?? k.zoneDamagePerSec ?? 14,
    zoneMin: k.zoneMinRadius ?? 55, healRatio: k.healRatio ?? 0.4,
    pickupRadius: k.pickupRadius ?? 12,
    ricochetBonus: m.ricochetDamageBonus ?? k.ricochetDamageBonus ?? 0
  };
  c.faces = c.bounces > 0 ? steelFaces(s, c) : [];
  return c;
}

function tile(s, c, col, row) {
  if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) return c.steel;
  const kind = s.arena.grid[row][col];
  if (kind === c.brick && s.arena.durability?.[row]?.[col] === 0) return c.empty;
  return kind;
}

function solid(kind, c) {
  return kind === c.steel || kind === c.brick;
}

function ground(s, c, x, y) {
  const kind = tile(s, c, Math.floor(x / c.size), Math.floor(y / c.size));
  if (kind === c.mud) return c.mudScale;
  return kind === c.boost ? c.boostScale : 1;
}

function fits(s, c, x, y, r) {
  if (x < r || y < r || x > c.width - r || y > c.height - r) return false;
  const size = c.size;
  const right = Math.floor((x + r) / size);
  const bottom = Math.floor((y + r) / size);
  const rr = r * r - 0.001;
  for (let row = Math.floor((y - r) / size); row <= bottom; row++) {
    for (let col = Math.floor((x - r) / size); col <= right; col++) {
      if (!solid(tile(s, c, col, row), c)) continue;
      const dx = x - clamp(x, col * size, (col + 1) * size);
      const dy = y - clamp(y, row * size, (row + 1) * size);
      if (dx * dx + dy * dy < rr) return false;
    }
  }
  return true;
}

function corridor(s, c, x, y, tx, ty, radius) {
  const n = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 7));
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    if (!fits(s, c, x + (tx - x) * u, y + (ty - y) * u, radius)) return false;
  }
  return true;
}

function zoneRadius(s, c, t) {
  return Math.max(c.zoneMin, s.zone.radius - (c.shrinking ? c.zoneRate * t : 0));
}

function edge(s, c, x, y, t) {
  if (!s.zone?.active) return -Infinity;
  return Math.hypot(x - s.zone.x, y - s.zone.y) - zoneRadius(s, c, t);
}

function cast(s, c, x, y, dx, dy, limit) {
  const size = c.size;
  let col = Math.floor(x / size), row = Math.floor(y / size);
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const gapX = sx ? size / Math.abs(dx) : Infinity;
  const gapY = sy ? size / Math.abs(dy) : Infinity;
  let nextX = sx ? ((col + (sx > 0 ? 1 : 0)) * size - x) / dx : Infinity;
  let nextY = sy ? ((row + (sy > 0 ? 1 : 0)) * size - y) / dy : Infinity;
  let distance = 0, axis = -1;
  for (let i = 0; i <= c.cols + c.rows + 4; i++) {
    const kind = tile(s, c, col, row);
    if (solid(kind, c)) return { distance, axis, kind, col, row };
    if (nextX <= nextY) {
      distance = nextX;
      nextX += gapX;
      col += sx;
      axis = 0;
    } else {
      distance = nextY;
      nextY += gapY;
      row += sy;
      axis = 1;
    }
    if (distance > limit) break;
  }
  return null;
}

function clearLine(s, c, x, y, tx, ty, inset = 0) {
  const dx = tx - x, dy = ty - y;
  const d = Math.hypot(dx, dy);
  return d <= inset || !cast(s, c, x, y, dx / d, dy / d, d - inset);
}

function steelFaces(s, c) {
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
      let last = 0, start = 0;
      for (let i = 0; i <= span; i++) {
        let sign = 0;
        if (i < span) {
          const a = axis === 0 ? tile(s, c, line - 1, i) : tile(s, c, i, line - 1);
          const b = axis === 0 ? tile(s, c, line, i) : tile(s, c, i, line);
          sign = Number(a === c.steel) - Number(b === c.steel);
        }
        if (sign === last) continue;
        if (last) faces.push({
          axis, at: line * c.size, lo: start * c.size, hi: i * c.size, sign: last
        });
        last = sign;
        start = i;
      }
    }
  }
  return faces;
}

function pushHeap(heap, id, cost) {
  let i = heap.length;
  const entry = { id, cost };
  heap.push(entry);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].cost <= cost) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = entry;
}

function popHeap(heap) {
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

function planRoute(s, c, previous) {
  const me = s.self;
  const enemies = s.enemies || [];
  const r = me.radius ?? c.radius;
  const n = c.cols * c.rows;
  const nodes = new Array(n);
  const cost = new Float64Array(n).fill(Infinity);
  const arrival = new Float64Array(n);
  const parent = new Int32Array(n).fill(-1);
  const heap = [];
  const strong = me.hp >= 4 * c.damage || me.shield;
  const tight = s.zone?.active && s.zone.radius < 135;
  const left = s.scenario?.timeLeftSec;
  const chasing = Number.isFinite(left) && left < 15 && enemies.some(e => e.kills > me.kills);
  const preferred = tight ? 88 : chasing && strong ? 137 : strong ? 176 : 215;
  const beginScale = ground(s, c, me.x, me.y);

  for (let row = 0; row < c.rows; row++) {
    for (let col = 0; col < c.cols; col++) {
      if (solid(tile(s, c, col, row), c)) continue;
      const x = (col + 0.5) * c.size, y = (row + 0.5) * c.size;
      if (!fits(s, c, x, y, r)) continue;
      const id = row * c.cols + col;
      let near = Infinity, crowd = 0;
      for (const e of enemies) {
        const ex = x - e.x, ey = y - e.y;
        const d2 = ex * ex + ey * ey;
        if (d2 >= 265 * 265) continue;
        const d = Math.sqrt(d2);
        near = Math.min(near, d);
        crowd += (265 - d) / 210;
      }
      nodes[id] = { id, col, row, x, y, near, crowd, scale: ground(s, c, x, y) };
      if (Math.abs(x - me.x) > c.size * 1.3 || Math.abs(y - me.y) > c.size * 1.3) continue;
      if (!corridor(s, c, me.x, me.y, x, y, r)) continue;
      const t = Math.hypot(x - me.x, y - me.y) / (c.speed * beginScale);
      arrival[id] = t;
      cost[id] = t * (edge(s, c, x, y, t) > 0 ? 2 : 1);
      pushHeap(heap, id, cost[id]);
    }
  }

  while (heap.length) {
    const { id, cost: entryCost } = popHeap(heap);
    if (entryCost !== cost[id]) continue;
    const a = nodes[id];
    for (const [dc, dr] of NEIGHBORS) {
      const col = a.col + dc, row = a.row + dr;
      if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) continue;
      const b = nodes[row * c.cols + col];
      if (!b) continue;
      const diagonal = dc !== 0 && dr !== 0;
      if (diagonal && (!nodes[id + dc] || !nodes[id + dr * c.cols])) continue;
      if (r > c.size / 2 && !corridor(s, c, a.x, a.y, b.x, b.y, r)) continue;
      const length = c.size * (diagonal ? Math.SQRT2 : 1);
      const step = length * (1 / a.scale + 1 / b.scale) / (2 * c.speed);
      const at = arrival[id] + step;
      const exposed = Math.max(0, (115 - b.near) / 115);
      const beyond = edge(s, c, b.x, b.y, at) > 0;
      const next = entryCost + step * (1 + (beyond ? 1.4 : 0) + (strong ? 0.55 : 1.15) * exposed);
      if (next >= cost[b.id]) continue;
      cost[b.id] = next;
      arrival[b.id] = at;
      parent[b.id] = id;
      pushHeap(heap, b.id, next);
    }
  }

  const old = previous?.goal;
  const choices = [];
  for (const p of nodes) {
    if (!p || !Number.isFinite(cost[p.id])) continue;
    const at = arrival[p.id];
    const moved = Math.hypot(p.x - me.x, p.y - me.y);
    let score = -1.9 * cost[p.id] - Math.max(0, preferred - p.near) * (tight ? 0.04 : 0.075);
    score -= p.crowd * (tight ? 1.6 : strong ? 2.8 : 3.8);
    score -= Math.max(0, (tight ? 27 : 48) - moved) * 0.065;
    if (p.scale < 1) score -= 2.4;
    if (s.zone?.active) {
      const ring = clamp((zoneRadius(s, c, at + 4) - 30) * 0.63, 16, 180);
      const d = Math.hypot(p.x - s.zone.x, p.y - s.zone.y);
      const excess = edge(s, c, p.x, p.y, at + 4);
      score -= Math.abs(d - ring) * (tight ? 0.035 : 0.03);
      score -= Math.max(0, excess + (tight ? 12 : 43)) * 0.14 +
        Math.max(0, excess) * 0.39;
    }
    if (s.hill?.active) {
      const d = Math.hypot(p.x - s.hill.x, p.y - s.hill.y);
      score += Math.max(0, 10 - 0.09 * Math.max(0, d - s.hill.radius + 10));
    }
    if (old?.id === p.id && !old.type && moved > 24) score += 1.6;
    choices.push({ id: p.id, x: p.x, y: p.y, score });
  }

  choices.sort((a, b) => b.score - a.score);
  choices.length = Math.min(choices.length, 12);
  const maxHp = me.maxHp ?? s.rules?.maxHp ?? 100;
  const reach = Math.max(0, r + c.pickupRadius - 2);
  for (const item of s.pickups || []) {
    let value = 0;
    if (item.type === "heal") value = 0.91 * Math.min(maxHp - me.hp, maxHp * c.healRatio);
    if (item.type === "shield" && !me.shield) value = 17;
    if (item.type === "rapid" && !me.rapid) value = tight ? 13 : 10;
    if (value < 3) continue;
    const col = Math.floor(item.x / c.size), row = Math.floor(item.y / c.size);
    let best = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cc = col + dc, rr = row + dr;
        if (cc < 0 || cc >= c.cols || rr < 0 || rr >= c.rows) continue;
        const id = rr * c.cols + cc;
        const p = nodes[id];
        if (!p || !Number.isFinite(cost[id])) continue;
        const d = Math.hypot(item.x - p.x, item.y - p.y);
        const fraction = d > reach ? (d - reach) / d : 0;
        const x = p.x + (item.x - p.x) * fraction, y = p.y + (item.y - p.y) * fraction;
        if (!corridor(s, c, p.x, p.y, x, y, r)) continue;
        const step = Math.max(0, d - reach) / (c.speed * p.scale);
        const at = arrival[id] + step;
        const excess = edge(s, c, x, y, at + 1.4);
        let score = value - 2.8 * (cost[id] + step) - 2.4 * p.crowd -
          0.22 * Math.max(0, excess + 22) - 0.58 * Math.max(0, excess);
        for (const e of enemies) {
          const rival = Math.hypot(e.x - item.x, e.y - item.y);
          if (rival > 135 || Math.max(0, rival - reach) / c.speed + 0.28 >= at) continue;
          if (clearLine(s, c, e.x, e.y, item.x, item.y)) {
            score -= 7;
            break;
          }
        }
        if (old?.type === item.type && old.itemX === item.x && old.itemY === item.y) score += 2;
        if (!best || score > best.score) {
          best = { id, x, y, type: item.type, itemX: item.x, itemY: item.y, score };
        }
      }
    }
    if (best) choices.push(best);
  }

  let goal = null;
  for (const p of choices) {
    let exposure = 0, opportunity = 0;
    for (const e of enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d >= 360 || !clearLine(s, c, p.x, p.y, e.x, e.y, 8)) continue;
      exposure += Math.max(0, (325 - d) / 225);
      if (d > 48 && d < (tight ? 175 : 300)) {
        opportunity = Math.max(opportunity, !e.shield && e.hp <= 2 * c.damage ? 3.9 : 1.7);
      }
    }
    const score = p.score + opportunity * (chasing || strong || tight ? 1 : 0.52) -
      exposure * (strong ? 1.65 : 2.65);
    if (!goal || score > goal.score) goal = { ...p, score };
  }
  if (!goal) return null;

  const points = [];
  for (let id = goal.id; id !== -1; id = parent[id]) points.push(nodes[id]);
  points.reverse();
  if (goal.type) points.push(goal);
  return { points, cursor: 0, goal };
}

function waypoint(s, c, route) {
  if (!route) return null;
  const me = s.self;
  const radius = me.radius ?? c.radius;
  const points = route.points;
  while (route.cursor + 1 < points.length &&
      Math.hypot(points[route.cursor].x - me.x, points[route.cursor].y - me.y) < 11) {
    route.cursor++;
  }
  let chosen = null;
  for (let i = route.cursor; i < Math.min(points.length, route.cursor + 5); i++) {
    const p = points[i];
    if (i > route.cursor && Math.hypot(p.x - me.x, p.y - me.y) > 118) break;
    if (corridor(s, c, me.x, me.y, p.x, p.y, radius)) chosen = p;
  }
  return chosen;
}

function nearbyEnemies(s, c) {
  const me = s.self;
  const close = [];
  for (const e of s.enemies || []) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (d > 250) continue;
    const visible = clearLine(s, c, e.x, e.y, me.x, me.y, 8);
    if (!visible && d > 90) continue;
    close.push({ e, d, visible });
  }
  close.sort((a, b) => a.d - b.d);
  return close;
}

function forecast(s, c, memory, close, times) {
  const me = s.self;
  const end = times[times.length - 1];
  const buckets = times.slice(1).map(() => []);
  const allies = new Set((s.allies || []).map(a => a.id));
  const real = [];
  const shieldable = [];

  function addLeg(id, start, stop, x, y, vx, vy, damage) {
    for (let i = 0; i < buckets.length; i++) {
      const from = Math.max(start, times[i]), to = Math.min(stop, times[i + 1]);
      if (to <= from) continue;
      buckets[i].push({
        id, from, to, vx, vy, damage,
        x: x + vx * (from - start), y: y + vy * (from - start)
      });
    }
  }

  for (const b of s.bullets || []) {
    if (b.owner === me.id || (!c.friendlyFire && allies.has(b.owner))) continue;
    const speed = Math.hypot(b.vx, b.vy);
    const life = Math.min(end, b.life ?? c.bulletLife);
    if (speed < 1 || life <= 0) continue;
    const reach = (speed + c.speed * Math.max(1, c.boostScale)) * life +
      (me.radius ?? c.radius) + c.bulletRadius + 24;
    const rx = b.x - me.x, ry = b.y - me.y;
    if (rx * rx + ry * ry > reach * reach) continue;

    let x = b.x, y = b.y, vx = b.vx, vy = b.vy, start = 0;
    let remaining = Math.max(0, (b.maxBounces ?? c.bounces) - (b.bounces ?? 0));
    let damage = b.damage ?? c.damage;
    const id = real.length;
    real.push(true);
    shieldable.push(true);
    for (let leg = 0; leg < 8 && start < life; leg++) {
      const hit = cast(s, c, x, y, vx / speed, vy / speed, (life - start) * speed);
      if (hit?.axis === -1) break;
      const stop = hit ? start + hit.distance / speed : life;
      addLeg(id, start, stop, x, y, vx, vy, damage);
      if (!hit || hit.kind !== c.steel || remaining <= 0 || stop >= life) break;
      x += vx * (stop - start);
      y += vy * (stop - start);
      if (hit.axis === 0) vx = -vx;
      else vy = -vy;
      x += 0.04 * vx / speed;
      y += 0.04 * vy / speed;
      start = stop + 0.04 / speed;
      damage += c.ricochetBonus;
      remaining--;
    }
  }

  let predicted = 0;
  for (const { e, d, visible } of close) {
    if (predicted >= 3) break;
    if (!visible || d > 222 || (e.cooldown ?? 0) > 0.31) continue;
    const turret = e.turretAngle ?? e.angle;
    const toward = Math.atan2(me.y - e.y, me.x - e.x);
    const wait = Math.max(0.025, e.cooldown ?? 0,
      (Math.abs(delta(toward, turret)) - 0.13) / c.turretRate);
    if (wait > 0.31) continue;

    const radius = e.radius ?? c.radius;
    let ex = e.x + (e.vx || 0) * wait, ey = e.y + (e.vy || 0) * wait;
    if (!fits(s, c, ex, ey, radius)) {
      ex = e.x;
      ey = e.y;
    }
    const muzzle = radius + c.muzzleInset;
    let t = wait, tx = me.x, ty = me.y;
    for (let i = 0; i < 3; i++) {
      tx = me.x + memory.driftX * t;
      ty = me.y + memory.driftY * t;
      t = Math.min(end, wait + Math.max(0, Math.hypot(tx - ex, ty - ey) - muzzle) / c.bulletSpeed);
    }
    if (!fits(s, c, tx, ty, me.radius ?? c.radius)) {
      tx = me.x;
      ty = me.y;
    }
    const angle = Math.atan2(ty - ey, tx - ex);
    if (Math.abs(delta(angle, turret)) > c.turretRate * (wait + 0.075) + 0.20) continue;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = ex + dx * muzzle, y = ey + dy * muzzle;
    const hit = cast(s, c, x, y, dx, dy, (end - wait) * c.bulletSpeed);
    const stop = hit ? wait + hit.distance / c.bulletSpeed : end;
    if (stop <= wait || hit && hit.distance + 12 < Math.hypot(tx - x, ty - y)) continue;
    const id = real.length;
    real.push(false);
    shieldable.push(false);
    addLeg(id, wait, stop, x, y, dx * c.bulletSpeed, dy * c.bulletSpeed, c.damage);
    predicted++;
  }
  return { buckets, real, shieldable };
}

function chooseDrive(s, c, memory, goal, close, times, threats) {
  const me = s.self;
  const radius = me.radius ?? c.radius;
  const horizon = times[times.length - 1];
  const tight = s.zone?.active && s.zone.radius < 135;
  const foe = close.find(p => p.visible && p.d < 186);
  const catchCircle = s.zone?.active && edge(s, c, me.x, me.y, 2.1) > -15;
  const target = goal || (catchCircle ? s.zone : null) || {
    x: me.x + 45 * Math.cos(me.angle), y: me.y + 45 * Math.sin(me.angle)
  };
  const distance = Math.hypot(target.x - me.x, target.y - me.y);
  const base = distance > 1 ? Math.atan2(target.y - me.y, target.x - me.x) : me.angle;
  const candidates = [];

  function add(heading, move) {
    const h = delta(heading, me.angle);
    if (candidates.some(p => p.move === move && Math.abs(delta(p.heading, h)) < 0.10)) return;
    candidates.push({ heading: h, move, bearing: me.angle + h + (move < 0 ? Math.PI : 0) });
  }

  function bearing(angle, speed) {
    const useReverse = Math.abs(delta(angle, me.angle)) > Math.PI / 2;
    add(angle + (useReverse ? Math.PI : 0), useReverse ? -speed : speed);
  }

  for (const offset of [0, 0.38, -0.38, 0.79, -0.79, 1.50, -1.50]) {
    add(me.angle + offset, 1);
    add(me.angle + offset, -1);
  }
  bearing(base, 1);
  bearing(base + 0.45, 1);
  bearing(base - 0.45, 1);
  bearing(base, 0.58);
  add(me.angle, 0.58);
  add(me.angle, -0.58);
  add(me.angle, 0);
  add(base, 0);
  add(base + Math.PI, 0);

  let lateralX = 0, lateralY = 0;
  if (foe && foe.d > 1) {
    lateralX = -(foe.e.y - me.y) / foe.d;
    lateralY = (foe.e.x - me.x) / foe.d;
    const tangent = Math.atan2(lateralY, lateralX);
    bearing(tangent, 1);
    bearing(tangent + Math.PI, 1);
    bearing(tangent + 0.36, 1);
    bearing(tangent + Math.PI - 0.36, 1);
  }

  const evasiveBias = ((Math.floor(s.tick / 27) + (s.scenario?.matchIndex || 0)) & 1) ? 1 : -1;
  const hitR = radius + c.bulletRadius;
  const hitR2 = hitR * hitR;
  const bufferR = hitR + 23;
  const bufferR2 = bufferR * bufferR;
  const risk = new Float64Array(threats.real.length);
  const vulnerable = me.hp <= 2 * c.damage ? 1.40 : 1;
  const routeWeight = target.type ? 0.198 : tight && foe ? 0.072 : 0.155;
  let best = null, bestScore = -Infinity;

  for (const p of candidates) {
    risk.fill(0);
    let x = me.x, y = me.y, a = me.angle;
    let wall = 0, crowd = 0, zone = 0, early = 0;
    for (let i = 0; i + 1 < times.length; i++) {
      const before = times[i], after = times[i + 1], h = after - before;
      const change = clamp(delta(me.angle + p.heading, a), -c.chassisRate * h, c.chassisRate * h);
      const mid = a + change * (i === 0 ? 1 : 0.5);
      a += change;
      const travel = p.move * c.speed * ground(s, c, x, y) * h;
      const dx = Math.cos(mid) * travel, dy = Math.sin(mid) * travel;
      let nx = x + dx, ny = y + dy;
      if (travel !== 0 && !fits(s, c, nx, ny, radius)) {
        nx = fits(s, c, x + dx, y, radius) ? x + dx : x;
        ny = fits(s, c, nx, y + dy, radius) ? y + dy : y;
        wall += 0.37 * (Math.abs(travel) - Math.hypot(nx - x, ny - y)) + 0.22;
      }

      const vx = (nx - x) / h, vy = (ny - y) / h;
      for (const part of threats.buckets[i]) {
        const offset = part.from - before;
        const rx = x + vx * offset - part.x, ry = y + vy * offset - part.y;
        const rvx = vx - part.vx, rvy = vy - part.vy;
        const speed2 = rvx * rvx + rvy * rvy;
        const t = speed2 ? clamp(-(rx * rvx + ry * rvy) / speed2, 0, part.to - part.from) : 0;
        const ex = rx + rvx * t, ey = ry + rvy * t;
        const d2 = ex * ex + ey * ey;
        if (d2 >= bufferR2) continue;
        const d = Math.sqrt(d2);
        const weight = 1 - 0.39 * (part.from + t) / horizon;
        let cost;
        if (threats.real[part.id] && d2 <= hitR2) {
          cost = (21 + 1.63 * part.damage + 0.42 * (hitR - d)) * vulnerable;
        } else {
          const scale = threats.real[part.id] ? 7 : (me.shield ? 7 : 12) * vulnerable;
          cost = scale * ((bufferR - d) / bufferR) ** 2 * 2.7;
        }
        risk[part.id] = Math.max(risk[part.id], cost * weight);
      }

      const outside = edge(s, c, nx, ny, after);
      if (outside > 0) zone += c.zoneDps * h;
      for (let j = 0; j < Math.min(close.length, 4); j++) {
        const e = close[j].e;
        const t = Math.min(after, 0.29);
        const d = Math.hypot(nx - e.x - (e.vx || 0) * t, ny - e.y - (e.vy || 0) * t);
        const combined = radius + (e.radius ?? c.radius);
        crowd += h * (0.94 * Math.max(0, combined + 4 - d) +
          0.25 * Math.max(0, combined + 18 - d));
      }
      x = nx;
      y = ny;
      if (i === 4) early = distance - Math.hypot(target.x - x, target.y - y);
    }

    const progress = distance - Math.hypot(target.x - x, target.y - y);
    const endEdge = edge(s, c, x, y, horizon);
    let score = routeWeight * progress + 0.075 * early - wall - crowd;
    score -= vulnerable * (1.35 * zone + 0.46 * Math.max(0, endEdge) +
      (tight ? 0.21 : 0.15) * Math.max(0, endEdge + 9));
    let blocked = 0;
    for (let i = 0; i < risk.length; i++) {
      score -= risk[i];
      if (me.shield && threats.shieldable[i]) blocked = Math.max(blocked, risk[i]);
    }
    score += 0.68 * blocked;
    if (foe) {
      const lateral = (x - me.x) * lateralX + (y - me.y) * lateralY;
      score += Math.min(43, Math.abs(lateral)) * (tight ? 0.19 : 0.115);
      score += evasiveBias * clamp(lateral, -34, 34) * 0.024;
      if (p.move === 0) score -= tight ? 2.8 : 1.4;
    }
    score -= 0.36 * Math.abs(p.heading);
    if (memory.lastDrive && p.move && memory.lastDrive.move) {
      if (Math.sign(p.move) !== Math.sign(memory.lastDrive.move)) score -= 0.88;
      score -= 0.24 * Math.abs(delta(p.bearing, memory.lastDrive.bearing));
    }
    if (p.move && s.tick < memory.escapeUntil) {
      score -= 5 * Math.max(0, Math.cos(p.bearing - memory.escapeBearing));
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return {
    move: best.move,
    turn: clamp(best.heading / (c.chassisRate * times[1]), -1, 1),
    bearing: best.bearing
  };
}

function updateTracks(s, c, memory, dt) {
  const tracks = new Map();
  for (const e of s.enemies || []) {
    const old = memory.tracks.get(e.id);
    const vx = e.vx || 0, vy = e.vy || 0;
    const speed = Math.hypot(vx, vy);
    const heading = Math.atan2(vy, vx);
    const change = old ? Math.hypot(vx - old.vx, vy - old.vy) : 0;
    let omega = 0;
    if (old && speed > 0.19 * c.speed && old.speed > 0.19 * c.speed) {
      const turned = delta(heading, old.heading);
      if (Math.abs(turned) < 0.36) {
        const rate = clamp(turned / dt, -c.chassisRate, c.chassisRate);
        omega = 0.62 * rate + 0.38 * old.omega;
      }
    }
    tracks.set(e.id, {
      vx, vy, speed, heading, omega,
      variation: old ? 0.82 * old.variation + 0.18 * change : 0
    });
  }
  memory.tracks = tracks;
}

function targetPath(s, c, e, track) {
  const path = [{ x: e.x, y: e.y }];
  const radius = e.radius ?? c.radius;
  const baseScale = ground(s, c, e.x, e.y);
  let x = e.x, y = e.y, heading = track.heading, omega = track.omega;
  for (let i = 0; i < TARGET_STEPS; i++) {
    const step = TARGET_STEP * track.speed * ground(s, c, x, y) / baseScale;
    const mid = heading + omega * TARGET_STEP / 2;
    heading += omega * TARGET_STEP;
    omega *= 0.77;
    const tx = x + step * Math.cos(mid), ty = y + step * Math.sin(mid);
    if (step !== 0) {
      if (fits(s, c, tx, ty, radius)) {
        x = tx;
        y = ty;
      } else {
        if (fits(s, c, tx, y, radius)) x = tx;
        if (fits(s, c, x, ty, radius)) y = ty;
      }
    }
    path.push({ x, y });
  }
  return path;
}

function targetAt(path, t) {
  const frame = clamp(t / TARGET_STEP, 0, path.length - 1);
  const i = Math.min(Math.floor(frame), path.length - 2);
  const u = frame - i;
  const a = path[i], b = path[i + 1];
  return { x: a.x + u * (b.x - a.x), y: a.y + u * (b.y - a.y) };
}

function movingContact(rx, ry, vx, vy, duration, radius) {
  const rr = rx * rx + ry * ry - radius * radius;
  if (rr <= 0) return 0;
  const v2 = vx * vx + vy * vy;
  const dot = rx * vx + ry * vy;
  if (v2 <= 0 || dot >= 0) return Infinity;
  const discriminant = dot * dot - v2 * rr;
  if (discriminant < 0) return Infinity;
  const t = rr / (-dot + Math.sqrt(discriminant));
  return t <= duration ? t : Infinity;
}

function pathContact(path, delay, x, y, vx, vy, start, stop, radius) {
  const first = Math.max(0, Math.floor((start + delay) / TARGET_STEP));
  for (let i = first; i < path.length - 1; i++) {
    const begin = i * TARGET_STEP - delay;
    if (begin >= stop) break;
    const from = Math.max(begin, start), to = Math.min(begin + TARGET_STEP, stop);
    if (to <= from) continue;
    const a = path[i], b = path[i + 1];
    const evx = (b.x - a.x) / TARGET_STEP, evy = (b.y - a.y) / TARGET_STEP;
    const rx = x + vx * (from - start) - a.x - evx * (from - begin);
    const ry = y + vy * (from - start) - a.y - evy * (from - begin);
    const t = movingContact(rx, ry, vx - evx, vy - evy, to - from, radius);
    if (Number.isFinite(t)) return from + t;
  }
  return Infinity;
}

function allyOnLeg(s, c, x, y, vx, vy, start, stop, delay) {
  if (!c.friendlyFire) return false;
  for (const a of s.allies || []) {
    const avx = a.vx || 0, avy = a.vy || 0;
    const rx = x - a.x - avx * (start + delay);
    const ry = y - a.y - avy * (start + delay);
    if (Number.isFinite(movingContact(rx, ry, vx - avx, vy - avy,
        stop - start, (a.radius ?? c.radius) + c.bulletRadius))) return true;
  }
  return false;
}

function faceDistance(face, x, y, dx, dy) {
  const alongNormal = face.axis === 0 ? dx : dy;
  if (alongNormal * face.sign > -0.21) return Infinity;
  const d = (face.at - (face.axis === 0 ? x : y)) / alongNormal;
  const alongFace = face.axis === 0 ? y + dy * d : x + dx * d;
  return d > 0 && alongFace >= face.lo + 7 && alongFace <= face.hi - 7 ? d : Infinity;
}

function rayCanHit(s, c, shot, angle, delay, muzzle, margin) {
  const me = s.self;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let x = me.x + dx * muzzle, y = me.y + dy * muzzle;
  const speed = c.bulletSpeed;
  const limit = Math.min(c.bulletLife, shot.time + 0.17);
  const first = cast(s, c, x, y, dx, dy, speed * limit);
  if (first?.axis === -1) return false;
  const hitRadius = Math.max(2, (shot.e.radius ?? c.radius) + c.bulletRadius - margin);
  let start = 0;
  let stop = first ? Math.max(0, (first.distance - 0.4) / speed) : limit;

  if (shot.face) {
    const bounce = faceDistance(shot.face, x, y, dx, dy);
    if (!first || first.kind !== c.steel || first.axis !== shot.face.axis ||
        !Number.isFinite(bounce) || Math.abs(first.distance - bounce) > 0.65) return false;
    start = first.distance / speed;
    if (allyOnLeg(s, c, x, y, dx * speed, dy * speed, 0, start, delay)) return false;
    x += dx * first.distance;
    y += dy * first.distance;
    if (shot.face.axis === 0) dx = -dx;
    else dy = -dy;
    x += dx * 0.05;
    y += dy * 0.05;
    start += 0.05 / speed;
    if (start >= limit) return false;
    const next = cast(s, c, x, y, dx, dy, speed * (limit - start));
    if (next?.axis === -1) return false;
    stop = next ? start + Math.max(0, next.distance - 0.4) / speed : limit;
  }

  const impact = pathContact(shot.path, delay, x, y, dx * speed, dy * speed, start, stop, hitRadius);
  return Number.isFinite(impact) &&
    !allyOnLeg(s, c, x, y, dx * speed, dy * speed, start, impact, delay);
}

function aimSolution(s, c, target, muzzle, dt, face, locked) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  const directLimit = target.track.speed < 0.22 * c.speed ? 1.30 : 1.13;
  const limit = Math.min(c.bulletLife, face ? 1.36 : directLimit);
  let point = target.path[0], angle = 0, length = 0, time = 0, settle = 0;

  for (let i = 0; i < 5; i++) {
    const x = face?.axis === 0 ? 2 * face.at - point.x : point.x;
    const y = face?.axis === 1 ? 2 * face.at - point.y : point.y;
    length = Math.hypot(x - me.x, y - me.y);
    if (length < 0.1) return null;
    time = Math.max(0, length - muzzle) / c.bulletSpeed;
    if (time > limit + 0.18) return null;
    angle = Math.atan2(y - me.y, x - me.x);
    settle = clamp(Math.abs(delta(angle, turret)) / c.turretRate - dt, 0, 0.21);
    if (i < 4) point = targetAt(target.path, time + settle);
  }

  if (time > limit) return null;
  if (face) {
    const normal = face.axis === 0 ? point.x : point.y;
    if ((normal - face.at) * face.sign < 7) return null;
    const bounce = faceDistance(face, me.x, me.y, Math.cos(angle), Math.sin(angle));
    if (bounce <= muzzle + 2 || bounce >= length - 8) return null;
  }

  const e = target.e;
  const damage = c.damage + (face ? c.ricochetBonus : 0);
  let score = 33 - 20 * time - Math.abs(delta(angle, turret)) * 3.4 -
    time * (0.075 * target.track.variation + 4.2 * target.track.speed / c.speed);
  if (face) score -= 7;
  if (e.shield) score -= 6;
  else if (e.hp <= damage) score += 22;
  else if (e.hp <= 2 * damage) score += 7;
  if (!face && target.distance < 125) score += 4;
  if (e.id === locked) score += 2.6;
  return { e, path: target.path, face, angle, time, settle, score };
}

function bankOptions(s, c, targets, muzzle) {
  const me = s.self;
  const options = [];
  const limit = Math.min(c.bulletLife, 1.36) * c.bulletSpeed + muzzle;
  for (const target of targets.slice(0, 4)) {
    const e = target.e;
    for (const face of c.faces) {
      const own = (face.axis === 0 ? me.x : me.y) - face.at;
      const other = (face.axis === 0 ? e.x : e.y) - face.at;
      if (own * face.sign < 4 || other * face.sign < 7 ||
          Math.abs(own) + Math.abs(other) > limit + 45) continue;
      const dx = (face.axis === 0 ? 2 * face.at - e.x : e.x) - me.x;
      const dy = (face.axis === 1 ? 2 * face.at - e.y : e.y) - me.y;
      const length = Math.hypot(dx, dy);
      if (length > limit + 52 || length < 1) continue;
      const normal = face.axis === 0 ? dx : dy;
      if (Math.abs(normal) < 0.19 * length) continue;
      const fraction = -own / normal;
      const along = face.axis === 0 ? me.y + dy * fraction : me.x + dx * fraction;
      if (along < face.lo - 22 || along > face.hi + 22) continue;
      const priority = length - (!e.shield && e.hp <= c.damage + c.ricochetBonus ? 145 : 0);
      options.push({ target, face, priority });
    }
  }
  options.sort((a, b) => a.priority - b.priority);
  return options.slice(0, 12);
}

function chooseShot(s, c, memory, dt, planning) {
  const me = s.self;
  const turret = me.turretAngle ?? me.angle;
  const muzzle = (me.radius ?? c.radius) + c.muzzleInset;
  const cooldown = me.cooldown ?? 0;
  const ranked = [];

  for (const e of s.enemies || []) {
    const distance = Math.hypot(e.x - me.x, e.y - me.y);
    const priority = distance - (!e.shield && e.hp <= c.damage ? 90 :
      !e.shield && e.hp <= 2 * c.damage ? 45 : 0) - (memory.lock === e.id ? 15 : 0);
    ranked.push({ e, distance, priority });
  }
  ranked.sort((a, b) => a.priority - b.priority);

  const targets = [];
  const shots = [];
  for (const candidate of ranked.slice(0, 8)) {
    if (candidate.distance > Math.min(c.bulletLife, 1.49) *
        (c.bulletSpeed + c.speed * Math.max(1, c.boostScale)) + muzzle) continue;
    const track = memory.tracks.get(candidate.e.id);
    const target = { ...candidate, track, path: targetPath(s, c, candidate.e, track) };
    targets.push(target);
    const shot = aimSolution(s, c, target, muzzle, dt, null, memory.lock);
    if (shot && rayCanHit(s, c, shot, shot.angle, shot.settle, muzzle, 3)) shots.push(shot);
  }

  const directScore = shots.reduce((best, shot) => Math.max(best, shot.score), -Infinity);
  if (c.bounces > 0 && cooldown <= Math.min(0.36, 0.58 * c.cooldown) && directScore < 30) {
    let bank = null;
    if (memory.bank) {
      const target = targets.find(t => t.e.id === memory.bank.id);
      if (target) {
        const trial = aimSolution(s, c, target, muzzle, dt, memory.bank.face, memory.lock);
        if (trial && rayCanHit(s, c, trial, trial.angle, trial.settle, muzzle, 5.5)) bank = trial;
      }
    }

    if (!planning && s.tick >= memory.bankAt) {
      memory.bankAt = s.tick + 7;
      for (const option of bankOptions(s, c, targets, muzzle)) {
        const trial = aimSolution(s, c, option.target, muzzle, dt, option.face, memory.lock);
        if (!trial || trial.score < directScore - 3 || bank && trial.score <= bank.score) continue;
        if (rayCanHit(s, c, trial, trial.angle, trial.settle, muzzle, 5.5)) bank = trial;
      }
    }
    memory.bank = bank ? { id: bank.e.id, face: bank.face } : null;
    if (bank) shots.push(bank);
  }

  shots.sort((a, b) => b.score - a.score);
  const best = shots[0];
  if (best && cooldown <= dt + 1e-6) {
    for (const shot of shots) {
      if (shot.score < best.score - 9 && Math.abs(delta(best.angle, turret)) < 0.28) break;
      const error = delta(shot.angle, turret);
      const step = clamp(error, -c.turretRate * dt, c.turretRate * dt);
      const next = turret + step;
      const width = (shot.e.radius ?? c.radius) + c.bulletRadius;
      const roughWindow = clamp(1.25 * width / (muzzle + shot.time * c.bulletSpeed), 0.032, 0.72);
      if (Math.abs(error) > roughWindow) continue;
      const margin = shot.face ? 5.5 : 2.6;
      if (!rayCanHit(s, c, shot, turret, 0, muzzle, margin)) continue;
      if (Math.abs(step) > 1e-5 && !rayCanHit(s, c, shot, next, 0, muzzle, margin)) continue;
      memory.lock = shot.e.id;
      return { angle: shot.angle, fire: true };
    }
  }

  if (best) {
    memory.lock = best.e.id;
    return { angle: best.angle, fire: false };
  }
  memory.lock = null;

  const weak = ranked.find(t => !t.e.shield && t.e.hp <= 2 * c.damage &&
    t.distance > 65 && t.distance < 290);
  if (weak && me.hp >= 3 * c.damage && edge(s, c, me.x, me.y, 1.5) < -18) {
    const angle = Math.atan2(weak.e.y - me.y, weak.e.x - me.x);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const wall = cast(s, c, me.x + dx * muzzle, me.y + dy * muzzle, dx, dy, weak.distance - muzzle);
    if (wall?.kind === c.brick && s.arena.durability?.[wall.row]?.[wall.col] === 1) {
      const x = (wall.col + 0.5) * c.size, y = (wall.row + 0.5) * c.size;
      const brickAngle = Math.atan2(y - me.y, x - me.x);
      const bx = Math.cos(brickAngle), by = Math.sin(brickAngle);
      const length = Math.hypot(x - me.x, y - me.y);
      const test = cast(s, c, me.x + bx * muzzle, me.y + by * muzzle, bx, by, length);
      if (test?.col === wall.col && test?.row === wall.row &&
          !allyOnLeg(s, c, me.x + bx * muzzle, me.y + by * muzzle,
            bx * c.bulletSpeed, by * c.bulletSpeed, 0, test.distance / c.bulletSpeed, 0)) {
        return { angle: brickAngle, fire: cooldown <= dt + 1e-6 &&
          Math.abs(delta(brickAngle, turret)) < 0.031 };
      }
    }
  }

  const next = ranked[0]?.e;
  return { angle: next ? Math.atan2(next.y - me.y, next.x - me.x) : turret, fire: false };
}
```