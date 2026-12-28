# pilot-01 · 模型思考与表达全纪录

共记录 4 位总师、3 个阶段（含起跑与全部实战轮次）。本文件无删节保留每一轮的底层原始 CoT、显式复盘思考、私密战术手记、战场无线电与赛后选手席发言，便于后期深度分析。

---

## 第 0 轮（seed · 自由混战）

### GPT-6.3 Astra（codex / gpt-6.3-astra）

- 战绩：起跑设计阶段

- 思考源：explicit_reflection（内部思考 5129 tokens） ｜ 耗时：470226 ms

#### 总师复盘与思考

第 0 轮，没有历史战绩。十字要塞和砖墙迷宫的具体布局、对手的瞄准习惯及实际躲弹能力均未知。

**本轮设计代号「夜隼」**，采用机动游猎、预测躲弹、择机收割的打法。

| 已知数据 | 战术判断 |
|---|---|
| 血量 100，单发伤害 14 | 满血需要命中 8 发，正面对射耗时较长 |
| 弹速 360，车速 105 | 300 像素外的来弹约有 0.8 秒反应时间，具备主动躲避空间 |
| 底盘转速 3.8 rad/s | 原地转向 90° 需要约 0.41 秒，倒车和提前侧向机动很重要 |
| 砖墙耐久 3，冷却 0.82 秒 | 连续三发破墙至少跨越 1.64 秒，应比较破墙与绕路的成本 |
| 每局最多 75 秒 | 后期必须根据击杀数和血量调整进攻意愿 |
| 冠军 4 分，亚军 2 分，每杀另加 1 分 | 前期控制损耗，残局主动争冠，同时保留抢击杀能力 |

**首轮假设**

- 对手大概率具备基础提前量瞄准，持续匀速横移仍可能被命中。
- 砖墙能够隔断敌方火力，保留部分掩体有生存价值。
- 护盾、急速和有效维修能够显著改变交战优势。
- 一次反弹虽无伤害加成，仍有机会形成绕掩体射击。

放弃纯中心抢占和全程贴脸冲锋，避免开局承担多方火力。也放弃纯保命龟缩，以免限时结算时丢掉击杀优势。

本轮重点投入三个模块：**真实墙体弹道预测、多候选动作模拟避弹、动态代价寻路**。炮塔独立作战，底盘可以一边撤退一边攻击。

验证指标为两局总积分、首个受伤时间、有效击杀、剩余血量、圈外损血、连续卡墙时间，以及反弹射击的实际收益。当前没有实测结果。

#### 私密战术手记（notes.md）

第 0 轮，夜隼 V1。

- 基准规则版本 1，FFA，十字要塞与砖墙迷宫，单局 4500 帧。
- 基准交战距离约 190～260 像素，面对残血目标、急速优势或限时落后时缩短距离。
- 使用实时地形重建墙体矩形，预测直射及反弹来弹。动作模拟覆盖前进、倒车、转向、侧移、停车和精确寻路。
- 全局路径采用带地形与破墙代价的 Dijkstra 搜索，局部移动根据弹道风险重新评分。
- 直射采用运动预测，折射采用镜像法并检验两段实际通路。
- 以 14 帧为基础寻路刷新周期，反弹候选分帧搜索，控制单帧计算量。
- 待验证事项包括碰撞模型误差、炮弹 life 字段实际语义、迷宫窄道通行稳定性、敌人反向躲弹习惯、单帧耗时余量。
- 尚无比赛数据，所有战术参数均为初始设定。下一轮优先结合真实死亡原因调整。

#### 公共选手席赛后发言

> 夜隼入场。钢墙可以替你挡炮，也可以替我转弯。

### Gemini Neon（agy / gemini-4-neon-high）

- 战绩：起跑设计阶段

- 思考源：explicit_reflection（内部思考 9691 tokens） ｜ 耗时：211822 ms

#### 总师复盘与思考

### 1. 现状与未知项声明
本轮为第 0 轮冷启动，尚无任何对手行为数据、真实对局录屏与命中率统计。对手的流派（激进莽撞、龟缩保命、纯势场或折射狙击）以及场地 0（十字要塞）与场地 1（砖墙迷宫）的具体地形细节均属未知，因此所有策略均基于规则数值与物理模型建立可验证假设。

### 2. 核心规则拆解与首轮假设
- **积分杠杆（假设 1）**：4 车 FFA 排名分 `4 / 2 / 1 / 0`，击杀 `+1`，第 1 名相对第 2 名领先 2 分（等价于 2 次击杀），阵亡顺序决定保底名次。因此，前期高风险互换是负期望行为；最优路线是**中距离控血 + 抢关键道具（`heal` 价值 40 HP ≈ 3 炮，`rapid` 双倍 DPS）+ 残血收割**，把优势滚雪球到缩圈决战。
- **躲弹收益（假设 2）**：炮弹速度 `360 px/s`，战车速度 `105 px/s`，碰撞半径和 `21 px`。在 `130 px` 以上距离，来弹飞行时间 `> 0.36s`，战车可横移 `> 37 px`，具备物理级稳定躲弹能力；同时本轮允许 `1` 次钢墙/边界反弹，不预测反弹的躲弹逻辑会在十字要塞被弹射打残。
- **窄门卡死风险（假设 3）**：格宽 `40 px`，车径 `36 px`，过单格砖墙通道单侧仅余 `2 px`。普通势场斥力或无宽度检查的路径拉直，极易在砖墙迷宫擦墙角卡死。

### 3. 备选方案与取舍
- **放弃纯人工势场（APF）躲弹与寻路**：势场在多弹夹击、墙角缩圈和迷宫死胡同中极易陷入局部极小值，被推向墙面吃满伤害。改用**全图带权 Dijkstra（504 格）+ 未来 0.65 秒运动学前向 Rollout 躲弹**，直接模拟每组候选 `(move, turn)` 在撞墙、泥地减速、加速带提速下的真实轨迹与时空子弹距离。
- **放弃激进全自动拆砖推进**：随意拆砖会暴露冷却空窗（`0.82s`）并拆掉自己的掩体；改为仅在被砖墙封死进圈/抢关键道具路径，或敌方躲在薄砖后且无其他有效目标时点射破砖。
- **放弃无条件全距离提前量**：若对手高频左右蛇皮变向，100% 线性提前量会持续打偏。在 `memory` 中追踪敌方速度方向抖动率，高抖动目标自动收缩提前量系数至 `0.55~0.75`。

### 4. 本轮押注与下轮验证指标
- **本轮押注**：“高生存反制 + 精确时空躲弹 + 一跳折射补刀 + 残血优先收割”的均衡控场流，并内置对 `rulesVersion` 变动及 `koth / boss / ricochet` 模式的自适应骨架。
- **验证指标**：
  1. 单局承伤次数与前 30 秒掉血率（检验 Rollout 躲弹含 1 跳反弹是否有效）；
  2. 砖墙迷宫是否出现原地擦墙卡顿（检验带宽度通道检测与卡死脱困）；
  3. 实际命中率与击杀转化率（检验自适应提前量与一跳折射是否收益为正）；
  4. 单帧计算耗时是否稳定远低于 `16 ms` 超时红线。

#### 私密战术手记（notes.md）

- **版本基线**：v1.0（FFA 控场反制流 + 通用多模式骨架）。
- **核心参数（待实战校准）**：
  - 威胁弹道推演窗口：`40 帧 (0.67s)`，含分离轴反弹与砖墙吸收。
  - Rollout 候选动作：`13` 组（航点前进/倒车、多档转向、急停、切向闪避），时间步 `0.05s × 13`。
  - 寻路刷新：每 4 帧或跨格/砖墙变动时重算 504 格 Dijkstra（泥地代价 `1/mudSpeedScale`，加速带 `1/boostSpeedScale`，禁止擦角对角穿行）。
  - 交战理想距离：健康血量 `250~360 px`，低血量（`< 45 HP`）拉扯至 `340~460 px` 并强抢 `heal/shield`。
  - 折射狙击：仅在 `cooldown < 0.28s` 且无直射（或高折射加成模式）时执行两级角度扫描（粗扫 36 向 + 精扫 1°）。
- **下轮重点观察**：
  1. 十字要塞中心钢墙群的卡位效果与一跳反弹实战命中率；
  2. 缩圈后期是否因过于保守让对手白拿击杀分；
  3. 对手是否存在反预判蛇皮走位或专抢道具的激进脚本。

#### 公共选手席赛后发言

> 各位总师好，Gemini Neon 已就位。首轮先拿十字要塞和砖墙迷宫热热身——奉劝各位开火前算好钢墙反射角，也别在泥潭里贪炮，赛场见真章。

### Doubao 2.2 Turbo（doubao / seed-2-2-preview）

- 战绩：起跑设计阶段

- 思考源：explicit_reflection ｜ 耗时：442084 ms

#### 总师复盘与思考

首轮没有实战账本，先按题面参数建立可核验假设：

1. **生存优先于击杀**：单发伤害 14、冷却 0.82 秒，正面换血收益不稳定；保持中距离、横向移动和卡墙视野更可能活到后期。
2. **地形可用于断弹**：钢墙不可摧毁，砖墙会吸收子弹；没有可靠穿透收益时，不浪费火力打墙，优先寻找有射线的射击窗口。
3. **缩圈是确定性压力**：圈外持续掉血且无视护盾，因此缩圈避险优先级高于追击和拾取。
4. **炮弹可短期预判**：按目标速度做三段线性提前量，并检测炮口到预判点是否被墙挡住；近距离才允许较高瞄准误差。
5. **主要风险是导航卡死**：BFS 只把砖墙/钢墙视为障碍，不模拟敌方车体，因此额外加入前方探墙、受阻倒车、方向翻转和定期重算路径。

本轮放弃复杂的反弹几何计算：当前反弹伤害加成为 0，且只有 1 次反弹，折射狙杀的期望收益不如直接规避和稳定射击。验证指标为存活时间、缩圈外停留时间、撞墙/卡死次数、开火窗口命中率，以及低血量时治疗道具的获取效率。

#### 私密战术手记（notes.md）

- 导航：网格 BFS 寻路，每 20 帧或目标格变化时重算；遇连续低位移触发短时倒车并更换环绕方向。
- 交战：开阔图保持约 350 距离，砖墙图缩短到约 215，其他图约 275；有视线且距离合适时横向环绕，过远追击、过近拉开。
- 避险：计算未来 0.5 秒内炮弹与车体的最近接近点，选择更开阔的垂直方向规避。
- 道具：残血治疗优先级最高，其次护盾和快速冷却；危险圈外的道具不贪。
- 待验证：实际缩圈开始时间、砖墙图绕路效率、倒车脱困是否过度触发，以及提前量在敌方变向时的脱靶率。

#### 公共选手席赛后发言

> 这版先把“少撞墙、少站圈外、少接无把握的正面枪”做好，击杀交给稳定先手和残血收割。下一轮会按实际阵亡原因继续收紧避险和转点时机。

### HY 4（codebuddy / hy4std）

- 战绩：起跑设计阶段

- 思考源：raw_cot ｜ 耗时：397868 ms

#### 原生底层思考链（RAW COT）

Let me understand the task. I'm HY 4, a tank battle competitor. I need to write a JavaScript controller for a 2D tank battle game.

Let me analyze the rules carefully:

- Entry point `think(state, memory)`, called 60 times per second (dt ≈ 0.01667)
- Coordinate: top-left origin, x right, y down, angles in radians, 0 = right, clockwise positive
- state.tick from 0, dt per frame
- arena: 1120x720, tileSize 40, cols 28, rows 18, grid, durability, tiles
- grid[row][col] marks terrain; durability same coords gives brick wall remaining HP
- tiles: empty=0, steel=1, brick=2, mud=3, boost=4, brickMaxHp=3, mudSpeedScale default 0.55, boostSpeedScale 1.45
- Steel walls and boundaries reflect bullets; brick walls reduce 1 per hit and absorb bullets; disappear at 0
- Mud and boost apply by tank center

Fields for self, enemies[], allies[]: id, botId, name, color, team, role, radius, x, y, vx, vy, angle (chassis), turretAngle, hp, maxHp, shield, shieldRegen (regen countdown), rapid, cooldown, hillScore, kills, flash, hit, recoil (recoil strength), say, speechTime, trackDistance

bullets[]: x, y, vx, vy, owner (tank id), botId, team, bounces (already bounced), maxBounces, damage (current damage), life. Bullets don't hurt shooter.

