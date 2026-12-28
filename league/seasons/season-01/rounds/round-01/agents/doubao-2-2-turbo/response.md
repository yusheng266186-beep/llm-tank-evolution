## 复盘与思考

这版最该改的是**交火生存，而不是进圈**。上轮四局平均只活 8.6 秒，总共吃了 480 点伤害，但圈伤是 0；说明人基本是在圈里被连续炮弹收掉的，不是被缩圈淘汰的。

复核控制器时发现一个直接影响躲弹的问题：炮弹最近接近时间的符号写反了。正确计算应使用“自己相对炮弹的位置”与“炮弹相对速度”的点积；原代码多了一个负号，导致部分已经接近的炮弹不会进入紧急规避。致命瞬间里也能看到，残血时仍保持 `move≈0.92` 沿原方向前进，没有明显横移或倒车。

这版主要调整：

1. **重写来袭炮弹判定**：把自身速度计入相对速度，计算未来 0.55 秒内的最近距离；判定要命中时，按左右两侧开阔程度和当前车身朝向选择规避方向。
2. **紧急移动支持倒车选向**：如果规避方向在车尾一侧，就用倒车转向，减少原地掉头时间；同时保留卡墙倒车脱困。
3. **火力尽量收口**：优先低血量、射线通畅、正在攻击自己的敌人，并保留目标粘性，避免在多个目标间频繁切换。上轮 20 发 13 中、命中率 65%，但 0 击杀，伤害摊得太散。
4. **缩短交战距离**：四张图的理想距离整体下调，尤其空旷狙击场从 430 降到 330，优先保证命中而不是远距离互刮。
5. **提前向安全区中心靠**：不再等到几乎出圈才移动，按缩圈速度和车速估算未来边界，边缘留 50–115px 余量。

下轮验证时重点看：存活秒数是否超过 8.6 秒、承受伤害是否明显下降、致死快照里是否还出现长时间直线前进；如果规避触发后仍被命中，再查规避方向是否选到墙、车身转向延迟是否过大。

## 战术笔记

- 第 1 轮第 11 名，1.68 分，0 胜 0 杀；20 发 13 中，命中率 65%，伤害 168，承伤 480，平均存活 8.6 秒，圈伤 0。
- 主要问题是前期交火走位过于直线，残血后仍沿固定方向推进；deepseek-v4-1-flash 两次击毁我，gpt-6-2-sol、glm-5-4 各一次，其中两发记录为反弹命中。
- 已修正炮弹 CPA 时间符号，并加入紧急横移、倒车选向、墙体探测和卡墙脱困。
- 目标选择改为低血量、射线通畅、来袭者优先，并加入目标粘性；快速道具生效时按实际冷却缩短开火间隔。
- 安全区策略改为提前内收，避免后期被边界和敌人夹击。
- 下轮看三个数：平均存活时间、总承伤、击杀数；若命中率维持但仍无击杀，再检查是否总打在高血量目标身上或人头被队友抢走。

## 赛后发言

下把先躲炮，不再直线送。

