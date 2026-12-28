function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules, C = state.constants || {}, sc = state.scenario || {};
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
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1; memory.base = null;
    memory.goal = null; memory.goalTick = -999; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0, pick: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1; memory.moveSign = 1;
    memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.finalSaid = false; memory.taunted = false;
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

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 10;
    const steps = Math.ceil(d / st), sp = d / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * sp, x = x0 + ux * t, y = y0 + uy * t;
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
    for (let rad = 1; rad <= 6; rad++) {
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
  const bs = rules.bulletSpeed, dmg = rules.damage, myR = me.radius || C.tankRadius || 18;
  const turretRate = C.turretTurnRate || 6.5;
  const zone = state.zone || { active: false, x: arena.width / 2, y: arena.height / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(26, zone.radius - 55);
  const zoneKeep = zone.radius > 110 ? 28 : 12;
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 && !(e.team != null && me.team != null && e.team === me.team));
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const timeLeft = sc.timeLeftSec;
  const zdMe = hyp(me.x - zone.x, me.y - zone.y);
  const hurt = me.hp < 45;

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
      const s1 = hyp(a.x - b.x, a.y - b.y), s2 = hyp(b.x - c.x, b.y - c.y);
      const raw = (s1 > 4 && s2 > 4) ? Math.abs(norm(a1 - a2)) / Math.PI : 0;
      h.err = h.err * 0.8 + raw * 0.2;
    }
  }
  if (tick % 90 === 0) { for (const id in H) if (tick - H[id].lastT > 120) delete H[id]; }
  memory.pending = memory.pending.filter(p => tick <= p.hit + 30);

  const zoneDps = (state.modeConfig && state.modeConfig.zoneDamagePerSec) || C.zoneDamagePerSec || 14;
  if (zOn && zdMe > zone.radius) memory.stats.zone += zoneDps * dt;
  if (me.hp > memory.prevHp + 1 || (me.shield || 0) > memory.prevShield || (me.rapid || 0) > memory.prevRapid + 1) memory.stats.pick++;
  memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;

  function velOf(e) {
    const h = H[e.id];
    let vx = e.vx || 0, vy = e.vy || 0;
    if (h && h.s.length >= 5) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 5];
      const span = Math.max(1, a.t - b.t) * dt;
      vx = vx * 0.6 + ((a.x - b.x) / span) * 0.4;
      vy = vy * 0.6 + ((a.y - b.y) / span) * 0.4;
    }
    return { x: vx, y: vy };
  }

  // ---------- threat picture ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle || 0) - bearing));
    const los = d < 640 ? losXY(e.x, e.y, me.x, me.y, 2, 13) : false;
    const threat = los ? clamp(1 - d / 700, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);
  const exposureNow = foes.reduce((s, f) => s + f.threat, 0);

  // ---------- target selection ----------
  let primary = null, pScore = -1e9, pLos = false, pDist = 0;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 640) continue;
    const h = H[e.id];
    const err = h ? h.err : 0;
    let s = 62 - d * 0.07;
    s += (100 - e.hp) * 0.5;
    if (e.hp <= dmg) s += 95;
    else if (e.hp <= dmg * 2) s += 38;
    s += f.los ? 46 : -26;
    if ((e.shield || 0) > 0) s -= 34;
    s -= err * 26;
    // 炮口背对我 = 白嫖一发；正对我 = 换血
    const bearingToMe = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle || 0) - bearingToMe));
    s += off > 1.0 ? 18 : (off < 0.3 ? -12 : 0);
    if (zOn && hyp(e.x - zone.x, e.y - zone.y) > zone.radius) s += 14;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 22;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  // ---------- position scoring ----------
  const watch = foes.slice(0, 6);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 360 * 360) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.75) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      if (hyp(x - cx, y - cy) < 30) r += 42;
    }
    return r;
  }

  function scorePos(x, y) {
    if (x < 24 || y < 24 || x > arena.width - 24 || y > arena.height - 24) return -1e9;
    const i = idxOf(x, y);
    if (i < 0 || !openIdx(i)) return -1e9;
    if (solidXY(x + 17, y) && solidXY(x - 17, y)) return -1e9;
    if (solidXY(x, y + 17) && solidXY(x, y - 17)) return -1e9;
    const zd = hyp(x - zone.x, y - zone.y);
    if (zOn && zd > zone.radius - zoneKeep) return -1e9;

    let s = 0;
    const v = valIdx(i);
    if (v === 3) s -= 30;
    if (v === 4) s += 10;
    if (zOn) s += clamp((safeR - zd) * 0.03, -18, 8);
    const dm = hyp(x - me.x, y - me.y);
    s -= dm * 0.07;
    if (!losXY(me.x, me.y, x, y, 14, 14)) s -= 20;

    let exp = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < 82) s -= 62;
      if (d > 580) continue;
      if (!losXY(x, y, e.x, e.y, 0, 16)) continue;
      if (e === primary && d > 120 && d < 380) { canShoot = true; continue; }
      const off = Math.abs(norm((e.turretAngle || 0) - Math.atan2(y - e.y, x - e.x)));
      exp += (off < 0.5 ? 1.5 : 1.0) * clamp(1 - d / 580, 0.12, 1) * 34;
    }
    if (canShoot) s += 46;
    s -= exp * (hurt ? 2.0 : 1.0);

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    s += Math.min(cover, 2) * 6;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - zoneKeep) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > 70) continue;
        if (d > 360 && me.hp >= 35) continue;
        val = 60 + Math.min(40, (me.maxHp || 100) - me.hp) * (me.hp < 40 ? 2.0 : 1.1);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (d > 400) continue;
        val = 52;
      } else if (p.type === 'rapid') {
        if (!primary || me.hp < 55 || (me.rapid || 0) > 2) continue;
        if (d > 300) continue;
        val = 34;
      } else continue;

      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 70 && ed < 150) { contested = true; break; }
      }
      if (contested && me.hp > 32) val *= 0.45;
      const clear = losXY(me.x, me.y, p.x, p.y, 13, 12);
      const cost = d * (clear ? 1 : 1.7);
      const v = val - cost * 0.11 - (clear ? 0 : 16);
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 18 ? best : null;
  }

  // ---------- goal ----------
  function combatGoal() {
    const cands = [];
    for (let ring = 0; ring < 3; ring++) {
      const R = 72 + ring * 70;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase + ring * 0.39;
        cands.push({ x: me.x + Math.cos(a) * R, y: me.y + Math.sin(a) * R });
      }
    }
    if (primary) {
      const R = primary.hp <= dmg * 2 ? 165 : 215;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.5;
        cands.push({ x: primary.x + Math.cos(a) * R, y: primary.y + Math.sin(a) * R });
      }
    }
    cands.push({ x: me.x + (zone.x - me.x) * 0.35, y: me.y + (zone.y - me.y) * 0.35 });
    cands.push({ x: me.x, y: me.y, hold: true });
    if (memory.goal && memory.goalKind === 'combat') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });

    let best = null, bs2 = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 9;
      if (c.hold) s += 6;
      if (s > bs2) { bs2 = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let goal, kind;
  if (zOn && zdMe > zone.radius - 45) {
    const k = Math.max(0, safeR * 0.7) / Math.max(1, zdMe);
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
  } else {
    const pg = pickupGoal();
    if (pg) {
      goal = { x: pg.x, y: pg.y }; kind = 'pickup';
      memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
    } else if (tick - memory.goalTick >= 8 || !memory.goal || memory.goalKind === 'zone') {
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
    const mudK = 1 / (arena.tiles.mudSpeedScale || 0.55);
    const boostK = 1 / (arena.tiles.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === 1 || v === 2) { base[i] = Infinity; continue; }
        let c0 = v === 3 ? mudK : (v === 4 ? boostK : 1);
        let adj = 0;
        if (c === 0 || c === cols - 1 || r === 0 || r === rows - 1) adj++;
        if (c > 0 && (g[r][c - 1] === 1 || g[r][c - 1] === 2)) adj++;
        if (c < cols - 1 && (g[r][c + 1] === 1 || g[r][c + 1] === 2)) adj++;
        if (r > 0 && (g[r - 1][c] === 1 || g[r - 1][c] === 2)) adj++;
        if (r < rows - 1 && (g[r + 1][c] === 1 || g[r + 1][c] === 2)) adj++;
        c0 += adj * 0.22;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 26;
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
          if (dr && dc && (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc]))) continue;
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
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 10)) return { x: goal.x, y: goal.y };
    if (myI < 0 || !isFinite(field[myI])) {
      const o = nearestOpen(me.x, me.y);
      return { x: cxOf(o), y: cyOf(o) };
    }
    const path = [];
    let cur = myI;
    for (let k = 0; k < 20; k++) {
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
      if (losXY(me.x, me.y, px, py, 14, 10)) return { x: px, y: py };
    }
    if (path.length) return { x: cxOf(path[0]), y: cyOf(path[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- bullet prediction & committed dodge ----------
  let urgent = 0, dodgeVec = null;
  const threatR = myR + 3 + 15;
  let pick = null;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 420) continue;
    let bx = b.x, by = b.y, bvx = b.vx, bvy = b.vy, bounce = b.bounces || 0;
    const maxB = (b.maxBounces != null ? b.maxBounces : rules.bounces);
    let bt = 0, bestD = Infinity, bestT = 0, bestX = bx, bestY = by, bestVX = bvx, bestVY = bvy;
    const step = 1 / 60;
    for (let s = 0; s < 54; s++) {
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
      const mx = me.x + (me.vx || 0) * bt * 0.55, my = me.y + (me.vy || 0) * bt * 0.55;
      const d = hyp(bx - mx, by - my);
      if (d < bestD) { bestD = d; bestT = bt; bestX = bx; bestY = by; bestVX = bvx; bestVY = bvy; }
      if (bt > 0.9) break;
    }
    if (bestD > threatR || bestT > 0.62) continue;
    const urgency = clamp(1 - bestT / 0.65, 0, 1) * clamp(1 - bestD / threatR, 0, 1);
    if (!pick || urgency > pick.u) pick = { u: urgency, t: bestT, d: bestD, x: bestX, y: bestY, vx: bestVX, vy: bestVY };
  }

  if (pick && pick.t < 0.55 && pick.d < myR + 13) {
    urgent = 1;
    const sig = Math.round(pick.vx) + ',' + Math.round(pick.vy);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pick.vx, pick.vy) || 1;
      let px = -pick.vy / vl, py = pick.vx / vl;
      let bestSide = null, bestVal = -1e9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ox = px * sgn, oy = py * sgn;
        let v = 0;
        if (!solidXY(me.x + ox * 40, me.y + oy * 40)) v += 40; else v -= 70;
        if (!solidXY(me.x + ox * 76, me.y + oy * 76)) v += 22; else v -= 30;
        const nx = me.x + ox * 62, ny = me.y + oy * 62;
        if (zOn) v -= Math.max(0, hyp(nx - zone.x, ny - zone.y) - (zone.radius - zoneKeep)) * 1.4;
        for (const f of foes) {
          if (f.d < 200) v -= (hyp(nx - f.e.x, ny - f.e.y) < f.d ? 14 : -8);
        }
        if (v > bestVal) { bestVal = v; bestSide = { x: ox, y: oy }; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 6, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0, throttleCap = 1;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  if (!urgent && dGoal < 50 && kind !== 'zone' && kind !== 'pickup') {
    if (tick - memory.strafeTick > 44) { memory.strafe = -memory.strafe; memory.strafeTick = tick; }
    let sx, sy;
    if (primary && pDist > 1) {
      const rx = (me.x - primary.x) / pDist, ry = (me.y - primary.y) / pDist;
      sx = -ry * memory.strafe; sy = rx * memory.strafe;
    } else {
      const a = memory.phase + tick * 0.012;
      sx = Math.cos(a); sy = Math.sin(a);
    }
    const nx = me.x + sx * 58, ny = me.y + sy * 58;
    const zok = !zOn || hyp(nx - zone.x, ny - zone.y) < zone.radius - zoneKeep;
    if (!solidXY(me.x + sx * 38, me.y + sy * 38) && !solidXY(nx, ny) && zok) {
      dx = sx; dy = sy; throttleCap = 0.5;
    } else {
      memory.strafe = -memory.strafe; memory.strafeTick = tick;
      throttleCap = 0.28;
    }
  }

  if (zOn) {
    const margin = zone.radius - zdMe;
    if (margin < 70) {
      const w = clamp((70 - margin) / 70, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zdMe);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  for (const f of foes) {
    if (f.d < 76 && f.d > 0.5) {
      const w = (76 - f.d) / 76 * 1.3;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.2 + dx * 0.2; dy = dodgeVec.y * 2.2 + dy * 0.2; throttleCap = 1; }

  const dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  // ---------- drive ----------
  const want = Math.atan2(dy, dx);
  const diff = norm(want - me.angle);
  let move, turn;
  const revThresh = memory.moveSign < 0 ? 1.6 : 2.0;
  if (Math.abs(diff) > revThresh) {
    move = -1; turn = clamp(norm(diff + Math.PI) * 2.4, -1, 1); memory.moveSign = -1;
  } else {
    move = clamp(Math.cos(diff) * 1.25, 0.26, 1);
    turn = clamp(diff * 2.6, -1, 1); memory.moveSign = 1;
  }
  if (move > 0) {
    move = Math.min(move, throttleCap);
    const ax = me.x + Math.cos(me.angle) * 30, ay = me.y + Math.sin(me.angle) * 30;
    if (solidXY(ax, ay)) { move = Math.min(move, 0.3); turn = clamp(turn + (turn >= 0 ? 0.5 : -0.5), -1, 1); }
  }

  if (tick - memory.lastPos.tick >= 20) {
    const moved = hyp(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 7 && tick > 40) {
      memory.stuckUntil = tick + 24;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalTick = -999; memory.fieldTick = -999;
    }
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) { move = -1; turn = memory.stuckTurn; }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let T = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = t.x + v.x * T * scale; py2 = t.y + v.y * T * scale;
      px2 = clamp(px2, 6, arena.width - 6); py2 = clamp(py2, 6, arena.height - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        T *= 0.6;
        px2 = clamp(t.x + v.x * T * scale, 6, arena.width - 6);
        py2 = clamp(t.y + v.y * T * scale, 6, arena.height - 6);
      }
      if (solidXY(px2, py2)) { px2 = t.x; py2 = t.y; T = hyp(px2 - me.x, py2 - me.y) / bs + delay; break; }
      const nt = hyp(px2 - me.x, py2 - me.y) / bs + delay;
      if (Math.abs(nt - T) < 0.008) { T = nt; break; }
      T = nt;
    }
    return { x: px2, y: py2, t: T };
  }

  function steelFaces() {
    if (memory.faces && tick - memory.faceTick < 40) return memory.faces;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== 1) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 360) continue;
        if (c > 0 && g[r][c - 1] !== 1 && g[r][c - 1] !== 2) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && g[r][c + 1] !== 1 && g[r][c + 1] !== 2) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && g[r - 1][c] !== 1 && g[r - 1][c] !== 2) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && g[r + 1][c] !== 1 && g[r + 1][c] !== 2) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
    const W = arena.width, Hh = arena.height;
    let best = null;
    const tryFace = (a, v, lo, hi, side) => {
      const mx = a === 0 ? 2 * v - px2 : px2;
      const my = a === 1 ? 2 * v - py2 : py2;
      const ddx = mx - me.x, ddy = my - me.y;
      if (side !== 0) {
        const ms = a === 0 ? me.x - v : me.y - v;
        const ps = a === 0 ? px2 - v : py2 - v;
        if (ms * ps <= 0) return;
        if ((ms > 0 ? 1 : -1) !== side) return;
      }
      let t;
      if (a === 0) { if (Math.abs(ddx) < 1e-6) return; t = (v - me.x) / ddx; }
      else { if (Math.abs(ddy) < 1e-6) return; t = (v - me.y) / ddy; }
      if (t <= 0.06 || t >= 0.94) return;
      const ix = me.x + ddx * t, iy = me.y + ddy * t;
      if (a === 0) { if (iy < lo + 2 || iy > hi - 2) return; }
      else { if (ix < lo + 2 || ix > hi - 2) return; }
      const total = hyp(ix - me.x, iy - me.y) + hyp(px2 - ix, py2 - iy);
      if (total > 760) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 3, 9)) return;
      if (!losXY(jx, jy, px2, py2, 3, 9)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, 3, 0, Hh, 0);
    tryFace(0, W - 3, 0, Hh, 0);
    tryFace(1, 3, 0, W, 0);
    tryFace(1, Hh - 3, 0, W, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = me.turretAngle || 0, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - (me.turretAngle || 0))) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + 3), oy = me.y + Math.sin(ang) * (myR + 3);
    const direct = losXY(ox, oy, sol.x, sol.y, 3, 8);
    let mode = direct ? 'direct' : null;
    let flight = hyp(sol.x - me.x, sol.y - me.y) / bs;
    const ready = (me.cooldown || 0) <= 0.03;

    if (!direct && rules.bounces >= 1 && pDist < 460 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 380 && primary.hp <= dmg * 2) {
      const d0 = Math.max(1, hyp(primary.x - me.x, primary.y - me.y));
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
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
    if (mode && ready) {
      const dd = Math.max(40, hyp(primary.x - me.x, primary.y - me.y));
      const allow = Math.atan2(((primary.radius || 18) + 2) * 0.85, dd);
      const cur = me.turretAngle || 0;
      const stepMax = turretRate * dt;
      const after = cur + clamp(norm(ang - cur), -stepMax, stepMax);
      const residual = Math.abs(norm(ang - after));
      if (residual < allow) { fire = true; shotEta = flight; shotTarget = primary; }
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
    } else if (!memory.taunted && tick > 400 && foes.some(f => f.e.botId === 'gpt-6-2-sol' && f.d < 320)) {
      say = 'sol，两发的账我来收';
      memory.taunted = true; memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 0.9 && !memory.finalSaid) {
      say = '弹' + st.fired + '中' + st.hits + '圈' + Math.round(st.zone);
      memory.finalSaid = true; memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 900) {
      say = '弹' + st.fired + '中' + st.hits + '伤' + Math.round(memory.prevHp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
