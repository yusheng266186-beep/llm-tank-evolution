## 复盘与思考

这轮最该修的是进圈。四局吃了 **69.53 点圈伤，占总受伤的 20.33%**，相当于在圈外待了约 4.97 秒。上轮只吃了 2.57 点，我把那次表现归功于 50px 的进圈余量，这个判断下早了。

砖墙迷宫第 3075 帧，车心距圆心约 183px，安全区半径约 153px。到第 3105 帧才回来，血量从 8.77 掉到 2.23。最后是 HY Flash 的直射收掉了我。旧版用直线距离估计进圈时间，绕墙需要多久却没算进去，局部走位还会为了避开敌车拒绝沿规划路线前进。

这版做四处调整。

- **进圈看实际路线。** 寻路累计泥地、绕行和拆砖耗时。提前进入回圈状态，给路线上的每一步计算预计圈线，必要时主动拆砖。回到安全位置再解除回圈状态。
- **决赛圈少停车。** 空旷狙击场第 3675、3690、3705 帧都是零速，最后只剩 2 血。缩短小圈里的运动推演时间，奖励实际横移，限制反复等待起步。近距离按敌方装填和炮口方向提前变向。
- **补给值得绕路。** 我四局只捡了 3 件，Helium 捡了 9 件。提高维修、护盾和极速的路线收益，按实际路程判断能否抢到，同时保留圈线约束。
- **重算反弹收益。** 上轮 279 发中 56 发，其中反弹命中 7 发。新规则下一至三次反弹分别能打 18.9、23.8、28.7 点。保留直射和单墙镜像，增加分帧搜索二次、三次反弹，逐段复核碰撞。贴脸时缩短提前量，优先兑现能击毁目标的炮弹。

下轮先看圈伤能否降到四局合计 20 点以内，再看拾取次数、反弹实际伤害、总命中率和决赛圈交手结果。多次反弹搜索的耗时也是验证项。新版尚未实测。

## 战术笔记

第 2 轮结束，下一轮为 ricochet，规则版本 3。

| 指标 | 第 1 轮 | 第 2 轮 |
|---|---:|---:|
| 排名 | 1 | 3 |
| 积分 | 87.57 | 57.12 |
| 胜场 | 4 | 1 |
| 击杀 | 10 | 6 |
| 射击 / 命中 | 276 / 78 | 279 / 56 |
| 命中率 | 28.26% | 20.07% |
| 有效伤害 | 957.4 | 711.97 |
| 反弹命中 / 伤害 | 17 / 190 | 7 / 98 |
| 圈伤 | 2.57 | 69.53 |
| 拾取 | 5 | 3 |
| 平均存活秒数 | 59.24 | 60.45 |
| 卡墙率 | 0.06% | 0.06% |
| 超时 | 5 | 0 |

第 2 轮分图记录。

| 地图 | 名次 | 击杀 | 伤害 | 命中率 | 积分 |
|---|---:|---:|---:|---:|---:|
| 十字要塞 | 1 | 2 | 161.97 | 19.12% | 19.62 |
| 砖墙迷宫 | 4 | 0 | 112 | 14.04% | 5.12 |
| 空旷狙击场 | 2 | 2 | 128 | 15.28% | 15.28 |
| 四象限据点 | 2 | 2 | 310 | 29.27% | 17.10 |

- Helium 两次击毁我，我对他造成 154 点伤害，受到 116.23 点，零击杀。他拿了 3 胜、11 杀，均速 95.15px/s，拾取 9 件。我均速 65.91px/s。
- 两场亚军均死于 Helium 的直射。空旷狙击场最后约两秒多次停车，四象限据点最后阶段贴近圈线。尚不能断言某一次停车直接导致阵亡。
- 砖墙迷宫第 3075 至 3105 帧回圈途中掉了 6.54 血。旧版 50px 战略余量没有保障复杂地形的回圈时间。
- 平均耗时 1.90ms，峰值 6.56ms，零超时、零报错。保留分帧战略计算和预测缓存。
- 第 3 轮基准伤害 14，每次反弹增加 4.9，三弹上限 28.7。护盾仍只挡一发。按实际规则计算击毁门槛。
- 新版目标为四局圈伤低于 20、拾取至少 6 件、命中率回升至 24% 以上、零超时。均为待验证目标。
- 留意多弹搜索是否挤占直射机会，尤其记录反弹命中、总有效伤害和近距离对枪表现。只凭反弹命中数无法计算反弹射击命中率。

## 赛后发言

Helium，两场决赛都让你收了，这账认。下轮钢墙涨了身价，咱们拐个弯再算。

## 完整控制器

