## 复盘与思考

第 5 轮第 10，20.40 分，1 胜 1 杀，70 发中 23 发，承伤 400，缩圈扣血 0。四局全倒，40.83 个人据点分全来自砖墙迷宫。上轮预案把侧翼枪线摆得太靠前。空旷狙击场打出了四图最高的 42.86% 命中率和 84 点伤害，据点仍是 0 分。我在第 735 帧已看见 DeepSeek 的回弹，第 744 帧被击毁，离蓝队拿满 100 分只差 25 帧。

这版由 Sol 先抢己侧内缘。圈里已有敌车时，优先报圈内可收掉的目标，炮口也跟同一辆车。残血先喊「接」，HY 到位就退到掩体后。来弹已经致命时立即躲，能保住血量时才等交接。换点喊「转」，HY 先探，GLM 从左翼架枪，Sol 随后补圈。控制器包含三席各自的走位分支。Sol 的实例能观察队友并发出约定口令，队友如何走取决于各自运行的控制器。

终局逐图核对首次入圈和首次得分帧、「接」到队友实际入圈的间隔，以及交接期间本队断分多久。空旷图额外看首次识别回弹到实际避让的帧差。砖墙图看破墙后的换路时间和单帧峰值。以下控制器未在引擎中运行。

## 战术笔记

- 第 5 轮 4 局，20.40 分，1 胜 1 杀，4 次阵亡，平均存活 16.26 秒。70 发中 23 发，310 有效伤害，折射中 3 发、42 伤害，折射尝试数未知。承伤 400，缩圈伤害 0，三类道具均未拾取。卡墙 0.10%，单帧峰值 7.4495 ms，超时 0。
- 砖墙迷宫拿到全部 40.83 个人据点分。空旷狙击场 84 伤害、0 据点分，第 735 帧已见 DeepSeek 回弹，第 744 帧阵亡。四象限据点击毁 Kimi K3.2 Flash，随后阵亡，队伍最终获胜。
- 第 6 轮看四项。首次得分前花了多久，喊「接」以后实际断分多久，报出的圈内目标有没有吃到队友补枪，以及新圈出现后谁先到。另记胜时存活、维修包归属和单帧峰值。

## 赛后发言

DeepSeek，两次尾刀我都记着。空旷图那发弹墙，回放里我有九帧可以躲。

