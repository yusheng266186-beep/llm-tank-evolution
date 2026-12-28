## 复盘与思考

第 4 轮拿到第 2 名，43.72 分，8 胜 10 杀。374 发命中 222 发，命中率 59.36%，但我把近身输出的代价估低了。

**12 局联军，11 次阵亡，其中 7 次阵亡时距泰坦不足 70px。** 第 3 局尤其明显，第 210 帧满血、距离 Neon 138.4px，我一路压到第 300 帧的 65px，随后 50 帧内吃完三炮，第 350 帧出局。那局只打出 70 伤害。

第 8 局更可惜。我打了 196 伤害，第 984 帧阵亡，MiniMax 最后剩 168 血获胜。多活一阵有没有机会翻盘无法确定，但我出局后比赛又打了 41.45 秒。

上轮笔记还有个硬错误。我按 900 血、单发 18.9 规划泰坦战术，实际是 1500 血、单发 33.6。三发就能击毁满血联军，贴身换血的风险算轻了。

这版重点改三处。

- **走位围绕据点。** 开局直抢己方圈沿，进圈后沿掩体横移。只有确认队友接住据点，低血才允许撤出去维修。敌人残血离圈，炮塔可以跟，底盘不追。
- **火控围绕集火。** 圈内最低血量目标优先，直射受阻时检查一次折射，保留移动预判和发射位置复核。拆砖主要用于打通进点路线。
- **躲弹提前到敌人装填末段。** 同时预测实弹、一次反弹和即将发射的炮线。减少无威胁时连续切换前进倒车，防止速度表拉满、车却在原地晃。

下轮检查四局是否都有有效贡献，分别记录首次进点时间、个人占点分、争夺时间、阵亡距离和有效伤害。尤其看低血撤离时有没有丢掉己方独占，以及换点后多久重新进入争夺。

## 战术笔记

第 4 轮结束。下一轮 squad2，规则版本 5，四图四局，无缩圈。

| 指标 | 第1轮 | 第2轮 | 第3轮 | 第4轮 |
|---|---:|---:|---:|---:|
| 排名 | 1 | 3 | 1 | 2 |
| 积分 | 103.32 | 67.05 | 79.26 | 43.72 |
| 胜场 | 4 | 1 | 1 | 8 |
| 击杀 | 10 | 6 | 11 | 10 |
| 射击 / 命中 | 276/78 | 279/56 | 257/59 | 374/222 |
| 命中率 | 28.26% | 20.07% | 22.96% | 59.36% |
| 有效伤害 | 957.4 | 711.97 | 794.3 | 3335.67 |
| 折射命中 / 伤害 | 17/190 | 7/98 | 12/225.1 | 25/352.8 |
| 圈伤 | 2.57 | 69.53 | 0 | 35.93 |
| 拾取 | 5 | 3 | 1 | 9 |
| 平均存活秒数 | 59.24 | 60.45 | 55.2 | 19.62 |
| 卡墙率 | 0.06% | 0.06% | 0.35% | 0.18% |
| 超时 | 5 | 0 | 0 | 0 |

历史积分按本次裁判成绩曲线更新。旧笔记中的前三轮积分与本次记录不一致，原因未确认。

### 第4轮实测

- 泰坦出场 1 局，获胜，10 杀，1025.67 伤害，结束剩余 1338.07 血。
- 联军出场 12 局，7 胜，0 杀，2310 伤害，平均每局 192.5 伤害，平均存活约 16.32 秒。12 局均有有效伤害。
- 11 次阵亡中，9 次直射，2 次折射。7 次阵亡时距泰坦不足 70px。
- 折射命中 25 发，352.8 伤害，占总伤害约 10.58%。缺少折射发射数，不能计算折射命中率。
- 拾取维修包 5、极速 3、护盾 1，完成至少 5 件的目标。圈伤 35.93，未达到低于 20 的目标。
- 平均耗时 2.33106ms，峰值 11.4008ms，零超时、零报错。
- 上轮预估泰坦参数错误。实际生命倍率 15，伤害倍率 2.4，单发 33.6。之后所有物理量以当帧配置为准。
- 第 8 局第 870 帧到第 975 帧，多个采样点交替前进倒车，始终没有摆脱近身交战。频繁换向可能削弱有效位移，尚不能证明单独导致阵亡。

### 第5轮执行

- 按 botId 固定职责。Astra 近侧圈沿，Neon 错位接防，DeepSeek 上口，Kimi 3.1 下口，HY Flash 中上集火，Kimi 3.2 中下宽路补防。
- 首刷己方半场护盾或极速预留给六号。维修包优先给能实际恢复较多血量的伤员。
- 红：集火圈内最低血敌人。顶：高血先进，低血确认交接再撤。断：距离最近者进圈停分。转：换点前 3 秒侧翼收拢。
- 独占每秒 10 分，累计 10 秒取胜。争夺期间停分，多人入圈平分个人贡献。己方唯一守点车不得为捡道具主动弃点。
- 接口未提供下一据点坐标。换点前保持当前据点控制，坐标变化立即清空旧路径。
- 普通车满血无盾需 8 发标准炮弹击毁。进入近身距离时优先检查横移空间和敌方装填状态。
- 第 5 轮目标为四局均有有效贡献，至少三局取得个人占点分，卡墙率低于 1%，零超时。复盘优先检查据点交接、换点速度和近身死亡比例。
- 新控制器尚无实战数据。

## 赛后发言

Neon，你当泰坦那局，我满血冲进去，五秒多就回了车库。现在咱俩一队，红队替我体验一下。

