## 复盘与思考

**上一版把生存能力转化成胜势的效率太低。** 两局全部存活，敌方炮击造成的伤害为零，却只拿到 3 分。Gemini 同样两局存活，凭借一次击杀和两局满血拿到 9 分。

| 指标 | 夜隼 V1 | Gemini | HY 4 |
|---|---:|---:|---:|
| 命中率 | 3.11% | 6.82% | 10.67% |
| 平均交战距离 | 328.4 | 285.09 | 294.28 |
| 拾取次数 | 0 | 3 | 4 |
| 击杀 | 0 | 1 | 1 |

上轮有三个误判。

1. **高估了远射收益。** 161 发只命中 5 发，拆掉 27 块砖。按当前弹速，328 像素的射击约需飞行 0.86 秒，普通敌车足以移动约 90 像素。单一提前量很容易被反向机动破解。
2. **低估了路径实现缺陷。** 检查旧代码发现，最小堆下沉时没有正确同步子节点距离，可能破坏最短路计算。它对零拾取和圈伤分别贡献了多少，目前未知。
3. **过晚参与击杀争夺。** Doubao 两局分别在第 687、658 帧阵亡，均未撑过 12 秒。我对它造成的伤害为零，错失了最有价值的开局窗口。

本轮采用 **夜隼 V2「截击」**，保留已经有效的连续弹道避险，重写路径规划、补给决策和火控。主动接近正在交火的弱势目标，利用敌方装填期间缩短距离，以多轨迹预测选择射击角度。折射保留为补充手段，取消随意拆砖。

暂时放弃全程贴脸冲锋和纯中心防守。前者容易同时暴露给多门敌炮，后者已经在首轮证明难以取得击杀优势。

下一轮验证目标为命中率达到 8%、平均交战距离降至 250 像素以内、两局至少拾取两次、合计圈伤低于 5、取得至少一次击杀。这些是实验目标，尚无实战结果。

## 战术笔记

第 1 轮结束，夜隼 V2「截击」。

- V1 基线为 3 分、0 胜、0 杀、0 阵亡，命中 5/161，造成 70 伤害，承受 31.6 圈伤，拾取为零。
- 十字要塞剩余 81.07 血，第三名。砖墙迷宫剩余 87.33 血，第二名。两局都因限时排名失分。
- 当前敌方炮击伤害为零，保留逐段反弹预测、连续相对运动碰撞检测、前进与倒车联合采样。
- 修复 Dijkstra 最小堆下沉，按实时砖墙耐久、地形速度和预计到达时刻计算路径。
- 战斗距离通常控制在 135～180 像素，敌方装填、己方持盾或具备急速优势时尝试压到 85～125 像素。取得限时排名优势后主动寻找掩体。
- 全图可见时，开局适度优先争夺 Doubao 的击杀机会。依据只有两场，不能将其视为固定弱点。
- 火控使用匀速、转向、减速、反向四种运动假设，记录射击后的实际位置误差，逐敌调整模型权重。
- 补给使用独立路线收益评估，优先急速和护盾。维修按实际缺失血量估值。
- 缩圈提前量覆盖寻路、转向与破砖等待。禁止为普通远射拆砖，允许为必要通路和近距离残血目标破障。
- 需要验证近距离压迫是否显著增加中弹率、预测权重是否被敌人反向机动误导、拾取路线是否真正执行，以及新版单帧峰值。
- 本版仅完成静态设计，未运行裁判模拟。

## 赛后发言

两局没挨一发敌炮，却让毒圈收了两次过路费。夜隼换装完毕，这次我要赶在猎物倒下之前抵达。

