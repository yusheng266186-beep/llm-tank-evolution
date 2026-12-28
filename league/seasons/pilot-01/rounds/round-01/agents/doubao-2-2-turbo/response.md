## 复盘与思考

首轮只有 2 局、合计约 22 秒生存样本，不能据此断言对手固定套路；但两次阵亡的共性很明确：

- 第 1 局在血量已低后仍保持近似直线的横向移动，中弹后没有立刻断视线或转移到掩体，持续被后续炮弹修正命中。
- 第 2 局在左侧边界与砖墙附近出现低速转向，移动指令存在但实际位移不足；现有 `stuckRatio=0` 是整局统计，掩盖了致命前的短时卡位。
- 10 发 3 中、命中率 30%，样本很小，但说明提前量和开火窗口仍需收紧；低血量时继续对枪的收益低于存活收益。

本轮押注是“先活下来，再收残血和稳定射界”：

1. 中弹或低血量后进入短时撤退/找掩体状态，而不是继续环绕对枪。
2. 炮弹规避提前到约 0.75 秒，并同时检查左右逃逸方向的墙体空间。
3. 用 BFS 寻找能挡住最近敌人视线的砖墙/钢墙格；残血治疗和安全区优先级提高。
4. 卡位时锁定脱困方向，必要时倒车，避免目标角随敌人移动反复横跳。
5. 开火使用二次拦截方程计算提前量，并要求预测射界、炮塔误差和冷却同时满足。

主要验证指标：生存帧数是否提高、阵亡前是否仍有连续中弹、低速卡位时长、治疗/护盾拾取数、开火数与命中率。折射弹算法本轮不作为重点：当前 FFA 折射伤害加成有限，且缺少足够反射几何证据，复杂反弹路线的期望收益不如避险和掩体。

## 战术笔记

- FFA 名次分明显偏向存活，前期无把握换血不划算；血量低于约一半、短时间内被命中或被多人锁定时，优先断视线。
- 砖墙可作为临时掩体，但会被击碎；选点优先可达、能挡住最近威胁、不在毒圈外且不踩泥地的位置。
- 炮弹规避不能只看当前距离，要看相对速度下的最近接近时间；逃逸方向必须同时做墙体射线检查。
- 导航仍以网格 BFS 为主，但局部环绕、撤退和脱困要允许临时覆盖路径，避免在墙角反复转向。
- 治疗阈值提前到 62%，紧急治疗在 40% 以下且道具较近时可优先于转点；护盾在无盾时优先级高于快速冷却。
- 待验证：缩圈实际开始时间、砖墙图掩体格存活收益、倒车脱困是否误触发，以及线性提前量在敌人连续变向时的脱靶率。

## 赛后发言

这轮优先减少无把握正面换血：低血量先断视线、躲弹和找掩体，射界稳定时再开火。墙角脱困也会更果断，避免被固定在原地吃炮。

