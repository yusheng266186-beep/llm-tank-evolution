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
    mem.dodgeUntil = 0;
    mem.dodgeX = 0;
    mem.dodgeY = 0;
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

  function dist2(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return dx * dx + dy * dy;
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
    var width = 11;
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
    var width = 11;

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

    for (var rad = 1; rad <= 5; rad++) {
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
      Math.hypot(tx - mem.pathGoalX, ty - mem.pathGoalY) > 70;

    if (
      !mem.path ||
      goalChanged ||
      tick - mem.pathTick > 18
    ) {
      mem.path = findPath(tx, ty);
      mem.pathTick = tick;
      mem.pathGoalX = tx;
      mem.pathGoalY = ty;
    }

    if (mem.path && mem.path.length) {
      while (
        mem.path.length > 1 &&
        Math.hypot(mem.path[0].x - self.x, mem.path[0].y - self.y) < 30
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

      if (!chosen && tick - mem.pathTick > 5) {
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
      if (probeDistance(self.x, self.y, candidate, 34) >= 32) {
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

    t = clamp(t, 0, 2.2);

    return {
      x: target.x + tvx * t,
      y: target.y + tvy * t,
      t: t
    };
  }

  function estimateZoneRadius() {
    if (typeof zoneInfo.radius === "number" && zoneInfo.radius > 0) {
      return zoneInfo.radius;
    }
    return Math.max(55, 665.7 - 6 * (tick / 60));
  }

  var zoneX = typeof zoneInfo.x === "number" ? zoneInfo.x : 560;
  var zoneY = typeof zoneInfo.y === "number" ? zoneInfo.y : 360;
  var zoneR = estimateZoneRadius();
  var zoneD = Math.hypot(self.x - zoneX, self.y - zoneY);

  var enemies = Array.isArray(state.enemies) ? state.enemies : [];
  var target = null;
  var targetD = Infinity;

  for (var ei = 0; ei < enemies.length; ei++) {
    var e = enemies[ei];
    if (!e || typeof e.x !== "number") continue;
    if (e.hp != null && e.hp <= 0) continue;

    var ed = Math.hypot(e.x - self.x, e.y - self.y);
    if (ed < targetD) {
      targetD = ed;
      target = e;
    }
  }

  var mapRanges = [300, 220, 430, 285];
  var idealRange = mapRanges[mapIndex] || 300;

  var dodgeAngle = null;

  if (tick < mem.dodgeUntil && (mem.dodgeX !== 0 || mem.dodgeY !== 0)) {
    dodgeAngle = Math.atan2(mem.dodgeY, mem.dodgeX);
  }

  var bullets = Array.isArray(state.bullets) ? state.bullets : [];
  var incoming = null;
  var incomingD = Infinity;

  for (var bi = 0; bi < bullets.length; bi++) {
    var b = bullets[bi];
    if (!b || b.owner === self.id) continue;
    if (b.team != null && self.team != null && b.team === self.team) continue;

    var bdx = self.x - b.x;
    var bdy = self.y - b.y;
    var bd = Math.hypot(bdx, bdy);

    if (bd > 155 || bd >= incomingD) continue;

    var bvx = b.vx || 0;
    var bvy = b.vy || 0;
    var bs = Math.hypot(bvx, bvy) || BULLET_SPEED;
    var closeT = -(bdx * bvx + bdy * bvy) / (bs * bs);

    if (closeT < 0 || closeT > 0.3) continue;

    var cx = b.x + bvx * closeT;
    var cy = b.y + bvy * closeT;
    var miss = Math.hypot(self.x - cx, self.y - cy);

    if (miss < TANK_R + BULLET_R + 18) {
      incoming = b;
      incomingD = bd;
    }
  }

  if (incoming) {
    var ivx = incoming.vx || 0;
    var ivy = incoming.vy || 0;
    var ispeed = Math.hypot(ivx, ivy) || BULLET_SPEED;
    var nx = -ivy / ispeed;
    var ny = ivx / ispeed;
    var wx = self.x - incoming.x;
    var wy = self.y - incoming.y;
    var side = ivx * wy - ivy * wx;
    var sign = side >= 0 ? 1 : -1;

    var a1 = Math.atan2(ny * sign, nx * sign);
    if (probeDistance(self.x, self.y, a1, 34) < 28) sign *= -1;

    mem.dodgeUntil = tick + 10;
    mem.dodgeX = nx * sign;
    mem.dodgeY = ny * sign;
    dodgeAngle = a1;
  }

  var pickups = Array.isArray(state.pickups) ? state.pickups : [];
  var pickupGoal = null;
  var pickupScore = -Infinity;
  var hp = typeof self.hp === "number" ? self.hp : 100;
  var hasShield = self.shield === true || (typeof self.shield === "number" && self.shield > 0);
  var hasRapid = self.rapid === true || (typeof self.rapid === "number" && self.rapid > 0);

  for (var pi = 0; pi < pickups.length; pi++) {
    var p = pickups[pi];
    if (!p || typeof p.x !== "number") continue;

    var pd = Math.hypot(p.x - self.x, p.y - self.y);
    if (pd > 620) continue;

    var pZoneD = Math.hypot(p.x - zoneX, p.y - zoneY);
    if (pZoneD > zoneR - 18) continue;

    var score = -pd;

    if (p.type === "heal") {
      if (hp < 42) score += 6000;
      else if (hp < 72) score += 1800;
      else score -= 500;
    } else if (p.type === "shield") {
      score += hasShield ? -800 : 1500;
      if (target && targetD < 260) score += 350;
    } else if (p.type === "rapid") {
      score += hasRapid ? -600 : 900;
      if (target && targetD < 360) score += 650;
    } else {
      score += 200;
    }

    if (score > pickupScore) {
      pickupScore = score;
      pickupGoal = p;
    }
  }

  var desiredX = null;
  var desiredY = null;

  var zoneOutsideHard = zoneD > zoneR + 18;
  var zoneNear = zoneD > zoneR - 55;
  var urgentHeal = hp < 48 && pickupGoal && pickupGoal.type === "heal";

  if (zoneOutsideHard) {
    desiredX = zoneX;
    desiredY = zoneY;
  } else if (dodgeAngle != null) {
    desiredX = self.x + Math.cos(dodgeAngle) * 100;
    desiredY = self.y + Math.sin(dodgeAngle) * 100;
  } else if (urgentHeal) {
    desiredX = pickupGoal.x;
    desiredY = pickupGoal.y;
  } else if (zoneNear) {
    desiredX = zoneX;
    desiredY = zoneY;
  } else if (pickupGoal && pickupScore > 250) {
    desiredX = pickupGoal.x;
    desiredY = pickupGoal.y;
  } else if (target) {
    var angleToTarget = Math.atan2(target.y - self.y, target.x - self.x);
    var radialX = Math.cos(angleToTarget);
    var radialY = Math.sin(angleToTarget);
    var moveX = 0;
    var moveY = 0;

    var lowAndVulnerable = hp < 34 && !hasShield;

    if (lowAndVulnerable && targetD < idealRange + 120) {
      moveX -= radialX * 1.15;
      moveY -= radialY * 1.15;
    } else if (targetD > idealRange + 55) {
      moveX += radialX;
      moveY += radialY;
    } else if (targetD < idealRange - 55) {
      moveX -= radialX * 0.85;
      moveY -= radialY * 0.85;
    }

    if (tick > mem.strafeFlipTick) {
      var tangentA = angleToTarget + Math.PI / 2 * mem.strafeDir;
      if (probeDistance(self.x, self.y, tangentA, 30) < 24) {
        mem.strafeDir *= -1;
        mem.strafeFlipTick = tick + 20;
      } else if (Math.random() < 0.006) {
        mem.strafeDir *= -1;
        mem.strafeFlipTick = tick + 45;
      } else {
        mem.strafeFlipTick = tick + 12;
      }
    }

    var tangentX = -radialY * mem.strafeDir;
    var tangentY = radialX * mem.strafeDir;
    var radialWeight = Math.hypot(moveX, moveY) > 0.05 ? 0.75 : 0.25;

    moveX += tangentX * 0.85;
    moveY += tangentY * 0.85;

    var ml = Math.hypot(moveX, moveY) || 1;
    desiredX = self.x + moveX / ml * 110;
    desiredY = self.y + moveY / ml * 110;
  } else {
    var holdR = clamp(zoneR * 0.42, 70, 300);

    if (zoneD > holdR + 28) {
      var toCenterA = Math.atan2(zoneY - self.y, zoneX - self.x);
      desiredX = self.x + Math.cos(toCenterA) * 100;
      desiredY = self.y + Math.sin(toCenterA) * 100;
    } else {
      var orbitA = Math.atan2(self.y - zoneY, self.x - zoneX);
      var orbitDir = mem.strafeDir;
      desiredX = self.x + (-Math.sin(orbitA) * orbitDir) * 90;
      desiredY = self.y + (Math.cos(orbitA) * orbitDir) * 90;
    }
  }

  var chassisAngle = typeof self.angle === "number" ? self.angle : 0;
  var move = 0;
  var turn = 0;
  var navAngle = null;

  if (desiredX != null && desiredY != null && Math.hypot(desiredX - self.x, desiredY - self.y) > 10) {
    navAngle = navigationAngle(desiredX, desiredY);
  }

  if (tick - mem.stuckCheckTick >= 30) {
    var moved = Math.hypot(self.x - mem.stuckCheckX, self.y - mem.stuckCheckY);

    if (
      moved < 7 &&
      mem.lastMove > 0.45 &&
      tick >= mem.reverseUntil &&
      navAngle != null
    ) {
      mem.reverseUntil = tick + 18;
      mem.escapeAngle = chassisAngle + (Math.random() < 0.5 ? -1 : 1) * (1.05 + Math.random() * 0.55);
    }

    mem.stuckCheckTick = tick;
    mem.stuckCheckX = self.x;
    mem.stuckCheckY = self.y;
  }

  if (tick < mem.reverseUntil) {
    move = -0.72;
    var escape = mem.escapeAngle != null ? mem.escapeAngle : chassisAngle + Math.PI;
    turn = clamp(normAngle(escape - chassisAngle) * 2.4, -1, 1);
  } else if (navAngle != null) {
    var err = normAngle(navAngle - chassisAngle);
    turn = clamp(err * 2.5, -1, 1);

    var absErr = Math.abs(err);
    if (absErr < 0.55) move = 0.92;
    else if (absErr < 1.15) move = 0.55;
    else move = 0.18;
  }

  mem.lastMove = move;

  var aimAngle = null;
  var fire = false;

  if (target) {
    var predicted = interceptPoint(target);
    aimAngle = Math.atan2(predicted.y - self.y, predicted.x - self.x);

    var turretAngle = typeof self.turretAngle === "number" ? self.turretAngle : chassisAngle;
    var aimErr = Math.abs(normAngle(aimAngle - turretAngle));
    var muzzleX = self.x + Math.cos(turretAngle) * (TANK_R + 2);
    var muzzleY = self.y + Math.sin(turretAngle) * (TANK_R + 2);
    var shotD = Math.hypot(predicted.x - self.x, predicted.y - self.y);

    var aimTolerance = Math.asin(clamp((TANK_R + BULLET_R) / Math.max(shotD, 30), 0, 0.22)) + 0.035;
    var weaponReady = (typeof self.cooldown !== "number" || self.cooldown <= 0.04);
    var ownGate = tick - mem.lastFire >= 47;
    var rangeOK = shotD < idealRange + 190;
    var lineOK = bulletClear(muzzleX, muzzleY, predicted.x, predicted.y);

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
    aimAngle = typeof self.turretAngle === "number" ? self.turretAngle : chassisAngle;
  }

  return {
    move: clamp(move, -1, 1),
    turn: clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: fire
  };
}
