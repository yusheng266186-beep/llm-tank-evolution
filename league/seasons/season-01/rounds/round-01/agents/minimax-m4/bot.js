const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  // 安全区先声明，避免 TDZ
  const zone = state.zone && state.zone.active
    ? state.zone
    : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgt = null;
    memory.tgtId = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad) / ts), c1 = Math.floor((x + rad) / ts);
    const r0 = Math.floor((y - rad) / ts), r1 = Math.floor((y + rad) / ts);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solid(r, c)) continue;
        const nx = clamp(x, c * ts, c * ts + ts), ny = clamp(y, r * ts, r * ts + ts);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < rad * rad) return false;
      }
    }
    return true;
  }

  function walkable(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!circleFree(x0 + dx * t, y0 + dy * t, R - 1)) return false;
    }
    return true;
  }

  // t: 0 通畅, 1 砖, 2 钢/边界
  function scanRay(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 6; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return { t: 2, d };
      const v = grid[r][c];
      if (v === 1) return { t: 2, d };
      if (v === 2) {
        if (acc && acc.indexOf(r * cols + c) < 0) acc.push(r * cols + c);
        return { t: 1, d };
      }
    }
    return { t: 0, d: maxD };
  }

  function shotInfo(x0, y0, ang, dist) {
    const bricks = [];
    const c = scanRay(x0, y0, ang, dist + 12, bricks);
    if (c.t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scanRay(x0 + px, y0 + py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    if (scanRay(x0 - px, y0 - py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    let hp = 0;
    for (const k of bricks) {
      const br = (k / cols) | 0, bc = k % cols;
      hp += dur ? (dur[br][bc] || 1) : 1;
    }
    return { ok: true, steel: false, bricks, hp };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotInfo(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

  function nearestFree(r, c) {
    if (!solid(r, c)) return [r, c];
    for (let rad = 1; rad < 8; rad++) {
      let best = null, bd = 1e9;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          if (solid(rr, cc)) continue;
          const d = dr * dr + dc * dc;
          if (d < bd) { bd = d; best = [rr, cc]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  const gA = memory.g, fA = memory.f, came = memory.came, st = memory.st;

  function astar(sr, sc0, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc0, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 900) {
      let bi = 0, bf = fA[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fA[open[i]];
        if (f < bf) { bf = f; bi = i; }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) { found = true; break; }
      st[cur] = 2;
      const cr = (cur / cols) | 0, cc = cur % cols;
      for (let k = 0; k < 8; k++) {
        const dr = D8[k][0], dc = D8[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + D8[k][2] * mult;
        if (st[ni] === 0 || ng < gA[ni]) {
          gA[ni] = ng;
          came[ni] = cur;
          st[ni] = 1;
          const ddx = Math.abs(nr - gr), ddy = Math.abs(nc - gc);
          fA[ni] = ng + Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
          open.push(ni);
        }
      }
    }
    if (!found) return null;
    const path = [];
    let cur = goal;
    while (cur !== -1 && cur !== start) {
      path.push({ x: (cur % cols) * ts + ts / 2, y: ((cur / cols) | 0) * ts + ts / 2 });
      cur = came[cur];
    }
    path.reverse();
    return path;
  }

  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y / ts), 0, rows - 1);
    const gc = clamp(Math.floor(goal.x / ts), 0, cols - 1);
    const tg = nearestFree(gr, gc);
    if (!tg) return { x: 0, y: 0, d: 0 };
    if (!memory.path || memory.pgr !== tg[0] || memory.pgc !== tg[1] || tick - memory.pathT > 18) {
      const sr = clamp(Math.floor(me.y / ts), 0, rows - 1);
      const sc0 = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, sc0, tg[0], tg[1]);
      memory.pgr = tg[0];
      memory.pgc = tg[1];
      memory.pathT = tick;
    }
    const p = memory.path;
    let wx = goal.x, wy = goal.y;
    if (p && p.length) {
      let idx = 0;
      const lim = Math.min(p.length - 1, 7);
      for (let i = lim; i >= 1; i--) {
        if (walkable(me.x, me.y, p[i].x, p[i].y)) { idx = i; break; }
      }
      wx = p[idx].x;
      wy = p[idx].y;
      if (idx === p.length - 1 && walkable(me.x, me.y, goal.x, goal.y)) { wx = goal.x; wy = goal.y; }
    }
    const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
    if (d < 1) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  // ---------- 目标选择 ----------
  if (memory.tgt && !enemies.some((e) => e.id === memory.tgt.id)) memory.tgtT = -999;
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.6 + (100 - e.hp) * 1.2;
      if ((e.shield || 0) > 0) s -= 70;
      if (d < 240) s += 35;
      if (e.hp <= 28) s += 110;
      if ((e.flash || 0) > 0 || (e.hit || 0) > 0) s += 30;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) s += 40;
      if (e.id === memory.tgtId) s += 40;
      if (losClear(me.x, me.y, e.x, e.y)) s += 120;
      const ta = Math.atan2(me.y - e.y, me.x - e.x);
      if (Math.abs(wrap(ta - (e.turretAngle || 0))) < 0.25 && (e.cooldown || 0) < 0.3) s += 25;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 230 : 195;
    if (me.hp < 45) p = Math.min(p, 185);
    if ((me.shield || 0) > 0) p -= 15;
    return p;
  }

  function wallAdj(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (solid(r + dr, c + dc)) n++;
      }
    }
    return n / 8;
  }

  // ---------- 站位评估 ----------
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 200) crowd += (200 - d) * 0.3;
        }
        let s = -Math.abs(de - pref) * 0.8 - crowd - Math.hypot(x - me.x, y - me.y) * 0.3;
        if (de < 120) s -= (120 - de) * 2.0;
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 10;
        s -= wallAdj(x, y) * 22;
        if (x < 50 || x > A.width - 50 || y < 50 || y > A.height - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        if (cd > 0.4) bonus += los ? -8 : 26;
        else bonus += los ? 70 : -40;
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = (me.shield || 0) > 0 ? 20 : 130;
      else if (p.type === 'heal') val = me.hp < 50 ? 150 : me.hp < 75 ? 90 : 10;
      else val = (me.rapid || 0) > 0 ? 15 : 75;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：威胁弹 + 16 方向候选 ----------
  const threats = [];
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const tca = (rx * b.vx + ry * b.vy) / (sp * sp);
    if (tca < -0.05 || tca > 1.1) continue;
    const miss = Math.hypot(b.x + b.vx * tca - me.x, b.y + b.vy * tca - me.y);
    if (miss > R + 3 + 22) continue;
    threats.push(b);
  }

  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      let pen = 0, blocked = false, ex = me.x, ey = me.y;
      for (let k = 1; k <= 5; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!circleFree(nx, ny, R)) { blocked = true; break; }
        ex = nx; ey = ny;
        for (const b of threats) {
          const d = Math.hypot(b.x + b.vx * t - nx, b.y + b.vy * t - ny);
          const lim = R + 3 + 6;
          if (d < lim) pen += ((lim - d) * 30) / (0.6 + t);
        }
      }
      if (blocked) pen += 25;
      if (Math.hypot(ex - zone.x, ey - zone.y) > zone.radius - 15) pen += 60;
      let s = -pen + (ux * dir.x + uy * dir.y) * 22;
      if (!circleFree(me.x + ux * 60, me.y + uy * 60, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - zone.y);
      wantY = me.x - zone.x;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘（带前进/倒车滞回） ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.95) rev = true;
  else if (Math.abs(diff) < 1.55) rev = false;
  memory.rev = rev;
  let move, turn;
  if (!rev) {
    move = Math.max(0.4, Math.cos(diff));
    turn = clamp(diff * 3.2, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3.2, -1, 1);
  }

  // ---------- 脱困（只在真堵且航向稳定时触发） ----------
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escMove = blockedF ? -1 : 1;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
  if (tick < memory.escUntil) {
    move = memory.escMove * 0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  function solveShot(e) {
    const tvx = e.vx || 0, tvy = e.vy || 0;
    const tsp = Math.hypot(tvx, tvy);
    const d0 = Math.hypot(e.x - me.x, e.y - me.y);
    let tt = d0 / BS, sx = e.x, sy = e.y;
    for (let i = 0; i < 6; i++) {
      sx = e.x + tvx * tt;
      sy = e.y + tvy * tt;
      tt = Math.hypot(sx - me.x, sy - me.y) / BS;
    }
    const maxT = tsp < 30 ? 1.7 : 0.95;
    const tries = [{ x: sx, y: sy, t: tt }];
    if (tsp >= 30) tries.push({ x: e.x, y: e.y, t: d0 / BS });
    for (const c of tries) {
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d > 640 || c.t > maxT) continue;
      const a = Math.atan2(c.y - me.y, c.x - me.x);
      const info = shotInfo(me.x, me.y, a, d);
      let ok = info.ok;
      if (!ok && !info.steel && info.bricks.length <= 2 && info.hp <= 3 && d < 300 && me.hp > 30) ok = true;
      if (ok) return { a, d, sx, sy };
    }
    return null;
  }

  let aimAngle = me.turretAngle, fire = false;
  if (enemies.length) {
    let sol = tgt ? solveShot(tgt) : null;
    if (!sol) {
      const sorted = enemies.slice().sort((p, q) =>
        Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y));
      for (let i = 0; i < Math.min(3, sorted.length); i++) {
        if (sorted[i] === tgt) continue;
        sol = solveShot(sorted[i]);
        if (sol) break;
      }
    }
    if (sol) {
      aimAngle = sol.a;
      const err = Math.abs(wrap(sol.a - me.turretAngle));
      const tol = clamp(10 / Math.max(40, sol.d), 0.03, 0.09);
      if (cd <= 0.02 && err < tol) fire = true;
    } else if (tgt) {
      aimAngle = Math.atan2(tgt.y - me.y, tgt.x - me.x);
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '带炮进圈，残血不停火';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，继续开火';
  }

  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
