const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const TILES = A.tiles || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const MUD = TILES.mudSpeedScale || K.mudSpeedScale || 0.55;
  const BOOST = TILES.boostSpeedScale || K.boostSpeedScale || 1.45;
  const rawEnemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const myTeam = me.team;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.42;

  if (
    !memory.init ||
    memory.mid !== sc.matchIndex ||
    memory.rv !== state.rulesVersion ||
    memory.role !== me.role
  ) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.role = me.role;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgtId = null;
    memory.plan = null;
    memory.planT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills || 0;
    memory.said = false;
    memory.sayT = -999;
    memory.saidLow = false;
    memory.saidHold = false;
    memory.saidBreak = false;
    memory.yieldT = -999;
    memory.focusId = null;
    memory.denyT = -1;
    memory.cmd = null;
    memory.cmdT = -999;
    memory.pv = {};
    memory.side = me.x < W / 2 ? 1 : -1;
    memory.sx = me.x;
    memory.sy = me.y;
    memory.rx = 0;
    memory.ry = 1;
    memory.hx = hx;
    memory.hy = hy;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 26; i++) {
      memory.T.push({
        x: new Float32Array(220),
        y: new Float32Array(220),
        b: new Uint8Array(220),
        n: 0
      });
    }
  }
  if (tick < 4) {
    memory.sx = me.x;
    memory.sy = me.y;
    memory.side = me.x < W / 2 ? 1 : -1;
    const cxm = W / 2 - me.x, cym = H / 2 - me.y, cl = Math.hypot(cxm, cym) || 1;
    memory.rx = -cym / cl;
    memory.ry = cxm / cl;
  }
  const side = memory.side;

  const hillMoved = hill && (Math.abs(hx - memory.hx) > 1 || Math.abs(hy - memory.hy) > 1);
  if (hillMoved) {
    memory.hx = hx;
    memory.hy = hy;
    memory.evalT = -999;
    memory.path = null;
    memory.saidHold = false;
    memory.denyT = -1;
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

  function losClear(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const n = Math.ceil(d / 8);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const v = grid[Math.floor(y / ts)][Math.floor(x / ts)];
      if (v === 1 || v === 2) return false;
    }
    return true;
  }

  function spdAt(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return TS;
    const v = grid[r][c];
    if (v === 3) return TS * MUD;
    if (v === 4) return TS * BOOST;
    return TS;
  }

  function trace(x0, y0, ang, maxT, buf, maxB) {
    const lim = maxB === undefined ? MB : maxB;
    const px = buf.x, py = buf.y, pb = buf.b;
    const cap = buf.x.length;
    const maxN = Math.min(cap, Math.max(1, Math.round(maxT / DTS)));
    let x = x0, y = y0;
    let dx = Math.cos(ang), dy = Math.sin(ang);
    let b = 0, n = 0;
    let pc = Math.floor(x / ts), pr = Math.floor(y / ts);
    for (let i = 0; i < maxN; i++) {
      const nx = x + dx * STEP, ny = y + dy * STEP;
      let fx = false, fy = false;
      if (nx < 2 || nx > W - 2) fx = true;
      if (ny < 2 || ny > H - 2) fy = true;
      if (!fx && !fy) {
        const c = Math.floor(nx / ts), r = Math.floor(ny / ts);
        const v = grid[r][c];
        if (v === 2) break;
        if (v === 1) {
          if (c !== pc) fx = true;
          if (r !== pr) fy = true;
          if (!fx && !fy) fx = true;
        } else {
          pc = c;
          pr = r;
        }
      }
      if (fx || fy) {
        if (fx) dx = -dx;
        if (fy) dy = -dy;
        b++;
        if (b > lim) break;
        px[n] = x; py[n] = y; pb[n] = b; n++;
        continue;
      }
      x = nx; y = ny;
      px[n] = x; py[n] = y; pb[n] = b; n++;
    }
    buf.n = n;
    return n;
  }

  function hitScan(buf, e, slack, maxT) {
    const n = buf.n;
    if (!n) return null;
    const evx = e.vx || 0, evy = e.vy || 0;
    const hr2 = ((e.radius || 18) + 3 + slack) * ((e.radius || 18) + 3 + slack);
    const lim = Math.min(n, Math.max(1, Math.round(maxT / DTS)));
    let bm = 1e9, bi = -1;
    for (let i = 0; i < lim; i++) {
      const t = (i + 1) * DTS;
      const ex = e.x + evx * t, ey = e.y + evy * t;
      const ddx = buf.x[i] - ex, ddy = buf.y[i] - ey;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < hr2) {
        const d = Math.sqrt(d2);
        if (d < bm) { bm = d; bi = i; }
      }
    }
    if (bi < 0) return null;
    return { t: (bi + 1) * DTS, b: buf.b[bi], m: bm };
  }

  // 敌人速度做 0.7/0.3 平滑，抑制单帧抖动造成的提前量误差
  const pv = memory.pv || {};
  const enemies = [];
  const npv = {};
  for (const e of rawEnemies) {
    const vx = e.vx || 0, vy = e.vy || 0;
    const p = pv[e.id];
    enemies.push({
      id: e.id,
      botId: e.botId,
      team: e.team,
      x: e.x,
      y: e.y,
      vx: p ? vx * 0.7 + p.vx * 0.3 : vx,
      vy: p ? vy * 0.7 + p.vy * 0.3 : vy,
      radius: e.radius || R,
      hp: e.hp,
      shield: e.shield || 0
    });
    npv[e.id] = { vx: vx, vy: vy };
  }
  memory.pv = npv;

  // ---------- 据点态势 ----------
  let ourHolders = 0, enemyHolders = 0, eNearHill = 0, holderLow = false;
  if (hill) {
    for (const a of allies) {
      const d = Math.hypot(a.x - hx, a.y - hy);
      if (d < hr) {
        ourHolders++;
        if ((a.hp === undefined ? 100 : a.hp) < 42) holderLow = true;
      }
    }
    for (const e of enemies) {
      const d = Math.hypot(e.x - hx, e.y - hy);
      if (d < hr) enemyHolders++;
      if (d < hr + 120) eNearHill++;
    }
  }
  const myHillD = Math.hypot(me.x - hx, me.y - hy);
  const iAmIn = hill ? myHillD < hr : false;
  const holdersAll = ourHolders + (iAmIn ? 1 : 0);
  const ownerTeam = hill ? hill.ownerTeam : null;
  const contested = hill ? !!hill.contested : false;
  let enemyScoring = false;
  if (hill && !contested) {
    if (typeof ownerTeam === 'string' && ownerTeam) enemyScoring = ownerTeam !== myTeam;
    else enemyScoring = enemyHolders > 0 && ourHolders === 0 && !iAmIn;
  }
  const tsc = (hill && hill.teamScores) || {};
  let bestEnemyTS = 0;
  for (const k in tsc) if (k !== myTeam && tsc[k] > bestEnemyTS) bestEnemyTS = tsc[k];

  // 队友无线电：断 / 到 / 换
  let cmd = null;
  for (const a of allies) {
    const s = a.say;
    if (!s) continue;
    if (s.indexOf('断') >= 0) cmd = 'break';
    else if (s.indexOf('到') >= 0) cmd = 'arrive';
    else if (s.indexOf('换') >= 0) cmd = 'swap';
  }
  if (cmd) { memory.cmd = cmd; memory.cmdT = tick; }
  const cmdOn = memory.cmd && tick - memory.cmdT < 45 ? memory.cmd : null;

  let nearestAllyD = 1e9;
  for (const a of allies) {
    const d = Math.hypot(a.x - hx, a.y - hy);
    if (d < nearestAllyD) nearestAllyD = d;
  }
  const iAmNearest = myHillD <= nearestAllyD + 30;

  const denyNeed = hill && enemyScoring && ourHolders === 0;
  if (denyNeed) {
    if (memory.denyT < 0) memory.denyT = tick;
  } else {
    memory.denyT = -1;
  }
  const denyDur = denyNeed ? tick - memory.denyT : 0;

  let mustHold = false, holdWhy = '';
  if (hill) {
    const urgent = bestEnemyTS >= 70;
    if (denyNeed && (me.hp > 30 || (urgent && me.hp > 15)) &&
        (iAmNearest || denyDur > 72 || urgent || cmdOn === 'break')) {
      mustHold = true;
      holdWhy = 'break';
    } else if (!denyNeed && ourHolders === 0 && !lowHp && (eNearHill === 0 || cmdOn === 'swap')) {
      mustHold = true;
      holdWhy = 'hold';
    } else if (!denyNeed && ourHolders === 1 && holderLow && me.hp >= 60) {
      mustHold = true;
      holdWhy = 'relief';
    }
    if (iAmIn && enemyHolders > 0 && holdersAll <= 2) {
      mustHold = true;
      if (!holdWhy) holdWhy = 'contest';
    }
    if (!enemies.length && !lowHp) {
      mustHold = true;
      if (!holdWhy) holdWhy = 'hold';
    }
    if (holdersAll >= 3 && holdWhy !== 'break') mustHold = false;
    if (cmdOn === 'arrive' && iAmIn && me.hp < maxHp * 0.6 && holdWhy !== 'break' && holdWhy !== 'contest') {
      mustHold = false;
    }
  }
  if (!denyNeed) memory.saidBreak = false;
  if (!mustHold) memory.saidHold = false;

  const inHill = (e) => (hill ? Math.hypot(e.x - hx, e.y - hy) < hr + 22 : false);

  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    let v = 130 - d * 0.11;
    if (inHill(e)) v += 60;
    if (enemyScoring && inHill(e)) v += 30;
    if (e.hp <= 30) v += 55;
    else if (e.hp <= 60) v += 22;
    if ((e.shield || 0) > 0) v -= 12;
    if (zoneOn && Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 15;
    return v;
  }

  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;

  let nE = null, nD = 1e9;
  for (const e of enemies) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (d < nD) { nD = d; nE = e; }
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
        const mult = v === 3 ? 1.8 : v === 4 ? 0.75 : 1;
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

  // ---------- 射击方案：直射优先，一跳兜底 ----------
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const cands = enemies.slice().sort((p, q) => tgtValue(q) - tgtValue(p)).slice(0, 4);
    const evalAngle = (ang, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      if (!buf.n) return;
      const turnCost = Math.abs(wrap(ang - me.turretAngle)) * 3;
      for (const e of cands) {
        const h = hitScan(buf, e, 0, maxT);
        if (!h) continue;
        if (h.m > 12) continue;
        const s2 = tgtValue(e) - h.t * 40 - turnCost - (h.b > 0 ? 14 : 0) + (12 - h.m) * 0.8;
        if (!best || s2 > best.s) best = { a: wrap(ang), e: e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      let tt = Math.hypot(e.x - me.x, e.y - me.y) / BS, sx = e.x, sy = e.y;
      for (let i = 0; i < 6; i++) {
        sx = e.x + e.vx * tt;
        sy = e.y + e.vy * tt;
        tt = Math.hypot(sx - me.x, sy - me.y) / BS;
      }
      const base = Math.atan2(sy - me.y, sx - me.x);
      for (let k = -5; k <= 5; k++) evalAngle(base + k * 0.006, 1.3);
    }
    for (let i = 0; i < 120; i++) evalAngle((i / 120) * Math.PI * 2 - Math.PI, 1.4);
    if (best) {
      const c = best.a;
      for (let k = -8; k <= 8; k++) evalAngle(c + k * 0.007, 1.5);
      const c2 = best.a;
      for (let k = -4; k <= 4; k++) evalAngle(c2 + k * 0.002, 1.5);
    }
    memory.plan = best;
  }

  if (enemies.length && (tick - memory.planT >= 4 || !memory.plan) && cd <= 0.3) {
    searchPlan();
    memory.planT = tick;
  }
  const plan = memory.plan && tick - memory.planT <= 12 ? memory.plan : null;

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

  function openness(x, y) {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (circleFree(x + Math.cos(a) * 60, y + Math.sin(a) * 60, R)) n++;
    }
    return n / 8;
  }

  // ---------- 站位评估：贴圈右翼、少暴露 ----------
  function evalPos() {
    const ring = lowHp ? 290 : (me.shield > 0 ? 150 : 172);
    const pref = lowHp ? 330 : 215;
    const cands = [];
    for (let r = 0; r < rows; r += 2) {
      for (let c = 0; c < cols; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        if (!circleFree(x, y, R)) continue;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (zoneOn && dz > safeR) continue;
        const dh = Math.hypot(x - hx, y - hy);
        let s = 0;
        if (hill) {
          s -= Math.abs(dh - ring) * 0.5;
          if (dh < hr + 26) s -= 70;
          s += clamp(((x - hx) * memory.rx + (y - hy) * memory.ry) / 90, -1, 1) * 16;
        } else {
          s -= dz * 0.15;
        }
        s -= Math.max(0, (x - hx) * side) * 0.06;
        let de = 1e9, near = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 210) near++;
        }
        if (enemies.length) {
          s -= Math.abs(de - pref) * 0.45;
          if (de < 150) s -= (150 - de) * 2.2;
          s -= near * 10;
        }
        for (const a of allies) {
          const d = Math.hypot(a.x - x, a.y - y);
          if (d < 80) s -= (80 - d) * 0.3;
        }
        if (grid[r][c] === 3) s -= 45;
        s -= wallAdj(x, y) * 6;
        s += openness(x, y) * 8;
        if (x < 50 || x > W - 50 || y < 50 || y > H - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 34) s += 24;
        cands.push({ x: x, y: y, s: s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    const expW = lowHp ? 18 : 10;
    for (let i = 0; i < Math.min(8, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (hill && losClear(c.x, c.y, hx, hy)) bonus += 26;
      if (lead && losClear(c.x, c.y, lead.x, lead.y)) bonus += 22;
      let exp = 0;
      for (const e of enemies) {
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d < 440 && losClear(c.x, c.y, e.x, e.y)) exp++;
      }
      bonus -= exp * expW;
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // 进圈点：己侧 0.55hr，避开敌人聚集的方向
  function holdPoint() {
    let ux = me.x - hx, uy = me.y - hy;
    const d = Math.hypot(ux, uy);
    if (d < 1) return { x: hx, y: hy };
    ux /= d; uy /= d;
    let ax = 0, ay = 0, cnt = 0;
    for (const e of enemies) {
      const dd = Math.hypot(e.x - hx, e.y - hy);
      if (dd < hr + 160) {
        ax += (e.x - hx) / (dd || 1);
        ay += (e.y - hy) / (dd || 1);
        cnt++;
      }
    }
    if (cnt) {
      const l = Math.hypot(ax, ay) || 1;
      ax /= l; ay /= l;
      ux -= ax * 0.6; uy -= ay * 0.6;
      const n = Math.hypot(ux, uy) || 1;
      ux /= n; uy /= n;
    }
    const p1 = { x: hx + ux * hr * 0.55, y: hy + uy * hr * 0.55 };
    if (circleFree(p1.x, p1.y, R)) return p1;
    const p2 = { x: hx + ux * hr * 0.3, y: hy + uy * hr * 0.3 };
    if (circleFree(p2.x, p2.y, R)) return p2;
    return { x: hx, y: hy };
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (zoneOn && dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.8, (safeR * 0.8) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = mustHold ? 130 : 30;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (dp > 620) continue;
      if (zoneOn && Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      let val;
      if (p.type === 'heal') {
        const miss = maxHp - me.hp;
        if (miss < maxHp * 0.25) {
          val = 10;
        } else {
          val = miss * 1.3 + 50;
          if (me.hp >= 60) {
            for (const a of allies) {
              const ah = a.hp === undefined ? 100 : a.hp;
              if (ah < me.hp - 15 && Math.hypot(a.x - p.x, a.y - p.y) < dp) {
                val = 0;
                memory.yieldT = tick;
                break;
              }
            }
          }
        }
      } else if (p.type === 'shield') {
        val = (me.shield || 0) > 0 ? 10 : 170;
        if (me.hp >= 60) {
          for (const a of allies) {
            if (!(a.shield > 0) && Math.hypot(a.x - p.x, a.y - p.y) < dp) { val *= 0.35; break; }
          }
        }
      } else {
        val = (me.rapid || 0) > 0 ? 10 : 150;
      }
      if ((p.x - W / 2) * side > 0) val += 25;
      val -= dp * 0.35;
      if (eNearHill > 0 && dp > 240) val *= 0.6;
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp && (!mustHold || Math.hypot(bp.x - me.x, bp.y - me.y) < 120)) {
      goal = { x: bp.x, y: bp.y };
    } else if (mustHold) {
      goal = holdPoint();
    } else if (!enemies.length) {
      goal = { x: hill ? hx : W / 2, y: hill ? hy : H / 2 };
    } else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：只算敌方弹，按剩余反弹次数追迹 ----------
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team && myTeam && b.team === myTeam) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > 520) continue;
    const buf = memory.T[ti++];
    const rem = Math.max(0, (b.maxBounces === undefined ? MB : b.maxBounces) - (b.bounces || 0));
    let mt = 1.1;
    if (typeof b.life === 'number' && b.life > 0) mt = Math.min(mt, b.life);
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), mt, buf, rem);
    if (buf.n) threats.push(buf);
  }

  let wantX = dir.x, wantY = dir.y;
  const closeLim = mustHold ? 58 : 95;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const NC = 16;
    const closeIn = nE && nD < 110;
    const ax = closeIn ? (me.x - nE.x) / (nD || 1) : 0;
    const ay = closeIn ? (me.y - nE.y) / (nD || 1) : 0;
    for (let i = 0; i <= NC; i++) {
      const stay = i === NC;
      const a = (i / NC) * Math.PI * 2;
      const ux = stay ? 0 : Math.cos(a), uy = stay ? 0 : Math.sin(a);
      let delay = 0;
      if (!stay) {
        const dF = Math.abs(wrap(a - me.angle));
        const dB = Math.abs(wrap(a + Math.PI - me.angle));
        delay = Math.min(dF, dB) / TURN;
      }
      let pen = stay ? 5 : 0, blocked = false;
      let px = me.x, py = me.y;
      for (let k = 1; k <= 10; k++) {
        const t = k * 0.1;
        if (!stay && t > delay) {
          const dtm = Math.min(0.1, t - Math.max(delay, t - 0.1));
          const v = spdAt(px, py);
          px += ux * v * dtm;
          py += uy * v * dtm;
        }
        if (!stay && !circleFree(px, py, R)) { blocked = true; pen += 25; break; }
        if (zoneOn && Math.hypot(px - zone.x, py - zone.y) > zone.radius - 12) pen += 40;
        if (mustHold && hill && Math.hypot(px - hx, py - hy) > hr - 8) pen += 20;
        const idx = Math.round(t / DTS) - 1;
        for (const tb of threats) {
          if (idx >= tb.n) continue;
          const d = Math.hypot(tb.x[idx] - px, tb.y[idx] - py);
          const lim = R + 3 + 9;
          if (d < lim) pen += ((lim - d) * 36) / (0.35 + t);
        }
      }
      let s = -pen + (ux * dir.x + uy * dir.y) * 22 - delay * 5;
      if (closeIn) s += (ux * ax + uy * ay) * 10;
      if (!stay && !circleFree(me.x + ux * 50, me.y + uy * 50, R)) s -= 15;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (nE && nD < closeLim) {
    const ax = (me.x - nE.x) / (nD || 1), ay = (me.y - nE.y) / (nD || 1);
    wantX = ax * 0.8 - ay * memory.strafe * 0.6;
    wantY = ay * 0.8 + ax * memory.strafe * 0.6;
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  } else if (mustHold && hill && dir.d < 30) {
    // 圈内绕行：不站着当靶，也不滑出圈
    const rx = me.x - hx, ry = me.y - hy, rd = Math.hypot(rx, ry) || 1;
    const k = clamp((hr * 0.5 - rd) / 40, -1, 1);
    wantX = (-ry / rd) * memory.strafe + (rx / rd) * k;
    wantY = (rx / rd) * memory.strafe + (ry / rd) * k;
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (lead) {
      const a = Math.atan2(lead.y - me.y, lead.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - hy);
      wantY = me.x - hx;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘 ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.9) rev = true;
  else if (Math.abs(diff) < 1.4) rev = false;
  memory.rev = rev;
  const spd = dir.d < 40 && !threats.length ? 0.6 : 1;
  let move, turn;
  if (!rev) {
    move = spd;
    turn = clamp(diff * 3.4, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -spd;
    turn = clamp(d2 * 3.4, -1, 1);
  }
  const fdir = rev ? -1 : 1;
  const fx = Math.cos(me.angle) * fdir, fy = Math.sin(me.angle) * fdir;
  if (!circleFree(me.x + fx * 22, me.y + fy * 22, R - 2)) move *= 0.55;

  // ---------- 脱困 ----------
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

  // ---------- 火控：当前炮塔角现追一次，脱靶达标才开火 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = Math.atan2(lead.y - me.y, lead.x - me.x);
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.6, fb);
    if (fb.n) {
      let bv = -1e9;
      for (const e of enemies) {
        const sp = Math.hypot(e.vx, e.vy);
        const h = hitScan(fb, e, 0, 1.6);
        if (!h) continue;
        if (h.m > (sp < 25 ? 16 : 12)) continue;
        if (sp >= 25 && h.t > 1.15) continue;
        const v = tgtValue(e) - h.t * 40 - (h.b > 0 ? 14 : 0);
        if (v > bv) { bv = v; fire = true; }
      }
    }
  }

  // ---------- 无线电：按队长暗号，限频 ----------
  function quad(x, y) {
    const dx = x - W / 2, dy = y - H / 2;
    if (Math.abs(dx) < 120 && Math.abs(dy) < 120) return '中';
    return (dy < 0 ? '北' : '南') + (dx < 0 ? '西' : '东');
  }
  let say;
  const codeSay = (s) => {
    if (tick - memory.sayT >= 24) { say = s; memory.sayT = tick; }
  };
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '右翼就位，极速我拿';
    memory.sayT = tick;
  } else if ((me.kills || 0) > memory.kills) {
    memory.kills = me.kills;
    codeSay('收一辆，圈内见');
  } else if (mustHold && holdWhy === 'break' && !memory.saidBreak) {
    memory.saidBreak = true;
    codeSay('断 我进圈停分');
  } else if (mustHold && (holdWhy === 'relief' || holdWhy === 'hold') && !memory.saidHold) {
    memory.saidHold = true;
    codeSay('到 我接圈');
  } else if (lowHp && !memory.saidLow) {
    memory.saidLow = true;
    codeSay('换 血' + Math.round(me.hp) + '求替');
  } else if (tick - memory.sayT > 90) {
    if (hillMoved) {
      say = '3转点';
    } else if (lead && inHill(lead) && lead.id !== memory.focusId) {
      memory.focusId = lead.id;
      say = '集 ' + quad(lead.x, lead.y);
    } else if (tick - memory.yieldT < 30) {
      say = '4让包';
    }
    if (say) memory.sayT = tick;
  }

  const out = { move: move, turn: turn, aimAngle: aimAngle, fire: fire };
  if (say) out.say = say;
  return out;
}
