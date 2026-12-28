## 复盘与思考

首轮没有实战账本，先按题面参数建立可核验假设：

1. **生存优先于击杀**：单发伤害 14、冷却 0.82 秒，正面换血收益不稳定；保持中距离、横向移动和卡墙视野更可能活到后期。
2. **地形可用于断弹**：钢墙不可摧毁，砖墙会吸收子弹；没有可靠穿透收益时，不浪费火力打墙，优先寻找有射线的射击窗口。
3. **缩圈是确定性压力**：圈外持续掉血且无视护盾，因此缩圈避险优先级高于追击和拾取。
4. **炮弹可短期预判**：按目标速度做三段线性提前量，并检测炮口到预判点是否被墙挡住；近距离才允许较高瞄准误差。
5. **主要风险是导航卡死**：BFS 只把砖墙/钢墙视为障碍，不模拟敌方车体，因此额外加入前方探墙、受阻倒车、方向翻转和定期重算路径。

本轮放弃复杂的反弹几何计算：当前反弹伤害加成为 0，且只有 1 次反弹，折射狙杀的期望收益不如直接规避和稳定射击。验证指标为存活时间、缩圈外停留时间、撞墙/卡死次数、开火窗口命中率，以及低血量时治疗道具的获取效率。

## 战术笔记

- 导航：网格 BFS 寻路，每 20 帧或目标格变化时重算；遇连续低位移触发短时倒车并更换环绕方向。
- 交战：开阔图保持约 350 距离，砖墙图缩短到约 215，其他图约 275；有视线且距离合适时横向环绕，过远追击、过近拉开。
- 避险：计算未来 0.5 秒内炮弹与车体的最近接近点，选择更开阔的垂直方向规避。
- 道具：残血治疗优先级最高，其次护盾和快速冷却；危险圈外的道具不贪。
- 待验证：实际缩圈开始时间、砖墙图绕路效率、倒车脱困是否过度触发，以及提前量在敌方变向时的脱靶率。

## 赛后发言