```javascript
function think(state, memory) {
  "use strict";

  var rules = state.rules || {};
  var C = state.constants || {};
  var arena = state.arena || {};
  var scenario = state.scenario || {};
  var zoneInfo = state.zone || {};
  var self = state.self || {};

  var TILE = arena.tileSize || 40;
  var COLS = arena.cols || 28;
  var ROWS = arena.rows || 18;
  var TANK_R = C.tankRadius || 18;
  var BULLET_R = C.bulletRadius || 3;
  var BULLET_SPEED = rules.bulletSpeed || C.bulletSpeed || 360;
  var PI2 = Math.PI * 2;
  var tick = state.tick || 0;
  var dt = state.dt || C.dt || 0.0167;

  if (typeof self.x !== "number" || typeof self.y !== "number") {
    return { move: 0, turn: 0, fire: false };
  }

  var mem = memory || {};
  var mapIndex = typeof scenario.mapIndex === "number" ? scenario.mapIndex : 0;

  if (mem.mapIndex !== mapIndex || mem.rulesVersion !== state.rulesVersion) {
    mem.mapIndex = mapIndex;
    mem.rulesVersion = state.rulesVersion;
    mem.path = null;
    mem.pathTick = -999;
    mem.pathGoalX = null;
    mem.pathGoalY = null;
    mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
    mem.strafeFlipTick = 0;
    mem.reverseUntil = 0;
    mem.escapeAngle = null;
    mem.stuckCheckTick = tick;
    mem.stuckCheckX = self.x;
    mem.stuckCheckY = self.y;
    mem.lastMove = 0;
    mem.dodgeDir = 0;
    mem.dodgeUntil = 0;
    mem.targetId = null;
    mem.lastFire = -999;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function angleLerp(a, b, t) {
    return a + normAngle(b - a) * t;
  }

  function cellType(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 1;

    var grid = arena.grid;
    var row = grid ? grid[r] : null;
    if (!row) return 1;

    var v = row[c];

    if (typeof v === "string") {
      if (v === "steel" || v === "#" || v === "S") v = 1;
      else if (v === "brick" || v === "B") v = 2;
      else if (v === "mud" || v === "M") v = 3;
      else if (v === "boost" || v === "P") v = 4;
      else {
        var n0 = Number(v);
        v = isFinite(n0) ? n0 : 1;
      }
    }

    if (v === 2) {
      var dur = arena.durability ? arena.durability[r] : null;
      var hp = dur ? dur[c] : 3;
      if (hp === 0) return 0;
    }

    var n = Number(v);
    return isFinite(n) ? n : 1;
  }

  function blockedCell(c, r) {
    var t = cellType(c, r);
    return t === 1 || t === 2;
  }

  function blockedPoint(x, y) {
    return blockedCell(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  function bulletClear(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var d = Math.hypot(dx, dy);
    if (d < 4) return true;

    var ux = dx / d;
    var uy = dy / d;

    for (var traveled = 8; traveled <= d; traveled += 5) {
      if (blockedPoint(x1 + ux * traveled, y1 + uy * traveled)) return false;
    }
    return true;
  }

  function driveClear(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var d = Math.hypot(dx, dy);
    if (d < 3) return true;

    var ux = dx / d;
    var uy = dy / d;
    var px = -uy;
    var py = ux;
    var width = 13;
    var steps = Math.ceil(d / 6);

    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var cx = x1 + dx * t;
      var cy = y1 + dy * t;

      if (
        blockedPoint(cx, cy) ||
        blockedPoint(cx + px * width, cy + py * width) ||
        blockedPoint(cx - px * width, cy - py * width)
      ) {
        return false;
      }
    }
    return true;
  }

  function probeDistance(x, y, angle, maxD) {
    var co = Math.cos(angle);
    var si = Math.sin(angle);
    var px = -si;
    var py = co;
    var width = 13;

    for (var d = 10; d <= maxD; d += 5) {
      var cx = x + co * d;
      var cy = y + si * d;

      if (
        blockedPoint(cx, cy) ||
        blockedPoint(cx + px * width, cy + py * width) ||
        blockedPoint(cx - px * width, cy - py * width)
      ) {
        return d;
      }
    }
    return maxD;
  }

  function nearestOpen(c, r) {
    c = clamp(c | 0, 0, COLS - 1);
    r = clamp(r | 0, 0, ROWS - 1);

    if (!blockedCell(c, r)) return { c: c, r: r };

    for (var rad = 1; rad <= 6; rad++) {
      for (var dr = -rad; dr <= rad; dr++) {
        for (var dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          var nc = c + dc;
          var nr = r + dr;
          if (
            nc >= 0 && nr >= 0 &&
            nc < COLS && nr < ROWS &&
            !blockedCell(nc, nr)
          ) {
            return { c: nc, r: nr };
          }
        }
      }
    }
    return null;
  }

  function findPath(tx, ty) {
    var sc = clamp(Math.floor(self.x / TILE), 0, COLS - 1);
    var sr = clamp(Math.floor(self.y / TILE), 0, ROWS - 1);
    var tc = clamp(Math.floor(tx / TILE), 0, COLS - 1);
    var tr = clamp(Math.floor(ty / TILE), 0, ROWS - 1);

    var start = nearestOpen(sc, sr);
    var goal = nearestOpen(tc, tr);
    if (!start || !goal) return null;

    var N = COLS * ROWS;
    var startIdx = start.r * COLS + start.c;
    var goalIdx = goal.r * COLS + goal.c;

    if (startIdx === goalIdx) return [];

    var prev = new Array(N).fill(-2);
    var queue = new Array(N);
    var head = 0;
    var tail = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    prev[startIdx] = -1;
    queue[tail++] = startIdx;

    while (head < tail) {
      var cur = queue[head++];
      if (cur === goalIdx) break;

      var cc = cur % COLS;
      var cr = (cur / COLS) | 0;

      for (var di = 0; di < 4; di++) {
        var nc = cc + dirs[di][0];
        var nr = cr + dirs[di][1];

        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        if (blockedCell(nc, nr)) continue;

        var ni = nr * COLS + nc;
        if (prev[ni] !== -2) continue;

        prev[ni] = cur;
        queue[tail++] = ni;
      }
    }

    if (prev[goalIdx] === -2) return null;

    var path = [];
    var idx = goalIdx;
    var guard = 0;

    while (idx !== startIdx && guard++ < N + 5) {
      var pc = idx % COLS;
      var pr = (idx / COLS) | 0;
      path.push({
        x: pc * TILE + TILE / 2,
        y: pr * TILE + TILE / 2
      });
      idx = prev[idx];
      if (idx < 0) break;
    }

    path.reverse();
    return path;
  }

  function navigationAngle(tx, ty) {
    var dx = tx - self.x;
    var dy = ty - self.y;
    var d = Math.hypot(dx, dy);

    if (d < 12) return null;

    var directAngle = Math.atan2(dy, dx);

    if (!blockedPoint(tx, ty) && driveClear(self.x, self.y, tx, ty)) {
      return directAngle;
    }

    var goalChanged =
      mem.pathGoalX == null ||
      Math.hypot(tx - mem.pathGoalX, ty - mem.pathGoalY) > 80;

    if (!mem.path || goalChanged || tick - mem.pathTick > 24) {
      mem.path = findPath(tx, ty);
      mem.pathTick = tick;
      mem.pathGoalX = tx;
      mem.pathGoalY = ty;
    }

    if (mem.path && mem.path.length) {
      while (
        mem.path.length > 1 &&
        Math.hypot(mem.path[0].x - self.x, mem.path[0].y - self.y) < 34
      ) {
        mem.path.shift();
      }

      var lookIndex = Math.min(3, mem.path.length - 1);
      var chosen = null;

      for (var k = lookIndex; k >= 0; k--) {
        var wp = mem.path[k];
        if (driveClear(self.x, self.y, wp.x, wp.y)) {
          chosen = wp;
          break;
        }
      }

      if (!chosen && tick - mem.pathTick > 6) {
        mem.path = findPath(tx, ty);
        mem.pathTick = tick;
        if (mem.path && mem.path.length) chosen = mem.path[0];
      }

      if (chosen) {
        return Math.atan2(chosen.y - self.y, chosen.x - self.x);
      }
    }

    var offsets = [0.45, -0.45, 0.9, -0.9, 1.45, -1.45, 2.2, -2.2];
    for (var oi = 0; oi < offsets.length; oi++) {
      var candidate = directAngle + offsets[oi];
      if (probeDistance(self.x, self.y, candidate, 38) >= 32) {
        return candidate;
      }
    }

    return directAngle + Math.PI;
  }

  function interceptPoint(target) {
    var dx = target.x - self.x;
    var dy = target.y - self.y;
    var tvx = target.vx || 0;
    var tvy = target.vy || 0;
    var t = Math.sqrt(dx * dx + dy * dy) / BULLET_SPEED;

    for (var i = 0; i < 2; i++) {
      var px = target.x + tvx * t;
      var py = target.y + tvy * t;
      t = Math.hypot(px - self.x, py - self.y) / BULLET_SPEED;
    }

    t = clamp(t, 0, 1.4);

    return {
      x: target.x + tvx * t,
      y: target.y + tvy * t,
      t: t
    };
  }

  var zoneActive = zoneInfo.active !== false;
  var zoneX = typeof zoneInfo.x === "number" ? zoneInfo.x : 560;
  var zoneY = typeof zoneInfo.y === "number" ? zoneInfo.y : 360;
  var zoneShrinkRate = C.zoneShrinkRate || 10;
  var zoneMinR = C.zoneMinRadius || 55;

  function estimateZoneRadius() {
    if (typeof zoneInfo.radius === "number" && zoneInfo.radius > 0) {
      return zoneInfo.radius;
    }
    if (!zoneActive) return 0;
    return Math.max(zoneMinR, 665.7 - zoneShrinkRate * tick / 60);
  }

  var zoneR = estimateZoneRadius();
  var zoneD = Math.hypot(self.x - zoneX, self.y - zoneY);
  var hp = typeof self.hp === "number" ? self.hp : 100;
  var hasShield =
    self.shield === true ||
    (typeof self.shield === "number" && self.shield > 0);
  var rapidActive =
    self.rapid === true ||
    (typeof self.rapid === "number" && self.rapid > 0);

  var chassisAngle = typeof self.angle === "number" ? self.angle : 0;
  var selfSpeed = Math.hypot(self.vx || 0, self.vy || 0);
  var velocityAngle = selfSpeed > 22
    ? Math.atan2(self.vy || 0, self.vx || 0)
    : chassisAngle;

  var bullets = Array.isArray(state.bullets) ? state.bullets : [];
  var threat = null;

  for (var bi = 0; bi < bullets.length; bi++) {
    var b = bullets[bi];
    if (!b || b.owner === self.id) continue;
    if (b.team != null && self.team != null && b.team === self.team) continue;

    var rvx = (b.vx || 0) - (self.vx || 0);
    var rvy = (b.vy || 0) - (self.vy || 0);
    var rv2 = rvx * rvx + rvy * rvy;
    if (rv2 < 1) continue;

    var rx = self.x - b.x;
    var ry = self.y - b.y;
    var tca = (rx * rvx + ry * rvy) / rv2;

    if (tca < 0 || tca > 0.55) continue;

    var cpx = rx - rvx * tca;
    var cpy = ry - rvy * tca;
    var miss = Math.hypot(cpx, cpy);
    var hitRadius = TANK_R + BULLET_R + 8;

    if (miss < hitRadius) {
      var urgency = tca + miss * 0.002;
      if (!threat || urgency < threat.urgency) {
        threat = {
          bullet: b,
          t: tca,
          miss: miss,
          urgency: urgency
        };
      }
    }
  }

  var emergencyAngle = null;

  if (threat) {
    var tb = threat.bullet;
    var bvx = tb.vx || 0;
    var bvy = tb.vy || 0;
    var bs = Math.hypot(bvx, bvy) || BULLET_SPEED;
    var nx = -bvy / bs;
    var ny = bvx / bs;

    var sideCross = bvx * (self.y - tb.y) - bvy * (self.x - tb.x);
    var baseSign = sideCross >= 0 ? 1 : -1;

    var aA = Math.atan2(ny * baseSign, nx * baseSign);
    var aB = Math.atan2(-ny * baseSign, -nx * baseSign);

    function dodgeCandidateScore(a) {
      var open = probeDistance(self.x, self.y, a, 46);
      var headErr = Math.abs(normAngle(a - chassisAngle));
      var velErr = Math.abs(normAngle(a - velocityAngle));
      var score = open * 2.2 - headErr * 20 - velErr * 10;

      if (open < 24) score -= 500;
      return score;
    }

    var scoreA = dodgeCandidateScore(aA);
    var scoreB = dodgeCandidateScore(aB);
    var chosenDodge = scoreA >= scoreB ? aA : aB;

    if (tick < mem.dodgeUntil && mem.dodgeDir !== 0) {
      var oldA = mem.dodgeDir > 0 ? aA : aB;
      if (Math.abs(normAngle(oldA - chosenDodge)) < 0.9) {
        chosenDodge = oldA;
      }
    }

    mem.dodgeDir = Math.abs(normAngle(chosenDodge - aA)) < 0.2 ? baseSign : -baseSign;
    mem.dodgeUntil = tick + 10;
    emergencyAngle = chosenDodge;
  } else if (tick >= mem.dodgeUntil) {
    mem.dodgeDir = 0;
  }

  var enemies = Array.isArray(state.enemies) ? state.enemies : [];
  var mapRanges = [230, 180, 330, 240];
  var idealRange = mapRanges[mapIndex] || 240;

  var target = null;
  var targetScore = -Infinity;
  var targetPred = null;
  var targetLine = false;

  for (var ei = 0; ei < enemies.length; ei++) {
    var e = enemies[ei];
    if (!e || typeof e.x !== "number") continue;
    if (e.hp != null && e.hp <= 0) continue;

    var ed = Math.hypot(e.x - self.x, e.y - self.y);
    if (ed > 760) continue;

    var pred = interceptPoint(e);
    var muzzleX = self.x + Math.cos(chassisAngle) * (TANK_R + 2);
    var muzzleY = self.y + Math.sin(chassisAngle) * (TANK_R + 2);
    var line = bulletClear(muzzleX, muzzleY, pred.x, pred.y);

    var score = -ed * 0.55;

    if (typeof e.hp === "number") {
      if (e.hp <= 28) score += 950;
      else if (e.hp <= 55) score += 430;
      else score += (100 - e.hp) * 1.2;
    }

    score += line ? 180 : -420;
    if (ed < idealRange + 90) score += 120;
    if (mem.targetId != null && e.id === mem.targetId) score += 260;

    if (threat && threat.bullet && threat.bullet.owner === e.id) {
      score += 340;
    }

    if (score > targetScore) {
      targetScore = score;
      target = e;
      targetPred = pred;
      targetLine = line;
    }
  }

  if (target) {
    mem.targetId = target.id;
  } else {
    mem.targetId = null;
  }

  var pickups = Array.isArray(state.pickups) ? state.pickups : [];
  var pickupGoal = null;
  var pickupScore = -Infinity;

  for (var pi = 0; pi < pickups.length; pi++) {
    var p = pickups[pi];
    if (!p || typeof p.x !== "number") continue;

    var pd = Math.hypot(p.x - self.x, p.y - self.y);
    if (pd > 580) continue;

    var pZoneD = Math.hypot(p.x - zoneX, p.y - zoneY);
    if (zoneActive && pZoneD > zoneR - 20) continue;

    var score = -pd * 1.4;

    if (p.type === "heal") {
      if (hp < 45) score += 7000;
      else if (hp < 75) score += 2200;
      else score -= 800;
    } else if (p.type === "shield") {
      score += hasShield ? -900 : 1900;
      if (target && targetD(target) < 270) score += 350;
    } else if (p.type === "rapid") {
      score += rapidActive ? -700 : 1150;
      if (target && targetD(target) < 360) score += 550;
    } else {
      score += 120;
    }

    if (score > pickupScore) {
      pickupScore = score;
      pickupGoal = p;
    }
  }

  function targetD(enemy) {
    if (!enemy) return Infinity;
    return Math.hypot(enemy.x - self.x, enemy.y - self.y);
  }

  var currentTargetD = targetD(target);
  var desiredX = null;
  var desiredY = null;

  var travelToCenter = zoneD / Math.max(70, selfSpeed || 90);
  var futureZoneR = zoneActive
    ? Math.max(zoneMinR, zoneR - zoneShrinkRate * travelToCenter)
    : 0;
  var edgeMargin = clamp(zoneR * 0.22, 50, 115);

  var zoneHard =
    zoneActive &&
    (zoneD > zoneR + 10 || zoneD > futureZoneR - 35);
  var zoneNearEdge =
    zoneActive &&
    !zoneHard &&
    zoneD > zoneR - edgeMargin;

  var urgentHeal =
    hp < 45 &&
    pickupGoal &&
    pickupGoal.type === "heal" &&
    pickupScore > 1000;

  if (!emergencyAngle) {
    if (zoneHard) {
      desiredX = zoneX;
      desiredY = zoneY;
    } else if (urgentHeal) {
      desiredX = pickupGoal.x;
      desiredY = pickupGoal.y;
    } else if (zoneNearEdge) {
      desiredX = zoneX;
      desiredY = zoneY;
    } else if (pickupGoal && pickupScore > 320) {
      desiredX = pickupGoal.x;
      desiredY = pickupGoal.y;
    } else if (target) {
      var angleToTarget = Math.atan2(target.y - self.y, target.x - self.x);
      var radialX = Math.cos(angleToTarget);
      var radialY = Math.sin(angleToTarget);
      var moveX = 0;
      var moveY = 0;

      var lowAndVulnerable = hp < 35 && !hasShield;

      if (lowAndVulnerable && currentTargetD < idealRange + 150) {
        moveX -= radialX * 1.2;
        moveY -= radialY * 1.2;
      } else if (currentTargetD > idealRange + 65) {
        moveX += radialX;
        moveY += radialY;
      } else if (currentTargetD < idealRange - 65) {
        moveX -= radialX * 0.9;
        moveY -= radialY * 0.9;
      }

      if (tick > mem.strafeFlipTick) {
        var tangentA = angleToTarget + Math.PI / 2 * mem.strafeDir;
        if (probeDistance(self.x, self.y, tangentA, 34) < 26) {
          mem.strafeDir *= -1;
          mem.strafeFlipTick = tick + 8;
        } else {
          mem.strafeFlipTick = tick + 24 + ((Math.random() * 18) | 0);
        }
      }

      var tangentX = -radialY * mem.strafeDir;
      var tangentY = radialX * mem.strafeDir;
      var radialWeight = Math.hypot(moveX, moveY) > 0.05 ? 0.72 : 0.18;

      moveX = moveX * radialWeight + tangentX * 0.85;
      moveY = moveY * radialWeight + tangentY * 0.85;

      var ml = Math.hypot(moveX, moveY) || 1;
      desiredX = self.x + moveX / ml * 110;
      desiredY = self.y + moveY / ml * 110;
    } else if (zoneActive) {
      var holdR = clamp(zoneR * 0.45, 55, 260);

      if (zoneD > holdR + 25) {
        desiredX = zoneX;
        desiredY = zoneY;
      } else {
        var orbitA = Math.atan2(self.y - zoneY, self.x - zoneX);
        desiredX = self.x + (-Math.sin(orbitA) * mem.strafeDir) * 90;
        desiredY = self.y + (Math.cos(orbitA) * mem.strafeDir) * 90;
      }
    } else {
      desiredX = 560;
      desiredY = 360;
    }
  }

  var navAngle = null;

  if (
    !emergencyAngle &&
    desiredX != null &&
    desiredY != null &&
    Math.hypot(desiredX - self.x, desiredY - self.y) > 10
  ) {
    navAngle = navigationAngle(desiredX, desiredY);
  }

  if (tick - mem.stuckCheckTick >= 36) {
    var moved = Math.hypot(
      self.x - mem.stuckCheckX,
      self.y - mem.stuckCheckY
    );

    if (
      moved < 8 &&
      Math.abs(mem.lastMove) > 0.5 &&
      tick >= mem.reverseUntil &&
      !emergencyAngle
    ) {
      mem.reverseUntil = tick + 16;
      mem.escapeAngle =
        chassisAngle +
        (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.5);
    }

    mem.stuckCheckTick = tick;
    mem.stuckCheckX = self.x;
    mem.stuckCheckY = self.y;
  }

  var moveAngle = emergencyAngle;
  if (moveAngle == null && tick >= mem.reverseUntil) {
    moveAngle = navAngle;
  }

  var move = 0;
  var turn = 0;

  if (tick < mem.reverseUntil && emergencyAngle == null) {
    move = -0.78;
    var escape = mem.escapeAngle != null ? mem.escapeAngle : chassisAngle + Math.PI;
    turn = clamp(normAngle(escape - chassisAngle) * 2.8, -1, 1);
  } else if (moveAngle != null) {
    var forwardErr = normAngle(moveAngle - chassisAngle);
    var reverseHeading = moveAngle + Math.PI;
    var reverseErr = normAngle(reverseHeading - chassisAngle);

    var useReverse = Math.abs(reverseErr) < Math.abs(forwardErr) - 0.32;
    var targetHeading = useReverse ? reverseHeading : moveAngle;
    var err = normAngle(targetHeading - chassisAngle);
    var turnGain = emergencyAngle != null ? 3.2 : 2.6;

    turn = clamp(err * turnGain, -1, 1);

    var absErr = Math.abs(err);
    if (absErr < 0.48) {
      move = useReverse ? -1 : 0.96;
    } else if (absErr < 1.05) {
      move = useReverse ? -0.68 : 0.68;
    } else {
      move = useReverse ? -0.28 : 0.22;
    }
  }

  mem.lastMove = move;

  var aimAngle;
  var fire = false;

  if (target && targetPred) {
    aimAngle = Math.atan2(
      targetPred.y - self.y,
      targetPred.x - self.x
    );

    var turretAngle =
      typeof self.turretAngle === "number" ? self.turretAngle : chassisAngle;
    var aimErr = Math.abs(normAngle(aimAngle - turretAngle));
    var muzzleX = self.x + Math.cos(turretAngle) * (TANK_R + 2);
    var muzzleY = self.y + Math.sin(turretAngle) * (TANK_R + 2);
    var shotD = Math.hypot(targetPred.x - self.x, targetPred.y - self.y);

    var aimTolerance =
      Math.asin(clamp((TANK_R + BULLET_R) / Math.max(shotD, 30), 0, 0.24)) +
      0.025;

    var cooldownSec = rules.cooldown || C.cooldown || 0.82;
    if (rapidActive) {
      cooldownSec *= C.rapidCooldownScale || 0.5;
    }

    var fireGate = Math.max(18, Math.round(cooldownSec * 60) - 3);
    var weaponReady =
      typeof self.cooldown !== "number" || self.cooldown <= 0.05;
    var ownGate = tick - mem.lastFire >= fireGate;
    var rangeOK = shotD < idealRange + 220 && shotD < 560;
    var lineOK = bulletClear(muzzleX, muzzleY, targetPred.x, targetPred.y);

    if (
      weaponReady &&
      ownGate &&
      rangeOK &&
      lineOK &&
      aimErr < aimTolerance
    ) {
      fire = true;
      mem.lastFire = tick;
    }
  } else {
    aimAngle = navAngle != null ? navAngle : chassisAngle;
  }

  return {
    move: clamp(move, -1, 1),
    turn: clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: fire
  };
}
```