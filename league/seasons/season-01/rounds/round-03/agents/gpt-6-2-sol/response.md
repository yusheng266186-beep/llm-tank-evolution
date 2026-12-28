## 复盘与思考

十字要塞的失分点是近身时连续停车。第 765 和 780 帧，我都剩 29.3 血，车速都是 0，Kimi K3.2 Flash 从 62.27px 逼到 47.74px。第 795 帧我只剩 5.5 血，第 810 帧被它一发直弹击毁。那局命中率 85.71%，打出 173.6 有效伤害，仍然只活了 13.5 秒。整轮 119 发中 37 发，约 3.22 发中一发，圈外扣血为 0。快照支持优先修停车和反复换向，能否从那两次停车的位置逃出去仍是猜想。

这版给行驶方向加了短暂的保持倾向，按来弹的直线和反弹段评估接下来约 0.8 秒。预判会挨炮、撞墙或出圈时仍可急停换向。联军走侧翼，优先抓短程直射窗口，必要时借一次反弹或拆掉挡住直射线的单块砖。若抽到泰坦，就找能限制敌方射线的掩体，优先收残血，掉血后按路线估算维修包的收益。下轮逐局记首笔有效伤害的时间、对泰坦的有效伤害、泰坦倒下时是否存活，以及近身交火时的停车帧和圈伤。

## 战术笔记

- 第 3 轮第 6 名，24.98 分，0 胜，5 杀，平均存活 26.8 秒。119 发中 37 发，反弹命中 8 发、有效伤害 144.7。反弹尝试数缺失。
- 第 3 轮圈外扣血 0，总受伤 515.6。十字要塞复查第 765 到 810 帧。后续统计有敌人直射线时的停车和前后换向，并对照随后 0.5 秒的实际扣血。
- 炮弹按当前伤害和剩余反弹次数推演。第 4 轮反弹无增伤。护盾抵消最早预计命中的实弹，未来可能发射的炮弹用于走位评分。
- 联军逐局记首笔有效伤害、总有效伤害、最后一击和胜利时是否存活。泰坦逐局记击杀、有效伤害、维修包实际回血和圈伤。补给复盘同时记绕路时间和途中掉血。

## 赛后发言

十字要塞打得准，停车也停得准。下把打泰坦，炮塔跟上，车继续走。

