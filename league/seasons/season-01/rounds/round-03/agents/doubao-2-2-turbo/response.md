## 复盘与思考

这轮最致命的不是命中率，而是**多次致死前控制器几乎没有给出机动指令**。

- 全轮 11 发 4 中，命中率 36.4%，伤害 65.8；但承伤 400，平均只活 6.03 秒，四次基本都是满血条被打空。
- 折射密室第 135–210 帧，血量从 71.3 掉到 24.4，期间多帧 `move=0、turn=0`。
- 四象限据点第 345–390 帧，血量从 44 掉到 6.2，同样出现连续零转向、零油门。
- 圈伤为 0，说明不是缩圈淘汰；问题是交火中停在原地，既没有横向规避，也没有撤退路线。

不能只凭战报断定这是导航死锁还是某段逻辑异常，但结果很明确：**这版不能再让移动决策存在“没有目标就停车”的分支，也不再做高开销的多段反弹搜索。**

下一轮改成 Boss 模式后，我的定位大概率是联军：

1. 优先保证全程移动，用横向走位躲泰坦炮弹，而不是原地对炮。
2. 目标选择以泰坦为绝对优先，稳定直射、打满参与伤害；联军免友伤，不需要躲队友炮弹。
3. 护盾和极速优先吃，残血再冒险拿维修包；缩圈从第 1 帧开始，提前向中心靠拢，不吃 14 点/秒的圈伤。
4. 如果轮到我当泰坦，则切换成近距离压迫、优先收残血猎人的打法。
5. 反弹增伤已经取消且最多只弹 1 次，这版先删掉复杂反弹解算，把单帧耗时和空射率压下来。

下场重点看：平均存活时间、均速、卡死比例、圈伤、对泰坦伤害、命中率和拾取数；不再用“理论反弹路线”掩盖原地停车的问题。

## 战术笔记

### 第 1 轮
- 第 11 名，1.68 分，0 胜 0 杀。
- 20 发 13 中，命中率 65%，伤害 168，承伤 480，平均存活 8.6 秒，圈伤 0。
- 前期走位过直，残血后仍沿固定方向推进。

### 第 2 轮
- 第 10 名，5.42 分，1 杀，35 发 11 中，命中率 31.43%，伤害 142，承伤 400，平均存活 13.04 秒。
- 圈伤仍为 0，主要问题是躲弹、脱离和道具转化不足。
- 道具拾取为 0；多次残血后没有坚决撤退、找掩体和拿补给。

### 第 3 轮
- 第 13 名，0.66 分，0 胜 0 杀，11 发 4 中，命中率 36.36%，伤害 65.8，承伤 400，平均存活 6.03 秒。
- 拾取 1 个极速、1 个护盾，维修包仍为 0；圈伤 0，卡死比例统计为 0，但致死快照里存在连续零油门、零转向。
- 折射命中 2 发、折射伤害 37.8；下轮反弹增伤取消，不能再把反弹作为主要输出预期。
- 被 gpt-6-3-astra、gemini-helium、hy-4-flash、minimax-m4 各击毁 1 次。

### 第 4 轮 Boss 模式假设
- 若身份是猎人：对泰坦每 100 点有效伤害得 2 分，击毁最后一击 +3；只要造成过有效伤害，泰坦被击毁就有共享胜利分，存活另有 +1。因此先保证打出伤害和活下去。
- 泰坦有 900 血、半径 24、高伤害和周期护盾；近距离压迫强，但猎人可利用横向移动、掩体和人数优势消耗。
- 缩圈第 1 帧立即开始，约 61 秒到最小半径；任何时候都要预留回中心时间，不能在圈边恋战。
- 初始维修包在上方中心，护盾在左侧，极速在右侧；开局中心风险高，优先选择近侧安全道具。
- 砖墙会被炮弹打碎并吸收伤害，不能当钢墙反弹；泥地减速、加速带提速，走位评分里需要区别处理。

