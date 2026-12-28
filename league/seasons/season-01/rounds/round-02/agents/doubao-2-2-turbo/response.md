## 复盘与思考

上轮最致命的不是命中率本身，而是**残血后的生存链断了**：总承伤 400、平均只活 13.04 秒、道具拾取为 0；对 gpt-6-2-sol 累计死 3 次。第 1、2、4 局的致死快照里，我都在 2 血状态停留了约 0.4～2.3 秒，最后阶段几乎没有开火，移动指令还在前进、倒车、转向之间频繁切换，速度多次掉到 23～71 px/s。

这版主要改四处：

1. **修正炮口射线基准**：原代码用底盘角计算炮口位置，却用炮塔角判断瞄准误差，可能在炮塔与车身不一致时误判墙体阻挡。
2. **加入反弹弹道求解**：新模式最多反弹 3 次，反弹后伤害为 18.9 / 23.8 / 28.7。直线被墙挡住时，会搜索钢墙和边界反弹路线；砖墙仍按挡弹处理。
3. **重做近弹规避**：不再只按固定 46 px 墙距选择横移方向，而是结合子弹接近时间、当前速度横向分量、墙体剩余空间和圈边选择方向，并保留短期方向惯性，减少左右横跳。
4. **强化残血脱离**：低血且没有维修包时优先拉开距离、回安全区中心，不再为了维持交战节奏沿固定方向送炮；同时减少大角度转向时的速度损失。

下轮重点看：平均存活时间是否超过 13.04 秒、总承伤是否低于 400、道具拾取是否破零、反弹伤害是否高于上轮的 14，以及被 gpt-6-2-sol 击毁次数是否下降。反弹求解目前只是几何搜索，实战命中率仍需用赛后数据验证。

## 战术笔记

### 第 1 轮
- 第 11 名，1.68 分，0 胜 0 杀。
- 20 发 13 中，命中率 65%，伤害 168，承伤 480，平均存活 8.6 秒，圈伤 0。
- 主要问题是前期走位过直，残血后仍沿固定方向推进。

### 第 2 轮
- 第 10 名，5.42 分，1 杀，35 发 11 中，命中率 31.43%，伤害 142，承伤 400，平均存活 13.04 秒。
- 圈伤仍为 0，说明不是被缩圈淘汰，而是前期和中场躲弹、脱离能力不足。
- 道具拾取为 0，维修包、护盾、极速都没有转化成生存资源。
- gpt-6-2-sol 击毁我 3 次；对 hy-4 完成 1 次击杀。
- 多次致死前已经长时间处于 2 血，说明残血后的撤退路线、掩体利用和道具路线都不够坚决。

### 第 3 轮假设
- 反弹模式下，钢墙和边界不是单纯掩体，也是高伤害弹道入口；但砖墙会被打碎并吸收炮弹，不能按反弹墙处理。
- 前期中心维修包竞争激烈，满血时不应硬冲；优先判断两侧护盾、极速和近侧道具。
- 近距离子弹的规避时间很短，优先保持持续移动和横向速度，比临时原地转向更重要。
- 低血时活下去比换伤害更重要；只有射线、提前量和炮塔同步都满足时才开火，避免空射暴露位置。

### 验证指标
- 平均存活时间、总承伤、死亡名次分布。
- 命中率、开火数、有效伤害、击杀数。
- 道具拾取数，尤其是残血时的维修包和护盾。
- 反弹命中次数与反弹伤害。
- 对 gpt-6-2-sol 的死亡次数和交手伤害差。

## 赛后发言