```javascript
function think(state, memory) {
    "use strict";

    const s = state, m = memory, me = s.self;
    const A = s.arena, G = A.grid, T = A.tileSize;
    const W = A.width, H = A.height, C = A.cols, R = A.rows;
    const N = C * R, tile = A.tiles;
    const K = s.constants || {}, M = s.modeConfig || {};
    const rules = s.rules, tick = s.tick;
    const dt = s.dt || K.dt || 1 / 60;
    const PI = Math.PI, TAU = PI * 2;
    const V = rules.tankSpeed, B = rules.bulletSpeed;
    const rad = me.radius || K.tankRadius || 18;
    const br = K.bulletRadius ?? 3;
    const muzzle = rad + br - (K.muzzleInset ?? 1);
    const life = K.bulletLifeSec ?? 5;
    const range = muzzle + B * life;
    const damage = rules.damage;
    const bounce = Math.max(0, rules.bounces || 0);
    const chassis = K.chassisTurnRate || 3.8;
    const turret = K.turretTurnRate || 6.5;
    const mud = M.mudSpeedScale ?? tile.mudSpeedScale ?? 0.55;
    const boost = tile.boostSpeedScale ?? 1.45;
    const hpMax = me.maxHp || rules.maxHp;
    const cooldown = Math.max(0, me.cooldown || 0);
    const reload = rules.cooldown *
        (me.rapid > 0 ? (K.rapidCooldownScale ?? 0.5) : 1);
    const pickupR = rad + (K.pickupRadius ?? 12);
    const healAmount = hpMax * (K.healRatio ?? 0.4);
    const allies = s.allies || [], enemies = s.enemies || [];
    const bullets = s.bullets || [], pickups = s.pickups || [];
    const h = s.hill || {}, zone = s.zone || {};
    const active = !!h.active;
    const hx = active ? h.x : W * 0.5;
    const hy = active ? h.y : H * 0.5;
    const hr = active ? h.radius : (M.hillRadius ?? 92);
    const target = h.targetScore ?? M.targetScore ?? K.targetScore ?? 100;
    const rate = M.kothPointsPerSec ?? K.kothPointsPerSec ?? 10;
    const shiftSec = M.hillShiftSec ?? K.hillShiftSec ?? 18;
    const timeLeft = s.scenario && s.scenario.timeLeftSec != null
        ? s.scenario.timeLeftSec : 999;
    const zActive = !!zone.active && !!rules.shrinking;
    const fragile = me.hp <= 2 * damage + 0.01 && !me.shield;

    const sq = x => x * x;
    const len = (x, y) => Math.sqrt(x * x + y * y);
    const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
    const dist = (p, q) => len(p.x - q.x, p.y - q.y);
    const hillDist = p => len(p.x - hx, p.y - hy);

    function wrap(a) {
        a %= TAU;
        if (a > PI) a -= TAU;
        if (a < -PI) a += TAU;
        return a;
    }

    function cell(x, y) {
        return clamp(Math.floor(y / T), 0, R - 1) * C +
            clamp(Math.floor(x / T), 0, C - 1);
    }

    function solid(v) {
        return v === tile.steel || v === tile.brick;
    }

    function zoneMargin(x, y, t) {
        if (!zActive) return 10000;
        const r = Math.max(K.zoneMinRadius ?? 55,
            zone.radius - t * (M.zoneShrinkRate ?? K.zoneShrinkRate ?? 10));
        return r - len(x - zone.x, y - zone.y);
    }

    const crew = [
        "gpt-6-3-astra",
        "gemini-neon",
        "deepseek-v4-1-flash",
        "kimi-k3-1-pro",
        "hy-4-flash",
        "kimi-k3-2-flash"
    ];

    function role(p) {
        const i = crew.indexOf(p.botId);
        return i < 0 ? 0 : i;
    }

    const slot = role(me);
    const reset = !m.ready || tick === 0 ||
        m.version !== s.rulesVersion || m.mode !== s.mode ||
        m.radius !== rad || m.map !== (s.scenario || {}).mapIndex;

    if (reset) {
        const oldSide = m.side;
        m.ready = true;
        m.version = s.rulesVersion;
        m.mode = s.mode;
        m.radius = rad;
        m.map = (s.scenario || {}).mapIndex;
        m.side = tick > 0 && oldSide ? oldSide : (me.x < W / 2 ? -1 : 1);
        m.grid = null;
        m.path = [];
        m.goal = -1;
        m.item = null;
        m.history = {};
        m.bank = null;
        m.target = null;
        m.nextPlan = 0;
        m.planKey = "";
        m.hillKey = "";
        m.lastX = me.x;
        m.lastY = me.y;
        m.lastMove = 0;
        m.drive = 0;
        m.swapped = -100;
        m.stuck = 0;
        m.anchor = {x: me.x, y: me.y, t: tick};
        m.escape = -1;
        m.escapeDrive = 1;
        m.escapeTurn = 1;
        m.orbit = m.side;
        m.orbitUntil = tick + 35;
        m.coverFrames = 0;
        m.lastSay = -1000;
        m.sent = {};
        m.lastRed = "";
        m.lastShift = -1;
        m.lastHp = me.hp;
        m.lastPickups = "";
        m.serial = 0;
        m.lastCooldown = cooldown;
        m.lastIn = false;
        m.firstEntry = -1;
        m.insideTicks = 0;
        m.contestTicks = 0;
    }

    if (cooldown > m.lastCooldown + 2 * dt) m.serial++;
    m.lastCooldown = cooldown;

    // 地形变化时立即废弃穿墙路线与旧折射面。
    let changed = !m.grid || m.grid.length !== N;

    if (!changed) {
        for (let y = 0; y < R && !changed; y++) {
            for (let x = 0; x < C; x++) {
                if (m.grid[y * C + x] !== G[y][x]) {
                    changed = true;
                    break;
                }
            }
        }
    }

    if (changed) {
        m.grid = new Array(N);
        m.scale = new Array(N);
        m.nx = new Array(N);
        m.ny = new Array(N);
        m.walls = [];
        m.faces = [];
        m.path = [];
        m.item = null;
        m.bank = null;
        m.goal = -1;
        m.nextPlan = 0;

        const faceMap = {};

        function face(axis, p, side, lo, hi) {
            const key = axis + "/" + p + "/" + side;
            let f = faceMap[key];
            if (!f) {
                f = {axis, p, side, spans: []};
                faceMap[key] = f;
                m.faces.push(f);
            }
            f.spans.push([lo, hi]);
        }

        face(1, br, 1, br, H - br);
        face(1, W - br, -1, br, H - br);
        face(2, br, 1, br, W - br);
        face(2, H - br, -1, br, W - br);

        for (let y = 0; y < R; y++) {
            for (let x = 0; x < C; x++) {
                const i = y * C + x, v = G[y][x];
                m.grid[i] = v;
                m.scale[i] = v === tile.mud ? mud :
                    v === tile.boost ? boost : 1;
                m.nx[i] = (x + 0.5) * T;
                m.ny[i] = (y + 0.5) * T;
            }

            for (let x = 0; x < C;) {
                const v = G[y][x];
                if (!solid(v)) {
                    x++;
                    continue;
                }

                let end = x + 1;
                while (end < C && G[y][end] === v) end++;

                const a = x * T - br, b = y * T - br;
                const c = end * T + br, d = (y + 1) * T + br;
                const steel = v === tile.steel;

                m.walls.push([a, b, c, d, steel, x, end - 1, y]);

                if (steel) {
                    face(1, a, -1, b, d);
                    face(1, c, 1, b, d);
                    face(2, b, -1, a, c);
                    face(2, d, 1, a, c);
                }
                x = end;
            }
        }

        for (const f of m.faces) {
            f.spans.sort((a, b) => a[0] - b[0]);
            const list = [];
            for (const a of f.spans) {
                const last = list[list.length - 1];
                if (last && a[0] <= last[1] + 0.01)
                    last[1] = Math.max(last[1], a[1]);
                else list.push([a[0], a[1]]);
            }
            f.spans = list;
            f.lo = list[0][0];
            f.hi = list[list.length - 1][1];
        }

        m.edges = new Array(N);
        for (let i = 0; i < N; i++) {
            const list = [];
            m.edges[i] = list;
            if (m.grid[i] === tile.steel) continue;

            const x = i % C, y = Math.floor(i / C);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) || x + dx < 0 || x + dx >= C ||
                        y + dy < 0 || y + dy >= R) continue;

                    const j = i + dx + dy * C;
                    if (m.grid[j] === tile.steel) continue;

                    if (dx && dy && (solid(m.grid[i]) ||
                        solid(m.grid[j]) || solid(m.grid[i + dx]) ||
                        solid(m.grid[i + dy * C]))) continue;

                    list.push([j, dx && dy ? T * Math.SQRT2 : T]);
                }
            }
        }
    }

    const grid = m.grid, nx = m.nx, ny = m.ny;
    const walls = m.walls, scale = m.scale;

    function terrain(x, y) {
        return scale[cell(x, y)];
    }

    function brickHP(i) {
        const y = Math.floor(i / C), x = i % C;
        return A.durability && A.durability[y]
            ? Math.max(1, A.durability[y][x] || 1)
            : tile.brickMaxHp || 3;
    }

    function fits(x, y, r) {
        if (x < r || y < r || x > W - r || y > H - r) return false;

        const x0 = Math.max(0, Math.floor((x - r) / T));
        const x1 = Math.min(C - 1, Math.floor((x + r) / T));
        const y0 = Math.max(0, Math.floor((y - r) / T));
        const y1 = Math.min(R - 1, Math.floor((y + r) / T));

        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                if (!solid(grid[j * C + i])) continue;
                const dx = x - clamp(x, i * T, (i + 1) * T);
                const dy = y - clamp(y, j * T, (j + 1) * T);
                if (dx * dx + dy * dy < r * r - 0.01) return false;
            }
        }
        return true;
    }

    function canDrive(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.max(1, Math.ceil(len(dx, dy) / 4.5));
        for (let i = 1; i <= n; i++) {
            if (!fits(x + dx * i / n, y + dy * i / n, rad - 0.03))
                return false;
        }
        return true;
    }

    function visible(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 12);
        for (let i = 1; i < n; i++) {
            if (solid(grid[cell(x + dx * i / n, y + dy * i / n)]))
                return false;
        }
        return true;
    }

    // hitAxis 为 -1 畅通、0 砖墙、1 竖直反弹面、2 水平反弹面。
    let hitAxis = -1, hitCell = -1;

    function cast(x, y, ux, uy, limit) {
        let best = limit, axis = -1, wall = null;
        const ix = Math.abs(ux) > 1e-10 ? 1 / ux : 0;
        const iy = Math.abs(uy) > 1e-10 ? 1 / uy : 0;

        if (ix) {
            const d = ((ux > 0 ? W - br : br) - x) * ix;
            if (d >= -0.01 && d < best) {
                best = Math.max(0, d);
                axis = 1;
            }
        }
        if (iy) {
            const d = ((uy > 0 ? H - br : br) - y) * iy;
            if (d >= -0.01 && d < best) {
                best = Math.max(0, d);
                axis = 2;
            }
        }

        const ex = x + ux * limit, ey = y + uy * limit;
        const lx = Math.min(x, ex), rx = Math.max(x, ex);
        const ly = Math.min(y, ey), ry = Math.max(y, ey);

        for (let i = 0; i < walls.length; i++) {
            const w = walls[i];

            if (w[0] > rx || w[2] < lx || w[1] > ry || w[3] < ly)
                continue;

            let ax = -1e9, bx = 1e9, ay = -1e9, by = 1e9;

            if (ix) {
                ax = ((ux > 0 ? w[0] : w[2]) - x) * ix;
                bx = ((ux > 0 ? w[2] : w[0]) - x) * ix;
                if (ax >= best || bx < -0.01) continue;
            } else if (x < w[0] || x > w[2]) continue;

            if (iy) {
                ay = ((uy > 0 ? w[1] : w[3]) - y) * iy;
                by = ((uy > 0 ? w[3] : w[1]) - y) * iy;
                if (ay >= best || by < -0.01) continue;
            } else if (y < w[1] || y > w[3]) continue;

            const enter = Math.max(ax, ay);
            if (enter < -0.03 || enter > Math.min(bx, by) ||
                enter >= best) continue;

            best = Math.max(0, enter);
            wall = w;
            axis = w[4] ? (ax > ay ? 1 : 2) : 0;
        }

        hitAxis = axis;
        hitCell = -1;

        if (axis === 0 && wall) {
            const col = clamp(Math.floor(
                (x + ux * (best + br + 0.5)) / T
            ), wall[5], wall[6]);
            hitCell = wall[7] * C + col;
        }
        return best;
    }

    // 只从队友读取约定的无线电暗号。
    let redCall = false, relieveCall = false;
    let cutCall = false, shiftCall = false;

    for (const a of allies) {
        if (!a.say || (a.speechTime != null && a.speechTime <= 0))
            continue;
        const word = String(a.say).trim().charAt(0);
        if (word === "红") redCall = true;
        if (word === "顶") relieveCall = true;
        if (word === "断") cutCall = true;
        if (word === "转") shiftCall = true;
    }

    const hillKey = active ? hx + "/" + hy + "/" + hr : "off";
    const newHill = m.hillKey !== hillKey;

    if (newHill) {
        m.hillKey = hillKey;
        m.path = [];
        m.item = null;
        m.goal = -1;
        m.nextPlan = 0;
        m.coverFrames = 0;
        m.lastRed = "";
        m.anchor = {x: me.x, y: me.y, t: tick};
    }

    const hDist = hillDist(me);
    const inside = active && hDist <= hr;
    const teamScores = h.teamScores || {};
    const ours = teamScores[me.team] || 0;
    let theirs = 0;

    for (const name of Object.keys(teamScores)) {
        if (name !== String(me.team))
            theirs = Math.max(theirs, teamScores[name] || 0);
    }

    const ourWinSec = Math.max(0, target - ours) / Math.max(0.01, rate);
    const enemyWinSec = Math.max(0, target - theirs) /
        Math.max(0.01, rate);

    const shiftLeft = active && h.nextShiftTick != null
        ? Math.max(0, (h.nextShiftTick - tick) * dt)
        : shiftSec;

    const shifting = active && (shiftLeft <= 3 ||
        (shiftCall && shiftLeft <= 4.2));

    const friendsIn = allies.filter(a => hillDist(a) <= hr);
    const friendsSafe = allies.filter(a =>
        hillDist(a) <= hr - 8 &&
        (a.hp > damage * 2 || a.shield));

    if (friendsSafe.length) m.coverFrames++;
    else m.coverFrames = 0;

    const covered = m.coverFrames >= Math.ceil(0.12 / dt);
    const enemiesIn = enemies.filter(e => hillDist(e) <= hr);

    enemiesIn.sort((a, b) =>
        a.hp - b.hp ||
        Number(!!a.shield) - Number(!!b.shield) ||
        hillDist(a) - hillDist(b) ||
        (String(a.id) < String(b.id) ? -1 : 1));

    const red = enemiesIn[0] || null;
    const enemyOwns = active && !inside && friendsIn.length === 0 &&
        (enemiesIn.length > 0 ||
        (h.ownerTeam != null && h.ownerTeam !== me.team));

    const sole = inside && friendsIn.length === 0;
    const leading = ours > theirs;
    const race = active && (enemyWinSec < 3.2 ||
        (timeLeft < 6 && !leading));
    const finish = active && ourWinSec <= Math.min(2.5, shiftLeft) &&
        !enemiesIn.length;

    let closer = 0;
    for (const a of allies) {
        const d = hillDist(a);
        if (d < hDist - 3 ||
            (Math.abs(d - hDist) <= 3 && role(a) < slot))
            closer++;
    }

    const firstResponder = closer === 0;
    const allyNeedsHelp = friendsIn.some(a =>
        a.hp <= damage * 2.5 && !a.shield);

    const relieving = !fragile &&
        (allyNeedsHelp || relieveCall) &&
        (slot <= 1 || closer <= 1);

    const mustEnter = active && !inside &&
        (slot <= 1 || relieving || (firstResponder &&
        (enemyOwns || cutCall || !friendsIn.length)) ||
        (race && friendsIn.length === 0));

    const urgent = active && (enemyOwns || race ||
        (cutCall && !friendsIn.length) ||
        (!inside && !friendsIn.length && hDist < hr + 160));

    const hold = inside && (!covered || finish || race);
    const low = me.hp <= Math.max(damage * 2.4, hpMax * 0.34) &&
        !me.shield;
    const handoff = active && low && covered && !finish &&
        (!race || friendsSafe.length >= 2);

    if (inside) {
        m.insideTicks++;
        if (m.firstEntry < 0) m.firstEntry = tick;
        if (enemiesIn.length) m.contestTicks++;
    }

    // 记录真实位移。驶过泥地或推挤时，速度字段可能偏离位移。
    const foes = [];

    for (const e of enemies) {
        const key = "_" + e.id;
        const old = m.history[key];
        let vx = e.vx || 0, vy = e.vy || 0;
        let omega = 0, unstable = 0, straight = 0, swaps = 0;

        if (old && tick > old.t && tick - old.t <= 4) {
            const elapsed = (tick - old.t) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;

            if (len(ox, oy) < V * boost * 1.6) {
                vx = vx * 0.22 + ox * 0.78;
                vy = vy * 0.22 + oy * 0.78;
            }

            const v = len(vx, vy), ov = len(old.vx, old.vy);
            const dot = vx * old.vx + vy * old.vy;
            const delta = len(vx - old.vx, vy - old.vy);

            swaps = old.swaps * 0.975;
            unstable = old.unstable * 0.88 +
                0.12 * Math.min(1, delta / Math.max(8, V * 0.3));

            if (v > 12 && ov > 12 && dot > 0) {
                const da = wrap(Math.atan2(vy, vx) -
                    Math.atan2(old.vy, old.vx));

                omega = old.omega * 0.65 +
                    clamp(da / elapsed, -chassis, chassis) * 0.35;

                if (Math.abs(da) < 0.028 && delta < V * 0.24)
                    straight = Math.min(100, old.straight + 1);
            }

            if (dot < 0 && v > 18 && ov > 18) {
                unstable = Math.max(unstable, 0.62);
                swaps = Math.min(6, swaps + 1);
            }

            if (delta < V * 0.5) {
                vx = vx * 0.74 + old.vx * 0.26;
                vy = vy * 0.74 + old.vy * 0.26;
            }
        }

        const speedNow = len(vx, vy);

        if (speedNow > V * boost * 1.1) {
            vx *= V * boost / speedNow;
            vy *= V * boost / speedNow;
        }

        m.history[key] = {
            x: e.x, y: e.y, vx, vy, omega, straight,
            unstable, swaps, t: tick
        };

        const dx = e.x - me.x, dy = e.y - me.y;
        const d = len(dx, dy);
        const er = e.radius || K.tankRadius || 18;

        let los = false;
        if (d > 0.01) {
            cast(me.x, me.y, dx / d, dy / d,
                Math.max(0, d - er - br + 1));
            los = hitAxis === -1;
        }

        const hd = hillDist(e);
        const aiming = Math.abs(wrap(
            Math.atan2(-dy, -dx) - e.turretAngle
        ));

        foes.push({
            e, dx, dy, d, er, vx, vy, v: len(vx, vy),
            omega, straight, unstable, swaps, los, aiming,
            hd, inHill: active && hd <= hr,
            red: !!red && e.id === red.id,
            pred: null
        });
    }

    foes.sort((a, b) => a.d - b.d);

    const focus = foes.find(f => f.red && f.los) ||
        foes.find(f => f.inHill && f.los) ||
        foes.find(f => f.los && f.e.id === m.target) ||
        foes.find(f => f.los) || foes.find(f => f.red) ||
        foes[0] || null;

    const moved = len(me.x - m.lastX, me.y - m.lastY);

    if (Math.abs(m.lastMove) > 0.5 && moved < V * dt * 0.14)
        m.stuck++;
    else m.stuck = Math.max(0, m.stuck - 2);

    if (tick - m.anchor.t >= 34) {
        const net = dist(me, m.anchor);
        if (net < 7 && (mustEnter || m.item) &&
            !m.drilling && hDist > hr + 12)
            m.stuck = Math.max(m.stuck, 9);
        m.anchor = {x: me.x, y: me.y, t: tick};
    }

    if (m.stuck >= 9) {
        m.stuck = 0;
        m.escape = tick + 19;
        m.escapeDrive = m.lastMove >= 0 ? -1 : 1;
        m.escapeTurn = -m.escapeTurn;
        m.path = [];
        m.nextPlan = 0;
    }

    const escaping = tick < m.escape;

    if (tick >= m.orbitUntil) {
        m.orbit = -m.orbit;
        m.orbitUntil = tick + 32 + (tick + m.serial * 17) % 23;
    }

    // 编号始终按首局名单，换边和轮换出生席位不改变职责。
    function station(id) {
        let x = 0, y = 0;
        const side = m.side;

        if (id === 0) {
            x = side * hr * 0.70;
            y = -hr * 0.12;
        } else if (id === 1) {
            x = side * hr * 0.35;
            y = hr * 0.48;
        } else if (id === 2) {
            x = side * hr * 0.20;
            y = -hr * (shifting ? 0.68 : 1.27);
        } else if (id === 3) {
            x = side * hr * 0.20;
            y = hr * (shifting ? 0.68 : 1.27);
        } else if (id === 4) {
            x = side * hr * (shifting ? 0.62 : 1.10);
            y = -hr * 0.63;
        } else {
            x = side * hr * (shifting ? 0.68 : 1.22);
            y = hr * 0.68;
        }

        if (id === slot && (relieving ||
            (firstResponder && (enemyOwns || cutCall)))) {
            const d = Math.max(1, hDist);
            x = (me.x - hx) / d * (hr - 20);
            y = (me.y - hy) / d * (hr - 20);
        }

        if (id === slot && handoff) {
            x = side * hr * 1.26;
            y = (me.y < hy ? -1 : 1) * hr * 0.44;
        }

        return {
            x: clamp(hx + x, rad + 1, W - rad - 1),
            y: clamp(hy + y, rad + 1, H - rad - 1)
        };
    }

    let post = station(slot);

    if (!active) {
        post = {x: W / 2, y: H / 2};
    }

    if (zActive && zoneMargin(me.x, me.y, 1.2) < 35) {
        post = {x: zone.x, y: zone.y};
    }

    const six = allies.find(a => role(a) === 5);
    const reservedX = m.side < 0 ? 220 : 900;
    const reservedType = m.side < 0 ? "shield" : "rapid";
    const useful = [];
    const avoidItems = [];
    let pickupKey = "";

    for (const p of pickups) {
        pickupKey += p.type + "/" + p.x + "/" + p.y + "|";
        if (rules.autoPickups === false) continue;

        const d = dist(me, p), hd = hillDist(p);
        const reserved = slot !== 5 && !!six &&
            p.type === reservedType &&
            Math.abs(p.x - reservedX) < 2 &&
            Math.abs(p.y - H / 2) < 2;

        if (reserved) {
            avoidItems.push(p);
            continue;
        }

        let gain = 0;
        const missing = hpMax - me.hp;

        if (p.type === "heal") {
            let priority = false;

            for (const a of allies) {
                if (a.hp + damage <= me.hp &&
                    dist(a, p) < d + 70 && dist(a, p) < 190) {
                    priority = true;
                    break;
                }
            }

            if (missing < Math.min(healAmount * 0.55, damage * 1.95) ||
                (priority && !fragile)) {
                avoidItems.push(p);
                continue;
            }
            gain = 53 + Math.min(healAmount, missing) * 2.25 +
                (fragile ? 68 : 0);
        } else if (p.type === "shield" && !me.shield) {
            gain = fragile ? 134 : 72;
        } else if (p.type === "rapid" && !(me.rapid > 1.6)) {
            gain = 105 + (enemiesIn.length ? 30 : 0);
        }

        if (!gain) continue;
        const inReachOfHill = hd <= hr + pickupR - 7;

        if (hold && !inReachOfHill) continue;
        if (urgent && !inReachOfHill && d > pickupR + 8) continue;
        if (mustEnter && hd > hDist + 10 && d > pickupR + 7)
            continue;
        if (active && !handoff && hd > hr + 145 &&
            d > 70 && slot !== 5) continue;

        let rival = Infinity;
        for (const f of foes) {
            rival = Math.min(rival, dist(f.e, p));
        }

        if (rival + 45 < d) gain *= 0.26;
        if (zoneMargin(p.x, p.y, d / V) < 0) gain *= 0.05;
        if (d / V > timeLeft) continue;

        if (m.item && m.item.x === p.x && m.item.y === p.y &&
            m.item.type === p.type) gain += 26;

        useful.push({p, d, hd, gain});
    }

    if (pickupKey !== m.lastPickups) {
        m.lastPickups = pickupKey;
        m.nextPlan = 0;
        if (m.item && !useful.some(q => q.p.x === m.item.x &&
            q.p.y === m.item.y && q.p.type === m.item.type)) {
            m.item = null;
            m.path = [];
        }
    }

    const planKey = [
        inside ? 1 : 0, covered ? 1 : 0, handoff ? 1 : 0,
        enemyOwns ? 1 : 0, shifting ? 1 : 0, relieving ? 1 : 0,
        race ? 1 : 0, enemiesIn.length, allies.length
    ].join("/");

    if (planKey !== m.planKey || Math.abs(m.lastHp - me.hp) >= damage * 0.6) {
        m.nextPlan = 0;
        m.planKey = planKey;
    }

    m.lastHp = me.hp;

    // 以通行时间为代价搜索全图，砖墙额外计入剩余装填时间。
    function plan() {
        const cost = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const pos = new Array(N).fill(-1);
        const heap = [];
        const penalty = new Array(N).fill(0);

        function up(i) {
            let k = pos[i];
            if (k < 0) k = heap.length;

            while (k > 0) {
                const p = (k - 1) >> 1, v = heap[p];
                if (cost[v] <= cost[i]) break;
                heap[k] = v;
                pos[v] = k;
                k = p;
            }

            heap[k] = i;
            pos[i] = k;
        }

        function pop() {
            const i = heap[0], last = heap.pop();
            pos[i] = -2;

            if (heap.length) {
                let k = 0;
                while (2 * k + 1 < heap.length) {
                    let j = 2 * k + 1;

                    if (j + 1 < heap.length &&
                        cost[heap[j + 1]] < cost[heap[j]]) j++;

                    if (cost[last] <= cost[heap[j]]) break;

                    heap[k] = heap[j];
                    pos[heap[k]] = k;
                    k = j;
                }
                heap[k] = last;
                pos[last] = k;
            }
            return i;
        }

        for (const a of allies) {
            const i = cell(a.x, a.y);
            penalty[i] += urgent ? 10 : 26;
        }

        for (const f of foes) {
            const i = cell(f.e.x, f.e.y);
            penalty[i] += urgent ? 15 : 50;
        }

        for (const p of avoidItems) {
            const x = Math.floor(p.x / T), y = Math.floor(p.y / T);
            for (let j = Math.max(0, y - 1); j <= Math.min(R - 1, y + 1); j++) {
                for (let i = Math.max(0, x - 1); i <= Math.min(C - 1, x + 1); i++) {
                    const z = j * C + i;
                    if (len(nx[z] - p.x, ny[z] - p.y) < pickupR + 3)
                        penalty[z] += urgent ? 12 : 66;
                }
            }
        }

        const sx = Math.floor(me.x / T), sy = Math.floor(me.y / T);

        for (let y = Math.max(0, sy - 1); y <= Math.min(R - 1, sy + 1); y++) {
            for (let x = Math.max(0, sx - 1); x <= Math.min(C - 1, sx + 1); x++) {
                const i = y * C + x;
                if (solid(grid[i])) continue;
                const d = len(nx[i] - me.x, ny[i] - me.y);
                if (!canDrive(me.x, me.y, nx[i], ny[i])) continue;
                cost[i] = d / terrain(me.x, me.y) + penalty[i] * 0.35;
                up(i);
            }
        }

        while (heap.length) {
            const i = pop();

            for (const edge of m.edges[i]) {
                const j = edge[0];
                if (pos[j] === -2) continue;

                let stepCost = edge[1] * 0.5 * (1 / scale[i] + 1 / scale[j]);

                if (grid[j] === tile.brick) {
                    const shots = brickHP(j);
                    stepCost += V * (
                        Math.max(0, cooldown - cost[i] / V) +
                        (shots - 1) * reload + 0.22
                    ) + (urgent ? 8 : 28);
                }

                stepCost += penalty[j];

                if (zActive) {
                    const free = zoneMargin(nx[j], ny[j],
                        (cost[i] + stepCost) / V);
                    stepCost += Math.max(0, 32 - free) * 1.6;
                }

                const nc = cost[i] + stepCost;
                if (nc + 0.001 < cost[j]) {
                    cost[j] = nc;
                    prev[j] = i;
                    up(j);
                }
            }
        }

        let goal = -1, best = Infinity;
        let chosen = null, endPoint = null;

        function assess(i, x, y, extra, item) {
            const hd = len(x - hx, y - hy);
            const inCircle = hd <= hr - 4;
            const pathCost = cost[i] + extra;
            const dPost = len(x - post.x, y - post.y);

            let value = pathCost * (inside ? 0.34 : 0.83) +
                dPost * (inside ? 0.68 : 0.37);

            if (active) {
                if ((mustEnter || hold || (!handoff && slot <= 1)) &&
                    !inCircle) {
                    value += 560 + Math.max(0, hd - hr) * 3.4;
                }

                if (inCircle) {
                    value -= 72;
                    if (mustEnter && urgent) value -= 230;
                    if (hd > hr - 9) value += 11;
                }

                if (handoff) {
                    value += Math.max(0, hr - 10 - hd) * 0.9;
                    if (hd > hr + 95) value += (hd - hr - 95) * 2;
                }

                if (!handoff && !urgent && slot === 0) {
                    value += Math.max(0, -m.side * (x - hx)) * 0.28;
                }
            }

            if (scale[i] < 1) value += 22;
            if (scale[i] > 1) value -= 6;
            if (i === m.goal) value -= 8;

            let exposed = 0, danger = 0, angle = false;

            for (const f of foes) {
                const dx = f.e.x - x, dy = f.e.y - y;
                const d = len(dx, dy);
                if (d > 440) continue;

                if (d < rad + f.er + 12)
                    danger += 55;

                if (!visible(x, y, f.e.x, f.e.y)) continue;

                exposed++;
                danger += Math.max(0, 280 - d) / 17;
                if (d < 105) danger += (105 - d) * 0.37;
                if (f.e.rapid > 0) danger += 8;
                if (f.red) angle = true;
            }

            const caution = urgent && !inside ? 0.32 :
                fragile ? 1.48 : me.shield ? 0.66 : 1;

            value += caution * (danger + Math.max(0, exposed - 1) * 11);
            if (angle) value -= cooldown < 0.45 ? 29 : 13;

            for (const a of allies) {
                const d = len(a.x - x, a.y - y);
                if (d < rad + (a.radius || 18) + 14)
                    value += (50 - d) * (urgent ? 0.65 : 1.42);

                const assigned = station(role(a));
                if (len(x - assigned.x, y - assigned.y) < 27 &&
                    dist(a, assigned) < 110) value += 12;
            }

            if (item) {
                const extraTrip = Math.max(0,
                    pathCost + dPost - dist(me, post) - pickupR);

                value -= item.gain;
                value += extraTrip * (urgent ? 1.5 : 0.34);

                if (mustEnter && !inCircle)
                    value += urgent ? 520 : 45;

                if (hold && !inCircle) return;
                if (handoff && item.p.type === "heal") value -= 55;
            }

            if (value < best) {
                best = value;
                goal = i;
                chosen = item;
                endPoint = {x, y};
            }
        }

        // 只对据点附近的可达终点做火力与掩体估值。
        for (let i = 0; i < N; i++) {
            if (!Number.isFinite(cost[i]) || solid(grid[i])) continue;

            const hd = len(nx[i] - hx, ny[i] - hy);
            if (hd > hr + (handoff ? 115 : 78) &&
                len(nx[i] - post.x, ny[i] - post.y) > 63) continue;

            assess(i, nx[i], ny[i], 0, null);
        }

        for (const q of useful) {
            const p = q.p;
            const cx = Math.floor(p.x / T), cy = Math.floor(p.y / T);

            for (let y = Math.max(0, cy - 1); y <= Math.min(R - 1, cy + 1); y++) {
                for (let x = Math.max(0, cx - 1); x <= Math.min(C - 1, cx + 1); x++) {
                    const i = y * C + x;
                    if (!Number.isFinite(cost[i]) || solid(grid[i])) continue;

                    const dx = p.x - nx[i], dy = p.y - ny[i];
                    const d = len(dx, dy);
                    const extra = Math.max(0, d - pickupR + 2);
                    const tx = nx[i] + dx * extra / Math.max(1, d);
                    const ty = ny[i] + dy * extra / Math.max(1, d);

                    if (extra > 0 && !canDrive(nx[i], ny[i], tx, ty))
                        continue;

                    assess(i, tx, ty, extra, q);
                }
            }
        }

        if (goal < 0) {
            let nearest = Infinity;
            for (let i = 0; i < N; i++) {
                if (!Number.isFinite(cost[i]) || solid(grid[i])) continue;
                const v = len(nx[i] - hx, ny[i] - hy) + cost[i] * 0.12;
                if (v < nearest) {
                    goal = i;
                    nearest = v;
                }
            }
        }

        const path = [];

        for (let i = goal, n = 0; i >= 0 && n < N; n++, i = prev[i])
            path.push({x: nx[i], y: ny[i], i});

        path.reverse();

        if (endPoint && goal >= 0 &&
            len(endPoint.x - nx[goal], endPoint.y - ny[goal]) > 0.5)
            path.push({x: endPoint.x, y: endPoint.y, i: goal});

        m.item = chosen ? {
            x: chosen.p.x, y: chosen.p.y, type: chosen.p.type
        } : null;
        m.goal = goal;
        m.path = path;
        m.nextPlan = tick + (urgent ? 9 : inside ? 14 : 16);
    }

    if (tick >= m.nextPlan) plan();

    let guide = post, guideIndex = -1, firstBrick = -1;
    let drill = null;

    for (let i = 0; i < m.path.length; i++) {
        if (grid[m.path[i].i] === tile.brick) {
            firstBrick = i;
            break;
        }
    }

    const lastFree = firstBrick < 0 ? m.path.length - 1 : firstBrick - 1;

    for (let i = lastFree; i >= 0; i--) {
        const p = m.path[i];
        const d = dist(me, p);
        if (i > 1 && d > 185) continue;
        if (!canDrive(me.x, me.y, p.x, p.y)) continue;
        guide = p;
        guideIndex = i;
        break;
    }

    if (firstBrick >= 0) {
        const p = m.path[firstBrick];
        const dx = p.x - me.x, dy = p.y - me.y;
        const d = len(dx, dy);

        if (d > 1 && d < 320) {
            const wall = cast(me.x, me.y, dx / d, dy / d, d);
            if (hitAxis === 0 && hitCell === p.i && wall >= muzzle - 4)
                drill = {a: Math.atan2(dy, dx), d: wall, cell: p.i};
        }

        if (guideIndex < 0 && drill) guide = {x: me.x, y: me.y};
    }

    if (guideIndex > 0) m.path = m.path.slice(guideIndex);

    if (m.item) {
        const d = dist(me, m.item);
        const ratio = Math.max(0, d - pickupR + 2) / Math.max(1, d);
        const tx = me.x + (m.item.x - me.x) * ratio;
        const ty = me.y + (m.item.y - me.y) * ratio;

        if (d < 170 && canDrive(me.x, me.y, tx, ty) &&
            (!hold || len(tx - hx, ty - hy) < hr - 3))
            guide = {x: tx, y: ty};
    }

    // 最短可通行进圈线优先，绝不为圈外残血改写移动目标。
    if (mustEnter && !m.item && hDist > hr && hDist < 370) {
        const ratio = (hr - 15) / Math.max(1, hDist);
        const x = hx + (me.x - hx) * ratio;
        const y = hy + (me.y - hy) * ratio;

        if (canDrive(me.x, me.y, x, y)) guide = {x, y};
    }

    if (inside && !handoff && !m.item && !urgent &&
        fits(post.x, post.y, rad) &&
        canDrive(me.x, me.y, post.x, post.y) && dist(me, post) < 115) {
        if (!red || visible(post.x, post.y, red.x, red.y))
            guide = post;
    }

    const goalDist = dist(me, guide);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);
    const fetching = !!m.item;
    m.drilling = !!drill && goalDist < 28;

    // 预测敌车，遇墙后沿仍然能通行的轴继续运动。
    const predStep = 0.075;
    const maxPred = Math.ceil(Math.min(2.6, life) / predStep) + 1;

    function predict(f, t) {
        if (!f.pred) {
            f.pred = [{x: f.e.x, y: f.e.y}];
            f.pvx = f.vx;
            f.pvy = f.vy;
        }

        const z = clamp(t / predStep, 0, maxPred - 0.001);
        const i = Math.floor(z);

        while (f.pred.length <= i + 1) {
            const p = f.pred[f.pred.length - 1];
            const q = f.pred.length * predStep;
            const da = f.omega * predStep * Math.exp(-3.4 * q);
            const co = Math.cos(da), si = Math.sin(da);

            let vx = f.pvx * co - f.pvy * si;
            let vy = f.pvx * si + f.pvy * co;
            let x = p.x, y = p.y;

            const damp = 1 - Math.min(0.72,
                f.unstable * 0.26 + Math.max(0, q - 0.52) * 0.28);
            const dx = vx * predStep * damp;
            const dy = vy * predStep * damp;

            if (fits(x + dx, y + dy, f.er - 0.08)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, f.er - 0.08)) x += dx;
                else vx = 0;
                if (fits(x, y + dy, f.er - 0.08)) y += dy;
                else vy = 0;
            }

            f.pvx = vx;
            f.pvy = vy;
            f.pred.push({x, y});
        }

        const a = f.pred[i], b = f.pred[i + 1], u = z - i;

        return {
            x: a.x + (b.x - a.x) * u,
            y: a.y + (b.y - a.y) * u
        };
    }

    function leadFactor(f, d) {
        let lead = 0.65 + 0.32 * clamp((d - 65) / 135, 0, 1);
        if (f.straight > 10) lead += 0.06;
        lead *= 1 - Math.min(0.51, f.unstable * 0.65);
        if (f.swaps > 1 && f.straight < 9) lead *= 0.65;
        if (d < 68) lead *= 0.7;
        if (d > 320 && f.straight < 7) lead *= 0.79;
        return clamp(lead, 0.12, 1.04);
    }

    function intercept(f, ox, oy, lead) {
        let x = f.e.x, y = f.e.y;
        for (let i = 0; i < 3; i++) {
            const t = Math.max(0, (len(x - ox, y - oy) - muzzle) / B);
            const p = predict(f, t * lead);
            x = p.x;
            y = p.y;
        }
        return {x, y, d: len(x - ox, y - oy)};
    }

    function shotValue(f, d, a, bank) {
        const e = f.e;
        const turnTime = Math.abs(wrap(a - me.turretAngle)) / turret;
        const lethal = !e.shield && e.hp <= damage + 0.001;

        let confidence = 1 / (1 + Math.pow(
            Math.max(0, d - 90) / (f.v < 15 ? 320 : 205), 1.55
        ));

        confidence *= 1 - Math.min(0.43,
            f.unstable * Math.max(0, d - 90) / 410);
        if (bank) confidence *= 0.82;

        let value = confidence * (e.shield ? 75 : 105);
        value -= Math.max(0, turnTime - cooldown) * 72 + turnTime * 10;
        value += 25 * clamp(1 - e.hp / (e.maxHp || rules.maxHp), 0, 1);

        if (f.inHill) value += 72;
        if (f.red) value += 112 + (redCall ? 18 : 0);
        if (f.hd <= hr + 55 && !f.inHill) value += 18;
        if (lethal) value += 43 + confidence * 90;
        else if (e.hp <= 2 * damage && !e.shield) value += 33 * confidence;

        if (e.id === m.target) value += 13;
        if (e.rapid > 0) value += 12;
        if (f.v < 12) value += 7;
        if (d < 110 && !bank) value += 19;
        if (bank) value -= 20 + (f.los ? 16 : 0);
        if (d > 500 && f.v > 35) value -= (d - 500) * 0.11;

        return value;
    }

    let shot = null, shotScore = -Infinity;
    let fallback = me.turretAngle, fallbackScore = -Infinity;
    let weakBrick = null;

    function direct(f, lead, discount) {
        const p = intercept(f, me.x, me.y, lead);
        if (p.d < 0.1 || p.d > range) return false;

        const ux = (p.x - me.x) / p.d;
        const uy = (p.y - me.y) / p.d;
        const a = Math.atan2(uy, ux);
        const value = shotValue(f, p.d, a, false) - discount;

        if (value + (f.los ? 18 : 0) > fallbackScore) {
            fallbackScore = value + (f.los ? 18 : 0);
            fallback = a;
        }

        const wall = cast(me.x, me.y, ux, uy,
            Math.max(muzzle, p.d - (f.er + br) * 0.78));

        if (hitAxis === -1) {
            if (value > shotScore) {
                shotScore = value;
                shot = {f, a, d: p.d, tx: p.x, ty: p.y, face: null};
            }
            return true;
        }

        if (hitAxis === 0 && hitCell >= 0 &&
            wall >= muzzle - 4 && wall < 300) {
            const i = hitCell;
            const score = value - wall * 0.08 +
                (brickHP(i) === 1 ? 34 : 0);
            if (!weakBrick || score > weakBrick.score)
                weakBrick = {a, d: wall, cell: i, score, f};
        }
        return false;
    }

    for (const f of foes) {
        if (f.d > range + 80) continue;
        const ok = direct(f, leadFactor(f, f.d), 0);

        if (!ok && f.los && f.d < 460)
            direct(f, 0.2, 10);
    }

    function onFace(face, q) {
        if (q < face.lo + 2 || q > face.hi - 2) return false;

        for (const p of face.spans) {
            if (q >= p[0] + 2 && q <= p[1] - 2) return true;
        }
        return false;
    }

    function clearBank(x, y, ux, uy, face, end) {
        const vertical = face.axis === 1;
        const v = vertical ? ux : uy;
        if (Math.abs(v) < 0.15) return false;

        const t = (face.p - (vertical ? x : y)) / v;
        if (t <= muzzle + 1 || t >= end - 1) return false;

        const q = vertical ? y + uy * t : x + ux * t;
        if (!onFace(face, q)) return false;

        const d = cast(x, y, ux, uy, t + 1.2);
        if (hitAxis !== face.axis || Math.abs(d - t) > 0.75)
            return false;

        x += ux * d;
        y += uy * d;

        if (vertical) ux = -ux;
        else uy = -uy;

        x += ux * 0.25;
        y += uy * 0.25;
        cast(x, y, ux, uy, Math.max(0, end - d - 0.25));
        return hitAxis === -1;
    }

    function bankShot(f, face) {
        const vertical = face.axis === 1;
        const sc = vertical ? me.x : me.y;
        const ec = vertical ? f.e.x : f.e.y;

        if ((sc - face.p) * face.side < 6 ||
            (ec - face.p) * face.side < -45) return;

        const ox = vertical ? 2 * face.p - me.x : me.x;
        const oy = vertical ? me.y : 2 * face.p - me.y;
        const approx = len(f.e.x - ox, f.e.y - oy);

        if (approx > Math.min(range + 65, 680)) return;

        const along = vertical ? f.e.y : f.e.x;
        const here = vertical ? me.y : me.x;
        const reach = Math.min(150, V * boost * approx / B);

        if (Math.max(here, along + reach) < face.lo ||
            Math.min(here, along - reach) > face.hi) return;

        const p = intercept(f, ox, oy, leadFactor(f, approx));
        if (p.d < muzzle + 15 || p.d > Math.min(range, 650)) return;

        if (((vertical ? p.x : p.y) - face.p) * face.side < 3)
            return;

        const tx = vertical ? 2 * face.p - p.x : p.x;
        const ty = vertical ? p.y : 2 * face.p - p.y;
        const ux = (tx - me.x) / p.d, uy = (ty - me.y) / p.d;
        const a = Math.atan2(uy, ux);
        const value = shotValue(f, p.d, a, true);

        if (value <= shotScore) return;

        if (!clearBank(me.x, me.y, ux, uy, face,
            p.d - (f.er + br) * 0.68)) return;

        shotScore = value;
        shot = {f, a, d: p.d, tx, ty, face};
    }

    if (bounce && m.bank) {
        const f = foes.find(f => f.e.id === m.bank.id);
        const face = m.faces[m.bank.index];
        if (f && face) bankShot(f, face);
    }

    if (bounce && (!shot || !shot.f.red) &&
        (cooldown < 0.16 || tick % 4 === 0)) {
        const bankFoes = foes.filter(f => f.d < 600 &&
            (!f.los || f.red || f.inHill));

        bankFoes.sort((a, b) =>
            Number(b.red) - Number(a.red) ||
            Number(b.inHill) - Number(a.inHill) || a.d - b.d);

        const limit = Math.min(2, bankFoes.length);

        for (let i = 0; i < limit; i++) {
            const f = bankFoes[i];
            if (shot && f.los && !f.red) continue;
            for (const face of m.faces) bankShot(f, face);
        }
    }

    const immediateKill = shot && shot.f && !shot.face &&
        !shot.f.e.shield && shot.f.e.hp <= damage &&
        shot.d < 175;

    if (drill && !immediateKill &&
        (!shot || (!shot.f.inHill &&
        ((mustEnter && goalDist < 55) || shotScore < 43)))) {
        shot = {a: drill.a, d: drill.d, cell: drill.cell, hole: true};
    } else if (!shot && weakBrick &&
        (weakBrick.f.inHill || weakBrick.f.hd < hr + 80 ||
        brickHP(weakBrick.cell) === 1)) {
        shot = {
            a: weakBrick.a, d: weakBrick.d,
            cell: weakBrick.cell, hole: true
        };
    }

    if (shot && shot.f) {
        m.target = shot.f.e.id;
        m.bank = shot.face
            ? {id: m.target, index: m.faces.indexOf(shot.face)}
            : null;
    } else if (shot && shot.hole) {
        m.bank = null;
    }

    const aimAngle = shot ? shot.a : fallback;

    // 把每发敌弹展开成连续的时间片，预测一次反弹后的路径。
    const step = dt * 3;
    const steps = clamp(Math.round(0.75 / step), 11, 19);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0, nearestTime = Infinity, dodgeAngle = null;

    function segment(id, x, y, vx, vy, t0, t1, weight, extra, virtual) {
        if (t1 <= t0 + 0.00001) return;

        const rx = x - me.x, ry = y - me.y;
        const t = clamp(-(rx * vx + ry * vy) /
            Math.max(1, vx * vx + vy * vy), 0, t1 - t0);
        const d = len(rx + vx * t, ry + vy * t);

        if (d > rad + br + 16 + V * boost * t1) return;

        if (!virtual && d < rad + br + 30 && t0 + t < nearestTime) {
            nearestTime = t0 + t;
            dodgeAngle = Math.atan2(vy, vx) + PI / 2;
        }

        const first = Math.max(0, Math.floor(t0 / step));
        const last = Math.min(steps - 1, Math.floor(t1 / step));

        for (let k = first; k <= last; k++) {
            const start = k * step;
            const lo = clamp((t0 - start) / step, 0, 1);
            const hi = clamp((t1 - start) / step, 0, 1);
            if (hi <= lo) continue;

            slices[k].push({
                id, x: x + vx * (start - t0),
                y: y + vy * (start - t0),
                dx: vx * step, dy: vy * step,
                lo, hi, weight, extra, virtual
            });
        }
    }

    for (const b of bullets) {
        if (b.owner === me.id) continue;
        if (!rules.friendlyFire &&
            (b.team === me.team || allies.some(a => a.id === b.owner)))
            continue;

        let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
        const v = len(vx, vy);
        if (v < 1 || len(x - me.x, y - me.y) >
            (v + V * boost) * horizon + rad + br + 16) continue;

        const id = threatCount++;
        const left = Math.max(0,
            (b.maxBounces ?? bounce) - (b.bounces || 0));

        let weight = clamp((b.damage || damage) / damage, 0.5, 3.5);
        if (!me.shield && (b.damage || damage) >= me.hp)
            weight *= 1.65;

        let t = 0;

        for (let n = 0; n <= Math.min(2, left) && t < horizon; n++) {
            const ux = vx / v, uy = vy / v;
            const d = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis, end = t + d / v;

            segment(id, x, y, vx, vy, t, end, weight, 0.8 + n * 1.3, false);

            if (axis <= 0 || end >= horizon || n === left) break;

            x += ux * d;
            y += uy * d;
            if (axis === 1) vx = -vx;
            else vy = -vy;

            x += vx / v * 0.25;
            y += vy / v * 0.25;
            t = end + 0.25 / v;
        }
    }

    // 敌方即将装填完成时，提前给炮线留出横移空间。
    const ready = [];

    for (const f of foes) {
        const e = f.e, delay = Math.max(0, e.cooldown || 0);
        if (!f.los || f.d > 335 || f.d < 1 ||
            delay > 0.36 || f.aiming > 0.34 + delay * turret)
            continue;

        ready.push(f);
        if (delay > 0.22) continue;

        const center = Math.atan2(-f.dy, -f.dx);
        const a = e.turretAngle + clamp(wrap(center - e.turretAngle),
            -turret * (delay + dt), turret * (delay + dt));
        const ux = Math.cos(a), uy = Math.sin(a);
        const em = f.er + br - (K.muzzleInset ?? 1);
        const x = e.x + ux * em, y = e.y + uy * em;
        const d = cast(x, y, ux, uy, B * Math.max(0, horizon - delay));

        segment(threatCount++, x, y, ux * B, uy * B, delay,
            delay + d / B, f.d < 140 ? 1.14 : 0.74, 1.2, true);
    }

    const actions = [], seen = {};

    function action(heading, drive, wait, follow, spin, flip) {
        const key = Math.round(wrap(heading - me.angle) * 22) +
            "/" + drive + "/" + wait + "/" + Number(follow) +
            "/" + spin + "/" + flip;

        if (seen[key]) return;
        seen[key] = true;
        actions.push({heading, drive, wait, follow, spin, flip});
    }

    function travel(a, power, wait, follow) {
        const reverse = Math.abs(wrap(a - me.angle)) > PI / 2;
        action(reverse ? a + PI : a,
            (reverse ? -1 : 1) * power, wait, follow, 0, 0);
    }

    for (let sign = -1; sign <= 1; sign += 2) {
        action(me.angle, sign, 0, false, 0, 0);
        action(me.angle + 0.65, sign, 0, false, 0, 0);
        action(me.angle - 0.65, sign, 0, false, 0, 0);
        action(me.angle + 1.32, sign, 0, false, 0, 0);
        action(me.angle - 1.32, sign, 0, false, 0, 0);
        action(me.angle, sign, 0, false, 1, 0);
        action(me.angle, sign, 0, false, -1, 0);

        if (inside || nearestTime < 0.5) {
            action(me.angle, sign * 0.56, 0, false, 1, 0);
            action(me.angle, sign * 0.56, 0, false, -1, 0);
            action(me.angle, sign, 0, false, 0,
                Math.max(3, Math.floor(steps * 0.45)));
        }
    }

    if (goalDist > 2) {
        travel(goalAngle, 1, 0, true);
        travel(goalAngle + 0.32, 1, 0, false);
        travel(goalAngle - 0.32, 1, 0, false);
        travel(goalAngle, 0.62, 0, true);

        const da = Math.abs(wrap(goalAngle - me.angle));
        if (Math.min(da, PI - da) > 0.61 || escaping)
            travel(goalAngle, 1, 2, true);
    }

    const inward = Math.atan2(hy - me.y, hx - me.x);

    if (active && hDist < hr + 125) {
        travel(inward, 1, 0, false);
        travel(inward + 0.65, 1, 0, false);
        travel(inward - 0.65, 1, 0, false);
        travel(inward + 1.22, 1, 0, false);
        travel(inward - 1.22, 1, 0, false);
        travel(inward + PI / 2, 0.66, 0, false);
        travel(inward - PI / 2, 0.66, 0, false);
    }

    if (focus && focus.los) {
        const a = Math.atan2(focus.dy, focus.dx);

        travel(a + PI / 2, 1, 0, false);
        travel(a - PI / 2, 1, 0, false);
        travel(a + PI * 0.68, 1, 0, false);
        travel(a - PI * 0.68, 1, 0, false);

        if (focus.d < 170) {
            travel(a + PI, 1, 0, false);
            travel(a + PI / 2, 0.65, 0, false);
            travel(a - PI / 2, 0.65, 0, false);
        }
    }

    if (dodgeAngle !== null) {
        travel(dodgeAngle, 1, 0, false);
        travel(dodgeAngle + PI, 1, 0, false);
        travel(dodgeAngle, 1, 2, false);
        travel(dodgeAngle + PI, 1, 2, false);
    }

    if (escaping) {
        action(me.angle + m.escapeTurn * 1.1,
            m.escapeDrive, 0, false, 0, 0);
        action(me.angle - m.escapeTurn * 1.1,
            m.escapeDrive, 0, false, 0, 0);
    }

    if (inside || drill || nearestTime < 0.48 || goalDist < 13) {
        action(me.angle, 0, 0, false, 0, 0);
        action(goalAngle, 0, 0, false, 0, 0);
    }

    const nearbyAllies = allies.filter(a => dist(a, me) < 160);
    const localFoes = foes.filter(f => f.d < 450);
    const nearUseful = useful.filter(q => q.d < pickupR + V * boost * horizon + 8);
    const nearAvoid = avoidItems.filter(p =>
        dist(p, me) < pickupR + V * boost * horizon + 8);

    function localRisk(x, y, t) {
        const future = Math.min(0.32, t) * 0.76;
        let risk = 0, exposed = 0;

        for (const f of localFoes) {
            const ex = f.e.x + f.vx * future;
            const ey = f.e.y + f.vy * future;
            const dx = x - ex, dy = y - ey;
            const d = len(dx, dy);

            if (d < rad + f.er + 6)
                risk += (rad + f.er + 6 - d) * 2.2;

            if (d > 390 || !visible(x, y, ex, ey)) continue;

            exposed++;
            const aimed = Math.abs(wrap(
                Math.atan2(dy, dx) - f.e.turretAngle
            )) < 0.34;

            let danger = Math.max(0, 345 - d) / 58;
            if (d < 130) danger += (130 - d) * 0.14;
            if (d < 75) danger += (75 - d) * 0.28;
            if (f.e.rapid > 0) danger *= 1.45;
            if (aimed && f.e.cooldown < t + 0.13) danger *= 1.45;

            if (!f.e.shield && f.e.hp <= damage &&
                cooldown < 0.13 && d < 120)
                danger *= 0.55;

            risk += danger;
        }

        risk += Math.max(0, exposed - 1) * 6.2;

        for (const a of nearbyAllies) {
            const ax = a.x + (a.vx || 0) * future * 0.8;
            const ay = a.y + (a.vy || 0) * future * 0.8;
            const d = len(x - ax, y - ay);
            const contact = rad + (a.radius || 18);

            if (d < contact + 7)
                risk += (contact + 7 - d) * (urgent ? 0.75 : 1.28);
        }

        return risk * (fragile ? 1.28 : me.shield ? 0.73 : 1) *
            (urgent && !inside ? 0.48 : 1);
    }

    const risks = new Array(threatCount).fill(0);
    const earlyStep = Math.min(4, Math.floor(steps / 2) - 1);
    const midStep = Math.floor(steps / 2);

    const navWeight = mustEnter ? (urgent ? 1.62 : 1.3) :
        fetching ? 1.36 : handoff ? 1.04 :
        inside ? 0.39 : goalDist > 40 ? 0.94 : 0.55;

    let bestValue = -Infinity, bestMove = 0, bestTurn = 0;

    for (const ac of actions) {
        let x = me.x, y = me.y, a = me.angle;
        let firstMove = 0, firstTurn = 0;
        let score = 0, loss = 0, saving = 0;
        let blocked = 0, earlyBlocked = 0;
        let earlyProgress = 0, earlyDistance = 0;
        let traveled = 0, closest = goalDist;
        let lateral = 0, earlyLateral = 0;
        let pickupValue = 0, waste = false;
        let enteredAt = inside ? 0 : Infinity;
        let outTime = 0, maxOut = 0;
        let earlyHill = hDist;
        let minHill = hDist;

        risks.fill(0);

        for (let k = 0; k < steps; k++) {
            const oldX = x, oldY = y;
            const t = (k + 1) * step;
            let heading = ac.heading;
            let drive = k < ac.wait ? 0 : ac.drive;

            if (ac.flip && k >= ac.flip) drive = -drive;

            if (ac.follow) {
                const d = len(guide.x - x, guide.y - y);

                if (d < 2.5) {
                    drive = 0;
                    heading = a;
                } else {
                    heading = Math.atan2(guide.y - y, guide.x - x);
                    if (ac.drive < 0) heading += PI;
                    const error = Math.abs(wrap(heading - a));

                    if (error > 1.14) drive *= 0.27;
                    else if (error > 0.72) drive *= 0.64;

                    if (d < V * step)
                        drive *= d / Math.max(1, V * step);
                }
            }

            const delta = wrap(heading - a);
            const da = ac.spin
                ? ac.spin * chassis * step
                : clamp(delta, -chassis * step, chassis * step);

            if (k === 0) {
                firstMove = drive;
                firstTurn = ac.spin || clamp(delta / (chassis * dt), -1, 1);
            }

            const mid = a + da * 0.66;
            a = wrap(a + da);

            const sc = terrain(x, y);
            const travelD = drive * V * sc * step;
            const dx = Math.cos(mid) * travelD;
            const dy = Math.sin(mid) * travelD;

            if (drive !== 0) {
                if (fits(x + dx, y + dy, rad)) {
                    x += dx;
                    y += dy;
                } else {
                    if (fits(x + dx, y, rad)) x += dx;
                    if (fits(x, y + dy, rad)) y += dy;
                }
            }

            const tx = x - oldX, ty = y - oldY;
            const actual = len(tx, ty);
            const lost = Math.max(0, Math.abs(travelD) - actual);
            traveled += actual;
            blocked += lost;
            if (k <= earlyStep) earlyBlocked += lost;

            for (const b of slices[k]) {
                const rx = b.x - oldX, ry = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const u = clamp(-(rx * vx + ry * vy) /
                    Math.max(0.0001, vx * vx + vy * vy), b.lo, b.hi);
                const d2 = sq(rx + vx * u) + sq(ry + vy * u);
                const hit = rad + br + b.extra;

                if (d2 > sq(hit + 14)) continue;

                const d = Math.sqrt(d2);
                let penalty;

                if (b.virtual) {
                    penalty = Math.max(0, hit + 9 - d) * 1.35;
                    if (d < hit) penalty += 12;
                } else {
                    penalty = Math.max(0, hit + 14 - d) * 1.18;
                    penalty += Math.max(0, hit + 5 - d) * 8.1;
                    if (d < hit) penalty += 390;
                }

                penalty *= b.weight * (1 - 0.24 * (k + u) / steps);

                if (penalty > risks[b.id]) {
                    loss += penalty - risks[b.id];
                    risks[b.id] = penalty;
                }

                if (me.shield && !b.virtual && d < hit)
                    saving = Math.max(saving, Math.min(390, penalty * 0.81));
            }

            const hd = len(x - hx, y - hy);
            minHill = Math.min(minHill, hd);

            if (active) {
                if (hd <= hr) {
                    enteredAt = Math.min(enteredAt, t);

                    if (!handoff) {
                        score += step * (sole ? 50 : 19);
                        if (hd > hr - 5) score -= step * (hd - hr + 5) * 2.6;
                    }
                } else {
                    outTime += step;
                    maxOut = Math.max(maxOut, hd - hr);

                    if (hold) {
                        score -= step * (sole ? 185 : 88);
                        score -= Math.min(50, hd - hr) * step * 2.3;
                    }
                }

                if (k === earlyStep) earlyHill = hd;
            }

            if (zActive) {
                const z = zoneMargin(x, y, t);
                if (z < 25) score -= (25 - z) * step * 0.9;
                if (z < 0) score -= step *
                    (M.zoneDamagePerSec ?? K.zoneDamagePerSec ?? 14) * 10;
            }

            if (sc < 1) score -= step * 8;

            if (k === earlyStep || k === midStep || k === steps - 1)
                score -= localRisk(x, y, t) * 0.49;

            const gd = len(guide.x - x, guide.y - y);
            closest = Math.min(closest, gd);

            if (k === earlyStep) {
                earlyProgress = goalDist - gd;
                earlyDistance = len(x - me.x, y - me.y);
            }

            if (focus && focus.los && focus.d > 1) {
                const lat = (tx * focus.dy - ty * focus.dx) / focus.d;
                lateral += Math.abs(lat);
                if (k <= earlyStep) earlyLateral += lat;
            }

            for (const f of ready) {
                const release = Math.max(0, f.e.cooldown || 0);
                if (t < release - 0.08 || t > release + 0.22) continue;

                const lat = Math.abs(tx * f.dy - ty * f.dx) /
                    Math.max(1, f.d);

                score += lat * (f.d < 155 ? 0.63 : 0.32) /
                    Math.max(1, ready.length);
            }

            if ((k & 1) === 0 || k === steps - 1) {
                for (const q of nearUseful) {
                    if (len(x - q.p.x, y - q.p.y) <= pickupR) {
                        let gain = q.gain * 0.72;

                        if (hold && hd > hr) gain = 0;
                        if (urgent && hd > hr && !inside) gain *= 0.33;

                        pickupValue = Math.max(pickupValue,
                            gain * (1 - 0.15 * k / steps));
                    }
                }

                for (const p of nearAvoid) {
                    if (len(x - p.x, y - p.y) <= pickupR + 1)
                        waste = true;
                }
            }
        }

        const gd = len(guide.x - x, guide.y - y);
        const net = len(x - me.x, y - me.y);
        const hd = len(x - hx, y - hy);

        score += navWeight * (
            0.67 * (goalDist - gd) + 0.33 * (goalDist - closest)
        );

        score += earlyProgress * (mustEnter ? 0.62 : fetching ? 0.55 : 0.27);
        score -= blocked * 0.72 + earlyBlocked * 0.64;
        score += pickupValue;
        if (waste) score -= urgent ? 32 : 114;

        if (active && mustEnter) {
            const directApproach = goalDist > 1 && hDist > 1 &&
                ((guide.x - me.x) * (hx - me.x) +
                 (guide.y - me.y) * (hy - me.y)) /
                (goalDist * hDist) > 0.25;

            if (directApproach) {
                score += (hDist - hd) * (urgent ? 0.55 : 0.27);
                score += (hDist - earlyHill) * 0.23;
            }

            if (enteredAt < Infinity) {
                score += (urgent ? 152 : 86) *
                    (1 - enteredAt / horizon * 0.55);
                if (hd <= hr - 3) score += 38;
            } else if (hDist <= hr + 65) {
                score += (hDist - minHill) * 0.36;
            }
        }

        if (hold && maxOut > 0) {
            score -= Math.min(125, maxOut * 3.3 + 12);
            if (sole && hd > hr) score -= 65;
            if (finish && sole) score -= outTime * 240;
        }

        if (active && inside && !handoff && hd <= hr - 5) {
            score += 17;
            if (hd > hr * 0.38 && hd < hr - 9) score += 6;
        }

        if (focus && focus.los && focus.d > 1) {
            const cross = Math.abs(
                (x - me.x) * focus.dy - (y - me.y) * focus.dx
            ) / focus.d;

            const mobility = mustEnter ? 0.42 :
                fetching ? 0.55 : 1;

            score += mobility * (
                lateral * 0.16 + cross * 0.22 + Math.abs(earlyLateral) * 0.28
            );

            if (focus.d < 255) {
                score += Math.min(65, traveled) * 0.10;

                if (earlyDistance < 5 && nearestTime > 0.25 && !drill)
                    score -= 9;
                if (traveled < 11 && !drill) score -= 14;
            }

            if (earlyLateral * m.orbit > 0 && nearestTime > 0.32)
                score += 3.8;

            if (focus.d < 145 && !mustEnter) {
                const ex = focus.e.x + focus.vx * 0.23;
                const ey = focus.e.y + focus.vy * 0.23;
                const after = len(x - ex, y - ey);
                const preferred = fragile ? 150 : 112;

                const gain = Math.abs(focus.d - preferred) -
                    Math.abs(after - preferred);
                score += clamp(gain, -60, 60) * 0.26;
            }
        }

        if (red && inside && cooldown < 0.42) {
            if (visible(x, y, red.x, red.y)) score += 15;
        }

        if (mustEnter && goalDist > 24 && net < 6 && !drill)
            score -= 26;

        if (mustEnter && goalDist > 32 && earlyProgress < 1 &&
            !escaping && !drill) score -= 12;

        if (escaping) {
            score += earlyDistance * 1.5;
            if (firstMove * m.escapeDrive > 0) score += 16;
            if (firstTurn * m.escapeTurn > 0.5) score += 5;
            if (net < 12) score -= 28;
        }

        if (firstMove * m.drive < 0 && !escaping && nearestTime > 0.30) {
            const since = tick - m.swapped;
            score -= since < 10 ? 22 : since < 18 ? 10 : 3;
        }

        if (Math.abs(firstMove) < 0.1 &&
            nearestTime > 0.32 && !drill && goalDist > 18)
            score -= 8;

        if (Math.abs(firstTurn) > 0.8) score -= 0.24;

        const emergencyContest = enemyOwns && enemyWinSec < 0.85 &&
            enteredAt < Infinity && me.hp > damage;

        score -= Math.max(0, loss - saving) *
            (emergencyContest ? 0.58 : 1);

        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    // 对炮塔本帧实际可达角度复核，避免转炮途中提前打墙。
    function verify(q, x, y, a) {
        const ux = Math.cos(a), uy = Math.sin(a);

        if (q.hole) {
            const d = cast(x, y, ux, uy, q.d + 14);
            return hitAxis === 0 && hitCell === q.cell &&
                d >= muzzle - 4 && Math.abs(d - q.d) < 14;
        }

        const dx = q.tx - x, dy = q.ty - y;
        const along = dx * ux + dy * uy;
        const miss = Math.abs(dx * uy - dy * ux);
        const hit = q.f.er + br;

        if (along <= 0 || miss > hit * (q.face ? 0.70 : 0.91))
            return false;

        const front = along - Math.sqrt(Math.max(0, hit * hit - miss * miss));

        if (front > range) return false;

        if (q.face) {
            return clearBank(x, y, ux, uy, q.face,
                Math.max(front + 0.7, along - hit * 0.67));
        }

        cast(x, y, ux, uy, Math.max(muzzle, front + 0.8));
        return hitAxis === -1;
    }

    let fire = false;

    if (shot && cooldown <= dt * 1.05) {
        const delta = wrap(aimAngle - me.turretAngle);
        const reachable = me.turretAngle +
            clamp(delta, -turret * dt, turret * dt);
        const er = shot.f ? shot.f.er : rad;
        const accuracy = shot.hole ? 0.58 :
            shot.face ? 0.43 : shot.d < 110 ? 0.76 : 0.56;
        const tolerance = Math.asin(Math.min(0.95,
            (er + br) * accuracy / Math.max(1, shot.d)));

        if (Math.abs(delta) <= tolerance + turret * dt * 0.90) {
            const a = me.angle + bestTurn * chassis * dt;
            const d = bestMove * V * terrain(me.x, me.y) * dt;
            const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
            let x = me.x, y = me.y;

            if (fits(x + dx, y + dy, rad)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, rad)) x += dx;
                if (fits(x, y + dy, rad)) y += dy;
            }

            fire = verify(shot, me.x, me.y, reachable) &&
                verify(shot, x, y, reachable);

            // 近处即将出现高价值目标时，避免把装填浪费在远射上。
            if (fire && shot.f && !shot.f.inHill &&
                shot.d > 470 && shot.f.v > 32 &&
                foes.some(f => f.hd < hr + 40 && f.d < 230 &&
                    !f.los && f.e.hp <= damage * 2))
                fire = false;
        }
    }

    if (Math.abs(bestMove) > 0.2) {
        const sign = bestMove > 0 ? 1 : -1;
        if (m.drive && sign !== m.drive) m.swapped = tick;
        m.drive = sign;
    }

    m.lastX = me.x;
    m.lastY = me.y;
    m.lastMove = bestMove;
    m.lastIn = inside;

    // 只发约定暗号。重复消息限频，换点和紧急断分优先。
    let say;
    const elapsedSay = tick - m.lastSay;

    function available(word, seconds) {
        return tick - (m.sent[word] ?? -10000) >= Math.ceil(seconds / dt);
    }

    const needTop = active && (
        (inside && low && !covered && allies.length > 0) ||
        (relieving && !inside && allyNeedsHelp)
    );

    const shiftId = h.nextShiftTick != null
        ? h.nextShiftTick : Math.floor(tick * dt / shiftSec);

    const newTarget = red && m.lastRed !== String(red.id);

    if (active && elapsedSay >= Math.ceil(0.32 / dt)) {
        if (enemyOwns && available("断", 1.15)) {
            say = "断";
        } else if (shifting && m.lastShift !== shiftId &&
            shiftLeft > 0 && available("转", 2.5)) {
            say = "转";
            m.lastShift = shiftId;
        } else if (needTop && available("顶", 1.6)) {
            say = "顶";
        } else if (red && (newTarget || available("红", 2.15)) &&
            available("红", 0.62)) {
            say = "红";
            m.lastRed = String(red.id);
        }
    }

    if (!red) m.lastRed = "";

    if (say) {
        m.sent[say] = tick;
        m.lastSay = tick;
    }

    return {
        move: clamp(bestMove, -1, 1),
        turn: clamp(bestTurn, -1, 1),
        aimAngle: wrap(aimAngle),
        fire: !!fire,
        ...(say ? {say} : {})
    };
}
```