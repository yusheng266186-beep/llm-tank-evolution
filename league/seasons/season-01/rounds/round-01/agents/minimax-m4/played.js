const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  const BS = rules.bulletSpeed || 360;
  const R = me.radius || K.tankRadius;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const sc = state.scenario || {};

  // 安全区必须先于目标选择/站位评估声明，避免 TDZ
  const zone = state.zone && state.zone.active ? state.zone : { x: 560, y: 360, radius: 2000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(15, zone.radius - 50);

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
    memory.tgtId = null;
    memory.tgt = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.lastMove = 0;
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

  // 0 = 通畅, 1 = 砖, 2 = 钢/边界
  function scan(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 8; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return 2;
      const v = grid[r][c];
      if (v === 1) return 2;
      if (v === 2) {
        if (acc) {
          const k = r * cols + c;
          if (acc.indexOf(k) < 0) acc.push(k);
        }
        return 1;
      }
    }
    return 0;
  }

  function shotClear(x0, y0, ang, dist) {
    const bricks = [];
    const a = scan(x0, y0, ang, dist + 10, bricks);
    if (a === 2) return { ok: false, bricks, steel: true };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scan(x0 + px, y0 + py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    if (scan(x0 - px, y0 - py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    return { ok: true, bricks, steel: false };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotClear(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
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

  function astar(sr, sc, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 800) {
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
        const dr = DIRS[k][0], dc = DIRS[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + DIRS[k][2] * mult;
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
      const scc = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, scc, tg[0], tg[1]);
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
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.55 + (100 - e.hp) * 1.1;
      if (e.shield > 0) s -= 55;
      if (d < 260) s += 40;
      if (e.hp <= 28) s += 90;
      const ez = Math.hypot(e.x - zone.x, e.y - zone.y);
      if (ez > zone.radius) s += 45;
      if (e.id === memory.tgtId) s += 45;
      if (losClear(me.x, me.y, e.x, e.y)) s += 130;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 320 : 250;
    if (me.hp < 40) p += 80;
    else if (tgt && tgt.hp < 45 && me.hp > 60) p -= 60;
    if (me.shield > 0) p -= 30;
    return p;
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
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 230) crowd += (230 - d) * 0.25;
        }
        let s = -Math.abs(de - pref) * 0.7 - crowd - Math.hypot(x - me.x, y - me.y) * 0.28;
        if (de < 140) s -= (140 - de) * 1.6;
        if (grid[r][c] === 3) s -= 30;
        if (dz < safeR * 0.35) s += 12;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 30) s += 28;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(5, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        bonus += los ? 55 : -35;
        if (me.hp < 40 && !los) bonus += 30;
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
      if (p.type === 'shield') val = me.shield > 0 ? 20 : 120;
      else if (p.type === 'heal') val = me.hp < 50 ? 140 : me.hp < 80 ? 80 : 15;
      else val = me.rapid > 0 ? 15 : 70;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 10) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹 ----------
  let dodgeX = 0, dodgeY = 0, threatened = false;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < 1) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const t = (rx * b.vx + ry * b.vy) / sp2;
    if (t < 0 || t > 0.9) continue;
    const cx = b.x + b.vx * t - me.x, cy = b.y + b.vy * t - me.y;
    const d = Math.hypot(cx, cy);
    const danger = R + 3 + 9;
    if (d >= danger) continue;
    let px, py;
    if (d > 0.5) { px = -cx / d; py = -cy / d; }
    else { const s = Math.sqrt(sp2); px = -b.vy / s; py = b.vx / s; }
    const w = (danger - d) / danger + 0.4;
    if (!circleFree(me.x + px * 26, me.y + py * 26, R)) {
      if (circleFree(me.x - px * 26, me.y - py * 26, R)) { px = -px; py = -py; }
      else { px = 0; py = 0; }
    }
    dodgeX += px * w;
    dodgeY += py * w;
    threatened = true;
  }

  let vx = dir.x, vy = dir.y;
  if (threatened) { vx += dodgeX * 1.8; vy += dodgeY * 1.8; }
  let vm = Math.hypot(vx, vy);
  if (vm < 0.15) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      vx = -Math.sin(a) * memory.strafe;
      vy = Math.cos(a) * memory.strafe;
    } else {
      vx = -(me.y - zone.y);
      vy = me.x - zone.x;
    }
    const n = Math.hypot(vx, vy) || 1;
    vx /= n; vy /= n;
    if (!circleFree(me.x + vx * 30, me.y + vy * 30, R)) memory.strafe = -memory.strafe;
    vm = 1;
  }

  // ---------- 底盘 ----------
  let move = 0, turn = 0;
  const want = Math.atan2(vy, vx);
  const diff = wrap(want - me.angle);
  if (Math.abs(diff) <= 1.75) {
    move = Math.max(0.35, Math.cos(diff));
    turn = clamp(diff * 3, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3, -1, 1);
  }

  if (tick - memory.stuckT >= 20) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 8 && memory.lastMove > 0.3) {
      memory.escUntil = tick + 22;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
  }
  if (tick < memory.escUntil) {
    move = -0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (tgt) {
    const mx = me.x, my = me.y;
    let tt = Math.hypot(tgt.x - mx, tgt.y - my) / BS;
    let sx = tgt.x, sy = tgt.y;
    for (let i = 0; i < 5; i++) {
      sx = tgt.x + (tgt.vx || 0) * tt;
      sy = tgt.y + (tgt.vy || 0) * tt;
      tt = Math.hypot(sx - mx, sy - my) / BS;
    }
    const cand = [
      { x: sx, y: sy, lead: true },
      { x: tgt.x, y: tgt.y, lead: false }
    ];
    aimAngle = Math.atan2(sy - my, sx - mx);
    for (let i = 0; i < 2; i++) {
      const c = cand[i];
      const d = Math.hypot(c.x - mx, c.y - my);
      if (d > 620) continue;
      const a = Math.atan2(c.y - my, c.x - mx);
      const r = shotClear(mx, my, a, d);
      let ok = r.ok;
      if (!ok && !r.steel && r.bricks.length > 0 && r.bricks.length <= 2 && d < 280 && me.hp > 35) {
        let total = 0;
        for (const k of r.bricks) {
          const br = (k / cols) | 0, bc = k % cols;
          total += dur ? dur[br][bc] || 1 : 1;
        }
        if (total <= 3) ok = true;
      }
      if (!ok) continue;
      aimAngle = a;
      if (me.cooldown <= 0.02 && Math.abs(wrap(a - me.turretAngle)) < 0.08) fire = true;
      break;
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = 'M4入场：护盾先拿，圈里见';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，圈里继续';
  }

  memory.lastMove = Math.abs(move);
  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
