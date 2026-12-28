'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '金队左翼到位，圈里见';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内别想安静得分', '提前量算对了', '这发是借墙打的，签收'];
const CAPTAIN = 'gpt-6-2-sol', WING2 = 'hy-4-flash';

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {}, SC = state.scenario || {};
  const BSPD = num(R.bulletSpeed, 360), TSPD = num(R.tankSpeed, 105);
  const DMG = num(R.damage, 14) || 14, BMAX = Math.max(0, num(R.bounces, 1));
  const CTR = num(C.chassisTurnRate, 3.8), TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const maxHp = num(S.maxHp, 100) || 100;
  const lowHp = S.hp < maxHp * 0.5;
  const CLR = TR + 0.5, BLK = TR - 1, myTeam = S.team;
  const mapKey = [state.rulesVersion, SC.mapIndex, SC.matchIndex].join(':');
  if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; m.hx = undefined; }
  if (!m.heard) m.heard = Object.create(null);

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2), T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);

  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : 0;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    return t === T_BRICK && brickAlive(c, r);
  }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), step = d / n;
    const px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) {
      const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false;
    }
    return true;
  }

  // ---------- bullet simulation (steel and bounds reflect, bricks absorb) ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb, SL) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * SL, ny = y + dy * SL, hit = false;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * BR - nx; dx = -dx; hit = true; }
      else if (nx > W - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * (W - BR) - nx; dx = -dx; hit = true; }
      if (ny < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * BR - ny; dy = -dy; hit = true; }
      else if (ny > H - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * (H - BR) - ny; dy = -dy; hit = true; }
      if (hit) { x = nx; y = ny; if (cb && cb(x, y, i)) return { end: 'cb', x, y, i }; continue; }
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== Math.floor(x / TS) || r !== Math.floor(y / TS)) {
        const t = tile(c, r);
        if (t === T_STEEL) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
          if (c !== pc) { nx = dx > 0 ? c * TS - BR : (c + 1) * TS + BR; dx = -dx; }
          if (r !== pr) { ny = dy > 0 ? r * TS - BR : (r + 1) * TS + BR; dy = -dy; }
          x = nx; y = ny;
          continue;
        }
        if (t === T_BRICK && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy;
    const a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a);
        if (t1 > 0) best = t1;
        if (t2 > 0 && t2 < best) best = t2;
      }
    }
    if (!isFinite(best)) best = Math.sqrt(c) / BSPD;
    return best;
  }

  // ---------- context ----------
  const enemies = [];
  for (const e of (state.enemies || [])) if (e && e.hp > 0) enemies.push(e);
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const bullets = state.bullets || [], pickups = state.pickups || [];

  // ---------- hill ----------
  const HL = state.hill || {};
  const hasHill = HL.active !== false && isFinite(HL.x) && isFinite(HL.y);
  const hx = hasHill ? HL.x : W / 2, hy = hasHill ? HL.y : H / 2;
  const hr = hasHill && isFinite(HL.radius) ? HL.radius : 92;
  const shiftAt = isFinite(HL.nextShiftTick) ? HL.nextShiftTick : Infinity;
  if (m.hx === undefined || hyp(m.hx - hx, m.hy - hy) > 6) {
    if (m.hx !== undefined) {
      m.plan = null; m.shiftT = tick;
      if (tick - num(m.shiftSaid, -999) > 120 && !allies.some(a => a.say && a.say[0] === '转')) {
        m.sayText = '转'; m.sayUntil = tick + 45; m.shiftSaid = tick;
      }
    }
    m.hx = hx; m.hy = hy;
    const fx = S.x - hx, fy = S.y - hy, L = hyp(fx, fy) || 1;
    m.faceX = fx / L; m.faceY = fy / L;
  }
  const faceX = num(m.faceX, 1), faceY = num(m.faceY, 0);
  const leftX = -faceY, leftY = faceX;
  const preShift = shiftAt > tick && shiftAt - tick < 300;
  const inHill = (o) => hyp(o.x - hx, o.y - hy) < hr;
  const myIn = inHill(S);
  let foesIn = 0;
  for (const e of enemies) if (inHill(e)) foesIn++;
  const matesIn = allies.reduce((n, a) => n + (inHill(a) ? 1 : 0), 0);

  // enemy pressure direction, seen from the hill
  let ebx = -faceX, eby = -faceY;
  {
    let cx = 0, cy = 0, n = 0, bd = Infinity, bx = 0, by = 0;
    for (const e of enemies) {
      const d = hyp(e.x - hx, e.y - hy);
      if (d < 380) { cx += e.x - hx; cy += e.y - hy; n++; }
      if (d < bd) { bd = d; bx = e.x - hx; by = e.y - hy; }
    }
    const L = hyp(cx, cy);
    if (n && L > 40) { ebx = cx / L; eby = cy / L; }
    else if (n && hyp(bx, by) > 1) { ebx = bx / hyp(bx, by); eby = by / hyp(bx, by); }
  }

  // ---------- radio: 打+target focus, 接 cover, 转 shift ----------
  for (const a of allies) {
    if (!a.say || m.heard[a.id] === a.say) continue;
    m.heard[a.id] = a.say;
    const s = a.say;
    if (s[0] === '转') { m.shiftT = tick; continue; }
    if (s[0] === '接') { m.coverUntil = tick + 300; continue; }
    if (s[0] !== '打' && s[0] !== '1') continue;
    let hit = null;
    for (const e of enemies) if (e.botId && s.indexOf(e.botId) >= 0) { hit = e; break; }
    if (!hit && s[0] === '打') {
      let dx = 0, dy = 0;
      if (/东|右/.test(s)) dx += 1;
      if (/西|左/.test(s)) dx -= 1;
      if (/南|下/.test(s)) dy += 1;
      if (/北|上/.test(s)) dy -= 1;
      if (dx || dy) {
        let bv = -Infinity;
        for (const e of enemies) {
          const d = hyp(e.x - hx, e.y - hy) + 1;
          const v = ((e.x - hx) * dx + (e.y - hy) * dy) / d;
          if (v > bv) { bv = v; hit = e; }
        }
      }
    }
    if (hit) { m.focusId = hit.id; m.focusUntil = tick + 240; }
  }
  const focusId = (m.focusUntil > tick) ? m.focusId : undefined;
  const covering = m.coverUntil > tick;
  let coverId;
  if (covering && focusId === undefined) {
    let hurt = null;
    for (const a of allies) if (!hurt || a.hp < hurt.hp) hurt = a;
    if (hurt) {
      let bd = 260;
      for (const e of enemies) { const d = hyp(e.x - hurt.x, e.y - hurt.y); if (d < bd) { bd = d; coverId = e.id; } }
    }
  }

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1 || hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, DMG) / DMG });
  }
  for (const e of enemies) {
    if (hyp(e.x - S.x, e.y - S.y) > 320 || (e.cooldown || 0) > 0.12) continue;
    const ta = e.turretAngle || 0;
    if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    let x = e.x + Math.cos(ta) * ((e.radius || 18) + 2), y = e.y + Math.sin(ta) * ((e.radius || 18) + 2);
    for (let k = 0; k <= HZ; k++) {
      p[2 * k] = x; p[2 * k + 1] = y;
      x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt;
    }
    tracks.push({ p, dmg: 0.45 });
  }

  // ---------- pickups: heal to the lowest hp, shield to the other wing, rapid is mine ----------
  let pickup = null, pkScore = 14;
  const wing2Alive = allies.some(a => a.botId === WING2);
  const toHX = hx - S.x, toHY = hy - S.y, toHD = hyp(toHX, toHY) || 1;
  for (const p of pickups) {
    const dxp = p.x - S.x, dyp = p.y - S.y, d = hyp(dxp, dyp);
    if (d > 360) continue;
    let v = 0;
    if (p.type === 'heal') {
      if (S.hp >= maxHp * 0.62) continue;
      v = (maxHp - S.hp) * 0.6 + 20;
      let yieldIt = false;
      for (const a of allies) if (a.hp < S.hp - 10 && hyp(a.x - p.x, a.y - p.y) + 50 < d) { yieldIt = true; break; }
      if (yieldIt) continue;
    } else {
      if (p.type === 'shield') { if (S.shield) continue; if (wing2Alive && d > 60) continue; v = 70; }
      else if (p.type === 'rapid') { if (S.rapid) continue; v = 50; }
      if (v > 0) {
        if (d > 260) continue;
        const off = Math.abs(dxp * toHY - dyp * toHX) / toHD;
        if (off > 110 && d > 80) continue;
        if (lowHp) v *= 0.4;
      }
    }
    if (v <= 0) continue;
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + 40 < d) v *= 0.35;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- pathfinding ----------
  function dijkstra(gc, gr, allowBrick) {
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      if (t === T_STEEL) return false;
      return allowBrick || t !== T_BRICK || !brickAlive(c, r);
    };
    if (!okc(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++)
        for (let dr = -rad; dr <= rad && !found; dr++)
          for (let dc = -rad; dc <= rad; dc++)
            if (okc(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    const si = r0 * COLS + c0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      if (bi === si) break;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!okc(c, r)) continue;
          if (dc && dr && (!okc(bc + dc, br) || !okc(bc, br + dr))) continue;
          const t = tile(c, r);
          let co = (t === T_BRICK && brickAlive(c, r)) ? 8 : (t === T_MUD ? 3 : (t === T_BOOST ? 0.6 : 1));
          if (dc && dr) co *= 1.414;
          const ni = r * COLS + c, nd = bd + co;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR)) return { x: gx, y: gy, brick: false };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, allow: false, dist: dijkstra(gc, gr, false) };
    }
    let D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0]) && !m.plan.allow) {
      m.plan.allow = true; m.plan.dist = dijkstra(gc, gr, true); D = m.plan.dist;
    }
    if (!isFinite(D[r0 * COLS + c0]) || (c0 === gc && r0 === gr)) return { x: gx, y: gy, brick: solidAt(gx, gy) };
    const allow = m.plan.allow;
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      return t !== T_STEEL && (allow || t !== T_BRICK || !brickAlive(c, r));
    };
    const nextCell = (cc, rr, pc, pr) => {
      let bc = -1, br = -1, bd = D[rr * COLS + cc];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = cc + dc, r = rr + dr;
          if (!okc(c, r) || (c === pc && r === pr)) continue;
          if (dc && dr && (!okc(cc + dc, rr) || !okc(cc, rr + dr))) continue;
          const v = D[r * COLS + c];
          if (v < bd) { bd = v; bc = c; br = r; }
        }
      }
      return (bc >= 0) ? { c: bc, r: br } : null;
    };
    let n = nextCell(c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy, brick: false };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(cc, rr, pc, pr);
      if (!n2) break;
      const w2x = n2.c * TS + TS / 2, w2y = n2.r * TS + TS / 2;
      if (!clearLine(S.x, S.y, w2x, w2y, CLR)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    const wx = cc * TS + TS / 2, wy = rr * TS + TS / 2;
    return { x: wx, y: wy, brick: solidAt(wx, wy) };
  }

  // ---------- goal: left wing spot inside the ring; enter the ring when nobody holds it ----------
  const captainAlive = allies.some(a => a.botId === CAPTAIN);
  const captainIn = allies.some(a => a.botId === CAPTAIN && inHill(a));
  const wing2In = allies.some(a => a.botId === WING2 && inHill(a));
  const mustEnter = !myIn && matesIn === 0;
  let holdCentre = mustEnter || (!captainAlive && !wing2In && !covering);
  let ox, oy;
  if (holdCentre) {
    ox = ebx * hr * 0.2; oy = eby * hr * 0.2;
  } else if (captainIn && S.hp < maxHp * 0.35 && foesIn === 0) {
    ox = -ebx * hr * 0.55; oy = -eby * hr * 0.55;
  } else {
    ox = leftX * hr * 0.56 + faceX * hr * 0.18 + ebx * hr * 0.1;
    oy = leftY * hr * 0.56 + faceY * hr * 0.18 + eby * hr * 0.1;
  }
  { const L = hyp(ox, oy), lim = hr * 0.68; if (L > lim) { ox *= lim / L; oy *= lim / L; } }
  if (preShift && myIn) { ox *= 0.3; oy *= 0.3; }
  let gx = hx + ox, gy = hy + oy;
  const shifting = tick - num(m.shiftT, -999) < 150;
  const path = followPath(pickup ? pickup.x : gx, pickup ? pickup.y : gy);
  const brickGoal = !pickup && path.brick && hyp(path.x - S.x, path.y - S.y) < 200;

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  let nearest = null;
  for (const e of enemies) { const d = hyp(e.x - S.x, e.y - S.y); if (!nearest || d < nearest.d) nearest = { e, d }; }
  const byId = Object.create(null);
  let best = null, blockedBest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 600) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.6) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      for (const a of allies) {
        if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; return true; }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly) continue;
    const eh = hyp(e.x - hx, e.y - hy);
    const spd = hyp(e.vx || 0, e.vy || 0);
    let score = 400 - d * 0.6 - t * 160;
    if (eh < hr + 30) score += 220; else if (eh < hr + 140) score += 80;
    if (e.hp <= DMG) score += 200; else if (e.hp <= DMG * 2) score += 110;
    if (e.shield) score -= 30;
    if (e.id === focusId) score += 260;
    if (e.id === coverId) score += 150;
    if (spd < 20) score += 40;
    if (d < 130) score += 60;
    const cand = { e, d, t, aim, er, px, py, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 90 && keep.score > best.score - 80) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel faces (mirror geometry), verified by simulation
  const findBounce = (e) => {
    if (m.steelKey !== mapKey) {
      m.steelKey = mapKey; m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === T_STEEL) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const er = e.radius || 18;
    const cands = [];
    const consider = (mx, my, isVert, w, lo, hi) => {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let s, bp;
      if (isVert) { if (Math.abs(dx) < 1e-6) return; s = (w - S.x) / dx; bp = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; s = (w - S.y) / dy; bp = S.x + dx * s; }
      if (!(s > 0.03 && s < 0.97)) return;
      if (bp < lo || bp > hi) return;
      cands.push({ aim: Math.atan2(dy, dx), L });
    };
    consider(-qx, qy, true, BR, BR, H - BR);
    consider(2 * W - qx, qy, true, W - BR, BR, H - BR);
    consider(qx, -qy, false, BR, BR, W - BR);
    consider(qx, 2 * H - qy, false, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const x0 = s[0] * TS, x1 = x0 + TS, y0 = s[1] * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 4) break;
      const t = cd.L / BSPD + 0.03;
      const px = e.x + evx * t, py = e.y + evy * t;
      let ok = false;
      const ca = Math.cos(cd.aim), sa = Math.sin(cd.aim);
      walk(S.x + ca * (TR + 2), S.y + sa * (TR + 2), ca, sa, 0, 1, Math.ceil(cd.L / 6) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  // verify the shot along the angle the barrel really has this frame
  const shotClear = (cand, ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let ok = false;
    walk(S.x + ca * (TR + 3), S.y + sa * (TR + 3), ca, sa, 0, BMAX, Math.ceil(cand.d / 6) + 6, (x, y) => {
      for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 1) return true;
      if (hyp(x - cand.px, y - cand.py) < cand.er + BR - 2) { ok = true; return true; }
      return false;
    }, 6);
    return ok;
  };

  let fireAim = null, fireTol = 0.03, fireKind = 'direct', fireCand = null;
  if (best) {
    fireAim = best.aim; fireCand = best;
    fireTol = clamp(best.er / Math.max(best.d, 40) * 0.8 + (best.d < 150 ? 0.04 : 0), 0.025, 0.1);
  } else if (nearest && nearest.d < 440) {
    const bA = findBounce(nearest.e);
    if (bA !== null) { fireAim = bA; fireTol = 0.02; fireKind = 'bounce'; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 320 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 && hyp(blockedBest.e.x - hx, blockedBest.e.y - hy) < hr + 60) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x); fireTol = 0.05; fireKind = 'brick';
    }
  }
  // close range: always track and take the shot if the barrel line is clear of allies
  if (fireAim === null && nearest && nearest.d < 150) {
    const cand = byId[nearest.e.id];
    if (cand) { fireAim = cand.aim; fireCand = cand; fireTol = 0.05; fireKind = 'direct'; }
  }
  if (fireAim === null && brickGoal) {
    fireAim = Math.atan2(path.y - S.y, path.x - S.x); fireTol = 0.06; fireKind = 'brick';
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    const err = na(fireAim - turret);
    if (ready && Math.abs(err) < fireTol) {
      let go = true;
      if (fireKind === 'direct') go = shotClear(fireCand, Math.abs(err) < 0.02 ? fireAim : turret);
      out.fire = go;
    }
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- desired direction ----------
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  if (m.flipAt === undefined || tick > m.flipAt) { m.strafeDir = rnd() < 0.5 ? -1 : 1; m.flipAt = tick + 30 + rnd() * 40; }
  if (exposed && Math.abs(na(Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x) - (exposed.e.turretAngle || 0))) < 0.14 &&
      tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  {
    const g = path, gd = hyp(g.x - S.x, g.y - S.y);
    let w = pickup ? 2.2 : (myIn ? 1.0 : 1.7);
    if (mustEnter || shifting) w = 2.6;
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, w);
  }
  if (!pickup) {
    const dH = hyp(S.x - hx, S.y - hy);
    if (dH > hr - 24 && dH > 1) add((hx - S.x) / dH, (hy - S.y) / dH, mustEnter ? 4.5 : 3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const prefD = mustEnter ? 80 : 150;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, mustEnter ? 1.5 : (myIn ? 0.8 : 1.2));
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    const dH = hyp(S.x - hx, S.y - hy);
    const strafeOk = (x, y) => !solidAt(x, y) && (pickup || hyp(x - hx, y - hy) < hr - 14 || dH > hr + 60);
    if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) {
      sx = -sx; sy = -sy;
      if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) { sx = 0; sy = 0; }
    }
    add(sx, sy, 1.1);
  } else if (fireAim === null && nearest && nearest.d < 300) {
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.0);
  }
  // walls: keep half a body of clearance
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      const reach = TR + 34;
      if (d > reach || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((reach - d) / reach, 2) * 3.2);
    }
  }
  // separation
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 120 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (120 - d) / 120 * 1.5);
  }
  for (const o of allies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.0);
  }

  // ---------- base control ----------
  const ang = S.angle || 0, spd = hyp(S.vx || 0, S.vy || 0);
  const wl = hyp(wx, wy);
  let moveG = 0, turnG = 0;
  if (wl > 0.05) {
    const eF = na(Math.atan2(wy, wx) - ang);
    let rev = false;
    if (m.rev ? Math.abs(eF) > 1.7 : Math.abs(eF) > 2.3) rev = true;
    m.rev = rev;
    const e = rev ? na(eF - PI) : eF;
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, ca = Math.cos(ang), sa = Math.sin(ang), look = TR + 8 + Math.min(spd, 105) * 0.2;
    let wallAhead = false;
    for (let k = -1; k <= 1; k++) {
      const o = k * 14;
      if (solidAt(S.x + ca * fx * look - sa * o, S.y + sa * fx * look + ca * o)) { wallAhead = true; break; }
    }
    if (wallAhead) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge ----------
  if (tracks.length) {
    const ACC = 0.2;
    const tileAt = (x, y) => tile(Math.floor(x / TS), Math.floor(y / TS));
    const blocked = (x, y) => solidAt(x + BLK, y) || solidAt(x - BLK, y) || solidAt(x, y + BLK) || solidAt(x, y - BLK);
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t = tileAt(x, y);
        const cap = TSPD * (t === T_MUD ? MUDS : (t === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (blocked(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
    const evalCand = (P, mv, tn, kind) => {
      let s = kind ? 1.2 : 0;
      if (!kind && mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (blocked(x, y)) s -= 1.5 * w;
        if (!pickup && hyp(x - hx, y - hy) > hr - 12) s -= 8 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
    let bestS = -Infinity, bm = moveG, bt = turnG;
    const test = (mv, tn, kind) => {
      const s = evalCand(simulate(mv, tn), mv, tn, kind);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    };
    test(moveG, turnG, 1);
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) test(i < 5 ? 1 : -1, TNS[i % 5], 0);
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  const hardStuck = m.stuckT > 1.0;
  if (Math.abs(out.move) > 0.4 && spd < 12 && !brickGoal) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length || hardStuck) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  const sayNow = (txt, dur) => { m.sayText = txt; m.sayUntil = tick + dur; };
  if ((S.kills || 0) > (m.kills || 0)) { m.kills = S.kills || 0; sayNow(KILL_LINES[m.kills % KILL_LINES.length], 90); }
  if (tick <= 1 && !m.opened) { m.opened = true; sayNow(OPEN_LINE, 90); }
  if (best && focusId === undefined && tick - num(m.focusAt, -999) > 150 && hyp(best.e.x - hx, best.e.y - hy) < hr + 30) {
    m.focusAt = tick; m.focusId = best.e.id; m.focusUntil = tick + 240;
    sayNow('打' + (best.e.botId || ''), 60);
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
