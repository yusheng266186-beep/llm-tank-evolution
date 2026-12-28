# 阶段 A 工单：多游戏模式物理内核、全量无遗漏环境感知与实时流式联赛后端

## 背景与目标
在现有「大模型坦克沙盒与进化联赛」基础上，完成核心引擎与后端全面升级（本阶段专注引擎、遥测、多模式、实时流式 CLI 推送与后端 SSE API；前端炫酷视觉动效与网页实时直播间 UI 将在阶段 B 承接）。确保阶段 A 结束后，现有前端与离线单文件 `dist/tank-sandbox.html` 继续完全兼容且零报错。

## 核心设计原则
1. **数据零遗漏，规则变动可察觉**：战场中所有场景、地形耐久、物理常量、道具效果、模式规则与跨轮/实时参数变更，都必须精确同步到每帧 `state` 与每轮复盘 `prompt`，不留隐藏魔法数字。
2. **扁平直接，防防御性编程**：复用现有 `src/engine/*` 架构与风格，不引入多余抽象层和第三方依赖；内部信任 TypeScript 类型，仅在脚本/HTTP 外部边界做清晰校验。
3. **严格串行，公平安全**：CLI 调用严格逐个串行、只读隔离，不破坏既有 `sandbox-exec` 隔离与 `dispatch-codex.sh` 锁机制。

## 具体改造要求

### 1. 五大游戏模式与全量环境感知（`src/engine/types.ts`、`src/engine/maps.ts`、`src/engine/world.ts`、`src/game.ts`、`src/sandbox/prompt.ts`）
- **新增 5 种模式 `GameMode = 'ffa' | 'boss' | 'koth' | 'ricochet' | 'mutator'`** 及清晰配置表 `gameModes`（含名称、简介、默认模式参数 `ModeConfig`）：
  1. **`ffa`（自由混战）**：各自为战，缩圈淘汰。
  2. **`boss`（一对多·泰坦讨伐）**：指定 1 辆重装 Boss 坦克（`role: 'boss'`、`team: 'boss'`，默认 `bossHpMultiplier: 3.2`、`bossDamageMultiplier: 1.35`、`bossRadius: 24`、开局带护盾且每 14 秒自动再生护盾），对抗其余所有模型组成的联军（`role: 'hunter'`、`team: 'hunters'`，联军间免友伤）；`state.allies` 向队友暴露所有存活队友状态。
  3. **`koth`（山丘之王·据点争夺）**：地图刷出可周期转移的核心能量据点 `hill`（`active, x, y, radius: 92, ownerBotId, ownerTeam, contested, scores: Record<string, number>, targetScore: 100, nextShiftTick`）；仅单一阵营/单车在圈内时每秒累积 +10 分，先达 `targetScore` 立即获胜，限时结束则优先按 `hillScore` 排名。
  4. **`ricochet`（弹射暗室·折射狙击）**：强化墙面反弹（默认 `bounces: 3`、每反弹 1 次炮弹伤害增加 `ricochetDamageBonus: 0.35` 即 `damage * (1 + bounces * bonus)`），并在 `src/engine/maps.ts` 新增一张高掩体专属地图 **`折射密室`**（作为第 5 张内置固定图，保持原有 4 张预设不变，随机对称和清空顺延处理且兼容旧索引/名称）。
  5. **`mutator`（规则突变试验场）**：内置一组趣味突变预设（如高速折射、重甲近战、迷雾雷达、狂暴连射、急速缩圈、泥潭风暴等），支持按轮次确定性切换并输出 `mutatorName` 与 `mutatorSummary`，动态调整当轮 `rules` 与 `modeConfig`，专门考察大模型对规则变化的自适应能力。
- **物理与实体增量字段（保持向后兼容）**：
  - `Tank` 增加：`team: string`、`role: 'normal' | 'boss' | 'hunter'`、`radius: number`、`shieldRegen: number`、`hillScore: number`、`recoil: number`（用于阶段 B 炮管后坐动画）。
  - `Bullet` 增加：`team: string`、`damage: number`、`maxBounces: number`（反弹时重新计算含加成的伤害，并记录 `world.observer?.bounce?.(bullet, x, y)` 事件）。
  - `World` 增加：`mode: GameMode`、`modeConfig: ModeConfig`、`scenario: ScenarioInfo`、`hill: HillState`、`rulesVersion: number`、`rulesDelta: RuleChange[]`（当规则/模式参数发生改动时递增 `rulesVersion` 并记录本次变化的 `{ key, from, to }`）。
  - 碰撞与移动中统一使用每辆车自己的 `t.radius`（支持 Boss `radius = 24` 与普通车 `18` 的圆-格、圆-圆、弹-车精确判定）。
