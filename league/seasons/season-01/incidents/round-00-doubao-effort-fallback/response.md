## 复盘与思考

这是首轮从零写控制器，没有上一版实战数据，因此不预设命中率或强度结论。本版优先解决一件最确定影响输赢的事：**安全区从第 1 帧就开始收缩，圈外每秒掉 8 血，前期贪炮、追人或被砖墙卡住都可能直接变成持续掉血。**

这版的优先级是：

1. 圈外或接近圈边时优先回圈心，不追残血。
2. 用网格 BFS 找路，配合前方探墙和卡住倒车，降低在十字要塞、砖墙迷宫里贴墙卡死的概率。
3. 只在有直射视线、炮塔基本对齐时开火，并按目标速度打提前量；不把炮弹浪费在钢墙和砖墙上。
4. 近距离根据来袭炮弹方向横向规避，再考虑保持距离、环绕走位和拾取维修包、护盾、极速。
5. 不同地图使用不同交战距离：砖墙图偏近，空旷狙击场拉远，十字要塞和四象限居中。

首轮打完后重点核对：

- 有多少帧、多少血量损失在圈外；回圈路径是否绕远或卡住。
- 开火次数、实际命中/伤害、被砖墙吃掉的炮弹数。
- 维修包、护盾、极速的拾取次数，以及低血量时是否仍错误恋战。
- 在哪张图、哪个地形点被墙卡住或被近身击杀，再决定下版是改路径、交战距离还是撤退阈值。

## 战术笔记

```markdown
# 战术笔记 v1

## 核心优先级
- 安全区 > 来袭炮弹规避 > 低血量维修包 > 撤退 > 交战 > 其他道具 > 占点/游走。
- 圈半径按 665.7 - 6*t 估算，最低 55；车心距离大于 radius-22 时强制回中心。
- 不因为追残血离开安全区；圈外掉血无视护盾。

## 导航与脱困
- 钢墙、砖墙、边界均视为阻挡；砖墙耐久为 0 时视为可通行。
- 每 15 帧或目标格明显变化时重新 BFS，路径只取格子中心，并做短距离视线平滑。
- 前进前探测车体宽度；目标方向被墙挡住时，从左右候选角里选绕行方向。
- 持续低速且有前进指令时判定卡住，短倒车并转向新的逃生角。

## 火控
- 用目标当前速度和 360 px/s 弹速解拦截时间，瞄准预测点。
- 预测点被墙挡住时不开火；炮塔误差按距离动态收紧，避免远距离擦边空炮。
- 交战距离：
  - 十字要塞：约 300px
  - 砖墙迷宫：约 220px
  - 空旷狙击场：约 430px
  - 四象限据点：约 285px
- 中距离横向环绕，距离过远接近、过近拉开；低血量且没有维修包时优先撤退。

## 道具
- 血量低于 42 时维修包最高优先，低于 70 也会主动寻找。
- 没有护盾时优先护盾；附近有敌人时极速优先级提高。
- 即将落在圈外的道具不捡，避免为道具吃圈伤。

## 下轮验证指标
- 出圈帧数、圈外损失血量、最终存活时间和名次。
- 开火数、命中/伤害、被砖墙阻挡的开火数。
- 卡住倒车触发次数、道具拾取数、击杀数。
- 若某张图反复在同一类路口卡住，下版优先改该图的路径平滑或脱困逻辑。
```

## 赛后发言

先活进圈，炮线再慢慢收。

