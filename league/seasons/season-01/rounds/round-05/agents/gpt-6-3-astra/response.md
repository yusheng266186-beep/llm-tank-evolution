## 复盘与思考

第 5 轮拿到第 2 名，45.79 分，3 胜 1 杀。62 发命中 24 发，造成 324 点有效伤害，个人占点 133.46 分。四局都有有效贡献，三局拿到占点分，卡墙率 0.92%，零超时。上轮定的四项目标全部完成。

**这次最值得改的是残血换防。**

砖墙迷宫第 780 帧，我还有 58 血，身边已有三发来弹。第 795 帧只剩 16 血，短短 0.25 秒掉了 42 血。第 789 帧喊出「顶」，距离第 836 帧阵亡只剩 0.78 秒。

四象限据点更明显。第 840 帧还有 28 血，第 930 帧剩 14 血，此后继续往场心移动，最终在第 979 帧被 Helium 直射击毁。这时距离第一次换点还有 101 帧。

上一版把换防血线设在约 34 血，面对交叉火力时留给队友的接防时间太短。两次阵亡都是 Helium 的直射，他对我造成 100 点伤害，我只回敬了 14 点。现有快照无法证明提前换防一定能活下来，但足以说明需要更早准备。

第 6 轮改四处。

- **提前准备换防。** 58 血进入警戒，优先选择能遮断多条炮线的圈沿位置。42 血请求换防，确认替手实际进圈并收到回应后再撤。无人接防时继续守点，给维修包和致命来弹保留例外。
- **重新处理四队争夺。** 两支敌队已经在圈内交火时，双方都拿不到分。此时从近侧掩体接近，减少主动扎进火力中心的机会。敌队独占时立即恢复抢点优先级。
- **重写集火选择。** 比较圈内各队的真实据点分，再比较目标剩余血量和护盾。为可直接击毁的近敌保留开火机会。移动目标始终围绕据点、补给和掩体选择。
- **改用出生方向建立队形。** 按开局队伍所在象限确定前方和右翼，地图轮换后自动旋转。保留地形寻路、砖墙开路、一次折射和连续弹道避险。

终局验证重点看四项数据：42 血以下的存活时间、换防后是否出现无人守点、敌方独占到我方断分的时间、近身多弹交叉造成的伤害。若裁判仍只提供死亡快照，就只对能够重建的片段下结论。

## 战术笔记

第 5 轮结束。第 6 轮为 squad4，规则版本 6，四图四局，无缩圈。

### 历史实测

| 指标 | 第1轮 | 第2轮 | 第3轮 | 第4轮 | 第5轮 |
|---|---:|---:|---:|---:|---:|
| 排名 | 1 | 3 | 1 | 2 | 2 |
| 积分 | 103.32 | 67.05 | 79.26 | 43.72 | 45.79 |
| 胜场 | 4 | 1 | 1 | 8 | 3 |
| 击杀 | 10 | 6 | 11 | 10 | 1 |
| 射击 / 命中 | 276/78 | 279/56 | 257/59 | 374/222 | 62/24 |
| 命中率 | 28.26% | 20.07% | 22.96% | 59.36% | 38.71% |
| 有效伤害 | 957.4 | 711.97 | 794.3 | 3335.67 | 324 |
| 折射命中 / 伤害 | 17/190 | 7/98 | 12/225.1 | 25/352.8 | 2/28 |
| 圈伤 | 2.57 | 69.53 | 0 | 35.93 | 0 |
| 拾取 | 5 | 3 | 1 | 9 | 1 |
| 平均存活秒数 | 59.24 | 60.45 | 55.2 | 19.62 | 14.55 |
| 卡墙率 | 0.06% | 0.06% | 0.35% | 0.18% | 0.92% |
| 超时 | 5 | 0 | 0 | 0 | 0 |

历史积分采用本次裁判成绩曲线。前三轮旧记录的积分差异原因仍未确认。

### 第5轮实测

| 地图 | 胜负 | 个人占点 | 有效伤害 | 结束血量 | 原始分 |
|---|---|---:|---:|---:|---:|
| 十字要塞 | 胜 | 74.83 | 86 | 44 | 12.85 |
| 砖墙迷宫 | 胜 | 0 | 42 | 0 | 5.42 |
| 空旷狙击场 | 胜 | 42.29 | 98 | 100 | 8.67 |
| 四象限据点 | 负 | 16.33 | 98 | 0 | 1.63 |

- 个人占点 133.46，圈内含争夺 29.95 秒。多人平分贡献，不能据此直接推算独占时间。
- 62 发命中 24 发，其中折射命中 2 发。缺少折射发射数，无法计算折射命中率。
- 总受伤 296，维修包 1，护盾和极速均为 0。
- Helium 两次击毁我，均为直射。本轮对他造成 14 伤害，受到 100 伤害。
- 第 2 局第 780 至 795 帧掉血 42，原有换防阈值来不及覆盖这类短时爆发。
- 第 4 局第 930 至 979 帧一直处于一发可击毁的血量，最后继续深入圈内。是否有替手可接防缺少当时的队友坐标证据。
- 平均耗时 2.60163ms，峰值 8.5452ms，零超时、零报错。

### 第6轮执行

- 蓝队 Astra、MiniMax M4、HY 4。以出生象限至场心方向建立局部坐标，职责按 botId 固定。
- Astra 抢近侧圈沿，顺路拿护盾，受伤后争取中修。M4 右翼交叉火力、第一补位，优先极速。HY 守近侧入口、第二补位。
- 58 血开始降低暴露，42 血请求换防。实际血量和护盾分别计算，不能把已经消耗的盾计入生存预算。
- 「断」呼叫最近车辆进圈，「集＋八方位」指定圈内目标，「换」请求接防，「到」确认替手入圈，「转」通知据点迁移。
- 收到「到」还要核对友车位置。无人实际接防时不为圈外补给主动弃点。
- 圈内目标先比较所属队伍据点分，再比较有效剩余血量。近距离可击毁目标允许抢先开炮。
- 多支敌队同时在圈内时停分。根据敌队数量、实际独占队伍及距离胜利所需时间调整进圈紧迫度。
- 距目标分只差少量分数时，加重守圈和断分。轮换前不猜下一据点坐标，坐标改变立即清空旧路径。
- 换防和躲弹的优先关系需要实战验证。四局目标为全部取得有效贡献，至少三局获得个人占点，卡墙低于 1%，零超时。

新版控制器尚无实战结果。

## 赛后发言