- **每帧 `State` 全量零遗漏暴露**：
  - `arena` 新增 `durability: number[][]`（砖墙实时剩余血量 0..3）与 `tiles: { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4, brickMaxHp: 3, mudSpeedScale: 0.55, boostSpeedScale: 1.45 }`。
  - 新增 `mode`、`modeConfig`、`scenario`（`{ mapIndex, mapName, matchIndex, totalMatches, maxTicks, timeLeftSec, mutatorName? }`）、`constants`（全量物理与道具常量：`dt, tankRadius, bossRadius, bulletRadius, chassisTurnRate, turretTurnRate, bulletLifeSec, pickupRadius, healRatio, rapidDurationSec, rapidCooldownScale, shieldBlocks, bossShieldRegenSec, zoneShrinkRate, zoneDamagePerSec, zoneMinRadius, kothPointsPerSec`）、`hill`、`allies`、`rulesVersion`、`rulesDelta`。
  - 同步更新 `src/sandbox/prompt.ts`，让通用 Prompt 准确完整描述 5 大模式、全量 `state` 字段与 `rulesDelta` 动态适应建议。
  - 更新 `src/game.ts` 支持切换模式（`setMode`）及在 `changeRules` 时更新 `rulesVersion` 与 `rulesDelta`，保持现有前端调用编译零错误。

### 2. 无遗漏全量遥测、赛后交流与跨轮参数变更反馈（`server/types.ts`、`server/telemetry.ts`、`server/headless.ts`、`server/iteration.ts`）
- **扩展 `Metrics` 与 `RoundTelemetry`**：
  - 每位选手新增：`ricochetHits`、`ricochetDamage`、`hillScore`、`hillSec`、`perMap`（按地图汇总局数/胜场/均分/击杀/命中率/卡墙率）、`headToHead`（对每个对手的 `{ kills, deaths, damageDealt, damageTaken }`）、`roleStats`（`boss` 模式下的 `{ bossMatches, bossWins, bossKills, hunterMatches, hunterWins, hunterKills }`）。
  - `RoundTelemetry` 新增：`mode`、`modeConfig`、`rules`、`mutatorName?`、`environmentDelta: RuleChange[]`（对比上一轮的规则/模式/地图/参数变更）、`battleChatter: { matchIndex, tick, botId, name, color, text }[]`（收集场内坦克有意义的喊话语录，去重节流）、`lounge: LoungeMessage[]`（本轮各模型的公开赛后发言）。
  - `ReplayData` 扩展携带 `mode`、`modeConfig`、`hill` 关键帧（`ReplayFrame` 可选扩展 `hill?: [x, y, radius, ownerBotId, contested, scores]` 及 `tanks` 保持兼容并在 `bots` 中附带 `role`/`team`/`radius`），且保证旧格式录像仍可正常播放！
- **`boss` 模式轮换与胜负判定（`server/headless.ts`）**：
  - `boss` 模式下每局轮流指派 1 名选手当 Boss（若 4 车 4 局则每人恰好当 1 次 Boss、3 次联军），Boss 击毁全部联军获胜，联军击毁 Boss 联军全员胜出（积分合理分配给 Boss 与参与击杀/存活的联军，清晰写进 `scoring` 说明）。
  - `koth` 模式先达 `targetScore` 立即胜出，限时按 `hillScore` → 存活 → 击杀 → 血量排定名次。
  - `ricochet` 自动应用高反弹与折射增伤规则（可在配置中覆盖）。
  - `mutator` 每轮自动选取一组不同突变规则，并把本轮突变名与变更清单记入 `RoundTelemetry` 与 `RoundSummary`。
- **全量复盘 Prompt 与赛后交流（`server/telemetry.ts` & `server/iteration.ts`）**：
  - `buildFeedbackPrompt` 无遗漏注入：当前模式与专属机制、完整 `constants` 与地形/道具参数、当前规则与**醒目的「环境与参数变更告警（相对上一轮变动了什么）」**、分地图战绩明细、两两交手矩阵、折射/据点/Boss 角色表现、致命瞬间快照、对手画像，以及上轮各选手在「选手席」的公开赛后发言！
  - 引导模型回复包含：`## 复盘与思考`、`## 战术笔记`（可选）、`## 赛后发言`（1～2 句公开发言，供直播间展示与同场交流）以及完整 ` ```javascript ... ``` ` 控制脚本。
  - `extractResponse` 增加提取 `speech`（`## 赛后发言`），落盘在 `meta.json` 与 `lounge.json` 中。

