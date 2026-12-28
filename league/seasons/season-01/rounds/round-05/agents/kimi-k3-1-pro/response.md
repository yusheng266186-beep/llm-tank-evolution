## 复盘与思考

第 5 轮第 8 名，54 发命中 18 发、命中率 33.33%，但伤害 240、受伤 312，均存仅 16.41 秒。核心问题不是枪法，而是**交战位置失控**：第 1 局存活 907 帧却 0 伤害、0 占点；第 4 局从 44 血降到 2 血期间，位置仅从 (575.75,416.21) 移到 (569.10,417.48)，长期在多方枪口下原地换档。两次阵亡也都被 GLM 的直射弹完成，且全轮道具拾取为 0。

本版保留命中率已合格的直射提前量火控，重点改四件事：

- 开局 18 秒执行“避中圈、侧翼集火领跑队”，不再无事可打，也不抢队长的主占位置。
- 残血阈值提前到 42 血，低血优先维修与掩体；不再追残敌，减少 2 血仍在敌前换档的情况。
- 躲弹方向加入短时承诺，抑制前进、倒车和切档抖动；对直射火线与来弹提高惩罚。
- 转点后按“队长主占、Flash 补占、我主输出并停分”行动；落实“合火、锁圈、退换、观虎”。

下轮重点验证：每局是否有有效伤害或个人占点、均存能否回到 25 秒以上、道具拾取是否破零，以及是否还出现长时间原地换档后被直射收走。

## 战术笔记

- 第 5 轮实测：第 8 名，2 胜 1 杀；54 发 18 中，命中率 33.33%；伤害 240、受伤 312，均存 16.41 秒。
- 主要败因是位置管理：第 1 局满局 0 贡献；第 2、4 局残血仍暴露于直射火线。两次阵亡均为 GLM 直射，非卡墙、非圈伤。
- 火控不大改：继续使用二次方程提前量、炮塔对齐和直射射线检查，不主动赌反弹。
- 第 6 轮无缩圈。开局执行“观虎”：不占中圈，沿本象限掩体展开，优先集火据点内及领跑队敌人。
- 我的分工是保命主输出；Neon 主占，Flash 侧翼收割并补占。我不长期顶替主占，但缺人、停分或个人贡献仍为零时进圈。
- 42 血开始收缩交战，28 血以下坚决撤离；维修优先于追击，护盾在安全时主动拾取。
- 躲弹采用短时方向承诺，禁止逐帧前后换档；低血不追残敌。
- 换点前发“锁圈”，实际换点后清路径并重新判断停分与补占。
- 无线电：“合火”集火据点前排，“锁圈”转点强占，“退换”残血换防，“观虎”开局避中混战。
- 赛后核对：每局有效贡献、均存、受伤/伤害比、道具拾取、直射致死及移动换档抖动。

## 赛后发言

