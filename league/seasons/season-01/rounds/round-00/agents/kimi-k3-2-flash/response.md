## 复盘与思考

第 0 轮还没有交手，不存在实测命中数或圈外掉血，这版是从零建立的基线，重点先解决“活着进入交战距离、炮塔转到位再开火、墙后目标尝试一发反弹”三件事。

本版设计：
- **圈优先于贪枪**：安全区从第 1 帧缩圈，移动目标统一投影到当前半径内侧；贴近圈边时叠加向心拉力，出圈边缘直接压过追击和拾取。
- **网格寻路 + 局部避墙**：A* 走四邻格，优先绕开钢墙和砖墙、少进泥地；近距离再做墙体排斥、子弹侧向规避和防卡死倒车。砖墙迷宫里若路径确实被砖墙挡住且没有更好的射击目标，会就地拆砖。
- **火控不抢炮塔**：对移动目标做匀速提前量，只有炮塔实际角度误差足够小且目标方向射线无遮挡才扣扳机。直射全被墙挡住时，按钢墙与边界的反射线反推炮塔角，并逐帧复算真实弹道命中窗口。
- **不白送中心资源**：维修包按已损血量估值，护盾、极速只在顺路或距离较近时拿；低血且被近身时优先找阻断视线的掩体点。

下场打完重点看：开局 10 秒内圈外掉血占比、卡住不动超过 1 秒的频次、直射开火次数与命中差、反弹弹道的实际命中率，以及单帧是否逼近 16ms 上限。若拆砖拖慢转场，就把砖墙寻路惩罚再调高；若空旷图交换比太差，再把开阔地图交战环从约 470px 拉远。

## 战术笔记

- 模式基线：FFA，生命 100，弹伤 14（无护盾击杀约需 8 发），弹速 360，冷却 0.82s，最多反弹 1 次；缩圈速度 6px/s，圈外 8 点/秒且无视护盾。
- 四张图顺序：十字要塞 → 砖墙迷宫 → 空旷狙击场 → 四象限据点。脚本按 terrain 固体占比自动把交战环在约 340px 与 470px 之间切换，不硬编码地图坐标。
- 得分看存活排名与击杀，首名并列算平局。残局优先保圈内存活，不为了 14 点伤害追到圈外；残血时维修包估值最高。
- 反弹候选只在直射全部受阻时搜索，缓存窗口很短并逐帧用当前敌人位置复验；复盘时单独统计 ricochet 发射数，避免把“朝墙乱开”当成战术成功。
- 待验证猜想：坦克半径 18、40px 格宽导致走廊余量很小，四邻格 A* 加局部排斥应当比斜向 A* 少撞角，但砖墙迷宫里可能偏保守，需要用卡死次数检验。

## 赛后发言

第一把先拿圈和掩体说话，墙后蹲着的也别急，我的炮弹会拐弯串门。

