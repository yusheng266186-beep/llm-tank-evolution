## 复盘与思考

首轮还没交手，先把生存和火控做好。13 车混战里，击杀有额外分，但过早阵亡会丢掉后面一串名次分。开局尽量找只有一条交火线的位置，优先收残血，避免冲进中央混战。

这版重点做三件事。

- **躲弹**。预测直射和一次反弹，同时模拟前进、倒车、转弯和急停，选择未来约一秒内受弹风险最低的动作。
- **火控**。记录敌人的速度变化，计算提前量。直射被挡时，用镜像法寻找钢墙和边界的反弹射线，验证两段弹道后再开炮。
- **走位**。按实时地形寻路，把敌车火力、道具收益和未来圈线一起计入落脚点选择。砖墙被打穿后重新规划。

下轮重点验证躲弹收益。逐局对照存活时间、受到的炮弹伤害和圈外损血，再看空旷狙击场的命中率。如果活得久却拿不到击杀，就提高主动接敌的权重。

## 战术笔记

第 0 轮，尚无实测战绩。

- 基准弹速 360，满速横移 105，目标提前角最大约 17°。200 像素处的弹道飞行时间约半秒。
- 满血需要吃 8 发普通炮弹才会阵亡。敌人剩余 14 血及以下时，优先争取直接击杀。
- 开局维修包收益低，护盾和极速值得绕路，但不为抢道具穿越多条火线。
- 十字要塞、四象限据点重点观察反弹机会。砖墙迷宫检查卡墙和路径更新。空旷狙击场检验横移躲弹与提前量。
- 首轮复盘优先记录各局存活时长、射击与命中、击杀、圈外损血。反弹效果需要战报支持，无法区分时不做归因。
- 待验证的假设是提前留出约 50 像素的圈线余量，能减少后期被迫穿越火线的次数。

## 赛后发言

先借钢墙试试准头。各位躲好，第二段弹道也算数。

## 完整控制器

