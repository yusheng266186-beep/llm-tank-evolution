## 复盘与思考

上轮第 5 名、24.56 分，4 杀 4 死，平均只活 28.6 秒；126 发命中 36 发，命中率 28.57%。圈伤为 0、卡墙仅 0.09%，真正的问题不是寻路，而是近距离运动时反复切换前进、倒车和满转向。第 2 局最后 149 帧几乎持续倒车换向，炮火贴身后还长期停火，四局都没进入最终决胜阶段。

这版首先砍掉常态倒车：移动只选前进航向，并增加航向保持奖励；只有坐标确认卡住时才短暂倒车 20 帧，随后进入脱困冷却。来弹威胁会预演钢墙和边界反弹，不再只按直线弹道躲炮。

火控保留直射优先，反弹扩展为最多 3 次，并计入每次反弹 35% 的增伤。候选弹道来自边界镜像和局部角度扫描，每发都必须重新模拟命中才开火，砖墙仍然吸收炮弹，避免拿缓存角度盲射。

下轮重点验证：平均存活能否超过 40 秒、是否还出现连续换向、反弹命中能否从上轮 8 发／100 伤继续提高，同时保持圈伤为 0。若存活仍短，继续简化运动，不优先增加弹道花样。

## 战术笔记

- 上轮实测：圈伤 14 点/秒、缩圈 10px/秒；自身圈伤 0，卡墙不是主要矛盾。
- 主要败因是近战反复前进／倒车／满转向，导致低速挨打并停火。正常移动禁止倒车，脱困只能依据实际坐标位移。
- 脱困限定 20 帧，之后至少 120 帧才能再次触发；不得凭短时速度或 trackDistance 判断卡墙。
- 进圈优先于追敌与拾取，运动评分使用未来约 1 秒的安全区半径。
- 常规交战距离约 230px，低血量适当拉远；最小圈阶段改为近距离绕行，不机械后退。
- 来弹规避预演约 1.1 秒，包含钢墙、边界反弹和砖墙吸收。
- 直射使用二次方程提前量；反弹最多 3 次，每发开火前必须从当前位置重新验证。
- 反弹增伤为每次 35%，但直射命中率优先，不为了增伤刻意绕远弹道。
- 维修包在血量低于 85% 时考虑；护盾、极速提高优先级，但不穿越密集火力拾取。
- 下轮先看存活、致死前移动指令、反弹命中和圈伤，再看总命中率。

## 赛后发言

Helium 两回直弹收我，这轮不再原地换向。三面墙都能借，但每一发先算清再出膛。

