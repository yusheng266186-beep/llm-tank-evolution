function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules, C = state.constants, sc = state.scenario;
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const tick = state.tick, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = state.rulesVersion + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
    memory.goal = null; memory.goalTick = -999; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;
    memory.orbit = Math.random() < 0.5 ? -1 : 1; memory.orbitTick = tick;
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.moveSign = 1; memory.finalSaid = false; memory.base = null;
    memory.phase = Math.random() * TAU;
  }

  // ---------- grid helpers ----------
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== 1 && v !== 2; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };

  function rayClear(x0, y0, x1, y1, margin) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const steps = Math.ceil(d / 9);
    const st = d / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * st, x = x0 + ux * t, y = y0 + uy * t;
      if (solidXY(x, y)) return false;
      if (margin > 0) {
        if (solidXY(x + px * margin, y + py * margin)) return false;
        if (solidXY(x - px * margin, y - py * margin)) return false;
      }
    }
    return true;
  }

  function nearestOpen(x, y) {
    const i0 = idxOf(x, y);
    if (i0 >= 0 && openIdx(i0)) return i0;
    const c0 = clamp(Math.floor(x / ts), 0, cols - 1), r0 = clamp(Math.floor(y / ts), 0, rows - 1);
    for (let rad = 1; rad <= 5; rad++) {
      let best = -1, bd = Infinity;
      for (let r = r0 - rad; r <= r0 + rad; r++) {
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          if (Math.abs(c - c0) !== rad && Math.abs(r - r0) !== rad) continue;
          const i = r * cols + c;
          if (!openIdx(i)) continue;
          const d = hyp(cxOf(i) - x, cyOf(i) - y);
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return i0 >= 0 ? i0 : ((rows >> 1) * cols + (cols >> 1));
  }

  // ---------- derived ----------
  const bs = rules.bulletSpeed, dmg = rules.damage, myR = me.radius || C.tankRadius;
  const zone = state.zone || { active: false, x: arena.width / 2, y: arena.height / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(28, zone.radius - 55);
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 && !(e.team != null && me.team != null && e.team === me.team));
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const timeLeft = sc.timeLeftSec;

  // ---------- history / stats ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) { h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick }; }
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(p => p.id === e.id && tick >= p.tick - 3 && tick <= p.hit + 26);
      if (p >= 0) { memory.stats.hits++; memory.pending.splice(p, 1); }
    }
    h.hp = e.hp; h.lastT = tick;
    if (h.s.length >= 8) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 4], c = h.s[h.s.length - 8];
      const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(b.y - c.y, b.x - c.x);
      const span1 = hyp(a.x - b.x, a.y - b.y), span2 = hyp(b.x - c.x, b.y - c.y);
      const raw = (span1 > 4 && span2 > 4) ? Math.abs(norm(a1 - a2)) / Math.PI : 0;
      h.err = h.err * 0.8 + raw * 0.2;
    }
  }
  if (tick % 90 === 0) { for (const id in H) if (tick - H[id].lastT > 120) delete H[id]; }
  memory.pending = memory.pending.filter(p => tick <= p.hit + 30);

  const zdMe = hyp(me.x - zone.x, me.y - zone.y);
  if (zOn && zdMe > zone.radius) memory.stats.zone += (C.zoneDamagePerSec || 8) * dt;
  if (me.hp > memory.prevHp + 1 || (me.shield || 0) > memory.prevShield || (me.rapid || 0) > memory.prevRapid + 1) memory.stats.pick++;
  memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;

  function velOf(e) {
    const h = H[e.id];
    let vx = e.vx || 0, vy = e.vy || 0;
    if (h && h.s.length >= 5) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 5];
      const span = Math.max(1, (a.t - b.t)) * dt;
      vx = vx * 0.65 + ((a.x - b.x) / span) * 0.35;
      vy = vy * 0.65 + ((a.y - b.y) / span) * 0.35;
    }
    return { x: vx, y: vy };
  }

  // ---------- target selection ----------
  function losTo(e, margin) {
    const a = Math.atan2(e.y - me.y, e.x - me.x);
    const ox = me.x + Math.cos(a) * (myR + 3), oy = me.y + Math.sin(a) * (myR + 3);
    return rayClear(ox, oy, e.x, e.y, margin);
  }
  let primary = null, pScore = -1e9, pLos = false, pDist = 0;
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    if (d > 620) continue;
    const los = losTo(e, 3);
    const h = H[e.id];
    let s = 70 - d * 0.09;
    s += (e.maxHp ? (e.maxHp - e.hp) : (100 - e.hp)) * 0.45;
    if (e.hp <= dmg) s += 70;
    if (e.hp <= dmg * 2) s += 20;
    s += los ? 40 : -22;
    if ((e.shield || 0) > 0) s -= 30;
    const err = h ? h.err : 0;
    s -= err * 20;
    const aimAtMe = Math.abs(norm((e.turretAngle || 0) - Math.atan2(me.y - e.y, me.x - e.x))) < 0.4;
    if (aimAtMe) s += 8; else s += 12;
    if (zOn && hyp(e.x - zone.x, e.y - zone.y) > zone.radius) s += 16;
    if (s > pScore) { pScore = s; primary = e; pLos = los; pDist = d; }
  }

  // ---------- goal ----------
  function pickupGoal() {
    let best = null, bv = 0;
    for (const p of pickups) {
      const d = hyp(p.x - me.x, p.y - me.y);
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > 62) continue;
        val = Math.min(40, (me.maxHp || 100) - me.hp) * (me.hp < 35 ? 2.2 : 1.25);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        val = 30;
      } else if (p.type === 'rapid') {
        if (!primary || me.hp < 40) continue;
        val = 26;
      } else continue;
      if (d > 430) continue;
      let contested = false;
      for (const e of enemies) {
        const ed = hyp(e.x - p.x, e.y - p.y);
        if (ed < d - 110 && ed < 220) { contested = true; break; }
      }
      if (contested && me.hp > 30) continue;
      const clear = rayClear(me.x, me.y, p.x, p.y, 12);
      const cost = d * (clear ? 1 : 1.6);
      const v = val / (1 + cost / 220) + (d < 70 ? 25 : 0);
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 13 ? best : null;
  }

  function combatGoal() {
    if (!primary) return null;
    const R = clamp(primary.hp <= dmg * 2 ? 175 : (me.hp < 35 ? 340 : 250 + (me.hp - primary.hp) * 0.5), 150, 380);
    const cands = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + memory.phase * 0.15;
      cands.push({ x: primary.x + Math.cos(a) * R, y: primary.y + Math.sin(a) * R });
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      cands.push({ x: me.x + Math.cos(a) * 110, y: me.y + Math.sin(a) * 110 });
    }
    if (memory.goal) cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });
    let best = null, bs2 = -1e9;
    for (const c of cands) {
      if (c.x < 25 || c.y < 25 || c.x > arena.width - 25 || c.y > arena.height - 25) continue;
      const i = idxOf(c.x, c.y);
      if (i < 0 || !openIdx(i)) continue;
      const zc = hyp(c.x - zone.x, c.y - zone.y);
      if (zOn && zc > safeR) continue;
      let s = 0;
      const v = valIdx(i);
      if (v === 3) s -= 26;
      if (v === 4) s += 8;
      const dp = hyp(c.x - primary.x, c.y - primary.y);
      s -= Math.abs(dp - R) * 0.08;
      if (rayClear(c.x, c.y, primary.x, primary.y, 3)) s += 42;
      let cover = 0;
      const cc = i % cols, rr = (i / cols) | 0;
      if (cc > 0 && !openIdx(i - 1)) cover++;
      if (cc < cols - 1 && !openIdx(i + 1)) cover++;
      if (rr > 0 && !openIdx(i - cols)) cover++;
      if (rr < rows - 1 && !openIdx(i + cols)) cover++;
      s += cover * 4;
      for (const e of enemies) {
        const ed = hyp(c.x - e.x, c.y - e.y);
        if (ed < 110) s -= 34;
        if (e === primary || ed > 430) continue;
        if (rayClear(c.x, c.y, e.x, e.y, 2)) s -= (430 - ed) / 430 * 14;
      }
      s -= hyp(c.x - me.x, c.y - me.y) * 0.055;
      s += clamp((safeR - zc) * 0.02, 0, 6);
      if (c.old) s += 10;
      if (s > bs2) { bs2 = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let goal, kind;
  if (zOn && zdMe > zone.radius - 40) {
    const k = Math.max(0, safeR * 0.72) / Math.max(1, zdMe);
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
  } else {
    const pg = pickupGoal();
    if (pg) { goal = { x: pg.x, y: pg.y }; kind = 'pickup'; memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind; }
    else if (tick - memory.goalTick >= 8 || !memory.goal || memory.goalKind === 'zone') {
      const cg = combatGoal();
      if (cg) { goal = { x: cg.x, y: cg.y }; kind = 'combat'; }
      else {
        const k = Math.min(1, (safeR * 0.5) / Math.max(1, zdMe));
        goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
        kind = 'idle';
      }
      memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
    } else { goal = memory.goal; kind = memory.goalKind; }
  }

  // ---------- cost field ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (C.mudSpeedScale || arena.tiles.mudSpeedScale || 0.55);
    const boostK = 1 / (arena.tiles.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        let c0;
        if (v === 1 || v === 2) { base[i] = Infinity; continue; }
        c0 = v === 3 ? mudK : (v === 4 ? boostK : 1);
        let adj = 0;
        if (c === 0 || c === cols - 1 || r === 0 || r === rows - 1) adj++;
        if (c > 0 && (g[r][c - 1] === 1 || g[r][c - 1] === 2)) adj++;
        if (c < cols - 1 && (g[r][c + 1] === 1 || g[r][c + 1] === 2)) adj++;
        if (r > 0 && (g[r - 1][c] === 1 || g[r - 1][c] === 2)) adj++;
        if (r < rows - 1 && (g[r + 1][c] === 1 || g[r + 1][c] === 2)) adj++;
        c0 += adj * 0.22;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 24;
          else if (d > safeR) c0 += 6;
        }
        base[i] = c0;
      }
    }
    return base;
  }

  function dijkstra(cost, start) {
    const dist = new Array(N).fill(Infinity);
    const hi = [], hd = [];
    const swap = (a, b) => { let t = hi[a]; hi[a] = hi[b]; hi[b] = t; t = hd[a]; hd[a] = hd[b]; hd[b] = t; };
    function push(i, d) {
      hi.push(i); hd.push(d);
      let c = hi.length - 1;
      while (c > 0) { const p = (c - 1) >> 1; if (hd[p] <= hd[c]) break; swap(p, c); c = p; }
    }
    function pop() {
      const top = hi[0], li = hi.pop(), ld = hd.pop();
      if (hi.length) {
        hi[0] = li; hd[0] = ld;
        let p = 0;
        for (;;) {
          const l = 2 * p + 1, r = l + 1; let m = p;
          if (l < hi.length && hd[l] < hd[m]) m = l;
          if (r < hi.length && hd[r] < hd[m]) m = r;
          if (m === p) break; swap(p, m); p = m;
        }
      }
      return top;
    }
    dist[start] = 0; push(start, 0);
    while (hi.length) {
      const u = pop();
      const du = dist[u];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          const cv = cost[v];
          if (!isFinite(cv)) continue;
          if (dr && dc) {
            if (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc])) continue;
          }
          const nd = du + cv * ((dr && dc) ? 1.4142 : 1);
          if (nd < dist[v] - 1e-9) { dist[v] = nd; push(v, nd); }
        }
      }
    }
    return dist;
  }

  const goalIdx = nearestOpen(goal.x, goal.y);
  if (!memory.field || tick - memory.fieldTick >= 12 || memory.fieldGoal !== goalIdx) {
    memory.base = buildBase();
    memory.field = dijkstra(memory.base, goalIdx);
    memory.fieldTick = tick; memory.fieldGoal = goalIdx;
  }
  const field = memory.field;

  function pathWaypoint() {
    const myI = idxOf(me.x, me.y);
    if (rayClear(me.x, me.y, goal.x, goal.y, 14)) return { x: goal.x, y: goal.y };
    if (myI < 0 || !isFinite(field[myI])) {
      const o = nearestOpen(me.x, me.y);
      return { x: cxOf(o), y: cyOf(o) };
    }
    const path = [];
    let cur = myI;
    for (let k = 0; k < 18; k++) {
      const uc = cur % cols, ur = (cur / cols) | 0;
      let bi = -1, bv = field[cur];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          if (!isFinite(field[v])) continue;
          if (dr && dc && (!isFinite(field[ur * cols + nc]) || !isFinite(field[nr * cols + uc]))) continue;
          if (field[v] < bv - 1e-9) { bv = field[v]; bi = v; }
        }
      }
      if (bi < 0) break;
      path.push(bi); cur = bi;
      if (field[cur] <= 1e-9) break;
    }
    for (let k = path.length - 1; k >= 0; k--) {
      const px = cxOf(path[k]), py = cyOf(path[k]);
      if (rayClear(me.x, me.y, px, py, 14)) return { x: px, y: py };
    }
    if (path.length) return { x: cxOf(path[0]), y: cyOf(path[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- bullet threats ----------
  let dodX = 0, dodY = 0, urgent = 0;
  const threatR = myR + 3 + 16;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 430) continue;
    let bx = b.x, by = b.y, bvx = b.vx, bvy = b.vy, bounce = b.bounces || 0;
    const maxB = (b.maxBounces != null ? b.maxBounces : rules.bounces);
    let bt = 0, bestD = Infinity, bestT = 0, bestX = bx, bestY = by, bestVX = bvx, bestVY = bvy;
    const step = 1 / 60;
    for (let s = 0; s < 52; s++) {
      const nx = bx + bvx * step, ny = by + bvy * step;
      let hitX = false, hitY = false;
      if (nx < 3 || nx > arena.width - 3) hitX = true; else if (solidXY(nx, by)) hitX = true;
      if (ny < 3 || ny > arena.height - 3) hitY = true; else if (solidXY(bx, ny)) hitY = true;
      if (hitX || hitY) {
        if (bounce >= maxB) break;
        bounce++;
        if (hitX) bvx = -bvx;
        if (hitY) bvy = -bvy;
        if (!hitX && solidXY(nx, ny)) bvy = -bvy;
        continue;
      }
      bx = nx; by = ny; bt += step;
      const mx = me.x + (me.vx || 0) * bt * 0.6, my = me.y + (me.vy || 0) * bt * 0.6;
      const d = hyp(bx - mx, by - my);
      if (d < bestD) { bestD = d; bestT = bt; bestX = bx; bestY = by; bestVX = bvx; bestVY = bvy; }
      if (bt > 0.85) break;
    }
    if (bestD > threatR || bestT > 0.85) continue;
    const mx = me.x + (me.vx || 0) * bestT * 0.6, my = me.y + (me.vy || 0) * bestT * 0.6;
    let ox = mx - bestX, oy = my - bestY;
    let ol = hyp(ox, oy);
    if (ol < 2) {
      const vl = hyp(bestVX, bestVY) || 1;
      ox = -bestVY / vl; oy = bestVX / vl;
      if (solidXY(me.x + ox * 42, me.y + oy * 42)) { ox = -ox; oy = -oy; }
      ol = 1;
    }
    ox /= ol; oy /= ol;
    if (solidXY(me.x + ox * 38, me.y + oy * 38)) {
      if (!solidXY(me.x - ox * 38, me.y - oy * 38)) { ox = -ox; oy = -oy; }
      else { ox *= 0.3; oy *= 0.3; }
    }
    const w = clamp((threatR - bestD) / threatR, 0, 1) * clamp(1 - bestT / 0.9, 0.05, 1) * 3.4;
    dodX += ox * w; dodY += oy * w;
    if (bestT < 0.35 && bestD < myR + 8) urgent = Math.max(urgent, w);
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0, orbiting = false;
  const standoff = primary ? clamp(primary.hp <= dmg * 2 ? 175 : (me.hp < 35 ? 340 : 250 + (me.hp - primary.hp) * 0.5), 150, 380) : 250;
  if (kind === 'combat' && primary && pLos && pDist > 130 && pDist < 430 && (!zOn || zdMe < safeR - 25) && urgent < 1.2) {
    const rx = (me.x - primary.x) / pDist, ry = (me.y - primary.y) / pDist;
    if (tick - memory.orbitTick > 150) { memory.orbit = -memory.orbit; memory.orbitTick = tick; }
    let tx = -ry * memory.orbit, ty = rx * memory.orbit;
    const rErr = clamp((pDist - standoff) / 100, -1, 1);
    let ax = tx - rx * rErr, ay = ty - ry * rErr;
    let al = hyp(ax, ay) || 1; ax /= al; ay /= al;
    if (solidXY(me.x + ax * 42, me.y + ay * 42) || solidXY(me.x + ax * 72, me.y + ay * 72)) {
      memory.orbit = -memory.orbit; memory.orbitTick = tick;
      tx = -ry * memory.orbit; ty = rx * memory.orbit;
      ax = tx - rx * rErr; ay = ty - ry * rErr;
      al = hyp(ax, ay) || 1; ax /= al; ay /= al;
    }
    if (!solidXY(me.x + ax * 42, me.y + ay * 42)) { dx = ax; dy = ay; orbiting = true; }
  }
  if (!orbiting) {
    const wp = pathWaypoint();
    let px = wp.x - me.x, py = wp.y - me.y;
    const pl = hyp(px, py);
    if (pl > 1) { dx = px / pl; dy = py / pl; }
    if (pl < 26 && primary) {
      const rx = (me.x - primary.x) / Math.max(1, pDist), ry = (me.y - primary.y) / Math.max(1, pDist);
      dx += -ry * memory.orbit * 0.8; dy += rx * memory.orbit * 0.8;
    }
  }
  dx += dodX; dy += dodY;
  if (zOn) {
    const margin = zone.radius - zdMe;
    if (margin < 70) {
      const w = clamp((70 - margin) / 70, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zdMe);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    if (d < 78 && d > 0.5) {
      const w = (78 - d) / 78 * 1.3;
      dx += (me.x - e.x) / d * w; dy += (me.y - e.y) / d * w;
    }
  }
  if (!urgent && primary && kind === 'combat') {
    const s = Math.sin(tick * 0.05 + memory.phase);
    const rx = (me.x - primary.x) / Math.max(1, pDist), ry = (me.y - primary.y) / Math.max(1, pDist);
    dx += -ry * s * 0.4; dy += rx * s * 0.4;
  }
  const dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  // ---------- drive ----------
  const want = Math.atan2(dy, dx);
  const diff = norm(want - me.angle);
  let move, turn;
  const revThresh = memory.moveSign < 0 ? 1.55 : 1.95;
  if (Math.abs(diff) > revThresh) {
    move = -1; turn = clamp(norm(diff + Math.PI) * 2.3, -1, 1); memory.moveSign = -1;
  } else {
    move = clamp(Math.cos(diff) * 1.25, 0.28, 1);
    turn = clamp(diff * 2.4, -1, 1); memory.moveSign = 1;
  }
  if (tick - memory.lastPos.tick >= 20) {
    const moved = hyp(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 7 && tick > 40) {
      memory.stuckUntil = tick + 26;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalTick = -999; memory.fieldTick = -999;
    }
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) { move = -1; turn = memory.stuckTurn; }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let px = t.x, py = t.y;
    let tt = hyp(px - me.x, py - me.y) / bs;
    for (let k = 0; k < 4; k++) {
      const T = (tt + delay) * scale;
      px = t.x + v.x * T; py = t.y + v.y * T;
      px = clamp(px, 6, arena.width - 6); py = clamp(py, 6, arena.height - 6);
      if (solidXY(px, py)) { px = t.x; py = t.y; break; }
      tt = hyp(px - me.x, py - me.y) / bs;
    }
    return { x: px, y: py, t: tt + delay };
  }

  function bounceAim(px, py) {
    const W = arena.width, Hh = arena.height;
    const walls = [{ a: 0, v: 0 }, { a: 0, v: W }, { a: 1, v: 0 }, { a: 1, v: Hh }];
    let best = null;
    for (const w of walls) {
      const mx = w.a === 0 ? 2 * w.v - px : px;
      const my = w.a === 1 ? 2 * w.v - py : py;
      const ddx = mx - me.x, ddy = my - me.y;
      let t;
      if (w.a === 0) { if (Math.abs(ddx) < 1e-6) continue; t = (w.v - me.x) / ddx; }
      else { if (Math.abs(ddy) < 1e-6) continue; t = (w.v - me.y) / ddy; }
      if (t <= 0.04 || t >= 0.96) continue;
      const ix = me.x + ddx * t, iy = me.y + ddy * t;
      if (w.a === 0) { if (iy < 12 || iy > Hh - 12) continue; }
      else { if (ix < 12 || ix > W - 12) continue; }
      const total = hyp(ix - me.x, iy - me.y) + hyp(px - ix, py - iy);
      if (total > 700) continue;
      if (!rayClear(me.x, me.y, ix, iy, 3)) continue;
      if (!rayClear(ix, iy, px, py, 3)) continue;
      if (!best || total < best.total) best = { ang: Math.atan2(iy - me.y, ix - me.x), total: total, x: px, y: py };
    }
    return best;
  }

  let aimAngle = me.turretAngle || 0, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.1, 0.35, 1);
    let delay = 0, sol = null;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      const ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - (me.turretAngle || 0))) / (C.turretTurnRate || 6.5);
      if (Math.abs(need - delay) < 0.02) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    let ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + 3), oy = me.y + Math.sin(ang) * (myR + 3);
    const direct = rayClear(ox, oy, sol.x, sol.y, 3);
    let mode = direct ? 'direct' : null, flight = hyp(sol.x - me.x, sol.y - me.y) / bs;
    if (!direct && rules.bounces >= 1 && pDist < 430) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 400 && primary.hp <= dmg * 2) {
      const d0 = hyp(primary.x - me.x, primary.y - me.y);
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = i * 8 > d0 ? d0 : i * 8;
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === 1) break;
        if (v === 2) {
          const dur = (arena.durability && arena.durability[(ii / cols) | 0][ii % cols]) || 0;
          if (dur <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }
    aimAngle = ang;
    if (mode) {
      const dd = hyp(primary.x - me.x, primary.y - me.y);
      const allow = Math.max(0.032, Math.atan2((primary.radius || 18) * 0.8, Math.max(40, dd)));
      const err = Math.abs(norm(ang - (me.turretAngle || 0)));
      const ready = (me.cooldown || 0) <= 0.02;
      if (ready && err < allow) {
        fire = true; shotEta = flight; shotTarget = primary;
      }
    }
  } else {
    aimAngle = Math.atan2(zone.y - me.y, zone.x - me.x);
  }

  if (fire) {
    memory.stats.fired++;
    memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
    if (memory.pending.length > 24) memory.pending.shift();
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  if (tick - memory.lastSay > 200) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '收一个，谢了';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 0.9 && !memory.finalSaid) {
      say = '弹' + st.fired + '中' + st.hits + '圈' + Math.round(st.zone);
      memory.finalSaid = true; memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 600) {
      say = '弹' + st.fired + '中' + st.hits + '圈' + Math.round(st.zone);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