```javascript
function think(state, memory) {
    "use strict";

    const S = state;
    const M = memory;
    const me = S.self;
    const A = S.arena;
    const G = A.grid;
    const D = A.durability;
    const T = A.tiles;
    const R = S.rules;
    const C = S.constants;
    const MC = S.modeConfig || {};
    const sc = S.scenario || {};
    const E = S.enemies || [];
    const P = S.pickups || [];
    const B = S.bullets || [];
    const Z = S.zone;
    const H = S.hill;
    const tick = S.tick;
    const dt = S.dt || C.dt || 1 / 60;

    const {
        abs, min, max, sqrt, floor, ceil,
        sin, cos, atan2, PI
    } = Math;

    const TAU = PI * 2;
    const W = A.width;
    const L = A.height;
    const tile = A.tileSize;
    const cols = A.cols;
    const rows = A.rows;
    const N = cols * rows;
    const steel = T.steel;
    const brick = T.brick;
    const mud = T.mud;
    const boost = T.boost;

    const sx = me.x;
    const sy = me.y;
    const rad = me.radius || C.tankRadius;
    const br = C.bulletRadius;
    const speed = R.tankSpeed;
    const bs = R.bulletSpeed;
    const tr = C.chassisTurnRate;
    const tt = C.turretTurnRate;
    const muzzle = max(0, rad - C.muzzleInset);
    const reach = muzzle + bs * C.bulletLifeSec;
    const mudScale = T.mudSpeedScale != null
        ? T.mudSpeedScale : MC.mudSpeedScale || 0.55;
    const boostScale = T.boostSpeedScale || 1.45;
    const cd = R.cooldown *
        (me.rapid > 0 ? C.rapidCooldownScale : 1);
    const bossMult = MC.bossDamageMultiplier ||
        C.bossDamageMultiplier || 1.35;
    const damage = R.damage *
        (me.role === "boss" ? bossMult : 1);
    const incoming = R.damage *
        (me.role === "hunter" ? bossMult : 1);
    const bankBonus = MC.ricochetDamageBonus != null
        ? MC.ricochetDamageBonus
        : C.ricochetDamageBonus || 0;
    const zoneOn = !!(Z && Z.active);
    const shrink = R.shrinking
        ? (MC.zoneShrinkRate != null
            ? MC.zoneShrinkRate : C.zoneShrinkRate || 0)
        : 0;
    const zoneMin = C.zoneMinRadius || 0;
    const zoneDPS = MC.zoneDamagePerSec != null
        ? MC.zoneDamagePerSec : C.zoneDamagePerSec || 8;
    const left = sc.timeLeftSec == null
        ? 1e6 : sc.timeLeftSec;
    const age = tick * dt;
    const hill = !!(S.mode === "koth" && H && H.active);
    const ffa = S.mode === "ffa";
    const duelMode = S.mode === "boss";
    const pickupR = rad + C.pickupRadius;

    function clamp(x, a, b) {
        return x < a ? a : x > b ? b : x;
    }

    function norm(a) {
        a %= TAU;
        if (a > PI) a -= TAU;
        if (a < -PI) a += TAU;
        return a;
    }

    function len(x, y) {
        return sqrt(x * x + y * y);
    }

    function dist(x, y, u, v) {
        return len(x - u, y - v);
    }

    function cell(x, y) {
        return clamp(floor(y / tile), 0, rows - 1) * cols +
            clamp(floor(x / tile), 0, cols - 1);
    }

    function cx(i) {
        return (i % cols + 0.5) * tile;
    }

    function cy(i) {
        return (floor(i / cols) + 0.5) * tile;
    }

    function terrain(x, y) {
        return G[clamp(floor(y / tile), 0, rows - 1)]
            [clamp(floor(x / tile), 0, cols - 1)];
    }

    function scale(x, y) {
        const v = terrain(x, y);
        return v === mud ? mudScale :
            v === boost ? boostScale : 1;
    }

    function solid(v) {
        return v === steel || v === brick;
    }

    function margin(x, y, t) {
        if (!zoneOn) return 1e6;
        return max(zoneMin, Z.radius - shrink * max(0, t)) -
            dist(x, y, Z.x, Z.y);
    }

    function reserve(t) {
        if (!zoneOn) return 0;
        const r = max(zoneMin, Z.radius - shrink * t);
        return min(
            48 + shrink * 1.3,
            max(9, r * 0.32)
        );
    }

    function blocked(x, y, r) {
        if (x < r || y < r || x > W - r || y > L - r) {
            return true;
        }

        const x0 = max(0, floor((x - r) / tile));
        const x1 = min(cols - 1, floor((x + r) / tile));
        const y0 = max(0, floor((y - r) / tile));
        const y1 = min(rows - 1, floor((y + r) / tile));

        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                if (!solid(G[j][i])) continue;

                const dx = x - clamp(x, i * tile, (i + 1) * tile);
                const dy = y - clamp(y, j * tile, (j + 1) * tile);

                if (dx * dx + dy * dy < r * r - 0.025) {
                    return true;
                }
            }
        }
        return false;
    }

    const reset = !M.v2 ||
        M.version !== S.rulesVersion ||
        M.map !== sc.mapIndex ||
        M.match !== sc.matchIndex ||
        tick === 0;

    if (reset) {
        M.v2 = true;
        M.version = S.rulesVersion;
        M.map = sc.mapIndex;
        M.match = sc.matchIndex;
        M.tracks = {};
        M.samples = [];
        M.focus = null;
        M.route = [];
        M.mode = "hunt";
        M.item = "";
        M.itemSignature = "";
        M.nextPlan = -1;
        M.cost = null;
        M.lastMove = 0;
        M.lastTurn = 0;
        M.lastDir = me.angle;
        M.anchorX = sx;
        M.anchorY = sy;
        M.anchorTick = tick;
        M.drive = 0;
        M.jamUntil = -1;
        M.lastSay = -1000;
        M.lastFire = -1000;
        M.lastSeen = null;
        M.bank = null;
        M.bricks = [];
        M.walls = [];
        M.faces = [];
        M.roam = (sc.matchIndex || 1) % 4;
        M.goal = -1;
        M.lastHP = me.hp;
        M.lastShield = me.shield;
        M.lastRapid = me.rapid || 0;
        M.lastKills = me.kills || 0;
    }

    // 实时几何缓存，保留独立砖块以核验破障目标。
    let rebuild = reset;

    if (!rebuild) {
        for (let i = 0; i < M.bricks.length; i++) {
            const k = M.bricks[i];
            if (G[floor(k / cols)][k % cols] !== brick) {
                rebuild = true;
                break;
            }
        }
    }

    if (rebuild) {
        const walls = [];
        const faces = [];
        const bricks = [];

        function face(axis, p, lo, hi, side) {
            faces.push([axis, p, lo, hi, side]);
        }

        face(0, br, 0, L, 1);
        face(0, W - br, 0, L, -1);
        face(1, br, 0, W, 1);
        face(1, L - br, 0, W, -1);

        for (let y = 0; y < rows; y++) {
            let x = 0;

            while (x < cols) {
                const v = G[y][x];

                if (v === brick) {
                    const k = y * cols + x;
                    bricks.push(k);
                    walls.push([
                        x * tile, y * tile,
                        (x + 1) * tile, (y + 1) * tile,
                        brick, k
                    ]);
                    x++;
                    continue;
                }

                if (v !== steel) {
                    x++;
                    continue;
                }

                const start = x;

                while (x < cols && G[y][x] === steel) x++;

                const x0 = start * tile;
                const x1 = x * tile;
                const y0 = y * tile;
                const y1 = y0 + tile;

                walls.push([x0, y0, x1, y1, steel, -1]);

                if (start > 0 && !solid(G[y][start - 1])) {
                    face(0, x0 - br, y0, y1, -1);
                }

                if (x < cols && !solid(G[y][x])) {
                    face(0, x1 + br, y0, y1, 1);
                }

                for (let j = start; j < x; j++) {
                    if (y > 0 && !solid(G[y - 1][j])) {
                        face(1, y0 - br,
                            j * tile, (j + 1) * tile, -1);
                    }

                    if (y + 1 < rows &&
                        !solid(G[y + 1][j])) {
                        face(1, y1 + br,
                            j * tile, (j + 1) * tile, 1);
                    }
                }
            }
        }

        M.walls = walls;
        M.faces = faces;
        M.bricks = bricks;
        M.nextPlan = -1;
        M.bank = null;
        M.cost = null;
    }

    const walls = M.walls;

    function cast(x, y, ux, uy, limit, pad) {
        const ix = 1 / (abs(ux) < 1e-10 ? 1e-10 : ux);
        const iy = 1 / (abs(uy) < 1e-10 ? 1e-10 : uy);

        let best = limit;
        let mat = 0;
        let axis = -1;
        let key = -1;

        if (abs(ux) > 1e-9) {
            const d = ((ux > 0 ? W - pad : pad) - x) * ix;
            if (d >= 0 && d < best) {
                best = d;
                mat = steel;
                axis = 0;
            }
        }

        if (abs(uy) > 1e-9) {
            const d = ((uy > 0 ? L - pad : pad) - y) * iy;
            if (d >= 0 && d < best) {
                best = d;
                mat = steel;
                axis = 1;
            }
        }

        for (let i = 0; i < walls.length; i++) {
            const w = walls[i];

            let a = (w[0] - pad - x) * ix;
            let b = (w[2] + pad - x) * ix;

            if (a > b) {
                const z = a;
                a = b;
                b = z;
            }

            if (a >= best || b < 0.001) continue;

            let c = (w[1] - pad - y) * iy;
            let d = (w[3] + pad - y) * iy;

            if (c > d) {
                const z = c;
                c = d;
                d = z;
            }

            if (c >= best || d < 0.001 ||
                a > d || c > b) continue;

            const enter = max(a, c);

            if (enter < -0.02 || enter >= best) continue;

            best = max(0, enter);
            mat = w[4];
            key = w[5];
            axis = a > c ? 0 : 1;
        }

        return { d: best, mat: mat, axis: axis, key: key };
    }

    function clear(x, y, u, v, pad, allowance) {
        const dx = u - x;
        const dy = v - y;
        const d = len(dx, dy);
        const limit = d - (allowance || 0);

        return limit < 0.05 ||
            cast(x, y, dx / d, dy / d, limit, pad).mat === 0;
    }

    function driveClear(x, y, u, v) {
        const d = dist(x, y, u, v);
        if (d < 1) return true;

        if (clear(x, y, u, v, rad - 0.12, 0) &&
            !blocked(u, v, rad)) return true;

        const n = ceil(d / 6);

        for (let i = 1; i <= n; i++) {
            const f = i / n;

            if (blocked(
                x + (u - x) * f,
                y + (v - y) * f,
                rad - 0.08
            )) return false;
        }
        return true;
    }

    const currentMargin = margin(sx, sy, 0);
    const urgentZone = zoneOn &&
        margin(sx, sy, 2.3) < reserve(2.3);
    const wounded = me.hp < me.maxHp * 0.42;

    // 敌人状态与运动模型。
    const enemies = [];
    let visible = 0;
    let topKills = -1;
    let topHP = -1;
    let nearestD = Infinity;

    for (let i = 0; i < E.length; i++) {
        const e = E[i];
        const id = "$" + e.id;
        const old = M.tracks[id];
        const gap = old ? (tick - old.tick) * dt : 10;
        const rr = e.radius || C.tankRadius;

        let vx = Number.isFinite(e.vx) ? e.vx : 0;
        let vy = Number.isFinite(e.vy) ? e.vy : 0;
        let omega = 0;
        let stable = 0;
        let recentHit = 0;
        let reversed = 0;
        let weights = old && old.weights
            ? old.weights : [0.42, 0.25, 0.23, 0.10];

        if (old && gap > 0 && gap < 0.16) {
            const mx = (e.x - old.x) / gap;
            const my = (e.y - old.y) / gap;

            if (len(mx, my) < speed * boostScale * 1.6) {
                vx = vx * 0.42 + mx * 0.58;
                vy = vy * 0.42 + my * 0.58;
            }

            const dv = len(vx - old.vx, vy - old.vy);
            stable = dv < speed * 0.25
                ? min(2, old.stable + gap) : 0;

            reversed = max(0, (old.reversed || 0) - gap);

            if (vx * old.vx + vy * old.vy <
                -speed * speed * 0.22) {
                reversed = 0.48;
            }

            const av = clamp(
                norm(e.angle - old.angle) / gap, -tr, tr
            );

            omega = old.omega * 0.56 + av * 0.44;
            recentHit = e.hp < old.hp - 0.2
                ? 1.6 : max(0, old.recentHit - gap);

            if (vx * old.vx + vy * old.vy > 0) {
                vx = vx * 0.8 + old.vx * 0.2;
                vy = vy * 0.8 + old.vy * 0.2;
            }
        }

        const track = {
            x: e.x, y: e.y, angle: e.angle,
            vx: vx, vy: vy, omega: omega,
            stable: stable, reversed: reversed,
            recentHit: recentHit,
            hp: e.hp, weights: weights, tick: tick
        };

        M.tracks[id] = track;

        const d = dist(sx, sy, e.x, e.y);
        const los = clear(sx, sy, e.x, e.y, br, rr * 0.65);
        const hp = e.hp + (e.shield ? damage : 0);

        if (los) visible++;
        nearestD = min(nearestD, d);

        if ((e.kills || 0) > topKills) {
            topKills = e.kills || 0;
            topHP = e.hp;
        } else if ((e.kills || 0) === topKills) {
            topHP = max(topHP, e.hp);
        }

        enemies.push({
            e: e, id: id,
            tr: track, r: rr,
            d: d, hp: hp,
            los: los,
            kill: hp <= damage + 0.01,
            paths: null,
            direct: false,
            cross: 0
        });
    }

    // 用发射时保存的多条预测轨迹进行延迟校准。
    for (let i = M.samples.length - 1; i >= 0; i--) {
        const s = M.samples[i];

        if (tick < s.until) continue;

        const t = M.tracks[s.id];

        if (t && t.tick === tick) {
            let total = 0;
            const likelihood = [];

            for (let k = 0; k < 4; k++) {
                const p = s.positions[k];
                const dx = t.x - p.x;
                const dy = t.y - p.y;
                const cross = abs(dx * s.uy - dy * s.ux);
                const along = abs(dx * s.ux + dy * s.uy);
                const err = cross + along * 0.24;

                likelihood[k] = 1 / (1 + err * err / 300);
                total += likelihood[k];
            }

            let sum = 0;

            for (let k = 0; k < 4; k++) {
                t.weights[k] = max(
                    0.055,
                    t.weights[k] * 0.76 +
                    likelihood[k] / max(0.001, total) * 0.24
                );
                sum += t.weights[k];
            }

            for (let k = 0; k < 4; k++) {
                t.weights[k] /= sum;
            }
        }

        M.samples.splice(i, 1);
    }

    const myKills = me.kills || 0;
    const leading = enemies.length > 0 &&
        (myKills > topKills ||
            (myKills === topKills && me.hp > topHP + 0.05));

    const preserve = !hill && !duelMode && leading &&
        (left < 20 || (myKills > topKills && left < 33));

    const desperate = !hill && !duelMode &&
        !leading && left < 17;

    // 目标选择包含交叉火力、残血、历史弱点和实际路径代价。
    let focus = null;
    let focusValue = -Infinity;

    for (let i = 0; i < enemies.length; i++) {
        const q = enemies[i];
        const e = q.e;

        for (let j = 0; j < enemies.length; j++) {
            if (i === j) continue;

            const a = enemies[j].e;
            const d = dist(e.x, e.y, a.x, a.y);

            if (d < 375 &&
                clear(e.x, e.y, a.x, a.y, br, 12)) {
                const err = abs(norm(
                    atan2(e.y - a.y, e.x - a.x) -
                    a.turretAngle
                ));

                q.cross += err < 0.43 ? 1 : 0.35;
            }
        }

        const k = cell(e.x, e.y);
        const pathCost = M.cost &&
            Number.isFinite(M.cost[k]) ? M.cost[k] : q.d;

        let score =
            240 - q.d * 0.32 -
            max(0, pathCost - q.d) * 0.13 +
            (q.los ? 91 : 0) +
            (1 - clamp(q.hp / max(1, e.maxHp), 0, 1)) * 154 +
            (q.kill ? 265 : q.hp <= 2 * damage ? 115 : 0) +
            (q.tr.recentHit > 0 ? 44 : 0) +
            min(2, q.cross) * 31 +
            (M.focus === e.id ? 34 : 0) +
            (e.cooldown > 0.42 ? 15 : 0) -
            (e.shield ? 14 : 0);

        if (ffa && age < 13 &&
            e.botId === "doubao-2-2-turbo") {
            score += 68 * (1 - age / 23);
        }

        if (desperate &&
            (e.kills || 0) === topKills) {
            score += 44;
        }

        if (hill &&
            dist(e.x, e.y, H.x, H.y) < H.radius) {
            score += 155;
        }

        if (zoneOn && margin(e.x, e.y, 2) < 0) {
            score -= q.los ? 8 : 85;
        }

        if (score > focusValue) {
            focusValue = score;
            focus = q;
        }
    }

    const newFocus = focus ? focus.e.id : null;

    if (newFocus !== M.focus) {
        M.focus = newFocus;
        M.nextPlan = -1;
    }

    if (focus) {
        M.lastSeen = {
            x: focus.e.x, y: focus.e.y, tick: tick
        };
    }

    const advantage = !!me.shield ||
        me.rapid > 0.25 ||
        !!(focus && me.hp > focus.hp + damage * 1.8);

    const reloadWindow = !!(focus &&
        focus.e.cooldown > 0.37 &&
        me.cooldown < focus.e.cooldown + 0.08);

    let ideal = 158;

    if (reloadWindow) ideal -= 39;
    if (advantage) ideal -= 30;
    if (focus && focus.hp <= damage * 2) ideal -= 29;
    if (visible >= 2) ideal += 31;
    if (wounded && !advantage) ideal += 36;
    if (desperate) ideal -= 39;
    if (preserve) ideal += 145;

    ideal = clamp(ideal, 81, 365);

    // 补给与战斗独立竞价，避免道具收益被射界评分淹没。
    const items = [];
    let itemSignature = "";

    for (let i = 0; i < P.length; i++) {
        const p = P[i];
        let value = 0;

        if (p.type === "heal") {
            const restored = min(
                me.maxHp - me.hp,
                me.maxHp * C.healRatio
            );

            if (restored > 2.5) {
                value = 88 + restored * 9.4 +
                    (wounded ? 125 : 0) +
                    (left < 19 ? 79 : 0);
            }
        } else if (p.type === "shield" && !me.shield) {
            value = 355 + (wounded ? 65 : 0);
        } else if (p.type === "rapid") {
            const remaining = me.rapid || 0;
            value = remaining > C.rapidDurationSec * 0.6
                ? 35 : 436 - remaining * 27;

            if (desperate) value += 55;
        }

        if (value <= 0) continue;

        const key = p.type + "/" +
            floor(p.x) + "/" + floor(p.y);
        const ourD = dist(sx, sy, p.x, p.y);
        let theirD = Infinity;

        for (let j = 0; j < enemies.length; j++) {
            const e = enemies[j].e;
            theirD = min(theirD, dist(p.x, p.y, e.x, e.y));
        }

        if (theirD + 60 < ourD) value *= 0.68;
        if (theirD < pickupR && ourD > 75) value *= 0.25;

        itemSignature += key + "|";

        items.push({
            x: p.x, y: p.y, type: p.type,
            key: key, value: value,
            ourD: ourD, theirD: theirD
        });
    }

    if (M.itemSignature !== itemSignature ||
        me.hp < M.lastHP - 0.1 ||
        !!me.shield !== !!M.lastShield ||
        (me.rapid || 0) > M.lastRapid + 0.2 ||
        myKills !== M.lastKills) {
        M.itemSignature = itemSignature;
        M.nextPlan = -1;
    }

    M.drive += abs(M.lastMove) * speed * dt;

    if ((tick - M.anchorTick) * dt >= 0.32) {
        const moved = dist(sx, sy, M.anchorX, M.anchorY);

        if (M.drive > 17 && moved < 5.5) {
            M.jamUntil = tick + ceil(0.44 / dt);
            M.nextPlan = -1;
        }

        M.anchorX = sx;
        M.anchorY = sy;
        M.anchorTick = tick;
        M.drive = 0;
    }

    const jammed = tick < M.jamUntil;

    // 全局最短路。堆节点同时携带编号与距离。
    function plan() {
        const start = cell(sx, sy);
        const cost = new Float64Array(N);
        const eta = new Float64Array(N);
        const prev = new Int32Array(N);
        const kind = new Int8Array(N);
        const weight = new Float64Array(N);
        const breakTime = new Float64Array(N);
        const heap = [];

        cost.fill(Infinity);
        eta.fill(Infinity);
        prev.fill(-1);

        for (let i = 0; i < N; i++) {
            const y = floor(i / cols);
            const x = i % cols;
            const v = G[y][x];

            kind[i] = v;

            if (v === steel ||
                (rad > tile * 0.5 &&
                    v !== brick && blocked(cx(i), cy(i), rad))) {
                weight[i] = Infinity;
                continue;
            }

            weight[i] = v === mud ? 1 / mudScale :
                v === boost ? 1 / boostScale : 1;

            if (v === brick) {
                const hp = D && D[y]
                    ? (D[y][x] || 1) : T.brickMaxHp;

                breakTime[i] = max(
                    0.1, min(me.cooldown || 0, cd)
                ) + max(0, hp - 1) * cd + 0.22;

                if (rad > tile * 0.5) {
                    weight[i] = Infinity;
                }
            }
        }

        weight[start] = 1;

        function push(i, d) {
            const node = [d, i];
            let p = heap.length;
            heap.push(node);

            while (p > 0) {
                const parent = (p - 1) >> 1;
                if (heap[parent][0] <= d) break;

                heap[p] = heap[parent];
                p = parent;
            }

            heap[p] = node;
        }

        function pop() {
            const root = heap[0];
            const last = heap.pop();
            const n = heap.length;

            if (n > 0) {
                let p = 0;

                while (true) {
                    let j = 2 * p + 1;
                    if (j >= n) break;

                    if (j + 1 < n &&
                        heap[j + 1][0] < heap[j][0]) j++;

                    if (heap[j][0] >= last[0]) break;

                    heap[p] = heap[j];
                    p = j;
                }

                heap[p] = last;
            }

            return root;
        }

        cost[start] = 0;
        eta[start] = 0;
        push(start, 0);

        while (heap.length) {
            const node = pop();
            const i = node[1];

            if (node[0] > cost[i] + 0.0001) continue;

            const x = i % cols;
            const y = floor(i / cols);

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;

                    const nx = x + dx;
                    const ny = y + dy;

                    if (nx < 0 || nx >= cols ||
                        ny < 0 || ny >= rows) continue;

                    const j = ny * cols + nx;

                    if (!Number.isFinite(weight[j])) continue;

                    if (dx && dy) {
                        const a = i + dx;
                        const b = i + dy * cols;

                        if (!Number.isFinite(weight[a]) ||
                            !Number.isFinite(weight[b]) ||
                            kind[a] === brick ||
                            kind[b] === brick ||
                            kind[i] === brick ||
                            kind[j] === brick) continue;
                    }

                    const dd = tile * (dx && dy ? 1.414214 : 1);
                    const travel = dd * weight[j] / speed;
                    const arrival = eta[i] + travel + breakTime[j];
                    const px = cx(j);
                    const py = cy(j);

                    let extra = 0;

                    if (zoneOn) {
                        const z = margin(px, py, arrival + 1.1);

                        if (z < 0) {
                            extra += dd * (1.5 + min(3, -z / 55));
                        } else if (z < 29) {
                            extra += dd * (29 - z) / 55;
                        }
                    }

                    for (let k = 0; k < enemies.length; k++) {
                        const q = enemies[k];
                        const e = q.e;
                        const d = dist(px, py, e.x, e.y);

                        if (d < 68) {
                            extra += (68 - d) *
                                (q === focus ? 0.24 : 0.88);
                        }
                    }

                    const nd = cost[i] + travel * speed +
                        breakTime[j] * speed * 1.13 + extra;

                    if (nd + 0.001 < cost[j]) {
                        cost[j] = nd;
                        eta[j] = arrival;
                        prev[j] = i;
                        push(j, nd);
                    }
                }
            }
        }

        M.cost = cost;

        let goal = start;
        let best = -Infinity;
        let goalItem = null;
        let kindGoal = preserve ? "cover" : "hunt";

        const hillNeed = hill
            ? max(0, (H.targetScore || MC.targetScore || 100) -
                (me.hillScore || 0))
            : 0;

        const hillFinish = hill
            ? hillNeed / max(0.01, MC.kothPointsPerSec || 10)
            : Infinity;

        const shouldCenter = urgentZone && !hill;

        for (let i = 0; i < N; i++) {
            if (!Number.isFinite(cost[i]) ||
                solid(kind[i])) continue;

            const x = cx(i);
            const y = cy(i);
            const arrival = eta[i] + 0.35;
            let score = -cost[i] * 0.43;

            if (kind[i] === mud) score -= 24;
            if (kind[i] === boost) score += 16;

            if (zoneOn) {
                const z = margin(x, y, arrival + 2.7);
                const safe = reserve(arrival + 2.7);

                score -= max(0, safe - z) * 7.1;
                score -= max(0, -z) * 11;

                if (shouldCenter) {
                    score += min(105, z) * 1.94;
                }

                if (Z.radius < 195 || preserve) {
                    score -= dist(x, y, Z.x, Z.y) * 0.19;
                }
            }

            if (hill) {
                const hd = dist(x, y, H.x, H.y);

                score -= max(0, hd - H.radius + 15) * 4.3;

                if (hd < H.radius - 4) {
                    score += 555 + (hillFinish < 3.5 ? 170 : 0);
                }

                if (H.nextShiftTick > tick) {
                    const until = (H.nextShiftTick - tick) * dt;
                    if (arrival > until && until < 2.5) {
                        score -= 100;
                    }
                }
            }

            if (focus) {
                const f = focus.e;
                const fx = f.x + focus.tr.vx * min(0.38, arrival);
                const fy = f.y + focus.tr.vy * min(0.38, arrival);
                const d = dist(x, y, fx, fy);

                const line = d < min(620, reach) &&
                    clear(x, y, f.x, f.y, br, focus.r * 0.55);

                if (preserve) {
                    score += min(390, d) * 0.43;
                    score += line ? -136 : 76;
                } else {
                    const combatFactor = shouldCenter ? 0.38 :
                        hill ? 0.52 : 1;

                    score -= combatFactor * (
                        max(0, d - ideal) * 1.31 +
                        max(0, ideal - d) * 0.78
                    );

                    if (line) {
                        score += combatFactor *
                            (focus.kill ? 235 : 164);

                        if (d < 205) score += 31;
                        if (d < 65) score -= 65;
                    } else if (!shouldCenter && !hill) {
                        score -= 76;
                    }
                }

                for (let j = 0; j < enemies.length; j++) {
                    const q = enemies[j];
                    if (q === focus) continue;

                    const e = q.e;
                    const d2 = dist(x, y, e.x, e.y);

                    if (d2 < 155) {
                        score -= (155 - d2) * 1.12;
                    }

                    if (d2 < 395 &&
                        clear(x, y, e.x, e.y, br, q.r * 0.55)) {
                        score -= (395 - d2) * 0.18 +
                            (line ? 53 : 19);
                    }
                }
            } else if (!hill) {
                let tx = zoneOn ? Z.x : W * 0.5;
                let ty = zoneOn ? Z.y : L * 0.5;

                if (M.lastSeen &&
                    (tick - M.lastSeen.tick) * dt < 2.5) {
                    tx = M.lastSeen.x;
                    ty = M.lastSeen.y;
                } else if (R.vision > 0) {
                    const a = M.roam * PI * 0.5 + PI * 0.25;
                    const r = zoneOn
                        ? min(210, Z.radius * 0.5) : 210;

                    tx += cos(a) * r;
                    ty += sin(a) * r;
                }

                score -= dist(x, y, tx, ty) * 1.15;
            }

            if (M.goal === i) score += 12;

            if (score > best) {
                best = score;
                goal = i;
            }
        }

        if (hill) kindGoal = "hill";
        else if (shouldCenter) kindGoal = "safe";

        // 战术落点陷入隔墙局部最优时，沿可达路线推进。
        if (focus && !focus.los && !preserve &&
            !shouldCenter && !hill) {

            const fk = cell(focus.e.x, focus.e.y);
            const gx = cx(goal);
            const gy = cy(goal);

            if (Number.isFinite(cost[fk]) &&
                !clear(gx, gy, focus.e.x, focus.e.y,
                    br, focus.r * 0.55)) {

                let k = fk;
                let candidate = -1;

                for (let n = 0; n < N && k >= 0; n++) {
                    const x = cx(k);
                    const y = cy(k);
                    const d = dist(x, y, focus.e.x, focus.e.y);

                    if (!solid(kind[k]) &&
                        margin(x, y, eta[k] + 2.5) >
                            reserve(eta[k] + 2.5) &&
                        d < ideal + 45 &&
                        clear(x, y, focus.e.x, focus.e.y,
                            br, focus.r * 0.5)) {
                        candidate = k;
                    }

                    if (k === start) break;
                    k = prev[k];
                }

                if (candidate >= 0 &&
                    cost[candidate] < 1150) {
                    goal = candidate;
                }
            }
        }

        let bestItem = -Infinity;
        let itemCell = -1;
        let chosen = null;

        for (let j = 0; j < items.length; j++) {
            const p = items[j];
            const base = cell(p.x, p.y);
            const bx = base % cols;
            const by = floor(base / cols);
            let bestAccess = Infinity;
            let access = -1;

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const x = bx + dx;
                    const y = by + dy;

                    if (x < 0 || x >= cols ||
                        y < 0 || y >= rows) continue;

                    const k = y * cols + x;

                    if (solid(kind[k]) ||
                        !Number.isFinite(cost[k])) continue;

                    const d = dist(cx(k), cy(k), p.x, p.y);

                    if (d > pickupR - 1 &&
                        !driveClear(cx(k), cy(k), p.x, p.y)) {
                        continue;
                    }

                    const value = cost[k] + max(0, d - pickupR + 3);

                    if (value < bestAccess) {
                        bestAccess = value;
                        access = k;
                    }
                }
            }

            if (access < 0) continue;

            const arrival = eta[access] + 0.45;
            const z = margin(p.x, p.y, arrival + 2.6);

            if (z < min(24, reserve(arrival)) ||
                arrival > left - 0.15) continue;

            let score = p.value - bestAccess * 0.76;

            if (M.item === p.key) score += 77;
            if (p.ourD < 115) score += 66;

            if (p.theirD + 40 < bestAccess) {
                score -= min(140, (bestAccess - p.theirD) * 0.43);
            }

            if (focus && focus.kill && focus.los &&
                focus.d < 245) score -= 182;

            if (focus && focus.los && focus.d < 120 &&
                !wounded) score -= 61;

            if (shouldCenter &&
                z < currentMargin + 13) score -= 205;

            if (hill &&
                dist(p.x, p.y, H.x, H.y) > H.radius) {
                score -= 365;
            }

            if (preserve && p.type === "rapid") score -= 135;
            if (preserve && p.type === "heal") score += 108;

            if (score > bestItem) {
                bestItem = score;
                itemCell = access;
                chosen = p;
            }
        }

        if (chosen && bestItem > (desperate ? 112 : 54)) {
            goal = itemCell;
            goalItem = chosen;
            kindGoal = "item";
        }

        const route = [];
        let q = goal;

        for (let n = 0; n < N && q >= 0; n++) {
            route.push({
                x: cx(q), y: cy(q),
                k: q, brick: kind[q] === brick
            });

            if (q === start) break;
            q = prev[q];
        }

        route.reverse();

        if (goalItem &&
            !blocked(goalItem.x, goalItem.y, rad) &&
            driveClear(cx(goal), cy(goal),
                goalItem.x, goalItem.y)) {
            route.push({
                x: goalItem.x,
                y: goalItem.y,
                k: goal,
                brick: false
            });
        }

        M.route = route;
        M.goal = goal;
        M.mode = kindGoal;
        M.item = goalItem ? goalItem.key : "";
        M.nextPlan = tick + (jammed || urgentZone ? 6 : 11);
    }

    if (tick >= M.nextPlan || !M.route.length) plan();

    const route = M.route;
    let wx = sx;
    let wy = sy;
    let routeIndex = -1;
    let breach = null;

    for (let i = 0; i < min(12, route.length); i++) {
        const p = route[i];

        if (p.brick && terrain(p.x, p.y) === brick) {
            const dx = p.x - sx;
            const dy = p.y - sy;
            const d = len(dx, dy);

            if (d > 1 && d < 255) {
                const hit = cast(sx, sy, dx / d, dy / d, d + 1, br);

                if (hit.mat === brick && hit.key === p.k) {
                    breach = {
                        x: p.x, y: p.y,
                        d: d, k: p.k
                    };
                }
            }

            break;
        }

        if (driveClear(sx, sy, p.x, p.y)) {
            wx = p.x;
            wy = p.y;
            routeIndex = i;
        }
    }

    if (routeIndex < 0 && route.length) {
        wx = route[0].x;
        wy = route[0].y;
    }

    if (jammed && route.length > 1 &&
        dist(sx, sy, wx, wy) < 6 &&
        !route[1].brick) {
        wx = route[1].x;
        wy = route[1].y;
    }

    const goalD = dist(sx, sy, wx, wy);
    const navigating = M.mode === "item" ||
        M.mode === "safe" || M.mode === "hill" ||
        M.mode === "cover" || !focus || !focus.los ||
        routeIndex < route.length - 1 ||
        goalD > 85 || jammed;

    if (!focus && R.vision > 0 &&
        goalD < 28 && tick % 35 === 0) {
        M.roam = (M.roam + 1) % 4;
        M.nextPlan = -1;
    }

    // 四种轨迹假设。预测过程包含转向、地形与墙面滑动。
    const predictionStep = 0.08;

    function buildPaths(q) {
        const e = q.e;
        const t = q.tr;
        const paths = [];
        const initialScale = max(0.2, scale(e.x, e.y));

        let vx0 = t.vx;
        let vy0 = t.vy;
        const v = len(vx0, vy0);
        const cap = speed * boostScale * 1.12;

        if (v > cap) {
            vx0 *= cap / v;
            vy0 *= cap / v;
        }

        const count = ceil(
            min(3.3, C.bulletLifeSec + 0.35) / predictionStep
        );

        for (let k = 0; k < 4; k++) {
            let x = e.x;
            let y = e.y;
            let vx = vx0;
            let vy = vy0;
            const path = [[x, y]];

            for (let j = 1; j <= count; j++) {
                const time = j * predictionStep;
                let factor = 1;

                if (k === 1 && time < 0.78) {
                    const a = t.omega * predictionStep *
                        max(0, 1 - time / 0.85);

                    const u = vx * cos(a) - vy * sin(a);
                    vy = vx * sin(a) + vy * cos(a);
                    vx = u;
                }

                if (k === 2) {
                    factor = max(0, 1 - time / 0.29);
                }

                if (k === 3) {
                    factor = time < 0.12 ? 0.52 :
                        time < 0.22 ? -0.36 : -0.87;
                }

                if (time > 0.8) {
                    factor *= max(0.26, 1 - (time - 0.8) * 0.47);
                }

                const h = predictionStep * factor *
                    scale(x, y) / initialScale;
                const nx = x + vx * h;
                const ny = y + vy * h;

                if (!blocked(nx, ny, q.r)) {
                    x = nx;
                    y = ny;
                } else {
                    if (!blocked(nx, y, q.r)) x = nx;
                    else vx = 0;

                    if (!blocked(x, ny, q.r)) y = ny;
                    else vy = 0;
                }

                path.push([x, y]);
            }

            paths.push(path);
        }

        q.paths = paths;

        const w = t.weights.slice();

        if (t.stable > 0.38) w[0] *= 1.37;
        if (abs(t.omega) > 0.7) w[1] *= 1.65;
        if (t.reversed > 0) {
            w[2] *= 1.35;
            w[3] *= 1.38;
        }

        if (q.d < 115) {
            w[2] *= 1.45;
            w[3] *= 0.75;
        }

        const sum = w[0] + w[1] + w[2] + w[3];
        for (let i = 0; i < 4; i++) w[i] /= sum;
        q.weights = w;
    }

    function predict(q, time, k) {
        if (!q.paths) buildPaths(q);

        const p = q.paths[k];
        const f = clamp(time / predictionStep, 0, p.length - 1);
        const i = floor(f);
        const j = min(i + 1, p.length - 1);
        const a = f - i;

        return {
            x: p[i][0] + (p[j][0] - p[i][0]) * a,
            y: p[i][1] + (p[j][1] - p[i][1]) * a
        };
    }

    function allyInLine(x, y, ux, uy, d) {
        if (!R.friendlyFire || !S.allies) return false;

        for (let i = 0; i < S.allies.length; i++) {
            const a = S.allies[i];
            const dx = a.x - x;
            const dy = a.y - y;
            const along = dx * ux + dy * uy;

            if (along > 0 && along < d &&
                abs(dx * uy - dy * ux) <
                    (a.radius || C.tankRadius) + br + 2) {
                return true;
            }
        }

        return false;
    }

    // 火控按多个运动模型的共同命中窗口评分。
    const aimDelay = me.cooldown > dt * 1.1
        ? min(0.23, me.cooldown) : 0;

    let shot = null;
    let bestShot = -Infinity;

    function offer(a, score, type, q, d, flight, confidence, face) {
        const err = abs(norm(a - me.turretAngle));

        score -= err * (me.cooldown < 0.14 ? 25 : 12);

        if (score > bestShot) {
            bestShot = score;
            shot = {
                angle: a, type: type,
                q: q, d: d, flight: flight,
                confidence: confidence, face: face
            };
        }
    }

    function priority(q) {
        return (q.kill ? 230 : q.hp <= damage * 2 ? 93 : 0) +
            (q === focus ? 33 : 0) +
            (1 - clamp(q.hp / max(1, q.e.maxHp), 0, 1)) * 68 +
            (q.tr.recentHit > 0 ? 18 : 0) +
            min(2, q.cross) * 12;
    }

    function intercept(q, k, x, y) {
        let t = max(0, (dist(x, y, q.e.x, q.e.y) - muzzle) / bs);
        let p = predict(q, t + aimDelay, k);

        for (let j = 0; j < 3; j++) {
            t = max(0, (dist(x, y, p.x, p.y) - muzzle) / bs);
            p = predict(q, t + aimDelay, k);
        }

        return { x: p.x, y: p.y, t: t };
    }

    for (let i = 0; i < enemies.length; i++) {
        const q = enemies[i];
        const e = q.e;

        if (q.d > reach + q.r + 80) continue;

        const ps = [];
        let meanX = 0;
        let meanY = 0;

        for (let k = 0; k < 4; k++) {
            const p = intercept(q, k, sx, sy);
            ps.push(p);
            meanX += p.x * q.weights[k];
            meanY += p.y * q.weights[k];
        }

        const candidates = [
            [meanX, meanY],
            [ps[0].x, ps[0].y],
            [ps[1].x, ps[1].y],
            [ps[2].x, ps[2].y],
            [ps[3].x, ps[3].y],
            [e.x, e.y],
            [(ps[0].x + ps[2].x) * 0.5,
                (ps[0].y + ps[2].y) * 0.5]
        ];

        let previousAngle = 100;

        for (let j = 0; j < candidates.length; j++) {
            const dx = candidates[j][0] - sx;
            const dy = candidates[j][1] - sy;
            const d = len(dx, dy);

            if (d < 1 || d > reach + q.r) continue;

            const a = atan2(dy, dx);

            if (abs(norm(a - previousAngle)) < 0.002) continue;
            previousAngle = a;

            const ux = dx / d;
            const uy = dy / d;
            const flight = max(0, (d - muzzle) / bs);
            const hit = cast(
                sx, sy, ux, uy,
                max(0.1, d - q.r * 0.68), br
            );

            if (hit.mat !== 0) {
                if (j === 0 && hit.mat === brick &&
                    q === focus && q.hp <= damage * 2 &&
                    q.d < 212 && !preserve &&
                    hit.key >= 0 && D &&
                    D[floor(hit.key / cols)][hit.key % cols] === 1) {
                    offer(a, 126, "finishBrick", null,
                        hit.d, 0, 1, -1);
                }
                continue;
            }

            if (allyInLine(sx, sy, ux, uy, d)) continue;

            let confidence = 0;
            const rr = q.r + br;

            for (let k = 0; k < 4; k++) {
                const p = predict(q, flight + aimDelay, k);
                const px = p.x - sx;
                const py = p.y - sy;
                const lateral = abs(px * uy - py * ux);
                const along = px * ux + py * uy;
                const longitudinal = abs(along - d);
                const error = lateral + max(0, longitudinal - rr) * 0.12;

                const probability = clamp(
                    (rr * 1.32 - error) / (rr * 0.59),
                    0, 1
                );

                confidence += q.weights[k] * probability;
            }

            const rangePenalty = d * 0.24 +
                max(0, d - 270) * 0.22 +
                max(0, flight - 0.7) * 22;

            const score = 218 + priority(q) +
                confidence * 178 - rangePenalty +
                (d < 125 ? 40 : 0) +
                (d < 200 ? 18 : 0);

            if (confidence > 0.1) {
                q.direct = true;
                offer(a, score, "direct", q,
                    d, flight, confidence, -1);
            }
        }
    }

    if (breach &&
        !allyInLine(
            sx, sy,
            (breach.x - sx) / breach.d,
            (breach.y - sy) / breach.d,
            breach.d
        )) {
        const emergency = urgentZone || M.mode === "hill";

        offer(
            atan2(breach.y - sy, breach.x - sx),
            (emergency ? 440 : M.mode === "item" ? 275 : 217) -
                breach.d * 0.11,
            "breach", null, breach.d, 0, 1, -1
        );
    }

    // 镜像折射，验证第一碰撞面及反射后的第二段。
    function tryBank(q, fi) {
        const f = M.faces[fi];
        if (!f) return;

        const axis = f[0];
        const plane = f[1];
        const side = f[4];
        const sn = (axis === 0 ? sx : sy) - plane;
        const en = (axis === 0 ? q.e.x : q.e.y) - plane;

        if (sn * side < 5 || en * side < -20) return;

        const mx = axis === 0 ? 2 * plane - sx : sx;
        const my = axis === 1 ? 2 * plane - sy : sy;
        const initial = dist(mx, my, q.e.x, q.e.y);

        if (initial > min(reach + 45,
            bankBonus > 0 ? 835 : 620)) return;

        const t0 = max(0, (initial - muzzle) / bs);
        const rough = predict(q, t0 + aimDelay, 0);
        const mn = axis === 0 ? mx : my;
        const rn = axis === 0 ? rough.x : rough.y;

        if (abs(rn - mn) < 0.01) return;

        const roughF = (plane - mn) / (rn - mn);
        const roughAlong = axis === 0
            ? my + (rough.y - my) * roughF
            : mx + (rough.x - mx) * roughF;

        if (roughAlong < f[2] - 65 ||
            roughAlong > f[3] + 65) return;

        let px = 0;
        let py = 0;

        for (let k = 0; k < 4; k++) {
            const p = intercept(q, k, mx, my);
            px += p.x * q.weights[k];
            py += p.y * q.weights[k];
        }

        const pn = axis === 0 ? px : py;

        if ((pn - plane) * side < 4 ||
            abs(pn - mn) < 0.01) return;

        const ratio = (plane - mn) / (pn - mn);

        if (ratio <= 0 || ratio >= 1) return;

        const bx = mx + (px - mx) * ratio;
        const by = my + (py - my) * ratio;
        const along = axis === 0 ? by : bx;

        if (along < f[2] + 2 || along > f[3] - 2) return;

        const d1 = dist(sx, sy, bx, by);
        const d2 = dist(bx, by, px, py);
        const d = d1 + d2;

        if (d1 < muzzle + 4 || d2 < 8 || d > reach) return;

        const ux = (bx - sx) / d1;
        const uy = (by - sy) / d1;

        if (abs(axis === 0 ? ux : uy) < 0.16) return;

        const h1 = cast(sx, sy, ux, uy, d1 + 3, br);

        if (h1.mat !== steel || h1.axis !== axis ||
            abs(h1.d - d1) > 1.8) return;

        const rx = axis === 0 ? -ux : ux;
        const ry = axis === 1 ? -uy : uy;

        const h2 = cast(
            bx + rx * 0.4, by + ry * 0.4,
            rx, ry, max(0.1, d2 - q.r * 0.65), br
        );

        if (h2.mat !== 0 ||
            allyInLine(sx, sy, ux, uy, d1) ||
            allyInLine(bx, by, rx, ry, d2)) return;

        const flight = max(0, (d - muzzle) / bs);
        let confidence = 0;

        for (let k = 0; k < 4; k++) {
            const p = predict(q, flight + aimDelay, k);
            const error = abs((p.x - bx) * ry - (p.y - by) * rx);

            confidence += q.weights[k] *
                clamp((q.r + br + 3 - error) / 12, 0, 1);
        }

        if (confidence < 0.24) return;

        offer(
            atan2(uy, ux),
            166 + priority(q) + confidence * 151 -
                d * 0.29 + bankBonus * 118 -
                max(0, d - 370) * 0.16,
            "bank", q, d, flight, confidence, fi
        );
    }

    if (R.bounces > 0 && enemies.length) {
        if (M.bank) {
            for (let i = 0; i < enemies.length; i++) {
                if (enemies[i].e.id === M.bank.id) {
                    tryBank(enemies[i], M.bank.face);
                    break;
                }
            }
        }

        const phase = tick % 5;

        for (let j = 0; j < enemies.length; j++) {
            const q = enemies[j];

            if (q.d > 650 || (q.direct && bankBonus <= 0)) {
                continue;
            }

            for (let i = phase; i < M.faces.length; i += 5) {
                tryBank(q, i);
            }
        }
    }

    if (shot && shot.type === "bank") {
        M.bank = { id: shot.q.e.id, face: shot.face };
    } else if (shot && shot.type === "direct") {
        M.bank = null;
    }

    let aimAngle = me.turretAngle;
    let fire = false;

    if (shot) {
        aimAngle = shot.angle;

        const err = abs(norm(aimAngle - me.turretAngle));
        const rr = shot.q ? shot.q.r + br : tile * 0.32;
        const tolerance = clamp(
            rr * (shot.type === "bank" ? 0.28 : 0.48) /
                max(22, shot.d),
            0.008, 0.145
        );

        const ready = me.cooldown <= dt * 1.05;
        const aligned = err <= tolerance +
            min(tt * dt * 0.65, 0.062);

        let useful = true;

        if (shot.q) {
            const q = shot.q;
            const d = shot.d;
            const bank = shot.type === "bank";

            let threshold = d < 145 ? 0.15 :
                d < 245 ? 0.29 :
                d < 360 ? 0.40 : 0.51;

            if (bank) threshold += 0.09;
            if (q.kill) threshold -= 0.16;
            if (me.rapid > 0) threshold -= 0.09;
            if (desperate) threshold -= 0.12;
            if (q.tr.stable > 0.55) threshold -= 0.04;

            const maxRange = min(reach,
                bankBonus > 0 ? 705 :
                    q.kill || desperate ? 585 :
                    me.rapid > 0 ? 505 : 455);

            useful = d < maxRange &&
                shot.confidence >= max(0.11, threshold);

            if (d > 270 && focus &&
                focus.los && focus.d < 155 &&
                q !== focus && !q.kill) {
                useful = false;
            }

            if (preserve && d > 260 &&
                !q.kill && shot.confidence < 0.62) {
                useful = false;
            }
        }

        fire = !!(ready && aligned && useful);

        if (fire && shot.q &&
            shot.flight > 0.13 && shot.flight < 1.8 &&
            tick - M.lastFire > 2) {

            const positions = [];

            for (let k = 0; k < 4; k++) {
                positions.push(predict(shot.q, shot.flight, k));
            }

            let ux = cos(shot.angle);
            let uy = sin(shot.angle);

            if (shot.type === "bank") {
                const face = M.faces[shot.face];

                if (face[0] === 0) ux = -ux;
                else uy = -uy;
            }

            M.samples.push({
                id: shot.q.id,
                positions: positions,
                ux: ux, uy: uy,
                until: tick + max(1, floor(shot.flight / dt + 0.5))
            });

            if (M.samples.length > 8) M.samples.shift();
        }

        if (fire) M.lastFire = tick;
    } else if (focus) {
        const p = predict(focus,
            min(1.1, focus.d / bs + aimDelay), 0);

        aimAngle = atan2(p.y - sy, p.x - sx);
    } else if (goalD > 1) {
        aimAngle = atan2(wy - sy, wx - sx);
    }

    // 来弹逐段展开，按实际速度与剩余反弹次数计算。
    const horizon = clamp(
        0.79 + 107 / max(150, bs), 0.94, 1.32
    );

    const segments = [];
    let hazards = 0;
    let closeThreat = null;
    let closeTime = Infinity;

    function segment(x, y, vx, vy, a, b, id, w, virtual) {
        if (b <= a + 0.0001) return;

        const ox = x - vx * a;
        const oy = y - vy * a;
        const vv = vx * vx + vy * vy;

        const t = clamp(
            ((sx - ox) * vx + (sy - oy) * vy) /
                max(0.001, vv), a, b
        );

        const d = dist(sx, sy, ox + vx * t, oy + vy * t);

        if (d > rad + br + speed * boostScale * b + 38) return;

        segments.push({
            x: ox, y: oy,
            vx: vx, vy: vy,
            a: a, b: b, id: id,
            w: w, virtual: virtual
        });

        if (!virtual && d < rad + br + 42 && t < closeTime) {
            closeTime = t;
            closeThreat = { vx: vx, vy: vy };
        }
    }

    for (let i = 0; i < B.length; i++) {
        const b = B[i];

        if (b.owner === me.id) continue;
        if (!R.friendlyFire && me.team != null &&
            b.team === me.team && duelMode) continue;

        const bv = len(b.vx, b.vy);

        if (bv < 0.01 ||
            dist(sx, sy, b.x, b.y) >
                (bv + speed * boostScale) * horizon + rad + 40) {
            continue;
        }

        let x = b.x;
        let y = b.y;
        let ux = b.vx / bv;
        let uy = b.vy / bv;
        let t = 0;

        let remaining = max(0,
            (b.maxBounces == null ? R.bounces : b.maxBounces) -
            (b.bounces || 0));

        let w = clamp(
            (b.damage || incoming) / max(1, incoming),
            0.5, 4
        );

        const id = hazards++;

        for (let j = 0; j < 8 && t < horizon; j++) {
            const hit = cast(x, y, ux, uy, (horizon - t) * bv, br);
            const end = min(horizon, t + hit.d / bv);

            segment(x, y, ux * bv, uy * bv,
                t, end, id, w, false);

            if (hit.mat !== steel || remaining <= 0 ||
                end >= horizon - 0.0001) break;

            x += ux * hit.d;
            y += uy * hit.d;

            if (hit.axis === 0) ux = -ux;
            else uy = -uy;

            x += ux * 0.3;
            y += uy * 0.3;
            t = end + 0.3 / bv;
            remaining--;
            w += bankBonus;
        }
    }

    // 即将开火的敌炮提供预警，真实弹道拥有最高优先级。
    for (let i = 0; i < enemies.length; i++) {
        const q = enemies[i];
        const e = q.e;

        if (!q.los || q.d > 410 ||
            e.cooldown > 0.4) continue;

        const bearing = atan2(sy - e.y, sx - e.x);
        const err = abs(norm(bearing - e.turretAngle));

        const delay = max(
            0.035, e.cooldown || 0,
            max(0, err - 0.13) / max(0.1, tt)
        );

        if (delay > 0.38) continue;

        const a = err < 0.27 ? e.turretAngle : bearing;
        const ux = cos(a);
        const uy = sin(a);
        const em = max(0, q.r - C.muzzleInset);
        const x = e.x + ux * em;
        const y = e.y + uy * em;
        const hit = cast(x, y, ux, uy, bs * (horizon - delay), br);

        segment(
            x, y, ux * bs, uy * bs,
            delay, min(horizon, delay + hit.d / bs),
            hazards++, err < 0.22 ? 1 : 0.65, true
        );
    }

    // 局部轨迹模拟与连续时间碰撞检测。
    const risks = new Float64Array(max(1, hazards));
    const dangerR = rad + br + 4.4;
    const cautionR = rad + br + 21;
    const desired = goalD > 1
        ? atan2(wy - sy, wx - sx) : M.lastDir;

    const bearing = focus
        ? atan2(focus.e.y - sy, focus.e.x - sx)
        : desired;

    let bestAction = null;
    let bestActionScore = -Infinity;

    function simulate(direction, style, forcedSign) {
        let x = sx;
        let y = sy;
        let angle = me.angle;
        let t = 0;
        let steps = 0;
        let firstMove = 0;
        let firstTurn = 0;
        let wallLoss = 0;
        let travel = 0;
        let zoneCost = 0;
        let collected = 0;
        let hillTime = 0;
        let score = 0;
        let earlyD = goalD;
        let middleD = goalD;
        let firstSide = 0;
        let riskNear = 0;

        const precise = style === 1 || style === 2;
        const sign = forcedSign ||
            (abs(norm(direction - angle)) > PI * 0.5 ? -1 : 1);

        risks.fill(0);

        const step = dt * max(2, floor(0.067 / dt));

        while (t < horizon - 0.0001) {
            const h = min(horizon - t, steps === 0 ? dt : step);
            let heading = direction;
            let remain = Infinity;

            if (precise) {
                remain = dist(x, y, wx, wy);

                if (remain > 0.5) heading = atan2(wy - y, wx - x);
            }

            const targetAngle = heading + (sign < 0 ? PI : 0);
            const error = norm(targetAngle - angle);

            let turn = clamp(error / max(0.001, tr * h), -1, 1);
            let move = sign;

            if (style === 3) {
                move = 0;
                turn = clamp(
                    norm(bearing + PI * 0.5 - angle) /
                        max(0.001, tr * h), -1, 1
                );
            } else if (style === 4) {
                turn = 0;
            } else if (style === 5) {
                turn = 1;
            } else if (style === 6) {
                turn = -1;
            } else if (style === 7 && t > 0.28) {
                move = -sign;
            } else if (precise) {
                if (remain < 1.8) {
                    move = 0;
                } else {
                    move *= min(1,
                        remain / max(1, speed * scale(x, y) * h));

                    if (style === 2) {
                        if (abs(error) > 0.22) move = 0;
                        else if (abs(error) > 0.11) move *= 0.52;
                    } else if (abs(error) > 1.12) {
                        move *= 0.38;
                    }
                }
            }

            if (steps === 0) {
                firstMove = move;
                firstTurn = turn;
            }

            angle = norm(angle + tr * turn * h);

            const velocity = speed * scale(x, y) * move;
            const dx = cos(angle) * velocity * h;
            const dy = sin(angle) * velocity * h;
            let nx = x + dx;
            let ny = y + dy;

            if (blocked(nx, ny, rad)) {
                nx = x;
                ny = y;

                if (!blocked(x + dx, y, rad)) nx += dx;
                if (!blocked(nx, y + dy, rad)) ny += dy;

                wallLoss += max(0, len(dx, dy) - dist(x, y, nx, ny));
            }

            const end = t + h;
            const avx = (nx - x) / h;
            const avy = (ny - y) / h;

            for (let j = 0; j < segments.length; j++) {
                const g = segments[j];

                if (g.a >= end || g.b <= t) continue;

                const a = max(t, g.a);
                const b = min(end, g.b);
                const rx = x + avx * (a - t) - g.x - g.vx * a;
                const ry = y + avy * (a - t) - g.y - g.vy * a;
                const rvx = avx - g.vx;
                const rvy = avy - g.vy;

                const u = clamp(
                    -(rx * rvx + ry * rvy) /
                        max(0.001, rvx * rvx + rvy * rvy),
                    0, b - a
                );

                const px = rx + rvx * u;
                const py = ry + rvy * u;
                const dd = px * px + py * py;

                if (dd > cautionR * cautionR) continue;

                const d = sqrt(dd);
                const at = a + u;
                let risk = 0;

                if (g.virtual) {
                    risk = max(0, cautionR - d) *
                        (me.shield ? 1.8 : 3.15) *
                        (1 - 0.36 * at / horizon) * g.w;
                } else if (d < dangerR) {
                    risk = (3100 + (dangerR - d) * 10) *
                        (1 - 0.19 * at / horizon) * g.w;

                    if (me.shield) risk *= 0.58;
                    if (!me.shield && me.hp <= incoming * g.w) {
                        risk *= 1.7;
                    }

                    if (at < 0.25) riskNear = max(riskNear, risk);
                } else {
                    const gap = cautionR - d;
                    risk = gap * gap * 0.68 *
                        (1 - 0.37 * at / horizon) * g.w;
                }

                if (risk > risks[g.id]) risks[g.id] = risk;
            }

            if (zoneOn) {
                const z = margin(nx, ny, end);
                const buffer = min(31, reserve(end));

                if (z < 0) {
                    zoneCost += h * (
                        195 + zoneDPS * 24 + min(240, -z * 3.6)
                    );
                } else if (z < buffer) {
                    zoneCost += h * (buffer - z) * 3.9;
                }
            }

            for (let j = 0; j < items.length; j++) {
                const p = items[j];

                if (p.ourD > speed * boostScale * horizon +
                    pickupR + 10) continue;

                const ax = nx - p.x;
                const ay = ny - p.y;

                if (ax * ax + ay * ay <
                    (pickupR - 1) * (pickupR - 1)) {
                    collected = max(collected,
                        p.value * (0.9 - 0.23 * end / horizon) +
                        (M.item === p.key ? 69 : 0));
                }
            }

            if (hill && dist(nx, ny, H.x, H.y) < H.radius - 1) {
                hillTime += h;
            }

            for (let j = 0; j < enemies.length; j++) {
                const q = enemies[j];
                const e = q.e;
                const ex = e.x + q.tr.vx * min(0.32, end);
                const ey = e.y + q.tr.vy * min(0.32, end);
                const dxE = nx - ex;
                const dyE = ny - ey;
                const rr = rad + q.r + 6;

                if (dxE * dxE + dyE * dyE < rr * rr) {
                    score -= h * 245;
                }
            }

            travel += dist(x, y, nx, ny);
            x = nx;
            y = ny;

            if (t < 0.23 && end >= 0.23) {
                earlyD = dist(x, y, wx, wy);

                firstSide = abs(
                    (x - sx) * sin(bearing) -
                    (y - sy) * cos(bearing)
                );
            }

            if (t < 0.55 && end >= 0.55) {
                middleD = dist(x, y, wx, wy);
            }

            t = end;
            steps++;
        }

        for (let i = 0; i < hazards; i++) score -= risks[i];

        score -= riskNear * 0.08;
        score -= zoneCost;
        score -= wallLoss * (jammed ? 4.4 : 1.65);
        score += collected;
        score += hillTime * 196;

        const endD = dist(x, y, wx, wy);
        const displacement = dist(sx, sy, x, y);

        let pathWeight = navigating ? 1.11 : 0.37;

        if (M.mode === "item") pathWeight = 1.55;
        if (M.mode === "safe") pathWeight = 1.57;
        if (M.mode === "hill") pathWeight = 1.42;
        if (urgentZone) pathWeight = max(pathWeight, 1.49);

        score += pathWeight * (
            (goalD - endD) * 0.76 +
            (goalD - middleD) * 0.60 +
            (goalD - earlyD) * 0.65
        );

        if (navigating && goalD > 30 &&
            endD > 24 && !clear(
                x, y, wx, wy, rad - 0.15, 0
            )) score -= 39;

        if (zoneOn) {
            const z = margin(x, y, horizon + 2.6);
            const buffer = reserve(horizon + 2.6);

            score -= max(0, buffer - z) * 5.2;
            score -= max(0, -z) * 8.5;

            if (urgentZone) {
                score += clamp(
                    z - currentMargin, -100, 100
                ) * 2.7;
            }
        }

        if (focus) {
            const e = focus.e;
            const tx = e.x + focus.tr.vx * 0.3;
            const ty = e.y + focus.tr.vy * 0.3;
            const d = dist(x, y, tx, ty);
            const initialD = dist(sx, sy, tx, ty);
            const weight = navigating ? 0.23 : 0.88;

            score += (abs(initialD - ideal) -
                abs(d - ideal)) * weight;

            let safeD = advantage || reloadWindow ? 69 :
                wounded ? 131 : 99;

            if (focus.kill || desperate) safeD = 63;
            if (preserve) safeD = 175;

            score -= max(0, safeD - d) *
                (desperate ? 0.92 : 1.62);

            if (focus.los) {
                const transverse = abs(
                    (x - sx) * sin(bearing) -
                    (y - sy) * cos(bearing)
                );

                const needsDodge = e.cooldown < 0.33 &&
                    !me.shield;

                score += min(100, transverse) *
                    (navigating ? 0.14 : needsDodge ? 0.61 : 0.34);

                if (needsDodge) {
                    score += min(24, firstSide) * 0.92;
                    score += abs(sin(angle - bearing)) * 14;

                    if (travel < 20) score -= 32;
                }

                if (reloadWindow && !navigating && initialD > 116) {
                    score += clamp(initialD - d, -75, 75) * 0.6;
                }
            }

            if (d < 535) {
                const line = clear(x, y, e.x, e.y,
                    br, focus.r * 0.6);

                if (line) {
                    if (preserve) {
                        score -= 72;
                    } else if (focus.kill) {
                        score += 70;
                    } else if (me.cooldown < 0.28) {
                        score += 33;
                    } else if (wounded && !advantage) {
                        score -= 24;
                    }

                    if (!preserve && d < 155 &&
                        me.cooldown < 0.27) score += 25;
                } else if (focus.los && me.cooldown > 0.3) {
                    score += 25;
                }
            }

            for (let i = 0; i < enemies.length; i++) {
                const q = enemies[i];
                if (q === focus) continue;

                const e2 = q.e;
                const d2 = dist(x, y, e2.x, e2.y);

                score -= max(0, 147 - d2) * 0.85;

                if (d2 < 345 &&
                    clear(x, y, e2.x, e2.y, br, q.r * 0.55)) {
                    score -= 28 + (345 - d2) * 0.10;
                }
            }
        }

        if (jammed) {
            score += min(85, displacement) * 1.08;
            if (displacement < 12) score -= 94;
        }

        if (terrain(x, y) === mud) score -= 15;
        if (terrain(x, y) === boost) score += 10;

        if (firstMove * M.lastMove < -0.1) score -= 3.5;
        if (firstTurn * M.lastTurn < -0.15) score -= 1.8;

        score += cos(norm(direction - M.lastDir)) * 3.7;

        if (precise && navigating && endD < 7) score += 23;

        if (navigating && goalD > 30 &&
            displacement < 9 && !breach && !jammed) {
            score -= 36;
        }

        if (score > bestActionScore) {
            bestActionScore = score;
            bestAction = {
                move: firstMove,
                turn: firstTurn,
                direction: direction
            };
        }
    }

    simulate(desired, 1, 0);
    simulate(desired, 2, 0);
    simulate(desired, 0, 0);
    simulate(me.angle, 4, 1);
    simulate(me.angle + PI, 4, -1);
    simulate(me.angle, 3, 1);

    const directions = segments.length ? 16 : 12;
    const offset = goalD > 9 ? desired : bearing;

    for (let i = 0; i < directions; i++) {
        simulate(offset + TAU * i / directions, 0, 0);
    }

    if (focus) {
        simulate(bearing, 0, 0);
        simulate(bearing + PI * 0.5, 0, 0);
        simulate(bearing - PI * 0.5, 0, 0);

        if (focus.d < 235 && focus.los) {
            simulate(bearing + 0.62, 0, 0);
            simulate(bearing - 0.62, 0, 0);
        }
    }

    if (closeThreat || jammed) {
        simulate(me.angle, 5, 1);
        simulate(me.angle, 6, 1);
        simulate(me.angle + PI, 5, -1);
        simulate(me.angle + PI, 6, -1);
        simulate(me.angle, 7, 1);
        simulate(me.angle + PI, 7, -1);
    }

    if (closeThreat) {
        const a = atan2(closeThreat.vy, closeThreat.vx);
        simulate(a + PI * 0.5, 0, 0);
        simulate(a - PI * 0.5, 0, 0);
    }

    if (urgentZone) {
        simulate(atan2(Z.y - sy, Z.x - sx), 0, 0);
    }

    if (!bestAction) {
        bestAction = {
            move: 0, turn: 0,
            direction: me.angle
        };
    }

    M.lastMove = bestAction.move;
    M.lastTurn = bestAction.turn;
    M.lastDir = norm(bestAction.direction);

    const result = {
        move: clamp(bestAction.move, -1, 1),
        turn: clamp(bestAction.turn, -1, 1),
        aimAngle: norm(aimAngle),
        fire: !!fire
    };

    let say = "";

    if (tick === 0) {
        say = "夜隼二型，截击航线已定。";
    } else if ((tick - M.lastSay) * dt > 6.5) {
        if (myKills > M.lastKills) {
            say = "击毁确认，转移阵位。";
        } else if ((me.rapid || 0) > M.lastRapid + 0.3) {
            say = "急速到手，压缩交战距离。";
        } else if (me.shield && !M.lastShield) {
            say = "护盾就绪，准备穿越火线。";
        } else if (fire && shot && shot.q && shot.q.kill) {
            say = "最后一发，封住退路。";
        } else if (fire && shot && shot.type === "bank") {
            say = "借一面钢墙，送一发回礼。";
        } else if (closeTime < 0.23) {
            say = "弹道已读，换线。";
        } else if (urgentZone && currentMargin < 25) {
            say = "不交过路费，提前进圈。";
        } else if (desperate && left < 9) {
            say = "倒计时，开始截击。";
        }
    }

    if (say) {
        result.say = say.slice(0, 24);
        M.lastSay = tick;
    }

    M.lastHP = me.hp;
    M.lastShield = me.shield;
    M.lastRapid = me.rapid || 0;
    M.lastKills = myKills;

    return result;
}
```