```javascript
function think(state, memory) {
  var rules = state.rules || {};
  var C = state.constants || {};
  var arena = state.arena || {};
  var scenario = state.scenario || {};
  var zone0 = state.zone || {};
  var s = state.self || {};

  var TILE = arena.tileSize || 40;
  var COLS = arena.cols || 28;
  var ROWS = arena.rows || 18;
  var TANK_R = C.tankRadius || 18;
  var BULLET_R = C.bulletRadius || 3;
  var PI2 = Math.PI * 2;
  var tick = state.tick || 0;
  var dt = state.dt || 1 / 60;

  if (typeof s.x !== "number" || typeof s.y !== "number") {
    return { move: 0, turn: 0, fire: false };
  }

  var mem = memory || {};
  var mapIndex = scenario.mapIndex;

  if (mem.mapIndex !== mapIndex) {
    mem.mapIndex = mapIndex;
    mem.path = null;
    mem.pathTick = -999;
    mem.navX = null;
    mem.navY = null;
    mem.targetId = null;
    mem.strafeDir = null;
    mem.strafeLock = 0;
    mem.orbitAngle = null;
    mem.reverse = 0;
    mem.escapeAngle = null;
    mem.stuck = 0;
    mem.lastX = null;
    mem.lastY = null;
    mem.lastMove = 0;
    mem.pickFails = 0;
    mem.pickBlockUntil = 0;
    mem.blockX = null;
    mem.blockY = null;
  }

  if (mem.rulesVersion !== state.rulesVersion) {
    mem.rulesVersion = state.rulesVersion;
    mem.path = null;
    mem.navX = null;
    mem.navY = null;
    mem.pathTick = -999;
  }

  if (mem.lastTick != null && tick < mem.lastTick - 5) {
    mem.path = null;
    mem.navX = null;
    mem.navY = null;
    mem.reverse = 0;
    mem.stuck = 0;
  }
  mem.lastTick = tick;

  if (mem.strafeDir == null) {
    mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function cellType(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 1;
    var row = arena.grid ? arena.grid[r] : null;
    if (!row) return 1;

    var v = row[c];
    if (typeof v === "string") {
      if (v === "steel") v = 1;
      else if (v === "brick") v = 2;
      else if (v === "mud") v = 3;
      else if (v === "boost") v = 4;
      else {
        var n = Number(v);
        v = isFinite(n) ? n : v === "#" ? 1 : 0;
      }
    }

    if (v === 2) {
      var drow = arena.durability ? arena.durability[r] : null;
      var hp = drow ? drow[c] : 3;
      if (hp === 0) return 0;
    }

    return typeof v === "number" ? v : 0;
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
    if (d < 2) return true;

    var n = Math.ceil(d / 4);
    for (var i = 1; i < n; i++) {
      var t = i / n;
      if (blockedPoint(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  function probeClear(x, y, angle, maxD) {
    var co = Math.cos(angle);
    var si = Math.sin(angle);
    var px = -si;
    var py = co;

    for (var d = 10; d <= maxD; d += 5) {
      var cx = x + co * d;
      var cy = y + si * d;

      if (blockedPoint(cx, cy)) return d;

      if (d > 16) {
        if (
          blockedPoint(cx + px * 11, cy + py * 11) ||
          blockedPoint(cx - px * 11, cy - py * 11)
        ) {
          return d;
        }
      }
    }
    return maxD;
  }

  function nearestOpen(c, r) {
    c = clamp(c | 0, 0, COLS - 1);
    r = clamp(r | 0, 0, ROWS - 1);

    if (!blockedCell(c, r)) return { c: c, r: r };

    for (var rad = 1; rad <= 4; rad++) {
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
    var sc = clamp(Math.floor(s.x / TILE), 0, COLS - 1);
    var sr = clamp(Math.floor(s.y / TILE), 0, ROWS - 1);
    var tc = clamp(Math.floor(tx / TILE), 0, COLS - 1);
    var tr = clamp(Math.floor(ty / TILE), 0, ROWS - 1);

    var start = nearestOpen(sc, sr) || { c: sc, r: sr };
    var goal = nearestOpen(tc, tr);
    if (!goal) return null;

    var N = COLS * ROWS;
    var startIdx = start.r * COLS + start.c;
    var goalIdx = goal.r * COLS + goal.c;

    var prev = new Array(N).fill(-2);
    var queue = new Array(N);
    var head = 0;
    var tail = 0;

    prev[startIdx] = -1;
    queue[tail++] = startIdx;

    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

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

    if (goalIdx !== startIdx && prev[goalIdx] === -2) return null;

    var path = [];
    var cur = goalIdx;
    var guard = 0;

    while (cur !== startIdx && guard++ < N) {
      var pc = cur % COLS;
      var pr = (cur / COLS) | 0;
      path.push({
        x: pc * TILE + TILE / 2,
        y: pr * TILE + TILE / 2
      });
      cur = prev[cur];
      if (cur == null || cur < -1) break;
    }

    path.reverse();
    return path;
  }

  function intercept(e) {
    var dx = e.x - s.x;
    var dy = e.y - s.y;
    var tvx = e.vx || 0;
    var tvy = e.vy || 0;
    var bulletSpeed = rules.bulletSpeed || 360;

    var a = tvx * tvx + tvy * tvy - bulletSpeed * bulletSpeed;
    var b = 2 * (dx * tvx + dy * tvy);
    var c = dx * dx + dy * dy;
    var t = Math.sqrt(c) / bulletSpeed;

    var disc = b * b - 4 * a * c;
    if (disc >= 0 && Math.abs(a) > 1e-6) {
      var sq = Math.sqrt(disc);
      var r1 = (-b - sq) / (2 * a);
      var r2 = (-b + sq) / (2 * a);
      var best = null;

      if (r1 > 0.02 && r1 < 2.4) best = r1;
      if (r2 > 0.02 && r2 < 2.4 && (best == null || r2 < best)) best = r2;
      if (best != null) t = best;
    }

    t = clamp(t, 0, 2.2);

    var px = e.x + tvx * t;
    var py = e.y + tvy * t;
    var turretNow = s.turretAngle != null ? s.turretAngle : s.angle || 0;
    var mx = s.x + Math.cos(turretNow) * (TANK_R + 1);
    var my =

## 现场编译急救（仅一次）
请根据下方实际预检错误修复失败稿。保留原有策略，只回复完整的 javascript 围栏控制器。
错误栈
回复中没有完整的 JavaScript 控制器

失败稿
## 复盘与思考

这是首轮从零写控制器，没有上一版实战数据，因此不预设命中率或强度结论。本版优先解决一件最确定影响输赢的事：**安全区从第 1 帧就开始收缩，圈外每秒掉 8 血，前期贪炮、追人或被砖墙卡住都可能直接变成持续掉血。**

这版的优先级是：

1. 圈外或接近圈边时优先回圈心，不追残血。
2. 用网格 BFS 找路，配合前方探墙和卡住倒车，降低在十字要塞、砖墙迷宫里贴墙卡死的概率。
3. 只在有直射视线、炮塔基本对齐时开火，并按目标速度打提前量；不把炮弹浪费在钢墙和砖墙上。
4. 近距离根据来袭炮弹方向横向规避，再考虑保持距离、环绕走位和拾取维修包、护盾、极速。
5. 不同地图使用不同交战距离：砖墙图偏近，空旷狙击场拉远，十字要塞和四象限居中。

首轮打完后重点核对：

- 有多少帧、多少血量损失在圈外；回圈路径是否绕远或卡住。
- 开火次数、实际命中/伤害、被砖墙吃掉的炮弹数。
- 维修包、护盾、极速的拾取次数，以及低血量时是否仍错误恋战。
- 在哪张图、哪个地形点被墙卡住或被近身击杀，再决定下版是改路径、交战距离还是撤退阈值。

## 战术笔记

```markdown
# 战术笔记 v1