```javascript
function think(state, memory) {
  "use strict";

  const m = memory || {};
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };

  const tick = state.tick | 0;
  const version = state.rulesVersion;
  if (m.rulesVersion !== version) {
    m.rulesVersion = version;
    m.path = null;
    m.bankAngles = [];
    m.bankTick = -999;
    m.lastMotionAngle = undefined;
    m.unstickUntil = 0;
  }

  const arena = state.arena || {};
  const rules = state.rules || {};
  const constants = state.constants || {};
  const config = state.modeConfig || {};
  const tileInfo = arena.tiles || {};

  const grid = arena.grid || [];
  const durability = arena.durability || [];
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const T = arena.tileSize || 40;
  const cols = arena.cols || 28;
  const rows = arena.rows || 18;

  const R = constants.tankRadius || self.radius || 18;
  const speed = rules.tankSpeed || 105;
  const bulletSpeed = rules.bulletSpeed || 360;
  const bulletLife = constants.bulletLifeSec || 5;
  const zoneMin = constants.zoneMinRadius || 55;
  const shrinkRate = config.zoneShrinkRate !== undefined
    ? config.zoneShrinkRate
    : 10;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const mudScale = tileInfo.mudSpeedScale !== undefined
    ? tileInfo.mudSpeedScale
    : 0.55;
  const boostScale = tileInfo.boostSpeedScale !== undefined
    ? tileInfo.boostSpeedScale
    : 1.45;

  const enemies = (state.enemies || []).filter(e => e && e.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {
    active: false,
    x: W / 2,
    y: H / 2,
    radius: 9999
  };

  const PI2 = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hypot = Math.hypot;

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function angleDiff(a, b) {
    return normAngle(a - b);
  }

  function distance(a, b) {
    return hypot(a.x - b.x, a.y - b.y);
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
    const d = hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(d / 8));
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

  const orderedEnemies = enemies.slice().sort((a, b) => {
    return distance(self, a) - distance(self, b);
  });
  const nearest = orderedEnemies.length ? orderedEnemies[0] : null;
  const nearestDistance = nearest ? distance(self, nearest) : Infinity;

  const zoneDistance = hypot(self.x - zone.x, self.y - zone.y);
  const futureZoneRadius = zone.active
    ? Math.max(zoneMin, zone.radius - shrinkRate * 1.05)
    : 9999;
  const finalPhase = zone.active && zone.radius < 155;
  const zoneUrgent = zone.active &&
    (zoneDistance > zone.radius - 80 ||
     zoneDistance > futureZoneRadius - 68);

  let goal = null;

  if (zoneUrgent) {
    goal = { x: zone.x, y: zone.y };
  } else {
    let bestPickupScore = 0;

    for (const p of pickups) {
      const d = distance(self, p);
      if (d > 430) continue;
      if (zone.active &&
          hypot(p.x - zone.x, p.y - zone.y) > futureZoneRadius - 32) {
        continue;
      }

      let crowd = 0;
      for (const e of enemies) {
        if (distance(e, p) < 180) crowd++;
      }

      let score = 0;
      if (p.type === "heal" && self.hp < self.maxHp * 0.85) {
        score = 275 + (self.maxHp - self.hp) * 2.7 - d * 0.72;
        if (self.hp < 35) score += 260;
      } else if (p.type === "shield" && !self.shield) {
        score = 245 - d * 0.55;
      } else if (p.type === "rapid" && !self.rapid) {
        score = 185 - d * 0.48;
      }

      score -= crowd * (self.hp < 55 ? 115 : 58);
      if (score > bestPickupScore) {
        bestPickupScore = score;
        goal = { x: p.x, y: p.y };
      }
    }
  }

  if (!goal && nearest) {
    const d = Math.max(1, nearestDistance);

    if (d > 345 && !finalPhase) {
      goal = {
        x: nearest.x + (nearest.vx || 0) * 0.3,
        y: nearest.y + (nearest.vy || 0) * 0.3
      };
    } else {
      const rx = (self.x - nearest.x) / d;
      const ry = (self.y - nearest.y) / d;
      let desiredRange = self.hp < 35 ? 270 : 230;
      if (finalPhase) desiredRange = Math.min(72, zone.radius * 0.62);

      const radialStep = clamp(desiredRange - d, -85, 105);
      const tangent = finalPhase ? 48 : 96;

      goal = {
        x: self.x + rx * radialStep - ry * orbitSign * tangent,
        y: self.y + ry * radialStep + rx * orbitSign * tangent
      };

      let crowded = 0;
      let cx = 0;
      let cy = 0;
      for (const e of enemies) {
        if (distance(self, e) < 240) {
          crowded++;
          cx += e.x;
          cy += e.y;
        }
      }
      if (crowded > 1) {
        cx /= crowded;
        cy /= crowded;
        const cd = Math.max(1, hypot(self.x - cx, self.y - cy));
        goal.x += (self.x - cx) / cd * 80;
        goal.y += (self.y - cy) / cd * 80;
      }
    }
  }

  if (!goal) {
    const offset = clamp(zone.radius * 0.16, 0, 85);
    goal = {
      x: zone.x + Math.cos(phase) * offset,
      y: zone.y + Math.sin(phase) * offset
    };
  }

  goal.x = clamp(goal.x, R + 4, W - R - 4);
  goal.y = clamp(goal.y, R + 4, H - R - 4);

  if (zone.active) {
    const dx = goal.x - zone.x;
    const dy = goal.y - zone.y;
    const d = hypot(dx, dy);
    const margin = finalPhase ? 20 : 44;
    const allowed = Math.max(0, futureZoneRadius - margin);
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

    if (!m.path || tick - (m.pathTick || 0) > 20 ||
        m.pathGoal !== goalIndex) {
      m.path = findPath();
      m.pathIndex = 1;
      m.pathTick = tick;
      m.pathGoal = goalIndex;
    }

    if (m.path && m.path.length) {
      while (m.pathIndex < m.path.length &&
             distance(self, m.path[m.pathIndex]) < 25) {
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
    const remaining = b.life > 0 ? Math.min(1.1, b.life) : 1.1;
    const dt = 1 / 30;
    let time = 0;

    for (let i = 0; i < 34 && time < remaining; i++) {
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
        if (tileAt(newCx, newCy) === 2) brick = true;
        else {
          wall = true;
          reflectX = newCx !== oldCx;
          reflectY = newCy !== oldCy;
          if (!reflectX && !reflectY) reflectX = true;
        }
      }

      if (brick) break;

      if (wall) {
        count++;
        if (count > allowed) break;
        if (reflectX) vx = -vx;
        if (reflectY) vy = -vy;
        continue;
      }

      x = nx;
      y = ny;
      time += dt;
      points.push({ t: time, x, y });
    }
    return points;
  }

  const threats = [];
  for (const b of bullets) {
    if (b.owner === self.id) continue;
    if (self.team !== undefined && b.team === self.team &&
        rules.friendlyFire === false) continue;
    if (hypot(b.x - self.x, b.y - self.y) > 720) continue;
    threats.push(predictBullet(b));
  }

  const terrain = terrainAt(self.x, self.y);
  let terrainScale = 1;
  if (terrain === 3) terrainScale = mudScale;
  if (terrain === 4) terrainScale = boostScale;

  const candidateSpeed = speed * terrainScale;
  const horizon = 0.5;
  const currentGoalDistance = distance(self, moveTarget);
  const desiredAngle = Math.atan2(
    moveTarget.y - self.y,
    moveTarget.x - self.x
  );

  const offsets = [
    0, 0.32, -0.32, 0.68, -0.68,
    1.05, -1.05, 1.5, -1.5,
    2.1, -2.1, Math.PI
  ];

  let bestScore = -Infinity;
  let bestMotionAngle = desiredAngle;
  let foundMotion = false;

  for (const offset of offsets) {
    const motionAngle = normAngle(desiredAngle + offset);
    const cs = Math.cos(motionAngle);
    const sn = Math.sin(motionAngle);
    const turnDifference = angleDiff(motionAngle, self.angle);
    const turnAmount = Math.abs(turnDifference);

    let turnFactor = 1;
    if (turnAmount > 2.2) turnFactor = 0.25;
    else if (turnAmount > 1.2) turnFactor = 0.55;
    else if (turnAmount > 0.6) turnFactor = 0.8;

    const travel = candidateSpeed * horizon * turnFactor;
    const px = self.x + cs * travel;
    const py = self.y + sn * travel;

    if (blocked(px, py, R + 0.5)) continue;
    if (!clearLine(self.x, self.y, px, py, R - 0.5)) continue;

    const goalDistance = hypot(moveTarget.x - px, moveTarget.y - py);
    let score = (currentGoalDistance - goalDistance) * 4.1;
    score -= goalDistance * 0.01;
    score -= Math.abs(offset) * 3.3;
    score -= turnAmount * 5;
    if (offset === 0) score += 3;

    if (m.lastMotionAngle !== undefined) {
      score -= Math.abs(angleDiff(motionAngle, m.lastMotionAngle)) * 5.5;
    }

    const nextTerrain = terrainAt(px, py);
    if (nextTerrain === 3) score -= 16;
    if (nextTerrain === 4) score += 7;

    if (zone.active) {
      const dz = hypot(px - zone.x, py - zone.y);
      if (dz > zone.radius - 8) {
        score -= 20000 + (dz - zone.radius + 8) * 60;
      } else if (dz > futureZoneRadius - 15) {
        score -= 11000 + (dz - futureZoneRadius + 15) * 48;
      } else if (dz > futureZoneRadius - 66) {
        score -= (dz - futureZoneRadius + 66) * 5;
      }
    }

    for (const e of orderedEnemies) {
      const d = hypot(e.x - px, e.y - py);
      if (d < 54) score -= (54 - d) * 28;
      else if (d < 120) score -= (120 - d) * 0.9;

      if (nearest && e.id === nearest.id) {
        const closeLimit = finalPhase ? 48 : 158;
        if (d < closeLimit) score -= (closeLimit - d) * 2.5;
        if (!finalPhase && d > 430) score -= (d - 430) * 0.2;
      }
    }

    const gunEnemies = Math.min(5, orderedEnemies.length);
    for (let j = 0; j < gunEnemies; j++) {
      const e = orderedEnemies[j];
      const d = hypot(e.x - px, e.y - py);
      if (d > 570) continue;

      const enemyAim = Math.atan2(py - e.y, px - e.x);
      const aimError = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
      if (aimError < 0.23 && (e.cooldown || 0) < 0.34 &&
          clearLine(e.x, e.y, px, py, 2)) {
        score -= (0.23 - aimError) * 410;
      }
    }

    for (const path of threats) {
      for (const point of path) {
        const t = point.t;
        const fx = self.x + cs * candidateSpeed * turnFactor * t;
        const fy = self.y + sn * candidateSpeed * turnFactor * t;
        const d = hypot(point.x - fx, point.y - fy);

        if (d < R + 8) {
          score -= 15000 / (0.18 + t);
        } else if (d < 66) {
          score -= (66 - d) * 42 / (0.25 + t);
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMotionAngle = motionAngle;
      foundMotion = true;
    }
  }

  if (foundMotion) m.lastMotionAngle = bestMotionAngle;

  let turn = clamp(angleDiff(bestMotionAngle, self.angle) * 3.2, -1, 1);
  let move = foundMotion ? 1 : 0;
  const finalTurnError = Math.abs(angleDiff(bestMotionAngle, self.angle));

  if (finalTurnError > 1.8) move *= 0.24;
  else if (finalTurnError > 1.1) move *= 0.58;
  else if (finalTurnError > 0.65) move *= 0.82;

  if (tick % 45 === 0) {
    if (m.stuckCheckTick !== undefined &&
        tick - m.stuckCheckTick >= 45 &&
        tick > 120 &&
        tick >= (m.unstickUntil || 0) &&
        tick >= (m.unstickCooldownUntil || 0)) {
      const actualTravel = hypot(
        self.x - m.stuckCheckX,
        self.y - m.stuckCheckY
      );
      if (actualTravel < 4.5 && currentGoalDistance > 48) {
        m.unstickUntil = tick + 20;
        m.unstickCooldownUntil = tick + 120;
        m.unstickTurn = orbitSign;
      }
    }
    m.stuckCheckTick = tick;
    m.stuckCheckX = self.x;
    m.stuckCheckY = self.y;
  }

  if (tick < (m.unstickUntil || 0)) {
    move = -0.85;
    turn = 0.55 * (m.unstickTurn || orbitSign);
  }

  function intercept(target) {
    const rx = target.x - self.x;
    const ry = target.y - self.y;
    const tvx = target.vx || 0;
    const tvy = target.vy || 0;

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
    time = Math.min(time, 4);

    const tx = target.x + tvx * time;
    const ty = target.y + tvy * time;
    return {
      angle: Math.atan2(ty - self.y, tx - self.x),
      time,
      distance: hypot(tx - self.x, ty - self.y)
    };
  }

  function directClear(angle, shotDistance) {
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    const mx = self.x + cs * (R + 2);
    const my = self.y + sn * (R + 2);
    const end = Math.max(0, shotDistance - 9);

    for (let d = 0; d <= end; d += 3) {
      if (blocked(mx + cs * d, my + sn * d, 2.7)) return false;
    }
    return true;
  }

  let solution = null;
  let bestShotScore = Infinity;

  for (const e of enemies) {
    const shot = intercept(e);
    if (shot.time > 2.8 || shot.distance > 640) continue;
    if (!directClear(shot.angle, shot.distance)) continue;

    let score = shot.time + e.hp * 0.0014 + shot.distance * 0.00018;
    if (e.hp <= 28) score -= 0.34;

    if (score < bestShotScore) {
      bestShotScore = score;
      solution = {
        angle: shot.angle,
        target: e,
        distance: shot.distance,
        time: shot.time,
        bounces: 0
      };
    }
  }

  function traceRicochet(angle) {
    let x = self.x + Math.cos(angle) * (R + 2);
    let y = self.y + Math.sin(angle) * (R + 2);
    let vx = Math.cos(angle) * bulletSpeed;
    let vy = Math.sin(angle) * bulletSpeed;
    const stepTime = 5 / bulletSpeed;
    let time = 0;
    let bounces = 0;
    const maxSteps = Math.ceil(bulletSpeed * Math.min(bulletLife, 3.5) / 5);

    for (let step = 0; step < maxSteps; step++) {
      const oldX = x;
      const oldY = y;
      const nx = x + vx * stepTime;
      const ny = y + vy * stepTime;

      const oldCx = Math.floor(oldX / T);
      const oldCy = Math.floor(oldY / T);
      const newCx = Math.floor(nx / T);
      const newCy = Math.floor(ny / T);

      let reflectX = nx < 3 || nx > W - 3;
      let reflectY = ny < 3 || ny > H - 3;
      let wall = reflectX || reflectY;

      if (!wall && cellSolid(newCx, newCy)) {
        if (tileAt(newCx, newCy) === 2) return null;
        wall = true;
        reflectX = newCx !== oldCx;
        reflectY = newCy !== oldCy;
        if (!reflectX && !reflectY) reflectX = true;
      }

      if (wall) {
        if (bounces >= maxBounces) return null;
        bounces++;
        if (reflectX) vx = -vx;
        if (reflectY) vy = -vy;
        x = oldX;
        y = oldY;
        continue;
      }

      x = nx;
      y = ny;
      time += stepTime;

      for (const e of enemies) {
        const ex = e.x + (e.vx || 0) * time;
        const ey = e.y + (e.vy || 0) * time;
        if (hypot(ex - x, ey - y) < R + 3.5) {
          return {
            angle,
            target: e,
            time,
            distance: time * bulletSpeed,
            bounces
          };
        }
      }
    }
    return null;
  }

  function reflectVirtual(target, boundary) {
    if (boundary === "L") {
      return {
        x: -target.x,
        y: target.y,
        vx: -(target.vx || 0),
        vy: target.vy || 0
      };
    }
    if (boundary === "R") {
      return {
        x: 2 * W - target.x,
        y: target.y,
        vx: -(target.vx || 0),
        vy: target.vy || 0
      };
    }
    if (boundary === "T") {
      return {
        x: target.x,
        y: -target.y,
        vx: target.vx || 0,
        vy: -(target.vy || 0)
      };
    }
    return {
      x: target.x,
      y: 2 * H - target.y,
      vx: target.vx || 0,
      vy: -(target.vy || 0)
    };
  }

  if (!solution && enemies.length) {
    let freshHits = null;
    const bankAge = tick - (m.bankTick === undefined ? -999 : m.bankTick);

    if (bankAge >= 10) {
      const candidates = [];
      const seen = Object.create(null);

      function addCandidate(angle) {
        const normalized = normAngle(angle);
        const key = Math.round(normalized * 1000);
        if (seen[key]) return;
        seen[key] = true;
        candidates.push(normalized);
      }

      const sequences = [
        ["L"], ["R"], ["T"], ["B"],
        ["L", "T"], ["L", "B"], ["R", "T"], ["R", "B"],
        ["T", "L"], ["T", "R"], ["B", "L"], ["B", "R"]
      ];

      const targetCount = Math.min(3, orderedEnemies.length);
      for (let i = 0; i < targetCount; i++) {
        const e = orderedEnemies[i];
        const sequenceCount = i < 2 ? sequences.length : 4;

        for (let s = 0; s < sequenceCount; s++) {
          let virtual = {
            x: e.x,
            y: e.y,
            vx: e.vx || 0,
            vy: e.vy || 0
          };
          for (const boundary of sequences[s]) {
            virtual = reflectVirtual(virtual, boundary);
          }
          addCandidate(intercept(virtual).angle);
        }
      }

      const base = intercept(nearest).angle;
      const fan = [
        0.3, -0.3, 0.6, -0.6, 0.95, -0.95,
        1.3, -1.3, 1.57, -1.57, 2.2, -2.2, Math.PI
      ];
      for (const offset of fan) addCandidate(base + offset);

      freshHits = [];
      for (const angle of candidates) {
        const hit = traceRicochet(angle);
        if (!hit || hit.time > 3.25) continue;
        hit.score = hit.time - hit.bounces * 0.1 +
          hit.target.hp * 0.0012;
        if (hit.target.hp <= 28) hit.score -= 0.32;
        freshHits.push(hit);
      }

      freshHits.sort((a, b) => a.score - b.score);
      m.bankAngles = freshHits.slice(0, 3).map(hit => hit.angle);
      m.bankTick = tick;
    }

    let bestBank = null;
    if (freshHits && freshHits.length) {
      bestBank = freshHits[0];
    } else {
      for (const angle of m.bankAngles || []) {
        const hit = traceRicochet(angle);
        if (!hit || hit.time > 3.25) continue;
        hit.score = hit.time - hit.bounces * 0.1 +
          hit.target.hp * 0.0012;
        if (hit.target.hp <= 28) hit.score -= 0.32;
        if (!bestBank || hit.score < bestBank.score) bestBank = hit;
      }
    }

    if (bestBank) solution = bestBank;
  }

  let aimAngle = self.turretAngle || self.angle;
  if (nearest) aimAngle = intercept(nearest).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const shotDistance = Math.max(45, solution.distance || 200);
    let tolerance = clamp(Math.atan2(19, shotDistance) * 0.88, 0.024, 0.11);
    if (solution.bounces > 0) tolerance = Math.max(0.018, tolerance * 0.8);

    const aligned = Math.abs(
      angleDiff(self.turretAngle || 0, aimAngle)
    ) < tolerance;

    fire = aligned && (self.cooldown || 0) <= 0.025;
  }

  const result = { move, turn, aimAngle, fire };
  if (tick === 0) result.say = "三弹借墙，先活进决赛。";
  return result;
}
```