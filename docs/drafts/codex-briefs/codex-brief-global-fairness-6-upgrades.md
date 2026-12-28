# 任务简报：全引擎与联赛 6 项全局对战公平性升级

## 目标
在保持现有 `season-01` R1～R3 归档 100% 向后兼容的前提下，一次性根治本轮全局审计发现的 6 项对战公平性设计隐患，使泰坦讨伐与后续所有模式在地形、出生位、道具归属、随机种子、轮庄对称性与 CPU 并发调度上全面公平公正。

---

## 6 项精确改造要求

### 1. 泰坦模式全轮锁定同一对称地图（消除不同地形不公）
- 文件：`server/telemetry.ts`（`roundEnvironment`）
- 当 `mode === 'boss'` 时，整轮锁定单一竞技地图 `[config.mapIndices[0]]`（如默认配置下始终为 `#0 十字要塞`），不再按局切换不同地图，确保所有泰坦在完全相同的四向对称地形下公平对比。
- `environmentDelta` 与 `upcomingBriefing` 自动如实反映单图设定（例如 `逐局地图顺序　全轮锁定「十字要塞」(#0)` 或清晰列出每局同图）。

### 2. 重排 14 个出生席位为等距对称环，并优化泰坦局联军 4 向对称站位
- 文件：`src/engine/maps.ts`
- 将 `spawns`（7 对中心对称点，共 14 席）重排为在全部 5 张预设图（`0..4`）上均**无任何墙体碰撞（留足 `RADIUS + 3` 安全余量）**、**距离开局 3 道具（`startingItems('ffa')` 与 `startingItems('boss')`）均 `>= 100px`**、**两两间距 `>= 120px`**、且距场心 `(560, 360)` 高度均衡（`311px ~ 426px`，消除原版 `288px ~ 526px` 的巨大偏心差）的 7 对对称席位：
  ```ts
  export const spawns = [
    [176, 176], [WIDTH - 176, 176],
    [340, 56], [WIDTH - 340, 56],
    [264, 264], [WIDTH - 264, 264],
    [WIDTH / 2, 40],
  ].flatMap(([x, y]) => [{ x, y }, { x: WIDTH - x, y: HEIGHT - y }])
  ```
  注意其天然几何优势：
  - 前 4 席仍分居四角（NW / SE / NE / SW）；
  - 前 12 席（`spawns[0..11]`）构成**严格的 4 象限中心与镜面对称环**（每象限恰好 3 车），正好作为 1v12 泰坦模式 12 名联军的完美对称包围圈，且无人卡在北侧维修包正上方！
- 优化 `startPoint(seat, count, match, bossSeat?)`：
  - 当 `bossSeat !== undefined` 且 `seat !== bossSeat` 时：先将所有非泰坦车压紧为 `0 .. count - 2` 的连续序号 `hunterIdx = seat < bossSeat ? seat : seat - 1`，再按 `slot = (hunterIdx + match) % Math.max(1, count - 1)` 映射到 `spawns[slot % spawns.length]`。这样无论 `count` 是奇是偶、无论 `bossOrder` 如何排序，13 车局的 12 名联军**每局都 100% 占满 `spawns[0..11]` 的严格四向对称环**，绝不出现缺口偏斜，且每局轮转换位。
  - 当非泰坦模式（`bossSeat === undefined`）时：使用与 `count` 互质或轮转步进（保持每局各车都能轮流拿到不同席位，且单轮 4 局不会连抽相邻位置），确保各车在不同席位上分布均匀。

