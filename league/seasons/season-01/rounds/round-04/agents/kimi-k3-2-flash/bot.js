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
  const steps = Math.max(1, Math.ceil(d / 16));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!kCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r)) return false;
  }
  return true;
}

function kLosClear(arena, x0, y0, x1, y1) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 10));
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

function kFindPath(state, sx, sy, gx, gy, clearR, narrow) {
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
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 850) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.5 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.6;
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
  const t0 = kc(directD / bSpeed, 0, 1.3);
  const px = tg.x + tg.vx * t0, py = tg.y + tg.vy * t0;
  const mp0 = kReflectPt(px, py, axis, pos);
  const pathLen = kh(mp0.x - selfX, mp0.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  const mp = kReflectPt(tg.x + tg.vx * t1, tg.y + tg.vy * t1, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, targets, bSpeed, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 21, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0,
    firstWall: maxDist, brick: false
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; res.brick = st0 === 2; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 420) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 420) {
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

    for (let i = 0; i < targets.length; i++) {
      const f = targets[i];
      const fx = kc(f.x + f.vx * tStart, 18, arena.width - 18);
      const fy = kc(f.y + f.vy * tStart, 18, arena.height - 18);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.4 - timeAbs * 9 + (f.aimPrio || 1) * 24;
        if (d <= f.hitR - 1) val += 48;
        if (f.hp <= 15) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (hitType === 2) { res.brick = true; break; }
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.7;
    py = y0 + ody * segLen + dy * 0.7;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestId >= 0) return 1000 + tr.bestU;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 4) {
    for (let p = 2; p <= 4; p++) {
      if (n < p * 2 + 1) continue;
      const a = seq[n - 1], b = seq[n - 1 - p];
      if (kh(a.x - b.x, a.y - b.y) < 35) {
        const cand = seq[n - p];
        if (kh(cand.x - hill.x, cand.y - hill.y) > 30) return { x: cand.x, y: cand.y };
      }
    }
  }
  const mx = arena.width - hill.x, my = arena.height - hill.y;
  if (kh(mx - hill.x, my - hill.y) > 120) return { x: mx, y: my };
  const baseA = Math.atan2(hill.y - arena.height * 0.5, hill.x - arena.width * 0.5);
  const a = (kh(hill.x - arena.width * 0.5, hill.y - arena.height * 0.5) < 30 ? 0.7 : baseA + 2.2);
  return { x: arena.width * 0.5 + Math.cos(a) * 185, y: arena.height * 0.5 + Math.sin(a) * 185 };
}

