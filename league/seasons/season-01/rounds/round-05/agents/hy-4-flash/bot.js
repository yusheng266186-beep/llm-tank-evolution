function think(state, memory) {
  const S = state, M = memory;
  const A = S.arena, me = S.self;
  const C = S.constants || {}, R = S.rules || {};
  const dt = S.dt || C.dt || 1 / 60;
  const dur = A.durability || null;
  const TS = A.tileSize, W = A.width, H = A.height;
  const tankR = me.radius || C.tankRadius || 18;
  const bulletR = C.bulletRadius || 3;
  const bSpeed = R.bulletSpeed || 360;
  const maxBounces = R.bounces != null ? R.bounces : 1;
  const bounceBonus = R.ricochetDamageBonus != null
    ? R.ricochetDamageBonus
    : ((S.modeConfig && S.modeConfig.ricochetDamageBonus) || 0);
  const baseDmg = R.damage || 14;
  const traceLen = 1600;
  const cdSec = (R.cooldown || 0.82) * (me.rapid ? (C.rapidCooldownScale || 0.5) : 1);
  const cdFrames = Math.max(6, Math.ceil(cdSec / dt));
  const Z = S.zone || { x: W / 2, y: H / 2, radius: 700, active: false };
  const zoneOn = Z.active !== false;
  const friendlyFire = !!R.friendlyFire;
  const HILL = S.hill || null;
  const hillOn = !!(HILL && HILL.active !== false);
  const hillX = hillOn ? HILL.x : W / 2;
  const hillY = hillOn ? HILL.y : H / 2;
  const hillR = hillOn ? (HILL.radius || 92) : 92;
  const shiftIn = hillOn && HILL.nextShiftTick != null ? HILL.nextShiftTick - S.tick : 9999;
  const myTeam = me.team;
  const enemyOwns = hillOn && HILL.ownerTeam && HILL.ownerTeam !== myTeam;
  const contested = hillOn && !!HILL.contested;
  const CAPTAIN = 'gpt-6-2-sol';
  const GLM = 'glm-5-4';
  const sc = S.scenario || {};

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  if (!M.init || M.version !== S.rulesVersion ||
      M.scenarioKey !== (sc.mapIndex + ':' + sc.matchIndex)) {
    M.init = true;
    M.version = S.rulesVersion;
    M.scenarioKey = sc.mapIndex + ':' + sc.matchIndex;
    M.path = null; M.pathGoal = null; M.pathTick = -1e9;
    M.lastFireTick = -1e9;
    M.aim = null; M.lockId = null; M.lockTick = -1e9;
    M.hist = []; M.stuck = 0; M.escape = 0; M.escapeDir = 0;
    M.steerAngle = null; M.revMode = 0; M.dodgeSign = 0; M.dodgeTick = -1e9;
    M.vel = {};
    M.hillPos = null; M.lastShiftTick = -1e9;
    M.lastSayTick = -1e9; M.saidCodes = {};
    M.hpPrev = me.hp; M.hitTick = -1e9;
    M.attacker = null; M.attackerTick = -1e9;
    M.focusId = null; M.focusTick = -1e9;
    M.takeOverTick = -1e9; M.probeTick = -1e9;
    M.radioSeen = {}; M.radioTick = {};
  }

  function cellVal(c, r) {
    if (c < 0 || r < 0 || c >= A.cols || r >= A.rows) return 1;
    const v = A.grid[r][c];
    if (v === 2 && dur && dur[r] && dur[r][c] <= 0) return 0;
    return v;
  }
  function tileAt(x, y) { return cellVal(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidPt(x, y) { const t = tileAt(x, y); return t === 1 || t === 2; }
  function freeCell(c, r) { const t = cellVal(c, r); return t !== 1 && t !== 2; }

  function tankFree(x, y, rad) {
    if (x < rad || y < rad || x > W - rad || y > H - rad) return false;
    if (solidPt(x, y)) return false;
    const rr = rad + 1.5;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (solidPt(x + Math.cos(a) * rr, y + Math.sin(a) * rr)) return false;
    }
    return true;
  }

  function freeDist(angle, maxD) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = 10; d <= maxD; d += 10) {
      if (!tankFree(me.x + dx * d, me.y + dy * d, tankR)) return d - 10;
    }
    return maxD;
  }

  function lineTankFree(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / 11));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      if (!tankFree(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, tankR)) return false;
    }
    return true;
  }

  function cellScale(c, r) {
    const v = cellVal(c, r);
    return v === 3 ? (A.tiles && A.tiles.mudSpeedScale ? A.tiles.mudSpeedScale : 0.55)
      : (v === 4 ? (A.tiles && A.tiles.boostSpeedScale ? A.tiles.boostSpeedScale : 1.45) : 1);
  }
  function wallPen(c, r) {
    let n = 0;
    if (!freeCell(c + 1, r)) n++;
    if (!freeCell(c - 1, r)) n++;
    if (!freeCell(c, r + 1)) n++;
    if (!freeCell(c, r - 1)) n++;
    return n * 0.09;
  }
  function findPath(sx, sy, gx, gy) {
    const cols = A.cols, rows = A.rows, N = cols * rows;
    const sc0 = clamp(Math.floor(sx / TS), 0, cols - 1), sr = clamp(Math.floor(sy / TS), 0, rows - 1);
    let gc = clamp(Math.floor(gx / TS), 0, cols - 1), gr = clamp(Math.floor(gy / TS), 0, rows - 1);
    if (!freeCell(gc, gr)) {
      let ok = false;
      for (let rad = 1; rad <= 4 && !ok; rad++) {
        for (let dr = -rad; dr <= rad && !ok; dr++) {
          for (let dc = -rad; dc <= rad && !ok; dc++) {
            if (freeCell(gc + dc, gr + dr)) { gc += dc; gr += dr; ok = true; }
          }
        }
      }
      if (!ok) return null;
    }
    const gIdx = gr * cols + gc, sIdx = sr * cols + sc0;
    const cost = new Float32Array(N); cost.fill(1e9);
    const prev = new Int32Array(N); prev.fill(-1);
    const heap = [];
    const push = (i, f) => {
      heap.push({ i, f }); let k = heap.length - 1;
      while (k > 0) { const p = (k - 1) >> 1; if (heap[p].f <= heap[k].f) break;
        const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1; let m = k;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === k) break;
          const t = heap[k]; heap[k] = heap[m]; heap[m] = t; k = m;
        }
      }
      return top;
    };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    cost[sIdx] = 0; push(sIdx, 0);
    while (heap.length) {
      const cur = pop();
      if (cur.f > cost[cur.i] + 1e-5) continue;
      if (cur.i === gIdx) break;
      const cc = cur.i % cols, cr = (cur.i - cc) / cols;
      for (const [dc, dr] of dirs) {
        const nc = cc + dc, nr = cr + dr;
        if (!freeCell(nc, nr)) continue;
        if (dc && dr && (!freeCell(cc + dc, cr) || !freeCell(cc, cr + dr))) continue;
        const step = (dc && dr ? 1.4142 : 1) / cellScale(nc, nr) + wallPen(nc, nr);
        const ni = nr * cols + nc, nf = cur.f + step;
        if (nf < cost[ni]) { cost[ni] = nf; prev[ni] = cur.i; push(ni, nf); }
      }
    }
    if (prev[gIdx] < 0 && gIdx !== sIdx) return null;
    const path = [];
    let i = gIdx, guard = 0;
    while (i !== sIdx && i >= 0 && guard++ < N) {
      const c = i % cols, r = (i - c) / cols;
      path.push({ x: (c + 0.5) * TS, y: (r + 0.5) * TS });
      i = prev[i];
    }
    path.reverse();
    return path;
  }

  function castRay(ox, oy, dx, dy, maxDist) {
    let tb = Infinity, bnx = 0, bny = 0;
    if (dx > 1e-9) { tb = (W - ox) / dx; bnx = -1; }
    else if (dx < -1e-9) { tb = -ox / dx; bnx = 1; }
    let ty = Infinity, tnx = 0, tny = 0;
    if (dy > 1e-9) { ty = (H - oy) / dy; tny = -1; }
    else if (dy < -1e-9) { ty = -oy / dy; tny = 1; }
    if (ty < tb) { tb = ty; bnx = tnx; bny = tny; }
    const boundHit = tb < maxDist;
    if (boundHit) maxDist = tb;

    let c = Math.floor(ox / TS), r = Math.floor(oy / TS);
    const sx = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    const sy = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    let tmx = sx > 0 ? ((c + 1) * TS - ox) / dx : (sx < 0 ? (c * TS - ox) / dx : Infinity);
    let tmy = sy > 0 ? ((r + 1) * TS - oy) / dy : (sy < 0 ? (r * TS - oy) / dy : Infinity);
    const tdx = sx !== 0 ? Math.abs(TS / dx) : Infinity;
    const tdy = sy !== 0 ? Math.abs(TS / dy) : Infinity;
    for (let i = 0; i < 90; i++) {
      let t, nx, ny;
      if (tmx < tmy) { t = tmx; tmx += tdx; c += sx; nx = -sx; ny = 0; }
      else { t = tmy; tmy += tdy; r += sy; nx = 0; ny = -sy; }
      if (t > maxDist) break;
      const v = cellVal(c, r);
      if (v === 1) return { t, type: 'steel', nx, ny };
      if (v === 2) return { t, type: 'brick', nx, ny };
    }
    return boundHit
      ? { t: maxDist, type: 'bound', nx: bnx, ny: bny }
      : { t: maxDist, type: 'none', nx: 0, ny: 0 };
  }

  function traceShot(ox, oy, dx, dy, mb, maxLen) {
    const segs = [];
    let x = ox, y = oy, left = maxLen, total = 0;
    for (let b = 0; b <= mb; b++) {
      const hit = castRay(x, y, dx, dy, left);
      const ex = x + dx * hit.t, ey = y + dy * hit.t;
      segs.push({ x0: x, y0: y, x1: ex, y1: ey, dirX: dx, dirY: dy, len: hit.t });
      total += hit.t; left -= hit.t;
      if ((hit.type === 'steel' || hit.type === 'bound') && b < mb) {
        const dot = dx * hit.nx + dy * hit.ny;
        dx -= 2 * dot * hit.nx; dy -= 2 * dot * hit.ny;
        x = ex + dx * 0.6; y = ey + dy * 0.6;
        left -= 0.6;
      } else break;
    }
    return { segs, total, bounces: segs.length - 1 };
  }

  function trajPoint(tr, s) {
    let acc = 0;
    for (let i = 0; i < tr.segs.length; i++) {
      const g = tr.segs[i];
      if (acc + g.len >= s) {
        const u = clamp((s - acc) / Math.max(1e-6, g.len), 0, 1);
        return { x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u };
      }
      acc += g.len;
    }
    const last = tr.segs[tr.segs.length - 1];
    return { x: last.x1, y: last.y1 };
  }

  function closestOnTraj(tr, px, py) {
    let bestD = Infinity, bestS = 0;
    let acc = 0;
    for (const g of tr.segs) {
      const vx = g.x1 - g.x0, vy = g.y1 - g.y0, l2 = vx * vx + vy * vy;
      let u = l2 > 0 ? ((px - g.x0) * vx + (py - g.y0) * vy) / l2 : 0;
      u = clamp(u, 0, 1);
      const d = dist(px, py, g.x0 + vx * u, g.y0 + vy * u);
      if (d < bestD) { bestD = d; bestS = acc + u * g.len; }
      acc += g.len;
    }
    return { d: bestD, s: bestS };
  }

  const enemies = (S.enemies || []).filter(e => e && e.hp > 0);
  const allies = S.allies || [];
  const cap = allies.find(a => a.botId === CAPTAIN || a.id === CAPTAIN) || null;
  const glm = allies.find(a => a.botId === GLM || a.id === GLM) || null;

  // 受伤归因：定位最近打中我的敌弹，锁定回报目标
  if (M.hpPrev == null) M.hpPrev = me.hp;
  if (me.hp < M.hpPrev - 0.5) {
    M.hitTick = S.tick;
    let att = null, bd = 62;
    for (const b of S.bullets || []) {
      if (b.owner === me.id) continue;
      if (!friendlyFire && b.team === myTeam) continue;
      const d = dist(b.x, b.y, me.x, me.y);
      if (d < bd) { bd = d; att = b.botId != null ? b.botId : b.owner; }
    }
    if (att == null) {
      let ba = 0.26, be = null;
      for (const e of enemies) {
        const a = Math.abs(wrap((e.turretAngle || 0) -
          Math.atan2(me.y - e.y, me.x - e.x)));
        if (a < ba && dist(me.x, me.y, e.x, e.y) < 430) { ba = a; be = e; }
      }
      if (be) att = be.id;
    }
    if (att != null) { M.attacker = att; M.attackerTick = S.tick; }
  }
  M.hpPrev = me.hp;

  let lowInHill = null;
  for (const e of enemies) {
    if (hillOn && dist(e.x, e.y, hillX, hillY) <= hillR + 15 &&
        (!lowInHill || e.hp < lowInHill.hp)) lowInHill = e;
  }

  // 无线电：读队友约定暗号「打＋方位」「接」「转」，不解析敌方 say
  for (const a of allies) {
    if (!a.say) continue;
    const k = String(a.id != null ? a.id : a.botId);
    if (M.radioSeen[k] === a.say) continue;
    M.radioSeen[k] = a.say;
    M.radioTick[k] = S.tick;
    const msg = a.say;
    const isCap = (a.botId === CAPTAIN || a.id === CAPTAIN);
    const fi = msg.indexOf('打');
    const hi = msg.indexOf('红');
    if (fi >= 0 || hi >= 0) {
      if (!isCap && S.tick - M.focusTick < 90) continue;
      const tail = fi >= 0 ? msg.slice(fi + 1).trim() : '';
      let called = null;
      if (tail) {
        for (const e of enemies) {
          if (tail.indexOf(String(e.botId)) >= 0 ||
              (e.name && tail.indexOf(e.name) >= 0)) { called = e; break; }
        }
      }
      let dv = null;
      if (/东|右/.test(tail)) dv = { x: 1, y: 0 };
      else if (/西|左/.test(tail)) dv = { x: -1, y: 0 };
      else if (/南|下/.test(tail)) dv = { x: 0, y: 1 };
      else if (/北|上/.test(tail)) dv = { x: 0, y: -1 };
      if (!called && dv) {
        let bs = -1e9;
        for (const e of enemies) {
          const dh = dist(e.x, e.y, hillX, hillY);
          const inH = hillOn && dh <= hillR + 40;
          const v = ((e.x - hillX) * dv.x + (e.y - hillY) * dv.y) /
            Math.max(1, dh) + (inH ? 3 : 0) - dist(me.x, me.y, e.x, e.y) * 0.003;
          if (v > bs) { bs = v; called = e; }
        }
      }
      if (!called) called = lowInHill;
      if (called) { M.focusId = called.id; M.focusTick = S.tick; }
    }
    if (isCap && msg.indexOf('接') >= 0) M.takeOverTick = S.tick;
    if (isCap && msg.indexOf('转') >= 0) M.probeTick = S.tick;
  }

  const liveIds = new Set();
  for (const e of enemies) {
    const k = String(e.id);
    liveIds.add(k);
    const v = M.vel[k];
    if (!v || S.tick - v.tick > 12) {
      M.vel[k] = { vx: e.vx || 0, vy: e.vy || 0, tick: S.tick };
    } else {
      v.vx = v.vx * 0.68 + (e.vx || 0) * 0.32;
      v.vy = v.vy * 0.68 + (e.vy || 0) * 0.32;
      v.tick = S.tick;
    }
  }
  for (const k in M.vel) if (!liveIds.has(k)) delete M.vel[k];
  function predPos(e, t) {
    const v = M.vel[String(e.id)];
    const vx = (v ? v.vx : (e.vx || 0)) * 0.84;
    const vy = (v ? v.vy : (e.vy || 0)) * 0.84;
    return { x: e.x + vx * t, y: e.y + vy * t };
  }

  const tMax = Math.min(1.6, traceLen / bSpeed);
  function evalAngle(angle, e) {
    const tr = traceShot(me.x, me.y, Math.cos(angle), Math.sin(angle), maxBounces, traceLen);
    const tol = (e.radius || tankR) + bulletR - 1;
    let t = clamp(dist(me.x, me.y, e.x, e.y) / bSpeed, 0.02, tMax);
    for (let k = 0; k < 4; k++) {
      const p = predPos(e, t);
      const c = closestOnTraj(tr, p.x, p.y);
      const nt = clamp(c.s / bSpeed, 0.02, tMax);
      if (Math.abs(nt - t) < 0.002) { t = nt; break; }
      t = nt;
    }
    const p = predPos(e, t);
    const pt = trajPoint(tr, bSpeed * t);
    const err = dist(pt.x, pt.y, p.x, p.y) - tol;
    return { angle, err, hit: err <= 0, len: tr.total, tr, px: p.x, py: p.y, t };
  }

  function mirrorAngle(fn, e) {
    const m0 = fn(e.x, e.y);
    const len = dist(me.x, me.y, m0.x, m0.y);
    const p = predPos(e, Math.min(1.2, len / bSpeed));
    const m = fn(p.x, p.y);
    return Math.atan2(m.y - me.y, m.x - me.x);
  }

  function steelMirrors(e) {
    const out = [];
    const cands = [];
    const mx = (me.x + e.x) * 0.5, my = (me.y + e.y) * 0.5;
    const ex = e.x - me.x, ey = e.y - me.y, el = Math.max(1, Math.hypot(ex, ey));
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        if (cellVal(c, r) !== 1) continue;
        const cx = (c + 0.5) * TS, cy = (r + 0.5) * TS;
        if (dist(me.x, me.y, cx, cy) > 350 || dist(e.x, e.y, cx, cy) > 450) continue;
        const perp = Math.abs((cx - mx) * (-ey / el) + (cy - my) * (ex / el));
        if (perp > 190) continue;
        cands.push({ c, r, perp });
      }
    }
    cands.sort((a, b) => a.perp - b.perp);
    for (let k = 0; k < Math.min(4, cands.length); k++) {
      const { c, r } = cands[k];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const faces = [
        { d: Math.abs(x0 - me.x), fn: (x, y) => ({ x: 2 * x0 - x, y }) },
        { d: Math.abs(x1 - me.x), fn: (x, y) => ({ x: 2 * x1 - x, y }) },
        { d: Math.abs(y0 - me.y), fn: (x, y) => ({ x, y: 2 * y0 - y }) },
        { d: Math.abs(y1 - me.y), fn: (x, y) => ({ x, y: 2 * y1 - y }) }
      ];
      faces.sort((a, b) => a.d - b.d);
      out.push(mirrorAngle(faces[0].fn, e));
      out.push(mirrorAngle(faces[2].fn, e));
    }
    return out;
  }

  const lockAge = S.tick - M.lockTick;
  const lockBonus = M.lockId
    ? (lockAge < 35 ? 90 : (lockAge < 80 ? 90 - (lockAge - 35) : 45))
    : 0;
  const focusOn = M.focusId != null && S.tick - M.focusTick < 160;
  const atkOn = M.attacker != null && S.tick - M.attackerTick < 45;

  const ranked = enemies.map(e => {
    const d = dist(me.x, me.y, e.x, e.y);
    const dh = hillOn ? dist(e.x, e.y, hillX, hillY) : 999;
    const aimAtMe = Math.abs(wrap((e.turretAngle || 0) -
      Math.atan2(me.y - e.y, me.x - e.x))) < 0.26;
    let hw = 0;
    if (hillOn) {
      if (dh <= hillR + 20) hw = 58 + (hillR + 20 - dh) * 0.35 +
        ((contested || enemyOwns) ? 25 : 0);
      else if (dh <= hillR + 120) hw = 14;
      else hw = -28;
    }
    const foc = focusOn && String(e.id) === String(M.focusId);
    const atk = atkOn && (String(e.id) === String(M.attacker) || e.botId === M.attacker);
    const base = 120 - d * 0.28 + ((e.maxHp || 100) - e.hp) * 0.60 + hw
      - (e.shield > 0 ? 45 : 0) + (aimAtMe ? 34 : 0)
      + (e.hp <= 14 ? 75 : 0)
      + (e === lowInHill && e.hp <= 56 ? 45 : 0)
      + (foc ? 160 : 0) + (atk ? 70 : 0)
      + (cap && dist(e.x, e.y, cap.x, cap.y) < 180 ? 20 : 0);
    return { e, d, base, foc };
  }).sort((a, b) => b.base - a.base);
  const deep = ranked.slice(0, 4);
  if (M.lockId && !deep.some(r => String(r.e.id) === String(M.lockId))) {
    const lr = ranked.find(r => String(r.e.id) === String(M.lockId));
    if (lr) deep.push(lr);
  }

  function scoreRes(e, r, base, foc) {
    const nb = r.tr.bounces;
    const dmg = baseDmg * (1 + nb * bounceBonus);
    let q = base + (String(e.id) === String(M.lockId) ? lockBonus : 0)
      + (r.hit ? 150 + (dmg - baseDmg) * 5.5 : 0)
      - r.err * 4.0 - r.len * 0.018 - nb * 12 - r.t * 10;
    // 硬锁迟滞：35 帧内除非队长点名或圈内残血，不换目标
    if (lockAge < 35 && M.lockId && String(e.id) !== String(M.lockId) &&
        !foc && !(e.hp <= 14 && hillOn && dist(e.x, e.y, hillX, hillY) <= hillR + 20)) {
      q -= 130;
    }
    return q;
  }

  let best = null;
  for (const r of deep) {
    const e = r.e, base = r.base, foc = r.foc;
    const seen = new Set();
    const consider = res => {
      if (!res) return;
      const key = Math.round(wrap(res.angle) * 55);
      if (seen.has(key)) return;
      seen.add(key);
      const q = scoreRes(e, res, base, foc);
      if (!best || q > best.q) best = { q, e, d: r.d, angle: res.angle, res };
    };
    const t0 = clamp(r.d / bSpeed, 0.02, tMax);
    const p0 = predPos(e, t0);
    const a0 = Math.atan2(p0.y - me.y, p0.x - me.x);
    const r0 = evalAngle(a0, e);
    const a1 = Math.atan2(r0.py - me.y, r0.px - me.x);
    consider(r0);
    consider(evalAngle(a1, e));
    consider(evalAngle(a1 + 0.022, e));
    consider(evalAngle(a1 - 0.022, e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: -x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: 2 * W - x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: -y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: 2 * H - y }), e), e));
    for (const a of steelMirrors(e)) consider(evalAngle(a, e));
  }

  if (best) {
    const base = best.e === ranked[0].e ? ranked[0].base : 130;
    const foc = best.e === ranked[0].e ? ranked[0].foc : false;
    for (const off of [-0.03, -0.018, -0.009, -0.004, 0.004, 0.009, 0.018, 0.03]) {
      const r = evalAngle(best.angle + off, best.e);
      const q = scoreRes(best.e, r, base, foc);
      if (q > best.q) best = { q, e: best.e, d: best.d, angle: r.angle, res: r };
    }
  }

  if (best) {
    if (String(best.e.id) !== String(M.lockId)) {
      M.lockId = best.e.id; M.lockTick = S.tick;
    }
  } else M.lockId = null;

  const ideal = best ? best.angle : (enemies.length
    ? Math.atan2(enemies[0].y - me.y, enemies[0].x - me.x)
    : (me.turretAngle || 0));
  if (M.aim == null) M.aim = me.turretAngle || 0;
  const slew = (C.turretTurnRate || 6.5) * dt * 0.96;
  M.aim = wrap(M.aim + clamp(wrap(ideal - M.aim), -slew, slew));
  const aimAngle = M.aim;
  const aimErr = Math.abs(wrap(ideal - M.aim));

  const nearHillEnemies = hillOn
    ? enemies.filter(e => dist(e.x, e.y, hillX, hillY) <= hillR + 30).length : 0;
  const urgent = me.hp <= 50 || (S.tick - M.hitTick <= 30) ||
    (hillOn && contested && nearHillEnemies >= 2);
  let fire = false;
  if (best && S.tick - M.lastFireTick >= cdFrames) {
    const direct = best.res.tr.bounces === 0;
    const settleLim = urgent ? 0.12 : 0.085;
    const errLim = direct
      ? (best.d < 150 ? 8 : (urgent ? 12 : 5))
      : (urgent ? -1 : -2.5);
    const tLim = urgent ? 1.15 : 1.05;
    if (aimErr < settleLim && best.res.err <= errLim && best.res.t <= tLim) {
      let dup = false, ownLive = 0;
      for (const b of S.bullets || []) {
        if (b.owner !== me.id) continue;
        if (b.life > 0.1) ownLive++;
        if (Math.abs(wrap(Math.atan2(b.vy, b.vx) - aimAngle)) < 0.035 &&
            dist(b.x, b.y, me.x, me.y) < 260) dup = true;
      }
      if (!dup && ownLive < 3) { fire = true; M.lastFireTick = S.tick; }
    }
  }

  // 单目标分层：脱困 > 圈伤（仅 active）> 占点/接圈/探圈 > 补给
  if (hillOn) {
    if (!M.hillPos || dist(M.hillPos.x, M.hillPos.y, HILL.x, HILL.y) > 30) {
      M.hillPos = { x: HILL.x, y: HILL.y };
      M.path = null; M.pathTick = -1e9;
    }
  }

  // 右翼交叉火力位：队长→据点轴顺时针 90°，距圆心 hillR+14
  let ax = hillX - (cap ? cap.x : W * 0.5), ay = hillY - (cap ? cap.y : H * 0.5);
  let al = Math.hypot(ax, ay);
  if (al < 40) { ax = hillX - me.x; ay = hillY - me.y; al = Math.hypot(ax, ay); }
  if (al < 1) { ax = -1; ay = 0; al = 1; }
  ax /= al; ay /= al;
  const rx = -ay, ry = ax;
  const flankR = hillR + 14;
  let fx = hillX + rx * flankR, fy = hillY + ry * flankR;
  const tang = Math.sin(S.tick * 0.018) * 18;
  fx += ax * tang; fy += ay * tang;
  if (!tankFree(fx, fy, tankR)) {
    for (const k of [0.65, 0.3, -0.2]) {
      const tx = hillX + rx * flankR * k, ty = hillY + ry * flankR * k;
      if (tankFree(tx, ty, tankR)) { fx = tx; fy = ty; break; }
    }
  }
  if (!tankFree(fx, fy, tankR)) { fx = hillX; fy = hillY; }

  const takeOver = (cap && S.tick - M.takeOverTick >= 0 && S.tick - M.takeOverTick < 260) ||
    (cap && cap.hp <= 35 && dist(cap.x, cap.y, hillX, hillY) < 260 &&
      me.hp >= cap.hp + 15 && dist(me.x, me.y, hillX, hillY) < 300) ||
    (!cap && hillOn && dist(me.x, me.y, hillX, hillY) < 260);
  const probing = (shiftIn <= 200 && shiftIn >= 0) ||
    (S.tick - M.probeTick >= 0 && S.tick - M.probeTick < 150);

  const zRate = (S.modeConfig && S.modeConfig.zoneShrinkRate) || 10;
  const minZR = C.zoneMinRadius || 55;
  const endgame = zoneOn && (Z.radius <= 135 || (Z.radius - minZR) / zRate < 9);
  const safeR = Math.max(24, Z.radius - (tankR + (endgame ? 8 : 18)));
  const dz = dist(me.x, me.y, Z.x, Z.y);
  let goal = null, role = 'flank';

  if (zoneOn && dz > safeR) {
    goal = { x: Z.x, y: Z.y, path: true };
    role = 'zone';
  } else {
    let hold = null;
    if (hillOn) {
      if (takeOver) {
        let hx = hillX, hy = hillY;
        if (cap && dist(cap.x, cap.y, hillX, hillY) < hillR) {
          const a = Math.atan2(me.y - cap.y, me.x - cap.x);
          hx = hillX + Math.cos(a) * 42; hy = hillY + Math.sin(a) * 42;
        }
        const dh = dist(hx, hy, hillX, hillY);
        if (dh > hillR - 18) {
          hx = hillX + (hx - hillX) / dh * (hillR - 18);
          hy = hillY + (hy - hillY) / dh * (hillR - 18);
        }
        if (!tankFree(hx, hy, tankR)) { hx = hillX; hy = hillY; }
        hold = { x: hx, y: hy, path: true };
        role = '接';
      } else if (probing) {
        const hx = fx * 0.45 + W * 0.5 * 0.55;
        const hy = fy * 0.45 + H * 0.5 * 0.55;
        hold = { x: tankFree(hx, hy, tankR) ? hx : W * 0.5,
                 y: tankFree(hx, hy, tankR) ? hy : H * 0.5, path: true };
        role = '转';
      } else {
        hold = { x: fx, y: fy, path: true };
        role = 'flank';
      }
    }

    let pick = null;
    if (S.pickups && S.pickups.length) {
      let pv = 0, bp = null;
      let lowestHp = me.hp;
      for (const a of allies) if (a.hp < lowestHp) lowestHp = a.hp;
      for (const p of S.pickups) {
        const dp = dist(me.x, me.y, p.x, p.y);
        if (dp > 250) continue;
        const isSpawnSide = dist(p.x, p.y, 220, 360) < 45 || dist(p.x, p.y, 900, 360) < 45;
        if (isSpawnSide && S.tick < 900) continue;
        let v = 0;
        if (p.type === 'heal') {
          v = me.hp < 72 && me.hp <= lowestHp + 6
            ? ((100 - me.hp) / 100) * 2.6 + 0.5 : 0;
        } else if (p.type === 'shield') {
          v = me.shield > 0 ? 0 : 1.05;   // 护盾归 HY
        } else if (p.type === 'rapid') {
          v = me.rapid ? 0 : (glm ? 0.35 : 1.0); // 极速让 GLM
        }
        v /= (1 + dp / 200);
        if (v > pv) { pv = v; bp = { x: p.x, y: p.y }; }
      }
      if (pv >= 0.35) pick = { x: bp.x, y: bp.y, path: true, prio: clamp(pv * 1.8, 1.2, 2.8) };
    }

    if (pick && (me.hp <= 45 || (!enemyOwns && !contested && pick.prio > 1.5))) goal = pick;
    else if (hold) goal = hold;
    else if (pick) goal = pick;
  }

  let goalAngle = me.angle;
  if (goal) {
    if (!M.path || S.tick - M.pathTick > 12 || !M.pathGoal ||
        dist(goal.x, goal.y, M.pathGoal.x, M.pathGoal.y) > 45) {
      M.path = findPath(me.x, me.y, goal.x, goal.y);
      M.pathGoal = { x: goal.x, y: goal.y };
      M.pathTick = S.tick;
    }
    let tx = goal.x, ty = goal.y;
    if (M.path && M.path.length) {
      while (M.path.length > 1 && dist(me.x, me.y, M.path[0].x, M.path[0].y) < TS * 0.72) M.path.shift();
      let wp = M.path[0];
      for (let k = Math.min(3, M.path.length - 1); k >= 1; k--) {
        if (lineTankFree(me.x, me.y, M.path[k].x, M.path[k].y)) { wp = M.path[k]; break; }
      }
      tx = wp.x; ty = wp.y;
    }
    goalAngle = Math.atan2(ty - me.y, tx - me.x);
  } else M.path = null;

  // 躲弹：跳过友弹；保留前进分量的单向横移 + 受击降速
  let dxD = 0, dyD = 0, dodgeUrg = 0;
  const bulletSamples = [];
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    if (!friendlyFire && b.team && myTeam && b.team === myTeam) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 1) continue;
    const rem = clamp((b.maxBounces != null ? b.maxBounces : maxBounces) - (b.bounces || 0), 0, 3);
    const tr = traceShot(b.x, b.y, b.vx / spd, b.vy / spd, rem, 520);
    let acc = 0, bestD = Infinity, bs = null, btt = 0, bcx = 0, bcy = 0;
    for (const s of tr.segs) {
      const l2 = s.len * s.len;
      let u = l2 > 0 ? ((me.x - s.x0) * (s.x1 - s.x0) + (me.y - s.y0) * (s.y1 - s.y0)) / l2 : 0;
      u = clamp(u, 0, 1);
      const cx = s.x0 + u * (s.x1 - s.x0), cy = s.y0 + u * (s.y1 - s.y0);
      const d = dist(me.x, me.y, cx, cy);
      const tt = (acc + u * s.len) / spd;
      if (d < bestD && tt < 0.95) { bestD = d; bs = s; btt = tt; bcx = cx; bcy = cy; }
      const steps = Math.max(1, Math.ceil(s.len / 24));
      for (let i = 1; i <= steps; i++) {
        const uu = i / steps;
        const t = (acc + uu * s.len) / spd;
        if (t > 0.7) break;
        bulletSamples.push({ x: s.x0 + (s.x1 - s.x0) * uu, y: s.y0 + (s.y1 - s.y0) * uu, t });
      }
      acc += s.len;
    }
    const danger = tankR + bulletR + 24;
    if (bs && bestD < danger) {
      const w = (1 - bestD / danger) * (1 - btt / 0.95) * clamp((b.damage || baseDmg) / 14, 0.8, 2.0);
      let px = -bs.dirY, py = bs.dirX;
      if (px * (me.x - bcx) + py * (me.y - bcy) < 0) { px = -px; py = -py; }
      dxD += px * w * 4.0; dyD += py * w * 4.0;
      dodgeUrg = Math.max(dodgeUrg, w);
    }
  }

  function dirDanger(a) {
    let s = 0;
    const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
    for (let k = 1; k <= 3; k++) {
      const t = k * 0.15;
      const fx2 = me.x + vx * t, fy2 = me.y + vy * t;
      for (let i = 0; i < bulletSamples.length; i++) {
        const q = bulletSamples[i];
        if (Math.abs(q.t - t) > 0.085) continue;
        const d = dist(fx2, fy2, q.x, q.y);
        if (d < 28) s += (28 - d) / 28 * (1.1 / k);
      }
    }
    return s;
  }

  const lnx = -Math.sin(goalAngle), lny = Math.cos(goalAngle);
  if (S.tick - M.dodgeTick > 12) {
    M.dodgeTick = S.tick;
    const lScore = dxD * lnx + dyD * lny - dirDanger(goalAngle + Math.PI / 2) * 1.5;
    const rScore = -dxD * lnx - dyD * lny - dirDanger(goalAngle - Math.PI / 2) * 1.5;
    M.dodgeSign = lScore >= rScore ? 1 : -1;
  }
  let desiredAngle = goalAngle;
  if (dodgeUrg > 0.22) {
    const blend = clamp(dodgeUrg * 0.85, 0.35, 0.85);
    const da = goalAngle + M.dodgeSign * Math.PI / 2;
    desiredAngle = Math.atan2(
      Math.sin(goalAngle) * (1 - blend) + Math.sin(da) * blend,
      Math.cos(goalAngle) * (1 - blend) + Math.cos(da) * blend);
  }

  let sepX = 0, sepY = 0;
  for (const o of enemies) {
    const d = dist(me.x, me.y, o.x, o.y);
    if (d < 46 && d > 0.1) {
      const w = (46 - d) / 46;
      sepX += (me.x - o.x) / d * w;
      sepY += (me.y - o.y) / d * w;
    }
  }
  for (const o of allies) {
    const d = dist(me.x, me.y, o.x, o.y);
    if (d < 36 && d > 0.1) {
      const w = (36 - d) / 36;
      sepX += (me.x - o.x) / d * w;
      sepY += (me.y - o.y) / d * w;
    }
  }
  const sepA = Math.hypot(sepX, sepY) > 0.05 ? Math.atan2(sepY, sepX) : null;

  const baseA = desiredAngle;
  let bestS = -Infinity;
  const offs = [0, 0.28, -0.28, 0.6, -0.6, 1.0, -1.0, 1.55, -1.55, 2.3, -2.3];
  for (const off of offs) {
    const a = baseA + off;
    const fd = freeDist(a, 90);
    let sc = Math.cos(off) * 2.0 + fd / 90 * 1.5 - (fd < 28 ? 2.5 : 0) - dirDanger(a) * 2.0;
    if (sepA != null) sc += Math.cos(wrap(a - sepA)) * 0.9;
    if (sc > bestS) { bestS = sc; desiredAngle = a; }
  }
  if (M.steerAngle == null) M.steerAngle = desiredAngle;
  M.steerAngle = wrap(M.steerAngle + clamp(wrap(desiredAngle - M.steerAngle), -0.22, 0.22));
  desiredAngle = M.steerAngle;
  if (M.escape > 0) { desiredAngle = M.escapeDir; M.escape--; }

  const diff = wrap(desiredAngle - me.angle);
  if (M.revMode > 0) M.revMode--;
  else if (M.revMode < 0) M.revMode++;
  let reverse;
  if (M.revMode === 0) {
    reverse = Math.abs(diff) > 1.55;
    M.revMode = reverse ? 10 : -10;
  } else reverse = M.revMode > 0;
  if (reverse ? freeDist(me.angle + Math.PI, 70) < 18 : freeDist(me.angle, 70) < 18) {
    reverse = !reverse;
    M.revMode = reverse ? 10 : -10;
  }
  let move, turn;
  const hitBrake = S.tick - M.hitTick <= 10 && dodgeUrg > 0.3 ? 0.45
    : (dodgeUrg > 0.55 ? 0.62 : 1);
  if (reverse) {
    const bd = wrap(desiredAngle + Math.PI - me.angle);
    turn = clamp(bd / 0.28, -1, 1);
    move = -Math.max(0.65, Math.cos(bd)) * hitBrake;
  } else {
    turn = clamp(diff / 0.28, -1, 1);
    move = Math.max(0.55, Math.cos(diff)) * hitBrake;
  }

  M.hist.push({ x: me.x, y: me.y });
  if (M.hist.length > 18) M.hist.shift();
  if (M.hist.length >= 18 && M.escape <= 0) {
    const first = M.hist[0];
    if (dist(me.x, me.y, first.x, first.y) < 11) {
      M.stuck++;
      if (M.stuck >= 5) {
        let ba = me.angle, bf = -1;
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8, f = freeDist(a, 140);
          if (f > bf) { bf = f; ba = a; }
        }
        M.escapeDir = bf < 15 ? wrap(me.angle + Math.PI * 0.7) : ba;
        M.escape = 26; M.stuck = 0; M.hist.length = 0; M.revMode = 0;
      }
    } else M.stuck = 0;
  }

  // 无线电：仅发约定短码，不解析敌方 say、不转述私聊
  let say = null;
  if (hillOn && S.tick - M.lastSayTick >= 150) {
    let code = null;
    if (shiftIn <= 180 && shiftIn >= 0 && M.lastShiftTick !== HILL.nextShiftTick) {
      code = '转 我探新圈';
      M.lastShiftTick = HILL.nextShiftTick;
    } else if (S.tick - M.takeOverTick >= 0 && S.tick - M.takeOverTick < 90 &&
               role === '接' && dist(me.x, me.y, hillX, hillY) < hillR + 40) {
      code = '接 我入圈';
    } else if (enemyOwns && dist(me.x, me.y, hillX, hillY) < hillR + 30) {
      code = '断 冲圈停分';
    } else if (focusOn && lowInHill && lowInHill.hp <= 42 && contested) {
      code = '打 圈内残血';
    } else if (cap && cap.hp <= 35 && role === '接') {
      code = '接 我入圈';
    }
    if (code && (M.saidCodes[code] == null || S.tick - M.saidCodes[code] > 300)) {
      M.saidCodes[code] = S.tick;
      M.lastSayTick = S.tick;
      say = code;
    }
  }

  return { move, turn, aimAngle, fire, say };
}
