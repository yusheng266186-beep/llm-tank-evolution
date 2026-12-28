function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize, grid = arena.grid;
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const WALL_OFF = [[26, 0], [-26, 0], [0, 26], [0, -26]];
  const tileAt = (x, y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y / ts) | 0][(x / ts) | 0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0, y0, x1, y1, step) {
    step = step || 6;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 1e-6) return { clear: true, len: 0 };
    const ux = dx / len, uy = dy / len;
    for (let d = step; d <= len; d += step) {
      const px = x0 + ux * d, py = y0 + uy * d;
      const t = tileAt(px, py);
      if (blocks(t)) return { clear: false, len: d, x: px, y: py, tile: t };
    }
    return { clear: true, len: len };
  }

  // 每帧核 rulesVersion；变化时按当帧 rules/constants/modeConfig/地形重算派生量并清过期状态
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.kills = s.kills || 0;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    memory.mirrorMiss = 0;
    memory.targetId = null;
    memory.targetLock = 0;
    memory.lastHill = null;
    memory.ownHalf = mx < arena.width / 2 ? -1 : 1;
    memory.focusUntil = -1;
    memory.yieldUntil = -1;
    memory.holdUntil = -1;
    memory.shiftUntil = -1;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed,
      hillR: mc.hillRadius || 92,
      hillShift: mc.hillShiftSec || 18,
      targetScore: mc.targetScore || 100
    };
    memory.faces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.faces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.faces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.faces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.faces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;

  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = (state.allies || []).filter(a => a.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill || {};
  const hx = hill.x !== undefined ? hill.x : 560;
  const hy = hill.y !== undefined ? hill.y : 360;
  const hr = hill.radius > 0 ? hill.radius : D.hillR;
  const hillActive = hill.active !== false;
  const contested = !!hill.contested;
  const teamScores = hill.teamScores || {};
  const myTeamScore = teamScores[s.team] || 0;
  const nextShift = hill.nextShiftTick;
  const shrinking = !!rules.shrinking;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 1e9
  };
  const safeR = shrinking ? Math.max(40, Zn.radius - 55) : 1e9;

  // 暗号：1集火 2轮换 3转点 4让包 5顶圈（只读队友无线电，不转述私聊）
  for (const a of allies) {
    const t = a.say || '';
    if (!t) continue;
    if (t.indexOf('1') >= 0 || t.indexOf('集火') >= 0) memory.focusUntil = tick + 180;
    if (t.indexOf('2') >= 0 || t.indexOf('轮换') >= 0) memory.holdUntil = tick + 180;
    if (t.indexOf('3') >= 0 || t.indexOf('转点') >= 0) memory.shiftUntil = tick + 240;
    if (t.indexOf('4') >= 0 || t.indexOf('让包') >= 0) memory.yieldUntil = tick + 240;
    if (t.indexOf('5') >= 0 || t.indexOf('顶圈') >= 0) memory.holdUntil = tick + 240;
  }

  const dHill = dist(mx, my, hx, hy);
  const inHill = dHill <= hr - 8;
  let alliesIn = 0, enemiesIn = 0;
  for (const a of allies) if (dist(a.x, a.y, hx, hy) <= hr) alliesIn++;
  for (const e of enemies) if (dist(e.x, e.y, hx, hy) <= hr + 16) enemiesIn++;
  const shiftSoon = nextShift !== undefined && nextShift > tick && (nextShift - tick) * dt < 5;
  const nearWin = myTeamScore >= D.targetScore - 20;
  const needHold = (memory.holdUntil > tick) || alliesIn < 2 || (contested && enemiesIn > 0) || nearWin;

  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 100) { say = '3转点'; memory.lastSayTick = tick; }
  else if ((s.kills || 0) > (memory.kills || 0) && tick - memory.lastSayTick > 120) { say = '1集火'; memory.lastSayTick = tick; }
  else if (needHold && inHill && tick - memory.lastSayTick > 200) { say = '5顶圈'; memory.lastSayTick = tick; }
  memory.lastHill = { x: hx, y: hy };
  memory.kills = s.kills || 0;

  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  function lead(e) {
    const vx = e.vx || 0, vy = e.vy || 0;
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 4; k++) {
      t = dist(mx, my, px, py) / D.bs;
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }

  // 目标打分：优先进圈敌，兼顾近距提命中、残血、净空、炮塔夹角
  function scoreTarget(e) {
    const de = dist(mx, my, e.x, e.y);
    const dh = dist(e.x, e.y, hx, hy);
    const L = lead(e);
    let v = 0;
    if (dh <= hr + 40) v += 260;
    else if (dh <= hr + 150) v += 120;
    v += clamp(360 - de, -160, 220) * 0.35;
    v += ((s.maxHp || 100) - e.hp) * 0.55;
    if ((e.shield || 0) > 0) v -= 28;
    if (cast(mx, my, L.x, L.y, 6).clear) v += 85;
    const ang = Math.atan2(L.y - my, L.x - mx);
    v += 48 * Math.cos(wrap(ang - (s.turretAngle || 0)));
    if (memory.focusUntil > tick && dh <= hr + 150) v += 90;
    if (contested && dh <= hr + 20) v += 60;
    return v;
  }

  let target = null;
  if (enemies.length) {
    let bestE = null, bestS = -Infinity;
    for (const e of enemies) { const v = scoreTarget(e); if (v > bestS) { bestS = v; bestE = e; } }
    const cur = memory.targetId ? enemies.find(e => e.id === memory.targetId) : null;
    if (cur && (tick < memory.targetLock || scoreTarget(cur) >= bestS - 55)) {
      target = cur;
    } else {
      target = bestE;
      memory.targetId = bestE.id;
      memory.targetLock = tick + 20;
    }
  } else {
    memory.targetId = null;
  }

  // 单跳镜像：目标镜像到暴露钢墙面另一侧，求反射点并复核两段净空
  function mirrorSolution(L, f) {
    const ix = f.hor ? L.x : 2 * f.v - L.x;
    const iy = f.hor ? 2 * f.v - L.y : L.y;
    const dx = ix - mx, dy = iy - my;
    let qx, qy, t;
    if (f.hor) {
      if (Math.abs(dy) < 1e-6) return null;
      t = (f.v - my) / dy;
      if (t <= 0 || t >= 1) return null;
      qx = mx + dx * t; qy = f.v;
      if (qx < f.a - 4 || qx > f.b + 4) return null;
    } else {
      if (Math.abs(dx) < 1e-6) return null;
      t = (f.v - mx) / dx;
      if (t <= 0 || t >= 1) return null;
      qx = f.v; qy = my + dy * t;
      if (qy < f.a - 4 || qy > f.b + 4) return null;
    }
    const a = Math.atan2(iy - my, ix - mx);
    if (Math.cos(a) * f.nx + Math.sin(a) * f.ny > -0.1) return null;
    const qd = dist(mx, my, qx, qy);
    if (qd < 34) return null;
    const inX = qx - Math.cos(a) * 4, inY = qy - Math.sin(a) * 4;
    if (!cast(mx, my, inX, inY, 6).clear) return null;
    const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
    if (ol < 1) return null;
    const outX = qx + ox / ol * 5, outY = qy + oy / ol * 5;
    if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
    return { ang: a, key: f.key, qd: qd };
  }

  let aimAng = s.turretAngle || 0;
  let fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    const direct = Math.atan2(L.y - my, L.x - mx);
    let ang = direct, ok = cast(mx, my, L.x, L.y, 6).clear;
    if (ok) {
      memory.mirrorFace = null;
      memory.mirrorMiss = 0;
    } else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (!m) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          if (dist(mx, my, fx, fy) > 560) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          // 优先贴近当前炮塔角，少甩炮
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.0012;
          if (c < bestC) { bestC = c; m = sol; }
        }
      }
      if (m) { ang = m.ang; ok = true; memory.mirrorFace = m.key; memory.mirrorMiss = 0; }
      else { memory.mirrorMiss++; if (memory.mirrorMiss > 8) memory.mirrorFace = null; }
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(70, de), 0.06, 0.28);
    const aligned = Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol;
    const ta = s.turretAngle || 0;
    const mux = mx + Math.cos(ta) * D.muzzle, muy = my + Math.sin(ta) * D.muzzle;
    const muzzleClear = !blocks(tileAt(mux, muy)) &&
      cast(mx, my, mx + Math.cos(ta) * 46, my + Math.sin(ta) * 46, 5).clear;
    if (readyFire && ok && aligned && muzzleClear) { fire = true; memory.lastFireTick = tick; }
  }

  // 来袭弹：滤掉同队无害弹，按伤害加权横移规避
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    if (!rules.friendlyFire && b.team && b.team === s.team) continue;
    const vx = b.vx, vy = b.vy, v2 = vx * vx + vy * vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx * vx + ry * vy) / v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.9)) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 30) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx / cd; dy = cy / cd; }
    else { const nv = Math.sqrt(v2); dx = -vy / nv; dy = vx / nv; }
    const scale = clamp((b.damage || D.dmg) / D.dmg, 0.8, 2.4);
    threats.push({ b: b, dx: dx, dy: dy, w: (1 - tc / 0.9) * scale });
  }

  // 卡墙检测
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 跟团：别游离团外
  let ax = 0, ay = 0, an = 0;
  for (const a of allies) if (dist(mx, my, a.x, a.y) < 420) { ax += a.x; ay += a.y; an++; }
  const coh = an ? {
    ang: Math.atan2(ay / an - my, ax / an - mx),
    d: dist(mx, my, ax / an, ay / an)
  } : null;

  // 24 向势场：据点内缘 + 换点预备 + 避墙 + 躲弹 + 近距集火 + 跟团 + 道具
  const probe = 60, H = 24;
  const hillAng = Math.atan2(hy - my, hx - mx);
  const centerAng = Math.atan2(360 - my, 560 - mx);
  const tAng = target ? Math.atan2(target.y - my, target.x - mx) : 0;
  const tDist = target ? dist(mx, my, target.x, target.y) : 400;
  const hillPull = hillActive ? clamp((dHill - hr * 0.5) * 3.2, 0, 260) * (needHold ? 1.45 : 1) : 0;
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = 0;
    sc += hillPull * Math.cos(wrap(h - hillAng));
    if (shrinking) {
      const dz = dist(px, py, Zn.x, Zn.y);
      if (dz > safeR) sc -= (dz - safeR) * 2.6;
    }
    if (shiftSoon || memory.shiftUntil > tick) {
      sc += 95 * Math.cos(wrap(h - centerAng));
      sc -= hillPull * 0.35 * Math.cos(wrap(h - hillAng));
    }
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 15, my + uy * j * 15))) { wall += (j <= 2 ? 700 : 260); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1])
      if (blocks(tileAt(mx + ux * 30 + sx * sg * 20, my + uy * 30 + sy * sg * 20))) wall += 90;
    sc -= wall;
    for (const off of WALL_OFF) if (blocks(tileAt(px + off[0], py + off[1]))) sc -= 55;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 40; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 430 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.25, th.b.y + th.b.vy * 0.25) < 55) sc -= 110 * th.w;
    }
    if (target) {
      const dp = dist(px, py, target.x, target.y);
      if (dp < 95) sc -= (95 - dp) * 1.7;
      else if (dp < 330) sc += 20;
      else sc += 26 * Math.cos(wrap(h - tAng));
      sc += 14 * Math.abs(Math.sin(wrap(h - tAng)));
      const am = Math.atan2(my - target.y, mx - target.x);
      if (Math.abs(wrap((target.turretAngle || 0) - am)) < 0.35 && tDist < 520)
        sc += 24 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (coh && coh.d > 150) sc += 70 * Math.cos(wrap(h - coh.ang));
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = (s.hp < s.maxHp * 0.5 && memory.yieldUntil < tick) ? 170 + (s.maxHp - s.hp) * 1.2 : 0;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 185 : 10;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 145;
      if ((p.type === 'shield' || p.type === 'rapid') && (p.x - 560) * memory.ownHalf > 0) val *= 1.35;
      if (val <= 0 || dp > 430) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.7 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
    }
    sc += 100 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1) * 0.7;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > 2.2) {
      move = -1;
      turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff / D.turnPerFrame, -1, 1);
      move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25);
    }
  }

  return {
    move: clamp(move, -1, 1),
    turn: clamp(turn, -1, 1),
    aimAngle: aimAng,
    fire: fire,
    ...(say ? { say: say } : {})
  };
}
