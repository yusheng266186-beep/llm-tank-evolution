function kc(v, a, b) { return v < a ? a : (v > b ? b : v); }
function kw(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function kh(x, y) { return Math.sqrt(x * x + y * y); }

function kTile(arena, x, y) {
  if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return 1;
  return arena.grid[Math.floor(y / arena.tileSize)][Math.floor(x / arena.tileSize)];
}

function kCircleFree(arena, x, y, r) {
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
      if (t !== 1 && t !== 2) continue;
      const left = cc * ts, top = rr * ts;
      const qx = kc(x, left, left + ts), qy = kc(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < r2) return false;
    }
  }
  return true;
}

function kCorridorClear(arena, x0, y0, x1, y1, r) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 18));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!kCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r)) return false;
  }
  return true;
}

function kLosClear(arena, x0, y0, x1, y1) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 11));
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const t = kTile(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    if (t === 1 || t === 2) return false;
  }
  return true;
}

function kNearestFree(arena, x, y, r) {
  if (kCircleFree(arena, x, y, r)) return { x: x, y: y };
  for (let rad = 20; rad <= 180; rad += 20) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (kCircleFree(arena, px, py, r)) return { x: px, y: py };
    }
  }
  return { x: kc(x, r + 2, arena.width - r - 2), y: kc(y, r + 2, arena.height - r - 2) };
}

function kNearestCell(arena, x, y, clearR) {
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows;
  const bc = kc(Math.floor(x / ts), 0, cols - 1);
  const br = kc(Math.floor(y / ts), 0, rows - 1);
  for (let rad = 0; rad <= 7; rad++) {
    let best = null, bestD2 = Infinity;
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        if (!kCircleFree(arena, cx, cy, clearR)) continue;
        const d2 = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (d2 < bestD2) { bestD2 = d2; best = { c: c, r: r }; }
      }
    }
    if (best) return best;
  }
  return { c: bc, r: br };
}

function kFindPath(state, sx, sy, gx, gy, clearR, zSafeLim) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = kNearestCell(arena, sx, sy, clearR), gt = kNearestCell(arena, gx, gy, clearR);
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
  const z = state.zone, zcX = z ? z.x : arena.width * 0.5, zcY = z ? z.y : arena.height * 0.5;
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 800) {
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
      if (t === 1 || t === 2) continue;
      if (k >= 4) {
        const t1 = grid[cr][nc], t2 = grid[nr][cc];
        if (t1 === 1 || t2 === 1 || t1 === 2 || t2 === 2) continue;
      }
      const wx = nc * ts + ts * 0.5, wy = nr * ts + ts * 0.5;
      if (!kCircleFree(arena, wx, wy, clearR)) continue;
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.4 : (t === 4 ? 0.85 : 1));
      const edgeD = Math.min(wx, wy, arena.width - wx, arena.height - wy);
      if (edgeD < 55) cost += 2.5;
      if (z && zSafeLim) {
        const zd = kh(wx - zcX, wy - zcY);
        if (zd > zSafeLim) cost += 12 + (zd - zSafeLim) * 0.2;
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
  const last = pts.length ? pts[pts.length - 1] : { x: sx, y: sy };
  if (kh(last.x - gx, last.y - gy) > 10 && kCorridorClear(arena, last.x, last.y, gx, gy, clearR)) {
    pts.push({ x: gx, y: gy });
  }
  return pts;
}

