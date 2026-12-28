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

function kPointSegDist(px, py, s) {
  const vx = s.x1 - s.x0, vy = s.y1 - s.y0;
  const vv = vx * vx + vy * vy;
  let t = vv > 1e-6 ? ((px - s.x0) * vx + (py - s.y0) * vy) / vv : 0;
  t = kc(t, 0, 1);
  return kh(px - (s.x0 + vx * t), py - (s.y0 + vy * t));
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
  while (heap.length > 0 && expand++ < 700) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.3 : (t === 4 ? 0.85 : 1));
      const edgeD = Math.min(wx, wy, arena.width - wx, arena.height - wy);
      if (edgeD < 55) cost += 2.5;
      if (z && zSafeLim) {
        const zd = kh(wx - zcX, wy - zcY);
        if (zd > zSafeLim) cost += 14 + (zd - zSafeLim) * 0.25;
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
  for (let i = 0; i < 4; i++) {
    t = kc(t, 0, 1.8);
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 1.8);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kBankAngle(selfX, selfY, tg, axis, pos, bSpeed) {
  const directD = kh(tg.x - selfX, tg.y - selfY);
  let t0 = kc(directD / bSpeed, 0, 1.3);
  let px = tg.x + tg.vx * t0, py = tg.y + tg.vy * t0;
  let mp = kReflectPt(px, py, axis, pos);
  const pathLen = kh(mp.x - selfX, mp.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  px = tg.x + tg.vx * t1; py = tg.y + tg.vy * t1;
  mp = kReflectPt(px, py, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, baseDmg, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 22, minB: 0, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, firstWall: maxDist, brick: false, bx: 0, by: 0
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 380) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 380) {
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
      fx = kc(fx, 20, arena.width - 20); fy = kc(fy, 20, arena.height - 20);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minB = bounces; res.minTime = timeAbs; res.minId = f.id;
      }
      const reach = f.hitR + 8;
      if (d < reach) {
        let val = (reach - d) * 3.2 * (f.prio || 1) - timeAbs * 7;
        if (d <= f.hitR) val += 35 * (f.prio || 1);
        if (f.hp <= baseDmg * 1.05) val += 45;
        if (val > res.bestU) { res.bestU = val; res.bestId = f.id; }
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
    px = x0 + odx * segLen + dx * 0.6;
    py = y0 + ody * segLen + dy * 0.6;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestU > -1e8) return 100 + tr.bestU;
  return -tr.minD - tr.minTime * 8 - (tr.minB > 0 ? 18 : 0);
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.6;
  const isBoss = self.role === 'boss' || self.team === 'boss';
  const shrinkRate = constants.zoneShrinkRate || modeCfg.zoneShrinkRate || 10;
  const shotMaxDist = Math.min(1350, bSpeed * bulletLife * 0.95);

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999; memory.goalHp = self.hp;
    memory.goalIsPickup = false; memory.pickGoal = null;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0;
    memory.reverse = false; memory.revLockUntil = 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.orbitDir = 1; memory.orbitFlip = 0;

    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);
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
  const zMargin = kc(zR * 0.22, 26, 70);
  const safeLim = Math.max(14, Math.min(zR - 16, zR - zMargin, zR - shrinkRate * 2.4 - 18));
  const zoneUrgent = zDist > zR - 30;

  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    const vx = e.vx || 0, vy = e.vy || 0;
    let svx = vx, svy = vy;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = vx * 0.68 + ((e.x - tr.x) / dtSec) * 0.32;
      svy = vy * 0.68 + ((e.y - tr.y) / dtSec) * 0.32;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const leadScale = 0.88;
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const d = kh(e.x - self.x, e.y - self.y);
    const r = e.radius || 18;
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    let score = (140 - kc(e.hp, 0, 140)) * (isBoss ? 1.4 : 0.2) + kc(650 - d, -100, 650) * 0.2;
    if (isBoss && e.hp <= 42) score += 120;
    if (los) score += 50; else score -= 15;
    if (threatAim < 0.26 && d < 520) score += 30;
    if (e.id === memory.lockId) score += 50;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      r: r, hitR: r + 3.2, raw: e, d: d,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, turret: turret, score: score, prio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || (tick >= memory.lockUntil && foes.length && foes[0].id !== locked.id && foes[0].score > locked.score + 30)) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 42; }
  } else if (!locked && foes.length) {
    locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 42;
  }
  for (let i = 0; i < foes.length; i++) {
    foes[i].prio = locked && foes[i].id === locked.id ? 1.35 : 1.0;
  }
  const rayFoes = foes.slice(0, isBoss ? 8 : 4);

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? Math.min(0.55, b.life) : 0.5;
    const maxD = Math.min(0.56 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, baseDmg, 0, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestTarget = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, baseDmg, selfR + 2, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) {
        bestQ = q; bestAngle = a;
        bestTarget = tr.bestId >= 0 ? tr.bestId : (tr.minId >= 0 ? tr.minId : (locked ? locked.id : -1));
      }
    }
  };

  if (!memory.shot || tick - memory.shot.tick >= 12 || memory.shot.targetId !== (locked ? locked.id : -1) && tick - memory.lastHeavySearch >= 8) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const directCount = Math.min(foes.length, isBoss ? 3 : 2);
    for (let i = 0; i < directCount; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.02, foes[i].aim - 0.02);
    }
    if (maxBounces >= 1) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (ricoTargets.indexOf(foes[i]) < 0) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          return lines.map(L => ({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.75 }))
            .filter(o => Math.abs(o.L - pos) < 650)
            .sort((a, b) => a.s - b.s).slice(0, 4).map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tg.x, self.x);
        const hs = pickLines(memory.hLines, tg.y, self.y);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const ba = kBankAngle(self.x, self.y, tg, lines[i].axis, lines[i].pos, bSpeed);
          angles.push(ba, ba + 0.012, ba - 0.012);
        }
      }
      for (let i = 0; i < 16; i++) angles.push(i * Math.PI / 8 + 0.05);
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: bestTarget, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [a0, a0 + 0.012, a0 - 0.012, a0 + 0.028, a0 - 0.028];
    if (locked) {
      local.push(locked.aim, locked.aim + 0.018, locked.aim - 0.018);
      if (locked.los) bestAngle = locked.aim;
    }
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestTarget, tick: tick, bestQ: bestQ };
  }

  const allies = state.allies || [];
  const pickups = state.pickups || [];
  if (memory.goalIsPickup && memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still) { memory.goalTick = -999; memory.goalIsPickup = false; memory.pickGoal = null; }
  }

  const maxHp = self.maxHp || rules.maxHp || 100;
  const lowHp = self.hp <= maxHp * (isBoss ? 0.45 : 0.42);
  const goalExpired = memory.goalX === null || tick - memory.goalTick >= 26 ||
    Math.abs(self.hp - memory.goalHp) >= (isBoss ? 50 : 14) || (zoneUrgent && tick - memory.goalTick >= 8);

  if (goalExpired) {
    memory.goalTick = tick; memory.goalHp = self.hp;
    let bestPickup = null, bestPickupVal = isBoss ? 180 : 140;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (kh(p.x - z.x, p.y - z.y) > safeLim + 6) continue;
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > (isBoss ? 560 : 480)) continue;
      let val = 0;
      if (p.type === 'heal') val = self.hp < maxHp * 0.94 ? (isBoss ? 320 + (maxHp - self.hp) * 1.8 : 130 + (100 - self.hp) * 6.5) : 10;
      else if (p.type === 'shield') val = self.shield ? 15 : (isBoss ? 150 : 290);
      else if (p.type === 'rapid') val = self.rapid ? 40 : (isBoss ? 260 : 210);
      val -= pd * (isBoss ? 0.5 : 0.66);
      if (val > bestPickupVal) { bestPickupVal = val; bestPickup = p; }
    }

    let gx = null, gy = null, isPick = false;
    if (bestPickup && !zoneUrgent) {
      const np = kNearestFree(arena, bestPickup.x, bestPickup.y, clearR);
      gx = np.x; gy = np.y; isPick = true;
      memory.pickGoal = { x: np.x, y: np.y };
    } else {
      memory.goalIsPickup = false;
      let bestS = Infinity, bestPt = null;
      const desiredR = isBoss ? 175 : (lowHp ? 345 : 272);

      const consider = (px, py, isCur) => {
        if (!kCircleFree(arena, px, py, clearR)) return;
        const zd = kh(px - z.x, py - z.y);
        const zFutureLim = Math.max(12, Math.min(safeLim, zR - shrinkRate * 3 - 18));
        let s = kh(px - self.x, py - self.y) * (isCur ? 0.18 : 0.36);
        if (zd > zFutureLim) s += (zd - zFutureLim) * 35 + 900;
        const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
        if (edgeD < 75) s += (75 - edgeD) * (isBoss ? 4 : 7);
        const ct = kTile(arena, px, py);
        if (ct === 3) s += 110;
        if (ct === 4) s -= 20;

        for (let ai = 0; ai < allies.length; ai++) {
          const ad = kh(allies[ai].x - px, allies[ai].y - py);
          if (ad < 60) s += (60 - ad) * 1.6;
        }

        for (let bi = 0; bi < bulletSegs.length; bi++) {
          const bd = kPointSegDist(px, py, bulletSegs[bi]);
          if (bd < 46) s += (46 - bd) * 3.2;
        }

        if (locked) {
          const pd = kh(locked.x - px, locked.y - py);
          if (isBoss) {
            s += pd * 0.85 + Math.abs(pd - desiredR) * 0.6;
            if (kLosClear(arena, px, py, locked.x, locked.y)) s -= 85;
          } else {
            s += Math.abs(pd - desiredR) * (lowHp ? 1.15 : 0.85);
            if (pd < 190) s += (190 - pd) * 5.5;
            if (pd > 460) s += (pd - 460) * 1.6;
            const los = kLosClear(arena, px, py, locked.x, locked.y);
            if (los) s -= lowHp ? 22 : 68;
            else s += lowHp ? 12 : 38;
            const diff = Math.abs(kw(Math.atan2(py - locked.y, px - locked.x) - locked.turret));
            if (diff < 0.28 && pd < 430) s += lowHp ? 110 : 52;
          }
        } else {
          s += zd * 0.7;
        }

        const ts = arena.tileSize;
        const cc = Math.floor(px / ts), rr = Math.floor(py / ts);
        let nearSteel = 999;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nc = cc + dc, nr = rr + dr;
            if (nc < 0 || nr < 0 || nc >= arena.cols || nr >= arena.rows || arena.grid[nr][nc] !== 1) continue;
            const qx = kc(px, nc * ts, (nc + 1) * ts), qy = kc(py, nr * ts, (nr + 1) * ts);
            nearSteel = Math.min(nearSteel, kh(px - qx, py - qy));
          }
        }
        if (nearSteel < 27) s += (27 - nearSteel) * 6;
        else if (nearSteel < 85 && (lowHp || isBoss)) s -= 18;

        if (memory.goalX !== null) s += kh(px - memory.goalX, py - memory.goalY) * (isCur ? 0.04 : 0.22);
        if (s < bestS) { bestS = s; bestPt = { x: px, y: py }; }
      };

      const maxCellDist = isBoss ? 420 : 320;
      for (let i = 0; i < memory.cells.length; i++) {
        const c = memory.cells[i];
        if (kh(c.x - self.x, c.y - self.y) > maxCellDist) continue;
        consider(c.x, c.y, false);
      }
      if (locked) {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6 + tick * 0.004;
          consider(locked.x + Math.cos(a) * desiredR, locked.y + Math.sin(a) * desiredR, false);
        }
      }
      consider(self.x, self.y, true);
      if (memory.goalX !== null) consider(memory.goalX, memory.goalY, true);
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

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  const directOK = goalD < 230 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
  let tvx = 0, tvy = 0, desMag = 1;
  if (goalD > 22) {
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = memory.lastPGX === undefined || kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 40;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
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
  } else if (locked) {
    if (tick - memory.orbitFlip > 150) {
      memory.orbitFlip = tick;
      memory.orbitDir = -memory.orbitDir;
    }
    const a = Math.atan2(self.y - locked.y, self.x - locked.x) + Math.PI * 0.5 * memory.orbitDir;
    tvx = Math.cos(a); tvy = Math.sin(a);
    const pd = locked.d || kh(locked.x - self.x, locked.y - self.y);
    const desiredR = isBoss ? 165 : (lowHp ? 340 : 270);
    const radial = kc((pd - desiredR) / 70, -0.7, 0.7);
    tvx += Math.cos(a - Math.PI * 0.5 * memory.orbitDir) * radial;
    tvy += Math.sin(a - Math.PI * 0.5 * memory.orbitDir) * radial;
  } else {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1);
    desMag = zDist > 40 ? 0.7 : 0.4;
  }

  if (zoneUrgent) {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); desMag = 1;
  }

  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const qx = kc(self.x, c * ts, (c + 1) * ts), qy = kc(self.y, r * ts, (r + 1) * ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 30) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (30 - d) / 30 * 0.9;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 58 && d > 0.1) { wx += dx / d * (58 - d) / 58 * 0.7; wy += dy / d * (58 - d) / 58 * 0.7; }
  }

  let desX = tvx * desMag + wx, desY = tvy * desMag + wy;
  const dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }
  const desiredAngle = Math.atan2(desY, desX);

  let steerAngle = desiredAngle, bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.41];
  const faceAngle = memory.reverse ? kw((self.angle || 0) + Math.PI) : (self.angle || 0);
  for (let k = 0; k < 32; k++) {
    const a = k * Math.PI * 2 / 32;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.0 + Math.cos(kw(a - faceAngle)) * 0.9;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 130;
    if (!kCircleFree(arena, self.x + ca * 44, self.y + sa * 44, clearR)) s -= 30;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 105 * t, py = self.y + sa * 105 * t;
      const zd = kh(px - z.x, py - z.y);
      const lim = Math.max(10, zR - shrinkRate * t - selfR - 10);
      if (zd > lim) s -= (zd - lim) * (zoneUrgent ? 2.2 : 0.9) + 6;
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 16) s -= (selfR + 16 - edgeD) * 1.2;

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.025 || t > sg.t1 + 0.025) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 48) {
          const w = ti <= 1 ? 110 : 62;
          s -= ((48 - bd) / 48) * w;
        }
      }
      if (!isBoss && locked) {
        const bd = kh(px - locked.x, py - locked.y);
        const minD = selfR + (locked.r || 24) + 22;
        if (bd < minD) s -= (minD - bd) * 2.5;
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 9 && desMag > 0.3) {
      let bestEsc = Math.atan2(z.y - self.y, z.x - self.x), bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 20; else es -= 50;
        if (kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) es += 20;
        es += (ca * (z.x - self.x) + sa * (z.y - self.y)) / (zDist || 1) * 8;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 30;
      memory.escapeAngle = bestEsc;
      memory.path = null; memory.reverse = false;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.13) * 0.22;
  }
  memory.smoothSteer += kc(kw(steerAngle - memory.smoothSteer), -0.2, 0.2);
  steerAngle = memory.smoothSteer;

  const shotGood = memory.shot && memory.shot.bestQ > 90;
  let brickAim = null;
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
    if (!brickAim && locked && locked.d < 240) brickAim = checkB(locked.aim);
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let fire = false;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, baseDmg, selfR + 2, null);
  if ((self.cooldown || 0) <= 0.036) {
    const bounceOk = trNow.minB === 0 || trNow.firstWall > 32;
    if (trNow.minD <= trNow.minR + 1.5 && trNow.minTime < bulletLife - 0.08 && bounceOk) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.06) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 80)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let diff = kw(steerAngle - curAngle);
  if (!memory.reverse && tick >= memory.escapeUntil) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 28, self.y - Math.sin(curAngle) * 28, clearR);
    if (Math.abs(diff) > 2.4 && tick >= memory.revLockUntil && backFree) {
      memory.reverse = true; memory.revLockUntil = tick + 34;
    }
  } else if (memory.reverse) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 28, self.y - Math.sin(curAngle) * 28, clearR);
    if (((Math.abs(diff) < 1.45 || !backFree) && tick >= memory.revLockUntil - 22) || tick >= memory.revLockUntil + 35) {
      memory.reverse = false; memory.revLockUntil = tick + 26;
    }
  }
  const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
  const dc = kw(targetCh - curAngle);
  const turn = kc(dc * 3.4, -1, 1);
  let move = (memory.reverse ? -1 : 1) * kc(Math.cos(dc) * 1.2, 0.3, 1);
  if (Math.abs(dc) > 1.15) move *= 0.55;
  move *= desMag < 0.5 ? 0.8 : 1;
  if (tick < memory.escapeUntil) move = 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };

  let say = '';
  if (tick === 2) say = isBoss ? '挡我者死，圈心清算' : '联军集火，边打边躲';
  const kills = self.kills || 0;
  if (kills > (memory.prevKills || 0)) {
    const lines = isBoss ? ['一炮一个，继续', '护盾挡弹，我收人头', '还有谁，报数'] : ['伤害到账，继续拉扯', '这炮中了，别停', '集火别散，我活着'];
    say = lines[(kills - 1) % lines.length];
  }
  memory.prevKills = kills;
  if (say) out.say = say;
  return out;
}
