'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，九百血够几个人分';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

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
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode, S.role].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(MC.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  // role: boss (titan) or hunter (coalition, no friendly fire)
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.45);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_EMPTY = num(TL.empty, 0), T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2);
  const T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];

  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    if (t === T_BRICK) return brickAlive(c, r);
    return false;
  }
  function tileAt(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  // a 48px-wide titan cannot fit through a one-tile (40px) gap
  function passW(c, r) {
    if (!pass(c, r)) return false;
    if (!isBoss) return true;
    const L = pass(c - 1, r), Rt = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
    return (L || Rt) && (U || D);
  }
  // waypoint in the middle of a two-tile-wide gap for the titan
  function wp(c, r) {
    let x = c * TS + TS / 2, y = r * TS + TS / 2;
    if (isBoss) {
      if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
      else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
      if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
      else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
    }
    return { x, y };
  }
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
  const allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const myTeam = S.team;

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, BASE_DMG) / BASE_DMG });
  }
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 320 || (e.cooldown || 0) > 0.12) continue;
    const ta = e.turretAngle || 0;
    if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    let x = e.x + Math.cos(ta) * ((e.radius || 18) + 2), y = e.y + Math.sin(ta) * ((e.radius || 18) + 2);
    for (let k = 0; k <= HZ; k++) {
      p[2 * k] = x; p[2 * k + 1] = y;
      x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt;
    }
    tracks.push({ p, dmg: isBoss ? 1 : 0.45 });
  }

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.8) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) {
          if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
        }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly && allyD < 70) continue;
    let score = 400 - d * 0.6 - t * 160;
    if (friendly) {
      if (isBoss) continue;
      // coalition has no friendly fire: shooting through a teammate costs nothing
      ok = true; score -= 90;
    }
    if (isBoss) {
      // a kill is worth two full bars of damage: hunt the wounded
      if (e.hp <= MY_DMG) score += 300;
      else if (e.hp <= MY_DMG * 2) score += 140;
      else if (e.hp <= MY_DMG * 3) score += 50;
      if (e.shield) score -= 40;
      if (hyp(e.vx || 0, e.vy || 0) < 25) score += 40;
    } else {
      if (e.hp <= MY_DMG * 2) score += 120;
      if (e.shield) score -= 20;
    }
    const cand = { e, d, t, aim, er, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // damage already flying at a target from other guns, arriving before my shot would
  const inbound = (e, tMine) => {
    let s = 0, n = 0;
    for (const b of bullets) {
      if (b.owner === S.id || b.team !== myTeam) continue;
      const sp = hyp(b.vx || 0, b.vy || 0);
      if (sp < 1) continue;
      const d = hyp(b.x - e.x, b.y - e.y);
      if (d > 500) continue;
      const tt = d / sp;
      if (tt >= tMine) continue;
      const tx = e.x + (e.vx || 0) * tt, ty = e.y + (e.vy || 0) * tt;
      const ux = (b.vx || 0) / sp, uy = (b.vy || 0) / sp;
      const rx = tx - b.x, ry = ty - b.y, along = rx * ux + ry * uy;
      if (along > 0 && hyp(rx - ux * along, ry - uy * along) < (e.radius || 18) + BR + 10) { s += num(b.damage, BASE_DMG); n++; }
    }
    return { dmg: s, n: n };
  };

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
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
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
        if (allies.length) {
          for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        }
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    // point-blank fights: a wider gate keeps the gun talking
    fireTol = clamp((best.er - 2) / Math.max(best.d, 50) + (best.d < 160 ? 0.03 : 0), 0.03, 0.11);
  } else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 &&
             (isBoss || blockedBest.e.hp <= MY_DMG * 2 || S.hp >= blockedBest.e.hp + 30)) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) {
      let go = true;
      // last hit on the titan pays 3: if others' shots leave it plenty of hp, hold one beat
      if (!isBoss && best && best.e.hp < (best.e.maxHp || 100) * 0.35) {
        const ib = inbound(best.e, best.t);
        const hpA = best.e.hp - (best.e.shield ? MY_DMG : 0) - ib.dmg;
        if (ib.n > 0 && hpA > MY_DMG * 2.5) go = false;
      }
      out.fire = go;
    }
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > (isBoss ? 520 : 420)) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    if (isBoss) v = Math.min(v, 130);
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3;
    if (lowHp && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor: keep range, use cover, stay inside the shrinking zone ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 240 : 200) : (SC.mapIndex === 2 ? 360 : (lowHp ? 380 : 290));
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        const dz = hyp(px - zx, py - zy);
        if (dz > limit) continue;
        // the titan owns the middle: the ring only ever closes in on it
        if (isBoss && dz > Math.min(80, limit)) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = (isBoss ? expo * 0.3 : -expo * (lowHp ? 1.6 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) -
               Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, CLR2)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || solidAt(m.anchor.x, m.anchor.y) ||
      hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - TR - 4, zr - 45)) pickAnchor();

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (!passW(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (passW(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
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
          if (!passW(c, r)) continue;
          if (dc && dr && (!passW(bc + dc, br) || !passW(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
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
        if (!passW(c, r)) continue;
        if (dc && dr && (!passW(cc + dc, rr) || !passW(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR2)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      const w2 = wp(n2.c, n2.r);
      if (!clearLine(S.x, S.y, w2.x, w2.y, CLR2)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return wp(cc, rr);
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
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  const prefD = isBoss ? (lowHp ? 300 : 220) : (SC.mapIndex === 2 ? 360 : (lowHp ? 380 : 290));
  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : (isBoss ? 1.4 : 1.0));
  } else if (fireAim === null && nearest && nearest.d < 500) {
    // no firing line: slide sideways to open an angle
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.1);
  }
  // hunters: let at least two teammates stand between me and the titan
  if (!isBoss && nearest) {
    let closer = 0;
    for (const a of allies) {
      if (a.hp > 0 && hyp(a.x - nearest.e.x, a.y - nearest.e.y) < nearest.d) closer++;
    }
    if (closer < 2 && nearest.d < 260) {
      const d = Math.max(nearest.d, 1);
      add((S.x - nearest.e.x) / d, (S.y - nearest.e.y) / d, 1.6);
    }
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation
  const sepR = isBoss ? 110 : 170, sepW = isBoss ? 0.8 : 3.0;
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < sepR && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (sepR - d) / sepR * sepW);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - TR - 40 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - TR - 40)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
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
    const fx = rev ? -1 : 1, look = TR + 8 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate options against bullet tracks; keep last frame's choice unless clearly worse ----------
  if (tracks.length) {
    const ACC = 0.2;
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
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
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = isBoss ? OPEN_BOSS : OPEN_HUNTER; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
