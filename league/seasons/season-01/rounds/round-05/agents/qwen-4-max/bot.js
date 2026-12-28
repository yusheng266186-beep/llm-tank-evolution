function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const AW = arena.width, AH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hR = hillOn ? hill.radius : 0;
  const hcx = hillOn ? hill.x : AW * 0.5, hcy = hillOn ? hill.y : AH * 0.5;
  const hillLimit = hillOn ? Math.max(14, hR - 16) : 0;
  const ringR = hillOn ? hR * 0.58 : 0;
  const hillDist = p => hyp(p.x - hcx, p.y - hcy);

  const zone = state.zone || { active: false, x: AW / 2, y: AH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(24, zone.radius - (zone.radius > 140 ? 30 : 12));
  const ff = !!rules.friendlyFire;
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 &&
    !(e.team != null && me.team != null && e.team === me.team && !ff));
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const bs = rules.bulletSpeed || 360, dmg = rules.damage || 14;
  const myR = me.radius || C.tankRadius || 18, bR = C.bulletRadius || 3;
  const turretRate = C.turretTurnRate || 6.5, maxB = rules.bounces || 0;
  const bounceBonus = MC.ricochetDamageBonus || 0;
  const spd = rules.tankSpeed || 105;
  const timeLeft = sc.timeLeftSec;

  let myScore = 0, foeScore = 0;
  if (hillOn && hill.teamScores) {
    for (const t in hill.teamScores) {
      const v = hill.teamScores[t] || 0;
      if (t === me.team) myScore = v; else if (v > foeScore) foeScore = v;
    }
  }
  const targetScore = hill.targetScore || MC.targetScore || 100;
  const closing = hillOn && myScore >= targetScore - 30 && !hill.contested;
  const mustContest = hillOn && foeScore >= targetScore - 26;
  const shiftSoon = hillOn && hill.nextShiftTick != null && hill.nextShiftTick - tick < 130 && hill.nextShiftTick > tick;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999;
    memory.goal = null; memory.goalUntil = -1; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, hillSec: 0 };
    memory.progPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1; memory.signUntil = -1;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.headX = null; memory.headY = null;
    memory.hx = null; memory.hy = null; memory.shiftAt = 0;
    memory.wasIn = false;
  }
  if (hillOn && (memory.hx == null || Math.abs(memory.hx - hcx) > 3 || Math.abs(memory.hy - hcy) > 3)) {
    const moved = memory.hx != null;
    memory.hx = hcx; memory.hy = hcy;
    memory.goal = null; memory.goalUntil = -1; memory.fieldTick = -999;
    if (moved) memory.shiftAt = tick;
  }

  // ---------- grid ----------
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== T.steel && v !== T.brick; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const tileXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? T.steel : valIdx(i); };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };
  const durOf = i => {
    const dr = arena.durability && arena.durability[(i / cols) | 0];
    const d = dr ? dr[i % cols] : 0;
    return d > 0 ? d : (T.brickMaxHp || 3);
  };

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 14;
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
    for (let rad = 1; rad <= 9; rad++) {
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

  // ---------- history ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick };
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(q => q.id === e.id && tick >= q.tick - 3 && tick <= q.hit + 26);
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
  const dHillMe = hillOn ? hillDist(me) : 0;
  const iInHill = hillOn && dHillMe <= hR;
  if (iInHill) memory.stats.hillSec += dt;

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

  // ---------- threats ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - bearing));
    const los = d < 700 ? losXY(e.x, e.y, me.x, me.y, 2, 18) : false;
    const threat = los ? clamp(1 - d / 700, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    const inHill = hillOn && hyp(e.x - hcx, e.y - hcy) <= hR + (e.radius || 18) * 0.4;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat, inHill: inHill });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);

  function allyFocus(e) {
    let n = 0;
    for (const a of allies) {
      const d = hyp(e.x - a.x, e.y - a.y);
      if (d > 520) continue;
      const ang = Math.atan2(e.y - a.y, e.x - a.x);
      const ta = a.turretAngle != null ? a.turretAngle : a.angle || 0;
      if (Math.abs(norm(ang - ta)) < 0.24) n++;
    }
    return n;
  }

  // ---------- target ----------
  const ready = (me.cooldown || 0) <= 0.03;
  const curTurret = me.turretAngle != null ? me.turretAngle : (me.angle || 0);
  let primary = null, pScore = -1e9, pLos = false, pDist = 0, pInHill = false;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 780) continue;
    const h = H[e.id], err = h ? h.err : 0;
    let s = 72 - d * 0.05;
    if (f.inHill) s += 112;
    s += (maxHp - e.hp) * 0.35;
    if (e.hp <= dmg) s += 165; else if (e.hp <= dmg * 2) s += 72;
    s += f.los ? 55 : -40;
    if ((e.shield || 0) > 0) s -= 34;
    s -= err * 20;
    s += f.off > 1.0 ? 12 : (f.off < 0.3 ? -8 : 0);
    const align = Math.abs(norm(Math.atan2(e.y - me.y, e.x - me.x) - curTurret));
    s += clamp(1 - align / 0.55, 0, 1) * (ready ? 26 : 12);
    s += Math.min(2, allyFocus(e)) * 22;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 13;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; pInHill = f.inHill; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  const watch = foes.slice(0, 6);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  // ---------- posture ----------
  const pR = primary ? (primary.radius || 18) : 18;
  const hurt = me.hp < maxHp * 0.5;
  const critical = me.hp <= maxHp * 0.3;
  let standWant = 175, standMin = 95;
  if (hurt && !mustContest) { standWant = 210; standMin = 130; }
  if (critical && !mustContest) { standWant = 250; standMin = 158; }
  const killShot = primary && primary.hp <= dmg && (primary.shield || 0) <= 0;
  if (killShot && me.hp > maxHp * 0.4) { standWant = Math.min(standWant, 132); standMin = Math.min(standMin, 84); }
  const expoW = critical ? 2.0 : (hurt ? 1.55 : 1.12);
  const hillBonus = mustContest ? 400 : (closing ? 320 : 260);

  // ---------- bullets ----------
  function bulletClosest(b, tx, ty, tvx, tvy, horizon) {
    let bx = b.x, by = b.y, vx = b.vx, vy = b.vy, bounce = b.bounces || 0;
    const lim = (b.maxBounces != null ? b.maxBounces : maxB);
    const step = 1 / 60;
    let t = 0;
    let best = { d: Infinity, t: 0, x: bx, y: by, vx: vx, vy: vy };
    for (let s = 0; s < 52; s++) {
      const nx = bx + vx * step, ny = by + vy * step;
      let hxf = false, hyf = false, brick = false;
      if (nx < bR || nx > AW - bR) hxf = true;
      else { const v = tileXY(nx, by); if (v === T.steel) hxf = true; else if (v === T.brick) { hxf = true; brick = true; } }
      if (ny < bR || ny > AH - bR) hyf = true;
      else { const v = tileXY(bx, ny); if (v === T.steel) hyf = true; else if (v === T.brick) { hyf = true; brick = true; } }
      if (hxf || hyf) {
        if (brick) break;
        if (bounce >= lim) break;
        bounce++;
        if (hxf) vx = -vx;
        if (hyf) vy = -vy;
        if (!hxf && !hyf) vy = -vy;
        continue;
      }
      bx = nx; by = ny; t += step;
      const mx = tx + tvx * t, my = ty + tvy * t;
      const d = hyp(bx - mx, by - my);
      if (d < best.d) best = { d: d, t: t, x: bx, y: by, vx: vx, vy: vy };
      if (t >= horizon) break;
    }
    return best;
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 330 * 330) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.85) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      if (hyp(x - cx, y - cy) < 32) r += 36 * (1 + (b.bounces || 0) * bounceBonus);
    }
    return r;
  }

  function allyBlocks(ang, dist) {
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (const a of allies) {
      const dx = a.x - me.x, dy = a.y - me.y;
      const proj = dx * cx + dy * cy;
      if (proj < myR || proj > dist) continue;
      if (Math.abs(-dx * cy + dy * cx) < (a.radius || 18) + bR + 2) return true;
    }
    return false;
  }

  // ---------- cost field from self ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (T.mudSpeedScale || 0.55);
    const boostK = 1 / (T.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === T.steel) { base[i] = Infinity; continue; }
        let c0;
        if (v === T.brick) c0 = 3 + durOf(i) * 2.6;
        else c0 = v === T.mud ? mudK : (v === T.boost ? boostK : 1);
        let adj = 0;
        if (c > 0 && !openIdx(i - 1)) adj++;
        if (c < cols - 1 && !openIdx(i + 1)) adj++;
        if (r > 0 && !openIdx(i - cols)) adj++;
        if (r < rows - 1 && !openIdx(i + cols)) adj++;
        c0 += adj * 0.18;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 26; else if (d > safeR) c0 += 6;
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
          const v = nr * cols + nc, cv = cost[v];
          if (!isFinite(cv)) continue;
          if (dr && dc && (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc]))) continue;
          const nd = du + cv * ((dr && dc) ? 1.4142 : 1);
          if (nd < dist[v] - 1e-9) { dist[v] = nd; push(v, nd); }
        }
      }
    }
    return dist;
  }

  let myIdx = idxOf(me.x, me.y);
  if (myIdx < 0 || !openIdx(myIdx)) myIdx = nearestOpen(me.x, me.y);
  if (!memory.field || tick - memory.fieldTick >= 6) {
    memory.field = dijkstra(buildBase(), myIdx);
    memory.fieldTick = tick;
  }
  const field = memory.field;
  const pathPx = i => (i >= 0 && isFinite(field[i])) ? field[i] * ts : Infinity;

  // ---------- position scoring ----------
  function scorePos(x, y, i) {
    if (x < 22 || y < 22 || x > AW - 22 || y > AH - 22) return -1e9;
    if (i < 0 || !openIdx(i)) return -1e9;
    const pc = pathPx(i);
    if (!isFinite(pc)) return -1e9;
    if (solidXY(x + 15, y) && solidXY(x - 15, y)) return -1e9;
    if (solidXY(x, y + 15) && solidXY(x, y - 15)) return -1e9;
    if (zOn && hyp(x - zone.x, y - zone.y) > safeR) return -1e9;

    let s = -pc * 0.10;
    const v = valIdx(i);
    if (v === T.mud) s -= 26;
    if (v === T.boost) s += 8;

    if (hillOn) {
      const dh = hyp(x - hcx, y - hcy);
      if (dh <= hR - 8) {
        s += hillBonus;
        s -= Math.abs(dh - ringR) * 0.12;
        if (dh > hillLimit) s -= (dh - hillLimit) * 2.4;
      } else {
        s -= (dh - hR) * 2.2 + 40;
      }
    }

    let exp = 0, nLos = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < standMin) s -= (standMin - d) * 0.9;
      if (d < pR + myR + 10) s -= 140;
      if (e === primary) {
        s -= Math.abs(d - standWant) * 0.12;
        if (d > standMin * 0.8 && d < standWant + 140 && losXY(x, y, e.x, e.y, 0, 20)) canShoot = true;
      }
      if (d > 570) continue;
      if (!losXY(x, y, e.x, e.y, 0, 20)) continue;
      nLos++;
      const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - Math.atan2(y - e.y, x - e.x)));
      let w = (off < 0.5 ? 1.6 : 1.0) * clamp(1 - d / 570, 0.12, 1) * 32;
      if (d < 150) w *= 1.6;
      if (hillOn && hyp(e.x - hcx, e.y - hcy) > hR && mustContest) w *= 0.7;
      exp += w;
    }
    if (canShoot) s += 55;
    s -= exp * expoW;
    s -= Math.max(0, nLos - 3) * 10;

    let dAlly = Infinity;
    for (const a of allies) {
      const d = hyp(x - a.x, y - a.y);
      if (d < dAlly) dAlly = d;
      if (d < 44) s -= (44 - d) * 0.9;
    }
    if (isFinite(dAlly)) {
      s += 18 * clamp(1 - Math.abs(dAlly - 92) / 115, 0, 1);
      s -= Math.max(0, dAlly - 240) * 0.12;
    }

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    s += Math.min(cover, 2) * 6;
    if (cover >= 3) s -= 24;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      const pi = idxOf(p.x, p.y);
      if (pi < 0 || !openIdx(pi)) continue;
      const pc = pathPx(pi);
      if (!isFinite(pc)) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      const pInHill = hillOn && hyp(p.x - hcx, p.y - hcy) <= hR - 6;
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > safeR) continue;
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > maxHp * (pInHill ? 0.88 : 0.6)) continue;
        if (pc > (critical ? 560 : 420)) continue;
        val = 70 + Math.min(50, maxHp - me.hp) * (critical ? 2.6 : 1.4);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (!pInHill && pc > 240) continue;
        val = 52 + (hurt ? 24 : 0);
      } else if (p.type === 'rapid') {
        if ((me.rapid || 0) > 2 || me.hp < maxHp * 0.45) continue;
        if (!pInHill && pc > 220) continue;
        val = 54;
      } else continue;

      if (hillOn && !pInHill) {
        if (closing && me.hp > maxHp * 0.35) continue;
        if (mustContest) val -= 70;
        const detour = pc + hyp(p.x - hcx, p.y - hcy) - dHillMe;
        if (detour > 130 && !critical) continue;
        val -= detour * 0.26;
      }
      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 60 && ed < 150) { contested = true; break; }
      }
      if (contested && me.hp > maxHp * 0.32) val *= 0.5;
      const v = val - pc * 0.12;
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 26 ? best : null;
  }

  // ---------- goal selection ----------
  function hillGoal() {
    const cands = [];
    const c0 = clamp(Math.floor((hcx - hR) / ts), 0, cols - 1), c1 = clamp(Math.floor((hcx + hR) / ts), 0, cols - 1);
    const r0 = clamp(Math.floor((hcy - hR) / ts), 0, rows - 1), r1 = clamp(Math.floor((hcy + hR) / ts), 0, rows - 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (!openIdx(i)) continue;
        const x = cxOf(i), y = cyOf(i);
        if (hyp(x - hcx, y - hcy) > hR - 6) continue;
        cands.push({ x: x, y: y, i: i });
      }
    }
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU;
      for (let q = 0; q < 2; q++) {
        const rr = q ? hR * 0.74 : hR * 0.40;
        const x = hcx + Math.cos(a) * rr, y = hcy + Math.sin(a) * rr;
        const i = idxOf(x, y);
        if (i < 0 || !openIdx(i)) continue;
        cands.push({ x: x, y: y, i: i });
      }
    }
    if (memory.goal && memory.goalKind === 'hill') {
      const i = idxOf(memory.goal.x, memory.goal.y);
      if (i >= 0) cands.push({ x: memory.goal.x, y: memory.goal.y, i: i, old: true });
    }
    const mi = idxOf(me.x, me.y);
    if (mi >= 0 && openIdx(mi) && dHillMe <= hillLimit) cands.push({ x: me.x, y: me.y, i: mi, hold: true });

    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y, c.i);
      if (s <= -1e8) continue;
      if (c.old) s += 14;
      if (c.hold) s += 8;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    if (!best) {
      let fb = null, fv = 1e9;
      for (let i = 0; i < N; i++) {
        if (!openIdx(i) || !isFinite(field[i])) continue;
        const v = field[i] * ts * 0.35 + hyp(cxOf(i) - hcx, cyOf(i) - hcy);
        if (v < fv) { fv = v; fb = i; }
      }
      if (fb != null) best = { x: cxOf(fb), y: cyOf(fb), i: fb };
    }
    return best;
  }

  function combatGoal() {
    const cands = [];
    if (primary) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU;
        const x = primary.x + Math.cos(a) * standWant, y = primary.y + Math.sin(a) * standWant;
        const i = idxOf(x, y);
        if (i >= 0) cands.push({ x: x, y: y, i: i });
      }
    }
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      const x = me.x + Math.cos(a) * 88, y = me.y + Math.sin(a) * 88;
      const i = idxOf(x, y);
      if (i >= 0) cands.push({ x: x, y: y, i: i });
    }
    const mi = idxOf(me.x, me.y);
    if (mi >= 0) cands.push({ x: me.x, y: me.y, i: mi, hold: true });
    if (memory.goal && memory.goalKind === 'combat') {
      const i = idxOf(memory.goal.x, memory.goal.y);
      if (i >= 0) cands.push({ x: memory.goal.x, y: memory.goal.y, i: i, old: true });
    }
    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y, c.i);
      if (s <= -1e8) continue;
      if (c.old) s += 12;
      if (c.hold) s += 6;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  function goalValid(gg) {
    if (!gg) return false;
    const i = idxOf(gg.x, gg.y);
    if (i < 0 || !openIdx(i) || !isFinite(field[i])) return false;
    if (zOn && hyp(gg.x - zone.x, gg.y - zone.y) > safeR) return false;
    if (hillOn && memory.goalKind === 'hill' && hyp(gg.x - hcx, gg.y - hcy) > hR - 4) return false;
    return true;
  }

  let goal, kind;
  const urgentZone = zOn && hyp(me.x - zone.x, me.y - zone.y) > zone.radius - 55;
  const pg = urgentZone ? null : pickupGoal();
  const holdLen = shiftSoon ? 6 : (hillOn ? 11 : 24);
  if (urgentZone) {
    const zd = Math.max(1, hyp(me.x - zone.x, me.y - zone.y));
    const k = Math.max(0, safeR * 0.6) / zd;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalUntil = tick + 6; memory.goalKind = kind;
  } else if (pg) {
    goal = { x: pg.x, y: pg.y }; kind = 'pickup';
    memory.goal = goal; memory.goalUntil = tick + 14; memory.goalKind = kind;
  } else if (tick >= memory.goalUntil || !goalValid(memory.goal) || memory.goalKind === 'zone') {
    let cg = hillOn ? hillGoal() : combatGoal();
    if (!cg) cg = combatGoal();
    if (cg) {
      goal = { x: cg.x, y: cg.y };
      kind = hillOn ? 'hill' : 'combat';
      memory.goalUntil = tick + holdLen;
    } else {
      const i0 = nearestOpen(hcx, hcy);
      goal = { x: cxOf(i0), y: cyOf(i0) }; kind = 'idle';
      memory.goalUntil = tick + 18;
    }
    memory.goal = goal; memory.goalKind = kind;
  } else { goal = memory.goal; kind = memory.goalKind; }

  // ---------- path ----------
  let breakIdx = -1;
  function pathWaypoint() {
    const gi = nearestOpen(goal.x, goal.y);
    if (!isFinite(field[gi])) return { x: cxOf(gi), y: cyOf(gi) };
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };

    const rev = [];
    let cur = gi, guard = 0;
    while (field[cur] > 1e-9 && guard++ < 240) {
      rev.push(cur);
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
      cur = bi;
    }
    rev.reverse();
    const openPath = [];
    for (const i of rev) {
      if (!openIdx(i)) { breakIdx = i; break; }
      openPath.push(i);
    }
    if (breakIdx >= 0) {
      if (!openPath.length) return { x: me.x, y: me.y };
      const last = openPath[openPath.length - 1];
      return { x: cxOf(last), y: cyOf(last) };
    }
    for (let k = openPath.length - 1; k >= 0; k--) {
      const px = cxOf(openPath[k]), py = cyOf(openPath[k]);
      if (losXY(me.x, me.y, px, py, 14, 12)) {
        if (k === openPath.length - 1 && losXY(px, py, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };
        return { x: px, y: py };
      }
    }
    if (openPath.length) return { x: cxOf(openPath[0]), y: cyOf(openPath[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- dodge ----------
  let dodgeVec = null;
  const threatR = myR + bR + 7;
  let pickB = null, pickR = null, pickU = -1;
  const mvx = (me.vx || 0) * 0.8, mvy = (me.vy || 0) * 0.8;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 440) continue;
    const r = bulletClosest(b, me.x, me.y, mvx, mvy, 0.8);
    if (r.d > threatR || r.t > 0.74) continue;
    const u = clamp(1 - r.t / 0.78, 0, 1) * clamp(1 - r.d / threatR, 0, 1) * (1 + (b.bounces || 0) * bounceBonus);
    if (u > pickU) { pickU = u; pickB = b; pickR = r; }
  }
  if (pickB && pickR) {
    const sig = Math.round(pickR.vx / 22) + ',' + Math.round(pickR.vy / 22);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pickR.vx, pickR.vy) || 1;
      const px = -pickR.vy / vl, py = pickR.vx / vl;
      const ha = me.angle;
      const opts = [
        { x: px, y: py }, { x: -px, y: -py },
        { x: Math.cos(ha), y: Math.sin(ha) },
        { x: -Math.cos(ha), y: -Math.sin(ha) }
      ];
      const tt = clamp(pickR.t, 0.12, 0.6);
      let bestSide = opts[0], bestVal = -1e9;
      for (const o of opts) {
        const nx = me.x + o.x * spd * tt, ny = me.y + o.y * spd * tt;
        let v = hyp(nx - pickR.x, ny - pickR.y) * 1.6;
        const m30x = me.x + o.x * 30, m30y = me.y + o.y * 30;
        const m60x = me.x + o.x * 60, m60y = me.y + o.y * 60;
        if (solidXY(m30x, m30y)) v -= 150;
        if (solidXY(m60x, m60y)) v -= 60;
        const eDist = Math.min(nx, AW - nx, ny, AH - ny);
        if (eDist < 55) v -= (55 - eDist) * 1.4;
        if (hillOn) {
          const over = hyp(nx - hcx, ny - hcy) - hillLimit;
          if (over > 0) v -= over * (closing || mustContest ? 3.0 : 1.6);
        }
        if (zOn) v -= Math.max(0, hyp(nx - zone.x, ny - zone.y) - safeR) * 2.0;
        for (const f of foes) {
          const nd = hyp(nx - f.e.x, ny - f.e.y);
          if (nd < standMin) v -= (standMin - nd) * 0.7;
        }
        v -= bulletRiskAt(nx, ny) * 0.5;
        if (v > bestVal) { bestVal = v; bestSide = o; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 16, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  function blockedDir(ang, dist) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const px2 = -s, py2 = c;
    if (solidXY(me.x + c * dist, me.y + s * dist)) return true;
    if (solidXY(me.x + c * dist + px2 * 13, me.y + s * dist + py2 * 13)) return true;
    if (solidXY(me.x + c * dist - px2 * 13, me.y + s * dist - py2 * 13)) return true;
    return false;
  }

  let dx = 0, dy = 0;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  let orbiting = false;
  if (hillOn && kind === 'hill' && !dodgeVec && dGoal < 30 && dHillMe > 12 && me.hp > maxHp * 0.35) {
    const rx = (me.x - hcx) / dHillMe, ry = (me.y - hcy) / dHillMe;
    if (tick - (memory.orbitTick || -999) > 50) {
      const sA = scorePos(me.x - ry * 62, me.y + rx * 62, idxOf(me.x - ry * 62, me.y + rx * 62));
      const sB = scorePos(me.x + ry * 62, me.y - rx * 62, idxOf(me.x + ry * 62, me.y - rx * 62));
      memory.orbitSign = sA >= sB ? 1 : -1;
      memory.orbitTick = tick;
    }
    const radial = clamp((ringR - dHillMe) * 0.02, -0.7, 0.7);
    let tx = -ry * memory.orbitSign + rx * radial;
    let ty = rx * memory.orbitSign + ry * radial;
    let ta = Math.atan2(ty, tx);
    if (blockedDir(ta, 34)) {
      memory.orbitSign = -memory.orbitSign; memory.orbitTick = tick;
      tx = -ry * memory.orbitSign + rx * radial;
      ty = rx * memory.orbitSign + ry * radial;
      ta = Math.atan2(ty, tx);
    }
    const tl = hyp(tx, ty);
    if (tl > 0.01 && !blockedDir(ta, 26)) { dx = tx / tl; dy = ty / tl; orbiting = true; }
  }

  if (hillOn && !orbiting) {
    const over = dHillMe - hillLimit;
    if (over > -16) {
      const w = clamp((over + 16) / 40, 0, 1) * (over > 0 ? 4.4 : 1.7);
      const zl = Math.max(1, dHillMe);
      dx += (hcx - me.x) / zl * w; dy += (hcy - me.y) / zl * w;
    }
  }
  if (zOn) {
    const zd = hyp(me.x - zone.x, me.y - zone.y);
    const margin = zone.radius - zd;
    if (margin < 72) {
      const w = clamp((72 - margin) / 72, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zd);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  let nearestFoeD = Infinity;
  for (const f of foes) {
    if (f.d < nearestFoeD) nearestFoeD = f.d;
    const hard = myR + (f.e.radius || 18) + 12;
    if (f.d < hard && f.d > 0.5) {
      const w = (hard - f.d) / hard * 1.5;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  for (const a of allies) {
    const d = hyp(me.x - a.x, me.y - a.y);
    if (d < 34 && d > 0.5) {
      const w = (34 - d) / 34 * 0.7;
      dx += (me.x - a.x) / d * w; dy += (me.y - a.y) / d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.6 + dx * 0.16; dy = dodgeVec.y * 2.6 + dy * 0.16; }

  let dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  if (memory.headX == null) { memory.headX = dx; memory.headY = dy; }
  const hk = dodgeVec ? 0.78 : (urgentZone ? 0.55 : (orbiting ? 0.30 : 0.38));
  let hx = memory.headX * (1 - hk) + dx * hk;
  let hy = memory.headY * (1 - hk) + dy * hk;
  const hl = hyp(hx, hy);
  if (hl < 0.06) { hx = dx; hy = dy; } else { hx /= hl; hy /= hl; }
  memory.headX = hx; memory.headY = hy;

  // ---------- drive: forward first ----------
  const want = Math.atan2(hy, hx);
  const diff = norm(want - me.angle);
  const ad = Math.abs(diff);
  const aheadBlocked = blockedDir(me.angle, 32);
  const backBlocked = blockedDir(me.angle + Math.PI, 30);

  let wantSign = 1;
  if (aheadBlocked && !backBlocked) wantSign = -1;
  else if (!aheadBlocked && ad > 2.30 && nearestFoeD < 90) wantSign = -1;
  if (wantSign !== memory.driveSign && (aheadBlocked || backBlocked || tick >= memory.signUntil)) {
    memory.driveSign = wantSign;
    memory.signUntil = tick + (wantSign < 0 ? 22 : 40);
  }
  if (tick < memory.signUntil && !aheadBlocked && !backBlocked && memory.driveSign > 0) wantSign = 1;
  const sign = memory.driveSign;

  let move, turn;
  if (aheadBlocked && backBlocked) {
    move = 0; turn = clamp(diff * 3.0, -1, 1);
  } else if (sign > 0) {
    turn = clamp(diff * 2.8, -1, 1);
    move = ad > 1.05 ? 0.4 : 1;
    if (blockedDir(me.angle, 20)) { move = 0.4; turn = clamp(diff * 3.4, -1, 1); }
  } else {
    move = -1;
    turn = clamp(norm(diff + Math.PI) * 2.4, -1, 1);
    if (blockedDir(me.angle + Math.PI, 20)) move = -0.4;
  }
  if (orbiting && ad < 0.6) { move = 1; turn = clamp(diff * 2.2, -1, 1); }

  if (tick - memory.progPos.tick >= 45) {
    const moved = hyp(me.x - memory.progPos.x, me.y - memory.progPos.y);
    if (moved < 26 && tick > 60) {
      memory.stuckUntil = tick + 20;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalUntil = -1; memory.fieldTick = -999;
      memory.signUntil = -1;
      memory.headX = null; memory.headY = null;
      memory.orbitSign = -(memory.orbitSign || 1); memory.orbitTick = tick;
    }
    memory.progPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) {
    move = backBlocked ? 1 : -1;
    turn = memory.stuckTurn;
    memory.driveSign = move > 0 ? 1 : -1;
    memory.signUntil = memory.stuckUntil;
  }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let TT = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = clamp(t.x + v.x * TT * scale, 6, AW - 6);
      py2 = clamp(t.y + v.y * TT * scale, 6, AH - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        TT *= 0.6;
        px2 = clamp(t.x + v.x * TT * scale, 6, AW - 6);
        py2 = clamp(t.y + v.y * TT * scale, 6, AH - 6);
      }
      if (solidXY(px2, py2)) { px2 = t.x; py2 = t.y; TT = hyp(px2 - me.x, py2 - me.y) / bs + delay; break; }
      const nt = hyp(px2 - me.x, py2 - me.y) / bs + delay;
      if (Math.abs(nt - TT) < 0.008) { TT = nt; break; }
      TT = nt;
    }
    return { x: px2, y: py2, t: TT };
  }

  function steelFaces() {
    if (memory.faces && tick - memory.faceTick < 40) return memory.faces;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== T.steel) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 400) continue;
        if (c > 0 && openIdx(r * cols + c - 1)) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && openIdx(r * cols + c + 1)) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && openIdx((r - 1) * cols + c)) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && openIdx((r + 1) * cols + c)) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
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
      if (!losXY(me.x, me.y, jx, jy, 4, 10)) return;
      if (!losXY(jx, jy, px2, py2, 4, 10)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, bR, 0, AH, 0);
    tryFace(0, AW - bR, 0, AH, 0);
    tryFace(1, bR, 0, AW, 0);
    tryFace(1, AH - bR, 0, AW, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = curTurret, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - curTurret)) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + bR), oy = me.y + Math.sin(ang) * (myR + bR);
    const shotDist = hyp(sol.x - me.x, sol.y - me.y);
    const direct = pDist < 640 && losXY(ox, oy, sol.x, sol.y, 4, 9) && !allyBlocks(ang, shotDist);
    let mode = direct ? 'direct' : null;
    let flight = shotDist / bs;

    if (!direct && maxB >= 1 && pDist < 500 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b && !allyBlocks(b.ang, b.total)) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 360 && (primary.hp <= dmg * 2 || pInHill)) {
      const d0 = Math.max(1, pDist);
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === T.steel) break;
        if (v === T.brick) {
          if (durOf(ii) <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, pDist);
      let allow = Math.atan2(((primary.radius || 18) + bR) * 0.85, dd);
      if (killShot) allow *= 1.7;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      if (Math.abs(norm(ang - after)) < allow) { fire = true; shotEta = flight; shotTarget = primary; }
    }
  }

  if (!fire && breakIdx >= 0 && ready) {
    const bx = cxOf(breakIdx), by = cyOf(breakIdx);
    const bd = hyp(bx - me.x, by - me.y);
    if (bd < 330) {
      const ang = Math.atan2(by - me.y, bx - me.x);
      aimAngle = ang;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      if (Math.abs(norm(ang - after)) < 0.09 && !allyBlocks(ang, bd)) fire = true;
    }
  } else if (!primary && !fire && breakIdx < 0) {
    aimAngle = Math.atan2(hcy - me.y, hcx - me.x);
  }

  if (fire) {
    memory.stats.fired++;
    if (shotTarget) {
      memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
      if (memory.pending.length > 24) memory.pending.shift();
    }
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  const myHillPts = hillOn && hill.scores ? Math.round(hill.scores[me.botId] || 0) : 0;
  const alliesInHill = hillOn ? allies.filter(a => hyp(a.x - hcx, a.y - hcy) <= hR).length : 0;
  if (tick - memory.lastSay > 190) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '1收一个，下一位';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (memory.shiftAt && tick - memory.shiftAt < 30) {
      say = 'T转点，我跟上';
      memory.shiftAt = 0; memory.lastSay = tick;
    } else if (shiftSoon) {
      say = 'T两秒换点，收位';
      memory.lastSay = tick;
    } else if (mustContest && !iInHill) {
      say = '敌快满分，我进圈断';
      memory.lastSay = tick;
    } else if (critical && kind === 'pickup') {
      say = '3撤补，让包';
      memory.lastSay = tick;
    } else if (iInHill && hill.contested) {
      say = '1集火圈内';
      memory.lastSay = tick;
    } else if (iInHill && !hill.contested && myScore > 10) {
      say = '2独占守到底';
      memory.lastSay = tick;
    } else if (iInHill && alliesInHill === 0 && tick > 300) {
      say = '2我在圈，来援';
      memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 1.2) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts;
      memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 1200) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts + '血' + Math.round(me.hp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }
  memory.wasIn = iInHill;

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