function kCoverPoint(state, hill, foes, clearR, self, sideSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 26, hill.radius + 62, hill.radius + 98];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.13;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.28 + (Math.cos(a) * sideSign) * 12;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 170) s -= (170 - d) * 2.2;
        else if (d < 360) s += 18;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 34;
      }
      const ct = kTile(arena, px, py);
      if (ct === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x + sideSign * (hill.radius + 45), hill.y, clearR);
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
  const clearR = selfR + 1.2;
  const shotMaxDist = Math.min(1400, bSpeed * bulletLife * 0.94);
  const maxHp = self.maxHp || rules.maxHp || 100;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    memory.spawnWest = self.x < arena.width * 0.5;
    memory.sideSign = memory.spawnWest ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioCmd = ''; memory.radioTick = -999;
    memory.lastSayDan = -999; memory.lastSayHong = -999; memory.lastTurnCodeShift = -1;
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;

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

    memory.narrow = new Uint8Array(arena.cols * arena.rows);
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        let walls = 0;
        const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
        for (let k = 0; k < 4; k++) {
          const cc = nb[k][0], rr = nb[k][1];
          if (cc < 0 || rr < 0 || cc >= arena.cols || rr >= arena.rows || arena.grid[rr][cc] === 1 || arena.grid[rr][cc] === 2) walls++;
        }
        if (walls >= 2) memory.narrow[r * arena.cols + c] = 1;
      }
    }
  }
  memory.lastTick = tick;

  const blueOrder = ['gpt-6-3-astra', 'gemini-neon', 'deepseek-v4-1-flash', 'kimi-k3-1-pro', 'hy-4-flash', 'kimi-k3-2-flash'];
  let seat = blueOrder.indexOf(self.botId || self.name) + 1;
  if (seat <= 0) seat = 6;
  const sideSign = memory.sideSign || (self.x < arena.width * 0.5 ? -1 : 1);
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const rawEnemies = state.enemies || [];

  const hill = state.hill || { x: arena.width * 0.5, y: arena.height * 0.5, radius: 92 };
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const enemyTeam = self.team === 'blue' ? 'red' : 'blue';
  const enScore = teamScores[enemyTeam] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 8) memory.hillSeq.shift();
    } else {
      memory.hillSeq.push({ x: hx, y: hy });
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  let enemiesIn = 0, alliesIn = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) { enemiesIn++; enemiesInList.push(e); }
  }
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) alliesIn++;
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const enemySoloScoring = enemiesIn > 0 && ourIn === 0;
  const exclusiveMine = meIn && enemiesIn === 0;
  const winSoon = exclusiveMine && targetScore - myScore <= 10;
  const enemyUrgent = enemySoloScoring && (enScore >= myScore - 12 || enScore >= targetScore - 25 || enemiesInList.some(e => kh(e.x - self.x, e.y - self.y) < 420));

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amNearestToHill = selfHillD <= nearestAllyHillD + 24;

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], say = a.say || '';
    if (memory.allySays[a.id] !== say) {
      memory.allySays[a.id] = say;
      const cmds = ['红', '顶', '断', '转'];
      for (let k = 0; k < cmds.length; k++) {
        if (say.indexOf(cmds[k]) >= 0) { memory.radioCmd = cmds[k]; memory.radioTick = tick; break; }
      }
    }
  }
  if (tick - memory.radioTick > 180) memory.radioCmd = '';

  let say = '';
  let nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;
  if (secToShift <= 3.0 && secToShift > 0 && memory.lastTurnCodeShift !== nextShiftTick) {
    memory.lastTurnCodeShift = nextShiftTick;
    say = '转';
  }

  const foes = [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    const vx = e.vx || 0, vy = e.vy || 0;
    let svx = vx, svy = vy;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = vx * 0.75 + ((e.x - tr.x) / dtSec) * 0.25;
      svy = vy * 0.75 + ((e.y - tr.y) / dtSec) * 0.25;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 140) { svx = svx / sp * 140; svy = svy / sp * 140; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const leadScale = dSelf < 170 ? 1.0 : 0.93;
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    let score = (105 - (e.hp || 100)) * 1.35 - dSelf * 0.3;
    if (inHill) score += 180;
    if (memory.radioCmd === '红' && tick - memory.radioTick < 150) score += inHill ? 180 : 20;
    if (los) score += 40;
    if (threatAim < 0.28 && dSelf < 470) score += 32;
    if (e.shield) score -= 16;
    if (e.hp <= baseDmg * 1.05) score += 55;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 34;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      r: r, hitR: r + 3.2, raw: e, d: dSelf,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, turret: turret, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 38; }
  }
  if (memory.radioCmd === '红' && tick - memory.radioTick < 150) {
    let bestRed = null;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      if (!f.inHill) continue;
      if (!bestRed || f.hp < bestRed.hp) bestRed = f;
    }
    if (bestRed) { locked = bestRed; memory.lockId = locked.id; memory.lockUntil = tick + 24; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.45 : 1.0;
  const rayFoes = foes.slice(0, 5);

  if (locked && locked.inHill && locked.hp <= 56 && tick - memory.lastSayHong > 170 && self.cooldown <= 0.05) {
    say = say || '红';
    memory.lastSayHong = tick;
  }

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id || (b.team && b.team === self.team)) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? b.life : 0.65;
    const maxD = Math.min(0.68 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, selfR + 1, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) { bestQ = q; bestAngle = a; }
    }
  };

  const heavyDue = !memory.shot || tick - memory.shot.tick >= 12 || (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const nDirect = Math.min(foes.length, 3);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.018, foes[i].aim - 0.018);
    }
    if (maxBounces >= 1 && foes.length) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (ricoTargets.indexOf(foes[i]) < 0) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 600) continue;
            out.push({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.8 });
          }
          out.sort((a, b) => a.s - b.s);
          return out.slice(0, 2).map(o => o.L);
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
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [a0, a0 + 0.01, a0 - 0.01, a0 + 0.022, a0 - 0.022];
    if (locked) local.push(locked.aim, locked.aim + 0.016, locked.aim - 0.016);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  const lowHp = self.hp <= maxHp * 0.34 && enemies.lengthNear !== 0;
  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }

  const wantCover = (self.hp <= 32 && nearThreatD < 330 && !self.shield && !enemyUrgent) ||
    (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp < 58 && !enemyUrgent);
  if (wantCover && tick > memory.coverUntil) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, sideSign);
    memory.coverUntil = tick + 135;
  }
  if (!wantCover && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  if (!memory.pickGoal && !enemyUrgent && !winSoon && !(memory.coverUntil > tick)) {
    let bestPick = null, bestVal = 45, bestForced = false;
    const openingType = memory.spawnWest ? 'shield' : 'rapid';
    const openingPos = memory.spawnWest ? { x: 220, y: 360 } : { x: 900, y: 360 };
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 420) continue;
      let val = 0, forced = false;
      if (tick < 720 && p.type === openingType && !(p.type === 'shield' ? self.shield : self.rapid) &&
          kh(p.x - openingPos.x, p.y - openingPos.y) < 140) {
        val = 320 - pd * 0.35; forced = true;
      } else if (p.type === 'heal') {
        val = self.hp < maxHp * 0.78 ? 80 + (maxHp - self.hp) * 3.4 - pd * 0.5 : 0;
      } else if (p.type === 'shield') {
        val = self.shield ? 8 : 135 - pd * 0.45;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 12 : 110 - pd * 0.45;
      }
      const detour = Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD - hr) * 0.35;
      val -= detour;
      if (val > bestVal || (forced && !bestForced && val > 90)) {
        bestVal = val; bestPick = p; bestForced = forced;
      }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (bestForced ? 260 : 150);
    }
  }

  const baseA = Math.atan2(0.96, sideSign * 0.28);
  let anchorR = winSoon ? 22 : (seat === 6 ? 40 : 36);
  let ax = hx + Math.cos(baseA) * anchorR, ay = hy + Math.sin(baseA) * anchorR;

  if (enemiesIn > 0 && nearestFoe) {
    const ex = enemiesInList[0].x - hx, ey = enemiesInList[0].y - hy;
    const ed = kh(ex, ey) || 1;
    const blendX = Math.cos(baseA) * 0.55 + (ex / ed) * 0.45;
    const blendY = Math.sin(baseA) * 0.55 + (ey / ed) * 0.45;
    const bl = kh(blendX, blendY) || 1;
    const br = Math.min(hr - 22, 48);
    ax = hx + blendX / bl * br; ay = hy + blendY / bl * br;
  }

  if (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp >= 58) {
    ax = hx + Math.cos(baseA) * 22; ay = hy + Math.sin(baseA) * 22;
  } else if (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp < 58 && !enemyUrgent) {
    const rx = sideSign * 0.8, ry = 0.6;
    const rl = kh(rx, ry);
    ax = hx + rx / rl * (hr + 34); ay = hy + ry / rl * (hr + 34);
  }

  const goalDSlot = memory.radioCmd === '断' && tick - memory.radioTick < 180;
  const mustContest = enemySoloScoring && (amNearestToHill || selfHillD < hr + 210 || enScore >= myScore || goalDSlot);

  if (enemySoloScoring && amNearestToHill && tick - memory.lastSayDan > 220) {
    say = '断';
    memory.lastSayDan = tick;
  }

  let rawGX = ax, rawGY = ay;
  if (mustContest || (enemySoloScoring && selfHillD < 480 && self.hp > 42)) {
    rawGX = hx + Math.cos(baseA) * 16; rawGY = hy + Math.sin(baseA) * 16;
    memory.pickGoal = null;
  } else if (memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
    memory.pickGoal = null;
  } else if (memory.pickGoal) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 3.0 && secToShift > 1.35 && !winSoon && ourIn > 0 && enemiesIn === 0) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 2.1 ? 0.36 : 0.18;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 28;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = !mustContest && (meIn || selfHillD < hr + 35) && memory.coverUntil <= tick && !memory.pickGoal && !(secToShift < 1.4 && !winSoon);

  if (goalD > 16) {
    const directOK = goalD < 210 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const lastPGX = memory.lastPGX === undefined ? -9999 : memory.lastPGX;
      const lastPGY = memory.lastPGY === undefined ? -9999 : memory.lastPGY;
      const goalMoved = kh(memory.goalX - lastPGX, memory.goalY - lastPGY) > 36;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, memory.narrow);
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
  } else if (meIn) {
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * (Math.sin(tick * 0.011) >= 0 ? 1 : -1);
    tvx = Math.cos(a) * 0.75; tvy = Math.sin(a) * 0.75;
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
      if (d < 31) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (31 - d) / 31 * 1.0;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 52 && d > 0.1) { wx += dx / d * (52 - d) / 52 * 0.85; wy += dy / d * (52 - d) / 52 * 0.85; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    if (d < 105 && d > 0.1) {
      const push = (105 - d) / 105 * 1.15;
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.08, 0.18, 0.3, 0.45, 0.62];
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.4 + Math.cos(kw(a - (self.angle || 0))) * 0.65;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 150;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 42;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 14;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 100 * t, py = self.y + sa * 100 * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 36; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 12) s -= (hd - (hr - 12)) * 2.4 + 8;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 7;

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 48) s -= ((48 - bd) / 48) * (ti <= 1 ? 120 : (ti <= 3 ? 78 : 46));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 20) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 8) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 32, self.y + sa * 32, clearR)) es += 24; else es -= 60;
        if (kCircleFree(arena, self.x + ca * 64, self.y + sa * 64, clearR)) es += 24; else es -= 20;
        if (kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR) === false) {
          es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) * 0.03;
        }
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 30;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.15) * 0.18;
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let brickAim = null;
  if (!memory.shot || memory.shot.bestQ < 90) {
    const checkB = (ang) => {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      for (let d = 24; d <= 104; d += 6) {
        const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
        if (t === 1) return null;
        if (t === 2) return Math.atan2(py - self.y, px - self.x);
      }
      return null;
    };
    if (locked && locked.d < 280) brickAim = checkB(locked.aim);
    if (brickAim === null && goalD > 55) brickAim = checkB(Math.atan2(memory.goalY - self.y, memory.goalX - self.x));
  }

  let fire = false;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
  if ((self.cooldown || 0) <= 0.034) {
    const bounceOk = trNow.bestId >= 0 && (trNow.minB === 0 || trNow.firstWall > 32);
    if (trNow.bestId >= 0 && trNow.bestD <= trNow.bestR - 1.2 && trNow.bestTime < bulletLife - 0.08 && bounceOk) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.055) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 80)) outAim = brickAim;

  const curAngle = self.angle || 0;
  const diff = kw(steerAngle - curAngle);
  const turn = kc(diff * 3.5, -1, 1);
  let move = kc(0.72 + 0.28 * Math.cos(diff), 0.62, 1);
  if (tick < memory.escapeUntil) move = 1;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };

  if (!say && tick === 2) say = '六席补防，暗号照打';
  const kills = self.kills || 0;
  if (!say && kills > (memory.prevKills || 0)) say = '收一辆，守点不追';
  memory.prevKills = kills;
  if (say && say.length <= 24) out.say = say;
  return out;
}
