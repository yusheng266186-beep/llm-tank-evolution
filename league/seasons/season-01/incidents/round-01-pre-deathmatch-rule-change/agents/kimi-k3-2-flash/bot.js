function tkClamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function tkWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function tkHypot(x, y) {
  return Math.sqrt(x * x + y * y);
}

function tkTankFree(arena, x, y, rad) {
  if (x < rad || y < rad || x > arena.width - rad || y > arena.height - rad) return false;
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const c0 = Math.max(0, Math.floor((x - rad) / ts));
  const c1 = Math.min(cols - 1, Math.floor((x + rad) / ts));
  const r0 = Math.max(0, Math.floor((y - rad) / ts));
  const r1 = Math.min(rows - 1, Math.floor((y + rad) / ts));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(x, left, left + ts), qy = tkClamp(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < rad * rad) return false;
    }
  }
  return true;
}

function tkTankLine(arena, x0, y0, x1, y1) {
  const d = tkHypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!tkTankFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 17.2)) return false;
  }
  return true;
}

function tkRayClear(arena, x0, y0, x1, y1) {
  const d = tkHypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 5));
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k;
    if (px < 2 || py < 2 || px > arena.width - 2 || py > arena.height - 2) return false;
    const t = grid[Math.floor(py / ts)][Math.floor(px / ts)];
    if (t === 1 || t === 2) return false;
  }
  return true;
}

function tkPredict(arena, f, t) {
  const px = f.x + f.vx * t, py = f.y + f.vy * t;
  if (tkTankFree(arena, px, py, 16)) return { x: px, y: py };
  if (tkTankFree(arena, px, f.y, 16)) return { x: px, y: f.y };
  if (tkTankFree(arena, f.x, py, 16)) return { x: f.x, y: py };
  return { x: f.x, y: f.y };
}

function tkNearestFree(arena, x, y) {
  x = tkClamp(x, 20, arena.width - 20);
  y = tkClamp(y, 20, arena.height - 20);
  if (tkTankFree(arena, x, y, 17.3)) return { x: x, y: y };
  for (let rad = 20; rad <= 130; rad += 18) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI * 2 / 16;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (tkTankFree(arena, px, py, 17.3)) return { x: px, y: py };
    }
  }
  return { x: x, y: y };
}

function tkProjectZone(state, x, y, margin) {
  const z = state.zone;
  if (!z || !(z.radius > 0)) return { x: x, y: y };
  const lim = Math.max(14, z.radius - Math.min(margin, z.radius * 0.45));
  const dx = x - z.x, dy = y - z.y, d = tkHypot(dx, dy);
  if (d > lim) return { x: z.x + dx / d * lim, y: z.y + dy / d * lim };
  return { x: x, y: y };
}

function tkNearestCell(arena, x, y, allowBrick) {
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const bc = tkClamp(Math.floor(x / ts), 0, cols - 1), br = tkClamp(Math.floor(y / ts), 0, rows - 1);
  let best = null, bestScore = Infinity;
  for (let rad = 0; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const t = grid[r][c];
        if (t === 1 || (!allowBrick && t === 2)) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        const score = (cx - x) * (cx - x) + (cy - y) * (cy - y) + (t === 2 ? 50000 : 0);
        if (score < bestScore) { bestScore = score; best = { c: c, r: r }; }
      }
    }
    if (best && rad >= 1) break;
  }
  return best || { c: bc, r: br };
}

function tkFindPath(state, sx, sy, gx, gy, allowBrick) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = tkNearestCell(arena, sx, sy, true), gt = tkNearestCell(arena, gx, gy, allowBrick);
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
    const top = heap[0], lastN = heap.pop(), lastP = prio.pop();
    if (heap.length > 0) {
      heap[0] = lastN; prio[0] = lastP;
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
  push(start, Math.abs(st.c - gt.c) + Math.abs(st.r - gt.r));
  const zone = state.zone;
  const dcArr = [1, -1, 0, 0], drArr = [0, 0, 1, -1];
  let found = false;
  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cc = cur % cols, cr = (cur / cols) | 0;
    for (let k = 0; k < 4; k++) {
      const nc = cc + dcArr[k], nr = cr + drArr[k];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const t = grid[nr][nc];
      if (t === 1 || (!allowBrick && t === 2)) continue;
      let cost = t === 2 ? 8 : (t === 3 ? 2.3 : (t === 4 ? 0.85 : 1));
      if (zone && zone.radius) {
        const wx = nc * ts + 20 - zone.x, wy = nr * ts + 20 - zone.y;
        if (wx * wx + wy * wy > (zone.radius - 14) * (zone.radius - 14)) cost += 40;
      }
      const ng = g[cur] + cost;
      if (ng < g[ni]) {
        g[ni] = ng; parent[ni] = cur;
        push(ni, ng + Math.abs(nc - gt.c) + Math.abs(nr - gt.r));
      }
    }
  }
  if (!found) return null;
  const cells = [];
  let cur = goal;
  while (cur !== -1) {
    cells.push(cur);
    if (cur === start) break;
    cur = parent[cur];
  }
  cells.reverse();
  const pts = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i] % cols, r = (cells[i] / cols) | 0;
    pts.push({ x: c * ts + 20, y: r * ts + 20 });
  }
  if (pts.length === 0) pts.push({ x: gx, y: gy });
  else {
    const last = pts[pts.length - 1];
    if (tkHypot(last.x - gx, last.y - gy) > 12 && tkTankLine(arena, last.x, last.y, gx, gy)) {
      pts.push({ x: gx, y: gy });
    }
  }
  return pts;
}

