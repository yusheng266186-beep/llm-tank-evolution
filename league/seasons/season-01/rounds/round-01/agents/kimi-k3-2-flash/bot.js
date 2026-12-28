function kc(v, a, b) { return v < a ? a : (v > b ? b : v); }
function kw(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function kh(x, y) { return Math.sqrt(x * x + y * y); }

function kTile(arena, x, y) {
  if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return 1;
  return arena.grid[Math.floor(y / arena.tileSize)][Math.floor(x / arena.tileSize)];
}

function kCircleFree(arena, x, y, r, brickBlocks) {
  if (x < r || y < r || x > arena.width - r || y > arena.height - r) return false;
  const ts = arena.tileSize;
  const c0 = Math.max(0, Math.floor((x - r) / ts));
  const c1 = Math.min(arena.cols - 1, Math.floor((x + r) / ts));
  const r0 = Math.max(0, Math.floor((y - r) / ts));
  const r1 = Math.min(arena.rows - 1, Math.floor((y + r) / ts));
  const r2 = r * r;
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      const t = arena.grid[rr][cc];
      if (t !== 1 && !(brickBlocks && t === 2)) continue;
      const left = cc * ts, top = rr * ts;
      const qx = kc(x, left, left + ts), qy = kc(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < r2) return false;
    }
  }
  return true;
}

function kSegClear(arena, x0, y0, x1, y1, rad) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 9));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!kCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, rad, true)) return false;
  }
  return true;
}

function kNearestFree(arena, x, y, r) {
  if (kCircleFree(arena, x, y, r, true)) return { x: x, y: y };
  for (let rad = 20; rad <= 160; rad += 20) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (kCircleFree(arena, px, py, r, true)) return { x: px, y: py };
    }
  }
  return { x: kc(x, r + 2, arena.width - r - 2), y: kc(y, r + 2, arena.height - r - 2) };
}

function kInterceptAngle(sx, sy, tx, ty, vx, vy, speed) {
  let t = kh(tx - sx, ty - sy) / speed;
  for (let i = 0; i < 3; i++) {
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 1.7);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

// Simulate a shell from the muzzle. Only scores proximity while bounces >= minBounces.
function kTrace(state, sx, sy, angle, maxDist, maxBounces, foes, bSpeed, minBounces) {
  const arena = state.arena;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * 20, py = sy + dy * 20;
  let traveled = 0, bounces = 0, iter = 0;
  let bestD = 99999, bestBounces = 0, bestTime = 0, bestId = -1;
  let firstWallDist = maxDist, wallSeen = false;

  if (kTile(arena, px, py) === 1 || kTile(arena, px, py) === 2) {
    return { bestD: bestD, bestBounces: 0, bestTime: 0, bestId: -1, firstWallDist: 1 };
  }

  const step = 5;
  while (traveled < maxDist && iter < 700) {
    iter++;
    const nx = px + dx * step, ny = py + dy * step;
    let bounced = false;
    if (nx < 3 || nx > arena.width - 3) { dx = -dx; bounced = true; }
    if (ny < 3 || ny > arena.height - 3) { dy = -dy; bounced = true; }

    if (!bounced) {
      const t = kTile(arena, nx, ny);
      if (t === 2) {
        if (!wallSeen) { firstWallDist = traveled + step; wallSeen = true; }
        break;
      }
      if (t === 1) {
        const xb = kTile(arena, nx, py) === 1;
        const yb = kTile(arena, px, ny) === 1;
        if (xb && !yb) dx = -dx;
        else if (yb && !xb) dy = -dy;
        else {
          const ts = arena.tileSize;
          const cx = Math.floor(nx / ts) * ts + ts * 0.5;
          const cy = Math.floor(ny / ts) * ts + ts * 0.5;
          if (Math.abs(nx - cx) > Math.abs(ny - cy)) dx = -dx; else dy = -dy;
        }
        bounced = true;
      }
    }

    if (bounced) {
      if (!wallSeen) { firstWallDist = traveled; wallSeen = true; }
      bounces++;
      if (bounces > maxBounces) break;
      px += dx * 2; py += dy * 2; traveled += 2;
      continue;
    }

    px = nx; py = ny; traveled += step;
    if (bounces >= minBounces) {
      const tSec = traveled / bSpeed;
      for (let i = 0; i < foes.length; i++) {
        const f = foes[i];
        const ex = f.x + f.vx * tSec, ey = f.y + f.vy * tSec;
        const ddx = px - ex, ddy = py - ey;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < bestD * bestD) {
          bestD = Math.sqrt(d2);
          bestBounces = bounces;
          bestTime = tSec;
          bestId = f.id;
        }
      }
    }
  }
  return { bestD: bestD, bestBounces: bestBounces, bestTime: bestTime, bestId: bestId, firstWallDist: firstWallDist };
}

