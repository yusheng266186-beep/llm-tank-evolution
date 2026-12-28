## 复盘与思考

第 0 轮没有上一版脚本、笔记和裁判记录，所以没有可认的“上回猜错”，也没有实测命中率和圈外掉血可报；这里只写这版准备怎么打、打完重点看什么。

这版先把“活着”放在第一位：开局立刻往安全区内部走，满血不抢中心维修，优先顺路拿护盾/极速；移动用网格 A* 绕砖墙和钢墙，并把安全区外和弹道经过的格子加上高惩罚，尽量走内圈。战斗上炮塔独立预瞄：有直射视线就解提前量，没直射就尝试钢墙/边界一次反弹，目标在砖后且距离近就打砖开路；近弹来袭时沿当前车头方向（前进或倒车）做横向闪避，卡墙则倒车加转向脱困。

打完重点验证四件事：前 8 秒是否还在圈外掉血、平均每局新增多少圈外失血、卡墙/脱困触发次数、以及开火数与实际命中/击杀的比例。如果反弹和破砖消耗了太多冷却却没有命中，下轮就收紧银行射角和砖墙开火距离。

## 战术笔记

- 首轮无历史数据；先验证策略，不虚构上轮战绩。
- 安全区中心固定 (560,360)，75 秒后半径约 215.7；内圈目标半径取安全半径的 0.28/0.52/0.78 三档，外加中心点。
- 规划每 8 帧一次；A* 4 邻域，泥地成本 1/0.55，加速带 1/1.45；危险区、弹道格、敌车附近加权。
- 道具估值：维修包按已损失血量且最多 40，低血额外加；护盾 26（已有护盾则跳过）；极速 24（生效中则基本不绕路）。
- 开火优先级：直射可命中 > 钢墙/边界一反弹 > 近距离砖墙破墙；目标分数看距离、已损血、是否正瞄我、炮塔当前对齐误差。
- 近弹闪避阈值：最近会进入 30px 且 0.55 秒内到达；沿车头前进/倒车比较 0.55 秒内最小弹距，选更优且不撞墙的方向。
- 卡墙检测：指令位移大于 0.35、方向误差小于 0.55 但实际位移连续 17 帧低于 0.22px 就触发倒车脱困。
- 待验证：绕圈锚点速度 0.022 rad/次是否太慢/太快；反弹射角 8px 在墙面上的容差是否合适；破砖是否值得消耗三发。

## 赛后发言

首战先收圈；谁在墙后阴我，下轮点名。