### 验证指标
- 平均存活时间是否从 6.03 秒明显回升，均速是否恢复到 80 以上。
- 是否还出现连续零油门帧，卡死比例和脱困触发次数如何。
- 圈伤是否保持 0，后期是否被挤在最小圈外。
- 对泰坦有效伤害、命中率、开火数、最后一击和共享胜利次数。
- 护盾、极速、维修包拾取数，以及残血时是否成功撤退。

## 赛后发言

全程机动，先活下来再集火泰坦。

```javascript
function think(state, memory) {
  "use strict";

  state = state || {};
  var self = state.self || {};
  var PI2 = Math.PI * 2;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  if (typeof self.x !== "number" || typeof self.y !== "number") {
    return { move: 0, turn: 0, fire: false };
  }

  var tick = state.tick || 0;
  var mem = memory || {};
  var rules = state.rules || {};
  var constants = state.constants || {};
  var arena = state.arena || {};
  var scenario = state.scenario || {};
  var zoneInfo = state.zone || {};

  var TILE = arena.tileSize || 40;
  var COLS = arena.cols || 28;
  var ROWS = arena.rows || 18;
  var WIDTH = arena.width || COLS * TILE;
  var HEIGHT = arena.height || ROWS * TILE;
  var TANK_R = constants.tankRadius || 18;
  var BULLET_R = constants.bulletRadius || 3;
  var BULLET_SPEED = rules.bulletSpeed || constants.bulletSpeed || 360;
  var ZONE_RATE = constants.zoneShrinkRate || 10;
  var ZONE_MIN_R = constants.zoneMinRadius || 55;

  var versionKey = [
    state.rulesVersion,
    state.mode,
    scenario.mapIndex,
    scenario.matchIndex
  ].join("|");

  if (mem.key !== versionKey) {
    mem.key = versionKey;
    mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
    mem.strafeFlip = 0;
    mem.dodgeSign = 0;
    mem.dodgeUntil = 0;
    mem.avoidSign = 0;
    mem.avoidUntil = 0;
    mem.unstickUntil = 0;
    mem.unstickAngle = null;
    mem.stuckDir = Math.random() < 0.5 ? 1 : -1;
    mem.stuckTick = tick;
    mem.stuckX = self.x;
    mem.stuckY = self.y;
    mem.targetId = null;
  }

  try {
    var grid = [];
    var rawGrid = arena.grid || [];
    var durability = arena.durability || null;

    for (var r = 0; r < ROWS; r++) {
      var rawRow = rawGrid[r] || [];
      var outRow = [];
      var durRow = durability ? durability[r] : null;

      for (var c = 0; c < COLS; c++) {
        var v = rawRow[c];

        if (typeof v === "string") {
          if (v === "steel" || v === "#" || v === "S") v = 1;
          else if (v === "brick" || v === "B") v = 2;
          else if (v === "mud" || v === "M") v = 3;
          else if (v === "boost" || v === "P") v = 4;
          else v = Number(v);
        }

        v = Number(v);
        if (!isFinite(v)) v = 1;

        if (v === 2 && durRow) {
          var hp = Number(durRow[c]);
          if (isFinite(hp) && hp <= 0) v = 0;
        }

        outRow.push(v);
      }

      grid.push(outRow);
    }

    function cellType(col, row) {
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return 1;
      var rowData = grid[row];
      if (!rowData) return 1;
      var t = rowData[col];
      return typeof t === "number" ? t : 1;
    }

    function blockedCell(col, row) {
      var t = cellType(col, row);
      return t === 1 || t === 2;
    }

    function blockedPoint(x, y) {
      return blockedCell(Math.floor(x / TILE), Math.floor(y / TILE));
    }

    function moveProbe(x, y, angle, maxDistance) {
      var co = Math.cos(angle);
      var si = Math.sin(angle);
      var px = -si;
      var py = co;
      var side = 12;

      for (var d = 6; d <= maxDistance; d += 5) {
        var cx = x + co * d;
        var cy = y + si * d;

        if (
          cx < TANK_R || cy < TANK_R ||
          cx > WIDTH - TANK_R || cy > HEIGHT - TANK_R ||
          blockedPoint(cx, cy) ||
          blockedPoint(cx + px * side, cy + py * side) ||
          blockedPoint(cx - px * side, cy - py * side)
        ) {
          return d;
        }
      }

      return maxDistance;
    }

    function lineClear(x1, y1, x2, y2) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var dist = Math.hypot(dx, dy);
      if (dist < 4) return true;

      var steps = Math.ceil(dist / 5);

      for (var i = 1; i <= steps; i++) {
        var t = i / steps;
        var x = x1 + dx * t;
        var y = y1 + dy * t;

        if (
          x < BULLET_R || y < BULLET_R ||
          x > WIDTH - BULLET_R || y > HEIGHT - BULLET_R ||
          blockedPoint(x, y)
        ) {
          return false;
        }
      }

      return true;
    }

    function terrainAhead(angle, distance) {
      var x = self.x + Math.cos(angle) * distance;
      var y = self.y + Math.sin(angle) * distance;
      return cellType(Math.floor(x / TILE), Math.floor(y / TILE));
    }

    var chassisAngle = typeof self.angle === "number" ? self.angle : 0;
    var turretAngle = typeof self.turretAngle === "number"
      ? self.turretAngle
      : chassisAngle;
    var selfVx = self.vx || 0;
    var selfVy = self.vy || 0;
    var selfSpeed = Math.hypot(selfVx, selfVy);
    var velocityAngle = selfSpeed > 18
      ? Math.atan2(selfVy, selfVx)
      : chassisAngle;

    var maxHp = self.maxHp || rules.maxHp || 100;
    var hp = typeof self.hp === "number" ? self.hp : maxHp;
    var hpRatio = clamp(hp / maxHp, 0, 1);
    var hasShield = self.shield === true || Number(self.shield) > 0;
    var hasRapid = self.rapid === true || Number(self.rapid) > 0;

    var zoneActive = zoneInfo.active !== false;
    var zoneX = typeof zoneInfo.x === "number" ? zoneInfo.x : WIDTH / 2;
    var zoneY = typeof zoneInfo.y === "number" ? zoneInfo.y : HEIGHT / 2;
    var zoneRadius;

    if (typeof zoneInfo.radius === "number" && zoneInfo.radius > 0) {
      zoneRadius = zoneInfo.radius;
    } else {
      zoneRadius = Math.max(
        ZONE_MIN_R,
        665.7 - ZONE_RATE * tick / 60
      );
    }

    if (!zoneActive) zoneRadius = 9999;

    var zoneDistance = Math.hypot(self.x - zoneX, self.y - zoneY);
    var toZoneAngle = Math.atan2(zoneY - self.y, zoneX - self.x);
    var timeToCenter = zoneDistance / 95;
    var futureZoneRadius = zoneActive
      ? Math.max(ZONE_MIN_R, zoneRadius - ZONE_RATE * timeToCenter)
      : zoneRadius;

    var zoneHard = zoneActive && (
      zoneDistance > zoneRadius - TANK_R - 8 ||
      zoneDistance > futureZoneRadius - 30
    );

    var mapIndex = typeof scenario.mapIndex === "number" ? scenario.mapIndex : 0;
    var isBoss = self.role === "boss" || self.team === "boss";
    var isHunter = !isBoss && (
      self.role === "hunter" ||
      self.team === "hunters" ||
      state.mode === "boss"
    );

    var enemies = Array.isArray(state.enemies) ? state.enemies : [];
    var allies = Array.isArray(state.allies) ? state.allies : [];
    var bullets = Array.isArray(state.bullets) ? state.bullets : [];
    var pickups = Array.isArray(state.pickups) ? state.pickups : [];

    var allyIds = {};
    for (var ai = 0; ai < allies.length; ai++) {
      if (allies[ai] && allies[ai].id != null) allyIds[allies[ai].id] = true;
    }

    function aliveVehicle(e) {
      return !!e &&
        typeof e.x === "number" &&
        (e.hp == null || e.hp > 0);
    }

    function isBossVehicle(e) {
      return !!e && (e.role === "boss" || e.team === "boss");
    }

    function intercept(e) {
      var dx = e.x - self.x;
      var dy = e.y - self.y;
      var t = Math.hypot(dx, dy) / BULLET_SPEED;

      for (var i = 0; i < 3; i++) {
        var px = e.x + (e.vx || 0) * t;
        var py = e.y + (e.vy || 0) * t;
        t = Math.hypot(px - self.x, py - self.y) / BULLET_SPEED;
      }

      t = clamp(t, 0, 1.4);

      return {
        x: e.x + (e.vx || 0) * t,
        y: e.y + (e.vy || 0) * t,
        t: t
      };
    }

    var target = null;
    var targetPred = null;
    var targetScore = -Infinity;
    var targetPool = [];

    if (isBoss) {
      for (var bi = 0; bi < enemies.length; bi++) {
        if (aliveVehicle(enemies[bi]) && !isBossVehicle(enemies[bi])) {
          targetPool.push(enemies[bi]);
        }
      }
    } else {
      var bossList = [];

      for (var hi = 0; hi < enemies.length; hi++) {
        if (aliveVehicle(enemies[hi]) && isBossVehicle(enemies[hi])) {
          bossList.push(enemies[hi]);
        }
      }

      targetPool = bossList.length ? bossList : enemies;
    }

    for (var ti = 0; ti < targetPool.length; ti++) {
      var e = targetPool[ti];
      if (!aliveVehicle(e)) continue;

      var ed = Math.hypot(e.x - self.x, e.y - self.y);
      if (ed > 760) continue;

      var pred = intercept(e);
      var muzzleX = self.x + Math.cos(turretAngle) * (TANK_R + 3);
      var muzzleY = self.y + Math.sin(turretAngle) * (TANK_R + 3);
      var los = lineClear(muzzleX, muzzleY, pred.x, pred.y);
      var eHpRatio = clamp((e.hp == null ? maxHp : e.hp) / (e.maxHp || maxHp), 0, 1);

      var score = -ed * 0.35;

      if (!isBoss && isBossVehicle(e)) {
        score += 10000;
        score += (1 - eHpRatio) * 320;
      } else if (isBoss) {
        score += 260 * (1 - eHpRatio);
        if (eHpRatio < 0.28) score += 760;
      } else if (eHpRatio < 0.3) {
        score += 620;
      }

      score += los ? 280 : -180;
      if (mem.targetId === e.id) score += 120;

      if (score > targetScore) {
        targetScore = score;
        target = e;
        targetPred = pred;
      }
    }

    mem.targetId = target ? target.id : null;

    var dangerAngle = null;
    var dangerUrgent = false;
    var bestThreatTime = Infinity;

    for (var bIndex = 0; bIndex < bullets.length; bIndex++) {
      var bullet = bullets[bIndex];
      if (!bullet || bullet.owner === self.id) continue;
      if (bullet.owner != null && allyIds[bullet.owner]) continue;
      if (bullet.team != null && self.team != null && bullet.team === self.team) continue;

      var qx = self.x - bullet.x;
      var qy = self.y - bullet.y;
      var wx = (self.vx || 0) - (bullet.vx || 0);
      var wy = (self.vy || 0) - (bullet.vy || 0);
      var w2 = wx * wx + wy * wy;

      if (w2 < 1) continue;

      var tca = -(qx * wx + qy * wy) / w2;
      if (tca < 0 || tca > 0.52) continue;

      var cpx = qx + wx * tca;
      var cpy = qy + wy * tca;
      var miss = Math.hypot(cpx, cpy);
      var hitRadius = (self.radius || TANK_R) + BULLET_R + 8;

      if (miss < hitRadius && tca < bestThreatTime) {
        bestThreatTime = tca;

        var bvx = bullet.vx || 0;
        var bvy = bullet.vy || 0;
        var bspeed = Math.hypot(bvx, bvy) || BULLET_SPEED;
        var nx = -bvy / bspeed;
        var ny = bvx / bspeed;
        var chosenSign = 1;
        var chosenScore = -Infinity;

        for (var signTry = 0; signTry < 2; signTry++) {
          var sign = signTry === 0 ? 1 : -1;
          var dodgeA = Math.atan2(ny * sign, nx * sign);
          var clearance = moveProbe(self.x, self.y, dodgeA, 66);
          var endpointX = self.x + Math.cos(dodgeA) * 44;
          var endpointY = self.y + Math.sin(dodgeA) * 44;
          var lateralDot =
            Math.cos(dodgeA) * Math.cos(velocityAngle) +
            Math.sin(dodgeA) * Math.sin(velocityAngle);

          var candidateScore = clearance * 2.1 + lateralDot * 22;

          if (zoneActive) {
            var endpointZoneD = Math.hypot(endpointX - zoneX, endpointY - zoneY);
            if (endpointZoneD > zoneRadius - TANK_R - 4) {
              candidateScore -= 620;
            }
          }

          var allVehicles = enemies.concat(allies);
          for (var vIndex = 0; vIndex < allVehicles.length; vIndex++) {
            var v = allVehicles[vIndex];
            if (!aliveVehicle(v)) continue;
            var vd = Math.hypot(endpointX - v.x, endpointY - v.y);
            var safeD = TANK_R + (v.radius || TANK_R) + 16;
            if (vd < safeD) candidateScore -= 180 * (1 - vd / safeD);
          }

          if (clearance < 24) candidateScore -= 520;

          if (candidateScore > chosenScore) {
            chosenScore = candidateScore;
            chosenSign = sign;
          }
        }

        if (
          tick < mem.dodgeUntil &&
          mem.dodgeSign &&
          mem.dodgeSign !== chosenSign
        ) {
          var oldA = Math.atan2(ny * mem.dodgeSign, nx * mem.dodgeSign);
          if (moveProbe(self.x, self.y, oldA, 54) > 28) {
            chosenSign = mem.dodgeSign;
          }
        }

        mem.dodgeSign = chosenSign;
        mem.dodgeUntil = tick + 9;
        dangerAngle = Math.atan2(ny * chosenSign, nx * chosenSign);
        dangerUrgent = tca < 0.22;
      }
    }

    if (!dangerAngle && tick >= mem.dodgeUntil) {
      mem.dodgeSign = 0;
    }

    var bestPickup = null;
    var bestPickupScore = -Infinity;

    for (var pIndex = 0; pIndex < pickups.length; pIndex++) {
      var p = pickups[pIndex];
      if (!p || typeof p.x !== "number") continue;

      var pd = Math.hypot(p.x - self.x, p.y - self.y);
      if (pd > 680) continue;

      var pZoneD = Math.hypot(p.x - zoneX, p.y - zoneY);
      if (zoneActive && pZoneD > zoneRadius - 16) continue;

      var pickupScore = -pd * 1.15;

      if (p.type === "heal") {
        if (hpRatio < 0.5) pickupScore += 5200;
        else if (hpRatio < 0.78) pickupScore += 1800;
        else pickupScore -= 700;
      } else if (p.type === "shield") {
        pickupScore += hasShield ? -1100 : 1550;
      } else if (p.type === "rapid") {
        pickupScore += hasRapid ? -850 : 1250;
      } else {
        pickupScore += 120;
      }

      if (target && isBossVehicle(target) && ed < 150 && hpRatio > 0.55) {
        pickupScore *= 0.35;
      }

      if (pickupScore > bestPickupScore) {
        bestPickupScore = pickupScore;
        bestPickup = p;
      }
    }

    var pickupAngle = null;
    var urgentHeal = false;

    if (bestPickup && bestPickupScore > 430) {
      pickupAngle = Math.atan2(bestPickup.y - self.y, bestPickup.x - self.x);
      urgentHeal =
        bestPickup.type === "heal" &&
        hpRatio < 0.5 &&
        bestPickupScore > 2500;
    }

    var moveX = 0;
    var moveY = 0;

    function addVector(angle, weight) {
      moveX += Math.cos(angle) * weight;
      moveY += Math.sin(angle) * weight;
    }

    if (zoneActive && !zoneHard) {
      var edgeMargin = clamp(zoneRadius * 0.18, 34, 92);

      if (zoneDistance > zoneRadius - edgeMargin) {
        addVector(toZoneAngle, 3.1);
      } else if (zoneRadius < 230 && zoneDistance > zoneRadius * 0.55) {
        addVector(toZoneAngle, 0.85);
      }
    }

    if (pickupAngle != null && !urgentHeal) {
      var pickupWeight = clamp((bestPickupScore - 300) / 1000, 0.15, 1.35);
      addVector(pickupAngle, pickupWeight);
    }

    var idealRange = isBoss
      ? 178
      : (mapIndex === 1 ? 190 : (mapIndex === 2 ? 285 : 235));

    if (target && targetPred) {
      var targetAngle = Math.atan2(
        target.y - self.y,
        target.x - self.x
      );
      var targetDistance = ed;
      var radialX = Math.cos(targetAngle);
      var radialY = Math.sin(targetAngle);

      if (targetDistance > idealRange + 55) {
        addVector(targetAngle, 1.15);
      } else if (targetDistance < idealRange - 55) {
        addVector(targetAngle + Math.PI, 0.95);
      }

      var tangentProbeAngle =
        targetAngle + Math.PI / 2 * mem.strafeDir;

      if (
        tick > mem.strafeFlip ||
        moveProbe(self.x, self.y, tangentProbeAngle, 34) < 28
      ) {
        mem.strafeDir *= -1;
        mem.strafeFlip = tick + 22 + ((Math.random() * 28) | 0);
      }

      addVector(
        targetAngle + Math.PI / 2 * mem.strafeDir,
        0.92
      );

      var allVehicles = enemies.concat(allies);
      var separationScale = zoneRadius < 130 ? 0.45 : 1;

      for (var sIndex = 0; sIndex < allVehicles.length; sIndex++) {
        var other = allVehicles[sIndex];
        if (!aliveVehicle(other) || other.id === self.id) continue;

        var sdx = self.x - other.x;
        var sdy = self.y - other.y;
        var sd = Math.hypot(sdx, sdy);
        var minSep = TANK_R + (other.radius || TANK_R) + 13;

        if (sd > 0.01 && sd < minSep) {
          var force = (1 - sd / minSep) * 2.1 * separationScale;
          addVector(Math.atan2(sdy, sdx), force);
        }
      }

      if (hpRatio < 0.32 && targetDistance < 285) {
        addVector(targetAngle + Math.PI, 1.45);
      }
    } else {
      if (zoneActive) {
        if (zoneDistance > zoneRadius * 0.52) {
          addVector(toZoneAngle, 0.85);
        } else {
          var orbitAngle = zoneDistance > 8
            ? Math.atan2(self.y - zoneY, self.x - zoneX)
            : chassisAngle;
          addVector(orbitAngle + Math.PI / 2 * mem.strafeDir, 0.7);
        }
      } else {
        addVector(chassisAngle, 0.55);
      }
    }

    if (Math.hypot(moveX, moveY) < 0.08) {
      addVector(chassisAngle, 0.45);
    }

    var preferredAngle = Math.atan2(moveY, moveX);
    var baseAngle = zoneHard ? toZoneAngle : preferredAngle;

    if (tick - mem.stuckTick >= 28) {
      var moved = Math.hypot(self.x - mem.stuckX, self.y - mem.stuckY);

      if (
        moved < 8 &&
        selfSpeed < 22 &&
        tick >= mem.unstickUntil &&
        !dangerAngle
      ) {
        mem.stuckDir *= -1;
        mem.unstickUntil = tick + 22;
        mem.unstickAngle = normAngle(baseAngle + mem.stuckDir * 1.28);
      }

      mem.stuckTick = tick;
      mem.stuckX = self.x;
      mem.stuckY = self.y;
    }

    var moveAngle = dangerAngle;

    if (moveAngle == null) {
      if (zoneHard) {
        moveAngle = toZoneAngle;
      } else if (urgentHeal && pickupAngle != null) {
        moveAngle = pickupAngle;
      } else {
        moveAngle = preferredAngle;
      }
    }

    if (tick < mem.unstickUntil && !dangerAngle) {
      moveAngle = mem.unstickAngle || moveAngle;
    }

    function avoidWalls(angle) {
      angle = normAngle(angle);

      if (moveProbe(self.x, self.y, angle, 50) >= 42) {
        return angle;
      }

      var bestAngle = null;
      var bestOffset = 0;
      var bestScore = -Infinity;

      for (var offset = -2.7; offset <= 2.71; offset += 0.18) {
        var candidate = normAngle(angle + offset);
        var clearance = moveProbe(self.x, self.y, candidate, 56);

        if (clearance < 22) continue;

        var score = clearance * 1.55 - Math.abs(offset) * 38;
        var terrain = terrainAhead(candidate, 30);

        if (terrain === 3) score -= 10;
        if (terrain === 4) score += 8;

        if (
          tick < mem.avoidUntil &&
          mem.avoidSign &&
          offset * mem.avoidSign > 0
        ) {
          score += 18;
        }

        if (score > bestScore) {
          bestScore = score;
          bestOffset = offset;
          bestAngle = candidate;
        }
      }

      if (bestAngle != null) {
        if (Math.abs(bestOffset) > 0.25) {
          mem.avoidSign = bestOffset > 0 ? 1 : -1;
          mem.avoidUntil = tick + 14;
        }
        return bestAngle;
      }

      return normAngle(angle + Math.PI);
    }

    moveAngle = avoidWalls(moveAngle);

    var move = 0;
    var turn = 0;
    var forwardError = normAngle(moveAngle - chassisAngle);
    var reverseError = normAngle(moveAngle + Math.PI - chassisAngle);
    var useReverse =
      Math.abs(reverseError) < Math.abs(forwardError) - 0.15 &&
      moveProbe(self.x, self.y, moveAngle, 30) > 24;

    var headingError = useReverse ? reverseError : forwardError;
    var turnGain = dangerUrgent ? 3.5 : 2.9;

    turn = clamp(headingError * turnGain, -1, 1);

    var absError = Math.abs(headingError);
    var throttle = absError < 0.22
      ? 1
      : (absError < 0.55 ? 0.9 : (absError < 1.05 ? 0.68 : 0.42));

    move = useReverse ? -throttle : throttle;

    var aimDesired = moveAngle;
    var fire = false;

    if (target && targetPred) {
      aimDesired = Math.atan2(
        targetPred.y - self.y,
        targetPred.x - self.x
      );

      var aimMuzzleX = self.x + Math.cos(aimDesired) * (TANK_R + 3);
      var aimMuzzleY = self.y + Math.sin(aimDesired) * (TANK_R + 3);
      var shotDistance = Math.hypot(
        targetPred.x - self.x,
        targetPred.y - self.y
      );

      var shotClear = lineClear(
        aimMuzzleX,
        aimMuzzleY,
        targetPred.x,
        targetPred.y
      );

      var cooldownReady =
        typeof self.cooldown !== "number" || self.cooldown <= 0.05;

      if (shotClear && cooldownReady && shotDistance < 650) {
        var aimError = Math.abs(normAngle(aimDesired - turretAngle));
        var targetRadius = target.radius || TANK_R;
        var tolerance =
          Math.asin(clamp(
            (targetRadius + BULLET_R) / Math.max(shotDistance, 24),
            0,
            0.35
          )) + 0.026;

        if (aimError < tolerance) {
          fire = true;
        }
      }
    }

    return {
      move: clamp(move, -1, 1),
      turn: clamp(turn, -1, 1),
      aimAngle: aimDesired,
      fire: fire
    };
  } catch (error) {
    var fallbackZone = state.zone || {};
    var fx = typeof fallbackZone.x === "number" ? fallbackZone.x : WIDTH / 2;
    var fy = typeof fallbackZone.y === "number" ? fallbackZone.y : HEIGHT / 2;
    var fallbackAngle = Math.atan2(fy - self.y, fx - self.x);
    var fallbackError = normAngle(fallbackAngle - chassisAngle);

    return {
      move: 0.45,
      turn: clamp(fallbackError * 2.2, -1, 1),
      aimAngle: turretAngle,
      fire: false
    };
  }
}
```