function tkTraceShot(state, x0, y0, angle, foes, bSpeed, maxBounces, minBounces) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  const DTB = 0.04, NP = 76;
  let px = x0, py = y0;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let bounces = 0, traveled = 0;
  const maxDist = bSpeed * 3.0;
  let bestD = 99999, bestB = 0, bestT = 0, bestFoe = null;
  while (traveled < maxDist) {
    const prevX = px, prevY = py;
    px += dx * 4; py += dy * 4; traveled += 4;
    let bounced = false;
    if (px < 3) { px = 3; dx = Math.abs(dx); bounced = true; }
    else if (px > arena.width - 3) { px = arena.width - 3; dx = -Math.abs(dx); bounced = true; }
    if (py < 3) { py = 3; dy = Math.abs(dy); bounced = true; }
    else if (py > arena.height - 3) { py = arena.height - 3; dy = -Math.abs(dy); bounced = true; }

    if (!bounced) {
      const c = Math.floor(px / ts), r = Math.floor(py / ts);
      if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) break;
      const t = grid[r][c];
      if (t === 2) break;
      if (t === 1) {
        const left = c * ts, right = left + ts, top = r * ts, bottom = top + ts;
        if (prevX <= left && px >= left) { dx = -Math.abs(dx); px = left - 0.6; }
        else if (prevX >= right && px <= right) { dx = Math.abs(dx); px = right + 0.6; }
        else if (prevY <= top && py >= top) { dy = -Math.abs(dy); py = top - 0.6; }
        else if (prevY >= bottom && py <= bottom) { dy = Math.abs(dy); py = bottom + 0.6; }
        else {
          const dl = Math.abs(px - left), dr = Math.abs(px - right), dt = Math.abs(py - top), db = Math.abs(py - bottom);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl || m === dr) dx = -dx; else dy = -dy;
          px = prevX; py = prevY;
        }
        bounced = true;
      }
    }
    if (bounced) {
      bounces++;
      if (bounces > maxBounces) break;
      continue;
    }
    if (traveled < 20 || bounces < minBounces) continue;
    const t = traveled / bSpeed;
    const idx = tkClamp(Math.floor(t / DTB + 0.5), 0, NP - 1);
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const p = f.pred[idx];
      const ddx = px - p.x, ddy = py - p.y;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < bestD * bestD) {
        bestD = Math.sqrt(d2);
        bestB = bounces;
        bestT = t;
        bestFoe = f;
      }
    }
  }
  return { miss: bestD, bounces: bestB, time: bestT, foe: bestFoe };
}

