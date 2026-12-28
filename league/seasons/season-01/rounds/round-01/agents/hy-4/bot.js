function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0, steel:1, brick:2, mud:3, boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const WALL_OFF = [[26,0],[-26,0],[0,26],[0,-26]];
  const tileAt = (x,y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0,y0,x1,y1,step) {
    step = step || 5;
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx,dy);
    if (len < 1e-6) return {clear:true, len:0};
    const ux = dx/len, uy = dy/len;
    for (let d = step; d <= len; d += step) {
      const px = x0+ux*d, py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
        col:(px/ts)|0, row:(py/ts)|0};
    }
    return {clear:true, len:len};
  }

  // 每帧检查规则版本；变化时重算派生量与钢墙索引，清掉过期状态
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
    memory.lockId = null;
    memory.lockScore = -1e9;
    memory.ricKey = null;
    memory.ricUntil = -1;
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3)
    };
    memory.steelCells = [];
    for (let r=0; r<arena.rows; r++) for (let c=0; c<arena.cols; c++)
      if (grid[r][c] === T.steel) memory.steelCells.push([c,r]);
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false};
  const hill = state.hill;
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - memory.der.zoneRate*tick*dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const bs = rules.bulletSpeed;
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = memory.der.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const muzzle = memory.der.muzzle;
  const hitR = memory.der.hitR;

  // 后坐力上升沿作为真实开火时刻
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k=0;k<4;k++) {
      t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:t, d:dist(mx,my,px,py)};
  }

  // 锁定目标：净空 + 距离 + 残血 + 对我瞄准，换目标要明显更优
  let target = null, bestScore = -1e9, bestLead = null, bestAng = 0, bestClear = false;
  const lockedAlive = memory.lockId !== null && enemies.some(e => e.id === memory.lockId && e.hp > 0);
  if (!lockedAlive) { memory.lockId = null; memory.ricKey = null; memory.ricUntil = -1; }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    if (L.d > 700) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 6);
    const clear = hit.clear || hit.len >= L.d - 24;
    let sc = 60 - Math.abs(L.d - 230)*0.14 + (100 - e.hp)*0.45;
    if (clear) sc += 130;
    if (e.hp <= rules.damage*2) sc += 35;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.28 && dist(mx,my,e.x,e.y) < 460) sc += 35;
    if (e.id === memory.lockId) sc += 30;
    if (sc > bestScore) { bestScore = sc; target = e; bestLead = L; bestAng = ang; bestClear = clear; }
  }
  if (target && target.id !== memory.lockId) {
    memory.lockId = target.id;
    memory.ricKey = null; memory.ricUntil = -1;
  }
  memory.lockScore = bestScore;

  // 镜像法一发反弹：入射面与出射射线都要验过
  function ricochetAim(e, L) {
    if ((rules.bounces || 0) < 1) return null;
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 400) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 14);
    for (let i=0;i<lim;i++) {
      const c = cand[i][1], r = cand[i][2];
      const faces = [
        {hor:true,  v:r*ts,     a:c*ts, b:(c+1)*ts, nx:0,  ny:-1},
        {hor:true,  v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0,  ny:1},
        {hor:false, v:c*ts,     a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false, v:(c+1)*ts, a:r*ts, b:(r+1)*ts, nx:1,  ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (Math.abs(ux*f.nx + uy*f.ny) < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 6);
        if (hit.clear || hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 9 || along < f.a+2 || along > f.b-2) continue;
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        if (!out.clear) continue;
        return {ang:ang, key:c+','+r+','+(f.hor?0:1)+','+(f.v|0), ric:true};
      }
    }
    return null;
  }

  // 瞄准角常驻跟踪锁定目标，不再每帧跳方向
  let aimAng = target ? bestAng : Math.atan2(Zn.y-my, Zn.x-mx);
  let ric = false;
  if (target && !bestClear) {
    if (tick > memory.ricUntil) {
      const r = ricochetAim(target, bestLead);
      if (r) { memory.ricKey = r; memory.ricUntil = tick + 14; }
      else { memory.ricKey = null; memory.ricUntil = tick + 6; }
    }
    if (memory.ricKey) { aimAng = memory.ricKey.ang; ric = true; }
  } else { memory.ricKey = null; memory.ricUntil = -1; }

  // 开火：容差按命中半径/距离放宽，且用当前炮塔角复核弹道
  let fire = false;
  const tol = target ? clamp(hitR / Math.max(60, bestLead.d), 0.045, 0.15) : 0.08;
  const tolEff = ric ? Math.min(tol, 0.05) : tol;
  if (readyFire && Math.abs(wrap((s.turretAngle||0) - aimAng)) <= tolEff) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 850);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (ric) {
      if (!hit.clear && hit.tile === T.steel && hit.len < 520) fire = true;
    } else if (target && (hit.clear || hit.len >= bestLead.d - 30)) {
      fire = true;
    }
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2(hitR, da)+0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：最近接近矢量就是最省力的横移方向
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.0)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    const cd = Math.hypot(cx,cy);
    if (cd > hitR + 26) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx/cd; dy = cy/cd; }
    else { const nv = Math.sqrt(v2); dx = -vy/nv; dy = vx/nv; }
    threats.push({b:b, dx:dx, dy:dy, w:1 - tc/1.0});
  }

  // 卡住检测
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 24 向势场：强承诺 + 贴墙排斥 + 定向躲弹
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y-my, Zn.x-mx);
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.4 : 1.2);
    if (dZone > zr-45) sc += 110*Math.cos(wrap(h - zoneAng));
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    for (let i=0;i<WALL_OFF.length;i++)
      if (blocks(tileAt(px+WALL_OFF[i][0], py+WALL_OFF[i][1]))) sc -= 55;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 260*th.w*(ux*th.dx + uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.3, th.b.y+th.b.vy*0.3) < 55) sc -= 90*th.w;
    }
    let dmin = 1e9;
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < dmin) dmin = de;
      if (de < 100) sc -= (100-de)*1.1;
    }
    if (dmin > 130 && dmin < 300) sc += 25;
    for (const e of enemies) {
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 35*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.75 ? 90+(s.maxHp-s.hp)*1.1 : 12;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 110 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 55;
      if (val <= 0 || dp > 430) continue;
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-25) continue;
      const path = cast(mx,my,p.x,p.y,8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y-my, p.x-mx);
      sc += val*(threats.length ? 0.55 : 1)*Math.cos(wrap(h-pa))*(1-dp/520);
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    sc += 100*Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1)*0.7;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > 2.2) {
      move = -1;
      turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
      move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25);
    }
  }

  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = '这发不空转，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return {move:clamp(move,-1,1), turn:clamp(turn,-1,1), aimAngle:aimAng, fire:fire, ...(say ? {say:say} : {})};
}
