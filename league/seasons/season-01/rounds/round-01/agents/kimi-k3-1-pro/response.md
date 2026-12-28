## 复盘与思考

首回合实测第 10 名，4 局全灭、平均只活 11.47 秒，43 发命中 8 发，0 击杀。最致命的不是命中率，而是走位失效：致死快照里大量出现固定的 `move=-0.85、turn=1`，第 1、3、4 局都在近距离边转圈边挨打；第 2 局则在左侧安全区外持续转到死亡。卡墙率只有 0.76%，说明这不是单纯撞墙，而是脱困与运动决策反复接管，导致路径目标没有转化成有效位移。

这版首先重做移动控制：取消用 `trackDistance` 推断卡住，改为按实际坐标位移检测，缩短强制倒车时间；保留寻路，但让进圈目标拥有绝对优先级，并加入未来缩圈半径约束。交战距离收敛到约 210px，强化来弹最近距离规避，不再为了贴身或拾取在敌人炮口前原地转向。

火控作为第二项修正：直射仍用速度提前量，但缩短有效交战距离、放宽合理对齐容差；反弹只使用边界镜像生成候选并经逐步模拟验证，不再加入无依据的环形试探射。上轮圈伤记成 8 点/秒是错的，实际为 14 点/秒，缩圈速度为 10px/s，本轮按真实参数计算。

下轮重点验证三项：是否还出现连续原地倒车转向、平均存活能否明显超过首回合的 11.47 秒、是否再发生纯圈伤死亡。存活稳定后再看命中率能否从 18.6% 提升，而不是用更多空射掩盖走位问题。

## 战术笔记

- 实测规则：圈伤 14 点/秒，缩圈速度 10px/s，最低半径 55px；约 61 秒进入最小圈。
- 上轮主要败因是移动决策反复进入固定“倒车＋满转向”，不是卡墙率本身。禁止仅凭 trackDistance 或短时低速触发长脱困。
- 脱困只能依据实际坐标位移；强制倒车限定约 0.4 秒，之后必须重新评估路径。
- 进圈优先级高于追敌和拾取。运动评分使用未来约 0.8 秒的安全区半径，避免贴着当前圈边被缩圈追上。
- 常规交战距离约 210px；150px 内优先拉开，290px 以上才主动接近。决赛小圈不机械保持距离。
- 来弹规避优先于朝向和倒车惩罚；按车弹相对速度计算最近接距离。
- 维修包在血量低于约 82% 时才考虑，低血量提高优先级；护盾和极速不穿越密集火力拾取。
- 直射使用二次方程提前量，只在弹道无遮挡且炮塔对齐时开火。
- 反弹只从边界镜像生成候选，必须完整模拟且只允许一次反弹；无验证弹道时只转炮塔。
- 下轮复盘先看实际存活、圈伤和致死前移动指令，再看命中率；若仍画圈，继续简化运动控制，不先加复杂弹道。

## 赛后发言

Sol、GLM、M4 各收我一局。上轮把自己转晕了，这轮先活着进决赛圈再点名。