```javascript
function think(state, memory) {
  const rules = state.rules || {};
  const constants = state.constants || {};
  const modeConfig = state.modeConfig || {};
  const dt = state.dt || constants.dt || 1 / 60;
  const tick = state.tick || 0;
  const self = state.self;

  if (!self) {
    return { move: 0, turn: 0, fire: false };
  }

  const arena = state.arena || {};
  const grid = arena.grid || [];
  const tileSize = arena.tileSize || 40;
  const cols = arena.cols || 28;
  const rows = arena.rows || 18;
  const width = arena.width || cols * tileSize;
  const height = arena.height || rows * tileSize;

  const bulletSpeed = rules.bulletSpeed || constants.bulletSpeed || 360;
  const maxHp = self.maxHp || rules.maxHp || 100;
  const bodyRadius = self.radius || constants.tankRadius || 18;
  const bulletRadius = constants.bulletRadius || 3;
  const probeRadius = Math.max(8, bodyRadius * 0.86);
  const mapIndex = (state.scenario || {}).mapIndex || 0;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const normAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  const dist2d = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  if (!memory.ready || memory.version !== (state.rulesVersion || 1)) {
    memory.ready = true;
    memory.version = state.rulesVersion || 1;

    memory.path = [];
    memory.goalKey = '';
    memory.pathRefresh = 0;

    memory.reverseUntil = -1;
    memory.escapeUntil = -1;
    memory.escapeAngle = null;

    memory.stuckCheck = tick + 24;
    memory.stuckCount = 0;
    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.lastMove = 0;
    memory.lastHp = self.hp;
    memory.lastShield = self.shield || 0;
    memory.hurtUntil = -999;

    memory.coverGoal = null;
    memory.coverKey = '';
    memory.coverRefresh = 0;
    memory.targetId = null;

    let hash = 0;
    const idText = String(self.id == null ? '' : self.id);
    for (let i = 0; i < idText.length; i++) {
      hash = (hash * 31 + idText.charCodeAt(i)) | 0;
    }
    memory.strafeDir = (hash & 1) ? 1 : -1;
  }

  function isWallCell(c, r) {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
    const row = grid[r];
    if (!row) return true;
    const t = row[c];
    return t === 1 || t === 2;
  }

  function circleHitsWall(x, y, radius) {
    if (
      x - radius < 0 || y - radius < 0 ||
      x + radius > width || y + radius > height
    ) {
      return true;
    }

    const c0 = Math.floor((x - radius) / tileSize);
    const c1 = Math.floor((x + radius) / tileSize);
    const r0 = Math.floor((y - radius) / tileSize);
    const r1 = Math.floor((y + radius) / tileSize);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
        const t = grid[r] && grid[r][c];
        if (t !== 1 && t !== 2) continue;

        const nearestX = clamp(x, c * tileSize, (c + 1) * tileSize);
        const nearestY = clamp(y, r * tileSize, (r + 1) * tileSize);
        const dx = x - nearestX;
        const dy = y - nearestY;

        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  function rayDistance(x, y, angle, maxDistance, radius) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const steps = Math.max(1, Math.ceil(maxDistance / 5));

    for (let i = 1; i <= steps; i++) {
      const d = maxDistance * i / steps;
      if (circleHitsWall(x + dx * d, y + dy * d, radius)) {
        return Math.max(0, d - 4);
      }
    }
    return maxDistance;
  }

  function segmentBlocked(x1, y1, x2, y2, radius) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return circleHitsWall(x2, y2, radius);

    const steps = Math.max(1, Math.ceil(distance / 5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (circleHitsWall(x1 + dx * t, y1 + dy * t, radius)) return true;
    }
    return false;
  }

  function nearestFreeCell(c, r) {
    c = clamp(c, 0, cols - 1);
    r = clamp(r, 0, rows - 1);
    if (!isWallCell(c, r)) return { c, r };

    for (let ring = 1; ring <= 7; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (!isWallCell(nc, nr)) return { c: nc, r: nr };
        }
      }
    }
    return null;
  }

  function findPath(targetX, targetY) {
    let startC = clamp(Math.floor(self.x / tileSize), 0, cols - 1);
    let startR = clamp(Math.floor(self.y / tileSize), 0, rows - 1);
    const targetC = clamp(Math.floor(targetX / tileSize), 0, cols - 1);
    const targetR = clamp(Math.floor(targetY / tileSize), 0, rows - 1);

    if (isWallCell(startC, startR)) {
      const startFree = nearestFreeCell(startC, startR);
      if (!startFree) return [];
      startC = startFree.c;
      startR = startFree.r;
    }

    const goal = nearestFreeCell(targetC, targetR);
    if (!goal) return [];

    const startId = startR * cols + startC;
    const goalId = goal.r * cols + goal.c;

    if (startId === goalId) return [{ x: targetX, y: targetY }];

    const totalCells = cols * rows;
    const previous = new Int16Array(totalCells).fill(-2);
    const queue = new Int16Array(totalCells);
    let head = 0;
    let tail = 0;
    let found = false;

    previous[startId] = -1;
    queue[tail++] = startId;

    const directions = [
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];

    while (head < tail) {
      const id = queue[head++];
      if (id === goalId) {
        found = true;
        break;
      }

      const c = id % cols;
      const r = (id - c) / cols;

      for (const [dc, dr] of directions) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;

        const nid = nr * cols + nc;
        if (previous[nid] !== -2 || isWallCell(nc, nr)) continue;

        previous[nid] = id;
        queue[tail++] = nid;
      }
    }

    if (!found || previous[goalId] === -2) return [];

    const path = [];
    let current = goalId;
    let guard = 0;

    while (current !== startId && current >= 0 && guard++ < totalCells) {
      const c = current % cols;
      const r = (current - c) / cols;
      path.push({
        x: (c + 0.5) * tileSize,
        y: (r + 0.5) * tileSize
      });
      current = previous[current];
    }

    path.reverse();
    path.push({ x: targetX, y: targetY });
    return path;
  }

  function navigateTo(goalX, goalY, force) {
    const key =
      Math.floor(goalX / tileSize) + ':' +
      Math.floor(goalY / tileSize);

    if (
      force ||
      tick >= memory.pathRefresh ||
      memory.goalKey !== key ||
      memory.path.length === 0
    ) {
      memory.path = findPath(goalX, goalY);
      memory.goalKey = key;
      memory.pathRefresh = tick + 18;
    }

    while (memory.path.length) {
      const p = memory.path[0];
      if (dist2d(self.x, self.y, p.x, p.y) < 20) {
        memory.path.shift();
      } else {
        break;
      }
    }

    const goalDistance = dist2d(self.x, self.y, goalX, goalY);

    if (goalDistance < 22) {
      return {
        angle: Math.atan2(goalY - self.y, goalX - self.x),
        arrived: true
      };
    }

    if (memory.path.length) {
      const p = memory.path[0];
      return {
        angle: Math.atan2(p.y - self.y, p.x - self.x),
        arrived: false
      };
    }

    return {
      angle: Math.atan2(goalY - self.y, goalX - self.x),
      arrived: false
    };
  }

  function chooseFreeHeading() {
    let bestAngle = self.angle;
    let bestScore = -Infinity;

    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * Math.PI * 2;
      const clear = rayDistance(self.x, self.y, angle, 48, probeRadius);
      const turnPenalty = Math.abs(normAngle(angle - self.angle)) * 4;
      const score = clear - turnPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestAngle = angle;
      }
    }
    return bestAngle;
  }

  function avoidWalls(angle) {
    const lookAhead = 46;
    const clear = rayDistance(
      self.x, self.y, angle, lookAhead, probeRadius
    );

    if (clear > lookAhead - 8) return angle;

    const offsets = [
      0.22, -0.22, 0.45, -0.45, 0.75, -0.75,
      1.1, -1.1, 1.55, -1.55, 2.1, -2.1, Math.PI
    ];

    let bestAngle = angle;
    let bestScore = -Infinity;

    for (const offset of offsets) {
      const candidate = angle + offset;
      const candidateClear = rayDistance(
        self.x, self.y, candidate, lookAhead, probeRadius
      );

      if (candidateClear < 18) continue;

      const score = candidateClear - Math.abs(offset) * 26;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = candidate;
      }
    }

    return bestAngle;
  }

  function getBulletDodge() {
    let best = null;

    for (const bullet of state.bullets || []) {
      if (!bullet || bullet.owner === self.id) continue;

      if (
        bullet.team != null &&
        self.team != null &&
        bullet.team === self.team
      ) {
        continue;
      }

      const rx = bullet.x - self.x;
      const ry = bullet.y - self.y;
      const vx = (bullet.vx || 0) - (self.vx || 0);
      const vy = (bullet.vy || 0) - (self.vy || 0);
      const velocitySq = vx * vx + vy * vy;

      let timeToClosest = 0;
      if (velocitySq > 1) {
        timeToClosest = -(rx * vx + ry * vy) / velocitySq;
      }

      if (timeToClosest < 0 || timeToClosest > 0.78) continue;

      const closestX = rx + vx * timeToClosest;
      const closestY = ry + vy * timeToClosest;
      const missDistance = Math.hypot(closestX, closestY);
      const hitDistance = bodyRadius + bulletRadius + 9;

      if (missDistance >= hitDistance) continue;

      const cross = vx * ry - vy * rx;
      const bulletAngle = Math.atan2(vy, vx);
      const sideAngle =
        bulletAngle + (cross >= 0 ? Math.PI / 2 : -Math.PI / 2);

      let escapeAngle = sideAngle;
      let escapeScore = -Infinity;

      for (const offset of [0, 0.32, -0.32, 0.68, -0.68]) {
        const candidate = sideAngle + offset;
        const clear = rayDistance(
          self.x, self.y, candidate, 54, probeRadius
        );
        const score = clear - Math.abs(offset) * 12;

        if (score > escapeScore) {
          escapeScore = score;
          escapeAngle = candidate;
        }
      }

      const urgency =
        (1 - timeToClosest / 0.78) * 0.75 +
        clamp((hitDistance - missDistance) / hitDistance, 0, 1) * 0.85 +
        (timeToClosest < 0.24 ? 0.35 : 0);

      if (!best || urgency > best.urgency) {
        best = { angle: escapeAngle, urgency, time: timeToClosest };
      }
    }

    return best;
  }

  function getZoneInfo() {
    let zx = width / 2;
    let zy = height / 2;
    let radius = Math.min(width, height) * 0.5;
    let active = false;

    const zone = state.zone;
    if (
      zone &&
      zone.active &&
      Number.isFinite(zone.x) &&
      Number.isFinite(zone.y) &&
      Number.isFinite(zone.radius) &&
      zone.radius > 20
    ) {
      active = true;
      zx = zone.x;
      zy = zone.y;
      radius = zone.radius;
    }

    const distance = dist2d(self.x, self.y, zx, zy);
    const safeMargin = bodyRadius + 30;

    return {
      active,
      x: zx,
      y: zy,
      radius,
      distance,
      danger: active && distance > radius - safeMargin,
      critical: active && distance > radius - bodyRadius - 8
    };
  }

  const zoneInfo = getZoneInfo();

  function choosePickup() {
    let best = null;

    for (const pickup of state.pickups || []) {
      if (!pickup) continue;

      const distance = dist2d(self.x, self.y, pickup.x, pickup.y);
      if (distance > 390) continue;

      let priority = 0;
      let urgent = false;

      if (pickup.type === 'heal') {
        if (self.hp > maxHp * 0.62) continue;
        urgent = self.hp < maxHp * 0.4 && distance < 290;
        priority = urgent ? 190 : self.hp < maxHp * 0.52 ? 145 : 82;
      } else if (pickup.type === 'shield') {
        if ((self.shield || 0) >= 1 || self.hp > maxHp * 0.92) continue;
        priority = 92;
      } else if (pickup.type === 'rapid') {
        if (self.hp < maxHp * 0.55) continue;
        priority = 42;
      } else {
        continue;
      }

      if (
        zoneInfo.active &&
        dist2d(pickup.x, pickup.y, zoneInfo.x, zoneInfo.y) >
          zoneInfo.radius - 16
      ) {
        continue;
      }

      const score = distance - priority;
      if (!best || score < best.score) {
        best = { pickup, distance, score, urgent };
      }
    }

    return best;
  }

  function enemyIsAiming(enemy) {
    if (!Number.isFinite(enemy.turretAngle)) return false;

    const aimAtMe = Math.atan2(
      self.y - enemy.y,
      self.x - enemy.x
    );
    const error = Math.abs(normAngle(aimAtMe - enemy.turretAngle));
    const ready = enemy.cooldown == null || enemy.cooldown < 0.35;

    return error < 0.17 && ready;
  }

  function interceptPoint(enemy) {
    const rx = enemy.x - self.x;
    const ry = enemy.y - self.y;
    const vx = enemy.vx || 0;
    const vy = enemy.vy || 0;

    const a = vx * vx + vy * vy - bulletSpeed * bulletSpeed;
    const b = 2 * (rx * vx + ry * vy);
    const c = rx * rx + ry * ry;

    let time = NaN;
    const discriminant = b * b - 4 * a * c;

    if (Math.abs(a) > 1e-6) {
      if (discriminant >= 0) {
        const root = Math.sqrt(discriminant);
        const t1 = (-b - root) / (2 * a);
        const t2 = (-b + root) / (2 * a);

        if (t1 > 0.02) time = t1;
        if (t2 > 0.02 && (!Number.isFinite(time) || t2 < time)) time = t2;
      }
    } else if (Math.abs(b) > 1e-6) {
      time = -c / b;
    }

    if (!Number.isFinite(time) || time <= 0 || time > 2.5) {
      time = Math.max(0.05, Math.sqrt(c) / bulletSpeed);

      for (let i = 0; i < 4; i++) {
        const px = enemy.x + vx * time;
        const py = enemy.y + vy * time;
        time = dist2d(self.x, self.y, px, py) / bulletSpeed;
      }
    }

    return {
      x: enemy.x + vx * time,
      y: enemy.y + vy * time,
      time
    };
  }

  const nearEnemies = [];

  for (const enemy of state.enemies || []) {
    if (!enemy || enemy.hp <= 0 || enemy.id === self.id) continue;

    const distance = dist2d(self.x, self.y, enemy.x, enemy.y);
    if (distance <= 560) {
      nearEnemies.push({ enemy, distance });
    }
  }

  nearEnemies.sort((a, b) => a.distance - b.distance);

  function chooseTarget() {
    let best = null;

    for (const enemy of state.enemies || []) {
      if (!enemy || enemy.hp <= 0 || enemy.id === self.id) continue;

      const distance = dist2d(self.x, self.y, enemy.x, enemy.y);
      if (distance > 720) continue;

      const hasLOS = !segmentBlocked(
        self.x, self.y, enemy.x, enemy.y, bulletRadius + 0.5
      );

      let score =
        distance * (hasLOS ? 0.72 : 1.14) +
        (enemy.hp || 0) * 0.28;

      if ((enemy.hp || 0) < 34) score -= 58;
      if (enemy.id === memory.targetId) score -= 24;
      if (enemyIsAiming(enemy)) score -= 18;

      if (!best || score < best.score) {
        const predicted = interceptPoint(enemy);
        const predictedDistance = dist2d(
          self.x, self.y, predicted.x, predicted.y
        );
        const fireLOS = !segmentBlocked(
          self.x, self.y,
          predicted.x, predicted.y,
          bulletRadius + 0.5
        );

        best = {
          enemy,
          distance,
          hasLOS,
          score,
          predictedX: predicted.x,
          predictedY: predicted.y,
          predictedDistance,
          predictedAngle: Math.atan2(
            predicted.y - self.y,
            predicted.x - self.x
          ),
          fireLOS
        };
      }
    }

    memory.targetId = best ? best.enemy.id : null;
    return best;
  }

  const targetInfo = chooseTarget();
  const pickupInfo = choosePickup();
  const dodgeInfo = getBulletDodge();

  function chooseCover(threats) {
    if (!threats.length) return null;

    const startC = clamp(Math.floor(self.x / tileSize), 0, cols - 1);
    const startR = clamp(Math.floor(self.y / tileSize), 0, rows - 1);
    const totalCells = cols * rows;

    const distances = new Int16Array(totalCells).fill(-1);
    const queue = new Int16Array(totalCells);
    let head = 0;
    let tail = 0;

    const startId = startR * cols + startC;
    distances[startId] = 0;
    queue[tail++] = startId;

    const directions = [
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];

    let best = null;
    let bestScore = -Infinity;

    while (head < tail) {
      const id = queue[head++];
      const c = id % cols;
      const r = (id - c) / cols;
      const cellDistance = distances[id];

      if (cellDistance <= 16) {
        const cx = (c + 0.5) * tileSize;
        const cy = (r + 0.5) * tileSize;

        const zoneSafe =
          !zoneInfo.active ||
          dist2d(cx, cy, zoneInfo.x, zoneInfo.y) <=
            zoneInfo.radius - bodyRadius - 12;

        if (zoneSafe) {
          let blockedCount = 0;
          let exposedCount = 0;
          let nearestThreatDistance = Infinity;

          for (const item of threats.slice(0, 3)) {
            const ex = item.enemy.x;
            const ey = item.enemy.y;
            const d = dist2d(cx, cy, ex, ey);
            nearestThreatDistance = Math.min(nearestThreatDistance, d);

            const blocked = segmentBlocked(
              cx, cy, ex, ey, bulletRadius + 0.5
            );

            if (blocked) blockedCount++;
            else exposedCount++;
          }

          const terrain = grid[r] && grid[r][c];
          let terrainScore = 0;
          if (terrain === 3) terrainScore -= 10;
          if (terrain === 4) terrainScore += 6;

          const score =
            -cellDistance * 2.1 +
            blockedCount * 92 -
            exposedCount * 28 +
            Math.min(nearestThreatDistance, 430) * 0.055 +
            terrainScore +
            (blockedCount > 0 ? 18 : 0);

          if (score > bestScore) {
            bestScore = score;
            best = { x: cx, y: cy, c, r };
          }
        }
      }

      for (const [dc, dr] of directions) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;

        const nid = nr * cols + nc;
        if (distances[nid] !== -1 || isWallCell(nc, nr)) continue;

        distances[nid] = cellDistance + 1;
        queue[tail++] = nid;
      }
    }

    return best;
  }

  if (memory.lastHp != null) {
    const hpDrop = self.hp < memory.lastHp - 0.5;
    const shieldDrop =
      (self.shield || 0) < (memory.lastShield || 0) - 0.5;

    if (hpDrop || shieldDrop) {
      memory.hurtUntil = tick + 105;
      memory.strafeDir *= -1;
    }
  }

  memory.lastHp = self.hp;
  memory.lastShield = self.shield || 0;

  const lowHp = self.hp < maxHp * 0.52;
  const recentlyHit = tick < memory.hurtUntil;
  const outnumbered = nearEnemies.length >= 2;
  const aimedAt =
    nearEnemies.length > 0 &&
    enemyIsAiming(nearEnemies[0].enemy) &&
    self.hp < maxHp * 0.74;

  const retreat = lowHp || recentlyHit || outnumbered || aimedAt;

  let desiredAngle = null;
  let navigationGoal = null;
  let holdOnArrive = false;
  let emergencyDodge = false;
  let forceNavigation = false;

  if (dodgeInfo && dodgeInfo.urgency > 0.5) {
    desiredAngle = dodgeInfo.angle;
    emergencyDodge = true;
    memory.escapeUntil = Math.max(memory.escapeUntil, tick + 11);
    memory.escapeAngle = dodgeInfo.angle;
  } else if (pickupInfo && pickupInfo.urgent) {
    navigationGoal = { x: pickupInfo.pickup.x, y: pickupInfo.pickup.y };
  } else if (zoneInfo.danger) {
    navigationGoal = { x: zoneInfo.x, y: zoneInfo.y };
  } else if (retreat) {
    if (tick >= memory.coverRefresh || !memory.coverGoal) {
      const cover = chooseCover(nearEnemies);
      if (cover) {
        memory.coverGoal = { x: cover.x, y: cover.y };
        memory.coverKey = cover.c + ':' + cover.r;
        memory.coverRefresh = tick + 21;
        forceNavigation = true;
      } else {
        memory.coverGoal = null;
      }
    }

    if (memory.coverGoal) {
      navigationGoal = memory.coverGoal;
      holdOnArrive = true;
    } else if (nearEnemies.length) {
      const enemy = nearEnemies[0].enemy;
      const away = Math.atan2(self.y - enemy.y, self.x - enemy.x);
      desiredAngle = away + memory.strafeDir * 0.45;
    } else {
      navigationGoal = { x: width / 2, y: height / 2 };
    }
  } else if (pickupInfo) {
    navigationGoal = { x: pickupInfo.pickup.x, y: pickupInfo.pickup.y };
  } else if (targetInfo) {
    const enemy = targetInfo.enemy;
    const distance = targetInfo.distance;
    const preferredRange =
      mapIndex === 2 ? 345 :
      mapIndex === 1 ? 205 :
      mapIndex === 3 ? 265 :
      270;

    if (targetInfo.hasLOS && distance <= preferredRange + 82) {
      if (distance < preferredRange * 0.62) {
        desiredAngle = Math.atan2(self.y - enemy.y, self.x - enemy.x);
      } else {
        const ux = (self.x - enemy.x) / (distance || 1);
        const uy = (self.y - enemy.y) / (distance || 1);
        const radial = clamp((preferredRange - distance) / 75, -1, 1);
        const direction = memory.strafeDir;

        const tangentX = -uy * direction;
        const tangentY = ux * direction;
        const moveX = tangentX * 0.92 - ux * radial * 0.78;
        const moveY = tangentY * 0.92 - uy * radial * 0.78;
        let orbitAngle = Math.atan2(moveY, moveX);

        if (
          rayDistance(self.x, self.y, orbitAngle, 46, probeRadius) < 24
        ) {
          memory.strafeDir *= -1;
          const newTangentX = -uy * memory.strafeDir;
          const newTangentY = ux * memory.strafeDir;
          orbitAngle = Math.atan2(
            newTangentX * 0.92 - ux * radial * 0.78,
            newTangentY * 0.92 - uy * radial * 0.78
          );
        }

        desiredAngle = orbitAngle;
      }
    } else if (
      self.hp > maxHp * 0.68 &&
      (enemy.hp < 34 || distance < 285)
    ) {
      navigationGoal = {
        x: targetInfo.predictedX,
        y: targetInfo.predictedY
      };
    } else {
      const roamAngle = tick * 0.0032;
      navigationGoal = {
        x: width / 2 + Math.cos(roamAngle) * 115,
        y: height / 2 + Math.sin(roamAngle) * 115
      };
    }
  } else {
    const centerDistance = dist2d(
      self.x, self.y, width / 2, height / 2
    );

    if (centerDistance < 95) {
      const roamAngle = tick * 0.004;
      navigationGoal = {
        x: width / 2 + Math.cos(roamAngle) * 110,
        y: height / 2 + Math.sin(roamAngle) * 110
      };
    } else {
      navigationGoal = { x: width / 2, y: height / 2 };
    }
  }

  let hold = false;

  if (navigationGoal) {
    const nav = navigateTo(
      navigationGoal.x,
      navigationGoal.y,
      forceNavigation
    );

    if (nav.arrived && holdOnArrive) {
      hold = true;
    } else {
      desiredAngle = nav.angle;
    }
  }

  if (desiredAngle == null || !Number.isFinite(desiredAngle)) {
    desiredAngle = self.angle;
  }

  if (!emergencyDodge && tick < memory.escapeUntil) {
    if (Number.isFinite(memory.escapeAngle)) {
      desiredAngle = memory.escapeAngle;
    }
  } else if (!emergencyDodge) {
    desiredAngle = avoidWalls(desiredAngle);
  }

  const frontClear = rayDistance(
    self.x, self.y, self.angle, 34, probeRadius
  );
  const rearClear = rayDistance(
    self.x, self.y, self.angle + Math.PI, 30, probeRadius
  );

  let targetFacing = desiredAngle;
  let move = 0;
  let turn = 0;
  let reversing = tick < memory.reverseUntil && rearClear > 20;

  if (
    !reversing &&
    frontClear < 18 &&
    Math.abs(normAngle(desiredAngle - self.angle)) > 1.0 &&
    rearClear > 24
  ) {
    reversing = true;
  }

  if (reversing) {
    targetFacing = desiredAngle + Math.PI;
    move = -0.72;
  } else if (hold) {
    targetFacing = self.angle;
    move = 0;
  } else {
    const error = Math.abs(normAngle(desiredAngle - self.angle));

    if (error < 0.35) move = 1;
    else if (error < 0.9) move = 0.55;
    else move = 0;
  }

  turn = clamp(
    normAngle(targetFacing - self.angle) * 2.7,
    -1,
    1
  );

  const speed = Math.hypot(self.vx || 0, self.vy || 0);

  if (tick >= memory.stuckCheck) {
    if (Math.abs(memory.lastMove) > 0.55 && speed < 20) {
      memory.stuckCount++;

      if (memory.stuckCount >= 2) {
        memory.escapeUntil = tick + 42;
        memory.escapeAngle = chooseFreeHeading();
        memory.pathRefresh = 0;
        memory.coverRefresh = 0;

        if (rearClear > 20) {
          memory.reverseUntil = tick + 26;
        }

        memory.stuckCount = 0;
      }
    } else {
      memory.stuckCount = 0;
    }

    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.stuckCheck = tick + 24;
  }

  memory.lastMove = move;

  const turretAngle = Number.isFinite(self.turretAngle)
    ? self.turretAngle
    : self.angle;

  let aimAngle = turretAngle;
  let fire = false;

  if (targetInfo) {
    aimAngle = targetInfo.predictedAngle;

    const aimError = Math.abs(normAngle(aimAngle - turretAngle));
    const targetRadius = targetInfo.enemy.radius || bodyRadius;
    const angularRadius = Math.asin(
      clamp(
        (targetRadius + bulletRadius + 3) /
          Math.max(50, targetInfo.predictedDistance),
        -1,
        1
      )
    );
    const aimTolerance = Math.max(0.024, angularRadius * 0.88);
    const cooldownReady = (self.cooldown || 0) <= dt * 3.2;

    if (
      cooldownReady &&
      targetInfo.predictedDistance < 540 &&
      targetInfo.fireLOS &&
      aimError < aimTolerance
    ) {
      fire = true;
    }
  } else if (Number.isFinite(desiredAngle)) {
    aimAngle = desiredAngle;
  }

  return {
    move,
    turn,
    aimAngle,
    fire
  };
}
```