Sol，这轮借墙反弹，先活下来再算账。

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
  var WIDTH = arena.width || COLS * TILE;
  var HEIGHT = arena.height || ROWS * TILE;
  var TANK_R = C.tankRadius || 18;
  var BULLET_R = C.bulletRadius || 3;
  var BULLET_SPEED = rules.bulletSpeed || C.bulletSpeed || 360;
  var MAX_BOUNCES = typeof rules.bounces === "number" ? rules.bounces : 3;
  var PI2 = Math.PI * 2;
  var tick = state.tick || 0;
  var dt = state.dt || C.dt || 0.0167;

  if (typeof self.x !== "number" || typeof self.y !== "number") {
    return { move: 0, turn: 0, fire: false };
  }

  try {
    var mem = memory || {};
    var mapIndex = typeof scenario.mapIndex === "number" ? scenario.mapIndex : 0;
    var modeKey = String(state.rulesVersion) + "|" + String(state.mode || "ffa");

    if (mem.mapIndex !== mapIndex || mem.modeKey !== modeKey) {
      mem.mapIndex = mapIndex;
      mem.modeKey = modeKey;
      mem.grid = null;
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
      mem.dodgeSign = 0;
      mem.dodgeUntil = 0;
      mem.targetId = null;
      mem.lastFire = -999;
      mem.bankSol = null;
      mem.bankTick = -999;
      mem.bankTarget = null;
    }

    function clamp(v, a, b) {
      return v < a ? a : (v > b ? b : v);
    }

    function normAngle(a) {
      while (a > Math.PI) a -= PI2;
      while (a < -Math.PI) a += PI2;
      return a;
    }

    function buildGrid() {
      var source = arena.grid || [];
      var durability = arena.durability || null;
      var out = [];

      for (var r = 0; r < ROWS; r++) {
        var sourceRow = source[r] || [];
        var outRow = [];
        var durRow = durability ? durability[r] : null;

        for (var c = 0; c < COLS; c++) {
          var v = sourceRow[c];

          if (typeof v === "string") {
            if (v === "steel" || v === "#" || v === "S") v = 1;
            else if (v === "brick" || v === "B") v = 2;
            else if (v === "mud" || v === "M") v = 3;
            else if (v === "boost" || v === "P") v = 4;
            else {
              var parsed = Number(v);
              v = isFinite(parsed) ? parsed : 1;
            }
          }

          v = Number(v);
          if (!isFinite(v)) v = 1;

          if (v === 2 && durRow) {
            var hp = typeof durRow[c] === "number" ? durRow[c] : 3;
            if (hp <= 0) v = 0;
          }

          outRow.push(v);
        }

        out.push(outRow);
      }

      mem.grid = out;
    }

    buildGrid();

    function cellType(c, r) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 1;
      var row = mem.grid ? mem.grid[r] : null;
      if (!row) return 1;
      var v = row[c];
      return typeof v === "number" ? v : 1;
    }

    function blockedCell(c, r) {
      var t = cellType(c, r);
      return t === 1 || t === 2;
    }

    function blockedPoint(x, y) {
      return blockedCell(Math.floor(x / TILE), Math.floor(y / TILE));
    }

    function segmentClear(x1, y1, x2, y2) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var d = Math.hypot(dx, dy);
      if (d < 4) return true;

      var steps = Math.ceil(d / 4);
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

    function driveClear(x1, y1, x2, y2) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var d = Math.hypot(dx, dy);
      if (d < 3) return true;

      var ux = dx / d;
      var uy = dy / d;
      var px = -uy;
      var py = ux;
      var width = 12;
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
      var width = 12;

      for (var d = 8; d <= maxD; d += 4) {
        var cx = x + co * d;
        var cy = y + si * d;

        if (
          cx < TANK_R || cy < TANK_R ||
          cx > WIDTH - TANK_R || cy > HEIGHT - TANK_R ||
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

      for (var rad = 1; rad <= 7; rad++) {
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
        Math.hypot(tx - mem.pathGoalX, ty - mem.pathGoalY) > 90;

      if (!mem.path || goalChanged || tick - mem.pathTick > 30) {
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

        if (!chosen && tick - mem.pathTick > 8) {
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
        if (probeDistance(self.x, self.y, candidate, 42) > TANK_R + 12) {
          return candidate;
        }
      }

      return directAngle + Math.PI;
    }

    function predictAt(target, t) {
      return {
        x: target.x + (target.vx || 0) * t,
        y: target.y + (target.vy || 0) * t,
        t: t
      };
    }

    function interceptPoint(target) {
      var dx = target.x - self.x;
      var dy = target.y - self.y;
      var t = Math.hypot(dx, dy) / BULLET_SPEED;

      for (var i = 0; i < 2; i++) {
        var px = target.x + (target.vx || 0) * t;
        var py = target.y + (target.vy || 0) * t;
        t = Math.hypot(px - self.x, py - self.y) / BULLET_SPEED;
      }

      t = clamp(t, 0, 1.5);
      return predictAt(target, t);
    }

    function simulateBankShot(angle, tx, ty) {
      var sx = self.x + Math.cos(angle) * (TANK_R + 3);
      var sy = self.y + Math.sin(angle) * (TANK_R + 3);
      var x = sx;
      var y = sy;
      var ux = Math.cos(angle);
      var uy = Math.sin(angle);
      var bounces = 0;
      var traveled = 0;
      var step = 4;
      var maxLen = 800;
      var hitR = TANK_R + BULLET_R + 3;

      while (traveled < maxLen) {
        var nx = x + ux * step;
        var ny = y + uy * step;

        if (nx < BULLET_R) {
          nx = BULLET_R;
          ux = Math.abs(ux);
          bounces++;
        } else if (nx > WIDTH - BULLET_R) {
          nx = WIDTH - BULLET_R;
          ux = -Math.abs(ux);
          bounces++;
        } else if (blockedPoint(nx, y)) {
          if (cellType(Math.floor(nx / TILE), Math.floor(y / TILE)) === 2) {
            return null;
          }
          ux = -ux;
          nx = x;
          bounces++;
        }

        if (bounces > MAX_BOUNCES) return null;

        if (ny < BULLET_R) {
          ny = BULLET_R;
          uy = Math.abs(uy);
          bounces++;
        } else if (ny > HEIGHT - BULLET_R) {
          ny = HEIGHT - BULLET_R;
          uy = -Math.abs(uy);
          bounces++;
        } else if (blockedPoint(x, ny)) {
          if (cellType(Math.floor(x / TILE), Math.floor(ny / TILE)) === 2) {
            return null;
          }
          uy = -uy;
          ny = y;
          bounces++;
        }

        if (bounces > MAX_BOUNCES) return null;

        x = nx;
        y = ny;
        traveled += step;

        if (Math.hypot(tx - x, ty - y) <= hitR) {
          return {
            len: traveled,
            bounces: bounces,
            time: traveled / BULLET_SPEED
          };
        }
      }

      return null;
    }

    function findBankSolution(target, initialPred) {
      var currentTurret = typeof self.turretAngle === "number"
        ? self.turretAngle
        : (self.angle || 0);

      function search(tx, ty) {
        var best = null;
        var N = 192;
        var coarseStep = PI2 / N;

        function consider(a) {
          var hit = simulateBankShot(a, tx, ty);
          if (!hit) return;

          var turnCost = Math.abs(normAngle(a - currentTurret)) * 24;
          var cost = hit.len + hit.bounces * 110 + turnCost;

          if (!best || cost < best.cost) {
            best = {
              angle: normAngle(a),
              len: hit.len,
              bounces: hit.bounces,
              time: hit.time,
              cost: cost
            };
          }
        }

        for (var i = 0; i < N; i++) {
          consider(i * coarseStep);
        }

        if (best) {
          var localStep = coarseStep * 0.55;
          for (var pass = 0; pass < 3; pass++) {
            for (var k = -6; k <= 6; k++) {
              consider(best.angle + k * localStep);
            }
            localStep *= 0.45;
          }
        }

        return best;
      }

      var t = initialPred.t;
      var solution = null;

      for (var iter = 0; iter < 2; iter++) {
        var predicted = predictAt(target, t);
        var found = search(predicted.x, predicted.y);
        if (!found) break;
        solution = found;
        t = found.time;
      }

      return solution;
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
      if (!zoneActive) return 9999;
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
    var turretAngle = typeof self.turretAngle === "number"
      ? self.turretAngle
      : chassisAngle;
    var selfSpeed = Math.hypot(self.vx || 0, self.vy || 0);
    var velocityAngle = selfSpeed > 22
      ? Math.atan2(self.vy || 0, self.vx || 0)
      : chassisAngle;

    var enemies = Array.isArray(state.enemies) ? state.enemies : [];
    var bullets = Array.isArray(state.bullets) ? state.bullets : [];

    var nearestEnemy = null;
    var nearestEnemyD = Infinity;

    for (var ni = 0; ni < enemies.length; ni++) {
      var ne = enemies[ni];
      if (!ne || typeof ne.x !== "number" || (ne.hp != null && ne.hp <= 0)) continue;
      var nd = Math.hypot(ne.x - self.x, ne.y - self.y);
      if (nd < nearestEnemyD) {
        nearestEnemyD = nd;
        nearestEnemy = ne;
      }
    }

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

      if (tca < 0 || tca > 0.52) continue;

      var cpx = rx - rvx * tca;
      var cpy = ry - rvy * tca;
      var miss = Math.hypot(cpx, cpy);
      var hitRadius = TANK_R + BULLET_R + 9;

      if (miss < hitRadius) {
        var urgency = tca + miss * 0.002;
        if (!threat || urgency < threat.urgency) {
          threat = { bullet: b, t: tca, miss: miss, urgency: urgency };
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
      var lateralVelocity = (self.vx || 0) * nx + (self.vy || 0) * ny;

      var chosenSign = 0;
      var chosenScore = -Infinity;

      for (var signIndex = 0; signIndex < 2; signIndex++) {
        var sign = signIndex === 0 ? 1 : -1;
        var dodgeA = Math.atan2(ny * sign, nx * sign);
        var wallRaw = probeDistance(self.x, self.y, dodgeA, 72);
        var wallClear = wallRaw - TANK_R;
        var score = wallClear * 2.1 + sign * lateralVelocity * 0.11;

        var endX = self.x + Math.cos(dodgeA) * 48;
        var endY = self.y + Math.sin(dodgeA) * 48;

        for (var ei = 0; ei < enemies.length; ei++) {
          var other = enemies[ei];
          if (!other || other.id === self.id) continue;
          if (Math.hypot(endX - other.x, endY - other.y) < 58) {
            score -= 210;
          }
        }

        if (zoneActive) {
          var endZoneD = Math.hypot(endX - zoneX, endY - zoneY);
          if (endZoneD > zoneR - TANK_R - 2) score -= 520;
        }

        var requiredClear = 5 + threat.t * TANK_SPEED * 0.38;
        if (wallClear < requiredClear) score -= 760;
        if (wallClear < 1) score -= 900;

        if (score > chosenScore) {
          chosenScore = score;
          chosenSign = sign;
        }
      }

      if (mem.dodgeSign && tick < mem.dodgeUntil && mem.dodgeSign !== chosenSign) {
        var oldA = Math.atan2(ny * mem.dodgeSign, nx * mem.dodgeSign);
        var oldClear = probeDistance(self.x, self.y, oldA, 72) - TANK_R;
        if (oldClear > 7) chosenSign = mem.dodgeSign;
      }

      mem.dodgeSign = chosenSign;
      mem.dodgeUntil = tick + 10;
      emergencyAngle = Math.atan2(ny * chosenSign, nx * chosenSign);
    } else if (tick >= mem.dodgeUntil) {
      mem.dodgeSign = 0;
    }

    var mapRanges = {
      0: 225,
      1: 175,
      2: 320,
      3: 235,
      4: 205
    };
    var idealRange = mapRanges[mapIndex] || 230;

    function enemyDistance(e) {
      if (!e) return Infinity;
      return Math.hypot(e.x - self.x, e.y - self.y);
    }

    var target = null;
    var targetPred = null;
    var targetScore = -Infinity;

    for (var ti = 0; ti < enemies.length; ti++) {
      var e = enemies[ti];
      if (!e || typeof e.x !== "number" || (e.hp != null && e.hp <= 0)) continue;

      var ed = Math.hypot(e.x - self.x, e.y - self.y);
      if (ed > 740) continue;

      var pred = interceptPoint(e);
      var muzzleX = self.x + Math.cos(turretAngle) * (TANK_R + 2);
      var muzzleY = self.y + Math.sin(turretAngle) * (TANK_R + 2);
      var line = segmentClear(muzzleX, muzzleY, pred.x, pred.y);

      var score = -ed * 0.55;

      if (typeof e.hp === "number") {
        if (e.hp <= 28) score += 980;
        else if (e.hp <= 55) score += 450;
        else score += (100 - e.hp) * 1.15;
      }

      score += line ? 190 : -360;
      if (ed < idealRange + 90) score += 120;
      if (mem.targetId != null && e.id === mem.targetId) score += 250;

      if (threat && threat.bullet && threat.bullet.owner === e.id) {
        score += 330;
      }

      if (score > targetScore) {
        targetScore = score;
        target = e;
        targetPred = pred;
      }
    }

    mem.targetId = target ? target.id : null;

    var pickups = Array.isArray(state.pickups) ? state.pickups : [];
    var pickupGoal = null;
    var pickupScore = -Infinity;

    for (var pi = 0; pi < pickups.length; pi++) {
      var p = pickups[pi];
      if (!p || typeof p.x !== "number") continue;

      var pd = Math.hypot(p.x - self.x, p.y - self.y);
      if (pd > 590) continue;

      var pZoneD = Math.hypot(p.x - zoneX, p.y - zoneY);
      if (zoneActive && pZoneD > zoneR - 18) continue;

      var score = -pd * 1.35;
      var targetD = enemyDistance(target);

      if (p.type === "heal") {
        if (hp < 45) score += 7200;
        else if (hp < 75) score += 2300;
        else score -= 850;
      } else if (p.type === "shield") {
        score += hasShield ? -950 : 2050;
        if (targetD < 280) score += 360;
      } else if (p.type === "rapid") {
        score += rapidActive ? -760 : 1250;
        if (targetD < 370) score += 560;
      } else {
        score += 120;
      }

      if (score > pickupScore) {
        pickupScore = score;
        pickupGoal = p;
      }
    }

    var travelToCenter = zoneD / Math.max(70, selfSpeed || 90);
    var futureZoneR = zoneActive
      ? Math.max(zoneMinR, zoneR - zoneShrinkRate * travelToCenter)
      : zoneR;

    var zoneHard =
      zoneActive &&
      (zoneD > zoneR - TANK_R - 2 || zoneD > futureZoneR - 30);

    var edgeMargin = clamp(zoneR * 0.22, 42, 105);
    var zoneNearEdge =
      zoneActive &&
      !zoneHard &&
      zoneD > zoneR - edgeMargin;

    var urgentHeal =
      hp < 45 &&
      pickupGoal &&
      pickupGoal.type === "heal" &&
      pickupScore > 1200;

    var desiredX = null;
    var desiredY = null;

    function setDesired(x, y) {
      desiredX = x;
      desiredY = y;
    }

    if (!emergencyAngle) {
      if (zoneHard) {
        setDesired(zoneX, zoneY);
      } else if (urgentHeal) {
        setDesired(pickupGoal.x, pickupGoal.y);
      } else if (zoneNearEdge) {
        setDesired(zoneX, zoneY);
      } else if (pickupGoal && pickupScore > 330) {
        setDesired(pickupGoal.x, pickupGoal.y);
      } else if (hp < 42 && nearestEnemy && nearestEnemyD < 430) {
        var awayA = Math.atan2(self.y - nearestEnemy.y, self.x - nearestEnemy.x);
        setDesired(
          self.x + Math.cos(awayA) * 150,
          self.y + Math.sin(awayA) * 150
        );
      } else if (target) {
        var angleToTarget = Math.atan2(target.y - self.y, target.x - self.x);
        var radialX = Math.cos(angleToTarget);
        var radialY = Math.sin(angleToTarget);
        var moveX = 0;
        var moveY = 0;
        var lowVulnerable = hp < 40 && !hasShield;

        if (lowVulnerable && enemyDistance(target) < idealRange + 170) {
          moveX -= radialX * 1.35;
          moveY -= radialY * 1.35;
        } else if (enemyDistance(target) > idealRange + 65) {
          moveX += radialX;
          moveY += radialY;
        } else if (enemyDistance(target) < idealRange - 65) {
          moveX -= radialX * 0.9;
          moveY -= radialY * 0.9;
        }

        if (tick > mem.strafeFlipTick) {
          var tangentProbe = angleToTarget + Math.PI / 2 * mem.strafeDir;
          if (probeDistance(self.x, self.y, tangentProbe, 38) < TANK_R + 14) {
            mem.strafeDir *= -1;
            mem.strafeFlipTick = tick + 8;
          } else {
            mem.strafeFlipTick = tick + 20 + ((Math.random() * 22) | 0);
          }
        }

        var tangentX = -radialY * mem.strafeDir;
        var tangentY = radialX * mem.strafeDir;
        var radialWeight = Math.hypot(moveX, moveY) > 0.05 ? 0.78 : 0.16;

        var sepX = 0;
        var sepY = 0;
        for (var si = 0; si < enemies.length; si++) {
          var sepE = enemies[si];
          if (!sepE || sepE.id === self.id) continue;
          var sdx = self.x - sepE.x;
          var sdy = self.y - sepE.y;
          var sd = Math.hypot(sdx, sdy);
          if (sd > 1 && sd < 66) {
            var force = (66 - sd) / 66;
            sepX += sdx / sd * force;
            sepY += sdy / sd * force;
          }
        }

        var finalX =
          moveX * radialWeight +
          tangentX * 0.86 +
          sepX * 0.42;
        var finalY =
          moveY * radialWeight +
          tangentY * 0.86 +
          sepY * 0.42;
        var finalL = Math.hypot(finalX, finalY) || 1;

        setDesired(
          self.x + finalX / finalL * 112,
          self.y + finalY / finalL * 112
        );
      } else if (zoneActive) {
        var holdR = clamp(zoneR * 0.45, 50, 250);

        if (zoneD > holdR + 25) {
          setDesired(zoneX, zoneY);
        } else {
          var orbitA = Math.atan2(self.y - zoneY, self.x - zoneX);
          setDesired(
            self.x + (-Math.sin(orbitA) * mem.strafeDir) * 90,
            self.y + (Math.cos(orbitA) * mem.strafeDir) * 90
          );
        }
      } else {
        setDesired(560, 360);
      }
    }

    if (zoneActive && desiredX != null) {
      var cdx = desiredX - zoneX;
      var cdy = desiredY - zoneY;
      var cd = Math.hypot(cdx, cdy);
      var maxCenterR = Math.max(18, zoneR - TANK_R - 5);

      if (cd > maxCenterR) {
        desiredX = zoneX + cdx / cd * maxCenterR;
        desiredY = zoneY + cdy / cd * maxCenterR;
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

    if (tick - mem.stuckCheckTick >= 32) {
      var moved = Math.hypot(
        self.x - mem.stuckCheckX,
        self.y - mem.stuckCheckY
      );

      if (
        moved < 7 &&
        Math.abs(mem.lastMove) > 0.45 &&
        tick >= mem.reverseUntil &&
        !emergencyAngle
      ) {
        mem.reverseUntil = tick + 15;
        mem.escapeAngle =
          chassisAngle +
          (Math.random() < 0.5 ? -1 : 1) * (1.05 + Math.random() * 0.55);
        mem.path = null;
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
      var useReverse =
        Math.abs(reverseErr) < Math.abs(forwardErr) - 0.34 &&
        probeDistance(self.x, self.y, moveAngle + Math.PI, 34) > TANK_R + 8;

      var targetHeading = useReverse ? reverseHeading : moveAngle;
      var err = normAngle(targetHeading - chassisAngle);
      var turnGain = emergencyAngle != null ? 3.25 : 2.65;

      turn = clamp(err * turnGain, -1, 1);

      var absErr = Math.abs(err);
      if (absErr < 0.38) {
        move = useReverse ? -1 : 0.98;
      } else if (absErr < 0.85) {
        move = useReverse ? -0.78 : 0.82;
      } else if (absErr < 1.35) {
        move = useReverse ? -0.52 : 0.52;
      } else {
        move = useReverse ? -0.28 : 0.28;
      }
    }

    mem.lastMove = move;

    var aimAngle = turretAngle;
    var fire = false;
    var geometryOK = false;
    var shotLen = 0;
    var shotBounces = 0;

    var cooldownSec = rules.cooldown || C.cooldown || 0.82;
    if (rapidActive) cooldownSec *= C.rapidCooldownScale || 0.5;

    var fireGate = Math.max(11, Math.round(cooldownSec * 60) - 4);
    var weaponReady =
      typeof self.cooldown !== "number" || self.cooldown <= 0.06;
    var ownGate = tick - mem.lastFire >= fireGate;
    var nearWeaponWindow =
      weaponReady ||
      (typeof self.cooldown === "number" && self.cooldown < 0.32) ||
      tick - mem.lastFire > fireGate - 18;

    if (target && targetPred) {
      var directAim = Math.atan2(
        targetPred.y - self.y,
        targetPred.x - self.x
      );

      var muzzleX = self.x + Math.cos(turretAngle) * (TANK_R + 2);
      var muzzleY = self.y + Math.sin(turretAngle) * (TANK_R + 2);
      var directClear = segmentClear(
        muzzleX,
        muzzleY,
        targetPred.x,
        targetPred.y
      );

      if (directClear) {
        aimAngle = directAim;
        geometryOK = true;
        shotLen = Math.hypot(targetPred.x - self.x, targetPred.y - self.y);
        shotBounces = 0;
        mem.bankSol = null;
        mem.bankTarget = target.id;
      } else {
        if (
          nearWeaponWindow &&
          mem.bankTarget === target.id &&
          mem.bankSol &&
          tick - mem.bankTick < 10
        ) {
          // 复用近期反弹解，避免每帧重复搜索。
        } else if (
          nearWeaponWindow &&
          tick - mem.bankTick >= 7
        ) {
          mem.bankSol = findBankSolution(target, targetPred);
          mem.bankTick = tick;
          mem.bankTarget = target.id;
        }

        var bank = mem.bankTarget === target.id ? mem.bankSol : null;

        if (bank) {
          var bankPred = predictAt(target, bank.time);
          var validated = simulateBankShot(bank.angle, bankPred.x, bankPred.y);

          if (validated) {
            aimAngle = bank.angle;
            geometryOK = true;
            shotLen = validated.len;
            shotBounces = validated.bounces;
          } else {
            aimAngle = directAim;
            geometryOK = false;
          }
        } else {
          aimAngle = directAim;
        }
      }

      if (geometryOK && weaponReady && ownGate) {
        var aimErr = Math.abs(normAngle(aimAngle - turretAngle));
        var tolerance =
          Math.asin(clamp((TANK_R + BULLET_R) / Math.max(shotLen, 30), 0, 0.23)) +
          0.028;
        var maxShotLen = shotBounces > 0 ? 790 : 560;

        if (aimErr < tolerance && shotLen < maxShotLen) {
          fire = true;
          mem.lastFire = tick;
        }
      }
    } else if (navAngle != null) {
      aimAngle = navAngle;
    } else {
      aimAngle = chassisAngle;
    }

    return {
      move: clamp(move, -1, 1),
      turn: clamp(turn, -1, 1),
      aimAngle: aimAngle,
      fire: fire
    };
  } catch (error) {
    return {
      move: 0,
      turn: 0,
      aimAngle: typeof self.angle === "number" ? self.angle : 0,
      fire: false
    };
  }
}
```