function kNearestCell(arena, x, y, allowBrick, clearR) {
  const ts = arena.tileSize, grid = arena.grid;
  const bc = kc(Math.floor(x / ts), 0, arena.cols - 1);
  const br = kc(Math.floor(y / ts), 0, arena.rows - 1);
  for (let rad = 0; rad <= 6; rad++) {
    let best = null, bestScore = Infinity;
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || r >= arena.rows || c >= arena.cols) continue;
        const t = grid[r][c];
        if (t === 1 || (!allowBrick && t === 2)) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        if (!kCircleFree(arena, cx, cy, clearR, true)) continue;
        const sc = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (sc < bestScore) { bestScore = sc; best = { c: c, r: r }; }
      }
    }
    if (best) return best;
  }
  return { c: bc, r: br };
}

function kFindPath(state, sx, sy, gx, gy, allowBrick, clearR) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = kNearestCell(arena, sx, sy, true, clearR);
  const gt = kNearestCell(arena, gx, gy, allowBrick, clearR);
  const start = st.r * cols + st.c, goal = gt.r * cols + gt.c;
  if (start === goal) return [{ x: gx, y: gy }];

  const g = new Float64Array(N), closed = new Uint8Array(N), parent = new Int32Array(N);
  for (let i = 0; i < N; i++) { g[i] = Infinity; parent[i] = -1; }
  g[start] = 0;
  const heap = [], prio = [];
  const push = (n, p) => {
    heap.push(n); prio.push(p);
    let i = heap.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (prio[par] <= prio[i]) break;
      const tn = heap[par]; heap[par] = heap[i]; heap[i] = tn;
      const tp = prio[par]; prio[par] = prio[i]; prio[i] = tp;
      i = par;
    }
  };
  const pop = () => {
    const top = heap[0], ln = heap.pop(), lp = prio.pop();
    if (heap.length > 0) {
      heap[0] = ln; prio[0] = lp;
      let i = 0;
      while (true) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && prio[l] < prio[m]) m = l;
        if (r < heap.length && prio[r] < prio[m]) m = r;
        if (m === i) break;
        const tn = heap[m]; heap[m] = heap[i]; heap[i] = tn;
        const tp = prio[m]; prio[m] = prio[i]; prio[i] = tp;
        i = m;
      }
    }
    return top;
  };
  const h = (c, r) => {
    const dx = Math.abs(c - gt.c), dy = Math.abs(r - gt.r);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  push(start, h(st.c, st.r));
  const z = state.zone;
  const zoneR = z && z.radius ? z.radius : 9999;
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false;
  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cc = cur % cols, cr = (cur / cols) | 0;
    for (let k = 0; k < 8; k++) {
      const nc = cc + dcA[k], nr = cr + drA[k];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const t = grid[nr][nc];
      if (t === 1 || (!allowBrick && t === 2)) continue;
      if (k === 4 || k === 5 || k === 6 || k === 7) {
        const t1 = grid[cr][nc], t2 = grid[nr][cc];
        if (t1 === 1 || t2 === 1 || (!allowBrick && (t1 === 2 || t2 === 2))) continue;
      }
      const wx = nc * ts + ts * 0.5, wy = nr * ts + ts * 0.5;
      let cost = (k < 4 ? 1 : 1.414) * (t === 2 ? 9 : (t === 3 ? 2.2 : (t === 4 ? 0.85 : 1)));
      if (z && zoneR < 9000) {
        const zd = kh(wx - z.x, wy - z.y);
        if (zd > zoneR - 40) cost += 30 + (zd - (zoneR - 40)) * 0.5;
      }
      const ng = g[cur] + cost;
      if (ng < g[ni]) { g[ni] = ng; parent[ni] = cur; push(ni, ng + h(nc, nr)); }
    }
  }
  if (!found) return null;
  const cells = [];
  let cur = goal;
  while (cur !== -1) { cells.push(cur); if (cur === start) break; cur = parent[cur]; }
  cells.reverse();
  const pts = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i] % cols, r = (cells[i] / cols) | 0;
    pts.push({ x: c * ts + ts * 0.5, y: r * ts + ts * 0.5 });
  }
  if (pts.length > 0) {
    const last = pts[pts.length - 1];
    if (kh(last.x - gx, last.y - gy) > 12 && kSegClear(arena, last.x, last.y, gx, gy, clearR)) {
      pts.push({ x: gx, y: gy });
    }
  } else {
    pts.push({ x: gx, y: gy });
  }
  return pts;
}