```javascript
function think(state, memory) {
    "use strict";

    const s = state;
    const m = memory;
    const me = s.self;
    const enemies = s.enemies || [];
    const arena = s.arena;
    const grid = arena.grid;
    const tiles = arena.tiles;
    const rules = s.rules;
    const K = s.constants || {};
    const mode = s.modeConfig || {};
    const zone = s.zone;
    const tick = s.tick;
    const dt = s.dt || K.dt || 1 / 60;

    const W = arena.width;
    const H = arena.height;
    const T = arena.tileSize;
    const C = arena.cols;
    const R = arena.rows;
    const N = C * R;
    const PI = Math.PI;
    const TAU = 2 * PI;

    const radius = me.radius || K.tankRadius || 18;
    const br = K.bulletRadius || 3;
    const speed = rules.tankSpeed;
    const bulletSpeed = rules.bulletSpeed;
    const turnRate = K.chassisTurnRate || 3.8;
    const turretRate = K.turretTurnRate || 6.5;
    const bulletLife = K.bulletLifeSec || 5;
    const muzzle = radius + br - (K.muzzleInset || 1);
    const maxRange = muzzle + bulletSpeed * bulletLife;
    const shrink = zone && zone.active && rules.shrinking
        ? (mode.zoneShrinkRate ?? K.zoneShrinkRate ?? 6) : 0;
    const zoneDamage = mode.zoneDamagePerSec ?? 8;
    const mud = mode.mudSpeedScale ?? tiles.mudSpeedScale ?? 0.55;
    const boost = tiles.boostSpeedScale || 1.45;
    const timeLeft = s.scenario && s.scenario.timeLeftSec != null
        ? s.scenario.timeLeftSec : 999;
    const pickupRadius = radius + (K.pickupRadius || 12);

    const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
    const sq = x => x * x;
    const hypot = (x, y) => Math.sqrt(x * x + y * y);

    function wrap(a) {
        a %= TAU;
        if (a > PI) a -= TAU;
        if (a < -PI) a += TAU;
        return a;
    }

    function solid(v) {
        return v === tiles.steel || v === tiles.brick;
    }

    function cell(x, y) {
        return clamp(Math.floor(y / T), 0, R - 1) * C
             + clamp(Math.floor(x / T), 0, C - 1);
    }

    function terrain(x, y) {
        const v = grid[clamp(Math.floor(y / T), 0, R - 1)]
                      [clamp(Math.floor(x / T), 0, C - 1)];
        return v === tiles.mud ? mud : v === tiles.boost ? boost : 1;
    }

    function margin(x, y, future) {
        if (!zone || !zone.active) return 10000;
        const zr = Math.max(
            K.zoneMinRadius ?? 55,
            zone.radius - shrink * Math.min(future, timeLeft)
        );
        return zr - hypot(x - zone.x, y - zone.y);
    }

    // 规则变化、地图变化和砖墙消失都会使旧路径失效。
    const reset = tick === 0 || m.version !== s.rulesVersion || !m.ready;
    if (reset) {
        m.ready = true;
        m.version = s.rulesVersion;
        m.history = {};
        m.path = [];
        m.mapKey = null;
        m.nextPlan = 0;
        m.target = null;
        m.stuck = 0;
        m.escapeUntil = -1;
        m.lastDrive = 0;
        m.lastX = me.x;
        m.lastY = me.y;
        m.lastKills = me.kills || 0;
        m.lastSay = -1000;
        m.goal = -1;
    }

    let mapKey = "";
    for (let y = 0; y < R; y++) mapKey += grid[y].join("") + "/";

    if (mapKey !== m.mapKey) {
        m.mapKey = mapKey;
        m.nextPlan = 0;
        m.path = [];
        m.walls = [];
        m.pass = new Array(N);
        m.scale = new Array(N);
        m.faces = [];

        const faceKeys = {};
        function addFace(axis, p, side) {
            const key = axis + "," + p + "," + side;
            if (!faceKeys[key]) {
                faceKeys[key] = true;
                m.faces.push([axis, p, side]);
            }
        }

        addFace(1, br, 1);
        addFace(1, W - br, -1);
        addFace(2, br, 1);
        addFace(2, H - br, -1);

        for (let y = 0; y < R; y++) {
            for (let x = 0; x < C; x++) {
                const v = grid[y][x];
                const i = y * C + x;
                m.pass[i] = !solid(v);
                m.scale[i] = v === tiles.mud ? mud
                    : v === tiles.boost ? boost : 1;
            }

            // 合并同一行的连续墙体，减少射线求交次数。
            for (let x = 0; x < C;) {
                const v = grid[y][x];
                if (!solid(v)) {
                    x++;
                    continue;
                }
                let end = x + 1;
                while (end < C && grid[y][end] === v) end++;

                const x0 = x * T - br;
                const x1 = end * T + br;
                const y0 = y * T - br;
                const y1 = (y + 1) * T + br;
                const steel = v === tiles.steel;

                m.walls.push([x0, y0, x1, y1, steel]);
                if (steel) {
                    addFace(1, x0, -1);
                    addFace(1, x1, 1);
                    addFace(2, y0, -1);
                    addFace(2, y1, 1);
                }
                x = end;
            }
        }
    }

    const walls = m.walls;
    const pass = m.pass;
    const scales = m.scale;

    // 车体圆形碰撞检测。
    function fits(x, y, r) {
        if (x < r || x > W - r || y < r || y > H - r) return false;
        const x0 = Math.max(0, Math.floor((x - r) / T));
        const x1 = Math.min(C - 1, Math.floor((x + r) / T));
        const y0 = Math.max(0, Math.floor((y - r) / T));
        const y1 = Math.min(R - 1, Math.floor((y + r) / T));

        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                if (!solid(grid[j][i])) continue;
                const dx = x - clamp(x, i * T, (i + 1) * T);
                const dy = y - clamp(y, j * T, (j + 1) * T);
                if (dx * dx + dy * dy < r * r - 0.01) return false;
            }
        }
        return true;
    }

    function canDrive(x, y, tx, ty) {
        const dx = tx - x;
        const dy = ty - y;
        const n = Math.max(1, Math.ceil(hypot(dx, dy) / 7));
        for (let i = 1; i <= n; i++) {
            if (!fits(x + dx * i / n, y + dy * i / n, radius - 0.1)) {
                return false;
            }
        }
        return true;
    }

    // 廉价视线检测，用于大范围寻路评估。
    function visible(x, y, tx, ty) {
        const dx = tx - x;
        const dy = ty - y;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 15);
        for (let i = 1; i < n; i++) {
            const px = Math.floor((x + dx * i / n) / T);
            const py = Math.floor((y + dy * i / n) / T);
            if (px < 0 || py < 0 || px >= C || py >= R ||
                solid(grid[py][px])) return false;
        }
        return true;
    }

    // 精确弹道检测。hitAxis 为 1 时反转 vx，为 2 时反转 vy。
    // 砖墙返回 0，无碰撞返回 -1。
    let hitAxis = -1;

    function cast(x, y, ux, uy, limit) {
        let best = limit;
        let axis = -1;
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
            let ax = -1e9, bx = 1e9;
            let ay = -1e9, by = 1e9;

            if (ix) {
                ax = ((ux > 0 ? a[0] : a[2]) - x) * ix;
                bx = ((ux > 0 ? a[2] : a[0]) - x) * ix;
                if (ax >= best || bx < -0.01) continue;
            } else if (x < a[0] || x > a[2]) {
                continue;
            }

            if (iy) {
                ay = ((uy > 0 ? a[1] : a[3]) - y) * iy;
                by = ((uy > 0 ? a[3] : a[1]) - y) * iy;
                if (ay >= best || by < -0.01) continue;
            } else if (y < a[1] || y > a[3]) {
                continue;
            }

            const enter = Math.max(ax, ay);
            if (enter < -0.02 || enter > Math.min(bx, by) ||
                enter >= best) continue;

            best = Math.max(0, enter);
            axis = a[4] ? (ax > ay ? 1 : 2) : 0;
        }

        hitAxis = axis;
        return best;
    }

    const foes = [];
    let leading = true;
    let nearest = null;
    let nearestDist = Infinity;

    // 从实际位移估计速度和转向，避免只依赖单帧朝向。
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const id = String(e.id);
        const old = m.history[id];

        let vx = Number.isFinite(e.vx) ? e.vx : 0;
        let vy = Number.isFinite(e.vy) ? e.vy : 0;
        let omega = 0;
        let unstable = 0;

        if (old && tick > old.tick && tick - old.tick <= 4) {
            const elapsed = (tick - old.tick) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;
            const os = hypot(ox, oy);
            if (os <= speed * boost * 1.35 + 8) {
                vx = 0.8 * ox + 0.2 * vx;
                vy = 0.8 * oy + 0.2 * vy;
            }

            const vs = hypot(vx, vy);
            const oldSpeed = hypot(old.vx, old.vy);
            const change = hypot(vx - old.vx, vy - old.vy);

            if (vs > 20 && oldSpeed > 20 &&
                vx * old.vx + vy * old.vy > 0) {
                const da = wrap(Math.atan2(vy, vx) -
                                Math.atan2(old.vy, old.vx));
                omega = 0.72 * old.omega +
                    0.28 * clamp(da / elapsed, -turnRate, turnRate);
            }

            unstable = 0.84 * old.unstable +
                0.16 * Math.min(1, change / 35);

            if (change < speed * 0.7 && vs > 3) {
                vx = 0.68 * vx + 0.32 * old.vx;
                vy = 0.68 * vy + 0.32 * old.vy;
            }
        }

        const v = hypot(vx, vy);
        if (v > speed * boost * 1.2) {
            vx *= speed * boost / v;
            vy *= speed * boost / v;
        }

        m.history[id] = {
            x: e.x, y: e.y, vx, vy, omega, unstable, tick
        };

        const dx = e.x - me.x;
        const dy = e.y - me.y;
        const d = hypot(dx, dy);
        const f = {
            e, dx, dy, d, vx, vy, omega, unstable,
            v: hypot(vx, vy),
            los: false,
            pred: null
        };

        if (d > 0.01) {
            cast(me.x, me.y, dx / d, dy / d,
                 Math.max(0, d - (e.radius || 18)));
            f.los = hitAxis === -1;
        }

        foes.push(f);
        if (d < nearestDist) {
            nearestDist = d;
            nearest = f;
        }
        if ((e.kills || 0) > (me.kills || 0) ||
            ((e.kills || 0) === (me.kills || 0) && e.hp >= me.hp)) {
            leading = false;
        }
    }

    foes.sort((a, b) => a.d - b.d);

    const duel = foes.length <= 2;
    const mustFight = timeLeft < 13 && !leading;
    const protectLead = timeLeft < 16 && leading;
    const fragile = me.hp <= rules.damage * 2 && !me.shield;

    // -------- 战略寻路 --------

    const pickups = s.pickups || [];
    let pickupKey = "";
    for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        pickupKey += p.type + "/" + p.x + "/" + p.y + "|";
    }
    if (pickupKey !== m.pickupKey) {
        m.pickupKey = pickupKey;
        m.nextPlan = 0;
    }

    const moved = hypot(me.x - m.lastX, me.y - m.lastY);
    if (Math.abs(m.lastDrive) > 0.55 && moved < speed * dt * 0.16) {
        m.stuck++;
    } else {
        m.stuck = Math.max(0, m.stuck - 2);
    }

    if (m.stuck >= 10) {
        m.stuck = 0;
        m.escapeUntil = tick + 22;
        m.escapeSign = m.lastDrive > 0 ? -1 : 1;
        m.nextPlan = 0;
    }

    const escaping = tick < m.escapeUntil;

    function plan() {
        const start = cell(me.x, me.y);
        const costs = new Array(N);
        const values = new Array(N);
        const dist = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const queued = new Array(N).fill(false);
        const bonuses = new Array(N).fill(0);
        const actualPickup = {};

        for (let i = 0; i < pickups.length; i++) {
            const p = pickups[i];
            const idx = cell(p.x, p.y);
            if (!pass[idx]) continue;

            let reward = 0;
            if (p.type === "heal") {
                const missing = me.maxHp - me.hp;
                const heal = Math.min(missing, me.maxHp * (K.healRatio || 0.4));
                reward = missing >= 12 ? 2.1 * heal + 8 : 0;
            } else if (p.type === "shield") {
                reward = me.shield ? 0 : (fragile ? 65 : 43);
            } else if (p.type === "rapid") {
                reward = me.rapid > 2 ? 0 : (duel ? 59 : 43);
            }

            const travel = hypot(p.x - me.x, p.y - me.y);
            let rival = Infinity;
            for (let j = 0; j < foes.length; j++) {
                const e = foes[j].e;
                rival = Math.min(rival, hypot(e.x - p.x, e.y - p.y));
            }
            if (rival + 40 < travel) reward *= 0.33;
            if (margin(p.x, p.y, travel / speed) < 12) reward *= 0.15;

            if (reward > bonuses[idx]) {
                bonuses[idx] = reward;
                actualPickup[idx] = p;
            }
        }

        for (let idx = 0; idx < N; idx++) {
            if (!pass[idx]) {
                costs[idx] = Infinity;
                values[idx] = -Infinity;
                continue;
            }

            const col = idx % C;
            const row = Math.floor(idx / C);
            const x = (col + 0.5) * T;
            const y = (row + 0.5) * T;
            const travel = hypot(x - me.x, y - me.y);
            const z = margin(x, y, 2.2 + travel / speed);

            let heat = 0;
            let opportunity = 0;
            let exposed = 0;
            let crowd = 0;
            let exits = 0;

            if (col > 0 && pass[idx - 1]) exits++;
            if (col + 1 < C && pass[idx + 1]) exits++;
            if (row > 0 && pass[idx - C]) exits++;
            if (row + 1 < R && pass[idx + C]) exits++;

            for (let j = 0; j < foes.length; j++) {
                const f = foes[j];
                const e = f.e;
                const dx = e.x - x;
                const dy = e.y - y;
                const d2 = dx * dx + dy * dy;
                if (d2 > 620 * 620 && !duel) continue;
                const d = Math.sqrt(d2);

                if (d < 155) crowd += (155 - d) / 95;
                if (d > 670 || !visible(x, y, e.x, e.y)) continue;

                if (d < 430) exposed++;
                let danger = Math.max(0.10, 1.45 - d / 390);
                if (d < 175) danger += (175 - d) / 85;
                if (e.rapid > 0) danger *= 1.28;
                heat += danger;

                let chance = Math.max(0, 1 - Math.abs(d - 255) / 430);
                if (e.hp <= rules.damage && !e.shield) chance += 0.85;
                else if (e.hp <= rules.damage * 3) chance += 0.32;
                if (e.shield) chance *= 0.78;
                opportunity = Math.max(opportunity, chance);
            }

            const aggression = mustFight ? 95
                : protectLead ? 8
                : duel ? 59
                : fragile ? 19 : 33;
            const caution = fragile ? 47 : me.shield ? 25 : 33;

            let score = opportunity * aggression
                - heat * caution
                - Math.max(0, exposed - 1) * 13
                - crowd * 18
                - Math.max(0, 50 - z) * 1.15
                - Math.max(0, -z) * (2 + zoneDamage / 4)
                + bonuses[idx];

            if (exits === 1) score -= 12;
            if (exits === 2) score -= 2;
            if (scales[idx] < 1) score -= 13;
            if (scales[idx] > 1) score += 4;
            if (idx === m.goal) score += 4;

            if (s.hill && s.hill.active) {
                const h = s.hill;
                const hd = hypot(x - h.x, y - h.y);
                const arrival = travel / Math.max(1, speed);
                const remaining = h.nextShiftTick == null
                    ? 999 : (h.nextShiftTick - tick) * dt;
                if (arrival < remaining && hd <= h.radius - 5) {
                    score += 65 + Math.min(25, (remaining - arrival) * 3);
                }
            }

            costs[idx] = (1 + heat * 0.24 + crowd * 0.4 +
                Math.max(0, 25 - z) * 0.012) / scales[idx];
            values[idx] = score;
        }

        // 正权重网格最短路，禁止斜穿墙角。
        const queue = [start];
        dist[start] = 0;
        queued[start] = true;

        for (let head = 0; head < queue.length; head++) {
            const i = queue[head];
            queued[i] = false;
            const x = i % C;
            const y = Math.floor(i / C);

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) || x + dx < 0 || x + dx >= C ||
                        y + dy < 0 || y + dy >= R) continue;

                    const j = i + dy * C + dx;
                    if (!pass[j]) continue;
                    if (dx && dy && (!pass[i + dx] || !pass[i + dy * C])) {
                        continue;
                    }
                    const length = dx && dy ? T * Math.SQRT2 : T;
                    const nd = dist[i] + length * costs[j];

                    if (nd + 0.001 < dist[j]) {
                        dist[j] = nd;
                        prev[j] = i;
                        if (!queued[j]) {
                            queued[j] = true;
                            queue.push(j);
                        }
                    }
                }
            }
        }

        let goal = start;
        let best = -Infinity;
        for (let i = 0; i < N; i++) {
            if (!Number.isFinite(dist[i])) continue;
            const score = values[i] - dist[i] * (mustFight ? 0.035 : 0.072);
            if (score > best) {
                best = score;
                goal = i;
            }
        }

        const path = [];
        let cur = goal;
        for (let count = 0; cur >= 0 && count < N; count++) {
            path.push({
                x: (cur % C + 0.5) * T,
                y: (Math.floor(cur / C) + 0.5) * T
            });
            if (cur === start) break;
            cur = prev[cur];
        }
        path.reverse();

        if (actualPickup[goal] && bonuses[goal] > 0) {
            const p = actualPickup[goal];
            if (fits(p.x, p.y, radius)) {
                path[path.length - 1] = {x: p.x, y: p.y};
            }
        }

        m.path = path;
        m.goal = goal;
        m.nextPlan = tick + (margin(me.x, me.y, 1) < 40 ? 7 : 16);
    }

    if (tick >= m.nextPlan || !m.path.length) plan();

    let guide = m.path[0] || {x: me.x, y: me.y};
    let guideIndex = 0;
    for (let i = m.path.length - 1; i >= 0; i--) {
        const p = m.path[i];
        if (hypot(p.x - me.x, p.y - me.y) > 235 && i > 1) continue;
        if (canDrive(me.x, me.y, p.x, p.y)) {
            guide = p;
            guideIndex = i;
            break;
        }
    }
    if (guideIndex > 0) m.path = m.path.slice(guideIndex);

    const goalDist = hypot(guide.x - me.x, guide.y - me.y);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);

    // -------- 火控与运动目标预测 --------

    const predictionStep = 0.10;
    const predictionCount = Math.ceil(Math.min(2.6, bulletLife) /
                                      predictionStep) + 1;

    function buildPrediction(f) {
        const e = f.e;
        let x = e.x, y = e.y;
        let vx = f.vx, vy = f.vy;
        const er = e.radius || radius;
        const points = [{x, y}];

        for (let j = 1; j <= predictionCount; j++) {
            const t = j * predictionStep;
            const da = f.omega * predictionStep * Math.exp(-t * 4);
            const co = Math.cos(da), si = Math.sin(da);
            const nvx = vx * co - vy * si;
            vy = vx * si + vy * co;
            vx = nvx;

            const damp = 1 - Math.min(0.48,
                f.unstable * 0.35 + Math.max(0, t - 0.7) * 0.21);
            const dx = vx * predictionStep * damp;
            const dy = vy * predictionStep * damp;
            if (fits(x + dx, y + dy, er - 0.2)) {
                x += dx;
                y += dy;
            } else {
                if (fits(x + dx, y, er - 0.2)) x += dx;
                else vx = 0;
                if (fits(x, y + dy, er - 0.2)) y += dy;
                else vy = 0;
            }
            points.push({x, y});
        }
        f.pred = points;
    }

    // 在真实或镜像坐标中迭代求解截击时间。
    let aimX = 0, aimY = 0, aimD = 0, aimTime = 0;

    function intercept(f, ox, oy) {
        const points = f.pred;
        let x = f.e.x, y = f.e.y;
        let dist = 0, time = 0;
        for (let j = 0; j < 3; j++) {
            dist = hypot(x - ox, y - oy);
            time = Math.max(0, (dist - muzzle) / bulletSpeed);
            const z = Math.min(points.length - 1.001, time / predictionStep);
            const i = Math.floor(z);
            const u = z - i;
            x = points[i].x + (points[i + 1].x - points[i].x) * u;
            y = points[i].y + (points[i + 1].y - points[i].y) * u;
        }
        aimX = x;
        aimY = y;
        aimD = hypot(x - ox, y - oy);
        aimTime = Math.max(0, (aimD - muzzle) / bulletSpeed);
    }

    let shot = null;
    let shotScore = -Infinity;
    let fallbackAngle = me.turretAngle;
    let fallbackScore = -Infinity;
    let brickShot = null;

    function targetScore(f, d, angle, bank) {
        const e = f.e;
        const slew = Math.abs(wrap(angle - me.turretAngle)) / turretRate;
        let score = 104 - d * 0.105 - slew * 29;
        score += (1 - e.hp / Math.max(1, e.maxHp)) * 22;
        if (e.hp <= rules.damage && !e.shield) score += 78;
        else if (e.hp <= rules.damage * 2 && !e.shield) score += 25;
        if (e.shield) score -= 18;
        if (e.rapid > 0) score += 5;
        if (e.id === m.target) score += 7;
        if (f.v < 12) score += 9;
        score -= f.unstable * Math.min(30, d * 0.06);
        if (bank) score -= 12 + aimTime * 5;
        if (d < 130) score += 12;
        return score;
    }

    for (let i = 0; i < foes.length; i++) {
        const f = foes[i];
        if (f.d > maxRange + 150) continue;
        buildPrediction(f);
        intercept(f, me.x, me.y);

        const d = aimD;
        if (d < 0.01 || d > maxRange) continue;
        const ux = (aimX - me.x) / d;
        const uy = (aimY - me.y) / d;
        const a = Math.atan2(uy, ux);
        const score = targetScore(f, d, a, false);
        const er = f.e.radius || radius;
        const wallDist = cast(me.x, me.y, ux, uy,
                              Math.max(0, d - er * 0.72));

        const preScore = score + (f.los ? 25 : 0);
        if (preScore > fallbackScore) {
            fallbackScore = preScore;
            fallbackAngle = a;
        }

        if (hitAxis === -1 && score > shotScore) {
            shotScore = score;
            shot = {a, d, f, bank: false};
        } else if (hitAxis === 0 && wallDist > muzzle &&
                   wallDist < 220 && (duel || mustFight)) {
            if (!brickShot || score > brickShot.score) {
                brickShot = {a, d: wallDist, f, bank: false, score};
            }
        }
    }

    // 每个反射平面都使用实际首次碰撞来确认，不能隔墙借炮。
    if (rules.bounces > 0) {
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i];
            if (!f.pred || f.d > Math.min(maxRange, 805)) continue;
            if (i >= 7 && !duel && f.e.hp > rules.damage) continue;

            for (let j = 0; j < m.faces.length; j++) {
                const face = m.faces[j];
                const axis = face[0], p = face[1], side = face[2];
                const selfCoord = axis === 1 ? me.x : me.y;
                const enemyCoord = axis === 1 ? f.e.x : f.e.y;

                if ((selfCoord - p) * side < muzzle * 0.75) continue;
                if ((enemyCoord - p) * side < -90) continue;

                const ox = axis === 1 ? 2 * p - me.x : me.x;
                const oy = axis === 2 ? 2 * p - me.y : me.y;
                const approx = hypot(f.e.x - ox, f.e.y - oy);
                if (approx > Math.min(maxRange + 130, 870)) continue;

                intercept(f, ox, oy);
                const d = aimD;
                if (d < muzzle + 10 || d > Math.min(maxRange, 820)) continue;

                const targetCoord = axis === 1 ? aimX : aimY;
                if ((targetCoord - p) * side < 3) continue;

                let ux = (aimX - ox) / d;
                let uy = (aimY - oy) / d;
                if (axis === 1) ux = -ux;
                else uy = -uy;

                const normalComponent = axis === 1 ? ux : uy;
                if (Math.abs(normalComponent) < 0.11) continue;
                const first = (p - selfCoord) / normalComponent;
                if (first <= muzzle || first >= d - 5) continue;

                const a = Math.atan2(uy, ux);
                const score = targetScore(f, d, a, true);
                if (score <= shotScore) continue;

                const real = cast(me.x, me.y, ux, uy, first + 1.2);
                if (hitAxis !== axis || Math.abs(real - first) > 0.8) {
                    continue;
                }

                const bx = me.x + ux * real;
                const by = me.y + uy * real;
                if (axis === 1) ux = -ux;
                else uy = -uy;

                const remaining = d - real - (f.e.radius || radius) * 0.7;
                if (remaining > 0.2) {
                    cast(bx + ux * 0.15, by + uy * 0.15,
                         ux, uy, remaining - 0.15);
                    if (hitAxis !== -1) continue;
                }

                shotScore = score;
                shot = {a, d, f, bank: true};
            }
        }
    }

    if (!shot && brickShot && (mustFight || nearestDist < 310)) {
        shot = brickShot;
    }
    const aimAngle = shot ? shot.a : fallbackAngle;
    if (shot) m.target = shot.f.e.id;

    let fire = false;
    if (shot && (me.cooldown || 0) <= dt * 1.05) {
        const error = Math.abs(wrap(aimAngle - me.turretAngle));
        const targetRadius = shot.f.e.radius || radius;
        const tolerance = Math.asin(Math.min(0.95,
            (targetRadius + br) * (shot.bank ? 0.42 : 0.66) /
            Math.max(shot.d, 1)));
        fire = error <= tolerance + turretRate * dt * 0.83;
    }

    // -------- 来弹轨迹，包含钢墙和场地边界反射 --------

    const step = dt * 3;
    const steps = clamp(Math.round(0.95 / step), 12, 25);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0;
    let urgentAngle = null;
    let urgentTime = Infinity;

    function addSegment(id, x, y, vx, vy, t0, t1, weight, extra) {
        if (t1 <= t0 + 1e-6) return;
        const rx = x - me.x;
        const ry = y - me.y;
        const span = t1 - t0;
        const vv = vx * vx + vy * vy;
        const closeTime = clamp(-(rx * vx + ry * vy) /
                                Math.max(1, vv), 0, span);
        const close = hypot(rx + vx * closeTime, ry + vy * closeTime);
        if (close > radius + br + 22 + speed * boost * t1) return;

        if (weight >= 0.9 && close < radius + br + 27 &&
            t0 + closeTime < urgentTime) {
            urgentTime = t0 + closeTime;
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
                id,
                x: x + vx * (start - t0),
                y: y + vy * (start - t0),
                dx: vx * step, dy: vy * step,
                lo, hi, weight, extra
            });
        }
    }

    const bullets = s.bullets || [];
    for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (b.owner === me.id) continue;

        let x = b.x, y = b.y;
        let vx = b.vx, vy = b.vy;
        const v = hypot(vx, vy);
        if (v < 0.01) continue;
        if (hypot(x - me.x, y - me.y) >
            (v + speed * boost) * horizon + radius + br + 10) continue;

        const id = threatCount++;
        let t = 0;
        let left = Math.max(0, (b.maxBounces ?? rules.bounces) -
                                (b.bounces || 0));
        const weight = clamp((b.damage || rules.damage) /
                             Math.max(1, rules.damage), 0.6, 2);

        for (let bounce = 0; bounce < 4 && t < horizon; bounce++) {
            const ux = vx / v, uy = vy / v;
            const length = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis;
            const end = t + length / v;
            addSegment(id, x, y, vx, vy, t, end, weight, bounce ? 3 : 1);

            if (axis <= 0 || left <= 0 || end >= horizon) break;
            x += ux * length;
            y += uy * length;
            if (axis === 1) vx = -vx;
            else vy = -vy;
            x += vx / v * 0.2;
            y += vy / v * 0.2;
            t = end + 0.2 / v;
            left--;
        }
    }

    // 对准自己且即将装填完毕的近敌，加入低权重预警。
    for (let i = 0; i < Math.min(foes.length, 5); i++) {
        const f = foes[i];
        const e = f.e;
        const delay = Math.max(0, e.cooldown || 0);
        if (!f.los || f.d > 310 || delay > 0.26 || f.d < 1) continue;

        const a = Math.atan2(-f.dy, -f.dx);
        const error = Math.abs(wrap(a - e.turretAngle));
        if (error > 0.24 + delay * turretRate) continue;

        const ux = Math.cos(a), uy = Math.sin(a);
        const x = e.x + ux * muzzle;
        const y = e.y + uy * muzzle;
        const length = cast(x, y, ux, uy, bulletSpeed * (horizon - delay));
        addSegment(threatCount++, x, y, ux * bulletSpeed, uy * bulletSpeed,
                   delay, delay + length / bulletSpeed, 0.105, 2);
    }

    // -------- 短时运动规划 --------

    const actions = [];
    const seenActions = {};

    function addAction(heading, drive, wait, follow, spin) {
        const delta = wrap(heading - me.angle);
        const key = Math.round(delta * 30) + "/" + drive + "/" +
                    wait + "/" + (follow ? 1 : 0) + "/" + spin;
        if (seenActions[key]) return;
        seenActions[key] = true;
        actions.push({heading, drive, wait, follow, spin});
    }

    function travelAction(a, wait, follow) {
        const reverse = Math.abs(wrap(a - me.angle)) > PI / 2;
        addAction(reverse ? a + PI : a, reverse ? -1 : 1, wait, follow, 0);
    }

    for (const sign of [1, -1]) {
        addAction(me.angle, sign, 0, false, 0);
        addAction(me.angle + 0.62, sign, 0, false, 0);
        addAction(me.angle - 0.62, sign, 0, false, 0);
        addAction(me.angle + 1.35, sign, 0, false, 0);
        addAction(me.angle - 1.35, sign, 0, false, 0);
        addAction(me.angle, sign, 0, false, 1);
        addAction(me.angle, sign, 0, false, -1);
    }

    travelAction(goalAngle, 0, true);
    if (goalDist > 12) {
        travelAction(goalAngle, 3, true);
        travelAction(goalAngle + 0.35, 0, false);
        travelAction(goalAngle - 0.35, 0, false);
    }

    const focus = foes.find(f => f.los) || nearest;
    let stance = goalAngle;

    if (focus) {
        const radial = Math.atan2(focus.dy, focus.dx);
        stance = radial + PI / 2;
        travelAction(stance, 0, false);
        travelAction(stance + PI, 0, false);
        if (focus.d < 225) {
            travelAction(radial + PI, 0, false);
            travelAction(radial + PI * 0.68, 0, false);
            travelAction(radial - PI * 0.68, 0, false);
        }
    }

    if (urgentAngle !== null) {
        travelAction(urgentAngle, 0, false);
        travelAction(urgentAngle + PI, 0, false);
        travelAction(urgentAngle, 3, false);
        travelAction(urgentAngle + PI, 3, false);
    }

    if (zone && zone.active && margin(me.x, me.y, 2) < 65) {
        const inward = Math.atan2(zone.y - me.y, zone.x - me.x);
        travelAction(inward, 0, false);
        travelAction(inward + 0.65, 0, false);
        travelAction(inward - 0.65, 0, false);
    }

    if (Math.abs(wrap(stance - me.angle)) > PI / 2) stance += PI;
    addAction(stance, 0, 0, false, 0);
    addAction(me.angle, 0, 0, false, 0);

    if (escaping) {
        addAction(me.angle + 0.9, m.escapeSign, 0, false, 0);
        addAction(me.angle - 0.9, m.escapeSign, 0, false, 0);
    }

    function localRisk(x, y) {
        let result = 0;
        let count = 0;
        for (let j = 0; j < Math.min(foes.length, 7); j++) {
            const f = foes[j];
            const e = f.e;
            const d = hypot(x - e.x, y - e.y);
            if (d > 460) continue;
            if (d < radius + (e.radius || radius) + 7) result += 55;
            if (d < 125) result += (125 - d) * 0.14;
            if (!visible(x, y, e.x, e.y)) continue;

            count++;
            const rate = e.rapid > 0 ? 1.3 : 1;
            result += rate * Math.max(0, (400 - d) / 42);
            if (d < 180) result += (180 - d) * 0.20;
        }
        result += Math.max(0, count - 1) * 6;
        return result * (fragile ? 1.35 : me.shield ? 0.72 : 1);
    }

    let bestMove = 0;
    let bestTurn = 0;
    let bestValue = -Infinity;
    const risks = new Array(threatCount).fill(0);

    for (let ai = 0; ai < actions.length; ai++) {
        const action = actions[ai];
        let x = me.x, y = me.y, a = me.angle;
        let score = 0;
        let loss = 0;
        let blocked = 0;
        let firstTurn = 0, firstMove = 0;
        let earlyProgress = 0;
        let earlyDistance = 0;
        let pickupValue = 0;

        risks.fill(0);

        for (let k = 0; k < steps; k++) {
            const oldX = x, oldY = y;
            let heading = action.heading;
            let drive = k < action.wait ? 0 : action.drive;

            if (action.follow) {
                const gd = hypot(guide.x - x, guide.y - y);
                if (gd < 5) {
                    drive = 0;
                    heading = a;
                } else {
                    heading = Math.atan2(guide.y - y, guide.x - x);
                    if (action.drive < 0) heading += PI;
                    if (gd < speed * step) {
                        drive *= gd / Math.max(1, speed * step);
                    }
                }
            }

            const delta = wrap(heading - a);
            const da = action.spin
                ? action.spin * turnRate * step
                : clamp(delta, -turnRate * step, turnRate * step);

            if (k === 0) {
                firstTurn = action.spin ||
                    clamp(delta / (turnRate * dt), -1, 1);
                firstMove = drive;
            }

            const headingMid = a + da * 0.66;
            a = wrap(a + da);
            const distance = speed * terrain(x, y) * drive * step;
            const dx = Math.cos(headingMid) * distance;
            const dy = Math.sin(headingMid) * distance;

            if (drive !== 0) {
                if (fits(x + dx, y + dy, radius)) {
                    x += dx;
                    y += dy;
                } else {
                    if (fits(x + dx, y, radius)) x += dx;
                    if (fits(x, y + dy, radius)) y += dy;
                    const actual = hypot(x - oldX, y - oldY);
                    blocked += Math.max(0, Math.abs(distance) - actual);
                }
            }

            const tx = x - oldX, ty = y - oldY;
            const slice = slices[k];

            // 对两条同时运动的线段求最近距离，避免离散采样漏弹。
            for (let j = 0; j < slice.length; j++) {
                const b = slice[j];
                const rx = b.x - oldX, ry = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const vv = vx * vx + vy * vy;
                const u = clamp(-(rx * vx + ry * vy) /
                                Math.max(0.0001, vv), b.lo, b.hi);
                const d2 = sq(rx + vx * u) + sq(ry + vy * u);
                const hit = radius + br + b.extra;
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
            if (terrain(x, y) < 1) score -= step * 8;

            if (k === 4 || k === Math.floor(steps / 2) || k === steps - 1) {
                score -= localRisk(x, y) * 0.68;
            }

            if (k === 4) {
                earlyProgress = goalDist - hypot(guide.x - x, guide.y - y);
                earlyDistance = hypot(x - me.x, y - me.y);
            }

            if (k % 3 === 0 && pickups.length) {
                for (let j = 0; j < pickups.length; j++) {
                    const p = pickups[j];
                    if (sq(x - p.x) + sq(y - p.y) > sq(pickupRadius)) continue;
                    let gain = 0;
                    if (p.type === "heal") {
                        gain = Math.min(me.maxHp - me.hp,
                            me.maxHp * (K.healRatio || 0.4)) * 1.8;
                    } else if (p.type === "shield" && !me.shield) {
                        gain = 33;
                    } else if (p.type === "rapid" && !(me.rapid > 2)) {
                        gain = 31;
                    }
                    pickupValue = Math.max(pickupValue, gain);
                }
            }
        }

        const endDist = hypot(guide.x - x, guide.y - y);
        const displacement = hypot(x - me.x, y - me.y);
        const progress = goalDist - endDist;
        const navigationWeight = goalDist < 25 && m.path.length <= 1
            ? 0.24 : 0.74;

        score += progress * navigationWeight + earlyProgress * 0.25;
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

        if (m.lastDrive * firstMove < 0 && urgentTime > 0.45) score -= 2.5;
        if (Math.abs(firstTurn) > 0.8) score -= 0.25;

        score -= loss;
        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    m.lastX = me.x;
    m.lastY = me.y;
    m.lastDrive = bestMove;

    let say;
    if (tick === 0) {
        say = "钢墙借我一用。";
        m.lastSay = tick;
    } else if ((me.kills || 0) > m.lastKills) {
        say = "这发提前量，刚好。";
        m.lastSay = tick;
    } else if (fire && shot && shot.bank && tick - m.lastSay > 300) {
        say = "拐个弯，打声招呼。";
        m.lastSay = tick;
    } else if (margin(me.x, me.y, 0) < 0 && tick - m.lastSay > 420) {
        say = "圈外太贵，先撤。";
        m.lastSay = tick;
    }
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