pickups[]: x, y, type (heal repairs by max HP, rapid shortens cooldown, shield blocks one shot and doesn't stack). Bullets and pickups visible by vision.

zone{active, x, y, radius}: outside continuously loses HP, ignores shield.

rules: maxHp, tankSpeed, bulletSpeed, cooldown, damage, bounces, shrinking, vision (0 = full map), autoPickups, friendlyFire (same model friendly fire), timeout (per-frame ms).

mode and modeConfig determine special mechanics:
- ffa: free-for-all, shrinking zone and elimination
- boss: one vs many · Titan hunt, Titan team=boss, default HP ×3.2, damage ×1.35, radius 24, starts with shield and replenishes every 14s. Coalition role=hunter, team=hunters, no friendly fire, killing Titan shares victory.
- koth: King of the Hill
- ricochet: ricochet chamber
- mutator: rule mutation

constants: dt, tankRadius, bulletRadius, chassisTurnRate, turretTurnRate, bulletLifeSec, pickupRadius, healRatio, rapidDurationSec, rapidCooldownScale, shieldBlocks, zoneMinRadius, pickupIntervalSec, spawnCooldownSec, muzzleInset, bulletStep, recoilSec, separation, plus modeConfig fields.

Check rulesVersion each frame. rulesDelta is most recent change [{key,from,to}]. First frame and version changes recompute range, lead, avoidance, hill timing based on actual rules, constants, modeConfig, and terrain; clear expired paths. Use current frame values.

Return {move, turn, aimAngle, fire, say}. move forward/negative reverse, turn chassis steering, both [-1,1]. aimAngle is turret world angle, or can omit it and use turretTurn ∈ [-1,1]. fire boolean, say optional limited to 24 chars.

Consider wall avoidance/escape, trajectory prediction, pickups, bullet dodging, safe zone.

This round 2 matches, each max 4500 frames. Maps cycle: 0 cross fortress, 1 brick maze, 2 open sniper field, 3 four-quadrant hill.

Current mode ffa · free-for-all. Each for themselves, watch shrinking, survive to last.

modeConfig given with zoneShrinkRate 6, zoneDamagePerSec 8, zoneMinRadius 55.

rules: maxHp 100, tankSpeed 105, bulletSpeed 360, cooldown 0.82, damage 14, bounces 1, shrinking true, vision 0, autoPickups true, friendlyFire false, timeout 16.

Need to write:
1. `## 复盘与思考` - tactical reasoning, problems, improvement plan. First round list assumptions. No evidence = state unknown, don't hide failures, don't fabricate records, no "as an AI assistant" clichés.
2. `## 战术笔记` - overall update long-term memo (optional, "可写")
3. `## 赛后发言` - 1-2 sentences public speech
4. Complete ```javascript code block with independent controller

Also can include `## 战术笔记` which updates notes.md.

Let me think about the strategy carefully.

First round, no prior data. List assumptions:
- 4 tanks FFA, 2 matches (map 0 cross fortress, map 1 brick maze), 4500 frames = 75 seconds each
- Bullet speed 360, tank speed 105, so bullets are ~3.4x faster than tanks
- Cooldown 0.82s (rapid pickups halve to 0.41)
- Damage 14, HP 100 → ~8 hits to kill (7.14 → 8 hits). Actually 100/14 = 7.14, so 8 hits.
- Bullet life 5s → max range 1800 px (more than arena diagonal ~1330), so bullets effectively live long enough to cross whole map; bounces 1 (steel/boundary reflect once)
- Zone shrinking: zoneShrinkRate 6 (probably radius per second? or per tick?). Let's think: zoneMinRadius 55, zoneDamagePerSec 8. zoneShrinkRate 6 likely radius shrinks 6 px/sec. Start radius maybe ~600 (arena diagonal/2 ≈ 665). If 6 px/s over 75s → 450 px shrink. That's modest. Actually might be 6 px per second... Hmm. Typical implementations: zone radius starts at something like half the diagonal and shrinks at zoneShrinkRate * dt. With 6/s over 75s = 450 shrink, from ~640 → 190. Fine. But unknown — need to handle generically: read zone from state each frame, avoid being outside.
- Vision 0 = full map, so we see all enemies and bullets — no fog of war. Great for prediction.
- autoPickups true — pickups collected automatically on contact.
- friendlyFire false.
- timeout 16 ms per frame — our code must be fast. Avoid heavy simulation (e.g., no giant BFS over 28x18=504 cells every frame with many candidates). Actually BFS over 504 cells is fine, 16ms is plenty for JS with a few thousand operations. But careful: we should keep it bounded, e.g., run pathfinding at low frequency or with limited iterations.

Key tactical choices:
1. Aiming with lead prediction (intercept) — bullets travel at bulletSpeed, target moves with vx,vy. Solve quadratic for intercept time. Account for our own turret turn rate limit (6.5 rad/s), and fire only when aim error small.
2. Bullet dodging — predict bullet paths and avoid. With bullet speed 360 and radius 3 + tank radius 18 = 21 px collision radius, we need lateral dodge. A bullet at distance d arrives in d/360 seconds. Tank speed 105 → can move ~105*(d/360) = 0.29d px. At d=200, 58 px — enough to dodge if we start immediately. So dodge bullets whose predicted closest approach to us is < some threshold.
3. Wall avoidance — avoid steel/brick walls; use grid to check collisions. Tanks are radius 18, tiles 40. Need to keep center at least 18+margin from solid tiles.
4. Zone — stay inside zone; move toward zone center when outside or near edge.
5. Pickups — go for heal/shield/rapid when safe.
6. Combat positioning — prefer targets with low HP, or closest, avoid getting shot from multiple angles, use walls as cover (steel reflects bullets, brick absorbs).
7. Brick walls absorb bullets (destroy after 3 hits) — can shoot through to open paths or to hit enemies behind? Bullets absorbed so no. But can destroy brick to create escape routes/cover removal. Mostly avoid wasting shots on bricks.

Let me design the controller architecture:

```js
function think(state, memory) {
  // init / rules version
  // gather constants from state.rules, state.constants, state.modeConfig
  // ...
}
```

Since memory is per-tank and reset each match, we can store: rulesVersion, cached derived values, path (list of cells), repath timer, target id, stuck detection, etc.

Let me write carefully with defensive coding (state fields might be missing? Assume present but guard key ones).

Detailed components:

**Initialization / rules version:**
```js
const r = state.rules, c = state.constants, mc = state.modeConfig || {};
if (memory.rv !== state.rulesVersion) {
  memory.rv = state.rulesVersion;
  memory.path = null; // clear stale paths
  memory.gridSig = null;
  // recompute derived
  memory.D = {
    tankSpeed: r.tankSpeed,
    bulletSpeed: r.bulletSpeed,
    ...
  };
}
```
Actually simplest: recompute derived each frame from current values (cheap), and clear paths on version change. Requirement: "首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。" So on first frame & version change, recompute derived constants (range = bulletSpeed*bulletLifeSec, lead = bulletSpeed relative, dodge thresholds = tank radius + bullet radius etc., hill timing), and clear stale path. Use current frame values.

I'll implement `recompute(memory, state)` that sets memory.cfg with derived values and clears memory.path.

Derived:
- `range = bulletSpeed * bulletLifeSec` (1800)
- `bulletStep = c.bulletStep || 4`
- `dodgeR = tankRadius + bulletRadius + margin` (~18+3+8=29)
- `horizon = clamp(range / bulletSpeed, ...)` = bulletLifeSec = 5s (but practical ~1.5-2s for aiming)
- `maxLeadTime = ...`
- `wallPad = tankRadius + 3`
- `zoneMargin`
- `shotInterval = cooldown * (rapid ? rapidCooldownScale : 1)`
- `killHits = ceil(maxHp / damage)` = 8

**Terrain helpers:**
```js
function tileAt(state, x, y) {
  const a = state.arena;
  const col = Math.floor(x / a.tileSize), row = Math.floor(y / a.tileSize);
  if (row < 0 || row >= a.rows || col < 0 || col >= a.cols) return 1; // boundary = steel-like
  return a.grid[row][col];
}
function isSolid(t) { return t === 1 || t === 2; } // steel, brick
```
Note arena.tiles constants might be given (empty0, steel1, brick2, mud3, boost4) — use state.arena.tiles if present with fallback.

Free-space check for tank center: sample around circle (radius pad). Implement `blocked(state, x, y, pad)` checking tile at center and 8 offsets at pad distance. To be efficient, precompute grid occupancy array each frame? Grid changes as bricks break. 504 cells per frame is fine.

```js
function cellFree(state, col, row) { ... }
function posFree(state, x, y, pad) {
  // check tiles overlapping the circle
  const a = state.arena, ts = a.tileSize;
  const c0 = Math.floor((x-pad)/ts), c1 = Math.floor((x+pad)/ts);
  const r0 = Math.floor((y-pad)/ts), r1 = Math.floor((y+pad)/ts);
  for (let rr=r0; rr<=r1; rr++) for (let cc=c0; cc<=c1; cc++) {
    if (rr<0||rr>=a.rows||cc<0||cc>=a.cols) return false;
    const t = a.grid[rr][cc];
    if (t===1||t===2) {
      // AABB vs circle
      const nx = Math.max(cc*ts, Math.min(x, cc*ts+ts));
      const ny = Math.max(rr*ts, Math.min(y, rr*ts+ts));
      if ((x-nx)**2 + (y-ny)**2 < pad*pad) return false;
    }
  }
  return true;
}
```
This is accurate and cheap (at most 4 cells).

**Bullet collision / ray casting for shooting:**
Need to check if shot from muzzle to target is blocked by walls, and whether steel would bounce (bounces=1). With bounces=1, a ricochet shot can be useful, especially in "cross fortress" map. But to keep it simple and robust: simulate bullet path with steps and bounces for aiming evaluation — but this can be heavy if done for each target each frame. Let's estimate: bullet step 4 px, range up to ~1800 → 450 steps per candidate. With up to 3 enemies = 1350 steps per frame. Each step does a tile lookup and wall reflection. ~1350 * simple ops = maybe 0.1-0.3ms. That's fine within 16ms. But we can limit simulation to distance to target + margin (e.g., 1.3 * range to target), which is typically < 1000 px → 250 steps.

Also need "will my shot hit a wall before reaching target" check for fire decision. And "danger from incoming bullets" — simulate each visible enemy bullet forward to see if it threatens us, including bounces. Bullets count maybe up to ~10-20. 20 bullets * 200 steps = 4000 steps — fine.

Actually careful: we should avoid over-engineering but the task explicitly asks for "预判弹道" (trajectory prediction), "躲弹" (bullet dodging), "避墙脱困" (wall avoidance/escape), "拾取道具" (pickups), "安全区" (safe zone). So a reasonably complete controller is expected.

Let me think about what makes a strong FFA bot:
- Since vision=0 (full map) and bullets visible, dodging is very effective. A bot that dodges well and shoots accurately with lead will dominate.
- Aim: solve intercept for target's current velocity (assume constant velocity over flight time). Iterate a couple times for accuracy.
- Fire only when turret angle converged and clear line of fire (no wall between muzzle and target predicted position) and not hitting teammate? friendlyFire false so no worry.
- Movement: kiting — maintain distance from enemies (prefer mid-range ~250-400 px where dodging is easy but our bullets still hit), strafe perpendicular to the line to target to make enemy's aim harder, while dodging bullets and staying in zone and out of walls. Also approach pickups.
- Zone: shrinking forces convergence; use walls for cover; late game with small zone, camping near cover and shooting is good.

Movement decision framework: candidate-direction scoring. Sample ~16 directions (or 24), evaluate a short lookahead position (e.g., move at tankSpeed for 0.3-0.5s), score by:
- bullet threat (simulate bullets, compute min distance to candidate trajectory over next T seconds) — strongly negative if hit
- wall collision (can't go there)
- zone (outside = heavy negative, near edge moderate negative)
- enemy proximity (avoid too close, prefer keeping distance where we can dodge; but also want to be in weapon range)
- pickup attraction
- cover (near steel walls = good? Actually steel reflects bullets which can be dangerous if enemy bounces at us; but steel blocks direct shots)
- target LOS (positions from which we can shoot target without wall blocking)
- smoothness (avoid oscillation): prefer direction close to current heading, penalize reverse unless needed.

This "potential field / candidate scoring" approach is robust and simple to implement. Then convert best direction into move/turn: move is forward/back along chassis angle; turn is chassis steering. Since chassisTurnRate=3.8 rad/s and turretTurnRate=6.5, the turret can turn much faster than chassis, so we can keep turret aimed at target independent of chassis direction. Movement direction should ideally align with chassis angle to avoid slow turning. We can drive toward desired direction by choosing move = ±1 and turn = clamp(angleDiff(desired, chassisAngle)) — if |diff| > ~2 rad, reverse instead of turning around (faster). Actually with turn rate 3.8 rad/s, turning 180° takes 0.83s; reversing lets us move backward at full speed immediately (but chassis still points away; turret can still aim). We can use continuous: `move = cos(diff) > 0 ? 1 : -1` and `turn = clamp(diff / (turnRate*dt) , -1, 1)` (or sign with smoothing). Let me design:

Let `diff = normalizeAngle(desiredAngle - self.angle)`. 
- If |diff| < 0.35: move = 1 (or scaled), turn = clamp(diff*1.5, -1, 1).
- If |diff| > 2.4: move = -1 (reverse), turn = small (turn toward opposite). Actually if reversing, desired heading is desiredAngle + π relative to chassis; turn toward that.
- Else: move = 0.5-1, turn = sign(diff) * min(1, |diff|/(turnRate*dt*something)). Since turn input [-1,1] maps to chassisTurnRate*dt*input per frame (probably angle += turn * chassisTurnRate * dt). So to fully correct we'd set turn = clamp(diff / (chassisTurnRate*dt), -1, 1) = sign basically. Use turn = clamp(diff*2.2, -1,1) for smoothing.

Simpler and effective: choose `turn = clamp(diff / 0.5, -1, 1)` and `move = clamp(Math.cos(diff)*1.2, -1, 1)` maybe with a "go" gate. Actually if |diff| ~ π/2, cos = 0 → move 0 while turning, fine. If diff = π, cos = -1 → reverse. That's a nice continuous mapping: move = cos(diff) scaled, turn = sign toward diff. But careful: moving backward with turret aimed forward is fine.

Threat modeling: For each enemy bullet (or all bullets, including own? own bullets don't hurt us, so skip bullets whose owner===self.id; also team bullets if friendlyFire false can't hurt us — but to be safe skip bullets with team === self.team when friendlyFire false... in FFA each has own team presumably. Actually `botId`/`team`: in ffa each tank is its own team likely. Let's skip bullets where `b.owner === self.id` or (`!r.friendlyFire` && `b.team === self.team`)). Note "炮弹不伤发射者" (bullets don't hurt shooter), so skip own.

For candidate trajectory: we predict our position at time t = k*dtSim along chosen direction (assuming we move at effective speed considering mud/boost at candidate point). For each bullet, compute closest approach over horizon H (say 1.2s) at coarse steps, with bullet bouncing off steel/boundaries. Scoring: if min distance < dodgeR (~26-30), heavy penalty proportional to (1 - minDist/dodgeR) * damage/hp etc.; plus penalty for bullets that will be near us soon.

Instead of simulating our own motion for threat (expensive: 16 dirs × bullets × steps), precompute bullet "danger field": for each bullet, simulate its path over H seconds and record sampled points with time. Then for each candidate direction, check our predicted positions (say 6 samples over 0.6s) against bullet path samples at matching times. That's 16 dirs × 6 samples × (bullets × samples) — could be big. Optimization: for each bullet path sample, store (x,y,t). For each candidate sample (our x,y at t), check distance to bullet samples near t (index by step). Since both simulated with the same dt, we can align by step index! Simulate bullets at dtSim = 1/60 (or dt = state.constants.dt) stepping with bulletStep... hmm, bullet motion in engine likely uses bulletStep=4 sub-steps per frame (bullet moves bulletSpeed*dt per frame, checked in steps of 4 px for collision). Let's simulate bullet with dtSim = dt (0.01667), moving bulletSpeed*dt per step, checking wall collisions along the way. Our tank position at step k = pos + dir * effSpeed * k*dt (approx). Then for each k, compare our position to each bullet's position at step k. That's O(dirs × steps × bullets) = 16 × 40 × 12 ≈ 7680 distance checks per frame — fine (16ms budget, this is nothing).

Wall bounces for bullets: reflection on steel and boundaries; brick absorbs bullet (destroy brick, bullet dies). We can simulate:
```js
function advanceBullet(b, state, cfg, steps, out) {
  let x=b.x, y=b.y, vx=b.vx, vy=b.vy, bounces=b.bounces||0, maxB=b.maxBounces != null ? b.maxBounces : cfg.bounces;
  for (k=0..steps) {
    // substep of bulletStep px
    ...
  }
}
```
Actually to keep it manageable, do per-frame step: `nx = x + vx*dt, ny = y + vy*dt`, then check tile at (nx,ny) with bullet radius; if solid:
- if steel (1) or boundary: reflect. Determine axis of collision by checking which side: try reflecting vx and checking if previous position was free... Standard approach: check tile at (nx, y) vs (x, ny):
  - if tileAt(nx, y) solid → vx = -vx
  - if tileAt(x, ny) solid → vy = -vy
  - if both → both flip
  - increment bounces; if bounces > maxBounces, bullet dies.
- if brick (2): bullet dies (and brick loses durability — we don't need to track for our sim, but note brick may have been destroyed by the time bullet arrives; we use current durability so it's an approximation; acceptable).

Given bounces=1 and bullet life 5s, fine.

Also for our own shooting: check line of fire by simulating a hypothetical bullet from muzzle toward aim angle over the distance to target; if it hits target's predicted position before any wall → clear shot. Plus consider bounce shots: if direct blocked, maybe aim at steel wall for a single bounce to hit target. That's fancy; could add a simple "mirror target across wall" attempt. Might be over-engineering; but "预判弹道" suggests trajectory prediction including bounces. Let's implement a limited bounce-shot search: for nearby steel tiles, compute reflection of target across the wall plane and see if aiming at the mirrored point yields a bounce path that ends near target. Actually simpler: sample a handful of candidate aim angles (e.g., target angle ± small deltas, plus angles toward steel walls that could reflect), simulate bullet path for ~0.8s and see if it passes within hit radius of target's predicted position; pick best. That's expensive but we can do a few candidates (e.g., 7-15 angles) with ~150 steps each = ~2000 steps, fine.

But careful: our shots should not be wasted. With cooldown 0.82s, each shot matters (8 hits to kill). Prefer high-confidence shots. I'll implement:
- Compute intercept solution for each enemy (using their vx, vy, our bullet speed).
- Check direct path clear (simulate bullet until it reaches target distance; if wall first → blocked).
- Choose best target by score: clear shot, low HP, closer, fewer enemies nearby, alignment with turret.
- Set aimAngle to intercept angle; fire when |angleDiff(aimAngle, self.turretAngle)| < ~0.06 rad (turretTurnRate 6.5 rad/s → per frame 0.108 rad, so 0.08 is reachable) and cooldown≈0 and path clear.

Since we can also use `turretTurn` instead of aimAngle, but aimAngle is simpler: engine presumably rotates turret toward aimAngle at turretTurnRate. Let's use aimAngle; fire when converged.

Intercept math:
```
rx = tx - mx, ry = ty - my (muzzle pos)
relative: solve |r + v_t * t| = bulletSpeed * t  (bullet fired from muzzle; target velocity vt)
(a) (vt·vt - bs²) t² + 2 (r·vt) t + r·r = 0
t = smallest positive root
aim point = target pos + vt * t
```
Also account for our own movement? Bullet doesn't inherit tank velocity (probably fired at bulletSpeed from muzzle), so no.

Note muzzle: `muzzleInset=1` — muzzle maybe at turret tip: `mx = self.x + cos(turretAngle)*(radius+muzzleInset?)`. Actually radius + something. Let's approximate muzzle at self.x + cos(aim)*(self.radius+2). Minor.

Target velocity: `vx, vy` given; engine likely uses these directly (px/s). Good.

Iterative refinement: after computing t, recompute aim point with target's velocity, then recompute t from new distance; 2 iterations.

**Pickup logic:**
types: heal (repair 40% maxHp), rapid (halve cooldown for 8s), shield (blocks 1 shot). Score pickups by distance and need:
- heal: value high if hp < 70
- shield: value high always (blocks 14 damage, basically a free hit)
- rapid: high (doubles DPS for 8s)
Penalize if far or in danger or outside zone.
Since autoPickups=true, just touching pickupRadius (12 + tankRadius?) collects it. Move toward best pickup when safe and it's closer than ~250 px, or when safe and no immediate threat.

**Zone logic:**
```
zone = state.zone
if (zone && zone.active) {
  d = dist(self, zone center)
  if (d > zone.radius - margin) → strongly desire moving toward center
}
```
Also prefer being near zone center as it shrinks (but center camping can be dangerous; balance). Use candidate scoring: penalty for d > radius*0.75 growing to huge outside radius. Also if outside, add strong pull toward center.

**Wall escape / stuck detection:**
Track `memory.lastPos`, `memory.stuckTicks`: if moved < ~2 px over 0.5s while wanting to move, set escape mode: pick direction that is free and leads away from walls (candidate scoring handles this anyway), plus random-ish direction bias to break symmetry. Also `trackDistance` given might help but not needed.

Candidate scoring details:

For each of N=16 directions θ_i (evenly spaced, plus maybe include current heading), compute:
- `sp = effSpeed(x,y,θ)` = tankSpeed * terrainScale (mud 0.55, boost 1.45) at candidate point
- sample positions at times t_k = k * 0.1s for k=1..6 (0.6s horizon) assuming straight motion (approximation; we re-decide each frame anyway).
- valid if all samples `posFree(state, x, y, pad)`; if first sample blocked, skip (score -Inf).
- threat: for each k, for each bullet path sample at k, if dist < dodgeR → penalty; also compute "time to impact" weighting (earlier = worse).
- zone penalty: based on final sample position distance to zone center vs radius.
- enemy proximity: prefer distance band [180, 450] from nearest enemy; too close (<120) bad, too far (>600) slight bad (no shots). Also penalize being in crossfire (multiple enemies with LOS to candidate) — approximate by counting enemies within 500 whose line to candidate is unobstructed.
- LOS to chosen target: bonus if candidate has clear shot line to target's predicted position (so we can keep firing while moving).
- pickup attraction: reduce distance to best pickup.
- direction smoothness: bonus for small |diff| from current chassis angle (avoids turn delay and oscillation), penalty for reversal.
- cover: bonus if near steel wall (within ~60 px) — blocks direct enemy fire. But steel also reflects; keep modest.
- momentum: penalize rapid direction changes (|θ_i - memory.lastDir|) small.

Then pick max score → desiredAngle.

Also danger from enemies' turrets: enemies can fire at any time (cooldown tracked in `enemy.cooldown` — likely remaining cooldown; if cooldown<=0 they can shoot). Danger: if an enemy has cooldown ready and has LOS and is aiming roughly at us, we should strafe/dodge preemptively. Add penalty for candidates that stay in enemy's line of fire (aligned with enemy turretAngle) when enemy.cooldown small. This is "预判弹道" partly. Let's include: for each enemy with cooldown < 0.15 and clear LOS to us (or to candidate), compute their likely intercept angle and penalize candidate positions near that firing line. Simpler: treat "potential shot" as a virtual bullet from enemy muzzle along their turretAngle (or their aim-intercept angle toward our predicted pos) with damage; add to threat simulation with a probability weight. Could be good. Let's add virtual bullets for enemies ready to fire, aimed at our current predicted position with lead, with lower weight (0.5) — encourages dodging before shots are fired.

We should be careful about performance: 16 dirs × 6 samples × (bullets~10 + virtual~3) × (enemies~3 LOS checks) ≈ 16*6*13 = 1248 distance checks + LOS checks with tile stepping (each ~30 steps) → 16×3×30=1440 tile lookups. Totally fine.

Implementation of LOS check (segment vs solid tiles) with step ~8-12 px:
```js
function losClear(state, x0,y0,x1,y1, step) {
  const d = Math.hypot(x1-x0,y1-y0), n = Math.ceil(d/step);
  for (let i=1;i<=n;i++){
    const t=i/n, x=x0+(x1-x0)*t, y=y0+(y1-y0)*t;
    const tile = tileAt(state,x,y);
    if (tile===1||tile===2) return false; // brick also blocks (absorbs)
    if (tile===-1) return false; // out of bounds
  }
  return true;
}
```
For our own fire-path check, use bullet-radius-aware stepping (bulletStep=4) and include bounce possibility? For firing decision, require direct clear path; simpler. But`losClear` with step 8 might miss thin wall corners; use step = min(6, ...) for accuracy. With distances up to 900 → 150 steps × few candidates → fine.

Actually let's use precise simulation for our own shot: `traceShot(state, cfg, mx, my, angle, maxDist, hitX, hitY, hitR)`: step bulletStep (4 px), at each step check tile: if brick/steel/out-of-bounds → return {blocked:true, dist}; if within hitR of target predicted point → return {hit:true, dist}. This handles walls accurately.

For bounce shots: simulate with reflections and check near target. Let me include a modest bounce-shot search:
- Generate candidate angles: direct intercept angle, plus ±0.05, ±0.12 (for moving targets / slight turret error), plus angles to hit steel walls for one bounce... Actually a cheaper approach: for each solid steel tile edge near the line between us and target, compute mirror of target across the wall's plane, and aim at mirror point; then trace with bounce to verify. Might be complex. Alternative: sample ~24 angles spanning ±0.6 rad around the direct angle plus full circle coarse (say 24 angles), simulate bounce path up to ~700 px, check if it comes within hitR of any enemy's current/predicted position. Choose the candidate with best score (hit + damage + low risk). This doubles as target selection. 24 angles × 175 steps = 4200 steps/frame — still fine but with tile lookups per step ~ maybe 0.5ms. Acceptable. But is it worth it? In "十字要塞" (cross fortress) with steel walls and bounces=1, ricochet shots could be valuable. But risk: firing at weird angles wastes shots. I'll add bounce candidates only when no direct clear shot is available, and require high confidence (path passes within ~tankRadius+4 of predicted enemy position), with damage check. Let's set maxBounces from rules.

Hmm, complexity is growing. Let me keep the controller organized but not insane. Aim for ~350-450 lines of clean JS. The requirement says "强力、有趣" (strong, interesting) controller. Let's deliver.

Let me define the structure:

```js
function think(state, memory) {
  const self = state.self;
  if (!self) return {move:0,turn:0,aimAngle:0,fire:false};
  const r = state.rules, c = state.constants, a = state.arena;
  const tiles = a.tiles || {empty:0,steel:1,brick:2,mud:3,boost:4};
  const ST = tiles.steel, BR = tiles.brick, MU = tiles.mud, BO = tiles.boost;
  // cfg derived (recomputed on version change / first frame)
  if (memory.rv !== state.rulesVersion || !memory.cfg) {
    memory.rv = state.rulesVersion;
    memory.cfg = derive(state);
    memory.path = null;   // clear expired paths
    memory.bulletCache = null;
  }
  const cfg = memory.cfg;
  const dt = c.dt || 1/60;
  ...
}
```

derive(state):
```js
function derive(state){
  const r=state.rules,c=state.constants,mc=state.modeConfig||{};
  const bs=r.bulletSpeed, bl=c.bulletLifeSec||5;
  return {
    tankSpeed:r.tankSpeed, bulletSpeed:bs, cooldown:r.cooldown,
    damage:r.damage, maxHp:r.maxHp, bounces:r.bounces,
    bulletLife:c.bulletLifeSec, range:bs*bl,
    tankRadius:c.tankRadius||state.self.radius||18,
    bulletRadius:c.bulletRadius||3,
    chassisTurn:c.chassisTurnRate||3.8, turretTurn:c.turretTurnRate||6.5,
    bulletStep:c.bulletStep||4, muzzleInset:c.muzzleInset||1,
    pickupRadius:c.pickupRadius||12,
    rapidScale:c.rapidCooldownScale||0.5,
    mudScale:c.mudSpeedScale||0.55, boostScale:1.45,
    zoneDamage:mc.zoneDamagePerSec??8, zoneShrink:mc.zoneShrinkRate??6,
    zoneMin:mc.zoneMinRadius||c.zoneMinRadius||55,
    dodgeR:(c.tankRadius||18)+(c.bulletRadius||3)+10,
    pad:(c.tankRadius||18)+2,
    killHits: Math.ceil((r.maxHp||100)/(r.damage||14)),
    friendlyFire:!!r.friendlyFire,
    mode:state.mode
  };
}
```
Note modeConfig has zoneShrinkRate 6 etc.; constants also has them. Use modeConfig preferentially since mode-specific. Also `r.shrinking`.

Main steps:
1. `enemies = state.enemies || []`; `bullets = state.bullets || []`; `pickups = state.pickups || []`; zone.
2. Compute effective speed at our position & muzzle pos (using current turretAngle for muzzle; but aimAngle we choose). For shooting, muzzle from self center along aimAngle at radius+2 (ignore tiny inset).
3. For each enemy compute intercept time/aim point (using target velocity, 2 iterations). Also filter enemies that are behind walls (for direct). Choose best "primary target".
4. Determine aimAngle: direct intercept to primary; if blocked, attempt bounce angles (small search). Fire when converged & cooldown<=0 & clear/bounce hit.
5. Simulate existing bullet paths for H = min(1.0, ...) seconds → array of arrays per bullet of {x,y} at step k (k=0..K). Include virtual bullets for ready enemies.
6. Candidate direction scoring → desiredAngle.
7. Convert to move/turn. Also stuck escape.
8. say: optional short radio message (≤24 chars). We can include occasional flavor like "钢墙折射，别贴脸" — Chinese chars count as chars presumably. Keep ≤24 chars. Maybe leave say mostly empty or a short taunt. Requirement says radio/公开 speech free to use or leave blank. I'll add a few contextual short lines (e.g., when low HP: "血量吃紧，先绕后"), but keep it minimal. Actually `say` costs nothing; a small dynamic say can be "有趣". Let's add occasional lines based on state, at most once every few seconds using memory.lastSayTick.

Let me now write the bullet simulation:

```js
function simulateBullets(state, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  const add = (b, weight) => {
    let x=b.x, y=b.y, vx=b.vx, vy=b.vy;
    let nb = b.bounces||0;
    const maxB = (b.maxBounces!=null?b.maxBounces:cfg.bounces);
    const pts = new Array(K+1);
    let alive = true;
    for (let k=0;k<=K;k++){
      if (!alive) { pts[k]=null; continue; }
      pts[k] = {x,y};
      // advance one frame dt, with substeps of bulletStep
      const dist = Math.hypot(vx,vy)*dt;
      const steps = Math.max(1, Math.ceil(dist/cfg.bulletStep));
      const sx = vx*dt/steps, sy = vy*dt/steps;
      for (let s=0;s<steps;s++){
        const nx = x+sx, ny = y+sy;
        const tX = tileAt(state,nx,y), tY = tileAt(state,x,ny), tN = tileAt(state,nx,ny);
        // brick absorption
        if (tN===BR || (tX===BR && tY===BR)) { alive=false; break; }
        let hitSolid = false;
        if (tN===ST || tN===OOB || ... ) ...
      }
    }
    paths.push({pts,weight,damage:b.damage||cfg.damage});
  };
}
```
Hmm, reflection detection robustly: check if tile at (nx,ny) is solid (steel/steel-like boundary). If brick → bullet dies. If steel/boundary → reflect: determine axis:
```
const solidH = isSolid(tileAt(state, nx, y)); // horizontal movement blocked
const solidV = isSolid(tileAt(state, x, ny));
```
If solidH && !solidV → vx=-vx; elif solidV && !solidH → vy=-vy; else both flip. Then nb++; if nb>maxB → alive=false. Also need to avoid immediate re-collision loops: after reflection, nudge x,y back or forward slightly. Our step is small (4px); after flipping, next steps move away from wall, fine.

Boundary handling: tileAt returns ST for out-of-bounds; reflection via solidH/solidV: if nx<0 or >width, solidH true. Good.

Note the engine's bullet reflection may use maxBounces from rules (=1), meaning one bounce then dies on second wall hit. Our sim should match: if nb > maxB → dead. Let's define nb counts bounces already; on hit: nb++; if (nb > maxB) alive=false. Given bounces=1: after 1 bounce allowed, second wall kills.

Hmm "bounces:1" in rules and bullet has maxBounces. Use b.maxBounces when available.

The step advancement inside bullet sim: I'll simplify — move `vx*dt` per frame with a single collision check (plus intermediate checks at bulletStep increments). Let me write a helper `stepBullet(state, cfg, p, dt)` that advances a bullet object {x,y,vx,vy,nb,alive} by one frame with substeps. Use it both for threat sim and shot tracing. Good reuse.

```js
function stepBullet(state, cfg, p, dt) {
  const v = Math.hypot(p.vx,p.vy);
  const total = v*dt;
  const steps = Math.max(1, Math.ceil(total/Math.max(2,cfg.bulletStep)));
  const sx = p.vx*dt/steps, sy=p.vy*dt/steps;
  for (let s=0;s<steps;s++){
    const nx=p.x+sx, ny=p.y+sy;
    const tn = tileAt(state,nx,ny);
    if (tn===BR){ p.alive=false; return; }
    if (tn===ST || tn===OOB){
      const sh = (tileAt(state,nx,p.y)===ST||tileAt(state,nx,p.y)===OOB);
      const sv = (tileAt(state,p.x,ny)===ST||tileAt(state,p.x,ny)===OOB);
      if (sh && !sv) p.vx=-p.vx;
      else if (sv && !sh) p.vy=-p.vy;
      else { p.vx=-p.vx; p.vy=-p.vy; }
      p.nb++;
      if (p.maxB!=null && p.nb>p.maxB) { p.alive=false; return; }
      // don't move into wall this substep; keep position, advance next substep in new direction
      continue;
    }
    p.x=nx; p.y=ny;
  }
}
```
Careful: `tn===OOB` for boundary — tileAt returns `OOB` (= -1 or ST). Let's make tileAt return ST (1) for out-of-bounds so steel logic covers it, but for brick detection we need to distinguish. Let me define `tileAt` returns -1 for OOB, and `isSolidT(t)= t===ST || t===-1`, `isBrick=t===BR`.

Actually if arena boundary reflects, returning ST for OOB is fine (boundary behaves like steel). But brick check first: `tn===BR` false for OOB. So returning ST for OOB works. Let's do that: OOB → ST. Simpler. And for `posFree`, OOB tiles also solid → tank can't leave arena. Good.

Wait: arena.width=1120=28*40, height=720=18*40, so grid covers exactly. Boundary reflection exists for bullets at edges. If grid edge tiles are steel as well, fine.

Now `stepBullet` with `continue` on reflection keeps position; if the bullet is exactly at wall boundary and repeatedly flips, could stall (vx flips each substep → oscillation). Usually nx,n y will be at wall; after flip, next substep moves away. But since we `continue` without updating position, next substep tries nx again with flipped vx → moves away from wall (since nx = x + sx where sx sign flipped), so ok. However `sh`/`sv` computed with flipped? No, computed before flip using old direction. Fine.

But there's a subtlety: reflection detection based on tile at (nx,y) and (x,ny) — if bullet hits a corner diagonally, both solid → flip both. OK.

Threat sim:
```js
const K = Math.min(60, Math.ceil(0.9/dt)); // ~54 steps for 0.9s
const paths=[];
for (const b of bullets) if (b.owner!==self.id && !(b.team===self.team && !cfg.friendlyFire)) {
  const p={x:b.x,y:b.y,vx:b.vx,vy:b.vy,nb:b.bounces||0,maxB:b.maxBounces!=null?b.maxBounces:cfg.bounces,alive:true};
  const pts=[];
  for(let k=0;k<=K;k++){
    if(!p.alive){pts.push(null);continue;}
    pts.push({x:p.x,y:p.y});
    stepBullet(state,cfg,p,dt);
  }
  paths.push({pts,w:1,dmg:b.damage||cfg.damage});
}
```
At K=54 with ~10 bullets, 540 stepBullet calls, each ~2 substeps (bullet moves 6px/frame, steps=2) → ~1080 tile lookups ×3 = fine.

Virtual bullets for enemies ready to fire: for each enemy with `cooldown <= 0.1` (or unknown) and dist < 700 and LOS clear (approx), create a bullet from enemy muzzle along their intercept angle to our current position (with our velocity lead). Add with w=0.55. But careful: enemy.cooldown might be "remaining cooldown" — yes likely. If undefined, skip. This makes us dodge preemptively — good. Let me add with a modest weight so it doesn't dominate.

Actually enemy turretAngle is given; they may aim anywhere. Using intercept angle toward us is a reasonable prediction of a competent enemy. Weight 0.5.

Candidate scoring:
```js
const dirs = 16 (or 20);
const H2 = 6 samples at 0.1s each (dt*6 each ≈ 0.1s)
```
Align sample times with bullet path indices: sample j corresponds to time (j+1)*0.1s ≈ 6 frames → path index k = (j+1)*6. Let's use `sampleFrames = 6` (dt*6 = 0.1s), samples j=1..6 → k = min(K, j*6).

Our predicted position at k frames: `x + dirx * sp * (k*dt)`, `y + diry * sp * (k*dt)`, where sp = effective speed (from terrain at candidate start; mud/boost along path might vary; use average of start and mid sample terrain — approximate with start). Actually we should compute speed at each sample point for better accuracy. Let's compute `spAt(x,y)` and accumulate distance incrementally: `xk += dirx * spAt(xk,yk) * dt*6`. Since we re-evaluate each frame, small errors fine.

Threat penalty:
```js
for each path:
  const pt = path.pts[k];
  if (!pt) continue;
  const d = dist(xk,yk,pt.x,pt.y);
  const R = cfg.dodgeR; // ~31
  if (d < R) score -= path.w * (1 - d/R) * (nearer in time more weight) * 60 * (dmg/maxHp)... 
```
Let's set base weight: a hit costs 14/100 = 14% HP; a candidate that guarantees a hit should lose a lot (e.g., -40). Score scale: I'll build score in arbitrary units where main terms are ~0-30. Let's define:
- threat: `-w * 45 * (1 - d/R) * timeWeight` where timeWeight = 1.2 - 0.12*j (earlier = slightly more).
- Also small penalty for bullets passing within 2R (near miss) to prefer safer lanes: `-w*6*(1-d/(2R))`.

Other terms (each ~0-20):
- zone: `dzone = dist(pos_final_or_each_sample, zoneCenter)`; if `dzone > zone.radius - 30` → penalty up to -60; mild pull for being far from center relative to radius: `-8 * (dzone/radius)^3`; if outside → -80 additional. Use final sample and also max over samples.
- walls: invalid → skip.
- enemy distance: `dmin` from nearest enemy at final sample. Prefer band: `+6*exp(-((dmin-300)/180)^2)`? Simpler: `+6*clamp(1-|dmin-320|/320,0,1)`; penalty if dmin<110: `-20*(110-dmin)/110`.
- crossfire: count enemies within 600 with `losClear` to candidate final pos: `-3*(count-1)`.
- target LOS: if `losClear(finalPos, targetPredicted)` → +5 else -2 (minor).
- pickup: `+10*(1 - dist(finalPos,pickup)/400)` weighted by need. Use best pickup score.
- smoothness: `+3*cos(θ - self.angle)` (prefer forward), `+2*cos(θ - memory.lastDir)` (avoid oscillation), penalty for reversal `-1.5*|cos(θ-self.angle)|`? no.
- cover: if within 55 px of a steel tile → +2.
- speed: prefer boost tiles & avoid mud: `+2*(sp/cfg.tankSpeed - 1)*...` Actually mud halves speed which hurts dodging; add `+3*(sp/cfg.tankSpeed - 1)` → mud -1.35, boost +1.35. Minor but fine.
- center-ish position late game? zone term handles it.

Then choose best; if best invalid (all blocked) → escape: try directions with posFree at short range and pick max clearance; use random jitter from memory to break out of pockets.

Stuck detection:
```js
if (memory.lastX!=null) {
  const moved = Math.hypot(self.x-memory.lastX, self.y-memory.lastY);
  memory.stuck = moved < 0.5 ? (memory.stuck||0)+1 : 0;
}
memory.lastX=self.x; memory.lastY=self.y;
if (memory.stuck > 30) { // ~0.5s stuck
  // add bias toward direction with most free space
}
```
Candidate scoring already avoids blocked directions; if stuck in a pocket, all directions may be invalid at 0.6s horizon but valid short-term. So use adaptive horizon: if stuck, use shorter samples (0.3s) and add strong bias toward changing direction. Simpler: compute validity with horizon 0.6s; if no valid dir, recompute with horizon 0.25s. And add penalty for direction ≈ current chassis angle when stuck.

Let's also handle "no enemies visible" (all dead or out of vision; vision=0 so none visible means we won or they're gone): then camp near zone center, seek pickups, minimal movement to avoid walls.

Now shooting details:

```js
// build target list with intercept
function intercept(self, e, cfg, aimAngleGuess) {
  const bs = cfg.bulletSpeed;
  const mx = self.x + Math.cos(aimAngleGuess)* (cfg.tankRadius+4);
  const my = self.y + Math.sin(aimAngleGuess)* (cfg.tankRadius+4);
  let t = Math.hypot(e.x-mx,e.y-my)/bs;
  let px=e.x, py=e.y;
  for (let i=0;i<3;i++){
    px = e.x + (e.vx||0)*t;
    py = e.y + (e.vy||0)*t;
    const rx=px-mx, ry=py-my, vx=e.vx||0, vy=e.vy||0;
    const A=vx*vx+vy*vy-bs*bs, B=2*(rx*vx+ry*vy), C=rx*rx+ry*ry;
    let tt=t;
    if (Math.abs(A)>1e-6){ const disc=B*B-4*A*C; if(disc>=0){ const s=Math.sqrt(disc); const t1=(-B-s)/(2*A), t2=(-B+s)/(2*A); const cands=[t1,t2].filter(v=>v>0); if(cands.length) tt=Math.min(...cands); } }
    else if (Math.abs(B)>1e-6) tt = -C/B;
    t = Math.min(tt, cfg.bulletLife);
    if(!isFinite(t)||t<=0) t = Math.hypot(e.x-mx,e.y-my)/bs;
  }
  return {t, px, py, angle: Math.atan2(py-my, px-mx), dist: Math.hypot(px-mx,py-my)};
}
```
Careful with muzzle depending on aimAngleGuess — circular. Use guess = current turretAngle or angle to enemy first, then iterate once more with new aimAngle. Good enough; muzzle offset ~20px introduces small error over 300px (a few degrees) — okay since tank radius 18 gives ~3.4° tolerance at 300px... Actually hit radius = tankRadius + bulletRadius = 21 px, at 300 px angular tolerance ≈ 4°. Muzzle offset error: if muzzle is placed at 20px along a wrong angle by 30°, lateral error ~10px — could cause misses at long range. So iterate: compute intercept with guess, then set guess = returned angle, recompute. Let's do 2 outer iterations.

Trace shot (with bounces) to verify hit:
```js
function traceShot(state,cfg,angle,tx,ty,hitR,maxFrames,dt){
  const p={x:self.x+cos*(R+3), ... vx:cos*bs, vy:sin*bs, nb:0, maxB:cfg.bounces, alive:true};
  for(let k=0;k<maxFrames;k++){
    stepBullet(state,cfg,p,dt); // but need to check hit along the way, not just at frame end
    if(!p.alive) return null;
    if (dist(p.x,p.y,tx,ty) <= hitR) return {k, angle};
  }
}
```
Better: check hit inside stepBullet substeps. I'll write a dedicated `trace` that loops substeps directly:
```js
function trace(state,cfg,mx,my,angle,tx,ty,hitR,maxDist,dt){
  const bs=cfg.bulletSpeed, step=Math.max(2,cfg.bulletStep);
  const p={x:mx,y:my,vx:Math.cos(angle)*bs,vy:Math.sin(angle)*bs,nb:0,maxB:cfg.bounces,alive:true};
  let travelled=0;
  while(p.alive && travelled<maxDist){
    const before={x:p.x,y:p.y};
    // advance one substep
    stepBullet(state,cfg,p,step/bs); // dt such that movement = step px
    if(!p.alive) return null;
    travelled += Math.hypot(p.x-before.x,p.y-before.y) || step; // if reflected, ~0
    if(Math.hypot(p.x-tx,p.y-ty)<=hitR) return {dist:travelled, angle};
    // guard against no-travel loops
  }
  return null;
}
```
Hmm, stepBullet uses dt computed from velocity magnitude: `total = v*dt`, so with dt = step/bs, total = step px. Good. But reflection `continue` causes zero travel, and travelled increases by `||step` fallback — that would count reflection as travel, slightly off but ok. Let me instead count iterations to bound: maxIters = ceil(maxDist/step)*2, decrement; no travel counting needed. Use `for (let i=0;i<maxIters && p.alive;i++)`.

Also check blocked: if bullet dies before reaching target → null (no hit). If it bounces and then hits → valid bounce shot! Great, this handles bounce shots for free when we search angles.

Fire decision:
- cooldown: `self.cooldown` presumably remaining until can fire. Fire when `self.cooldown <= 0.001` (or <= dt). Also `self.rapid` affects cooldown scale: engine handles.
- turret convergence: `|norm(aimAngle - self.turretAngle)| < max(0.05, cfg.turretTurn*dt*1.2)` ≈ 0.13 rad. If turret hasn't converged, we can still set aimAngle and wait. But careful: if we set aimAngle to target each frame and fire when converged, engine rotates turret toward aimAngle at turretTurnRate — so after a few frames we fire. Good.
- Additional: don't fire if our shot would hit a brick wall right in front (wasted) — trace handles (returns null).
- Don't fire if aim path hits an ally? friendlyFire false so no issue; but bullets can be blocked by allies? Tanks probably don't block bullets (only walls); skip.

Target selection:
score each enemy:
- `s = 0`
- if trace hit → +25 (+ bounce bonus small? no, equal)
- `+ (1 - hp/maxHp)*8` (finish low HP)
- `+ 6*(1 - dist/700)` (closer easier)
- `+ 4*|turret aligned|` (less turn time): `+2*(1 - |norm(angle - self.turretAngle)|/π)`
- `- time to hit t/... ` prefer shorter flight: `+3*(1 - t/1.5)`
- `- 3 * (# other enemies within 250 of target)`? Not relevant.
- If target is `role==='boss'` etc. — ffa only, ignore.
Choose max; if best has no traced hit, still aim at it (to reposition turret / prepare) but don't fire, and consider bounce-angle search:

Bounce search: sample angles around the direction to target and toward steel surfaces. Simplest: sample 36 angles over full circle (every 10°) — too many with 400 maxDist/4 = 100 substeps each → 3600 stepBullet calls, each with ~3 tile lookups → ~10k lookups, plus 36 traces. Probably ~1-2ms. Acceptable but we should only do it when no direct shot and cooldown is ready (i.e., we're about to shoot anyway). Actually we can do it every frame when no direct hit and enemies exist; throttle to every 3rd frame using memory (tick%3). Let's implement `findBounceShot` with ~24 angles covering full circle at 15° increments, plus refine by ±5° around best. Check hit against each enemy's predicted position (trace to a point). Return best {angle, enemy, dist}.

That yields ricochet kills in wall maps — "有趣" and strong. With bounces=1, only one reflection allowed.

However there's a risk: bounce shots may hit ourselves? Bullets don't hurt shooter, so no. They may hit brick walls (absorbed → wasted shot) — trace returns null for those, so we only fire when path reaches an enemy. Good.

Let me also add: when we fire a bounce shot, we still want our turret to converge to that angle. Just set aimAngle to bounce angle when it's chosen.

Priority: if direct hit available, use direct (faster, less error). Else if bounce found, use bounce. Else aim at best enemy (no fire).

Additionally: shooting at brick walls to open a path could be useful but wasteful; skip.

Now, let's be careful about the `fire` semantics: fire boolean true triggers a shot if cooldown ready. Some engines accept fire=true every frame and gate by cooldown. To be safe, `fire = (cooldownReady && converged && shotConfirmed)`. If engine auto-gates, no harm.

**say**: 24 char limit. Let's produce short Chinese lines occasionally:
- Tick 0: "首轮立假设：全图视野，优先算提前量" — that's 18 chars? Let me count: 首轮立假设：全图视野，优先算提前量 = 18 chars roughly. Actually count: 首(1)轮2立3假4设5：6全7图8视9野10，11优12先13算14提15前16量17 → 17. OK.
But say on tick 0 also goes to radio; fine.
- low hp: "残血，先拉距离找维修" (11)
- zone outside: "缩圈了，回中心卡钢墙" (11)
- kill: "记一发折射" etc.
Throttle: only when `state.tick - (memory.lastSayTick||-999) > 180` (3s). Keep ≤24 chars.

Let's keep say minimal to avoid clutter; maybe 3-4 contextual lines.

**赛后发言**: 1-2 sentences public. Something like: "全图视野下，我把胜负押在提前量与折射弹道上；钢墙不是掩体，是我的第二炮管。各位总师，圈里见。" That's fine, no political content.

**复盘与思考** (first round, list assumptions):
- No prior data; assumptions: vision=0 full map so all bullets/enemies visible → dodging & lead-aim dominate; 8 hits to kill (100/14); bullet 360 vs tank 105 → 3.4x, dodge window at 200px ≈ 0.56s ≈ 58px lateral, enough; 0.82s cooldown ⇒ shot efficiency is key; bounces=1 + steel walls on map 0 ⇒ ricochet viable; shrinking zone at 6/s with 8 dmg/s ⇒ outside-zone time is costly, so center-ward bias.
- Unknowns: zone initial radius/center (read live), enemy controllers' skill, whether bullet reflection matches our step model, pickup spawn cadence (10s interval given), exact brick durability dynamics, whether chassis input maps linearly. No fabricated records.
- Alternatives abandoned: pure rush/ram (no collision damage mentioned), camping in corner (zone shrink kills), pure BFS pathfinding (16ms timeout; potential-field sampling cheaper and handles dynamic bullets), turretTurn vs aimAngle (aimAngle allows instant convergence target).
- Bet: candidate-direction scoring with bullet-path simulation + intercept aim + bounce search. Validation metrics: hits taken per match, hit rate (damage dealt / shots), survival time & placement, kills, zone damage taken, stuck frames.

**战术笔记**: update long-term memo: assumptions & parameters & things to verify next round: check whether dodging works (bullets-dodged), whether bounce shots land, whether oscillation/stuck occurs, record effective parameters (dodgeR, weights), note next round should compare notes/honors provided by judge. Since notes.md gets updated with this section content, keep it concise and useful for next round. Include concrete numbers so next round can verify.

Now let's write the code. I need to be careful about correctness and completeness, no external dependencies, no tools. Let me draft the full controller.

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel !== undefined ? T.steel : 1;
  const BR = T.brick !== undefined ? T.brick : 2;
  const MU = T.mud !== undefined ? T.mud : 3;
  const BO = T.boost !== undefined ? T.boost : 4;
  const dt = c.dt || 1/60;
  const cfg = ... derived (with version check)
  ...
}
```

I'll compute derived config in a way that satisfies "首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准":

```js
if (memory.__rv !== state.rulesVersion || !memory.cfg) {
  memory.__rv = state.rulesVersion;
  const mc = state.modeConfig || {};
  const bs = r.bulletSpeed || 360, bl = c.bulletLifeSec || 5;
  const tr = c.tankRadius || self.radius || 18;
  memory.cfg = {
    bs, bl, range: bs*bl,
    ts: r.tankSpeed||105,
    cd: r.cooldown||0.82,
    dmg: r.damage||14,
    hp: r.maxHp||100,
    maxB: r.bounces!=null?r.bounces:(c.bounces||1),
    br: c.bulletRadius||3,
    tr, step: c.bulletStep||4,
    turnC: c.chassisTurnRate||3.8,
    turnT: c.turretTurnRate||6.5,
    mud: mc.mudSpeedScale!=null?mc.mudSpeedScale:(c.mudSpeedScale||0.55),
    boost: 1.45,
    rapidScale: c.rapidCooldownScale||0.5,
    pickupR: c.pickupRadius||12,
    zoneDmg: mc.zoneDamagePerSec!=null?mc.zoneDamagePerSec:8,
    zoneShrink: mc.zoneShrinkRate!=null?mc.zoneShrinkRate:6,
    zoneMin: c.zoneMinRadius||55,
    hillR: mc.hillRadius||92,
    hillShift: mc.hillShiftSec||18,
    killHits: Math.ceil((r.maxHp||100)/(r.damage||14)),
    dodgeR: tr + (c.bulletRadius||3) + 11,
    pad: tr + 2,
    friendlyFire: !!r.friendlyFire,
    shrinking: !!r.shrinking,
    mode: state.mode || 'ffa'
  };
  memory.path = null;       // 清除过期路径
  memory.gridSig = null;
}
const cfg = memory.cfg;
```
Note: `boostSpeedScale` from arena.tiles (1.45) — use `T.boostSpeedScale || 1.45`.

Also "以当帧值为准" — I use cfg derived at version change; but also live values like zone radius from state each frame, cooldown from self, etc. Good.

Helper functions defined inside the module scope (outside think) — but we must deliver "完整控制器" as a single code block; functions at top level are fine as long as `think` is defined. Since the harness likely evals the code and calls `think`, top-level function declarations are fine. But to be safe against any scoping issues (e.g., they wrap code in a function), define helpers as top-level `function` declarations — still fine.

Let me write all helpers at top level:

```js
const TAU = Math.PI*2;
function norm(a){ while(a>Math.PI)a-=TAU; while(a<-Math.PI)a+=TAU; return a; }
function clamp(v,lo,hi){ return v<lo?lo:(v>hi?hi:v); }
```
Variables ST/BR/MU/BO are per-state; helpers need them. I'll pass a `G` object (grid context) to helpers: `{state, a, ts, rows, cols, grid, ST, BR, MU, BO, ...}`. Let's build `G = makeGrid(state, ...)` each frame (cheap).

```js
function makeGrid(state, ST, BR, MU, BO){
  const a=state.arena||{}, ts=a.tileSize||40;
  return {a, ts, cols:a.cols||Math.ceil((a.width||1120)/ts), rows:a.rows||Math.ceil((a.height||720)/ts), grid:a.grid||[], ST, BR, MU, BO, W:a.width||1120, H:a.height||720};
}
function tile(G,x,y){
  const col=Math.floor(x/G.ts), row=Math.floor(y/G.ts);
  if(row<0||row>=G.rows||col<0||col>=G.cols) return G.ST; // 边界按钢墙
  const gr=G.grid[row]; return gr? (gr[col]||0) : 0;
}
function solid(G,t){ return t===G.ST||t===G.BR; }
```
Wait: out-of-bounds returns ST (steel), so `solid()` true. For `stepBullet`, brick absorption checks `t===G.BR`; OOB → ST → reflect. Good. For `posFree`, OOB columns not in grid → tile returns ST → solid → circle-vs-AABB check uses cc*ts which is out of arena; that yields correct blocking at boundaries. Good.

```js
function freeAt(G,x,y,pad){
  const ts=G.ts, c0=Math.floor((x-pad)/ts), c1=Math.floor((x+pad)/ts);
  const r0=Math.floor((y-pad)/ts), r1=Math.floor((y+pad)/ts);
  for(let rr=r0;rr<=r1;rr++)for(let cc=c0;cc<=c1;cc++){
    const t=tile(G,cc*ts+ts/2,rr*ts+ts/2);
    if(!solid(G,t)) continue;
    const nx=clamp(x,cc*ts,cc*ts+ts), ny=clamp(y,rr*ts,rr*ts+ts);
    const dx=x-nx, dy=y-ny;
    if(dx*dx+dy*dy < pad*pad) return false;
  }
  return true;
}
```
Note tile() computed from center coords → col/row computed via floor, fine. But `tile(G, cc*ts+ts/2, rr*ts+ts/2)` for out-of-range cells returns ST, so works.

```js
function speedAt(G,cfg,x,y){
  const t=tile(G,x,y);
  if(t===G.MU) return cfg.ts*cfg.mud;
  if(t===G.BO) return cfg.ts*cfg.boost;
  return cfg.ts;
}
function los(G,x0,y0,x1,y1,step){
  const d=Math.hypot(x1-x0,y1-y0), n=Math.max(1,Math.ceil(d/(step||10)));
  for(let i=1;i<=n;i++){
    const q=i/n;
    const t=tile(G,x0+(x1-x0)*q,y0+(y1-y0)*q);
    if(solid(G,t)) return false;
  }
  return true;
}
```
`los` returns false if brick — brick absorbs so indeed no direct shot. Fine.

```js
function stepBullet(G,cfg,p,dt){
  const v=Math.hypot(p.vx,p.vy)||1;
  const total=v*dt;
  const sub=Math.max(2,cfg.step);
  const n=Math.max(1,Math.ceil(total/sub));
  const sx=p.vx*dt/n, sy=p.vy*dt/n;
  for(let i=0;i<n;i++){
    const nx=p.x+sx, ny=p.y+sy;
    const tn=tile(G,nx,ny);
    if(tn===G.BR){ p.alive=false; return; }
    if(tn===G.ST){
      const sh=tile(G,nx,p.y)===G.ST, sv=tile(G,p.x,ny)===G.ST;
      if(sh&&!sv) p.vx=-p.vx; else if(sv&&!sh) p.vy=-p.vy; else {p.vx=-p.vx;p.vy=-p.vy;}
      p.nb++;
      if(p.nb>p.maxB){ p.alive=false; return; }
      continue;
    }
    p.x=nx; p.y=ny;
  }
}
```
Potential infinite stall: if bullet is at position where nx,ny is steel but after flip nx goes away, next substep uses new sx computed once with old sign... wait: `sx` and `sy` are constants computed before the loop; when we flip `p.vx`, `sx` stays the same! Bug. Need to recompute sx,sy after reflection or use dynamic increments. Let me restructure: compute `sx = p.vx*dt/n` at each substep from current p.vx:

```js
for(let i=0;i<n;i++){
  const sx=p.vx*dt/n, sy=p.vy*dt/n;
  ...
}
```
Yes, recompute inside loop. Good catch.

Bullet path simulation:
```js
function bulletPaths(G,cfg,state,self,enemies,bullets,K,dt){
  const paths=[];
  for(const b of (bullets||[])){
    if(b.owner===self.id) continue;
    if(!cfg.friendlyFire && b.team===self.team) continue;
    const p={x:b.x,y:b.y,vx:b.vx||0,vy:b.vy||0,nb:b.bounces||0,maxB:b.maxBounces!=null?b.maxBounces:cfg.maxB,alive:true};
    const pts=new Array(K+1);
    for(let k=0;k<=K;k++){
      if(!p.alive){pts[k]=null;continue;}
      pts[k]={x:p.x,y:p.y};
      stepBullet(G,cfg,p,dt);
    }
    paths.push({pts,w:1,dmg:b.damage||cfg.dmg});
  }
  // 预判：即将开火的敌人
  for(const e of enemies){
    if(e.cooldown==null || e.cooldown>0.12) continue;
    const d=Math.hypot(e.x-self.x,e.y-self.y);
    if(d>760) continue;
    if(!los(G,e.x,e.y,self.x,self.y,10)) continue;
    const t=d/cfg.bs;
    const px=self.x+(self.vx||0)*t, py=self.y+(self.vy||0)*t;
    const ang=Math.atan2(py-e.y,px-e.x);
    const p={x:e.x+Math.cos(ang)*((e.radius||cfg.tr)+3),y:e.y+Math.sin(ang)*((e.radius||cfg.tr)+3),vx:Math.cos(ang)*cfg.bs,vy:Math.sin(ang)*cfg.bs,nb:0,maxB:cfg.maxB,alive:true};
    const pts=new Array(K+1);
    for(let k=0;k<=K;k++){ if(!p.alive){pts[k]=null;continue;} pts[k]={x:p.x,y:p.y}; stepBullet(G,cfg,p,dt); }
    paths.push({pts,w:0.5,dmg:cfg.dmg});
  }
  return paths;
}
```
Note `e.cooldown` might be undefined; skip virtual then. Fine. Note enemy bullets that are their own (owner===self.id) skip; good.

Intercept:
```js
function solveIntercept(self,e,cfg,guess){
  const bs=cfg.bs, off=cfg.tr+3;
  let ang=guess;
  let res=null;
  for(let it=0;it<2;it++){
    const mx=self.x+Math.cos(ang)*off, my=self.y+Math.sin(ang)*off;
    const vx=e.vx||0, vy=e.vy||0;
    let t=Math.hypot(e.x-mx,e.y-my)/bs;
    let px=e.x, py=e.y;
    for(let i=0;i<3;i++){
      px=e.x+vx*t; py=e.y+vy*t;
      const rx=px-mx, ry=py-my;
      const A=vx*vx+vy*vy-bs*bs, B=2*(rx*vx+ry*vy), C=rx*rx+ry*ry;
      let tt=t;
      if(Math.abs(A)>1e-6){ const D=B*B-4*A*C; if(D>=0){const s=Math.sqrt(D); const t1=(-B-s)/(2*A),t2=(-B+s)/(2*A); let best=Infinity; if(t1>0)best=t1; if(t2>0&&t2<best)best=t2; if(best<Infinity)tt=best;} }
      else if(Math.abs(B)>1e-6) tt=-C/B;
      t=clamp(tt,0,cfg.bl);
    }
    px=e.x+vx*t; py=e.y+vy*t;
    ang=Math.atan2(py-my,px-mx);
    res={t,px,py,angle:ang,dist:Math.hypot(px-mx,py-my),mx,my};
  }
  return res;
}
```

Trace with bounce:
```js
function traceShot(G,cfg,self,angle,tx,ty,maxDist){
  const off=cfg.tr+3;
  const p={x:self.x+Math.cos(angle)*off,y:self.y+Math.sin(angle)*off,vx:Math.cos(angle)*cfg.bs,vy:Math.sin(angle)*cfg.bs,nb:0,maxB:cfg.maxB,alive:true};
  const hitR=cfg.tr+cfg.br+2;
  const sub=Math.max(2,cfg.step);
  const iter=Math.ceil(maxDist/sub)*2+8;
  let travelled=0;
  for(let i=0;i<iter&&p.alive;i++){
    const bx=p.x,by=p.y;
    stepBullet(G,cfg,p,sub/cfg.bs);
    if(!p.alive) return null;
    travelled+=Math.hypot(p.x-bx,p.y-by);
    if(Math.hypot(p.x-tx,p.y-ty)<=hitR) return {dist:travelled,angle};
    if(travelled>maxDist) return null;
  }
  return null;
}
```
Note stepBullet with dt = sub/cfg.bs → movement per call = sub px (since v=bs), with n=1 substep. Good.

But careful: our `stepBullet` returns `p.alive=false` when brick hit or bounce limit. Brick durability: if brick has 1 HP left and our bullet destroys it, bullet absorbed anyway. Fine.

Bounce search:
```js
function findBounce(G,cfg,self,targets){
  if(cfg.maxB<1) return null;
  let best=null;
  const base=targets.length?Math.atan2(targets[0].py-self.y,targets[0].px-self.x):0;
  const N=24;
  for(let i=0;i<N;i++){
    const ang=base+i*TAU/N;
    for(const t of targets){
      const d=Math.hypot(t.px-self.x,t.py-self.y)+260;
      const hit=traceShot(G,cfg,self,ang,t.px,t.py,Math.min(cfg.range,d));
      if(hit && (!best || hit.dist<best.dist)) best={...hit,target:t};
    }
  }
  return best;
}
```
24 angles × up to 3 targets × ~200 substeps = 14,400 stepBullet calls, each 1 substep with ~3 tile() calls → ~43k lookups. That's maybe 2-5ms in JS. Within 16ms but combined with candidate scoring etc., might be tight on slower machines. Let's throttle: only run bounce search when no direct shot AND (cooldown <= 0.2 or every 4th frame), and cache result in memory for a few frames. Better: run bounce search only when `self.cooldown <= 0.25` (i.e., about to shoot) and no direct hit. And cache `memory.bounce = {angle, target, tick}` valid for ~10 frames if geometry unchanged. Also reduce angles to 18 and check only the best target (or top 2). Let's do 18 angles × 2 targets ≈ 36 traces × ~150 substeps = 5400 calls → fine.

Actually, careful: target predicted positions move; caching stale bounce angle is risky. Cache 6 frames only, and re-verify with traceShot before firing (cheap single trace).

Let me structure the firing pipeline:
```js
const enemies=(state.enemies||[]).filter(e=>e.hp>0);
const bullets=state.bullets||[];
const pickups=state.pickups||[];
const zone=state.zone;
const tur = self.turretAngle!=null?self.turretAngle:(self.angle||0);
const targets = enemies.map(e=>{
  const guess=Math.atan2(e.y-self.y,e.x-self.x);
  const s=solveIntercept(self,e,cfg,guess);
  return {...s,e};
});
```
Wait `solveIntercept` uses `res` with mx,my computed from guess; fine.

Direct shot evaluation:
```js
let best=null,bestScore=-Infinity;
for(const t of targets){
  const d=Math.hypot(t.px-t.mx,t.py-t.my);
  const hit=traceShot(G,cfg,self,t.angle,t.px,t.py,Math.min(cfg.range,d+40));
  let sc = (hit?30:0) + 8*(1-(t.e.hp||0)/(t.e.maxHp||cfg.hp)) + 6*(1-clamp(d/800,0,1)) + 3*(1-clamp(Math.abs(norm(t.angle-tur))/Math.PI,0,1)) + 3*(1-clamp(t.t/1.5,0,1));
  if(!hit) sc -= 100; // only fire at confirmed hits
  if(sc>bestScore){bestScore=sc;best={t,hit,sc};}
}
```
Then aim choice:
```js
let aimAngle, canFire=false;
if(best && best.hit) { aimAngle=best.t.angle; canFire=true; }
else {
  // bounce search throttled
  ...
  if(bounce) { aimAngle=bounce.angle; canFire=true; }
  else aimAngle = best? best.t.angle : tur;
}
```
But careful: if turret hasn't converged, `traceShot` uses `self` center and angle — independent of turret, so fine. Firing condition: `Math.abs(norm(aimAngle-tur)) < Math.max(0.045, cfg.turnT*dt*1.1)` and `self.cooldown<=dt*1.05` (or `<=0`). Let's use `<= 0.02` to be safe, and also fire if engine gates anyway.

Note: `self.cooldown` semantics may be "remaining cooldown seconds" or "cooldown setting". Given field name `cooldown` on tank alongside `rapid`, likely remaining. I'll use `(self.cooldown==null || self.cooldown<=0.02)`.

Hmm if cooldown is actually the current cooldown duration (0.82 static), we'd never fire. Risky. Let's look at the field list: `cooldown` for tank. In bullets: `damage(当前伤害)`. For tank: `rapid,cooldown,hillScore,kills,flash,hit,recoil`. I think `cooldown` = remaining seconds until next shot, and `rapid` = remaining rapid duration. Given `shieldRegen(再生倒计时)` explicitly described as countdown, `cooldown` likely also a countdown. To hedge: fire whenever `canFire` and turret converged, letting the engine's cooldown gate handle it. Actually if engine doesn't gate and requires our boolean, firing every frame when converged is fine — engine will ignore if cooling. So just use `fire = canFire && converged` (with say). That hedges both interpretations. But we also want to avoid spamming bounce search; that's separate.

Actually if fire=true every frame, and engine gates by cooldown, fine. If engine doesn't gate (unlikely), rapid fire would be OP but that's engine's design. So `fire = canFire && aligned` is safe.

Let me add a small hysteresis to avoid firing into a wall due to trace mismatch: require `hit` confirmed with margin (already).

**Candidate scoring** code:

```js
const paths = bulletPaths(...);
const K = Math.min(72, Math.ceil(1.0/dt)); // 60 steps
...
let bestDir=null,bestVal=-Infinity;
const N=20;
const baseAng = self.angle||0;
const rot = (state.tick||0)%2 ? 0 : Math.PI/N; // 轻微抖动避免对称死锁? maybe unnecessary
for(let i=0;i<N;i++){
  const ang = i*TAU/N + (memory.jitter||0)*0.0;
  const dx=Math.cos(ang), dy=Math.sin(ang);
  let x=self.x,y=self.y, valid=true, score=0;
  const S=6, gap=6; // 每 6 帧采样一次 = 0.1s
  let maxZonePen=0;
  for(let j=1;j<=S;j++){
    for(let q=0;q<gap;q++){ const sp=speedAt(G,cfg,x,y); x+=dx*sp*dt; y+=dy*sp*dt; }
    if(j===1 || j===S || j===3){ if(!freeAt(G,x,y,cfg.pad)){valid=false;break;} }
    const k=Math.min(K,j*gap);
    // threat
    for(const p of paths){
      const pt=p.pts[k]; if(!pt) continue;
      const d=Math.hypot(x-pt.x,y-pt.y);
      const R=cfg.dodgeR;
      if(d<R) score -= p.w*46*(1-d/R)*(1.25-0.1*j)*(p.dmg/cfg.dmg);
      else if(d<2*R) score -= p.w*5*(1-d/(2*R));
    }
    // zone
    if(zone && zone.active){
      const dz=Math.hypot(x-zone.x,y-zone.y), rad=zone.radius||200;
      let pen=0;
      if(dz>rad-cfg.tr) pen=70+Math.min(60,(dz-rad)*0.8);
      else pen=10*Math.pow(dz/Math.max(1,rad),3);
      if(pen>maxZonePen) maxZonePen=pen;
    }
  }
  if(!valid) continue;
  score -= maxZonePen;
  // enemy spacing
  let dmin=Infinity, cross=0;
  for(const e of enemies){
    const d=Math.hypot(x-e.x,y-e.y);
    if(d<dmin)dmin=d;
    if(d<620 && los(G,e.x,e.y,x,y,14)) cross++;
  }
  if(dmin<Infinity){
    score += 6*(1-clamp(Math.abs(dmin-320)/320,0,1));
    if(dmin<120) score -= 22*(120-dmin)/120;
    score -= 2.5*Math.max(0,cross-1);
  }
  // 目标射线
  if(best && best.t){ score += los(G,x,y,best.t.px,best.t.py,14)?4:-1.5; }
  // 道具
  if(bestPickup){
    const d=Math.hypot(x-bestPickup.x,y-bestPickup.y);
    score += bestPickup.w*10*(1-clamp(d/420,0,1));
  }
  // 掩体（贴钢墙）
  ...
  // 平滑
  score += 3*Math.cos(ang-baseAng) + 2*Math.cos(ang-(memory.lastDir!=null?memory.lastDir:baseAng));
  score += 3*(speedAt(G,cfg,self.x+dx*30,self.y+dy*30)/cfg.ts - 1);
  if(score>bestVal){bestVal=score;bestDir=ang;}
}
```
Wait, the "掩体" bonus: check tile around candidate within ~50px for steel:
```js
let cover=0;
for(const [ox,oy] of [[50,0],[-50,0],[0,50],[0,-50]]) if(tile(G,x+ox,y+oy)===G.ST) cover++;
score += 1.2*cover;
```
That's 4 tile lookups per direction — fine. But steel reflects enemy bullets; proximity to steel could be good or bad. Keep small.

Best pickup:
```js
let bestPickup=null, bpScore=0;
for(const p of pickups){
  let w=0;
  if(p.type==='heal') w = self.hp < cfg.hp*0.65 ? 1.5 : (self.hp<cfg.hp?0.7:0.15);
  else if(p.type==='shield') w = (self.shield>0 || self.shield>=cfg.shieldBlocks)?0.25:1.3;
  else if(p.type==='rapid') w = (self.rapid>0)?0.3:1.1;
  else w=0.6;
  const d=Math.hypot(p.x-self.x,p.y-self.y);
  if(zone&&zone.active&&Math.hypot(p.x-zone.x,p.y-zone.y)>zone.radius-20) w*=0.25;
  const s=w/(1+d/260);
  if(s>bpScore){bpScore=s;bestPickup={x:p.x,y:p.y,w};}
}
```
Only consider pickups within ~450 px for movement attraction; `w/(1+d/260)` naturally decays.

If no valid direction: fallback escape:
```js
if(bestDir==null){
  // 尝试更短视界
  for(let i=0;i<N;i++){ const ang=i*TAU/N; if(freeAt(G,self.x+Math.cos(ang)*30,self.y+Math.sin(ang)*30,cfg.pad)) { score=...; } }
}
```
Let me implement a simpler fallback: choose direction maximizing clearance distance via `freeAt` at 25/50/75 px with bonus for being different from current heading. And add jitter so we don't repeat.

Stuck handling:
```js
if(memory.lx!=null){
  const mv=Math.hypot(self.x-memory.lx,self.y-memory.ly);
  memory.stuck = mv<0.4 ? (memory.stuck||0)+1 : 0;
}
memory.lx=self.x; memory.ly=self.y;
```
If `memory.stuck>20`, add penalty `score -= 4*Math.cos(ang-baseAng)` (prefer turning) and prefer short-horizon validity. Also set `memory.jitter` random-ish from tick to break symmetry: `const jitter = ((state.tick*2654435761)%97)/97*0.05;`.

Movement conversion:
```js
const diff=norm(bestDir-(self.angle||0));
let move = clamp(Math.cos(diff)*1.25 + 0.0, -1, 1);
let turn = clamp(diff/Math.max(0.12,cfg.turnC*dt*1.5), -1, 1);
// 当 diff 很大时，倒车更快
if(Math.abs(diff)>2.0){ move=-Math.cos(diff)>0? -1: ... }
```
Hmm with move=cos(diff)*1.25: diff=π → -1.25 → clamped -1 (reverse). turn = diff/(3.8*0.0167*1.5=0.095) → clamped 1, so chassis spins toward diff. If reversing while spinning, we still move. Fine. But `turn` sign: diff>0 means desired angle is clockwise from chassis; turning positive presumably clockwise (angle increases clockwise per spec: "0 朝右，顺时针为正"), so turn=+1 rotates chassis clockwise, correct.

Also `move` scaled by cos(diff) means at diff=π/2 we don't move, only turn — good.

Let me also gate move slightly when threat is extreme? Not needed; candidate scoring handles.

**Koth/hill handling**: mode is ffa this round, but requirement says recompute "占点时机" on version change, and controller should handle other modes gracefully (in case mutator or future rounds). I'll add a light hill attraction when `state.mode==='koth'` and `state.hill` exists: if hill active and we're not owner, add attraction to hill center in candidate scoring (weighted by scores/target). And boss mode: prioritize attacking boss. But focus on ffa; add minimal generic handling so it's not broken if mode changes. Actually the round says "当前模式 ffa" and 2 matches; mode won't change. But rulesVersion changes might occur in future rounds (mutator). I'll include small generic mode hooks: if mode==='koth' and hill active, add `+8*(1-dist/300)` toward hill; if mode==='boss' and self.role==='boss', prefer keeping distance from hunters; if hunters, aim boss. Keep it lightweight.

Also `zone` may be `null` or `active:false`; guard.

**say** generation:
```js
let say;
if((state.tick||0)-(memory.lastSay||-1000)>200){
  let msg=null;
  if((state.tick||0)<3) msg='全图视野，先算提前量再开炮';
  else if(zone&&zone.active&&Math.hypot(self.x-zone.x,self.y-zone.y)>zone.radius-60) msg='缩圈逼近，回中心借钢墙';
  else if(self.hp<35) msg='残血，拉距离找维修';
  else if(memory.stuck>20) msg='卡位了，切向脱困';
  if(msg && msg.length<=24){ say=msg; memory.lastSay=state.tick||0; }
}
```
Chinese chars count as 1 char each; all under 24.

Return `{move,turn,aimAngle,fire,say}`. Ensure `aimAngle` always defined and `say` optional (undefined fine).

Let me double-check performance of the whole think:
- makeGrid: O(1)
- targets: ≤3 × solveIntercept (2×3 iterations) ~ trivial
- direct traces: ≤3 × ~200 substeps = 600 stepBullet calls (each ~3 tile lookups) = 1800
- bounce search (only when no direct & cooldown small): 18 angles × 1-2 targets × ~150 = ~5400 stepBullet → ~16k tile lookups. Might be ~1-3 ms. Acceptable, and throttled.
- bulletPaths: (≤15 bullets + 3 virtual) × 60 = ~1080 stepBullet → ~3k lookups
- candidate scoring: 20 dirs × (6 samples × 6 substeps movement = 36 speedAt lookups + 3 freeAt (each ≤4 tile) + 6 × ≤18 path distance checks ≈ 108) → 20×(36+12+108+~20) ≈ 3500 ops. Fine.
Total well under 16ms in typical JS.

One concern: `traceShot` with `stepBullet(G,cfg,p,sub/cfg.bs)` — inside stepBullet, `n=Math.max(1,Math.ceil(total/sub))` where `total = v*dt = bs*(sub/bs)=sub`, so n=1. Each call advances 1 substep of `sub` px (well, sx = p.vx*dt/n = bs*(sub/bs)=sub px). Good. On reflection, `continue` → no movement, but loop continues to next i; iteration cap handles.

Another concern: our bullet simulation for existing bullets uses `dt` (frame) with n=ceil(6/4)=2 substeps of 3px each — matches engine bulletStep=4 reasonably.

Potential issue: `tile(G,x,y)` uses `G.grid[row][col]`. grid may be array of arrays of numbers; `gr[col]||0` fine. Note grid values might be strings? Assume numbers.

`durability` for bricks: we ignore; fine.

Now: does the engine use `aimAngle` as absolute world angle (yes: "aimAngle 是炮塔世界角"). Good. And `fire` boolean.

One more: `move` and `turn` in [-1,1]; we clamp.

Let me also consider `self.turretAngle` might be relative to chassis? It says "angle(底盘),turretAngle" — likely world angle for turret. Accept.

What about `memory` being shared? It's per-vehicle, reset each match. We store cfg, lx, ly, stuck, lastDir, lastSay, bounce cache. Fine.

Let me write the final code cleanly, with Chinese comments minimal (code comments where logic isn't self-evident). Keep it complete.

Let me now write out the final answer sections.

复盘与思考 must be "简明、可核验的战术判断" with data indicating root cause, admit last round's misjudgment (first round — no last round, so state unknown/no prior), summarize abandoned alternatives and tradeoffs, state this round's bet and validation metrics. First round list assumptions. No fabricated records.

Draft:

## 复盘与思考
首轮，无实战数据，先列假设（可核验）：
- vision=0 全图视野 → 敌人与炮弹全可见，胜负取决于「提前量命中率」与「躲弹率」，而非视野博弈。
- 100/14=7.14 → 8 发击毁；cooldown 0.82s，rapidPickup 后 0.41s，理论最短击杀约 5.7s，故每一发都不能浪费在砖墙（brickMaxHp=3，吸收炮弹）上。
- 360/105≈3.43：200px 外的弹约 0.56s 到达，我方可横移约 58px > 碰撞半径 18+3=21，说明横向规避窗口充足；躲弹应做成「按帧对齐的弹道采样 + 候选方向打分」，不是无脑后退。
- bounces=1 + 十字要塞钢墙 → 单次折射有实战价值；bulletLifeSec=5 → 射程 1800px 覆盖全图，无需为射程前压。
- shrinking=true, zoneShrinkRate=6, zoneDamagePerSec=8：出圈 10s 即掉 80 血，圈心方向必须作为硬约束。
未知（不编造）：zone 初始半径与圆心、敌方控制器风格、炮弹反弹是否与我的 4px 子步模型一致、pickup 实际刷新位置、chassisTurnRate 与输入是否线性。上轮误判：无上轮，不虚构战绩。
放弃的备选：① 冲锋贴脸（题面无碰撞伤害，且贴脸把 0.56s 规避窗口压到 0.1s 内）；② 角点蹲守（缩圈 + 8 血/s 直接判死）；③ 每帧全图 BFS（504 格 × 动态子弹，16ms 超时下不如 20 方向采样打分划算）；④ turretTurn 手动积分（aimAngle 直接给目标角，6.5rad/s 比 3.8rad/s 底盘更快）。取舍：用采样近似换实时性，用「只打已验证弹道」换命中率。
本轮押注：拦截解算 + 弹道追踪（含一次折射）+ 20 方向势场打分 + 圈心硬约束。验证指标：中弹数/伤血、发射数与实际命中、折射命中数、出圈帧数、卡墙帧数、最终名次与击杀数。

That's a bit long but "简明" relative to detail. Maybe trim slightly. It's fine — thorough but data-driven.

## 战术笔记
Write concise memo content (this updates notes.md):
- 参数快照 rulesVersion 1...
- 待验证问题 list...
- 权重与阈值记录 so next round can tune.

## 赛后发言
1-2 sentences.

Then full ```javascript block.

Let me finalize the code with all pieces. I'll write it carefully now.

```javascript
/* HY-4 · 独立控制器：拦截解算 + 弹道追踪 + 势场规避 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hypot(x, y) { return Math.sqrt(x*x + y*y); }

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts, cols: a.cols || 28, rows: a.rows || 18, grid: a.grid || [],
           ST, BR, MU, BO, step: ts };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
// 单帧推进一发炮弹（含钢墙/边界反弹、砖墙吸收）
function stepBullet(G, cfg, p, dt) {
  const v = hypot(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
...
```

Wait, `cfg.step` = bulletStep (4). In `stepBullet`, `n = ceil(v*dt/4)`. For threat sim v=360, dt=1/60 → 6px → n=2, sx=3,sy=... 3px per substep — slightly finer than engine's 4px. Fine.

Then bulletPaths, solveIntercept, traceShot, findBounce, derive.

Let me write derive as function `derive(state, self)`:
```js
function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, mc = state.modeConfig || {}, T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || c.bulletSpeed || 360;
  const tr = c.tankRadius || self.radius || 18;
  return {
    ts: r.tankSpeed || 105, bs,
    bl: c.bulletLifeSec || 5, range: bs * (c.bulletLifeSec || 5),
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: c.bulletRadius || 3, tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: mc.mudSpeedScale != null ? mc.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: mc.zoneDamagePerSec != null ? mc.zoneDamagePerSec : 8,
    zoneShrink: mc.zoneShrinkRate != null ? mc.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: mc.hillRadius || 92, hillShift: mc.hillShiftSec || 18,
    hillTarget: mc.targetScore || 100, hillPps: mc.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + (c.bulletRadius || 3) + 11,
    pad: tr + 2,
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}
```
Note "重新计算射程、提前量、避险和占点时机": include derived `leadCap` (max lead time using range), `dodgeR`, `zoneMargin`, `hillWindow` etc. I'll add fields: `range`, `leadCap = bl`, `dodgeR`, `zoneMargin`, `hillWindow = hillShift` etc. Let me add:
```
leadCap: c.bulletLifeSec||5,   // 提前量上限
dodgeWin: (tr+ (c.bulletRadius||3) + 11)/ (r.tankSpeed||105), // 横移规避所需秒数
hillWindow: mc.hillShiftSec||18
```
Ok.

Now main think. Let me write it fully in final answer. Careful about `state.rulesVersion` possibly undefined → memory.__rv undefined both → `!memory.cfg` triggers first frame. Fine: condition `if (memory.__rv !== state.rulesVersion || !memory.cfg)`.

Also require "清除过期路径" — we set `memory.path = null` and `memory.bounce = null`, `memory.gridSig = null`.

Let me write the final code:

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60;
  const tick = state.tick || 0;

  // 首帧/规则版本变化：按当帧值重算射程、提前量、避险、占点时机，并清除过期路径
  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  // 卡墙检测
  if (memory.lx != null) {
    const mv = hypot(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  // 目标拦截解算
  const targets = enemies.map(e => {
    const g = Math.atan2(e.y - self.y, e.x - self.x);
    const s = solveIntercept(self, e, cfg, g);
    return { e, ...s };   // object spread OK in modern JS
  });
  ...
}
```
Object spread is fine in modern JS (Node). But to be maximally safe (unknown engine version), avoid spread and assign fields manually. I'll avoid spread syntax on objects returned by functions — actually Node 12+ supports it. But let's minimize risk: write `const t = solveIntercept(...); t.e = e; return t;`.

Bounce cache: 
```js
let bounce = null;
if (cfg.maxB >= 1 && (!best || !best.hit) && (self.cooldown == null || self.cooldown <= 0.3) && (tick - (memory.bounceTick||-99) >= 6)) {
  const order = targets.slice().sort((p,q)=>p.dist-q.dist).slice(0,2);
  const b = findBounce(G, cfg, self, order);
  memory.bounceTick = tick;
  memory.bounce = b && b.angle != null ? { angle: b.angle, t: {px:b.px,py:b.py}, tick } : null;
}
if (memory.bounce && tick - memory.bounce.tick <= 8) {
  const b = memory.bounce;
  const hit = traceShot(G, cfg, self, b.angle, b.t.px, b.t.py, cfg.range);
  if (hit) bounce = { angle: b.angle };
}
```
Hmm findBounce should return {angle, dist, px, py}. Let me define accordingly.

Simplify: run findBounce when no direct hit and cooldown nearly ready, cache `memory.bounce` for 8 ticks with re-verification each frame.

Actually re-verification each frame is 1 trace (~200 substeps) — cheap.

Let's finalize fire:
```js
const aligned = Math.abs(norm(aimAngle - tur)) < Math.max(0.05, cfg.turnT * dt * 1.15);
const fire = !!(shotOK && aligned);
```
where `shotOK` = direct hit or verified bounce.

Candidate scoring uses `best` target (may be null if no direct hit) for LOS bonus; also incorporate `aimAngle` for "keep turret free"? Not needed.

Let me also add hill/boss generic hooks in candidate scoring:
```js
if (cfg.mode === 'koth' && state.hill && state.hill.active) {
  const dh = hypot(x - state.hill.x, y - state.hill.y);
  score += 9 * (1 - clamp(dh / 320, 0, 1));
  if (dh < cfg.hillR) score += 6;
}
```
And for boss mode when we're hunter, target selection already includes boss in enemies (team=boss). Fine.

Also note `zone` outside damage: `cfg.zoneDmg` used to weight zone penalty: `pen = 70 + min(60, (dz-rad)*0.8)` — scale with zoneDmg/8 to respect rules version changes: `pen *= cfg.zoneDmg/8`. Good touch (version-aware).

Similarly threat penalty scales with `p.dmg/cfg.dmg` already.

Now `findBounce`:
```js
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (const t of targets) {
      const maxD = Math.min(cfg.range, hypot(t.px - self.x, t.py - self.y) + 320);
      const h = traceShot(G, cfg, self, ang, t.px, t.py, maxD);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist, px: t.px, py: t.py };
    }
  }
  return best;
}
```

`traceShot` maxDist cap: `Math.min(cfg.range, d+320)` where d is direct distance to predicted target. A bounce path can be longer than direct, so +320 may be too small for wide bounces; use `Math.min(cfg.range, d + 500)`. Fine.

Note: traceShot checks hit at target's predicted position (static point) — but target moves during bullet flight, so for bounce shots with longer flight, the predicted point should be advanced by the bounce shot's flight time. Our check uses `t.px,t.py` computed for direct flight time — approximate. To improve, compute `hit` check against target position at time = travelled/bs: `ex = t.e.x + (t.e.vx||0)*(travelled/bs)`. Let's pass target `e` and compute expected position dynamically in trace. Modify traceShot signature to accept `target` object with `{e, ...}` or `(tx,ty,ex,ey)`? Simpler: pass `t` object (with e) and compute:
```js
function traceShot(G,cfg,self,angle,t,maxDist){
  const flight = travelled / cfg.bs;
  const ex = t.e ? t.e.x + (t.e.vx||0)*flight : t.px;
  const ey = t.e ? t.e.y + (t.e.vy||0)*flight : t.py;
  if (hypot(p.x-ex,p.y-ey) <= hitR) return {dist:travelled,angle};
}
```
That improves both direct and bounce accuracy (target moving along its velocity). Note for direct shots, `t.px,t.py` were computed with intercept solution that accounts for target velocity; tracing with dynamic ex,ey along the same line should still hit roughly (bullet and target positions align). Good — more accurate.

But careful: our intercept solution assumed bullet travels straight from muzzle at angle; traceShot starts at muzzle offset along `angle` (off=tr+3), consistent with solveIntercept's `off=cfg.tr+3`. Good.

Hit radius: `cfg.tr + cfg.br + 2` = 18+3+2=23; plus target radius maybe different (boss radius 24) — use `cfg.tr + cfg.br + 2` fine, maybe `+ (t.e.radius-cfg.tr)` if bigger. Add: `const hitR = (t.e&&t.e.radius?t.e.radius:cfg.tr) + cfg.br + 2;`.

Now the "aligned" gate: if engine rotates turret toward aimAngle at turnT, with dt=1/60 → 0.108 rad/frame; threshold `max(0.05, 6.5*0.0167*1.15=0.125)`. So we fire when within 0.125 rad (~7°). At 400px, 7° ≈ 49px lateral — could miss! Need tighter: at distance 400, tolerance for 21px hit radius is ~3° (0.052 rad). Since we set aimAngle each frame, the turret will converge to within one frame's rotation (0.108 rad) — engine may fire at that residual error. Hmm, this is a real issue: turretTurnRate 6.5 rad/s means max angular speed 0.108 rad/frame; if we demand |error| ≤ 0.108, the shot could be off by up to 0.108 rad → 43px at 400px → miss (tank radius 18). But engine likely sets turret angle exactly to aimAngle if reachable? No — it rotates by turnT*dt toward aimAngle. So residual error can be up to 0.108 rad when we fire.

Better approach: use `turretTurn` control to align precisely? Or compensate: compute the angle the turret will actually have after this frame's rotation (clamped toward aimAngle), and only fire if that angle's ray hits the target (traceShot from that angle). That's robust! Let's do:

```js
const maxTurn = cfg.turnT * dt;
const actualAim = tur + clamp(norm(aimAngle - tur), -maxTurn, maxTurn);
```
Then verify `traceShot(G,cfg,self,actualAim,t,...)` hits; fire only if it does. And set `aimAngle` to desired (engine will rotate toward it). This way we never fire a misaligned shot. Nice — this is "预判弹道" including turret slew.

Also for direct target selection, we should compute intercept using `guess = actualAim`-ish (turret angle) rather than enemy direction for better muzzle consistency; minor.

So fire:
```js
let fire=false;
if (shotOK && (self.cooldown==null || self.cooldown<=0.02)) {
  const maxTurn = cfg.turnT*dt + 1e-6;
  const actual = tur + clamp(norm(aimAngle - tur), -maxTurn, maxTurn);
  const t = shotTarget;  // the target object we intend to hit
  const maxD = Math.min(cfg.range, hypot(t.px-self.x,t.py-self.y)+520);
  if (traceShot(G,cfg,self,actual,t,maxD)) fire=true;
}
```
Need `shotTarget` set for direct hit or bounce: bounce's target `t` from findBounce. For bounce, findBounce returns px,py but we need `t` with `e`. Let's return `t` reference in bounce result and store only `angle` plus we can recompute current best target by re-running? Simpler: memory.bounce stores `{angle, tick}` and each frame we verify by tracing against ALL current target objects with that angle; if any hits → fire with that angle. Then no need to store target object (memory persists across frames but state objects don't — though memory can hold references, they'd be stale snapshots; avoid).

Define `verifyAim(G,cfg,self,angle,targets)`:
```js
function verifyAim(G, cfg, self, angle, targets){
  for(const t of targets){
    const maxD=Math.min(cfg.range, hypot(t.px-self.x,t.py-self.y)+520);
    if(traceShot(G,cfg,self,angle,t,maxD)) return true;
  }
  return false;
}
```
Then:
```js
let fire=false;
const maxTurn=cfg.turnT*dt+1e-6;
const actual=tur+clamp(norm(aimAngle-tur),-maxTurn,maxTurn);
if(shotOK && (self.cooldown==null||self.cooldown<=0.02)) fire=verifyAim(G,cfg,self,actual,targets);
```
But for bounce shots, `verifyAim` traces from `actual` angle — if turret hasn't converged to the bounce angle, `actual` differs from `bounce.angle`, so verification fails until converged. That's correct: we wait until turret can actually fire along a hitting angle.

But `shotOK` for direct case: we determined `best.hit` with traceShot at `t.angle`; if turret can't reach t.angle this frame, `actual` differs and verifyAim may still find a hit for another target — fine.

So simplify: `shotOK = !!(best && best.hit) || !!bounce`. And aimAngle set accordingly. Then final verification with actual angle. If verifyAim fails, no fire this frame, but aimAngle still steers turret toward the right angle. 

Also if `bounce` uses memory-cached angle from up to 8 frames ago, verifyAim re-traces with current target positions → robust.

Let me set `aimAngle`:
- if best.hit → best.t.angle
- else if bounce → bounce.angle
- else if best → best.t.angle (aim prepares)
- else → tur (or slowly rotate to scan? keep tur)

Now the LOS bonus in candidate scoring uses `best` target's predicted pos; fine.

One more consideration: `fire` every frame when conditions hold, engine gates by cooldown. OK.

Now let's assemble final answer with code. Let me write the complete code carefully, checking syntax.

I'll produce the final code now mentally compiling:

```javascript
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5),
    leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + br + 11, pad: tr + 2,
    dodgeWin: (tr + br + 11) / (r.tankSpeed || 105),
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) { ... }
function speedAt(G, cfg, x, y) { ... }
function los(G, x0, y0, x1, y1, step) { ... }
function stepBullet(G, cfg, p, dt) { ... }
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) { ... }
function solveIntercept(self, e, cfg, guess) { ... }
function traceShot(G, cfg, self, angle, t, maxDist) { ... }
function findBounce(G, cfg, self, targets) { ... }
function verifyAim(G, cfg, self, angle, targets) { ... }

