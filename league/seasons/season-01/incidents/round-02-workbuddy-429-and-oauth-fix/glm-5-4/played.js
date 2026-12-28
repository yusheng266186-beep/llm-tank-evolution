'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别躲，全图都看得见', '这发是借墙打的'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  out.aimAngle = S.turretAngle || 0;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const BSPD = +R.bulletSpeed || 360;
  const BMAX = R.bounces === undefined ? 1 : +R.bounces;
  const TTR = +C.turretTurnRate || 6.5;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  function rnd() { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; }

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return TL.steel;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : TL.empty;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === TL.steel) return true;
    if (t === TL.brick) return brickAlive(c, r);
    return false;
  }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function muddy(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)) === TL.mud; }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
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

  // ---------- bullet simulation ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * 6, ny = y + dy * 6, hit = false;
      if (nx < BR) { nx = BR; dx = -dx; hit = true; }
      else if (nx > W - BR) { nx = W - BR; dx = -dx; hit = true; }
      if (ny < BR) { ny = BR; dy = -dy; hit = true; }
      else if (ny > H - BR) { ny = H - BR; dy = -dy; hit = true; }
      if (hit) {
        if (b >= maxB) return { end: 'wall', x: nx, y: ny, i };
        b++; x = nx; y = ny;
        if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
        continue;
      }
      const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== pc || r !== pr) {
        const t = tile(c, r);
        if (t === TL.steel) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          if (c !== pc && r !== pr) { dx = -dx; dy = -dy; }
          else if (c !== pc) dx = -dx;
          else dy = -dy;
          continue;
        }
        if (t === TL.brick && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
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
  const enemies = state.enemies || [], allies = state.allies || [], bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const zdist = hyp(S.x - zx, S.y - zy);
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const lowHp = S.hp < 40;
  const turret = S.turretAngle || 0;

  // ---------- threat: incoming bullets ----------
  let dodge = null, dodgeScore = -Infinity;
  const myTeam = S.team;
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const sp = hyp(b.vx || 0, b.vy || 0);
    if (sp < 1) continue;
    const dx = b.vx / sp, dy = b.vy / sp;
    const rx = S.x - b.x, ry = S.y - b.y;
    if (hyp(rx, ry) > 420 && (rx * dx + ry * dy) < 0) continue;
    let ev = null;
    walk(b.x, b.y, dx, dy, b.bounces || 0, (b.maxBounces === undefined ? BMAX : b.maxBounces), 60, (x, y, i) => {
      const t = (i + 1) * dt;
      const px = S.x + (S.vx || 0) * t * 0.7, py = S.y + (S.vy || 0) * t * 0.7;
      const d = hyp(x - px, y - py), need = TR + BR + 4 + t * 45;
      if (d < need) { ev = { d, need, t }; return true; }
      return false;
    });
    if (ev) {
      const sc = ev.need - ev.d + (1 - Math.min(ev.t, 1)) * 30;
      if (sc > dodgeScore) { dodgeScore = sc; dodge = { dx, dy, bx: b.x, by: b.y }; }
    }
  }
  let dnx = 0, dny = 0;
  if (dodge) {
    const cross = dodge.dx * (S.y - dodge.by) - dodge.dy * (S.x - dodge.bx);
    let s = cross < 0 ? 1 : -1;
    if (Math.abs(cross) < 6) s = (dodge.dy * (zx - S.x) - dodge.dx * (zy - S.y)) > 0 ? 1 : -1;
    // keep the same side for a short while so the tank does not jitter between bullets
    if (m.dodgeSide !== undefined && tick - (m.dodgeTick || -999) < 25) s = m.dodgeSide;
    const inMud = muddy(S.x, S.y);
    const bad = (x, y) => solidAt(x, y) || (!inMud && muddy(x, y));
    if (bad(S.x + dodge.dy * s * 55, S.y - dodge.dx * s * 55) || bad(S.x + dodge.dy * s * 30, S.y - dodge.dx * s * 30)) s = -s;
    m.dodgeSide = s; m.dodgeTick = tick;
    dnx = dodge.dy * s; dny = -dodge.dx * s;
  }

  // ---------- fire control ----------
  let bestDirect = null, bestBlocked = null, nearest = null, aimed = false;
  const byId = {};
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const mx = S.x + Math.cos(aim) * (TR + 3), my = S.y + Math.sin(aim) * (TR + 3);
    let allyHit = false;
    const res = walk(mx, my, Math.cos(aim), Math.sin(aim), 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 6, (x, y) => {
      for (const a of allies) {
        if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { allyHit = true; return true; }
      }
      return hyp(x - px, y - py) < TR + 1;
    });
    const toMe = Math.atan2(S.y - e.y, S.x - e.x);
    if (d < 460 && Math.abs(na(toMe - (e.turretAngle || 0))) < 0.22 && clearLine(S.x, S.y, e.x, e.y, 0)) aimed = true;
    if (allyHit) continue;
    const cand = { e, d, t, aim, px, py, res };
    cand.score = 1000 - d - t * 150 + (e.hp <= 14 ? 250 : 0) + (e.hp <= 28 ? 80 : 0) - (e.shield ? 50 : 0);
    byId[e.id] = cand;
    if (res.end === 'cb') { if (!bestDirect || cand.score > bestDirect.score) bestDirect = cand; }
    else if (!bestBlocked || cand.score > bestBlocked.score) bestBlocked = cand;
  }
  // target stickiness: keep the current target unless it dies, loses its line, or a clearly better one appears
  if (bestDirect) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 150 && keep.score > bestDirect.score - 120) bestDirect = keep;
    if (m.tgtId !== bestDirect.e.id) { m.tgtId = bestDirect.e.id; m.tgtHold = 0; }
    else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  function tryBounce(cand) {
    const e = cand.e;
    const base = [[-e.x, e.y, 0], [2 * W - e.x, e.y, 1], [e.x, -e.y, 2], [e.x, 2 * H - e.y, 3]];
    let wall = -1, Lmin = Infinity;
    for (const b of base) { const L = hyp(b[0] - S.x, b[1] - S.y); if (L < Lmin) { Lmin = L; wall = b[2]; } }
    const t = Lmin / BSPD;
    if (t > 1.15) return null;
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const px = e.x + evx * t, py = e.y + evy * t;
    let M;
    if (wall === 0) M = [-px, py];
    else if (wall === 1) M = [2 * W - px, py];
    else if (wall === 2) M = [px, -py];
    else M = [px, 2 * H - py];
    const ang = Math.atan2(M[1] - S.y, M[0] - S.x);
    const L = hyp(M[0] - S.x, M[1] - S.y);
    const mx = S.x + Math.cos(ang) * (TR + 3), my = S.y + Math.sin(ang) * (TR + 3);
    let ok = false, blocked = false;
    walk(mx, my, Math.cos(ang), Math.sin(ang), 0, BMAX, Math.ceil(L / 6) + 8, (x, y) => {
      for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
      if (hyp(x - px, y - py) < TR - 2) { ok = true; return true; }
      return false;
    });
    return (ok && !blocked) ? { aim: ang, t } : null;
  }

  const ready = !(S.cooldown > 0.05);
  let fireAim = null, fireTol = 0.025;
  if (bestDirect) {
    fireAim = bestDirect.aim;
    // aim tolerance scales with the target's angular size (about 12px of lateral error)
    fireTol = Math.min(0.07, 12 / Math.max(bestDirect.d, 40));
  } else if (ready) {
    const src = bestBlocked || nearest;
    const b = (src && src.d < 500) ? tryBounce(src) : null;
    if (b) { fireAim = b.aim; fireTol = 0.025; }
    else if (bestBlocked && bestBlocked.res.end === 'brick' && bestBlocked.d < 420) {
      fireAim = Math.atan2(bestBlocked.res.y - S.y, bestBlocked.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 15;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > 520) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 20) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < 70 ? 120 - S.hp : 0;
    else if (p.type === 'shield') v = S.shield ? 5 : 60;
    else if (p.type === 'rapid') v = S.rapid ? 5 : 60;
    if (v <= 0) continue;
    let eNear = Infinity, aNear = Infinity;
    for (const e of enemies) if (e.hp > 0) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    for (const a of allies) if (a.hp > 0) aNear = Math.min(aNear, hyp(a.x - p.x, a.y - p.y));
    if (eNear + 60 < d && S.hp < 60) v -= 40;
    if (aNear + 30 < d) v -= 50;
    const sc = v - d * 0.12;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor ----------
  if (!m.anchor || tick - (m.anchorTick || -999) >= 15 || hyp(m.anchor.x - zx, m.anchor.y - zy) > zr - 60 || solidAt(m.anchor.x, m.anchor.y)) {
    const pref = lowHp ? 430 : 300;
    const rmax = Math.max(0, Math.min(zr - 80, 240));
    let bst = -Infinity, bp = null;
    const radii = rmax < 60 ? [rmax] : [rmax * 0.5, rmax];
    for (const rad of radii) {
      for (let k = 0; k < 16; k++) {
        const a = k * TAU / 16, px = zx + Math.cos(a) * rad, py = zy + Math.sin(a) * rad;
        if (px < 40 || py < 40 || px > W - 40 || py > H - 40 || solidAt(px, py)) continue;
        let med = Infinity;
        for (const e of enemies) if (e.hp > 0) med = Math.min(med, hyp(e.x - px, e.y - py));
        if (!isFinite(med)) med = 600;
        let sc = -Math.abs(med - pref);
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 60) sc += 25;
        if (clearLine(S.x, S.y, px, py, TR - 3)) sc += 30;
        if (muddy(px, py)) sc -= 20;
        if (sc > bst) { bst = sc; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  }

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (solid(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (pass(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!pass(c, r)) continue;
          if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === TL.mud ? 3.0 : (t === TL.boost ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!pass(c, r)) continue;
        if (dc && dr && (!pass(cc + dc, rr) || !pass(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr) {
      m.plan = { tick, gc, gr, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr && clearLine(S.x, S.y, gx, gy, TR - 3)) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      if (!clearLine(S.x, S.y, n2.c * TS + TS / 2, n2.r * TS + TS / 2, TR - 3)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }

  // ---------- steering ----------
  let vx = 0, vy = 0;
  function add(x, y, w) { vx += x * w; vy += y * w; }
  if (dodge) { add(dnx, dny, 5); add(-dodge.dx, -dodge.dy, 1.2); }

  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 45 + rnd() * 70;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;

  let threats = 0;
  for (const e of enemies) {
    if (e.hp > 0 && hyp(e.x - S.x, e.y - S.y) < 300 && clearLine(S.x, S.y, e.x, e.y, 0)) threats++;
  }

  const combat = (nearest && nearest.d < 420 && clearLine(S.x, S.y, nearest.e.x, nearest.e.y, 0)) ? nearest : null;
  if (combat && !pickup) {
    const d = combat.d, pref = (lowHp ? 360 : 250) + Math.max(0, threats - 1) * 50;
    const ux = (combat.e.x - S.x) / d, uy = (combat.e.y - S.y) / d;
    const radial = clamp((d - pref) / 120, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    // avoid strafing into walls, and into mud when standing on normal ground
    const inMud = muddy(S.x, S.y);
    const bad = (x, y) => solidAt(x, y) || (!inMud && muddy(x, y));
    if (bad(S.x + sx * 50, S.y + sy * 50)) {
      const ox = S.x - sx * 50, oy = S.y - sy * 50;
      if (!bad(ox, oy) && (m.mudFlip === undefined || tick - m.mudFlip > 20)) {
        m.strafeDir = -m.strafeDir; m.mudFlip = tick; sx = -sx; sy = -sy;
        add(sx, sy, 1.0);
      }
    } else add(sx, sy, 1.0);
  } else {
    const goal = pickup ? { x: pickup.x, y: pickup.y } : followPath(m.anchor.x, m.anchor.y);
    const gd = hyp(goal.x - S.x, goal.y - S.y);
    if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, 1.2);
  }
  if (!dodge && aimed && nearest) {
    if (m.lastAimFlip === undefined || tick - m.lastAimFlip > 60) {
      m.strafeDir = rnd() < 0.5 ? -1 : 1;
      m.lastAimFlip = tick;
    }
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 45, S.y + sy * 45)) { sx = -sx; sy = -sy; }
    add(sx, sy, 1.6);
  }
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  for (const o of enemies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- drive ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    out.turn = clamp(e * 2.5, -1, 1);
    out.move = rev ? -1 : 1;
    // only slow down for a near-reversal; ordinary turns keep full speed
    if (Math.abs(e) > 1.9) out.move *= 0.6;
    const fx = rev ? -1 : 1;
    const look = 26 + Math.min(spd, 105) * 0.2;
    const hx = S.x + Math.cos(ang) * fx * look, hy = S.y + Math.sin(ang) * fx * look;
    // brake only for a wall straight ahead; side scraping is handled by the repulsion field
    if (solidAt(hx, hy)) out.move *= 0.45;
  }
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5 && !(m.unstick > 0)) { m.unstick = 0.6; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0 && !dodge) { m.unstick -= dt; out.move = -1; out.turn = m.unstickTurn; }

  // ---------- radio ----------
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
