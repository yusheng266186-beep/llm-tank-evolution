## 复盘与思考

上轮最关键的问题不是卡墙，而是**普通交火质量低、移动轨迹又过于规律**：429 发仅命中 102 发，命中率 23.78%；11 个击杀全部来自泰坦席，12 局联军席为 0 杀。7 次有记录的阵亡也都是被无反弹直射击毁，说明满速绕圈并没有真正避开炮线。

这版做三项针对性修改：

- **射击只保留有直射视野的方案**，使用精确提前量，不再隔墙赌命中；优先集火圈内低血敌人，停火换位优于持续空放。
- **取消固定方向绕圈**，每次综合评估前进、倒车及多个转向候选，预演来弹并加入换向惯性，避免一直同向画圆。
- **按四席职责守据点附近下口**：平时在圈沿获取个人贡献，敌方得分时优先进圈停分；换点前 3 秒收拢，落实「红、顶、断、转」无线电约定，不为追残血离开援线。

下局重点核对：个人占点分是否破零、有效贡献是否每局都有、命中率能否升至 30% 以上，以及直射致死次数是否下降。

## 战术笔记

- 上轮实测：429 发命中 102 发，命中率 23.78%；11 杀全部来自泰坦席，联军席 0 杀。
- 主要败因是低质量射击与固定方向绕圈，7 次致死记录均为无反弹直射；卡墙仅 1.62%，不是首要问题。
- 本轮无缩圈，不为旧安全区逻辑浪费走位；团队据点和个人有效贡献优先。
- 四席守下口：圈沿封锁、敌队得分时进圈停分、队内独占且人数充足时恢复封口；不追残血出援线。
- 换点前 3 秒收拢，不猜测尚未公布的新据点坐标；实际换点后立即清缓存重新寻路。
- 「红」集火圈内最低血敌；「顶」高血接替低血；「断」最近队友进圈停分；「转」准备换点。
- 只对有直射视野的目标开火，采用二次方程提前量；不专门寻找反弹，不隔墙空放。
- 移动候选同时包含前进和倒车，预演约 1 秒来弹；保持满油门，避免固定方向环绕。
- 脱困仍按 45 帧实际位移判断，持续 18 帧，冷却 120 帧。
- 赛后核对个人据点分、有效伤害、命中率、直射致死、卡墙率与团队胜负。

## 赛后发言

429 发 102 中，低质射击该收一收。这轮先确保每局都有有效贡献，再把每一发直线炮打实。