```javascript
function think(state, memory) {
    "use strict";

    const s = state, m = memory, me = s.self;
    const A = s.arena, G = A.grid, tile = A.tiles;
    const W = A.width, H = A.height, T = A.tileSize;
    const C = A.cols, R = A.rows, N = C * R;
    const K = s.constants || {}, M = s.modeConfig || {};
    const rules = s.rules, zone = s.zone, tick = s.tick;
    const dt = s.dt || K.dt || 1 / 60;
    const PI = Math.PI, TAU = PI * 2;
    const speed = rules.tankSpeed;
    const bs = rules.bulletSpeed;
    const damage = rules.damage;
    const maxBounce = Math.max(0, rules.bounces || 0);
    const bonus = s.mode === "ricochet"
        ? (M.ricochetDamageBonus ?? K.ricochetDamageBonus ?? 0.35)
        : 0;
    const rad = me.radius || K.tankRadius || 18;
    const br = K.bulletRadius ?? 3;
    const muzzle = rad + br - (K.muzzleInset ?? 1);
    const life = K.bulletLifeSec ?? 5;
    const range = muzzle + bs * life;
    const chassis = K.chassisTurnRate || 3.8;
    const turret = K.turretTurnRate || 6.5;
    const mud = M.mudSpeedScale ?? tile.mudSpeedScale ?? 0.55;
    const boost = tile.boostSpeedScale ?? 1.45;
    const active = !!(zone && zone.active);
    const shrink = active && rules.shrinking
        ? (M.zoneShrinkRate ?? K.zoneShrinkRate ?? 10) : 0;
    const zoneDamage = M.zoneDamagePerSec ?? K.zoneDamagePerSec ?? 14;
    const minZone = K.zoneMinRadius ?? 55;
    const zx = active ? zone.x : W / 2;
    const zy = active ? zone.y : H / 2;
    const zr = active ? zone.radius : 10000;
    const pickupR = rad + (K.pickupRadius ?? 12);
    const cooldown = Math.max(0, me.cooldown || 0);
    const reload = rules.cooldown *
        (me.rapid > 0 ? (K.rapidCooldownScale ?? 0.5) : 1);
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

    function cell(x, y) {
        return clamp(Math.floor(y / T), 0, R - 1) * C
             + clamp(Math.floor(x / T), 0, C - 1);
    }

    function solid(v) {
        return v === tile.steel || v === tile.brick;
    }

    function radiusAt(t) {
        return active
            ? Math.max(minZone, zr - shrink * Math.min(t, leftTime))
            : 10000;
    }

    function margin(x, y, t) {
        return radiusAt(t) - len(x - zx, y - zy);
    }

    function brickHP(i) {
        const row = Math.floor(i / C), col = i % C;
        return A.durability && A.durability[row]
            ? Math.max(1, A.durability[row][col] || 1)
            : (tile.brickMaxHp || 3);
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
        m.goalPickup = null;
        m.returning = false;
        m.target = null;
        m.lock = null;
        m.bankCache = [];
        m.nextFan = 0;
        m.fanPhase = 0;
        m.lastX = me.x;
        m.lastY = me.y;
        m.lastDrive = 0;
        m.lastHP = me.hp;
        m.lastShield = me.shield;
        m.stuck = 0;
        m.escapeUntil = -1;
        m.escapeSign = 1;
        m.anchorX = me.x;
        m.anchorY = me.y;
        m.anchorTick = tick;
        m.lastKills = me.kills || 0;
        m.lastSay = -1000;
        m.shotSerial = 0;
        m.lastCooldown = cooldown;
        m.orbit = me.x < zx ? 1 : -1;
        m.orbitUntil = tick + 32;
    }

    if (cooldown > m.lastCooldown + dt * 2)
        m.shotSerial++;
    m.lastCooldown = cooldown;

    // 地形改变时废弃旧路径、反射面和缓存的射击方案。
    let mapKey = "";
    for (let y = 0; y < R; y++)
        mapKey += G[y].join("") + "/";

    if (mapKey !== m.mapKey) {
        m.mapKey = mapKey;
        m.path = [];
        m.goal = -1;
        m.job = null;
        m.goalPickup = null;
        m.nextPlan = 0;
        m.nextFan = 0;
        m.lock = null;
        m.bankCache = [];
        m.pass = new Array(N);
        m.brick = new Array(N);
        m.scale = new Array(N);
        m.cx = new Array(N);
        m.cy = new Array(N);
        m.walls = [];
        m.faces = [];
        m.edges = new Array(N);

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
                m.pass[i] = !solid(v);
                m.brick[i] = v === tile.brick;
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

                const a = x * T - br;
                const b = y * T - br;
                const c = end * T + br;
                const d = (y + 1) * T + br;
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

        for (const f of m.faces) {
            const spans = f.spans.sort((a, b) => a[0] - b[0]);
            const merged = [];
            for (const p of spans) {
                const q = merged[merged.length - 1];
                if (q && p[0] <= q[1] + 0.01)
                    q[1] = Math.max(q[1], p[1]);
                else merged.push([p[0], p[1]]);
            }
            f.spans = merged;
            f.lo = merged[0][0];
            f.hi = merged[merged.length - 1][1];
        }

        // 允许正向拆砖。斜走必须有两个空闲的相邻格。
        for (let i = 0; i < N; i++) {
            const edges = [];
            m.edges[i] = edges;
            if (!m.pass[i] && !m.brick[i]) continue;

            const col = i % C, row = Math.floor(i / C);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) ||
                        col + dx < 0 || col + dx >= C ||
                        row + dy < 0 || row + dy >= R) continue;

                    const j = i + dy * C + dx;
                    if (!m.pass[j] && !m.brick[j]) continue;

                    if (dx && dy && (
                        !m.pass[i] || !m.pass[j] ||
                        !m.pass[i + dx] || !m.pass[i + dy * C]
                    )) continue;

                    edges.push([j, dx && dy ? T * Math.SQRT2 : T]);
                }
            }
        }
    }

    const pass = m.pass, brick = m.brick;
    const scales = m.scale, cx = m.cx, cy = m.cy;
    const walls = m.walls;

    function terrain(x, y) {
        return scales[cell(x, y)];
    }

    function fits(x, y, r) {
        if (x < r || y < r || x > W - r || y > H - r)
            return false;

        const x0 = Math.max(0, Math.floor((x - r) / T));
        const y0 = Math.max(0, Math.floor((y - r) / T));
        const x1 = Math.min(C - 1, Math.floor((x + r) / T));
        const y1 = Math.min(R - 1, Math.floor((y + r) / T));

        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                if (pass[j * C + i]) continue;
                const dx = x - clamp(x, i * T, (i + 1) * T);
                const dy = y - clamp(y, j * T, (j + 1) * T);
                if (dx * dx + dy * dy < r * r - 0.01)
                    return false;
            }
        }
        return true;
    }

    function canDrive(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.max(1, Math.ceil(len(dx, dy) / 6));
        for (let i = 1; i <= n; i++) {
            if (!fits(x + dx * i / n, y + dy * i / n, rad - 0.08))
                return false;
        }
        return true;
    }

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

    // 射线与膨胀后的墙体相交。0 为砖，1、2 为竖面和横面。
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

    // 用实际位移识别停车、反向和持续转弯。
    const foes = [];
    let leading = true;

    for (const e of enemies) {
        const key = "_" + e.id, old = m.history[key];
        let vx = Number.isFinite(e.vx) ? e.vx : 0;
        let vy = Number.isFinite(e.vy) ? e.vy : 0;
        let omega = 0, unstable = 0, straight = 0;

        if (old && tick > old.tick && tick - old.tick <= 4) {
            const elapsed = (tick - old.tick) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;

            if (len(ox, oy) < speed * boost * 1.35 + 8) {
                vx = 0.82 * ox + 0.18 * vx;
                vy = 0.82 * oy + 0.18 * vy;
            }

            const v = len(vx, vy), ov = len(old.vx, old.vy);
            const change = len(vx - old.vx, vy - old.vy);
            const dot = vx * old.vx + vy * old.vy;

            if (v > 15 && ov > 15 && dot > 0) {
                const da = wrap(Math.atan2(vy, vx) -
                    Math.atan2(old.vy, old.vx));
                omega = old.omega * 0.65 +
                    clamp(da / elapsed, -chassis, chassis) * 0.35;
                if (Math.abs(da) < 0.032 && change < speed * 0.25)
                    straight = Math.min(60, old.straight + 1);
            }

            unstable = old.unstable * 0.87 +
                0.13 * Math.min(1, change / Math.max(12, speed * 0.32));

            if (dot < 0 && v > 22 && ov > 22)
                unstable = Math.max(unstable, 0.55);

            if (change < speed * 0.6 && v > 3) {
                vx = vx * 0.72 + old.vx * 0.28;
                vy = vy * 0.72 + old.vy * 0.28;
            }
        }

        const v = len(vx, vy);
        if (v > speed * boost * 1.15) {
            vx *= speed * boost / v;
            vy *= speed * boost / v;
        }

        m.history[key] = {
            x: e.x, y: e.y, vx, vy, omega, unstable, straight, tick
        };

        const dx = e.x - me.x, dy = e.y - me.y;
        const d = len(dx, dy);
        let los = false;

        if (d > 0.01) {
            cast(me.x, me.y, dx / d, dy / d,
                Math.max(0, d - (e.radius || rad)));
            los = hitAxis === -1;
        }

        const bearing = Math.atan2(-dy, -dx);
        const aiming = Math.abs(wrap(bearing - e.turretAngle));

        foes.push({
            e, dx, dy, d, vx, vy, omega, unstable, straight,
            v: len(vx, vy), los, aiming, pred: null
        });

        if ((e.kills || 0) > (me.kills || 0) ||
            ((e.kills || 0) === (me.kills || 0) && e.hp >= me.hp))
            leading = false;
    }

    foes.sort((a, b) => a.d - b.d);

    const nearest = foes[0] || null;
    const nearestDist = nearest ? nearest.d : Infinity;
    const focus = foes.find(f => f.los) || nearest;
    const duel = foes.length <= 2;
    const fragile = me.hp <= damage * (2 + bonus) && !me.shield;
    const mustFight = leftTime < 13 && !leading;
    const protectLead = leftTime < 13 && leading;
    const tiny = active && zr < 105;
    const rho = len(me.x - zx, me.y - zy);
    const free = zr - rho;

    // 回圈状态带滞后，防止刚越过圈线就掉头抢道具。
    const wasReturning = m.returning;
    const enterBuffer = Math.min(76, zr * 0.39);
    const exitBuffer = Math.min(108, zr * 0.56);

    if (!active) m.returning = false;
    else if (free < enterBuffer && rho > 37) m.returning = true;
    else if (free > exitBuffer || rho < 31) m.returning = false;

    const returning = m.returning;
    const pressure = active
        ? clamp((enterBuffer + 18 - free) / 58, 0, 1) : 0;

    if (returning !== wasReturning) {
        m.nextPlan = 0;
        m.job = null;
    }

    const moved = len(me.x - m.lastX, me.y - m.lastY);

    if (Math.abs(m.lastDrive) > 0.52 &&
        moved < speed * dt * 0.15)
        m.stuck++;
    else m.stuck = Math.max(0, m.stuck - 2);

    if (tick - m.anchorTick >= 36) {
        const net = len(me.x - m.anchorX, me.y - m.anchorY);
        if (net < 7 && returning && rho > 65)
            m.stuck = Math.max(m.stuck, 10);
        m.anchorX = me.x;
        m.anchorY = me.y;
        m.anchorTick = tick;
    }

    if (m.stuck >= 10) {
        m.stuck = 0;
        m.escapeUntil = tick + 20;
        m.escapeSign = m.lastDrive > 0 ? -1 : 1;
        m.nextPlan = 0;
        m.job = null;
    }

    const escaping = tick < m.escapeUntil;

    if (tick >= m.orbitUntil) {
        m.orbit = -m.orbit;
        m.orbitUntil = tick + (tiny ? 27 : 47) +
            ((tick + m.shotSerial * 11) % 17);
    }

    // 战略地图分批更新。寻路时再按实际到达时间计算圈线。
    let pickupKey = "";
    for (const p of pickups)
        pickupKey += p.type + "/" + p.x + "/" + p.y + "|";

    if (pickupKey !== m.pickupKey ||
        Math.abs(m.lastHP - me.hp) >= damage * 0.7 ||
        m.lastShield !== me.shield) {
        m.nextPlan = 0;
        m.pickupKey = pickupKey;
    }
    m.lastHP = me.hp;
    m.lastShield = me.shield;

    function pickupGain(p) {
        if (p.type === "heal") {
            const missing = me.maxHp - me.hp;
            if (missing < 5) return 0;
            const heal = Math.min(missing,
                me.maxHp * (K.healRatio ?? 0.4));
            return 17 + heal * 2.45 + (fragile ? 22 : 0);
        }
        if (p.type === "shield" && !me.shield)
            return fragile ? 103 : 79;
        if (p.type === "rapid" && !(me.rapid > 2))
            return duel ? 96 : 83;
        return 0;
    }

    function startPlan() {
        m.job = {
            i: 0,
            at: tick,
            foes: foes.map(f => ({
                x: f.e.x, y: f.e.y, hp: f.e.hp,
                rapid: f.e.rapid, shield: f.e.shield,
                turretAngle: f.e.turretAngle
            })),
            heat: new Array(N).fill(0),
            value: new Array(N).fill(-10000)
        };
    }

    function evaluateBatch(job) {
        const end = Math.min(N, job.i + Math.ceil(N / 5));
        const fs = job.foes;

        for (let i = job.i; i < end; i++) {
            if (!pass[i]) continue;

            const x = cx[i], y = cy[i];
            const col = i % C, row = Math.floor(i / C);
            let heat = 0, chance = 0, exposed = 0, exits = 0;
            let crowd = 0;

            if (col > 0 && pass[i - 1]) exits++;
            if (col + 1 < C && pass[i + 1]) exits++;
            if (row > 0 && pass[i - C]) exits++;
            if (row + 1 < R && pass[i + C]) exits++;

            for (let j = 0; j < fs.length; j++) {
                const e = fs[j];
                const dx = x - e.x, dy = y - e.y;
                const d2 = dx * dx + dy * dy;
                if (d2 > 620 * 620) continue;
                const d = Math.sqrt(d2);

                if (d < 130) crowd += (130 - d) / 90;
                if (!visible(x, y, e.x, e.y)) continue;

                if (d < 405) exposed++;

                let danger = Math.max(0.04, 1.28 - d / 380);
                if (d < 155) danger += (155 - d) / 85;
                if (e.rapid > 0) danger *= 1.36;

                if (d < 300 && Math.abs(wrap(
                    Math.atan2(dy, dx) - e.turretAngle
                )) < 0.42) danger *= 1.2;

                heat += danger;

                const ideal = duel ? 145 : 215;
                let opp = Math.max(0, 1 - Math.abs(d - ideal) / 370);

                if (!e.shield && e.hp <= damage) opp += 1.1;
                else if (!e.shield && e.hp <= damage * (1 + bonus * 2))
                    opp += 0.58;
                else if (e.hp <= damage * 3) opp += 0.3;

                if (e.shield) opp *= 0.78;
                chance = Math.max(chance, opp);
            }

            const aggression = mustFight ? 94 : protectLead ? 8 :
                fragile ? 23 : duel ? 52 : 32;
            const caution = fragile ? 38 : me.shield ? 17 : 25;

            let value = chance * aggression - heat * caution
                - Math.max(0, exposed - 1) * 14 - crowd * 12;

            if (exits <= 1) value -= 14;
            if (exits === 2) value -= 2;
            if (scales[i] < 1) value -= 10;
            if (scales[i] > 1) value += 6;
            if (i === m.goal) value += 5;

            job.heat[i] = heat + crowd * 0.7;
            job.value[i] = value;
        }
        job.i = end;
    }

    function finishPlan(job) {
        const start = cell(me.x, me.y);
        const dist = new Array(N).fill(Infinity);
        const eta = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const pos = new Array(N).fill(-1);
        const heap = [];
        const loot = new Array(N).fill(null);

        for (const p of pickups) {
            const gain = pickupGain(p);
            if (gain <= 0) continue;

            let idx = cell(p.x, p.y);
            const col = idx % C, row = Math.floor(idx / C);
            let bestD = Infinity;

            // 道具可能正好落在格线或墙角附近。
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (col + dx < 0 || col + dx >= C ||
                        row + dy < 0 || row + dy >= R) continue;

                    const j = (row + dy) * C + col + dx;
                    if (!pass[j]) continue;

                    const d = len(cx[j] - p.x, cy[j] - p.y);
                    if (d < bestD) {
                        bestD = d;
                        idx = j;
                    }
                }
            }
            if (!pass[idx] || bestD > pickupR + T * 0.8) continue;

            let rival = 999;
            for (const f of foes) {
                const e = f.e;
                if (p.type === "shield" && e.shield) continue;
                if (p.type === "heal" && e.hp >= e.maxHp) continue;
                if (p.type === "rapid" && e.rapid > 2) continue;

                const dx = p.x - e.x, dy = p.y - e.y;
                const d = len(dx, dy);
                const toward = (dx * f.vx + dy * f.vy) /
                    Math.max(1, d);
                const obstacle = visible(e.x, e.y, p.x, p.y) ? 0 : 0.55;
                rival = Math.min(rival,
                    Math.max(0, d - pickupR) / speed +
                    obstacle + (toward < speed * 0.15 ? 0.42 : 0));
            }

            if (!loot[idx] || loot[idx].gain < gain)
                loot[idx] = {p, gain, rival};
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
        eta[start] = 0;
        up(start);

        let best = -Infinity, goal = start, chosenLoot = null;
        const force = returning && rho > 48;
        const targetRho = Math.max(39, rho - 86);

        while (heap.length) {
            const i = pop();

            if (pass[i]) {
                const t = eta[i];
                const radial = len(cx[i] - zx, cy[i] - zy);
                const futureR = radiusAt(t + 1.35);
                const z = futureR - radial;
                const reserve = Math.min(88, futureR * 0.54);

                let value = job.value[i] * (force ? 0.32 : 1)
                    - dist[i] * (mustFight ? 0.044 : force ? 0.055 : 0.074)
                    - Math.max(0, reserve - z) * (force ? 2.3 : 1.18)
                    - Math.max(0, -z) * (4.5 + zoneDamage * 0.2);

                if (force) {
                    value -= Math.max(0, radial - targetRho) * 3.2;
                    value += Math.min(100, rho - radial) * 0.39;
                }

                let chosen = null;
                const item = loot[i];

                if (item) {
                    const p = item.p;
                    const arrival = Math.max(0, t - pickupR / speed);
                    const pz = margin(p.x, p.y, arrival + 0.55);
                    let reward = item.gain;

                    if (arrival > item.rival + 0.55) reward *= 0.28;
                    else if (arrival > item.rival + 0.1) reward *= 0.64;

                    if (pz < 0) reward *= 0.04;
                    else if (pz < 20 && !tiny) reward *= 0.46;

                    if (force && radial > rho - 18) reward *= 0.15;
                    if (m.goal === i && m.goalPickup) reward += 9;

                    if (reward > 5) {
                        value += reward;
                        chosen = p;
                    }
                }

                if (s.hill && s.hill.active) {
                    const h = s.hill;
                    const remaining = h.nextShiftTick == null
                        ? 999 : (h.nextShiftTick - tick) * dt;
                    if (t < remaining &&
                        len(cx[i] - h.x, cy[i] - h.y) < h.radius - 5)
                        value += 68 + Math.min(24, (remaining - t) * 3);
                }

                if (value > best) {
                    best = value;
                    goal = i;
                    chosenLoot = chosen;
                }
            }

            const edges = m.edges[i];
            for (let k = 0; k < edges.length; k++) {
                const j = edges[k][0];
                if (pos[j] === -2) continue;

                const step = edges[k][1];
                const scale = 2 / (1 / scales[i] + 1 / scales[j]);
                let seconds = step / (speed * scale);
                let drill = 0;

                if (brick[j]) {
                    const hp = brickHP(j);
                    drill = (i === start ? cooldown : reload * 0.5)
                        + (hp - 1) * reload + 0.21;
                    seconds += drill;
                }

                const nt = eta[i] + seconds;
                const z = margin(cx[j], cy[j], nt);
                const heat = job.heat[j];
                const outside = Math.max(0, -z);
                const risk = Math.max(0, Math.min(52, zr * 0.35) - z);

                let cost = seconds * speed *
                    (1 + heat * (force ? 0.065 : 0.20)
                     + Math.min(1.7, risk * 0.013));

                cost += outside * seconds * 1.2;
                if (brick[j]) cost += force ? 18 : 78;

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
            path.push({x: cx[cur], y: cy[cur], i: cur});
            if (cur === start) break;
            cur = prev[cur];
        }
        path.reverse();

        if (chosenLoot && fits(chosenLoot.x, chosenLoot.y, rad)) {
            path[path.length - 1] = {
                x: chosenLoot.x, y: chosenLoot.y, i: goal
            };
        } else if (tiny && !chosenLoot && fits(zx, zy, rad) &&
                   len(cx[goal] - zx, cy[goal] - zy) < 34) {
            path[path.length - 1] = {x: zx, y: zy, i: goal};
        }

        m.path = path;
        m.goal = goal;
        m.goalPickup = chosenLoot;
        m.nextPlan = Math.max(tick + 1,
            job.at + (returning || tiny ? 8 : 15));
        m.job = null;
    }

    if (!m.job && tick >= m.nextPlan) startPlan();
    if (m.job) {
        if (m.job.i < N) evaluateBatch(m.job);
        else finishPlan(m.job);
    }

    let guide = {x: me.x, y: me.y};
    let guideIndex = -1, firstBrick = -1;
    let drillTarget = null;

    for (let i = 0; i < m.path.length; i++) {
        if (brick[m.path[i].i]) {
            firstBrick = i;
            break;
        }
    }

    const lastPass = firstBrick < 0
        ? m.path.length - 1 : firstBrick - 1;

    for (let i = lastPass; i >= 0; i--) {
        const p = m.path[i];
        const d = len(p.x - me.x, p.y - me.y);
        if (i > 1 && d > 215) continue;
        if (canDrive(me.x, me.y, p.x, p.y)) {
            guide = p;
            guideIndex = i;
            break;
        }
    }

    if (firstBrick >= 0) {
        const p = m.path[firstBrick];
        const dx = p.x - me.x, dy = p.y - me.y;
        const d = len(dx, dy);
        if (d > 1 && d < 225) {
            const wall = cast(me.x, me.y, dx / d, dy / d, d);
            if (hitAxis === 0 && wall > muzzle - 2) {
                const q = cell(
                    me.x + dx / d * (wall + br + 2),
                    me.y + dy / d * (wall + br + 2)
                );
                if (q === p.i || firstBrick <= 2)
                    drillTarget = {a: Math.atan2(dy, dx), d: wall};
            }
        }
    }

    if (guideIndex > 0) m.path = m.path.slice(guideIndex);

    if (guideIndex < 0 && (returning || !m.path.length)) {
        guide = {x: zx, y: zy};
    }

    const goalDist = len(guide.x - me.x, guide.y - me.y);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);
    const fetching = !!m.goalPickup;

    // 目标预测。按需展开轨迹，墙边允许沿未受阻的轴滑动。
    const predStep = 0.085;
    const maxPred = Math.ceil(Math.min(2.65, life) / predStep) + 1;

    function extendPrediction(f, n) {
        if (!f.pred) {
            f.pred = [{x: f.e.x, y: f.e.y}];
            f.pvx = f.vx;
            f.pvy = f.vy;
        }

        const er = f.e.radius || rad;
        const points = f.pred;
        n = Math.min(maxPred, n);

        while (points.length <= n) {
            const last = points[points.length - 1];
            let x = last.x, y = last.y;
            let vx = f.pvx, vy = f.pvy;
            const t = points.length * predStep;
            const da = f.omega * predStep * Math.exp(-3.4 * t);
            const co = Math.cos(da), si = Math.sin(da);
            const nvx = vx * co - vy * si;
            vy = vx * si + vy * co;
            vx = nvx;

            const damp = 1 - Math.min(0.58,
                f.unstable * 0.37 + Math.max(0, t - 0.61) * 0.26);

            const dx = vx * predStep * damp;
            const dy = vy * predStep * damp;

            if (fits(x + dx, y + dy, er - 0.15)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, er - 0.15)) x += dx;
                else vx = 0;
                if (fits(x, y + dy, er - 0.15)) y += dy;
                else vy = 0;
            }

            f.pvx = vx;
            f.pvy = vy;
            points.push({x, y});
        }
    }

    let px = 0, py = 0, aimD = 0;

    function predict(f, t) {
        const z = clamp(t / predStep, 0, maxPred - 0.001);
        const i = Math.floor(z), u = z - i;
        extendPrediction(f, i + 1);
        const p = f.pred[i], q = f.pred[i + 1];
        px = p.x + (q.x - p.x) * u;
        py = p.y + (q.y - p.y) * u;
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

    function leadFactor(f, d) {
        const close = clamp((d - 54) / 105, 0, 1);
        let lead = 0.24 + close * 0.74;

        if (f.straight > 9) lead += 0.14 * close;
        if (f.unstable > 0.27) lead *= 0.76;
        if (f.unstable > 0.48) lead *= 0.72;

        if (d > 175 && f.straight < 7 &&
            (m.shotSerial + Math.floor(f.d / 100)) % 4 === 2)
            lead *= 0.68;

        return clamp(lead, 0.15, 1.02);
    }

    // 每个反射面记录轴向和实际坐标。
    // 从发射点依次镜像，得到展开后的发射位置。
    let imageX = 0, imageY = 0, signX = 1, signY = 1;

    function unfold(path) {
        imageX = me.x;
        imageY = me.y;
        signX = 1;
        signY = 1;

        for (let i = 0; i < path.length; i++) {
            const p = path[i];
            if (p[0] === 1) {
                imageX = 2 * p[1] - imageX;
                signX = -signX;
            } else {
                imageY = 2 * p[1] - imageY;
                signY = -signY;
            }
        }
    }

    // 验证每段的首次碰撞，避免穿砖或经过错误的钢墙。
    function routeClear(x, y, ux, uy, path, end) {
        let traveled = 0;

        for (let j = 0; j < path.length; j++) {
            const axis = path[j][0], plane = path[j][1];
            const v = axis === 1 ? ux : uy;
            if (Math.abs(v) < 0.105) return false;

            const expected = (plane - (axis === 1 ? x : y)) / v;
            if (expected < (j === 0 ? muzzle + 0.15 : 0.08) ||
                traveled + expected >= end + 0.1) return false;

            const actual = cast(x, y, ux, uy, expected + 1.1);
            if (hitAxis !== axis || Math.abs(actual - expected) > 0.75)
                return false;

            x += ux * actual;
            y += uy * actual;
            traveled += actual;

            if (axis === 1) ux = -ux;
            else uy = -uy;

            x += ux * 0.18;
            y += uy * 0.18;
            traveled += 0.18;
        }

        const rest = end - traveled;
        if (rest <= 0.01) return false;
        cast(x, y, ux, uy, rest);
        return hitAxis === -1;
    }

    function onFace(f, q) {
        if (q < f.lo + 0.35 || q > f.hi - 0.35) return false;
        for (const span of f.spans) {
            if (q < span[0] + 0.35) return false;
            if (q <= span[1] - 0.35) return true;
        }
        return false;
    }

    function shotValue(f, d, a, n) {
        const e = f.e;
        const hitDamage = damage * (1 + n * bonus);
        const lethal = !e.shield && e.hp <= hitDamage + 0.001;
        const slew = Math.abs(wrap(a - me.turretAngle)) / turret;
        const extraTime = Math.max(0, slew - cooldown);

        let confidence = 1 / (1 + Math.pow(
            Math.max(0, d - 88) / (f.v < 15 ? 285 : 200), 1.48
        ));

        confidence *= 1 - Math.min(0.45,
            f.unstable * Math.max(0, d - 90) / 420);

        if (n) confidence *= Math.pow(0.91, n);

        const yieldFactor = e.shield
            ? 0.84 : Math.min(e.hp, hitDamage) / damage;

        let value = confidence * (53 + 47 * yieldFactor);
        value -= extraTime * 62 + slew * 9;

        if (lethal) value += 45 + 77 * confidence;
        else if (!e.shield && e.hp <= hitDamage * 2)
            value += 16 * confidence;

        if (e.rapid > 0) value += 5;
        if (e.id === m.target) value += 6;
        if (f.v < 10) value += 6;
        if (n === 0 && d < 103) value += 27;
        if (n > 0 && f.d < 105 && !lethal && f.los) value -= 20;
        if (d > 560 && f.v > 35) value -= (d - 560) * 0.042;
        if (n && bonus <= 0) value -= 8 * n;

        return value;
    }

    let shot = null, shotScore = -Infinity;
    let weakBrick = null, fallbackScore = -Infinity;
    let fallbackAngle = me.turretAngle;

    function considerBank(f, path, face) {
        const n = path.length;
        if (n === 0 || n > maxBounce) return;
        unfold(path);

        const approx = len(f.e.x - imageX, f.e.y - imageY);
        if (approx > Math.min(range + 100, n > 1 ? 690 : 825))
            return;

        intercept(f, imageX, imageY, leadFactor(f, approx));

        const d = aimD;
        if (d <= muzzle + 9 || d > range ||
            d > (n > 1 ? 650 : 790)) return;

        const ux = signX * (px - imageX) / d;
        const uy = signY * (py - imageY) / d;

        if (face) {
            const axis = face.axis, p = face.p;
            const normal = axis === 1 ? ux : uy;
            if (Math.abs(normal) < 0.105) return;

            const first = (p - (axis === 1 ? me.x : me.y)) / normal;
            if (first <= muzzle || first >= d - 10) return;

            const q = axis === 1
                ? me.y + first * uy : me.x + first * ux;

            if (!onFace(face, q)) return;
            if (((axis === 1 ? px : py) - p) * face.side < 3)
                return;
        }

        const a = Math.atan2(uy, ux);
        const value = shotValue(f, d, a, n);
        if (value <= shotScore) return;

        const end = d - (f.e.radius || rad) * 0.70;
        if (!routeClear(me.x, me.y, ux, uy, path, end)) return;

        shotScore = value;
        shot = {a, d, f, path, brick: false};
    }

    // 直射每帧重新计算。贴脸时优先瞄准车体中央。
    for (const f of foes) {
        if (f.d > range + 100) continue;

        intercept(f, me.x, me.y, leadFactor(f, f.d));
        let d = aimD;
        if (d < 0.01 || d > range) continue;

        let ux = (px - me.x) / d, uy = (py - me.y) / d;
        let a = Math.atan2(uy, ux);
        let value = shotValue(f, d, a, 0);
        const er = f.e.radius || rad;

        const wall = cast(me.x, me.y, ux, uy,
            Math.max(0, d - er * 0.73));
        const axis = hitAxis;

        const fallback = value + (f.los ? 21 : 0) - f.d * 0.015;
        if (fallback > fallbackScore) {
            fallbackScore = fallback;
            fallbackAngle = a;
        }

        if (axis === -1) {
            if (value > shotScore) {
                shotScore = value;
                shot = {a, d, f, path: [], brick: false};
            }
        } else {
            if (axis === 0 && wall > muzzle - 1 && wall < 240) {
                const idx = cell(
                    me.x + ux * (wall + br + 2),
                    me.y + uy * (wall + br + 2)
                );

                const hp = brick[idx] ? brickHP(idx) : 3;
                const score = value + (hp === 1 ? 18 : 0);

                if (!weakBrick || score > weakBrick.value)
                    weakBrick = {a, d: wall, value: score};
            }

            // 预测点被挡时，尝试收短提前量打露出的车身。
            if (f.los && f.d < 340) {
                intercept(f, me.x, me.y, 0.33);
                d = aimD;
                if (d < 1) continue;
                ux = (px - me.x) / d;
                uy = (py - me.y) / d;
                a = Math.atan2(uy, ux);
                value = shotValue(f, d, a, 0) - 6;

                cast(me.x, me.y, ux, uy, Math.max(0, d - er * 0.75));
                if (hitAxis === -1 && value > shotScore) {
                    shotScore = value;
                    shot = {a, d, f, path: [], brick: false};
                }
            }
        }
    }

    // 装填期间保留上一次反弹目标，临近开火时扩大搜索。
    if (maxBounce > 0 && m.lock && m.lock.path.length) {
        const f = foes.find(q => q.e.id === m.lock.id);
        if (f) considerBank(f, m.lock.path, null);
    }

    const scanSingle = maxBounce > 0 &&
        (cooldown < 0.19 || tick % 5 === 0 || !shot);

    if (scanSingle) {
        const limit = Math.min(foes.length, cooldown < 0.19 ? 7 : 5);
        for (let i = 0; i < limit; i++) {
            const f = foes[i];
            if (f.d > Math.min(range, 765)) continue;

            if (f.d < 93 && f.los && shot &&
                f.e.hp > damage * (1 + bonus) &&
                shotScore > 114) continue;

            for (const face of m.faces) {
                const axis = face.axis, p = face.p;
                const sc = axis === 1 ? me.x : me.y;
                const ec = axis === 1 ? f.e.x : f.e.y;

                if ((sc - p) * face.side < muzzle * 0.65 ||
                    (ec - p) * face.side < -72) continue;

                const ox = axis === 1 ? 2 * p - me.x : me.x;
                const oy = axis === 2 ? 2 * p - me.y : me.y;
                const approx = len(f.e.x - ox, f.e.y - oy);

                if (approx > Math.min(range + 100, 810)) continue;

                const along = axis === 1 ? f.e.y : f.e.x;
                const here = axis === 1 ? me.y : me.x;
                const reach = speed * boost * Math.min(2.3,
                    (approx + 80) / bs);

                if (Math.max(here, along + reach) < face.lo ||
                    Math.min(here, along - reach) > face.hi)
                    continue;

                considerBank(f, [[axis, p]], face);
            }
        }
    }

    // 扇形探测真实可达的多弹路径。
    // 用探测结果生成镜像解，发射角仍由精确截击重新求得。
    const multiLimit = Math.min(3, maxBounce);
    const fanDue = multiLimit >= 2 && foes.length &&
        tick >= m.nextFan &&
        !(nearestDist < 80 && shotScore > 120 && cooldown > 0.12);

    if (fanDue) {
        const rays = cooldown < 0.18 ? 78 : 48;
        const cap = Math.min(range, 650);
        const candidates = [];
        const seen = {};
        const phase = m.fanPhase;
        m.fanPhase = (phase + 0.38196601125) % 1;
        m.nextFan = tick + (cooldown < 0.18 ? 3 : 7);

        for (let j = 0; j < rays; j++) {
            const a = (j + phase) * TAU / rays;
            let ux = Math.cos(a), uy = Math.sin(a);
            let x = me.x, y = me.y, total = 0;
            let key = "";
            const path = [];

            for (let n = 0; n <= multiLimit && total < cap; n++) {
                const distance = cast(x, y, ux, uy, cap - total);
                const axis = hitAxis;

                if (n >= 2 && distance > 12) {
                    const count = Math.min(foes.length, 6);

                    for (let k = 0; k < count; k++) {
                        const f = foes[k];
                        if (f.d > cap + 20) continue;

                        const rx = f.e.x - x, ry = f.e.y - y;
                        const along = rx * ux + ry * uy;
                        const t = clamp((total + along - muzzle) / bs,
                            0, 2.2);

                        const possible = speed * boost * t + 33;
                        if (along < -possible || along > distance + possible)
                            continue;

                        if (Math.abs(rx * uy - ry * ux) > possible)
                            continue;

                        predict(f, t * leadFactor(f, total + along));
                        const dx = px - x, dy = py - y;
                        const proj = dx * ux + dy * uy;
                        const cross = Math.abs(dx * uy - dy * ux);
                        const tolerance = 14 + (total + Math.max(0, proj))
                            * (PI / rays + 0.012);

                        if (proj < -22 || proj > distance + 22 ||
                            cross > tolerance) continue;

                        const id = key + "#" + f.e.id;
                        if (seen[id]) continue;
                        seen[id] = true;

                        candidates.push({
                            id: f.e.id,
                            path: path.slice(),
                            priority: total + Math.max(0, proj) +
                                cross * 2 - (f.e.hp <=
                                    damage * (1 + n * bonus) &&
                                    !f.e.shield ? 170 : 0)
                        });
                    }
                }

                if (axis <= 0 || n >= multiLimit ||
                    distance < (n === 0 ? muzzle : 0.12))
                    break;

                x += ux * distance;
                y += uy * distance;
                total += distance;

                const plane = axis === 1 ? x : y;
                path.push([axis, plane]);
                key += "/" + axis + "," + Math.round(plane * 10);

                if (axis === 1) ux = -ux;
                else uy = -uy;
                x += ux * 0.18;
                y += uy * 0.18;
                total += 0.18;
            }
        }

        candidates.sort((a, b) => a.priority - b.priority);
        m.bankCache = candidates.slice(0, 28);
    }

    if (multiLimit >= 2 &&
        (fanDue || cooldown < 0.16 || !shot)) {
        for (const q of m.bankCache) {
            const f = foes.find(v => v.e.id === q.id);
            if (f) considerBank(f, q.path, null);
        }
    }

    const directEmergency = shot && !shot.path.length &&
        (shot.d < 105 || (!shot.f.e.shield && shot.f.e.hp <= damage));

    if (drillTarget && !directEmergency &&
        (!shot || (returning && (free < 40 || shotScore < 96)))) {
        shot = {
            a: drillTarget.a, d: drillTarget.d,
            f: null, path: [], brick: true
        };
    } else if (!shot && weakBrick &&
               (duel || returning || nearestDist < 265)) {
        shot = {
            a: weakBrick.a, d: weakBrick.d,
            f: null, path: [], brick: true
        };
    }

    if (shot && shot.f) {
        m.target = shot.f.e.id;
        m.lock = {id: m.target, path: shot.path};
    } else if (shot && shot.brick) {
        m.lock = null;
    }

    const aimAngle = shot ? shot.a : fallbackAngle;

    // 来弹按时间切片。反弹后的危险度按新伤害重新计算。
    const step = dt * 3;
    const desiredHorizon = tiny ? 0.60 :
        nearestDist < 135 ? 0.75 : 0.90;
    const steps = clamp(Math.round(desiredHorizon / step), 10, 23);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0;
    let urgentTime = Infinity, urgentAngle = null;

    function addSegment(id, x, y, vx, vy, t0, t1,
                        weight, extra, virtual) {
        if (t1 <= t0 + 1e-6) return;

        const rx = x - me.x, ry = y - me.y;
        const vv = vx * vx + vy * vy;
        const t = clamp(-(rx * vx + ry * vy) /
            Math.max(1, vv), 0, t1 - t0);
        const close = len(rx + vx * t, ry + vy * t);

        if (close > rad + br + 20 + speed * boost * t1) return;

        if (!virtual && close < rad + br + 27 &&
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

        let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
        const v = len(vx, vy);
        if (v < 0.01) continue;

        if (len(x - me.x, y - me.y) >
            (v + speed * boost) * horizon + rad + br + 14)
            continue;

        const id = threatCount++;
        let t = 0;
        const already = b.bounces || 0;
        const left = Math.max(0, (b.maxBounces ?? maxBounce) - already);
        const base = (b.damage || damage) /
            Math.max(0.01, 1 + already * bonus);

        for (let n = 0; n <= Math.min(6, left) && t < horizon; n++) {
            const ux = vx / v, uy = vy / v;
            const dist = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis;
            const end = t + dist / v;
            const futureDamage = base * (1 + (already + n) * bonus);

            let weight = clamp(futureDamage / Math.max(1, damage),
                0.5, 3.5);

            if (!me.shield && futureDamage >= me.hp)
                weight *= 1.33;

            addSegment(id, x, y, vx, vy, t, end,
                weight, 0.7 + n * 1.5, false);

            if (axis <= 0 || n === left || end >= horizon) break;

            x += ux * dist;
            y += uy * dist;
            if (axis === 1) vx = -vx;
            else vy = -vy;

            x += vx / v * 0.2;
            y += vy / v * 0.2;
            t = end + 0.2 / v;
        }
    }

    // 敌方尚未发射的炮弹只给软惩罚，避免虚拟威胁压住走位。
    const readyFoes = [];

    for (let i = 0; i < Math.min(5, foes.length); i++) {
        const f = foes[i], e = f.e;
        const delay = Math.max(0, e.cooldown || 0);

        if (!f.los || f.d > 325 || delay > 0.38 || f.d < 1)
            continue;
        if (f.aiming > 0.32 + delay * turret) continue;

        readyFoes.push(f);
        if (delay > 0.18 || f.aiming > 0.38 + delay * turret)
            continue;

        const center = Math.atan2(-f.dy, -f.dx);
        const correction = clamp(wrap(center - e.turretAngle),
            -turret * delay, turret * delay);
        const a = e.turretAngle + correction;
        const ux = Math.cos(a), uy = Math.sin(a);
        const x = e.x + ux * muzzle, y = e.y + uy * muzzle;

        const distance = cast(x, y, ux, uy, bs * (horizon - delay));

        addSegment(threatCount++, x, y, ux * bs, uy * bs,
            delay, delay + distance / bs,
            f.d < 100 ? 0.75 : 1, 1.4, true);
    }

    // 运动候选。默认持续移动，只有转不进窄路或真有来弹才等待。
    const actions = [], seenActions = {};

    function addAction(heading, drive, wait, follow, spin, flip) {
        const key = Math.round(wrap(heading - me.angle) * 28) +
            "/" + drive + "/" + wait + "/" + (follow ? 1 : 0) +
            "/" + spin + "/" + flip;

        if (seenActions[key]) return;
        seenActions[key] = true;
        actions.push({heading, drive, wait, follow, spin, flip});
    }

    function travel(a, wait, follow, strength) {
        const reverse = Math.abs(wrap(a - me.angle)) > PI / 2;
        addAction(reverse ? a + PI : a,
            (reverse ? -1 : 1) * (strength || 1),
            wait, follow, 0, 0);
    }

    for (let sign = -1; sign <= 1; sign += 2) {
        addAction(me.angle, sign, 0, false, 0, 0);
        addAction(me.angle + 0.62, sign, 0, false, 0, 0);
        addAction(me.angle - 0.62, sign, 0, false, 0, 0);
        addAction(me.angle + 1.32, sign, 0, false, 0, 0);
        addAction(me.angle - 1.32, sign, 0, false, 0, 0);
        addAction(me.angle, sign, 0, false, 1, 0);
        addAction(me.angle, sign, 0, false, -1, 0);

        if (tiny || urgentTime < 0.5) {
            addAction(me.angle, sign * 0.54, 0, false, 1, 0);
            addAction(me.angle, sign * 0.54, 0, false, -1, 0);
            addAction(me.angle, sign, 0, false, 0,
                Math.max(3, Math.floor(steps * 0.46)));
        }
    }

    if (goalDist > 3) {
        travel(goalAngle, 0, true);
        travel(goalAngle + 0.33, 0, false);
        travel(goalAngle - 0.33, 0, false);

        if (goalDist > 18) {
            const diff = Math.abs(wrap(goalAngle - me.angle));
            const turnNeeded = Math.min(diff, PI - diff);
            if (turnNeeded > 0.75 || escaping)
                travel(goalAngle, 2, true);
        }
    }

    let stance = goalAngle;
    if (focus) {
        const radial = Math.atan2(focus.dy, focus.dx);
        stance = radial + PI / 2;

        travel(stance, 0, false);
        travel(stance + PI, 0, false);

        if (focus.d < 235) {
            travel(radial + PI, 0, false);
            travel(radial + PI * 0.66, 0, false);
            travel(radial - PI * 0.66, 0, false);
            if (tiny) {
                travel(stance, 0, false, 0.63);
                travel(stance + PI, 0, false, 0.63);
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
        travel(inward + 0.64, 0, false);
        travel(inward - 0.64, 0, false);
        travel(inward + 1.08, 0, false);
        travel(inward - 1.08, 0, false);
    }

    if (Math.abs(wrap(stance - me.angle)) > PI / 2)
        stance += PI;

    if (urgentTime < 0.65 || !focus ||
        drillTarget || goalDist < 12 || escaping) {
        addAction(stance, 0, 0, false, 0, 0);
        addAction(me.angle, 0, 0, false, 0, 0);
    }

    if (escaping) {
        addAction(me.angle + 0.9, m.escapeSign, 0, false, 0, 0);
        addAction(me.angle - 0.9, m.escapeSign, 0, false, 0, 0);
    }

    function localRisk(x, y, t) {
        let risk = 0, count = 0;

        for (let j = 0; j < Math.min(foes.length, 7); j++) {
            const f = foes[j], e = f.e;
            const predictTime = Math.min(0.32, t) * 0.72;
            const ex = e.x + f.vx * predictTime;
            const ey = e.y + f.vy * predictTime;
            const dx = x - ex, dy = y - ey;
            const d2 = dx * dx + dy * dy;

            if (d2 > 435 * 435) continue;

            const d = Math.sqrt(d2);
            const contact = rad + (e.radius || rad);

            if (d < contact + 2)
                risk += (contact + 2 - d) * (tiny ? 0.85 : 1.7);

            if (!visible(x, y, ex, ey)) continue;

            count++;
            let danger = Math.max(0, (385 - d) / 52);
            if (d < 160) danger += (160 - d) * (tiny ? 0.045 : 0.118);
            if (e.rapid > 0) danger *= 1.35;
            if (e.cooldown < 0.19 &&
                Math.abs(wrap(Math.atan2(dy, dx) -
                    e.turretAngle)) < 0.35)
                danger *= 1.32;

            risk += danger;
        }

        risk += Math.max(0, count - 1) * 8;
        return risk * (fragile ? 1.27 : me.shield ? 0.70 : 1)
            * (returning ? 0.57 : 1);
    }

    const nearby = [];
    for (const p of pickups) {
        const d = len(p.x - me.x, p.y - me.y);
        if (d > pickupR + speed * boost * horizon + 16) continue;

        let gain = pickupGain(p);
        if (gain <= 0) continue;

        if (margin(p.x, p.y,
            Math.max(0, d - pickupR) / speed) < -6)
            gain *= 0.15;

        nearby.push({x: p.x, y: p.y, gain: gain * 0.89, d});
    }

    const risks = new Array(threatCount).fill(0);
    const midStep = Math.floor(steps / 2);
    const earlyStep = Math.min(4, midStep - 1);

    let navWeight = returning ? 1.30 :
        fetching ? 1.04 : goalDist > 34 ? 0.73 : 0.28;

    if (tiny && !fetching && free >= 0)
        navWeight = returning ? 0.72 : 0.27;

    const guideInward = goalDist > 1 && rho > 1
        ? ((guide.x - me.x) * (zx - me.x) +
           (guide.y - me.y) * (zy - me.y)) / (goalDist * rho)
        : 1;

    let bestMove = 0, bestTurn = 0, bestValue = -Infinity;

    for (let ai = 0; ai < actions.length; ai++) {
        const action = actions[ai];
        let x = me.x, y = me.y, a = me.angle;
        let score = 0, loss = 0, blocked = 0, traveled = 0;
        let firstTurn = 0, firstMove = 0;
        let earlyProgress = 0, earlyDistance = 0;
        let pickupValue = 0, pickupApproach = 0;
        let lateralTravel = 0, earlyLateral = 0;
        let leastMargin = Infinity;
        let minGoalDist = goalDist;

        risks.fill(0);

        for (let k = 0; k < steps; k++) {
            const oldX = x, oldY = y;
            const time = (k + 1) * step;
            let heading = action.heading;
            let drive = k < action.wait ? 0 : action.drive;

            if (action.flip && k >= action.flip)
                drive = -drive;

            if (action.follow) {
                const gd = len(guide.x - x, guide.y - y);

                if (gd < 4) {
                    drive = 0;
                    heading = a;
                } else {
                    heading = Math.atan2(guide.y - y, guide.x - x);
                    if (action.drive < 0) heading += PI;

                    const turnError = Math.abs(wrap(heading - a));
                    if (turnError > 1.12) drive *= 0.31;
                    else if (turnError > 0.76) drive *= 0.68;

                    if (gd < speed * step)
                        drive *= gd / Math.max(1, speed * step);
                }
            }

            const delta = wrap(heading - a);
            const da = action.spin
                ? action.spin * chassis * step
                : clamp(delta, -chassis * step, chassis * step);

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
                }
            }

            const tx = x - oldX, ty = y - oldY;
            const actual = len(tx, ty);
            traveled += actual;
            blocked += Math.max(0, Math.abs(distance) - actual);

            // 计算车体和弹道的连续相对最近距离。
            const slice = slices[k];

            for (let j = 0; j < slice.length; j++) {
                const b = slice[j];
                const rx = b.x - oldX, ry = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const u = clamp(-(rx * vx + ry * vy) /
                    Math.max(0.0001, vx * vx + vy * vy), b.lo, b.hi);

                const d2 = sq(rx + vx * u) + sq(ry + vy * u);
                const hit = rad + br + b.extra;

                if (d2 > sq(hit + 15)) continue;

                const d = Math.sqrt(d2);
                let penalty;

                if (b.virtual) {
                    penalty = Math.max(0, hit + 8 - d) * 1.35;
                    if (d < hit) penalty += 9;
                } else {
                    penalty = Math.max(0, hit + 15 - d) * 1.3;
                    penalty += Math.max(0, hit + 5 - d) * 9;
                    if (d < hit)
                        penalty += me.shield ? 145 : 425;
                }

                penalty *= b.weight * (1 - 0.24 * (k + u) / steps);
                if (penalty > risks[b.id]) {
                    loss += penalty - risks[b.id];
                    risks[b.id] = penalty;
                }
            }

            const z = margin(x, y, time);
            leastMargin = Math.min(leastMargin, z);

            const buffer = tiny ? 9 : returning ? 34 : 25;
            score -= Math.max(0, buffer - z) * step *
                (tiny ? 0.72 : 0.44);

            if (z < 0) {
                score -= zoneDamage * step *
                    (fragile ? 10.5 : 7.1);
                score -= Math.min(55, -z) * step * 1.2;
            }

            if (scale < 1) score -= step * 6;

            if (k === earlyStep || k === midStep || k === steps - 1)
                score -= localRisk(x, y, time) * 0.59;

            const gd = len(guide.x - x, guide.y - y);
            minGoalDist = Math.min(minGoalDist, gd);

            if (k === earlyStep) {
                earlyProgress = goalDist - gd;
                earlyDistance = len(x - me.x, y - me.y);
            }

            if (focus && focus.los && focus.d > 1) {
                const lateral = (tx * focus.dy - ty * focus.dx) / focus.d;
                lateralTravel += Math.abs(lateral);
                if (k <= earlyStep) earlyLateral += lateral;
            }

            // 在敌方即将开火的时间窗内奖励横移。
            for (let j = 0; j < readyFoes.length; j++) {
                const f = readyFoes[j];
                const release = Math.max(0, f.e.cooldown || 0);

                if (time < release - 0.09 || time > release + 0.22)
                    continue;

                const lateral = Math.abs(tx * f.dy - ty * f.dx) /
                    Math.max(1, f.d);

                score += lateral * (f.d < 145 ? 0.53 : 0.27) /
                    Math.max(1, readyFoes.length);
            }

            if (k % 2 === 0 || k === steps - 1) {
                for (let j = 0; j < nearby.length; j++) {
                    const p = nearby[j];
                    const d = len(x - p.x, y - p.y);

                    if (d <= pickupR) {
                        pickupValue = Math.max(pickupValue,
                            p.gain * (1 - 0.17 * k / steps));
                    } else {
                        pickupApproach = Math.max(pickupApproach,
                            Math.min(20, Math.max(0, p.d - d) * 0.31));
                    }
                }
            }
        }

        const endDist = len(guide.x - x, guide.y - y);
        const displacement = len(x - me.x, y - me.y);

        const passThrough = goalDist - minGoalDist;
        const progress = goalDist - endDist;

        score += navWeight * (
            0.68 * progress + 0.32 * passThrough
        );
        score += earlyProgress * (returning ? 0.63 : fetching ? 0.48 : 0.28);
        score -= blocked * (escaping ? 0.83 : 0.48);
        score += pickupValue || pickupApproach;

        if (active && pressure > 0 && guideInward > -0.15) {
            const inward = rho - len(x - zx, y - zy);
            score += inward * pressure * (tiny ? 0.29 : 0.55);
        }

        if (leastMargin < 0 && free >= 0)
            score -= Math.min(33, -leastMargin * 2.2 + 4);

        if (focus && focus.los && focus.d > 1) {
            const netLateral = Math.abs(
                (x - me.x) * focus.dy - (y - me.y) * focus.dx
            ) / focus.d;

            const combat = focus.d < 280;
            const moveWeight = returning && !tiny ? 0.54 : 1;

            score += moveWeight * (
                lateralTravel * (combat ? 0.21 : 0.10) +
                netLateral * (combat ? 0.19 : 0.09) +
                Math.abs(earlyLateral) * (combat ? 0.34 : 0.15)
            );

            if (combat) {
                score += Math.min(65, traveled) * (tiny ? 0.18 : 0.095);
                if (earlyDistance < 6 && urgentTime > 0.25)
                    score -= 12;
                if (traveled < 13) score -= 16;
            }

            if (earlyLateral * m.orbit > 0 && urgentTime > 0.32)
                score += 2.4;

            // 对手已装好炮且瞄准时，避免沿旧速度继续送提前量。
            if (focus.d < 165 && focus.e.cooldown <= dt * 1.8 &&
                focus.aiming < 0.38 && urgentTime > 0.13 &&
                Math.abs(m.lastDrive) > 0.7 &&
                firstMove * m.lastDrive < 0 &&
                Math.abs(earlyLateral) > 8)
                score += 7;
        }

        if (goalDist > 22 && displacement < 5 && !drillTarget)
            score -= 13;

        if (returning && goalDist > 20 && earlyProgress < 1 &&
            !drillTarget) score -= 12;

        if (Math.abs(firstMove) < 0.1 && focus && focus.los &&
            urgentTime > 0.28 && !drillTarget)
            score -= 9;

        if (escaping) {
            score += earlyDistance * 1.58;
            if (firstMove * m.escapeSign > 0) score += 11;
            if (displacement < 12) score -= 24;
        }

        if (m.lastDrive * firstMove < 0 && urgentTime > 0.4)
            score -= tiny ? 2.1 : 3.2;

        if (Math.abs(firstTurn) > 0.8) score -= 0.23;

        score -= loss;

        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    // 用炮塔本帧可达的角度及车体移动后的炮口复查。
    function verifyShot(q, x, y, a) {
        const ux = Math.cos(a), uy = Math.sin(a);

        if (q.brick) {
            const d = cast(x, y, ux, uy, q.d + 9);
            return hitAxis === 0 && d > muzzle - 2 &&
                Math.abs(d - q.d) < 9;
        }

        const tx = me.x + Math.cos(q.a) * q.d;
        const ty = me.y + Math.sin(q.a) * q.d;
        const dx = tx - x, dy = ty - y;
        const along = dx * ux + dy * uy;
        const miss = Math.abs(dx * uy - dy * ux);
        const hitR = (q.f.e.radius || rad) + br;
        const n = q.path.length;

        if (along <= 0 || miss >= hitR * (n ? 0.73 : 0.90))
            return false;

        const front = along -
            Math.sqrt(Math.max(0, hitR * hitR - miss * miss));

        if (front > range) return false;

        if (n) {
            return routeClear(x, y, ux, uy, q.path,
                Math.max(front + 0.5, along - hitR * 0.64));
        }

        cast(x, y, ux, uy, Math.max(muzzle, front + 1));
        return hitAxis === -1;
    }

    let fire = false;

    if (shot && cooldown <= dt * 1.05) {
        const delta = wrap(aimAngle - me.turretAngle);
        const reachable = me.turretAngle +
            clamp(delta, -turret * dt, turret * dt);

        const er = shot.f ? (shot.f.e.radius || rad) : rad;
        const n = shot.path.length;
        const accuracy = shot.brick ? 0.61 :
            n >= 2 ? 0.34 : n === 1 ? 0.44 :
            shot.d < 105 ? 0.76 : 0.60;

        const tolerance = Math.asin(Math.min(0.95,
            (er + br) * accuracy / Math.max(1, shot.d)));

        if (Math.abs(delta) <= tolerance + turret * dt * 0.86) {
            const a = me.angle + bestTurn * chassis * dt;
            const travel = bestMove * speed * terrain(me.x, me.y) * dt;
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

            fire = verifyShot(shot, me.x, me.y, reachable) &&
                verifyShot(shot, x, y, reachable);
        }
    }

    m.lastX = me.x;
    m.lastY = me.y;
    m.lastDrive = bestMove;

    let say;
    if (tick === 0) {
        say = "钢墙涨价，今天多拐两道。";
    } else if ((me.kills || 0) > m.lastKills) {
        say = "收下了，转场。";
    } else if (fire && shot && shot.path.length >= 2 &&
               tick - m.lastSay > 360) {
        say = "这发多绕两个弯。";
    } else if (fire && shot && shot.brick && returning &&
               tick - m.lastSay > 420) {
        say = "没路就自己开一条。";
    } else if (focus && focus.d < 100 &&
               focus.e.botId === "gemini-helium" &&
               foes.length === 1 && tick - m.lastSay > 420) {
        say = "Helium，又到咱俩了。";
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