function think(state, memory) {
  const rules = state.rules || {};
  const constants = state.constants || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0;
  const dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const turretRate = constants.turretTurnRate || 6.5;
  const ts = arena.tileSize || 40;

  if (!memory.inited || memory.rulesVersion !== state.rulesVersion) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.path = null;
    memory.pathIdx = 0;
    memory.pathTick = -999;
    memory.goalX = null;
    memory.goalY = null;
    memory.goalUntil = -1;
    memory.goalType = 'tac';
    memory.lastPathGX = undefined;
    memory.rico = null;
    memory.lastRicoSearch = -99;
    memory.targetId = null;
    memory.enemyTrack = {};
    memory.strafeDir = 1;
    memory.strafeUntil = 40;
    memory.revMode = false;
    memory.stuckCount = 0;
    memory.unstickUntil = -1;
    memory.unstickTurn = 1;
    memory.lastMove = 0;
    memory.prevKills = self.kills || 0;
    memory.pickupKey = null;
    memory.pickupUntil = -1;
    memory.vLines = [];
    memory.hLines = [];
    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    let steelCount = 0;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] !== 1) continue;
        steelCount++;
        if (c === 0 || arena.grid[r][c - 1] !== 1) vSet[c * ts] = true;
        if (c === arena.cols - 1 || arena.grid[r][c + 1] !== 1) vSet[(c + 1) * ts] = true;
        if (r === 0 || arena.grid[r - 1][c] !== 1) hSet[r * ts] = true;
        if (r === arena.rows - 1 || arena.grid[r + 1][c] !== 1) hSet[(r + 1) * ts] = true;
      }
    }
    for (const k in vSet) memory.vLines.push(Number(k));
    for (const k in hSet) memory.hLines.push(Number(k));
    memory.vLines.sort((a, b) => a - b);
    memory.hLines.sort((a, b) => a - b);
    memory.openMap = steelCount / (arena.cols * arena.rows) < 0.12;
  }

  // Enemy velocity history + precomputed future positions (3.04s horizon).
  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let vx = e.vx || 0, vy = e.vy || 0;
    let tr = memory.enemyTrack[e.id];
    if (!tr) {
      tr = { hist: [], vx: vx, vy: vy, jinkUntil: 0 };
      memory.enemyTrack[e.id] = tr;
    }
    tr.hist.push({ t: tick, x: e.x, y: e.y });
    if (tr.hist.length > 14) tr.hist.shift();
    const old = tr.hist[0];
    let jink = false;
    if (tick - old.t >= 5) {
      const span = (tick - old.t) * dt;
      const hx = (e.x - old.x) / span, hy = (e.y - old.y) / span;
      if (vx * hx + vy * hy >= -100) {
        vx = vx * 0.62 + hx * 0.38;
        vy = vy * 0.62 + hy * 0.38;
      } else {
        vx *= 0.85; vy *= 0.85;
        jink = true;
      }
      const dot = vx * hx + vy * hy;
      const nv = tkHypot(vx, vy) * tkHypot(hx, hy);
      if (nv > 900 && dot / nv < 0.45) jink = true;
    }
    if (jink) tr.jinkUntil = tick + 24;
    const sp = tkHypot(vx, vy);
    if (sp > 155) { vx = vx / sp * 155; vy = vy / sp * 155; }
    tr.vx = vx; tr.vy = vy;
    const f = {
      id: e.id, x: e.x, y: e.y, vx: vx, vy: vy,
      hp: e.hp === undefined ? 100 : e.hp,
      shield: e.shield || 0, cd: e.cooldown || 0, turret: e.turretAngle || 0,
      jink: tick < tr.jinkUntil, raw: e, pred: []
    };
    for (let k = 0; k < 76; k++) {
      f.pred.push(tkPredict(arena, f, k * 0.04));
    }
    foes.push(f);
  }

  const z = state.zone || { x: 560, y: 360, radius: 665.7 };
  const zDist = tkHypot(self.x - z.x, self.y - z.y);
  const zoneCritical = zDist > z.radius - 18;
  const sweetBase = memory.openMap ? 400 : 305;

  // Nearest threats and threat order.
  let nearestFoe = null, nearestD = Infinity;
  for (let i = 0; i < foes.length; i++) {
    const d = tkHypot(foes[i].x - self.x, foes[i].y - self.y);
    if (d < nearestD) { nearestD = d; nearestFoe = foes[i]; }
  }

  // Target selection with correct stickiness on the actually selected target.
  const targetList = [];
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    const dx = f.x - self.x, dy = f.y - self.y, d = tkHypot(dx, dy);
    const leadScale = f.jink ? 0.68 : 0.98;
    let t = d / bSpeed;
    let p = f.pred[0];
    for (let k = 0; k < 3; k++) {
      const idx = tkClamp(Math.floor(t / 0.04 + 0.5), 0, 75);
      p = f.pred[idx];
      t = tkHypot(p.x - self.x, p.y - self.y) / bSpeed;
    }
    const lx = f.pred[tkClamp(Math.floor(t * leadScale / 0.04 + 0.5), 0, 75)].x;
    const ly = f.pred[tkClamp(Math.floor(t * leadScale / 0.04 + 0.5), 0, 75)].y;
    const aim = Math.atan2(ly - self.y, lx - self.x);
    const clear = tkRayClear(arena, self.x, self.y, lx, ly);
    const aimDiff = Math.abs(tkWrap(Math.atan2(self.y - f.y, self.x - f.x) - f.turret));
    const aimsAtMe = aimDiff < 0.18 && d < 620;
    let score = (f.shield > 0 ? -65 : 0) + (100 - Math.min(100, f.hp)) * 2.7 +
      Math.max(0, 560 - d) * 0.55 + (clear ? 135 : -95) + (aimsAtMe ? 80 : 0);
    if (memory.targetId !== null && memory.targetId === f.id) score += 115;
    targetList.push({ f: f, d: d, aim: aim, clear: clear, score: score, leadScale: leadScale });
  }
  targetList.sort((a, b) => b.score - a.score);

  let chosen = null;
  for (let i = 0; i < targetList.length; i++) {
    if (targetList[i].clear) { chosen = targetList[i]; break; }
  }
  if (!chosen && targetList.length) chosen = targetList[0];
  if (chosen) memory.targetId = chosen.f.id;

  // Aiming & fire control by trajectory spacetime miss distance.
  const turret = self.turretAngle || 0;
  const cd = self.cooldown || 0;
  let aimAngle = chosen ? chosen.aim : (self.turretAngle || self.angle || 0);
  let shotMode = 'none';

  if (chosen && chosen.clear) {
    shotMode = 'direct';
    let bestAim = chosen.aim, bestCost = Infinity;
    const offsets = cd < 0.28 ? [0, -0.024, 0.024, -0.048, 0.048] : [0];
    for (let i = 0; i < offsets.length; i++) {
      const a = chosen.aim + offsets[i];
      const tr = tkTraceShot(state, self.x, self.y, a, [chosen.f], bSpeed, maxBounces, 0);
      const cost = tr.miss + (tr.bounces > 0 ? 22 : 0);
      if (cost < bestCost) { bestCost = cost; bestAim = a; }
    }
    aimAngle = bestAim;
  }

  // Ricochet only when no direct LOS shot, using exposed steel faces.
  if (shotMode !== 'direct' && maxBounces >= 1 && chosen) {
    let valid = false;
    if (memory.rico && tick < memory.rico.until) {
      const tr = tkTraceShot(state, self.x, self.y, memory.rico.angle, [chosen.f], bSpeed, maxBounces, 1);
      if (tr.miss < 12.5) {
        aimAngle = memory.rico.angle;
        shotMode = 'rico';
        valid = true;
      } else {
        memory.rico = null;
      }
    }
    if (!valid && tick - memory.lastRicoSearch >= 16 && cd < 0.42) {
      memory.lastRicoSearch = tick;
      let best = null, traces = 0;
      const limT = Math.min(2, targetList.length);
      for (let ti = 0; ti < limT && traces < 60; ti++) {
        const tg = targetList[ti];
        const leadP = tg.f.pred[tkClamp(Math.floor(tg.d / bSpeed / 0.04 + 0.5), 0, 75)];
        const minX = Math.min(self.x, leadP.x) - 90, maxX = Math.max(self.x, leadP.x) + 90;
        const minY = Math.min(self.y, leadP.y) - 90, maxY = Math.max(self.y, leadP.y) + 90;
        for (let axis = 0; axis < 2 && traces < 60; axis++) {
          const lines = axis === 0 ? memory.vLines : memory.hLines;
          const lo = axis === 0 ? minX : minY, hi = axis === 0 ? maxX : maxY;
          for (let li = 0; li < lines.length && traces < 60; li++) {
            const L = lines[li];
            if (L < lo || L > hi) continue;
            const rx = axis === 0 ? 2 * L - leadP.x : leadP.x;
            const ry = axis === 1 ? 2 * L - leadP.y : leadP.y;
            const a = Math.atan2(ry - self.y, rx - self.x);
            traces++;
            const tr = tkTraceShot(state, self.x, self.y, a, [tg.f], bSpeed, maxBounces, 1);
            if (tr.miss < 12) {
              const q = tr.miss * 10 + tr.time * 55 - tg.score * 0.05;
              if (!best || q < best.q) best = { angle: a, q: q };
            }
          }
        }
      }
      if (best) {
        memory.rico = { angle: best.angle, until: tick + 10 };
        aimAngle = best.angle;
        shotMode = 'rico';
      }
    }
  }

  // Pickup target with persistent commitment.
  if (tick % 10 === 0 || memory.goalX === null) {
    const pickups = state.pickups || [];
    let bestP = null, bestPV = 260;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pz = tkHypot(p.x - z.x, p.y - z.y);
      if (pz > z.radius - 14) continue;
      const pd = tkHypot(p.x - self.x, p.y - self.y);
      if (pd > 680) continue;
      let val = 0;
      if (p.type === 'shield') val = self.shield > 0 ? 25 : 560;
      else if (p.type === 'rapid') val = self.rapid ? 160 : 445;
      else if (p.type === 'heal') val = self.hp < 97 ? 250 + (100 - self.hp) * 8 : 0;
      val -= pd * 0.62;
      let nearFoes = 0;
      for (let j = 0; j < foes.length; j++) {
        if (tkHypot(foes[j].x - p.x, foes[j].y - p.y) < 125) nearFoes++;
      }
      val -= nearFoes * 105;
      if (val > bestPV) { bestPV = val; bestP = p; }
    }
    if (bestP) {
      memory.pickupKey = { x: bestP.x, y: bestP.y, type: bestP.type };
      memory.pickupUntil = tick + 130;
    } else if (memory.pickupUntil > tick && memory.pickupKey) {
      // Verify persistent pickup still exists.
      let exists = false;
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (tkHypot(p.x - memory.pickupKey.x, p.y - memory.pickupKey.y) < 8) { exists = true; break; }
      }
      if (!exists) { memory.pickupKey = null; memory.pickupUntil = -1; }
    }
  }

  // Tactical candidate position planner (cover, exposure, sweet range, zone).
  if ((tick % 10 === 0 || memory.goalX === null || zoneCritical) && (tick >= memory.goalUntil || zoneCritical || memory.goalX === null || memory.goalType !== 'pickup' || !memory.pickupKey)) {
    if (memory.pickupKey && memory.pickupUntil > tick && !zoneCritical) {
      const pk = tkNearestFree(arena, memory.pickupKey.x, memory.pickupKey.y);
      memory.goalX = pk.x; memory.goalY = pk.y;
      memory.goalType = 'pickup';
      memory.goalUntil = tick + 12;
    } else {
      const cands = [];
      cands.push({ x: self.x, y: self.y });
      const radii = [70, 130, 200, 280];
      for (let ri = 0; ri < radii.length; ri++) {
        for (let ai = 0; ai < 12; ai++) {
          const a = ai * Math.PI / 6 + ri * 0.13;
          const px = self.x + Math.cos(a) * radii[ri], py = self.y + Math.sin(a) * radii[ri];
          const pj = tkProjectZone(state, px, py, 26);
          if (tkTankFree(arena, pj.x, pj.y, 17.3)) cands.push(pj);
        }
      }
      if (nearestFoe) {
        const sweet = self.hp < 45 ? sweetBase + 45 : sweetBase;
        const baseA = Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x);
        const offs = [-1.4, -1.0, -0.6, -0.25, 0.25, 0.6, 1.0, 1.4];
        for (let i = 0; i < offs.length; i++) {
          const gx = nearestFoe.x + Math.cos(baseA + offs[i]) * sweet;
          const gy = nearestFoe.y + Math.sin(baseA + offs[i]) * sweet;
          const pj = tkProjectZone(state, gx, gy, 28);
          const fp = tkNearestFree(arena, pj.x, pj.y);
          const fpj = tkProjectZone(state, fp.x, fp.y, 24);
          if (tkTankFree(arena, fpj.x, fpj.y, 17.3)) cands.push(fpj);
        }
      }

      const bullets = state.bullets || [];
      let bestScore = Infinity, bestC = null;
      for (let ci = 0; ci < cands.length; ci++) {
        const c = cands[ci];
        const px = c.x, py = c.y;
        const travel = tkHypot(px - self.x, py - self.y);
        let score = travel * (self.hp < 40 ? 0.85 : 1.05);
        const dz = tkHypot(px - z.x, py - z.y);
        if (dz > z.radius - 20) score += 3000 + (dz - (z.radius - 20)) * 60;
        else score += Math.max(0, 48 - (z.radius - dz)) * 7;
        if (zoneCritical) score += dz * 8;

        let coverCount = 0, exposed = 0, dMin = Infinity, targetLOS = false;
        for (let fi = 0; fi < foes.length; fi++) {
          const f = foes[fi];
          const dE = tkHypot(f.x - px, f.y - py);
          if (dE < dMin) dMin = dE;
          if (dE > 820) continue;
          const los = tkRayClear(arena, px, py, f.x, f.y);
          if (los) {
            exposed++;
            score += self.hp < 50 ? 500 : 350;
            score += Math.max(0, 360 - dE) * 1.25;
            const ad = Math.abs(tkWrap(Math.atan2(py - f.y, px - f.x) - f.turret));
            if (ad < 0.22 && f.cd < 0.4) score += 210;
          } else {
            coverCount++;
          }
        }
        score -= Math.min(coverCount, 4) * 95;
        if (exposed >= 3) score += (exposed - 2) * 240;
        if (dMin < 140) score += (140 - dMin) * 4.5;
        if (dMin < 85) score += 700;
        const tc = Math.floor(px / ts), tr = Math.floor(py / ts);
        if (tc >= 0 && tr >= 0 && tc < arena.cols && tr < arena.rows && arena.grid[tr][tc] === 3) score += 50;

        for (let bi = 0; bi < bullets.length; bi++) {
          const b = bullets[bi];
          if (b.owner === self.id) continue;
          for (let k = 1; k <= 2; k++) {
            const t = k * 0.18;
            const bx = b.x + (b.vx || 0) * t, by = b.y + (b.vy || 0) * t;
            const db = tkHypot(bx - px, by - py);
            if (db < 38) score += (38 - db) * 11;
          }
        }

        if (chosen) {
          const fp = chosen.f.pred[6];
          targetLOS = tkRayClear(arena, px, py, fp.x, fp.y);
          const dT = tkHypot(fp.x - px, fp.y - py);
          const sweet = self.hp < 45 ? sweetBase + 40 : sweetBase;
          score += Math.abs(dT - sweet) * 0.32;
          score -= targetLOS ? (self.hp < 45 ? 90 : 195) : 0;
        }
        if (memory.goalX !== null && tkHypot(px - memory.goalX, py - memory.goalY) < 45) score -= 135;
        if (score < bestScore) { bestScore = score; bestC = c; }
      }
      if (bestC) {
        memory.goalX = bestC.x; memory.goalY = bestC.y;
        memory.goalType = 'tac';
        memory.goalUntil = tick + 12;
      } else {
        const cz = tkProjectZone(state, z.x, z.y, 40);
        memory.goalX = cz.x; memory.goalY = cz.y;
        memory.goalUntil = tick + 10;
      }
    }
  }

  // Path maintenance.
  const goalMoved = memory.lastPathGX === undefined ? true : tkHypot(memory.goalX - memory.lastPathGX, memory.goalY - memory.lastPathGY) > 58;
  if (!memory.path || tick - memory.pathTick > 20 || goalMoved) {
    let p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, false);
    if (!p || p.length === 0) p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, true);
    memory.path = p || [{ x: memory.goalX, y: memory.goalY }];
    memory.pathIdx = 0;
    memory.pathTick = tick;
    memory.lastPathGX = memory.goalX;
    memory.lastPathGY = memory.goalY;
  }
  const path = memory.path;
  while (memory.pathIdx < path.length - 1 && tkHypot(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 24) {
    memory.pathIdx++;
  }
  if (memory.pathIdx + 1 < path.length && tkTankLine(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y)) {
    memory.pathIdx++;
  }
  const wp = path[Math.min(memory.pathIdx, path.length - 1)] || { x: memory.goalX, y: memory.goalY };

  // Local steering direction.
  let dirX = wp.x - self.x, dirY = wp.y - self.y;
  const dl = tkHypot(dirX, dirY) || 1;
  dirX /= dl; dirY /= dl;
  const goalD = tkHypot(memory.goalX - self.x, memory.goalY - self.y);
  if (goalD < 165 && tkTankLine(arena, self.x, self.y, memory.goalX, memory.goalY)) {
    if (goalD > 8) { dirX = (memory.goalX - self.x) / goalD; dirY = (memory.goalY - self.y) / goalD; }
  }

  // Strafe/jink when holding near a tactical goal, so velocity vector is not a linear orbit.
  if (tick >= memory.strafeUntil) {
    memory.strafeDir *= -1;
    memory.strafeUntil = tick + 45 + ((tick * 37) % 50);
  }
  let microX = 0, microY = 0;
  if (nearestFoe && goalD < 42 && memory.goalType !== 'pickup') {
    const aToF = Math.atan2(nearestFoe.y - self.y, nearestFoe.x - self.x);
    let px = -Math.sin(aToF) * memory.strafeDir, py = Math.cos(aToF) * memory.strafeDir;
    const aheadX = self.x + px * 45, aheadY = self.y + py * 45;
    if (!tkTankFree(arena, aheadX, aheadY, 18)) {
      memory.strafeDir *= -1;
      px = -px; py = -py;
    }
    let radial = 0;
    if (nearestD < sweetBase - 45) radial = -0.55;
    else if (nearestD > sweetBase + 60) radial = 0.45;
    microX = px * 0.95 + Math.cos(aToF) * radial;
    microY = py * 0.95 + Math.sin(aToF) * radial;
    const ml = tkHypot(microX, microY) || 1;
    dirX = microX / ml; dirY = microY / ml;
  }

  // Wall and boundary repulsion.
  let wx = 0, wy = 0;
  const sc0 = Math.max(0, Math.floor(self.x / ts) - 2), sc1 = Math.min(arena.cols - 1, Math.floor(self.x / ts) + 2);
  const sr0 = Math.max(0, Math.floor(self.y / ts) - 2), sr1 = Math.min(arena.rows - 1, Math.floor(self.y / ts) + 2);
  for (let r = sr0; r <= sr1; r++) {
    for (let c = sc0; c <= sc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(self.x, left, left + ts), qy = tkClamp(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy;
      let d = tkHypot(dx, dy);
      if (d < 42) {
        if (d < 0.01) { dx = self.x - (left + 20); dy = self.y - (top + 20); d = tkHypot(dx, dy) || 1; }
        const s = Math.pow((42 - d) / 42, 1.35) * 3.0;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  if (self.x < 50) wx += (50 - self.x) / 14;
  if (self.x > arena.width - 50) wx -= (self.x - (arena.width - 50)) / 14;
  if (self.y < 50) wy += (50 - self.y) / 14;
  if (self.y > arena.height - 50) wy -= (self.y - (arena.height - 50)) / 14;

  // Bullet dodge relative to our future position + pre-dodge against aimed turrets.
  let dodgeX = 0, dodgeY = 0;
  const bullets = state.bullets || [];
  const svx = (self.vx !== undefined ? self.vx : Math.cos(self.angle || 0) * (self.speed || 0));
  const svy = (self.vy !== undefined ? self.vy : Math.sin(self.angle || 0) * (self.speed || 0));
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp2 = bvx * bvx + bvy * bvy;
    if (sp2 < 100) continue;
    const bs = Math.sqrt(sp2);
    const rx = b.x - self.x, ry = b.y - self.y;
    const tca = tkClamp(-(rx * bvx + ry * bvy) / sp2, 0, 0.62);
    const bfx = b.x + bvx * tca, bfy = b.y + bvy * tca;
    const sfx = self.x + svx * tca * 0.75, sfy = self.y + svy * tca * 0.75;
    const mx = sfx - bfx, my = sfy - bfy;
    const missD = tkHypot(mx, my);
    if (missD < 48) {
      let ppx = -bvy / bs, ppy = bvx / bs;
      let side = ppx * mx + ppy * my >= 0 ? 1 : -1;
      if (missD < 6) {
        side = (ppx * svx + ppy * svy) >= 0 ? 1 : -1;
        if (Math.abs(ppx * svx + ppy * svy) < 4) {
          const okA = tkTankFree(arena, self.x + ppx * 40, self.y + ppy * 40, 18);
          side = okA ? 1 : -1;
        }
      }
      const w = (48 - missD) / 48 * (1 - tca / 0.75);
      dodgeX += ppx * side * w * 5.2;
      dodgeY += ppy * side * w * 5.2;
    }
  }

  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    const d = tkHypot(f.x - self.x, f.y - self.y);
    if (d > 560 || f.cd > 0.32) continue;
    const toSelf = Math.atan2(self.y - f.y, self.x - f.x);
    const ad = Math.abs(tkWrap(toSelf - f.turret));
    if (ad < 0.15 && tkRayClear(arena, f.x, f.y, self.x, self.y)) {
      let ppx = -Math.sin(toSelf), ppy = Math.cos(toSelf);
      if (ppx * svx + ppy * svy < 0) { ppx = -ppx; ppy = -ppy; }
      const w = (0.32 - Math.min(0.32, f.cd)) * 5.5 * (0.15 - ad + 0.05) / 0.2;
      dodgeX += ppx * w; dodgeY += ppy * w;
    }
  }

  let sepX = 0, sepY = 0;
  for (let i = 0; i < foes.length; i++) {
    const dx = self.x - foes[i].x, dy = self.y - foes[i].y, d = tkHypot(dx, dy);
    if (d < 90 && d > 0.1) {
      const w = (90 - d) / 90 * 1.6;
      sepX += dx / d * w; sepY += dy / d * w;
    }
  }

  let zoneX = 0, zoneY = 0;
  if (zDist > z.radius - 42 && zDist > 1) {
    const w = tkClamp((zDist - (z.radius - 42)) / 22, 0, 4) * 2.4;
    zoneX = -(self.x - z.x) / zDist * w;
    zoneY = -(self.y - z.y) / zDist * w;
  }

  let dvx = dirX * 1.85 + wx + dodgeX + sepX + zoneX;
  let dvy = dirY * 1.85 + wy + dodgeY + sepY + zoneY;
  if (zoneCritical && zDist > 1) {
    dvx = -(self.x - z.x) / zDist * 4.5 + wx * 0.5 + dodgeX * 0.35;
    dvy = -(self.y - z.y) / zDist * 4.5 + wy * 0.6 + dodgeY * 0.35;
  }
  if (tkHypot(dvx, dvy) < 1e-4) { dvx = Math.cos(self.angle || 0); dvy = Math.sin(self.angle || 0); }
  let desiredAngle = Math.atan2(dvy, dvx);

  // Collision-checked heading with forward/reverse hysteresis.
  const headingFree = (a) => tkTankFree(arena, self.x + Math.cos(a) * 20, self.y + Math.sin(a) * 20, 17.2) &&
                              tkTankFree(arena, self.x + Math.cos(a) * 34, self.y + Math.sin(a) * 34, 17.2);
  let steerAngle = desiredAngle;
  if (!headingFree(steerAngle)) {
    const offList = [0.32, -0.32, 0.64, -0.64, 0.96, -0.96, 1.32, -1.32, 1.7, -1.7, 2.15, -2.15, 2.7, -2.7];
    let found = false;
    for (let i = 0; i < offList.length && !found; i++) {
      const a = desiredAngle + offList[i];
      if (headingFree(a)) { steerAngle = a; found = true; }
    }
  }

  const diffF = Math.abs(tkWrap(steerAngle - (self.angle || 0)));
  if (memory.revMode && diffF < 1.25) memory.revMode = false;
  else if (!memory.revMode && diffF > 2.05) memory.revMode = true;

  // Stuck recovery.
  if (tick % 12 === 0) {
    if (memory.lastCheckX !== undefined && tkHypot(self.x - memory.lastCheckX, self.y - memory.lastCheckY) < 8.5 && Math.abs(memory.lastMove || 0) > 0.35) {
      memory.stuckCount++;
    } else memory.stuckCount = 0;
    memory.lastCheckX = self.x; memory.lastCheckY = self.y;
    if (memory.stuckCount >= 2) {
      memory.stuckCount = 0;
      memory.unstickUntil = tick + 30;
      memory.unstickTurn = (tick % 24 === 0) ? 1 : -1;
      memory.path = null;
    }
  }

  // Brick breaking only if brick blocks our path and no close direct tank threat.
  let brickTarget = null;
  if (shotMode === 'none') {
    let dangerClose = false;
    for (let i = 0; i < foes.length; i++) {
      const d = tkHypot(foes[i].x - self.x, foes[i].y - self.y);
      if (d < 330 && tkRayClear(arena, self.x, self.y, foes[i].x, foes[i].y)) { dangerClose = true; break; }
    }
    if (!dangerClose || zoneCritical) {
      const dx = Math.cos(steerAngle), dy = Math.sin(steerAngle);
      for (let dd = 22; dd <= 78; dd += 6) {
        const px = self.x + dx * dd, py = self.y + dy * dd;
        const c = Math.floor(px / ts), r = Math.floor(py / ts);
        if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) break;
        const t = arena.grid[r][c];
        if (t === 1) break;
        if (t === 2) { brickTarget = { x: c * ts + 20, y: r * ts + 20, d: dd }; break; }
      }
    }
  }

  const fireOut = { fire: false };
  if (brickTarget && shotMode === 'none') {
    aimAngle = Math.atan2(brickTarget.y - self.y, brickTarget.x - self.x);
    if (cd <= 0.03 && Math.abs(tkWrap(aimAngle - turret)) < 0.085) fireOut.fire = true;
  } else if (shotMode === 'direct') {
    if (cd <= 0.04) {
      const thresh = chosen && chosen.f.jink ? 13.2 : (chosen && chosen.d < 150 ? 16.2 : 14.8);
      const trNow = tkTraceShot(state, self.x, self.y, turret, foes, bSpeed, maxBounces, 0);
      const nextT = turret + tkClamp(tkWrap(aimAngle - turret), -turretRate * dt, turretRate * dt);
      const trNext = tkTraceShot(state, self.x, self.y, nextT, foes, bSpeed, maxBounces, 0);
      if (trNow.miss <= thresh || (Math.abs(tkWrap(aimAngle - turret)) < 0.06 && trNext.miss <= thresh)) {
        fireOut.fire = true;
      }
    }
  } else if (shotMode === 'rico') {
    if (cd <= 0.04 && Math.abs(tkWrap(aimAngle - turret)) < 0.03) {
      const tr = tkTraceShot(state, self.x, self.y, turret, foes, bSpeed, maxBounces, 1);
      if (tr.miss < 13) fireOut.fire = true;
    }
  }

  const chassisTarget = memory.revMode ? tkWrap(steerAngle + Math.PI) : steerAngle;
  const diffC = tkWrap(chassisTarget - (self.angle || 0));
  let turn = tkClamp(diffC * 2.6, -1, 1);
  let move = (memory.revMode ? -1 : 1) * tkClamp(1 - Math.abs(diffC) * 0.38, 0.3, 1);
  if (brickTarget && shotMode === 'none' && brickTarget.d < 45) move *= 0.35;

  if (tick < memory.unstickUntil && !zoneCritical) {
    if (memory.unstickUntil - tick > 14) { move = -0.88; turn = memory.unstickTurn; }
    else { move = 0.72; turn = -memory.unstickTurn * 0.7; }
  }

  memory.lastMove = move;
  const out = {
    move: tkClamp(move, -1, 1),
    turn: tkClamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: fireOut.fire
  };

  let say = '';
  if (tick === 2) say = '先拿盾，弹道不白给';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这发算了三秒', '盾没白捡，收下了', '下一位别站直线'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