function kBlockingBrick(state, x, y, angle) {
  const arena = state.arena, ts = arena.tileSize;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let d = 22; d <= 110; d += 6) {
    const px = x + dx * d, py = y + dy * d;
    const t = kTile(arena, px, py);
    if (t === 1) return null;
    if (t === 2) {
      const c = Math.floor(px / ts), r = Math.floor(py / ts);
      return { x: c * ts + ts * 0.5, y: r * ts + ts * 0.5, dist: d };
    }
  }
  return null;
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.6;
  const shrinkRate = constants.zoneShrinkRate || modeCfg.zoneShrinkRate || 10;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999; memory.goalHp = self.hp;
    memory.targetId = -1;
    memory.aimId = -1; memory.aimAngle = null;
    memory.rico = null; memory.lastRicoSearch = -99;
    memory.orbitDir = 1; memory.orbitFlipTick = 0;
    memory.reverse = false; memory.lastSteer = self.angle || 0;
    memory.enemyTrack = {};
    memory.stuckCount = 0; memory.unstickUntil = -1; memory.unstickAngle = 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.lastMove = 0;
    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    let steel = 0;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          steel++;
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);
    memory.openMap = steel / (arena.cols * arena.rows) < 0.11;
  }
  memory.lastTick = tick;

  const z = state.zone || { x: arena.width * 0.5, y: arena.height * 0.5, radius: 665.7 };
  const zDist = kh(self.x - z.x, self.y - z.y);
  const zMargin = Math.min(62, z.radius * 0.26);
  const safeLim = Math.max(20, Math.min(z.radius - zMargin, z.radius - shrinkRate * 2.0 - 30));
  const zoneUrgent = zDist > z.radius - 32 || zDist > safeLim + 45;

  // Build smoothed enemy velocity tracks.
  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    let vx = typeof e.vx === 'number' ? e.vx : 0, vy = typeof e.vy === 'number' ? e.vy : 0;
    const tr = memory.enemyTrack[e.id];
    let svx = vx, svy = vy;
    if (tr) {
      const dtSec = Math.max(dt, (tick - tr.tick) * dt);
      const mx = (e.x - tr.x) / dtSec, my = (e.y - tr.y) / dtSec;
      if (Math.abs(vx) < 1 && Math.abs(vy) < 1 && kh(mx, my) < 150) { vx = mx; vy = my; }
      svx = vx * 0.72 + tr.svx * 0.28;
      svy = vy * 0.72 + tr.svy * 0.28;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, svx: svx, svy: svy, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 120) { svx = svx / sp * 120; svy = svy / sp * 120; }
    const d = kh(e.x - self.x, e.y - self.y);
    const leadScale = kc(1.04 - d / 1800, 0.74, 1.0) * 0.92;
    const fx = e.x + svx * leadScale, fy = e.y + svy * leadScale;
    const aim = kInterceptAngle(self.x, self.y, fx, fy, svx * leadScale, svy * leadScale, bSpeed);
    const tLead = kc(d / bSpeed, 0, 1.7);
    const lx = kc(fx + svx * leadScale * tLead * 0.3, 20, arena.width - 20);
    const ly = kc(fy + svy * leadScale * tLead * 0.3, 20, arena.height - 20);
    const clear = kSegClear(arena, self.x, self.y, lx, ly, 4);
    const turret = e.turretAngle || 0;
    const myAngleFromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(myAngleFromFoe - turret));
    let score = (100 - kc(e.hp || 100, 0, 100)) * 2.1 + kc(620 - d, -250, 620) * 0.24;
    if ((e.hp || 100) <= 30) score += 95;
    if (e.shield) score -= 32;
    if (clear) score += 105; else score -= 70;
    if (threatAim < 0.22 && d < 560) score += 65;
    if (e.id === memory.targetId) score += 85;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: svx * leadScale, vy: svy * leadScale,
      hp: e.hp || 100, shield: e.shield || 0, raw: e, d: d,
      lx: lx, ly: ly, aim: aim, clear: clear, score: score, turret: turret
    });
  }
  foes.sort((a, b) => b.score - a.score);
  const primary = foes.length ? foes[0] : null;
  if (primary) memory.targetId = primary.id;
  const topFoes = foes.slice(0, 4);

  // Direct shot selection with target lock.
  let aimAngle = memory.aimAngle !== null ? memory.aimAngle : (self.turretAngle || self.angle || 0);
  let shotKind = 'none';
  let chosenTarget = null;
  for (let i = 0; i < Math.min(4, foes.length); i++) {
    if (foes[i].clear) { chosenTarget = foes[i]; shotKind = 'direct'; break; }
  }
  if (chosenTarget) {
    memory.targetId = chosenTarget.id;
    if (memory.aimId === chosenTarget.id && memory.aimAngle !== null) {
      aimAngle = memory.aimAngle + kw(chosenTarget.aim - memory.aimAngle) * 0.62;
    } else {
      aimAngle = chosenTarget.aim;
    }
    memory.aimId = chosenTarget.id;
    memory.aimAngle = aimAngle;
    memory.rico = null;
  }

  // Ricochet fallback, cached briefly and revalidated along its own bounce angle.
  if (shotKind !== 'direct' && foes.length > 0 && maxBounces >= 1) {
    let ricoOk = false;
    if (memory.rico && tick < memory.rico.until) {
      const tf = foes.filter(f => f.id === memory.rico.targetId)[0];
      if (tf) {
        const tr = kTrace(state, self.x, self.y, memory.rico.angle, 1450, maxBounces, [tf], bSpeed, 1);
        if (tr.bestD < 13.5 && tr.bestBounces >= 1) {
          aimAngle = memory.rico.angle; shotKind = 'rico'; ricoOk = true; memory.aimId = tf.id;
        }
      }
      if (!ricoOk) memory.rico = null;
    }
    if (!ricoOk && tick - memory.lastRicoSearch >= 10 && (self.cooldown || 0) < 0.55) {
      memory.lastRicoSearch = tick;
      let best = null;
      const maxIter = Math.min(2, foes.length);
      for (let ti = 0; ti < maxIter; ti++) {
        const tg = foes[ti];
        const minX = Math.min(self.x, tg.lx) - 90, maxX = Math.max(self.x, tg.lx) + 90;
        const minY = Math.min(self.y, tg.ly) - 90, maxY = Math.max(self.y, tg.ly) + 90;
        for (let axis = 0; axis < 2; axis++) {
          const lines = axis === 0 ? memory.vLines : memory.hLines;
          const lo = axis === 0 ? minX : minY, hi = axis === 0 ? maxX : maxY;
          let tried = 0;
          for (let li = 0; li < lines.length && tried < 26; li++) {
            const L = lines[li];
            if (L < lo || L > hi) continue;
            tried++;
            const rx = axis === 0 ? (2 * L - tg.lx) : tg.lx;
            const ry = axis === 1 ? (2 * L - tg.ly) : tg.ly;
            const a = Math.atan2(ry - self.y, rx - self.x);
            const tr = kTrace(state, self.x, self.y, a, 1450, maxBounces, [tg], bSpeed, 1);
            if (tr.bestD < 12.5 && tr.bestBounces >= 1) {
              const q = tr.bestD * 10 + tr.bestTime * 55 + (ti === 0 ? 0 : 35);
              if (!best || q < best.q) best = { angle: a, q: q, targetId: tg.id };
            }
          }
        }
      }
      if (best) {
        memory.rico = { angle: best.angle, targetId: best.targetId, until: tick + 14 };
        aimAngle = best.angle; shotKind = 'rico';
      }
    }
  }

  // Strategic goal scoring in local rings (avoids boundary pinning and multi-enemy focus).
  if (memory.goalX === null || tick - memory.goalTick >= 14 || Math.abs(self.hp - memory.goalHp) >= 12 || zoneUrgent) {
    memory.goalTick = tick; memory.goalHp = self.hp;
    const pickups = state.pickups || [];
    const hasShield = !!self.shield;
    let bestPickup = null, bestPickupVal = 235;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pdz = kh(p.x - z.x, p.y - z.y);
      if (pdz > safeLim + 10) continue;
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 560) continue;
      let val = 0;
      if (p.type === 'heal') val = self.hp < 96 ? (150 + (100 - self.hp) * 6.6) : 10;
      else if (p.type === 'shield') val = hasShield ? 15 : 295;
      else if (p.type === 'rapid') val = 180;
      val -= pd * 0.85;
      for (let j = 0; j < foes.length; j++) {
        if (kh(foes[j].x - p.x, foes[j].y - p.y) < 105) val -= 85;
      }
      if (val > bestPickupVal) { bestPickupVal = val; bestPickup = { x: p.x, y: p.y }; }
    }

    let gx = null, gy = null;
    if (bestPickup && !zoneUrgent && !(self.hp <= 32 && bestPickupVal < 500)) {
      const np = kNearestFree(arena, bestPickup.x, bestPickup.y, clearR);
      gx = np.x; gy = np.y;
    } else {
      const lowHp = self.hp <= 45;
      const expW = self.hp <= 35 ? 540 : (self.hp <= 62 ? 330 : 155);
      const desiredRange = memory.openMap ? 375 : 285;
      const radii = lowHp ? [0, 80, 150, 230, 310] : [0, 75, 140, 210, 290];
      let bestGoalScore = Infinity, bestPt = null;
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = radii[ri];
        const steps = rad === 0 ? 1 : 12;
        for (let ai = 0; ai < steps; ai++) {
          const a = rad === 0 ? 0 : (ai * Math.PI * 2 / steps + (ri % 2) * 0.26);
          const px = self.x + Math.cos(a) * rad, py = self.y + Math.sin(a) * rad;
          if (!kCircleFree(arena, px, py, clearR, true)) continue;
          const zd = kh(px - z.x, py - z.y);
          let s = rad * 0.34;
          if (zd > safeLim) s += (zd - safeLim) * 32 + 400;
          const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
          if (edgeD < 65) s += (65 - edgeD) * 4.5;
          const ct = kTile(arena, px, py);
          if (ct === 3) s += 55;

          let nearestFoeD = Infinity;
          for (let j = 0; j < foes.length; j++) {
            const f = foes[j];
            const fd = kh(f.x - px, f.y - py);
            if (fd < nearestFoeD) nearestFoeD = fd;
            if (fd > 780) continue;
            if (fd < 115) s += (115 - fd) * 3.2;
            const los = kSegClear(arena, f.x, f.y, px, py, 4);
            if (los) {
              const closeFac = fd < 420 ? (420 - fd) / 420 : 0;
              s += expW * (0.32 + closeFac);
              const toPt = Math.atan2(py - f.y, px - f.x);
              const diff = Math.abs(kw(toPt - f.turret));
              if (diff < 0.24) s += expW * 0.42;
            }
          }

          if (primary) {
            const pd = kh(primary.x - px, primary.y - py);
            s += Math.abs(pd - desiredRange) * (lowHp ? 0.25 : 0.68);
            if (kSegClear(arena, px, py, primary.lx, primary.ly, 4)) s -= lowHp ? 45 : 95;
          } else {
            s += zd * 0.4;
          }
          if (memory.goalX !== null) {
            s += kh(px - memory.goalX, py - memory.goalY) * 0.18;
          }
          if (s < bestGoalScore) { bestGoalScore = s; bestPt = { x: px, y: py }; }
        }
      }
      if (bestPt) { gx = bestPt.x; gy = bestPt.y; }
      else { gx = self.x; gy = self.y; }
    }

    // Hard pull inside safe zone margin when needed.
    const zdx = gx - z.x, zdy = gy - z.y, zdl = kh(zdx, zdy);
    if (zdl > safeLim && zdl > 0.01) {
      gx = z.x + zdx / zdl * safeLim;
      gy = z.y + zdy / zdl * safeLim;
    }
    const fnp = kNearestFree(arena, gx, gy, clearR);
    memory.goalX = fnp.x; memory.goalY = fnp.y;
  }

  // Path maintenance (A* only when straight corridor is blocked).
  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  const directOK = kSegClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
  let tvx = 0, tvy = 0;
  if (goalD > 22) {
    if (directOK && goalD < 240) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD;
      tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = memory.lastPGX === undefined ? true : kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 45;
      if (!memory.path || tick - memory.pathTick > 22 || goalMoved || memory.pathIdx >= memory.path.length) {
        let p = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, false, clearR);
        if (!p || p.length === 0) p = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, true, clearR);
        memory.path = p || [{ x: memory.goalX, y: memory.goalY }];
        memory.pathIdx = 0; memory.pathTick = tick;
        memory.lastPGX = memory.goalX; memory.lastPGY = memory.goalY;
      }
      const path = memory.path;
      while (memory.pathIdx < path.length - 1 && kh(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 22) {
        memory.pathIdx++;
      }
      if (memory.pathIdx + 1 < path.length && kSegClear(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y, clearR)) {
        memory.pathIdx++;
      }
      const wp = path[Math.min(memory.pathIdx, path.length - 1)];
      const wd = kh(wp.x - self.x, wp.y - self.y) || 1;
      tvx = (wp.x - self.x) / wd; tvy = (wp.y - self.y) / wd;
      if (goalD < 130 && kSegClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR)) {
        tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
      }
    }
  }

  // Holding position: strafe laterally to threats instead of standing still.
  let desMag = goalD > 22 ? 1 : (foes.length ? 0.42 : 0.2);
  if (goalD <= 22 && primary) {
    const baseA = Math.atan2(self.y - primary.y, self.x - primary.x) + Math.PI * 0.5 * memory.orbitDir;
    tvx = Math.cos(baseA); tvy = Math.sin(baseA);
    if (tick - memory.orbitFlipTick > 150) { memory.orbitFlipTick = tick; if (tick % 3 === 0) memory.orbitDir *= -1; }
  }
  if (zoneUrgent) {
    const zl = zDist || 1;
    tvx = -(self.x - z.x) / zl; tvy = -(self.y - z.y) / zl; desMag = 1;
  }

  // Wall repulsion to keep heading off corners.
  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const sc0 = Math.max(0, Math.floor(self.x / ts) - 1), sc1 = Math.min(arena.cols - 1, Math.floor(self.x / ts) + 1);
  const sr0 = Math.max(0, Math.floor(self.y / ts) - 1), sr1 = Math.min(arena.rows - 1, Math.floor(self.y / ts) + 1);
  for (let r = sr0; r <= sr1; r++) {
    for (let c = sc0; c <= sc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = kc(self.x, left, left + ts), qy = kc(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 34) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (34 - d) / 34 * 1.3;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  let desX = tvx * desMag + wx, desY = tvy * desMag + wy;
  const desL = kh(desX, desY);
  if (desL < 0.05) { desX = Math.cos(memory.lastSteer); desY = Math.sin(memory.lastSteer); }
  else { desX /= desL; desY /= desL; }
  const desiredAngle = Math.atan2(desY, desX);

  // Candidate heading evaluation against future bullet positions and zone.
  const bullets = state.bullets || [];
  let steerAngle = desiredAngle, bestHScore = -Infinity;
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 3.4;
    const f24 = kCircleFree(arena, self.x + ca * 24, self.y + sa * 24, clearR, true);
    const f46 = kCircleFree(arena, self.x + ca * 46, self.y + sa * 46, clearR, true);
    if (!f24) s -= 65; else if (!f46) s -= 15;
    if (Math.abs(kw(a - memory.lastSteer)) < 0.3) s += 0.45;

    for (let ti = 0; ti < 3; ti++) {
      const t = ti === 0 ? 0.12 : (ti === 1 ? 0.25 : 0.4);
      const px = self.x + ca * 96 * t, py = self.y + sa * 96 * t;
      const zd = kh(px - z.x, py - z.y);
      if (zd > safeLim + 12) s -= (zd - safeLim) * (zoneUrgent ? 1.4 : 0.55) + 2;
      for (let bi = 0; bi < bullets.length; bi++) {
        const b = bullets[bi];
        if (b.owner === self.id) continue;
        const bx = b.x + b.vx * t, by = b.y + b.vy * t;
        const d = kh(px - bx, py - by);
        if (d < 34) {
          const w = t < 0.16 ? 22 : (t < 0.3 ? 14 : 8);
          s -= ((34 - d) / 34) * w;
        }
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  // Stuck recovery using 24-tick displacement.
  if (tick - memory.checkTick >= 24) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 11 && Math.abs(memory.lastMove) > 0.35) {
      memory.unstickUntil = tick + 26;
      // Point away from nearest boundary / wall cluster.
      memory.unstickAngle = Math.atan2(arena.height * 0.5 - self.y + (self.y - arena.height * 0.5) * 0.4, arena.width * 0.5 - self.x) + (tick % 2 ? 0.8 : -0.8);
      memory.path = null;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.unstickUntil) {
    steerAngle = memory.unstickAngle + Math.sin((tick % 26) * 0.18) * 0.45;
  }

  // Brick clearing when no shot and a brick blocks our heading/path.
  let brickAim = null;
  if (shotKind !== 'direct') {
    const bb = kBlockingBrick(state, self.x, self.y, steerAngle) ||
               (memory.path && memory.pathIdx < memory.path.length ? null : kBlockingBrick(state, self.x, self.y, desiredAngle));
    if (bb && bb.dist < 95) brickAim = Math.atan2(bb.y - self.y, bb.x - self.x);
  }

  // Fire only on verified trajectory of the CURRENT turret angle.
  const cd = self.cooldown || 0;
  let fire = false;
  let outAim = shotKind === 'none' && brickAim !== null ? brickAim : aimAngle;
  if (cd <= 0.035) {
    const tr = kTrace(state, self.x, self.y, self.turretAngle || 0, Math.min(1650, bSpeed * bulletLife), maxBounces, foes, bSpeed, 0);
    const lim = tr.bestBounces > 0 ? 14.5 : 17.2;
    if (tr.bestD < lim && tr.bestTime < bulletLife - 0.1 && tr.firstWallDist > 24) {
      fire = true;
    } else if (brickAim !== null && shotKind !== 'rico' && shotKind !== 'direct') {
      if (Math.abs(kw(brickAim - (self.turretAngle || 0))) < 0.055) fire = true;
    }
  }
  if (shotKind === 'none' && brickAim !== null) {
    // Keep turret on brick while blocking.
    outAim = brickAim;
  }

  // Chassis steering with forward/reverse hysteresis.
  const curAngle = self.angle || 0;
  const diff = kw(steerAngle - curAngle);
  if (!memory.reverse) { if (Math.abs(diff) > 2.05) memory.reverse = true; }
  else if (Math.abs(diff) < 1.25) { memory.reverse = false; }
  const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
  const dc = kw(targetCh - curAngle);
  const turn = kc(dc * 3.4, -1, 1);
  let move = (memory.reverse ? -1 : 1) * kc(1 - Math.abs(dc) * 0.42, 0.42, 1);
  move *= desMag < 0.5 ? 0.7 : 1;
  if (brickAim !== null && shotKind === 'none' && brickAim !== steerAngle) move *= 0.75;
  memory.lastMove = move;
  memory.lastSteer = steerAngle;
  memory.lastAimOut = outAim;

  const out = {
    move: kc(move, -1, 1),
    turn: turn,
    aimAngle: outAim,
    fire: fire
  };

  let say = '';
  if (tick === 2) say = '先活圈，借墙算账';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这发提前量，收下了', '借墙一发，请查收', '先收人头，再谈走位'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
