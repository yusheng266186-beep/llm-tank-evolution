## 复盘与思考

四局全胜，87.57 分，10 杀零阵亡。上轮说要借钢墙试试准头，这招值得留。

276 发炮弹命中 78 发，其中 **17 发是反弹命中，贡献了 190 点伤害，占总伤害的 19.85%**。不过裁判没给出反弹开火总数，暂时算不出反弹命中率。

这版重点改火控的计算开销。上轮平均每帧 2.10ms，峰值却到了 20.89ms，超过 16ms 限时，累计超时 5 次。旧版装填期间也在逐帧遍历反射平面，恰好撞上全图寻路更新时，计算量会集中起来。这是我对超时原因的猜测，还缺逐帧耗时记录。

下一轮做三处调整。

- 装填前半段跟踪已有目标，临近开火再完整搜索直射和反弹路线。记录钢墙实际覆盖范围，提前排除落在墙外的反射点。
- 把全图危险度评估拆到多帧完成，最短路改用二叉堆，保留原来的走位评分和逐帧躲弹。
- 开火前按炮塔本帧能够转到的角度复查弹道，减少瞄准线已经过墙角、实际炮口还差一点的空射。

下一轮优先看超时次数、峰值耗时和反弹伤害，再对照命中率与总输出。目标是消掉超时，同时保住借墙打人的收益。圈外总共只掉了 2.57 血，暂时不动进圈策略。

## 战术笔记

第 1 轮，FFA，4 局全胜，排名第 1，87.57 分，10 杀零阵亡。

| 地图 | 存活秒数 | 击杀 | 伤害 | 命中率 | 终局血量 |
|---|---:|---:|---:|---:|---:|
| 十字要塞 | 57.27 | 2 | 186 | 20.83% | 100 |
| 砖墙迷宫 | 59.85 | 3 | 312 | 37.50% | 41.43 |
| 空旷狙击场 | 60.70 | 2 | 256 | 27.78% | 86 |
| 四象限据点 | 59.15 | 3 | 203.4 | 27.94% | 100 |

- 射击 276 发，命中 78 发，命中率 28.26%。总伤害 957.4，平均交战距离 185.38px。
- 反弹命中 17 发，伤害 190。占全部命中的 21.79%，反弹射击总数未知。继续保留镜像截击和两段弹道验证。
- 总受伤 128.57，其中炮弹伤害 126，圈伤 2.57。约 50px 的战略圈线余量继续沿用，尚不能单独证明它减少了多少次被迫穿越火线。
- 拾取维修包 2 次、护盾 2 次、极速 1 次。满血不抢维修包，残血优先计算维修收益。
- 卡墙率 0.06%，泥地占比 1.29%。原有倒车、圆形碰撞预测和脱困逻辑有效，尽量少改。
- Sol 和 Helium 各被我击毁两次。Sol 对我造成 70 点伤害，占全部炮弹伤害的 55.56%。他四局拿了 10 杀、拾取 9 次，近距离装填预警要保留。
- 砖墙迷宫终局仅剩 41.43 血，是血量最紧的一局。十字要塞命中率最低，留意墙角射击。
- 平均耗时 2.10ms，峰值 20.89ms，超时 5 次，无报错。下一版分帧计算战略地图，装填期间减少完整反弹搜索。验证重点为超时、峰值耗时、反弹伤害、总伤害和命中率。
- 基准车速 105、弹速 360、伤害 14、冷却 0.82 秒。满血需 8 发普通炮弹击毁，优先收掉无盾且一炮可击毁的目标。实际计算始终读取当局规则。

## 赛后发言

四局全拿，钢墙记一功。Sol，两回决赛圈都碰上了，下轮还约啊。