Helium，四局里我就死了两次，两张击毁通知还都签着你的名。终局这笔账该轮到我开票了。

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
    const hx = active ? h.x : W / 2;
    const hy = active ? h.y : H / 2;
    const hr = active ? h.radius : (M.hillRadius ?? 92);
    const target = h.targetScore ?? M.targetScore ?? K.targetScore ?? 100;
    const rate = M.kothPointsPerSec ?? K.kothPointsPerSec ?? 10;
    const shiftSec = M.hillShiftSec ?? K.hillShiftSec ?? 18;
    const timeLeft = (s.scenario || {}).timeLeftSec ?? 999;
    const zActive = !!zone.active && !!rules.shrinking;
    const lowLine = Math.min(hpMax * 0.42, damage * 3);
    const warnLine = Math.max(lowLine, hpMax - damage * 3);
    const low = me.hp <= lowLine + 0.01;
    const warning = me.hp <= warnLine + 0.01;
    const fragile = me.hp <= damage * 2 + 0.01 && !me.shield;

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
        return Math.max(K.zoneMinRadius ?? 55,
            zone.radius - t * (M.zoneShrinkRate ??
                K.zoneShrinkRate ?? 10)) -
            len(x - zone.x, y - zone.y);
    }

    const crew = ["gpt-6-3-astra", "minimax-m4", "hy-4"];

    function role(p) {
        const i = crew.indexOf(p.botId);
        return i < 0 ? 2 : i;
    }

    const slot = role(me);
    const map = (s.scenario || {}).mapIndex;
    const reset = !m.ready || tick === 0 ||
        m.version !== s.rulesVersion || m.mode !== s.mode ||
        m.radius !== rad || m.map !== map ||
        m.cols !== C || m.rows !== R;

    if (reset) {
        let fx = m.fx, fy = m.fy;

        if (tick === 0 || !m.ready || m.map !== map ||
            !Number.isFinite(fx) || !Number.isFinite(fy)) {
            let x = me.x, y = me.y;
            for (const a of allies) {
                x += a.x;
                y += a.y;
            }
            x = W / 2 - x / (allies.length + 1);
            y = H / 2 - y / (allies.length + 1);

            if (len(x, y) < 1) {
                x = W / 2 - me.x;
                y = H / 2 - me.y;
            }
            if (len(x, y) < 1) x = 1;

            const d = len(x, y);
            fx = x / d;
            fy = y / d;
        }

        Object.assign(m, {
            ready: true, map, cols: C, rows: R,
            version: s.rulesVersion, mode: s.mode,
            radius: rad, fx, fy,
            grid: null, path: [], item: null,
            goal: -1, nextPlan: 0, planKey: "",
            hillKey: "", history: {}, bank: null,
            targetId: null, lastFocus: null,
            lastX: me.x, lastY: me.y, lastMove: 0,
            drive: 0, swapped: -100, stuck: 0,
            anchor: {x: me.x, y: me.y, t: tick},
            escape: -1, escapeDrive: 1, escapeTurn: 1,
            orbit: fx * fy >= 0 ? 1 : -1,
            orbitUntil: tick + 41,
            lastSay: -1000, sent: {},
            lastHp: me.hp, lastPickups: "",
            lastCooldown: cooldown, serial: 0,
            lastIn: false, drilling: false,
            cover: {}, ack: {}, requests: {},
            askAt: -1, relieved: false, needAck: false,
            enterTick: -1, shiftPending: false,
            lastSignalTarget: "", lastSignalDir: "",
            cutUntil: -1, helpUntil: -1,
            focusUntil: -1, callDir: "",
            lastStage: -1, routeBias: 0
        });
    }

    if (cooldown > m.lastCooldown + dt * 2) m.serial++;
    m.lastCooldown = cooldown;

    const fx = m.fx, fy = m.fy;
    const rx = -fy, ry = fx;

    function local(forward, right) {
        return {
            x: clamp(hx + fx * forward + rx * right,
                rad + 1, W - rad - 1),
            y: clamp(hy + fy * forward + ry * right,
                rad + 1, H - rad - 1)
        };
    }

    // 地形缓存随规则版本和砖墙消失同步更新。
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
        m.narrow = new Array(N).fill(0);
        m.walls = [];
        m.faces = [];
        m.path = [];
        m.goal = -1;
        m.item = null;
        m.bank = null;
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
            for (const p of f.spans) {
                const last = list[list.length - 1];
                if (last && p[0] <= last[1] + 0.01)
                    last[1] = Math.max(last[1], p[1]);
                else list.push([p[0], p[1]]);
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
            let adjacent = 0;

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    if (x + dx < 0 || x + dx >= C ||
                        y + dy < 0 || y + dy >= R) {
                        if (!dx || !dy) adjacent++;
                        continue;
                    }

                    const j = i + dx + dy * C;
                    if ((!dx || !dy) && solid(m.grid[j])) adjacent++;
                    if (m.grid[j] === tile.steel) continue;

                    if (dx && dy && (solid(m.grid[i]) ||
                        solid(m.grid[j]) || solid(m.grid[i + dx]) ||
                        solid(m.grid[i + dy * C]))) continue;

                    list.push([j, dx && dy ? T * Math.SQRT2 : T]);
                }
            }

            m.narrow[i] = adjacent;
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

    function canDrive(x, y, tx, ty, padding) {
        const dx = tx - x, dy = ty - y;
        const n = Math.max(1, Math.ceil(len(dx, dy) / 4.5));
        for (let i = 1; i <= n; i++) {
            const r = rad - 0.03 + (padding || 0) *
                Math.min(1, i / 3);
            if (!fits(x + dx * i / n, y + dy * i / n, r))
                return false;
        }
        return true;
    }

    function visible(x, y, tx, ty) {
        const dx = tx - x, dy = ty - y;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 11);
        for (let i = 1; i < n; i++) {
            if (solid(grid[cell(x + dx * i / n, y + dy * i / n)]))
                return false;
        }
        return true;
    }

    // -1 畅通，0 砖墙，1 竖直反弹面，2 水平反弹面。
    let hitAxis = -1, hitCell = -1;

    function cast(x, y, ux, uy, limit) {
        let best = Math.max(0, limit), axis = -1, wall = null;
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
        const lx = Math.min(x, ex), rx1 = Math.max(x, ex);
        const ly = Math.min(y, ey), ry1 = Math.max(y, ey);

        for (let i = 0; i < walls.length; i++) {
            const w = walls[i];

            if (w[0] > rx1 || w[2] < lx ||
                w[1] > ry1 || w[3] < ly) continue;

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

    const hillKey = active ? hx + "/" + hy + "/" + hr : "off";
    const newHill = m.hillKey !== hillKey;

    if (newHill) {
        const realShift = !!m.hillKey && active;
        m.hillKey = hillKey;
        m.path = [];
        m.item = null;
        m.goal = -1;
        m.bank = null;
        m.targetId = null;
        m.nextPlan = 0;
        m.cover = {};
        m.ack = {};
        m.requests = {};
        m.relieved = false;
        m.askAt = -1;
        m.needAck = false;
        m.enterTick = -1;
        m.lastIn = false;
        m.lastSignalTarget = "";
        m.lastSignalDir = "";
        m.cutUntil = -1;
        m.helpUntil = -1;
        m.focusUntil = -1;
        m.shiftPending = realShift;
        m.anchor = {x: me.x, y: me.y, t: tick};
    }

    const dirs = ["东", "东南", "南", "西南",
        "西", "西北", "北", "东北"];

    function direction(p) {
        const a = Math.atan2(p.y - hy, p.x - hx);
        return dirs[(Math.round(a / (PI / 4)) + 8) % 8];
    }

    const hDist = hillDist(me);
    const inside = active && hDist <= hr;
    const teamScores = h.teamScores || {};
    const scoreOf = team => Number(teamScores[team]) || 0;
    const ours = scoreOf(me.team);
    let theirs = 0;

    for (const team of Object.keys(teamScores)) {
        if (team !== String(me.team))
            theirs = Math.max(theirs, scoreOf(team));
    }

    const shiftLeft = active && h.nextShiftTick != null
        ? Math.max(0, (h.nextShiftTick - tick) * dt)
        : shiftSec;

    const friendsIn = [];
    const enemiesIn = [];
    const enemyTeams = [];
    let ackFriend = null, requestFriend = null;
    let allyInDanger = false, shiftCall = false;

    // 无线电仅接受本队和约定的短消息。
    for (const a of allies) {
        const key = "_" + a.id;
        const d = hillDist(a);
        const inHill = active && d <= hr;

        if (inHill) friendsIn.push(a);
        if (inHill && a.hp <= lowLine + 0.01)
            allyInDanger = true;

        if (d <= hr - 5) m.cover[key] = (m.cover[key] || 0) + 1;
        else {
            m.cover[key] = 0;
            if (d > hr) delete m.ack[key];
        }

        const word = a.say && (a.speechTime == null || a.speechTime > 0)
            ? String(a.say).trim() : "";

        if (word === "断") {
            m.cutUntil = tick + Math.ceil(0.55 / dt);
        } else if (word === "换") {
            if (d < hr + 75 && a.hp <= warnLine + 0.01) {
                m.requests[key] = tick + Math.ceil(0.8 / dt);
                m.helpUntil = Math.max(m.helpUntil, m.requests[key]);
            }
        } else if (word === "到" && inHill) {
            m.ack[key] = tick;
        } else if (word === "转") {
            shiftCall = true;
        } else if (word.charAt(0) === "集" &&
            dirs.indexOf(word.slice(1)) >= 0) {
            m.callDir = word.slice(1);
            m.focusUntil = tick + Math.ceil(0.45 / dt);
        }

        if ((m.requests[key] ?? -1) >= tick &&
            d < hr + 80 && a.hp <= warnLine + 0.01) {
            if (!requestFriend || a.hp < requestFriend.hp)
                requestFriend = a;
        }
    }

    for (const e of enemies) {
        if (!active || hillDist(e) > hr) continue;
        enemiesIn.push(e);
        if (enemyTeams.indexOf(e.team) < 0) enemyTeams.push(e.team);
    }

    const enemyOwns = active && !inside && !friendsIn.length &&
        enemyTeams.length === 1 && !h.contested;
    const thirdParty = active && enemyTeams.length >= 2;
    const ownerTeam = enemyOwns ? enemyTeams[0] : null;
    const ownerWinSec = enemyOwns
        ? Math.max(0, target - scoreOf(ownerTeam)) /
            Math.max(0.01, rate)
        : Infinity;
    const ourWinSec = Math.max(0, target - ours) /
        Math.max(0.01, rate);
    const leadWinSec = Math.max(0, target - theirs) /
        Math.max(0.01, rate);

    const leading = ours > theirs + 0.001;
    const race = active && (ownerWinSec <= 3.3 ||
        (timeLeft < 6 && !leading) ||
        (leadWinSec < 1.8 && !thirdParty));
    const finish = active && ourWinSec <= Math.min(2.7, shiftLeft) &&
        !enemiesIn.length;
    const sole = inside && !friendsIn.length;
    const shifting = active && (shiftLeft < 1.25 ||
        (shiftCall && shiftLeft < 2.5));

    let closer = 0;

    for (const a of allies) {
        const d = hillDist(a);
        if (d < hDist - 3 ||
            (Math.abs(d - hDist) <= 3 && role(a) < slot))
            closer++;
    }

    const firstResponder = closer === 0;

    if (inside && !m.lastIn) {
        m.enterTick = tick;
        if (requestFriend || allyInDanger ||
            m.helpUntil >= tick) m.needAck = true;
    }

    if (inside && !low && (requestFriend || allyInDanger))
        m.needAck = true;

    if (!inside && !m.relieved) m.needAck = false;

    if (!low) {
        m.askAt = -1;
        m.relieved = false;
    }

    if (low && inside && allies.length && m.askAt < 0) {
        m.askAt = tick;
        m.nextPlan = 0;
    }

    let stableFriend = null;

    for (const a of friendsIn) {
        const key = "_" + a.id;
        const safe = a.hp > lowLine || a.shield;
        if (!safe) continue;

        const frames = m.cover[key] || 0;
        if (frames >= Math.ceil(0.10 / dt)) {
            if (!stableFriend || role(a) < role(stableFriend))
                stableFriend = a;
        }

        if (frames >= 3 && m.askAt >= 0 &&
            (m.ack[key] ?? -10000) >= m.askAt - 6) {
            if (!ackFriend || role(a) < role(ackFriend))
                ackFriend = a;
        }
    }

    if (low && ackFriend && m.askAt >= 0) m.relieved = true;
    if (!stableFriend && !ackFriend) m.relieved = false;

    const handoff = low && m.relieved &&
        !!(stableFriend || ackFriend) &&
        !finish && !(race && friendsIn.length < 2);

    const help = !low && (requestFriend || allyInDanger ||
        m.helpUntil >= tick);

    const m4 = allies.find(a => role(a) === 1);
    const m4Ready = m4 && m4.hp > lowLine &&
        hillDist(m4) < hr + 160;
    const relieving = !!help &&
        (slot === 0 || slot === 1 || !m4Ready || firstResponder);

    const cutCall = m.cutUntil >= tick && !friendsIn.length &&
        !thirdParty;
    const mustEnter = active && !inside && !handoff &&
        (slot === 0 || relieving ||
        (firstResponder && (enemyOwns || cutCall ||
            !friendsIn.length)) ||
        (race && !friendsIn.length));

    const urgent = active && !inside && !handoff &&
        (enemyOwns || race || cutCall || relieving ||
        (!friendsIn.length && !thirdParty && hDist < hr + 160));

    const hold = inside && !handoff &&
        (sole || !stableFriend || low || finish || race);

    // 圈内先比较所属队伍积分，再比较可承受的剩余弹数。
    enemiesIn.sort((a, b) => {
        const sa = scoreOf(a.team), sb = scoreOf(b.team);
        const ha = a.hp + (a.shield ? damage : 0);
        const hb = b.hp + (b.shield ? damage : 0);
        const ca = m.focusUntil >= tick && direction(a) === m.callDir;
        const cb = m.focusUntil >= tick && direction(b) === m.callDir;

        return sb - sa || ha - hb ||
            Number(cb) - Number(ca) ||
            Number(!!a.shield) - Number(!!b.shield) ||
            hillDist(a) - hillDist(b) ||
            (String(a.id) < String(b.id) ? -1 : 1);
    });

    const red = enemiesIn[0] || null;
    const topInsideScore = red ? scoreOf(red.team) : 0;

    // 以实际位移平滑速度，跟踪急转和倒车。
    const foes = [];
    let pressure = 0, closeReady = 0;

    for (const e of enemies) {
        const key = "_" + e.id;
        const old = m.history[key];
        let vx = e.vx || 0, vy = e.vy || 0;
        let omega = 0, unstable = 0, straight = 0, swaps = 0;

        if (old && tick > old.t && tick - old.t <= 4) {
            const elapsed = (tick - old.t) * dt;
            const ox = (e.x - old.x) / elapsed;
            const oy = (e.y - old.y) / elapsed;

            if (len(ox, oy) < V * boost * 1.65) {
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
                unstable = Math.max(unstable, 0.65);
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
            x: e.x, y: e.y, vx, vy, omega,
            straight, unstable, swaps, t: tick
        };

        const dx = e.x - me.x, dy = e.y - me.y;
        const d = len(dx, dy);
        const er = e.radius || K.tankRadius || 18;
        const hd = hillDist(e);
        let los = false;

        if (d > 0.01) {
            cast(me.x, me.y, dx / d, dy / d,
                Math.max(0, d - er - br + 1));
            los = hitAxis === -1;
        }

        const aiming = Math.abs(wrap(
            Math.atan2(-dy, -dx) - e.turretAngle
        ));

        const inHill = active && hd <= hr;
        const ready = (e.cooldown || 0) < 0.35 &&
            aiming < 0.38 + turret * (e.cooldown || 0);

        if (los && d < 320) {
            pressure += ready ? 1.45 : 0.72;
            if (d < 155 && ready) closeReady++;
        }

        foes.push({
            e, dx, dy, d, er, vx, vy, v: len(vx, vy),
            omega, straight, unstable, swaps, los, aiming,
            hd, inHill, ready,
            red: !!red && e.id === red.id,
            leader: inHill && scoreOf(e.team) >= topInsideScore - 0.01,
            called: inHill && m.focusUntil >= tick &&
                direction(e) === m.callDir,
            pred: null
        });
    }

    foes.sort((a, b) => a.d - b.d);

    const focus = foes.find(f => f.red && f.los) ||
        foes.find(f => f.inHill && f.los) ||
        foes.find(f => f.los && f.ready && f.d < 180) ||
        foes.find(f => f.los && f.e.id === m.targetId) ||
        foes.find(f => f.los) || foes.find(f => f.red) ||
        foes[0] || null;

    const cautious = warning || pressure >= 3.3 ||
        closeReady >= 2;
    const screen = thirdParty && !inside && !race &&
        !relieving && !handoff && hDist <= hr + 95 &&
        (pressure >= 2.5 || warning) &&
        timeLeft > 5 && shiftLeft > 1.8;

    // 检测实测停滞和原地前后切档。
    const moved = len(me.x - m.lastX, me.y - m.lastY);

    if (Math.abs(m.lastMove) > 0.45 &&
        moved < V * dt * 0.14) m.stuck++;
    else m.stuck = Math.max(0, m.stuck - 2);

    if (tick - m.anchor.t >= 33) {
        const net = dist(me, m.anchor);
        if (net < 8 && !m.drilling && !screen &&
            !inside && (mustEnter || m.item) &&
            hDist > hr + 9) {
            m.stuck = Math.max(9, m.stuck);
        }
        m.anchor = {x: me.x, y: me.y, t: tick};
    }

    if (m.stuck >= 9 && tick >= m.escape) {
        m.stuck = 0;
        m.escape = tick + 19;
        m.escapeDrive = m.lastMove >= 0 ? -1 : 1;
        m.escapeTurn = -m.escapeTurn;
        m.routeBias = m.escapeTurn;
        m.path = [];
        m.nextPlan = 0;
    }

    const escaping = tick < m.escape;

    if (tick >= m.orbitUntil) {
        m.orbit = -m.orbit;
        m.orbitUntil = tick + 33 + (tick + m.serial * 17) % 22;
    }

    function station(id) {
        if (id === 0)
            return local(-hr * (warning ? 0.80 : 0.69), -hr * 0.11);
        if (id === 1)
            return local(-hr * 0.30, hr * (shifting ? 0.72 : 1.06));
        return local(-hr * (shifting ? 0.79 : 1.22), -hr * 0.22);
    }

    let post = station(slot);

    if ((urgent || relieving) && hDist > 1) {
        const k = (hr - 16) / hDist;
        post = {
            x: hx + (me.x - hx) * k,
            y: hy + (me.y - hy) * k
        };
    }

    if (handoff) {
        const lateral = (me.x - hx) * rx + (me.y - hy) * ry;
        post = local(-hr * 1.38, (lateral > 0 ? 1 : -1) * hr * 0.48);
    } else if (screen) {
        post = local(-hr * 1.04, -hr * 0.22);
    }

    if (!active) post = {x: W / 2, y: H / 2};

    const zoneUrgent = zActive && zoneMargin(me.x, me.y, 1.2) < 30;
    if (zoneUrgent) post = {x: zone.x, y: zone.y};

    const useful = [], avoidItems = [];
    let pickupKey = "";

    for (const p of pickups) {
        pickupKey += p.type + "/" + p.x + "/" + p.y + "|";
        if (rules.autoPickups === false) continue;

        const d = dist(me, p), hd = hillDist(p);
        const nearHill = hd <= hr + pickupR - 6;
        const missing = hpMax - me.hp;
        let gain = 0;

        if (p.type === "heal") {
            let priority = false;

            for (const a of allies) {
                if (a.hp + damage <= me.hp &&
                    dist(a, p) < d + 50 && dist(a, p) < 165) {
                    priority = true;
                    break;
                }
            }

            if (missing < Math.min(healAmount * 0.55, damage * 1.9) ||
                (priority && !fragile)) {
                avoidItems.push(p);
                continue;
            }

            gain = 50 + Math.min(missing, healAmount) * 2.6 +
                (low ? 75 : warning ? 32 : 0);
        } else if (p.type === "shield" && !me.shield) {
            gain = warning ? 130 : 88;
        } else if (p.type === "rapid" && !(me.rapid > 1.6)) {
            if (slot !== 1 && m4 && !(m4.rapid > 1.5) &&
                (tick * dt < 7 || dist(m4, p) < d + 70)) {
                avoidItems.push(p);
                continue;
            }
            gain = 95 + (enemiesIn.length ? 24 : 0);
        }

        if (!gain) continue;
        if (hold && !nearHill) continue;
        if (urgent && !nearHill && d > pickupR + 5) continue;
        if (mustEnter && !handoff && hd > hDist + 10 &&
            d > pickupR + 6) continue;

        const extraTrip = Math.max(0, d - pickupR) +
            Math.max(0, hd - hr - pickupR) -
            Math.max(0, hDist - hr);

        if (!nearHill && !handoff &&
            extraTrip > (p.type === "shield" ? 60 : 42) &&
            d > pickupR + 6) continue;

        if (handoff && d > 285) continue;
        if (d / V > timeLeft || zoneMargin(p.x, p.y, d / V) < 0)
            continue;

        let rival = Infinity;
        for (const f of foes) rival = Math.min(rival, dist(f.e, p));
        if (rival + 40 < d) gain *= 0.28;

        if (m.item && m.item.type === p.type &&
            m.item.x === p.x && m.item.y === p.y) gain += 23;

        useful.push({p, d, hd, gain, nearHill});
    }

    if (pickupKey !== m.lastPickups) {
        m.lastPickups = pickupKey;
        m.nextPlan = 0;

        if (m.item && !useful.some(q =>
            q.p.x === m.item.x && q.p.y === m.item.y &&
            q.p.type === m.item.type)) {
            m.item = null;
            m.path = [];
        }
    }

    const planKey = [
        +inside, +handoff, +urgent, +screen,
        +warning, +low, +relieving, +race,
        +finish, enemyTeams.length, enemiesIn.length,
        friendsIn.length, allies.length,
        red ? red.id : "", +zoneUrgent
    ].join("/");

    if (planKey !== m.planKey ||
        Math.abs(m.lastHp - me.hp) >= damage * 0.6) {
        m.planKey = planKey;
        m.nextPlan = 0;
    }

    m.lastHp = me.hp;

    // 加权最短路。窄道、泥地、砖墙、拥堵均折算为通行代价。
    function plan() {
        const cost = new Array(N).fill(Infinity);
        const prev = new Array(N).fill(-1);
        const pos = new Array(N).fill(-1);
        const penalty = new Array(N).fill(0);
        const heap = [];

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

        for (let i = 0; i < N; i++) {
            const a = m.narrow[i];
            penalty[i] = a >= 2 ? (urgent ? 5 : 12) :
                a === 1 ? 1.6 : 0;
        }

        for (const a of allies) {
            const i = cell(a.x, a.y);
            penalty[i] += urgent ? 12 : 31;
        }

        for (const f of foes) {
            const i = cell(f.e.x, f.e.y);
            penalty[i] += urgent ? 18 : 58;

            if (f.d < 300 || f.hd < hr + 120) {
                for (const edge of m.edges[i]) {
                    penalty[edge[0]] += urgent ? 2.5 :
                        cautious ? 11 : 6;
                }
            }
        }

        for (const p of avoidItems) {
            const cx = Math.floor(p.x / T);
            const cy = Math.floor(p.y / T);

            for (let y = Math.max(0, cy - 1); y <= Math.min(R - 1, cy + 1); y++) {
                for (let x = Math.max(0, cx - 1); x <= Math.min(C - 1, cx + 1); x++) {
                    const i = y * C + x;
                    if (len(nx[i] - p.x, ny[i] - p.y) < pickupR + 3)
                        penalty[i] += urgent ? 10 : 52;
                }
            }
        }

        const sx = Math.floor(me.x / T), sy = Math.floor(me.y / T);

        for (let y = Math.max(0, sy - 1); y <= Math.min(R - 1, sy + 1); y++) {
            for (let x = Math.max(0, sx - 1); x <= Math.min(C - 1, sx + 1); x++) {
                const i = y * C + x;
                if (solid(grid[i])) continue;
                if (!canDrive(me.x, me.y, nx[i], ny[i])) continue;
                const dx = nx[i] - me.x, dy = ny[i] - me.y;
                const d = len(dx, dy);
                const side = dx * rx + dy * ry;
                const bias = escaping && side * m.routeBias < 0 ? 14 : 0;
                cost[i] = d / terrain(me.x, me.y) +
                    penalty[i] * 0.35 + bias;
                up(i);
            }
        }

        while (heap.length) {
            const i = pop();

            for (const edge of m.edges[i]) {
                const j = edge[0];
                if (pos[j] === -2) continue;

                let stepCost = edge[1] * 0.5 *
                    (1 / scale[i] + 1 / scale[j]) + penalty[j];

                if (grid[j] === tile.brick) {
                    const shots = brickHP(j);
                    stepCost += V * (
                        Math.max(0, cooldown - cost[i] / V) +
                        (shots - 1) * reload + 0.22
                    ) + (urgent ? 10 : 34);
                }

                if (zActive) {
                    const free = zoneMargin(nx[j], ny[j],
                        (cost[i] + stepCost) / V);
                    stepCost += Math.max(0, 32 - free) * 1.7;
                }

                const nc = cost[i] + stepCost;

                if (nc + 0.001 < cost[j]) {
                    cost[j] = nc;
                    prev[j] = i;
                    up(j);
                }
            }
        }

        let goal = -1, best = Infinity, fastest = Infinity;
        let chosen = null, endPoint = null;
        const wantCircle = active && !handoff && !screen &&
            !zoneUrgent && (mustEnter || hold || slot === 0);

        for (let i = 0; i < N; i++) {
            if (!Number.isFinite(cost[i]) || solid(grid[i])) continue;
            if (len(nx[i] - hx, ny[i] - hy) <= hr - 4)
                fastest = Math.min(fastest, cost[i]);
        }

        function assess(i, x, y, extra, item) {
            const hd = len(x - hx, y - hy);
            const inCircle = hd <= hr - 4;
            const pathCost = cost[i] + extra;
            const dPost = len(x - post.x, y - post.y);
            const forward = (x - hx) * fx + (y - hy) * fy;
            const side = (x - hx) * rx + (y - hy) * ry;
            const healing = item && item.p.type === "heal";
            const outsideItem = !!item && !inCircle;

            if (outsideItem && hold) return;
            if (outsideItem && !handoff && urgent) return;

            let value = pathCost *
                (inside ? 0.35 : urgent ? 1.04 : 0.82) +
                dPost * (inside ? 0.60 : urgent ? 0.18 : 0.37);

            if (active && !zoneUrgent) {
                if (wantCircle && !inCircle && !item)
                    value += 660 + Math.max(0, hd - hr) * 3;

                if (inCircle && !handoff) {
                    value -= 70;
                    if (urgent) value -= 155;
                    if (hd > hr - 9) value += 11;
                    if (warning && !healing)
                        value += Math.max(0, hr * 0.60 - hd) * 1.55;
                }

                if (handoff) {
                    value += Math.max(0, hr + 18 - hd) * 1.05;
                    value += Math.max(0, hd - hr - 110) * 1.8;
                }

                if (screen) {
                    value += Math.max(0, hr - hd) * 0.85;
                    value += Math.max(0, hd - hr - 46) * 1.4;
                }

                if (!urgent && !handoff) {
                    value += Math.max(0, forward) * 0.33;
                    if (slot === 0)
                        value += Math.max(0, side - hr * 0.45) * 0.45;
                }
            }

            if (scale[i] < 1) value += 22;
            if (scale[i] > 1) value -= 5;
            if (i === m.goal) value -= 9;

            let exposed = 0, danger = 0, readyLines = 0;
            let hasAngle = false;

            for (const f of foes) {
                const dx = f.e.x - x, dy = f.e.y - y;
                const d = len(dx, dy);
                if (d > 440) continue;
                if (d < rad + f.er + 10) danger += 70;
                if (!visible(x, y, f.e.x, f.e.y)) continue;

                exposed++;
                const aim = Math.abs(wrap(
                    Math.atan2(-dy, -dx) - f.e.turretAngle
                ));

                const arriving = Math.min(0.6, pathCost / V);
                const loaded = (f.e.cooldown || 0) < arriving + 0.24;
                if (loaded && aim < 0.55 + arriving * turret)
                    readyLines++;

                danger += Math.max(0, 320 - d) / 19;
                if (d < 130) danger += (130 - d) * 0.42;
                if (d < 75) danger += (75 - d) * 0.65;
                if (f.e.rapid > 0) danger += 10;
                if (f.red) hasAngle = true;
            }

            const caution = urgent && !inside ? 0.36 :
                fragile ? 1.78 : warning ? 1.42 :
                me.shield ? 0.68 : 1;

            value += caution * (danger +
                Math.max(0, exposed - 1) * 13 +
                Math.max(0, readyLines - 1) * 18);

            if (hasAngle && !handoff)
                value -= cooldown < 0.40 ? 27 : 11;

            for (const a of allies) {
                const d = len(a.x - x, a.y - y);
                if (d < rad + (a.radius || 18) + 13)
                    value += (50 - d) * (urgent ? 0.8 : 1.55);

                const assigned = station(role(a));
                if (len(x - assigned.x, y - assigned.y) < 26 &&
                    dist(a, assigned) < 115) value += 14;
            }

            if (item) {
                let extraTrip = 0;

                if (!inCircle && !handoff && Number.isFinite(fastest)) {
                    extraTrip = Math.max(0, pathCost +
                        Math.max(0, hd - hr) - fastest);
                    const cap = item.p.type === "shield" ? 65 : 48;
                    if (extraTrip > cap && item.d > pickupR + 5) return;
                    value -= 70;
                    value += Math.max(0, hd - hr) * 0.82;
                }

                value -= item.gain;
                value += extraTrip * 1.25;

                if (healing && low) value -= 52;
                if (handoff && healing) value -= 35;
                if (urgent && item.d > Math.max(0, hDist - hr) + 55)
                    value += 150;
            }

            if (value < best) {
                best = value;
                goal = i;
                chosen = item;
                endPoint = {x, y};
            }
        }

        for (let i = 0; i < N; i++) {
            if (!Number.isFinite(cost[i]) || solid(grid[i])) continue;

            const hd = len(nx[i] - hx, ny[i] - hy);
            if (hd > hr + (handoff ? 120 : screen ? 75 : 42) &&
                len(nx[i] - post.x, ny[i] - post.y) > 56) continue;

            if (wantCircle && hd > hr - 4 && Number.isFinite(fastest))
                continue;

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
                const v = len(nx[i] - post.x, ny[i] - post.y) +
                    cost[i] * 0.15;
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
        m.nextPlan = tick + (urgent ? 10 : inside ? 14 : 17);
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

    // 宽路优先，保留窄道精确居中的退路。
    for (let pass = 0; pass < 2 && guideIndex < 0; pass++) {
        for (let i = lastFree; i >= 0; i--) {
            const p = m.path[i], d = dist(me, p);
            if (i > 1 && d > 185) continue;
            if (!canDrive(me.x, me.y, p.x, p.y, pass ? 0 : 1.1))
                continue;
            guide = p;
            guideIndex = i;
            break;
        }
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
    if (guideIndex < 0 && !drill && m.path.length) m.nextPlan = tick + 1;

    if (m.item) {
        const d = dist(me, m.item);
        const ratio = Math.max(0, d - pickupR + 2) / Math.max(1, d);
        const tx = me.x + (m.item.x - me.x) * ratio;
        const ty = me.y + (m.item.y - me.y) * ratio;

        if (d < 175 && canDrive(me.x, me.y, tx, ty) &&
            (!hold || len(tx - hx, ty - hy) < hr - 3))
            guide = {x: tx, y: ty};
    }

    if (mustEnter && !screen && !m.item && !zoneUrgent &&
        hDist > hr && hDist < 360) {
        const ratio = (hr - 14) / Math.max(1, hDist);
        const x = hx + (me.x - hx) * ratio;
        const y = hy + (me.y - hy) * ratio;

        if ((urgent || pressure < 2.4) &&
            canDrive(me.x, me.y, x, y, 0.5))
            guide = {x, y};
    }

    const goalDist = dist(me, guide);
    const goalAngle = Math.atan2(guide.y - me.y, guide.x - me.x);
    const fetching = !!m.item;
    const healing = fetching && m.item.type === "heal";
    m.drilling = !!drill && goalDist < 29;

    // 敌车短期轨迹，碰墙后尝试沿可通行的坐标轴滑行。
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
            const da = f.omega * predStep * Math.exp(-3.5 * q);
            const co = Math.cos(da), si = Math.sin(da);

            let vx = f.pvx * co - f.pvy * si;
            let vy = f.pvx * si + f.pvy * co;
            let x = p.x, y = p.y;

            const damp = 1 - Math.min(0.72,
                f.unstable * 0.25 + Math.max(0, q - 0.52) * 0.28);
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

        const p = f.pred[i], q = f.pred[i + 1], u = z - i;
        return {
            x: p.x + (q.x - p.x) * u,
            y: p.y + (q.y - p.y) * u
        };
    }

    function leadFactor(f, d) {
        let lead = 0.72 + 0.26 * clamp((d - 65) / 140, 0, 1);
        if (f.straight > 10) lead += 0.05;
        lead *= 1 - Math.min(0.48, f.unstable * 0.62);
        if (f.swaps > 1 && f.straight < 9) lead *= 0.67;
        if (d < 68) lead *= 0.78;
        if (d > 320 && f.straight < 7) lead *= 0.77;
        return clamp(lead, 0.15, 1.03);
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
            Math.max(0, d - 85) / (f.v < 15 ? 325 : 205), 1.55
        ));

        confidence *= 1 - Math.min(0.43,
            f.unstable * Math.max(0, d - 90) / 410);
        if (bank) confidence *= 0.80;

        let value = confidence * (e.shield ? 76 : 108);
        value -= Math.max(0, turnTime - cooldown) * 87 + turnTime * 10;
        value += 25 * clamp(1 - e.hp / (e.maxHp || rules.maxHp), 0, 1);

        if (f.inHill) value += 61;
        if (f.leader) value += 28;
        if (f.red) value += 105;
        if (f.called && f.leader) value += 17;
        if (f.hd <= hr + 52 && !f.inHill) value += 18;
        if (f.inHill && scoreOf(e.team) >= target - 20) value += 27;

        if (lethal) value += 54 + confidence * 105;
        else if (e.hp <= 2 * damage && !e.shield)
            value += 39 * confidence;

        if (e.id === m.targetId) value += 14;
        if (e.rapid > 0) value += 12;
        if (f.v < 12) value += 8;
        if (d < 115 && !bank) value += 21;
        if (f.ready && d < 150 && !bank) value += 13;
        if (bank) value -= 22 + (f.los ? 20 : 0);
        if (d > 470 && f.v > 35) value -= (d - 470) * 0.14;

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
            Math.max(muzzle, p.d - (f.er + br) * 0.79));

        if (hitAxis === -1) {
            if (value > shotScore) {
                shotScore = value;
                shot = {f, a, d: p.d, tx: p.x, ty: p.y, face: null};
            }
            return true;
        }

        if (hitAxis === 0 && hitCell >= 0 &&
            wall >= muzzle - 4 && wall < 290) {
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
        if (!ok && f.los && f.d < 440)
            direct(f, 0.22, 13);
    }

    function onFace(face, q) {
        if (q < face.lo + 2.5 || q > face.hi - 2.5) return false;
        for (const p of face.spans) {
            if (q >= p[0] + 2.5 && q <= p[1] - 2.5) return true;
        }
        return false;
    }

    function clearBank(x, y, ux, uy, face, end) {
        const vertical = face.axis === 1;
        const v = vertical ? ux : uy;
        if (Math.abs(v) < 0.16) return false;
        const t = (face.p - (vertical ? x : y)) / v;
        if (t <= muzzle + 2 || t >= end - 1) return false;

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

        if (approx > Math.min(range + 65, 650)) return;

        const along = vertical ? f.e.y : f.e.x;
        const here = vertical ? me.y : me.x;
        const reach = Math.min(150, V * boost * approx / B);

        if (Math.max(here, along + reach) < face.lo ||
            Math.min(here, along - reach) > face.hi) return;

        const p = intercept(f, ox, oy, leadFactor(f, approx));
        if (p.d < muzzle + 15 || p.d > Math.min(range, 625)) return;
        if (((vertical ? p.x : p.y) - face.p) * face.side < 3) return;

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
        (cooldown < 0.14 || tick % 5 === 0)) {
        const bankFoes = foes.filter(f => f.d < 560 &&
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
        shot.d < 185;

    if (drill && !immediateKill &&
        (!shot || (mustEnter && goalDist < 26 &&
            !shot.f.red && shot.d > 130) ||
            (!shot.f.inHill && goalDist < 57 && shotScore < 100))) {
        shot = {a: drill.a, d: drill.d, cell: drill.cell, hole: true};
    } else if (!shot && weakBrick &&
        (weakBrick.f.inHill || weakBrick.f.hd < hr + 72 ||
        brickHP(weakBrick.cell) === 1)) {
        shot = {
            a: weakBrick.a, d: weakBrick.d,
            cell: weakBrick.cell, hole: true
        };
    }

    if (shot && shot.f) {
        m.targetId = shot.f.e.id;
        m.bank = shot.face
            ? {id: m.targetId, index: m.faces.indexOf(shot.face)}
            : null;
    } else if (shot && shot.hole) {
        m.bank = null;
    }

    const aimAngle = shot ? shot.a : fallback;

    // 将炮弹展开为时间片，按相对运动计算连续最近距离。
    const step = dt * 3;
    const steps = clamp(Math.round(
        (warning ? 0.81 : 0.75) / step), 11, 18);
    const horizon = steps * step;
    const slices = Array.from({length: steps}, () => []);
    let threatCount = 0, nearestTime = Infinity;
    let dodgeAngle = null, incomingCount = 0;

    function segment(id, x, y, vx, vy, t0, t1, weight, extra, virtual) {
        if (t1 <= t0 + 0.00001) return;

        const ax = x - me.x, ay = y - me.y;
        const t = clamp(-(ax * vx + ay * vy) /
            Math.max(1, vx * vx + vy * vy), 0, t1 - t0);
        const d = len(ax + vx * t, ay + vy * t);

        if (d > rad + br + 16 + V * boost * t1) return;

        if (!virtual && d < rad + br + 30) {
            if (t0 + t < nearestTime) {
                nearestTime = t0 + t;
                dodgeAngle = Math.atan2(vy, vx) + PI / 2;
            }
            if (t0 + t < 0.42) incomingCount++;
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

        let weight = clamp((b.damage || damage) /
            Math.max(0.01, damage), 0.5, 3.5);

        if (!me.shield && (b.damage || damage) >= me.hp)
            weight *= 1.90;

        let t = 0;

        for (let n = 0; n <= Math.min(2, left) && t < horizon; n++) {
            const ux = vx / v, uy = vy / v;
            const d = cast(x, y, ux, uy, v * (horizon - t));
            const axis = hitAxis, end = t + d / v;

            segment(id, x, y, vx, vy, t, end,
                weight, 0.9 + n * 1.4, false);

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

    // 对即将开火的敌车建立低权重预射线。
    const ready = [];

    for (const f of foes) {
        const e = f.e, delay = Math.max(0, e.cooldown || 0);

        if (!f.los || f.d > 345 || f.d < 1 ||
            delay > 0.36 || f.aiming > 0.38 + delay * turret)
            continue;

        ready.push(f);
        if (delay > 0.24) continue;

        const pre = Math.min(0.34, delay +
            Math.max(0, f.d - muzzle) / B * 0.62);

        const tx = me.x + (me.vx || 0) * pre;
        const ty = me.y + (me.vy || 0) * pre;
        const ex = e.x + f.vx * delay * 0.65;
        const ey = e.y + f.vy * delay * 0.65;
        const center = Math.atan2(ty - ey, tx - ex);
        const a = e.turretAngle + clamp(wrap(center - e.turretAngle),
            -turret * (delay + dt), turret * (delay + dt));

        const ux = Math.cos(a), uy = Math.sin(a);
        const em = f.er + br - (K.muzzleInset ?? 1);
        const wall = cast(ex, ey, ux, uy,
            em + B * Math.max(0, horizon - delay));

        if (wall <= em) continue;
        const x = ex + ux * em, y = ey + uy * em;

        segment(threatCount++, x, y, ux * B, uy * B, delay,
            delay + (wall - em) / B,
            f.d < 145 ? 1.18 : 0.79, 1.5, true);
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
        action(me.angle + 0.61, sign, 0, false, 0, 0);
        action(me.angle - 0.61, sign, 0, false, 0, 0);
        action(me.angle + 1.31, sign, 0, false, 0, 0);
        action(me.angle - 1.31, sign, 0, false, 0, 0);
        action(me.angle, sign, 0, false, 1, 0);
        action(me.angle, sign, 0, false, -1, 0);

        if (inside || nearestTime < 0.52) {
            action(me.angle, sign * 0.56, 0, false, 1, 0);
            action(me.angle, sign * 0.56, 0, false, -1, 0);
            action(me.angle, sign, 0, false, 0,
                Math.max(3, Math.floor(steps * 0.44)));
        }
    }

    if (goalDist > 2) {
        travel(goalAngle, 1, 0, true);
        travel(goalAngle + 0.34, 1, 0, false);
        travel(goalAngle - 0.34, 1, 0, false);
        travel(goalAngle, 0.62, 0, true);

        const da = Math.abs(wrap(goalAngle - me.angle));
        if (Math.min(da, PI - da) > 0.55 || escaping)
            travel(goalAngle, 1, 2, true);

        if (m.narrow[cell(me.x, me.y)] >= 2)
            travel(goalAngle, 0.36, 0, true);
    }

    const inward = Math.atan2(hy - me.y, hx - me.x);

    if (active && hDist < hr + 125) {
        travel(inward, 1, 0, false);
        travel(inward + 0.67, 1, 0, false);
        travel(inward - 0.67, 1, 0, false);
        travel(inward + 1.23, 1, 0, false);
        travel(inward - 1.23, 1, 0, false);
        travel(inward + PI / 2, 0.68, 0, false);
        travel(inward - PI / 2, 0.68, 0, false);
        if (warning || handoff) {
            travel(inward + PI, 1, 0, false);
            travel(inward + 1.82, 1, 0, false);
            travel(inward - 1.82, 1, 0, false);
        }
    }

    if (focus && focus.los) {
        const a = Math.atan2(focus.dy, focus.dx);

        travel(a + PI / 2, 1, 0, false);
        travel(a - PI / 2, 1, 0, false);
        travel(a + PI * 0.69, 1, 0, false);
        travel(a - PI * 0.69, 1, 0, false);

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
        action(me.angle + m.escapeTurn * 1.12,
            m.escapeDrive, 0, false, 0, 0);
        action(me.angle - m.escapeTurn * 1.12,
            m.escapeDrive, 0, false, 0, 0);
    }

    if (inside || drill || screen || nearestTime < 0.48 ||
        goalDist < 13 || escaping) {
        action(me.angle, 0, 0, false, 0, 0);
        action(goalAngle, 0, 0, false, 0, 0);
    }

    const nearbyAllies = allies.filter(a => dist(a, me) < 170);
    const localFoes = foes.filter(f => f.d < 440);
    const nearUseful = useful.filter(q =>
        q.d < pickupR + V * boost * horizon + 8);
    const nearAvoid = avoidItems.filter(p =>
        dist(p, me) < pickupR + V * boost * horizon + 8);

    function localRisk(x, y, t) {
        const future = Math.min(0.32, t) * 0.76;
        let risk = 0, exposed = 0, loaded = 0;

        for (const f of localFoes) {
            const ex = f.e.x + f.vx * future;
            const ey = f.e.y + f.vy * future;
            const dx = x - ex, dy = y - ey;
            const d = len(dx, dy);

            if (d < rad + f.er + 6)
                risk += (rad + f.er + 6 - d) * 2.6;

            if (d > 390 || !visible(x, y, ex, ey)) continue;

            exposed++;
            const aimed = Math.abs(wrap(
                Math.atan2(dy, dx) - f.e.turretAngle
            )) < 0.36 + Math.min(0.35, t * 0.6);

            let danger = Math.max(0, 350 - d) / 57;
            if (d < 145) danger += (145 - d) * 0.15;
            if (d < 82) danger += (82 - d) * 0.33;
            if (f.e.rapid > 0) danger *= 1.45;

            if (aimed && (f.e.cooldown || 0) < t + 0.13) {
                danger *= 1.48;
                loaded++;
            }

            if (!f.e.shield && f.e.hp <= damage &&
                cooldown < 0.12 && d < 120)
                danger *= 0.60;

            risk += danger;
        }

        risk += Math.max(0, exposed - 1) * 6.5;
        risk += Math.max(0, loaded - 1) * 10;

        for (const a of nearbyAllies) {
            const ax = a.x + (a.vx || 0) * future * 0.8;
            const ay = a.y + (a.vy || 0) * future * 0.8;
            const d = len(x - ax, y - ay);
            const contact = rad + (a.radius || 18);

            if (d < contact + 8)
                risk += (contact + 8 - d) * (urgent ? 0.91 : 1.46);
        }

        return risk * (fragile ? 1.62 : warning ? 1.32 :
            me.shield ? 0.73 : 1) *
            (urgent && !inside ? 0.47 : 1);
    }

    const risks = new Array(threatCount).fill(0);
    const earlyStep = Math.min(4, Math.floor(steps / 2) - 1);
    const midStep = Math.floor(steps / 2);
    const navWeight = zoneUrgent ? 2.1 :
        handoff ? 1.27 : fetching ? 1.39 :
        mustEnter && !screen ? (urgent ? 1.68 : 1.30) :
        screen ? 0.78 : inside ? (warning ? 0.65 : 0.40) :
        goalDist > 40 ? 0.96 : 0.57;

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
        let earlyHill = hDist, minHill = hDist;
        let hits = 0, earlyHits = 0;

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

                    if (error > 1.18) drive *= 0.18;
                    else if (error > 0.72) drive *= 0.57;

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
                firstTurn = ac.spin ||
                    clamp(delta / (chassis * dt), -1, 1);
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
                const ax = b.x - oldX, ay = b.y - oldY;
                const vx = b.dx - tx, vy = b.dy - ty;
                const u = clamp(-(ax * vx + ay * vy) /
                    Math.max(0.0001, vx * vx + vy * vy), b.lo, b.hi);
                const d2 = sq(ax + vx * u) + sq(ay + vy * u);
                const hit = rad + br + b.extra;

                if (d2 > sq(hit + 14)) continue;

                const d = Math.sqrt(d2);
                let penalty;

                if (b.virtual) {
                    penalty = Math.max(0, hit + 9 - d) *
                        (warning ? 1.7 : 1.35);
                    if (d < hit) penalty += warning ? 19 : 12;
                } else {
                    penalty = Math.max(0, hit + 14 - d) * 1.20;
                    penalty += Math.max(0, hit + 5 - d) * 8.3;
                    if (d < hit) penalty += 430;
                }

                penalty *= b.weight * (1 - 0.23 * (k + u) / steps);

                const oldRisk = Math.abs(risks[b.id]);
                const alreadyHit = risks[b.id] < 0;
                const contact = !b.virtual && d < hit;

                if (contact && !alreadyHit) {
                    hits++;
                    if ((k + u) * step < 0.36) earlyHits++;
                }

                const newRisk = Math.max(oldRisk, penalty);
                loss += newRisk - oldRisk;
                risks[b.id] = contact || alreadyHit ? -newRisk : newRisk;

                if (me.shield && contact)
                    saving = Math.max(saving, Math.min(430, penalty * 0.84));
            }

            const hd = len(x - hx, y - hy);
            minHill = Math.min(minHill, hd);

            if (active && !zoneUrgent) {
                if (hd <= hr) {
                    enteredAt = Math.min(enteredAt, t);

                    if (!handoff) {
                        score += step * (sole ? 50 : screen ? 8 : 20);
                        if (hd > hr - 5)
                            score -= step * (hd - hr + 5) * 2.6;

                        if (warning && !healing && !finish)
                            score -= step *
                                Math.max(0, hr * 0.55 - hd) * 1.53;
                    }
                } else {
                    outTime += step;
                    maxOut = Math.max(maxOut, hd - hr);

                    if (hold) {
                        score -= step * (sole ? 183 : 90);
                        score -= Math.min(50, hd - hr) * step * 2.3;
                    }
                }

                if (k === earlyStep) earlyHill = hd;
            }

            if (zActive) {
                const z = zoneMargin(x, y, t);
                if (z < 25) score -= (25 - z) * step * 0.95;
                if (z < 0) score -= step *
                    (M.zoneDamagePerSec ?? K.zoneDamagePerSec ?? 14) * 10;
            }

            if (sc < 1) score -= step * 9;

            if (k === earlyStep || k === midStep || k === steps - 1)
                score -= localRisk(x, y, t) * 0.50;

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
                if (t < release - 0.08 || t > release + 0.22)
                    continue;

                const lat = Math.abs(tx * f.dy - ty * f.dx) /
                    Math.max(1, f.d);

                score += lat * (f.d < 155 ? 0.65 : 0.34) /
                    Math.max(1, ready.length);
            }

            if ((k & 1) === 0 || k === steps - 1) {
                for (const q of nearUseful) {
                    if (len(x - q.p.x, y - q.p.y) <= pickupR) {
                        let gain = q.gain * 0.75;

                        if (hold && hd > hr) gain = 0;
                        if (urgent && hd > hr && !inside) gain *= 0.27;

                        pickupValue = Math.max(pickupValue,
                            gain * (1 - 0.16 * k / steps));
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
            0.70 * (goalDist - gd) + 0.30 * (goalDist - closest)
        );

        score += earlyProgress * (mustEnter && !screen ? 0.61 :
            fetching ? 0.56 : handoff ? 0.43 : 0.27);

        score -= blocked * 0.80 + earlyBlocked * 0.74;
        score += pickupValue;
        if (waste) score -= urgent ? 24 : 93;

        if (active && mustEnter && !screen && !zoneUrgent) {
            const directApproach = goalDist > 1 && hDist > 1 &&
                ((guide.x - me.x) * (hx - me.x) +
                 (guide.y - me.y) * (hy - me.y)) /
                (goalDist * hDist) > 0.25;

            if (directApproach) {
                score += (hDist - hd) * (urgent ? 0.58 : 0.27);
                score += (hDist - earlyHill) * 0.23;
            }

            if (enteredAt < Infinity) {
                score += (urgent ? 166 : thirdParty ? 58 : 88) *
                    (1 - enteredAt / horizon * 0.55);

                if (hd <= hr - 3) score += 39;
                if (enemyOwns && enteredAt < ownerWinSec)
                    score += ownerWinSec < 1.5 ? 155 : 24;
            } else if (hDist <= hr + 65) {
                score += (hDist - minHill) * 0.39;
            }
        }

        if (screen) {
            score -= Math.max(0, hd - hr - 43) * 1.4;
            if (hd < hr * 0.52) score -= 24;
        }

        if (hold && maxOut > 0 && !zoneUrgent) {
            score -= Math.min(128, maxOut * 3.4 + 12);
            if (sole && hd > hr) score -= 69;
            if (finish && sole) score -= outTime * 265;
            if (low && !handoff && hd > hr) score -= 31;
        }

        if (active && inside && !handoff && hd <= hr - 5) {
            score += 17;
            if (hd > hr * 0.42 && hd < hr - 9) score += 7;

            if (warning && !healing && hd < hr * 0.58)
                score -= (hr * 0.58 - hd) * 0.92;
        }

        if (handoff && !healing) {
            score += clamp(hd - hDist, -48, 48) * 0.39;
            if (hd > hr + 7 && hd < hr + 100) score += 15;
        }

        if (focus && focus.los && focus.d > 1) {
            const cross = Math.abs(
                (x - me.x) * focus.dy - (y - me.y) * focus.dx
            ) / focus.d;

            const mobility = mustEnter && !screen ? 0.42 :
                fetching ? 0.57 : 1;

            score += mobility * (
                lateral * 0.16 + cross * 0.23 +
                Math.abs(earlyLateral) * 0.30
            );

            if (focus.d < 265) {
                score += Math.min(65, traveled) * 0.11;
                if (earlyDistance < 5 && nearestTime > 0.25 && !drill)
                    score -= 10;
                if (traveled < 11 && !drill) score -= 15;
            }

            if (earlyLateral * m.orbit > 0 && nearestTime > 0.31)
                score += 4.0;

            if (focus.d < 165 && (!mustEnter || screen)) {
                const ex = focus.e.x + focus.vx * 0.23;
                const ey = focus.e.y + focus.vy * 0.23;
                const after = len(x - ex, y - ey);
                const preferred = fragile ? 169 : warning ? 146 : 116;
                const gain = Math.abs(focus.d - preferred) -
                    Math.abs(after - preferred);
                score += clamp(gain, -65, 65) *
                    (warning ? 0.43 : 0.28);
            }
        }

        if (red && inside && cooldown < 0.42 && !handoff) {
            if (visible(x, y, red.x, red.y))
                score += warning ? 8 : 15;
        }

        if (mustEnter && !screen && goalDist > 24 &&
            net < 6 && !drill) score -= 27;

        if (mustEnter && !screen && goalDist > 32 &&
            earlyProgress < 1 && !escaping && !drill)
            score -= 12;

        if (escaping) {
            score += earlyDistance * 1.55;
            if (firstMove * m.escapeDrive > 0) score += 19;
            if (firstTurn * m.escapeTurn > 0.5) score += 6;
            if (net < 12) score -= 30;
        }

        if (firstMove * m.drive < 0 && !escaping &&
            nearestTime > 0.28) {
            const since = tick - m.swapped;
            score -= since < 11 ? 25 : since < 19 ? 11 : 3;
        }

        if (Math.abs(firstMove) < 0.1 &&
            nearestTime > 0.32 && !drill && goalDist > 18)
            score -= 8;

        if (Math.abs(firstTurn) > 0.8) score -= 0.24;

        const effectiveHits = Math.max(0, hits - (me.shield ? 1 : 0));
        const earlyDamage = Math.max(0,
            earlyHits - (me.shield ? 1 : 0)) * damage;

        if (effectiveHits >= 2) score -= (effectiveHits - 1) * 135;
        if (effectiveHits * damage >= me.hp && effectiveHits > 0)
            score -= 520;
        if (earlyDamage >= me.hp && earlyDamage > 0)
            score -= 390;

        const emergencyContest = enemyOwns && ownerWinSec < 0.9 &&
            enteredAt < ownerWinSec && me.hp > damage &&
            effectiveHits * damage < me.hp;

        score -= Math.max(0, loss - saving) *
            (emergencyContest ? 0.66 : 1);

        if (incomingCount >= 2 && earlyHits >= 2)
            score -= earlyHits * 65;

        if (score > bestValue) {
            bestValue = score;
            bestMove = firstMove;
            bestTurn = firstTurn;
        }
    }

    // 根据本帧炮塔能够到达的角度核验实际弹道。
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

        if (along <= 0 || miss > hit * (q.face ? 0.68 : 0.90))
            return false;

        const front = along - Math.sqrt(Math.max(0,
            hit * hit - miss * miss));

        if (front > range) return false;

        if (q.face) {
            return clearBank(x, y, ux, uy, q.face,
                Math.max(front + 0.7, along - hit * 0.67));
        }

        cast(x, y, ux, uy, Math.max(muzzle, front + 0.9));
        return hitAxis === -1;
    }

    let fire = false;

    if (shot && cooldown <= dt * 1.05) {
        const delta = wrap(aimAngle - me.turretAngle);
        const reachable = me.turretAngle +
            clamp(delta, -turret * dt, turret * dt);
        const er = shot.f ? shot.f.er : rad;
        const accuracy = shot.hole ? 0.58 :
            shot.face ? 0.41 : shot.d < 110 ? 0.77 : 0.55;
        const tolerance = Math.asin(Math.min(0.95,
            (er + br) * accuracy / Math.max(1, shot.d)));

        if (Math.abs(delta) <= tolerance + turret * dt * 0.92) {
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

            if (fire && shot.f && !shot.f.inHill &&
                shot.d > 455 && shot.f.v > 32 &&
                foes.some(f => f.hd < hr + 55 && f.d < 240 &&
                    (!f.los || f.e.hp <= damage * 2)))
                fire = false;

            if (fire && shot.f && shot.d > 650 &&
                shot.f.v > 25 && shot.f.straight < 8 &&
                !shot.f.red) fire = false;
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

    // 交接确认以实际入圈为前提，紧急消息优先于重复集火。
    let say;
    const elapsedSay = tick - m.lastSay;

    function available(word, seconds) {
        return tick - (m.sent[word] ?? -10000) >= Math.ceil(seconds / dt);
    }

    const needSwap = active && low && allies.length > 0 &&
        !handoff && (inside || hDist <= hr + 27) &&
        !finish;

    const canAck = active && inside &&
        hDist <= hr - 5 && !low && m.needAck;
    const redDir = red ? direction(red) : "";
    const redId = red ? String(red.id) : "";
    const newTarget = red && m.lastSignalTarget !== redId;
    const newDirection = red && m.lastSignalDir !== redDir;

    if (active && elapsedSay >= Math.ceil(0.20 / dt)) {
        if (enemyOwns && available("断", 1.07)) {
            say = "断";
        } else if (canAck && available("到", 0.82)) {
            say = "到";
            m.needAck = false;
        } else if (needSwap && available("换", 1.05)) {
            say = "换";
            if (m.askAt < 0) m.askAt = tick;
        } else if (m.shiftPending && available("转", 2.0)) {
            say = "转";
            m.shiftPending = false;
        } else if (red && available("集", 0.58) &&
            (newTarget || (newDirection && available("集", 0.95)) ||
            available("集", 1.85))) {
            say = "集" + redDir;
            m.lastSignalTarget = redId;
            m.lastSignalDir = redDir;
        }
    }

    if (!red) {
        m.lastSignalTarget = "";
        m.lastSignalDir = "";
    }

    if (say) {
        m.sent[say.charAt(0)] = tick;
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