```javascript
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
  const consts = state.constants || {};
  const rules = state.rules || {};
  const dt = state.dt || consts.dt || 1 / 60;
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const S = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const zone = state.zone || {};
  const zx = zone.x !== undefined ? zone.x : W / 2;
  const zy = zone.y !== undefined ? zone.y : H / 2;
  const zrRaw = zone.radius;
  const zr = Math.max(1, zrRaw !== undefined ? zrRaw : Math.hypot(W, H));
  const safeR = Math.max(0, zr - Math.min(58, zr * 0.45));
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion || 0);
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
  }
  memory.rulesVersion = rulesVersion;

  const blocked = new Uint8Array(n);
  const terrain = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      let dVal;
      if (dur && dur[r]) dVal = dur[r][c];
      if (t === 1) blocked[idx] = 1;
      else if (t === 2) {
        if (dVal === undefined || dVal > 0) blocked[idx] = 1;
      }
      if (blocked[idx]) terrain[idx] = 999;
      else if (t === 3) terrain[idx] = 1 / 0.55;
      else if (t === 4) terrain[idx] = 1 / 1.45;
      else terrain[idx] = 1;
    }
  }

  let danger = memory.danger || new Float32Array(n);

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

  function bulletClear(x1, y1, x2, y2, skipEnd) {
    return segClear(x1, y1, x2, y2, 2.5, skipEnd || 0);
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
    if (!best) {
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          if (!blocked[rr * cols + cc]) return { c: cc, r: rr };
        }
      }
    }
    return best;
  }

  function buildFaces() {
    const fs = [];
    fs.push({ vertical: true, pos: 0, lo: 2, hi: H - 2 });
    fs.push({ vertical: true, pos: W, lo: 2, hi: H - 2 });
    fs.push({ vertical: false, pos: 0, lo: 2, hi: W - 2 });
    fs.push({ vertical: false, pos: H, lo: 2, hi: W - 2 });
    for (let r = 0; r < rows; r++) {
      const row = grid[r] || [];
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (!blocked[idx]) continue;
        if ((row[c] | 0) !== 1) continue;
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

  function makeDanger() {
    const d = new Float32Array(n);
    for (let bi = 0; bi < bullets.length; bi++) {
      const b = bullets[bi];
      if (!b || b.owner === me.id) continue;
      if (b.botId !== undefined && me.botId !== undefined && b.botId === me.botId) continue;
      let bx = b.x, by = b.y;
      const vx = b.vx || 0, vy = b.vy || 0;
      if (vx * vx + vy * vy < 100) continue;
      for (let k = 1; k <= 12; k++) {
        bx += vx * 0.05;
        by += vy * 0.05;
        const c = Math.floor(bx / tile), r = Math.floor(by / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) break;
        const idx = r * cols + c;
        if (blocked[idx]) break;
        d[idx] += 4.5 * (1 - k / 15);
      }
    }
    return d;
  }

  function zonePenalty(px, py) {
    const d = Math.hypot(px - zx, py - zy);
    let p = 0;
    if (d > safeR) p += (d - safeR) * 0.8;
    if (d > zr - 8) p += 90 + (d - zr) * 3;
    return p;
  }

  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const missing = Math.max(0, maxHp - (me.hp || 0));
      let v = Math.min(missing, maxHp * 0.4);
      if (v <= 0.5) return 0;
      if ((me.hp || 0) < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') {
      return (me.shield || 0) > 0 ? 0 : 26;
    }
    if (type === 'rapid') {
      const rem = me.rapid || 0;
      if (rem > 0) return rem < 1.5 ? 8 : 0;
      return 24;
    }
    return 0;
  }

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.013;
    if (dSelf < 38) s -= 5.5;
    s -= (danger[idx] || 0) * 0.35;

    const dc = Math.hypot(px - zx, py - zy);
    if (dc > safeR) s -= (dc - safeR) * 0.15;
    if (dc > zr - 6) s -= 4 + (dc - (zr - 6)) * 0.5;

    let near = 1e9;
    let closePen = 0;
    let los = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 115) closePen += (115 - d) * 0.42;
      else if (d < 210) closePen += (210 - d) * 0.09;
      if (d > 70 && d < 500) {
        if (bulletClear(px, py, e.x, e.y, 0)) los++;
      }
    }
    s -= closePen;
    if (near > 240) s += 3;
    else s += near * 0.013;
    s += Math.min(los, 4) * 1.1;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!pointBlocked(px + Math.cos(a) * 34, py + Math.sin(a) * 34)) open++;
    }
    s += open * 0.12;

    if (prevTac) {
      const dp = Math.hypot(px - prevTac.x, py - prevTac.y);
      s -= Math.min(4, dp * 0.008);
      if (dp < 55) s += 2.2;
    }
    return s;
  }

  function smoothPath(raw, sx, sy) {
    if (!raw || raw.length === 0) return raw;
    const out = [];
    let cx = sx, cy = sy;
    let i = 0;
    const clearR = tankR - 0.5;
    while (i < raw.length) {
      let far = i;
      const maxJ = Math.min(raw.length - 1, i + 10);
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
      cx = p.x;
      cy = p.y;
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
      const nb = nearestWalkableCell(gc, gr, 6);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
      tx = (gc + 0.5) * tile;
      ty = (gr + 0.5) * tile;
    }

    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      const out = [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
      if (Math.hypot(out[0].x - tx, out[0].y - ty) > 3) {
        out.push({ x: tx, y: ty });
      }
      return out;
    }

    const hazard = new Float32Array(n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        const dc = Math.hypot(x - zx, y - zy);
        let h = 0;
        if (dc > safeR) h += (dc - safeR) * 0.12 + 0.4;
        if (dc > zr - 4) h += 15 + (dc - zr) * 0.8;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const dx = x - e.x, dy = y - e.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 46 * 46) {
            h += (46 - Math.sqrt(d2)) * 0.06;
          }
        }
        h += danger[idx] || 0;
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
    const dr = [-1, 1, 0, 0];
    const dcArr = [0, 0, -1, 1];
    let found = false;

    while (heapI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tidx) { found = true; break; }
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (let k = 0; k < 4; k++) {
        const nr = cr + dr[k];
        const nc = cc + dcArr[k];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        const step = terrain[ni] + hazard[ni];
        const ng = gScore[cur] + step;
        if (ng < gScore[ni] - 1e-6) {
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
    const last = out[out.length - 1];
    if (Math.hypot(last.x - tx, last.y - ty) > 3) {
      out.push({ x: tx, y: ty });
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
        if (Math.abs(sx - f.pos) > 720) continue;
      } else {
        side = sy > f.pos ? 1 : (sy < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ey - f.pos) * side <= 2) continue;
        if (Math.abs(sy - f.pos) > 720) continue;
      }

      let t = Math.hypot(ex - sx, ey - sy) / S;
      let px = ex, py = ey;
      let b = null;
      let ok = true;
      for (let it = 0; it < 4; it++) {
        px = ex + evx * t;
        py = ey + evy * t;
        b = bouncePoint(f, side, px, py);
        if (!b) { ok = false; break; }
        const nt = (Math.hypot(b.x - sx, b.y - sy) + Math.hypot(px - b.x, py - b.y)) / S;
        if (nt > 1.3) { ok = false; break; }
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
      let tt = total / S;
      if (tt > 1.25 || total > 700) continue;

      px = ex + evx * tt;
      py = ey + evy * tt;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      d1 = Math.hypot(b.x - sx, b.y - sy);
      d2 = Math.hypot(px - b.x, py - b.y);
      total = d1 + d2;
      tt = total / S;
      if (tt > 1.28 || total > 720) continue;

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
    if (len <= 25 || len > 420) return null;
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
        const row = grid[r] || [];
        if ((row[c] | 0) === 2) {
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
    const a = evx * evx + evy * evy - S * S;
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
    if (!(t > 0) || !isFinite(t)) t = Math.sqrt(c) / S;
    return t;
  }

  function isAligned(angle, tol) {
    const ta = me.turretAngle !== undefined ? me.turretAngle : me.angle;
    return Math.abs(_normAng(angle - ta)) <= tol;
  }

  function computeDodge(baseMove) {
    const threats = [];
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (!b || b.owner === me.id) continue;
      if (b.botId !== undefined && me.botId !== undefined && b.botId === me.botId) continue;
      const vx = b.vx || 0, vy = b.vy || 0;
      const v2 = vx * vx + vy * vy;
      if (v2 < 100) continue;
      const rx = me.x - b.x, ry = me.y - b.y;
      const tca = -(rx * vx + ry * vy) / v2;
      if (tca < 0 || tca > 0.55) continue;
      const cx = rx + vx * tca, cy = ry + vy * tca;
      const cd = Math.hypot(cx, cy);
      if (cd < 30) threats.push({ b: b, cd: cd });
    }
    if (!threats.length) return 0;

    let stayMin = 999;
    for (let i = 0; i < threats.length; i++) {
      if (threats[i].cd < stayMin) stayMin = threats[i].cd;
    }

    const hx = Math.cos(me.angle), hy = Math.sin(me.angle);
    let bestSign = 0, bestScore = -1e9, bestMin = 0;

    for (let si = 0; si < 2; si++) {
      const sign = si === 0 ? 1 : -1;
      let clear = true;
      for (let d = 8; d <= 62; d += 6) {
        if (circleBlocked(me.x + hx * sign * d, me.y + hy * sign * d, tankR - 2)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;

      let minD = 999;
      let zoneBad = 0;
      for (let tt = 0; tt <= 0.55001; tt += 0.11) {
        const px = me.x + hx * sign * 105 * tt;
        const py = me.y + hy * sign * 105 * tt;
        const zd = Math.hypot(px - zx, py - zy);
        if (zd > zr - 6) zoneBad += 20;
        if (zd > zr + 2) zoneBad += 40;
        for (let i = 0; i < threats.length; i++) {
          const b = threats[i].b;
          const bx = b.x + (b.vx || 0) * tt;
          const by = b.y + (b.vy || 0) * tt;
          const dd = Math.hypot(px - bx, py - by);
          if (dd < minD) minD = dd;
        }
      }
      let sc = minD - zoneBad;
      if ((sign > 0 && baseMove > 0.15) || (sign < 0 && baseMove < -0.15)) sc += 1.5;
      if (sc > bestScore) {
        bestScore = sc;
        bestSign = sign;
        bestMin = minD;
      }
    }

    if (!bestSign) return 0;
    if (bestMin > stayMin + 3.5 || (stayMin < 17 && bestMin > 21)) return bestSign;
    return 0;
  }

  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.candOffset = ((memory.candOffset || 0) + 0.022) % (Math.PI * 2);
    danger = makeDanger();
    memory.danger = danger;
    memory.faces = buildFaces();

    const distC = Math.hypot(me.x - zx, me.y - zy);
    let bestGoal = null;
    let bestScore = -1e9;
    const prev = memory.goal;

    if (distC > zr - 12) {
      const ang = distC > 0.5 ? Math.atan2(me.y - zy, me.x - zx) : 0;
      const tr = Math.max(0, Math.min(safeR * 0.55, zr * 0.35));
      bestGoal = {
        x: zx + Math.cos(ang) * tr,
        y: zy + Math.sin(ang) * tr,
        kind: 'zone'
      };
      bestScore = 1e9;
    } else {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || p.x === undefined) continue;
        const val = pickupValue(p);
        if (val <= 0.5) continue;
        const dx = p.x - me.x, dy = p.y - me.y;
        const ed = Math.hypot(dx, dy);
        if (ed > 800) continue;
        const pc = _clamp(Math.floor(p.x / tile), 0, cols - 1);
        const pr = _clamp(Math.floor(p.y / tile), 0, rows - 1);
        const pidx = pr * cols + pc;
        let sc = val - ed * 0.05 - zonePenalty(p.x, p.y);
        sc -= (danger[pidx] || 0) * 0.5;
        if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) {
          sc += 2;
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
        }
      }

      const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
      const fracs = safeR > 60 ? [0.28, 0.52, 0.78] : [0.45, 0.75, 1.0];
      const angN = 12;
      const off = memory.candOffset || 0;
      const seen = {};

      const addCand = function (x, y) {
        const c = Math.floor(x / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        const idx = r * cols + c;
        if (blocked[idx] || seen[idx]) return;
        seen[idx] = 1;
        const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
        const dCz = Math.hypot(cx - zx, cy - zy);
        if (dCz > safeR + tile * 0.6) return;
        const sc = tacticalScore(cx, cy, idx, prevTac);
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: cx, y: cy, kind: 'tactical' };
        }
      };

      for (let fi = 0; fi < fracs.length; fi++) {
        const rad = safeR * fracs[fi];
        if (rad < 4) continue;
        for (let k = 0; k < angN; k++) {
          const a = off + k * (Math.PI * 2 / angN);
          addCand(zx + Math.cos(a) * rad, zy + Math.sin(a) * rad);
        }
      }
      addCand(zx, zy);
    }

    if (!bestGoal) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) {
        bestGoal = { x: (nb.c + 0.5) * tile, y: (nb.r + 0.5) * tile, kind: 'zone' };
      } else {
        bestGoal = { x: me.x, y: me.y, kind: 'stay' };
      }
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

  /* ---------- movement ---------- */

  const moved = memory.prevX !== undefined
    ? Math.hypot(me.x - memory.prevX, me.y - memory.prevY)
    : 99;

  if (tick >= (memory.unstuckUntil || 0)) {
    if (Math.abs(memory.lastMove || 0) > 0.35 &&
        Math.abs(memory.lastDiff || 99) < 0.55 &&
        moved < 0.22) {
      memory.stuckFrames = (memory.stuckFrames || 0) + 1;
    } else {
      memory.stuckFrames = 0;
    }
    if ((memory.stuckFrames || 0) > 16) {
      memory.unstuckUntil = tick + 30;
      memory.unstuckStart = tick;
      memory.unstuckSide = -(memory.unstuckSide || 1);
      memory.stuckFrames = 0;
      memory.planTick = -999;
    }
  } else {
    memory.stuckFrames = 0;
  }

  if (!memory.goal || !memory.path || memory.forceReplan ||
      tick === 0 || (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  const path = memory.path;
  let target = null;
  if (path && path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 &&
           Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) {
      idx++;
    }
    memory.pathIdx = idx;
    target = path[idx];
    if (idx === path.length - 1 &&
        Math.hypot(target.x - me.x, target.y - me.y) < 9) {
      memory.forceReplan = true;
    }
  }
  if (!target) {
    const g = memory.goal;
    target = g ? { x: g.x, y: g.y } : { x: zx, y: zy };
  }

  const tdx = target.x - me.x;
  const tdy = target.y - me.y;
  const distT = Math.hypot(tdx, tdy);
  const desiredHeading = distT > 0.6 ? Math.atan2(tdy, tdx) : me.angle;
  const diff = _normAng(desiredHeading - me.angle);

  let move = 0;
  let turn = 0;
  let baseDiffAbs = Math.abs(diff);
  const revDiff = _normAng(desiredHeading - (me.angle + Math.PI));

  let revMode = false;
  if (Math.abs(diff) > 1.9 && Math.abs(revDiff) < 0.55) {
    const bx = me.x - Math.cos(me.angle) * 30;
    const by = me.y - Math.sin(me.angle) * 30;
    if (!circleBlocked(bx, by, tankR - 2)) revMode = true;
  }

  if (revMode) {
    turn = _clamp(revDiff * 3.2, -1, 1);
    move = Math.abs(revDiff) < 0.3 ? -1 : -0.35;
    baseDiffAbs = Math.abs(revDiff);
  } else {
    turn = _clamp(diff * 3.2, -1, 1);
    if (baseDiffAbs < 0.22) move = distT < 9 ? 0.55 : 1;
    else if (baseDiffAbs < 0.55) move = 0.42;
    else move = 0;
    if (distT < 3.5) move = 0;
  }

  if (tick < (memory.unstuckUntil || 0)) {
    const backClear = !circleBlocked(
      me.x - Math.cos(me.angle) * 28,
      me.y - Math.sin(me.angle) * 28,
      tankR - 2
    );
    if (tick < (memory.unstuckStart || 0) + 14 && backClear) {
      move = -0.9;
      turn = 0;
    } else {
      move = 0;
      turn = memory.unstuckSide || 1;
    }
    baseDiffAbs = 99;
  }

  const dodgeSign = computeDodge(move);
  if (dodgeSign) {
    memory.dodgeUntil = tick + 14;
    memory.dodgeMove = dodgeSign;
    memory.planTick = -999;
  }
  if ((memory.dodgeUntil || 0) > tick && memory.dodgeMove) {
    move = memory.dodgeMove;
    turn = 0;
    baseDiffAbs = 99;
  }

  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastDiff = baseDiffAbs;

  /* ---------- aiming & fire ---------- */

  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.03;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  let bestDirect = null;
  const noLosList = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e) continue;
    if (e.hp !== undefined && e.hp <= 0) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 180) { evx *= 180 / esp; evy *= 180 / esp; }

    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.22;

    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    let base = 48 - dist * 0.11 + Math.max(0, emax - ehp) * 0.6;
    if (ehp <= 30) base += 16;
    else if (ehp <= 55) base += 8;
    if ((e.shield || 0) > 0) base -= 8;
    if ((e.rapid || 0) > 0) base -= 4;
    if (dist < 90) base -= 15;
    else if (dist < 140) base -= 5;
    if (threat) base += 10;
    if (threat && (e.cooldown || 0) <= 0.06) base += 7;
    if (memory.targetId === e.id) base += 5;

    let t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let directOk = false;
    let ang = Math.atan2(dy, dx);
    let p = 0;
    if (t > 0.01 && t < 1.32) {
      const tx = e.x + evx * t;
      const ty = e.y + evy * t;
      if (bulletClear(me.x, me.y, tx, ty, 0)) {
        directOk = true;
        ang = Math.atan2(ty - me.y, tx - me.x);
        p = Math.max(0.15, 1 - t / 1.6);
      }
    }

    let sc = base;
    if (directOk) sc += p * 28;
    sc -= Math.abs(_normAng(ang - turretA)) * 4;
    const item = {
      e: e,
      score: sc,
      dist: dist,
      t: t,
      directOk: directOk,
      angle: ang,
      p: p
    };
    if (directOk) {
      if (!bestDirect || sc > bestDirect.score) bestDirect = item;
    } else {
      noLosList.push(item);
    }
  }

  if (bestDirect) {
    aimAngle = bestDirect.angle;
    const tol = Math.max(0.028, Math.min(0.085, Math.atan2(15, Math.max(80, bestDirect.dist))));
    if (ready && isAligned(aimAngle, tol)) fire = true;
    memory.targetId = bestDirect.e.id;
  } else {
    noLosList.sort(function (a, b) { return b.score - a.score; });
    let bank = null;
    let brick = null;
    const bankCount = Math.min(2, noLosList.length);
    for (let i = 0; i < bankCount; i++) {
      const b = findBankShot(noLosList[i].e);
      if (b && (!bank || b.t < bank.t)) bank = b;
    }
    const brickCount = Math.min(3, noLosList.length);
    for (let i = 0; i < brickCount; i++) {
      const br = findBrickAttack(noLosList[i].e);
      if (br && (!brick || br.dist < brick.dist)) brick = br;
    }

    let action = null;
    if (bank && (!brick || (bank.t < 0.92 && bank.total < 520))) action = bank;
    else if (brick) action = brick;
    else if (bank) action = bank;

    if (action) {
      aimAngle = action.angle;
      let tol;
      if (action.type === 'brick') {
        tol = Math.max(0.045, Math.min(0.115, Math.atan2(16, Math.max(50, action.dist))));
      } else {
        tol = Math.max(0.025, Math.min(0.065, Math.atan2(8, Math.max(60, action.d1))));
      }
      if (ready && isAligned(aimAngle, tol)) fire = true;
      memory.targetId = action.targetId;
    } else if (noLosList.length) {
      const f = noLosList[0].e;
      aimAngle = Math.atan2(f.y - me.y, f.x - me.x);
      memory.targetId = f.id;
    } else {
      memory.targetId = null;
      aimAngle = me.angle;
    }
  }

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
}
```