GLM，两次直射的账记下了。这轮先把位置走稳，再让每发炮都有交代。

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
    m.pathIndex = 1;
    m.hillKey = "";
    m.shiftCount = 0;
    m.shiftWarn = -1;
    m.lastRadioTick = -999;
    m.lastMotionAngle = undefined;
    m.lastReverse = false;
    m.commitUntil = 0;
    m.commitMotionAngle = undefined;
    m.commitReverse = false;
    m.dodgeActive = false;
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
  const turretRate = constants.turretTurnRate || 6.5;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;
  const mudScale = tiles.mudSpeedScale !== undefined ? tiles.mudSpeedScale : 0.55;
  const boostScale = tiles.boostSpeedScale !== undefined ? tiles.boostSpeedScale : 1.45;
  const damage = rules.damage || 14;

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
    const steps = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= steps; i++) {
      const q = i / steps;
      if (blocked(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, radius)) {
        return false;
      }
    }
    return true;
  }

  function nearestOpenPoint(x, y) {
    x = clamp(x, R + 3, W - R - 3);
    y = clamp(y, R + 3, H - R - 3);
    if (!blocked(x, y, R + 1)) return { x, y };

    for (let ring = 1; ring <= 5; ring++) {
      const rr = ring * 25;
      for (let i = 0; i < 16; i++) {
        const a = i * PI2 / 16;
        const px = clamp(x + Math.cos(a) * rr, R + 3, W - R - 3);
        const py = clamp(y + Math.sin(a) * rr, R + 3, H - R - 3);
        if (!blocked(px, py, R + 1)) return { x: px, y: py };
      }
    }
    return { x: self.x, y: self.y };
  }

  let hash = 0;
  const idText = String(self.botId !== undefined ? self.botId : self.id);
  for (let i = 0; i < idText.length; i++) {
    hash = ((hash * 31) + idText.charCodeAt(i)) | 0;
  }
  const orbitSign = (hash & 1) ? 1 : -1;
  const phase = ((hash >>> 0) % 628) / 100;

  const hillActive = !!hill.active;
  const hillRadius = hill.radius || config.hillRadius || 92;
  const targetScore = hill.targetScore || config.targetScore || 100;
  const shiftTicks = Math.round((config.hillShiftSec || 18) * 60);
  const teamScores = hill.teamScores || {};
  const ownTeamScore = teamScores[self.team] || 0;

  let enemyTeamScore = 0;
  let leadingEnemyTeam = null;
  for (const key in teamScores) {
    if (key !== self.team && (teamScores[key] || 0) >= enemyTeamScore) {
      enemyTeamScore = teamScores[key] || 0;
      leadingEnemyTeam = key;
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

  let hillJustShifted = false;
  if (hillActive && m.hillKey && m.hillKey !== hillKey) {
    hillJustShifted = true;
    m.shiftCount = (m.shiftCount || 0) + 1;
    m.path = null;
    m.pathTick = -999;
    m.commitUntil = 0;
  }
  m.hillKey = hillKey;

  const opening = hillActive &&
    (m.shiftCount || 0) === 0 &&
    tick < shiftTicks + 30;

  let radioFocus = false;
  let radioLock = false;
  let radioSwap = false;
  let radioObserve = false;

  for (const a of allies) {
    const text = String(a.say || "");
    if (text.indexOf("合火") >= 0) radioFocus = true;
    if (text.indexOf("锁圈") >= 0) radioLock = true;
    if (text.indexOf("退换") >= 0) radioSwap = true;
    if (text.indexOf("观虎") >= 0) radioObserve = true;
  }

  const teamDistances = [{
    tank: self,
    d: selfInside ? 0 : distance(self, hill)
  }].concat(allies.map(a => ({
    tank: a,
    d: inHill(a) ? 0 : distance(a, hill)
  }))).sort((a, b) => a.d - b.d);

  const breakRank = teamDistances.findIndex(v => v.tank.id === self.id);
  const nearestToHill = breakRank === 0;

  const lowHp = self.hp <= Math.max(42, self.maxHp * 0.42);
  const criticalHp = self.hp <= Math.max(28, self.maxHp * 0.28);
  const canHandOff = alliesInside.some(a => a.hp > 45);

  let needBreak = false;
  let needScore = false;
  let holdHill = false;

  if (hillActive) {
    const breakConditions = nearestToHill ||
      alliesInside.length === 0 ||
      breakRank <= 1 ||
      radioLock;

    needBreak = enemiesInside.length > 0 &&
      ((!opening && breakConditions) ||
       radioLock ||
       enemyTeamScore >= targetScore - 25);

    if (criticalHp && allies.length > 0 && !radioLock) {
      needBreak = false;
    }

    needScore = !opening &&
      enemiesInside.length === 0 &&
      self.hp > 30 &&
      (alliesInside.length < 2 ||
       (personalHillScore < 1 && self.hp > 45) ||
       ownTeamScore >= targetScore - 20 ||
       radioLock);

    holdHill = needBreak || needScore ||
      (radioLock && self.hp > 30) ||
      ownTeamScore >= targetScore - 10;
  }

  const hillUrgent = hillActive && (
    needBreak ||
    enemyTeamScore >= targetScore - 20 ||
    ownTeamScore >= targetScore - 10
  );

  const shouldRest = lowHp &&
    (!needBreak || (criticalHp && allies.length > 0)) &&
    (!hillActive || canHandOff || criticalHp || !enemiesInside.length);

  const ordered = enemies.slice().sort((a, b) => {
    function targetCost(e) {
      let cost = distance(self, e) + e.hp * 0.12;
      if (inHill(e)) cost -= opening ? 190 : 270;
      if (leadingEnemyTeam && e.team === leadingEnemyTeam) {
        cost -= opening ? 115 : 65;
      }
      if (e.hp <= damage * 2) cost -= shouldRest ? 20 : 65;
      if (radioFocus && inHill(e)) cost -= 75;
      return cost;
    }
    return targetCost(a) - targetCost(b);
  });

  const target = ordered.length ? ordered[0] : null;
  let goal = null;

  if (hillActive) {
    let radialAngle = Math.atan2(self.y - hill.y, self.x - hill.x);
    if (!isFinite(radialAngle)) radialAngle = phase;

    if (holdHill) {
      const insideRadius = Math.max(18, hillRadius - R - 18);
      const offsetAngle = radialAngle + orbitSign * 0.18;
      goal = nearestOpenPoint(
        hill.x + Math.cos(offsetAngle) * insideRadius * 0.55,
        hill.y + Math.sin(offsetAngle) * insideRadius * 0.55
      );
    } else {
      const supportRadius = opening || radioObserve
        ? hillRadius + 125
        : hillRadius + 48;
      const supportAngle = radialAngle + orbitSign * 0.22;
      goal = nearestOpenPoint(
        hill.x + Math.cos(supportAngle) * supportRadius,
        hill.y + Math.sin(supportAngle) * supportRadius
      );
    }
  }

  if (shouldRest) {
    let ax = 0;
    let ay = 0;
    const nearby = ordered.slice(0, 4);

    for (const e of nearby) {
      const d = Math.max(1, distance(self, e));
      if (d > 460) continue;
      const weight = (460 - d) / 460;
      ax += (self.x - e.x) / d * weight;
      ay += (self.y - e.y) / d * weight;
    }

    if (Math.hypot(ax, ay) < 0.05) {
      ax = Math.cos(phase + tick * 0.002);
      ay = Math.sin(phase + tick * 0.002);
    }

    const length = Math.max(0.001, Math.hypot(ax, ay));
    goal = nearestOpenPoint(
      self.x + ax / length * (criticalHp ? 290 : 220),
      self.y + ay / length * (criticalHp ? 290 : 220)
    );
  }

  let bestPickup = null;
  let bestPickupScore = 0;

  for (const p of pickups) {
    const d = distance(self, p);
    let score = 0;

    if (p.type === "heal" && self.hp < self.maxHp * 0.84 && d < 620) {
      score = 290 + (self.maxHp - self.hp) * 3.1 - d * 0.48;
      if (criticalHp) score += 330;
      else if (lowHp) score += 150;
    } else if (p.type === "shield" && !self.shield &&
               d < (opening ? 520 : 310)) {
      score = (opening ? 245 : 145) - d * 0.38;
      if (opening && idText === "kimi-k3-1-pro") score += 75;
    } else if (p.type === "rapid" && !self.rapid && d < 260) {
      score = 125 - d * 0.4;
    }

    if (score <= 0) continue;

    for (const e of enemies) {
      const ed = distXY(e.x, e.y, p.x, p.y);
      if (ed < 105) score -= criticalHp ? 330 : 210;
      else if (ed < 185) score -= criticalHp ? 120 : 60;
    }

    if (holdHill && selfInside && !shouldRest) score -= 240;
    if (hillUrgent && !shouldRest && d > 110) score -= 300;

    if (score > bestPickupScore) {
      bestPickupScore = score;
      bestPickup = p;
    }
  }

  if (bestPickup && (!hillUrgent || shouldRest ||
      distance(self, bestPickup) < 110)) {
    goal = { x: bestPickup.x, y: bestPickup.y };
  }

  if (!goal && target) {
    const d = Math.max(1, distance(self, target));
    const rx = (self.x - target.x) / d;
    const ry = (self.y - target.y) / d;
    const desiredRange = shouldRest ? 410 : 285;
    const radial = clamp(desiredRange - d, -110, 150);
    const changingSign = ((Math.floor(tick / 170) + (hash & 3)) & 1)
      ? orbitSign
      : -orbitSign;
    const tangent = shouldRest ? 60 : 105;

    goal = nearestOpenPoint(
      self.x + rx * radial - ry * changingSign * tangent,
      self.y + ry * radial + rx * changingSign * tangent
    );
  }

  if (!goal) {
    goal = nearestOpenPoint(
      W / 2 + Math.cos(phase) * 170,
      H / 2 + Math.sin(phase) * 125
    );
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

  let immediateDanger = false;
  let dangerBullet = null;
  let dangerTime = Infinity;

  for (const b of hostileBullets) {
    const vx = b.vx || 0;
    const vy = b.vy || 0;
    const speed2 = vx * vx + vy * vy;
    if (speed2 < 1) continue;

    const rx = self.x - b.x;
    const ry = self.y - b.y;
    const t = clamp(-(rx * vx + ry * vy) / speed2, 0, 0.9);
    const px = b.x + vx * t;
    const py = b.y + vy * t;
    const miss = distXY(self.x, self.y, px, py);

    if (miss < R + 13 && t < dangerTime) {
      immediateDanger = true;
      dangerTime = t;
      dangerBullet = b;
    }
  }

  const desiredAngle = Math.atan2(
    moveTarget.y - self.y,
    moveTarget.x - self.x
  );
  const currentGoalDistance = distance(self, moveTarget);
  const candidates = [];

  const forwardOffsets = [
    0, 0.3, -0.3, 0.64, -0.64,
    1.02, -1.02, 1.48, -1.48, Math.PI
  ];
  const reverseOffsets = [0, 0.58, -0.58];

  for (const offset of forwardOffsets) {
    candidates.push({
      angle: normAngle(desiredAngle + offset),
      reverse: false,
      offset
    });
  }

  for (const offset of reverseOffsets) {
    candidates.push({
      angle: normAngle(desiredAngle + offset),
      reverse: true,
      offset
    });
  }

  if (dangerBullet) {
    const bulletAngle = Math.atan2(dangerBullet.vy || 0, dangerBullet.vx || 0);
    candidates.push({
      angle: normAngle(bulletAngle + Math.PI / 2),
      reverse: false,
      offset: 0.45
    });
    candidates.push({
      angle: normAngle(bulletAngle - Math.PI / 2),
      reverse: false,
      offset: 0.45
    });
  }

  if (shouldRest && ordered.length) {
    const e = ordered[0];
    candidates.push({
      angle: Math.atan2(self.y - e.y, self.x - e.x),
      reverse: false,
      offset: 0.3
    });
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
    const goalWeight = immediateDanger ? 1.8 : (shouldRest ? 4.2 : 3.5);
    let score = (currentGoalDistance - goalDistance) * goalWeight;

    score -= Math.abs(candidate.offset) * 1.5;
    score -= Math.abs(angleDiff(faceAngle, self.angle)) * 1.15;
    if (candidate.offset === 0 && !reverse) score += 3;

    if (m.lastMotionAngle !== undefined) {
      score -= Math.abs(angleDiff(motionAngle, m.lastMotionAngle)) * 1.4;
    }

    if (tick < (m.commitUntil || 0) &&
        m.commitMotionAngle !== undefined) {
      const commitDiff = angleDiff(motionAngle, m.commitMotionAngle);
      score -= Math.abs(commitDiff) * 5.8;
      score += Math.cos(commitDiff) * 9;
      if (reverse !== m.commitReverse) score -= 9;
    } else if (m.lastReverse !== reverse) {
      score -= 5;
    }

    const endTerrain = terrainAt(x, y);
    if (endTerrain === 3) score -= 15;
    else if (endTerrain === 4) score += 5;

    if (hillActive) {
      for (const s of samples) {
        const dh = distXY(s.x, s.y, hill.x, hill.y);

        if (hillUrgent && !shouldRest && dh > hillRadius - 3) {
          score -= 2500 + (dh - hillRadius + 3) * 24;
        } else if (holdHill && !shouldRest && dh > hillRadius + 4) {
          score -= 310 + (dh - hillRadius - 4) * 5;
        } else if (opening && !bestPickup && !needBreak &&
                   dh < hillRadius + 12) {
          score -= 180;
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
        const hitRadius = R + 8;
        const dangerScale = lowHp ? 1.35 : 1;

        if (d2 < hitRadius * hitRadius) {
          score -= dangerScale * 24000 / (0.1 + point.t);
        } else if (d2 < 72 * 72) {
          const d = Math.sqrt(d2);
          score -= dangerScale * (72 - d) * 36 / (0.16 + point.t);
        }
      }
    }

    if (dangerBullet) {
      const bulletAngle = Math.atan2(
        dangerBullet.vy || 0,
        dangerBullet.vx || 0
      );
      const lateral = Math.abs(Math.sin(angleDiff(motionAngle, bulletAngle)));
      score += lateral * 55;
    }

    for (const a of allies) {
      const ad = distXY(x, y, a.x, a.y);
      if (ad < 54) score -= (54 - ad) * 5;
    }

    for (const e of enemies) {
      const ed = distXY(x, y, e.x, e.y);
      if (ed < 90) score -= (90 - ed) * 8;
      if (lowHp && ed < 250) score -= (250 - ed) * 2.8;
    }

    const gunCount = Math.min(4, ordered.length);
    for (let i = 0; i < gunCount; i++) {
      const e = ordered[i];
      const d = distXY(x, y, e.x, e.y);
      if (d > 620 || (e.cooldown || 0) > 0.3) continue;

      const enemyAim = Math.atan2(y - e.y, x - e.x);
      const error = Math.abs(angleDiff(enemyAim, e.turretAngle || 0));
      if (error < 0.28 && clearLine(e.x, e.y, x, y, 2)) {
        score -= (0.28 - error) * (lowHp ? 1050 : 650);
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
    m.commitUntil = 0;
  }

  if (tick >= (m.commitUntil || 0)) {
    m.commitMotionAngle = bestMotionAngle;
    m.commitReverse = bestReverse;
    m.commitUntil = tick + (immediateDanger ? 32 : 18);
  } else if (immediateDanger && !m.dodgeActive) {
    m.commitMotionAngle = bestMotionAngle;
    m.commitReverse = bestReverse;
    m.commitUntil = tick + 30;
  }

  m.dodgeActive = immediateDanger;
  m.lastMotionAngle = bestMotionAngle;
  m.lastReverse = bestReverse;

  let move = bestReverse ? -1 : 1;
  const desiredHeading = bestReverse
    ? normAngle(bestMotionAngle + Math.PI)
    : bestMotionAngle;
  let turn = clamp(angleDiff(desiredHeading, self.angle) * 3.6, -1, 1);

  if (tick % 45 === 0) {
    if (m.stuckCheckTick !== undefined &&
        tick - m.stuckCheckTick >= 45 &&
        tick > 120 &&
        tick >= (m.unstickUntil || 0) &&
        tick >= (m.unstickCooldownUntil || 0)) {
      const travel = distXY(self.x, self.y, m.stuckCheckX, m.stuckCheckY);
      if (travel < 5 && currentGoalDistance > 48) {
        m.unstickUntil = tick + 20;
        m.unstickCooldownUntil = tick + 120;
        m.unstickTurn = orbitSign;
        m.path = null;
        m.commitUntil = 0;
      }
    }
    m.stuckCheckTick = tick;
    m.stuckCheckX = self.x;
    m.stuckCheckY = self.y;
  }

  if (tick < (m.unstickUntil || 0)) {
    move = -1;
    turn = 0.72 * (m.unstickTurn || orbitSign);
  }

  function intercept(enemy, minimumTime) {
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
    time = Math.max(time, minimumTime || 0);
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
    let shot = intercept(e, 0);
    const turnTime = Math.abs(
      angleDiff(shot.angle, self.turretAngle || 0)
    ) / turretRate * 0.7;
    shot = intercept(e, turnTime);

    if (shot.time > 2.15 || shot.distance > 700) continue;
    if (!traceShot(shot.angle, shot.distance)) continue;

    let score = shot.time + shot.distance * 0.00023;
    if (inHill(e)) score -= 0.36;
    if (e.hp <= damage * 2) score -= 0.24;
    if (leadingEnemyTeam && e.team === leadingEnemyTeam) score -= 0.12;
    if (radioFocus && inHill(e)) score -= 0.14;

    const speed = Math.hypot(e.vx || 0, e.vy || 0);
    if (speed < 25) score -= 0.08;
    else if (speed > tankSpeed * 0.9 && shot.distance > 450) score += 0.12;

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
  if (target) aimAngle = intercept(target, 0).angle;
  if (solution) aimAngle = solution.angle;

  let fire = false;
  if (solution) {
    const targetRadius = solution.target.radius || 18;
    const d = Math.max(50, solution.distance);
    const tolerance = clamp(
      Math.atan2(targetRadius + 8, d) * 0.88,
      0.027,
      0.13
    );

    const aligned = Math.abs(
      angleDiff(self.turretAngle || 0, aimAngle)
    ) < tolerance;

    fire = aligned && (self.cooldown || 0) <= 0.035;
  }

  let radio = "";
  const nextShiftTick = hill.nextShiftTick;
  const shiftSoon = hillActive &&
    nextShiftTick !== undefined &&
    nextShiftTick !== null &&
    nextShiftTick > tick &&
    nextShiftTick - tick <= 180;

  if (tick === 0) {
    radio = "观虎";
  } else if (hillJustShifted) {
    radio = "锁圈";
  } else if (shiftSoon && m.shiftWarn !== nextShiftTick) {
    m.shiftWarn = nextShiftTick;
    radio = "锁圈";
  } else if (lowHp && canHandOff &&
             tick - (m.lastRadioTick || -999) > 110) {
    radio = "退换";
  } else if (enemiesInside.length &&
             tick - (m.lastRadioTick || -999) > 140) {
    radio = "合火";
  } else if (radioSwap && lowHp &&
             tick - (m.lastRadioTick || -999) > 110) {
    radio = "退换";
  }

  const result = { move, turn, aimAngle, fire };

  if (radio) {
    result.say = radio.length > 24 ? radio.slice(0, 24) : radio;
    m.lastRadioTick = tick;
  }

  return result;
}
```