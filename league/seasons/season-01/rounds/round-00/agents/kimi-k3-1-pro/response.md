## 复盘与思考

首轮尚无实测战报，不虚报命中率或圈伤。本版优先解决三件直接影响生存的事：

1. **提前进圈**：按缩圈速度预判位置，避免到圈边才转向；寻路、拾取和追击都受安全区约束。
2. **减少无效开火**：直射采用匀速提前量，并确认弹道无墙；无直射时只尝试经过模拟验证的一次反弹。
3. **持续机动**：结合子弹轨迹、敌方炮口、车距和地形选择移动方向；砖墙、钢墙使用网格寻路，卡住后短暂倒车脱困。

四局共用一套控制器，逐帧读取实际地图和规则。战后重点检查：开火多少发才换来命中、是否有长时间对墙输出、多少血量丢在圈外，以及泥地和窄巷是否造成停滞。

## 战术笔记

- 满血需要 8 发击毁；残血敌人优先，但不为一发击杀穿越整个危险区。
- 安全区伤害为 8 点/秒，进圈优先级高于远距离拾取和追残血。
- 维修包只在血量低于约 78% 时主动争夺；护盾、极速拾取必须评估附近敌人。
- 直射看提前量，反弹看完整模拟；没有可靠弹道时只转炮塔，不放空枪。
- 若战报显示圈伤高，增加进圈提前量；若命中低，先缩短交战距离，不盲目增加反弹射击。

## 赛后发言

