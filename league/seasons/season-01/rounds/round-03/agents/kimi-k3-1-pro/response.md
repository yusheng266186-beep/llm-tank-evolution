## 复盘与思考

这轮最关键的问题不是反弹算得少，而是**低速转向让自己成了固定靶**：105 发仅命中 12 发、0 击杀；致死快照里大量出现 `move:0.24` 配合满转向，对应速度只有 25.2px/s，同时长期 `fire:false`。另外 71.63 点圈伤占总受伤约 16%，说明避险时仍会偏离安全区。

下一版做三项调整：

- 正常交战保持满速，倒车只用于实测坐标确认的卡墙脱困；候选方向直接模拟底盘转向后的轨迹，不再靠低速原地换向。
- 下轮反弹仅 1 次且没有增伤，取消复杂反弹搜弹，优先对泰坦的大体积目标做直射提前量；被砖墙挡住时才顺便破墙。
- 按当前排名主要打联军：保持约 275px 绕行输出，决赛圈缩短半径但不停火；移动评分同时检查未来安全区、来弹和与泰坦距离。泰坦分支则主动追击残血并利用中心圈。

下轮重点看：每局是否都对泰坦造成有效伤害、直射命中率、平均速度、圈伤，以及是否还出现低速满转向后挨打。

## 战术笔记

- 上轮实测：105 发命中 12 发，命中率 11.43%，0 杀；圈伤 71.63，总受伤 440。
- 主要败因是反复低速转向与停火，不是卡墙；正常移动保持满速，禁止把 0.24 倍油门当转向手段。
- 脱困只依据 45 帧实际坐标位移，持续 18 帧，冷却 120 帧。
- Boss 轮以联军为主：直射泰坦、约 275px 环绕、先确保有效伤害，再争取存活和收尾。
- 反弹只剩 1 次且无增伤，不专门搜索反弹弹道；直线被砖墙挡住可破墙，被钢墙挡住则换位。
- 来弹规避预演约 1 秒，包含一次反弹和砖墙吸收；避险不能驶入未来安全区外。
- 最小圈阶段继续移动和开火，不机械后退，不在泰坦脚下停车。
- 赛后核对有效伤害、命中率、均速、圈伤及致死前油门。

## 赛后发言

Astra 的两炮我记着。这轮不跟墙较劲，满速绕泰坦，先打出伤害再争收尾。

