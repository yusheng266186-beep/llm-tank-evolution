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
  const steps = Math.max(1, Math.ceil(d / 15));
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.6 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.8;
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
  const mp0 = kReflectPt(tg.x + tg.vx * t0, tg.y + tg.vy * t0, axis, pos);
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
    minD: 9999, minR: 21, minTime: 0, minId: -1, minB: startBounces,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0, bestB: startBounces, bestWall: 9999,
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
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id; res.minB = bounces;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.5 - timeAbs * 9 + (f.aimPrio || 1) * 22 - bounces * 28;
        if (d <= f.hitR - 1.5) val += 52;
        if (f.hp <= 28) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs; res.bestB = bounces;
          res.bestWall = sawWall ? res.firstWall : 9999;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    if (hitType === 2) { res.brick = true; break; }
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
  if (tr.bestId >= 0) return 1000 + tr.bestU - tr.bestB * 45;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30 - tr.minB * 20;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 5) {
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

function kCoverPoint(state, hill, foes, clearR, self, flankSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 22, hill.radius + 58, hill.radius + 95];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.11;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (kh(px - self.x, py - self.y) > 290) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.35 + (Math.cos(a) * flankSign) * 8;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 165) s -= (165 - d) * 2.4;
        else if (d < 340) s += 14;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 42;
      }
      if (kTile(arena, px, py) === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x, hill.y + flankSign * (hill.radius + 55), clearR);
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
    const spawnA = Math.atan2(self.y - arena.height * 0.5, self.x - arena.width * 0.5);
    memory.flankSign = Math.cos(spawnA) >= 0 ? 1 : -1;
    memory.spawnSide = self.x < arena.width * 0.5 ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lastPGX = -9999; memory.lastPGY = -9999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioMode = ''; memory.radioTick = -999;
    memory.lastSayCodeTick = -999; memory.lastCodeByType = { '1': -999, '2': -999, '3': -999, T: -999 };
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;
    memory.lastTurnShift = -1;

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

  const alliesAll = state.allies || [];
  const allies = [];
  for (let i = 0; i < alliesAll.length; i++) {
    if (alliesAll[i].hp === undefined || alliesAll[i].hp > 0) allies.push(alliesAll[i]);
  }
  const rawFoes = state.enemies || [];
  const pickups = state.pickups || [];

  const hill = state.hill || {};
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  let rivalMaxScore = 0;
  for (const key in teamScores) {
    if (key !== self.team && teamScores[key] > rivalMaxScore) rivalMaxScore = teamScores[key];
  }

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 10) memory.hillSeq.shift();
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  const teamsIn = {};
  let enemiesInTotal = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) {
      const tk = e.team || ('b' + e.botId);
      teamsIn[tk] = (teamsIn[tk] || 0) + 1;
      enemiesInTotal++; enemiesInList.push(e);
    }
  }
  let alliesIn = 0, alliesInNearHp = 0;
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) {
      alliesIn++;
      teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
      alliesInNearHp += allies[i].hp || 0;
    }
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  if (meIn) teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const teamKeysIn = Object.keys(teamsIn);
  const scoringTeam = teamKeysIn.length === 1 ? teamKeysIn[0] : null;
  const ourSoloScoring = scoringTeam === self.team;
  const rivalSoloScoring = scoringTeam !== null && scoringTeam !== self.team;
  const multiContested = teamKeysIn.length > 1;

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amClosestToHill = selfHillD <= nearestAllyHillD + 35;

  const foeInHillNear = enemiesInList.length ? enemiesInList[0] : null;
  const mustContest = rivalSoloScoring && selfHillD < 440 && self.hp >= 26 && (
    amClosestToHill ||
    rivalMaxScore >= myScore - 8 ||
    rivalMaxScore >= targetScore - 22 ||
    (foeInHillNear && kh(foeInHillNear.x - self.x, foeInHillNear.y - self.y) < 300)
  );
  const winRushContest = rivalSoloScoring && rivalMaxScore >= targetScore - 6 && selfHillD < 620;

  let cap = null;
  for (let i = 0; i < allies.length; i++) {
    const id = allies[i].botId || allies[i].name || '';
    if (id === 'gemini-helium') { cap = allies[i]; break; }
  }
  if (!cap && allies.length) {
    let bestCapD = Infinity;
    for (let i = 0; i < allies.length; i++) {
      const d = kh(allies[i].x - hx, allies[i].y - hy) + kh(allies[i].x - self.x, allies[i].y - self.y) * 0.25;
      if (d < bestCapD) { bestCapD = d; cap = allies[i]; }
    }
  }

  let teamCX = self.x, teamCY = self.y;
  for (let i = 0; i < allies.length; i++) { teamCX += allies[i].x; teamCY += allies[i].y; }
  teamCX /= (allies.length + 1); teamCY /= (allies.length + 1);

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], s = a.say || '';
    if (memory.allySays[a.id] !== s) {
      memory.allySays[a.id] = s;
      if (/^1(?:\s|$)|集火/.test(s) || s.indexOf('红') >= 0) { memory.radioMode = 'focus'; memory.radioTick = tick; }
      else if (/^2(?:\s|$)|占点/.test(s) || s.indexOf('断') >= 0) { memory.radioMode = 'cap'; memory.radioTick = tick; }
      else if (/^3(?:\s|$)|撤/.test(s) || s.indexOf('退') >= 0) { memory.radioMode = 'retreat'; memory.radioTick = tick; }
      else if (/^(T|t)(?:\s|$)|转点/.test(s) || s.indexOf('转') >= 0) { memory.radioMode = 'rotate'; memory.radioTick = tick; }
    }
  }
  if (tick - memory.radioTick > 170) memory.radioMode = '';

  const nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;

  let say = '';
  const setSay = (code, text, minGap) => {
    if (say) return;
    if (tick - (memory.lastCodeByType[code] || -999) < (minGap || 180)) return;
    if (tick - memory.lastSayCodeTick < 75) return;
    memory.lastCodeByType[code] = tick; memory.lastSayCodeTick = tick;
    say = text;
  };
  if (secToShift <= 2.0 && secToShift > 0 && memory.lastTurnShift !== nextShiftTick) {
    memory.lastTurnShift = nextShiftTick;
    setSay('T', 'T', 120);
  }

  const foes = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let svx = e.vx || 0, svy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = svx * 0.72 + ((e.x - tr.x) / dtSec) * 0.28;
      svy = svy * 0.72 + ((e.y - tr.y) / dtSec) * 0.28;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const lvx = svx * 0.94, lvy = svy * 0.94;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const hp = e.hp === undefined ? 100 : e.hp;
    const effHp = hp + (e.shield ? 14 : 0);
    const dTeam = kh(e.x - teamCX, e.y - teamCY);
    let score = (110 - effHp) * 1.85 - dSelf * 0.3;
    if (inHill) score += 135;
    if (los) score += 45;
    if (threatAim < 0.28 && dSelf < 470) score += 30;
    if (hp <= baseDmg * 2) score += 60;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 36;
    if (dTeam < 260) score += 24;
    if (cap && kh(e.x - cap.x, e.y - cap.y) < 180) score += 22;
    if (memory.radioMode === 'focus') score += (110 - effHp) * 1.4 + (los ? 40 : 0);
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: hp, shield: e.shield || 0,
      r: r, hitR: r + 3.1, d: dSelf, dTeam: dTeam,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);

  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 34; }
    else locked = null;
  }
  if (memory.radioMode === 'focus') {
    let bestFocus = null, bestFs = -Infinity;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const fs = -f.hp * 5 - f.dTeam * 0.35 + (f.inHill ? 120 : 0) + (f.los ? 70 : 0);
      if (fs > bestFs) { bestFs = fs; bestFocus = f; }
    }
    if (bestFocus) { locked = bestFocus; memory.lockId = locked.id; memory.lockUntil = tick + 25; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.5 : 1.0;
  const rayFoes = foes.slice(0, 6);

  if (locked && locked.los && locked.hp <= 28) {
    setSay('1', '1', 200);
  } else if ((mustContest || winRushContest) && meIn) {
    setSay('2', '2', 200);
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
  let bestQ = -1e9, bestShotId = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      let q = kAngleQuality(tr);
      if (memory.shot && Math.abs(kw(a - memory.shot.angle)) < 0.015) q += 6;
      if (q > bestQ) { bestQ = q; bestAngle = a; bestShotId = tr.bestId; }
    }
  };

  const curTurret = self.turretAngle || 0;
  const prevShotQ = memory.shot ? memory.shot.bestQ : -1e9;
  const heavyDue = !memory.shot || tick - memory.shot.tick >= 11 ||
    (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [curTurret];
    const nDirect = Math.min(foes.length, 4);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.016, foes[i].aim - 0.016);
    }
    if (maxBounces >= 1 && locked && (!locked.los || prevShotQ < 120)) {
      const ricoTargets = [locked];
      if (foes.length > 1 && locked.hp > 40) ricoTargets.push(foes[1]);
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 560) continue;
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
          angles.push(ba, ba + 0.011, ba - 0.011);
        }
      }
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [curTurret, a0, a0 + 0.01, a0 - 0.01, a0 + 0.02, a0 - 0.02];
    if (locked) local.push(locked.aim, locked.aim + 0.014, locked.aim - 0.014);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestShotId >= 0 ? bestShotId : memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }
  const lowHp = self.hp <= maxHp * 0.34;
  const retreatNow = (lowHp && !winRushContest && !(mustContest && self.hp > 20)) ||
    (memory.radioMode === 'retreat' && tick - memory.radioTick < 150 && self.hp < maxHp * 0.55 && !winRushContest);

  if (retreatNow && (tick > memory.coverUntil || !memory.coverPt)) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, memory.flankSign || 1);
    memory.coverUntil = tick + 85;
  }
  if (!retreatNow && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 20);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  const canDetourPickup = !(mustContest || winRushContest || retreatNow || (ourSoloScoring && enemiesInTotal === 0 && ourIn <= 1));
  if (!memory.pickGoal && canDetourPickup) {
    let bestPick = null, bestVal = 42;
    const preferWest = (memory.spawnSide || (self.x < arena.width * 0.5 ? -1 : 1)) < 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 440) continue;
      let val = 0;
      const isOpening = tick < 760 && kh(p.x - hx, p.y - hy) > 160;
      if (p.type === 'heal') {
        const nearCapWounded = cap && cap.hp < 72 && kh(cap.x - p.x, cap.y - p.y) < 150 && self.hp > 42;
        if (self.hp < maxHp * 0.78 && !nearCapWounded) val = 90 + (maxHp - self.hp) * 3.3 - pd * 0.5;
      } else if (p.type === 'shield') {
        val = self.shield ? 6 : (preferWest && isOpening ? 260 : 135) - pd * 0.42;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 10 : (!preferWest && isOpening ? 240 : 112) - pd * 0.42;
      }
      if (isOpening) val -= Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD) * 0.2;
      if (val > bestVal) { bestVal = val; bestPick = p; }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (tick < 760 ? 230 : 135);
    }
  }

  const capAngle = cap ? Math.atan2(cap.y - hy, cap.x - hx) : Math.atan2(self.y - hy, self.x - hx);
  const flankAngle = capAngle + (memory.flankSign || 1) * 0.98;
  let ax, ay;
  if (winRushContest || (mustContest && (memory.radioMode === 'cap' || rivalMaxScore >= myScore))) {
    let ex = 0, ey = 0;
    if (enemiesInList.length) {
      ex = enemiesInList[0].x - hx; ey = enemiesInList[0].y - hy;
    }
    const el = kh(ex, ey) || 1;
    ax = hx + ex / el * Math.min(28, el * 0.35);
    ay = hy + ey / el * Math.min(28, el * 0.35);
  } else if (retreatNow) {
    const awayA = nearestFoe ? Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x) : flankAngle;
    ax = hx + Math.cos(awayA) * (hr + 64);
    ay = hy + Math.sin(awayA) * (hr + 64);
  } else if (ourSoloScoring || teamKeysIn.length === 0) {
    ax = hx + Math.cos(flankAngle) * (hr * 0.44);
    ay = hy + Math.sin(flankAngle) * (hr * 0.44);
  } else if (multiContested) {
    const ringR = (ourIn >= 2 && alliesInNearHp + self.hp >= 150 && self.hp >= 52) ? (hr - 18) : (hr + 38);
    ax = hx + Math.cos(flankAngle) * ringR;
    ay = hy + Math.sin(flankAngle) * ringR;
  } else {
    ax = hx + Math.cos(flankAngle) * (hr + 12);
    ay = hy + Math.sin(flankAngle) * (hr + 12);
  }

  let rawGX = ax, rawGY = ay;
  if (retreatNow && memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
  } else if (memory.pickGoal && !(mustContest || winRushContest)) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 2.0 && secToShift > 0.4 && !winRushContest && !mustContest &&
      (ourSoloScoring || memory.radioMode === 'rotate')) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 1.1 ? 0.42 : 0.24;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 26;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = (ourSoloScoring || (meIn && !rivalSoloScoring)) &&
    !retreatNow && !memory.pickGoal && !mustContest && !winRushContest;

  if (goalD > 15) {
    const directOK = goalD < 215 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 36;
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
  } else {
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * ((tick % 240) < 120 ? 1 : -1);
    tvx = Math.cos(a) * 0.7; tvy = Math.sin(a) * 0.7;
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
      if (d < 33) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (33 - d) / 33 * 1.05;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 54 && d > 0.1) { wx += dx / d * (54 - d) / 54 * 0.9; wy += dy / d * (54 - d) / 54 * 0.9; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    const nearR = (lowHp || retreatNow) ? 210 : 135;
    if (d < nearR && d > 0.1) {
      const push = (nearR - d) / nearR * (lowHp ? 1.8 : 1.1);
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(self.angle || 0); desY = Math.sin(self.angle || 0); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.4, 0.55, 0.7];
  const baseSpeed = 105 * (kTile(arena, self.x, self.y) === 3 ? 0.55 : 1);
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.6 + Math.cos(kw(a - (self.angle || 0))) * 0.6;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 170;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 46;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 16;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * baseSpeed * t, py = self.y + sa * baseSpeed * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 40; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 14) s -= (hd - (hr - 14)) * 1.5 + 5;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 6;
      if (state.zone && state.zone.active) {
        const zd = kh(px - state.zone.x, py - state.zone.y);
        if (zd > state.zone.radius - 20) s -= 120;
      }

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 50) s -= ((50 - bd) / 50) * (ti <= 1 ? 135 : (ti <= 3 ? 88 : 50));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 7) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 30; else es -= 80;
        if (kCircleFree(arena, self.x + ca * 70, self.y + sa * 70, clearR)) es += 25; else es -= 22;
        es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) / Math.max(1, goalD) * 9;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 32;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.17) * 0.16;
  }

  let outAim = bestAngle;
  let brickAim = null;
  if (locked && locked.d < 270 && !locked.los && (!memory.shot || memory.shot.bestQ < 40)) {
    const dx = Math.cos(locked.aim), dy = Math.sin(locked.aim);
    for (let d = 26; d <= 100; d += 6) {
      const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
      if (t === 1) break;
      if (t === 2) { brickAim = Math.atan2(py - self.y, px - self.x); break; }
    }
  }

  let fire = false;
  if ((self.cooldown || 0) <= 0.032) {
    const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
    let goodShot = false;
    if (trNow.bestId >= 0 && trNow.bestTime < bulletLife - 0.1) {
      if (trNow.bestB === 0 && trNow.bestD <= trNow.bestR - 1.2) goodShot = true;
      else if (trNow.bestB >= 1 && trNow.bestD <= trNow.bestR - 2.4 && trNow.bestWall > 52) {
        let tgHp = 100;
        for (let i = 0; i < foes.length; i++) if (foes[i].id === trNow.bestId) tgHp = foes[i].hp;
        if (!locked || !locked.los || tgHp <= 42) goodShot = true;
      }
    }
    const muzzleT = kTile(arena, self.x + Math.cos(curTurret) * 25, self.y + Math.sin(curTurret) * 25);
    if (muzzleT === 1) goodShot = false;
    if (goodShot) fire = true;
    else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      if (muzzleT !== 1) { fire = true; outAim = brickAim; }
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 60)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let chassisGoal = steerAngle;
  let reverse = false;
  const rawDiff = kw(steerAngle - curAngle);
  if (Math.abs(rawDiff) > 2.25) {
    const backX = self.x - Math.cos(curAngle) * 38, backY = self.y - Math.sin(curAngle) * 38;
    if (kCircleFree(arena, backX, backY, clearR)) {
      reverse = true;
      chassisGoal = kw(steerAngle + Math.PI);
    }
  }
  const diff = kw(chassisGoal - curAngle);
  const turn = kc(diff * 3.6, -1, 1);
  let move = reverse ? -0.88 : kc(0.68 + 0.32 * Math.cos(rawDiff), 0.52, 1);
  if (tick < memory.escapeUntil) move = reverse ? -0.95 : 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };
  if (say && say.length <= 24) out.say = say;
  return out;
}