```javascript
function tkClamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function tkWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function tkHypot(x, y) {
  return Math.sqrt(x * x + y * y);
}

function tkCircleFree(arena, x, y, rad, brickBlocks) {
  if (x < rad || y < rad || x > arena.width - rad || y > arena.height - rad) return false;
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const c0 = Math.max(0, Math.floor((x - rad) / ts));
  const c1 = Math.min(cols - 1, Math.floor((x + rad) / ts));
  const r0 = Math.max(0, Math.floor((y - rad) / ts));
  const r1 = Math.min(rows - 1, Math.floor((y + rad) / ts));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = grid[r][c];
      if (t !== 1 && !(brickBlocks && t === 2)) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(x, left, left + ts);
      const qy = tkClamp(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < rad * rad) return false;
    }
  }
  return true;
}

function tkLineFree(arena, x0, y0, x1, y1, brickBlocks) {
  const d = tkHypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 12));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!tkCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 17.2, brickBlocks)) return false;
  }
  return true;
}

function tkClearRay(state, x, y, angle, maxDist) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let d = 4; d <= maxDist + 4; d += 4) {
    const dd = Math.min(d, maxDist);
    const px = x + dx * dd, py = y + dy * dd;
    if (px < 3 || py < 3 || px > arena.width - 3 || py > arena.height - 3) return dd >= maxDist - 4;
    const t = grid[Math.floor(py / ts)][Math.floor(px / ts)];
    if (t === 1 || t === 2) return false;
    if (d >= maxDist) break;
  }
  return true;
}

function tkTrace(state, x, y, angle, maxDist, foes, speed, maxBounces) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let px = x, py = y;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let bounces = 0, traveled = 0;
  let bestD = 99999, bestId = null, bestT = 0;
  const step = 4;
  while (traveled < maxDist) {
    const prevX = px, prevY = py;
    px += dx * step;
    py += dy * step;
    traveled += step;
    let bounced = false;
    if (px < 3) { px = 3; dx = Math.abs(dx); bounced = true; }
    else if (px > arena.width - 3) { px = arena.width - 3; dx = -Math.abs(dx); bounced = true; }
    if (py < 3) { py = 3; dy = Math.abs(dy); bounced = true; }
    else if (py > arena.height - 3) { py = arena.height - 3; dy = -Math.abs(dy); bounced = true; }

    if (!bounced) {
      const c = Math.floor(px / ts), r = Math.floor(py / ts);
      if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) break;
      const t = grid[r][c];
      if (t === 2) break;
      if (t === 1) {
        const left = c * ts, right = left + ts, top = r * ts, bottom = top + ts;
        const dl = Math.abs(px - left), dr = Math.abs(px - right);
        const dt = Math.abs(py - top), db = Math.abs(py - bottom);
        const m = Math.min(dl, dr, dt, db);
        if (m === dl || m === dr) dx = -dx; else dy = -dy;
        px = prevX; py = prevY;
        bounced = true;
      }
    }
    if (bounced) {
      bounces++;
      if (bounces > maxBounces) break;
    }
    if (traveled < 26) continue;
    const tp = Math.min(traveled / speed, 1.8);
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const ex = f.x + f.vx * tp, ey = f.y + f.vy * tp;
      const ddx = px - ex, ddy = py - ey;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < bestD * bestD) {
        bestD = Math.sqrt(d2);
        bestId = f.id;
        bestT = traveled / speed;
      }
    }
  }
  return { bestD: bestD, enemyId: bestId, bounces: bounces, traveled: traveled, time: bestT };
}

function tkIntercept(sx, sy, tx, ty, vx, vy, speed) {
  const dx = tx - sx, dy = ty - sy;
  const a = vx * vx + vy * vy - speed * speed;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  let t = -1;
  if (Math.abs(a) < 1e-6) {
    if (b < -1e-6) t = -c / b;
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const t1 = (-b - sq) / (2 * a);
      const t2 = (-b + sq) / (2 * a);
      if (t1 > 0 && t2 > 0) t = Math.min(t1, t2);
      else t = Math.max(t1, t2);
    }
  }
  if (!(t > 0) || !isFinite(t)) t = Math.sqrt(c) / speed;
  return Math.min(t, 3.5);
}

function tkNearestCell(arena, x, y, allowBrick) {
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const bc = tkClamp(Math.floor(x / ts), 0, cols - 1);
  const br = tkClamp(Math.floor(y / ts), 0, rows - 1);
  let best = null, bestScore = Infinity;
  for (let rad = 0; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const t = grid[r][c];
        if (t === 1 || (!allowBrick && t === 2)) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        const score = (cx - x) * (cx - x) + (cy - y) * (cy - y) + (t === 2 ? 50000 : 0);
        if (score < bestScore) { bestScore = score; best = { c: c, r: r }; }
      }
    }
    if (best && rad >= 1) break;
  }
  return best || { c: bc, r: br };
}

function tkFindPath(state, sx, sy, gx, gy, allowBrick) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = tkNearestCell(arena, sx, sy, true);
  const gt = tkNearestCell(arena, gx, gy, allowBrick);
  const start = st.r * cols + st.c, goal = gt.r * cols + gt.c;
  if (start === goal) return [{ x: gx, y: gy, c: gt.c, r: gt.r }];

  const g = new Float64Array(N);
  const closed = new Uint8Array(N);
  const parent = new Int32Array(N);
  for (let i = 0; i < N; i++) { g[i] = Infinity; parent[i] = -1; }
  g[start] = 0;
  const heap = [], prio = [];
  const push = (n, p) => {
    heap.push(n); prio.push(p);
    let i = heap.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (prio[par] <= prio[i]) break;
      const tn = heap[par]; heap[par] = heap[i]; heap[i] = tn;
      const tp = prio[par]; prio[par] = prio[i]; prio[i] = tp;
      i = par;
    }
  };
  const pop = () => {
    const top = heap[0], lastN = heap.pop(), lastP = prio.pop();
    if (heap.length > 0) {
      heap[0] = lastN; prio[0] = lastP;
      let i = 0;
      while (true) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && prio[l] < prio[m]) m = l;
        if (r < heap.length && prio[r] < prio[m]) m = r;
        if (m === i) break;
        const tn = heap[m]; heap[m] = heap[i]; heap[i] = tn;
        const tp = prio[m]; prio[m] = prio[i]; prio[i] = tp;
        i = m;
      }
    }
    return top;
  };
  const h = (c, r) => Math.abs(c - gt.c) + Math.abs(r - gt.r);
  push(start, h(st.c, st.r));
  const zone = state.zone;
  let found = false;
  const dcArr = [1, -1, 0, 0], drArr = [0, 0, 1, -1];
  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cc = cur % cols, cr = (cur / cols) | 0;
    for (let k = 0; k < 4; k++) {
      const nc = cc + dcArr[k], nr = cr + drArr[k];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const t = grid[nr][nc];
      if (t === 1 || (!allowBrick && t === 2)) continue;
      let stepCost = t === 2 ? 8 : (t === 3 ? 2.3 : (t === 4 ? 0.85 : 1));
      if (zone && zone.radius) {
        const wx = nc * ts + ts * 0.5 - zone.x, wy = nr * ts + ts * 0.5 - zone.y;
        if (wx * wx + wy * wy > (zone.radius - 14) * (zone.radius - 14)) stepCost += 35;
      }
      const ng = g[cur] + stepCost;
      if (ng < g[ni]) {
        g[ni] = ng; parent[ni] = cur;
        push(ni, ng + h(nc, nr));
      }
    }
  }
  if (!found) return null;
  const cells = [];
  let cur = goal;
  while (cur !== -1) {
    cells.push(cur);
    if (cur === start) break;
    cur = parent[cur];
  }
  cells.reverse();
  const pts = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i] % cols, r = (cells[i] / cols) | 0;
    pts.push({ x: c * ts + ts * 0.5, y: r * ts + ts * 0.5, c: c, r: r });
  }
  if (pts.length === 0 || tkCircleFree(arena, gx, gy, 17.2, true)) {
    if (pts.length === 0) pts.push({ x: gx, y: gy, c: gt.c, r: gt.r });
    else {
      const last = pts[pts.length - 1];
      if (tkHypot(last.x - gx, last.y - gy) > 10 && tkLineFree(arena, last.x, last.y, gx, gy, true)) {
        pts.push({ x: gx, y: gy, c: gt.c, r: gt.r });
      }
    }
  }
  return pts;
}

function tkNearestFreePoint(arena, x, y) {
  if (tkCircleFree(arena, x, y, 17.2, true)) return { x: x, y: y };
  for (let rad = 20; rad <= 120; rad += 20) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI * 2 / 16;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (tkCircleFree(arena, px, py, 17.2, true)) return { x: px, y: py };
    }
  }
  return { x: tkClamp(x, 25, arena.width - 25), y: tkClamp(y, 25, arena.arenaHeight || arena.height - 25) };
}

function tkProjectZone(state, x, y, margin) {
  const z = state.zone;
  if (!z || !z.radius) return { x: x, y: y };
  const m = Math.min(margin, z.radius * 0.4);
  const lim = Math.max(12, z.radius - m);
  const dx = x - z.x, dy = y - z.y, d = tkHypot(dx, dy);
  if (d > lim) {
    const k = lim / (d || 1);
    return { x: z.x + dx * k, y: z.y + dy * k };
  }
  return { x: x, y: y };
}

function tkBlockingBrick(state, x, y, angle) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let d = 24; d <= 84; d += 6) {
    const px = x + dx * d, py = y + dy * d;
    const c = Math.floor(px / ts), r = Math.floor(py / ts);
    if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) return null;
    const t = grid[r][c];
    if (t === 1) return null;
    if (t === 2) {
      return { x: c * ts + ts * 0.5, y: r * ts + ts * 0.5 };
    }
  }
  return null;
}

function think(state, memory) {
  const rules = state.rules || {};
  const constants = state.constants || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0;
  const dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const ts = arena.tileSize || 40;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.path = null;
    memory.pathIdx = 0;
    memory.pathTick = -999;
    memory.goalX = null;
    memory.goalY = null;
    memory.rico = null;
    memory.lastRicoSearch = -99;
    memory.prevKills = self.kills || 0;
    memory.orbitDir = 1;
    memory.orbitFlipTick = 0;
    memory.stuckCount = 0;
    memory.unstickUntil = -1;
    memory.coverUntil = -1;
    memory.enemyTrack = {};
    memory.vLines = [];
    memory.hLines = [];
    const vSet = {}, hSet = {};
    vSet[0] = true; vSet[arena.width] = true;
    hSet[0] = true; hSet[arena.height] = true;
    let solidCount = 0;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1) solidCount++;
        if (t === 1) {
          vSet[c * ts] = true; vSet[(c + 1) * ts] = true;
          hSet[r * ts] = true; hSet[(r + 1) * ts] = true;
        }
      }
    }
    for (const k in vSet) memory.vLines.push(Number(k));
    for (const k in hSet) memory.hLines.push(Number(k));
    memory.vLines.sort((a, b) => a - b);
    memory.hLines.sort((a, b) => a - b);
    memory.openMap = solidCount / (arena.cols * arena.rows) < 0.12;
  }

  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let vx = typeof e.vx === 'number' ? e.vx : 0;
    let vy = typeof e.vy === 'number' ? e.vy : 0;
    const tr = memory.enemyTrack[e.id];
    if (tr && !(Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01)) {
      vx = vx * 0.8 + tr.vx * 0.2;
      vy = vy * 0.8 + tr.vy * 0.2;
    }
    if (tr && Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01 && tick > tr.tick) {
      vx = (e.x - tr.x) / ((tick - tr.tick) * dt);
      vy = (e.y - tr.y) / ((tick - tr.tick) * dt);
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, vx: vx, vy: vy, tick: tick };
    foes.push({ id: e.id, x: e.x, y: e.y, vx: vx, vy: vy, hp: e.hp || 100, shield: e.shield || 0, raw: e });
  }

  const z = state.zone || { x: 560, y: 360, radius: 665.7 };
  const zDist = tkHypot(self.x - z.x, self.y - z.y);
  const zoneCritical = zDist > z.radius - 20;

  // Target scoring and intercept solutions.
  const targetList = [];
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    const d = tkHypot(f.x - self.x, f.y - self.y);
    const aimDiff = Math.abs(tkWrap(Math.atan2(self.y - f.y, self.x - f.x) - (f.raw.turretAngle || 0)));
    let score = (f.shield > 0 ? -40 : 0) + (100 - Math.min(100, f.hp)) * 2.2 + Math.max(0, 620 - d) * 0.85;
    if (aimDiff < 0.16 && d < 520) score += 110;
    if (memory.targetId === f.id) score += 70;
    const tLead = tkIntercept(self.x, self.y, f.x, f.y, f.vx, f.vy, bSpeed) * 0.92;
    const lx = tkClamp(f.x + f.vx * tLead, 18, arena.width - 18);
    const ly = tkClamp(f.y + f.vy * tLead, 18, arena.height - 18);
    const aim = Math.atan2(ly - self.y, lx - self.x);
    const ld = tkHypot(lx - self.x, ly - self.y);
    const clear = tkClearRay(state, self.x, self.y, aim, ld);
    targetList.push({ f: f, d: d, lx: lx, ly: ly, ld: ld, aim: aim, clear: clear, score: score });
  }
  targetList.sort((a, b) => b.score - a.score);

  let primary = targetList.length ? targetList[0] : null;
  let aimAngle = primary ? primary.aim : (self.turretAngle || self.angle || 0);
  let shotKind = 'none';
  let shotDist = primary ? primary.ld : 400;
  for (let i = 0; i < targetList.length; i++) {
    if (targetList[i].clear) {
      const chosen = targetList[i];
      aimAngle = chosen.aim;
      shotDist = chosen.ld;
      shotKind = 'direct';
      if (primary) memory.targetId = primary.f.id;
      break;
    }
  }

  // Ricochet search and per-frame validation.
  if (shotKind !== 'direct' && targetList.length > 0) {
    let validRico = false;
    if (memory.rico && tick < memory.rico.until) {
      const tr = tkTrace(state, self.x, self.y, memory.rico.angle, 1400, foes, bSpeed, maxBounces);
      if (tr.bounces >= 1 && tr.bestD < 13.5) {
        aimAngle = memory.rico.angle;
        shotKind = 'rico';
        shotDist = tr.bestD;
        validRico = true;
      } else {
        memory.rico = null;
      }
    }
    if (!validRico && tick - memory.lastRicoSearch >= 10 && (self.cooldown || 0) < 0.45) {
      memory.lastRicoSearch = tick;
      let best = null;
      const limTargets = Math.min(2, targetList.length);
      for (let ti = 0; ti < limTargets; ti++) {
        const tg = targetList[ti];
        const minX = Math.min(self.x, tg.lx) - 70, maxX = Math.max(self.x, tg.lx) + 70;
        const minY = Math.min(self.y, tg.ly) - 70, maxY = Math.max(self.y, tg.ly) + 70;
        for (let axis = 0; axis < 2; axis++) {
          const lines = axis === 0 ? memory.vLines : memory.hLines;
          const lo = axis === 0 ? minX : minY, hi = axis === 0 ? maxX : maxY;
          for (let li = 0; li < lines.length; li++) {
            const L = lines[li];
            if (L < lo || L > hi) continue;
            const rx = axis === 0 ? (2 * L - tg.lx) : tg.lx;
            const ry = axis === 1 ? (2 * L - tg.ly) : tg.ly;
            const a = Math.atan2(ry - self.y, rx - self.x);
            const tr = tkTrace(state, self.x, self.y, a, 1400, foes, bSpeed, maxBounces);
            if (tr.bounces >= 1 && tr.bestD < 13) {
              const q = tr.bestD * 12 + tr.traveled * 0.018 - tg.score * 0.05;
              if (!best || q < best.q) best = { angle: a, q: q };
              if (tr.bestD < 7 && tr.traveled < 900) break;
            }
          }
        }
      }
      if (best) {
        memory.rico = { angle: best.angle, until: tick + 12 };
        aimAngle = best.angle;
        shotKind = 'rico';
      }
    }
  }

  // Strategic goal: pickups, cover, or orbit/kite.
  if (tick % 14 === 0 || memory.goalX === null) {
    let bestGoal = null;
    const pickups = state.pickups || [];
    let bestPickupVal = 250, bestPickupD = Infinity;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = tkHypot(p.x - self.x, p.y - self.y);
      let val = 0;
      if (p.type === 'heal') val = self.hp < 96 ? (240 + (100 - self.hp) * 7.2) : 40;
      else if (p.type === 'shield') val = (self.shield || 0) <= 0 ? 320 : 30;
      else if (p.type === 'rapid') val = 275;
      val -= pd * 0.85;
      for (let j = 0; j < foes.length; j++) {
        if (tkHypot(foes[j].x - p.x, foes[j].y - p.y) < 95) val -= 70;
      }
      if (val > bestPickupVal) {
        bestPickupVal = val; bestPickupD = pd;
        bestGoal = { x: p.x, y: p.y, type: 'pickup' };
      }
    }
    if (bestGoal && bestPickupD < 120 && bestPickupVal > 120) {
      // Keep short pickup detours.
    } else if (bestGoal && bestPickupVal < 250) {
      bestGoal = null;
    }

    // Low-HP cover point selection.
    let nearestFoeD = Infinity, nearestFoe = null;
    for (let i = 0; i < foes.length; i++) {
      const d = tkHypot(foes[i].x - self.x, foes[i].y - self.y);
      if (d < nearestFoeD) { nearestFoeD = d; nearestFoe = foes[i]; }
    }
    if (memory.coverUntil > tick && memory.coverGoal) {
      const cg = memory.coverGoal;
      if (tkHypot(cg.x - z.x, cg.y - z.y) < z.radius - 15) bestGoal = cg;
    }
    if (!bestGoal && self.hp <= 48 && nearestFoe && nearestFoeD < 420 && tick % 28 === 0) {
      let bestCover = null, bestCoverScore = Infinity;
      for (let ri = 0; ri < 3; ri++) {
        const rad = [90, 155, 225][ri];
        for (let ai = 0; ai < 12; ai++) {
          const a = ai * Math.PI * 2 / 12;
          let px = self.x + Math.cos(a) * rad, py = self.y + Math.sin(a) * rad;
          const pj = tkProjectZone(state, px, py, 24);
          px = pj.x; py = pj.y;
          if (!tkCircleFree(arena, px, py, 17.2, true)) continue;
          let exposed = 0, closePenalty = 0;
          for (let k = 0; k < Math.min(3, targetList.length); k++) {
            const fe = targetList[k].f;
            const fd = tkHypot(fe.x - px, fe.y - py);
            if (tkClearRay(state, px, py, Math.atan2(fe.y - py, fe.x - px), fd)) exposed++;
            if (fd < 150) closePenalty += (150 - fd) * 2;
          }
          const sc = exposed * 650 + closePenalty + tkHypot(px - self.x, py - self.y) * 1.1;
          if (sc < bestCoverScore) { bestCoverScore = sc; bestCover = { x: px, y: py, type: 'cover' }; }
        }
      }
      if (bestCover) {
        bestGoal = bestCover;
        memory.coverGoal = bestCover;
        memory.coverUntil = tick + 32;
      }
    }

    if (!bestGoal && primary) {
      const e = primary.f;
      const desiredRange = memory.openMap ? 470 : 345;
      let baseA = Math.atan2(self.y - e.y, self.x - e.x);
      if (tick - memory.orbitFlipTick > 180 && (tick + Math.floor(self.x)) % 90 < 14) {
        memory.orbitDir *= -1;
        memory.orbitFlipTick = tick;
      }
      let cand = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const off = attempt === 0 ? memory.orbitDir * 0.62 : (attempt === 1 ? -memory.orbitDir * 0.62 : (attempt === 2 ? Math.PI : memory.orbitDir * 1.1));
        const rad = primary.d < desiredRange * 0.62 ? desiredRange * 1.05 : desiredRange;
        let gx = e.x + Math.cos(baseA + off) * rad;
        let gy = e.y + Math.sin(baseA + off) * rad;
        for (let j = 0; j < foes.length; j++) {
          if (foes[j].id === e.id) continue;
          const dx = gx - foes[j].x, dy = gy - foes[j].y, dd = tkHypot(dx, dy);
          if (dd < 170 && dd > 0.1) { gx += dx / dd * 45; gy += dy / dd * 45; }
        }
        const pj = tkProjectZone(state, gx, gy, 34);
        const fp = tkNearestFreePoint(arena, pj.x, pj.y);
        const fpj = tkProjectZone(state, fp.x, fp.y, 24);
        if (tkCircleFree(arena, fpj.x, fpj.y, 17.2, true)) { cand = fpj; break; }
        cand = fpj;
      }
      bestGoal = { x: cand.x, y: cand.y, type: 'combat' };
    }
    if (!bestGoal) bestGoal = { x: z.x, y: z.y, type: 'center' };
    const pj = tkProjectZone(state, bestGoal.x, bestGoal.y, 30);
    memory.goalX = pj.x; memory.goalY = pj.y;
  }

  // A* path maintenance.
  const goalMoved = memory.lastPathGX === undefined ? true : tkHypot(memory.goalX - memory.lastPathGX, memory.goalY - memory.lastPathGY) > 68;
  if (!memory.path || tick - memory.pathTick > 24 || goalMoved) {
    let p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, false);
    if (!p || p.length === 0) p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, true);
    memory.path = p || [{ x: memory.goalX, y: memory.goalY }];
    memory.pathIdx = 0;
    memory.pathTick = tick;
    memory.lastPathGX = memory.goalX;
    memory.lastPathGY = memory.goalY;
  }
  const path = memory.path;
  while (memory.pathIdx < path.length - 1 && tkHypot(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 25) {
    memory.pathIdx++;
  }
  if (memory.pathIdx + 1 < path.length && tkLineFree(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y, true)) {
    memory.pathIdx++;
  }
  const wp = path[Math.min(memory.pathIdx, path.length - 1)] || { x: memory.goalX, y: memory.goalY };

  // Steering vector: path + wall repulsion + bullet dodge + zone pull + separation.
  let tvx = wp.x - self.x, tvy = wp.y - self.y;
  const tvl = tkHypot(tvx, tvy) || 1;
  tvx /= tvl; tvy /= tvl;
  if (tkLineFree(arena, self.x, self.y, memory.goalX, memory.goalY, true) && tkHypot(memory.goalX - self.x, memory.goalY - self.y) < 160) {
    tvx = memory.goalX - self.x; tvy = memory.goalY - self.y;
    const l2 = tkHypot(tvx, tvy) || 1; tvx /= l2; tvy /= l2;
  }

  let wx = 0, wy = 0;
  const sc0 = Math.max(0, Math.floor(self.x / ts) - 2), sc1 = Math.min(arena.cols - 1, Math.floor(self.x / ts) + 2);
  const sr0 = Math.max(0, Math.floor(self.y / ts) - 2), sr1 = Math.min(arena.rows - 1, Math.floor(self.y / ts) + 2);
  for (let r = sr0; r <= sr1; r++) {
    for (let c = sc0; c <= sc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(self.x, left, left + ts), qy = tkClamp(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy;
      let d = tkHypot(dx, dy);
      if (d < 38) {
        if (d < 0.01) { dx = self.x - (left + ts * 0.5); dy = self.y - (top + ts * 0.5); d = tkHypot(dx, dy) || 1; }
        const s = Math.pow((38 - d) / 38, 1.4) * (t === 1 ? 3.1 : 2.1);
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  if (self.x < 52) wx += (52 - self.x) / 18;
  if (self.x > arena.width - 52) wx -= (self.x - (arena.width - 52)) / 18;
  if (self.y < 52) wy += (52 - self.y) / 18;
  if (self.y > arena.height - 52) wy -= (self.y - (arena.height - 52)) / 18;

  let dodgeX = 0, dodgeY = 0;
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp2 = bvx * bvx + bvy * bvy;
    if (sp2 < 100) continue;
    const rx = b.x - self.x, ry = b.y - self.y;
    let t = -(rx * bvx + ry * bvy) / sp2;
    t = tkClamp(t, 0, 0.5);
    const cx = self.x - (b.x + bvx * t), cy = self.y - (b.y + bvy * t);
    const d = tkHypot(cx, cy);
    if (d < 40) {
      const bs = Math.sqrt(sp2);
      let px = -bvy / bs, py = bvx / bs;
      if (px * cx + py * cy < 0) { px = -px; py = -py; }
      const w = (40 - d) / 40 * (1 - t * 1.3);
      dodgeX += px * w * 3.4;
      dodgeY += py * w * 3.4;
    }
  }

  let sepX = 0, sepY = 0;
  for (let i = 0; i < foes.length; i++) {
    const dx = self.x - foes[i].x, dy = self.y - foes[i].y, d = tkHypot(dx, dy);
    if (d < 95 && d > 0.1) {
      const w = (95 - d) / 95 * 1.1;
      sepX += dx / d * w; sepY += dy / d * w;
    }
  }

  let zoneX = 0, zoneY = 0;
  const inwardW = zDist > z.radius - 42 ? tkClamp((zDist - (z.radius - 42)) / 24, 0, 3) : 0;
  if (inwardW > 0 && zDist > 1) {
    zoneX = -(self.x - z.x) / zDist * inwardW * 2.8;
    zoneY = -(self.y - z.y) / zDist * inwardW * 2.8;
  }

  let dvx = tvx * 1.45 + wx + dodgeX + sepX + zoneX;
  let dvy = tvy * 1.45 + wy + dodgeY + sepY + zoneY;
  if (zoneCritical) {
    const zl = zDist || 1;
    dvx = -(self.x - z.x) / zl * 3 + wx * 0.6 + dodgeX * 0.5;
    dvy = -(self.y - z.y) / zl * 3 + wy * 0.6 + dodgeY * 0.5;
  }
  if (tkHypot(dvx, dvy) < 1e-4) { dvx = Math.cos(self.angle || 0); dvy = Math.sin(self.angle || 0); }

  // Pick a collision-free heading close to desired heading.
  let desiredAngle = Math.atan2(dvy, dvx);
  let steerAngle = desiredAngle;
  const freeAt = (a) => tkCircleFree(arena, self.x + Math.cos(a) * 25, self.y + Math.sin(a) * 25, 17.2, true) &&
                        tkCircleFree(arena, self.x + Math.cos(a) * 15, self.y + Math.sin(a) * 15, 17.2, true);
  if (!freeAt(steerAngle)) {
    let foundA = false;
    for (let k = 1; k <= 10 && !foundA; k++) {
      const mag = k * 0.32;
      for (let s = 0; s < 2; s++) {
        const a = desiredAngle + (s === 0 ? mag : -mag);
        if (freeAt(a)) { steerAngle = a; foundA = true; break; }
      }
    }
    if (!foundA) steerAngle = desiredAngle + Math.PI;
  }

  // Stuck detection and recovery.
  if (tick % 12 === 0) {
    if (memory.lastCheckX !== undefined && tkHypot(self.x - memory.lastCheckX, self.y - memory.lastCheckY) < 9 && Math.abs(memory.lastMove || 0) > 0.4) {
      memory.stuckCount++;
    } else {
      memory.stuckCount = 0;
    }
    memory.lastCheckX = self.x; memory.lastCheckY = self.y;
    if (memory.stuckCount >= 2) {
      memory.stuckCount = 0;
      memory.unstickUntil = tick + 32;
      memory.unstickTurn = (tick % 24 === 0) ? 1 : -1;
    }
  }

  // Brick clearing if blocking and no good shot on tanks.
  let brickTarget = null;
  if (shotKind === 'none' || zoneCritical) {
    brickTarget = tkBlockingBrick(state, self.x, self.y, steerAngle);
    if (!brickTarget && memory.unstickUntil > tick) brickTarget = tkBlockingBrick(state, self.x, self.y, self.angle || 0);
  }

  const turret = self.turretAngle || 0;
  const cd = self.cooldown || 0;
  let fire = false;
  if (brickTarget && shotKind !== 'direct' && shotKind !== 'rico') {
    aimAngle = Math.atan2(brickTarget.y - self.y, brickTarget.x - self.x);
    if (cd <= 0.04 && Math.abs(tkWrap(aimAngle - turret)) < 0.11) fire = true;
  } else if (shotKind === 'direct') {
    const thresh = tkClamp(10 / Math.max(110, shotDist), 0.018, 0.042);
    if (cd <= 0.04 && Math.abs(tkWrap(aimAngle - turret)) < thresh) fire = true;
  } else if (shotKind === 'rico') {
    const tr = tkTrace(state, self.x, self.y, turret, 1400, foes, bSpeed, maxBounces);
    if (cd <= 0.04 && Math.abs(tkWrap(aimAngle - turret)) < 0.018 && tr.bounces >= 1 && tr.bestD < 13) fire = true;
  }

  // Chassis kinematics: forward or reverse whichever aligns faster.
  const diffF = tkWrap(steerAngle - (self.angle || 0));
  const reverse = Math.abs(diffF) > 1.85;
  const desiredChassis = reverse ? steerAngle + Math.PI : steerAngle;
  const diffC = tkWrap(desiredChassis - (self.angle || 0));
  let turn = tkClamp(diffC * 2.7, -1, 1);
  let move = (reverse ? -1 : 1) * tkClamp(1 - Math.abs(diffC) * 0.32, 0.25, 1);
  if (brickTarget && shotKind === 'none') move *= 0.25;

  if (tick < memory.unstickUntil && !zoneCritical) {
    if (memory.unstickUntil - tick > 15) { move = -0.9; turn = memory.unstickTurn || 1; }
    else { move = 0.7; turn = (memory.unstickTurn || 1) * 0.65; }
  }

  memory.lastMove = move;
  const out = {
    move: tkClamp(move, -1, 1),
    turn: tkClamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: fire
  };

  let say = '';
  if (tick === 2) say = '先抢圈保命，炮弹会借墙';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这一发算得还行', '借墙问候，收下了', '别站直线，下一发还来'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
```