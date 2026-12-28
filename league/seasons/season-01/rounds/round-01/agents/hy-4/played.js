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

  // 首帧与规则版本变化：重算派生量与地形索引，清掉过期路径
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.pref = {x:0, y:0};
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 6,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1)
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

  // 后坐力上升沿作为真实开火时刻
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.04;

  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y;
    for (let k=0;k<3;k++) {
      const t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:dist(mx,my,px,py)/bs};
  }

  // 目标打分：净空优先，残血与瞄准我的敌人加权
  let bestEnemy = null, bestScore = -Infinity, bestAng = 0, bestDist = 0;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    const d = dist(mx,my,L.x,L.y);
    if (d > memory.der.range * 0.8) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 5);
    const clear = hit.clear || hit.len >= d - 30;
    let sc = 100 - d*0.12 + (100 - e.hp)*0.35;
    if (!clear) sc -= 1000;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.3 && dist(mx,my,e.x,e.y) < 480) sc += 45;
    if (e.hp <= rules.damage*2) sc += 40;
    if (sc > bestScore) { bestScore = sc; bestEnemy = e; bestAng = ang; bestDist = d; }
  }

  // 镜像法一发反弹：入射面 + 出射射线都要验过
  function ricochetAim(e) {
    if ((rules.bounces || 0) < 1) return null;
    const L = lead(e);
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 430) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 20);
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
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 5);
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
        return {ang:ang, ric:true};
      }
    }
    return null;
  }

  let aim = null;
  if (bestEnemy && bestScore > -500) aim = {ang:bestAng, ric:false};
  else if (bestEnemy) aim = ricochetAim(bestEnemy);
  const aimAngle = aim ? aim.ang : Math.atan2(Zn.y-my, Zn.x-mx);

  let fire = false;
  const tol = Math.max(0.035, memory.der.turretPerFrame * 0.45);
  if (aim && readyFire && Math.abs(wrap((s.turretAngle||0) - aim.ang)) <= tol) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 750);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (aim.ric || hit.clear || hit.len >= bestDist - 35) fire = true;
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2((C.tankRadius||18)+(C.bulletRadius||3), da)+0.06) {
          fire = false; break;
        }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：最近接近时间 + 垂直躲避方向
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.1)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    if (Math.hypot(cx,cy) > (C.tankRadius||18)+(C.bulletRadius||3)+22) continue;
    const nv = Math.sqrt(v2);
    let dx = -vy/nv, dy = vx/nv;
    if (rx*dx + ry*dy < 0) { dx = -dx; dy = -dy; }
    threats.push({b:b, dx:dx, dy:dy});
  }

  // 卡住检测
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 24;
  }

  // 24 向势场走位
  const probe = 60, H = 24;
  let bestH = 0, bsScore = -Infinity;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.2 : 1.1);
    if (dZone > zr-40) sc += 90*Math.cos(wrap(h - Math.atan2(Zn.y-my,Zn.x-mx)));
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 150*(ux*th.dx + uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.35, th.b.y+th.b.vy*0.35) < 55) sc -= 90;
    }
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < 140) sc -= (140-de)*0.7;
      else if (de > 480) sc -= (de-480)*0.06;
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 40*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.8 ? 55+(s.maxHp-s.hp)*0.6 : 8;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 70 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 12 : 60;
      if (val <= 0 || dp > 620) continue;
      const al = Math.cos(wrap(h - Math.atan2(p.y-my,p.x-mx)));
      sc += val*al*(1-dp/700);
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-20) sc -= 40*al;
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    sc += 18*(ux*memory.pref.x + uy*memory.pref.y);
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.pref = {x:Math.cos(bestH), y:Math.sin(bestH)};

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1)*0.3;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > PI-0.5) {
      move = -1;
      turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
      move = ad < 0.5 ? 1 : (ad < 1.5 ? 0.45*(1-ad/2) : 0);
    }
  }

  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = '一发入魂，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return {move:clamp(move,-1,1), turn:clamp(turn,-1,1), aimAngle:aimAngle, fire:fire, ...(say ? {say:say} : {})};
}