### 3. 彻底消除「同帧抢道具」与「推挤分离」的数组序号偏袒（取消 Seat 0 隐性先手）
- 文件：`src/engine/world.ts`（`step`）
- 把坦克间推挤分离循环和道具拾取逻辑**彻底拆分**：
  1. 先对全部 `alive` 坦克完整跑完两两推挤分离；
  2. 再单独遍历 `w.pickups` 执行拾取判定：对每个道具 `p`，找出所有满足 `distance(t, p) <= t.radius + physics.pickupRadius` 的存活坦克；若有多车同帧触及，按**车心距道具中心最近者优先**；若距离在 `1e-9` 内并列，按 `w.tick % tied.length`（对 `tied` 按 `id` 排序后轮换取余）公平破平，彻底消除数组靠前席位（如 Seat 0）的永久先手权。

### 4. 泰坦专属维修包回复比例 + 确定性种子 RNG（空投时间线完全公平可复现）
- 文件：`src/engine/types.ts`、`src/engine/world.ts`、`server/headless.ts`、`server/telemetry.ts`、`src/sandbox/prompt.ts`
- **泰坦专属回血比例**：
  - 在 `modeDefaults` 中新增 `bossHealRatio: 0.12`（联军与常规车仍保持 `physics.healRatio = 0.4`）。
  - 在 `world.ts` 拾取 `heal` 时：`const ratio = t.role === 'boss' ? (w.modeConfig.bossHealRatio ?? physics.healRatio) : physics.healRatio`，避免 1400+ HP 泰坦吃一口维修包直接暴奶 +600 HP 变抽奖。
  - 同步在 `server/telemetry.ts` 的 `upcomingBriefing` 与 `src/sandbox/prompt.ts` 中写明泰坦拾取维修包按 `bossHealRatio`（如 12%，给出具体血量数值）回复。
- **确定性种子 RNG**：
  - 在 `src/engine/world.ts` 中新增极简确定性 PRNG（如 `mulberry32(seed)`），给 `World` 增加可选内部字段 `rng?: () => number`，`makeWorld(grid, mode, modeConfig, scenario, seed?)` 在传入 `seed`（数字）时初始化 `rng = mulberry32(seed)`；未传 `seed` 时默认回退 `Math.random`（不影响自由沙盒互动）。
  - 在 `step()` 自动刷道具逻辑中使用 `const rand = w.rng ?? Math.random`。
  - 在 `server/headless.ts` 的 `runRoundMatches` 中：
    - `boss` 模式：同一轮内**所有局共用同一个确定性种子**（如 `((round * 2654435761) ^ (mapIndex * 40503) ^ 0x51a7b3) >>> 0`），确保每位轮任泰坦的选手面对**完全一致的随机空投时间线、道具种类与落点序列**（彻底消灭运气差）；
    - 非 `boss` 模式：每局使用独立确定性种子（结合 `round`、`matchIndex`、`mapIndex`），保证所有联赛对局可复现。

### 5. 泰坦模式全员轮庄 + 轮次总分等权折算（方案 5A：100% 对称赛制）
- 文件：`server/telemetry.ts`、`server/headless.ts`、`server/orchestrator.ts`、`server/liveHub.ts`、`server/types.ts`、`src/sandbox/prompt.ts`
- **全员轮庄局数**：
  - 在 `roundEnvironment(config, round, previous)` 中：当 `mode === 'boss'` 且 `config.competitors.length > 1` 时，本轮实际局数 `totalMatches = config.competitors.length`（例如 13 车打 13 局，每人恰好当 1 次泰坦 + 12 次联军；2 车测例打 2 局，每人 1 次泰坦 + 1 次联军）；其他模式仍为 `totalMatches = config.matches`。
  - `headless.ts` 循环上限改为 `environment.totalMatches`（而非 `config.matches`）；`scenario.totalMatches` 与 `orchestrator.ts` 传给 `hub.update({ matches: environment.totalMatches })` 也统一使用 `environment.totalMatches`。