function kInterceptAngle(sx, sy, tx, ty, vx, vy, speed) {
  let t = kh(tx - sx, ty - sy) / speed;
  for (let i = 0; i < 3; i++) {
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 2.0);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

// Exact grid DDA with steel/boundary reflection and brick absorption.
// Each free-flight segment between bounces is tested analytically against moving foes.
function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, bonus, baseDmg, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minB: 0, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, bestB: 0, bestTime: 0,
    firstWall: maxDist, brick: false, bx: 0, by: 0
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 300) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 300) {
      const rem = maxDist - (traveled + segLen);
      if (rem <= 0.01) { hitType = 0; break; }
      const c = Math.floor(lx / ts), r = Math.floor(ly / ts);
      let tV = 1e9, tH = 1e9;
      if (dx > 1e-9) { let nx = (c + 1) * ts; if (nx <= lx + 1e-4) nx += ts; tV = (nx - lx) / dx; }
      else if (dx < -1e-9) { let nx = c * ts; if (nx >= lx - 1e-4) nx -= ts; tV = (nx - lx) / dx; }
      if (dy > 1e-9) { let ny = (r + 1) * ts; if (ny <= ly + 1e-4) ny += ts; tH = (ny - ly) / dy; }
      else if (dy < -1e-9) { let ny = r * ts; if (ny >= ly - 1e-4) ny -= ts; tH = (ny - ly) / dy; }

      const tMin = Math.min(tV, tH);
      if (tMin >= rem) {
        segLen += rem; lx += dx * rem; ly += dy * rem; hitType = 0; break;
      }
      vCross = tV <= tH + 1e-5;
      hCross = tH <= tV + 1e-5;
      const nxCell = c + (vCross ? (dx > 0 ? 1 : -1) : 0);
      const nyCell = r + (hCross ? (dy > 0 ? 1 : -1) : 0);
      let solid = false, brick = false;
      if (nxCell < 0 || nxCell >= arena.cols || nyCell < 0 || nyCell >= arena.rows) solid = true;
      else {
        const t = grid[nyCell][nxCell];
        if (t === 1) solid = true; else if (t === 2) brick = true;
      }
      lx += dx * tMin; ly += dy * tMin; segLen += tMin;
      if (solid) { hitType = 1; break; }
      if (brick) { hitType = 2; break; }
      lx += dx * 0.06; ly += dy * 0.06;
    }
    if (segLen < 0.01) break;

    const tStart = traveled / bSpeed, dtSeg = segLen / bSpeed;
    const endX = x0 + dx * segLen, endY = y0 + dy * segLen;
    if (segs) segs.push({ x0: x0, y0: y0, x1: endX, y1: endY, t0: tStart, t1: tStart + dtSeg });

    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      let fx = f.x + f.vx * tStart, fy = f.y + f.vy * tStart;
      if (fx < 20) fx = 20; else if (fx > arena.width - 20) fx = arena.width - 20;
      if (fy < 20) fy = 20; else if (fy > arena.height - 20) fy = arena.height - 20;
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      if (u < 0) u = 0; else if (u > dtSeg) u = dtSeg;
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) { res.minD = d; res.minB = bounces; res.minTime = timeAbs; res.minId = f.id; }
      const w = d < 21 ? 1.06 - d * 0.013 : (d < 34 ? 0.79 * (34 - d) / 13 : 0);
      if (w > 0) {
        const dmg = baseDmg * (1 + bounces * bonus);
        let val = w * dmg * (f.prio || 1);
        if (f.hp <= dmg) val *= 1.65;
        else if (f.hp <= 42) val *= 1.2;
        val -= timeAbs * 3.6;
        if (val > res.bestU) { res.bestU = val; res.bestId = f.id; res.bestB = bounces; res.bestTime = timeAbs; }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (hitType === 2) { res.brick = true; res.bx = endX; res.by = endY; break; }

    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.4;
    py = y0 + ody * segLen + dy * 0.4;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kAngleQuality(tr) {
  if (tr.bestU > -100) return 100 + tr.bestU;
  return -tr.minD - tr.minTime * 2.5;
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 3;
  const bonus = typeof modeCfg.ricochetDamageBonus === 'number' ? modeCfg.ricochetDamageBonus :
                (typeof constants.ricochetDamageBonus === 'number' ? constants.ricochetDamageBonus : 0.35);
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.7;
  const shrinkRate = constants.zoneShrinkRate || modeCfg.zoneShrinkRate || 10;
  const zoneMinR = constants.zoneMinRadius || 55;
  const shotMaxDist = Math.min(1700, bSpeed * bulletLife * 0.94);
  const passableLinesInit = { v: true };

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999; memory.goalHp = self.hp;
    memory.pickGoal = null; memory.goalIsPickup = false;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0; memory.lastSteer = self.angle || 0;
    memory.reverse = false; memory.revLockUntil = 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.unstickUntil = -1; memory.unstickAngle = 0;
    memory.enemyTrack = {};
    memory.lastMove = 0; memory.brickUntil = -1;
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
    memory.steelFrac = steel / (arena.cols * arena.rows);
    memory.openMap = memory.steelFrac < 0.11;
    memory.cells = [];
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        const cx = c * arena.tileSize + arena.tileSize * 0.5, cy = r * arena.tileSize + arena.tileSize * 0.5;
        if (kCircleFree(arena, cx, cy, clearR)) memory.cells.push({ x: cx, y: cy, mud: t === 3, boost: t === 4 });
      }
    }
  }
  memory.lastTick = tick;

  const z = state.zone || { x: arena.width * 0.5, y: arena.height * 0.5, radius: 665.7 };
  const zR = typeof z.radius === 'number' ? z.radius : 665.7;
  const zDist = kh(self.x - z.x, self.y - z.y);
  const zMargin = kc(zR * 0.24, 22, Math.min(72, shrinkRate * 2.2 + 26));
  const safeLim = Math.max(16, Math.min(zR - 18, zR - zMargin, zR - shrinkRate * 2.2 - 16));
  const zoneUrgent = zDist > zR - 26 || zDist > safeLim + 34;

  // Enemy velocity smoothing and per-target scoring.
  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    let vx = e.vx || 0, vy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    let svx = vx, svy = vy;
    if (tr) {
      const dtSec = Math.max(dt, (tick - tr.tick) * dt);
      const mx = (e.x - tr.x) / dtSec, my = (e.y - tr.y) / dtSec;
      svx = vx * 0.65 + mx * 0.35;
      svy = vy * 0.65 + my * 0.35;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 112) { svx = svx / sp * 112; svy = svy / sp * 112; }
    const d = kh(e.x - self.x, e.y - self.y);
    const leadScale = kc(0.9 - d / 3200, 0.72, 0.9);
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const aim = kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed);
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    let score = (100 - kc(e.hp, 0, 100)) * 2.4 + kc(560 - d, -180, 560) * 0.22;
    if (e.hp <= 28) score += 110;
    if (e.hp <= 45) score += 45;
    if (e.shield) score -= 30;
    if (los) score += 45; else score -= 20;
    if (threatAim < 0.24 && d < 560) score += 45;
    if (e.id === memory.lockId) score += 65;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      raw: e, d: d, aim: aim, los: los, turret: turret, score: score, prio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || (tick >= memory.lockUntil && foes.length && foes[0].id !== locked.id && foes[0].score > locked.score + 25)) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 45; }
  }
  for (let i = 0; i < foes.length; i++) {
    foes[i].prio = (locked && foes[i].id === locked.id) ? 1.42 : (foes[i].hp <= 30 ? 1.3 : 1.0);
  }
  const rayFoes = foes.slice(0, 7);

  // Precompute incoming bullet trajectories including bounces for 0.6s ahead.
  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' ? Math.max(0.05, Math.min(0.6, b.life)) : 0.6;
    const maxD = Math.min(0.62 * sp, lifeLeft * sp);
    const maxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, maxB, b.bounces || 0, [], sp, bonus, baseDmg, 0, bulletSegs);
  }

  // Fire-control: candidate angles evaluated by real multi-bounce trajectory.
  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestShotTarget = locked ? locked.id : -1;
  const evalAngles = (angles, tag) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, bonus, baseDmg, 20, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) {
        bestQ = q; bestAngle = a;
        bestShotTarget = tr.bestId >= 0 ? tr.bestId : (tr.minId >= 0 ? tr.minId : (tag || (locked ? locked.id : -1)));
      }
    }
  };

  const shotInvalid = !memory.shot || tick - memory.shot.tick > 14 ||
    (memory.shot.bestQ < 95 && tick - memory.lastHeavySearch >= 10);
  if (shotInvalid) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const directTargets = foes.slice(0, 4);
    for (let i = 0; i < directTargets.length; i++) {
      const tg = directTargets[i];
      angles.push(tg.aim, tg.aim + 0.028, tg.aim - 0.028);
    }
    if (maxBounces >= 1) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (!ricoTargets.some(t => t.id === foes[i].id)) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const tx = tg.x + tg.vx * 0.25, ty = tg.y + tg.vy * 0.25;
        const pickLines = (lines, pos) => {
          const arr = lines.map(L => ({ L: L, s: Math.abs(L - pos) + Math.abs(L - self.x) * 0.8 }))
            .filter(o => o.L >= -1 && Math.abs(o.L - pos) < 680)
            .sort((a, b) => a.s - b.s).slice(0, 4);
          return arr.map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tx), hs = pickLines(memory.hLines, ty);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const p1 = kReflectPt(tx, ty, lines[i].axis, lines[i].pos);
          angles.push(Math.atan2(p1.y - self.y, p1.x - self.x));
        }
        for (let i = 0; i < lines.length; i++) {
          for (let j = i + 1; j < lines.length; j++) {
            const pb = kReflectPt(tx, ty, lines[j].axis, lines[j].pos);
            const pa = kReflectPt(pb.x, pb.y, lines[i].axis, lines[i].pos);
            angles.push(Math.atan2(pa.y - self.y, pa.x - self.x));
            if (lines[i].axis === lines[j].axis) {
              const pb2 = kReflectPt(tx, ty, lines[i].axis, lines[i].pos);
              const pa2 = kReflectPt(pb2.x, pb2.y, lines[j].axis, lines[j].pos);
              angles.push(Math.atan2(pa2.y - self.y, pa2.x - self.x));
            }
          }
        }
      }
      for (let i = 0; i < 24; i++) angles.push(i * Math.PI / 12 + 0.065);
    }
    evalAngles(angles, locked ? locked.id : -1);
    memory.shot = { angle: bestAngle, targetId: bestShotTarget, tick: tick, bestQ: bestQ };
  } else {
    // Fine tracking around cached bank/direct solution plus fresh direct lead for locked target.
    const local = [memory.shot.angle, memory.shot.angle + 0.01, memory.shot.angle - 0.01,
      memory.shot.angle + 0.025, memory.shot.angle - 0.025];
    evalAngles(local, memory.shot.targetId);
    if (locked) evalAngles([locked.aim], locked.id);
    memory.shot = { angle: bestAngle, targetId: bestShotTarget, tick: tick, bestQ: bestQ };
  }

  // Strategic anchor goal + pickups, committed to avoid 15-frame thrashing.
  const pickups = state.pickups || [];
  if (memory.pickGoal && memory.goalIsPickup) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still) { memory.goalTick = -999; memory.pickGoal = null; }
  }

  const goalExpired = memory.goalX === null || tick - memory.goalTick >= 32 ||
    Math.abs(self.hp - memory.goalHp) >= 12 || (zoneUrgent && tick - memory.goalTick >= 8);
  if (goalExpired) {
    memory.goalTick = tick; memory.goalHp = self.hp;
    let bestPickup = null, bestPickupVal = 135;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (kh(p.x - z.x, p.y - z.y) > safeLim + 8) continue;
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 640) continue;
      let val = 0;
      if (p.type === 'heal') val = self.hp < 95 ? (140 + (100 - self.hp) * 7.5) : 20;
      else if (p.type === 'shield') val = self.shield ? 15 : 330;
      else if (p.type === 'rapid') val = self.rapid ? 60 : 215;
      val -= pd * 0.62;
      for (let j = 0; j < foes.length; j++) {
        const fd = kh(foes[j].x - p.x, foes[j].y - p.y);
        if (fd < 110) val -= (110 - fd) * 1.2 + 40;
      }
      if (val > bestPickupVal) { bestPickupVal = val; bestPickup = p; }
    }

    let gx = null, gy = null, isPick = false;
    if (bestPickup && !zoneUrgent && !(self.hp <= 26 && bestPickup.type !== 'heal')) {
      const np = kNearestFree(arena, bestPickup.x, bestPickup.y, clearR);
      gx = np.x; gy = np.y; isPick = true;
      memory.pickGoal = { x: gx, y: gy, type: bestPickup.type };
    } else {
      memory.goalIsPickup = false;
      const lowHp = self.hp <= 45;
      const expW = self.hp <= 35 ? 720 : (lowHp ? 470 : 210);
      const desiredRange = lowHp ? 375 : (memory.openMap ? 305 : 255);
      let bestS = Infinity, bestPt = null;

      const consider = (px, py, isCur) => {
        if (!kCircleFree(arena, px, py, clearR)) return;
        const zd = kh(px - z.x, py - z.y);
        const zFutureLim = Math.max(14, Math.min(safeLim, zR - shrinkRate * 2.5 - 16));
        let s = kh(px - self.x, py - self.y) * 0.32;
        if (zd > zFutureLim) s += (zd - zFutureLim) * 36 + 900;
        const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
        if (edgeD < 80) s += (80 - edgeD) * 7.5;
        const ct = kTile(arena, px, py);
        if (ct === 3) s += 95;
        if (ct === 4) s -= 25;

        let nearF = Infinity, nearSteel = 999;
        for (let j = 0; j < foes.length; j++) {
          const f = foes[j];
          const fd = kh(f.x - px, f.y - py);
          if (fd < nearF) nearF = fd;
          if (fd < 175) s += (175 - fd) * (lowHp ? 6.5 : 3.4);
          if (fd > 660) continue;
          if (kLosClear(arena, f.x, f.y, px, py)) {
            const cf = fd < 420 ? (420 - fd) / 420 : 0;
            let ex = expW * (0.45 + cf);
            const diff = Math.abs(kw(Math.atan2(py - f.y, px - f.x) - f.turret));
            if (diff < 0.26) ex *= 1.55;
            s += Math.min(ex, expW * 1.8);
          }
        }
        // Nearby steel is useful cover/bank material, but don't press against it.
        const ts = arena.tileSize;
        const cc = Math.floor(px / ts), rr = Math.floor(py / ts);
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nc = cc + dc, nr = rr + dr;
            if (nc < 0 || nr < 0 || nc >= arena.cols || nr >= arena.rows) continue;
            if (arena.grid[nr][nc] !== 1) continue;
            const qx = kc(px, nc * ts, (nc + 1) * ts), qy = kc(py, nr * ts, (nr + 1) * ts);
            const sd = kh(px - qx, py - qy);
            if (sd < nearSteel) nearSteel = sd;
          }
        }
        if (nearSteel < 27) s += (27 - nearSteel) * 5;
        else if (nearSteel < 95) s -= 28;

        if (locked) {
          const pd = kh(locked.x - px, locked.y - py);
          s += Math.abs(pd - desiredRange) * (lowHp ? 0.42 : 0.62);
          if (!lowHp && kLosClear(arena, px, py, locked.x, locked.y)) s -= 65;
        } else {
          s += zd * 0.5;
        }
        if (memory.goalX !== null) s += kh(px - memory.goalX, py - memory.goalY) * (isCur ? 0.05 : 0.3);
        if (s < bestS) { bestS = s; bestPt = { x: px, y: py }; }
      };

      for (let i = 0; i < memory.cells.length; i++) {
        const c = memory.cells[i];
        const dSelf = kh(c.x - self.x, c.y - self.y);
        if (dSelf > (lowHp ? 420 : 340)) continue;
        consider(c.x, c.y, false);
      }
      if (memory.goalX !== null) consider(memory.goalX, memory.goalY, true);
      consider(self.x, self.y, false);
      if (bestPt) { gx = bestPt.x; gy = bestPt.y; }
      else { gx = self.x; gy = self.y; }
    }

    const zdx = gx - z.x, zdy = gy - z.y, zdl = kh(zdx, zdy) || 1;
    if (zdl > safeLim) { gx = z.x + zdx / zdl * safeLim; gy = z.y + zdy / zdl * safeLim; }
    const fnp = kNearestFree(arena, gx, gy, clearR);
    memory.goalX = fnp.x; memory.goalY = fnp.y;
    memory.goalIsPickup = isPick;
    memory.path = null;
  }

  // Path maintenance and waypoint following.
  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  const directOK = kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
  let tvx = 0, tvy = 0, desMag = 1;
  if (goalD > 20) {
    if (directOK && goalD < 230) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = memory.lastPGX === undefined || kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 40;
      if (!memory.path || tick - memory.pathTick > 30 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, safeLim + 20);
        memory.pathIdx = 0; memory.pathTick = tick;
        memory.lastPGX = memory.goalX; memory.lastPGY = memory.goalY;
      }
      const path = memory.path;
      if (path && path.length) {
        while (memory.pathIdx < path.length - 1 && kh(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 24) memory.pathIdx++;
        if (memory.pathIdx + 1 < path.length &&
            kCorridorClear(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y, clearR)) {
          memory.pathIdx++;
        }
        const wp = path[Math.min(memory.pathIdx, path.length - 1)];
        const wd = kh(wp.x - self.x, wp.y - self.y) || 1;
        tvx = (wp.x - self.x) / wd; tvy = (wp.y - self.y) / wd;
      } else {
        tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
      }
    }
  } else {
    desMag = 0.82;
    if (locked) {
      const a = Math.atan2(self.y - locked.y, self.x - locked.x) + Math.PI * 0.5;
      const flip = Math.floor(tick / 110) % 2 ? -1 : 1;
      tvx = Math.cos(a) * flip; tvy = Math.sin(a) * flip;
      if (zDist > safeLim * 0.82) { tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); }
    } else {
      tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1);
    }
  }
  if (zoneUrgent) {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); desMag = 1;
  }

  // Gentle wall repulsion.
  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = kc(self.x, left, left + ts), qy = kc(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 29) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (29 - d) / 29 * 0.95;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  let desX = tvx * desMag + wx, desY = tvy * desMag + wy;
  const dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }
  const desiredAngle = Math.atan2(desY, desX);

  // Heading selection with multi-bounce bullet dodging and zone/edge safety.
  let steerAngle = desiredAngle, bestHScore = -Infinity;
  const times = [0.09, 0.2, 0.34, 0.5];
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 4.2;
    if (!kCircleFree(arena, self.x + ca * 22, self.y + sa * 22, clearR)) s -= 90;
    if (!kCircleFree(arena, self.x + ca * 46, self.y + sa * 46, clearR)) s -= 26;
    if (Math.abs(kw(a - memory.smoothSteer)) < 0.25) s += 0.5;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 98 * t, py = self.y + sa * 98 * t;
      const zd = kh(px - z.x, py - z.y);
      const lim = Math.max(10, zR - shrinkRate * t - 22);
      if (zd > lim) s -= (zd - lim) * (zoneUrgent ? 1.6 : 0.7) + 4;
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < 32) s -= (32 - edgeD) * 0.8;
      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.025 || t > sg.t1 + 0.025) continue;
        const span = Math.max(1e-4, sg.t1 - sg.t0);
        const al = kc((t - sg.t0) / span, 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 36) {
          const w = ti <= 1 ? 34 : 18;
          s -= ((36 - bd) / 36) * w;
        }
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  // Stuck recovery (displacement-based) without persistent oscillation.
  if (tick - memory.checkTick >= 28) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 11 && desMag > 0.35) {
      memory.unstickUntil = tick + 32;
      memory.unstickAngle = Math.atan2(z.y - self.y, z.x - self.x) + (tick % 4 < 2 ? 0.9 : -0.9);
      memory.path = null; memory.reverse = false;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.unstickUntil) steerAngle = memory.unstickAngle + Math.sin(tick * 0.12) * 0.35;
  memory.smoothSteer += kc(kw(steerAngle - memory.smoothSteer), -0.18, 0.18);
  steerAngle = memory.smoothSteer;

  // Brick breaking only when it blocks path or a close shot and no good shell exists.
  let brickAim = null;
  const shotGood = memory.shot && memory.shot.bestQ > 92;
  if (!shotGood) {
    const checkB = (ang) => {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      for (let d = 24; d <= 92; d += 6) {
        const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
        if (t === 1) return null;
        if (t === 2) return Math.atan2(py - self.y, px - self.x);
      }
      return null;
    };
    brickAim = checkB(steerAngle);
    if (!brickAim && locked && locked.d < 260) brickAim = checkB(locked.aim);
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let fire = false;
  const cd = self.cooldown || 0;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, bonus, baseDmg, 20, null);
  if (cd <= 0.036) {
    let lim = trNow.minB > 0 ? 16.5 : 18.5;
    if (trNow.minTime < 0.25) lim += 1.4;
    if (trNow.minD < lim && trNow.minTime < bulletLife - 0.08 && trNow.firstWall > 7) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 85)) outAim = brickAim;

  // Chassis steering with reverse hysteresis and anti-oscillation locks.
  const curAngle = self.angle || 0;
  let diff = kw(steerAngle - curAngle);
  if (!memory.reverse) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 26, self.y - Math.sin(curAngle) * 26, clearR);
    if (Math.abs(diff) > 2.45 && tick >= memory.revLockUntil && backFree) {
      memory.reverse = true; memory.revLockUntil = tick + 40;
    }
  } else {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 26, self.y - Math.sin(curAngle) * 26, clearR);
    if ((Math.abs(diff) < 1.5 || !backFree) && tick >= memory.revLockUntil - 25) {
      memory.reverse = false; memory.revLockUntil = tick + 30;
    } else if (tick >= memory.revLockUntil + 40) {
      memory.reverse = false; memory.revLockUntil = tick + 30;
    }
  }
  const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
  const dc = kw(targetCh - curAngle);
  const turn = kc(dc * 3.2, -1, 1);
  let move = (memory.reverse ? -1 : 1) * kc(Math.cos(dc) * 1.15, 0.28, 1);
  if (Math.abs(dc) > 1.15) move *= 0.5;
  move *= desMag < 0.5 ? 0.75 : 1;
  if (tick < memory.unstickUntil) move = memory.reverse ? -0.7 : 0.85;

  const out = {
    move: kc(move, -1, 1),
    turn: turn,
    aimAngle: outAim,
    fire: fire
  };

  let say = '';
  if (tick === 2) say = '钢墙借弹，残血必收';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这发借墙，收下了', '反弹到账，下一位', '锁残血，不空放'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