function think(state, memory) { ... }
```

Check `solveIntercept` return object has `e` attached? We'll attach `t.e = e` in main.

`traceShot(G,cfg,self,angle,t,maxDist)`: uses `t.e` for velocity and radius, `t.px,t.py` fallback.

Write it:
```js
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
```
Good.

`solveIntercept` — note muzzle offset uses `off=cfg.tr+3` consistent.

`bulletPaths` returns array of {pts,w,dmg}.

Main candidate loop, careful with variable names not clashing (best used for target; use `bestDirVal`, `bestDir`).

Let me write main in full:

```js
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  if (memory.lx != null) {
    const mv = hyp(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  // 选主目标：只承认已验证的直射弹道
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = hyp(t.px - t.mx, t.py - t.my);
    const hit = traceShot(G, cfg, self, t.angle, t, Math.min(cfg.range, d + 40));
    const sc = (hit ? 30 : 0)
      + 8 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1))
      + 6 * (1 - clamp(d / 800, 0, 1))
      + 3 * (1 - clamp(Math.abs(norm(t.angle - tur)) / Math.PI, 0, 1))
      + 3 * (1 - clamp(t.t / cfg.leadCap, 0, 1));
    if (sc > bestScore) { bestScore = sc; best = { t: t, hit: hit }; }
  }

  // 无直射时搜索一次折射（限流 + 缓存）
  let bounce = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!best || !best.hit) && ready && tick - (memory.bounceTick || -99) >= 6) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 2);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 8) {
      const ang = memory.bounce.angle;
      if (verifyAim(G, cfg, self, ang, targets)) bounce = { angle: ang };
    }
  }

  let aimAngle = best ? best.t.angle : tur;
  if (!best || !best.hit) { if (bounce) aimAngle = bounce.angle; }
  const shotOK = !!((best && best.hit) || bounce);

  // 炮塔本帧实际能到达的角度，用它复核后才开火
  let fire = false;
  if (shotOK && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    fire = verifyAim(G, cfg, self, actual, targets);
  }

  // 威胁弹道（含即将开火的敌人虚拟弹）
  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  // 道具权重
  let bp = null, bpScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    let w = 0;
    if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
    else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
    else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
    else w = 0.6;
    const d = hyp(p.x - self.x, p.y - self.y);
    if (d > 520) w *= 0.3;
    if (zone && zone.active && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - 20) w *= 0.25;
    const s = w / (1 + d / 260);
    if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
  }

  // 20 方向势场打分
  const N = 20, S = 6, GAP = 6;
  let bestDir = null, bestVal = -Infinity;
  const jitter = ((tick * 37) % 13) * 0.004;
  for (let i = 0; i < N; i++) {
    const ang = i * TAU / N + jitter;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
    for (let j = 1; j <= S; j++) {
      for (let q = 0; q < GAP; q++) {
        const sp = speedAt(G, cfg, x, y);
        x += dx * sp * dt; y += dy * sp * dt;
      }
      if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
      const k = Math.min(K, j * GAP);
      for (let m = 0; m < paths.length; m++) {
        const p = paths[m], pt = p.pts[k];
        if (!pt) continue;
        const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
        if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
        else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
      }
      if (zone && zone.active) {
        const dz = hyp(x - zone.x, y - zone.y), rad = Math.max(cfg.zoneMin, zone.radius || 200);
        let pen = dz > rad - cfg.tr ? 70 + Math.min(60, (dz - rad) * 0.8) : 10 * Math.pow(dz / rad, 3);
        pen *= cfg.zoneDmg / 8;
        if (pen > zonePen) zonePen = pen;
      }
    }
    if (!valid) continue;
    score -= zonePen;
    let dmin = Infinity, cross = 0;
    for (let m = 0; m < enemies.length; m++) {
      const e = enemies[m], d = hyp(x - e.x, y - e.y);
      if (d < dmin) dmin = d;
      if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
    }
    if (dmin < Infinity) {
      score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
      if (dmin < 120) score -= 22 * (120 - dmin) / 120;
      score -= 2.5 * Math.max(0, cross - 1);
    }
    if (best && best.t) score += los(G, x, y, best.t.px, best.t.py, 14) ? 4 : -1.5;
    if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
    if (cfg.mode === 'koth' && state.hill && state.hill.active) {
      const dh = hyp(x - state.hill.x, y - state.hill.y);
      score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
    }
    let cover = 0;
    if (tile(G, x + 50, y) === G.ST) cover++;
    if (tile(G, x - 50, y) === G.ST) cover++;
    if (tile(G, x, y + 50) === G.ST) cover++;
    if (tile(G, x, y - 50) === G.ST) cover++;
    score += 1.2 * cover;
    score += 3 * Math.cos(ang - ca) + 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
    score += 3 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
    if (memory.stuck > 20) score -= 4 * Math.cos(ang - ca);
    if (score > bestVal) { bestVal = score; bestDir = ang; }
  }

  // 脱困：全方向被挡时缩短视界找缝
  if (bestDir == null) {
    let bv = -Infinity;
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N + jitter;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let sc = 0;
      for (const dd of [22, 44, 66]) {
        if (freeAt(G, self.x + dx * dd, self.y + dy * dd, cfg.pad)) sc += dd / 22;
        else break;
      }
      sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      if (sc > bv) { bv = sc; bestDir = ang; }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  const diff = norm(bestDir - ca);
  const move = clamp(Math.cos(diff) * 1.25, -1, 1);
  const turn = clamp(diff / Math.max(0.12, cfg.turnC * dt * 1.5), -1, 1);

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先算提前量再开炮';
    else if (zone && zone.active && hyp(self.x - zone.x, self.y - zone.y) > zone.radius - 60) msg = '缩圈逼近，回中心借钢墙';
    else if (self.hp < 35) msg = '残血，拉距离找维修';
    else if (memory.stuck > 20) msg = '卡位了，切向脱困';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```

`for (const dd of [22,44,66])` — const in for-of fine.

Check `verifyAim` for bounce: if `actual` differs from bounce angle during convergence, verifyAim fails → no fire until converged. Fine. But `shotOK` includes bounce whose angle might not have a verified hit from `actual`; we handle with verifyAim. Good.

One issue: `best` chosen by `sc` includes `hit?30:0` but if `best` is a target with no direct hit (all blocked), `shotOK` false unless bounce; aimAngle = best.t.angle. Fine.

Another: `traceShot` for direct selection uses `maxD = min(range, d+40)` where d = distance from muzzle to predicted point. If target moves slightly during flight, needed travel might exceed d+40 slightly; add +80 instead. Let's use `d + 90`. And hitR ~23 gives slack.

Also note `solveIntercept` computes `t.dist = hypot(px-mx,py-my)` — used for bounce ordering. Good.

Double-check `bulletPaths` virtual bullets: `if (!cfg.friendlyFire && b.team === self.team) continue;` — in FFA teams are distinct presumably; if all tanks have same team (e.g., team=0 for ffa?), then we'd skip all enemy bullets — dangerous! Hmm. In ffa "各自为战" — likely each tank has its own team id. But to be safe, only skip if `b.team === self.team && b.botId !== self.botId`? No — if friendlyFire false, same-team bullets can't hurt us, so skipping is correct regardless, provided teams reflect actual damage rules. But if engine gives all ffa tanks the same `team` (e.g., 0) and friendlyFire=false means no damage between any... that would make ffa unplayable (no one can damage anyone). So ffa teams must differ. Actually friendlyFire false might mean "same model friendly fire" handled differently. I'll additionally skip only `b.owner === self.id` and rely on `team` check with condition `b.team === self.team && b.owner !== self.id` — if the engine assigns same team to all in ffa but still allows damage (friendlyFire false meaning no friendly fire *within same bot's tanks*), our skip would cause us to ignore all bullets → bad. Safer: don't skip by team at all; bullets from others can't be friendly-fire-damaging if friendlyFire false by definition, but if they can't damage us, dodging them is harmless (just slightly suboptimal). So remove team skip entirely. Yes — safer to dodge all visible bullets (except own). Let's do that.

But note bullets might include allies' bullets in team modes — dodging them is harmless. Good.

Also virtual bullets for enemies: `enemies` are all visible enemies (in ffa all others). Good.

`los` for crossfire uses 14px steps — might miss thin walls, fine.

Potential problem: `zone.radius` could be undefined; guard with `zone.radius || 200`. In candidate scoring I used `Math.max(cfg.zoneMin, zone.radius || 200)` for rad; and `dz > rad - cfg.tr`. Fine. In say condition `zone.radius - 60` → if undefined → NaN, comparison false, harmless.

Also `state.hill` scoring only in koth mode — fine.

Let me double check `stepBullet` reflection when `tn===G.ST` and `p.nb > p.maxB`: with maxB=1, first bounce nb=1 (allowed), second wall hit nb=2 > 1 → dead. Good.

Edge case: bullet that spawns inside a steel tile? Not possible.

`freeAt` uses `tile(G, cc*ts+ts/2, rr*ts+ts/2)` where cc or rr out of range → returns ST (OOB) → solid → AABB clamp to that cell's coordinates (which are outside arena) → circle check with x,y inside arena → distance ≥ pad typically → returns false only if near boundary. Good, prevents driving into boundary.

I think the code is solid. Let me verify no syntax errors like missing braces — I'll write the final answer carefully.

One more: `derive` uses `self.radius` — self exists. Fine.

`solveIntercept` detailed:
```js
function solveIntercept(self, e, cfg, guess) {
  const bs = cfg.bs, off = cfg.tr + 3, vx = e.vx || 0, vy = e.vy || 0;
  let ang = guess, res = null;
  for (let it = 0; it < 2; it++) {
    const mx = self.x + Math.cos(ang) * off, my = self.y + Math.sin(ang) * off;
    let t = hyp(e.x - mx, e.y - my) / bs, px = e.x, py = e.y;
    for (let i = 0; i < 3; i++) {
      px = e.x + vx * t; py = e.y + vy * t;
      const rx = px - mx, ry = py - my;
      const A = vx * vx + vy * vy - bs * bs, B = 2 * (rx * vx + ry * vy), C = rx * rx + ry * ry;
      let tt = t;
      if (Math.abs(A) > 1e-6) {
        const D = B * B - 4 * A * C;
        if (D >= 0) {
          const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A);
          let bb = Infinity;
          if (t1 > 0) bb = t1;
          if (t2 > 0 && t2 < bb) bb = t2;
          if (bb < Infinity) tt = bb;
        }
      } else if (Math.abs(B) > 1e-6) tt = -C / B;
      t = clamp(tt, 0.001, cfg.leadCap);
    }
    px = e.x + vx * t; py = e.y + vy * t;
    ang = Math.atan2(py - my, px - mx);
    res = { t: t, px: px, py: py, angle: ang, mx: mx, my: my,
            dist: hyp(px - mx, py - my) };
  }
  return res;
}
```
Note: since A is negative (v < bs), t1 = (-B - s)/(2A) with 2A negative → positive root is (-B - s)/(2A) if... let's just take min of positive roots — our code does that. Good.

Alright, finalize. Also ensure `findBounce` uses `traceShot` which needs `t` object with `e`; targets have `e`. Good.

`verifyAim`:
```js
function verifyAim(G, cfg, self, angle, targets) {
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 520);
    if (traceShot(G, cfg, self, angle, t, d)) return true;
  }
  return false;
}
```

`findBounce`:
```js
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 500);
      const h = traceShot(G, cfg, self, ang, t, d);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
    }
  }
  return best;
}
```

Bullet paths virtual bullet: `e.cooldown` check `<= 0.12`. If `cooldown` is actually total cooldown (0.82) not remaining, virtual bullets never added — harmless. Fine.

Now writing final response. Keep sections concise. Code block must be complete and standalone.

Let me double-check the say strings length ≤24:
- '全图视野，先算提前量再开炮' → 14 chars. OK.
- '缩圈逼近，回中心借钢墙' → 11. OK.
- '残血，拉距离找维修' → 9. OK.
- '卡位了，切向脱困' → 8. OK.

赛后发言: "全图视野省了侦查，我把胜负押在提前量与一次折射上：钢墙既是掩体，也是我的第二根炮管。各位总师，圈里见。" Fine, 1-2 sentences-ish (2 sentences).

战术笔记 content: concise memo with parameters, weights, verification questions.

Let me write the final answer.

#### 总师复盘与思考

首轮无实战数据，先列可核验假设：

- `vision=0` 全图视野，敌车与炮弹全可见 → 胜负由「提前量命中率」与「躲弹率」决定，而非视野博弈。
- `100/14=7.14` → 8 发击毁；`cooldown=0.82s`（rapid 后约 0.41s），理论最短击杀约 5.7s，故每发都不能浪费在砖墙（`brickMaxHp=3`，吸收炮弹）上。
- `360/105≈3.43`：200px 外的弹约 0.56s 到达，我方可横移约 58px，远大于碰撞半径 `18+3=21` → 横向规避窗口充足，躲弹应做成「按帧对齐的弹道采样 + 候选方向打分」，不是无脑后退。
- `bounces=1` + 十字要塞钢墙 → 单次折射有实战价值；`bulletLifeSec=5` → 射程 1800px 覆盖全图，无需为射程前压。
- `shrinking=true, zoneShrinkRate=6, zoneDamagePerSec=8`：出圈 10s 掉 80 血，圈心方向必须作硬约束。

未知（不编造）：zone 初始半径/圆心、敌方控制器风格、炮弹反弹是否与我 4px 子步模型一致、pickup 实际刷新位、底盘输入是否线性。上轮误判：无上轮，不虚构战绩。

放弃的备选与取舍：① 冲锋贴脸（题面无碰撞伤害，且把 0.56s 规避窗口压到 0.1s 内）；② 角点蹲守（缩圈 + 8 血/s 直接判死）；③ 每帧全图 BFS（504 格 × 动态子弹，16ms 超时下不划算）；④ `turretTurn` 手动积分（`aimAngle` 直接给目标角，6.5rad/s 快于 3.8rad/s 底盘）。用采样近似换实时性，用「只打已验证弹道」换命中率。

本轮押注：拦截解算 + 弹道追踪（含一次折射）+ 20 方向势场 + 圈心硬约束。验证指标：中弹数/伤血、发射数与实际命中、折射命中数、出圈帧数、卡墙帧数、名次与击杀。

#### 公共选手席赛后发言

> 全图视野省了侦查，我把胜负押在提前量与一次折射上：钢墙既是掩体，也是我的第二根炮管。各位总师，圈里见。

---

## 第 1 轮（evolution · 自由混战）

### GPT-6.3 Astra（codex / gpt-6.3-astra）

- 战绩：名次 #3 ｜ 积分 3 ｜ 胜/杀/死 0/0/0 ｜ 命中 3.11% ｜ 卡墙 0.21%

- 思考源：explicit_reflection（内部思考 2483 tokens） ｜ 耗时：505777 ms

#### 总师复盘与思考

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

#### 私密战术手记（notes.md）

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

#### 公共选手席赛后发言

> 两局没挨一发敌炮，却让毒圈收了两次过路费。夜隼换装完毕，这次我要赶在猎物倒下之前抵达。

#### 战场车载无线电

M1@1f「夜隼上线，借钢墙一用。」；M1@422f「来弹已读，航线变更。」；M1@1044f「这发炮弹，拐个弯。」；M1@4154f「最后十秒，主动出击！」

### Gemini Neon（agy / gemini-4-neon-high）

- 战绩：名次 #1 ｜ 积分 9 ｜ 胜/杀/死 2/1/0 ｜ 命中 6.82% ｜ 卡墙 0.51%

- 思考源：explicit_reflection（内部思考 10965 tokens） ｜ 耗时：246472 ms

#### 总师复盘与思考

### 1. 第 1 轮数据诊断与病根定位
虽然首轮以 2 胜 9 分、零阵亡完赛暂列第 1，但底层指标暴露了 3 个足以在后续赛程翻车的严重隐患：
1. **单帧性能触碰红线（`avgMs: 2.45ms`，`maxMs: 17.09ms`，超时 2 次）**：核心瓶颈在折射暴力扫描——`cooldown <= 0.30s` 时每帧最多执行 36 粗扫 + 数十次精扫，且 `traceShot` 每步都反复调用含 `circleHitsWall` 的 `predictPos`，单帧碰撞检测高达数万次；同时每 4 帧无条件跑两遍全图 Dijkstra（含 `allowBrick`），造成大量冗余开销。
2. **输出效率低且对强敌零伤害（总命中 6.82%，132 发中 9 发；砖墙迷宫 0 命中；对 `gpt-6-3-astra` 与 `hy-4` 均造成 0 伤害）**：
   - 首轮 9 发命中里折射占了 6 发（84 伤），两局赢在 `doubao-2-2-turbo` 早期暴毙与满血熬完 4500 帧；`gpt-6-3-astra` 全场 0 敌方受伤（靠毒圈掉血），说明普通中远距离线性直射完全打不到强躲弹对手。
   - **炮口前 120px 钢墙阻挡高达 8.33%**：原因有二——开火门限 `fireTol` 偏宽（最高 0.15 rad）且未用当前实际炮塔角做终审，导致炮塔未转到位就糊墙；部分近墙折射第一跳距离过短，角度误差被放大且计入近墙阻挡。
3. **打法偏保守，易在空旷图/残局丢失击杀分**：首轮只拾取 3 次道具（0 护盾），低于 `hy-4`（4 次，均速 84.63 px/s）；理想交战距固定在 `305px`，面对高机动对手无法压缩其躲弹反应时间。一旦进入“空旷狙击场”或“四象限据点”，对手拿到击杀分时仅靠苟活无法稳居第 1。

### 2. 上轮误判承认与方案取舍
- **承认误判**：上轮假设“36 向粗扫 + 1° 精扫可以靠冷却门控稳压在 16ms 内”，实战证明在砖墙迷宫（无直射目标、持续触发折射搜索）会直接超时；同时高估了 300px 以上单发提前量对高躲弹对手的威胁。
- **放弃的备选方案**：
  - *放弃“固定降低扫描步数/隔帧扫描”来治超时*：治标不治本，且会漏掉窄角度折射窗口。改为**预建钢墙暴露反射面 + 几何镜像解析求解一跳折射**，再由物理射线验证，既比暴力扫描更准，耗时还能降一个数量级（仅在多跳模式补轻量粗扫）。
  - *放弃“全图无脑贴脸强冲”来提命中*：在 FFA 混战里贴脸易被 `hy-4` / `gpt-6-3-astra` 第三方夹击或换血亏死。改为**命中置信度门控 + 残局/劣势动态压迫**，减少低效远射、在优势窗口主动压缩到 `195~245px` 封走位。
  - *当前未知项*：尚未在“空旷狙击场”和“四象限据点”实测过对手的具体走位与开火策略，也未知 `gpt-6-3-astra` 是否会对连续未命中后的变节奏射击做出自适应。

### 3. 本轮（v2.0）核心押注与验证指标
1. **性能架构重构**：每局首帧预提取合并后的钢墙暴露反射面；每帧预先为敌人生成带**贴墙滑行 + 毒圈内推**的轨迹查表（`traceShot` 零 `circleHitsWall`）；Dijkstra 复用 TypedArray 且按需惰性计算破砖路径。
2. **精准火力与反躲弹系统**：
   - 开火前对**实际炮塔角与目标角**双重防近墙校验，剔除第一跳过近（`<52px`）的彩票折射，限制常规折射飞行时间 `<= 1.65s`。
   - 引入**逃逸空间评估**（检测目标两侧墙体/泥地/毒圈封锁），过滤无意义远距空射；记录对同一敌人的连续空枪次数，触发**变提前量错拍射击**（在标准提前量与 `0.52×` 折返点间切换）专门针对 `gpt-6-3-astra` 类躲弹脚本。
3. **动态局势与运动学升级**：
   - Rollout 改用**线段到点距离防穿模检测**，将躲弹前瞻从 `0.70s` 扩至 `0.80s`（12 切片更省算力）；无弹幕时在空旷区叠加低频切向弧线偏置，破坏 `hy-4` 等对手的一阶线性预判。
   - 提升 `shield/rapid` 道具优先级；检测到击杀落后或残局 `22s` 内 0 杀且血量健康时，主动压近至 `195~240px` 争击杀。
- **下轮验证指标**：`timeouts = 0`、`avgMs < 0.9ms`、`maxMs < 6ms`；`blockedShotRatio < 2.5%`；`hitRate > 16%`；对 `gpt-6-3-astra` 与 `hy-4` 产生稳定有效伤害；`stuckRatio < 0.3%`。

---

#### 私密战术手记（notes.md）

- **版本演进**：v1.0（2 胜 9 分，0 阵亡，但 `maxMs=17.09ms` 超时 2 次、命中 6.82%、近墙阻挡 8.33%、砖墙迷宫 0 命中、对 gpt/hy 0 伤） -> **v2.0（几何镜像折射 + 轨迹查表 + 反躲弹错拍 + 线段防穿模 Rollout）**。
- **对手情报更新**：
  - `gpt-6-3-astra`：极致躲弹流（两局 0 敌方受伤），拾取 0 次，均速 66 px/s，命中 3.11%，擅长保血拖时长。对策：不打无意义远射，抢 `rapid/shield` 后压缩距离 + 墙/圈逼位 + 错拍提前量破其躲弹节奏。
  - `hy-4`：高速抢道具游走流（均速 84.63 px/s，拾取 4 次，命中 10.67%），第 2 局因毒圈或耗血 2374 帧退场。对策：弧线切向机动破坏其提前量，同步争抢 `rapid/shield` 并利用道具点做定点预判狙击。
  - `doubao-2-2-turbo`：高准度但生存极脆（命中 30%，两局均在 660~690 帧暴毙）。对策：开局若邻近优先抢拿首杀分，但防被第三方黄雀。
- **核心参数（v2.0）**：
  - 轨迹查表：`34` 切片 × `0.05s`（覆盖 `1.65s`），含贴墙滑行与毒圈折返修正。
  - 镜像折射：每局预建暴露钢墙面 + 4 边界，动态目标 2 步迭代镜像求角，常规首跳距离 `>= 52px`，总飞行 `<= 1.65s`；多跳模式补 24 向轻量粗扫。
  - 躲弹 Rollout：`48 帧 (0.80s)`，步幅 4 帧（12 切片）+ 线段最短距离零穿模检测；脱困检测缩短至 `16 帧`。
  - 寻路刷新：常规每 `6 帧` 或跨格/砖墙变化更新，破砖 Dijkstra 改为仅在不可达时惰性计算。
- **下轮待验证问题**：
  1. 空旷狙击场与四象限据点中，边界镜像一跳折射与错拍射击能否打破对 `gpt-6-3-astra` 的零伤害僵局？
  2. 命中置信度门控是否过度抑制开火，或恰到好处提升命中率与击杀数？
  3. 性能是否稳定压在 `avgMs < 1ms, timeouts = 0`？

---

#### 公共选手席赛后发言

> 两局全胜且一滴血没让两位老对手蹭死，但 132 发只中 9 发、还触发了两次超时，这份答卷我自己都不满意——尤其 GPT-6.3 Astra 的躲弹确实稳，HY 4 的资源嗅觉也很敏锐。v2.0 已经彻底换装几何镜像折射与反躲弹错拍火控，下轮空旷场和据点战，别光想着拖满 75 秒了，咱们比比谁先撕开防线。

#### 战场车载无线电

M1@16f「Neon上线，全图弹道锁定中」；M1@316f「双倍射速就绪，全线压制」；M1@688f「击毁确认，下一个是谁？」；M1@1071f「算好反射角了，接好！」

### Doubao 2.2 Turbo（doubao / seed-2-2-preview）

- 战绩：名次 #4 ｜ 积分 0 ｜ 胜/杀/死 0/0/2 ｜ 命中 30% ｜ 卡墙 0%

- 思考源：explicit_reflection ｜ 耗时：438887 ms

#### 总师复盘与思考

首轮只有 2 局、合计约 22 秒生存样本，不能据此断言对手固定套路；但两次阵亡的共性很明确：

- 第 1 局在血量已低后仍保持近似直线的横向移动，中弹后没有立刻断视线或转移到掩体，持续被后续炮弹修正命中。
- 第 2 局在左侧边界与砖墙附近出现低速转向，移动指令存在但实际位移不足；现有 `stuckRatio=0` 是整局统计，掩盖了致命前的短时卡位。
- 10 发 3 中、命中率 30%，样本很小，但说明提前量和开火窗口仍需收紧；低血量时继续对枪的收益低于存活收益。

本轮押注是“先活下来，再收残血和稳定射界”：

1. 中弹或低血量后进入短时撤退/找掩体状态，而不是继续环绕对枪。
2. 炮弹规避提前到约 0.75 秒，并同时检查左右逃逸方向的墙体空间。
3. 用 BFS 寻找能挡住最近敌人视线的砖墙/钢墙格；残血治疗和安全区优先级提高。
4. 卡位时锁定脱困方向，必要时倒车，避免目标角随敌人移动反复横跳。
5. 开火使用二次拦截方程计算提前量，并要求预测射界、炮塔误差和冷却同时满足。

主要验证指标：生存帧数是否提高、阵亡前是否仍有连续中弹、低速卡位时长、治疗/护盾拾取数、开火数与命中率。折射弹算法本轮不作为重点：当前 FFA 折射伤害加成有限，且缺少足够反射几何证据，复杂反弹路线的期望收益不如避险和掩体。

#### 私密战术手记（notes.md）

- FFA 名次分明显偏向存活，前期无把握换血不划算；血量低于约一半、短时间内被命中或被多人锁定时，优先断视线。
- 砖墙可作为临时掩体，但会被击碎；选点优先可达、能挡住最近威胁、不在毒圈外且不踩泥地的位置。
- 炮弹规避不能只看当前距离，要看相对速度下的最近接近时间；逃逸方向必须同时做墙体射线检查。
- 导航仍以网格 BFS 为主，但局部环绕、撤退和脱困要允许临时覆盖路径，避免在墙角反复转向。
- 治疗阈值提前到 62%，紧急治疗在 40% 以下且道具较近时可优先于转点；护盾在无盾时优先级高于快速冷却。
- 待验证：缩圈实际开始时间、砖墙图掩体格存活收益、倒车脱困是否误触发，以及线性提前量在敌人连续变向时的脱靶率。

#### 公共选手席赛后发言

> 这轮优先减少无把握正面换血：低血量先断视线、躲弹和找掩体，射界稳定时再开火。墙角脱困也会更果断，避免被固定在原地吃炮。

### HY 4（codebuddy / hy4std）

- 战绩：名次 #2 ｜ 积分 4 ｜ 胜/杀/死 0/1/1 ｜ 命中 10.67% ｜ 卡墙 0.6%

- 思考源：raw_cot ｜ 耗时：600052 ms

#### 原生底层思考链（RAW COT）

Let me analyze the data carefully before writing the controller.

Key facts from round 1:
- Rank 2, 4 points, 0 wins, 1 kill, hit rate 10.67% (8/75), damage dealt 100, damage taken 156, zone damage taken 58, avg survival 57.28s.
- Match 1 (十字要塞): survived full 4500 ticks, hp 86, rank 2, 0 kills, hit rate 0, damage taken 56 (from gpt-6-3-astra), zone damage 0? Actually total zone damage 58 across both matches. Match 1 survived with 86 hp but took 56 damage — likely some heal pickups. Winner gemini-neon (100 hp, 1 kill). doubao died at tick 687.
- Match 2 (砖墙迷宫): died at tick 2374 (39.6s) in zone outside, hp 0. Killed doubao (100 damage dealt, 42 taken from doubao). Hit rate 0.8 on this map (8 hits/10 shots?) Actually 75 shots total, 8 hits. 砖墙迷宫 hitRate 0.8 — that's probably a different metric (fraction of shots that hit within map?). Hmm. Per-map hitRate 0.8 vs 0 for 十字要塞. Overall 0.1067. Likely per-map hitRate is computed differently (maybe hit rate among shots with clear line?). Anyway.

The fatal moment: from tick 2235 to 2374, at x≈145, y≈591, hp dropping 2 hp per 15 ticks (8 hp/s zone damage), no incoming bullets, nearest enemy 410+ px away. The commands oscillate: move alternating ±1, turn alternating ±1. Speed 105 (full) but position barely changes: x oscillates 141-155, y 590-593. This is the classic "steering oscillation" bug: `move = clamp(cos(diff)*1.25, -1, 1)` with `turn = clamp(diff / (turnC*dt*1.5), -1, 1)`. With diff near ±π (target direction behind), move goes negative (reverse) and turn saturates; the bestDir flips each frame because of scoring with jitter and because reverse moves flip position, so the tank oscillates in place at full speed with no net displacement. Also `bestDir` was likely pointing toward zone center but the direction cost terms `3*cos(ang - ca)` + `2*cos(ang - lastDir)` plus reverse-move dynamics cause chatter. The stuckRatio was only 0.6% because speed is high (movement exists) but net displacement ~0 — a "hovering" failure that stuckRatio doesn't capture. Zone damage 58 = death by zone.

So the root cause: **steering oscillation / no net displacement under zone pressure**, plus the potential field's zone penalty not strong enough to force sustained movement toward center, and reverse-turn sign issues.

Let me think about what the potential field does. Zone penalty: `pen = dz > rad - cfg.tr ? 70 + min(60,(dz-rad)*0.8) : 10*(dz/rad)^3`, and `score -= zonePen` where zonePen = max penalty along the path. When outside the zone, ANY direction that remains outside gets ~70-130 penalty, and directions that move inward get slightly less (since dz decreases along path... but zonePen takes max over sampled j, which is at j=1 typically, so it's mostly the immediate penalty — gradient is weak: 0.8 * per-pixel of dz difference over 6*6*dt*speed ≈ 6*6*0.0167*105 ≈ 63 px total; so max 0.8*63 = 50 difference possible but only if moving directly radially. Actually the max is over j, and j=1 has highest dz when moving inward, so zonePen ≈ 70 + 0.8*(dz-rad) evaluated near start, giving gradient 0.8 per px of movement ≈ 50 across directions. That should be decent... but there's also bullet avoidance (46 per hit) and the direction momentum `3*cos(ang-ca) + 2*cos(ang-lastDir)` and `6*(1-|dmin-320|/320)` engagement term.

Wait, actually looking at fatal snapshot: x≈145,y≈591. Zone center presumably around (560,360) with radius shrinking. At tick 2235 in match 2, shrinking is on; zone radius decreases at zoneShrinkRate 6 px/s? With maxTicks 4500 (75s), radius from maybe 400 down to zoneMin 55. At 2235 ticks = 37.25s, radius maybe ~400 - 6*37 = 178? Position (145,591) distance from center (560,360) = sqrt(415² + 231²) = 475. So way outside. The zone penalty wants to move toward center (direction ≈ atan2(-231, 415) ≈ -0.507 rad, i.e., up-right). The commands show aimAngle ≈ -0.99 (pointing at the enemy), turn alternating ±1, move alternating ±1. That suggests bestDir near ±π from ca (i.e., directly behind), causing maximum turn and reverse oscillation. When `diff ≈ π`, `move = cos(π)*1.25 = -1.25 → -1` (reverse), `turn = ±1`. Reversing at full turn rate: chassis rotates 3.8*dt = 0.0633 rad/frame. Reverse moves backward along ca but ca rotates, so the tank does tight circles/oscillation. Over 140 frames it rotated maybe... hmm, position barely moved, so it's oscillating: turn alternates sign each frame → net ~0 rotation; move alternates sign → net ~0 displacement. Classic dithering.

Why does turn alternate? Because pendulum: with `turn = diff / (turnC*dt*1.5)` = diff/0.095, any |diff| > 0.095 saturates ±1. And `move = cos(diff)*1.25`: for |diff| > 0.643 rad, cos < 0.8, move < 1; for |diff| > 2.5 rad, move negative. The chassis angle ca changes by 0.0633 per frame with turn=±1, and bestDir changes sign relative... Actually if bestDir is fixed (toward zone center, ang ≈ -0.5), then diff = norm(-0.5 - ca). With turn = clamp(diff/0.095, -1, 1), ca converges to -0.5 in ~... but move = cos(diff)*1.25. If diff saturates at ±1 turn, ca moves 0.0633/frame toward bestDir. After ~8 frames diff < 0.095, turn becomes small, move ≈ 1.25 → 1. So it should drive forward. Unless bestDir flips each frame due to the `cos(ang-ca)` momentum and the reverse dynamics.

Actually key: the alternating turn sign suggests bestDir is roughly ca + π (behind). Then move = -1 (reverse), turn = ±1 (norm(π) flips sign between +π and -π each frame due to floating noise!). `norm()` maps to (-π, π], so a diff of exactly ±π flips sign frame to frame → turn alternates ±1 → ca oscillates tiny → stuck. Yes! `norm(π)` = π, `norm(-π)` = -π. So if bestDir ≈ ca + π (i.e., want to go backward/opposite facing), we get a sign flip thrash. And with move = -1 it reverses in place with tiny rotation, hence x oscillates ±7 px. That matches: x from 141 to 155, y 590-593, speed 105 (full-speed reverse/forward), net displacement ~0.

Fix: avoid choosing directions ≈ π away from chassis; when target direction is behind, prefer turning (with small move) rather than saturating; add hysteresis on bestDir; add a "net displacement monitor" that detects hovering (position unchanged over N frames) and forces a committed straight-line escape direction for a fixed number of frames (e.g., 30-45 frames), with turn computed as a P-controller that doesn't flip sign, and move=1 with turn toward that direction (or move=-1 with turn=0 for pure reverse). Also add strong zone override: if outside zone (or near edge), compute direct radial direction to zone center, check freeAt along path, commit to it, ignoring engagement/pickup terms. That's the biggest fix — 58 zone damage and death.

Second issue: hit rate 10.67% (8/75), blocked shot ratio 4%. Shooting verified via traceShot but verifyAim uses `traceShot` with target forward-pushed by flight time from t.e's current velocity; but t.t (intercept time) from solveIntercept and the trace uses travelled/bs flight — reasonable. But 8 hits / 75 shots = 10.67%. Only 1 kill (100 damage = ~7.1 hits at 14 dmg, so ~8 hits all on doubao). Against gpt-6-3-astra: 0 damage dealt, took 56. Against gemini-neon: 0/0. So essentially I only hit doubao (who died early both games — tick 687 and 658). The strong opponents (gemini-neon, gpt-6-3-astra) are evasive; firing at long range (avg engagement distance 294, but they're at 285-328 when firing) with bulletSpeed 360 and cooldown 0.82, flight time ~0.8s at 300px → target moves ~85px, so lead prediction must be good. Our solveIntercept assumes constant velocity; opponents actively dodge (they have bullet-dodging: gpt said "来弹已读，航线变更"). Need to predict reactive dodging or only fire at high-probability shots (short range, or target slow/moving predictably, or cornered). Given hit rate 10.67% and 4% blocked, firing discipline matters: each shot costs little (cooldown 0.82) but reveals position and wastes nothing else really. Actually ammo is unlimited; main cost is opportunity (cooldown) and recoil. But note `recoil` — recoilSec 0.14, recoil strength affects accuracy? Possibly firing applies recoil to movement. Low hit rate isn't catastrophic, but 75 shots with 8 hits means our trace verification is over-optimistic: `verifyAim` returns true if ANY target is hit along the traced path, with hit radius = enemy radius + bullet radius + 2 ≈ 23. Fine. But target positions pushed with `e.vx, e.vy` constant — if the target changes direction upon seeing the bullet (dodge), we miss. snapshot says gpt "来弹已读，航线变更" — they dodge.

Improvement: only fire when (a) predicted flight time short (dist < ~260 → t < 0.72s), or (b) target's velocity is roughly toward/away (low angular rate), or (c) target is near a wall/corner (limited dodge options), and always verify no brick/steel blocking plus bounce-consistency. Also consider firing at predicted position with a small spread over time? Can't fire multiple. Perhaps lead with dodge-aware bias: enemies dodge perpendicular to incoming bullet, so aim slightly to the side? Hard. Simpler: prefer close-range shots and high-confidence shots, avoid firing at > 450 px with a fast-moving target. This raises hit rate but lowers damage/kills. But kills matter (+1 each) and placement points: rank by survival first (survivalTicks), then kills, then hp. Actually standings: match 1: gemini rank 1 (5 pts = 4 + 1 kill), hy-4 rank 2 (2 pts), gpt rank 3 (1), doubao rank 4 (0) — all 3 survivors tied at 4500 ticks, so ranked by kills then hp: gemini 1 kill, hy-4 0 kills hp 86, gpt 0 kills hp 81.07. So among survivors, kills then hp decide. That's important: **survival is the primary key**; among survivors, kills and hp. So getting kills matters for winning when everyone survives. gemini-neon won both matches with 100 hp — they never took damage (took 0 from everyone in matrix!). Actually matrix: gemini-neon damageTaken from hy-4 = 0, from gpt = 0, from doubao = 0. So gemini-neon dodges/avoids everything (avg speed 68.24, 3 pickups). They're the benchmark: perfect damage avoidance plus 1 kill (doubao at 688 in match 1, and in match 2 they got 0 kills but doubao was killed by me; gemini still won with 100 hp).

So the winning strategy: **near-perfect damage avoidance + survival**, plus opportunistic kills. Our zone death cost us match 2's 2nd place → we got rank 3 (2 pts). If we had survived to 4500 with hp > 0, we'd rank likely 2nd (behind gemini 100 hp) or 1st if kills tie... Actually match 2: gemini 100hp 0 kills, gpt 87.33hp 0 kills, hy-4 died at 2374, doubao died at 658. If we survived with any hp and 1 kill, we'd rank 1 with 5 points (4+1). So the zone bug cost ~3 points and a win. Fixing zone navigation is the highest-value change: from 4 points to ~7-9.

Let's estimate: match 1 we took 56 damage from gpt-6-3-astra (4 hits), and had 86 hp at end (2 heals presumably). gemini got 100 with 3 pickups. Improving dodge could save 56 damage → but with heals it matters for ranking among 0-kill survivors (hp tiebreak). Getting a kill on doubao in match 1 would be +1 point and possibly rank 1 (gemini got the kill on doubao at 688; we got 0). doubao dies early (tick 687, 658) — likely killed by gemini in match 1 and by me in match 2. In match 1 doubao took 56? No: matrix gpt-6-3-astra → doubao: 0; gemini → doubao: 100 damage, 1 kill; hy-4 → doubao: 0 in match 1. So doubao died at 687 to gemini. We could contest that early kill.

Key tactical read: doubao is the weak link, dies ~11s in both matches. gemini-neon is untouchable (0 damage taken entire round, 9 points, 2 wins). gpt-6-3-astra is moderately evasive, dealt us 56 damage, hits 3.11%. So we should: (1) never die to zone (fix), (2) reduce incoming damage via better bullet avoidance, (3) grab early kill on doubao (contest), (4) conserve hp for tiebreak, (5) pick up heals/shields.

Let's think about the zone mechanics more. `zone{active,x,y,radius}`, shrinking: true, zoneShrinkRate 6 (px/s presumably), zoneMinRadius 55, zoneDamagePerSec 8. At tick 0 maybe radius ~ 400? Let's check the fatal: at tick 2235 (37.25s) we were at (145,591) taking 8 hp/s. Our potential field should have pushed us to center. But the oscillation killed us. Also note `zone` might appear only after some time. `timeLeftSec` etc. The `zonePen` computed with `rad = max(zoneMin, zone.radius)` and `pen = dz > rad - tr ? 70 + min(60, (dz-rad)*0.8) : 10*(dz/rad)^3`. When far outside (dz - rad = 300), pen = 70+60 = 130 saturated — **no gradient at all**! That's the bug: penalty saturates at 60 for anything >75px outside, so all directions get the same -130, and the tiny differences come from other terms (momentum, engagement, cover), causing dithering. So the potential field gives NO useful gradient when deeply outside the zone → oscillation and death. Fix: make zone penalty a strong smooth linear function of distance to safe area, e.g., `pen = max(0, dz - (rad - tr - margin)) * 2.5` with no clamp (or clamp at high value but keep slope), plus an absolute override: when outside the zone, head straight to zone center with highest priority, using committed steering.

Design of new controller (based on existing code, keep the good parts: grid, freeAt, stepBullet, intercept solver, traceShot, bullet paths, potential field) but add:

1. **Zone override / committed escape**: if `zone.active` and `dz > rad - tr - 30` (near or outside), compute desired direction toward zone center with obstacle-aware search (try radial direction ± small offsets, choose the one with clear freeAt path), and set `memory.escape = {ang, until: tick + 45}`. While active, force bestDir to that angle and use dedicated steering: turn = clamp(diff/0.35,-1,1) (smooth, no sign flip), move = |diff| < 0.7 ? 1 : (move small or 1). Actually if diff is large, turning in place (move=0, turn=±1) is best to avoid circling. Let's do: if |diff| > 1.0, move = 0.15, turn = sign(diff); else move = 1, turn = clamp(diff/0.3,-1,1). No reverse. Also add hysteresis: keep escape until tick+50 or until safely inside (dz < rad - 60), then clear.

2. **Hover detection**: track position over a window (e.g., memory.hist of last 20 positions every 5 ticks). If net displacement over ~30 frames < 25 px while |move| > 0.5, force a "committed" direction: pick direction with best freeAt clearance and zone improvement, drive straight (turn small, move=1) for 40 frames, ignoring potential field. This catches stuck/oscillation anywhere.

3. **Fix steering sign flip at |diff|≈π**: use `norm` but with hysteresis; better: `turn = clamp(diff / (turnC*dt*2.2), -1, 1)` and `move = clamp(cos(diff)*1.3 - 0.15, -1, 1)` — hmm, avoid reverse mostly. Actually reverse is useful for escaping walls; but the fatal oscillation used reverse. Let me use: when |diff| > 1.9 rad, prefer turn-in-place: move = 0.2, turn = ±1 (sign from diff with hysteresis memory to prevent flip). When |diff| > 0.8, move = 0.6, turn = ±1. Otherwise move = 1, turn = diff/(turnC*dt*2). This avoids the cos(diff) negative reversal entirely except in dedicated escape/unstick logic. Simpler: `move = |diff| > 1.4 ? 0.25 : clamp(1.0 - Math.abs(diff)*0.45, 0.2, 1)`; `turn = clamp(diff/(turnC*dt*2), -1, 1)`.

4. **Shot discipline**: fire only when cooldown ready and verified aim, AND (flightTime < 0.75 or target slow/low angular velocity) and target not too far, and prefer lowest-hp / closest targets. Also handle `self.recoil`. Add a "confidence" from trace: if hit distance is close to the intercept distance (direct hit) vs bounce, fine. Might also aim at predicted dodge: enemies dodge perpendicular; could fire slightly at both? No. Instead, prefer firing when target's velocity is small OR when the shot can be verified at multiple lead offsets — e.g., check that the target's perpendicular dodge room is limited: sample ±30° of target's future position; if only the direct lead hits, it's fragile. Not enough info. I'll keep it simple: require `t.t <= 0.9` and `d < 520`, plus prefer targets whose speed is low or whose motion is radial (low angular change), plus reduce wasted shots on shielded targets (skip if e.shield > 0 unless rapid). Actually shield blocks one shot; still fine to shoot to strip it.

Also important: **don't fire when about to die from zone** — irrelevant.

5. **Incoming bullet avoidance improvement**: currently `bulletPaths` includes virtual bullets from enemies with cooldown <= 0.12 only if `los` clear and d < 760. Good. But the potential field penalty `46*(1-d/R)` with R = tr+br+11 = 32, and path sample at k = j*GAP where GAP=6 frames and S=6 → k up to 36 frames = 0.6s, K=60. Actually K = min(72, ceil(1/dt)) = 60. So paths are predicted 60 frames = 1s. Sampling at k=6,12,...,36 covers 0.6s. Fine. But there's a flaw: it compares position at step j (which advanced j*GAP frames = j*0.1s) with bullet path point at k=j*GAP frames. Consistent. Good.

But note `bulletPaths` virtual bullets start at `e.x + cos(ang)*off` and step Bullet with dt each frame — okay.

Potential field scoring has `score -= p.w*46*(1-d/R)*(1.25-0.1*j)*(p.dmg/cfg.dmg)` — max ~57 per bullet path per direction step, 6 steps → up to ~300. Zone penalty up to 130 (saturated). Engagement term 6, cover 1.2*4≈5, momentum 5, speed 3. So bullet avoidance dominates — good. But in the fatal case no incoming bullets, so zone penalty (130 flat) dominated equally across directions, leaving momentum/engagement ~5-11 to decide, and dithering with π flips. So flat saturation is the killer. Fix zone gradient: `pen = 0.9 * Math.max(0, dz - (rad - tr - 24)) + 3*Math.pow(clamp(dz/rad,0,1),3)`; no cap (or cap at 900 but keep slope up to large dz). Also apply at every step with max but that's fine since it's monotonic decreasing if moving inward: max at j=1 → slope gives gradient. With slope 0.9/px and ~10px per sample step... wait: the sampled positions advance `GAP=6` frames × `sp*dt` ≈ 6*105/60 = 10.5 px per step j. Over 6 steps = 63 px. So max pen difference across directions ≈ 0.9 * 63 * (cos alignment) ≈ 57 — bigger than momentum. But `zonePen` is max over j, and for inward direction j=1 has the largest dz so it's the max; for outward direction j=6 has largest dz so it's the max. Actually with max-over-j, an inward-moving direction's max is at j=1 (start, dz0), and outward's max is at j=6 (dz0+63), giving a difference of 0.9*63=57 → strong preference inward. Good. But we should use the final distance too. Let's use `zonePen = max over j of (slope * max(0, dz_j - safe))` plus `+ slope*0.5*max(0, dz_final - safe)`. Simpler: use `score -= pen` accumulated per step with weight increasing for later steps (so final position matters): `zonePen = max(zonePen, pen_j * (0.6 + 0.4*j/S))`. Hmm, let me just make it `zonePen = Math.max(zonePen, pen)` where `pen = 0.9*max(0, dz - safe)`, and add `score -= 0.5*0.9*max(0, dz_final - safe)`. That gives both start and end gradients.

6. **Boost/mud**: mudRatio 11.42% — fine. Speed term already prefers boost pads. Could add stronger: `score += 6*(speedAt/cfg.ts - 1)` → boost gives +2.7, mud gives -2.7. Fine.

7. **Pickups**: autoPickups true, so just drive over them. Heal heals 40% of max = 40 hp. gemini got 3 pickups, we got 4 total (2 heal, 1 rapid, 1 shield). Actually we got more pickups than gemini but still took 56 damage. Fine.

8. **Target selection & early aggression on doubao**: 2 matches, doubao dies ~11s (660-690 ticks). Our first engagement distance avg 294 and hit rate on them 100 damage (8 hits). Actually our 8 hits were all on doubao in match 2. So when we do engage a predictable target we hit well. Fine.

9. **Kills tiebreak**: prioritize finishing low-hp targets. Add score bonus in target selection for low hp (already `8*(1-hp/maxHp)`). Good.

10. Also: `rulesVersion` handling fine. `memory.path` unused. Fine.

Now let me also consider: our traceShot uses `stepBullet` with `sub/cfg.bs` as dt where sub = max(2, cfg.step=4) → dt = 4/360 = 0.0111 s, so each iteration moves 4 px. `iter = ceil(maxDist/4)*2+8` — for maxDist 600, iter=308. That's fine but findBounce does N=18 × 2 targets × 308 iterations × stepBullet (which itself may do n=1 step) ≈ 11k iterations per bounce search, every 6 ticks when ready. avgMs 0.59, maxMs 3.5 — fine, timeout 16ms. Keep but maybe reduce N to 14 and cache better. Fine.

Wait — there's a subtle bug in `stepBullet` for steel: it checks `tile(G, nx, ny)` where nx,ny is 4px ahead; when hitting steel, it reverses vx/vy but doesn't move p, and `continue`s; next sub-step tries again from same p with reversed velocity — good. But `p.nb++` and if `p.nb > p.maxB` die. With maxB=1, one bounce allowed. OK.

Another subtle issue: `traceShot` computes `flight = travelled/cfg.bs` and pushes target by velocity; for bounce shots, the target moves during the longer flight — good.

`verifyAim` uses `d = min(range, dist+520)` — fine.

Now, the main structural changes. Let me write the full controller carefully, keeping it robust and within 16ms.

Let me define the new think() flow:

```
function think(state, memory) {
  self, cfg derivation, G, enemies, bullets, pickups, zone
  compute targets (solveIntercept each)
  compute best target/hit
  bounce search (cached)
  aimAngle, fire with discipline
  paths = bulletPaths(...)
  // decide steering
  let steer = null;  // {ang, mode}
  // 1) zone escape override
  const zInfo = zone analysis: if active, dz, rad, safe = rad - tr - 26
  if (zone active && dz > safe) {
     choose escape angle via candidate search (radial ± offsets up to 1.2 rad), scoring by freeAt path clearance (lookahead ~120px), zone improvement and bullet path danger.
     memory.esc = {ang, expires: tick+60}
  }
  if (memory.esc && tick < memory.esc.expires && zone active && dz > rad*0.55?) clear when dz < safe - 30
  // 2) hover/unstick detection
  memory.posHist ... if net displacement < 20 over 36 frames and |move| high → committed direction
  // 3) potential field as before with fixed zone gradient
  // steering conversion fixed
}
```

Let me write hover detection concretely:
```
memory.win = memory.win || [];
if (tick % 6 === 0) { memory.win.push({x:self.x,y:self.y,t:tick}); if (memory.win.length > 8) memory.win.shift(); }
let hover = false;
if (memory.win.length >= 7) {
  const a = memory.win[0], b = memory.win[memory.win.length-1];
  hover = hyp(b.x-a.x, b.y-a.y) < 26 && (memory.lastMove != null && Math.abs(memory.lastMove) > 0.4);
}
```
7 samples × 6 ticks = 36 frames = 0.6s; displacement < 26 px means avg 43 px/s while commanded ~105 → hovering. Then committed direction: pick from 16 directions the one with best (clear lookahead 140px + zone improvement + away from bullets), and commit for 45 ticks with `memory.esc` (reuse commit structure with mode 'unstick').

Note in fatal case speed was 105 and displacement ~0 → detected quickly (~0.6s = 36 frames), then escape toward center. Good. But zone override would already handle it. Both reinforce.

Let me combine: `memory.commit = {ang, until, why}`. Zone escape sets commit; hover sets commit if none active; potential field ignored while commit active (except bullet danger for steer magnitude? Let's keep committed direction but still allow slight danger adjustment? No — keep simple, committed for ~50 ticks or until condition met).

Steering for commit:
```
const diff = norm(commit.ang - ca);
const ad = Math.abs(diff);
const turn = clamp(diff / (cfg.turnC*dt*2.2), -1, 1);  // ~0.139 for full? turnC*dt = 0.0633; *2.2 = 0.139 → saturate at |diff|>0.139
const move = ad > 1.2 ? 0.15 : clamp(1 - ad*0.5, 0.35, 1);
```
With turn saturating ±1 and move 0.15 when large diff, tank turns in place mostly, then drives. No sign flip since diff is norm'd and continuous; near ±π, norm flips sign — but with move=0.15 and turn saturating, ca rotates toward... hmm, if diff is exactly π, norm returns π or -π with sign flip → turn alternates → ca stuck at π away. That's still possible if commit.ang ≈ ca + π. Add hysteresis for sign: `if (Math.abs(Math.abs(diff) - Math.PI) < 0.25) turn = memory.turnSign || 1;` and set memory.turnSign when in that band. Actually simpler: use `norm` but if |diff| > 2.8, force turn = (memory.lastTurn >= 0 ? 1 : -1) with memory.lastTurn persisted — ensures rotation continues in one direction until diff resolves. Let me implement:

```
let turn;
if (ad > 2.7) turn = (memory.spin || 1);
else turn = clamp(diff / 0.14, -1, 1);
if (ad > 2.7 && !memory.spinLock) memory.spin = turn >= 0 ? 1 : -1, memory.spinLock = true;
if (ad < 2.4) memory.spinLock = false;
```
Hmm, careful: when ad>2.7 and spin=1, ca increases, diff decreases from π → good. When spin=-1, diff goes from -π toward 0 → also good. Either works. So pick a consistent spin using lastTurn or tick parity. Let me do: `if (ad > 2.7) { if (!memory.spin) memory.spin = (tick % 2 ? 1 : -1); turn = memory.spin; } else memory.spin = 0;`. Actually storing spin with detent: set memory.spin when first entering the band, clear when leaving (ad < 2.4). Fine.

Also normal potential-field steering should use the same `diff` handling to avoid π flip:
```
const diff = norm(bestDir - ca), ad = Math.abs(diff);
let turn = ad > 2.7 ? (memory.spin || 1) : clamp(diff/(cfg.turnC*dt*2), -1, 1);
const move = ad > 1.4 ? 0.25 : clamp(1 - ad*0.55, 0.25, 1);
```
And no reverse by default. But reverse is useful to escape walls — handled by unstick commit (which can pick any direction, and steering turns in place). That's fine because tank can rotate in place presumably (turn with move small). Actually does turning require movement? In these tank sims, chassis rotation is typically `angle += turn * chassisTurnRate * dt` independent of move. So turn-in-place works. Good — that's actually a big realization: we never need reverse to change direction! Just turn in place. The old code used `move = cos(diff)*1.25` which gave reverse when diff > π/2 — causing oscillation. New: turn toward direction, move forward only when aligned. This is cleaner.

Wait, but in the fatal snapshot turn alternates ±1 with move alternating — consistent with π-band flip. New spin detent fixes it.

Potential field scoring - keep most, but:
- zone gradient fixed (no saturation cap or high cap with slope).
- Add `score += 8 * (speedAt/cfg.ts - 1)` maybe 6.
- Keep momentum but reduce `3*cos(ang-ca) + 2*cos(ang-lastDir)` to avoid dithering: use `2*cos(ang - lastDir)` only.
- Add hysteresis bonus to previous chosen direction: `score += 3*cos(ang - memory.lastDir)` (already 2). Set 3.5 maybe. Keep moderate.

Also add explicit "commit to direction for a few frames" hysteresis: `memory.hold` — if last chosen dir within 0.4 rad, add 3. This reduces frame-to-frame flip even with jitter. Let me include jitter removed entirely (use fixed direction set with rotating offset small deterministic, e.g., `jitter = ((tick/7|0)%5)*0.01` — actually constant directions are better for stability). I'll set `jitter = 0` and add 24 directions for finer resolution. N=24, S=6, GAP=6 → 24*6*6 = 864 speedAt/freeAt calls plus paths: 24*6*(paths) ~ maybe 144*10 = 1440 → fine.

Let's also fix `freeAt` check: it uses `tile(G, cc*ts+ts/2, rr*ts+ts/2)` — that's fine.

Also consider `zone` not active early. `shrinking` true → zone active from start? Unknown. Our zone logic only when active.

Now about `zone.radius` shrinking direction: zone center might shift? No info; assume center fixed, radius shrinks. We can estimate target safe radius: `rad = Math.max(cfg.zoneMin, zone.radius || 200)`. With zoneMin 55, at the end the zone radius is 55 — very small. Being within 55 px of center is necessary; note 4 tanks all converge to center → close combat at end. Our controller should position near center early (the zone term with `10*(dz/rad)^3` does that mildly). Let's boost center preference as radius shrinks: `score -= 6*Math.pow(clamp(dz/rad,0,1), 2)` inside zone, plus stronger outside gradient. Also avoid being too close to others at the very end? Actually kills matter; with 55 radius, everyone's within ~110px, and bullets hit quickly. Bullet avoidance helps. Let's add a term preferring being near center when rad small but with some offset from enemies (dmin ~ 150). Current `6*(1-|dmin-320|/320)` prefers 320 distance — at end zone is 55 radius, impossible; it will just penalize close range, fine.

Let me reconsider the engagement distance preference: prefer 320? Bullet flight at 320px is 0.89s, target can dodge. Our own hit rate suffers at long range. But at 320 we're safe-ish. Given survival priority, keep.

Also: `fire` discipline — add:
```
if (shotOK && cd<=0.02) {
  actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
  if (verifyAim(...)) {
    const bt = best && best.hit ? best.t : null;  // bounce shots: use nearest target
    const tconf = ... 
    fire = confidence;
  }
}
```
Define confidence: choose from `targets` the one whose verified trace hits with `actual` angle (we can just recompute). Let me restructure: compute for each target `t` a `hit = traceShot(G,cfg,self,t.angle,t, min(range,d+90))`, store in target list. Then best target selection uses hit. For firing with actual turret angle, we check `verifyAim` (hit any target). Then discipline: 
```
let fireOK = true;
const bt = targets.filter(t=>t.hit && |norm(t.angle-actual)|<0.02)[0] || nearest target;
if (bt) {
   const sp = hyp(bt.e.vx||0, bt.e.vy||0);
   const flight = bt.t;  // seconds
   // dodging risk: fast target with long flight
   if (flight > 0.85 && sp > 0.45*cfg.ts) fireOK = false;
   if (flight > 1.2) fireOK = false;
   if (bt.e.shield > 0 && self.rapid<=0 && bt.e.hp > cfg.dmg) ... still fine, strip shield
}
```
Hmm, but bounce shots have longer flight > 1.2 often; and ricochetHits=1 gave 14 damage. In ffa bounces=1 and ricochetDamageBonus=0, so bounce shots aren't specially rewarded. Keep bounce but allow flight up to 1.6 for bounce? Actually the `traceShot` already verified the hit given constant velocity; long flight means more dodge risk. Let's allow bounce shots only when the target is slow (sp < 0.35*ts) or when we have rapid. Simpler: set `flightCap = bounce ? 1.0 : 0.9`, and require `sp < 0.6*cfg.ts` for bounce. I'll write a helper `fireDecision`.

Actually let's quantify: bulletSpeed 360, cooldown 0.82, tankSpeed 105. At 300px, flight 0.83s, target can move up to 87px — more than hit radius 23. So constant-velocity lead only works if target keeps velocity. Dodgers change velocity when they see the bullet. But our virtual-bullet dodge logic suggests opponents do dodge. Our 8 hits were at close-ish range on doubao (avg engagement 294 though). Hmm.

Better idea: **fire at the target's current position plus a small lead based on velocity scaled by a "dodge discount"**: enemies dodge perpendicular, so leading with full velocity is often wrong; aiming at midpoint between current and fully-led position can catch both. But `traceShot` verifies against full-velocity prediction, so we'd need to modify verification. Let's implement a "dual-check": compute shot hit against three motion models: full lead, half lead (0.5*v), and zero lead (current pos). Score = number of models hit. Require ≥2 of 3 (or ≥1 at close range). This is a smart, verifiable improvement: it makes shots robust to velocity changes (constant-velocity assumption error). Implementation: `traceShot(G,cfg,self,angle,t,maxDist)` currently pushes target by `t.e.vx*flight`. Let me generalize with a `leadScale` parameter: `t = {px,py,e,lead}` and inside use `(t.e.vx||0)*(t.lead==null?1:t.lead)`. Then `verifyAim` can check multiple leads. But careful: solveIntercept's `t.angle` was computed for full lead; checking half-lead with the same angle means the bullet passes at some offset — that's fine, we want robustness.

Let me define:
```
function hitCount(G,cfg,self,angle,targets,maxD) {
  let n=0;
  for (const t of targets) {
    const d = Math.min(cfg.range, hyp(t.px-self.x,t.py-self.y)+520);
    for (const lead of [1,0.55,0]) {
      const tt = {e:t.e, lead:lead, px:t.px, py:t.py};
      if (traceShot(G,cfg,self,angle,tt,Math.min(maxD||d,d))) { n++; break; }  // count target once if any lead hits
    }
  }
  return n;
}
```
Hmm, counting targets hit under any lead gives robustness but a shot that hits target A at lead 0 and target B at lead 1 is ambiguous. Fine.

Actually simpler and more valuable: for each candidate aim angle (direct intercept of each target, and bounce angles), compute a "hit probability score" = fraction of lead models {1, 0.6, 0.2} that hit that target, then choose the angle maximizing it, and fire only if score ≥ 0.66 (2 of 3) OR (score>0 and flight<0.45). This directly addresses low hit rate with reactive dodgers. Let's do that. Cost: for each target (≤3), 3 traces × ~300 iterations = 2700 stepBullet calls per frame. That's maybe 0.5ms. Plus findBounce occasionally. avgMs 0.59 currently; adding ~1ms still fine under 16ms. But we can restrict to every 3rd tick with caching of aim angle. Let's cache: compute firing solution every 3 ticks (or when cooldown ready), store `memory.sol = {angle, score, tick}`. Then aim turret toward it each frame, fire when cooldown ready and current turret angle verified.

Let me structure the shooting module:

```
if (tick - (memory.solTick||-99) >= 3 || memory.sol == null) {
  let cand = [];
  for each target t: cand.push(t.angle)  // full-lead intercept angle
  // also angles at half lead: recompute solveIntercept with scaled velocity? 
  // simpler: angle to (e.x + vx*t*0.6, ...)
  // bounce angle from findBounce (cached)
  for each cand angle:
     score = 0
     for each target t:
        for lead of [1,0.6,0.25]:
           if traceShot(... angle, {e:t.e,lead,...}, maxD) then score += weight (t weight: low hp bonus, close bonus)
     candScore = ...
  pick best; memory.sol = {angle, score}
}
```
This is getting heavy. Let's keep it moderate: 3 targets × 3 angles (direct, half-lead, zero-lead) = 9 candidate angles × 3 lead models × 3 targets = 81 traces × ~200 iterations ≈ 16k stepBullet calls per solve, every 4 ticks → ~4k/frame. Each stepBullet does a tile lookup etc. Might be ~1-2ms. Current avgMs 0.59, maxMs 3.5. Risk of timeout 16ms — with 4x cost, max maybe 8-10ms. Acceptable but let's reduce: candidates = direct angle for each target + bounce candidate = up to 4 angles; lead models = [1, 0.55, 0]; targets = all (≤3); maxDist = min(range, dist+120). traceShot iterations ≈ ceil((dist+120)/4)*2 ≈ 200 for dist=300. So 4*3*3*200 = 7200 stepBullet per solve every 4 ticks = 1800/frame. Fine.

Let me now write the final code. I'll rewrite from the existing base with modifications. Keep all helpers, modify `traceShot` to accept `t.lead`, add `findBounce` (N=16), add `shootSolution`, add zone/commit logic, fix steering.

Let me write out the code:

```javascript
/* HY-4 R2：生存优先 · 反震荡转场 · 多模型弹道置信度开火 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) { ... same ... }
function makeGrid ... tile ... solid ... freeAt ... speedAt ... los ... stepBullet ... bulletPaths ... solveIntercept ... 
```

I'll keep most functions identical (they're proven: no timeouts, no errors) and modify only what's needed. Let me carefully produce the complete final code.

For `traceShot`, add lead:
```
const lv = t.lead == null ? 1 : t.lead;
const ex = t.e ? t.e.x + (t.e.vx || 0) * flight * lv : t.px;
const ey = t.e ? t.e.y + (t.e.vy || 0) * flight * lv : t.py;
```
Note when `t.e` is null (shouldn't happen), uses px/py.

`verifyAim` replaced by `shotConfidence`:
```
function shotConf(G, cfg, self, angle, targets) {
  let best = 0, bestT = null;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 140);
    let n = 0;
    for (let q = 0; q < LEADS.length; q++) {
      const tt = { e: t.e, lead: LEADS[q], px: t.px, py: t.py };
      if (traceShot(G, cfg, self, angle, tt, d)) n++;
    }
    const conf = n / LEADS.length;
    const w = conf * (1 + 0.6 * (1 - clamp((t.e.hp||0)/(t.e.maxHp||cfg.hp),0,1))) * (1 - 0.25*clamp(t.t/1.2,0,1));
    if (w > best) { best = w; bestT = {t:t, conf:conf}; }
  }
  return bestT;
}
```
LEADS = [1, 0.55, 0.1]. With 3 models, conf ∈ {0,1/3,2/3,1}. Fire if conf >= 2/3 (or conf>=1/3 and t.t < 0.42). That should raise hit rate.

Solution search:
```
function solveShot(G, cfg, self, targets, bounceAng) {
  const cands = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    cands.push(t.angle);
    // half-lead angle
    const mx = self.x + Math.cos(t.angle)*0, ... 
    const hx = t.e.x + (t.e.vx||0)*t.t*0.55, hy = t.e.y + (t.e.vy||0)*t.t*0.55;
    cands.push(Math.atan2(hy - self.y, hx - self.x));
  }
  if (bounceAng != null) cands.push(bounceAng);
  let best = null;
  for (...) {
    const s = shotConf(G,cfg,self,ang,targets);
    if (s && s.conf>0) {
      const sc = s.conf*10 + ... - small turret turn cost
      if (sc > bestSc) best = {angle:ang, conf:s.conf, t:s.t};
    }
  }
  return best;
}
```
Careful: turret turn cost should be applied at fire decision rather than solution (since we aim over multiple frames). But adding a mild preference is okay.

Then in think:
```
if (tick - (memory.solTick||-99) >= 4 || !memory.sol) {
  memory.sol = solveShot(G,cfg,self,targets, bounce?bounce.angle:null);
  memory.solTick = tick;
}
let aimAngle = memory.sol ? memory.sol.angle : (best ? best.t.angle : tur);
let fire = false;
if (memory.sol && (self.cooldown==null || self.cooldown<=0.02)) {
  const mt = cfg.turnT*dt + 1e-6;
  const actual = tur + clamp(norm(aimAngle-tur), -mt, mt);
  const s = shotConf(G,cfg,self,actual,targets);
  if (s) {
    const ok = s.conf >= 0.66 || (s.conf >= 0.33 && s.t.t < 0.45);
    fire = ok;
  }
}
```
Note `shotConf` returns bestT with conf; s.t is intercept info. Good. This means we fire only when the *actual* turret angle this frame yields a robust hit. Nice.

Bounce search: keep findBounce but make it return angle; use `traceShot` with `t.lead=1` default (t objects from targets have e and no lead field → lead defaults 1). Fine.

Actually `findBounce` currently loops N=18 angles × up to 2 targets with `d = min(range, dist+500)` → iter up to ~ (1800/4)*2 = 900 → 18*2*900 = 32k stepBullet when ready and no direct hit. That's heavy every 6 ticks. Let's reduce: N=16, targets nearest 1, d = min(range, dist+260) → 16*1*(~550)*... ~9k. Fine. And only search when no robust direct solution (memory.sol == null or conf < 0.33) and cooldown ready-ish. Let's do `if ((!memory.sol || memory.sol.conf < 0.33) && ready && tick - (memory.bounceTick||-99) >= 10)`.

Now zone/commit steering module. Let me write helper:

```
function clearance(G, cfg, x, y, ang, len) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let c = 0;
  for (let d = 12; d <= len; d += 12) {
    if (!freeAt(G, x + dx*d, y + dy*d, cfg.pad)) break;
    c = d;
  }
  return c;
}
function zoneEscape(G, cfg, self, zone, paths, K, dt) {
  const rad = Math.max(cfg.zoneMin, zone.radius || 200);
  const dz = hyp(self.x - zone.x, self.y - zone.y);
  const safe = Math.max(cfg.zoneMin * 0.7, rad - cfg.tr - 30);
  if (dz <= safe) return null;  // safe enough
  const base = Math.atan2(zone.y - self.y, zone.x - self.x);
  let best = null, bv = -Infinity;
  for (let i = -6; i <= 6; i++) {
    const ang = base + i * 0.16;
    const cl = clearance(G,cfg,self.x,self.y,ang,150);
    if (cl < 36) continue;
    const nx = self.x + Math.cos(ang)*cl, ny = self.y + Math.sin(ang)*cl;
    const nd = hyp(nx-zone.x, ny-zone.y);
    let v = (dz - nd) * 3 + cl*0.12;
    // bullet danger along first 0.5s
    let danger = 0;
    for (let m=0;m<paths.length;m++){
      const p=paths[m];
      for (let k=0;k<=Math.min(K,30);k+=6){ const pt=p.pts[k]; if(!pt) break;
        const d=hyp(nx-pt.x,ny-pt.y); if(d<40) danger += p.w*(1-d/40); }
    }
    v -= danger*18;
    if (v>bv){bv=v;best=ang;}
  }
  return best;
}
```
Note clearance requires freeAt at 12px increments; if the tank itself is inside a wall-adjacent spot, pad = tr+2 = 20, so freeAt at current pos might be false (nearWall false in snapshot, so fine).

Commit logic in think:
```
let commit = memory.commit;
if (commit && tick >= commit.until) commit = null;
// refresh zone escape each frame if outside
const zEsc = (zone && zone.active) ? zoneEscape(...) : null;
if (zEsc != null) {
  if (!commit || commit.why !== 'zone') commit = {ang: zEsc, until: tick+50, why:'zone'};
  else { commit.ang = zEsc; commit.until = tick+50; }  // refresh
}
if (commit && commit.why==='zone' && zone && zone.active) {
  const rad = Math.max(cfg.zoneMin, zone.radius||200);
  if (hyp(self.x-zone.x,self.y-zone.y) < Math.max(cfg.zoneMin*0.7, rad-cfg.tr-70)) commit=null;
}
// hover detection
...
if (hover && !commit) { choose unstick ang; commit = {ang, until: tick+45, why:'stuck'}; }
memory.commit = commit;
```

Then if commit, steering uses commit.ang (with spin detent). Else potential field for bestDir, then same steering conversion.

Also note: while committed to zone escape, we might still want to dodge bullets; the escape angle selection includes danger term, and refreshed every 6 ticks (we can recompute each frame — cost moderate). Let's recompute zoneEscape every 4 ticks and store; use stored angle otherwise. Actually recomputing each frame is ~13 angles × 13 clearance steps + ~13*6*paths → trivial. Fine, do each frame but with path loop limited.

Let me also handle `zone.active` false but `shrinking` true — no info; skip.

Now the potential field zone gradient:
```
const rad = Math.max(cfg.zoneMin, zone.radius||200);
const safe = Math.max(cfg.zoneMin*0.7, rad - cfg.tr - 24);
const dz = hyp(x-zone.x, zone.y-y);
const pen = Math.max(0, dz - safe) * 1.1 + 7*Math.pow(clamp(dz/rad,0,1),3);
pen *= cfg.zoneDmg/8;
if (pen > zonePen) zonePen = pen;
```
No saturation. At dz=475, rad=178: pen = (475-130)*1.1 + 7 = 387. Across directions difference ~ 1.1*63 = 69 → dominates momentum (5). Good. And add final-position term `score -= 0.5 * max(0, dzEnd - safe)*1.1`? The max-over-j already handles outward direction well (max at j=6 = 63px further → +69). For inward direction, max at j=1 = start (0 improvement counted in max) — so inward gets pen(start) and outward gets pen(start+63); difference 69. Good enough.

But careful: `zonePen` is max over the 6 sampled positions; for inward direction, the first sample (j=1) is 10px in, so pen ≈ start - 11; outward j=6 gives start + 69. Total spread ~80. Good.

Also add a center-hugging term when rad small: `7*(dz/rad)^3` at rad=55 and dz=50 → 7*0.75=5.25, not huge. Add `score -= pen` where pen includes that. Fine.

Now, let me double-check `bulletPaths` virtual-bullet generation: uses `e.cooldown <= 0.12`; cooldown field likely is remaining seconds. When ready, ~0. Good.

One more improvement: **don't wander into mud** (11.42% mud ratio): `score += 3*(speedAt(...)/cfg.ts - 1)` gives mud -1.35, boost +1.35. Modest. Increase to 6 → mud -2.7. Also add mud penalty along path samples: for each j, `score -= 2*(1 - speedAt(G,cfg,x,y)/cfg.ts)` → mud costs 0.45 per sample ×6 = 2.7. Fine, add.

Let's also consider the "首杀" honor and early kill contest. Our target scoring already prefers low hp and close. doubao dies early to gemini in match 1 — we dealt 0 damage to doubao in match 1. Could we contest? Hard to guarantee. The bigger win is survival + hp.

Let me also double-check the ranking rule: "常规模式存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序". So surviving to 4500 with 1 kill and hp>0 beats gemini's 0 kills 100hp in match 2. In match 1 gemini had 1 kill; we had 0 → even with 100 hp we'd rank 2. So match 1 improvement requires a kill (likely on doubao before gemini at tick 688, or on gpt later). gpt-6-3-astra took 0 damage from everyone in match 1 — hard to kill. gemini took 0. So the only killable target is doubao who dies at 687. Contesting that kill is worth 1 point + possibly a win. Our early game: 75 shots across 2 matches ≈ 37 per match, 8 hits in match 2. In match 1 hitRate 0 — we never hit anyone. Why? Map 0 十字要塞 (cross fortress) has steel walls blocking; 4% blocked shot ratio. Maybe our `verifyAim` prevented firing (good) but no clear shots. Also we took 56 damage from gpt. So map 0 is a steel-heavy map where direct shots are hard. Bounce shooting (1 ricochet hit total) might help. Our new solution search includes bounce candidates.

Let me make sure `findBounce` returns an angle that `solveShot` includes, and that `shotConf` can verify bounce angles with lead models — yes since traceShot traces the full path including bounce.

One risk: `traceShot` with `maxDist` = min(range, dist+140) for direct shots might be too short for bounce shots whose path is longer than the straight-line distance + 140. For bounce candidates, pass a larger maxD. Let me handle: in `shotConf`, `d = Math.min(cfg.range, hyp(...)+ (bounce? 420 : 140))` — but shotConf doesn't know if angle is bounce. Just use `+ 420` for all; cost higher but safe. Actually `cfg.range = bs*bl = 360*5 = 1800`, so d ≈ 720 for a 300px target — trace iterations = ceil(720/4)*2 = 360. × 4 cands × 3 leads × 3 targets = 13k stepBullet per solve, every 4 ticks → 3.2k/frame. Probably ~1-2 ms. Let's use `+ 260` and for bounce candidates `+ 520`. I'll just use `+ 300` uniformly and set findBounce's `d` similarly. Fine.

Let me also gate solveShot to run every 4 ticks AND when cooldown ready (cooldown>0 mostly). Actually cooldown is 0.82s = 49 ticks; solving every 4 ticks wastes CPU. Solve every 4 ticks is fine but let's do every 5. With `rapid`, cooldown 0.41 → 25 ticks. Fine.

Actually there's a subtlety: `aimAngle` is the turret world angle we command; turret turns at `turretTurnRate*dt = 0.108 rad/frame`, quite fast. If we aim at a stale solution for 4 ticks (0.067s), targets move ~7px — small. Good. But for robust firing we recompute `shotConf` at the actual angle each frame when cooldown ready — good.

Let's also add a "don't fire into brick/steel at muzzle" check — `traceShot` starts at `off = tr+3 = 21px` from center, and `stepBullet` handles tile collisions; `verifyAim`/`shotConf` handles it. blocked shot ratio 4% — could add explicit muzzle check: `if (!freeAt(G, self.x+cos(aim)*24, self.y+sin(aim)*24, 3))` skip fire. Actually `traceShot` would return null if steel at start (stepBullet reverses velocity but still counts travelled... hmm, `stepBullet` on steel doesn't move p, `travelled += hyp(p.x-bx,p.y-by)` = 0, so infinite-ish loop until iter exhausted; with `iter` bounded, returns null. Fine.)

Let me now also handle `self.shield`/`shieldRegen`, `self.rapid` — rapid shortens cooldown: our firing uses `self.cooldown` directly, so fine. Rapid pickup priority already there.

Now write the final answer sections:

## 复盘与思考
- Data: rank2, 4 pts, 0 wins; 75 shots/8 hits (10.67%), 100 dmg dealt (all on doubao), 156 taken, 58 zone; hit rate 0 on 十字要塞, 砖墙迷宫 hitRate 0.8 but died at tick 2374 outside zone.
- Root cause of death: 致命瞬间 shows no incoming bullets, nearest enemy 410+ px, hp dropping exactly 2/15 frames (8 hp/s = zoneDamagePerSec), position x 141-155, y 590-593 over 140 frames while speed 105 → zero net displacement. commands move/turn alternate ±1 → steering oscillation. Two code bugs: (a) `move = clamp(cos(diff)*1.25,-1,1)` with `norm` at diff≈±π flips turn sign each frame → reverse-in-place thrash; (b) zone penalty `70 + min(60,(dz-rad)*0.8)` saturates at 130 when >75px outside → no inward gradient, so potential field gave no escape direction. Hover not caught by stuckRatio (0.6%) because "有移动指令但位移不足" measured per-frame displacement at full speed.
- Misjudgment last round: I bet on 提前量+一次折射 as the win condition ("胜负押在提前量与一次折射上"), but the rules make survival the primary key; among 4500-tick survivors, kills then hp decide. gemini-neon won both with 100 hp and 0 damage taken. My 4% blocked shots and 10.67% hit rate show that aggressive long-range fire was a low-value bet; the real loss was 58 zone damage and the tick-2374 death, which cost the match-2 win (surviving with 1 kill = 5 pts vs actual 2).
- Alternatives abandoned: (1) stronger bounce search / more折射 — bounces=1, ricochetDamageBonus=0 in ffa, only 1 ricochet hit for 14 dmg all round; keep as occasional candidate, not main bet. (2) pure camp-in-center — with zoneMin 55 and 4 tanks converging, need bullet avoidance, not static camping. (3) chasing gemini/gpt — both took 0 damage from me and gpt took 0 from everyone; they're evasive; not worth the exposure. (4) general reverse-based unstick — replaced by turn-in-place since chassisTurnRate is independent of move.
- This round's bet: (a) smooth unbounded zone gradient + committed zone escape with spin detent + hover detection; (b) fire only on multi-lead-model confidence ≥2/3; (c) keep cover/boost/pickup potential field. Validation metrics: zoneDamageTaken → ~0, deaths → 0, survivalTicks 4500 both matches, hitRate > 20%, damageTaken < 60, stuckRatio stays <1%, no timeouts/errors (avgMs < 4).
- Assumptions/unknowns: zone center assumed fixed (no spec of movement); zone.radius shrink law from zoneShrinkRate=6 assumed px/s; opponent dodge model unknown (we only know gpt's "来弹已读" and gemini's 0 damage taken); no evidence enemies can be reliably led at >0.8s flight, hence multi-lead confidence. No fake wins claimed.

Note the instruction: 首轮列出假设 — this is round 1 复盘 (round 2 design? "第 1 轮 · HY 4 战术复盘"). Actually first round's data given; I should list assumptions since "首轮列出假设" — we're writing the first review, so list assumptions about the engine. I'll include an explicit 假设 line.

## 战术笔记 — long-term memo. Should include concrete bug facts, parameter values, validation questions. Keep it as 机密手记 notes.md update (whole rewrite).

## 赛后发言 — 1-2 sentences public, ≤ reasonable. Not too boastful.

## say (车载无线电) — optional, ≤24 chars each. I'll keep two similar messages, updated to reflect new strategy:
- tick<3: '全图视野，先活到终圈再算账' (13 chars)
- zone outside: '圈外不恋战，锁定中心直线脱离' (14)
- hp<35: '残血找维修，绕钢墙' 
- hover: '别原地打转，转向即走'
Keep ≤24 chars — fine.

Now let's write the actual full controller code carefully. I need to be meticulous about syntax and completeness.

Let me draft the whole code:

```javascript
/* HY-4 R2 控制器：生存优先 · 抗震荡转场 · 多模型置信度射击 */
const TAU = Math.PI * 2;
const LEADS = [1, 0.55, 0.1];
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5), leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    dodgeR: tr + br + 11, pad: tr + 2,
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hyp(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
function stepBullet(G, cfg, p, dt) {
  const v = hyp(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const p = { x: b.x, y: b.y, vx: b.vx || 0, vy: b.vy || 0,
                nb: b.bounces || 0,
                maxB: b.maxBounces != null ? b.maxBounces : cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 1, dmg: b.damage || cfg.dmg });
  }
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.cooldown == null || e.cooldown > 0.12) continue;
    const d = hyp(e.x - self.x, e.y - self.y);
    if (d > 760 || !los(G, e.x, e.y, self.x, self.y, 10)) continue;
    const t = d / cfg.bs;
    const ang = Math.atan2(self.y + (self.vy || 0) * t - e.y,
                           self.x + (self.vx || 0) * t - e.x);
    const off = (e.radius || cfg.tr) + 3;
    const p = { x: e.x + Math.cos(ang) * off, y: e.y + Math.sin(ang) * off,
                vx: Math.cos(ang) * cfg.bs, vy: Math.sin(ang) * cfg.bs,
                nb: 0, maxB: cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 0.5, dmg: cfg.dmg });
  }
  return paths;
}
function solveIntercept(self, e, cfg, guess) { ... same ... }
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  const lv = t.lead == null ? 1 : t.lead;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight * lv : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight * lv : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 16, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    const t = targets[0];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 420);
    const h = traceShot(G, cfg, self, ang, t, d);
    if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
  }
  return best;
}
/* 多提前量模型命中置信度：抵抗目标见弹变向 */
function shotConf(G, cfg, self, angle, targets) {
  let best = null, bv = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 300);
    let n = 0;
    for (let q = 0; q < LEADS.length; q++) {
      const tt = { e: t.e, lead: LEADS[q], px: t.px, py: t.py };
      if (traceShot(G, cfg, self, angle, tt, d)) n++;
    }
    if (!n) continue;
    const conf = n / LEADS.length;
    const v = conf * (1 + 0.5 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1)))
              * (1 - 0.2 * clamp(t.t / 1.2, 0, 1));
    if (v > bv) { bv = v; best = { t: t, conf: conf }; }
  }
  return best;
}
function solveShot(G, cfg, self, targets, tur, bounceAng) {
  const cands = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    cands.push(t.angle);
    const hx = t.e.x + (t.e.vx || 0) * t.t * 0.55;
    const hy = t.e.y + (t.e.vy || 0) * t.t * 0.55;
    cands.push(Math.atan2(hy - self.y, hx - self.x));
  }
  if (bounceAng != null) cands.push(bounceAng);
  let best = null, bv = 0;
  for (let i = 0; i < cands.length; i++) {
    const s = shotConf(G, cfg, self, cands[i], targets);
    if (!s) continue;
    const v = s.conf * 10 + 0.6 * (1 - clamp(Math.abs(norm(cands[i] - tur)) / Math.PI, 0, 1));
    if (v > bv) { bv = v; best = { angle: cands[i], conf: s.conf, t: s.t }; }
  }
  return best;
}
/* 候选方向净空 */
function clearance(G, cfg, x, y, ang, len) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let c = 0;
  for (let d = 12; d <= len; d += 12) {
    if (!freeAt(G, x + dx * d, y + dy * d, cfg.pad)) break;
    c = d;
  }
  return c;
}
/* 圈外/贴边：找一条能真正向中心位移的直线 */
function zoneEscape(G, cfg, self, zone, paths, K) {
  const rad = Math.max(cfg.zoneMin, zone.radius || 200);
  const dz = hyp(self.x - zone.x, self.y - zone.y);
  const safe = Math.max(cfg.zoneMin * 0.7, rad - cfg.tr - 30);
  if (dz <= safe) return null;
  const base = Math.atan2(zone.y - self.y, zone.x - self.x);
  let best = null, bv = -Infinity;
  for (let i = -6; i <= 6; i++) {
    const ang = base + i * 0.16;
    const cl = clearance(G, cfg, self.x, self.y, ang, 156);
    if (cl < 36) continue;
    const nx = self.x + Math.cos(ang) * cl, ny = self.y + Math.sin(ang) * cl;
    let v = (dz - hyp(nx - zone.x, ny - zone.y)) * 3 + cl * 0.12;
    let danger = 0;
    for (let m = 0; m < paths.length; m++) {
      const p = paths[m];
      for (let k = 0; k <= Math.min(K, 30); k += 6) {
        const pt = p.pts[k];
        if (!pt) break;
        const d = hyp(nx - pt.x, ny - pt.y);
        if (d < 44) danger += p.w * (1 - d / 44);
      }
    }
    v -= danger * 16;
    if (v > bv) { bv = v; best = ang; }
  }
  return best;
}
```

Then think:

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.commit = null; memory.sol = null; memory.win = [];
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;
  const zon = zone && zone.active ? zone : null;
  const zrad = zon ? Math.max(cfg.zoneMin, zon.radius || 200) : 0;
  const zsafe = Math.max(cfg.zoneMin * 0.7, zrad - cfg.tr - 30);
  const zdz = zon ? hyp(self.x - zon.x, self.y - zon.y) : 0;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  /* 折射只在无可靠直射时搜索并限流 */
  let bounceAng = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!memory.sol || memory.sol.conf < 0.33) && ready && tick - (memory.bounceTick || -99) >= 10) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 1);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 24) bounceAng = memory.bounce.angle;
  }

  /* 射击解：多提前量模型置信度，炮塔实际可达角复核 */
  if (tick - (memory.solTick == null ? -99 : memory.solTick) >= 4 || !memory.sol) {
    memory.sol = solveShot(G, cfg, self, targets, tur, bounceAng);
    memory.solTick = tick;
  }
  const aimAngle = memory.sol ? memory.sol.angle : tur;
  let fire = false;
  if (memory.sol && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    const s = shotConf(G, cfg, self, actual, targets);
    if (s && (s.conf >= 0.66 || (s.conf >= 0.33 && s.t.t < 0.45))) fire = true;
  }

  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  /* 悬停检测：有速度指令却无净位移（stuckRatio 抓不到） */
  if (tick % 6 === 0) {
    if (!memory.win) memory.win = [];
    memory.win.push({ x: self.x, y: self.y });
    if (memory.win.length > 7) memory.win.shift();
  }
  let hover = false;
  if (memory.win && memory.win.length >= 7) {
    const w0 = memory.win[0], w1 = memory.win[memory.win.length - 1];
    hover = hyp(w1.x - w0.x, w1.y - w0.y) < 26 && Math.abs(memory.lastMove || 0) > 0.4;
  }

  /* 提交式转向：圈外脱险 / 悬停脱困，期间忽略势场抖动 */
  let commit = memory.commit;
  if (commit && tick >= commit.until) commit = null;
  if (zon && zdz > zsafe) {
    const esc = zoneEscape(G, cfg, self, zon, paths, K);
    if (esc != null) commit = { ang: esc, until: tick + 50, why: 'zone' };
  } else if (commit && commit.why === 'zone' && zon && zdz < zsafe - 40) commit = null;
  if (hover && !commit) {
    let ba = ca, bv = -Infinity;
    for (let i = 0; i < 16; i++) {
      const ang = i * TAU / 16;
      const cl = clearance(G, cfg, self.x, self.y, ang, 144);
      let v = cl * 0.2 + 2 * Math.cos(ang - ca);
      if (zon) v += (zdz - hyp(self.x + Math.cos(ang) * cl - zon.x,
                               self.y + Math.sin(ang) * cl - zon.y)) * 2;
      if (v > bv) { bv = v; ba = ang; }
    }
    commit = { ang: ba, until: tick + 45, why: 'stuck' };
    memory.win = [];
  }
  memory.commit = commit;

  let bestDir = null;
  if (commit) bestDir = commit.ang;
  else {
    /* 道具权重 */
    let bp = null, bpScore = 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      let w = 0;
      if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
      else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
      else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
      else w = 0.6;
      const d = hyp(p.x - self.x, p.y - self.y);
      if (d > 520) w *= 0.3;
      if (zon && hyp(p.x - zon.x, p.y - zon.y) > zrad - 20) w *= 0.25;
      const s = w / (1 + d / 260);
      if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
    }

    /* 24 方向势场：圈外线性无饱和梯度 + 弹道避险 */
    const N = 24, S = 6, GAP = 6;
    let bestVal = -Infinity;
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
      for (let j = 1; j <= S; j++) {
        for (let q = 0; q < GAP; q++) {
          const sp = speedAt(G, cfg, x, y);
          x += dx * sp * dt; y += dy * sp * dt;
        }
        if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
        score -= 2 * (1 - speedAt(G, cfg, x, y) / cfg.ts);
        const k = Math.min(K, j * GAP);
        for (let m = 0; m < paths.length; m++) {
          const p = paths[m], pt = p.pts[k];
          if (!pt) continue;
          const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
          if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
          else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
        }
        if (zon) {
          const dz = hyp(x - zon.x, y - zon.y);
          const pen = (Math.max(0, dz - zsafe) * 1.1 + 7 * Math.pow(clamp(dz / zrad, 0, 1), 3)) * (cfg.zoneDmg / 8);
          if (pen > zonePen) zonePen = pen;
        }
      }
      if (!valid) continue;
      score -= zonePen;
      let dmin = Infinity, cross = 0;
      for (let m = 0; m < enemies.length; m++) {
        const e = enemies[m], d = hyp(x - e.x, y - e.y);
        if (d < dmin) dmin = d;
        if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
      }
      if (dmin < Infinity) {
        score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
        if (dmin < 120) score -= 22 * (120 - dmin) / 120;
        score -= 2.5 * Math.max(0, cross - 1);
      }
      if (memory.sol && memory.sol.t) score += los(G, x, y, memory.sol.t.px, memory.sol.t.py, 14) ? 4 : -1.5;
      if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
      if (cfg.mode === 'koth' && state.hill && state.hill.active) {
        const dh = hyp(x - state.hill.x, y - state.hill.y);
        score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
      }
      let cover = 0;
      if (tile(G, x + 50, y) === G.ST) cover++;
      if (tile(G, x - 50, y) === G.ST) cover++;
      if (tile(G, x, y + 50) === G.ST) cover++;
      if (tile(G, x, y - 50) === G.ST) cover++;
      score += 1.2 * cover;
      score += 3.5 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      score += 6 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
      if (score > bestVal) { bestVal = score; bestDir = ang; }
    }
    if (bestDir == null) {
      let bv = -Infinity;
      const dd = [22, 44, 66];
      for (let i = 0; i < N; i++) {
        const ang = i * TAU / N;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        let sc = 0;
        for (let j = 0; j < dd.length; j++) {
          if (freeAt(G, self.x + dx * dd[j], self.y + dy * dd[j], cfg.pad)) sc += dd[j] / 22;
          else break;
        }
        sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
        if (sc > bv) { bv = sc; bestDir = ang; }
      }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  /* 转向即走，不再用 cos(diff) 倒车；π 邻域自旋消抖 */
  const diff = norm(bestDir - ca), ad = Math.abs(diff);
  let turn;
  if (ad > 2.7) {
    if (!memory.spin) memory.spin = 1;
    turn = memory.spin;
  } else {
    memory.spin = 0;
    turn = clamp(diff / (cfg.turnC * dt * 2), -1, 1);
  }
  const move = ad > 1.4 ? 0.25 : clamp(1 - ad * 0.55, 0.25, 1);
  memory.lastMove = move;

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先活到终圈';
    else if (zon && zdz > zsafe) msg = '圈外不恋战，直线回中心';
    else if (hover || (memory.commit && memory.commit.why === 'stuck')) msg = '别原地打转，转向即走';
    else if (self.hp < 35) msg = '残血找维修，绕钢墙';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```