- **轮次总分等权折算（确保 13 局泰坦轮与 4 局常规轮在赛季总榜上权重完全等价）**：
  - 在 `RoundEnvironment`（`server/types.ts`）中新增可选字段 `pointScale?: number`（仅当 `totalMatches !== config.matches` 时或显式写入 `config.matches / totalMatches`；为避免无关测试或 `environmentDelta` 噪音，缺省视为 `1`，且不改变既有 `ffa/ricochet/mutator/koth` 行为）。
  - 单局 `match.standings[].points` 保留**单局原始实得积分**（便于单局结算面板和回放清晰对照计分公式）；
  - 本轮汇总 `Telemetry.summarize(matches, pointScale = 1)` 输出的 `metrics[].points = roundTo(s.points * pointScale, 4)`，使 13 局泰坦轮折算成与 `config.matches`（4 局）完全等权的轮次积分！
  - `server/liveHub.ts` 的 `result(match, restore, meta)` 在累加 `this.state.standings` 实时总榜积分时，同样乘以 `meta?.pointScale ?? 1`（`orchestrator.ts` 在推送 `hub.result` 与恢复历史轮时透传 `pointScale: environment.pointScale` / `r.pointScale`），保证网页左侧实时总榜与归档赛季总榜逐分一致！
  - 在 `server/telemetry.ts` 的 `upcomingBriefing` 中（`mode === 'boss'` 分支），明确写清：**全员 N 车每人轮流担任 1 次泰坦、其余 N-1 局担任联军，共 N 局且全轮锁定同一地图、共享同一空投随机序列；轮次总分按 ×(基础局数/实际局数) 等权折算计入赛季总榜**（同时保留泰坦生命/伤害/冷却/移速/回血比例/护盾周期/半径全部数值）。

### 6. Headless Worker 每帧限并发分批执行（消除 13 Worker 抢 12 核假超时）
- 文件：`server/headless.ts`
- 用 `availableParallelism()`（来自 `node:os`）计算安全并发上限：`const batchSize = Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2) || 1))`（12 核机器为 6，留足一半核心给主线程与系统）。
- 在 `while` 主循环中，每帧先为所有 `live` 车读取同一时刻只读快照，按 `(w.tick % live.length)` 轮转起点后，以 `batchSize` 为步长分批 `await Promise.all(...)` 执行 `runner.run(state)`，全部取回后再统一调用 `step(w, rules, commands)`。物理语义 100% 同步不变，彻底根治抢核假超时。

---

## 单元测试与验收标准
1. 检查并适配 `server/league.test.ts` 中受影响的旧断言（如 `boss` 局数与同图设定、`spawns` 校验等），并新增覆盖全部 6 项改造的专项单元测试：
   - **出生点几何验证**：全部 14 个 `spawns` 在预设图 `0..4` 上均无碰撞（含 `RADIUS + 3`）、距全部初始道具 `>= 100px`、两两间距 `>= 120px`、中心对称、距场心差值 `<= 120px`；13 车 `boss` 模式下 12 名联军严格占满 `spawns[0..11]` 且每局轮转；
   - **同帧抢道具去偏袒**：两车同帧触及同一道具时，距道具更近的后序车（Seat 1）击败靠前车（Seat 0）抢到道具；绝对等距时随 `tick` 轮换归属；
   - **泰坦专属回血比例**：泰坦吃维修包仅回 `maxHp * bossHealRatio`（12%），联军仍回 `40%`；
   - **确定性种子空投**：`boss` 模式多局共用同一空投序列，两次独立跑同种子产生的空投时间、类型与坐标逐字一致；
   - **泰坦全员轮庄 + 同图 + 等权折算**：3 车配置 `matches: 4, mode: 'boss'` 时自动跑 3 局同图、3 车每人当 1 次泰坦、汇总 `metrics[].points` 正确乘以 `4/3` 且 `LiveHub` 实时总榜一致；
   - **Worker 分批限并发**：多车仿真每帧结果完整无丢指令。
2. 严禁修改 `league/config.json` 与 `league/seasons/` 下任何赛事归档文件。
3. 依次跑通并确认零报错：
   - `npm run typecheck:server`
   - `npm run build`
   - `npm test`
