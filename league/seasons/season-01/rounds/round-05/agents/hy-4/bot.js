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
      if (blocks(tileAt(px, py))) return { clear: false, len: d, x: px, y: py };
    }
    return { clear: true, len: len };
  }

  // 每帧核 rulesVersion；变化时按当帧 rules/constants/modeConfig 与地形重算派生量并清过期路径
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.escapeUntil = -1;
    memory.escapeHeading = 0;
    memory.saySeen = {};
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    memory.mirrorSearch = -9999;
    memory.targetId = null;
    memory.targetLock = 0;
    memory.lastHill = null;
    memory.ownCorner = { x: mx, y: my };
    memory.focusUntil = -1;
    memory.focusDir = null;
    memory.cutUntil = -1;
    memory.reliefUntil = -1;
    memory.releasedUntil = -1;
    memory.shiftUntil = -1;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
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

  const DIRMAP = {
    '东北': -PI / 4, '西北': -3 * PI / 4, '东南': PI / 4, '西南': 3 * PI / 4,
    '北': -PI / 2, '南': PI / 2, '东': 0, '西': PI
  };
  // 蓝队暗号：断 / 集＋方位 / 换 / 到 / 转；只在队友 say 文本变化时触发
  for (const a of allies) {
    const t = a.say || '';
    if (!t || memory.saySeen[a.id] === t) continue;
    memory.saySeen[a.id] = t;
    if (t.indexOf('集') >= 0) {
      memory.focusUntil = tick + 150;
      memory.focusDir = null;
      for (const k in DIRMAP) if (t.indexOf(k) >= 0) { memory.focusDir = DIRMAP[k]; break; }
    }
    if (t.indexOf('转') >= 0) memory.shiftUntil = tick + 240;
    if (t.indexOf('断') >= 0) memory.cutUntil = tick + 150;
    if (t.indexOf('换') >= 0) memory.reliefUntil = tick + 240;
    if (t.indexOf('到') >= 0) { memory.releasedUntil = tick + 240; memory.reliefUntil = -1; }
  }

  const dHill = dist(mx, my, hx, hy);
  const inHill = dHill <= hr - 10;
  let nearestAllyD = 1e9;
  for (const a of allies) {
    const d = dist(a.x, a.y, hx, hy);
    if (d < nearestAllyD) nearestAllyD = d;
  }
  const iAmNearest = dHill <= nearestAllyD + 14;
  const enemyExclusive = hillActive && !contested && hill.ownerTeam && hill.ownerTeam !== s.team;
  const cutNow = enemyExclusive || memory.cutUntil > tick;
  const goCut = cutNow && iAmNearest;                       // 「断」最近者进圈断分
  const goRelief = memory.reliefUntil > tick && iAmNearest;  // 「换」后第二补位入圈
  const wounded = s.hp <= 42 && inHill;
  const retreat = wounded && memory.releasedUntil > tick;   // 替手喊「到」再撤
  const shiftSoon = nextShift !== undefined && nextShift > tick && (nextShift - tick) * dt < 3.2;
  const nearWin = myTeamScore >= D.targetScore - 20;

  let leadTeam = null, leadScore = -1;
  for (const k in teamScores) if (k !== s.team && teamScores[k] > leadScore) { leadScore = teamScores[k]; leadTeam = k; }

  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.02;

  function lead(e) {
    const vx = e.vx || 0, vy = e.vy || 0;
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 4; k++) {
      t = Math.min(1.4, dist(mx, my, px, py) / D.bs);
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }
  function compass(a) {
    const dirs = [['东', 0], ['东南', PI / 4], ['南', PI / 2], ['西南', 3 * PI / 4],
      ['西', PI], ['西北', -3 * PI / 4], ['北', -PI / 2], ['东北', -PI / 4]];
    let best = '东', bd = 9;
    for (const d of dirs) { const x = Math.abs(wrap(a - d[1])); if (x < bd) { bd = x; best = d[0]; } }
    return best;
  }
  // 集火圈内领先队残血，禁追远敌
  function scoreTarget(e) {
    const de = dist(mx, my, e.x, e.y);
    const dh = dist(e.x, e.y, hx, hy);
    const L = lead(e);
    const ang = Math.atan2(L.y - my, L.x - mx);
    let v = 0;
    if (dh <= hr + 25) v += 300;
    else if (dh <= hr + 130) v += 130;
    if (de > 430) v -= 170;
    v += clamp(330 - de, -120, 200) * 0.4;
    v += ((s.maxHp || 100) - e.hp) * 0.85;
    if ((e.shield || 0) > 0) v -= 30;
    if (cast(mx, my, L.x, L.y, 6).clear) v += 110;
    v += 55 * Math.cos(wrap(ang - (s.turretAngle || 0)));
    if (memory.focusUntil > tick) {
      if (dh <= hr + 130) v += 130;
      if (memory.focusDir !== null) v += 90 * Math.cos(wrap(ang - memory.focusDir));
    }
    if (e.team === leadTeam) v += 55;
    return v;
  }

  let target = null;
  if (enemies.length) {
    let bestE = null, bestS = -Infinity;
    for (const e of enemies) { const v = scoreTarget(e); if (v > bestS) { bestS = v; bestE = e; } }
    const cur = memory.targetId ? enemies.find(e => e.id === memory.targetId) : null;
    if (cur && (tick < memory.targetLock || scoreTarget(cur) >= bestS - 60)) target = cur;
    else { target = bestE; memory.targetId = bestE.id; memory.targetLock = tick + 36; }
  } else memory.targetId = null;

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
    if (qd < 34 || qd > 620) return null;
    const inX = qx - Math.cos(a) * 4, inY = qy - Math.sin(a) * 4;
    if (!cast(mx, my, inX, inY, 6).clear) return null;
    const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
    if (ol < 1 || ol > 620) return null;
    const outX = qx + ox / ol * 5, outY = qy + oy / ol * 5;
    if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
    return { ang: a, key: f.key, qd: qd };
  }

  // 来袭弹：滤掉同队无害弹，按伤害加权远离最近接近点
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    if (!rules.friendlyFire && b.team && b.team === s.team) continue;
    const vx = b.vx, vy = b.vy, v2 = vx * vx + vy * vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx * vx + ry * vy) / v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.85)) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 34) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx / cd; dy = cy / cd; }
    else { const nv = Math.sqrt(v2); dx = -vy / nv; dy = vx / nv; }
    const scale = clamp((b.damage || D.dmg) / D.dmg, 0.8, 2.4);
    threats.push({ b: b, dx: dx, dy: dy, w: (1 - tc / 0.85) * scale });
  }

  const H = 24, probe = 58;
  const centerAng = Math.atan2(360 - my, 560 - mx);

  // 卡墙检测：34 帧持续倒车并朝最宽方向换路
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 40) memory.hist.shift();
  if (memory.hist.length > 18 && tick > memory.escapeUntil + 8) {
    const o = memory.hist[0];
    if (tick - o[0] >= 30 && dist(mx, my, o[1], o[2]) < 16) {
      let bh = wrap(memory.heading + PI), bw = -Infinity;
      for (let k = 0; k < H; k++) {
        const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
        let clr = 5;
        for (let j = 1; j <= 5; j++)
          if (blocks(tileAt(mx + ux * j * 16, my + uy * j * 16))) { clr = j; break; }
        const v = clr * 12 + 9 * Math.cos(wrap(h - centerAng));
        if (v > bw) { bw = v; bh = h; }
      }
      memory.escapeHeading = bh;
      memory.escapeUntil = tick + 34;
      memory.heading = bh;
      memory.hist.length = 0;
    }
  }

  // 落位：己侧圈沿守近侧入口；断/换/到/近满分时进圈；换点前新圈坐标不可预知，只向场心预置
  const cornerAng = Math.atan2(memory.ownCorner.y - hy, memory.ownCorner.x - hx);
  const edgeR = hr * 0.6;
  let gx = hx + Math.cos(cornerAng) * edgeR;
  let gy = hy + Math.sin(cornerAng) * edgeR;
  if (!hillActive || shiftSoon || memory.shiftUntil > tick) { gx = 560; gy = 360; }
  if (goCut || goRelief || nearWin) {
    gx = hx + Math.cos(cornerAng) * hr * 0.35;
    gy = hy + Math.sin(cornerAng) * hr * 0.35;
  }
  if (retreat) {
    gx = hx + Math.cos(cornerAng) * (hr + 75);
    gy = hy + Math.sin(cornerAng) * (hr + 75);
  }

  const goalAng = Math.atan2(gy - my, gx - mx);
  const goalD = dist(mx, my, gx, gy);
  const pull = clamp(goalD * 2.7, 0, 310) * (cutNow ? 1.5 : 1);
  const captain = allies.find(a => a.botId === 'gpt-6-3-astra' || a.name === 'gpt-6-3-astra');
  const capD = captain ? dist(mx, my, captain.x, captain.y) : 1e9;
  const capAng = captain ? Math.atan2(captain.y - my, captain.x - mx) : 0;

  // 24 向势场：宽路净空 + 避墙 + 躲弹 + 不贴脸 + 跟队长隔一车 + 道具 + 惯性
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = pull * Math.cos(wrap(h - goalAng));
    if (shrinking) {
      const dz = dist(px, py, Zn.x, Zn.y);
      if (dz > safeR) sc -= (dz - safeR) * 2.4;
    }
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 14, my + uy * j * 14))) { wall += (j <= 2 ? 900 : 340); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1]) {
      if (blocks(tileAt(mx + ux * 32 + sx * sg * 22, my + uy * 32 + sy * sg * 22))) wall += 130;
      if (blocks(tileAt(mx + ux * 52 + sx * sg * 22, my + uy * 52 + sy * sg * 22))) wall += 55;
    }
    sc -= wall;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 45; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc -= 520 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.22, th.b.y + th.b.vy * 0.22) < 48) sc -= 130 * th.w;
    }
    for (const e of enemies) {
      const dp = dist(px, py, e.x, e.y);
      if (dp < 105) sc -= (105 - dp) * 1.4;
    }
    if (captain) {
      if (capD > 145) sc += 65 * Math.cos(wrap(h - capAng));
      else if (capD < 46) sc -= 45 * Math.cos(wrap(h - capAng));
    }
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < (s.maxHp || 100) * 0.5 ? 150 + ((s.maxHp || 100) - s.hp) : 0;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 120 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 100;
      if (val <= 0 || dp > 330) continue;
      for (const a of allies) if (dist(a.x, a.y, p.x, p.y) < dp - 20) { val *= 0.25; break; }
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.65 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 500);
    }
    sc += 120 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = wrap(memory.heading + clamp(wrap(bestH - memory.heading), -0.30, 0.30));

  let move, turn;
  if (tick < memory.escapeUntil) {
    turn = clamp(wrap(memory.escapeHeading - s.angle) / (D.turnPerFrame * 4), -1, 1);
    move = tick < memory.escapeUntil - 16 ? -1 : 0.6;
  } else {
    const diff = wrap(memory.heading - s.angle), ad = Math.abs(diff);
    turn = clamp(diff / (D.turnPerFrame * 4), -1, 1);
    move = ad < 0.35 ? 1 : (ad < 0.9 ? 0.72 : (ad < 1.7 ? 0.35 : -0.55));
  }

  // 火控：稳定目标 + 直射优先 + 对齐后开火（不再每帧甩炮塔、不再要求 46px 净空）
  let aimAng = s.turretAngle || 0, fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    let ang = Math.atan2(L.y - my, L.x - mx);
    let ok = cast(mx, my, L.x, L.y, 5).clear;
    if (ok) memory.mirrorFace = null;
    else if (D.maxB >= 1) {
      let m = null;
      if (!memory.mirrorFace) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          if (dist(mx, my, fx, fy) > 520) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.001;
          if (c < bestC) { bestC = c; m = sol; }
        }
        if (m) memory.mirrorFace = m.key;
      } else {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
        if (!m) memory.mirrorFace = null;
      }
      if (m) { ang = m.ang; ok = true; }
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(90, de) * 0.9, 0.05, 0.16);
    const aligned = Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol;
    const ta = s.turretAngle || 0;
    const muzzleClear = !blocks(tileAt(mx + Math.cos(ta) * D.muzzle, my + Math.sin(ta) * D.muzzle)) &&
      cast(mx, my, mx + Math.cos(ta) * 30, my + Math.sin(ta) * 30, 5).clear;
    if (readyFire && ok && aligned && muzzleClear) { fire = true; memory.lastFireTick = tick; }
  }

  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 90) say = '转';
  else if (wounded && tick - memory.lastSayTick > 160) say = '换';
  else if (goRelief && inHill && tick - memory.lastSayTick > 160) say = '到';
  else if (goCut && !inHill && tick - memory.lastSayTick > 160) say = '断';
  else if (target && dist(target.x, target.y, hx, hy) <= hr + 60 && tick - memory.lastSayTick > 300)
    say = '集' + compass(Math.atan2(target.y - my, target.x - mx));
  if (say) memory.lastSayTick = tick;
  memory.lastHill = { x: hx, y: hy };

  return {
    move: clamp(move, -1, 1),
    turn: clamp(turn, -1, 1),
    aimAngle: aimAng,
    fire: fire,
    ...(say ? { say: say } : {})
  };
}