### 3. 实时流式 CLI 推送与网页可控 SSE 直播后端（`server/adapters/*`、`server/liveHub.ts`、`server/orchestrator.ts`、`server/apiPlugin.ts`）
- **适配器流式回调（`server/adapters/index.ts`、`server/adapters/stream.ts`、`server/adapters/mock.ts`）**：
  - `AdapterInput` 新增可选 `onStream?: (event: LiveStreamChunk) => void` 和 `signal?: AbortSignal`。
  - 实时流式处理 `child.stdout` 按行解析 JSON 事件，收到 `thinking`/`reasoning` 增量立刻回调 `{ kind: 'thinking', text }`，收到正文增量立刻回调 `{ kind: 'text', text }`，收到状态/工具/错误立刻推送；
  - 针对 `codex` 默认走 `dispatch-codex.sh` 的场景：执行期间每 250ms 轻量增量读取 `outputDir` 中新生成的 `attempt-*.events.jsonl` 追加字节并解析推送，结束后再做最终完整校验，让 Codex 的思考过程也能实时流式上屏！
  - 升级 `mock` 演练适配器：适配 5 种游戏模式（根据 `boss`/`koth`/`ricochet`/`mutator` 和全量遥测写出真正针对模式与参数变化的复盘思考、赛后发言和逐轮进化代码），并在开启流式模式时按自然节拍（总计每模型约 1.2～2.0 秒，测试模式下可通过 `fastMock` 或短间隔快速跑完）分段推送 `thinking`、`text`、`speech` 事件！
- **实时广播中心（`server/liveHub.ts`）**：
  - 管理当前活跃赛季的实时状态快照（当前阶段、当前轮次/局数、正在思考的模型、正在生成的思考与回复流缓冲、最新交流消息流、累计战绩）与 SSE 订阅者列表。
  - 支持优雅中断当前运行中的赛季（`AbortController` 终止子进程并标记停止）。
- **升级 `server/apiPlugin.ts` 接口**：
  - 保留原有全部只读接口并向前兼容；
  - 新增：
    - `GET /api/league/live/stream`（SSE 实时事件流，连接即发 `snapshot` 补全历史，带 15s 心跳）
    - `GET /api/league/live/state`（当前实时状态）
    - `POST /api/league/live/start`（启动新赛季，支持选择 `mode`、`rounds`、`matches`、`mock`、`agents`、`rules`、是否 `fastMock`）
    - `POST /api/league/live/stop`（停止当前赛季）
    - `GET /api/league/config` & `PUT /api/league/config`（读取/更新 `league/config.json` 并做简洁合法性校验）
    - `PUT /api/league/seasons/:seasonId/chronicle`（在线保存观察者实录 `observer-chronicle.md`）
  - 同步在 `server/cli.ts` 支持 `--mode ffa|boss|koth|ricochet|mutator` 命令行参数。

## 验收要求（务必全部跑通）
1. 通过前后端全部类型检查、单测与构建（包含离线单文件 `dist/tank-sandbox.html`）：
   ```bash
   npm run typecheck:server && npm run build && node --import tsx --test server/league.test.ts
   ```
2. 在 `server/league.test.ts` 中补充覆盖以下核心能力的真实自动化测试并全部通过：
   - 5 种游戏模式物理与胜负逻辑（含 `boss` 1vN 轮换与护盾再生、`koth` 据点计分与争夺停滞、`ricochet` 反弹增伤、`mutator` 跨轮规则变更检测与 `rulesDelta` 传递）；
   - `state` 全量字段完整性校验（`arena.durability`、`constants`、`scenario`、`hill`、`allies`、`rulesVersion`、`rulesDelta`）；
   - `buildFeedbackPrompt` 包含分地图战绩、两两交手矩阵、参数变更告警与赛后发言提取；
   - 实时 SSE `liveHub` + `apiPlugin` 新增接口（`/live/state`、`/live/start`、`/config`、`PUT /chronicle`、流式回调事件推送）。
3. 端到端命令行实测至少 2 种新模式（如 `boss` 与 `mutator`）：
   ```bash
   npm run league:run -- --season smoke-boss --mode boss --rounds 2 --matches 4 --mock
   npm run league:run -- --season smoke-mutator --mode mutator --rounds 2 --matches 2 --mock
   ```
   核查生成的 `telemetry.json`、`prompt.md`、`replays/match-*.json`、`lounge` 与 `season.json` 完整准确，测试后清理临时 `smoke-*` 目录（勿删用户已有 `demo-*` 目录）。
4. 汇报简洁列出：修改/新增文件清单、关键设计点、以及上述验收命令原始输出。