先稳住走位和圈伤，再用提前量收人头。墙后的目标，只打验证过的反弹线。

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
  const grid = arena.grid || [];
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const T = arena.tileSize || 40;
  const cols = arena.cols || 28;
  const rows = arena.rows || 18;
  const R = constants.tankRadius || self.radius || 18;
  const speed = rules.tankSpeed || 105;
  const bulletSpeed = rules.bulletSpeed || 360;
  const zoneMin = constants.zoneMinRadius || 55;
  const shrinkRate = (state.modeConfig && state.modeConfig.zoneShrinkRate) || 6;
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || { active: false, x: W / 2, y: H / 2, radius: 9999 };

  const PI2 = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hypot = Math.hypot;

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function angleDiff(a, b) {
    return normAngle(a - b);
  }

  function cellSolid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return true;
    const row = grid[cy];
    if (!row) return false;
    return row[cx] === 1 || row[cx] === 2;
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

  function clearDriveLine(x1, y1, x2, y2, radius) {
    const d = hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(d / 10));
    for (let i = 1; i <= steps; i++) {
      const q = i / steps;
      if (blocked(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, radius)) {
        return false;
      }
    }
    return true;
  }

  function directClear(angle, distance) {
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    const mx = self.x + cs * (R + 2);
    const my = self.y + sn * (R + 2);
    const end = Math.max(0, distance - 14);

    for (let d = 0; d <= end; d += 4) {
      if (blocked(mx + cs * d, my + sn * d, 2.5)) return false;
    }
    return true;
  }

  let hash = 0;
  const idText = String(self.botId !== undefined ? self.botId : self.id);
  for (let i = 0; i < idText.length; i++) {
    hash = ((hash * 31) + idText.charCodeAt(i)) | 0;
  }
  const orbitSign = (hash & 1) ? 1 : -1;
  const orbitPhase = ((hash >>> 0) % 628) / 100;

  function nearestEnemy() {
    let best = null;
    let bestD = Infinity;
    for (const e of enemies) {
      const d = hypot(e.x - self.x, e.y - self.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best ? { enemy: best, distance: bestD } : null;
  }

  const nearest = nearestEnemy();
  const zoneDistance = hypot(self.x - zone.x, self.y - zone.y);
  const zoneMargin = Math.max(65, speed * 0.9);
  const zoneUrgent = zone.active && zoneDistance > zone.radius - zoneMargin;

  let goal = null;
  let bestPickupScore = 0;

  if (zoneUrgent) {
    const offset = clamp((zone.radius - 75) * 0.16, 0, 42);
    goal = {
      x: zone.x + Math.cos(orbitPhase) * offset,
      y: zone.y + Math.sin(orbitPhase) * offset
    };
  } else {
    for (const p of pickups) {
      const d = hypot(p.x - self.x, p.y - self.y);
      if (d > 520) continue;
      if (zone.active && hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 28) {
        continue;
      }

      let crowded = 0;
      for (const e of enemies) {
        if (hypot(e.x - p.x, e.y - p.y) < 155) crowded++;
      }
      if (crowded >= 2 && self.hp < 55) continue;

      let score = 0;
      if (p.type === "heal" && self.hp < self.maxHp * 0.78) {
        score = 170 + (self.maxHp - self.hp) * 3 - d * 0.65;
        if (self.hp < 35) score += 180;
      } else if (p.type === "shield" && !self.shield) {
        score = 150 - d * 0.55;
      } else if (p.type === "rapid" && !self.rapid) {
        score = 110 - d * 0.5;
      }

      if (score > bestPickupScore) {
        bestPickupScore = score;
        goal = { x: p.x, y: p.y };
      }
    }
  }

  if (!goal && nearest) {
    const e = nearest.enemy;
    const d = Math.max(1, nearest.distance);

    if (d > 340) {
      goal = {
        x: e.x + (e.vx || 0) * 0.35,
        y: e.y + (e.vy || 0) * 0.35
      };
    } else {
      const rx = (self.x - e.x) / d;
      const ry = (self.y - e.y) / d;
      const retreat = d < 155 ? 95 : 0;
      goal = {
        x: self.x + rx * retreat - ry * orbitSign * 105,
        y: self.y + ry * retreat + rx * orbitSign * 105
      };
    }
  }

  if (!goal) {
    const offset = clamp(zone.radius * 0.22, 0, 120);
    goal = {
      x: zone.x + Math.cos(orbitPhase + tick * 0.0008) * offset,
      y: zone.y + Math.sin(orbitPhase + tick * 0.0008) * offset
    };
  }

  goal.x = clamp(goal.x, R + 4, W - R - 4);
  goal.y = clamp(goal.y, R + 4, H - R - 4);

  if (zone.active) {
    const dx = goal.x - zone.x;
    const dy = goal.y - zone.y;
    const d = hypot(dx, dy);
    const allowed = Math.max(0, zone.radius - 48);
    if (d > allowed && d > 0) {
      goal.x = zone.x + dx / d * allowed;
      goal.y = zone.y + dy / d * allowed;
    }
  }

  function nearestFreeCell(x, y) {
    const cx = clamp(Math.floor(x / T), 0, cols - 1);
    const cy = clamp(Math.floor(y / T), 0, rows - 1);
    if (!cellSolid(cx, cy)) return { x: cx, y: cy };

    for (let r = 1; r <= 5; r++) {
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
        if (ni === endIndex) break;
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

  if (clearDriveLine(self.x, self.y, goal.x, goal.y, R)) {
    m.path = null;
    m.pathGoal = -1;
  } else {
    const endCell = nearestFreeCell(goal.x, goal.y);
    const goalIndex = endCell ? endCell.y * cols + endCell.x : -1;

    if (!m.path || tick - (m.pathTick || 0) > 30 || m.pathGoal !== goalIndex) {
      m.path = findPath();
      m.pathIndex = 1;
      m.pathTick = tick;
      m.pathGoal = goalIndex;
    }

    if (m.path && m.path.length) {
      while (m.pathIndex < m.path.length &&
             hypot(self.x - m.path[m.pathIndex].x,
                   self.y - m.path[m.pathIndex].y) < 24) {
        m.pathIndex++;
      }

      if (m.pathIndex >= m.path.length) {
        moveTarget = goal;
      } else {
        let chosen = m.pathIndex;
        const last = Math.min(m.path.length - 1, m.pathIndex + 4);
        for (let i = last; i >= m.pathIndex; i--) {
          if (clearDriveLine(self.x, self.y, m.path[i].x, m.path[i].y, R)) {
            chosen = i;
            break;
          }
        }
        moveTarget = m.path[chosen];
      }
    }
  }

  const currentTerrain = terrainAt(self.x, self.y);
  let terrainScale = 1;
  if (currentTerrain === 3) terrainScale = arena.mudSpeedScale || 0.55;
  if (currentTerrain === 4) terrainScale = arena.boostSpeedScale || 1.45;

  const candidateSpeed = speed * terrainScale;
  const horizon = 0.46;
  const currentGoalDistance = hypot(moveTarget.x - self.x, moveTarget.y - self.y);
  let bestScore = -Infinity;
  let bestMove = 1;
  let bestChassisAngle = self.angle;

  for (let i = 0; i < 12; i++) {
    const motionAngle = i * PI2 / 12;
    const cs = Math.cos(motionAngle);
    const sn = Math.sin(motionAngle);

    for (let direction = 1; direction >= -1; direction -= 2) {
      const chassisAngle = direction > 0 ? motionAngle : normAngle(motionAngle + Math.PI);
      const turnDifference = angleDiff(chassisAngle, self.angle);
      const turnAmount = Math.abs(turnDifference);
      const turnFactor = turnAmount > 2.3 ? 0.2 : turnAmount > 1.4 ? 0.5 : 1;
      const travel = candidateSpeed * horizon * turnFactor;
      const px = self.x + cs * travel;
      const py = self.y + sn * travel;

      if (blocked(px, py, R + 0.5)) continue;
      if (!clearDriveLine(self.x, self.y, px, py, R - 0.5)) continue;

      const vx = cs * candidateSpeed * turnFactor;
      const vy = sn * candidateSpeed * turnFactor;
      const goalDistance = hypot(moveTarget.x - px, moveTarget.y - py);

      let score = (currentGoalDistance - goalDistance) * 2.4;
      score -= goalDistance * 0.018;
      score -= turnAmount * 10;
      if (direction < 0) score -= 1.5;
      if (blocked(px, py, R + 5)) score -= 18;

      const terrain = terrainAt(px, py);
      if (terrain === 3) score -= 12;
      if (terrain === 4) score += 8;

      if (zone.active) {
        const futureRadius = Math.max(
          zoneMin,
          zone.radius - (rules.shrinking ? shrinkRate * horizon : 0)
        );
        const dz = hypot(px - zone.x, py - zone.y);

        if (dz > futureRadius - 20) {
          score -= 5000 + (dz - futureRadius + 20) * 35;
        } else if (dz > futureRadius - 72) {
          score -= (dz - futureRadius + 72) * 4;
        }
      }

      for (const e of enemies) {
        const d = hypot(e.x - px, e.y - py);

        if (d < 48) score -= (48 - d) * 15;
        else if (d < 115) score -= (115 - d) * 0.65;

        if (nearest && e.id === nearest.enemy.id) {
          if (d < 145) score -= (145 - d) * 1.5;
          if (d > 450) score -= (d - 450) * 0.25;
        }

        if (d < 520) {
          const enemyAim = Math.atan2(py - e.y, px - e.x);
          const aimError = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
          if (aimError < 0.18 &&
              clearDriveLine(e.x, e.y, px, py, 2)) {
            const ready = (e.cooldown || 0) < 0.2 ? 1.5 : 1;
            score -= (0.18 - aimError) * 270 * ready;
          }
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
          score -= 4000;
        } else if (d < 55) {
          score -= (55 - d) * 34;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = direction;
        bestChassisAngle = chassisAngle;
      }
    }
  }

  const track = Number(self.trackDistance) || 0;
  if (tick % 45 === 0) {
    if (m.lastTrack !== undefined && tick > 60 &&
        track - m.lastTrack < 3 && tick >= (m.unstickUntil || 0)) {
      m.unstickUntil = tick + 38;
      m.unstickTurn = orbitSign;
    }
    m.lastTrack = track;
  }

  let turn = clamp(angleDiff(bestChassisAngle, self.angle) * 2.8, -1, 1);
  let move = bestMove;
  const finalTurnError = Math.abs(angleDiff(bestChassisAngle, self.angle));
  if (finalTurnError > 1.7) move *= 0.25;
  else if (finalTurnError > 1.0) move *= 0.65;

  if (tick < (m.unstickUntil || 0)) {
    move = -0.85;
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

  let solution = null;
  let bestShotScore = Infinity;

  for (const e of enemies) {
    const shot = intercept(e);
    if (shot.time > 3.3) continue;
    if (!directClear(shot.angle, shot.distance)) continue;

    let score = shot.time + e.hp * 0.002 + shot.distance * 0.00025;
    if (e.hp <= 28) score -= 0.25;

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
    const stepTime = 6 / bulletSpeed;
    let time = 0;
    let bounces = 0;

    for (let step = 0; step < 290; step++) {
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
        if (grid[newCy][newCx] === 2) return null;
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
    if (!m.bounceSolution || tick - m.bounceSolution.tick >= 6) {
      m.bounceSolution = null;
      const candidates = [];
      const ordered = enemies.slice().sort((a, b) => {
        return hypot(a.x - self.x, a.y - self.y) -
               hypot(b.x - self.x, b.y - self.y);
      }).slice(0, 5);

      for (const e of ordered) {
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

      for (let i = 0; i < 12; i++) candidates.push(i * PI2 / 12);

      let best = null;
      let score = Infinity;
      for (const angle of candidates) {
        const hit = traceBounce(angle);
        if (!hit) continue;
        const candidateScore = hit.time + hit.bounces * 0.08 + hit.target.hp * 0.001;
        if (candidateScore < score) {
          score = candidateScore;
          best = hit;
        }
      }
      m.bounceSolution = best;
    }

    if (m.bounceSolution && tick - m.bounceSolution.tick < 6) {
      solution = m.bounceSolution;
      solution.distance = hypot(
        solution.target.x - self.x,
        solution.target.y - self.y
      );
    }
  }

  let aimAngle = self.turretAngle || self.angle;
  if (nearest) aimAngle = intercept(nearest.enemy).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const tolerance = clamp(
      Math.atan2(15, Math.max(40, solution.distance || 200)) * 0.65,
      0.012,
      0.07
    );
    const aligned = Math.abs(angleDiff(self.turretAngle || 0, aimAngle)) < tolerance;
    fire = aligned && (self.cooldown || 0) <= 0.02;

    if (fire && tick - (m.lastFireTick || -100) > 10) {
      m.shots = (m.shots || 0) + 1;
      m.lastFireTick = tick;
    }
  }

  const result = { move, turn, aimAngle, fire };
  if (tick === 0) result.say = "先稳圈，再收人头。";
  return result;
}
```