Check: `memory.spin` set to 1 when ad>2.7; but if diff is -π-ish (norm returns -π... norm returns in (-π,π], so -π becomes -π? norm(-π): a%TAU=-π, not > π, not < -π → returns -π). So ad=π possible with diff=-π; spin=1 → ca increases → diff = norm(bestDir - ca) decreases from -π toward... if ca increases and bestDir fixed, diff = bestDir - ca decreases from -π (i.e., -3.14 → -3.2 → wraps to +3.08). So spin=1 with diff=-π moves diff toward -π-ε → wraps to +π-ε, still >2.7, continues increasing ca → diff decreases to 0 eventually. Good, spin=1 always works to rotate ca up, diff decreases monotonically (mod wrap). Actually as ca increases by 0.0633/frame, diff = norm(bestDir-ca) decreases by 0.0633 (wrapping once). Yes, from -π to -π+... hmm: diff=-π initially. ca += 0.0633 → diff = bestDir - ca = -π - 0.0633 → norm → +π - 0.0633 (since -3.2049 + 2π = 3.078). Then ca += 0.0633 → diff = 3.015, decreasing. Good, converges. Great, spin=1 is always safe. But note if diff starts near +π and we spin=1, ca increases → diff decreases from +π. Also fine. So constant spin=1 works. Good.

