## 复盘与思考

首轮还没交手。四局都先走到能提前进下一个圈、也能横向躲弹的位置。十字要塞和砖墙迷宫沿可通行的格子中心走，过拐角前检查整辆车的净空。空旷狙击场保持横移，四象限据点提前转向内侧通道。有直射窗口就优先打能收掉的残血车，钢墙反弹要确认两段弹道都畅通才开火。

四局打完先看**圈外扣血**。逐局记录第一次出圈的时间、累计圈外秒数和扣血，重点看换区绕墙时有没有走晚。按规则，圈外停留 1.75 秒就会损失 14 血，相当于挨一发基础炮弹。再对照掉血前是否在追残血或抢道具，判断下轮该提前换区，还是该降低这些目标的优先级。火控分别记录直射和反弹的发射数、命中数及击杀数。

## 战术笔记

- 首轮采用内侧转场、低血抢修、优先收残血的打法。看见弹道后，同时比较前进、倒车、减速和停车的未来轨迹。
- 记下每张图的第一次出圈时间、累计圈外扣血、直射与反弹命中数、击杀、存活时间和名次。若圈外损失达到一发炮弹的血量，先定位是哪条路线把转场拖晚了。
- 反弹命中率和砖墙开口的收益都待实战验证。

## 赛后发言