这版先把“少撞墙、少站圈外、少接无把握的正面枪”做好，击杀交给稳定先手和残血收割。下一轮会按实际阵亡原因继续收紧避险和转点时机。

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
  const probeRadius = bodyRadius * 0.88;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const normAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  if (!memory.ready || memory.version !== (state.rulesVersion || 1)) {
    memory.ready = true;
    memory.version = state.rulesVersion || 1;
    memory.path = [];
    memory.goalKey = '';
    memory.nextPathTick = 0;
    memory.reverseUntil = -1;
    memory.nextStuckCheck = tick + 30;
    memory.stuckCount = 0;
    memory.lastX = self.x;
    memory.lastY = self.y;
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

  function hitsWall(x, y, radius) {
    if (x - radius < 0 || y - radius < 0 ||
        x + radius > width || y + radius > height) {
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

  function rayClearDistance(x, y, angle, maxDistance, radius) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const steps = Math.max(1, Math.ceil(maxDistance / 6));

    for (let i = 1; i <= steps; i++) {
      const d = maxDistance * i / steps;
      if (hitsWall(x + dx * d, y + dy * d, radius)) {
        return Math.max(0, d - 6);
      }
    }
    return maxDistance;
  }

  function segmentClear(x1, y1, x2, y2, radius) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return !hitsWall(x2, y2, radius);

    const steps = Math.max(1, Math.ceil(distance / 6));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (hitsWall(x1 + dx * t, y1 + dy * t, radius)) return false;
    }
    return true;
  }

  function nearestFreeCell(c, r) {
    c = clamp(c, 0, cols - 1);
    r = clamp(r, 0, rows - 1);
    if (!isWallCell(c, r)) return { c, r };

    for (let ring = 1; ring <= 6; ring++) {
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
    const startC = clamp(Math.floor(self.x / tileSize), 0, cols - 1);
    const startR = clamp(Math.floor(self.y / tileSize), 0, rows - 1);
    const targetC = clamp(Math.floor(targetX / tileSize), 0, cols - 1);
    const targetR = clamp(Math.floor(targetY / tileSize), 0, rows - 1);
    const goal = nearestFreeCell(targetC, targetR);

    if (!goal) return [];

    const startId = startR * cols + startC;
    const goalId = goal.r * cols + goal.c;

    if (startId === goalId) {
      return [{ x: targetX, y: targetY }];
    }

    const totalCells = cols * rows;
    const previous = new Int16Array(totalCells).fill(-2);
    const queue = new Int16Array(totalCells);
    let head = 0;
    let tail = 0;

    previous[startId] = -1;
    queue[tail++] = startId;

    let found = false;

    while (head < tail) {
      const id = queue[head++];
      if (id === goalId) {
        found = true;
        break;
      }

      const c = id % cols;
      const r = (id - c) / cols;

      if (c + 1 < cols) {
        const nid = id + 1;
        if (previous[nid] === -2 && !isWallCell(c + 1, r)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (c - 1 >= 0) {
        const nid = id - 1;
        if (previous[nid] === -2 && !isWallCell(c - 1, r)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (r + 1 < rows) {
        const nid = id + cols;
        if (previous[nid] === -2 && !isWallCell(c, r + 1)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
      }
      if (r - 1 >= 0) {
        const nid = id - cols;
        if (previous[nid] === -2 && !isWallCell(c, r - 1)) {
          previous[nid] = id;
          queue[tail++] = nid;
        }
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

  function pathWaypoint(goalX, goalY, force) {
    const key = Math.floor(goalX / tileSize) + ':' + Math.floor(goalY / tileSize);

    if (
      force ||
      tick >= memory.nextPathTick ||
      memory.goalKey !== key ||
      !memory.path.length
    ) {
      memory.path = findPath(goalX, goalY);
      memory.goalKey = key;
      memory.nextPathTick = tick + 20;
    }

    while (memory.path.length) {
      const p = memory.path[0];
      if (Math.hypot(p.x - self.x, p.y - self.y) < 15) {
        memory.path.shift();
      } else {
        break;
      }
    }

    if (memory.path.length) return memory.path[0];
    return { x: goalX, y: goalY };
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

      if (timeToClosest < 0 || timeToClosest > 0.5) continue;

      const closestX = rx + vx * timeToClosest;
      const closestY = ry + vy * timeToClosest;
      const missDistance = Math.hypot(closestX, closestY);
      const hitDistance = bodyRadius + (bullet.radius || 3) + 9;

      if (missDistance >= hitDistance) continue;

      const bulletAngle = Math.atan2(bullet.vy || 0, bullet.vx || 0);
      const leftAngle = bulletAngle + Math.PI / 2;
      const rightAngle = bulletAngle - Math.PI / 2;
      const leftClear = rayClearDistance(
        self.x, self.y, leftAngle, 48, probeRadius
      );
      const rightClear = rayClearDistance(
        self.x, self.y, rightAngle, 48, probeRadius
      );

      const cross = (bullet.vx || 0) * ry - (bullet.vy || 0) * rx;
      let dodgeAngle;

      if (Math.abs(leftClear - rightClear) < 6) {
        dodgeAngle = cross >= 0 ? leftAngle : rightAngle;
      } else {
        dodgeAngle = leftClear > rightClear ? leftAngle : rightAngle;
      }

      const urgency =
        (1 - timeToClosest / 0.5) +
        (missDistance < hitDistance - 7 ? 0.7 : 0);

      if (!best || urgency > best.urgency) {
        best = { angle: dodgeAngle, urgency };
      }
    }

    return best;
  }

  function chooseTarget() {
    let best = null;

    for (const enemy of state.enemies || []) {
      if (!enemy || enemy.hp <= 0 || enemy.id === self.id) continue;

      const dx = enemy.x - self.x;
      const dy = enemy.y - self.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 760) continue;

      const hasLOS = segmentClear(
        self.x, self.y, enemy.x, enemy.y, 3
      );

      let score =
        distance * (hasLOS ? 0.78 : 1.18) +
        (enemy.hp || 0) * 0.35;

      if (enemy.id === memory.targetId) score -= 40;

      if (!best || score < best.score) {
        best = { enemy, distance, hasLOS, score };
      }
    }

    if (!best) {
      memory.targetId = null;
      return null;
    }

    memory.targetId = best.enemy.id;

    let predictedX = best.enemy.x;
    let predictedY = best.enemy.y;

    for (let i = 0; i < 3; i++) {
      const travelTime =
        Math.hypot(predictedX - self.x, predictedY - self.y) / bulletSpeed;
      predictedX = best.enemy.x + (best.enemy.vx || 0) * travelTime;
      predictedY = best.enemy.y + (best.enemy.vy || 0) * travelTime;
    }

    best.predictedX = predictedX;
    best.predictedY = predictedY;
    best.predictedDistance = Math.hypot(
      predictedX - self.x,
      predictedY - self.y
    );
    best.predictedAngle = Math.atan2(
      predictedY - self.y,
      predictedX - self.x
    );
    best.fireLOS = segmentClear(
      self.x, self.y, predictedX, predictedY, 3
    );

    return best;
  }

  const zone = state.zone;
  let zoneDanger = false;
  let zoneX = width / 2;
  let zoneY = height / 2;

  if (
    zone &&
    zone.active &&
    Number.isFinite(zone.x) &&
    Number.isFinite(zone.y)
  ) {
    zoneX = zone.x;
    zoneY = zone.y;
    const zoneDistance = Math.hypot(self.x - zoneX, self.y - zoneY);
    const safeRadius = (zone.radius || 0) - 26;
    if (zoneDistance > safeRadius) zoneDanger = true;
  }

  function choosePickup() {
    let best = null;

    for (const pickup of state.pickups || []) {
      if (!pickup) continue;

      const distance = Math.hypot(pickup.x - self.x, pickup.y - self.y);
      if (distance > 300) continue;

      let priority = 0;

      if (pickup.type === 'heal') {
        if (self.hp > maxHp * 0.75) continue;
        priority = self.hp < maxHp * 0.45 ? 160 : 90;
      } else if (pickup.type === 'shield') {
        if ((self.shield || 0) >= 1) continue;
        priority = 70;
      } else if (pickup.type === 'rapid') {
        priority = 45;
      } else {
        continue;
      }

      if (
        zone &&
        zone.active &&
        Math.hypot(pickup.x - zoneX, pickup.y - zoneY) >
          (zone.radius || 0) - 18
      ) {
        continue;
      }

      const score = distance - priority;
      if (!best || score < best.score) {
        best = { pickup, distance, score };
      }
    }

    return best;
  }

  const targetInfo = chooseTarget();
  const pickupInfo = choosePickup();
  const dodgeInfo = getBulletDodge();

  let travelAngle = Math.atan2(height / 2 - self.y, width / 2 - self.x);
  let usePath = true;
  let goalX = width / 2;
  let goalY = height / 2;

  const urgentHeal =
    pickupInfo &&
    pickupInfo.pickup.type === 'heal' &&
    self.hp < maxHp * 0.42 &&
    pickupInfo.distance < 260;

  if (dodgeInfo && dodgeInfo.urgency > 1.05) {
    travelAngle = dodgeInfo.angle;
    usePath = false;
  } else if (zoneDanger) {
    goalX = zoneX;
    goalY = zoneY;
    usePath = true;
  } else if (dodgeInfo && dodgeInfo.urgency > 0.72) {
    travelAngle = dodgeInfo.angle;
    usePath = false;
  } else if (urgentHeal) {
    goalX = pickupInfo.pickup.x;
    goalY = pickupInfo.pickup.y;
    usePath = true;
  } else if (targetInfo) {
    const mapIndex = (state.scenario || {}).mapIndex || 0;
    const preferredRange =
      mapIndex === 2 ? 350 :
      mapIndex === 1 ? 215 :
      275;

    const enemy = targetInfo.enemy;
    const distance = targetInfo.distance;

    if (!targetInfo.hasLOS || distance > preferredRange + 75) {
      goalX = targetInfo.predictedX;
      goalY = targetInfo.predictedY;
      usePath = true;
    } else if (distance < preferredRange * 0.62) {
      travelAngle = Math.atan2(self.y - enemy.y, self.x - enemy.x);
      usePath = false;
    } else {
      const ux = (self.x - enemy.x) / (distance || 1);
      const uy = (self.y - enemy.y) / (distance || 1);
      const radial = clamp((preferredRange - distance) / 75, -1, 1);
      let direction = memory.strafeDir;

      let tangentX = -uy * direction;
      let tangentY = ux * direction;
      let moveX = tangentX * 0.9 - ux * radial * 0.8;
      let moveY = tangentY * 0.9 - uy * radial * 0.8;
      let orbitAngle = Math.atan2(moveY, moveX);

      if (rayClearDistance(
        self.x, self.y, orbitAngle, 46, probeRadius
      ) < 24) {
        memory.strafeDir *= -1;
        direction = memory.strafeDir;
        tangentX = -uy * direction;
        tangentY = ux * direction;
        moveX = tangentX * 0.9 - ux * radial * 0.8;
        moveY = tangentY * 0.9 - uy * radial * 0.8;
        orbitAngle = Math.atan2(moveY, moveX);
      }

      travelAngle = orbitAngle;
      usePath = false;
    }
  } else if (pickupInfo) {
    goalX = pickupInfo.pickup.x;
    goalY = pickupInfo.pickup.y;
    usePath = true;
  } else {
    const centerDistance = Math.hypot(
      width / 2 - self.x,
      height / 2 - self.y
    );

    if (centerDistance < 90) {
      const roamAngle = tick * 0.004;
      goalX = width / 2 + Math.cos(roamAngle) * 110;
      goalY = height / 2 + Math.sin(roamAngle) * 110;
    } else {
      goalX = width / 2;
      goalY = height / 2;
    }
    usePath = true;
  }

  if (usePath) {
    const waypoint = pathWaypoint(goalX, goalY, false);
    travelAngle = Math.atan2(
      waypoint.y - self.y,
      waypoint.x - self.x
    );
  }

  function avoidWalls(angle) {
    const lookAhead = 46;
    const clear = rayClearDistance(
      self.x, self.y, angle, lookAhead, probeRadius
    );

    if (clear > lookAhead - 7) return angle;

    const offsets = [
      0.25, -0.25, 0.5, -0.5, 0.85, -0.85,
      1.25, -1.25, 1.75, -1.75, 2.4, -2.4, Math.PI
    ];

    let bestAngle = angle;
    let bestScore = -Infinity;

    for (const offset of offsets) {
      const candidate = angle + offset;
      const candidateClear = rayClearDistance(
        self.x, self.y, candidate, lookAhead, probeRadius
      );

      if (candidateClear < 20) continue;

      const score = candidateClear - Math.abs(offset) * 30;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = candidate;
      }
    }

    return bestAngle;
  }

  travelAngle = avoidWalls(travelAngle);

  function drive(angle) {
    const error = normAngle(angle - self.angle);
    const frontClear = rayClearDistance(
      self.x, self.y, self.angle, 34, probeRadius
    );
    const rearClear = rayClearDistance(
      self.x, self.y, self.angle + Math.PI, 30, probeRadius
    );

    let targetFacing = angle;
    let move = 0;
    let reversing = false;

    if (tick < memory.reverseUntil && rearClear > 24) {
      reversing = true;
    } else if (
      rearClear > 26 &&
      (
        (frontClear < 22 && Math.abs(error) > 0.75) ||
        Math.abs(error) > 2.35
      )
    ) {
      reversing = true;
    }

    if (reversing) {
      targetFacing = angle + Math.PI;
      move = -0.68;
    } else if (Math.abs(error) < 0.38) {
      move = 1;
    } else if (Math.abs(error) < 1.05) {
      move = 0.5;
    } else {
      move = 0;
    }

    const facingError = normAngle(targetFacing - self.angle);
    const turn = clamp(facingError * 2.6, -1, 1);

    return { move, turn };
  }

  const controls = drive(travelAngle);

  if (tick >= memory.nextStuckCheck) {
    const moved = Math.hypot(self.x - memory.lastX, self.y - memory.lastY);

    if (Math.abs(controls.move) > 0.4 && moved < 7) {
      memory.stuckCount++;

      if (memory.stuckCount >= 2) {
        memory.reverseUntil = tick + 32;
        memory.strafeDir *= -1;
        memory.nextPathTick = 0;
        memory.stuckCount = 0;
      }
    } else {
      memory.stuckCount = 0;
    }

    memory.lastX = self.x;
    memory.lastY = self.y;
    memory.nextStuckCheck = tick + 30;
  }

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
      clamp((targetRadius + 3) / Math.max(50, targetInfo.predictedDistance), -1, 1)
    );
    const aimTolerance = Math.max(0.022, angularRadius * 0.82);
    const cooldownReady = (self.cooldown || 0) <= dt * 2.5;

    if (
      cooldownReady &&
      targetInfo.predictedDistance < 680 &&
      targetInfo.fireLOS &&
      aimError < aimTolerance
    ) {
      fire = true;
    }
  } else if (Number.isFinite(travelAngle)) {
    aimAngle = travelAngle;
  }

  return {
    move: controls.move,
    turn: controls.turn,
    aimAngle,
    fire
  };
}
```