```javascript
function think(state, memory) {
  "use strict";

  const m = memory || {};
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };

  const tick = state.tick | 0;
  if (m.rulesVersion !== state.rulesVersion) {
    m.rulesVersion = state.rulesVersion;
    m.path = null;
    m.pathTick = -999;
    m.pathGoal = -1;
    m.lastMotionAngle = undefined;
    m.unstickUntil = 0;
    m.unstickCooldownUntil = 0;
    m.stuckCheckTick = undefined;
  }

  const arena = state.arena || {};
  const rules = state.rules || {};
  const constants = state.constants || {};
  const config = state.modeConfig || {};
  const tiles = arena.tiles || {};

  const grid = arena.grid || [];
  const durability = arena.durability || [];
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const T = arena.tileSize || 40;
  const cols = arena.cols || 28;
  const rows = arena.rows || 18;

  const R = self.radius || constants.tankRadius || 18;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpeed = rules.bulletSpeed || 360;
  const turnRate = constants.chassisTurnRate || 3.8;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;
  const zoneMin = constants.zoneMinRadius || 55;
  const shrinkRate = config.zoneShrinkRate !== undefined
    ? config.zoneShrinkRate
    : 10;
  const mudScale = tiles.mudSpeedScale !== undefined
    ? tiles.mudSpeedScale
    : 0.55;
  const boostScale = tiles.boostSpeedScale !== undefined
    ? tiles.boostSpeedScale
    : 1.45;

  const enemies = (state.enemies || []).filter(e => e && e.hp > 0);
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {
    active: false,
    x: W / 2,
    y: H / 2,
    radius: 9999
  };

  const isBoss = self.role === "boss" || self.team === "boss";
  const PI2 = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function angleDiff(a, b) {
    return normAngle(a - b);
  }

  function distXY(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function distance(a, b) {
    return distXY(a.x, a.y, b.x, b.y);
  }

  function tileAt(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return 1;
    return grid[cy] && grid[cy][cx] !== undefined ? grid[cy][cx] : 0;
  }

  function cellSolid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return true;
    const tile = tileAt(cx, cy);
    if (tile === 1) return true;
    if (tile === 2) {
      const row = durability[cy];
      if (row && row[cx] !== undefined) return row[cx] > 0;
      return true;
    }
    return false;
  }

  function terrainAt(x, y) {
    return tileAt(Math.floor(x / T), Math.floor(y / T));
  }

  function blocked(x, y, radius) {
    if (x - radius < 0 || y - radius < 0 ||
        x + radius > W || y + radius > H) return true;

    const x0 = Math.floor((x - radius) / T);
    const x1 = Math.floor((x + radius) / T);
    const y0 = Math.floor((y - radius) / T);
    const y1 = Math.floor((y + radius) / T);

    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!cellSolid(cx, cy)) continue;
        const left = cx * T;
        const top = cy * T;
        const qx = clamp(x, left, left + T);
        const qy = clamp(y, top, top + T);
        const dx = x - qx;
        const dy = y - qy;
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  function clearLine(x1, y1, x2, y2, radius) {
    const d = distXY(x1, y1, x2, y2);
    const steps = Math.max(1, Math.ceil(d / 7));
    for (let i = 1; i <= steps; i++) {
      const q = i / steps;
      if (blocked(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, radius)) {
        return false;
      }
    }
    return true;
  }

  let hash = 0;
  const idText = String(self.botId !== undefined ? self.botId : self.id);
  for (let i = 0; i < idText.length; i++) {
    hash = ((hash * 31) + idText.charCodeAt(i)) | 0;
  }
  const orbitSign = (hash & 1) ? 1 : -1;
  const phase = ((hash >>> 0) % 628) / 100;

  const ordered = enemies.slice().sort((a, b) => {
    const sa = distance(self, a) + a.hp * (isBoss ? 0.7 : 0.05);
    const sb = distance(self, b) + b.hp * (isBoss ? 0.7 : 0.05);
    return sa - sb;
  });
  const target = ordered.length ? ordered[0] : null;
  const boss = isBoss ? null : enemies.find(e => e.role === "boss") || target;

  const zoneDistance = distXY(self.x, self.y, zone.x, zone.y);
  const futureZoneRadius = zone.active
    ? Math.max(zoneMin, zone.radius - shrinkRate * 1.1)
    : 9999;
  const finalPhase = zone.active && zone.radius < 150;
  const zoneUrgent = zone.active &&
    (zoneDistance > zone.radius - R - 12 ||
     zoneDistance > futureZoneRadius - R - 20);

  let goal = null;

  if (zoneUrgent) {
    goal = { x: zone.x, y: zone.y };
  } else {
    let bestPickupScore = 0;

    for (const p of pickups) {
      const d = distance(self, p);
      if (d > 430) continue;
      if (zone.active &&
          distXY(p.x, p.y, zone.x, zone.y) > futureZoneRadius - R - 8) {
        continue;
      }

      let score = 0;
      if (p.type === "heal") {
        const threshold = isBoss ? 0.92 : 0.78;
        if (self.hp < self.maxHp * threshold) {
          score = 250 + (self.maxHp - self.hp) * (isBoss ? 0.35 : 2.2)
            - d * 0.65;
          if (!isBoss && self.hp < 35) score += 180;
        }
      } else if (p.type === "shield" && !self.shield) {
        score = (isBoss ? 130 : 220) - d * 0.55;
      } else if (p.type === "rapid" && !self.rapid) {
        score = (isBoss ? 260 : 190) - d * 0.5;
      }

      if (!isBoss && boss) {
        const bossDistance = distance(boss, p);
        if (bossDistance < 165) score -= 330;
        else if (bossDistance < 230) score -= 90;
      }

      if (score > bestPickupScore) {
        bestPickupScore = score;
        goal = { x: p.x, y: p.y };
      }
    }
  }

  if (!goal && target) {
    const d = Math.max(1, distance(self, target));
    const rx = (self.x - target.x) / d;
    const ry = (self.y - target.y) / d;

    if (isBoss) {
      if (d > 225 && !finalPhase) {
        goal = {
          x: target.x + (target.vx || 0) * 0.35,
          y: target.y + (target.vy || 0) * 0.35
        };
      } else {
        const desired = finalPhase ? 48 : 145;
        const radial = clamp(desired - d, -80, 110);
        const tangent = finalPhase ? 38 : 92;
        goal = {
          x: self.x + rx * radial - ry * orbitSign * tangent,
          y: self.y + ry * radial + rx * orbitSign * tangent
        };
      }
    } else {
      let desired = self.hp < 35 ? 325 : 275;
      if (finalPhase) {
        desired = clamp(zone.radius * 0.82, 52, 105);
      }

      if (d > 445 && !finalPhase) {
        goal = {
          x: target.x + (target.vx || 0) * 0.3,
          y: target.y + (target.vy || 0) * 0.3
        };
      } else {
        const radial = clamp(desired - d, -105, 115);
        const tangent = finalPhase ? 48 : 112;
        goal = {
          x: self.x + rx * radial - ry * orbitSign * tangent,
          y: self.y + ry * radial + rx * orbitSign * tangent
        };
      }
    }
  }

  if (!goal) {
    const offset = clamp(zone.radius * 0.15, 0, 80);
    goal = {
      x: zone.x + Math.cos(phase + tick * 0.002) * offset,
      y: zone.y + Math.sin(phase + tick * 0.002) * offset
    };
  }

  goal.x = clamp(goal.x, R + 3, W - R - 3);
  goal.y = clamp(goal.y, R + 3, H - R - 3);

  if (zone.active) {
    const dx = goal.x - zone.x;
    const dy = goal.y - zone.y;
    const d = Math.hypot(dx, dy);
    const allowed = Math.max(0, futureZoneRadius - R - 8);
    if (d > allowed && d > 0) {
      goal.x = zone.x + dx / d * allowed;
      goal.y = zone.y + dy / d * allowed;
    }
  }

  function nearestFreeCell(x, y) {
    const cx = clamp(Math.floor(x / T), 0, cols - 1);
    const cy = clamp(Math.floor(y / T), 0, rows - 1);
    if (!cellSolid(cx, cy)) return { x: cx, y: cy };

    for (let r = 1; r <= 6; r++) {
      for (let yy = cy - r; yy <= cy + r; yy++) {
        for (let xx = cx - r; xx <= cx + r; xx++) {
          if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
          if (!cellSolid(xx, yy)) return { x: xx, y: yy };
        }
      }
    }
    return null;
  }

  function findPath() {
    const start = nearestFreeCell(self.x, self.y);
    const end = nearestFreeCell(goal.x, goal.y);
    if (!start || !end) return null;

    const count = cols * rows;
    const startIndex = start.y * cols + start.x;
    const endIndex = end.y * cols + end.x;
    if (startIndex === endIndex) return [{ x: goal.x, y: goal.y }];

    const previous = new Int16Array(count);
    previous.fill(-2);
    previous[startIndex] = -1;

    const queue = new Int16Array(count);
    let head = 0;
    let tail = 0;
    queue[tail++] = startIndex;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    while (head < tail && previous[endIndex] === -2) {
      const index = queue[head++];
      const cx = index % cols;
      const cy = Math.floor(index / cols);

      for (const dir of dirs) {
        const nx = cx + dir[0];
        const ny = cy + dir[1];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const ni = ny * cols + nx;
        if (previous[ni] !== -2 || cellSolid(nx, ny)) continue;
        previous[ni] = index;
        queue[tail++] = ni;
      }
    }

    if (previous[endIndex] === -2) return null;

    const path = [];
    let at = endIndex;
    while (at !== -1) {
      path.push({
        x: (at % cols) * T + T / 2,
        y: Math.floor(at / cols) * T + T / 2
      });
      at = previous[at];
    }
    path.reverse();

    if (!blocked(goal.x, goal.y, R)) {
      path[path.length - 1] = { x: goal.x, y: goal.y };
    }
    return path;
  }

  let moveTarget = goal;

  if (clearLine(self.x, self.y, goal.x, goal.y, R)) {
    m.path = null;
    m.pathGoal = -1;
  } else {
    const endCell = nearestFreeCell(goal.x, goal.y);
    const goalIndex = endCell ? endCell.y * cols + endCell.x : -1;

    if (!m.path || tick - (m.pathTick || 0) > 12 ||
        m.pathGoal !== goalIndex) {
      m.path = findPath();
      m.pathIndex = 1;
      m.pathTick = tick;
      m.pathGoal = goalIndex;
    }

    if (m.path && m.path.length) {
      while (m.pathIndex < m.path.length &&
             distance(self, m.path[m.pathIndex]) < 23) {
        m.pathIndex++;
      }

      if (m.pathIndex >= m.path.length) {
        moveTarget = goal;
      } else {
        let chosen = m.pathIndex;
        const last = Math.min(m.path.length - 1, m.pathIndex + 4);
        for (let i = last; i >= m.pathIndex; i--) {
          if (clearLine(self.x, self.y, m.path[i].x, m.path[i].y, R)) {
            chosen = i;
            break;
          }
        }
        moveTarget = m.path[chosen];
      }
    }
  }

  function predictBullet(b) {
    const points = [{ t: 0, x: b.x, y: b.y }];
    let x = b.x;
    let y = b.y;
    let vx = b.vx;
    let vy = b.vy;
    let count = b.bounces || 0;
    const allowed = b.maxBounces !== undefined ? b.maxBounces : maxBounces;
    const remaining = b.life > 0 ? Math.min(1.05, b.life) : 1.05;
    const dt = 1 / 30;
    let time = 0;

    for (let i = 0; i < 32 && time < remaining; i++) {
      const nx = x + vx * dt;
      const ny = y + vy * dt;
      const oldCx = Math.floor(x / T);
      const oldCy = Math.floor(y / T);
      const newCx = Math.floor(nx / T);
      const newCy = Math.floor(ny / T);

      let reflectX = nx < 3 || nx > W - 3;
      let reflectY = ny < 3 || ny > H - 3;
      let wall = reflectX || reflectY;
      let brick = false;

      if (!wall && cellSolid(newCx, newCy)) {
        if (tileAt(newCx, newCy) === 2) {
          brick = true;
        } else {
          wall = true;
          reflectX = newCx !== oldCx;
          reflectY = newCy !== oldCy;
          if (!reflectX && !reflectY) {
            if (Math.abs(vx) > Math.abs(vy)) reflectX = true;
            else reflectY = true;
          }
        }
      }

      time += dt;
      if (brick) break;

      if (wall) {
        count++;
        if (count > allowed) break;
        if (reflectX) vx = -vx;
        if (reflectY) vy = -vy;
      } else {
        x = nx;
        y = ny;
      }
      points.push({ t: time, x, y });
    }
    return points;
  }

  const hostileBullets = bullets.filter(b => {
    if (b.owner === self.id) return false;
    if (self.team !== undefined && b.team === self.team &&
        rules.friendlyFire === false) return false;
    return distXY(b.x, b.y, self.x, self.y) < 780;
  }).sort((a, b) => {
    return distXY(a.x, a.y, self.x, self.y) -
      distXY(b.x, b.y, self.x, self.y);
  }).slice(0, 18);

  const threats = hostileBullets.map(predictBullet);

  const desiredAngle = Math.atan2(
    moveTarget.y - self.y,
    moveTarget.x - self.x
  );
  const currentGoalDistance = distance(self, moveTarget);
  const offsets = [
    0, 0.35, -0.35, 0.7, -0.7,
    1.05, -1.05, 1.45, -1.45,
    2.0, -2.0, Math.PI
  ];

  let bestScore = -Infinity;
  let bestMotionAngle = desiredAngle;

  for (const offset of offsets) {
    const motionAngle = normAngle(desiredAngle + offset);
    let heading = self.angle;
    let x = self.x;
    let y = self.y;
    let collision = false;
    const samples = [{ t: 0, x, y }];

    for (let k = 1; k <= 10; k++) {
      const dt = 0.1;
      heading = normAngle(heading + clamp(
        angleDiff(motionAngle, heading),
        -turnRate * dt,
        turnRate * dt
      ));

      const terrain = terrainAt(x, y);
      let scale = 1;
      if (terrain === 3) scale = mudScale;
      else if (terrain === 4) scale = boostScale;

      const nx = x + Math.cos(heading) * tankSpeed * scale * dt;
      const ny = y + Math.sin(heading) * tankSpeed * scale * dt;
      if (blocked(nx, ny, R + 0.5)) {
        collision = true;
        break;
      }
      x = nx;
      y = ny;
      samples.push({ t: k * dt, x, y });
    }

    if (collision) continue;

    const finalSample = samples[samples.length - 1];
    const goalDistance = distXY(x, y, moveTarget.x, moveTarget.y);
    let score = (currentGoalDistance - goalDistance) * 3.2;
    score -= Math.abs(offset) * 2.0;
    score -= Math.abs(angleDiff(motionAngle, self.angle)) * 1.4;
    if (offset === 0) score += 2;

    if (m.lastMotionAngle !== undefined) {
      score -= Math.abs(angleDiff(motionAngle, m.lastMotionAngle)) * 4.5;
    }

    const endTerrain = terrainAt(x, y);
    if (endTerrain === 3) score -= 8;
    else if (endTerrain === 4) score += 4;

    if (zone.active) {
      for (const s of samples) {
        const dz = distXY(s.x, s.y, zone.x, zone.y);
        if (dz > zone.radius - R * 0.35) {
          score -= 22000 + (dz - zone.radius + R * 0.35) * 90;
        } else if (dz > futureZoneRadius - R * 0.45) {
          score -= 7500 + (dz - futureZoneRadius + R * 0.45) * 55;
        }
      }
    }

    for (const path of threats) {
      for (const point of path) {
        if (point.t > finalSample.t) continue;
        const raw = point.t / 0.1;
        const i = Math.min(samples.length - 2, Math.floor(raw));
        if (i < 0) continue;
        const q = clamp(raw - i, 0, 1);
        const a = samples[i];
        const b = samples[i + 1];
        const px = a.x + (b.x - a.x) * q;
        const py = a.y + (b.y - a.y) * q;
        const dx = point.x - px;
        const dy = point.y - py;
        const d2 = dx * dx + dy * dy;
        const hitRadius = R + 7;

        if (d2 < hitRadius * hitRadius) {
          score -= 12000 / (0.12 + point.t);
        } else if (d2 < 65 * 65) {
          const d = Math.sqrt(d2);
          score -= (65 - d) * 28 / (0.2 + point.t);
        }
      }
    }

    if (boss) {
      const bd = distXY(x, y, boss.x, boss.y);
      const closeLimit = finalPhase ? 48 : 155;
      if (bd < closeLimit) score -= (closeLimit - bd) * 9;
      else if (!finalPhase && bd < 215) score -= (215 - bd) * 1.4;
      if (bd > 600) score -= (bd - 600) * 0.8;
    } else if (isBoss && target) {
      const td = distXY(x, y, target.x, target.y);
      if (td < 52) score -= (52 - td) * 8;
    }

    for (const a of allies) {
      const ad = distXY(x, y, a.x, a.y);
      if (ad < 58) score -= (58 - ad) * 4;
    }

    const gunCount = Math.min(3, ordered.length);
    for (let i = 0; i < gunCount; i++) {
      const e = ordered[i];
      const d = distXY(x, y, e.x, e.y);
      if (d > 580 || (e.cooldown || 0) > 0.25) continue;
      const enemyAim = Math.atan2(y - e.y, x - e.x);
      const error = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
      if (error < 0.2 && clearLine(e.x, e.y, x, y, 2)) {
        score -= (0.2 - error) * (isBoss ? 90 : 260);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMotionAngle = motionAngle;
    }
  }

  m.lastMotionAngle = bestMotionAngle;
  let move = 1;
  let turn = clamp(angleDiff(bestMotionAngle, self.angle) * 3.4, -1, 1);

  if (tick % 45 === 0) {
    if (m.stuckCheckTick !== undefined &&
        tick - m.stuckCheckTick >= 45 &&
        tick > 120 &&
        tick >= (m.unstickUntil || 0) &&
        tick >= (m.unstickCooldownUntil || 0)) {
      const travel = distXY(
        self.x,
        self.y,
        m.stuckCheckX,
        m.stuckCheckY
      );
      if (travel < 5 && currentGoalDistance > 48) {
        m.unstickUntil = tick + 18;
        m.unstickCooldownUntil = tick + 120;
        m.unstickTurn = orbitSign;
      }
    }
    m.stuckCheckTick = tick;
    m.stuckCheckX = self.x;
    m.stuckCheckY = self.y;
  }

  if (tick < (m.unstickUntil || 0)) {
    move = -0.9;
    turn = 0.65 * (m.unstickTurn || orbitSign);
  }

  function intercept(enemy) {
    const rx = enemy.x - self.x;
    const ry = enemy.y - self.y;
    const tvx = enemy.vx || 0;
    const tvy = enemy.vy || 0;

    const a = tvx * tvx + tvy * tvy - bulletSpeed * bulletSpeed;
    const b = 2 * (rx * tvx + ry * tvy);
    const c = rx * rx + ry * ry;
    let time = -1;

    if (Math.abs(a) < 0.0001) {
      if (Math.abs(b) > 0.0001) time = -c / b;
    } else {
      const discriminant = b * b - 4 * a * c;
      if (discriminant >= 0) {
        const root = Math.sqrt(discriminant);
        const t1 = (-b - root) / (2 * a);
        const t2 = (-b + root) / (2 * a);
        if (t1 > 0.01 && t2 > 0.01) time = Math.min(t1, t2);
        else if (t1 > 0.01) time = t1;
        else if (t2 > 0.01) time = t2;
      }
    }

    if (!(time > 0)) time = Math.sqrt(c) / bulletSpeed;
    time = Math.min(time, 3.5);

    const tx = enemy.x + tvx * time;
    const ty = enemy.y + tvy * time;
    return {
      angle: Math.atan2(ty - self.y, tx - self.x),
      time,
      distance: distXY(self.x, self.y, tx, ty)
    };
  }

  function traceShot(angle, shotDistance) {
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    const mx = self.x + cs * (R + 2);
    const my = self.y + sn * (R + 2);
    const end = Math.max(0, shotDistance - 8);

    for (let d = 0; d <= end; d += 4) {
      const x = mx + cs * d;
      const y = my + sn * d;
      if (blocked(x, y, 2.6)) {
        const brick = tileAt(Math.floor(x / T), Math.floor(y / T)) === 2;
        return { clear: false, brick };
      }
    }
    return { clear: true, brick: false };
  }

  let solution = null;
  let brickSolution = null;
  let bestShotScore = Infinity;
  let bestBrickScore = Infinity;

  for (const e of ordered) {
    const shot = intercept(e);
    if (shot.time > 2.6 || shot.distance > 720) continue;

    const trace = traceShot(shot.angle, shot.distance);
    let score = shot.time + shot.distance * 0.00015;
    score += e.hp * (isBoss ? 0.0012 : 0.00005);
    if (e.hp <= (rules.damage || 14) * 2) score -= 0.3;

    if (trace.clear && score < bestShotScore) {
      bestShotScore = score;
      solution = {
        angle: shot.angle,
        distance: shot.distance,
        target: e,
        brick: false
      };
    } else if (trace.brick && shot.distance < 520 &&
               score < bestBrickScore) {
      bestBrickScore = score;
      brickSolution = {
        angle: shot.angle,
        distance: shot.distance,
        target: e,
        brick: true
      };
    }
  }

  if (!solution && brickSolution) solution = brickSolution;

  let aimAngle = self.turretAngle || self.angle;
  if (target) aimAngle = intercept(target).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const targetRadius = solution.target.radius || 18;
    const d = Math.max(45, solution.distance);
    let tolerance = clamp(
      Math.atan2(targetRadius + 5, d) * 0.9,
      0.025,
      0.14
    );
    if (solution.brick) tolerance = Math.max(tolerance, 0.055);

    const aligned = Math.abs(
      angleDiff(self.turretAngle || 0, aimAngle)
    ) < tolerance;

    fire = aligned && (self.cooldown || 0) <= 0.03;
  }

  const result = { move, turn, aimAngle, fire };
  if (tick === 0) {
    result.say = isBoss ? "中心接应，逐个收尾。" : "满速绕泰坦，先伤后收。";
  }
  return result;
}
```