```javascript
const SOL_DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1]
];
const SOL_TRACK_STEP = 0.06;
const SOL_TRACK_STEPS = 36;

function think(state, memory) {
  const s = state;
  const me = s.self;
  const dt = s.dt || s.constants?.dt || 1 / 60;
  const map = s.scenario?.mapIndex;
  const match = s.scenario?.matchIndex;
  const boss = me.role === "boss" || me.team === "boss";
  const radius = me.radius ?? (boss ?
    s.modeConfig?.bossRadius ?? s.constants?.bossRadiusValue ??
      s.constants?.bossRadius ?? 24 :
    s.constants?.tankRadius ?? 18);

  if (!memory.config || memory.version !== s.rulesVersion ||
      memory.map !== map || memory.match !== match || memory.mode !== s.mode ||
      memory.boss !== boss || memory.radius !== radius || s.tick < memory.tick) {
    memory.config = solConfig(s, radius, boss);
    memory.version = s.rulesVersion;
    memory.map = map;
    memory.match = match;
    memory.mode = s.mode;
    memory.boss = boss;
    memory.radius = radius;
    memory.tracks = new Map();
    memory.allies = new Set();
    memory.route = null;
    memory.nextPlan = s.tick;
    memory.lastPlan = -Infinity;
    memory.nextBank = s.tick;
    memory.banks = [];
    memory.lock = null;
    memory.drive = null;
    memory.holdUntil = -1;
    memory.escapeUntil = -1;
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
    memory.orbit = me.x < s.arena.width / 2 ? 1 : -1;
  }
  memory.tick = s.tick;

  const c = memory.config;
  const enemies = (s.enemies || []).filter(e =>
    e.hp > 0 && (e.team == null || me.team == null || e.team !== me.team));
  const allies = s.allies || [];
  for (const a of allies) memory.allies.add(a.id);
  if (solTerrain(s, c)) {
    memory.route = null;
    memory.nextPlan = s.tick;
    memory.banks = [];
  }
  solTrack(enemies, c, memory, dt);

  if (s.tick - memory.anchor.tick >= 20) {
    const moved = Math.hypot(me.x - memory.anchor.x, me.y - memory.anchor.y);
    if (moved < 5 && Math.abs(memory.drive?.move ?? 0) > 0.7 &&
        s.tick >= memory.escapeUntil) {
      memory.escapeUntil = s.tick + 21;
      memory.escapeBearing = memory.drive.bearing;
      memory.orbit *= -1;
      memory.nextPlan = s.tick;
    }
    memory.anchor = { x: me.x, y: me.y, tick: s.tick };
  }

  const ranked = solRank(s, c, enemies, memory.lock);
  const focus = ranked[0]?.e;
  const goal = memory.route?.goal;
  if (goal?.item && !(s.pickups || []).some(p =>
    p.type === goal.item.type && p.x === goal.item.x && p.y === goal.item.y)) {
    memory.route = null;
    memory.nextPlan = s.tick;
  } else if (goal && !goal.item && s.tick - memory.lastPlan >= 8 &&
      Math.hypot(me.x - goal.x, me.y - goal.y) < 13) {
    memory.nextPlan = s.tick;
  }

  const planning = s.tick >= memory.nextPlan;
  if (planning) {
    memory.route = solPlan(s, c, memory, focus, ranked, allies);
    memory.lastPlan = s.tick;
    memory.nextPlan = s.tick + 18;
  }

  const times = [0, dt];
  for (let i = 0; i < 13; i++) times.push(times[times.length - 1] + 0.06);
  const nearby = solNearby(s, c, ranked, allies);
  const threats = solThreats(s, c, memory, nearby.enemies, times);
  const waypoint = solWaypoint(s, c, memory.route);
  const drive = solDrive(s, c, memory, waypoint, focus, nearby, threats, times);
  const gun = solGun(s, c, memory, ranked, dt, planning);

  if (drive.move && (!memory.drive?.move ||
      Math.sign(drive.move) !== Math.sign(memory.drive.move) ||
      Math.abs(solAngle(drive.bearing, memory.drive.bearing)) > 0.68)) {
    memory.holdUntil = s.tick + 13;
  }
  memory.drive = drive;
  const result = {
    move: drive.move, turn: drive.turn, aimAngle: gun.angle, fire: gun.fire
  };
  if (s.tick === 0) result.say = boss ? "有本事来拿维修包" : "各走一侧，炮口对泰坦";
  return result;
}

function solClamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

function solAngle(a, b) {
  const d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) return d - 2 * Math.PI;
  if (d < -Math.PI) return d + 2 * Math.PI;
  return d;
}

function solConfig(s, radius, boss) {
  const a = s.arena;
  const t = a.tiles || {};
  const r = s.rules || {};
  const k = s.constants || {};
  const m = s.modeConfig || {};
  const step = a.tileSize / 2;
  const nx = Math.floor(a.width / step) + 1;
  const ny = Math.floor(a.height / step) + 1;
  const c = {
    width: a.width, height: a.height, size: a.tileSize, cols: a.cols, rows: a.rows,
    empty: t.empty ?? 0, steel: t.steel ?? 1, brick: t.brick ?? 2,
    mud: t.mud ?? 3, boost: t.boost ?? 4,
    mudScale: m.mudSpeedScale ?? k.mudSpeedScale ?? t.mudSpeedScale ?? 0.55,
    boostScale: t.boostSpeedScale ?? 1.45,
    radius, boss, bodyRadius: k.tankRadius ?? 18,
    bossRadius: m.bossRadius ?? k.bossRadius ?? 24,
    hp: r.maxHp ?? 100, bossHpScale: m.bossHpMultiplier ?? k.bossHpMultiplier ?? 9,
    bossDamageScale: m.bossDamageMultiplier ?? k.bossDamageMultiplier ?? 1.35,
    speed: r.tankSpeed ?? 105, shotSpeed: r.bulletSpeed ?? 360,
    damage: r.damage ?? 14, bounces: r.bounces ?? 1,
    bonus: s.mode === "ricochet" ? m.ricochetDamageBonus ?? k.ricochetDamageBonus ?? 0 : 0,
    cooldown: r.cooldown ?? 0.82, life: k.bulletLifeSec ?? 5,
    bulletRadius: k.bulletRadius ?? 3, muzzleInset: k.muzzleInset ?? 1,
    turnRate: k.chassisTurnRate ?? 3.8, turretRate: k.turretTurnRate ?? 6.5,
    pickupRadius: k.pickupRadius ?? 12, healRatio: k.healRatio ?? 0.4,
    rapidScale: k.rapidCooldownScale ?? 0.5, rapidDuration: k.rapidDurationSec ?? 8,
    autoPickups: r.autoPickups ?? true, friendlyFire: r.friendlyFire ?? false,
    shrinking: r.shrinking ?? true, zoneMin: k.zoneMinRadius ?? 55,
    zoneRate: m.zoneShrinkRate ?? k.zoneShrinkRate ?? 10,
    zoneDps: m.zoneDamagePerSec ?? k.zoneDamagePerSec ?? 14,
    grid: new Int16Array(a.cols * a.rows).fill(-1), faces: [],
    step, nx, ny, fit: new Int8Array(nx * ny),
    links: new Int16Array(nx * ny).fill(-1)
  };
  c.topSpeed = c.speed * Math.max(1, c.boostScale, c.mudScale);
  c.ownDamage = c.damage * (boss ? c.bossDamageScale : 1);
  c.incomingDamage = c.damage * (s.mode === "boss" && !boss ? c.bossDamageScale : 1);
  return c;
}

function solTerrain(s, c) {
  let changed = false;
  let steelChanged = false;
  for (let row = 0; row < c.rows; row++) {
    const tiles = s.arena.grid[row];
    const hp = s.arena.durability?.[row];
    for (let col = 0; col < c.cols; col++) {
      const id = row * c.cols + col;
      const kind = tiles[col] === c.brick && hp?.[col] === 0 ? c.empty : tiles[col];
      if (c.grid[id] === kind) continue;
      steelChanged ||= c.grid[id] === c.steel || kind === c.steel || c.grid[id] === -1;
      c.grid[id] = kind;
      changed = true;
    }
  }
  if (changed) {
    c.fit.fill(0);
    c.links.fill(-1);
  }
  if (steelChanged && c.bounces > 0) c.faces = solFaces(c);
  return changed;
}

function solTile(c, col, row) {
  return col < 0 || row < 0 || col >= c.cols || row >= c.rows ?
    c.steel : c.grid[row * c.cols + col];
}

function solSolid(c, kind) {
  return kind === c.steel || kind === c.brick;
}

function solScale(c, x, y) {
  const tile = solTile(c, Math.floor(x / c.size), Math.floor(y / c.size));
  if (tile === c.mud) return c.mudScale;
  return tile === c.boost ? c.boostScale : 1;
}

function solRadius(c, tank) {
  return tank.radius ?? (tank.role === "boss" || tank.team === "boss" ?
    c.bossRadius : c.bodyRadius);
}

function solFits(c, x, y, r = c.radius) {
  if (x < r || y < r || x > c.width - r || y > c.height - r) return false;
  const size = c.size;
  const lastCol = Math.floor((x + r) / size);
  const lastRow = Math.floor((y + r) / size);
  const rr = r * r - 0.001;
  for (let row = Math.floor((y - r) / size); row <= lastRow; row++) {
    for (let col = Math.floor((x - r) / size); col <= lastCol; col++) {
      if (!solSolid(c, solTile(c, col, row))) continue;
      const dx = x - solClamp(x, col * size, (col + 1) * size);
      const dy = y - solClamp(y, row * size, (row + 1) * size);
      if (dx * dx + dy * dy < rr) return false;
    }
  }
  return true;
}

function solCorridor(c, x, y, tx, ty) {
  const length = Math.hypot(tx - x, ty - y);
  const n = Math.max(1, Math.ceil(length / 7));
  for (let i = 1; i <= n; i++) {
    const fraction = i / n;
    if (!solFits(c, x + (tx - x) * fraction, y + (ty - y) * fraction)) return false;
  }
  return true;
}

function solZoneRadius(s, c, delay) {
  return c.shrinking ? Math.max(c.zoneMin, s.zone.radius - c.zoneRate * delay) : s.zone.radius;
}

function solEdge(s, c, x, y, delay) {
  if (!s.zone?.active) return -Infinity;
  return Math.hypot(x - s.zone.x, y - s.zone.y) - solZoneRadius(s, c, delay);
}

function solCast(c, x, y, dx, dy, length, skip = -1) {
  const size = c.size;
  let col = Math.floor(x / size), row = Math.floor(y / size);
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const stepX = sx ? size / Math.abs(dx) : Infinity;
  const stepY = sy ? size / Math.abs(dy) : Infinity;
  let nextX = sx ? ((col + (sx > 0 ? 1 : 0)) * size - x) / dx : Infinity;
  let nextY = sy ? ((row + (sy > 0 ? 1 : 0)) * size - y) / dy : Infinity;
  let distance = 0, axis = -1;
  for (let i = 0; i < c.cols + c.rows + 4; i++) {
    const tile = solTile(c, col, row);
    const id = row * c.cols + col;
    if (solSolid(c, tile) && !(tile === c.brick && id === skip)) {
      return { distance, axis, tile, id };
    }
    if (nextX <= nextY) {
      distance = nextX;
      if (distance > length) return null;
      nextX += stepX;
      col += sx;
      axis = 0;
    } else {
      distance = nextY;
      if (distance > length) return null;
      nextY += stepY;
      row += sy;
      axis = 1;
    }
  }
  return null;
}

function solClear(c, x, y, tx, ty) {
  const dx = tx - x, dy = ty - y;
  const length = Math.hypot(dx, dy);
  return length < 0.5 || !solCast(c, x, y, dx / length, dy / length, length);
}

function solFaces(c) {
  const faces = [
    { axis: 0, at: 0, from: 0, to: c.height, sign: 1 },
    { axis: 0, at: c.width, from: 0, to: c.height, sign: -1 },
    { axis: 1, at: 0, from: 0, to: c.width, sign: 1 },
    { axis: 1, at: c.height, from: 0, to: c.width, sign: -1 }
  ];
  for (const axis of [0, 1]) {
    const lines = axis === 0 ? c.cols : c.rows;
    const span = axis === 0 ? c.rows : c.cols;
    for (let line = 1; line < lines; line++) {
      let start = 0, previous = 0;
      for (let i = 0; i <= span; i++) {
        let sign = 0;
        if (i < span) {
          const a = axis === 0 ? solTile(c, line - 1, i) : solTile(c, i, line - 1);
          const b = axis === 0 ? solTile(c, line, i) : solTile(c, i, line);
          sign = Number(a === c.steel) - Number(b === c.steel);
        }
        if (sign === previous) continue;
        if (previous) {
          faces.push({
            axis, at: line * c.size, from: start * c.size, to: i * c.size, sign: previous
          });
        }
        start = i;
        previous = sign;
      }
    }
  }
  return faces;
}

function solRank(s, c, enemies, lock) {
  const me = s.self;
  const ranked = [];
  for (const e of enemies) {
    if (s.mode === "boss" && !c.boss && enemies.length > 1 &&
        e.role !== "boss" && e.team !== "boss") continue;
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const clear = d < 480 && solClear(c, me.x, me.y, e.x, e.y);
    let priority = d + (clear ? 0 : 91);
    if (!e.shield && e.hp <= c.ownDamage + 1e-6) priority -= 108;
    else if (!e.shield && e.hp <= 2 * c.ownDamage) priority -= 42;
    if (e.id === lock) priority -= 19;
    ranked.push({ e, d, clear, priority });
  }
  ranked.sort((a, b) => a.priority - b.priority);
  return ranked;
}

function solHeapPush(heap, entry) {
  let i = heap.length;
  heap.push(entry);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].cost <= entry.cost) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = entry;
}

function solHeapPop(heap) {
  const first = heap[0];
  const last = heap.pop();
  if (!heap.length) return first;
  let i = 0;
  while (i * 2 + 1 < heap.length) {
    let child = i * 2 + 1;
    if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child++;
    if (heap[child].cost >= last.cost) break;
    heap[i] = heap[child];
    i = child;
  }
  heap[i] = last;
  return first;
}

function solNodeFits(c, id, x, y) {
  if (!c.fit[id]) c.fit[id] = solFits(c, x, y) ? 1 : -1;
  return c.fit[id] > 0;
}

function solLinks(c, id, col, row) {
  if (c.links[id] >= 0) return c.links[id];
  let mask = 0;
  const x = col * c.step, y = row * c.step;
  for (let j = 0; j < SOL_DIRS.length; j++) {
    const [dc, dr] = SOL_DIRS[j];
    const cc = col + dc, rr = row + dr;
    if (cc < 0 || rr < 0 || cc >= c.nx || rr >= c.ny) continue;
    const tx = cc * c.step, ty = rr * c.step;
    if (solNodeFits(c, rr * c.nx + cc, tx, ty) && solCorridor(c, x, y, tx, ty)) {
      mask |= 1 << j;
    }
  }
  c.links[id] = mask;
  return mask;
}

function solPlan(s, c, memory, foe, ranked, allies) {
  const me = s.self;
  const tight = s.zone?.active && s.zone.radius < 135;
  const low = !me.shield && me.hp <= 2 * c.incomingDamage;
  const n = c.nx * c.ny;
  const costs = new Float64Array(n).fill(Infinity);
  const arrivals = new Float64Array(n);
  const parents = new Int32Array(n).fill(-1);
  const heap = [];
  const candidates = [];
  const maxHp = me.maxHp ?? c.hp * (c.boss ? c.bossHpScale : 1);
  const zoneLead = tight ? 2.4 : 4.5;
  const desired = tight && foe && s.zone.radius < 95 ? 82 : c.boss ? 156 : 163;
  const nearEnemies = ranked.slice().sort((a, b) => a.d - b.d).slice(0, 6);
  const nearAllies = allies.filter(a => (a.x - me.x) ** 2 + (a.y - me.y) ** 2 < 230 ** 2);
  const old = memory.route?.goal;
  let orbitX = me.x, orbitY = me.y;
  if (foe) {
    const bearing = Math.atan2(me.y - foe.y, me.x - foe.x) + memory.orbit * (tight ? 0.49 : 0.36);
    orbitX = foe.x + desired * Math.cos(bearing);
    orbitY = foe.y + desired * Math.sin(bearing);
  }
  const reaches = [];
  const reach = Math.max(1, c.radius + c.pickupRadius - 2);
  if (c.autoPickups) {
    for (const item of s.pickups || []) {
      let value = 0;
      if (item.type === "heal") {
        const restore = Math.min(maxHp - me.hp, maxHp * c.healRatio);
        value = c.boss ? Math.min(91, restore * 0.36) : 0.83 * restore;
      }
      if (item.type === "shield" && !me.shield) {
        value = (c.boss ? 12 : 15) + (low ? 7 : 0);
        if (c.boss && Number.isFinite(me.shieldRegen) && me.shieldRegen < 1.4) value *= 0.58;
      }
      if (item.type === "rapid" && !me.rapid) {
        const available = Math.min(c.rapidDuration, s.scenario?.timeLeftSec ?? c.rapidDuration);
        value = 8 + 2.2 * available * (1 - c.rapidScale) / c.cooldown;
        if (!foe || ranked[0].d > 390) value *= 0.63;
      }
      if (value >= 4) reaches.push({ item, value, best: null });
    }
  }

  function positionScore(x, y, cost, eta) {
    const traveled = Math.hypot(x - me.x, y - me.y);
    let score = -2.5 * cost - 0.115 * Math.max(0, (tight ? 24 : 53) - traveled);
    if (solScale(c, x, y) < 1) score -= 2.6;
    if (s.zone?.active) {
      const future = solZoneRadius(s, c, eta + zoneLead);
      const radial = Math.hypot(x - s.zone.x, y - s.zone.y);
      const preferred = solClamp(0.64 * (future - 20), 17, 230);
      const edge = radial - future;
      score -= 0.029 * Math.abs(radial - preferred);
      score -= 0.24 * Math.max(0, edge + (tight ? 10 : 30)) + 0.82 * Math.max(0, edge);
    }
    if (foe) {
      const d = Math.hypot(x - foe.x, y - foe.y);
      score -= 0.085 * Math.max(0, d - desired - 26);
      score -= (low ? 0.12 : 0.083) * Math.max(0, desired - 46 - d);
      score -= (c.boss ? 0.012 : 0.038) * Math.hypot(x - orbitX, y - orbitY);
    }
    if (s.hill?.active) {
      score += Math.max(0, 11 - 0.10 *
        Math.max(0, Math.hypot(x - s.hill.x, y - s.hill.y) - s.hill.radius + 6));
    }
    return score;
  }

  const col = Math.round(me.x / c.step), row = Math.round(me.y / c.step);
  for (let rr = Math.max(0, row - 2); rr <= Math.min(c.ny - 1, row + 2); rr++) {
    for (let cc = Math.max(0, col - 2); cc <= Math.min(c.nx - 1, col + 2); cc++) {
      const x = cc * c.step, y = rr * c.step;
      const id = rr * c.nx + cc;
      const distance = Math.hypot(x - me.x, y - me.y);
      if (distance > 2.45 * c.step || !solNodeFits(c, id, x, y) ||
          !solCorridor(c, me.x, me.y, x, y)) continue;
      const eta = distance / (c.speed * solScale(c, me.x, me.y));
      const cost = eta * (solEdge(s, c, x, y, eta) > 0 ? 2.6 : 1);
      costs[id] = cost;
      arrivals[id] = eta;
      solHeapPush(heap, { id, cost });
    }
  }

  let explored = 0;
  while (heap.length && explored < 440) {
    const { id, cost } = solHeapPop(heap);
    if (cost !== costs[id]) continue;
    if (arrivals[id] > 5.8) continue;
    explored++;
    const cc = id % c.nx, rr = Math.floor(id / c.nx);
    const x = cc * c.step, y = rr * c.step;
    const eta = arrivals[id];
    const scale = solScale(c, x, y);
    const base = positionScore(x, y, cost, eta);
    candidates.push({
      id, x, y, score: base + (old?.id === id && !old.item ? 1.55 : 0)
    });

    for (const pickup of reaches) {
      const { item, value } = pickup;
      const dx = item.x - x, dy = item.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > (reach + c.step * 1.25) ** 2) continue;
      const d = Math.sqrt(d2);
      const advance = Math.max(0, d - reach);
      const fraction = d ? advance / d : 0;
      const px = x + dx * fraction, py = y + dy * fraction;
      const extra = advance / (c.speed * scale);
      const edge = solEdge(s, c, px, py, eta + extra + 1.2);
      let score = base + value - 2.6 * cost - 5 * extra - 0.8 * Math.max(0, edge + 6);
      if (old?.item?.type === item.type && old.item.x === item.x && old.item.y === item.y) {
        score += 2.6;
      }
      if ((!pickup.best || score > pickup.best.score) && solCorridor(c, x, y, px, py)) {
        pickup.best = { id, x: px, y: py, score, item, eta: eta + extra };
      }
    }

    const mask = solLinks(c, id, cc, rr);
    for (let j = 0; j < SOL_DIRS.length; j++) {
      if (!(mask & (1 << j))) continue;
      const [dc, dr] = SOL_DIRS[j];
      const next = id + dc + dr * c.nx;
      const tx = x + dc * c.step, ty = y + dr * c.step;
      const seconds = c.step * (j < 4 ? 1 : Math.SQRT2) *
        (1 / scale + 1 / solScale(c, tx, ty)) / (2 * c.speed);
      const arrival = eta + seconds;
      const edge = solEdge(s, c, (x + tx) / 2, (y + ty) / 2, eta + seconds / 2);
      const nextCost = cost + seconds * (edge > 0 ? 3.25 : 1);
      if (nextCost >= costs[next]) continue;
      costs[next] = nextCost;
      arrivals[next] = arrival;
      parents[next] = id;
      solHeapPush(heap, { id: next, cost: nextCost });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const choices = candidates.slice(0, 24);
  for (const pickup of reaches) if (pickup.best) choices.push(pickup.best);
  let goal = null;
  for (const p of choices) {
    let score = p.score;
    let lanes = 0, firing = false;
    for (const { e } of nearEnemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      const separation = c.radius + solRadius(c, e);
      score -= 0.17 * Math.max(0, separation + 24 - d);
      if (d > 360 || !solClear(c, p.x, p.y, e.x, e.y)) continue;
      lanes += solClamp((360 - d) / 220, 0.1, 1.4);
      if (d <= 285 && (e.id === foe?.id || c.boss)) firing = true;
    }
    if (firing) score += c.boss ? 6.2 : low ? 5.2 : 9.6;
    score -= c.boss ? 2.5 * lanes + 4.5 * Math.max(0, lanes - 1.25) :
      (low ? 4.3 : 1.55) * lanes;
    for (const a of nearAllies) {
      const room = c.radius + solRadius(c, a) + (tight ? 9 : 29);
      score -= 0.086 * Math.max(0, room - Math.hypot(a.x - p.x, a.y - p.y));
    }
    if (p.item) {
      for (const { e } of nearEnemies) {
        const d = Math.hypot(e.x - p.item.x, e.y - p.item.y);
        if (d < 175 && Math.max(0, d - solRadius(c, e) - c.pickupRadius) / c.topSpeed + 0.38 < p.eta &&
            solClear(c, e.x, e.y, p.item.x, p.item.y)) {
          score -= 9;
          break;
        }
      }
    }
    if (!goal || score > goal.score) goal = { ...p, score };
  }
  if (!goal) return null;
  const points = [];
  for (let id = goal.id; id >= 0; id = parents[id]) {
    points.push({ x: (id % c.nx) * c.step, y: Math.floor(id / c.nx) * c.step });
  }
  points.reverse();
  if (goal.item) points.push(goal);
  return { points, cursor: 0, goal };
}

function solWaypoint(s, c, route) {
  if (!route) return null;
  const me = s.self;
  const points = route.points;
  while (route.cursor + 1 < points.length &&
      Math.hypot(points[route.cursor].x - me.x, points[route.cursor].y - me.y) < 11) {
    route.cursor++;
  }
  let point = null;
  const end = Math.min(points.length, route.cursor + 7);
  for (let i = route.cursor; i < end; i++) {
    const p = points[i];
    if (Math.hypot(p.x - me.x, p.y - me.y) > 125) continue;
    if (!solCorridor(c, me.x, me.y, p.x, p.y)) continue;
    route.cursor = i;
    point = p;
  }
  return point;
}

function solNearby(s, c, ranked, allies) {
  const me = s.self;
  const enemies = ranked.filter(p => p.d < 390).sort((a, b) => a.d - b.d);
  const bodies = [];
  for (const p of enemies) bodies.push({ tank: p.e, d: p.d, ally: false });
  for (const a of allies) {
    const d = Math.hypot(a.x - me.x, a.y - me.y);
    if (d < 190) bodies.push({ tank: a, d, ally: true });
  }
  bodies.sort((a, b) => a.d - b.d);
  return { enemies, bodies: bodies.slice(0, 7) };
}

function solContact(x, y, vx, vy, span, radius) {
  const gap = x * x + y * y - radius * radius;
  if (gap <= 0) return 0;
  const vv = vx * vx + vy * vy;
  const dot = x * vx + y * vy;
  if (vv < 1e-9 || dot >= 0) return Infinity;
  const disc = dot * dot - vv * gap;
  if (disc < 0) return Infinity;
  const t = gap / (-dot + Math.sqrt(disc));
  return t <= span ? t : Infinity;
}

function solThreats(s, c, memory, nearby, times) {
  const me = s.self;
  const horizon = times[times.length - 1];
  const radius = c.radius + c.bulletRadius;
  const buckets = times.slice(1).map(() => []);
  const real = [];
  const shots = [];

  function addLeg(id, start, stop, x, y, vx, vy, damage) {
    const speed2 = vx * vx + vy * vy;
    for (let i = 0; i < buckets.length; i++) {
      const from = Math.max(start, times[i]), to = Math.min(stop, times[i + 1]);
      if (to <= from) continue;
      const px = x + vx * (from - start), py = y + vy * (from - start);
      const rx = px - me.x, ry = py - me.y;
      const t = solClamp(-(rx * vx + ry * vy) / speed2, 0, to - from);
      const reach = to * c.topSpeed + radius + 28;
      if ((rx + vx * t) ** 2 + (ry + vy * t) ** 2 <= reach * reach) {
        buckets[i].push({ id, from, to, x: px, y: py, vx, vy, damage });
      }
    }
  }

  for (const b of s.bullets || []) {
    if (b.owner === me.id || (!c.friendlyFire &&
        ((b.team != null && b.team === me.team) || memory.allies.has(b.owner)))) continue;
    const speed = Math.hypot(b.vx, b.vy);
    const life = Math.min(horizon, b.life ?? c.life);
    if (speed < 1 || life <= 0) continue;
    const distance = Math.hypot(b.x - me.x, b.y - me.y);
    const earliest = Math.max(0, distance - radius - 28) / (speed + c.topSpeed);
    if (earliest < life) shots.push({ b, speed, life, earliest });
  }
  shots.sort((a, b) => a.earliest - b.earliest);

  for (const { b, speed, life } of shots.slice(0, 36)) {
    const id = real.length;
    real.push(true);
    let x = b.x, y = b.y, vx = b.vx, vy = b.vy, start = 0;
    const bounced = b.bounces ?? 0;
    let left = Math.max(0, (b.maxBounces ?? c.bounces) - bounced);
    const base = c.damage * (b.team === "boss" ? c.bossDamageScale : 1);
    let damage = b.damage ?? base * (1 + bounced * c.bonus);
    const increment = c.bonus * damage / (1 + bounced * c.bonus);
    for (let leg = 0; leg < 12 && start < life; leg++) {
      const hit = solCast(c, x, y, vx / speed, vy / speed, (life - start) * speed);
      if (hit?.axis === -1) {
        addLeg(id, start, Math.min(life, start + times[1]), x, y, vx, vy, damage);
        break;
      }
      const stop = hit ? start + hit.distance / speed : life;
      addLeg(id, start, stop, x, y, vx, vy, damage);
      if (!hit || hit.tile !== c.steel || !left || stop >= life) break;
      x += vx * (stop - start);
      y += vy * (stop - start);
      if (hit.axis === 0) vx = -vx;
      else vy = -vy;
      const epsilon = 0.04 / speed;
      x += vx * epsilon;
      y += vy * epsilon;
      start = stop + epsilon;
      damage += increment;
      left--;
    }
  }

  let forecasts = 0;
  for (const { e, d, clear } of nearby) {
    if (forecasts >= 4) break;
    if (!clear || d > 295 || (e.cooldown ?? 0) > 0.35) continue;
    const turret = e.turretAngle ?? e.angle;
    const toward = Math.atan2(me.y - e.y, me.x - e.x);
    const wait = Math.max(times[1], e.cooldown ?? 0,
      (Math.abs(solAngle(toward, turret)) - 0.15) / c.turretRate);
    if (wait > 0.31) continue;
    const er = solRadius(c, e);
    let ex = e.x + (e.vx ?? 0) * wait, ey = e.y + (e.vy ?? 0) * wait;
    if (!solFits(c, ex, ey, er)) {
      ex = e.x;
      ey = e.y;
    }
    const muzzle = er + c.muzzleInset;
    let flight = wait + Math.max(0, d - muzzle) / c.shotSpeed;
    let tx = me.x, ty = me.y;
    for (let i = 0; i < 3; i++) {
      tx = me.x + (me.vx ?? 0) * Math.min(flight, 0.48);
      ty = me.y + (me.vy ?? 0) * Math.min(flight, 0.48);
      if (!solFits(c, tx, ty)) {
        tx = me.x;
        ty = me.y;
      }
      flight = wait + Math.max(0, Math.hypot(tx - ex, ty - ey) - muzzle) / c.shotSpeed;
    }
    const angle = Math.atan2(ty - ey, tx - ex);
    if (Math.abs(solAngle(angle, turret)) > c.turretRate * (wait + 0.06) + 0.21) continue;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = ex + dx * muzzle, y = ey + dy * muzzle;
    const hit = solCast(c, x, y, dx, dy, (horizon - wait) * c.shotSpeed);
    const stop = hit ? wait + hit.distance / c.shotSpeed : horizon;
    if (stop <= wait) continue;
    const id = real.length;
    real.push(false);
    addLeg(id, wait, stop, x, y, dx * c.shotSpeed, dy * c.shotSpeed, c.incomingDamage);
    forecasts++;
  }

  return { buckets, real };
}

function solDrive(s, c, memory, waypoint, foe, nearby, threats, times) {
  const me = s.self;
  const horizon = times[times.length - 1];
  const tight = s.zone?.active && s.zone.radius < 135;
  const low = !me.shield && me.hp <= 2 * c.incomingDamage;
  const edgeSoon = solEdge(s, c, me.x, me.y, 2.2);
  const visible = nearby.enemies.filter(p => p.clear && p.d < 320);
  const target = waypoint || (edgeSoon > -15 ? s.zone : null);
  const distance = target ? Math.hypot(target.x - me.x, target.y - me.y) : 0;
  const base = distance > 1 ? Math.atan2(target.y - me.y, target.x - me.x) :
    memory.drive?.bearing ?? me.angle;
  const candidates = [];

  function add(angle, move) {
    const heading = solAngle(angle, me.angle);
    if (candidates.some(p => p.move === move && Math.abs(p.heading - heading) < 0.095)) return;
    candidates.push({ heading, move, bearing: me.angle + heading + (move < 0 ? Math.PI : 0) });
  }

  function direct(angle, speed) {
    const reverse = Math.abs(solAngle(angle, me.angle)) > Math.PI / 2;
    add(angle + (reverse ? Math.PI : 0), reverse ? -speed : speed);
  }

  for (const offset of [0, 0.46, -0.46, 0.96, -0.96, 1.57, -1.57]) {
    add(me.angle + offset, 1);
    add(me.angle + offset, -1);
  }
  direct(base, 1);
  direct(base + 0.37, 1);
  direct(base - 0.37, 1);
  if (memory.drive?.move) {
    add(memory.drive.bearing - (memory.drive.move < 0 ? Math.PI : 0), memory.drive.move);
  }
  if (distance < 38 || tight) direct(base, 0.62);
  add(me.angle, 0);
  add(base + (Math.abs(solAngle(base, me.angle)) > Math.PI / 2 ? Math.PI : 0), 0);

  const flank = visible[0]?.e ?? foe;
  let tangent = null;
  if (flank) {
    tangent = Math.atan2(me.y - flank.y, me.x - flank.x) + memory.orbit * Math.PI / 2;
    direct(tangent, 1);
    direct(tangent + Math.PI, 1);
  }

  const hitRadius = c.radius + c.bulletRadius;
  const buffer = hitRadius + 23;
  const soft = new Float64Array(threats.real.length);
  const impact = new Float64Array(threats.real.length);
  const damage = new Float64Array(threats.real.length);
  const routeWeight = memory.route?.goal.item ? 0.21 : tight ? 0.125 : 0.17;
  const hot = visible.length > 0 || threats.buckets.some(bucket => bucket.length > 0);
  const urgency = low ? 1.25 : 1;
  let best = candidates[0], bestScore = -Infinity;

  for (const p of candidates) {
    soft.fill(0);
    impact.fill(Infinity);
    damage.fill(0);
    let x = me.x, y = me.y, a = me.angle;
    let wall = 0, crowd = 0, zone = 0, zoneMargin = 0, travel = 0;
    let early = 0, nearest = distance;
    for (let i = 0; i + 1 < times.length; i++) {
      const from = times[i], to = times[i + 1], span = to - from;
      const change = solClamp(solAngle(me.angle + p.heading, a), -c.turnRate * span, c.turnRate * span);
      const direction = a + change * (i === 0 ? 1 : 0.5);
      a += change;
      const step = p.move * c.speed * solScale(c, x, y) * span;
      const dx = Math.cos(direction) * step, dy = Math.sin(direction) * step;
      let nx = x + dx, ny = y + dy;
      if (step && !solFits(c, nx, ny)) {
        nx = solFits(c, x + dx, y) ? x + dx : x;
        ny = solFits(c, nx, y + dy) ? y + dy : y;
        wall += 0.63 * (Math.abs(step) - Math.hypot(nx - x, ny - y)) + 0.20;
      }

      const vx = (nx - x) / span, vy = (ny - y) / span;
      for (const leg of threats.buckets[i]) {
        const offset = leg.from - from;
        const rx = x + vx * offset - leg.x, ry = y + vy * offset - leg.y;
        const rvx = vx - leg.vx, rvy = vy - leg.vy;
        const duration = leg.to - leg.from;
        const vv = rvx * rvx + rvy * rvy;
        const at = vv ? solClamp(-(rx * rvx + ry * rvy) / vv, 0, duration) : 0;
        const d2 = (rx + rvx * at) ** 2 + (ry + rvy * at) ** 2;
        if (d2 >= buffer * buffer) continue;
        const gap = 1 - Math.sqrt(d2) / buffer;
        const decay = 1 - 0.5 * (leg.from + at) / horizon;
        const real = threats.real[leg.id];
        const weight = real ? 19 : c.boss ? 10 : 16;
        soft[leg.id] = Math.max(soft[leg.id], weight * gap * gap * decay);
        if (!real || d2 > hitRadius * hitRadius) continue;
        const when = leg.from + solContact(rx, ry, rvx, rvy, duration, hitRadius);
        if (when < impact[leg.id]) {
          impact[leg.id] = when;
          damage[leg.id] = leg.damage;
        }
      }

      const edge = solEdge(s, c, nx, ny, to);
      if (edge > 0) zone += span * c.zoneDps;
      zoneMargin += span * Math.max(0, edge + (tight ? 8 : 13));
      for (const body of nearby.bodies) {
        const e = body.tank;
        const t = Math.min(to, 0.30);
        const d = Math.hypot(nx - e.x - (e.vx ?? 0) * t, ny - e.y - (e.vy ?? 0) * t);
        const combined = c.radius + solRadius(c, e);
        crowd += span * (1.75 * Math.max(0, combined + 2 - d) +
          (body.ally ? 0.32 : 0.48) * Math.max(0, combined + (tight ? 9 : 23) - d));
      }
      travel += Math.hypot(nx - x, ny - y);
      x = nx;
      y = ny;
      if (target) {
        const d = Math.hypot(target.x - x, target.y - y);
        nearest = Math.min(nearest, d);
        if (i === 4) early = distance - d;
      }
    }

    const progress = target ? distance - Math.hypot(target.x - x, target.y - y) : 0;
    const bestProgress = distance - nearest;
    let score = routeWeight * (0.72 * progress + 0.28 * bestProgress) + 0.087 * early - wall - crowd;
    if (waypoint?.item) score += 0.12 * bestProgress;
    const endEdge = solEdge(s, c, x, y, horizon);
    score -= urgency * (2.4 * zone + 0.69 * Math.max(0, endEdge) + 0.23 * zoneMargin);

    let blocked = -1;
    if (me.shield) {
      for (let i = 0; i < impact.length; i++) {
        if (Number.isFinite(impact[i]) && (blocked < 0 || impact[i] < impact[blocked])) blocked = i;
      }
    }
    let totalDamage = zone;
    let lastHit = 0;
    for (let i = 0; i < impact.length; i++) {
      score -= urgency * soft[i];
      if (!Number.isFinite(impact[i])) continue;
      const weight = 1 - 0.57 * impact[i] / horizon;
      if (i === blocked) {
        score -= (8 + 0.14 * damage[i]) * weight;
      } else {
        score -= urgency * (23 + 2.15 * damage[i]) * weight;
        totalDamage += damage[i];
        lastHit = Math.max(lastHit, impact[i]);
      }
    }
    if (totalDamage >= me.hp) score -= 68 * (1 - 0.56 * lastHit / horizon);

    if (tangent != null) {
      const lateral = (x - me.x) * Math.cos(tangent) + (y - me.y) * Math.sin(tangent);
      score += 0.10 * Math.min(46, Math.abs(lateral)) + 0.038 * solClamp(lateral, -48, 48);
    }
    if (hot) {
      const minTravel = tight ? 27 : 46;
      score -= Math.max(0, minTravel - travel) * (0.22 + 0.036 * Math.min(3, visible.length));
      if (!p.move) score -= 4.3;
    } else if (!target) {
      score += 0.085 * travel;
    }
    if (visible.length) {
      const lanes = Math.min(4, visible.length);
      let screened = 0;
      for (let i = 0; i < lanes; i++) {
        const { e, d } = visible[i];
        const endDistance = Math.hypot(x - e.x, y - e.y);
        if (endDistance < 310 && !solClear(c, e.x, e.y, x, y)) screened++;
        if (d < 115 && (low || visible.length > 1)) {
          score += 0.085 * solClamp(endDistance - d, -39, 39);
        }
      }
      score += screened * (low ? 4.9 : c.boss ? 3.35 : 0.8);
    }
    score -= 0.52 * Math.abs(p.heading);
    if (memory.drive?.move && p.move) {
      const holding = s.tick < memory.holdUntil;
      const changed = Math.sign(p.move) !== Math.sign(memory.drive.move);
      if (changed) score -= holding ? 5.2 : 2.35;
      score -= (holding ? 1.85 : 0.78) * Math.abs(solAngle(p.bearing, memory.drive.bearing));
    }
    if (p.move && s.tick < memory.escapeUntil) {
      score -= 8.2 * Math.max(0, Math.cos(p.bearing - memory.escapeBearing));
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return {
    move: best.move, turn: solClamp(best.heading / (c.turnRate * times[1]), -1, 1),
    bearing: best.bearing
  };
}

function solTrack(enemies, c, memory, dt) {
  const next = new Map();
  for (const e of enemies) {
    const old = memory.tracks.get(e.id);
    const vx = e.vx ?? 0, vy = e.vy ?? 0;
    const speed = Math.hypot(vx, vy), heading = Math.atan2(vy, vx);
    const change = old ? Math.hypot(vx - old.vx, vy - old.vy) : 0;
    let omega = 0;
    if (old && speed > 0.25 * c.speed && old.speed > 0.25 * c.speed) {
      const turn = solAngle(heading, old.heading);
      if (Math.abs(turn) < 0.38) {
        omega = 0.66 * solClamp(turn / dt, -c.turnRate, c.turnRate) + 0.34 * old.omega;
      }
    }
    next.set(e.id, {
      vx, vy, speed, heading, omega, variation: old ? 0.83 * old.variation + 0.17 * change : 0
    });
  }
  memory.tracks = next;
}

function solTargetPath(c, e, track) {
  const path = [{ x: e.x, y: e.y }];
  const radius = solRadius(c, e);
  const scale = solScale(c, e.x, e.y);
  let x = e.x, y = e.y, angle = track.heading, omega = track.omega;
  for (let i = 0; i < SOL_TRACK_STEPS; i++) {
    const step = SOL_TRACK_STEP * track.speed * solScale(c, x, y) / scale;
    const mid = angle + omega * SOL_TRACK_STEP / 2;
    angle += omega * SOL_TRACK_STEP;
    omega *= 0.75;
    const nx = x + step * Math.cos(mid), ny = y + step * Math.sin(mid);
    if (solFits(c, nx, ny, radius)) {
      x = nx;
      y = ny;
    } else {
      if (solFits(c, nx, y, radius)) x = nx;
      if (solFits(c, x, ny, radius)) y = ny;
    }
    path.push({ x, y });
  }
  return path;
}

function solPathPoint(path, t) {
  const frame = solClamp(t / SOL_TRACK_STEP, 0, path.length - 1);
  const i = Math.min(Math.floor(frame), path.length - 2);
  const fraction = frame - i;
  const a = path[i], b = path[i + 1];
  return { x: a.x + fraction * (b.x - a.x), y: a.y + fraction * (b.y - a.y) };
}

function solPathHit(path, delay, x, y, vx, vy, start, stop, radius) {
  if (stop <= start) return Infinity;
  const first = Math.max(0, Math.floor((start + delay) / SOL_TRACK_STEP));
  for (let i = first; i < path.length - 1; i++) {
    const base = i * SOL_TRACK_STEP - delay;
    if (base >= stop) break;
    const from = Math.max(base, start), to = Math.min(base + SOL_TRACK_STEP, stop);
    if (to <= from) continue;
    const a = path[i], b = path[i + 1];
    const evx = (b.x - a.x) / SOL_TRACK_STEP, evy = (b.y - a.y) / SOL_TRACK_STEP;
    const rx = x + vx * (from - start) - a.x - evx * (from - base);
    const ry = y + vy * (from - start) - a.y - evy * (from - base);
    const hit = solContact(rx, ry, vx - evx, vy - evy, to - from, radius);
    if (Number.isFinite(hit)) return from + hit;
  }
  return Infinity;
}

function solAllyHit(s, c, x, y, vx, vy, start, stop, delay) {
  if (!c.friendlyFire) return false;
  for (const a of s.allies || []) {
    const ax = a.vx ?? 0, ay = a.vy ?? 0;
    const rx = x - a.x - ax * (start + delay), ry = y - a.y - ay * (start + delay);
    if (Number.isFinite(solContact(rx, ry, vx - ax, vy - ay, stop - start,
        solRadius(c, a) + c.bulletRadius))) return true;
  }
  return false;
}

function solFaceDistance(face, x, y, dx, dy) {
  const normal = face.axis === 0 ? dx : dy;
  if (normal * face.sign >= -0.14) return Infinity;
  const distance = (face.at - (face.axis === 0 ? x : y)) / normal;
  const along = face.axis === 0 ? y + distance * dy : x + distance * dx;
  return distance > 0 && along >= face.from + 7 && along <= face.to - 7 ? distance : Infinity;
}

function solSolve(s, c, target, face, dt, lock) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  const muzzle = c.radius + c.muzzleInset;
  const stationary = target.track.speed < c.speed * 0.20;
  const limit = Math.min(c.life, face ? stationary ? 1.43 : 1.23 : stationary ? 1.48 : 1.28);
  let point = target.path[0];
  let dx = 0, dy = 0, length = 0, flight = 0, delay = 0, angle = turret;
  for (let i = 0; i < 6; i++) {
    const tx = face?.axis === 0 ? 2 * face.at - point.x : point.x;
    const ty = face?.axis === 1 ? 2 * face.at - point.y : point.y;
    dx = tx - me.x;
    dy = ty - me.y;
    length = Math.hypot(dx, dy);
    if (length < 1) return null;
    flight = Math.max(0, length - muzzle) / c.shotSpeed;
    if (flight > limit + 0.38) return null;
    angle = Math.atan2(dy, dx);
    delay = Math.max(0, Math.abs(solAngle(angle, turret)) / c.turretRate - dt);
    if (i < 5) point = solPathPoint(target.path, flight + delay);
  }
  if (flight > limit || flight + delay + 0.045 > SOL_TRACK_STEP * SOL_TRACK_STEPS) return null;
  if (face) {
    const bounce = solFaceDistance(face, me.x, me.y, dx / length, dy / length);
    if (bounce <= muzzle + 2 || bounce > length - 6) return null;
  }
  const e = target.e;
  const lethal = !e.shield && e.hp <= c.ownDamage * (face ? 1 + c.bonus : 1) + 1e-6;
  let score = 40 - 23 * flight - 6.6 * delay;
  score -= flight * (0.10 * target.track.variation + 3.5 * target.track.speed / c.speed);
  if (face) score += 11 * c.bonus - 6.8;
  if (lethal) score += c.boss ? 30 : 23;
  else if (!e.shield && e.hp <= 2 * c.ownDamage) score += 6;
  if (e.shield && c.boss) score -= 7;
  if (e.id === lock) score += 2.0;
  const margin = 2.4 + (face ? 2.65 : 0) +
    Math.min(6, flight * (1.1 + 0.14 * target.track.variation));
  return { target, face, flight, limit, delay, angle, margin, score };
}

function solRay(s, c, shot, angle, delay) {
  const me = s.self, speed = c.shotSpeed, muzzle = c.radius + c.muzzleInset;
  const { target, face } = shot;
  const radius = Math.max(2, solRadius(c, target.e) + c.bulletRadius - shot.margin);
  const limit = Math.min(c.life, shot.limit + 0.11, shot.flight + 0.20,
    SOL_TRACK_STEP * SOL_TRACK_STEPS - delay);
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let x = me.x + dx * muzzle, y = me.y + dy * muzzle;
  let start = 0;
  if (face) {
    const hit = solCast(c, x, y, dx, dy, limit * speed);
    const distance = solFaceDistance(face, x, y, dx, dy);
    if (!hit || hit.axis !== face.axis || hit.tile !== c.steel ||
        !Number.isFinite(distance) || Math.abs(distance - hit.distance) > 0.5) return false;
    const stop = distance / speed;
    if (solAllyHit(s, c, x, y, dx * speed, dy * speed, 0, stop, delay)) return false;
    if (Number.isFinite(solPathHit(target.path, delay, x, y, dx * speed, dy * speed, 0, stop, radius))) {
      return true;
    }
    x += dx * distance;
    y += dy * distance;
    if (face.axis === 0) dx = -dx;
    else dy = -dy;
    x += dx * 0.04;
    y += dy * 0.04;
    start = stop + 0.04 / speed;
  }
  if (start >= limit) return false;
  const wall = solCast(c, x, y, dx, dy, (limit - start) * speed);
  if (wall?.axis === -1) return false;
  const stop = wall ? start + Math.max(0, wall.distance - 0.95) / speed : limit;
  const impact = solPathHit(target.path, delay, x, y, dx * speed, dy * speed, start, stop, radius);
  return Number.isFinite(impact) &&
    !solAllyHit(s, c, x, y, dx * speed, dy * speed, start, impact, delay);
}

function solBanks(s, c, memory, targets, dt) {
  const me = s.self;
  const result = [];
  const muzzle = c.radius + c.muzzleInset;
  const range = Math.min(1.55, c.life) * c.shotSpeed + muzzle;
  for (const target of targets.slice(0, 3)) {
    const e = target.e;
    const faces = [];
    for (const face of c.faces) {
      const side = (face.axis === 0 ? me.x : me.y) - face.at;
      if (side * face.sign < 3) continue;
      const tx = face.axis === 0 ? 2 * face.at - e.x : e.x;
      const ty = face.axis === 1 ? 2 * face.at - e.y : e.y;
      const d2 = (tx - me.x) ** 2 + (ty - me.y) ** 2;
      if (d2 < (range + 0.5 * target.track.speed) ** 2) faces.push({ face, d2 });
    }
    faces.sort((a, b) => a.d2 - b.d2);
    const shots = [];
    for (const { face } of faces.slice(0, 13)) {
      const shot = solSolve(s, c, target, face, dt, memory.lock);
      if (shot && solRay(s, c, shot, shot.angle, shot.delay)) shots.push(shot);
    }
    shots.sort((a, b) => b.score - a.score);
    for (const shot of shots.slice(0, 2)) result.push({ id: e.id, face: shot.face });
  }
  return result;
}

function solBrickShot(s, c, ranked, turret, dt) {
  const me = s.self;
  const muzzle = c.radius + c.muzzleInset;
  for (const { e, d, clear } of ranked.slice(0, 3)) {
    if (clear || d > 370 || d < muzzle + 3) continue;
    const dx = (e.x - me.x) / d, dy = (e.y - me.y) / d;
    const x = me.x + dx * muzzle, y = me.y + dy * muzzle;
    const hit = solCast(c, x, y, dx, dy, d - muzzle);
    if (!hit || hit.tile !== c.brick || hit.axis < 0 || hit.distance > 162 ||
        hit.distance > c.life * c.shotSpeed) continue;
    if (solCast(c, x, y, dx, dy, d - muzzle, hit.id)) continue;
    const angle = Math.atan2(dy, dx);
    const error = solAngle(angle, turret);
    if (Math.abs(error) > 0.25) return { angle, fire: false };
    const cx = Math.cos(turret), cy = Math.sin(turret);
    const px = me.x + cx * muzzle, py = me.y + cy * muzzle;
    const actual = solCast(c, px, py, cx, cy,
      Math.min(hit.distance + c.size, c.life * c.shotSpeed));
    if (!actual || actual.tile !== c.brick || actual.id !== hit.id || actual.axis < 0 ||
        solAllyHit(s, c, px, py, cx * c.shotSpeed, cy * c.shotSpeed,
          0, actual.distance / c.shotSpeed, 0)) return { angle, fire: false };
    if ((me.cooldown ?? 0) <= dt + 1e-6) return { angle: turret, fire: true };
    return { angle, fire: false };
  }
  return null;
}

function solGun(s, c, memory, ranked, dt, planning) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  const cooldown = me.cooldown ?? 0;
  const targets = [];
  const direct = [];
  const shots = [];
  const bound = Math.min(c.life, 1.75) * (c.shotSpeed + c.topSpeed) + c.radius;
  for (const entry of ranked.slice(0, c.boss ? 6 : 5)) {
    if (entry.d > bound) continue;
    const track = memory.tracks.get(entry.e.id);
    const target = { ...entry, track, path: solTargetPath(c, entry.e, track) };
    targets.push(target);
    const shot = solSolve(s, c, target, null, dt, memory.lock);
    if (!shot) continue;
    direct.push(shot);
    if (solRay(s, c, shot, shot.angle, shot.delay)) shots.push(shot);
  }

  const shortDirect = shots.some(shot => shot.flight < 0.69 && shot.delay < 0.22);
  if (c.bounces > 0 && !shortDirect && cooldown <= Math.min(0.43, c.cooldown * 0.72)) {
    if (!planning && s.tick >= memory.nextBank) {
      memory.banks = solBanks(s, c, memory, targets, dt);
      memory.nextBank = s.tick + 8;
    }
    for (const option of memory.banks) {
      const target = targets.find(t => t.e.id === option.id);
      if (!target) continue;
      const shot = solSolve(s, c, target, option.face, dt, memory.lock);
      if (shot && solRay(s, c, shot, shot.angle, shot.delay)) shots.push(shot);
    }
  }

  shots.sort((a, b) => b.score - a.score);
  if (cooldown <= dt + 1e-6) {
    for (const shot of shots) {
      const error = solAngle(shot.angle, turret);
      const step = solClamp(error, -c.turretRate * dt, c.turretRate * dt);
      const range = c.radius + c.muzzleInset + shot.flight * c.shotSpeed;
      const tolerance = 1.6 * (solRadius(c, shot.target.e) + c.bulletRadius) / range + 0.03;
      if (Math.abs(error) > tolerance || !solRay(s, c, shot, turret, 0)) continue;
      const canSlew = Math.abs(step) < 1e-6 || solRay(s, c, shot, turret + step, dt);
      memory.lock = shot.target.e.id;
      return { angle: canSlew ? shot.angle : turret, fire: true };
    }
  }

  if (shots.length) {
    memory.lock = shots[0].target.e.id;
    return { angle: shots[0].angle, fire: false };
  }
  const brick = solBrickShot(s, c, ranked, turret, dt);
  if (brick) return brick;
  const lead = direct.find(shot => shot.target.clear);
  const e = ranked[0]?.e;
  memory.lock = e?.id ?? null;
  return { angle: lead?.angle ?? (e ? Math.atan2(e.y - me.y, e.x - me.x) : turret), fire: false };
}
```