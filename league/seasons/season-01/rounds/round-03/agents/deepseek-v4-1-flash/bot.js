function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
    ? rules.ricochetDamageBonus
    : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  function hostile(e) {
    if (!e) return false;
    if (e.hp !== undefined && e.hp <= 0) return false;
    if (me.id !== undefined && e.id === me.id) return false;
    if (!friendlyFire && me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
    return true;
  }

  function bossUnit(e) {
    return !!e && (e.role === 'boss' || e.team === 'boss');
  }

  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dv = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dv > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }

  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);

  function resetTransient() {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.aimTargetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.lastTurn = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
    memory.said = false;
  }

  if (tick === 0) resetTransient();
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
  memory.mapIndex = mapIndex;
  memory.rulesVersion = rulesVersion;

  function terrainSpeedAt(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return 0;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return 0;
    const idx = r * cols + c;
    if (blocked[idx]) return 0;
    const t = tileType[idx];
    if (t === T_MUD) return mudScale;
    if (t === T_BOOST) return boostScale;
    return 1;
  }

  function pointBlocked(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return true;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
    return blocked[r * cols + c] === 1;
  }

  function circleBlocked(px, py, rad) {
    if (px - rad < 0 || px + rad > W || py - rad < 0 || py + rad > H) return true;
    const minC = Math.max(0, Math.floor((px - rad) / tile));
    const maxC = Math.min(cols - 1, Math.floor((px + rad) / tile));
    const minR = Math.max(0, Math.floor((py - rad) / tile));
    const maxR = Math.min(rows - 1, Math.floor((py + rad) / tile));
    const rr2 = rad * rad;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (!blocked[r * cols + c]) continue;
        const rx0 = c * tile, ry0 = r * tile;
        const nx = px < rx0 ? rx0 : (px > rx0 + tile ? rx0 + tile : px);
        const ny = py < ry0 ? ry0 : (py > ry0 + tile ? ry0 + tile : py);
        const dx = px - nx, dy = py - ny;
        if (dx * dx + dy * dy < rr2) return true;
      }
    }
    return false;
  }

  function segClear(x1, y1, x2, y2, rad, skipEnd) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const skip = skipEnd || 0;
    if (len <= skip + 0.001) return true;
    const usable = len - skip;
    const step = rad > 0 ? 6 : 5;
    const steps = Math.max(1, Math.ceil(usable / step));
    for (let i = 0; i <= steps; i++) {
      const d = usable * i / steps;
      const px = x1 + dx * d / len;
      const py = y1 + dy * d / len;
      if (rad > 0) {
        if (circleBlocked(px, py, rad)) return false;
      } else {
        if (pointBlocked(px, py)) return false;
      }
    }
    return true;
  }

  function fastLos(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return true;
    const steps = Math.max(1, Math.ceil(len / 10));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (pointBlocked(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  function bulletClear(x1, y1, x2, y2) {
    return segClear(x1, y1, x2, y2, bulletR, 0);
  }

  function nearestWalkableCell(c0, r0, maxRad) {
    c0 = _clamp(c0, 0, cols - 1);
    r0 = _clamp(r0, 0, rows - 1);
    if (!blocked[r0 * cols + c0]) return { c: c0, r: r0 };
    const R = maxRad || 8;
    let best = null, bd = 1e9;
    const rMin = Math.max(0, r0 - R), rMax = Math.min(rows - 1, r0 + R);
    const cMin = Math.max(0, c0 - R), cMax = Math.min(cols - 1, c0 + R);
    for (let rr = rMin; rr <= rMax; rr++) {
      for (let cc = cMin; cc <= cMax; cc++) {
        if (blocked[rr * cols + cc]) continue;
        const d = (rr - r0) * (rr - r0) + (cc - c0) * (cc - c0);
        if (d < bd) { bd = d; best = { c: cc, r: rr }; }
      }
    }
    if (best) return best;
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if (!blocked[rr * cols + cc]) return { c: cc, r: rr };
      }
    }
    return null;
  }

  function zonePenalty(px, py) {
    const dc = Math.hypot(px - zx, py - zy);
    let p = 0;
    if (dc > safeR) p += (dc - safeR) * 0.25;
    if (dc > zr - 6) p += 60 + (dc - zr) * 2;
    return p;
  }

  const SIM_DT = 0.0225;
  const SIM_N = 40;

  function traceBullet(b) {
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    const al = new Uint8Array(SIM_N + 1);
    let x = b.x, y = b.y;
    let vx = b.vx || 0, vy = b.vy || 0;
    let bouncesLeft = b.maxBounces !== undefined
      ? b.maxBounces - (b.bounces || 0)
      : maxBounces - (b.bounces || 0);
    if (bouncesLeft < 0) bouncesLeft = 0;
    xs[0] = x; ys[0] = y; al[0] = 1;
    let alive = true;
    for (let i = 1; i <= SIM_N; i++) {
      if (!alive) { al[i] = 0; continue; }
      const nx = x + vx * SIM_DT;
      const ny = y + vy * SIM_DT;
      let hitX = false, hitY = false, absorb = false, hitAny = false;
      if (nx < 0 || nx >= W) { hitX = true; hitAny = true; }
      if (ny < 0 || ny >= H) { hitY = true; hitAny = true; }
      if (!hitX) {
        const c = Math.floor(nx / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitX = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitX = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitY) {
        const c = Math.floor(x / tile), r = Math.floor(ny / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitY = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitY = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitAny) {
        const c = Math.floor(nx / tile), r = Math.floor(ny / tile);
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
            else { hitX = true; hitY = true; }
          }
        }
      }
      if (absorb) { alive = false; al[i] = 0; continue; }
      if (hitAny) {
        if (bouncesLeft > 0) {
          if (hitX) vx = -vx;
          if (hitY) vy = -vy;
          bouncesLeft -= 1;
          xs[i] = x; ys[i] = y; al[i] = 1;
        } else {
          alive = false; al[i] = 0;
        }
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y; al[i] = 1;
      }
    }
    return { xs: xs, ys: ys, al: al };
  }

  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 90;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (!friendlyFire && me.team !== undefined && b.team !== undefined && b.team === me.team) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx * vx + vy * vy < 400) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > threatRange) continue;
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 160 * 160) {
      tr.dmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
      threats.push(tr);
    }
  }

  const danger = new Float32Array(n);
  function addDanger(px, py, w) {
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    if (!blocked[idx]) danger[idx] += w;
  }
  for (let ti = 0; ti < threats.length; ti++) {
    const tr = threats[ti];
    const w0 = (tr.dmg || baseDamage) / baseDamage;
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], w0 * 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!hostile(e)) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const ca = Math.cos(et), sa = Math.sin(et);
    for (let d = 24; d <= 360; d += 24) {
      const px = e.x + ca * d, py = e.y + sa * d;
      if (pointBlocked(px, py)) break;
      addDanger(px, py, 0.42 * (1 - d / 420));
    }
  }

  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const hp = me.hp !== undefined ? me.hp : maxHp;
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio);
      if (hp < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : (bounceBonus > 0 ? 34 : 30);
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return rem > 0 ? 10 : 32;
    }
    return 0;
  }

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.006;
    if (dSelf < 50) s -= 6;
    if (dSelf < 24) s -= 8;
    s -= Math.min(danger[idx] || 0, 10) * 0.35;
    if (tileType[idx] === T_MUD) s -= 1.2;
    else if (tileType[idx] === T_BOOST) s += 0.8;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 250) crowdPen += (250 - d) * 0.032;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 260) losPen += (260 - d) * 0.011;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.24) losPen += 1.5;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 150) s -= (150 - near) * 0.25;
    else if (near > 260) {
      s += Math.min(3, (near - 260) * 0.015);
      if (near > 380) s -= (near - 380) * 0.012;
    }
    if (losCount === 0) s += 1.0;
    else if (losCount === 1) s += 2.0;
    else if (losCount === 2) s += 0.2;
    else s -= (losCount - 2) * 2.0;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.5;
    s += Math.min(open, 6) * 0.15;

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.4;
    }
    return s;
  }

  function buildFaces() {
    const fs = [];
    fs.push({ vertical: true, pos: 0, lo: 2, hi: H - 2 });
    fs.push({ vertical: true, pos: W, lo: 2, hi: H - 2 });
    fs.push({ vertical: false, pos: 0, lo: 2, hi: W - 2 });
    fs.push({ vertical: false, pos: H, lo: 2, hi: W - 2 });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (tileType[idx] !== T_STEEL) continue;
        const x0 = c * tile, y0 = r * tile;
        if (c > 0 && !blocked[idx - 1]) {
          fs.push({ vertical: true, pos: x0, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (c < cols - 1 && !blocked[idx + 1]) {
          fs.push({ vertical: true, pos: x0 + tile, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (r > 0 && !blocked[idx - cols]) {
          fs.push({ vertical: false, pos: y0, lo: x0 + 2, hi: x0 + tile - 2 });
        }
        if (r < rows - 1 && !blocked[idx + cols]) {
          fs.push({ vertical: false, pos: y0 + tile, lo: x0 + 2, hi: x0 + tile - 2 });
        }
      }
    }
    return fs;
  }

  function smoothPath(raw, sx, sy) {
    if (!raw || raw.length === 0) return raw;
    const out = [];
    let cx = sx, cy = sy;
    const clearR = tankR - 1.5;
    let i = 0;
    while (i < raw.length) {
      let far = i;
      const maxJ = Math.min(raw.length - 1, i + 12);
      let found = false;
      for (let j = maxJ; j >= i; j--) {
        if (segClear(cx, cy, raw[j].x, raw[j].y, clearR, 0)) {
          far = j;
          found = true;
          break;
        }
      }
      if (!found) far = i;
      const p = raw[far];
      const last = out.length ? out[out.length - 1] : null;
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.5) {
        out.push({ x: p.x, y: p.y });
      }
      cx = p.x; cy = p.y;
      i = far + 1;
    }
    return out;
  }

  function findPath(sx, sy, tx, ty) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    let sr = _clamp(Math.floor(sy / tile), 0, rows - 1);
    let gc = _clamp(Math.floor(tx / tile), 0, cols - 1);
    let gr = _clamp(Math.floor(ty / tile), 0, rows - 1);
    if (blocked[sr * cols + sc]) {
      const nb = nearestWalkableCell(sc, sr, 6);
      if (!nb) return null;
      sc = nb.c; sr = nb.r;
    }
    if (blocked[gr * cols + gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
    }
    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      return [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
    }

    const hazard = new Float32Array(n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        const dc = Math.hypot(x - zx, y - zy);
        let h = 0;
        if (dc > zr - 10) h += 7 + (dc - (zr - 10)) * 0.5;
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!hostile(e)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 58 * 58) h += (58 - Math.sqrt(d2)) * 0.075;
        }
        hazard[idx] = h;
      }
    }

    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const parent = new Int16Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const heapI = [], heapF = [];

    function hpush(idx, fv) {
      let i = heapI.length;
      heapI.push(idx);
      heapF.push(fv);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= fv) break;
        heapI[i] = heapI[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapI[i] = idx;
      heapF[i] = fv;
    }

    function hpop() {
      const top = heapI[0];
      const li = heapI.pop();
      const lf = heapF.pop();
      const len = heapI.length;
      if (len > 0) {
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          if (l >= len) break;
          const r = l + 1;
          let m = l;
          if (r < len && heapF[r] < heapF[l]) m = r;
          if (heapF[m] >= lf) break;
          heapI[i] = heapI[m];
          heapF[i] = heapF[m];
          i = m;
        }
        heapI[i] = li;
        heapF[i] = lf;
      }
      return top;
    }

    const h0 = (Math.abs(sc - gc) + Math.abs(sr - gr)) * 0.69;
    gScore[sidx] = 0;
    hpush(sidx, h0);
    const drs = [-1, 1, 0, 0];
    const dcs = [0, 0, -1, 1];
    let found = false;

    while (heapI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tidx) { found = true; break; }
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (let k = 0; k < 4; k++) {
        const nr = cr + drs[k], nc = cc + dcs[k];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        const step = moveCost[ni] + hazard[ni];
        const ng = gScore[cur] + step;
        if (ng < gScore[ni] - 1e-5) {
          gScore[ni] = ng;
          parent[ni] = cur;
          const hh = (Math.abs(nc - gc) + Math.abs(nr - gr)) * 0.69;
          hpush(ni, ng + hh);
        }
      }
    }

    if (!found) return null;
    const cells = [];
    let cur = tidx;
    while (cur !== -1) {
      cells.push(cur);
      if (cur === sidx) break;
      cur = parent[cur];
    }
    if (cells[cells.length - 1] !== sidx) return null;
    cells.reverse();
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      const ci = cells[i];
      const rr = Math.floor(ci / cols);
      const cc = ci - rr * cols;
      out.push({ x: (cc + 0.5) * tile, y: (rr + 0.5) * tile });
    }
    return out;
  }

  function bouncePoint(f, side, px, py) {
    const sx = me.x, sy = me.y;
    if (f.vertical) {
      if ((px - f.pos) * side <= 2) return null;
      const mx = 2 * f.pos - px;
      const den = mx - sx;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sx) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const yb = sy + (py - sy) * u;
      if (yb < f.lo || yb > f.hi) return null;
      return { x: f.pos, y: yb };
    } else {
      if ((py - f.pos) * side <= 2) return null;
      const my = 2 * f.pos - py;
      const den = my - sy;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sy) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const xb = sx + (px - sx) * u;
      if (xb < f.lo || xb > f.hi) return null;
      return { x: xb, y: f.pos };
    }
  }

  function findBankShot(e) {
    const sx = me.x, sy = me.y;
    const ex = e.x, ey = e.y;
    const evx = e.vx || 0, evy = e.vy || 0;
    const faces = memory.faces || [];
    let best = null;

    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      let side;
      if (f.vertical) {
        side = sx > f.pos ? 1 : (sx < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ex - f.pos) * side <= 2) continue;
        if (Math.abs(sx - f.pos) > 600) continue;
      } else {
        side = sy > f.pos ? 1 : (sy < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ey - f.pos) * side <= 2) continue;
        if (Math.abs(sy - f.pos) > 600) continue;
      }

      let t = Math.hypot(ex - sx, ey - sy) / bulletSpd;
      let px = ex, py = ey;
      let b = null;
      let ok = true;
      for (let it = 0; it < 4; it++) {
        px = ex + evx * t;
        py = ey + evy * t;
        b = bouncePoint(f, side, px, py);
        if (!b) { ok = false; break; }
        const nt = (Math.hypot(b.x - sx, b.y - sy) + Math.hypot(px - b.x, py - b.y)) / bulletSpd;
        if (nt > 1.35) { ok = false; break; }
        if (Math.abs(nt - t) < 0.0005) { t = nt; break; }
        t = nt;
      }
      if (!ok || !b) continue;

      px = ex + evx * t;
      py = ey + evy * t;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      let d1 = Math.hypot(b.x - sx, b.y - sy);
      let d2 = Math.hypot(px - b.x, py - b.y);
      let total = d1 + d2;
      let tt = total / bulletSpd;
      if (tt > 1.25 || total > 600 || total < 30) continue;

      px = ex + evx * tt;
      py = ey + evy * tt;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      d1 = Math.hypot(b.x - sx, b.y - sy);
      d2 = Math.hypot(px - b.x, py - b.y);
      total = d1 + d2;
      tt = total / bulletSpd;
      if (tt > 1.28 || total > 640 || total < 30) continue;

      const preX = f.vertical ? f.pos + side * 4.5 : b.x;
      const preY = f.vertical ? b.y : f.pos + side * 4.5;
      const postX = f.vertical ? f.pos + side * 5.5 : b.x;
      const postY = f.vertical ? b.y : f.pos + side * 5.5;
      if (!segClear(sx, sy, preX, preY, 2.5, 0)) continue;
      if (!segClear(postX, postY, px, py, 2.5, 0)) continue;

      const ang = Math.atan2(b.y - sy, b.x - sx);
      if (!best || tt < best.t) {
        best = {
          type: 'bank',
          angle: ang,
          t: tt,
          d1: d1,
          total: total,
          x: b.x,
          y: b.y,
          targetId: e.id
        };
      }
    }
    return best;
  }

  function findBrickAttack(e) {
    const sx = me.x, sy = me.y;
    const dx = e.x - sx, dy = e.y - sy;
    const len = Math.hypot(dx, dy);
    if (len <= 25 || len > 480) return null;
    const limit = len - 18;
    const steps = Math.max(1, Math.ceil(limit / 4));
    for (let i = 1; i <= steps; i++) {
      const d = Math.min(limit, i * 4);
      if (d <= 0) continue;
      const px = sx + dx * d / len;
      const py = sy + dy * d / len;
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
      const idx = r * cols + c;
      if (blocked[idx]) {
        if (tileType[idx] === T_BRICK) {
          return {
            type: 'brick',
            angle: Math.atan2(py - sy, px - sx),
            dist: d,
            x: px,
            y: py,
            targetId: e.id
          };
        }
        return null;
      }
    }
    return null;
  }

  function interceptTime(ex, ey, evx, evy, sx, sy) {
    const dx = ex - sx, dy = ey - sy;
    const a = evx * evx + evy * evy - bulletSpd * bulletSpd;
    const b = 2 * (dx * evx + dy * evy);
    const c = dx * dx + dy * dy;
    let t = -1;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) t = -c / b;
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const t1 = (-b - sq) / (2 * a);
        const t2 = (-b + sq) / (2 * a);
        const mn = Math.min(t1, t2);
        const mx = Math.max(t1, t2);
        if (mn > 1e-4) t = mn;
        else if (mx > 1e-4) t = mx;
      }
    }
    if (!(t > 0) || !isFinite(t)) t = Math.hypot(dx, dy) / bulletSpd;
    return t;
  }

  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.faces = buildFaces();
    const distC = Math.hypot(me.x - zx, me.y - zy);
    const prev = memory.goal;
    let bestGoal = null;
    let bestScore = -1e9;

    if (distC > zr - 14) {
      const ang = distC > 0.5 ? Math.atan2(me.y - zy, me.x - zx) : 0;
      const tr = Math.max(0, Math.min(safeR * 0.55, zr * 0.30));
      bestGoal = { x: zx + Math.cos(ang) * tr, y: zy + Math.sin(ang) * tr, kind: 'zone' };
      bestScore = 1e9;
    } else {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || p.x === undefined || p.y === undefined) continue;
        const val = pickupValue(p);
        if (val <= 0.5) continue;
        const ed = Math.hypot(p.x - me.x, p.y - me.y);
        if (ed > 540) continue;
        const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
        if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
        const pidx = pr * cols + pc;
        let sc = val * 2.0 - ed * 0.075 - zonePenalty(p.x, p.y) - Math.min(danger[pidx] || 0, 10) * 0.5;
        let minE = 1e9;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!hostile(e)) continue;
          const de = Math.hypot(e.x - p.x, e.y - p.y);
          if (de < minE) minE = de;
        }
        if (minE < 70) sc -= 18;
        else if (minE < 140) sc -= 7;
        if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
        }
      }

      const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
      const radii = [0.40, 0.70, 0.94];
      const angN = 16;
      const seen = new Uint8Array(n);
      const addCand = function (x, y) {
        let c = Math.floor(x / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        let idx = r * cols + c;
        if (blocked[idx]) {
          let bc = -1, br = -1, bd = 1e9;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const ni = nr * cols + nc;
              if (blocked[ni]) continue;
              const cx = (nc + 0.5) * tile, cy = (nr + 0.5) * tile;
              const dd = (cx - x) * (cx - x) + (cy - y) * (cy - y);
              if (dd < bd) { bd = dd; bc = nc; br = nr; }
            }
          }
          if (bc < 0) return;
          c = bc; r = br;
          idx = r * cols + c;
        }
        if (seen[idx]) return;
        seen[idx] = 1;
        const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
        const dCz = Math.hypot(cx - zx, cy - zy);
        if (dCz > safeR + tile * 0.55) return;
        if (dCz > zr - 8) return;
        const sc = tacticalScore(cx, cy, idx, prevTac);
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: cx, y: cy, kind: 'tactical' };
        }
      };

      for (let ri = 0; ri < radii.length; ri++) {
        const rad = safeR * radii[ri];
        if (rad < 4) continue;
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(zx + Math.cos(a) * rad, zy + Math.sin(a) * rad);
        }
      }
      addCand(zx, zy);
    }

    if (!bestGoal) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) bestGoal = { x: (nb.c + 0.5) * tile, y: (nb.r + 0.5) * tile, kind: 'zone' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }

    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y);
    if (path && path.length) path = smoothPath(path, me.x, me.y);
    if (!path || !path.length) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy);
        if (p2 && p2.length) {
          p2 = smoothPath(p2, me.x, me.y);
          if (p2 && p2.length) {
            path = p2;
            bestGoal = { x: gx, y: gy, kind: 'zone' };
          }
        }
      }
    }

    memory.goal = bestGoal;
    memory.path = (path && path.length) ? path : [{ x: me.x, y: me.y }];
    memory.pathIdx = 0;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    let found = false;
    for (let pi = 0; pi < pickups.length; pi++) {
      const p = pickups[pi];
      if (p && p.x !== undefined && p.y !== undefined &&
          Math.hypot(p.x - memory.goal.x, p.y - memory.goal.y) < 25) {
        found = true;
        break;
      }
    }
    if (!found) memory.forceReplan = true;
  }

  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 ||
      (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 &&
           Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) {
      idx++;
    }
    memory.pathIdx = idx;
    const node = path[idx];
    const dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx, dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy, dx);
    if (idx === path.length - 1 && navDist < 8) memory.forceReplan = true;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    const dx = memory.goal.x - me.x, dy = memory.goal.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 80) {
      const stopD = 22;
      if (d <= stopD + 1) {
        navDist = 0;
      } else {
        const tx = memory.goal.x - dx / d * stopD;
        const ty = memory.goal.y - dy / d * stopD;
        if (segClear(me.x, me.y, tx, ty, tankR - 1.5, 0)) {
          navDesired = Math.atan2(dy, dx);
          navDist = d - stopD;
        }
      }
    }
  }

  const moved = memory.prevX !== undefined
    ? Math.hypot(me.x - memory.prevX, me.y - memory.prevY)
    : 99;
  let unstickActive = tick < (memory.unstickUntil || 0);
  if (!unstickActive) {
    if (Math.abs(memory.lastMove || 0) > 0.25 && moved < 0.22) {
      memory.stuckFrames = (memory.stuckFrames || 0) + 1;
    } else {
      memory.stuckFrames = 0;
    }
    if ((memory.stuckFrames || 0) >= 9) {
      let bestA = me.angle, bestRev = false, bestCost = 1e9, hasClear = false;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        let clear = true;
        for (let d = 24; d <= 66; d += 21) {
          if (circleBlocked(me.x + Math.cos(a) * d, me.y + Math.sin(a) * d, tankR - 2)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        const df = Math.abs(_normAng(a - me.angle));
        const dr = Math.abs(_normAng(a + Math.PI - me.angle));
        const rev = dr < df;
        const cost = Math.min(df, dr) + 0.12 * Math.abs(_normAng(a - navDesired));
        if (cost < bestCost) {
          bestCost = cost;
          bestA = a;
          bestRev = rev;
          hasClear = true;
        }
      }
      if (!hasClear) {
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8;
          if (circleBlocked(me.x + Math.cos(a) * 24, me.y + Math.sin(a) * 24, tankR - 4)) continue;
          const df = Math.abs(_normAng(a - me.angle));
          const dr = Math.abs(_normAng(a + Math.PI - me.angle));
          if (Math.min(df, dr) < bestCost) {
            bestCost = Math.min(df, dr);
            bestA = a;
            bestRev = dr < df;
            hasClear = true;
          }
        }
      }
      memory.unstickHeading = bestA;
      memory.unstickReverse = bestRev;
      memory.unstickUntil = tick + 48;
      memory.unstickStart = tick;
      memory.stuckFrames = 0;
      memory.forceReplan = true;
      memory.planTick = -999;
      unstickActive = true;
    }
  } else {
    memory.stuckFrames = 0;
  }

  let move = 0;
  let turn = 0;
  if (unstickActive) {
    const chassisTarget = _normAng(memory.unstickHeading + (memory.unstickReverse ? Math.PI : 0));
    const udiff = _normAng(chassisTarget - me.angle);
    turn = _clamp(udiff * 3.2, -1, 1);
    if (Math.abs(udiff) < 0.38) move = memory.unstickReverse ? -0.95 : 0.95;
    else move = 0;
  } else if (navDist < 2) {
    move = 0;
    turn = 0;
  } else {
    const nd = _normAng(navDesired - me.angle);
    turn = _clamp(nd * 3.2, -1, 1);
    const ad = Math.abs(nd);
    const mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
    move = mag;
  }

  function simTank(chassisTarget, sign, magMode) {
    let th = me.angle, x = me.x, y = me.y;
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    xs[0] = x; ys[0] = y;
    let wallAt = 0;
    for (let i = 1; i <= SIM_N; i++) {
      const diff = _normAng(chassisTarget - th);
      const trn = _clamp(diff * 3.2, -1, 1);
      th += trn * turnRate * SIM_DT;
      let mag = 1;
      if (magMode === 'stand') {
        mag = 0;
      } else if (magMode === 'nav') {
        const ad = Math.abs(diff);
        mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
      }
      if (mag === 0) {
        xs[i] = x; ys[i] = y;
        continue;
      }
      let ss = terrainSpeedAt(x, y);
      if (!(ss > 0)) ss = 0.7;
      const v = tankSpeed * ss * mag * sign;
      const nx = x + Math.cos(th) * v * SIM_DT;
      const ny = y + Math.sin(th) * v * SIM_DT;
      if (circleBlocked(nx, ny, tankR - 1.2)) {
        if (!wallAt) wallAt = i;
        xs[i] = x; ys[i] = y;
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y;
      }
    }
    return { xs: xs, ys: ys, wallAt: wallAt };
  }

  function evalTrajectory(tr) {
    let minGlobal = 76;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      const margin = (bt.dmg || baseDamage) > 15 ? 54 : 46;
      let minD = 76;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i];
        const dy = tr.ys[i] - bt.ys[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) minD = Math.sqrt(d2);
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < margin) expoPen += (margin - minD) * 0.45;
    }
    let maxZoneEx = 0;
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
    }
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }

  let evadeInfo = null;
  if (threats.length > 0) {
    let baseTr;
    if (unstickActive || navDist < 2) {
      baseTr = simTank(me.angle, 0, 'stand');
    } else {
      baseTr = simTank(navDesired, 1, 'nav');
    }
    const baseEv = evalTrajectory(baseTr);
    let dangerMargin = 46;
    for (let ti = 0; ti < threats.length; ti++) {
      if ((threats[ti].dmg || baseDamage) > 15) { dangerMargin = 54; break; }
    }
    if (baseEv.clear < dangerMargin) {
      let best = null;
      const candAngles = [];
      for (let k = 0; k < 16; k++) candAngles.push(k * Math.PI / 8);
      candAngles.push(me.angle);
      for (let ci = 0; ci < candAngles.length; ci++) {
        const ang = candAngles[ci];
        for (let m = 0; m < 2; m++) {
          const rev = m === 1;
          const chassisTarget = _normAng(ang + (rev ? Math.PI : 0));
          const trj = simTank(chassisTarget, rev ? -1 : 1, 'full');
          const ev = evalTrajectory(trj);
          let sc = ev.score;
          if (memory.evadeHeading !== undefined &&
              Math.abs(_normAng(ang - memory.evadeHeading)) < 0.14 &&
              (memory.evadeMode === 1) === rev) {
            sc += 3.0;
          }
          if (!best || sc > best.score) {
            best = { angle: ang, reverse: rev, score: sc, eval: ev };
          }
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < dangerMargin - 8 && best.eval.clear > navClear + 1.0) take = true;
        if (best.eval.score > baseEv.score + 3.5) take = true;
        if (best.eval.clear > navClear + 8) take = true;
        if (take) evadeInfo = best;
      }
    }
  }

  if (evadeInfo) {
    const chassisTarget = _normAng(evadeInfo.angle + (evadeInfo.reverse ? Math.PI : 0));
    const ediff = _normAng(chassisTarget - me.angle);
    turn = _clamp(ediff * 3.2, -1, 1);
    move = evadeInfo.reverse ? -1 : 1;
    memory.evadeHeading = evadeInfo.angle;
    memory.evadeMode = evadeInfo.reverse ? 1 : 0;
  } else {
    memory.evadeHeading = undefined;
    memory.evadeMode = undefined;
  }

  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastTurn = turn;

  if (!memory.faces) memory.faces = buildFaces();
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const bossT = bossUnit(e);
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < (bossT ? 0.20 : 0.26);

    const lost = Math.max(0, emax - ehp);
    let value = 38 - dist * 0.06 + (bossT ? Math.min(24, lost * 0.08) : lost * 0.24);
    if (bossT) {
      value += 55;
      if (dist < 140) value -= (140 - dist) * 0.22;
      if (dist > 380) value -= (dist - 380) * 0.03;
      if (eShield <= 0 && ehp <= baseDamage) value += 40;
      else if (ehp <= 60) value += 18;
    } else {
      if (ehp <= 14) value += 24;
      else if (ehp <= 28) value += 12;
      else if (ehp <= 42) value += 5;
    }
    if (eShield > 0) value -= 5;
    if (e.rapid) value += 3;
    if (threat) value += bossT ? 6 : 11;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += bossT ? 3 : 5;
    if (dist < 140) value += 7;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 14;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 1.0;
    if (bossT) {
      if (t > 0.75) kLead = 0.88;
      else if (t > 0.42) kLead = 0.95;
    } else {
      if (t > 0.75) kLead = 0.70;
      else if (t > 0.35) kLead = 0.86;
    }
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 60 * t * t + 6;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.03, 0.93);

    const maxRange = bossT ? 580 : 468;
    const clear = (t > 0.02 && t < 1.45 && dist < maxRange) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 8 * p + 4;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value,
        threat: threat, bossT: bossT
      });
    }
    if (!clear || (p < 0.20 && dist > 140)) {
      bankCands.push({ e: e, value: value, ehp: ehp, eShield: eShield, dist: dist, lat: lat, bossT: bossT });
    }
  }

  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const bc = bankCands[i];
    const b = findBankShot(bc.e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.3) continue;
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = bc.lat * t * 0.15 + 80 * t * t + 12;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(21 / (21 + spread), 0.03, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 8 * p + 4;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false,
      bossT: bc.bossT, d1: b.d1
    });
  }

  let best = null;
  for (let i = 0; i < directOpts.length; i++) {
    const o = directOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  for (let i = 0; i < bankOpts.length; i++) {
    const o = bankOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  if (best && best.kind === 'bank' && best.p < 0.22 && !best.kill) best = null;

  if (best) {
    aimAngle = best.angle;
    memory.aimTargetId = best.e.id;
    let pMin = 0.29;
    if (best.kind === 'bank') {
      pMin = best.kill ? 0.14 : (best.bossT ? 0.16 : 0.25);
    } else if (best.bossT) {
      pMin = best.kill ? 0.10 : (best.dist < 160 ? 0.11 : 0.16);
    } else if (best.kill) pMin = 0.15;
    else if (best.threat && best.dist < 190) pMin = 0.20;
    let tol;
    const er = best.e.radius || tankR || 18;
    if (best.kind === 'bank') {
      tol = Math.max(0.022, Math.min(0.10, Math.atan2(Math.max(7, er * 0.7), Math.max(60, best.d1))));
    } else {
      tol = Math.max(0.03, Math.min(0.14, Math.atan2(er * 0.85, Math.max(70, best.dist))));
    }
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    const cands = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > 420) continue;
      cands.push({ e: e, d: d, hp: e.hp !== undefined ? e.hp : maxHp });
    }
    cands.sort(function (a, b) {
      const ab = bossUnit(a.e) ? 1 : 0, bb = bossUnit(b.e) ? 1 : 0;
      if (ab !== bb) return bb - ab;
      return (a.hp - b.hp) || (a.d - b.d);
    });
    let brickOpt = null;
    const cn = Math.min(2, cands.length);
    for (let i = 0; i < cn; i++) {
      const br = findBrickAttack(cands[i].e);
      if (br && (!brickOpt || br.dist < brickOpt.dist)) brickOpt = br;
    }
    if (brickOpt) {
      aimAngle = brickOpt.angle;
      const tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, brickOpt.dist))));
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = brickOpt.targetId;
      memory.aimTargetId = brickOpt.targetId;
    }
  }

  let say;
  if (tick === 1 && !memory.said) {
    memory.said = true;
    say = '上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。';
  }

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire,
    say: say
  };
}