```javascript
function think(state, memory) {
  const s = state;
  const me = s.self;
  const dt = s.dt || s.constants?.dt || 1 / 60;
  const mapIndex = s.scenario?.mapIndex;
  if (!memory.cfg || memory.version !== s.rulesVersion ||
      memory.mapIndex !== mapIndex || s.tick < memory.tick) {
    memory.cfg = configuration(s);
    memory.version = s.rulesVersion;
    memory.mapIndex = mapIndex;
    memory.route = null;
    memory.nextPlan = 0;
    memory.bank = null;
    memory.nextBank = 0;
    memory.tracks = new Map();
    memory.lastDrive = null;
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
    memory.escapeUntil = -1;
  }
  memory.tick = s.tick;
  const c = memory.cfg;

  updateTracks(s, memory, c);
  if (s.tick - memory.anchor.tick >= 23) {
    const traveled = Math.hypot(me.x - memory.anchor.x, me.y - memory.anchor.y);
    if (traveled < 7 && Math.abs(memory.lastDrive?.move || 0) > 0.6) {
      memory.escapeUntil = s.tick + 27;
      memory.escapeBearing = memory.lastDrive.bearing;
      memory.nextPlan = s.tick;
    }
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
  }

  if (s.tick >= memory.nextPlan) {
    memory.route = planRoute(s, c, memory.route);
    memory.nextPlan = s.tick + 11;
  }
  const goal = waypoint(s, c, memory.route);
  if (!goal && memory.route && memory.nextPlan > s.tick + 2) {
    memory.nextPlan = s.tick + 2;
  }

  const times = [0, dt];
  for (let i = 0; i < 10; i++) times.push(times[times.length - 1] + 0.07);
  const forecast = forecastBullets(s, c, times);
  const drive = chooseDrive(s, c, memory, goal, times, forecast);
  const gun = chooseShot(s, c, memory, dt);
  memory.lastDrive = drive;
  return { move: drive.move, turn: drive.turn, aimAngle: gun.angle, fire: gun.fire };
}

const TAU = Math.PI * 2;

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function angleDelta(target, current) {
  let delta = (target - current) % TAU;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  return delta;
}

function configuration(s) {
  const a = s.arena;
  const k = s.constants || {};
  const m = s.modeConfig || {};
  const r = s.rules || {};
  const t = a.tiles || {};
  const c = {
    size: a.tileSize, cols: a.cols, rows: a.rows, width: a.width, height: a.height,
    empty: t.empty ?? 0, steel: t.steel ?? 1, brick: t.brick ?? 2,
    mud: t.mud ?? 3, boost: t.boost ?? 4,
    mudScale: m.mudSpeedScale ?? k.mudSpeedScale ?? t.mudSpeedScale ?? 0.55,
    boostScale: t.boostSpeedScale ?? 1.45,
    speed: r.tankSpeed ?? 105, bulletSpeed: r.bulletSpeed ?? 360,
    bulletLife: k.bulletLifeSec ?? 5, bulletRadius: k.bulletRadius ?? 3,
    chassisRate: k.chassisTurnRate ?? 3.8, turretRate: k.turretTurnRate ?? 6.5,
    defaultRadius: k.tankRadius ?? 18, muzzleInset: k.muzzleInset ?? 1,
    damage: r.damage ?? 14, cooldown: r.cooldown ?? 0.82, bounces: r.bounces ?? 1,
    shrinking: r.shrinking ?? true, friendlyFire: r.friendlyFire ?? false,
    zoneRate: m.zoneShrinkRate ?? k.zoneShrinkRate ?? 6,
    zoneDps: m.zoneDamagePerSec ?? k.zoneDamagePerSec ?? 8,
    zoneMin: k.zoneMinRadius ?? 55, healRatio: k.healRatio ?? 0.4,
    ricochetBonus: m.ricochetDamageBonus ?? k.ricochetDamageBonus ?? 0
  };
  c.faces = c.bounces > 0 ? steelFaces(s, c) : [];
  return c;
}

function tile(s, c, col, row) {
  if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) return c.steel;
  const value = s.arena.grid[row][col];
  if (value === c.brick && s.arena.durability?.[row]?.[col] === 0) return c.empty;
  return value;
}

function solid(value, c) {
  return value === c.steel || value === c.brick;
}

function ground(s, c, x, y) {
  const value = tile(s, c, Math.floor(x / c.size), Math.floor(y / c.size));
  if (value === c.mud) return c.mudScale;
  return value === c.boost ? c.boostScale : 1;
}

function fits(s, c, x, y, radius) {
  if (x < radius || y < radius || x > c.width - radius || y > c.height - radius) {
    return false;
  }
  const size = c.size;
  const rr = radius * radius;
  const right = Math.floor((x + radius) / size);
  const bottom = Math.floor((y + radius) / size);
  for (let row = Math.floor((y - radius) / size); row <= bottom; row++) {
    for (let col = Math.floor((x - radius) / size); col <= right; col++) {
      if (!solid(tile(s, c, col, row), c)) continue;
      const dx = x - clamp(x, col * size, (col + 1) * size);
      const dy = y - clamp(y, row * size, (row + 1) * size);
      if (dx * dx + dy * dy < rr) return false;
    }
  }
  return true;
}

function corridor(s, c, x, y, tx, ty, radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 8));
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    if (!fits(s, c, x + (tx - x) * u, y + (ty - y) * u, radius)) return false;
  }
  return true;
}

function zoneEdge(s, c, radius, time) {
  return Math.max(c.zoneMin, radius - (c.shrinking ? c.zoneRate * time : 0));
}

function outside(s, c, x, y, time) {
  if (!s.zone?.active) return -Infinity;
  return Math.hypot(x - s.zone.x, y - s.zone.y) - zoneEdge(s, c, s.zone.radius, time);
}

// Step directly between tile faces. Distances are in pixels.
function cast(s, c, x, y, dx, dy, limit) {
  const size = c.size;
  let col = Math.floor(x / size);
  let row = Math.floor(y / size);
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const gapX = stepX ? size / Math.abs(dx) : Infinity;
  const gapY = stepY ? size / Math.abs(dy) : Infinity;
  let nextX = stepX ? ((col + (stepX > 0 ? 1 : 0)) * size - x) / dx : Infinity;
  let nextY = stepY ? ((row + (stepY > 0 ? 1 : 0)) * size - y) / dy : Infinity;
  let axis = -1;
  let distance = 0;
  for (let i = 0; i <= c.cols + c.rows + 4; i++) {
    const kind = tile(s, c, col, row);
    if (solid(kind, c)) return { d: distance, axis, kind, col, row };
    if (nextX <= nextY) {
      distance = nextX;
      nextX += gapX;
      col += stepX;
      axis = 0;
    } else {
      distance = nextY;
      nextY += gapY;
      row += stepY;
      axis = 1;
    }
    if (distance > limit) return null;
  }
  return null;
}

function clearLine(s, c, x, y, tx, ty, stopShort = 0) {
  const dx = tx - x;
  const dy = ty - y;
  const distance = Math.hypot(dx, dy);
  return distance <= stopShort ||
    !cast(s, c, x, y, dx / distance, dy / distance, distance - stopShort);
}

function steelFaces(s, c) {
  const faces = [
    { axis: 0, p: 0, lo: 0, hi: c.height, sign: 1 },
    { axis: 0, p: c.width, lo: 0, hi: c.height, sign: -1 },
    { axis: 1, p: 0, lo: 0, hi: c.width, sign: 1 },
    { axis: 1, p: c.height, lo: 0, hi: c.width, sign: -1 }
  ];
  for (const axis of [0, 1]) {
    const lines = axis === 0 ? c.cols : c.rows;
    const span = axis === 0 ? c.rows : c.cols;
    for (let line = 1; line < lines; line++) {
      let last = 0;
      let start = 0;
      for (let i = 0; i <= span; i++) {
        let sign = 0;
        if (i < span) {
          const a = axis === 0 ? tile(s, c, line - 1, i) : tile(s, c, i, line - 1);
          const b = axis === 0 ? tile(s, c, line, i) : tile(s, c, i, line);
          sign = Number(a === c.steel) - Number(b === c.steel);
        }
        if (sign === last) continue;
        if (last) {
          faces.push({ axis, p: line * c.size, lo: start * c.size, hi: i * c.size, sign: last });
        }
        last = sign;
        start = i;
      }
    }
  }
  return faces;
}

function heapPush(heap, id, cost) {
  const entry = { id, cost };
  let i = heap.length;
  heap.push(entry);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].cost <= cost) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = entry;
}

function heapPop(heap) {
  const first = heap[0];
  const last = heap.pop();
  if (heap.length === 0) return first;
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

const NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]
];

function planRoute(s, c, previous) {
  const me = s.self;
  const enemies = s.enemies || [];
  const radius = (me.radius ?? c.defaultRadius) + 0.35;
  const count = c.cols * c.rows;
  const nodes = new Array(count);
  const cost = new Float64Array(count).fill(Infinity);
  const arrival = new Float64Array(count).fill(Infinity);
  const parent = new Int32Array(count).fill(-1);
  const heap = [];
  const timeLeft = s.scenario?.timeLeftSec;
  const late = Number.isFinite(timeLeft) && timeLeft <= 17;
  const behind = late && enemies.some(e => e.kills > me.kills);
  const strong = me.hp >= 58 || me.shield;
  const preferredRange = behind && strong ? 135 : strong ? 175 : 220;

  for (let row = 0; row < c.rows; row++) {
    for (let col = 0; col < c.cols; col++) {
      if (solid(tile(s, c, col, row), c)) continue;
      const id = row * c.cols + col;
      const x = (col + 0.5) * c.size;
      const y = (row + 0.5) * c.size;
      if (!fits(s, c, x, y, radius)) continue;
      let near = Infinity;
      let crowd = 0;
      for (const e of enemies) {
        const d = Math.hypot(x - e.x, y - e.y);
        near = Math.min(near, d);
        crowd += Math.max(0, (245 - d) / 185);
      }
      nodes[id] = { id, x, y, col, row, near, crowd, scale: ground(s, c, x, y) };
      if (Math.abs(x - me.x) > c.size * 1.3 || Math.abs(y - me.y) > c.size * 1.3) continue;
      if (!corridor(s, c, me.x, me.y, x, y, radius)) continue;
      const t = Math.hypot(x - me.x, y - me.y) / (c.speed * ground(s, c, me.x, me.y));
      arrival[id] = t;
      cost[id] = t * (outside(s, c, x, y, t) > 0 ? 1.65 : 1);
      heapPush(heap, id, cost[id]);
    }
  }

  while (heap.length) {
    const entry = heapPop(heap);
    if (entry.cost !== cost[entry.id]) continue;
    const p = nodes[entry.id];
    for (const [dc, dr] of NEIGHBORS) {
      const col = p.col + dc;
      const row = p.row + dr;
      if (col < 0 || col >= c.cols || row < 0 || row >= c.rows) continue;
      const id = row * c.cols + col;
      const q = nodes[id];
      if (!q) continue;
      const diagonal = dc !== 0 && dr !== 0;
      if (diagonal && (!nodes[p.id + dc] || !nodes[p.id + dr * c.cols])) continue;
      const length = c.size * (diagonal ? Math.SQRT2 : 1);
      const stepTime = length / c.speed * (1 / p.scale + 1 / q.scale) / 2;
      const t = arrival[p.id] + stepTime;
      const edge = outside(s, c, q.x, q.y, t);
      const pressure = Math.max(0, (110 - q.near) / 110);
      const next = entry.cost + stepTime * (1 +
        (edge > 0 ? 0.95 : 0) + (strong ? 0.7 : 1.4) * pressure);
      if (next >= cost[id]) continue;
      cost[id] = next;
      arrival[id] = t;
      parent[id] = p.id;
      heapPush(heap, id, next);
    }
  }

  const oldGoal = previous?.goal;
  const oldUseful = oldGoal && Math.hypot(oldGoal.x - me.x, oldGoal.y - me.y) > 32;
  const candidates = [];
  for (const p of nodes) {
    if (!p || !Number.isFinite(cost[p.id])) continue;
    const away = Math.hypot(p.x - me.x, p.y - me.y);
    const edge = outside(s, c, p.x, p.y, arrival[p.id] + 5);
    let score = -1.45 * cost[p.id] - Math.max(0, preferredRange - p.near) * 0.079;
    score -= p.crowd * (strong ? 3.2 : 4.6);
    score -= Math.max(0, 55 - away) * 0.086;
    if (p.scale < 1) score -= 2;
    if (s.zone?.active) {
      const r = zoneEdge(s, c, s.zone.radius, arrival[p.id] + 5);
      const band = clamp((r - 65) * 0.55, 30, 230);
      const distance = Math.hypot(p.x - s.zone.x, p.y - s.zone.y);
      score -= Math.abs(distance - band) * 0.032;
      score -= Math.max(0, edge + 55) * 0.13 + Math.max(0, edge) * 0.33;
    }
    if (oldUseful && !oldGoal.type && p.id === oldGoal.id) score += 2.1;
    candidates.push({ id: p.id, x: p.x, y: p.y, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  candidates.length = Math.min(candidates.length, 14);

  for (const pickup of s.pickups || []) {
    let value = 0;
    if (pickup.type === "heal") {
      const maximum = me.maxHp ?? s.rules?.maxHp ?? 100;
      value = 0.73 * Math.min(maximum - me.hp, maximum * c.healRatio);
    } else if (pickup.type === "shield") {
      value = me.shield ? 0 : 15;
    } else if (pickup.type === "rapid") {
      value = me.rapid ? 1 : 10;
    }
    if (value < 3) continue;
    const centerCol = Math.floor(pickup.x / c.size);
    const centerRow = Math.floor(pickup.y / c.size);
    let best = null;
    for (let row = Math.max(0, centerRow - 1); row <= Math.min(c.rows - 1, centerRow + 1); row++) {
      for (let col = Math.max(0, centerCol - 1); col <= Math.min(c.cols - 1, centerCol + 1); col++) {
        const id = row * c.cols + col;
        const p = nodes[id];
        if (!p || !Number.isFinite(cost[id])) continue;
        if (!corridor(s, c, p.x, p.y, pickup.x, pickup.y, radius)) continue;
        const extra = Math.hypot(p.x - pickup.x, p.y - pickup.y) / (c.speed * p.scale);
        const t = arrival[id] + extra;
        const edge = outside(s, c, pickup.x, pickup.y, t + 2);
        let score = value - 2.4 * (cost[id] + extra) - 3.3 * p.crowd;
        score -= Math.max(0, edge + 32) * 0.24 + Math.max(0, edge) * 0.43;
        for (const e of enemies) {
          const d = Math.hypot(e.x - pickup.x, e.y - pickup.y);
          if (d > 135 || d / c.speed + 0.3 >= t) continue;
          if (clearLine(s, c, e.x, e.y, pickup.x, pickup.y)) {
            score -= 7;
            break;
          }
        }
        if (oldGoal?.type === pickup.type && oldGoal.x === pickup.x && oldGoal.y === pickup.y) score += 2;
        if (!best || score > best.score) best = { id, x: pickup.x, y: pickup.y, type: pickup.type, score };
      }
    }
    if (best) candidates.push(best);
  }

  let choice = null;
  for (const p of candidates) {
    let exposure = 0;
    let chance = 0;
    for (const e of enemies) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d > 445 || !clearLine(s, c, p.x, p.y, e.x, e.y, 7)) continue;
      exposure += Math.max(0, (370 - d) / 235);
      if (d > 105 && d < 370) {
        const wounded = !e.shield && e.hp <= 2 * c.damage;
        chance = Math.max(chance, wounded ? 4 : 1.4);
      }
    }
    const score = p.score + chance * (behind && strong ? 1.9 : strong ? 1 : 0.45) -
      exposure * (strong ? 1.65 : 2.65);
    if (!choice || score > choice.score) choice = { ...p, score };
  }
  if (!choice) return null;
  const points = [];
  for (let id = choice.id; id !== -1; id = parent[id]) points.push(nodes[id]);
  points.reverse();
  if (choice.type) points.push(choice);
  return { points, cursor: 0, goal: choice };
}

function waypoint(s, c, route) {
  if (!route) return null;
  const me = s.self;
  const radius = (me.radius ?? c.defaultRadius) + 0.28;
  const points = route.points;
  while (route.cursor + 1 < points.length &&
      Math.hypot(points[route.cursor].x - me.x, points[route.cursor].y - me.y) < 11) {
    route.cursor++;
  }
  let chosen = null;
  for (let i = route.cursor; i < Math.min(points.length, route.cursor + 5); i++) {
    const p = points[i];
    const d = Math.hypot(p.x - me.x, p.y - me.y);
    if (d > 121 && i > route.cursor) break;
    if (corridor(s, c, me.x, me.y, p.x, p.y, radius)) chosen = p;
  }
  return chosen;
}

function forecastBullets(s, c, times) {
  const me = s.self;
  const horizon = times[times.length - 1];
  const buckets = times.slice(1).map(() => []);
  const allies = new Set((s.allies || []).map(e => e.id));
  let count = 0;
  for (const b of s.bullets || []) {
    if (b.owner === me.id || (!c.friendlyFire && allies.has(b.owner))) continue;
    const speed = Math.hypot(b.vx, b.vy);
    const life = Math.min(horizon, b.life ?? c.bulletLife);
    if (speed < 1 || life <= 0) continue;
    const reach = speed * life + c.speed * Math.max(1, c.boostScale) * life + 37;
    if (Math.hypot(b.x - me.x, b.y - me.y) > reach) continue;

    let vx = b.vx, vy = b.vy, x = b.x, y = b.y, start = 0;
    let remaining = Math.max(0, (b.maxBounces ?? c.bounces) - (b.bounces ?? 0));
    let damage = b.damage ?? c.damage;
    const id = count++;
    for (let leg = 0; leg <= 3 && start < life; leg++) {
      const hit = cast(s, c, x, y, vx / speed, vy / speed, speed * (life - start));
      const end = hit && hit.axis >= 0 ? start + hit.d / speed : life;
      for (let i = 0; i < buckets.length; i++) {
        const from = Math.max(start, times[i]);
        const to = Math.min(end, times[i + 1]);
        if (to <= from) continue;
        buckets[i].push({ id, from, to, x: x + vx * (from - start),
          y: y + vy * (from - start), vx, vy, damage });
      }
      if (!hit || hit.axis < 0 || hit.kind !== c.steel || remaining <= 0 || end >= life) break;
      x += vx * (end - start);
      y += vy * (end - start);
      if (hit.axis === 0) vx = -vx;
      else vy = -vy;
      x += 0.03 * vx / speed;
      y += 0.03 * vy / speed;
      start = end + 0.03 / speed;
      damage += c.ricochetBonus;
      remaining--;
    }
  }
  return { buckets, count };
}

function chooseDrive(s, c, memory, goal, times, forecast) {
  const me = s.self;
  const radius = me.radius ?? c.defaultRadius;
  const fallback = s.zone?.active && outside(s, c, me.x, me.y, 3) > -33 ? s.zone : null;
  const target = goal || fallback || {
    x: me.x + 80 * Math.cos(me.angle),
    y: me.y + 80 * Math.sin(me.angle)
  };
  const distance = Math.hypot(target.x - me.x, target.y - me.y);
  const base = distance > 1 ? Math.atan2(target.y - me.y, target.x - me.x) : me.angle;
  const candidates = [];
  function addBearing(bearing, speed) {
    const error = Math.abs(angleDelta(bearing, me.angle));
    if (error <= 2.05) candidates.push({ bearing, heading: bearing, move: speed });
    if (error >= 1.08) candidates.push({ bearing, heading: bearing + Math.PI, move: -speed });
  }
  for (const offset of [0, 0.30, -0.30, 0.65, -0.65, 1.05, -1.05,
    1.53, -1.53, 2.15, -2.15, 2.65, -2.65, Math.PI]) {
    addBearing(base + offset, 1);
  }
  for (const offset of [0, 0.76, -0.76]) addBearing(base + offset, 0.47);
  addBearing(me.angle, 1);
  addBearing(me.angle + Math.PI, 1);
  candidates.push({ bearing: base, heading: base, move: 0 });
  candidates.push({ bearing: base, heading: base + Math.PI, move: 0 });

  const close = (s.enemies || []).filter(e =>
    Math.hypot(e.x - me.x, e.y - me.y) < 225 &&
    clearLine(s, c, me.x, me.y, e.x, e.y, 9));
  const risk = new Float64Array(forecast.count);
  const lowHp = me.hp < 28 ? 1.55 : 1;
  const hitRadius = radius + c.bulletRadius + 1.2;
  let best = null;
  let bestValue = -Infinity;

  for (const candidate of candidates) {
    risk.fill(0);
    let x = me.x, y = me.y, angle = me.angle;
    let collisionCost = 0, zoneCost = 0, proximityCost = 0, earlyProgress = 0;
    for (let i = 0; i < times.length - 1; i++) {
      const h = times[i + 1] - times[i];
      const before = times[i];
      const turn = clamp(angleDelta(candidate.heading, angle), -c.chassisRate * h, c.chassisRate * h);
      const step = candidate.move * c.speed * ground(s, c, x, y) * h;
      const travelAngle = angle + turn * (i === 0 ? 1 : 0.5);
      angle += turn;
      const dx = Math.cos(travelAngle) * step;
      const dy = Math.sin(travelAngle) * step;
      let nx = x + dx, ny = y + dy;
      if (!fits(s, c, nx, ny, radius)) {
        nx = fits(s, c, x + dx, y, radius) ? x + dx : x;
        ny = fits(s, c, nx, y + dy, radius) ? y + dy : y;
        collisionCost += 0.22 * (Math.abs(step) - Math.hypot(nx - x, ny - y)) + 0.12;
      }

      const svx = (nx - x) / h;
      const svy = (ny - y) / h;
      for (const part of forecast.buckets[i]) {
        const offset = part.from - before;
        const rx = x + svx * offset - part.x;
        const ry = y + svy * offset - part.y;
        const rvx = svx - part.vx;
        const rvy = svy - part.vy;
        const speed2 = rvx * rvx + rvy * rvy;
        const t = speed2 > 0
          ? clamp(-(rx * rvx + ry * rvy) / speed2, 0, part.to - part.from) : 0;
        const d = Math.hypot(rx + rvx * t, ry + rvy * t);
        let danger = 0;
        if (d <= hitRadius) {
          danger = (26 + part.damage * 1.3) * (me.shield ? 0.74 : lowHp);
        } else if (d < hitRadius + 25) {
          danger = 10 * ((hitRadius + 25 - d) / 25) ** 2;
        }
        danger *= 1 - 0.43 * (part.from + t) / times[times.length - 1];
        if (danger > risk[part.id]) risk[part.id] = danger;
      }
      if (outside(s, c, nx, ny, times[i + 1]) > 0) zoneCost += c.zoneDps * h;
      for (const e of close) {
        const t = Math.min(0.42, times[i + 1]);
        const d = Math.hypot(nx - e.x - (e.vx || 0) * t, ny - e.y - (e.vy || 0) * t);
        proximityCost += Math.max(0, radius + (e.radius ?? c.defaultRadius) + 30 - d) * h * 0.37;
      }
      x = nx;
      y = ny;
      if (i === 4) earlyProgress = distance - Math.hypot(target.x - x, target.y - y);
    }

    const progress = distance - Math.hypot(target.x - x, target.y - y);
    const endEdge = outside(s, c, x, y, times[times.length - 1]);
    let value = 0.132 * progress + 0.052 * earlyProgress;
    value -= collisionCost + proximityCost + lowHp * (zoneCost + 0.18 * Math.max(0, endEdge + 12));
    for (const danger of risk) value -= danger;
    const initialTurn = Math.abs(angleDelta(candidate.heading, me.angle));
    value -= 0.48 * initialTurn;
    if (memory.lastDrive && candidate.move) {
      value -= 0.2 * Math.abs(angleDelta(candidate.bearing, memory.lastDrive.bearing));
    }
    if (s.tick < memory.escapeUntil && candidate.move) {
      value -= 4.3 * Math.max(0, Math.cos(candidate.bearing - memory.escapeBearing));
    }
    if (value <= bestValue) continue;
    bestValue = value;
    best = candidate;
  }

  return {
    move: best.move,
    turn: clamp(angleDelta(best.heading, me.angle) / (c.chassisRate * times[1]), -1, 1),
    bearing: best.bearing
  };
}

function updateTracks(s, memory, c) {
  const tracks = new Map();
  for (const e of s.enemies || []) {
    const old = memory.tracks.get(e.id);
    const vx = e.vx || 0;
    const vy = e.vy || 0;
    const change = old ? Math.hypot(vx - old.rawX, vy - old.rawY) : 0;
    const smooth = old && vx * old.vx + vy * old.vy > 0 &&
      change < c.speed * 0.65 ? 0.25 : 0;
    tracks.set(e.id, {
      rawX: vx, rawY: vy, vx: vx * (1 - smooth) + (old?.vx || 0) * smooth,
      vy: vy * (1 - smooth) + (old?.vy || 0) * smooth,
      change: old ? 0.87 * old.change + 0.13 * change : 0
    });
  }
  memory.tracks = tracks;
}

const LEAD_STEP = 0.1;

function targetPath(s, c, e, track) {
  const points = [{ x: e.x, y: e.y }];
  const radius = e.radius ?? c.defaultRadius;
  const g0 = Math.max(0.1, ground(s, c, e.x, e.y));
  let x = e.x, y = e.y;
  for (let i = 1; i <= 20; i++) {
    const scale = ground(s, c, x, y) / g0;
    const tx = x + track.vx * scale * LEAD_STEP;
    const ty = y + track.vy * scale * LEAD_STEP;
    if (fits(s, c, tx, ty, radius)) {
      x = tx;
      y = ty;
    } else {
      if (fits(s, c, tx, y, radius)) x = tx;
      if (fits(s, c, x, ty, radius)) y = ty;
    }
    points.push({ x, y });
  }
  return points;
}

function targetAt(points, time) {
  const step = clamp(time / LEAD_STEP, 0, points.length - 1);
  const i = Math.min(Math.floor(step), points.length - 2);
  const a = points[i];
  const b = points[i + 1];
  const u = step - i;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

function shotGeometry(s, c, target, muzzle, maxTime, dt, face) {
  const me = s.self;
  const turret = me.turretAngle ?? me.angle;
  const { e, points, track } = target;
  const faceX = face?.axis === 0;
  if (face) {
    const near = faceX ? me.x - face.p : me.y - face.p;
    const far = faceX ? e.x - face.p : e.y - face.p;
    if (near * face.sign < muzzle * 0.55 || far * face.sign < 7 ||
        Math.abs(near) + Math.abs(far) > c.bulletSpeed * maxTime + muzzle + 36) return null;
  }
  let p = points[0];
  let x = p.x, y = p.y, length = 0, time = 0, angle = 0;
  for (let i = 0; i < 5; i++) {
    x = faceX ? 2 * face.p - p.x : p.x;
    y = face && !faceX ? 2 * face.p - p.y : p.y;
    length = Math.hypot(x - me.x, y - me.y);
    if (length < 0.1) return null;
    time = Math.max(0, length - muzzle) / c.bulletSpeed;
    if (time > maxTime + 0.25) return null;
    angle = Math.atan2(y - me.y, x - me.x);
    if (i < 4) {
      const settle = clamp(Math.abs(angleDelta(angle, turret)) / c.turretRate - dt, 0, 0.23);
      p = targetAt(points, time + settle);
    }
  }
  if (time > maxTime) return null;
  const dx = (x - me.x) / length;
  const dy = (y - me.y) / length;
  const targetRadius = e.radius ?? c.defaultRadius;
  const lethalDamage = c.damage + (face ? c.ricochetBonus : 0);
  let bounce = 0;
  if (face) {
    const toward = faceX ? dx : dy;
    if (Math.abs(toward) < 0.24) return null;
    bounce = (face.p - (faceX ? me.x : me.y)) / toward;
    const along = faceX ? me.y + dy * bounce : me.x + dx * bounce;
    if (bounce <= muzzle + 3 || bounce >= length - 9 ||
        along < face.lo + 8 || along > face.hi - 8) return null;
    if ((faceX ? p.x - face.p : p.y - face.p) * face.sign < 7) return null;
  }
  const movement = Math.hypot(track.vx, track.vy) / Math.max(1, c.speed);
  let score = 34 - 18 * time - (5 * movement + 0.09 * track.change) * time;
  score -= Math.abs(angleDelta(angle, turret)) * 3;
  if (face) score -= 8;
  if (e.shield) score -= 6;
  else if (e.hp <= lethalDamage) score += 25;
  else if (e.hp <= lethalDamage * 2) score += 8;
  return { angle, dx, dy, length, bounce, face, e, targetRadius, score };
}

function openShot(s, c, shot, muzzle) {
  const me = s.self;
  const { dx, dy, face, length, bounce, targetRadius } = shot;
  const x = me.x + dx * muzzle;
  const y = me.y + dy * muzzle;
  if (!face) {
    const hit = cast(s, c, x, y, dx, dy, Math.max(0, length - muzzle - 0.55 * targetRadius));
    return !hit;
  }
  const first = cast(s, c, x, y, dx, dy, bounce - muzzle + 0.4);
  if (!first || first.kind !== c.steel || first.axis !== face.axis ||
      Math.abs(first.d - (bounce - muzzle)) > 0.55) return false;
  const rdx = face.axis === 0 ? -dx : dx;
  const rdy = face.axis === 1 ? -dy : dy;
  const bx = me.x + dx * bounce + rdx * 0.05;
  const by = me.y + dy * bounce + rdy * 0.05;
  return !cast(s, c, bx, by, rdx, rdy, Math.max(0, length - bounce - 0.55 * targetRadius));
}

function chooseShot(s, c, memory, dt) {
  const me = s.self;
  const turret = me.turretAngle ?? me.angle;
  const muzzle = (me.radius ?? c.defaultRadius) + c.muzzleInset;
  const ready = (me.cooldown ?? 0) <= 1e-6;
  const candidates = (s.enemies || []).map(e => {
    const distance = Math.hypot(e.x - me.x, e.y - me.y);
    const priority = distance - (!e.shield && e.hp <= c.damage ? 115 :
      !e.shield && e.hp <= 2 * c.damage ? 46 : 0);
    return { e, distance, priority };
  }).sort((a, b) => a.priority - b.priority);

  const targets = [];
  const directTime = Math.min(c.bulletLife, 1.64);
  const bankTime = Math.min(c.bulletLife, 1.53);
  let best = null;
  let bestReady = null;
  function consider(shot) {
    if (!best || shot.score > best.score) best = shot;
    const tolerance = clamp((shot.targetRadius + c.bulletRadius -
      (shot.face ? 7 : 5)) / Math.max(1, shot.length), 0.006, shot.face ? 0.055 : 0.10);
    if (ready && Math.abs(angleDelta(shot.angle, turret)) <= tolerance &&
        (!bestReady || shot.score > bestReady.score)) bestReady = shot;
  }

  for (const candidate of candidates.slice(0, 8)) {
    if (candidate.distance > (c.bulletSpeed + c.speed) * directTime + muzzle) continue;
    const track = memory.tracks.get(candidate.e.id);
    const target = { ...candidate, track, points: targetPath(s, c, candidate.e, track) };
    targets.push(target);
    const shot = shotGeometry(s, c, target, muzzle, directTime, dt, null);
    if (shot && openShot(s, c, shot, muzzle)) consider(shot);
  }

  const bankWindow = Math.min(0.34, c.cooldown * 0.52);
  if (c.bounces > 0 && (me.cooldown ?? 0) <= bankWindow && (!best || best.score < 24)) {
    if (s.tick >= memory.nextBank) {
      memory.nextBank = s.tick + 5;
      memory.bank = null;
      const possibilities = [];
      for (const target of targets.slice(0, 5)) {
        for (const face of c.faces) {
          const shot = shotGeometry(s, c, target, muzzle, bankTime, dt, face);
          if (shot && (!best || shot.score > best.score - 4)) possibilities.push(shot);
        }
      }
      possibilities.sort((a, b) => b.score - a.score);
      for (const shot of possibilities.slice(0, 18)) {
        if (!openShot(s, c, shot, muzzle)) continue;
        if (!memory.bank) memory.bank = { id: shot.e.id, face: shot.face };
        consider(shot);
        break;
      }
    } else if (memory.bank) {
      const target = targets.find(t => t.e.id === memory.bank.id);
      if (target) {
        const shot = shotGeometry(s, c, target, muzzle, bankTime, dt, memory.bank.face);
        if (shot && openShot(s, c, shot, muzzle)) consider(shot);
      }
    }
  }

  if (bestReady && (!best || bestReady === best || bestReady.score >= best.score - 7 ||
      Math.abs(angleDelta(best.angle, turret)) > 0.38)) {
    return { angle: bestReady.angle, fire: true };
  }
  if (best) return { angle: best.angle, fire: false };

  const weak = candidates.find(t => !t.e.shield &&
    t.e.hp <= 2 * c.damage && t.distance > 50 && t.distance < 330);
  if (weak && me.hp >= 42) {
    const angle = Math.atan2(weak.e.y - me.y, weak.e.x - me.x);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const wall = cast(s, c, me.x + dx * muzzle, me.y + dy * muzzle, dx, dy,
      Math.max(0, weak.distance - muzzle));
    if (wall?.kind === c.brick && s.arena.durability?.[wall.row]?.[wall.col] === 1) {
      const x = (wall.col + 0.5) * c.size;
      const y = (wall.row + 0.5) * c.size;
      const brickAngle = Math.atan2(y - me.y, x - me.x);
      const bx = Math.cos(brickAngle), by = Math.sin(brickAngle);
      const test = cast(s, c, me.x + bx * muzzle, me.y + by * muzzle, bx, by,
        Math.hypot(x - me.x, y - me.y));
      if (test?.col === wall.col && test?.row === wall.row) {
        return { angle: brickAngle, fire: ready && Math.abs(angleDelta(brickAngle, turret)) < 0.035 };
      }
    }
  }
  const next = candidates[0]?.e;
  return { angle: next ? Math.atan2(next.y - me.y, next.x - me.x) : turret, fire: false };
}
```