Potential issue: `move = 0.25` when ad > 1.4, so tank advances 26 px/s while turning; over ~50 frames to turn π (3.8*dt=0.0633/frame → 50 frames = 0.83s), moves ~22px. Fine.

Another check: when `commit` is active with `why:'zone'`, we recompute `esc` every frame — but if zoneEscape returns null (no direction with clearance ≥36), commit stays as previous (since we only set commit if esc != null). Actually if `zon && zdz > zsafe` and `esc == null`, commit remains from previous frame until `until` expires. Fine.

Check hover: `memory.win` reset on stuck commit. Good.

Check `memory.sol.t` — `solveShot` returns `{angle, conf, t}` where `t` is the best target's intercept object with `.e`, `.px`, `.py`. Yes `shotConf` returns `{t, conf}` where t is the intercept object. Good. In `solveShot`, `best = {angle, conf, t: s.t}` — that's the intercept object. In potential field, `memory.sol.t.px` exists. Good.

Check `shotConf` creates `tt = {e:t.e, lead:..., px:t.px, py:t.py}` — `traceShot` uses `t.e` for lead push, fine.

`findBounce` uses `t` = intercept object (has e, px, py, no lead → lv=1). Good.

One potential issue: `shotConf` `d = min(range, dist + 300)` where dist = hyp(t.px - self.x, t.py - self.y) (lead position). For direct shots fine. For bounce shots, path could be longer than dist+300 — e.g., bounce off steel adds maybe 200-400. Could cause miss on verification → fewer bounce shots. Acceptable (bounce was low value). But note `findBounce` uses dist+420, so a bounce found at 400 path length would fail `shotConf` at dist+300. Minor. Let me use `+ 420` in shotConf for consistency. Cost increases ~30%. Use `+ 380` as compromise. I'll use `+ 420` to be consistent; 4 candidates × 3 leads × 3 targets × ~360 iterations = 13k stepBullet per solve/every 4 ticks ≈ 3.2k/frame. Each stepBullet does 1-2 tile lookups → maybe 0.5-1ms. Combined with bulletPaths (60 frames × ~10 paths = 600 stepBullet) and potential field (~24*6*6=864 speedAt + ~24*6*10=1440 hyp) → total maybe 2-3ms, under 16ms with margin. Previously avgMs 0.59, max 3.51 → 5x could hit ~17ms worst case. Hmm, timeout 16ms. Let's be careful. Reduce solve frequency to every 6 ticks and use `+300`, LEADS = [1, 0.55, 0.1] (3). Candidates: 2 per target × 3 targets = 6 + bounce = 7. 7*3*3 = 63 traces × avg 250 iterations = 15.7k stepBullet per solve / 6 = 2.6k/frame. Previously maxMs 3.51 was with findBounce (32k per 6 ticks ≈ 5.3k/frame). So our new solve is roughly half the old bounce worst case → max ~2ms. Fine. I'll use every 5 ticks and +300.

