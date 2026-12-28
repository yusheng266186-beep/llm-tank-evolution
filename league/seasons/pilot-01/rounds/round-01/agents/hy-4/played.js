/* HY-4 独立控制器：拦截解算 + 弹道追踪(含折射) + 势场规避 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

/* 首帧/版本变化时按当帧实际值重算射程、提前量、避险与占点时机 */
function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5), leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + br + 11, pad: tr + 2,
    dodgeWin: (tr + br + 11) / (r.tankSpeed || 105),
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hyp(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
/* 单帧推进一发炮弹：钢墙/边界反弹，砖墙吸收 */
function stepBullet(G, cfg, p, dt) {
  const v = hyp(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
/* 威胁弹道：按帧索引采样，含冷却完毕敌人的虚拟弹 */
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const p = { x: b.x, y: b.y, vx: b.vx || 0, vy: b.vy || 0,
                nb: b.bounces || 0,
                maxB: b.maxBounces != null ? b.maxBounces : cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 1, dmg: b.damage || cfg.dmg });
  }
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.cooldown == null || e.cooldown > 0.12) continue;
    const d = hyp(e.x - self.x, e.y - self.y);
    if (d > 760 || !los(G, e.x, e.y, self.x, self.y, 10)) continue;
    const t = d / cfg.bs;
    const ang = Math.atan2(self.y + (self.vy || 0) * t - e.y,
                           self.x + (self.vx || 0) * t - e.x);
    const off = (e.radius || cfg.tr) + 3;
    const p = { x: e.x + Math.cos(ang) * off, y: e.y + Math.sin(ang) * off,
                vx: Math.cos(ang) * cfg.bs, vy: Math.sin(ang) * cfg.bs,
                nb: 0, maxB: cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 0.5, dmg: cfg.dmg });
  }
  return paths;
}
/* 匀速目标拦截解算 */
function solveIntercept(self, e, cfg, guess) {
  const bs = cfg.bs, off = cfg.tr + 3, vx = e.vx || 0, vy = e.vy || 0;
  let ang = guess, res = null;
  for (let it = 0; it < 2; it++) {
    const mx = self.x + Math.cos(ang) * off, my = self.y + Math.sin(ang) * off;
    let t = hyp(e.x - mx, e.y - my) / bs, px = e.x, py = e.y;
    for (let i = 0; i < 3; i++) {
      px = e.x + vx * t; py = e.y + vy * t;
      const rx = px - mx, ry = py - my;
      const A = vx * vx + vy * vy - bs * bs, B = 2 * (rx * vx + ry * vy), C = rx * rx + ry * ry;
      let tt = t;
      if (Math.abs(A) > 1e-6) {
        const D = B * B - 4 * A * C;
        if (D >= 0) {
          const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A);
          let bq = Infinity;
          if (t1 > 0) bq = t1;
          if (t2 > 0 && t2 < bq) bq = t2;
          if (bq < Infinity) tt = bq;
        }
      } else if (Math.abs(B) > 1e-6) tt = -C / B;
      t = clamp(tt, 0.001, cfg.leadCap);
    }
    px = e.x + vx * t; py = e.y + vy * t;
    ang = Math.atan2(py - my, px - mx);
    res = { t: t, px: px, py: py, angle: ang, mx: mx, my: my,
            dist: hyp(px - mx, py - my) };
  }
  return res;
}
/* 追踪一条射击弹道，允许折射；目标按飞行时间前推 */
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 500);
      const h = traceShot(G, cfg, self, ang, t, d);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
    }
  }
  return best;
}
function verifyAim(G, cfg, self, angle, targets) {
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 520);
    if (traceShot(G, cfg, self, angle, t, d)) return true;
  }
  return false;
}