```javascript
function think(state, memory) {
    "use strict";

    const s = state, m = memory, me = s.self;
    const A = s.arena, G = A.grid, T = A.tileSize;
    const C = A.cols, R = A.rows, N = C * R;
    const W = A.width, H = A.height, tile = A.tiles;
    const K = s.constants || {}, M = s.modeConfig || {};
    const rules = s.rules, zone = s.zone, tick = s.tick;
    const dt = s.dt || K.dt || 1 / 60;
    const PI = Math.PI, TAU = PI * 2;
    const speed = rules.tankSpeed;
    const bs = rules.bulletSpeed;
    const damage = rules.damage;
    const rad = me.radius || K.tankRadius || 18;
    const br = K.bulletRadius ?? 3;
    const muzzle = rad + br - (K.muzzleInset ?? 1);
    const life = K.bulletLifeSec ?? 5;
    const range = muzzle + bs * life;
    const chassis = K.chassisTurnRate || 3.8;
    const turret = K.turretTurnRate || 6.5;
    const mud = M.mudSpeedScale ?? tile.mudSpeedScale ?? 0.55;
    const boost = tile.boostSpeedScale ?? 1.45;
    const shrink = zone && zone.active && rules.shrinking
        ? (M.zoneShrinkRate ?? K.zoneShrinkRate ?? 10) : 0;
    const zoneDamage = M.zoneDamagePerSec ?? K.zoneDamagePerSec ?? 14;
    const minZone = K.zoneMinRadius ?? 55;
    const pickupR = rad + (K.pickupRadius ?? 12);
    const leftTime = s.scenario && s.scenario.timeLeftSec != null
        ? s.scenario.timeLeftSec : 999;
    const enemies = s.enemies || [];
    const pickups = s.pickups || [];
    const bullets = s.bullets || [];

    const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
    const sq = x => x * x;
    const len = (x, y) => Math.sqrt(x * x + y * y);

    function wrap(a) {
        a %= TAU;
        if (a > PI) a -= TAU;
        if (a < -PI) a += TAU;
        return a;
    }

    function solid(v) {
        return v === tile.steel || v === tile.brick;
    }

    function cell(x, y) {
        return clamp(Math.floor(y / T), 0, R - 1) * C
             + clamp(Math.floor(x / T), 0, C - 1);
    }

    function margin(x, y, future) {
        if (!zone || !zone.active) return 10000;
        return Math.max(minZone,
            zone.radius - shrink * Math.min(leftTime, future))
            - len(x - zone.x, y - zone.y);
    }

    const reset = !m.ready || tick === 0 ||
        m.version !== s.rulesVersion;

    if (reset) {
        m.ready = true;
        m.version = s.rulesVersion;
        m.mapKey = null;
        m.history = {};
        m.path = [];
        m.goal = -1;
        m.job = null;
        m.nextPlan = 0;
        m.pickupKey = "";
        m.target = null;
        m.lock = null;
        m.nextScan = 0;
        m.lastX = me.x;
        m.lastY = me.y;
        m.lastDrive = 0;
        m.lastHP = me.hp;
        m.stuck = 0;
        m.escapeUntil = -1;
        m.escapeSign = 1;
        m.lastKills = me.kills || 0;
        m.lastSay = -1000;
    }

    // 地形改变时重建通行表、墙体和反射面。
    let mapKey = "";
    for (let y = 0; y < R; y++) mapKey += G[y].join("") + "/";

    if (mapKey !== m.mapKey) {
        m.mapKey = mapKey;
        m.path = [];
        m.job = null;
        m.goal = -1;
        m.nextPlan = 0;
        m.nextScan = 0;
        m.lock = null;
        m.pass = new Array(N);
        m.scale = new Array(N);
        m.cx = new Array(N);
        m.cy = new Array(N);
        m.walls = [];
        m.faces = [];

        const faceMap = {};

        function face(axis, p, side, lo, hi) {
            const key = axis + "/" + p + "/" + side;
            let f = faceMap[key];
            if (!f) {
                f = [axis, p, side, lo, hi, []];
                faceMap[key] = f;
                m.faces.push(f);
            }
            f[3] = Math.min(f[3], lo);
            f[4] = Math.max(f[4], hi);
            f[5].push([lo, hi]);
        }

        face(1, br, 1, br, H - br);
        face(1, W - br, -1, br, H - br);
        face(2, br, 1, br, W - br);
        face(2, H - br, -1, br, W - br);

        for (let y = 0; y < R; y++) {
            for (let x = 0; x < C; x++) {
                const i = y * C + x, v = G[y][x];
                m.pass[i] = !solid(v);
                m.scale[i] = v === tile.mud ? mud :
                    v === tile.boost ? boost : 1;
                m.cx[i] = (x + 0.5) * T;
                m.cy[i] = (y + 0.5) * T;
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
                m.walls.push([a, b, c, d, steel]);

                if (steel) {
                    face(1, a, -1, b, d);
                    face(1, c, 1, b, d);
                    face(2, b, -1, a, c);
                    face(2, d, 1, a, c);
                }
                x = end;
            }
        }

        for (let i = 0; i < m.faces.length; i++) {
            const f = m.faces[i];
            const spans = f[5].sort((a, b) => a[0] - b[0]);
            const merged = [];
            for (let j = 0; j < spans.length; j++) {
                const p = spans[j], q = merged[merged.length - 1];
                if (q && p[0] <= q[1] + 0.01) {
                    q[1] = Math.max(q[1], p[1]);
                } else {
                    merged.push([p[0], p[1]]);
                }
            }
            f[5] = merged;
        }
    }

    const pass = m.pass, scales = m.scale;
    const cx = m.cx, cy = m.cy, walls = m.walls;

    function terrain(x, y) {
        return scales[cell(x, y)];
    }

    function fits(x, y, r) {
        if (x < r || y < r || x > W - r || y > H - r) return false;
        const x0 = Math.max(0, Math.floor((x - r) / T));
        const y0 = Math.max(0, Math.floor((y - r) / T));
        const x1 = Math.min(C - 1, Math.floor((x + r) / T));
        const y1 = Math.min(R - 1, Math.floor((y + r) / T));

        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                if (pass[j * C + i]) continue;
                const dx = x - clamp(x, i * T, (i + 1) * T);
                const dy = y - clamp(y, j * T, (j + 1) * T);
                if (dx * dx + dy * dy < r * r - 0.01) return false;
            }
        }
        return true;
    }

    function canDrive(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.max(1, Math.ceil(len(dx, dy) / 7));
        for (let i = 1; i <= n; i++) {
            if (!fits(x + dx * i / n, y + dy * i / n, rad - 0.1))
                return false;
        }
        return true;
    }

    function visible(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 15);
        for (let i = 1; i < n; i++) {
            const ix = Math.floor((x + dx * i / n) / T);
            const iy = Math.floor((y + dy * i / n) / T);
            if (ix < 0 || iy < 0 || ix >= C || iy >= R ||
                !pass[iy * C + ix]) return false;
        }
        return true;
    }

    // -1 无阻挡，0 砖墙，1 竖直钢面，2 水平钢面。
    let hitAxis = -1;

    function cast(x, y, ux, uy, limit) {
        let best = limit, axis = -1;
        const ix = Math.abs(ux) > 1e-10 ? 1 / ux : 0;
        const iy = Math.abs(uy) > 1e-10 ? 1 / uy : 0;

        if (ix) {
            const t = ((ux > 0 ? W - br : br) - x) * ix;
            if (t >= -0.01 && t < best) {
                best = Math.max(0, t);
                axis = 1;
            }
        }
        if (iy) {
            const t = ((uy > 0 ? H - br : br) - y) * iy;
            if (t >= -0.01 && t < best) {
                best = Math.max(0, t);
                axis = 2;
            }
        }

        for (let i = 0; i < walls.length; i++) {
            const a = walls[i];
            let ax = -1e9, bx = 1e9, ay = -1e9, by = 1e9;
            if (ix) {
                ax = ((ux > 0 ? a[0] : a[2]) - x) * ix;
                bx = ((ux > 0 ? a[2] : a[0]) - x) * ix;
                if (ax >= best || bx < -0.01) continue;
            } else if (x < a[0] || x > a[2]) continue;

            if (iy) {
                ay = ((uy > 0 ? a[1] : a[3]) - y) * iy;
                by = ((uy > 0 ? a[3] : a[1]) - y) * iy;
                if (ay >= best || by < -0.01) continue;
            } else if (y < a[1] || y > a[3]) continue;

            const enter = Math.max(ax, ay);
            if (enter < -0.02 || enter > Math.min(bx, by) ||
                enter >= best) continue;
            best = Math.max(0, enter);
            axis = a[4] ? (ax > ay ? 1 : 2) : 0;
        }

        hitAxis = axis;
        return best;
    }

    // 以实际位移为主，估计速度、转向及运动稳定性。
    const foes = [];
    let leading = true;

    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const id = "_" + e.id, old = m.history[id];
        let vx = Number.isFinite(e.vx) ? e.vx : 0;
        let vy = Number.isFinite(e.vy) ? e.vy : 0;
        let omega = 0, unstable = 0;

        if (old && tick > old.tick && tick - old.tick <= 4) {
            const elapsed = (tick - old.tick) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;
            if (len(ox, oy) <= speed * boost * 1.35 + 8) {
                vx = 0.8 * ox + 0.2 * vx;
                vy = 0.8 * oy + 0.2 * vy;
            }

            const v = len(vx, vy), ov = len(old.vx, old.vy);
            const change = len(vx - old.vx, vy - old.vy);

            if (v > 20 && ov > 20 && vx * old.vx + vy * old.vy > 0) {
                const da = wrap(Math.atan2(vy, vx) -
                                Math.atan2(old.vy, old.vx));
                omega = 0.72 * old.omega +
                    0.28 * clamp(da / elapsed, -chassis, chassis);
            }

            unstable = 0.84 * old.unstable +
                0.16 * Math.min(1, change / 35);

            if (change < speed * 0.7 && v > 3) {
                vx = 0.68 * vx + 0.32 * old.vx;
                vy = 0.68 * vy + 0.32 * old.vy;
            }
        }

        const v = len(vx, vy);
        if (v > speed * boost * 1.2) {
            vx *= speed * boost / v;
            vy *= speed * boost / v;
        }

        m.history[id] = {x: e.x, y: e.y, vx, vy, omega, unstable, tick};

        const dx = e.x - me.x, dy = e.y - me.y;
        const d = len(dx, dy);
        let los = false;
        if (d > 0.01) {
            cast(me.x, me.y, dx / d, dy / d,
                 Math.max(0, d - (e.radius || rad)));
            los = hitAxis === -1;
        }

        foes.push({
            e, dx, dy, d, vx, vy, omega, unstable, los,
            v: len(vx, vy), pred: null
        });

        if ((e.kills || 0) > (me.kills || 0) ||
            ((e.kills || 0) === (me.kills || 0) && e.hp >= me.hp)) {
            leading = false;
        }
    }

    foes.sort((a, b) => a.d - b.d);
    const nearest = foes[0] || null;
    const nearestDist = nearest ? nearest.d : Infinity;
    const duel = foes.length <= 2;
    const fragile = me.hp <= damage * 2 && !me.shield;
    const mustFight = leftTime < 13 && !leading;
    const protectLead = leftTime < 16 && leading;

    const moved = len(me.x - m.lastX, me.y - m.lastY);
    if (Math.abs(m.lastDrive) > 0.55 && moved < speed * dt * 0.16)
        m.stuck++;
    else m.stuck = Math.max(0, m.stuck - 2);

    if (m.stuck >= 10) {
        m.stuck = 0;
        m.escapeUntil = tick + 22;
        m.escapeSign = m.lastDrive > 0 ? -1 : 1;
        m.nextPlan = 0;
    }
    const escaping = tick < m.escapeUntil;

    // 战略规划。每帧只评估约五分之一的地图。
    let pickupKey = "";
    for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        pickupKey += p.type + "/" + p.x + "/" + p.y + "|";
    }

    if (m.pickupKey !== pickupKey ||
        Math.abs(m.lastHP - me.hp) >= damage * 0.8) {
        m.pickupKey = pickupKey;
        m.nextPlan = 0;
    }
    m.lastHP = me.hp;

    function startPlan() {
        const snapshot = [];
        for (let i = 0; i < foes.length; i++) {
            const e = foes[i].e;
            snapshot.push({
                x: e.x, y: e.y, hp: e.hp,
                rapid: e.rapid, shield: e.shield
            });
        }
        m.job = {
            i: 0, at: tick, x: me.x, y: me.y,
            foes: snapshot,
            cost: new Array(N),
            value: new Array(N),
            aggression: mustFight ? 95 : protectLead ? 8 :
                duel ? 59 : fragile ? 19 : 33,
            caution: fragile ? 47 : me.shield ? 25 : 33
        };
    }

    function evaluateBatch(job) {
        const end = Math.min(N, job.i + Math.ceil(N / 5));
        const fs = job.foes;

        for (let i = job.i; i < end; i++) {
            if (!pass[i]) {
                job.cost[i] = 10000;
                job.value[i] = -10000;
                continue;
            }

            const x = cx[i], y = cy[i];
            const col = i % C, row = Math.floor(i / C);
            const travel = len(x - job.x, y - job.y);
            const z = margin(x, y, 2.2 + travel / speed);
            let heat = 0, opportunity = 0, exposed = 0;
            let crowd = 0, exits = 0;

            if (col > 0 && pass[i - 1]) exits++;
            if (col + 1 < C && pass[i + 1]) exits++;
            if (row > 0 && pass[i - C]) exits++;
            if (row + 1 < R && pass[i + C]) exits++;

            for (let j = 0; j < fs.length; j++) {
                const e = fs[j];
                const d2 = sq(e.x - x) + sq(e.y - y);
                if (d2 > (fs.length <= 2 ? 670 * 670 : 620 * 620))
                    continue;
                const d = Math.sqrt(d2);
                if (d < 155) crowd += (155 - d) / 95;
                if (!visible(x, y, e.x, e.y)) continue;

                if (d < 430) exposed++;
                let danger = Math.max(0.1, 1.45 - d / 390);
                if (d < 175) danger += (175 - d) / 85;
                if (e.rapid > 0) danger *= 1.28;
                heat += danger;

                let chance = Math.max(0, 1 - Math.abs(d - 255) / 430);
                if (e.hp <= damage && !e.shield) chance += 0.85;
                else if (e.hp <= damage * 3) chance += 0.32;
                if (e.shield) chance *= 0.78;
                opportunity = Math.max(opportunity, chance);
            }

            let score = opportunity * job.aggression
                - heat * job.caution
                - Math.max(0, exposed - 1) * 13
                - crowd * 18
                - Math.max(0, 50 - z) * 1.15
                - Math.max(0, -z) * (2 + zoneDamage / 4);

            if (exits <= 1) score -= 12;
            if (exits === 2) score -= 2;
            if (scales[i] < 1) score -= 13;
            if (scales[i] > 1) score += 4;
            if (i === m.goal) score += 4;

            if (s.hill && s.hill.active) {
                const h = s.hill;
                const arrival = travel / Math.max(1, speed);
                const remaining = h.nextShiftTick == null
                    ? 999 : (h.nextShiftTick - tick) * dt;
                if (arrival < remaining &&
                    len(x - h.x, y - h.y) <= h.radius - 5) {
                    score += 65 + Math.min(25, (remaining - arrival) * 3);
                }
            }

            job.cost[i] = (1 + heat * 0.24 + crowd * 0.4 +
                Math.max(0, 25 - z) * 0.012) / scales[i];
            job.value[i] = score;
        }

        job.i = end;
    }

    // 二叉堆 Dijkstra，每个格子同一时刻最多在堆中出现一次。
    function finishPlan(job) {
        const start = cell(me.x, me.y);
        const dist = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const pos = new Array(N).fill(-1);
        const heap = [];
        const bonus = new Array(N).fill(0);
        const actual = {};

        for (let i = 0; i < pickups.length; i++) {
            const p = pickups[i], idx = cell(p.x, p.y);
            if (!pass[idx]) continue;

            let reward = 0;
            if (p.type === "heal") {
                const missing = me.maxHp - me.hp;
                const heal = Math.min(missing, me.maxHp * (K.healRatio ?? 0.4));
                if (missing >= 12) reward = 2.1 * heal + 8;
            } else if (p.type === "shield") {
                if (!me.shield) reward = fragile ? 65 : 43;
            } else if (p.type === "rapid") {
                if (!(me.rapid > 2)) reward = duel ? 59 : 43;
            }

            const travel = len(p.x - me.x, p.y - me.y);
            let rival = Infinity;
            for (let j = 0; j < foes.length; j++) {
                const e = foes[j].e;
                rival = Math.min(rival, len(e.x - p.x, e.y - p.y));
            }
            if (rival + 40 < travel) reward *= 0.33;
            if (margin(p.x, p.y, travel / speed) < 12) reward *= 0.15;

            if (reward > bonus[idx]) {
                bonus[idx] = reward;
                actual[idx] = p;
            }
        }

        function up(id) {
            let k = pos[id];
            if (k < 0) k = heap.length;
            while (k > 0) {
                const parent = (k - 1) >> 1;
                const p = heap[parent];
                if (dist[p] <= dist[id]) break;
                heap[k] = p;
                pos[p] = k;
                k = parent;
            }
            heap[k] = id;
            pos[id] = k;
        }

        function pop() {
            const id = heap[0], last = heap.pop();
            pos[id] = -2;
            if (heap.length) {
                let k = 0;
                while (2 * k + 1 < heap.length) {
                    let j = 2 * k + 1;
                    if (j + 1 < heap.length &&
                        dist[heap[j + 1]] < dist[heap[j]]) j++;
                    if (dist[last] <= dist[heap[j]]) break;
                    heap[k] = heap[j];
                    pos[heap[k]] = k;
                    k = j;
                }
                heap[k] = last;
                pos[last] = k;
            }
            return id;
        }

        dist[start] = 0;
        up(start);
        let best = -Infinity, goal = start;
        const travelWeight = mustFight ? 0.035 : 0.072;

        while (heap.length) {
            const i = pop();
            const col = i % C, row = Math.floor(i / C);
            const score = job.value[i] + bonus[i] - dist[i] * travelWeight;
            if (score > best) {
                best = score;
                goal = i;
            }

            for (let dy = -1; dy <= 1; dy++) {
                if (row + dy < 0 || row + dy >= R) continue;
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) || col + dx < 0 || col + dx >= C)
                        continue;
                    const j = i + dy * C + dx;
                    if (!pass[j] || pos[j] === -2) continue;
                    if (dx && dy && (!pass[i + dx] || !pass[i + dy * C]))
                        continue;

                    const step = dx && dy ? T * Math.SQRT2 : T;
                    const nd = dist[i] + step * job.cost[j];
                    if (nd + 0.001 < dist[j]) {
                        dist[j] = nd;
                        prev[j] = i;
                        up(j);
                    }
                }
            }
        }

        const path = [];
        let cur = goal;
        for (let count = 0; cur >= 0 && count < N; count++) {
            path.push({x: cx[cur], y: cy[cur]});
            if (cur === start) break;
            cur = prev[cur];
        }
        path.reverse();

        if (actual[goal] && bonus[goal] > 0) {
            const p = actual[goal];
            if (fits(p.x, p.y, rad)) {
                path[path.length - 1] = {x: p.x, y: p.y};
            }
        }

        m.path = path;
        m.goal = goal;
        m.nextPlan = Math.max(tick + 1,
            job.at + (margin(me.x, me.y, 1) < 40 ? 7 : 16));
        m.job = null;
    }

    if (!m.job && tick >= m.nextPlan) startPlan();
    if (m.job) {
        if (m.job.i < N) evaluateBatch(m.job);
        else finishPlan(m.job);
    }

    let guide = m.path[0] || {x: me.x, y: me.y};
    let guideIndex = 0;
    for (let i = m.path.length - 1; i >= 0; i--) {
        const p = m.path[i];
        if (i > 1 && len(p.x - me.x, p.y - me.y) > 235) continue;
        if (canDrive(me.x, me.y, p.x, p.y)) {
            guide = p;
            guideIndex = i;
            break;
        }
    }
    if (guideIndex > 0) m.path = m.path.slice(guideIndex);

    if (!m.path.length && zone && zone.active &&
        margin(me.x, me.y, 1.5) < 60) {
        guide = {x: zone.x, y: zone.y};
    }

    const goalDist = len(guide.x - me.x, guide.y - me.y);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);

    // 火控。预测轨迹按需延长，短距离目标无需推演数秒。
    const predStep = 0.1;
    const maxPred = Math.ceil(Math.min(2.6, life) / predStep) + 1;

    function extendPrediction(f, n) {
        const e = f.e;
        if (!f.pred) {
            f.pred = [{x: e.x, y: e.y}];
            f.pvx = f.vx;
            f.pvy = f.vy;
        }

        const points = f.pred;
        const er = e.radius || rad;
        n = Math.min(n, maxPred);

        while (points.length <= n) {
            const last = points[points.length - 1];
            let x = last.x, y = last.y;
            let vx = f.pvx, vy = f.pvy;
            const t = points.length * predStep;
            const da = f.omega * predStep * Math.exp(-4 * t);
            const co = Math.cos(da), si = Math.sin(da);
            const nvx = vx * co - vy * si;
            vy = vx * si + vy * co;
            vx = nvx;

            const damp = 1 - Math.min(0.48,
                f.unstable * 0.35 + Math.max(0, t - 0.7) * 0.21);
            const dx = vx * predStep * damp;
            const dy = vy * predStep * damp;

            if (fits(x + dx, y + dy, er - 0.2)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, er - 0.2)) x += dx;
                else vx = 0;
                if (fits(x, y + dy, er - 0.2)) y += dy;
                else vy = 0;
            }
            f.pvx = vx;
            f.pvy = vy;
            points.push({x, y});
        }
    }

    let aimX = 0, aimY = 0, aimD = 0, aimTime = 0;

    function intercept(f, ox, oy) {
        let x = f.e.x, y = f.e.y;
        for (let j = 0; j < 3; j++) {
            const d = len(x - ox, y - oy);
            const t = Math.max(0, (d - muzzle) / bs);
            const z = Math.min(maxPred - 0.001, t / predStep);
            const i = Math.floor(z), u = z - i;
            extendPrediction(f, i + 1);
            const p = f.pred[i], q = f.pred[i + 1];
            x = p.x + (q.x - p.x) * u;
            y = p.y + (q.y - p.y) * u;
        }
        aimX = x;
        aimY = y;
        aimD = len(x - ox, y - oy);
        aimTime = Math.max(0, (aimD - muzzle) / bs);
    }

    function shotValue(f, d, a, bank) {
        const e = f.e;
        const slew = Math.abs(wrap(a - me.turretAngle)) / turret;
        let value = 104 - d * 0.105 - slew * 29;
        value += (1 - e.hp / Math.max(1, e.maxHp)) * 22;
        if (e.hp <= damage && !e.shield) value += 78;
        else if (e.hp <= damage * 2 && !e.shield) value += 25;
        if (e.shield) value -= 18;
        if (e.rapid > 0) value += 5;
        if (e.id === m.target) value += 7;
        if (f.v < 12) value += 9;
        value -= f.unstable * Math.min(30, d * 0.06);
        if (bank) value -= 12 + aimTime * 5;
        if (d < 130) value += 12;
        return value;
    }

    function onFace(face, q) {
        if (q < face[3] || q > face[4]) return false;
        const spans = face[5];
        for (let i = 0; i < spans.length; i++) {
            if (q < spans[i][0]) return false;
            if (q <= spans[i][1]) return true;
        }
        return false;
    }

    // 使用实际首次碰撞确认反射平面，之后验证第二段弹道。
    function bankClear(x, y, ux, uy, axis, plane, end) {
        const component = axis === 1 ? ux : uy;
        if (Math.abs(component) < 0.1) return false;
        const first = (plane - (axis === 1 ? x : y)) / component;
        if (first <= muzzle + 0.2 || first >= end + 4) return false;

        const real = cast(x, y, ux, uy, first + 1.2);
        if (hitAxis !== axis || Math.abs(real - first) > 0.8)
            return false;

        x += ux * real;
        y += uy * real;
        if (axis === 1) ux = -ux;
        else uy = -uy;

        const rest = end - real;
        if (rest <= 0.2) return true;
        cast(x + ux * 0.15, y + uy * 0.15, ux, uy, rest - 0.15);
        return hitAxis === -1;
    }

    const cooldown = Math.max(0, me.cooldown || 0);
    const fullScan = cooldown <= 0.22 || tick >= m.nextScan ||
        !m.lock || nearestDist < 92;
    let shot = null, brickShot = null;
    let shotScore = -Infinity, fallbackScore = -Infinity;
    let fallbackAngle = me.turretAngle;
    let tracked = false;

    // 装填期间继续跟踪上一次选定的直射或镜像目标。
    if (!fullScan && m.lock) {
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i];
            if (f.e.id !== m.lock.id) continue;
            const axis = m.lock.axis, p = m.lock.p;
            const ox = axis === 1 ? 2 * p - me.x : me.x;
            const oy = axis === 2 ? 2 * p - me.y : me.y;
            intercept(f, ox, oy);
            const dx = (aimX - ox) * (axis === 1 ? -1 : 1);
            const dy = (aimY - oy) * (axis === 2 ? -1 : 1);
            fallbackAngle = Math.atan2(dy, dx);
            tracked = true;
            break;
        }
    }

    if (fullScan || !tracked) {
        m.nextScan = tick + (cooldown > 0.35 ? 6 : 3);

        for (let i = 0; i < foes.length; i++) {
            const f = foes[i];
            if (f.d > range + 150) continue;
            intercept(f, me.x, me.y);
            const d = aimD;
            if (d < 0.01 || d > range) continue;

            const ux = (aimX - me.x) / d, uy = (aimY - me.y) / d;
            const a = Math.atan2(uy, ux);
            const score = shotValue(f, d, a, false);
            const er = f.e.radius || rad;
            const wall = cast(me.x, me.y, ux, uy,
                Math.max(0, d - er * 0.72));
            const axis = hitAxis;

            const pre = score + (f.los ? 25 : 0);
            if (pre > fallbackScore) {
                fallbackScore = pre;
                fallbackAngle = a;
            }

            if (axis === -1 && score > shotScore) {
                shotScore = score;
                shot = {a, d, f, axis: 0, p: 0, brick: false};
            } else if (axis === 0 && wall > muzzle && wall < 220 &&
                       (duel || mustFight)) {
                const ix = clamp(Math.floor(
                    (me.x + ux * (wall + br + 1)) / T), 0, C - 1);
                const iy = clamp(Math.floor(
                    (me.y + uy * (wall + br + 1)) / T), 0, R - 1);
                const hp = A.durability && A.durability[iy]
                    ? A.durability[iy][ix] : 3;
                const value = score + (hp === 1 ? 12 : 0);
                if (!brickShot || value > brickShot.value) {
                    brickShot = {
                        a, d: wall, f, axis: 0, p: 0,
                        brick: true, value
                    };
                }
            }
        }

        if (rules.bounces > 0) {
            for (let i = 0; i < foes.length; i++) {
                const f = foes[i];
                if (f.d > Math.min(range, 805)) continue;
                if (i >= 7 && !duel && f.e.hp > damage) continue;

                for (let j = 0; j < m.faces.length; j++) {
                    const face = m.faces[j];
                    const axis = face[0], p = face[1], side = face[2];
                    const sc = axis === 1 ? me.x : me.y;
                    const ec = axis === 1 ? f.e.x : f.e.y;

                    if ((sc - p) * side < muzzle * 0.75) continue;
                    if ((ec - p) * side < -90) continue;

                    const ox = axis === 1 ? 2 * p - me.x : me.x;
                    const oy = axis === 2 ? 2 * p - me.y : me.y;
                    const approx = len(f.e.x - ox, f.e.y - oy);
                    if (approx > Math.min(range + 130, 870)) continue;

                    // 以目标最大可能位移扩展初筛区间。
                    const along = axis === 1 ? f.e.y : f.e.x;
                    const here = axis === 1 ? me.y : me.x;
                    const reach = speed * boost *
                        Math.min(2.6, (approx + 150) / bs);
                    if (Math.max(here, along + reach) < face[3] ||
                        Math.min(here, along - reach) > face[4]) continue;

                    intercept(f, ox, oy);
                    const d = aimD;
                    if (d < muzzle + 10 || d > Math.min(range, 820))
                        continue;

                    const targetCoord = axis === 1 ? aimX : aimY;
                    if ((targetCoord - p) * side < 3) continue;

                    const ux = (aimX - ox) / d * (axis === 1 ? -1 : 1);
                    const uy = (aimY - oy) / d * (axis === 2 ? -1 : 1);
                    const normal = axis === 1 ? ux : uy;
                    if (Math.abs(normal) < 0.11) continue;
                    const first = (p - sc) / normal;
                    if (first <= muzzle || first >= d - 5) continue;

                    const q = axis === 1
                        ? me.y + uy * first : me.x + ux * first;
                    if (!onFace(face, q)) continue;

                    const a = Math.atan2(uy, ux);
                    const score = shotValue(f, d, a, true);
                    if (score <= shotScore) continue;

                    const end = d - (f.e.radius || rad) * 0.7;
                    if (!bankClear(me.x, me.y, ux, uy, axis, p, end))
                        continue;

                    shotScore = score;
                    shot = {a, d, f, axis, p, brick: false};
                }
            }
        }

        if (!shot && brickShot && (mustFight || nearestDist < 310))
            shot = brickShot;

        if (shot) {
            m.target = shot.f.e.id;
            m.lock = {id: m.target, axis: shot.axis, p: shot.p};
        } else {
            m.lock = nearest
                ? {id: nearest.e.id, axis: 0, p: 0} : null;
        }
    }

    const aimAngle = shot ? shot.a : fallbackAngle;

    // 来弹轨迹按时间切片，保留同一炮弹的反射段编号。
    const step = dt * 3;
    const steps = clamp(Math.round(0.95 / step), 12, 25);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0, urgentAngle = null, urgentTime = Infinity;

    function addSegment(id, x, y, vx, vy, t0, t1, weight, extra) {
        if (t1 <= t0 + 1e-6) return;

        const rx = x - me.x, ry = y - me.y;
        const vv = vx * vx + vy * vy;
        const t = clamp(-(rx * vx + ry * vy) /
            Math.max(1, vv), 0, t1 - t0);
        const close = len(rx + vx * t, ry + vy * t);
        if (close > rad + br + 22 + speed * boost * t1) return;

        if (weight >= 0.9 && close < rad + br + 27 &&
            t0 + t < urgentTime) {
            urgentTime = t0 + t;
            urgentAngle = Math.atan2(vy, vx) + PI / 2;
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
                lo, hi, weight, extra
            });
        }
    }

    for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (b.owner === me.id) continue;

        let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
        const v = len(vx, vy);
        if (v < 0.01) continue;
        if (len(x - me.x, y - me.y) >
            (v + speed * boost) * horizon + rad + br + 10) continue;

        const id = threatCount++;
        let t = 0;
        let left = Math.max(0, (b.maxBounces ?? rules.bounces) -
            (b.bounces || 0));
        const weight = clamp((b.damage || damage) /
            Math.max(1, damage), 0.6, 2);

        for (let bounce = 0; bounce < 4 && t < horizon; bounce++) {
            const ux = vx / v, uy = vy / v;
            const distance = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis;
            const end = t + distance / v;

            addSegment(id, x, y, vx, vy, t, end,
                weight, bounce ? 3 : 1);

            if (axis <= 0 || left <= 0 || end >= horizon) break;

            x += ux * distance;
            y += uy * distance;
            if (axis === 1) vx = -vx;
            else vy = -vy;
            x += vx / v * 0.2;
            y += vy / v * 0.2;
            t = end + 0.2 / v;
            left--;
        }
    }

    // 对即将装填完成且炮口朝向自己的敌车预留横移空间。
    for (let i = 0; i < Math.min(5, foes.length); i++) {
        const f = foes[i], e = f.e;
        const delay = Math.max(0, e.cooldown || 0);
        if (!f.los || f.d > 310 || delay > 0.26 || f.d < 1) continue;

        const a = Math.atan2(-f.dy, -f.dx);
        const error = Math.abs(wrap(a - e.turretAngle));
        if (error > 0.24 + delay * turret) continue;

        const ux = Math.cos(a), uy = Math.sin(a);
        const x = e.x + ux * muzzle, y = e.y + uy * muzzle;
        const distance = cast(x, y, ux, uy, bs * (horizon - delay));
        addSegment(threatCount++, x, y, ux * bs, uy * bs,
            delay, delay + distance / bs, 0.105, 2);
    }

    // 短时运动候选，允许倒车、延迟起步和持续转弯。
    const actions = [], seen = {};

    function addAction(heading, drive, wait, follow, spin) {
        const key = Math.round(wrap(heading - me.angle) * 30) +
            "/" + drive + "/" + wait + "/" + (follow ? 1 : 0) +
            "/" + spin;
        if (seen[key]) return;
        seen[key] = true;
        actions.push({heading, drive, wait, follow, spin});
    }

    function travel(a, wait, follow) {
        const reverse = Math.abs(wrap(a - me.angle)) > PI / 2;
        addAction(reverse ? a + PI : a,
            reverse ? -1 : 1, wait, follow, 0);
    }

    for (let sign = -1; sign <= 1; sign += 2) {
        addAction(me.angle, sign, 0, false, 0);
        addAction(me.angle + 0.62, sign, 0, false, 0);
        addAction(me.angle - 0.62, sign, 0, false, 0);
        addAction(me.angle + 1.35, sign, 0, false, 0);
        addAction(me.angle - 1.35, sign, 0, false, 0);
        addAction(me.angle, sign, 0, false, 1);
        addAction(me.angle, sign, 0, false, -1);
    }

    travel(goalAngle, 0, true);
    if (goalDist > 12) {
        travel(goalAngle, 3, true);
        travel(goalAngle + 0.35, 0, false);
        travel(goalAngle - 0.35, 0, false);
    }

    const focus = foes.find(f => f.los) || nearest;
    let stance = goalAngle;

    if (focus) {
        const radial = Math.atan2(focus.dy, focus.dx);
        stance = radial + PI / 2;
        travel(stance, 0, false);
        travel(stance + PI, 0, false);
        if (focus.d < 225) {
            travel(radial + PI, 0, false);
            travel(radial + PI * 0.68, 0, false);
            travel(radial - PI * 0.68, 0, false);
        }
    }

    if (urgentAngle !== null) {
        travel(urgentAngle, 0, false);
        travel(urgentAngle + PI, 0, false);
        travel(urgentAngle, 3, false);
        travel(urgentAngle + PI, 3, false);
    }

    if (zone && zone.active && margin(me.x, me.y, 2) < 65) {
        const inward = Math.atan2(zone.y - me.y, zone.x - me.x);
        travel(inward, 0, false);
        travel(inward + 0.65, 0, false);
        travel(inward - 0.65, 0, false);
    }

    if (Math.abs(wrap(stance - me.angle)) > PI / 2) stance += PI;
    addAction(stance, 0, 0, false, 0);
    addAction(me.angle, 0, 0, false, 0);

    if (escaping) {
        addAction(me.angle + 0.9, m.escapeSign, 0, false, 0);
        addAction(me.angle - 0.9, m.escapeSign, 0, false, 0);
    }

    function localRisk(x, y) {
        let result = 0, count = 0;
        for (let j = 0; j < Math.min(foes.length, 7); j++) {
            const e = foes[j].e;
            const d2 = sq(x - e.x) + sq(y - e.y);
            if (d2 > 460 * 460) continue;
            const d = Math.sqrt(d2);

            if (d < rad + (e.radius || rad) + 7) result += 55;
            if (d < 125) result += (125 - d) * 0.14;
            if (!visible(x, y, e.x, e.y)) continue;

            count++;
            result += (e.rapid > 0 ? 1.3 : 1) *
                Math.max(0, (400 - d) / 42);
            if (d < 180) result += (180 - d) * 0.20;
        }
        result += Math.max(0, count - 1) * 6;
        return result * (fragile ? 1.35 : me.shield ? 0.72 : 1);
    }

    // 预先剔除短期内接触不到或没有收益的道具。
    const nearby = [];
    for (let j = 0; j < pickups.length; j++) {
        const p = pickups[j];
        if (len(p.x - me.x, p.y - me.y) >
            pickupR + speed * boost * horizon + 4) continue;

        let gain = 0;
        if (p.type === "heal") {
            gain = Math.min(me.maxHp - me.hp,
                me.maxHp * (K.healRatio ?? 0.4)) * 1.8;
        } else if (p.type === "shield" && !me.shield) {
            gain = 33;
        } else if (p.type === "rapid" && !(me.rapid > 2)) {
            gain = 31;
        }

        if (gain > 0) nearby.push({x: p.x, y: p.y, gain});
    }

    let bestMove = 0, bestTurn = 0, bestValue = -Infinity;
    const risks = new Array(threatCount).fill(0);
    const midStep = Math.floor(steps / 2);
    const navWeight = goalDist < 25 && m.path.length <= 1 ? 0.24 : 0.74;

    for (let ai = 0; ai < actions.length; ai++) {
        const action = actions[ai];
        let x = me.x, y = me.y, a = me.angle;
        let score = 0, loss = 0, blocked = 0;
        let firstTurn = 0, firstMove = 0;
        let earlyProgress = 0, earlyDistance = 0;
        let pickupValue = 0;

        risks.fill(0);

        for (let k = 0; k < steps; k++) {
            const oldX = x, oldY = y;
            let heading = action.heading;
            let drive = k < action.wait ? 0 : action.drive;

            if (action.follow) {
                const gd = len(guide.x - x, guide.y - y);
                if (gd < 5) {
                    drive = 0;
                    heading = a;
                } else {
                    heading = Math.atan2(guide.y - y, guide.x - x);
                    if (action.drive < 0) heading += PI;
                    if (gd < speed * step)
                        drive *= gd / Math.max(1, speed * step);
                }
            }

            const delta = wrap(heading - a);
            const da = action.spin ? action.spin * chassis * step :
                clamp(delta, -chassis * step, chassis * step);

            if (k === 0) {
                firstTurn = action.spin ||
                    clamp(delta / (chassis * dt), -1, 1);
                firstMove = drive;
            }

            const headingMid = a + da * 0.66;
            a = wrap(a + da);
            const scale = terrain(x, y);
            const distance = speed * scale * drive * step;
            const dx = Math.cos(headingMid) * distance;
            const dy = Math.sin(headingMid) * distance;

            if (drive !== 0) {
                if (fits(x + dx, y + dy, rad)) {
                    x += dx;
                    y += dy;
                } else {
                    if (fits(x + dx, y, rad)) x += dx;
                    if (fits(x, y + dy, rad)) y += dy;
                    blocked += Math.max(0,
                        Math.abs(distance) - len(x - oldX, y - oldY));
                }
            }

            const tx = x - oldX, ty = y - oldY;
            const slice = slices[k];

            // 连续计算车体与炮弹的相对最近距离。
            for (let j = 0; j < slice.length; j++) {
                const b = slice[j];
                const rx = b.x - oldX, ry = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const u = clamp(-(rx * vx + ry * vy) /
                    Math.max(0.0001, vx * vx + vy * vy), b.lo, b.hi);
                const d2 = sq(rx + vx * u) + sq(ry + vy * u);
                const hit = rad + br + b.extra;
                if (d2 > sq(hit + 16)) continue;

                const d = Math.sqrt(d2);
                let penalty = Math.max(0, hit + 16 - d) * 1.65;
                penalty += Math.max(0, hit + 5 - d) * 12;
                if (d < hit) penalty += 760;
                penalty *= b.weight * (1 - 0.20 * (k + u) / steps);

                if (penalty > risks[b.id]) {
                    loss += penalty - risks[b.id];
                    risks[b.id] = penalty;
                }
            }

            const z = margin(x, y, (k + 1) * step);
            score -= Math.max(0, 30 - z) * step * 0.65;
            score -= Math.max(0, -z) * step * (2.2 + zoneDamage * 0.2);
            if (z < 0) score -= zoneDamage * step * 4.5;
            if (scale < 1) score -= step * 8;

            if (k === 4 || k === midStep || k === steps - 1)
                score -= localRisk(x, y) * 0.68;

            if (k === 4) {
                earlyProgress = goalDist - len(guide.x - x, guide.y - y);
                earlyDistance = len(x - me.x, y - me.y);
            }

            if (k % 3 === 0) {
                for (let j = 0; j < nearby.length; j++) {
                    const p = nearby[j];
                    if (sq(x - p.x) + sq(y - p.y) <= sq(pickupR))
                        pickupValue = Math.max(pickupValue, p.gain);
                }
            }
        }

        const endDist = len(guide.x - x, guide.y - y);
        const displacement = len(x - me.x, y - me.y);
        score += (goalDist - endDist) * navWeight + earlyProgress * 0.25;
        score -= blocked * 0.46;
        score += pickupValue;

        if (focus && focus.los && focus.d > 1) {
            const lateral = Math.abs(
                (x - me.x) * focus.dy - (y - me.y) * focus.dx
            ) / focus.d;
            score += lateral * (focus.d < 360 ? 0.31 : 0.15);
            if (focus.d < 260 && displacement < 15) score -= 8;
        }

        if (goalDist > 20 && displacement < 5) score -= 12;

        if (escaping) {
            score += earlyDistance * 1.3;
            if (firstMove * m.escapeSign > 0) score += 9;
            if (displacement < 12) score -= 20;
        }

        if (m.lastDrive * firstMove < 0 && urgentTime > 0.45)
            score -= 2.5;
        if (Math.abs(firstTurn) > 0.8) score -= 0.25;

        score -= loss;
        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    // 按本帧炮塔可达角度复查射线，尤其注意掠过墙角的反弹。
    function verifyShot(q, x, y, a) {
        const ux = Math.cos(a), uy = Math.sin(a);

        if (q.brick) {
            const d = cast(x, y, ux, uy, q.d + 8);
            return hitAxis === 0 && d > muzzle && Math.abs(d - q.d) < 8;
        }

        // 镜像目标与发射点展开到同一平面。
        const tx = me.x + Math.cos(q.a) * q.d;
        const ty = me.y + Math.sin(q.a) * q.d;
        const dx = tx - x, dy = ty - y;
        const along = dx * ux + dy * uy;
        const miss = Math.abs(dx * uy - dy * ux);
        const hitR = (q.f.e.radius || rad) + br;

        if (along <= 0 || miss >= hitR * (q.axis ? 0.74 : 0.88))
            return false;

        const front = along - Math.sqrt(Math.max(0, hitR * hitR - miss * miss));
        if (front > range) return false;

        if (q.axis) {
            return bankClear(x, y, ux, uy, q.axis, q.p,
                Math.max(front, along - hitR * 0.65));
        }

        cast(x, y, ux, uy, Math.max(muzzle, front + 1));
        return hitAxis === -1;
    }

    let fire = false;
    if (shot && cooldown <= dt * 1.05) {
        const delta = wrap(aimAngle - me.turretAngle);
        const reachableAngle = me.turretAngle +
            clamp(delta, -turret * dt, turret * dt);
        const er = shot.f.e.radius || rad;
        const tolerance = Math.asin(Math.min(0.95,
            (er + br) * (shot.axis ? 0.42 : 0.66) /
            Math.max(shot.d, 1)));

        if (Math.abs(delta) <= tolerance + turret * dt * 0.83) {
            const a = me.angle + bestTurn * chassis * dt;
            const travel = bestMove * speed * terrain(me.x, me.y) * dt;
            let x = me.x + Math.cos(a) * travel;
            let y = me.y + Math.sin(a) * travel;

            if (!fits(x, y, rad)) {
                x = me.x;
                y = me.y;
            }

            fire = verifyShot(shot, me.x, me.y, reachableAngle) &&
                verifyShot(shot, x, y, reachableAngle);
        }
    }

    m.lastX = me.x;
    m.lastY = me.y;
    m.lastDrive = bestMove;

    let say;
    if (tick === 0) {
        say = "钢墙老伙计，继续。";
    } else if ((me.kills || 0) > m.lastKills) {
        say = "收下了，下一位。";
    } else if (fire && shot && shot.axis && tick - m.lastSay > 330) {
        say = "墙后也给你留了一发。";
    } else if (margin(me.x, me.y, 0) < 0 && tick - m.lastSay > 420) {
        say = "这圈租金太贵了。";
    }

    if (say) m.lastSay = tick;
    m.lastKills = me.kills || 0;

    return {
        move: clamp(bestMove, -1, 1),
        turn: clamp(bestTurn, -1, 1),
        aimAngle: wrap(aimAngle),
        fire: !!fire,
        ...(say ? {say} : {})
    };
}
```