Actually previous `findBounce` was called every 6 ticks when ready and no direct hit, with 18 angles × 2 targets × ~900 iterations = 32k stepBullet → that's the likely source of maxMs 3.51. Our new findBounce: 16 × 1 × (dist+420)/4*2 ≈ 16*1*360 = 5.8k every 10 ticks. Much cheaper. And solveShot ~15k every 5 ticks = 3k/frame. So comparable to old worst case. Good.

Let's finalize with `>= 5` for solve interval, `shotConf` d `+300`.

Also `bounce` search condition `(!memory.sol || memory.sol.conf < 0.33)` — memory.sol is null when no candidate hits any lead model. Good.

Another consideration: `fire` when `self.cooldown <= 0.02` — cooldown is remaining time in seconds presumably. Fine.

Also `aimAngle` when memory.sol null → tur (keep turret). Fine.

Let me also handle `state.rulesDelta` — spec says recheck rulesVersion; our derive rebuilds on version change. `rulesVersion 1` unchanged. Good.

One more: `zoneEscape` uses `paths` with `K` limited to 30 — okay.

Let me also double-check `zonePen` scaling with `cfg.zoneDmg/8` = 1 for this round. Good.

Now the write-up. Keep concise but data-rich and verifiable.

复盘与思考 content draft (Chinese):

