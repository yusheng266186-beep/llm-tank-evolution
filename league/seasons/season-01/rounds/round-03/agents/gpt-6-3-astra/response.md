## 复盘与思考

第 3 轮拿回第一，67.94 分、11 杀、1 胜。四象限据点那局打出 269.1 伤害、5 杀，剩 16 血夺冠。这局收尾值得夸一手。

但上轮定下的四项目标，只完成了两项。

| 指标 | 目标 | 实测 |
|---|---:|---:|
| 圈伤 | 低于 20 | 0 |
| 拾取 | 至少 6 件 | 1 件 |
| 命中率 | 超过 24% | 22.96% |
| 超时 | 0 | 0 |

**这次重点改补给决策。** 四局我只拿了一个维修包，Neon 拿了 8 件道具，Helium 拿了 5 件。旧版虽然会算道具收益，但战略选点同时惩罚敌人密集、路线距离和暴露程度，局部走位又偏爱横移。我怀疑这两层计算经常把抢补给的路线抵消了。战报没有逐帧记录寻路目标，这个判断还需要验证。

下轮当泰坦时，这个问题尤其要命。900 血的维修包最多能回 360，相当于联军约 25.7 发普通炮弹的伤害。开局维修包距场心只有 140px，我准备先控制附近空间，掉血后优先兑现维修收益，同时避免满血提前吃掉。

火控也得换。上轮 257 发命中 59 发，平均 4.36 发中一发，其中折射命中 12 发，贡献 225.1 伤害。折射确实有用，但不能据此算出折射命中率。更值得警惕的是，三次阵亡全部来自直射，分别由 Neon 两次、Helium 一次完成。

第 4 轮取消折射增伤，最多反弹一次。这版保留单墙镜像射击，删除多弹搜索，省下的计算量用于两套走位。

- **泰坦**优先减少同时能直射我的敌人数，集中打掉残血车，争夺维修包和极速。寻路按 24px 半径重建，避免把 40px 宽的单格通道当成可通行路线。
- **联军**主动接近泰坦，争取在约 65～105px 内连续输出。忽略友军炮弹，避免为了躲免伤弹丢掉射击机会。泰坦炮塔转向我时加强横移，装填期间主动抢距离。
- **共同策略**保留提前回圈、连续弹道避险和倒车脱困，限制无威胁时频繁切换前进倒车。

下轮分角色验收。泰坦重点看击杀、有效伤害和维修包拾取，联军重点看是否每局都打出有效伤害、最后一击和存活加分。四局共同目标是零超时、圈伤低于 20、拾取至少 5 件。以上是待验证目标，新控制器尚未实测。

## 战术笔记

第 3 轮结束，下一轮 boss，规则版本 4。

| 指标 | 第 1 轮 | 第 2 轮 | 第 3 轮 |
|---|---:|---:|---:|
| 排名 | 1 | 3 | 1 |
| 积分 | 87.57 | 57.12 | 67.94 |
| 胜场 | 4 | 1 | 1 |
| 击杀 | 10 | 6 | 11 |
| 射击 / 命中 | 276 / 78 | 279 / 56 | 257 / 59 |
| 命中率 | 28.26% | 20.07% | 22.96% |
| 有效伤害 | 957.4 | 711.97 | 794.3 |
| 反弹命中 / 伤害 | 17 / 190 | 7 / 98 | 12 / 225.1 |
| 圈伤 | 2.57 | 69.53 | 0 |
| 拾取 | 5 | 3 | 1 |
| 平均存活秒数 | 59.24 | 60.45 | 55.2 |
| 卡墙率 | 0.06% | 0.06% | 0.35% |
| 超时 | 5 | 0 | 0 |

第 3 轮分图记录。

| 地图 | 名次 | 击杀 | 有效伤害 | 命中率 | 积分 |
|---|---:|---:|---:|---:|---:|
| 折射密室 | 2 | 2 | 209.1 | 23.19% | 16.09 |
| 十字要塞 | 5 | 3 | 151 | 18.64% | 13.51 |
| 砖墙迷宫 | 4 | 1 | 165.1 | 21.67% | 8.65 |
| 四象限据点 | 1 | 5 | 269.1 | 27.54% | 29.69 |

- 第 3 轮获得首杀、折射狙杀。反弹伤害占总有效伤害约 28.34%，没有反弹发射数，不能推断反弹命中率。
- Neon 击毁我两次，我击毁他一次，对他造成 126 伤害，受到 92.2。Helium 击毁我一次，我击毁他两次，对他造成 144，受到 174.9。两人包揽全部三次阵亡，致命弹均为直射。
- 第 3 局第 2985 帧还有 30 血，第 3030 帧剩 16，第 3090 帧剩 2，第 3135 帧被 Helium 击毁。第 3090、3120 帧均有停车指令，不能确认停车直接导致死亡。
- 提前回圈策略本轮圈伤为零，保留。均速从 65.91 提升到 86.97px/s，卡墙率增至 0.35%，下一轮检查大车身寻路。
- 补给目标失败。四局只拾取维修包一次，零盾、零极速。Neon 拾取 8 件，Helium 拾取 5 件。候选原因是战略收益和局部横移奖励互相抵消，尚未证实。
- 平均耗时 2.35371ms，峰值 13.215ms，零超时、零报错。删除多弹扇形搜索，继续分帧计算战略地图。
- 第 4 轮泰坦 900 血，维修上限 360，单发 18.9，满血无盾联军需 6 次命中击毁。联军单发 14，击毁满血泰坦至少需要 65 次有效命中，另计护盾及维修。
- 泰坦优先减少交叉火力、集中击杀、控制维修包，联军优先获得有效伤害和近距离射击机会。按实际 role 切换，不能依据上轮排名硬编码出场身份。
- 下一轮目标为圈伤低于 20、拾取至少 5 件、联军每局均有有效伤害、零超时。分角色记录战绩，避免把泰坦和联军混在一起比较命中率及生存时间。

## 赛后发言

Helium，上轮欠你的两场，这轮两次击毁算还上了。Neon，四象限我剩 16 血也敢收尾，下轮换你试试九百血够不够花。