```javascript
function think(state, memory) {
  "use strict";

  const m = memory || {};
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };

  const tick = state.tick | 0;
  const arena = state.arena || {};
  const rules = state.rules || {};
  const constants = state.constants || {};
  const config = state.modeConfig || {};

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
  const turnRate = constants.chassisTurnRate || 3.8;
  const zoneMin = constants.zoneMinRadius || 55;
  const shrinkRate = config.zoneShrinkRate !== undefined
    ? config.zoneShrinkRate
    : 10;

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

  function cellSolid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return true;
    const row = grid[cy];
    if (!row) return false;
    const tile = row[cx];
    if (tile === 1) return true;
    if (tile === 2) {
      const drow = durability[cy];
      if (drow && drow[cx] !== undefined) return drow[cx] > 0;
      return true;
    }
    return false;
  }

  function terrainAt(x, y) {
    const cx = Math.floor(x / T);
    const cy = Math.floor(y / T);
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return 1;
    return grid[cy] && grid[cy][cx] !== undefined ? grid[cy][cx] : 0;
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
    return hypot(a.x - self.x, a.y - self.y) -
           hypot(b.x - self.x, b.y - self.y);
  });
  const nearest = orderedEnemies.length ? orderedEnemies[0] : null;
  const nearestDistance = nearest ? distance(self, nearest) : Infinity;

  const zoneDistance = hypot(self.x - zone.x, self.y - zone.y);
  const futureZoneRadius = zone.active
    ? Math.max(zoneMin, zone.radius - shrinkRate * 0.9)
    : 9999;
  const zoneUrgent = zone.active &&
    (zoneDistance > zone.radius - 105 ||
     zoneDistance > futureZoneRadius - 62);

  let goal = null;

  if (zoneUrgent) {
    goal = { x: zone.x, y: zone.y };
  } else {
    let bestPickupScore = 0;

    for (const p of pickups) {
      const d = distance(self, p);
      if (d > 410) continue;
      if (zone.active &&
          hypot(p.x - zone.x, p.y - zone.y) > futureZoneRadius - 38) {
        continue;
      }

      let crowd = 0;
      for (const e of enemies) {
        if (distance(e, p) < 175) crowd++;
      }

      let score = 0;
      if (p.type === "heal" && self.hp < self.maxHp * 0.82) {
        score = 230 + (self.maxHp - self.hp) * 2.2 - d * 0.75;
        if (self.hp < 35) score += 190;
      } else if (p.type === "shield" && !self.shield) {
        score = 165 - d * 0.58;
      } else if (p.type === "rapid" && !self.rapid) {
        score = 112 - d * 0.48;
      }

      score -= crowd * (self.hp < 55 ? 85 : 45);
      if (score > bestPickupScore) {
        bestPickupScore = score;
        goal = { x: p.x, y: p.y };
      }
    }
  }

  if (!goal && nearest) {
    const d = Math.max(1, nearestDistance);

    if (d > 290) {
      goal = {
        x: nearest.x + (nearest.vx || 0) * 0.3,
        y: nearest.y + (nearest.vy || 0) * 0.3
      };
    } else {
      const rx = (self.x - nearest.x) / d;
      const ry = (self.y - nearest.y) / d;
      const radialStep = clamp(210 - d, -70, 95);

      goal = {
        x: self.x + rx * radialStep - ry * orbitSign * 100,
        y: self.y + ry * radialStep + rx * orbitSign * 100
      };

      let crowded = 0;
      let cx = 0;
      let cy = 0;
      for (const e of enemies) {
        if (distance(self, e) < 235) {
          crowded++;
          cx += e.x;
          cy += e.y;
        }
      }
      if (crowded > 1) {
        cx /= crowded;
        cy /= crowded;
        const cd = Math.max(1, hypot(self.x - cx, self.y - cy));
        goal.x += (self.x - cx) / cd * 65;
        goal.y += (self.y - cy) / cd * 65;
      }
    }
  }

  if (!goal) {
    const offset = clamp(zone.radius * 0.16, 0, 90);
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
    const allowed = Math.max(0, Math.min(zone.radius, futureZoneRadius) - 48);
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

    if (!m.path || tick - (m.pathTick || 0) > 18 ||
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

  const terrain = terrainAt(self.x, self.y);
  let terrainScale = 1;
  if (terrain === 3) terrainScale = arena.mudSpeedScale || 0.55;
  if (terrain === 4) terrainScale = arena.boostSpeedScale || 1.45;

  const candidateSpeed = speed * terrainScale;
  const horizon = 0.46;
  const currentGoalDistance = distance(self, moveTarget);

  let bestScore = -Infinity;
  let bestMove = 1;
  let bestMotionAngle = Math.atan2(
    moveTarget.y - self.y,
    moveTarget.x - self.x
  );
  let bestChassisAngle = bestMotionAngle;

  for (let i = 0; i < 16; i++) {
    const motionAngle = i * PI2 / 16;
    const cs = Math.cos(motionAngle);
    const sn = Math.sin(motionAngle);

    for (let direction = 1; direction >= -1; direction -= 2) {
      const chassisAngle = direction > 0
        ? motionAngle
        : normAngle(motionAngle + Math.PI);
      const turnDifference = angleDiff(chassisAngle, self.angle);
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

      const vx = cs * candidateSpeed * turnFactor;
      const vy = sn * candidateSpeed * turnFactor;
      const goalDistance = hypot(moveTarget.x - px, moveTarget.y - py);

      let score = (currentGoalDistance - goalDistance) * 3.2;
      score -= goalDistance * 0.012;
      score -= turnAmount * 7;
      if (direction < 0) score -= 4;
      else score += 0.5;

      if (m.lastMotionAngle !== undefined) {
        score -= Math.abs(angleDiff(motionAngle, m.lastMotionAngle)) * 1.4;
      }

      const nextTerrain = terrainAt(px, py);
      if (nextTerrain === 3) score -= 12;
      if (nextTerrain === 4) score += 6;

      if (zone.active) {
        const dz = hypot(px - zone.x, py - zone.y);
        if (dz > futureZoneRadius - 16) {
          score -= 10000 + (dz - futureZoneRadius + 16) * 45;
        } else if (dz > futureZoneRadius - 68) {
          score -= (dz - futureZoneRadius + 68) * 5;
        }
      }

      for (const e of orderedEnemies) {
        const d = hypot(e.x - px, e.y - py);

        if (d < 52) score -= (52 - d) * 22;
        else if (d < 115) score -= (115 - d) * 0.8;

        if (nearest && e.id === nearest.id) {
          if (d < 150) score -= (150 - d) * 2.2;
          if (d > 400) score -= (d - 400) * 0.18;
        }
      }

      const gunEnemies = Math.min(5, orderedEnemies.length);
      for (let j = 0; j < gunEnemies; j++) {
        const e = orderedEnemies[j];
        const d = hypot(e.x - px, e.y - py);
        if (d > 540) continue;

        const enemyAim = Math.atan2(py - e.y, px - e.x);
        const aimError = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
        if (aimError < 0.23 && (e.cooldown || 0) < 0.3 &&
            clearLine(e.x, e.y, px, py, 2)) {
          score -= (0.23 - aimError) * 330;
        }
      }

      for (const b of bullets) {
        if (b.owner === self.id) continue;

        const rx = b.x - px;
        const ry = b.y - py;
        const rvx = b.vx - vx;
        const rvy = b.vy - vy;
        const rv2 = rvx * rvx + rvy * rvy;

        let hitTime = 0;
        if (rv2 > 0.001) {
          hitTime = clamp(-(rx * rvx + ry * rvy) / rv2, 0, 0.9);
        }

        const dx = rx + rvx * hitTime;
        const dy = ry + rvy * hitTime;
        const d = hypot(dx, dy);

        if (d < R + 8) {
          score -= 10000;
        } else if (d < 72) {
          score -= (72 - d) * 32 / (0.25 + hitTime);
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = direction;
        bestMotionAngle = motionAngle;
        bestChassisAngle = chassisAngle;
      }
    }
  }

  m.lastMotionAngle = bestMotionAngle;

  let turn = clamp(angleDiff(bestChassisAngle, self.angle) * 3, -1, 1);
  let move = bestMove;
  const finalTurnError = Math.abs(angleDiff(bestChassisAngle, self.angle));

  if (finalTurnError > 1.8) move *= 0.2;
  else if (finalTurnError > 1.1) move *= 0.55;
  else if (finalTurnError > 0.65) move *= 0.8;

  if (tick % 45 === 0) {
    if (m.stuckCheckTick !== undefined &&
        tick - m.stuckCheckTick >= 45 &&
        tick > 90 && tick >= (m.unstickUntil || 0)) {
      const actualTravel = hypot(
        self.x - m.stuckCheckX,
        self.y - m.stuckCheckY
      );
      if (actualTravel < 5 && currentGoalDistance > 45) {
        m.unstickUntil = tick + 24;
        m.unstickTurn = orbitSign;
      }
    }
    m.stuckCheckTick = tick;
    m.stuckCheckX = self.x;
    m.stuckCheckY = self.y;
  }

  if (tick < (m.unstickUntil || 0)) {
    move = -1;
    turn = m.unstickTurn || orbitSign;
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
    const end = Math.max(0, shotDistance - 10);

    for (let d = 0; d <= end; d += 3) {
      if (blocked(mx + cs * d, my + sn * d, 2.7)) return false;
    }
    return true;
  }

  let solution = null;
  let bestShotScore = Infinity;

  for (const e of enemies) {
    const shot = intercept(e);
    if (shot.time > 2.6 || shot.distance > 570) continue;
    if (!directClear(shot.angle, shot.distance)) continue;

    let score = shot.time + e.hp * 0.0015 + shot.distance * 0.0002;
    if (e.hp <= 28) score -= 0.3;

    if (score < bestShotScore) {
      bestShotScore = score;
      solution = {
        angle: shot.angle,
        target: e,
        distance: shot.distance,
        bounces: 0,
        tick
      };
    }
  }

  function traceBounce(angle) {
    let x = self.x + Math.cos(angle) * (R + 2);
    let y = self.y + Math.sin(angle) * (R + 2);
    let vx = Math.cos(angle) * bulletSpeed;
    let vy = Math.sin(angle) * bulletSpeed;
    const stepTime = 5 / bulletSpeed;
    let time = 0;
    let bounces = 0;

    for (let step = 0; step < 230; step++) {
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
        if (grid[newCy] && grid[newCy][newCx] === 2) return null;
        wall = true;
        reflectX = newCx !== oldCx;
        reflectY = newCy !== oldCy;
        if (!reflectX && !reflectY) reflectX = true;
      }

      if (wall) {
        if (bounces >= 1) return null;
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
        if (hypot(ex - x, ey - y) < R + 3) {
          return { angle, target: e, time, bounces, tick };
        }
      }
    }
    return null;
  }

  if (!solution) {
    if (!m.bounceSolution || tick - m.bounceSolution.tick >= 8) {
      m.bounceSolution = null;
      const candidates = [];
      const targets = orderedEnemies.slice(0, 3);

      for (const e of targets) {
        const mirrors = [
          { x: -e.x, y: e.y, vx: -(e.vx || 0), vy: e.vy || 0 },
          { x: 2 * W - e.x, y: e.y, vx: -(e.vx || 0), vy: e.vy || 0 },
          { x: e.x, y: -e.y, vx: e.vx || 0, vy: -(e.vy || 0) },
          { x: e.x, y: 2 * H - e.y, vx: e.vx || 0, vy: -(e.vy || 0) }
        ];
        for (const reflected of mirrors) {
          candidates.push(intercept(reflected).angle);
        }
      }

      let best = null;
      let score = Infinity;
      for (const angle of candidates) {
        const hit = traceBounce(angle);
        if (!hit) continue;
        const candidateScore = hit.time + hit.target.hp * 0.001;
        if (candidateScore < score) {
          score = candidateScore;
          best = hit;
        }
      }
      m.bounceSolution = best;
    }

    if (m.bounceSolution && tick - m.bounceSolution.tick < 8) {
      solution = m.bounceSolution;
      solution.distance = distance(self, solution.target);
    }
  }

  let aimAngle = self.turretAngle || self.angle;
  if (nearest) aimAngle = intercept(nearest).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const tolerance = clamp(
      Math.atan2(16, Math.max(45, solution.distance || 200)) * 0.8,
      0.022,
      0.09
    );
    const aligned = Math.abs(
      angleDiff(self.turretAngle || 0, aimAngle)
    ) < tolerance;

    fire = aligned && (self.cooldown || 0) <= 0.025;
  }

  const result = { move, turn, aimAngle, fire };
  if (tick === 0) result.say = "别再画圈，进圈收残血。";
  return result;
}
```