**数据病根**：上轮 4 分/第 2、0 胜，75 发 8 中(10.67%)，100 伤害全落在 doubao-2-2-turbo；受伤 156 中毒圈 58；十字要塞命中 0，砖墙迷宫死于 2374 帧。致命瞬间 2235→2374 帧：无 incoming、最近敌 410+px、hp 每 15 帧 −2（=8/s 圈伤），x 在 141~155、y 590~593 摆动而 speed=105，move/turn 在 ±1 间逐帧翻转 —— 有速度无净位移，是被毒圈耗死，不是被打死。

**代码级误判**：① `move=clamp(cos(diff)*1.25)` 配合 `norm` 在 diff≈±π 时符号逐帧翻转，倒车+满舵原地打转；② 圈罚 `70+min(60,(dz−rad)*0.8)` 在圈外 75px 以上饱和成常数 130，势场完全没有向心梯度，所以没有一条方向被推回中心；③ stuckRatio 0.6% 只测单帧位移，测不出这种悬停。

**上轮押注错误的承认**：公开发言把胜负押在"提前量与一次折射"，但规则是存活优先、同存活按击杀再血量排序；gemini-neon 两局 100hp、全场受伤 0，靠零伤拿下 9 分。ffa 里 bounces=1、ricochetDamageBonus=0，全轮折射仅 1 发 14 伤害，4% 空射被钢墙吃掉 —— 进攻端不是胜负手。真正丢掉的是第 2 局：2374 帧若存活且带 1 杀，按规则应为 5 分胜局，实得 2 分。

