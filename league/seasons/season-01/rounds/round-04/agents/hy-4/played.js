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

  // 规则版本变化：重算派生量、暴露钢墙面索引，清掉过期状态
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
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
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const isBoss = s.role === 'boss' || s.team === 'boss';
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  // ---- 火控：单一稳定目标，直射 / 单跳镜像 ----
  let target = null;
  if (isBoss) {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (100 - e.hp) * 0.5 + (600 - de) * 0.25 + ((e.shield || 0) > 0 ? -40 : 0);
      if (sc > best) { best = sc; target = e; }
    }
  } else {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (e.role === 'boss' || e.team === 'boss' ? 10000 : 0) + (1000 - de) * 0.2;
      if (sc > best) { best = sc; target = e; }
    }
  }

  function lead(e) {
    const vx = clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed);
    const vy = clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 5; k++) {
      t = dist(mx, my, px, py) / D.bs;
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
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
    if (qd < 30) return null;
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
    } else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (!m) {
        let bestD = 1e9;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          const dm = dist(mx, my, fx, fy);
          if (dm > 620) continue;
          const sol = mirrorSolution(L, f);
          if (sol && sol.qd < bestD) { bestD = sol.qd; m = sol; }
        }
      }
      if (m) { ang = m.ang; ok = true; memory.mirrorFace = m.key; }
      else memory.mirrorFace = null;
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(60, de), 0.05, 0.30);
    if (readyFire && ok && Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol) {
      fire = true;
      memory.lastFireTick = tick;
    }
  }

  // ---- 来袭弹：滤掉同队无害弹，按伤害加权横移规避 ----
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

  // ---- 卡墙检测 ----
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // ---- 24 向势场 ----
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
  const tAng = target ? Math.atan2(target.y - my, target.x - mx) : 0;
  const tDist = target ? dist(mx, my, target.x, target.y) : 400;
  const want = isBoss ? 230 : 330;
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = 0;
    const dz = dist(px, py, Zn.x, Zn.y);
    if (dz > safeR) sc -= (dz - safeR) * (dZone > zr ? 2.6 : 1.3);
    if (dZone > zr - 45) sc += 130 * Math.cos(wrap(h - zoneAng));
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 15, my + uy * j * 15))) { wall += (j <= 2 ? 700 : 260); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1])
      if (blocks(tileAt(mx + ux * 30 + sx * sg * 20, my + uy * 30 + sy * sg * 20))) wall += 90;
    sc -= wall;
    for (const off of WALL_OFF) if (blocks(tileAt(px + off[0], py + off[1]))) sc -= 55;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 35; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 430 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.25, th.b.y + th.b.vy * 0.25) < 55) sc -= 110 * th.w;
    }
    if (target) {
      const dp = dist(px, py, target.x, target.y);
      if (dp < want * 0.62) sc -= (want * 0.62 - dp) * 1.6;
      else if (dp > want * 1.7) sc += 30 * Math.cos(wrap(h - tAng));
      else if (dp < want * 1.25 && dp > want * 0.8) sc += 12;
      sc += 18 * Math.abs(Math.sin(wrap(h - tAng)));
      const am = Math.atan2(my - target.y, mx - target.x);
      if (Math.abs(wrap((target.turretAngle || 0) - am)) < 0.35 && tDist < 520)
        sc += 26 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (isBoss) {
      let crowd = 0;
      for (const e of enemies) if (dist(px, py, e.x, e.y) < 210) crowd++;
      if (crowd >= 3) sc -= crowd * 12;
    }
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 175 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 120;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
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

  let say;
  if ((s.kills || 0) > (memory.kills || 0) && tick - memory.lastSayTick > 120) {
    say = isBoss ? '收一个猎人' : '收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