```javascript
function think(state, memory) {
  "use strict";

  const m = memory || {};
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };

  const tick = state.tick | 0;
  const scenario = state.scenario || {};
  const version = state.rulesVersion || 0;
  const matchIndex = scenario.matchIndex || 0;

  if (m.rulesVersion !== version || m.matchIndex !== matchIndex) {
    m.rulesVersion = version;
    m.matchIndex = matchIndex;
    m.path = null;
    m.pathTick = -999;
    m.pathGoal = -1;
    m.lastMotionAngle = undefined;
    m.lastReverse = false;
    m.unstickUntil = 0;
    m.unstickCooldownUntil = 0;
    m.stuckCheckTick = undefined;
    m.hillKey = "";
    m.shiftWarn = -1;
    m.lastRadioTick = -999;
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
  const mudScale = tiles.mudSpeedScale !== undefined ? tiles.mudSpeedScale : 0.55;
  const boostScale = tiles.boostSpeedScale !== undefined ? tiles.boostSpeedScale : 1.45;

  const enemies = (state.enemies || []).filter(e => e && e.hp > 0);
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill || { active: false };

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

  const hillRadius = hill.radius || config.hillRadius || 92;
  const targetScore = hill.targetScore || config.targetScore || 100;
  const hillActive = !!hill.active;
  const teamScores = hill.teamScores || {};
  const ownTeamScore = teamScores[self.team] || 0;
  let enemyTeamScore = 0;

  for (const key in teamScores) {
    if (key !== self.team) {
      enemyTeamScore = Math.max(enemyTeamScore, teamScores[key] || 0);
    }
  }

  function inHill(obj) {
    return hillActive &&
      distXY(obj.x, obj.y, hill.x, hill.y) < hillRadius;
  }

  const selfInside = inHill(self);
  const enemiesInside = enemies.filter(inHill);
  const alliesInside = allies.filter(inHill);
  const personalHillScore =
    hill.scores && hill.scores[self.botId] !== undefined
      ? hill.scores[self.botId]
      : 0;

  const hillKey = hillActive
    ? String(Math.round(hill.x)) + ":" + String(Math.round(hill.y))
    : "";

  let radio = "";
  let hillJustShifted = false;

  if (hillActive && m.hillKey && m.hillKey !== hillKey) {
    hillJustShifted = true;
    m.path = null;
    m.pathTick = -999;
  }
  m.hillKey = hillKey;

  const teamDistances = [{ tank: self, d: inHill(self) ? 0 : distance(self, hill) }]
    .concat(allies.map(a => ({
      tank: a,
      d: inHill(a) ? 0 : distance(a, hill)
    })))
    .sort((a, b) => a.d - b.d);

  const breakRank = teamDistances.findIndex(v => v.tank.id === self.id);
  const nearestToHill = breakRank === 0;

  const radioTop = allies.some(a => a.say === "顶");
  const radioBreak = allies.some(a => a.say === "断");
  const radioRed = allies.some(a => a.say === "红");

  let needBreak = false;
  let needScore = false;
  let holdHill = false;

  if (hillActive) {
    needBreak = enemiesInside.length > 0 && (
      nearestToHill ||
      alliesInside.length === 0 ||
      breakRank <= 1 ||
      radioBreak ||
      enemyTeamScore >= targetScore - 20
    );

    if (self.hp < 24 && !nearestToHill && alliesInside.length > 0) {
      needBreak = false;
    }

    needScore = enemiesInside.length === 0 && (
      alliesInside.length < 2 ||
      personalHillScore <= 0 ||
      hill.ownerTeam === self.team && !selfInside && alliesInside.length < 3 ||
      ownTeamScore >= targetScore - 20 ||
      radioTop && self.hp >= 55
    );

    holdHill = needBreak || needScore || ownTeamScore >= targetScore - 10;
  }

  const hillUrgent = hillActive && (
    needBreak ||
    enemyTeamScore >= targetScore - 20 ||
    ownTeamScore >= targetScore - 10
  );

  const ordered = enemies.slice().sort((a, b) => {
    function targetCost(e) {
      let cost = distance(self, e) + e.hp * 0.18;
      if (inHill(e)) cost -= 210;
      if (e.hp <= (rules.damage || 14) * 2) cost -= 55;
      if (radioRed && inHill(e)) cost -= 40;
      return cost;
    }
    return targetCost(a) - targetCost(b);
  });

  const target = ordered.length ? ordered[0] : null;

  function nearestOpenPoint(x, y, preferredRadius) {
    if (!blocked(x, y, R + 1)) return { x, y };

    for (let ring = 0; ring < 4; ring++) {
      const rr = preferredRadius + ring * 24;
      for (let i = 0; i < 16; i++) {
        const a = phase + i * PI2 / 16;
        const px = clamp(hillActive ? hill.x : W / 2, 0, W) +
          Math.cos(a) * rr;
        const py = clamp(hillActive ? hill.y : H / 2, 0, H) +
          Math.sin(a) * rr;
        if (!blocked(px, py, R + 1)) return { x: px, y: py };
      }
    }
    return { x: W / 2, y: H / 2 };
  }

  let goal = null;

  if (hillActive) {
    let enemyX = 0;
    for (const e of enemies) enemyX += e.x;
    const enemySide = enemies.length
      ? (enemyX / enemies.length >= hill.x ? 1 : -1)
      : (self.x < W / 2 ? 1 : -1);

    const insideRadius = Math.max(24, hillRadius - R - 8);
    const outsideRadius = hillRadius + 30;
    const radial = holdHill ? insideRadius : outsideRadius;

    let vx = enemySide * 0.38;
    let vy = 1;
    const vl = Math.hypot(vx, vy);
    vx /= vl;
    vy /= vl;

    goal = nearestOpenPoint(
      hill.x + vx * radial,
      hill.y + vy * radial,
      radial
    );

    const nextShiftTick = hill.nextShiftTick;
    const shiftSoon = nextShiftTick !== undefined &&
      nextShiftTick !== null &&
      nextShiftTick > tick &&
      nextShiftTick - tick <= 180;

    if (shiftSoon && m.shiftWarn !== nextShiftTick) {
      m.shiftWarn = nextShiftTick;
      radio = "转";
    }

    if (shiftSoon && !holdHill && !hillUrgent) {
      goal = nearestOpenPoint(
        goal.x * 0.65 + W / 2 * 0.35,
        goal.y * 0.65 + H / 2 * 0.35,
        radial
      );
    }
  }

  const lowHp = self.hp <= Math.max(28, self.maxHp * 0.3);
  const canHandOff = alliesInside.some(a => a.hp > 45);
  const shouldRest = lowHp && !needBreak && (!hillActive || canHandOff);

  if (!hillUrgent || shouldRest) {
    let bestPickup = null;
    let bestPickupScore = 0;

    for (const p of pickups) {
      const d = distance(self, p);
      let score = 0;

      if (p.type === "heal" && self.hp < self.maxHp * 0.78 && d < 380) {
        score = 210 + (self.maxHp - self.hp) * 2.4 - d * 0.65;
        if (self.hp < 35) score += 180;
      } else if (p.type === "shield" && !self.shield && d < 150) {
        score = 125 - d * 0.45;
      } else if (p.type === "rapid" && !self.rapid && d < 140) {
        score = 115 - d * 0.4;
      }

      if (score <= 0) continue;

      for (const e of enemies) {
        const ed = distXY(e.x, e.y, p.x, p.y);
        if (ed < 120) score -= 180;
        else if (ed < 200) score -= 55;
      }

      if (holdHill && selfInside && !shouldRest) score -= 150;

      if (score > bestPickupScore) {
        bestPickupScore = score;
        bestPickup = p;
      }
    }

    if (bestPickup) {
      goal = { x: bestPickup.x, y: bestPickup.y };
    }
  }

  if (!goal && target) {
    const d = Math.max(1, distance(self, target));
    const rx = (self.x - target.x) / d;
    const ry = (self.y - target.y) / d;
    const desired = shouldRest ? 340 : 255;
    const radial = clamp(desired - d, -100, 120);
    const changingSign = ((Math.floor(tick / 150) + (hash & 3)) & 1)
      ? orbitSign
      : -orbitSign;
    const tangent = shouldRest ? 85 : 115;

    goal = {
      x: self.x + rx * radial - ry * changingSign * tangent,
      y: self.y + ry * radial + rx * changingSign * tangent
    };
  }

  if (!goal) {
    goal = {
      x: W / 2 + Math.cos(phase) * 65,
      y: H / 2 + 85 + Math.sin(phase) * 30
    };
  }

  goal.x = clamp(goal.x, R + 3, W - R - 3);
  goal.y = clamp(goal.y, R + 3, H - R - 3);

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
        m.pathGoal !== goalIndex || hillJustShifted) {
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
    const remaining = b.life > 0 ? Math.min(1.15, b.life) : 1.15;
    const dt = 1 / 30;
    let time = 0;

    for (let i = 0; i < 36 && time < remaining; i++) {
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
    return distXY(b.x, b.y, self.x, self.y) < 760;
  }).sort((a, b) => {
    return distXY(a.x, a.y, self.x, self.y) -
      distXY(b.x, b.y, self.x, self.y);
  }).slice(0, 14);

  const threats = hostileBullets.map(predictBullet);
  const desiredAngle = Math.atan2(
    moveTarget.y - self.y,
    moveTarget.x - self.x
  );
  const currentGoalDistance = distance(self, moveTarget);

  const candidates = [];
  const forwardOffsets = [
    0, 0.32, -0.32, 0.68, -0.68,
    1.08, -1.08, 1.55, -1.55, Math.PI
  ];
  const reverseOffsets = [0, 0.62, -0.62];

  for (const offset of forwardOffsets) {
    candidates.push({ angle: normAngle(desiredAngle + offset), reverse: false, offset });
  }
  for (const offset of reverseOffsets) {
    candidates.push({ angle: normAngle(desiredAngle + offset), reverse: true, offset });
  }

  let bestScore = -Infinity;
  let bestMotionAngle = desiredAngle;
  let bestReverse = false;
  const sampleDt = 0.08;

  for (const candidate of candidates) {
    const motionAngle = candidate.angle;
    const reverse = candidate.reverse;
    const faceAngle = reverse ? normAngle(motionAngle + Math.PI) : motionAngle;

    let heading = self.angle;
    let x = self.x;
    let y = self.y;
    let collision = false;
    const samples = [{ t: 0, x, y }];

    for (let k = 1; k <= 12; k++) {
      heading = normAngle(heading + clamp(
        angleDiff(faceAngle, heading),
        -turnRate * sampleDt,
        turnRate * sampleDt
      ));

      const terrain = terrainAt(x, y);
      let scale = 1;
      if (terrain === 3) scale = mudScale;
      else if (terrain === 4) scale = boostScale;

      const signedSpeed = reverse ? -tankSpeed * scale : tankSpeed * scale;
      const nx = x + Math.cos(heading) * signedSpeed * sampleDt;
      const ny = y + Math.sin(heading) * signedSpeed * sampleDt;

      if (blocked(nx, ny, R + 0.5)) {
        collision = true;
        break;
      }

      x = nx;
      y = ny;
      samples.push({ t: k * sampleDt, x, y });
    }

    if (collision) continue;

    const finalSample = samples[samples.length - 1];
    const goalDistance = distXY(x, y, moveTarget.x, moveTarget.y);
    let score = (currentGoalDistance - goalDistance) * 3.5;

    score -= Math.abs(candidate.offset) * 1.8;
    score -= Math.abs(angleDiff(faceAngle, self.angle)) * 1.25;
    if (candidate.offset === 0 && !reverse) score += 3;

    if (m.lastMotionAngle !== undefined) {
      score -= Math.abs(angleDiff(motionAngle, m.lastMotionAngle)) * 3.2;
    }
    if (m.lastReverse !== undefined && m.lastReverse !== reverse) score -= 2.5;

    const endTerrain = terrainAt(x, y);
    if (endTerrain === 3) score -= 14;
    else if (endTerrain === 4) score += 5;

    if (hillActive) {
      for (const s of samples) {
        const dh = distXY(s.x, s.y, hill.x, hill.y);
        if (hillUrgent && dh > hillRadius - 3) {
          score -= 2300 + (dh - hillRadius + 3) * 22;
        } else if (holdHill && dh > hillRadius + 4) {
          score -= 260 + (dh - hillRadius - 4) * 4;
        }
      }
    }

    for (const path of threats) {
      for (const point of path) {
        if (point.t > finalSample.t) continue;

        const raw = point.t / sampleDt;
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
          score -= 17000 / (0.12 + point.t);
        } else if (d2 < 68 * 68) {
          const d = Math.sqrt(d2);
          score -= (68 - d) * 31 / (0.18 + point.t);
        }
      }
    }

    for (const a of allies) {
      const ad = distXY(x, y, a.x, a.y);
      if (ad < 56) score -= (56 - ad) * 5;
    }

    for (const e of enemies) {
      const ed = distXY(x, y, e.x, e.y);
      if (ed < 82) score -= (82 - ed) * 8;
    }

    const gunCount = Math.min(4, ordered.length);
    for (let i = 0; i < gunCount; i++) {
      const e = ordered[i];
      const d = distXY(x, y, e.x, e.y);
      if (d > 600 || (e.cooldown || 0) > 0.25) continue;

      const enemyAim = Math.atan2(y - e.y, x - e.x);
      const error = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
      if (error < 0.2 && clearLine(e.x, e.y, x, y, 2)) {
        score -= (0.2 - error) * 390;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMotionAngle = motionAngle;
      bestReverse = reverse;
    }
  }

  if (bestScore === -Infinity) {
    bestMotionAngle = desiredAngle;
    bestReverse = true;
  }

  m.lastMotionAngle = bestMotionAngle;
  m.lastReverse = bestReverse;

  let move = bestReverse ? -1 : 1;
  const desiredHeading = bestReverse
    ? normAngle(bestMotionAngle + Math.PI)
    : bestMotionAngle;
  let turn = clamp(angleDiff(desiredHeading, self.angle) * 3.5, -1, 1);

  if (tick % 45 === 0) {
    if (m.stuckCheckTick !== undefined &&
        tick - m.stuckCheckTick >= 45 &&
        tick > 120 &&
        tick >= (m.unstickUntil || 0) &&
        tick >= (m.unstickCooldownUntil || 0)) {
      const travel = distXY(self.x, self.y, m.stuckCheckX, m.stuckCheckY);
      if (travel < 5 && currentGoalDistance > 48) {
        m.unstickUntil = tick + 18;
        m.unstickCooldownUntil = tick + 120;
        m.unstickTurn = orbitSign;
        m.path = null;
      }
    }
    m.stuckCheckTick = tick;
    m.stuckCheckX = self.x;
    m.stuckCheckY = self.y;
  }

  if (tick < (m.unstickUntil || 0)) {
    move = -1;
    turn = 0.7 * (m.unstickTurn || orbitSign);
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
    time = Math.min(time, 2.8);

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
    const end = Math.max(0, shotDistance - 5);

    for (let d = 0; d <= end; d += 4) {
      const x = mx + cs * d;
      const y = my + sn * d;
      if (blocked(x, y, 2.6)) return false;
    }
    return true;
  }

  let solution = null;
  let bestShotScore = Infinity;

  for (const e of ordered) {
    const shot = intercept(e);
    if (shot.time > 2.1 || shot.distance > 680) continue;
    if (!traceShot(shot.angle, shot.distance)) continue;

    let score = shot.time + shot.distance * 0.00025;
    if (inHill(e)) score -= 0.32;
    if (e.hp <= (rules.damage || 14) * 2) score -= 0.28;
    if (radioRed && inHill(e)) score -= 0.12;

    const speed = Math.hypot(e.vx || 0, e.vy || 0);
    if (speed < 25) score -= 0.08;
    else if (speed > tankSpeed * 0.9 && shot.distance > 430) score += 0.12;

    if (score < bestShotScore) {
      bestShotScore = score;
      solution = {
        angle: shot.angle,
        distance: shot.distance,
        target: e
      };
    }
  }

  let aimAngle = self.turretAngle || self.angle;
  if (target) aimAngle = intercept(target).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const targetRadius = solution.target.radius || 18;
    const d = Math.max(50, solution.distance);
    const tolerance = clamp(
      Math.atan2(targetRadius + 7, d) * 0.85,
      0.025,
      0.12
    );

    const aligned = Math.abs(
      angleDiff(self.turretAngle || 0, aimAngle)
    ) < tolerance;

    fire = aligned && (self.cooldown || 0) <= 0.03;
  }

  if (tick === 0) {
    radio = "四席到位，先停分再集火。";
  } else if (hillJustShifted) {
    radio = "转";
  } else if (needBreak && nearestToHill &&
             tick - (m.lastRadioTick || -999) > 100) {
    radio = "断";
  } else if (lowHp && selfInside && canHandOff &&
             tick - (m.lastRadioTick || -999) > 100) {
    radio = "顶";
  } else if (enemiesInside.length &&
             tick - (m.lastRadioTick || -999) > 120) {
    radio = "红";
  }

  const result = { move, turn, aimAngle, fire };

  if (radio) {
    result.say = radio.length > 24 ? radio.slice(0, 24) : radio;
    m.lastRadioTick = tick;
  }

  return result;
}
```