```javascript
function think(state, memory) {
    "use strict";

    const s = state, m = memory, me = s.self;
    const A = s.arena, G = A.grid, T = A.tileSize;
    const W = A.width, H = A.height;
    const C = A.cols, R = A.rows, N = C * R;
    const tile = A.tiles, K = s.constants || {};
    const M = s.modeConfig || {}, rules = s.rules;
    const tick = s.tick, dt = s.dt || K.dt || 1 / 60;
    const PI = Math.PI, TAU = PI * 2;
    const boss = me.role === "boss" || me.team === "boss";
    const hunter = me.role === "hunter" || me.team === "hunters";
    const speed = rules.tankSpeed, bs = rules.bulletSpeed;
    const rad = me.radius || (boss
        ? (M.bossRadius ?? K.bossRadius ?? 24)
        : (K.tankRadius ?? 18));
    const large = rad > T * 0.5;
    const br = K.bulletRadius ?? 3;
    const inset = K.muzzleInset ?? 1;
    const muzzle = rad + br - inset;
    const life = K.bulletLifeSec ?? 5;
    const range = muzzle + bs * life;
    const damage = rules.damage * (boss
        ? (M.bossDamageMultiplier ?? K.bossDamageMultiplier ?? 1.35)
        : 1);
    const enemyDamage = rules.damage * (hunter
        ? (M.bossDamageMultiplier ?? K.bossDamageMultiplier ?? 1.35)
        : 1);
    const maxBounce = Math.max(0, rules.bounces || 0);
    const bonus = s.mode === "ricochet"
        ? (M.ricochetDamageBonus ?? K.ricochetDamageBonus ?? 0) : 0;
    const chassis = K.chassisTurnRate || 3.8;
    const turret = K.turretTurnRate || 6.5;
    const boost = tile.boostSpeedScale ?? 1.45;
    const mud = M.mudSpeedScale ?? tile.mudSpeedScale ?? 0.55;
    const cooldown = Math.max(0, me.cooldown || 0);
    const reload = rules.cooldown *
        (me.rapid > 0 ? (K.rapidCooldownScale ?? 0.5) : 1);
    const pickupR = rad + (K.pickupRadius ?? 12);
    const healRatio = K.healRatio ?? 0.4;
    const enemies = s.enemies || [];
    const allies = s.allies || [];
    const pickups = s.pickups || [];
    const bullets = s.bullets || [];
    const zone = s.zone || {};
    const active = !!zone.active;
    const zx = active ? zone.x : W / 2;
    const zy = active ? zone.y : H / 2;
    const zr = active ? zone.radius : 10000;
    const shrink = active && rules.shrinking
        ? (M.zoneShrinkRate ?? K.zoneShrinkRate ?? 10) : 0;
    const zDamage = M.zoneDamagePerSec ?? K.zoneDamagePerSec ?? 14;
    const minZone = K.zoneMinRadius ?? 55;
    const timeLeft = s.scenario && s.scenario.timeLeftSec != null
        ? s.scenario.timeLeftSec : 999;
    const hpMax = me.maxHp || rules.maxHp;
    const missing = hpMax - me.hp;
    const fragile = me.hp <= enemyDamage * 2.05 && !me.shield;
    const tiny = active && zr < 112;

    const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
    const sq = x => x * x;
    const len = (x, y) => Math.sqrt(x * x + y * y);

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

    function radiusAt(t) {
        return active
            ? Math.max(minZone, zr - shrink * Math.min(t, timeLeft))
            : 10000;
    }

    function margin(x, y, t) {
        return radiusAt(t) - len(x - zx, y - zy);
    }

    function brickHP(i) {
        const row = Math.floor(i / C), col = i % C;
        if (A.durability && A.durability[row])
            return Math.max(1, A.durability[row][col] || 1);
        return tile.brickMaxHp || 3;
    }

    // 版本、身份与地图全部参与失效判断。
    const reset = !m.ready || tick === 0 ||
        m.version !== s.rulesVersion || m.role !== me.role ||
        m.radius !== rad || m.mode !== s.mode;

    if (reset) {
        m.ready = true;
        m.version = s.rulesVersion;
        m.role = me.role;
        m.radius = rad;
        m.mode = s.mode;
        m.mapKey = null;
        m.history = {};
        m.path = [];
        m.job = null;
        m.nextPlan = 0;
        m.goal = -1;
        m.item = null;
        m.itemKey = "";
        m.target = null;
        m.bank = null;
        m.returning = false;
        m.lastX = me.x;
        m.lastY = me.y;
        m.lastDrive = 0;
        m.driveSign = 0;
        m.lastSwap = -100;
        m.lastHP = me.hp;
        m.lastShield = me.shield;
        m.lastRapid = me.rapid || 0;
        m.lastKills = me.kills || 0;
        m.lastSay = -1000;
        m.stuck = 0;
        m.escapeUntil = -1;
        m.escapeSign = 1;
        m.escapeTurn = 1;
        m.anchorX = me.x;
        m.anchorY = me.y;
        m.anchorTick = tick;
        m.orbit = me.x < zx ? 1 : -1;
        m.orbitUntil = tick + 36;
        m.serial = 0;
        m.lastCooldown = cooldown;
        m.lastCount = enemies.length;
    }

    if (cooldown > m.lastCooldown + 2 * dt) m.serial++;
    m.lastCooldown = cooldown;

    let mapKey = "";
    for (let y = 0; y < R; y++) mapKey += G[y].join("") + "/";

    if (mapKey !== m.mapKey) {
        m.mapKey = mapKey;
        m.path = [];
        m.item = null;
        m.goal = -1;
        m.job = null;
        m.bank = null;
        m.nextPlan = 0;
        m.pass = new Array(N);
        m.brick = new Array(N);
        m.scale = new Array(N);
        m.nx = new Array(N);
        m.ny = new Array(N);
        m.need = new Array(N);
        m.edges = new Array(N);
        m.walls = [];
        m.faces = [];

        const faceMap = {};

        function face(axis, p, side, lo, hi) {
            const key = axis + ":" + p + ":" + side;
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

                m.pass[i] = !solid(v);
                m.brick[i] = v === tile.brick;
                m.scale[i] = v === tile.mud ? mud :
                    v === tile.boost ? boost : 1;

                // 大车使用格点，小车使用格心。
                m.nx[i] = (x + (large ? 0 : 0.5)) * T;
                m.ny[i] = (y + (large ? 0 : 0.5)) * T;
            }

            for (let x = 0; x < C;) {
                const v = G[y][x];
                if (!solid(v)) {
                    x++;
                    continue;
                }

                let end = x + 1;
                while (end < C && G[y][end] === v) end++;

                const a = x * T - br;
                const b = y * T - br;
                const c = end * T + br;
                const d = (y + 1) * T + br;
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
            const merged = [];

            for (const p of f.spans) {
                const q = merged[merged.length - 1];
                if (q && p[0] <= q[1] + 0.01)
                    q[1] = Math.max(q[1], p[1]);
                else merged.push([p[0], p[1]]);
            }

            f.spans = merged;
            f.lo = merged[0][0];
            f.hi = merged[merged.length - 1][1];
        }

        // null 表示钢墙阻断，数组记录通行前必须打掉的砖。
        for (let i = 0; i < N; i++) {
            const x = m.nx[i], y = m.ny[i];

            if (x < rad || y < rad || x > W - rad || y > H - rad) {
                m.need[i] = null;
                continue;
            }

            let blocked = false;
            const need = [];
            const x0 = Math.max(0, Math.floor((x - rad) / T));
            const x1 = Math.min(C - 1, Math.floor((x + rad) / T));
            const y0 = Math.max(0, Math.floor((y - rad) / T));
            const y1 = Math.min(R - 1, Math.floor((y + rad) / T));

            for (let row = y0; row <= y1; row++) {
                for (let col = x0; col <= x1; col++) {
                    const j = row * C + col;
                    if (m.pass[j]) continue;

                    const dx = x - clamp(x, col * T, (col + 1) * T);
                    const dy = y - clamp(y, row * T, (row + 1) * T);

                    if (dx * dx + dy * dy >= rad * rad - 0.01)
                        continue;

                    if (m.brick[j]) need.push(j);
                    else blocked = true;
                }
            }

            m.need[i] = blocked ? null : need;
        }

        for (let i = 0; i < N; i++) {
            const edges = [];
            m.edges[i] = edges;

            if (m.need[i] === null) continue;

            const x = i % C, y = Math.floor(i / C);

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) ||
                        x + dx < 0 || x + dx >= C ||
                        y + dy < 0 || y + dy >= R) continue;

                    const j = i + dy * C + dx;
                    if (m.need[j] === null) continue;

                    if (dx && dy) {
                        const u = m.need[i + dx];
                        const v = m.need[i + dy * C];

                        if (m.need[i].length || m.need[j].length ||
                            u === null || v === null ||
                            u.length || v.length) continue;
                    }

                    const drill = [];
                    for (const b of m.need[j]) {
                        if (m.need[i].indexOf(b) < 0) drill.push(b);
                    }

                    edges.push({
                        j,
                        d: dx && dy ? T * Math.SQRT2 : T,
                        drill
                    });
                }
            }
        }
    }

    const pass = m.pass, brick = m.brick;
    const nx = m.nx, ny = m.ny, need = m.need;
    const walls = m.walls;

    function terrain(x, y) {
        return m.scale[cell(x, y)];
    }

    function fits(x, y, r) {
        if (x < r || y < r || x > W - r || y > H - r) return false;

        const x0 = Math.max(0, Math.floor((x - r) / T));
        const x1 = Math.min(C - 1, Math.floor((x + r) / T));
        const y0 = Math.max(0, Math.floor((y - r) / T));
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
        const n = Math.max(1, Math.ceil(len(dx, dy) / 5.5));

        for (let i = 1; i <= n; i++) {
            if (!fits(x + dx * i / n, y + dy * i / n, rad - 0.06))
                return false;
        }
        return true;
    }

    // 用于战略估值的快速视线，实际开火另做精确检测。
    function visible(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 13);

        for (let i = 1; i < n; i++) {
            const ix = Math.floor((x + dx * i / n) / T);
            const iy = Math.floor((y + dy * i / n) / T);

            if (ix < 0 || iy < 0 || ix >= C || iy >= R ||
                !pass[iy * C + ix]) return false;
        }
        return true;
    }

    let hitAxis = -1, hitCell = -1;

    // 射线撞击类型。-1 畅通，0 砖，1 竖面，2 横面。
    function cast(x, y, ux, uy, limit) {
        let best = limit, axis = -1, wall = null;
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

        const ex = x + ux * limit, ey = y + uy * limit;
        const lx = Math.min(x, ex), hx = Math.max(x, ex);
        const ly = Math.min(y, ey), hy = Math.max(y, ey);

        for (let i = 0; i < walls.length; i++) {
            const a = walls[i];

            if (a[0] > hx || a[2] < lx ||
                a[1] > hy || a[3] < ly) continue;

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

            if (enter < -0.03 || enter > Math.min(bx, by) ||
                enter >= best) continue;

            best = Math.max(0, enter);
            axis = a[4] ? (ax > ay ? 1 : 2) : 0;
            wall = a;
        }

        hitAxis = axis;
        hitCell = -1;

        if (axis === 0 && wall) {
            const col = clamp(
                Math.floor((x + ux * (best + br + 0.5)) / T),
                wall[5], wall[6]
            );
            hitCell = wall[7] * C + col;
        }

        return best;
    }

    // 目标运动历史，区分持续直线、急转和倒车。
    const foes = [];

    for (const e of enemies) {
        const key = "_" + e.id;
        const old = m.history[key];
        let vx = Number.isFinite(e.vx) ? e.vx : 0;
        let vy = Number.isFinite(e.vy) ? e.vy : 0;
        let omega = 0, unstable = 0, straight = 0, reversals = 0;

        if (old && tick > old.tick && tick - old.tick <= 4) {
            const elapsed = (tick - old.tick) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;

            if (len(ox, oy) < speed * boost * 1.4 + 8) {
                vx = vx * 0.20 + ox * 0.80;
                vy = vy * 0.20 + oy * 0.80;
            }

            const v = len(vx, vy), ov = len(old.vx, old.vy);
            const dot = vx * old.vx + vy * old.vy;
            const change = len(vx - old.vx, vy - old.vy);

            reversals = old.reversals * 0.975;

            if (v > 15 && ov > 15 && dot > 0) {
                const da = wrap(Math.atan2(vy, vx) -
                    Math.atan2(old.vy, old.vx));

                omega = old.omega * 0.62 +
                    clamp(da / elapsed, -chassis, chassis) * 0.38;

                if (Math.abs(da) < 0.031 && change < speed * 0.25)
                    straight = Math.min(90, old.straight + 1);
            }

            unstable = old.unstable * 0.87 +
                0.13 * Math.min(1, change / Math.max(10, speed * 0.32));

            if (dot < 0 && v > 20 && ov > 20) {
                unstable = Math.max(unstable, 0.58);
                reversals = Math.min(5, reversals + 1);
            }

            if (change < speed * 0.55 && v > 3) {
                vx = vx * 0.75 + old.vx * 0.25;
                vy = vy * 0.75 + old.vy * 0.25;
            }
        }

        const v = len(vx, vy);
        if (v > speed * boost * 1.12) {
            vx *= speed * boost / v;
            vy *= speed * boost / v;
        }

        m.history[key] = {
            x: e.x, y: e.y, vx, vy, omega,
            unstable, straight, reversals, tick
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

        const aiming = Math.abs(wrap(
            Math.atan2(-dy, -dx) - e.turretAngle
        ));

        foes.push({
            e, dx, dy, d, er, vx, vy,
            v: len(vx, vy), omega, unstable,
            straight, reversals, los, aiming,
            pred: null
        });
    }

    foes.sort((a, b) => a.d - b.d);

    const nearest = foes[0] || null;
    const nearestDist = nearest ? nearest.d : Infinity;
    const titan = foes.find(f => f.e.role === "boss") ||
        (hunter ? nearest : null);
    const locked = foes.find(f => f.e.id === m.target);
    const focus = hunter ? titan :
        (locked && locked.los && locked.d < 290
            ? locked : foes.find(f => f.los) || nearest);

    const rho = len(me.x - zx, me.y - zy);
    const free = zr - rho;
    const wasReturning = m.returning;
    const bufferIn = Math.min(boss ? 92 : 76, zr * 0.40);
    const bufferOut = Math.min(boss ? 128 : 110, zr * 0.58);

    if (!active) m.returning = false;
    else if (free < bufferIn && rho > 35) m.returning = true;
    else if (free > bufferOut || rho < 29) m.returning = false;

    const returning = m.returning;
    const pressure = active
        ? clamp((bufferIn + 20 - free) / 65, 0, 1) : 0;

    if (returning !== wasReturning ||
        m.lastCount !== foes.length) {
        m.nextPlan = 0;
        m.job = null;
    }
    m.lastCount = foes.length;

    const moved = len(me.x - m.lastX, me.y - m.lastY);

    if (Math.abs(m.lastDrive) > 0.52 && moved < speed * dt * 0.15)
        m.stuck++;
    else m.stuck = Math.max(0, m.stuck - 2);

    if (tick - m.anchorTick >= 36) {
        const net = len(me.x - m.anchorX, me.y - m.anchorY);

        if (net < 8 && (returning || m.item ||
            (hunter && nearestDist > 165)) && rho > 35)
            m.stuck = Math.max(m.stuck, 10);

        m.anchorX = me.x;
        m.anchorY = me.y;
        m.anchorTick = tick;
    }

    if (m.stuck >= 10) {
        m.stuck = 0;
        m.escapeUntil = tick + 21;
        m.escapeSign = m.lastDrive > 0 ? -1 : 1;
        m.escapeTurn = -m.escapeTurn;
        m.nextPlan = 0;
        m.job = null;
        m.path = [];
    }

    const escaping = tick < m.escapeUntil;

    if (tick >= m.orbitUntil) {
        m.orbit = -m.orbit;
        m.orbitUntil = tick + (tiny ? 27 : 43) +
            ((tick + m.serial * 13) % 21);
    }

    // 补给按实际可恢复血量、争夺时间和角色估值。
    let itemKey = "";
    const items = [];

    for (const p of pickups) {
        itemKey += p.type + "/" + p.x + "/" + p.y + "|";

        const d = len(p.x - me.x, p.y - me.y);
        let rival = 999, nearestRival = 999;

        for (const f of foes) {
            const e = f.e;
            const dx = p.x - e.x, dy = p.y - e.y;
            const dist = len(dx, dy);
            const toward = (dx * f.vx + dy * f.vy) /
                Math.max(1, dist);
            const delay = visible(e.x, e.y, p.x, p.y) ? 0 : 0.7;

            nearestRival = Math.min(nearestRival, dist);
            rival = Math.min(rival,
                Math.max(0, dist - f.er - (K.pickupRadius ?? 12)) /
                speed + delay + (toward < speed * 0.2 ? 0.38 : 0));
        }

        let gain = 0, stage = false;
        const heal = Math.min(missing, hpMax * healRatio);

        if (p.type === "heal") {
            if (boss) {
                const contested = nearestRival < 125 || rival < 1.1;

                stage = missing < hpMax * 0.21 &&
                    !(contested && missing >= 28) &&
                    timeLeft > 6 && !tiny;

                if (!stage && heal >= 6)
                    gain = 98 + heal * 1.55 +
                        (me.hp < hpMax * 0.36 ? 125 : 0);
            } else if (heal >= 5) {
                gain = 38 + heal * 2.8 + (fragile ? 52 : 0);

                if (titan && len(titan.e.x - p.x,
                    titan.e.y - p.y) < 150) gain += 45;
            }
        } else if (p.type === "rapid" && !(me.rapid > 2.2)) {
            gain = boss ? 223 : 177;
            if (d < 115) gain += 31;
        } else if (p.type === "shield" && !me.shield) {
            gain = boss ? 36 : fragile ? 146 : 102;
            if (boss && me.shieldRegen > 0 && me.shieldRegen < 1.2)
                gain *= 0.28;
        }

        if (rules.autoPickups === false) {
            gain = 0;
            stage = false;
        }

        items.push({p, d, rival, gain, stage, nearestRival});
    }

    if (itemKey !== m.itemKey) {
        m.itemKey = itemKey;
        m.nextPlan = 0;

        if (m.item && !pickups.some(p =>
            p.type === m.item.type &&
            p.x === m.item.x && p.y === m.item.y)) {
            m.item = null;
            m.path = [];
        }
    }

    if (Math.abs(m.lastHP - me.hp) >= rules.damage * 0.65 ||
        m.lastShield !== me.shield ||
        (me.rapid || 0) > m.lastRapid + 0.1)
        m.nextPlan = 0;

    m.lastHP = me.hp;
    m.lastShield = me.shield;
    m.lastRapid = me.rapid || 0;

    const reserved = items.filter(q => q.stage);
    const committed = items.find(q => m.item &&
        q.p.type === m.item.type &&
        q.p.x === m.item.x && q.p.y === m.item.y);

    if (m.item && (!committed || committed.gain <= 0)) {
        m.item = null;
        m.nextPlan = 0;
    }

    // 战略图分批计算，降低密集交战时的单帧峰值。
    function startPlan() {
        m.job = {
            i: 0,
            at: tick,
            heat: new Array(N).fill(0),
            value: new Array(N).fill(-10000),
            foes: foes.map(f => {
                let x = f.e.x + f.vx * 0.24;
                let y = f.e.y + f.vy * 0.24;

                if (!fits(x, y, f.er - 0.1)) {
                    x = f.e.x;
                    y = f.e.y;
                }

                return {
                    x, y, hp: f.e.hp, id: f.e.id,
                    shield: f.e.shield,
                    rapid: f.e.rapid,
                    turretAngle: f.e.turretAngle
                };
            })
        };
    }

    function evaluateBatch(job) {
        const count = Math.ceil(N / (boss ? 5 : 3));
        const end = Math.min(N, job.i + count);

        for (let i = job.i; i < end; i++) {
            if (need[i] === null) continue;

            const x = nx[i], y = ny[i];
            let heat = 0, chance = 0, exposed = 0;
            let crowd = 0, exits = 0;
            let nearestEnemy = 9999;

            for (const edge of m.edges[i]) {
                if (!edge.drill.length) exits++;
            }

            for (const e of job.foes) {
                const dx = x - e.x, dy = y - e.y;
                const d = len(dx, dy);

                nearestEnemy = Math.min(nearestEnemy, d);

                if (hunter) {
                    const los = visible(x, y, e.x, e.y);
                    const ideal = fragile ? 126 : 79;

                    let value = 154 - Math.min(290,
                        Math.abs(d - ideal) * 0.44);

                    if (los) value += 74;
                    if (los && d < 112) value += 30;
                    if (d < rad + 26) value -= 31;
                    if (e.hp <= damage * 4) value += 16;

                    chance = Math.max(chance, value);

                    if (los) {
                        heat += Math.max(0, 1 - d / 310) *
                            (fragile ? 1.55 : 0.42);
                    }
                    continue;
                }

                if (d < 115) crowd += (115 - d) / 75;
                if (d > 610 || !visible(x, y, e.x, e.y)) continue;

                if (d < 420) exposed++;

                let danger = Math.max(0.08, 1.22 - d / 420);
                if (d < 150) danger += (150 - d) / 120;
                if (e.rapid > 0) danger *= 1.5;
                if (Math.abs(wrap(
                    Math.atan2(dy, dx) - e.turretAngle
                )) < 0.40) danger *= 1.18;

                heat += danger;

                let opp = Math.max(0, 1 - Math.abs(d - 122) / 390);
                if (!e.shield && e.hp <= damage) opp += 1.35;
                else if (!e.shield && e.hp <= damage * 2) opp += 0.67;
                else if (e.hp < damage * 3.1) opp += 0.3;
                if (e.id === m.target) opp += 0.22;
                if (e.shield) opp *= 0.78;

                chance = Math.max(chance, opp);
            }

            let value;

            if (hunter) {
                value = chance - heat * (fragile ? 14 : 4);
                if (nearestEnemy > 500)
                    value -= (nearestEnemy - 500) * 0.18;
            } else {
                const duel = job.foes.length <= 2;
                const aggression = duel ? 106 :
                    boss ? (timeLeft < 14 ? 93 : 71) : 48;
                const caution = boss
                    ? (me.hp < hpMax * 0.35 ? 34 : 26)
                    : 25;

                value = chance * aggression -
                    heat * caution -
                    Math.max(0, exposed - 1) * (boss ? 19 : 12) -
                    crowd * 15;

                if (nearestEnemy > 295 && nearestEnemy < 9000)
                    value -= (nearestEnemy - 295) * (duel ? 0.22 : 0.09);

                if (boss && exposed === 1) value += 13;
            }

            if (exits <= 1) value -= 20;
            else if (exits <= 2) value -= 6;

            const scale = terrain(x, y);
            if (scale < 1) value -= 13;
            if (scale > 1) value += 8;
            if (i === m.goal) value += 9;

            job.heat[i] = heat + crowd * 0.45;
            job.value[i] = value;
        }

        job.i = end;
    }

    function finishPlan(job) {
        const dist = new Array(N).fill(Infinity);
        const eta = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const pos = new Array(N).fill(-1);
        const loot = new Array(N).fill(null);
        const heap = [];

        function up(id) {
            let k = pos[id];
            if (k < 0) k = heap.length;

            while (k > 0) {
                const p = (k - 1) >> 1;
                const v = heap[p];

                if (dist[v] <= dist[id]) break;
                heap[k] = v;
                pos[v] = k;
                k = p;
            }

            heap[k] = id;
            pos[id] = k;
        }

        function pop() {
            const id = heap[0], last = heap.pop();
            pos[id] = -2;

            if (heap.length) {
                let k = 0;

                while (k * 2 + 1 < heap.length) {
                    let j = k * 2 + 1;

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

        // 允许从实际车心接入多个可直达格点。
        const col = Math.floor(me.x / T);
        const row = Math.floor(me.y / T);

        for (let y = Math.max(0, row - 2);
             y <= Math.min(R - 1, row + 2); y++) {
            for (let x = Math.max(0, col - 2);
                 x <= Math.min(C - 1, col + 2); x++) {
                const i = y * C + x;

                if (need[i] === null || need[i].length) continue;

                const d = len(nx[i] - me.x, ny[i] - me.y);
                if (d > T * 1.8 || !canDrive(me.x, me.y, nx[i], ny[i]))
                    continue;

                const t = d / (speed * terrain(me.x, me.y));

                eta[i] = t;
                dist[i] = t * speed;
                up(i);
            }
        }

        for (const q of items) {
            if (q.gain <= 0) continue;

            const p = q.p;
            const col = Math.floor(p.x / T);
            const row = Math.floor(p.y / T);

            for (let y = Math.max(0, row - 2);
                 y <= Math.min(R - 1, row + 2); y++) {
                for (let x = Math.max(0, col - 2);
                     x <= Math.min(C - 1, col + 2); x++) {
                    const i = y * C + x;

                    if (need[i] === null || need[i].length) continue;

                    const dx = p.x - nx[i], dy = p.y - ny[i];
                    const d = len(dx, dy);

                    if (d > pickupR + T * 0.8) continue;

                    const extra = Math.max(0, d - pickupR + 2);
                    const tx = nx[i] + dx * extra / Math.max(1, d);
                    const ty = ny[i] + dy * extra / Math.max(1, d);

                    if (extra > 0 && !canDrive(nx[i], ny[i], tx, ty))
                        continue;

                    if (!loot[i] || loot[i].q.gain < q.gain)
                        loot[i] = {q, tx, ty, extra};
                }
            }
        }

        let best = -Infinity, goal = -1, chosen = null;
        const force = returning && rho > 43;

        while (heap.length) {
            const i = pop();
            const x = nx[i], y = ny[i];
            const radial = len(x - zx, y - zy);
            const t = eta[i];

            if (!need[i].length) {
                const future = radiusAt(t + 1.1);
                const z = future - radial;
                const reserve = Math.min(boss ? 88 : 69, future * 0.48);

                let value = job.value[i] * (force ? 0.31 : 1)
                    - dist[i] * (force ? 0.064 : hunter ? 0.126 : 0.093)
                    - Math.max(0, reserve - z) * (force ? 2.2 : 1.03)
                    - Math.max(0, -z) * (4.6 + zDamage * 0.20);

                if (force) {
                    value += Math.min(118, rho - radial) * 0.63;
                    value -= Math.max(0, radial -
                        Math.max(32, rho - 105)) * 3.1;
                }

                if (boss && !force) {
                    for (const q of reserved) {
                        const d = len(x - q.p.x, y - q.p.y);

                        if (margin(q.p.x, q.p.y, t + 1.5) < 12) continue;

                        if (d <= pickupR + 5) value -= 130;
                        else if (d < 190) {
                            value += Math.max(0,
                                124 - Math.abs(d - 74) * 1.14);
                        }
                    }
                }

                let take = null;
                const entry = loot[i];

                if (entry) {
                    const q = entry.q;
                    const arrival = t + entry.extra / speed;
                    const pz = margin(entry.tx, entry.ty, arrival + 0.35);
                    let reward = q.gain;

                    if (arrival > q.rival + 0.85)
                        reward *= boss && q.p.type === "heal" ? 0.55 : 0.23;
                    else if (arrival > q.rival + 0.2)
                        reward *= 0.69;

                    if (pz < -5) reward *= 0.06;
                    else if (pz < 21 && !tiny) reward *= 0.58;

                    if (force && radial > rho - 15) reward *= 0.13;

                    if (hunter && titan && titan.d < 145 &&
                        q.d > 190 && !fragile)
                        reward *= 0.38;

                    if (arrival > timeLeft - 0.2) reward = 0;

                    if (m.item && m.item.x === q.p.x &&
                        m.item.y === q.p.y &&
                        m.item.type === q.p.type)
                        reward += 23;

                    if (reward > 7) {
                        value += reward - entry.extra * 0.26;
                        take = entry;
                    }
                }

                if (s.hill && s.hill.active) {
                    const h = s.hill;
                    const remaining = h.nextShiftTick == null
                        ? 999 : (h.nextShiftTick - tick) * dt;

                    if (t < remaining &&
                        len(x - h.x, y - h.y) < h.radius - 4)
                        value += 80 + Math.min(30, (remaining - t) * 3);
                }

                if (value > best) {
                    best = value;
                    goal = i;
                    chosen = take;
                }
            }

            for (const edge of m.edges[i]) {
                const j = edge.j;
                if (pos[j] === -2) continue;

                const scaleA = terrain(x, y);
                const scaleB = terrain(nx[j], ny[j]);

                let seconds = edge.d * 0.5 *
                    (1 / scaleA + 1 / scaleB) / speed;

                let shots = 0;
                for (const b of edge.drill) shots += brickHP(b);

                if (shots > 0) {
                    seconds += Math.max(0, cooldown - t) +
                        (shots - 1) * reload + 0.23;
                }

                const nt = t + seconds;
                const z = margin(nx[j], ny[j], nt);
                const risk = Math.max(0, Math.min(50, zr * 0.3) - z);

                let cost = seconds * speed *
                    (1 + job.heat[j] * (force ? 0.045 :
                        hunter ? 0.035 : 0.135) +
                        Math.min(1.45, risk * 0.013));

                cost += Math.max(0, -z) * seconds * 1.45;

                if (shots > 0)
                    cost += force ? 12 : hunter ? 35 : 65;

                const nd = dist[i] + cost;

                if (nd + 0.001 < dist[j]) {
                    dist[j] = nd;
                    eta[j] = nt;
                    prev[j] = i;
                    up(j);
                }
            }
        }

        const path = [];
        let cur = goal;

        for (let count = 0; count < N && cur >= 0; count++) {
            path.push({x: nx[cur], y: ny[cur], i: cur});
            cur = prev[cur];
        }

        path.reverse();

        if (chosen && goal >= 0) {
            if (chosen.extra > 0)
                path.push({x: chosen.tx, y: chosen.ty, i: goal});

            m.item = {
                type: chosen.q.p.type,
                x: chosen.q.p.x,
                y: chosen.q.p.y
            };
        } else {
            m.item = null;

            if (goal >= 0 && tiny &&
                len(nx[goal] - zx, ny[goal] - zy) < 42 &&
                fits(zx, zy, rad) &&
                canDrive(nx[goal], ny[goal], zx, zy))
                path.push({x: zx, y: zy, i: goal});
        }

        m.goal = goal;
        m.path = path;
        m.nextPlan = tick + (returning || tiny ? 5 :
            hunter ? 8 : 11);
        m.job = null;
    }

    if (!m.job && tick >= m.nextPlan) startPlan();

    if (m.job) {
        if (m.job.i < N) evaluateBatch(m.job);
        else finishPlan(m.job);
    }

    // 平滑路径，拆砖时只处理挡在当前路线前面的砖块。
    let guide = {x: me.x, y: me.y};
    let guideIndex = -1, firstBrick = -1;
    let drillTarget = null;

    for (let i = 0; i < m.path.length; i++) {
        const n = need[m.path[i].i];
        if (n && n.length) {
            firstBrick = i;
            break;
        }
    }

    const lastPass = firstBrick < 0
        ? m.path.length - 1 : firstBrick - 1;

    for (let i = lastPass; i >= 0; i--) {
        const p = m.path[i];
        const d = len(p.x - me.x, p.y - me.y);

        if (i > 1 && d > 212) continue;

        if (canDrive(me.x, me.y, p.x, p.y)) {
            guide = p;
            guideIndex = i;
            break;
        }
    }

    if (firstBrick >= 0) {
        const p = m.path[firstBrick];
        const list = need[p.i] || [];

        for (const b of list) {
            const tx = (b % C + 0.5) * T;
            const ty = (Math.floor(b / C) + 0.5) * T;
            const dx = tx - me.x, dy = ty - me.y;
            const d = len(dx, dy);

            if (d < 1 || d > 250) continue;

            const wall = cast(me.x, me.y, dx / d, dy / d, d);

            if (hitAxis === 0 && hitCell === b &&
                wall >= muzzle - 3 &&
                (!drillTarget || wall < drillTarget.d))
                drillTarget = {
                    a: Math.atan2(dy, dx), d: wall, cell: b
                };
        }
    }

    if (guideIndex > 0) m.path = m.path.slice(guideIndex);

    let fetching = !!m.item;

    if (fetching) {
        const dx = m.item.x - me.x, dy = m.item.y - me.y;
        const d = len(dx, dy);
        const length = Math.max(0, d - pickupR + 3);
        const tx = me.x + dx * length / Math.max(1, d);
        const ty = me.y + dy * length / Math.max(1, d);

        if (d < 205 && canDrive(me.x, me.y, tx, ty))
            guide = {x: tx, y: ty};
    }

    if (guideIndex < 0 && !fetching) {
        if (returning || !focus) guide = {x: zx, y: zy};
        else if (hunter) guide = {x: focus.e.x, y: focus.e.y};
        else if (reserved.length)
            guide = {x: reserved[0].p.x, y: reserved[0].p.y};
    }

    const targeted = !!(titan && titan.los &&
        titan.aiming < 0.34 && titan.e.cooldown < 0.25);

    // 对泰坦有直达路线时，优先抢进近距离命中区。
    if (hunter && titan && !returning && !fetching &&
        titan.d > 95) {
        const tx = titan.e.x + titan.vx * 0.20;
        const ty = titan.e.y + titan.vy * 0.20;
        const dx = tx - me.x, dy = ty - me.y;
        const d = len(dx, dy);
        const desired = targeted && fragile ? 125 : 70;
        const delta = Math.max(0, d - desired);
        const x = me.x + dx * delta / Math.max(1, d);
        const y = me.y + dy * delta / Math.max(1, d);

        if (margin(x, y, delta / speed) > 7 &&
            canDrive(me.x, me.y, x, y))
            guide = {x, y};
    }

    const goalDist = len(guide.x - me.x, guide.y - me.y);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);

    // 按需展开预测点，撞墙后允许沿另一轴继续运动。
    const predStep = 0.075;
    const maxPred = Math.ceil(Math.min(2.7, life) / predStep) + 1;

    function extend(f, n) {
        if (!f.pred) {
            f.pred = [{x: f.e.x, y: f.e.y}];
            f.pvx = f.vx;
            f.pvy = f.vy;
        }

        n = Math.min(n, maxPred);

        while (f.pred.length <= n) {
            const a = f.pred[f.pred.length - 1];
            let x = a.x, y = a.y;
            const t = f.pred.length * predStep;
            const da = f.omega * predStep * Math.exp(-3.3 * t);
            const co = Math.cos(da), si = Math.sin(da);
            let vx = f.pvx * co - f.pvy * si;
            let vy = f.pvx * si + f.pvy * co;

            const damp = 1 - Math.min(0.62,
                f.unstable * 0.30 +
                Math.max(0, t - 0.55) * 0.27);

            const dx = vx * predStep * damp;
            const dy = vy * predStep * damp;

            if (fits(x + dx, y + dy, f.er - 0.12)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, f.er - 0.12)) x += dx;
                else vx = 0;

                if (fits(x, y + dy, f.er - 0.12)) y += dy;
                else vy = 0;
            }

            f.pvx = vx;
            f.pvy = vy;
            f.pred.push({x, y});
        }
    }

    let px = 0, py = 0, aimD = 0;

    function predict(f, t) {
        const z = clamp(t / predStep, 0, maxPred - 0.001);
        const i = Math.floor(z), u = z - i;

        extend(f, i + 1);
        const a = f.pred[i], b = f.pred[i + 1];

        px = a.x + (b.x - a.x) * u;
        py = a.y + (b.y - a.y) * u;
    }

    function leadFactor(f, d) {
        const speedBound = Math.max(speed * terrain(f.e.x, f.e.y), f.v);
        const safe = muzzle + (f.er + br - 2) * bs /
            Math.max(1, speedBound);

        const u = clamp((d - safe * 0.73) /
            Math.max(55, safe * 0.85), 0, 1);

        let lead = 0.16 + 0.80 * u;

        if (f.straight > 11) lead += 0.10 * u;
        if (f.unstable > 0.26) lead *= 0.80;
        if (f.unstable > 0.50) lead *= 0.72;
        if (f.reversals > 1.1 && f.straight < 8) lead *= 0.77;

        if (d > 170 && f.straight < 8 && m.serial % 4 === 2)
            lead *= 0.70;

        return clamp(lead, 0.10, 1.03);
    }

    function intercept(f, ox, oy, lead) {
        let x = f.e.x, y = f.e.y;

        for (let k = 0; k < 3; k++) {
            const d = len(x - ox, y - oy);
            const t = Math.max(0, (d - muzzle) / bs);

            predict(f, t * lead);
            x = px;
            y = py;
        }

        aimD = len(x - ox, y - oy);
    }

    function shotValue(f, d, a, bank) {
        const e = f.e;
        const hitDamage = damage * (1 + (bank ? bonus : 0));
        const lethal = !e.shield && e.hp <= hitDamage + 0.001;
        const slew = Math.abs(wrap(a - me.turretAngle)) / turret;

        let confidence = 1 / (1 + Math.pow(
            Math.max(0, d - 93) / (f.v < 14 ? 300 : 195), 1.52
        ));

        confidence *= 1 - Math.min(0.39,
            f.unstable * Math.max(0, d - 95) / 445);

        if (bank) confidence *= 0.81;

        let value = confidence * (e.shield ? 83 : 105);

        value -= Math.max(0, slew - cooldown) * 76 + slew * 9;

        if (lethal) value += 31 + 108 * confidence;
        else if (!e.shield && e.hp <= hitDamage * 2)
            value += 37 * confidence;
        else if (boss)
            value += clamp(1 - e.hp / Math.max(1, e.maxHp), 0, 1) *
                36 * confidence;

        if (e.id === m.target) value += boss ? 17 : 6;
        if (e.rapid > 0) value += 12;
        if (f.v < 10) value += 8;
        if (!bank && d < 108) value += 30;
        if (bank) value -= bonus > 0 ? 4 : 17;
        if (bank && f.los) value -= 16;
        if (d > 570 && f.v > 30) value -= (d - 570) * 0.05;

        return value;
    }

    let shot = null, shotScore = -Infinity;
    let fallbackAngle = me.turretAngle, fallbackScore = -Infinity;
    let weakBrick = null;

    function considerDirect(f, lead, discount) {
        intercept(f, me.x, me.y, lead);

        const d = aimD;
        if (d < 0.01 || d > range) return false;

        const ux = (px - me.x) / d, uy = (py - me.y) / d;
        const a = Math.atan2(uy, ux);
        const value = shotValue(f, d, a, false) - discount;
        const fallback = value + (f.los ? 20 : 0) - f.d * 0.015;

        if (fallback > fallbackScore) {
            fallbackScore = fallback;
            fallbackAngle = a;
        }

        const wall = cast(me.x, me.y, ux, uy,
            Math.max(muzzle, d - (f.er + br) * 0.78));

        if (hitAxis === -1) {
            if (value > shotScore) {
                shotScore = value;
                shot = {
                    f, a, d, tx: px, ty: py,
                    face: null, hole: false
                };
            }
            return true;
        }

        if (hitAxis === 0 && hitCell >= 0 &&
            wall >= muzzle - 3 && wall < 315) {
            const i = hitCell;
            const score = value + (brickHP(i) === 1 ? 23 : 0)
                - wall * 0.035;

            if (!weakBrick || score > weakBrick.score)
                weakBrick = {a, d: wall, cell: i, score};
        }

        return false;
    }

    for (const f of foes) {
        if (f.d > range + 100) continue;

        const ok = considerDirect(f, leadFactor(f, f.d), 0);

        if (!ok && f.los && f.d < 410)
            considerDirect(f, 0.18, 7);
    }

    function onFace(f, q) {
        if (q < f.lo + 1.4 || q > f.hi - 1.4) return false;

        for (const span of f.spans) {
            if (q < span[0] + 1.4) return false;
            if (q <= span[1] - 1.4) return true;
        }
        return false;
    }

    function clearBank(x, y, ux, uy, face, end) {
        const v = face.axis === 1 ? ux : uy;
        if (Math.abs(v) < 0.13) return false;

        const t = (face.p - (face.axis === 1 ? x : y)) / v;

        if (t <= muzzle + 0.2 || t >= end - 0.5) return false;

        const q = face.axis === 1 ? y + uy * t : x + ux * t;
        if (!onFace(face, q)) return false;

        const d = cast(x, y, ux, uy, t + 1.1);

        if (hitAxis !== face.axis || Math.abs(d - t) > 0.7)
            return false;

        x += ux * d;
        y += uy * d;

        if (face.axis === 1) ux = -ux;
        else uy = -uy;

        x += ux * 0.25;
        y += uy * 0.25;

        cast(x, y, ux, uy, Math.max(0, end - d - 0.25));
        return hitAxis === -1;
    }

    function considerBank(f, face) {
        const xAxis = face.axis === 1;
        const sc = xAxis ? me.x : me.y;
        const ec = xAxis ? f.e.x : f.e.y;

        if ((sc - face.p) * face.side < 5 ||
            (ec - face.p) * face.side < -70) return;

        const ox = xAxis ? 2 * face.p - me.x : me.x;
        const oy = xAxis ? me.y : 2 * face.p - me.y;
        const approx = len(f.e.x - ox, f.e.y - oy);

        if (approx > Math.min(range + 80, 760)) return;

        const along = xAxis ? f.e.y : f.e.x;
        const here = xAxis ? me.y : me.x;
        const reach = speed * boost * Math.min(2.2, approx / bs + 0.1);

        if (Math.max(here, along + reach) < face.lo ||
            Math.min(here, along - reach) > face.hi) return;

        intercept(f, ox, oy, leadFactor(f, approx));

        const d = aimD;
        if (d < muzzle + 10 || d > Math.min(range, 735)) return;
        if (((xAxis ? px : py) - face.p) * face.side < 2) return;

        const tx = xAxis ? 2 * face.p - px : px;
        const ty = xAxis ? py : 2 * face.p - py;
        const ux = (tx - me.x) / d, uy = (ty - me.y) / d;
        const a = Math.atan2(uy, ux);
        const value = shotValue(f, d, a, true);

        if (value <= shotScore) return;

        if (!clearBank(me.x, me.y, ux, uy, face,
            d - (f.er + br) * 0.69)) return;

        shotScore = value;
        shot = {a, d, f, face, tx, ty, hole: false};
    }

    if (maxBounce > 0 && m.bank) {
        const f = foes.find(q => q.e.id === m.bank.id);
        const face = m.faces[m.bank.index];

        if (f && face) considerBank(f, face);
    }

    const bankDue = maxBounce > 0 &&
        (!shot || shotScore < 78 || cooldown < 0.14) &&
        (cooldown < 0.22 || tick % 5 === 0 || !m.bank);

    if (bankDue) {
        const limit = Math.min(foes.length, boss ? 5 : 2);

        for (let i = 0; i < limit; i++) {
            const f = foes[i];

            if (f.d > 730 || (f.los && f.d < 148 && shot)) continue;
            if (shot && shotScore > 114 && f.e.hp > damage) continue;

            for (const face of m.faces) considerBank(f, face);
        }
    }

    const emergency = shot && !shot.face &&
        (shot.d < 116 || (!shot.f.e.shield &&
            shot.f.e.hp <= damage + 0.001));

    if (drillTarget && !emergency &&
        (!shot || (returning && free < 42) ||
         (hunter && shotScore < 29 && firstBrick <= 2))) {
        shot = {
            a: drillTarget.a, d: drillTarget.d,
            cell: drillTarget.cell, f: null, face: null, hole: true
        };
    } else if (!shot && weakBrick &&
               (hunter || returning || nearestDist < 250)) {
        shot = {
            a: weakBrick.a, d: weakBrick.d,
            cell: weakBrick.cell, f: null, face: null, hole: true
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

    const aimAngle = shot ? shot.a : fallbackAngle;

    // 敌弹预测按固定时间切片，保留首次反弹后的真实路线。
    const step = dt * 3;
    const horizonGoal = tiny ? 0.60 :
        nearestDist < 135 ? 0.75 : 0.85;
    const steps = clamp(Math.round(horizonGoal / step), 10, 22);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0, urgentTime = Infinity, urgentAngle = null;

    function addSegment(id, x, y, vx, vy, t0, t1,
                        weight, extra, virtual) {
        if (t1 <= t0 + 1e-6) return;

        const rx = x - me.x, ry = y - me.y;
        const vv = vx * vx + vy * vy;
        const t = clamp(-(rx * vx + ry * vy) /
            Math.max(1, vv), 0, t1 - t0);
        const close = len(rx + vx * t, ry + vy * t);

        if (close > rad + br + 17 + speed * boost * t1) return;

        if (!virtual && close < rad + br + 29 &&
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
                lo, hi, weight, extra, virtual
            });
        }
    }

    for (const b of bullets) {
        if (b.owner === me.id) continue;

        if (hunter && (b.team === me.team ||
            allies.some(a => a.id === b.owner))) continue;

        if (!boss && !hunter && !rules.friendlyFire &&
            b.team != null && b.team === me.team) continue;

        let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
        const v = len(vx, vy);

        if (v < 0.01 || len(x - me.x, y - me.y) >
            (v + speed * boost) * horizon + rad + br + 15)
            continue;

        const id = threatCount++;
        const already = b.bounces || 0;
        const left = Math.max(0, (b.maxBounces ?? maxBounce) - already);
        const base = (b.damage || enemyDamage) /
            Math.max(0.01, 1 + already * bonus);

        let t = 0;

        for (let n = 0; n <= Math.min(4, left) && t < horizon; n++) {
            const ux = vx / v, uy = vy / v;
            const distance = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis;
            const end = t + distance / v;
            const dmg = base * (1 + (already + n) * bonus);

            let weight = clamp(dmg / Math.max(1, rules.damage), 0.5, 3.5);
            if (!me.shield && dmg >= me.hp) weight *= 1.6;

            addSegment(id, x, y, vx, vy, t, end,
                weight, 0.7 + n * 1.45, false);

            if (axis <= 0 || n === left || end >= horizon) break;

            x += ux * distance;
            y += uy * distance;

            if (axis === 1) vx = -vx;
            else vy = -vy;

            x += vx / v * 0.22;
            y += vy / v * 0.22;
            t = end + 0.22 / v;
        }
    }

    // 装填即将结束且炮塔接近对准的敌人，生成低权重预警。
    const readyFoes = [];

    for (let i = 0; i < Math.min(foes.length, boss ? 7 : 3); i++) {
        const f = foes[i], e = f.e;
        const delay = Math.max(0, e.cooldown || 0);

        if (!f.los || f.d > 330 || f.d < 1 ||
            delay > 0.39 || f.aiming > 0.34 + delay * turret)
            continue;

        readyFoes.push(f);

        if (delay > 0.21 ||
            f.aiming > 0.34 + turret * delay) continue;

        const center = Math.atan2(-f.dy, -f.dx);
        const a = e.turretAngle +
            clamp(wrap(center - e.turretAngle),
                -turret * (delay + dt), turret * (delay + dt));

        const ux = Math.cos(a), uy = Math.sin(a);
        const em = f.er + br - inset;
        const x = e.x + ux * em, y = e.y + uy * em;
        const distance = cast(x, y, ux, uy,
            bs * Math.max(0, horizon - delay));

        addSegment(threatCount++, x, y, ux * bs, uy * bs,
            delay, delay + distance / bs,
            hunter ? 1.24 : 0.82, 1.3, true);
    }

    // 运动候选包含倒车、转弯、短暂停车换向和跟随路径。
    const actions = [];
    const seen = {};

    function action(heading, drive, wait, follow, spin, flip) {
        const key = Math.round(wrap(heading - me.angle) * 25) +
            "/" + drive + "/" + wait + "/" + (follow ? 1 : 0) +
            "/" + spin + "/" + flip;

        if (seen[key]) return;
        seen[key] = true;

        actions.push({heading, drive, wait, follow, spin, flip});
    }

    function travel(a, wait, follow, power) {
        const reverse = Math.abs(wrap(a - me.angle)) > PI / 2;

        action(reverse ? a + PI : a,
            (reverse ? -1 : 1) * (power || 1),
            wait, follow, 0, 0);
    }

    for (let sign = -1; sign <= 1; sign += 2) {
        action(me.angle, sign, 0, false, 0, 0);
        action(me.angle + 0.60, sign, 0, false, 0, 0);
        action(me.angle - 0.60, sign, 0, false, 0, 0);
        action(me.angle + 1.30, sign, 0, false, 0, 0);
        action(me.angle - 1.30, sign, 0, false, 0, 0);
        action(me.angle, sign, 0, false, 1, 0);
        action(me.angle, sign, 0, false, -1, 0);

        if (tiny || urgentTime < 0.55 || targeted) {
            action(me.angle, sign * 0.57, 0, false, 1, 0);
            action(me.angle, sign * 0.57, 0, false, -1, 0);
            action(me.angle, sign, 0, false, 0,
                Math.max(3, Math.floor(steps * 0.44)));
        }
    }

    if (goalDist > 2) {
        travel(goalAngle, 0, true);
        travel(goalAngle + 0.35, 0, false);
        travel(goalAngle - 0.35, 0, false);

        const diff = Math.abs(wrap(goalAngle - me.angle));

        if (Math.min(diff, PI - diff) > 0.68 || escaping)
            travel(goalAngle, 2, true);
    }

    let stance = goalAngle;

    if (focus) {
        const radial = Math.atan2(focus.dy, focus.dx);
        stance = radial + PI / 2;

        travel(stance, 0, false);
        travel(stance + PI, 0, false);
        travel(radial, 0, false);

        if (focus.d < 290) {
            travel(radial + PI, 0, false);
            travel(radial + PI * 0.66, 0, false);
            travel(radial - PI * 0.66, 0, false);
            travel(radial + PI * 0.32, 0, false);
            travel(radial - PI * 0.32, 0, false);

            if (tiny || hunter) {
                travel(stance, 0, false, 0.66);
                travel(stance + PI, 0, false, 0.66);
            }
        }
    }

    if (urgentAngle !== null) {
        travel(urgentAngle, 0, false);
        travel(urgentAngle + PI, 0, false);
        travel(urgentAngle, 2, false);
        travel(urgentAngle + PI, 2, false);
    }

    if (active && (free < 105 || tiny)) {
        const inward = Math.atan2(zy - me.y, zx - me.x);

        travel(inward, 0, false);
        travel(inward + 0.65, 0, false);
        travel(inward - 0.65, 0, false);
        travel(inward + 1.08, 0, false);
        travel(inward - 1.08, 0, false);
    }

    if (Math.abs(wrap(stance - me.angle)) > PI / 2) stance += PI;

    if (urgentTime < 0.58 || !focus || drillTarget ||
        goalDist < 11 || escaping) {
        action(stance, 0, 0, false, 0, 0);
        action(me.angle, 0, 0, false, 0, 0);
    }

    if (escaping) {
        action(me.angle + 0.97, m.escapeSign, 0, false, 0, 0);
        action(me.angle - 0.97, m.escapeSign, 0, false, 0, 0);
    }

    const nearbyAllies = allies.filter(a =>
        len(a.x - me.x, a.y - me.y) < 145);

    const nearbyItems = items.filter(q =>
        q.d < pickupR + speed * boost * horizon + 20 &&
        (q.gain > 0 || q.stage));

    const localFoes = foes.filter(f => f.d < 490).slice(0, 9);

    function localRisk(x, y, t) {
        let risk = 0, count = 0;
        const future = Math.min(0.34, t) * 0.77;

        for (const f of localFoes) {
            const e = f.e;
            const ex = e.x + f.vx * future;
            const ey = e.y + f.vy * future;
            const dx = x - ex, dy = y - ey;
            const d = len(dx, dy);
            const contact = rad + f.er;

            if (d < contact + 3)
                risk += (contact + 3 - d) * (tiny ? 0.8 : 1.65);

            if (d > 435 || !visible(x, y, ex, ey)) continue;

            count++;

            const aimed = Math.abs(wrap(
                Math.atan2(dy, dx) - e.turretAngle
            )) < 0.36;

            if (hunter) {
                const danger = aimed && e.cooldown < t + 0.15;

                if (danger && !me.shield) {
                    risk += Math.max(0, 155 - d) *
                        (fragile ? 0.19 : 0.084);
                    if (e.rapid > 0) risk += 5;
                }

                if (!returning && !fetching) {
                    if (d >= contact + 3 && d < 109)
                        risk -= danger && fragile ? 3 : 14;
                    else if (d < 170) risk -= 7;
                }
            } else {
                let danger = Math.max(0, (395 - d) / 51);

                if (d < 155)
                    danger += (155 - d) * (tiny ? 0.045 : 0.087);

                if (e.rapid > 0) danger *= 1.43;
                if (e.cooldown < t + 0.17 && aimed)
                    danger *= 1.34;

                if (!e.shield && e.hp <= damage &&
                    d < 135 && cooldown < 0.2)
                    danger *= 0.40;

                risk += danger;
            }
        }

        if (!hunter) {
            risk += Math.max(0, count - 1) * (boss ? 10.5 : 7);

            if (count === 1 && cooldown < 0.22) risk -= 5;
            if (count === 0 && boss && cooldown > 0.2) risk -= 5;
        }

        for (const a of nearbyAllies) {
            const ax = a.x + (a.vx || 0) * future * 0.75;
            const ay = a.y + (a.vy || 0) * future * 0.75;
            const d = len(x - ax, y - ay);
            const contact = rad + (a.radius || 18);

            if (d < contact + 4)
                risk += (contact + 4 - d) * (tiny ? 0.31 : 0.85);
        }

        return risk * (fragile ? 1.24 : me.shield ? 0.77 : 1) *
            (returning ? 0.54 : fetching ? 0.74 : 1);
    }

    const risks = new Array(threatCount).fill(0);
    const earlyStep = Math.min(4, Math.floor(steps / 2) - 1);
    const midStep = Math.floor(steps / 2);

    let navWeight = returning ? 1.44 :
        fetching ? 1.42 :
        hunter && (!titan || !titan.los || titan.d > 145) ? 1.12 :
        goalDist > 37 ? 0.78 : 0.30;

    if (tiny && !fetching && free >= 0)
        navWeight = returning ? 0.77 : 0.29;

    const guideInward = goalDist > 1 && rho > 1
        ? ((guide.x - me.x) * (zx - me.x) +
           (guide.y - me.y) * (zy - me.y)) / (goalDist * rho)
        : 1;

    let bestMove = 0, bestTurn = 0, bestValue = -Infinity;

    for (const ac of actions) {
        let x = me.x, y = me.y, a = me.angle;
        let firstMove = 0, firstTurn = 0;
        let score = 0, loss = 0, blocked = 0;
        let traveled = 0, minGoal = goalDist;
        let earlyProgress = 0, earlyDistance = 0;
        let lateralTravel = 0, earlyLateral = 0;
        let pickupValue = 0, approach = 0;
        let leastMargin = Infinity, shieldSaving = 0;
        let wastedHeal = false;
        let earlyBlocked = 0;

        risks.fill(0);

        for (let k = 0; k < steps; k++) {
            const oldX = x, oldY = y;
            const time = (k + 1) * step;
            let heading = ac.heading;
            let drive = k < ac.wait ? 0 : ac.drive;

            if (ac.flip && k >= ac.flip) drive = -drive;

            if (ac.follow) {
                const gd = len(guide.x - x, guide.y - y);

                if (gd < 3) {
                    drive = 0;
                    heading = a;
                } else {
                    heading = Math.atan2(guide.y - y, guide.x - x);
                    if (ac.drive < 0) heading += PI;

                    const error = Math.abs(wrap(heading - a));

                    if (error > 1.15) drive *= 0.29;
                    else if (error > 0.76) drive *= 0.64;

                    if (gd < speed * step)
                        drive *= gd / Math.max(1, speed * step);
                }
            }

            const delta = wrap(heading - a);
            const da = ac.spin
                ? ac.spin * chassis * step
                : clamp(delta, -chassis * step, chassis * step);

            if (k === 0) {
                firstMove = drive;
                firstTurn = ac.spin ||
                    clamp(delta / (chassis * dt), -1, 1);
            }

            const mid = a + da * 0.66;
            a = wrap(a + da);

            const scale = terrain(x, y);
            const distance = speed * scale * drive * step;
            const dx = Math.cos(mid) * distance;
            const dy = Math.sin(mid) * distance;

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
            const lost = Math.max(0, Math.abs(distance) - actual);

            traveled += actual;
            blocked += lost;
            if (k <= earlyStep) earlyBlocked += lost;

            // 同一炮弹在不同时间片只记最大风险。
            for (const b of slices[k]) {
                const rx = b.x - oldX, ry = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const u = clamp(-(rx * vx + ry * vy) /
                    Math.max(0.0001, vx * vx + vy * vy), b.lo, b.hi);

                const d2 = sq(rx + vx * u) + sq(ry + vy * u);
                const hit = rad + br + b.extra;

                if (d2 > sq(hit + 15)) continue;

                const d = Math.sqrt(d2);
                let penalty = 0;

                if (b.virtual) {
                    penalty = Math.max(0, hit + 8 - d) *
                        (hunter ? 1.72 : 1.05);
                    if (d < hit) penalty += hunter ? 14 : 7;
                } else {
                    penalty = Math.max(0, hit + 15 - d) * 1.12;
                    penalty += Math.max(0, hit + 5 - d) * 8.3;

                    if (d < hit)
                        penalty += boss ? 300 : 420;
                }

                penalty *= b.weight * (1 - 0.24 * (k + u) / steps);

                if (penalty > risks[b.id]) {
                    loss += penalty - risks[b.id];
                    risks[b.id] = penalty;
                }

                const shieldAvailable = me.shield ||
                    (boss && me.shieldRegen > 0 &&
                     me.shieldRegen + 0.04 < time);

                if (!b.virtual && shieldAvailable && d < hit)
                    shieldSaving = Math.max(shieldSaving,
                        Math.min(penalty * 0.72, boss ? 275 : 365));
            }

            const z = margin(x, y, time);
            leastMargin = Math.min(leastMargin, z);

            const buffer = tiny ? 9 : returning ? 36 : 25;

            score -= Math.max(0, buffer - z) * step *
                (tiny ? 0.76 : 0.45);

            if (z < 0) {
                score -= zDamage * step *
                    (fragile ? 11 : boss ? 6.7 : 8.4);
                score -= Math.min(60, -z) * step * 1.3;
            }

            if (scale < 1) score -= step * 7;

            if (k === earlyStep || k === midStep || k === steps - 1)
                score -= localRisk(x, y, time) * 0.54;

            const gd = len(guide.x - x, guide.y - y);
            minGoal = Math.min(minGoal, gd);

            if (k === earlyStep) {
                earlyProgress = goalDist - gd;
                earlyDistance = len(x - me.x, y - me.y);
            }

            if (focus && focus.los && focus.d > 1) {
                const lateral = (tx * focus.dy - ty * focus.dx) / focus.d;

                lateralTravel += Math.abs(lateral);
                if (k <= earlyStep) earlyLateral += lateral;
            }

            for (const f of readyFoes) {
                const release = Math.max(0, f.e.cooldown || 0);

                if (time < release - 0.08 || time > release + 0.23)
                    continue;

                const lateral = Math.abs(tx * f.dy - ty * f.dx) /
                    Math.max(1, f.d);

                score += lateral * (f.d < 155 ? 0.57 : 0.29) /
                    Math.max(1, readyFoes.length);
            }

            if (k % 2 === 0 || k === steps - 1) {
                for (const q of nearbyItems) {
                    const p = q.p;
                    const d = len(x - p.x, y - p.y);

                    if (q.stage) {
                        if (d < pickupR + 2) wastedHeal = true;
                        continue;
                    }

                    let gain = q.gain;

                    if (margin(p.x, p.y, time) < -6)
                        gain *= 0.13;

                    if (returning && len(p.x - zx, p.y - zy) > rho)
                        gain *= 0.20;

                    if (time > q.rival + 0.45) gain *= 0.42;

                    if (d <= pickupR) {
                        pickupValue = Math.max(pickupValue,
                            Math.min(boss ? 235 : 156, gain * 0.83) *
                            (1 - 0.19 * k / steps));
                    } else {
                        approach = Math.max(approach,
                            Math.min(26, Math.max(0, q.d - d) *
                                (fetching ? 0.42 : 0.23)));
                    }
                }
            }
        }

        const endDist = len(guide.x - x, guide.y - y);
        const displacement = len(x - me.x, y - me.y);
        const progress = goalDist - endDist;
        const passThrough = goalDist - minGoal;

        score += navWeight *
            (0.67 * progress + 0.33 * passThrough);

        score += earlyProgress *
            (returning ? 0.67 : fetching ? 0.61 : 0.31);

        score -= blocked * (escaping ? 0.95 : 0.53);
        score -= earlyBlocked * 0.58;
        score += pickupValue || approach;

        if (wastedHeal) score -= returning ? 34 : 158;

        if (active && pressure > 0 && guideInward > -0.15) {
            const inward = rho - len(x - zx, y - zy);
            score += inward * pressure * (tiny ? 0.31 : 0.61);
        }

        if (leastMargin < 0 && free >= 0)
            score -= Math.min(42, -leastMargin * 2.4 + 5);

        if (focus && focus.los && focus.d > 1) {
            const netLateral = Math.abs(
                (x - me.x) * focus.dy - (y - me.y) * focus.dx
            ) / focus.d;

            const combat = focus.d < 285;
            let mobility = returning && !tiny ? 0.50 :
                fetching ? 0.48 : 1;

            if (hunter && !targeted && focus.d > 125)
                mobility *= 0.52;

            score += mobility * (
                lateralTravel * (combat ? 0.21 : 0.10) +
                netLateral * (combat ? 0.19 : 0.09) +
                Math.abs(earlyLateral) * (combat ? 0.34 : 0.14)
            );

            if (combat) {
                score += Math.min(68, traveled) * (tiny ? 0.18 : 0.087);

                if (earlyDistance < 6 && urgentTime > 0.25 &&
                    !drillTarget) score -= 10;

                if (traveled < 12 && !drillTarget) score -= 14;
            }

            if (earlyLateral * m.orbit > 0 && urgentTime > 0.31)
                score += 3.2;

            if (hunter && titan && !returning && !fetching) {
                const ex = titan.e.x + titan.vx * 0.26;
                const ey = titan.e.y + titan.vy * 0.26;
                const d = len(x - ex, y - ey);
                const ideal = targeted && fragile ? 130 :
                    targeted && !me.shield ? 98 : 71;

                const before = Math.abs(titan.d - ideal);
                const after = Math.abs(d - ideal);

                score += clamp(before - after, -95, 95) *
                    (titan.d > 140 ? 0.47 : 0.32);

                if (visible(x, y, ex, ey)) {
                    if (d < 113 && d > rad + titan.er)
                        score += cooldown < horizon ? 22 : 12;
                    else if (d < 180) score += 9;
                } else if (cooldown < 0.28 && !targeted)
                    score -= 19;

                if (titan.e.cooldown > 0.35 &&
                    titan.d > 110 && d < titan.d)
                    score += Math.min(19, (titan.d - d) * 0.28);
            }

            if (focus.d < 160 && focus.e.cooldown <= dt * 2 &&
                focus.aiming < 0.35 && urgentTime > 0.14 &&
                tick - m.lastSwap > 11 &&
                Math.abs(m.lastDrive) > 0.7 &&
                firstMove * m.lastDrive < 0 &&
                Math.abs(earlyLateral) > 8)
                score += 7;
        }

        if (goalDist > 24 && displacement < 5 && !drillTarget)
            score -= 14;

        if (returning && goalDist > 20 &&
            earlyProgress < 1 && !drillTarget) score -= 14;

        if (Math.abs(firstMove) < 0.1 && focus && focus.los &&
            urgentTime > 0.28 && !drillTarget)
            score -= 9;

        if (escaping) {
            score += earlyDistance * 1.7;

            if (firstMove * m.escapeSign > 0) score += 14;
            if (firstTurn * m.escapeTurn > 0.5) score += 4;
            if (displacement < 12) score -= 26;
        }

        // 避免在没有迫近实弹时反复切换档位。
        if (firstMove * m.driveSign < 0 &&
            !escaping && urgentTime > 0.30) {
            const since = tick - m.lastSwap;
            score -= since < 9 ? 15 : since < 16 ? 7 : 2.8;
        }

        if (Math.abs(firstTurn) > 0.8) score -= 0.24;

        score -= Math.max(0, loss - shieldSaving);

        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    // 在本帧炮塔可达角度上复核实际弹道和移动后的发射位置。
    function verify(q, x, y, a) {
        const ux = Math.cos(a), uy = Math.sin(a);

        if (q.hole) {
            const d = cast(x, y, ux, uy, q.d + 12);

            return hitAxis === 0 && hitCell === q.cell &&
                d >= muzzle - 3 && Math.abs(d - q.d) < 12;
        }

        const dx = q.tx - x, dy = q.ty - y;
        const along = dx * ux + dy * uy;
        const miss = Math.abs(dx * uy - dy * ux);
        const hitR = q.f.er + br;

        if (along <= 0 || miss > hitR * (q.face ? 0.71 : 0.91))
            return false;

        const front = along -
            Math.sqrt(Math.max(0, hitR * hitR - miss * miss));

        if (front > range) return false;

        if (q.face)
            return clearBank(x, y, ux, uy, q.face,
                Math.max(front + 0.6, along - hitR * 0.65));

        cast(x, y, ux, uy, Math.max(muzzle, front + 0.9));
        return hitAxis === -1;
    }

    let fire = false;

    if (shot && cooldown <= dt * 1.05) {
        const delta = wrap(aimAngle - me.turretAngle);
        const reachable = me.turretAngle +
            clamp(delta, -turret * dt, turret * dt);

        const er = shot.f ? shot.f.er : rad;
        const accuracy = shot.hole ? 0.62 :
            shot.face ? 0.42 :
            shot.d < 111 ? 0.78 : 0.58;

        const tolerance = Math.asin(Math.min(0.95,
            (er + br) * accuracy / Math.max(1, shot.d)));

        if (Math.abs(delta) <= tolerance + turret * dt * 0.90) {
            const a = me.angle + bestTurn * chassis * dt;
            const travel = bestMove * speed *
                terrain(me.x, me.y) * dt;
            const dx = Math.cos(a) * travel;
            const dy = Math.sin(a) * travel;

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
        }
    }

    if (Math.abs(bestMove) > 0.2) {
        const sign = bestMove > 0 ? 1 : -1;

        if (m.driveSign && sign !== m.driveSign)
            m.lastSwap = tick;

        m.driveSign = sign;
    }

    m.lastX = me.x;
    m.lastY = me.y;
    m.lastDrive = bestMove;

    let say;

    if (tick === 0) {
        say = boss ? "九百血，来一个少一个。" :
            "我贴近打，你们封退路。";
    } else if ((me.kills || 0) > m.lastKills) {
        say = boss ? "围着打？先少一辆。" : "最后一炮归我。";
    } else if (boss && fetching && m.item.type === "heal" &&
               missing > hpMax * 0.27 && tick - m.lastSay > 420) {
        say = "维修包先给大车留着。";
    } else if (fire && shot && shot.face &&
               tick - m.lastSay > 460) {
        say = "钢墙还够借一次。";
    } else if (hunter && titan && titan.d < 95 &&
               fire && tick - m.lastSay > 480) {
        say = "这么大个目标，贴近点。";
    } else if (boss && focus &&
               focus.e.botId === "gemini-neon" &&
               focus.d < 130 && tick - m.lastSay > 520) {
        say = "Neon，这次我血厚。";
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