## 核心优先级
- 安全区 > 来袭炮弹规避 > 低血量维修包 > 撤退 > 交战 > 其他道具 > 占点/游走。
- 圈半径按 665.7 - 6*t 估算，最低 55；车心距离大于 radius-22 时强制回中心。
- 不因为追残血离开安全区；圈外掉血无视护盾。

## 导航与脱困
- 钢墙、砖墙、边界均视为阻挡；砖墙耐久为 0 时视为可通行。
- 每 15 帧或目标格明显变化时重新 BFS，路径只取格子中心，并做短距离视线平滑。
- 前进前探测车体宽度；目标方向被墙挡住时，从左右候选角里选绕行方向。
- 持续低速且有前进指令时判定卡住，短倒车并转向新的逃生角。

## 火控
- 用目标当前速度和 360 px/s 弹速解拦截时间，瞄准预测点。
- 预测点被墙挡住时不开火；炮塔误差按距离动态收紧，避免远距离擦边空炮。
- 交战距离：
  - 十字要塞：约 300px
  - 砖墙迷宫：约 220px
  - 空旷狙击场：约 430px
  - 四象限据点：约 285px
- 中距离横向环绕，距离过远接近、过近拉开；低血量且没有维修包时优先撤退。

## 道具
- 血量低于 42 时维修包最高优先，低于 70 也会主动寻找。
- 没有护盾时优先护盾；附近有敌人时极速优先级提高。
- 即将落在圈外的道具不捡，避免为道具吃圈伤。

