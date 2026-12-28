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

  // 规则版本变化：重算派生量、暴露钢墙面索引，清掉过期解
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
    memory.sol = null;
    memory.solStamp = -999;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      bonus: mc.ricochetDamageBonus !== undefined ? mc.ricochetDamageBonus : (C.ricochetDamageBonus || 0),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
    };
    memory.steelFaces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.steelFaces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.steelFaces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.steelFaces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.steelFaces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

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

  // 多反弹弹道模拟：钢墙/边界镜面反射，砖墙吸收
  function trace(ang, targets) {
    const u0x = Math.cos(ang), u0y = Math.sin(ang);
    let x = mx + u0x * D.muzzle, y = my + u0y * D.muzzle;
    let ux = u0x, uy = u0y, b = 0;
    const step = 8, maxLen = 1200, hr2 = (D.hitR + 2) * (D.hitR + 2);
    let closest2 = 1e9;
    for (let d = step; d <= maxLen; d += step) {
      const nx = x + ux * step, ny = y + uy * step;
      if (nx < 3 || ny < 3 || nx > arena.width - 3 || ny > arena.height - 3) {
        if (nx < 3 || nx > arena.width - 3) ux = -ux;
        if (ny < 3 || ny > arena.height - 3) uy = -uy;
        x = clamp(nx, 3, arena.width - 3); y = clamp(ny, 3, arena.height - 3);
        if (++b > D.maxB) break;
      } else {
        const t2 = tileAt(nx, ny);
        if (t2 === T.brick) break;
        if (t2 === T.steel) {
          let rvx = ux, rvy = uy;
          if (tileAt(nx, y) === T.steel) rvx = -ux;
          if (tileAt(x, ny) === T.steel) rvy = -uy;
          if (rvx === ux && rvy === uy) { if (Math.abs(ux) > Math.abs(uy)) rvx = -ux; else rvy = -uy; }
          ux = rvx; uy = rvy;
          if (++b > D.maxB) break;
        } else { x = nx; y = ny; }
      }
      const t = d / D.bs;
      let stepBest = null;
      for (const tg of targets) {
        const dxs = tg.e.x + tg.vx * t - x;
        if (dxs < -90 || dxs > 90) continue;
        const dys = tg.e.y + tg.vy * t - y;
        if (dys < -90 || dys > 90) continue;
        const dd = dxs * dxs + dys * dys;
        if (dd < closest2) closest2 = dd;
        if (dd <= hr2 && (!stepBest || tg.prio > stepBest.prio))
          stepBest = { e: tg.e, bounces: b, t: t, prio: tg.prio };
      }
      if (stepBest) return { best: stepBest, closest: 0 };
    }
    return { best: null, closest: Math.sqrt(closest2) };
  }

  function solutionScore(res, a) {
    const turnCost = Math.abs(wrap(a - (s.turretAngle || 0))) * 8;
    if (!res.best) return -45 - res.closest * 0.05 - turnCost;
    const h = res.best;
    return 110 + D.dmg * (1 + h.bounces * D.bonus) * 3.2 + (100 - h.e.hp) * 0.3 - h.t * 14 - turnCost;
  }

  function buildCandidates() {
    const tg = [];
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      if (de > 760) continue;
      tg.push({ e: e, vx: clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed),
                vy: clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed),
                prio: (100 - e.hp) * 0.4 + (320 - de) * 0.1 });
    }
    tg.sort((a, b) => b.prio - a.prio);
    const out = [], seen = new Set();
    const push = (ang, kind, face, targetId) => {
      const a = wrap(ang), key = a.toFixed(3) + '|' + (face ? face.key : '');
      if (seen.has(key)) return;
      seen.add(key); out.push({ ang: a, kind: kind, face: face, targetId: targetId });
    };
    for (const t of tg.slice(0, 6)) {
      const L = lead(t.e), a = Math.atan2(L.y - my, L.x - mx);
      push(a, 'direct', null, t.e.id);
      for (const off of [-0.04, 0.04, -0.09, 0.09]) push(a + off, 'sweep', null, null);
    }
    const scored = [];
    for (const f of memory.steelFaces) {
      const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
      const dm = dist(mx, my, fx, fy);
      if (dm > 480) continue;
      let bt = 1e9;
      for (const t of tg.slice(0, 5)) bt = Math.min(bt, dist(t.e.x, t.e.y, fx, fy));
      if (bt > 480) continue;
      scored.push([dm + bt * 0.6, f]);
    }
    scored.sort((a, b) => a[0] - b[0]);
    for (const [, f] of scored.slice(0, 18)) for (const t of tg.slice(0, 3)) {
      const L = lead(t.e);
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      const a = Math.atan2(iy - my, ix - mx);
      const dot = Math.cos(a) * f.nx + Math.sin(a) * f.ny;
      if (dot > -0.15) continue;
      push(a, 'mirror', f, t.e.id);
    }
    for (let k = 0; k < 32; k++) push(-PI + k * TAU / 32, 'sweep', null, null);
    return { angles: out, targets: tg };
  }

  function findTarget(id) {
    if (id === null || id === undefined) return null;
    for (const e of enemies) if (e.id === id) return e;
    return null;
  }
  function derive(sol) {
    if (!sol) return null;
    if (sol.kind === 'sweep') return sol.ang;
    const e = findTarget(sol.targetId);
    if (!e) return null;
    const L = lead(e);
    if (sol.kind === 'direct') return Math.atan2(L.y - my, L.x - mx);
    if (sol.kind === 'mirror' && sol.face) {
      const f = sol.face;
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      return Math.atan2(iy - my, ix - mx);
    }
    return sol.ang;
  }

  // 每 6 帧重算解，带迟滞：解身份稳定，角度每帧按当前位置重算
  if (!memory.sol || tick - memory.solStamp >= 6) {
    memory.solStamp = tick;
    const cand = buildCandidates();
    let best = null, bestScore = -1e9;
    for (const cd of cand.angles) {
      const sc = solutionScore(trace(cd.ang, cand.targets), cd.ang);
      if (sc > bestScore) {
        bestScore = sc;
        best = { ang: cd.ang, kind: cd.kind, face: cd.face, targetId: cd.targetId, born: tick };
      }
    }
    let cur = -1e9;
    if (memory.sol) {
      const ca = derive(memory.sol);
      if (ca !== null) cur = solutionScore(trace(ca, cand.targets), ca);
    }
    if (!memory.sol || bestScore > cur + 30 || cur === -1e9 || tick - memory.sol.born > 48)
      memory.sol = best;
  }

  let aimAng = derive(memory.sol);
  if (aimAng === null) { memory.sol = null; aimAng = s.turretAngle || 0; }
  const tDist = memory.sol && memory.sol.kind !== 'sweep'
    ? (() => { const e = findTarget(memory.sol.targetId); return e ? dist(mx, my, e.x, e.y) : 300; })()
    : 300;
  const tol = clamp(0.65 * D.hitR / Math.max(60, tDist), 0.05, 0.12);
  let fire = false;
  if (readyFire && Math.abs(wrap((s.turretAngle || 0) - aimAng)) <= tol) {
    fire = true;
    if (rules.friendlyFire) {
      const fa = s.turretAngle || 0;
      for (const a of allies) {
        const da = dist(mx, my, a.x, a.y), aa = Math.atan2(a.y - my, a.x - mx);
        if (da < 500 && Math.abs(wrap(aa - fa)) < Math.atan2(D.hitR, da) + 0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：伤害越高、越紧迫，横移权重越大
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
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

  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 24 向势场：强惯性 + 贴墙排斥 + 按伤害加权躲弹 + 追圈内道具
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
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
    let dmin = 1e9, near = 0;
    for (const e of enemies) {
      const de = dist(px, py, e.x, e.y);
      if (de < dmin) dmin = de;
      if (de < 110) sc -= (110 - de) * 1.2;
      if (de < 330) near++;
      const am = Math.atan2(my - e.y, mx - e.x);
      if (Math.abs(wrap((e.turretAngle || 0) - am)) < 0.3 && dist(mx, my, e.x, e.y) < 460)
        sc += 30 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (near >= 4) sc -= near * 8;
    if (dmin > 140 && dmin < 320) sc += 25;
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 190 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 70;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
    }
    if (hill && hill.active) {
      sc += 45 * Math.cos(wrap(h - Math.atan2(hill.y - my, hill.x - mx)));
      if (dist(px, py, hill.x, hill.y) < hill.radius * 0.8) sc += 20;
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
    say = '借墙一发，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