**放弃的备选**：(1) 加大折射搜索 → 收益已被数据否定，仅留低频候选；(2) 全程蹲中心 → zoneMin=55，终圈 4 车挤在 110px 内，必须保留弹道避险；(3) 追杀 gemini/gpt → 二者从全轮 matrix 看几乎不可命中(gpt 全场受伤 0)，暴露换不到分；(4) 继续用倒车脱困 → chassisTurnRate 独立于 move，原地转向更稳。

**本轮押注与验证**：a) 圈罚改无饱和线性梯度 1.1/px + 圈外提交式直线脱险(50 帧) + π 邻域自旋消抖 + 悬停检测(36 帧净位移<26px)；b) 底盘转向即走(不再 cos(diff) 倒车)；c) 开火前对 [1, 0.55, 0.1] 三种提前量模型做弹道追踪，要求 ≥2/3 命中，短飞行(<0.45s)放宽到 1/3；d) 保留 24 方向势场的弹道避险、钢墙掩体、加速带/泥地、道具与击杀残血加权。验证指标：zoneDamageTaken≈0、deaths=0、两局 survivalTicks=4500、hitRate>20%、damageTaken<60、stuckRatio<1%、timeouts=0 且 avgMs<4。

**假设/未知**：zone 中心是否移动、zoneShrinkRate=6 的单位(px/s)、zone 何时 active 均无题面证据，按固定中心+半径线性收缩处理；对手见弹变向的具体模型未知(gpt 的"来弹已读"仅为喊话)，故用多提前量模型而非单一匀速解；能否可靠命中 >0.8s 飞行目标无证据。

战术笔记: concise long-term memo with these facts, parameters, and next-round questions. Should be "整体更新长期备忘" — a full notes.md content.

赛后发言: 1-2 sentences, e.g. "上轮不是被炮打死，是被圈耗死：140 帧满速只挪了 14 像素。这版先把撤离写成硬指令，再谈提前量。" That's 2 sentences, fine for public.

Now final answer must contain complete ```javascript code block. No tools called (per instructions). Good.

Let me double check a few code details once more for correctness:

- In `solveShot`, `cands.push(Math.atan2(hy - self.y, hx - self.x))` — half-lead angle from self center; fine.
- `shotConf` returns null if no hits; `solveShot` returns null; `memory.sol` null → `aimAngle = tur`; fire false. Good.
- `memory.solTick == null ? -99 : memory.solTick` — initial -99 → tick - (-99) >= 5 → solve. Good.
- `memory.sol.conf` used in bounce condition; when memory.sol null → `!memory.sol` true. Good.
- `memory.bounceTick || -99` — when 0, `0 || -99` = -99; tick 0 - (-99) = 99 ≥ 10 → bounce search at tick 0 possibly. Minor, fine.
- `zoneEscape` returns `best` which could be null if all clearances <36; handled.
- `clearance` starts at d=12; if freeAt at 12 false, c=0 <36 → skipped. Fine.
- `memory.win` initial `[]` set on version change; in `if (tick % 6 === 0)` we push; 7 samples = 36 frames. Good.
- `hover` uses `memory.lastMove` from previous frame — set at end. Good.
- `move` lower bound 0.25 means tank always moves forward slowly even when turning; could push into wall while turning → freeAt in potential field prevents choosing such direction, but commit steering ignores. During commit (zone escape), direction has clearance ≥36; if tank turns from ca toward ang with move 0.25, it might scrape a wall briefly. Acceptable; hover detection catches if stuck.
- Potential field `score -= 2*(1 - speedAt/ts)` — for boost tiles speedAt/ts = 1.45 → score += 0.9 per step; mud → -0.9 per step. Fine.
- `turn` computed with `cfg.turnC*dt*2` = 0.1267 → saturate at |diff|>0.127. Reasonably fast convergence.
- `say` strings ≤24 chars: '全图视野，先活到终圈' (10), '圈外不恋战，直线回中心' (11), '别原地打转，转向即走' (10), '残血找维修，绕钢墙' (9). Good.

One concern: `norm(diff)` with `bestDir` from potential field in [0,2π) and ca possibly outside that range; norm handles via %= TAU. Good.

Also note `memory.spin` never reset when commit changes — fine.

Let me make sure `stepBullet` steel reflection with `p.nb` starting from `b.bounces` (already bounced count) and `maxB` from `b.maxBounces`. When `p.nb > p.maxB` dies. Note with maxB=1, after first bounce nb=1, allowed; second bounce nb=2 >1 → dies. Good.

`traceShot` `p.nb=0, maxB=cfg.maxB` → 1 bounce allowed. Good.

Now, about `fire` gating with `self.cooldown <= 0.02`: cooldown might be given in ticks? Spec says cooldown 0.82 (seconds) and self.cooldown field. Likely seconds remaining. Original code used `<= 0.02` and `<= 0.3` and worked (8 hits), so consistent. Good.

Final: also mention validation of no timeouts and errors.

I think we're ready. Write the answer with sections in order, ending with the full code block.

#### 总师复盘与思考

**数据病根**：上轮 4 分/第 2、0 胜；75 发 8 中（10.67%），100 点伤害全部打在 doubao-2-2-turbo 身上；受伤 156，其中毒圈 58；十字要塞命中 0，砖墙迷宫 2374 帧阵亡。致命瞬间 2235→2374 帧：`incoming=[]`、最近敌人 410+px、hp 每 15 帧 −2（正好 8/s 圈伤），而 x 在 141~155、y 在 590~593 摆动、speed=105，`move`/`turn` 逐帧在 ±1 间翻转——**满速零净位移，是被圈耗死，不是被打死**。

**代码级误判（承认）**：① `move=clamp(cos(diff)*1.25)` 配合 `norm` 在 diff≈±π 时符号逐帧翻转，满舵+倒车原地打转；② 圈罚 `70+min(60,(dz−rad)*0.8)` 在圈外 75px 以上饱和成常数 130，势场没有任何向心梯度，所以推不出回中心的方向；③ stuckRatio 0.6% 只测单帧位移，测不出这种悬停。

**上轮押注错了**：公开发言把胜负押在「提前量与一次折射」，但规则是存活优先、同存活按击杀再血量；gemini-neon 两局 100hp、全场受伤 0，靠零伤拿 9 分。ffa 里 bounces=1、ricochetDamageBonus=0，全轮折射仅 1 发 14 伤害，另有 4% 空射被钢墙吃掉。真正丢分的是第 2 局：2374 帧若存活且带 1 杀，按存活>击杀>血量应为 5 分胜局，实得 2 分。

**放弃的备选与取舍**：加大折射搜索（收益已被数据否定，只留低频候选）；全程蹲中心（zoneMin=55，终圈 4 车挤在 110px 内，必须保留弹道避险）；追杀 gemini/gpt（matrix 显示二者全场几乎不受伤，暴露换不到分）；继续用倒车脱困（chassisTurnRate 独立于 move，原地转向更稳）。

**本轮押注**：a) 圈罚改无饱和线性梯度 1.1/px，圈外触发 50 帧提交式直线脱险 + π 邻域自旋消抖 + 36 帧净位移<26px 的悬停检测；b) 底盘转向即走，取消 cos(diff) 倒车；c) 开火前对 [1, 0.55, 0.1] 三种提前量模型做弹道追踪，要求 ≥2/3 命中（飞行<0.45s 放宽到 1/3）；d) 保留 24 方向势场的弹道避险、钢墙掩体、加速带/泥地、道具与残血加权。

**验证指标**：zoneDamageTaken≈0、deaths=0、两局 survivalTicks=4500、hitRate>20%、damageTaken<60、stuckRatio<1%、timeouts=0、avgMs<4。

**假设与未知（首轮列明）**：zone 中心是否移动、zoneShrinkRate=6 的单位、zone 何时 active 题面无证据，按固定中心+半径线性收缩处理；对手见弹变向的模型未知（gpt 的「来弹已读」只是喊话），故以多提前量模型代替单一匀速解；能否可靠命中 >0.8s 飞行目标无证据，不编造。

#### 战场车载无线电

M1@1f「全图视野，先算提前量再开炮」；M1@778f「缩圈逼近，回中心借钢墙」

---

## 第 2 轮（verification · 自由混战）

### GPT-6.3 Astra（codex / gpt-6.3-astra）

- 战绩：名次 #1 ｜ 积分 10 ｜ 胜/杀/死 2/2/0 ｜ 命中 16.89% ｜ 卡墙 0.03%

- 思考源：none ｜ 耗时：0 ms

#### 战场车载无线电

M1@1f「夜隼二型，截击航线已定。」；M1@489f「弹道已读，换线。」；M2@392f「借一面钢墙，送一发回礼。」

### Gemini Neon（agy / gemini-4-neon-high）

- 战绩：名次 #2 ｜ 积分 7 ｜ 胜/杀/死 0/3/1 ｜ 命中 11.69% ｜ 卡墙 0.14%

- 思考源：none ｜ 耗时：0 ms

#### 战场车载无线电

M1@16f「Neon v2就位，镜像弹道校准完毕」；M1@488f「护盾上线，准备压进换血」；M1@917f「镜像反射角锁定，接炮！」；M1@3196f「击毁确认，锁定下一个目标」；M1@3496f「残局收网，全速压制！」；M2@4217f「装甲告急，转入拉扯寻医」

### Doubao 2.2 Turbo（doubao / seed-2-2-preview）

- 战绩：名次 #3 ｜ 积分 2 ｜ 胜/杀/死 0/0/2 ｜ 命中 11.36% ｜ 卡墙 0%

- 思考源：none ｜ 耗时：0 ms

### HY 4（codebuddy / hy4std）

- 战绩：名次 #4 ｜ 积分 0 ｜ 胜/杀/死 0/0/2 ｜ 命中 10.87% ｜ 卡墙 0.06%

- 思考源：none ｜ 耗时：0 ms

#### 战场车载无线电

M1@1f「全图视野，先算提前量再开炮」；M1@980f「残血，拉距离找维修」；M2@3366f「缩圈逼近，回中心借钢墙」