function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  if (memory.lx != null) {
    const mv = hyp(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  /* 主目标：只承认已验证的直射弹道 */
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = hyp(t.px - t.mx, t.py - t.my);
    const hit = traceShot(G, cfg, self, t.angle, t, Math.min(cfg.range, d + 90));
    const sc = (hit ? 30 : 0)
      + 8 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1))
      + 6 * (1 - clamp(d / 800, 0, 1))
      + 3 * (1 - clamp(Math.abs(norm(t.angle - tur)) / Math.PI, 0, 1))
      + 3 * (1 - clamp(t.t / cfg.leadCap, 0, 1));
    if (sc > bestScore) { bestScore = sc; best = { t: t, hit: hit }; }
  }

  /* 无直射时搜索一次折射，限流并缓存 */
  let bounce = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!best || !best.hit) && ready && tick - (memory.bounceTick || -99) >= 6) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 2);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 8) {
      const ang = memory.bounce.angle;
      if (verifyAim(G, cfg, self, ang, targets)) bounce = { angle: ang };
    }
  }

  let aimAngle = best ? best.t.angle : tur;
  if ((!best || !best.hit) && bounce) aimAngle = bounce.angle;
  const shotOK = !!((best && best.hit) || bounce);

  /* 炮塔本帧实际可达角复核后才开火，避免转向残差打空 */
  let fire = false;
  if (shotOK && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    fire = verifyAim(G, cfg, self, actual, targets);
  }

  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  let bp = null, bpScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    let w = 0;
    if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
    else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
    else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
    else w = 0.6;
    const d = hyp(p.x - self.x, p.y - self.y);
    if (d > 520) w *= 0.3;
    if (zone && zone.active && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - 20) w *= 0.25;
    const s = w / (1 + d / 260);
    if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
  }

  /* 20 方向势场打分 */
  const N = 20, S = 6, GAP = 6;
  let bestDir = null, bestVal = -Infinity;
  const jitter = ((tick * 37) % 13) * 0.004;
  for (let i = 0; i < N; i++) {
    const ang = i * TAU / N + jitter;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
    for (let j = 1; j <= S; j++) {
      for (let q = 0; q < GAP; q++) {
        const sp = speedAt(G, cfg, x, y);
        x += dx * sp * dt; y += dy * sp * dt;
      }
      if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
      const k = Math.min(K, j * GAP);
      for (let m = 0; m < paths.length; m++) {
        const p = paths[m], pt = p.pts[k];
        if (!pt) continue;
        const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
        if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
        else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
      }
      if (zone && zone.active) {
        const dz = hyp(x - zone.x, y - zone.y), rad = Math.max(cfg.zoneMin, zone.radius || 200);
        let pen = dz > rad - cfg.tr ? 70 + Math.min(60, (dz - rad) * 0.8) : 10 * Math.pow(dz / rad, 3);
        pen *= cfg.zoneDmg / 8;
        if (pen > zonePen) zonePen = pen;
      }
    }
    if (!valid) continue;
    score -= zonePen;
    let dmin = Infinity, cross = 0;
    for (let m = 0; m < enemies.length; m++) {
      const e = enemies[m], d = hyp(x - e.x, y - e.y);
      if (d < dmin) dmin = d;
      if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
    }
    if (dmin < Infinity) {
      score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
      if (dmin < 120) score -= 22 * (120 - dmin) / 120;
      score -= 2.5 * Math.max(0, cross - 1);
    }
    if (best && best.t) score += los(G, x, y, best.t.px, best.t.py, 14) ? 4 : -1.5;
    if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
    if (cfg.mode === 'koth' && state.hill && state.hill.active) {
      const dh = hyp(x - state.hill.x, y - state.hill.y);
      score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
    }
    let cover = 0;
    if (tile(G, x + 50, y) === G.ST) cover++;
    if (tile(G, x - 50, y) === G.ST) cover++;
    if (tile(G, x, y + 50) === G.ST) cover++;
    if (tile(G, x, y - 50) === G.ST) cover++;
    score += 1.2 * cover;
    score += 3 * Math.cos(ang - ca) + 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
    score += 3 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
    if (memory.stuck > 20) score -= 4 * Math.cos(ang - ca);
    if (score > bestVal) { bestVal = score; bestDir = ang; }
  }

  /* 脱困：全方向被挡时缩短视界找缝 */
  if (bestDir == null) {
    let bv = -Infinity;
    const dd = [22, 44, 66];
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N + jitter;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let sc = 0;
      for (let j = 0; j < dd.length; j++) {
        if (freeAt(G, self.x + dx * dd[j], self.y + dy * dd[j], cfg.pad)) sc += dd[j] / 22;
        else break;
      }
      sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      if (sc > bv) { bv = sc; bestDir = ang; }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  const diff = norm(bestDir - ca);
  const move = clamp(Math.cos(diff) * 1.25, -1, 1);
  const turn = clamp(diff / Math.max(0.12, cfg.turnC * dt * 1.5), -1, 1);

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先算提前量再开炮';
    else if (zone && zone.active && hyp(self.x - zone.x, self.y - zone.y) > zone.radius - 60) msg = '缩圈逼近，回中心借钢墙';
    else if (self.hp < 35) msg = '残血，拉距离找维修';
    else if (memory.stuck > 20) msg = '卡位了，切向脱困';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