## 下轮验证指标
- 出圈帧数、圈外损失血量、最终存活时间和名次。
- 开火数、命中/伤害、被砖墙阻挡的开火数。
- 卡住倒车触发次数、道具拾取数、击杀数。
- 若某张图反复在同一类路口卡住，下版优先改该图的路径平滑或脱困逻辑。
```

## 赛后发言

先活进圈，炮线再慢慢收。

```javascript
function think(state, memory) {
  var rules = state.rules || {};
  var C = state.constants || {};
  var arena = state.arena || {};
  var scenario = state.scenario || {};
  var zone0 = state.zone || {};
  var s = state.self || {};

  var TILE = arena.tileSize || 40;
  var COLS = arena.cols || 28;
  var ROWS = arena.rows || 18;
  var TANK_R = C.tankRadius || 18;
  var BULLET_R = C.bulletRadius || 3;
  var PI2 = Math.PI * 2;
  var tick = state.tick || 0;
  var dt = state.dt || 1 / 60;

  if (typeof s.x !== "number" || typeof s.y !== "number") {
    return { move: 0, turn: 0, fire: false };
  }

  var mem = memory || {};
  var mapIndex = scenario.mapIndex;

  if (mem.mapIndex !== mapIndex) {
    mem.mapIndex = mapIndex;
    mem.path = null;
    mem.pathTick = -999;
    mem.navX = null;
    mem.navY = null;
    mem.targetId = null;
    mem.strafeDir = null;
    mem.strafeLock = 0;
    mem.orbitAngle = null;
    mem.reverse = 0;
    mem.escapeAngle = null;
    mem.stuck = 0;
    mem.lastX = null;
    mem.lastY = null;
    mem.lastMove = 0;
    mem.pickFails = 0;
    mem.pickBlockUntil = 0;
    mem.blockX = null;
    mem.blockY = null;
  }

  if (mem.rulesVersion !== state.rulesVersion) {
    mem.rulesVersion = state.rulesVersion;
    mem.path = null;
    mem.navX = null;
    mem.navY = null;
    mem.pathTick = -999;
  }

  if (mem.lastTick != null && tick < mem.lastTick - 5) {
    mem.path = null;
    mem.navX = null;
    mem.navY = null;
    mem.reverse = 0;
    mem.stuck = 0;
  }
  mem.lastTick = tick;

  if (mem.strafeDir == null) {
    mem.strafeDir = Math.random() < 0.5 ? 1 : -1;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function normAngle(a) {
    while (a > Math.PI) a -= PI2;
    while (a < -Math.PI) a += PI2;
    return a;
  }

  function cellType(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 1;
    var row = arena.grid ? arena.grid[r] : null;
    if (!row) return 1;

    var v = row[c];
    if (typeof v === "string") {
      if (v === "steel") v = 1;
      else if (v === "brick") v = 2;
      else if (v === "mud") v = 3;
      else if (v === "boost") v = 4;
      else {
        var n = Number(v);
        v = isFinite(n) ? n : v === "#" ? 1 : 0;
      }
    }

    if (v === 2) {
      var drow = arena.durability ? arena.durability[r] : null;
      var hp = drow ? drow[c] : 3;
      if (hp === 0) return 0;
    }

    return typeof v === "number" ? v : 0;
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
    if (d < 2) return true;

    var n = Math.ceil(d / 4);
    for (var i = 1; i < n; i++) {
      var t = i / n;
      if (blockedPoint(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  function probeClear(x, y, angle, maxD) {
    var co = Math.cos(angle);
    var si = Math.sin(angle);
    var px = -si;
    var py = co;

    for (var d = 10; d <= maxD; d += 5) {
      var cx = x + co * d;
      var cy = y + si * d;

      if (blockedPoint(cx, cy)) return d;

      if (d > 16) {
        if (
          blockedPoint(cx + px * 11, cy + py * 11) ||
          blockedPoint(cx - px * 11, cy - py * 11)
        ) {
          return d;
        }
      }
    }
    return maxD;
  }

  function nearestOpen(c, r) {
    c = clamp(c | 0, 0, COLS - 1);
    r = clamp(r | 0, 0, ROWS - 1);

    if (!blockedCell(c, r)) return { c: c, r: r };

    for (var rad = 1; rad <= 4; rad++) {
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
    var sc = clamp(Math.floor(s.x / TILE), 0, COLS - 1);
    var sr = clamp(Math.floor(s.y / TILE), 0, ROWS - 1);
    var tc = clamp(Math.floor(tx / TILE), 0, COLS - 1);
    var tr = clamp(Math.floor(ty / TILE), 0, ROWS - 1);

    var start = nearestOpen(sc, sr) || { c: sc, r: sr };
    var goal = nearestOpen(tc, tr);
    if (!goal) return null;

    var N = COLS * ROWS;
    var startIdx = start.r * COLS + start.c;
    var goalIdx = goal.r * COLS + goal.c;

    var prev = new Array(N).fill(-2);
    var queue = new Array(N);
    var head = 0;
    var tail = 0;

    prev[startIdx] = -1;
    queue[tail++] = startIdx;

    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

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

    if (goalIdx !== startIdx && prev[goalIdx] === -2) return null;

    var path = [];
    var cur = goalIdx;
    var guard = 0;

    while (cur !== startIdx && guard++ < N) {
      var pc = cur % COLS;
      var pr = (cur / COLS) | 0;
      path.push({
        x: pc * TILE + TILE / 2,
        y: pr * TILE + TILE / 2
      });
      cur = prev[cur];
      if (cur == null || cur < -1) break;
    }

    path.reverse();
    return path;
  }

  function intercept(e) {
    var dx = e.x - s.x;
    var dy = e.y - s.y;
    var tvx = e.vx || 0;
    var tvy = e.vy || 0;
    var bulletSpeed = rules.bulletSpeed || 360;

    var a = tvx * tvx + tvy * tvy - bulletSpeed * bulletSpeed;
    var b = 2 * (dx * tvx + dy * tvy);
    var c = dx * dx + dy * dy;
    var t = Math.sqrt(c) / bulletSpeed;

    var disc = b * b - 4 * a * c;
    if (disc >= 0 && Math.abs(a) > 1e-6) {
      var sq = Math.sqrt(disc);
      var r1 = (-b - sq) / (2 * a);
      var r2 = (-b + sq) / (2 * a);
      var best = null;

      if (r1 > 0.02 && r1 < 2.4) best = r1;
      if (r2 > 0.02 && r2 < 2.4 && (best == null || r2 < best)) best = r2;
      if (best != null) t = best;
    }

    t = clamp(t, 0, 2.2);

    var px = e.x + tvx * t;
    var py = e.y + tvy * t;
    var turretNow = s.turretAngle != null ? s.turretAngle : s.angle || 0;
    var mx = s.x + Math.cos(turretNow) * (TANK_R + 1);
    var my =

## 急救回复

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
```