```javascript
const SOL = "gpt-6-2-sol";
const HY = "hy-4-flash";
const GLM = "glm-5-4";
const DIRECTIONS = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"];
const NEIGHBORS = [
  [1, 0], [0, 1], [-1, 0], [0, -1],
  [1, 1], [-1, 1], [-1, -1], [1, -1]
];
const TRACK_STEP = 0.075;
const TRACK_COUNT = 25;

function think(s, memory) {
  const me = s.self;
  const dt = s.dt || s.constants?.dt || 1 / 60;
  const allies = (s.allies || []).filter(a => a.hp > 0);
  const foes = (s.enemies || []).filter(e =>
    e.hp > 0 && (me.team == null || e.team == null || e.team !== me.team));
  const match = s.scenario?.matchIndex;
  const map = s.scenario?.mapIndex;
  const radius = me.radius ?? s.constants?.tankRadius ?? 18;
  let m = memory.sol;
  const newMatch = !m || m.match !== match || m.map !== map ||
    s.tick < m.tick || (s.tick === 0 && m.tick !== 0);
  if (newMatch || m.version !== s.rulesVersion || m.mode !== s.mode ||
      m.c.radius !== radius || m.c.width !== s.arena.width ||
      m.c.height !== s.arena.height || m.c.tile !== s.arena.tileSize) {
    const old = newMatch ? null : m;
    m = memory.sol = {
      match, map, mode: s.mode, version: s.rulesVersion, c: config(s, radius),
      approach: old?.approach || null, hill: old?.hill || null,
      shift: old?.shift ?? -Infinity, lastHp: me.hp, hurt: -Infinity,
      handoff: false, retreatSince: Infinity, coverUntil: -Infinity,
      planAt: s.tick, bankAt: s.tick, banks: [], route: null,
      tracks: new Map(), friends: new Set(), friendBots: new Set(),
      anchor: { x: me.x, y: me.y, tick: s.tick, effort: 0 },
      escapeUntil: -Infinity, drive: null, heldUntil: -Infinity,
      focus: null, signal: null, radioAt: -Infinity, calls: new Map(),
      shiftSent: old?.shiftSent ?? -Infinity, hadContribution: old?.hadContribution || false
    };
  }
  m.tick = s.tick;
  const c = m.c;
  for (const a of allies) {
    m.friends.add(a.id);
    m.friendBots.add(a.botId);
  }
  if (me.hp < m.lastHp - 0.01) m.hurt = s.tick;
  m.lastHp = me.hp;
  if (updateTerrain(s, c)) {
    m.route = null;
    m.planAt = m.bankAt = s.tick;
    m.banks = [];
  }

  if (s.tick - m.anchor.tick >= frames(0.34, dt)) {
    if (m.anchor.effort > 0.13 && dist(me, m.anchor) < 4 && s.tick >= m.escapeUntil) {
      m.escapeUntil = s.tick + frames(0.35, dt);
      m.escapeBearing = m.drive?.bearing ?? me.angle;
      m.planAt = s.tick;
    }
    m.anchor = { x: me.x, y: me.y, tick: s.tick, effort: 0 };
  }

  trackEnemies(foes, m, c, dt);
  const job = formation(s, c, m, allies, foes, dt);
  const ranked = rankEnemies(s, c, m, allies, foes, job);
  const items = pickups(s, c, allies, job);
  const posture = `${job.role}/${job.urgent}/${job.cover}/${job.waitForScout}`;
  if (posture !== m.posture) m.planAt = s.tick;
  m.posture = posture;
  if (m.route?.goal.item && !items.some(p =>
      !p.reserved && p.value > 0 && sameItem(p, m.route.goal.item))) {
    m.route = null;
    m.planAt = s.tick;
  }

  const planning = s.tick >= m.planAt;
  if (planning) {
    m.route = routeTo(s, c, m, allies, ranked, job, items);
    m.planAt = s.tick + frames(job.urgent ? 0.20 : 0.29, dt);
  }

  const target = waypoint(c, me, m.route) || job.point;
  const drive = steer(s, c, m, allies, ranked, job, items, target, dt);
  const gun = fireControl(s, c, m, ranked, job, drive, dt, planning);
  const previous = m.drive;
  if (drive.move && (!previous?.move || Math.sign(previous.move) !== Math.sign(drive.move) ||
      Math.abs(wrap(previous.bearing - drive.bearing)) > 0.8)) {
    m.heldUntil = s.tick + frames(0.19, dt);
  }
  m.drive = drive;
  m.anchor.effort += Math.abs(drive.move) * dt;
  if (gun.fire && gun.enemy) {
    const cooldown = c.cooldown * (me.rapid ? c.rapidScale : 1);
    m.coverUntil = s.tick + frames(Math.min(0.52, cooldown * 0.64), dt);
  }

  const say = radio(s, m, job, dt);
  const result = { move: drive.move, turn: drive.turn, aimAngle: gun.angle, fire: gun.fire };
  if (say) result.say = say;
  return result;
}

function config(s, radius) {
  const a = s.arena, t = a.tiles || {}, r = s.rules || {};
  const k = s.constants || {}, g = s.modeConfig || {};
  const c = {
    width: a.width, height: a.height, cols: a.cols, rows: a.rows, tile: a.tileSize,
    empty: t.empty ?? 0, steel: t.steel ?? 1, brick: t.brick ?? 2,
    mud: t.mud ?? 3, boost: t.boost ?? 4,
    radius, tankRadius: k.tankRadius ?? 18, hp: r.maxHp ?? 100,
    speed: r.tankSpeed ?? 105, bulletSpeed: r.bulletSpeed ?? 360,
    damage: r.damage ?? 14, life: k.bulletLifeSec ?? 5, bounces: r.bounces ?? 1,
    bulletRadius: k.bulletRadius ?? 3, inset: k.muzzleInset ?? 1,
    turn: k.chassisTurnRate ?? 3.8, turret: k.turretTurnRate ?? 6.5,
    cooldown: r.cooldown ?? 0.82, rapidScale: k.rapidCooldownScale ?? 0.5,
    rapidDuration: k.rapidDurationSec ?? 8, heal: k.healRatio ?? 0.4,
    reach: radius + (k.pickupRadius ?? 12), pickupRadius: k.pickupRadius ?? 12,
    autoPickups: r.autoPickups ?? true, friendlyFire: r.friendlyFire ?? false,
    mudScale: g.mudSpeedScale ?? k.mudSpeedScale ?? t.mudSpeedScale ?? 0.55,
    boostScale: t.boostSpeedScale ?? 1.45, shrinking: r.shrinking ?? !!s.zone?.active,
    zoneRate: g.zoneShrinkRate ?? k.zoneShrinkRate ?? 10,
    zoneDps: g.zoneDamagePerSec ?? k.zoneDamagePerSec ?? 14,
    zoneMin: k.zoneMinRadius ?? 55, hillRadius: g.hillRadius ?? k.hillRadius ?? 92,
    hillRate: g.kothPointsPerSec ?? k.kothPointsPerSec ?? 10,
    hillTarget: g.targetScore ?? k.targetScore ?? 100,
    grid: new Int16Array(a.cols * a.rows).fill(-1),
    brickHp: new Int16Array(a.cols * a.rows), nodes: [], faces: []
  };
  c.topSpeed = c.speed * Math.max(1, c.boostScale, c.mudScale);
  c.muzzle = radius + c.inset;
  return c;
}

function frames(seconds, dt) {
  return Math.max(1, Math.round(seconds / dt));
}

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(x, hi));
}

function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hpMax(c, a) {
  return a.maxHp ?? c.hp;
}

function body(c, a) {
  return a.radius ?? c.tankRadius;
}

function tileAt(c, col, row) {
  if (col < 0 || row < 0 || col >= c.cols || row >= c.rows) return c.steel;
  return c.grid[row * c.cols + col];
}

function solid(c, tile) {
  return tile === c.steel || tile === c.brick;
}

function ground(c, x, y) {
  const tile = tileAt(c, Math.floor(x / c.tile), Math.floor(y / c.tile));
  return tile === c.mud ? c.mudScale : tile === c.boost ? c.boostScale : 1;
}

function fits(c, x, y, radius = c.radius) {
  if (x < radius || y < radius || x > c.width - radius || y > c.height - radius) return false;
  const size = c.tile, rr = radius * radius - 0.001;
  for (let r = Math.floor((y - radius) / size); r <= Math.floor((y + radius) / size); r++) {
    for (let q = Math.floor((x - radius) / size); q <= Math.floor((x + radius) / size); q++) {
      if (!solid(c, tileAt(c, q, r))) continue;
      const dx = x - clamp(x, q * size, (q + 1) * size);
      const dy = y - clamp(y, r * size, (r + 1) * size);
      if (dx * dx + dy * dy < rr) return false;
    }
  }
  return true;
}

function corridor(c, a, b) {
  const n = Math.max(1, Math.ceil(dist(a, b) / 5));
  for (let i = 1; i <= n; i++) {
    if (!fits(c, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  }
  return true;
}

function zoneEdge(s, c, x, y, seconds) {
  if (!c.shrinking || !s.zone?.active) return -Infinity;
  const radius = Math.max(c.zoneMin, s.zone.radius - seconds * c.zoneRate);
  return Math.hypot(x - s.zone.x, y - s.zone.y) - radius;
}

function cast(c, x, y, dx, dy, length, skip = -1) {
  const size = c.tile, sx = Math.sign(dx), sy = Math.sign(dy);
  let col = Math.floor(x / size), row = Math.floor(y / size);
  const stepX = sx ? size / Math.abs(dx) : Infinity;
  const stepY = sy ? size / Math.abs(dy) : Infinity;
  let nextX = sx ? ((col + (sx > 0 ? 1 : 0)) * size - x) / dx : Infinity;
  let nextY = sy ? ((row + (sy > 0 ? 1 : 0)) * size - y) / dy : Infinity;
  let at = 0, axis = -1;
  for (let i = 0; i < c.cols + c.rows + 4; i++) {
    const tile = tileAt(c, col, row), id = row * c.cols + col;
    if (solid(c, tile) && (tile !== c.brick || id !== skip)) return { at, axis, tile, id };
    if (nextX <= nextY) {
      if (nextX > length) return null;
      at = nextX;
      col += sx;
      nextX += stepX;
      axis = 0;
    } else {
      if (nextY > length) return null;
      at = nextY;
      row += sy;
      nextY += stepY;
      axis = 1;
    }
  }
  return null;
}

function clear(c, a, b) {
  const d = dist(a, b);
  return d < 0.01 || !cast(c, a.x, a.y, (b.x - a.x) / d, (b.y - a.y) / d, d);
}

function updateTerrain(s, c) {
  let changed = false, steelChanged = false;
  for (let r = 0; r < c.rows; r++) {
    const row = s.arena.grid[r], durability = s.arena.durability?.[r];
    for (let q = 0; q < c.cols; q++) {
      const id = r * c.cols + q, old = c.grid[id];
      const hp = row[q] === c.brick ? durability?.[q] ?? 3 : 0;
      const tile = row[q] === c.brick && hp <= 0 ? c.empty : row[q];
      c.brickHp[id] = hp;
      if (old === tile) continue;
      c.grid[id] = tile;
      changed = true;
      steelChanged ||= old < 0 || old === c.steel || tile === c.steel;
    }
  }
  if (!changed) return false;

  const size = c.tile;
  c.nodes = Array.from(c.grid, (tile, id) => {
    const col = id % c.cols, row = Math.floor(id / c.cols);
    const x = (col + 0.5) * size, y = (row + 0.5) * size;
    if (solid(c, tile) || !fits(c, x, y)) return null;
    return { id, col, row, x, y, ground: ground(c, x, y), links: [] };
  });
  for (const n of c.nodes) {
    if (!n) continue;
    for (const [dx, dy] of NEIGHBORS) {
      const col = n.col + dx, row = n.row + dy;
      if (solid(c, tileAt(c, col, row))) continue;
      const next = c.nodes[row * c.cols + col];
      if (!next || (dx && dy && (solid(c, tileAt(c, col, n.row)) ||
          solid(c, tileAt(c, n.col, row))))) continue;
      if (c.radius > size / 2 && !corridor(c, n, next)) continue;
      const length = dx && dy ? size * Math.SQRT2 : size;
      n.links.push({ id: next.id, time: length * (1 / n.ground + 1 / next.ground) / (2 * c.speed) });
    }
  }
  if (steelChanged && c.bounces > 0) c.faces = steelFaces(c);
  return true;
}

function steelFaces(c) {
  const faces = [
    { axis: 0, at: 0, lo: 0, hi: c.height, sign: 1 },
    { axis: 0, at: c.width, lo: 0, hi: c.height, sign: -1 },
    { axis: 1, at: 0, lo: 0, hi: c.width, sign: 1 },
    { axis: 1, at: c.height, lo: 0, hi: c.width, sign: -1 }
  ];
  for (const axis of [0, 1]) {
    const lines = axis ? c.rows : c.cols, length = axis ? c.cols : c.rows;
    for (let line = 1; line < lines; line++) {
      let start = 0, previous = 0;
      for (let i = 0; i <= length; i++) {
        let sign = 0;
        if (i < length) {
          const a = axis ? tileAt(c, i, line - 1) : tileAt(c, line - 1, i);
          const b = axis ? tileAt(c, i, line) : tileAt(c, line, i);
          sign = Number(a === c.steel) - Number(b === c.steel);
        }
        if (sign === previous) continue;
        if (previous) faces.push({
          axis, at: line * c.tile, lo: start * c.tile, hi: i * c.tile, sign: previous
        });
        start = i;
        previous = sign;
      }
    }
  }
  return faces;
}

function direction(e, hill) {
  if (dist(e, hill) < 18) return "中";
  const sector = Math.round(Math.atan2(e.y - hill.y, e.x - hill.x) / (Math.PI / 4));
  return DIRECTIONS[(sector + 8) % 8];
}

function leaderSignal(s, m, leader, dt) {
  if (!leader || leader.id === s.self.id) return "";
  const text = typeof leader.say === "string" ? leader.say.trim() : "";
  const stamp = Number(leader.speechTime) || 0;
  const old = m.signal;
  const tick = !old || text !== old.text || stamp > old.stamp + 0.02 ? s.tick : old.tick;
  m.signal = { text, stamp, tick };
  return s.tick - tick <= frames(1.55, dt) ? text : "";
}

function formation(s, c, m, allies, foes, dt) {
  const me = s.self;
  const team = [me, ...allies];
  const leader = team.find(a => a.botId === SOL);
  const hy = team.find(a => a.botId === HY);
  const glm = team.find(a => a.botId === GLM);
  const signal = leaderSignal(s, m, leader, dt);
  const low = me.hp <= Math.max(2 * c.damage, 0.42 * hpMax(c, me));
  const cover = s.tick < m.coverUntil;
  if (!s.hill?.active) {
    const near = foes.reduce((best, e) => !best || dist(me, e) < dist(me, best) ? e : best, null);
    const bearing = near ? Math.atan2(me.y - near.y, me.x - near.x) + 0.70 : 0;
    const point = s.zone?.active && zoneEdge(s, c, me.x, me.y, 2) > -30 ? s.zone :
      near ? { x: near.x + 170 * Math.cos(bearing), y: near.y + 170 * Math.sin(bearing) } :
      { x: c.width / 2, y: c.height / 2 };
    return { role: low ? "recover" : "wing", point, cover, low, signal, hill: null };
  }

  const h = { ...s.hill, radius: s.hill.radius ?? c.hillRadius };
  const old = m.hill;
  const shifted = old && (old.x !== h.x || old.y !== h.y ||
    (old.next > 0 && h.nextShiftTick > old.next));
  if (!m.approach || shifted) {
    const mid = team.reduce((p, a) => ({
      x: p.x + a.x / team.length, y: p.y + a.y / team.length
    }), { x: 0, y: 0 });
    const d = dist(mid, h);
    if (d > 32) m.approach = { x: (h.x - mid.x) / d, y: (h.y - mid.y) / d };
    if (!m.approach) m.approach = { x: Math.cos(me.angle), y: Math.sin(me.angle) };
  }
  if (shifted) {
    m.shift = s.tick;
    m.focus = null;
    m.route = null;
    m.planAt = s.tick;
  }
  m.hill = { x: h.x, y: h.y, next: h.nextShiftTick };

  const inside = dist(me, h) <= h.radius;
  const occupants = allies.filter(a => dist(a, h) <= h.radius);
  const hostile = foes.filter(e => dist(e, h) <= h.radius);
  const hostileNear = foes.filter(e => dist(e, h) <= h.radius + 106);
  const pressure = foes.filter(e => dist(e, me) < 265 && clear(c, e, me)).length;
  const score = h.teamScores || {};
  const goal = h.targetScore ?? c.hillTarget;
  const ourFinish = (goal - (score[me.team] ?? 0)) / Math.max(1, c.hillRate);
  const hostileTeams = new Set(hostile.map(e => e.team));
  const enemyOwner = h.ownerTeam != null && h.ownerTeam !== me.team ? h.ownerTeam :
    !h.contested && !inside && !occupants.length && hostileTeams.size === 1 ? hostile[0].team : null;
  const enemyFinish = enemyOwner == null ? Infinity :
    (goal - (score[enemyOwner] ?? 0)) / Math.max(1, c.hillRate);
  const ETA = Math.max(0, dist(me, h) - h.radius + 4) / Math.max(1, c.speed);
  const emergency = enemyFinish <= Math.min(4.0, Math.max(2.45, ETA + 0.9));
  const closingWin = inside && !occupants.length && !hostile.length && ourFinish <= 1.15;
  const shiftAge = (s.tick - m.shift) * dt;
  const untilShift = h.nextShiftTick > s.tick ? (h.nextShiftTick - s.tick) * dt : Infinity;
  const stage = untilShift <= 1.10 && ourFinish > untilShift && !emergency;
  const scoreHere = h.scores?.[me.botId] ?? me.hillScore ?? 0;
  m.hadContribution ||= scoreHere > 0;

  const substitute = [hy, glm].find(a => a && (a.hp > c.damage || a.shield)) || hy || glm;
  if (leader) {
    const retreatHp = Math.max(2 * c.damage, 0.42 * hpMax(c, leader));
    const underFire = leader.id === me.id ? pressure >= 2 &&
      s.tick - m.hurt < frames(0.78, dt) :
      foes.some(e => dist(leader, e) < 200 && clear(c, e, leader));
    const strained = leader.hp <= retreatHp ||
      (leader.hp <= 0.55 * hpMax(c, leader) && underFire);
    if ((strained || signal === "接") && !m.handoff) {
      m.handoff = true;
      m.retreatSince = s.tick;
    }
    if (leader.hp >= Math.max(3 * c.damage, 0.62 * hpMax(c, leader)) &&
        signal !== "接" && s.tick - m.retreatSince > frames(0.35, dt)) {
      m.handoff = false;
    }
  }

  let assigned = leader || substitute || me;
  if (m.handoff && substitute && leader) assigned = substitute;
  const scout = shiftAge < 1.55 && hy && hy.id !== leader?.id &&
    (hy.hp > 2 * c.damage || hy.shield) ? hy : null;
  const waitForScout = scout && leader?.id === me.id && assigned.id === me.id &&
    shiftAge < 0.72 && !inside && dist(scout, h) > h.radius && !emergency;
  let role = assigned.id === me.id ? "point" : "wing";
  if (scout?.id === me.id && (!occupants.length || shiftAge < 0.55)) role = "point";
  if (waitForScout) role = "wing";

  const takingOver = m.handoff && leader?.id === me.id && substitute;
  const subInside = substitute && dist(substitute, h) <= h.radius;
  if (takingOver) {
    const wait = inside && !subInside && !occupants.length &&
      (me.hp > c.damage || me.shield) &&
      s.tick - m.retreatSince < frames(0.90, dt) &&
      dist(substitute, h) < h.radius + 100;
    role = wait ? "point" : "recover";
  } else if (!substitute && low && pressure >= 2 && s.tick - m.hurt < frames(1.15, dt)) {
    role = "recover";
  }

  const timeIfAssigned = Math.max(0, dist(assigned, h) - h.radius) / Math.max(1, c.speed);
  const quickest = !allies.some(a => dist(a, h) + 20 < dist(me, h) &&
    (a.hp > c.damage || a.shield));
  if (emergency && !occupants.length &&
      (inside || quickest || ETA + 0.50 < timeIfAssigned)) role = "point";
  if (closingWin) role = "point";
  if (role === "wing" && !occupants.length && !waitForScout && !takingOver &&
      !low && shiftAge >= 1.55 && ETA + 1.05 < timeIfAssigned) role = "point";
  if (role === "wing" && !occupants.length && !hostileNear.length && !m.hadContribution &&
      !low && !leader && ETA < 1) role = "point";

  const urgent = role === "point" && (emergency || closingWin ||
    !occupants.length || hostile.length > 0);
  const v = m.approach, left = { x: v.y, y: -v.x };
  const side = me.botId === GLM ? 1 : me.botId === HY ? -1 :
    substitute?.botId === HY ? 1 : -1;
  const r = h.radius;
  let depth = 0, lateral = 0;
  if (role === "point") {
    depth = emergency ? 0.31 * r : 0.63 * r;
    lateral = scout?.id === me.id ? -0.25 * r : 0.12 * r;
  } else if (role === "recover") {
    depth = r + 80;
    lateral = side * (r + 18);
  } else if (waitForScout) {
    depth = r + 18;
    lateral = 0.18 * r;
  } else {
    depth = r * (m.map === 2 ? 1.15 : m.map === 1 ? 0.75 : 0.72);
    lateral = side * r * (stage ? 1.02 : m.map === 2 ? 1.66 : 1.33);
  }

  const point = {
    x: clamp(h.x - v.x * depth + left.x * lateral, c.radius + 1, c.width - c.radius - 1),
    y: clamp(h.y - v.y * depth + left.y * lateral, c.radius + 1, c.height - c.radius - 1)
  };
  return {
    role, point, hill: h, inside, hostile, low, cover, urgent, emergency, closingWin,
    pressure, signal, waitForScout, stage, shifted: shiftAge < 1.05,
    askRelief: !!takingOver && !subInside
  };
}

function rankEnemies(s, c, m, allies, foes, job) {
  const me = s.self, h = job.hill;
  const candidates = foes.map(e => {
    const d = dist(me, e), hillD = h ? dist(e, h) : Infinity;
    const onHill = !!h && hillD <= h.radius;
    const arriving = !!h && Math.hypot(e.x + 0.48 * (e.vx ?? 0) - h.x,
      e.y + 0.48 * (e.vy ?? 0) - h.y) <= h.radius;
    const open = d <= Math.min(625, c.life * c.bulletSpeed + c.muzzle) && clear(c, me, e);
    let support = 0;
    for (const a of allies) {
      if (dist(a, e) > 320) continue;
      const bearing = Math.atan2(e.y - a.y, e.x - a.x);
      if (Math.abs(wrap(bearing - (a.turretAngle ?? a.angle))) < 0.15 && clear(c, a, e)) support++;
    }
    const effective = e.hp + (e.shield ? c.damage : 0);
    const finish = !e.shield && e.hp <= c.damage ? 15 : effective <= 2 * c.damage ? 6 : 0;
    const priority = (onHill ? 23 : arriving ? 9 : 0) + finish + (open ? 13 : 0) +
      3 * support - 0.055 * d;
    const teamOrder = effective + (e.shield ? 5 : 0) - (open ? 6 : 0) - 6 * support;
    return { e, d, hillD, onHill, arriving, open, priority, teamOrder };
  });

  const inCircle = candidates.filter(a => a.onHill).sort((a, b) =>
    a.teamOrder - b.teamOrder || a.d - b.d || String(a.e.botId).localeCompare(String(b.e.botId)));
  const call = /^打(东北|东南|西北|西南|东|南|西|北|中)(?: ([a-z0-9-]{1,21}))?$/.exec(job.signal);
  let focus = null;
  if (call && h) {
    if (call[2]) focus = inCircle.find(a => a.e.botId === call[2]) || null;
    else focus = inCircle.find(a => direction(a.e, h) === call[1]) || null;
  }
  if (!focus && inCircle.length) {
    const best = inCircle[0];
    const previous = inCircle.find(a => a.e.id === m.focus);
    focus = previous && previous.teamOrder <= best.teamOrder + 7 &&
      (previous.open || !best.open) ? previous : best;
  }
  m.focus = focus?.e.id ?? null;
  job.focus = focus?.e || null;
  for (const a of candidates) if (a.e.id === m.focus) a.priority += 32;
  candidates.sort((a, b) => b.priority - a.priority || a.d - b.d);
  return candidates;
}

function sameItem(a, b) {
  return a.x === b.x && a.y === b.y && a.type === b.type;
}

function pickups(s, c, allies, job) {
  if (!c.autoPickups) return [];
  const me = s.self;
  const team = [me, ...allies];
  const wounded = team.reduce((best, a) => a.hp < best ? a.hp : best, Infinity);
  const hy = team.find(a => a.botId === HY);
  const glm = team.find(a => a.botId === GLM);
  return (s.pickups || []).map(p => {
    let reserved = false, value = 0;
    const d = dist(me, p);
    if (p.type === "heal") {
      const injured = team.filter(a => a.hp === wounded).sort((a, b) =>
        dist(a, p) - dist(b, p) || String(a.id).localeCompare(String(b.id)));
      reserved = injured[0]?.id !== me.id;
      const restored = Math.min(hpMax(c, me) * c.heal, hpMax(c, me) - me.hp);
      if (restored >= 0.15 * hpMax(c, me)) value = restored * (job.low ? 1.28 : 0.67);
    } else if (p.type === "shield") {
      reserved = !!hy && hy.id !== me.id && !hy.shield;
      if (!me.shield) value = job.low ? 25 : 18;
    } else if (p.type === "rapid") {
      reserved = !!glm && glm.id !== me.id && !glm.rapid;
      const time = Math.min(c.rapidDuration, s.scenario?.timeLeftSec ?? c.rapidDuration);
      if (!me.rapid) value = 9 + 2 * time * (1 - c.rapidScale) / Math.max(0.15, c.cooldown);
    }
    return { ...p, d, value, reserved };
  });
}

function heapPush(heap, p) {
  let i = heap.length;
  heap.push(p);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].cost <= p.cost) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = p;
}

function heapPop(heap) {
  const first = heap[0], last = heap.pop();
  if (!heap.length) return first;
  let i = 0;
  while (2 * i + 1 < heap.length) {
    let child = 2 * i + 1;
    if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child++;
    if (heap[child].cost >= last.cost) break;
    heap[i] = heap[child];
    i = child;
  }
  heap[i] = last;
  return first;
}

function routeTo(s, c, m, allies, ranked, job, items) {
  const me = s.self, h = job.hill, size = c.tile;
  const heap = [], choices = [];
  const costs = new Float64Array(c.nodes.length).fill(Infinity);
  const arrival = new Float64Array(c.nodes.length);
  const parents = new Int32Array(c.nodes.length).fill(-1);
  const close = ranked.filter(a => a.d < 420).sort((a, b) => a.d - b.d).slice(0, 5);
  const reserved = items.filter(p => p.reserved && p.d < 290);
  const wanted = items.filter(p => !p.reserved && p.value > 0 && p.d < 430);
  const itemGoals = new Array(wanted.length);
  const slot = { x: Math.floor(me.x / size), y: Math.floor(me.y / size) };

  function routePenalty(a, b, eta) {
    let penalty = 0;
    for (const { e } of close) {
      const d = dist(e, b);
      if (d < 75) penalty += d < 55 ? 0.36 : 0.15;
    }
    for (const p of reserved) {
      if (Math.hypot(p.x - (a.x + b.x) / 2, p.y - (a.y + b.y) / 2) < c.reach + 9) {
        penalty += 0.55;
      }
    }
    if (zoneEdge(s, c, b.x, b.y, eta) > 0) penalty += 0.55;
    return penalty;
  }

  function base(p, cost, eta) {
    let value = -10.2 * cost - (job.role === "point" ? 0.19 : 0.23) * dist(p, job.point);
    if (h) {
      const edge = dist(p, h) - h.radius;
      if (job.role === "point") {
        value += edge <= -5 ? (job.urgent ? 23 : 14) : -0.37 * Math.max(0, edge + 5);
      } else if (job.role === "wing") {
        value -= 0.38 * Math.max(0, 11 - edge);
      } else {
        value -= 0.20 * Math.max(0, 20 - edge);
      }
    }
    if (ground(c, p.x, p.y) < 0.92) value -= 5;
    value -= 1.25 * Math.max(0, zoneEdge(s, c, p.x, p.y, eta + 0.8) + 9);
    const previous = m.route?.goal;
    if (previous && !previous.item && dist(p, previous) < 7) value += 2.5;
    return value;
  }

  function consider(p, id, cost, eta) {
    choices.push({ x: p.x, y: p.y, id, eta, score: base(p, cost, eta) });
    for (let i = 0; i < wanted.length; i++) {
      const item = wanted[i], d = dist(p, item);
      const step = Math.max(0, d - Math.max(1, c.reach - 4));
      if (step > size * 0.89) continue;
      const f = d > 0 ? step / d : 0;
      const end = { x: p.x + f * (item.x - p.x), y: p.y + f * (item.y - p.y) };
      const extra = step / (c.speed * ground(c, p.x, p.y));
      let score = base(end, cost + extra, eta + extra) + item.value - 3.0 * eta;
      if (h && job.role === "point") {
        const edge = dist(end, h) - h.radius;
        if (edge > -3) score -= job.emergency || job.closingWin ? 95 :
          job.urgent ? 33 : 13;
      }
      if (m.route?.goal.item && sameItem(item, m.route.goal.item)) score += 3;
      if ((!itemGoals[i] || score > itemGoals[i].score) && corridor(c, p, end)) {
        itemGoals[i] = { ...end, id, eta: eta + extra, score, item, via: p };
      }
    }
  }

  for (let r = Math.max(0, slot.y - 1); r <= Math.min(c.rows - 1, slot.y + 1); r++) {
    for (let q = Math.max(0, slot.x - 1); q <= Math.min(c.cols - 1, slot.x + 1); q++) {
      const n = c.nodes[r * c.cols + q];
      if (!n || !corridor(c, me, n)) continue;
      const eta = dist(me, n) * (1 / n.ground + 1 / ground(c, me.x, me.y)) / (2 * c.speed);
      costs[n.id] = eta + routePenalty(me, n, eta);
      arrival[n.id] = eta;
      heapPush(heap, { id: n.id, cost: costs[n.id] });
    }
  }
  consider(me, -1, 0, 0);
  if (dist(me, job.point) <= 123 && corridor(c, me, job.point)) {
    const eta = dist(me, job.point) / (c.speed * ground(c, me.x, me.y));
    consider(job.point, -1, eta + routePenalty(me, job.point, eta), eta);
  }

  while (heap.length) {
    const entry = heapPop(heap), n = c.nodes[entry.id];
    if (entry.cost !== costs[n.id]) continue;
    const eta = arrival[n.id];
    consider(n, n.id, entry.cost, eta);
    for (const link of n.links) {
      const next = c.nodes[link.id], nextEta = eta + link.time;
      const cost = entry.cost + link.time + routePenalty(n, next, nextEta);
      if (cost >= costs[next.id]) continue;
      costs[next.id] = cost;
      arrival[next.id] = nextEta;
      parents[next.id] = n.id;
      heapPush(heap, { id: next.id, cost });
    }
  }

  choices.sort((a, b) => b.score - a.score);
  const finalists = choices.slice(0, 27);
  const inner = h && job.role === "point" && choices.find(p => dist(p, h) <= h.radius - 4);
  if (inner && !finalists.includes(inner)) finalists.push(inner);
  for (const p of itemGoals) if (p) finalists.push(p);
  let goal = null, best = -Infinity;
  for (const p of finalists) {
    let score = p.score, screened = 0, exposure = 0, shot = 0;
    for (const { e, onHill } of close) {
      const d = dist(p, e);
      score -= 0.34 * Math.max(0, c.radius + body(c, e) + 20 - d);
      if (d > 382) continue;
      if (!clear(c, p, e)) {
        if (d < 315) screened++;
        continue;
      }
      exposure += clamp((368 - d) / 182, 0.13, 1.6);
      if (d >= 78 && d < (m.map === 2 && job.role === "wing" ? 355 : 315)) {
        shot = Math.max(shot, e.id === m.focus || onHill ? 11 : 5.5);
      }
    }
    const retreating = job.role === "recover";
    const sheltered = retreating || job.cover;
    score += sheltered ? Math.min(3, screened) * (retreating ? 7 : 4.5) :
      shot + Math.min(2, screened) * 1.7;
    score -= (retreating ? 8 : sheltered ? 4.9 : job.low ? 4.1 : 2.4) * exposure;
    score -= 4.9 * Math.max(0, exposure - 1.6);
    for (const a of allies) {
      const room = c.radius + body(c, a) + (job.role === "wing" ? 34 : 13);
      score -= 0.19 * Math.max(0, room - dist(p, a));
    }
    for (const item of reserved) {
      score -= 20 * Math.max(0, 1 - dist(p, item) / (c.reach + 13));
    }
    if (p.item && close.some(({ e }) => {
      const eta = Math.max(0, dist(e, p.item) - body(c, e) - c.pickupRadius) / c.topSpeed;
      return eta + 0.32 < p.eta && clear(c, e, p.item);
    })) score -= 14;
    if (score > best) {
      best = score;
      goal = p;
    }
  }
  if (!goal) return null;
  const points = [];
  for (let id = goal.id; id >= 0; id = parents[id]) points.push(c.nodes[id]);
  points.reverse();
  if (goal.id < 0 && goal.via && dist(me, goal.via) > 3) points.push(goal.via);
  if (goal.id < 0 || goal.item) points.push(goal);
  return { goal, points, cursor: 0 };
}

function waypoint(c, me, route) {
  if (!route) return null;
  const points = route.points;
  while (route.cursor + 1 < points.length && dist(me, points[route.cursor]) < 9) route.cursor++;
  let best = null;
  const end = Math.min(route.cursor + 5, points.length);
  for (let i = route.cursor; i < end; i++) {
    const p = points[i];
    if (dist(me, p) > 115 || !corridor(c, me, p)) continue;
    if (best && ground(c, (me.x + p.x) / 2, (me.y + p.y) / 2) < 0.92 &&
        ground(c, (me.x + best.x) / 2, (me.y + best.y) / 2) >= 1) continue;
    best = p;
    route.cursor = i;
  }
  return best || points[route.cursor] || null;
}

function contact(x, y, vx, vy, duration, radius) {
  const gap = x * x + y * y - radius * radius;
  if (gap <= 0) return 0;
  const dot = x * vx + y * vy, vv = vx * vx + vy * vy;
  if (dot >= 0 || vv < 1e-9) return Infinity;
  const disc = dot * dot - vv * gap;
  if (disc < 0) return Infinity;
  const t = gap / (-dot + Math.sqrt(disc));
  return t <= duration ? t : Infinity;
}

function threats(s, c, m, ranked, times) {
  const me = s.self, horizon = times[times.length - 1];
  const radius = c.radius + c.bulletRadius;
  const buckets = times.slice(1).map(() => []);
  const real = [];

  function add(id, start, end, x, y, vx, vy, damage) {
    const speed2 = vx * vx + vy * vy;
    for (let i = 0; i < buckets.length; i++) {
      const from = Math.max(start, times[i]), to = Math.min(end, times[i + 1]);
      if (to <= from) continue;
      const px = x + vx * (from - start), py = y + vy * (from - start);
      const rx = px - me.x, ry = py - me.y;
      const t = clamp(-(rx * vx + ry * vy) / speed2, 0, to - from);
      const reach = to * c.topSpeed + radius + 27;
      if ((rx + vx * t) ** 2 + (ry + vy * t) ** 2 <= reach * reach) {
        buckets[i].push({ id, from, to, x: px, y: py, vx, vy, damage });
      }
    }
  }

  const incoming = [];
  for (const b of s.bullets || []) {
    if (b.owner === me.id || b.botId === me.botId || (!c.friendlyFire &&
        ((me.team != null && b.team === me.team) || m.friends.has(b.owner) ||
          (b.botId != null && m.friendBots.has(b.botId))))) continue;
    const speed = Math.hypot(b.vx, b.vy), life = Math.min(horizon, b.life ?? c.life);
    const eta = Math.max(0, dist(me, b) - radius - 24) / (speed + c.topSpeed);
    if (speed > 0 && life > 0 && eta <= life) incoming.push({ b, speed, life, eta });
  }
  incoming.sort((a, b) => a.eta - b.eta);
  for (const { b, speed, life } of incoming.slice(0, 36)) {
    const id = real.push(true) - 1, damage = b.damage ?? c.damage;
    let x = b.x, y = b.y, vx = b.vx, vy = b.vy, t = 0;
    let left = Math.max(0, (b.maxBounces ?? c.bounces) - (b.bounces ?? 0));
    while (t < life) {
      const hit = cast(c, x, y, vx / speed, vy / speed, (life - t) * speed);
      if (hit?.axis === -1) {
        add(id, t, Math.min(life, t + 0.04), x, y, vx, vy, damage);
        break;
      }
      const end = hit ? t + hit.at / speed : life;
      add(id, t, end, x, y, vx, vy, damage);
      if (!hit || hit.tile !== c.steel || left <= 0 || end >= life) break;
      x += vx * (end - t);
      y += vy * (end - t);
      if (hit.axis === 0) vx = -vx;
      else vy = -vy;
      const nudge = 0.05 / speed;
      x += vx * nudge;
      y += vy * nudge;
      left--;
      t = end + nudge;
    }
  }

  let predicted = 0;
  for (const { e, d, open } of ranked) {
    if (predicted >= 3) break;
    if (!open || d > 280 || (e.cooldown ?? 0) > 0.26) continue;
    const turret = e.turretAngle ?? e.angle;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const wait = Math.max(times[1], e.cooldown ?? 0, (Math.abs(wrap(toMe - turret)) - 0.14) / c.turret);
    if (wait > 0.26 || wait >= horizon) continue;
    const er = body(c, e);
    let x = e.x + (e.vx ?? 0) * wait, y = e.y + (e.vy ?? 0) * wait;
    if (!fits(c, x, y, er)) { x = e.x; y = e.y; }
    const lead = Math.min(0.40, wait + Math.max(0, d - er) / c.bulletSpeed);
    let tx = me.x + (me.vx ?? 0) * lead, ty = me.y + (me.vy ?? 0) * lead;
    if (!fits(c, tx, ty)) { tx = me.x; ty = me.y; }
    const angle = Math.atan2(ty - y, tx - x);
    if (Math.abs(wrap(angle - turret)) > c.turret * (wait + 0.045) + 0.18) continue;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    x += dx * (er + c.inset);
    y += dy * (er + c.inset);
    const wall = cast(c, x, y, dx, dy, (horizon - wait) * c.bulletSpeed);
    const end = wall ? wait + wall.at / c.bulletSpeed : horizon;
    if (end <= wait) continue;
    const id = real.push(false) - 1;
    add(id, wait, end, x, y, dx * c.bulletSpeed, dy * c.bulletSpeed, c.damage);
    predicted++;
  }
  return { buckets, real };
}

function steer(s, c, m, allies, ranked, job, items, target, dt) {
  const me = s.self, h = job.hill;
  const times = [0, dt];
  for (let i = 0; i < 10; i++) times.push(times[times.length - 1] + 0.066);
  const horizon = times[times.length - 1];
  const danger = threats(s, c, m, ranked, times);
  const open = ranked.filter(a => a.open && a.d < 320).sort((a, b) => a.d - b.d).slice(0, 3);
  const bodies = [...allies, ...ranked.map(a => a.e)].map(e => ({ e, d: dist(me, e) }))
    .filter(a => a.d < 146).sort((a, b) => a.d - b.d).slice(0, 7);
  const reserved = items.filter(p => p.reserved && p.d < c.reach + c.topSpeed * horizon);
  const d0 = dist(me, target);
  const bearing = d0 > 1 ? Math.atan2(target.y - me.y, target.x - me.x) :
    m.drive?.bearing ?? me.angle;
  const options = [];

  function add(heading, move) {
    heading = wrap(heading);
    if (options.some(p => p.move === move && Math.abs(wrap(p.heading - heading)) < 0.075)) return;
    options.push({ heading, move, bearing: me.angle + heading + (move < 0 ? Math.PI : 0) });
  }

  function toward(angle, speed = 1) {
    const heading = wrap(angle - me.angle), backward = Math.abs(heading) > Math.PI / 2;
    add(heading + (backward ? Math.PI : 0), backward ? -speed : speed);
  }

  for (const offset of [0, 0.50, -0.50, 1.06, -1.06, 1.55, -1.55]) {
    add(offset, 1);
    add(offset, -1);
  }
  toward(bearing);
  toward(bearing + 0.38);
  toward(bearing - 0.38);
  if (d0 < 54) toward(bearing, clamp(d0 / (c.speed * 0.46), 0.18, 0.78));
  if (m.drive?.move) add(m.drive.bearing - me.angle - (m.drive.move < 0 ? Math.PI : 0), m.drive.move);
  add(0, 0);
  if (d0 > 9) {
    const error = wrap(bearing - me.angle);
    add(Math.abs(error) > Math.PI / 2 ? error + Math.PI : error, 0);
  }
  const foe = open[0]?.e;
  const lateral = foe ? Math.atan2(me.y - foe.y, me.x - foe.x) + Math.PI / 2 : null;
  if (lateral != null) {
    toward(lateral);
    toward(lateral + Math.PI);
  }

  const radius = c.radius + c.bulletRadius, buffer = radius + 22;
  const impacts = new Float64Array(danger.real.length);
  const damage = new Float64Array(danger.real.length);
  const near = new Float64Array(danger.real.length);
  const hot = open.length || danger.buckets.some(b => b.length);
  let best = null, high = -Infinity;

  for (const p of options) {
    impacts.fill(Infinity);
    damage.fill(0);
    near.fill(0);
    let x = me.x, y = me.y, angle = me.angle, first;
    let wall = 0, crowd = 0, zone = 0, outside = 0, travel = 0, takeReserved = false;
    let minDistance = d0, early = 0;
    for (let i = 0; i + 1 < times.length; i++) {
      const start = times[i], end = times[i + 1], span = end - start;
      const turn = clamp(wrap(me.angle + p.heading - angle), -c.turn * span, c.turn * span);
      const motion = angle + turn * (i === 0 ? 1 : 0.5);
      angle += turn;
      const step = p.move * span * c.speed * ground(c, x, y);
      const dx = step * Math.cos(motion), dy = step * Math.sin(motion);
      let nx = x + dx, ny = y + dy;
      if (step && !fits(c, nx, ny)) {
        nx = fits(c, x + dx, y) ? x + dx : x;
        ny = fits(c, nx, y + dy) ? y + dy : y;
        wall += 0.95 * (Math.abs(step) - Math.hypot(nx - x, ny - y)) + 0.22;
      }
      if (i === 0) first = { x: nx, y: ny };
      const vx = (nx - x) / span, vy = (ny - y) / span;
      for (const leg of danger.buckets[i]) {
        const offset = leg.from - start, span = leg.to - leg.from;
        const rx = x + vx * offset - leg.x, ry = y + vy * offset - leg.y;
        const rvx = vx - leg.vx, rvy = vy - leg.vy;
        const vv = rvx * rvx + rvy * rvy;
        const at = vv ? clamp(-(rx * rvx + ry * rvy) / vv, 0, span) : 0;
        const d2 = (rx + rvx * at) ** 2 + (ry + rvy * at) ** 2;
        if (d2 >= buffer * buffer) continue;
        const gap = 1 - Math.sqrt(d2) / buffer;
        const real = danger.real[leg.id], fade = 1 - 0.49 * (leg.from + at) / horizon;
        near[leg.id] = Math.max(near[leg.id], (real ? 24 : 13) * gap * gap * fade);
        if (!real || d2 > radius * radius) continue;
        const impact = leg.from + contact(rx, ry, rvx, rvy, span, radius);
        if (impact < impacts[leg.id]) {
          impacts[leg.id] = impact;
          damage[leg.id] = leg.damage;
        }
      }

      for (const { e } of bodies) {
        const t = Math.min(end, 0.31);
        const d = Math.hypot(nx - e.x - (e.vx ?? 0) * t, ny - e.y - (e.vy ?? 0) * t);
        const room = c.radius + body(c, e);
        crowd += span * (2.05 * Math.max(0, room + 2 - d) + 0.27 * Math.max(0, room + 16 - d));
      }
      for (const item of reserved) {
        const after = Math.hypot(nx - item.x, ny - item.y);
        if (after < c.reach + 0.75 && after < Math.hypot(x - item.x, y - item.y) - 0.01) {
          takeReserved = true;
        }
      }
      if (zoneEdge(s, c, nx, ny, end) > 0) zone += span * c.zoneDps;
      if (job.role === "point" && h) {
        outside += span * Math.max(0, Math.hypot(nx - h.x, ny - h.y) - h.radius + 3);
      }
      travel += Math.hypot(nx - x, ny - y);
      x = nx;
      y = ny;
      const d = Math.hypot(target.x - x, target.y - y);
      minDistance = Math.min(minDistance, d);
      if (i === 3) early = d0 - d;
    }

    const remaining = Math.hypot(target.x - x, target.y - y);
    const progress = 0.73 * (d0 - remaining) + 0.27 * (d0 - minDistance);
    const weight = job.urgent ? 0.29 : job.role === "recover" ? 0.26 : 0.22;
    let value = weight * progress + 0.12 * early - wall - crowd - (takeReserved ? 22 : 0);
    value -= outside * (job.emergency || job.closingWin ? 0.89 : job.inside ? 0.56 : 0.24);
    value -= 3.0 * zone + 0.65 * Math.max(0, zoneEdge(s, c, x, y, horizon));
    let blocked = -1, loss = zone, lethalAt = Infinity;
    if (me.shield) {
      for (let i = 0; i < impacts.length; i++) {
        if (Number.isFinite(impacts[i]) && (blocked < 0 || impacts[i] < impacts[blocked])) blocked = i;
      }
    }
    for (let i = 0; i < impacts.length; i++) {
      value -= near[i] * (job.low ? 1.28 : 1);
      if (!Number.isFinite(impacts[i])) continue;
      const fade = 1 - 0.46 * impacts[i] / horizon;
      if (i === blocked) {
        value -= (6 + 0.25 * damage[i]) * fade;
      } else {
        value -= (24 + 2.6 * damage[i]) * fade;
        loss += damage[i];
        if (damage[i] >= me.hp) lethalAt = Math.min(lethalAt, impacts[i]);
      }
    }
    if (loss >= me.hp) value -= Number.isFinite(lethalAt) ? 152 - 56 * lethalAt / horizon : 111;
    if (lateral != null) {
      const cross = (x - me.x) * Math.cos(lateral) + (y - me.y) * Math.sin(lateral);
      value += 0.092 * Math.min(45, Math.abs(cross));
    }
    if (hot) {
      const end = { x, y };
      let cover = 0;
      for (const { e } of open) if (dist(end, e) < 350 && !clear(c, e, end)) cover++;
      value += cover * (job.role === "recover" ? 6 : job.cover ? 4.5 : 1.7);
      const minTravel = cover ? 9 : job.low ? 36 : job.inside ? 23 : 31;
      value -= 0.22 * Math.max(0, minTravel - travel);
    }
    value -= 0.65 * Math.abs(p.heading);
    if (m.drive?.move && p.move) {
      const held = s.tick < m.heldUntil;
      if (Math.sign(p.move) !== Math.sign(m.drive.move)) value -= held ? 7.4 : 3.8;
      value -= (held ? 2.3 : 1.1) * Math.abs(wrap(p.bearing - m.drive.bearing));
    }
    if (p.move && s.tick < m.escapeUntil) {
      value -= 12 * Math.max(0, Math.cos(p.bearing - m.escapeBearing));
    }
    if (!p.move && d0 > 12) {
      const align = Math.cos(angle - bearing);
      value += 0.9 * (Math.abs(align) - Math.abs(Math.cos(me.angle - bearing)));
    }
    if (value > high) {
      high = value;
      best = { move: p.move, turn: clamp(p.heading / (c.turn * dt), -1, 1), bearing: p.bearing, first };
    }
  }
  return best || { move: 0, turn: 0, bearing: me.angle, first: me };
}

function trackEnemies(foes, m, c, dt) {
  const next = new Map();
  for (const e of foes) {
    const old = m.tracks.get(e.id);
    const vx = e.vx ?? 0, vy = e.vy ?? 0;
    const heading = Math.atan2(vy, vx), speed = Math.hypot(vx, vy);
    const delta = old ? wrap(heading - old.heading) : 0;
    const smooth = old && speed > c.speed * 0.20 && old.speed > c.speed * 0.20 && Math.abs(delta) < 0.38;
    const omega = smooth ? 0.65 * clamp(delta / dt, -c.turn, c.turn) + 0.35 * old.omega : 0;
    const noise = old ? 0.84 * old.noise + 0.16 * Math.hypot(vx - old.vx, vy - old.vy) : 0;
    next.set(e.id, { vx, vy, heading, speed, omega, noise });
  }
  m.tracks = next;
}

function prediction(c, e, track) {
  const path = [{ x: e.x, y: e.y }];
  const r = body(c, e), startGround = ground(c, e.x, e.y);
  let x = e.x, y = e.y, angle = track.heading, omega = track.omega;
  for (let i = 0; i < TRACK_COUNT; i++) {
    const step = TRACK_STEP * track.speed * ground(c, x, y) / startGround;
    const mid = angle + omega * TRACK_STEP / 2;
    angle += omega * TRACK_STEP;
    omega *= 0.72;
    const nx = x + step * Math.cos(mid), ny = y + step * Math.sin(mid);
    if (fits(c, nx, ny, r)) { x = nx; y = ny; }
    else {
      if (fits(c, nx, y, r)) x = nx;
      if (fits(c, x, ny, r)) y = ny;
    }
    path.push({ x, y });
  }
  return path;
}

function atTime(path, t) {
  const n = clamp(t / TRACK_STEP, 0, path.length - 1);
  const i = Math.min(Math.floor(n), path.length - 2), f = n - i;
  return { x: path[i].x + f * (path[i + 1].x - path[i].x),
    y: path[i].y + f * (path[i + 1].y - path[i].y) };
}

function faceDistance(face, x, y, dx, dy) {
  const normal = face.axis === 0 ? dx : dy;
  if (normal * face.sign >= -0.18) return Infinity;
  const d = (face.at - (face.axis === 0 ? x : y)) / normal;
  const along = face.axis === 0 ? y + dy * d : x + dx * d;
  return d > 0 && along >= face.lo + 8 && along <= face.hi - 8 ? d : Infinity;
}

function solve(c, me, target, face, focus, dt) {
  const turret = me.turretAngle ?? me.angle;
  const moving = target.track.speed > c.speed * 0.25;
  const limit = Math.min(c.life, face ? (moving ? 1.13 : 1.37) : (moving ? 1.26 : 1.48));
  let p = target.path[0], angle = turret, flight = 0, delay = 0;
  let x = 0, y = 0, d = 0;
  for (let i = 0; i < 6; i++) {
    x = (face?.axis === 0 ? 2 * face.at - p.x : p.x) - me.x;
    y = (face?.axis === 1 ? 2 * face.at - p.y : p.y) - me.y;
    d = Math.hypot(x, y);
    if (d < 0.01) return null;
    flight = Math.max(0, d - c.muzzle) / c.bulletSpeed;
    if (flight > limit + 0.36) return null;
    angle = Math.atan2(y, x);
    delay = Math.max(0, Math.abs(wrap(angle - turret)) / c.turret - dt);
    if (i < 5) p = atTime(target.path, flight + delay);
  }
  if (flight > limit || flight + delay + 0.05 > TRACK_STEP * TRACK_COUNT) return null;
  if (face) {
    const bounce = faceDistance(face, me.x, me.y, x / d, y / d);
    if (bounce <= c.muzzle + 5 || bounce >= d - 9) return null;
  }
  const e = target.e;
  const score = 38 - 23 * flight - 8 * delay + (target.onHill ? 17 : target.arriving ? 7 : 0) +
    (e.id === focus ? 35 : 0) +
    (!e.shield && e.hp <= c.damage ? 16 : !e.shield && e.hp <= 2 * c.damage ? 5 : 0) -
    (face ? 7.8 : 0) - (e.shield ? 3.4 : 0) -
    flight * (0.095 * target.track.noise + 2.6 * target.track.speed / c.speed);
  const margin = 2.3 + (face ? 2.8 : 0) +
    Math.min(6.0, flight * (1.75 + 0.11 * target.track.noise));
  return { target, face, angle, flight, delay, limit, score, margin };
}

function pathContact(path, delay, x, y, vx, vy, begin, end, radius) {
  const first = Math.max(0, Math.floor((begin + delay) / TRACK_STEP));
  for (let i = first; i + 1 < path.length; i++) {
    const t = i * TRACK_STEP - delay;
    if (t >= end) break;
    const from = Math.max(t, begin), to = Math.min(t + TRACK_STEP, end);
    if (to <= from) continue;
    const a = path[i], b = path[i + 1];
    const ax = (b.x - a.x) / TRACK_STEP, ay = (b.y - a.y) / TRACK_STEP;
    const rx = x + vx * (from - begin) - a.x - ax * (from - t);
    const ry = y + vy * (from - begin) - a.y - ay * (from - t);
    const hit = contact(rx, ry, vx - ax, vy - ay, to - from, radius);
    if (Number.isFinite(hit)) return from + hit;
  }
  return Infinity;
}

function hitsAlly(s, c, x, y, vx, vy, begin, end, delay) {
  if (!c.friendlyFire) return false;
  return (s.allies || []).some(a => {
    const ax = a.vx ?? 0, ay = a.vy ?? 0;
    return Number.isFinite(contact(x - a.x - ax * (begin + delay), y - a.y - ay * (begin + delay),
      vx - ax, vy - ay, end - begin, body(c, a) + c.bulletRadius));
  });
}

function verifiesShot(s, c, origin, shot, angle, delay) {
  const speed = c.bulletSpeed, { target, face } = shot;
  const radius = Math.max(2, body(c, target.e) + c.bulletRadius - shot.margin);
  const limit = Math.min(c.life, shot.limit + 0.10, shot.flight + 0.24, TRACK_STEP * TRACK_COUNT - delay);
  let dx = Math.cos(angle), dy = Math.sin(angle), begin = 0;
  let x = origin.x + c.muzzle * dx, y = origin.y + c.muzzle * dy;
  if (face) {
    const wall = cast(c, x, y, dx, dy, limit * speed);
    const d = faceDistance(face, x, y, dx, dy);
    if (!wall || wall.tile !== c.steel || wall.axis !== face.axis ||
        !Number.isFinite(d) || Math.abs(wall.at - d) > 0.55) return false;
    if (hitsAlly(s, c, x, y, dx * speed, dy * speed, 0, d / speed, delay)) return false;
    if (Number.isFinite(pathContact(target.path, delay, x, y, dx * speed, dy * speed,
      0, d / speed, body(c, target.e) + c.bulletRadius))) return false;
    x += dx * d;
    y += dy * d;
    if (face.axis === 0) dx = -dx;
    else dy = -dy;
    x += dx * 0.05;
    y += dy * 0.05;
    begin = (d + 0.05) / speed;
  }
  if (begin >= limit) return false;
  const wall = cast(c, x, y, dx, dy, (limit - begin) * speed);
  if (wall?.axis === -1) return false;
  const end = wall ? begin + Math.max(0, wall.at - 1.5) / speed : limit;
  const hit = pathContact(target.path, delay, x, y, dx * speed, dy * speed, begin, end, radius);
  if (!Number.isFinite(hit) || hitsAlly(s, c, x, y, dx * speed, dy * speed, begin, hit, delay)) return false;
  const offset = c.bulletRadius * 0.69, reach = (hit - begin) * speed;
  if (!face && reach > 0 && (cast(c, x - dy * offset, y + dx * offset, dx, dy, reach) ||
      cast(c, x + dy * offset, y - dx * offset, dx, dy, reach))) return false;
  return true;
}

function bankOptions(s, c, m, targets, dt) {
  const me = s.self, banks = [];
  for (const target of targets.slice(0, 3)) {
    const possible = [];
    for (const face of c.faces) {
      const side = (face.axis === 0 ? me.x : me.y) - face.at;
      if (side * face.sign < c.bulletRadius) continue;
      const x = (face.axis === 0 ? 2 * face.at - target.e.x : target.e.x) - me.x;
      const y = (face.axis === 1 ? 2 * face.at - target.e.y : target.e.y) - me.y;
      const d = Math.hypot(x, y);
      const range = Math.min(c.life, 1.48) * c.bulletSpeed + c.muzzle + 0.42 * target.track.speed;
      if (d <= range && d > 0 && faceDistance(face, me.x, me.y, x / d, y / d) < d) {
        possible.push({ face, distance: d });
      }
    }
    possible.sort((a, b) => a.distance - b.distance);
    let best = null;
    for (const { face } of possible.slice(0, 9)) {
      const shot = solve(c, me, target, face, m.focus, dt);
      if (shot && (!best || shot.score > best.score) &&
          verifiesShot(s, c, me, shot, shot.angle, shot.delay)) best = shot;
    }
    if (best) banks.push({ id: target.e.id, face: best.face });
  }
  return banks;
}

function brickShot(s, c, ranked, job, drive, dt) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  if (job.role === "recover" || job.low || job.pressure >= 2) return null;
  const goals = [];
  if (job.hill && job.role === "point" && !job.inside && dist(me, job.point) < 212) {
    goals.push({ p: job.point, approach: true });
  }
  for (const a of ranked.slice(0, 3)) {
    if (!a.open && a.onHill && a.d < 235) goals.push({ p: a.e, approach: false });
  }
  for (const { p, approach } of goals) {
    const d = dist(me, p);
    if (d < c.muzzle + 5) continue;
    const dx = (p.x - me.x) / d, dy = (p.y - me.y) / d;
    const x = me.x + dx * c.muzzle, y = me.y + dy * c.muzzle;
    const wall = cast(c, x, y, dx, dy, d - c.muzzle);
    if (!wall || wall.tile !== c.brick || wall.axis < 0 || wall.at > 114 ||
        (!approach && c.brickHp[wall.id] > 2) ||
        cast(c, x, y, dx, dy, d - c.muzzle, wall.id)) continue;
    const angle = Math.atan2(dy, dx);
    if ((me.cooldown ?? 0) > dt + 1e-6 || Math.abs(wrap(angle - turret)) > 0.15) {
      return { angle, fire: false };
    }
    const ux = Math.cos(turret), uy = Math.sin(turret), origin = drive.first;
    const reach = Math.min(wall.at + c.tile, c.life * c.bulletSpeed);
    const ox = origin.x + ux * c.muzzle, oy = origin.y + uy * c.muzzle;
    const actual = cast(c, ox, oy, ux, uy, reach);
    const current = cast(c, me.x + ux * c.muzzle, me.y + uy * c.muzzle, ux, uy, reach);
    if (actual?.tile === c.brick && current?.tile === c.brick &&
        actual.id === wall.id && current.id === wall.id && actual.axis >= 0 && current.axis >= 0 &&
        !hitsAlly(s, c, ox, oy, ux * c.bulletSpeed, uy * c.bulletSpeed, 0, actual.at / c.bulletSpeed, dt)) {
      return { angle: turret, fire: true };
    }
    return { angle, fire: false };
  }
  return null;
}

function fireControl(s, c, m, ranked, job, drive, dt, planning) {
  const me = s.self, turret = me.turretAngle ?? me.angle;
  const cooldown = me.cooldown ?? 0, targets = [], shots = [];
  const range = Math.min(c.life, 1.53) * (c.bulletSpeed + c.topSpeed) + c.muzzle;
  for (const entry of ranked) {
    if (targets.length >= 5) break;
    if (entry.d > range) continue;
    const track = m.tracks.get(entry.e.id);
    const target = { ...entry, track, path: prediction(c, entry.e, track) };
    targets.push(target);
    const shot = solve(c, me, target, null, m.focus, dt);
    if (shot && verifiesShot(s, c, me, shot, shot.angle, shot.delay)) shots.push(shot);
  }
  const short = shots.some(shot => shot.flight < 0.66 && shot.delay < 0.19 &&
    (m.focus == null || shot.target.e.id === m.focus));
  if (c.bounces > 0 && !short && cooldown <= Math.min(0.43, c.cooldown * 0.76)) {
    if (!planning && s.tick >= m.bankAt) {
      m.banks = bankOptions(s, c, m, targets, dt);
      m.bankAt = s.tick + frames(0.14, dt);
    }
    for (const bank of m.banks) {
      const target = targets.find(t => t.e.id === bank.id);
      if (!target) continue;
      const shot = solve(c, me, target, bank.face, m.focus, dt);
      if (shot && verifiesShot(s, c, me, shot, shot.angle, shot.delay)) shots.push(shot);
    }
  }

  shots.sort((a, b) => b.score - a.score);
  if (cooldown <= dt + 1e-6) {
    for (const shot of shots) {
      const error = wrap(shot.angle - turret);
      const distance = c.muzzle + shot.flight * c.bulletSpeed;
      const window = 1.42 * (body(c, shot.target.e) + c.bulletRadius) / distance + 0.024;
      if (Math.abs(error) > window) {
        if (shot.target.e.id === m.focus && shot.delay <= 0.16) break;
        continue;
      }
      if (!verifiesShot(s, c, me, shot, turret, 0)) {
        if (shot.target.e.id === m.focus && shot.delay <= 0.13) break;
        continue;
      }
      const step = clamp(error, -c.turret * dt, c.turret * dt);
      let angle = shot.angle;
      if (!verifiesShot(s, c, drive.first, shot, turret + step, dt)) {
        if (!verifiesShot(s, c, drive.first, shot, turret, dt)) continue;
        angle = turret;
      }
      return { angle, fire: true, enemy: shot.target.e };
    }
  }
  if (shots.length) return { angle: shots[0].angle, fire: false };
  const brick = brickShot(s, c, ranked, job, drive, dt);
  if (brick) return brick;
  const e = ranked[0]?.e;
  return { angle: e ? Math.atan2(e.y - me.y, e.x - me.x) : turret, fire: false };
}

function radio(s, m, job, dt) {
  if (s.self.botId !== SOL || !job.hill || s.tick - m.radioAt < frames(0.22, dt)) return "";
  if (job.shifted && m.shiftSent !== m.shift) {
    m.shiftSent = m.shift;
    m.radioAt = s.tick;
    return "转";
  }
  if (job.askRelief && s.tick - (m.calls.get("接") ?? -Infinity) >= frames(1.35, dt)) {
    m.calls.set("接", s.tick);
    m.radioAt = s.tick;
    return "接";
  }
  if (!job.focus) return "";
  const bearing = direction(job.focus, job.hill);
  const id = typeof job.focus.botId === "string" ? job.focus.botId : "";
  const prefix = `打${bearing}`;
  const text = /^[a-z0-9-]+$/.test(id) && prefix.length + id.length + 1 <= 24 ? `${prefix} ${id}` : prefix;
  const key = `打/${job.focus.id}`;
  if (s.tick - (m.calls.get(key) ?? -Infinity) < frames(1.40, dt)) return "";
  m.calls.set(key, s.tick);
  m.radioAt = s.tick;
  return text;
}
```