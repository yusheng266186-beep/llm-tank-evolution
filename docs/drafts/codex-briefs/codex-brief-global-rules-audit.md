# 工单：全局竞技规则漏洞补全 + 真吃鸡死斗制 + 阶段人工审批门控

## 背景
在 `season-01`（13 车混战）首轮试跑与全仓全局审阅中，发现了 8 类真实赛制/物理/预检/一致性漏洞，同时总导演新增一条硬工作流要求：**每完成一个阶段（打完一轮对战 → 大模型复盘前；大模型复盘归档 → 开打下一轮前），必须支持自动暂停并释放锁，等人工审阅放行后才允许进入下一阶段**。

请你一次性高内聚修改本仓库相关文件并完成全量构建与单测验收（无需提交 Git）。

---

## 一、真吃鸡判胜制 + 吃鸡加分挂钩 + 统一平局语义

1. **`src/engine/world.ts` — `outcome(w, survival, rules?)`**：
   - 新增可选第 3 参数 `rules?: SandboxRules`（保持旧调用 `outcome(w)`、`outcome(w, fn)` 完全兼容）。
   - **常规模式（`ffa`、`ricochet`、`mutator`）**：
     - `compare` 维持「存活优先；存活者比击杀、残血；阵亡者比存活时长」；
     - 严格清场判胜：计算存活队伍数 `const teams = rules ? teamCount(w, rules, live) : new Set(live.map(t => t.team)).size`。
     - 仅当 `live.length > 0 && teams === 1`（清场仅剩唯一存活车/唯一存活队伍，或单车测试 `w.tanks.length === 1 && live.length === 1`）时，`winners` 为该存活方（`live`）；
     - 若超时结束时 `teams >= 2`（仍有多方存活）或 `live.length === 0`（全灭），**`winners = []`（本局无胜者，无人加 `wins`）**！
   - **`boss` 泰坦讨伐模式**：
     - 胜负阵营判定保持不变（一方全灭才算另一方胜，限时双方仍在则平局 `winners = []`）；
     - **完善 `compare`**：在 `Number(b.team === winningTeam) - Number(a.team === winningTeam)` 之后，同阵营内按 `Number(b.hp > 0) - Number(a.hp > 0) || b.kills - a.kills || b.hp - a.hp || survival(b) - survival(a)` 细分名次（不影响联军共享胜场与分值）。
   - **`koth` 山丘之王模式**：保持达标提前胜或限时据点分唯一领先（无并列）即胜。

2. **`server/headless.ts` — `standings(w, survival, rules?)` 与战报**：
   - 调用 `outcome(w, survival, rules)`；
   - **吃鸡加分与真胜挂钩**：常规模式与 `koth` 模式中，原有第 1 名 `sorted.length`（即 `N` 分，相对第 2 名 `N-2` 的 `+1` 吃鸡奖）**仅在 `winners.length > 0 && winners.includes(sorted[0])` 且 `i === 0` 且无首名跨车并列时生效**；若因超时多车存活或首名并列导致 `winners.length === 0`，则第 `i` 名基础名次分为 `sorted.length - 1 - i`（首名得 `N - 1` 分、第 2 名得 `N - 2` 分……末名 `0` 分，并列仍平分占用名次的分数），每击杀 `+1` 分不变。
   - `boss` 模式计分公式保持不变（`t.kills + (winners.includes(t) ? (t.role === 'boss' ? sorted.length : 2 + Number(t.hp > 0)) : 0)`）。
   - 结束战报 `report(w, ...)` 区分平局原因：
     - 有胜者：`winners.map(t => t.name).join('、') + ' 获胜'`
     - 无胜者且 `live.length > 0`：`` `超时仍有 ${live.length} 车存活 · 本局平局（无胜者）` ``
     - 无胜者且 `live.length === 0`：`'全员阵亡 · 本局平局'`

3. **前端一致性（`src/game.ts`、`src/components/Settlement.tsx`、`src/components/ReplayPlayer.tsx`、`src/components/LiveArena.tsx`、`src/components/LiveStudio.tsx`）**：
   - `src/game.ts`：
     - `finishRound()` 改为调用 `outcome(w, t => this.tracker.get(t.botId)?.deathTick || w.tick, this.rules)`，并采用与无头联赛一致的名次分/平局分/Boss 分逻辑；
     - `this.result` 同步区分「超时仍有 N 车存活 · 本局平局（无胜者）」与「全员阵亡 · 本局平局」；
     - 5 局测分 `maxTicks` 对齐为 `90 / DT`（5400 帧）。
   - `ReplayPlayer.tsx`、`LiveArena.tsx`、`LiveStudio.tsx`：当 `winnerBotIds.length === 0` 时，根据末帧或 `standings` 中的存活车数区分「超时余 N 车 · 平局无胜者」与「全灭平局」（旧录像兼容）。

---

## 二、加速死斗缩圈 + 1v12 泰坦增强 + `mutator` 优先级修复 + 弹射地图池

1. **`src/engine/types.ts`**：
   - `physics` 新增 `maxPickups: 6`；
   - `modeDefaults` 更新为 `zoneShrinkRate: 10`、`zoneDamagePerSec: 14`。

2. **`league/config.json` & `league/config.example.json`**：
   - 两者统一升级：`maxTicks: 5400`（90 秒）、`modeConfig: { "bossHpMultiplier": 9, "bossShieldRegenSec": 6, "zoneShrinkRate": 10, "zoneDamagePerSec": 14 }`；
   - **重要**：严格保留 `league/config.json` 中已调整好的 13 车通道配置（`doubao-2-2-turbo` `effort: "medium"`、`kimi-k3-2-flash` 和 `deepseek-v4-1-flash` 走 `codebuddy`），不要回改它们！`league/config.example.json` 如单测有精确断言请同步检查并保持合理一致。

3. **`src/engine/modes.ts` — 修复 `modeSettings` 合并优先级**：
   - 修复现有 Bug：`modeConfig: { ...preset.modeConfig, ...mutation?.config, ...config }` 会导致赛季基线 `config`（如 `zoneShrinkRate: 10`）覆盖掉第 5 轮 `mutator` 突变预设（如 `急速缩圈` 的 `zoneShrinkRate: 18, zoneDamagePerSec: 17`）！
   - 正确优先级：`{ ...preset.modeConfig, ...config, ...mutation?.config }`（如果 `mode === 'ricochet'` 且 `config.ricochetDamageBonus === undefined`，自然继承 `preset.modeConfig.ricochetDamageBonus = 0.35`；同时保留显式单次覆盖参数能力，确保 `game.ts` 里用户在突变模式中手动拖滑块改参仍能生效——可在 `modeSettings` 增加可选参数 `modeOverrides?: Partial<ModeConfig>` 放在最后 `{ ...preset.modeConfig, ...config, ...mutation?.config, ...modeOverrides }`，向后兼容！）。

4. **`server/telemetry.ts` — `ricochet` 弹射暗室地图池**：
   - 在 `roundEnvironment()` 中：当 `mode === 'ricochet'` 且 `config.mapIndices` 包含 `#2 空旷狙击场` 且未包含 `#4 折射密室`（例如默认 `[0, 1, 2, 3]`）且长度 ≥ 2 时，自动把 `#4 折射密室` 排到首图替换 `#2`（如 `[0, 1, 2, 3]` → `[4, 0, 1, 3]`），并体现在 `environmentDelta` 与《赛前规则简报》的逐局地图顺序中，让 13 车和观众在弹射暗室真正体验钢墙折射神局！（单测若只配了单图如 `[2]` 不受影响。）

---

## 三、物理引擎安全区补刷 + 紧圈贴脸 3 处精准修复

在 `src/engine/world.ts` 中：
1. **安全区内定时补刷 + 上限 6 个 + 整数帧触发**：
   - `const pickupInterval = Math.max(1, Math.round(physics.pickupIntervalSec / DT))`
   - 触发条件：`rules.autoPickups && w.tick % pickupInterval === 0 && w.pickups.length < physics.maxPickups`
   - 当 `w.zone.active` 时：在安全区圆内均匀随机采样点（`r = Math.sqrt(Math.random()) * Math.max(0, w.zone.radius - 20)`，角度随机），调用 `landing` 并校验结果距安全区中心 `<= w.zone.radius`；若找不到圈内合法空位则跳过本轮投放，绝不往毒圈外投道具！
2. **炮弹微步命中取最近目标**：
   - `advanceBullet()` 遍历 `w.tanks` 时，若同一微步内有多辆敌车满足命中距离 `<= t.radius + physics.bulletRadius`，选择沿 `(dx, dy)` 投影参数 `u` 最小（最先挡在弹道前方）的活车结算伤害，杜绝紧圈扎堆穿前打后。
3. **同帧毒圈阵亡尸体不参与推挤 + `turretAngle` 归一化**：
   - `step()` 中将毒圈扣血放到所有活车碰撞推挤和拾取循环之后（且碰撞推挤守卫 `t.hp > 0 && b.hp > 0`），避免同帧毒圈烧死的尸体继续推挤其他活车；
   - `drive()` 更新炮塔角后归一化：`t.turretAngle = angleDiff(t.turretAngle, 0)`（保持 `(-π, π]` 区间，避免长局无限累积）。

---

## 四、Worker 编译计时解耦 + 12 帧带实弹迷你实战冒烟

1. **`src/sandbox/workerCode.ts`**：
   - `self.onmessage` 支持 `{ id, code, compileOnly: true }`：只执行 `compile(data.code)` 并回传 `{ id, compiled: true, ms }`（出错回传 `{ id, error, compile: true, ms }`），不执行 `think()`；后续正常帧只传 `{ id, state }`。
   - 同时保留兼容旧用法（若某调用直接带 `code` 且 `compileOnly` 为假，照常编译并执行）。
2. **`server/workerPool.ts`**：
   - `WorkerRunner` 启动后先发送一次 `{ id, code, compileOnly: true }` 预编译（给予独立编译超时如 `Math.max(500, timeout * 20)`，不计入 `timeouts` 和每帧 `totalMs`/`maxMs` 决策统计），编译完成后 `run(state)` 只测纯每帧 `think()` 执行耗时！若编译失败立刻标记 `failed = true` 并记录 `errors`。
   - `validateBotCode(code, rules, env)` 升级为 **12 帧迷你实战冒烟**：
     - 布置 `self` 与 1 名移动且会开火的测试对手（相距约 220px，无遮挡确保产生真实 `bullets[]`）、初始道具与安全区；
     - 连续推进 12 帧（`tick = 0..11`，每帧调用 `runner.run(getState(...))` 并 `step(world, rules, commands)`）；
     - 任意帧编译报错、运行抛异常或连续超时即刻中止并返回精准报错信息（含所在帧号），确保隐蔽空指针/跨帧 `memory` 漏洞在入场前就触发「现场编译急救」。

---

## 五、《赛前规则简报》与 `prompt.ts` 完整同步

1. **`src/sandbox/prompt.ts`**：
   - `zoneBrief(config, maxTicks)`：计算从初始半径缩至 `physics.zoneMinRadius`（`55px`）的精确秒数 `reachSec`；当 `maxTicks` 对应时长超过 `reachSec` 且 `zoneShrinkRate > 0` 时，写明「约 `61.1` 秒收紧至最低半径 `55px`（直径 `110px`），随后约 `28.9` 秒极限贴脸决战，打满时半径 `55.0px`」。
   - `pickupBrief(mode)`：补充写明「缩圈开启时补刷只落在当前安全区内，场上最多同时保留 6 个道具。」
   - `controllerSpec` 与 `prompt` 同步更新新胜负规则、`maxPickups` 及 `modeDefaults` 描述。
2. **`server/telemetry.ts`**：
   - 更新 `regularWin`、`rankPoints`、`scoring`：写清真吃鸡判胜制（常规模式仅清场成为唯一存活者记 1 胜并得首名 `N` 分；超时多车存活本局无胜者、无人加胜场，首名仅得 `N-1` 分无吃鸡加分，其余第 k 名 `N-k` 分，每击杀 `+1` 分）。
   - `upcomingBriefing`：在 `boss` 模式段明确告知「每局由当前总榜前 `totalMatches` 名轮流担任泰坦，其余车组成联军，联军免友伤」。

---

## 六、阶段人工审批门控（`manualGate`）

满足总导演要求：**完成一轮对战后暂停，等人工审阅发现问题并明确放行后，才允许大模型开始复盘；大模型复盘归档完后暂停，等人工放行再开打下一轮**。

1. **类型与配置（`server/types.ts`、`server/config.ts`、`server/liveHub.ts`）**：
   - 新增类型 `ApprovalGate = { round: number; stage: 'evolution' | 'next_round'; reason: string; pausedAt: string }`；
   - `SeasonPlan` / `Options` 新增 `manualGate?: boolean`（默认 `false`，保持既有自动连续跑通的单测 100% 兼容）；
   - `Season` 与 `LiveState` 新增 `awaiting?: ApprovalGate | null`；
   - `LiveState['status']` 新增 `'waiting_approval'`。
2. **编排门控（`server/orchestrator.ts`、`server/cli.ts`、`server/apiPlugin.ts`）**：
   - 在 `play()` 中：
     - **续跑放行判断**：若本次是 `resume` 且存档 `season.awaiting` 存在，记录本次放行目标 `approvedGate = season.awaiting`，清除 `season.awaiting` 与 `season.stoppedAt` 后继续推进；
     - **门控 A（本轮 4 局刚打完 → 调用大模型复盘之前）**：在 `telemetry.json`、`lounge.json` 和全部 `replays/` 落盘且推送给 `hub` 之后，若 `plan.manualGate && upgrade && round > 0` 且本轮尚未获得 `evolution` 放行（即不是刚从 `{ round, stage: 'evolution' }` 放行恢复）：
       - 绝不调用 `runChannels`；
       - 写入 `season.awaiting = { round, stage: 'evolution', reason: \`第 ${round} 轮对战已完赛，等待人工审阅战况后放行大模型复盘\`, pausedAt: new Date().toISOString() }` 并持久化 `season.json`；
       - 通过 `hub` 更新 `awaiting` 并将最终状态置为 `'waiting_approval'`（`running: false`），优雅退出并释放赛季锁与 CLI 锁！
     - **门控 B（本轮大模型全员复盘归档 `saveRound` 完 → 开打下一轮前）**：在 `saveRound` 写完 `season.json` 之后，若 `plan.manualGate && round > 0 && round < last`（注：第 0 轮完成 v1 或任意第 `round` 轮完成复盘准备进入 `round + 1` 时，若开启 `manualGate` 均暂停在 `next_round` 门控，等待人工放行再开打下一轮）：
       - 写入 `season.awaiting = { round: round + 1, stage: 'next_round', reason: \`第 ${round} 轮已归档，等待人工审阅后放行开打第 ${round + 1} 轮\`, pausedAt: new Date().toISOString() }` 并持久化 `season.json`；
       - 将 `hub` 状态置为 `'waiting_approval'`，优雅退出并释放锁！
     - **重要**：当 `hub.start()` 捕获到正常结束且 `this.state.awaiting` 非空时，保持 `status = 'waiting_approval'`（不要覆盖成 `'finished'`！），并且 `season.finishedAt` 不应写入。
   - `POST /api/league/live/resume` 支持传入 `{ season, manualGate?: boolean }`：若显式传了 `manualGate` 则同步更新 `season.plan.manualGate`（方便对已有赛季 `season-01` 动态开启人工审批门控），并放行当前门控进入下一阶段；
   - `server/cli.ts` 支持 `--manual-gate` 开关；`server/orchestrator.ts` `printStatus` 显示待审批门控状态。
3. **前端放行交互（`src/liveStream.ts`、`src/components/LiveArena.tsx`、`src/components/LiveStudio.tsx`、`src/components/Observatory.tsx`）**：
   - `liveStatuses` 补充 `waiting_approval: '待审批暂停'`；
   - 当 `live.status === 'waiting_approval' && live.awaiting` 时，在 `LiveArena` 顶部操作区和 `LiveStudio` 广播栏展示清晰横幅与一键放行按钮：
     - `stage === 'evolution'` → 按钮文案「允许大模型开始复盘」
     - `stage === 'next_round'` → 按钮文案「放行开打第 X 轮」
     - 点击调用 `POST /api/league/live/resume`，发送 `{ season: live.seasonId }`；
   - `LiveStudio` 的 `CommandDesk` 新增勾选开关「每阶段完成后暂停（人工审阅放行）」传 `manualGate`；
   - `Observatory` 的「从断点续跑」在 `season.awaiting` 存在时文案清晰提示当前待放行阶段。

---

## 七、测试与全量验收

1. 更新并补全 `server/league.test.ts`，新增单测覆盖以下全部关键场景：
   - 常规模式超时多车存活：`outcome().winners` 为空、`wins === 0`、无吃鸡加分（首名得 `N-1` 分），战报写明超时存活数；清场剩最后 1 车正常记 `1 胜` + 首名 `N` 分；
   - `boss` 1vN 同阵营名次细分且共享胜场与分值不变，`koth` 限时据点分判胜不变；
   - `modeSettings` 优先级验证：赛季基线 `zoneShrinkRate: 10` 不会覆盖第 5 轮 `mutator`「急速缩圈」的 `18 / 17`；`ricochet` 默认 4 图自动切入 `#4 折射密室`；
   - 安全区内空投补刷验证：缩圈极小时补刷道具全部落在安全区内且场上总数不超过 `physics.maxPickups`（6）；
   - 紧圈炮弹沿弹道最近命中、尸体不推挤、炮塔角归一化；
   - Worker 预编译不计入单帧超时 + `validateBotCode` 12 帧实弹冒烟拦截第 2 帧运行报错；
   - `manualGate: true` 完整两段式门控闭环：打完第 1 轮自动停在 `waiting_approval (stage: 'evolution')` 且绝不调 LLM → `/live/resume` 放行后不重打第 1 轮直接跑完复盘并停在 `waiting_approval (stage: 'next_round')` → 再次放行打完第 2 轮。
2. 逐项运行并确保 100% 通过（不可跳过任何一项）：
   - `npm run typecheck:server`
   - `npm run build`
   - `node --import tsx --test server/league.test.ts`

请直接实施改动并回报改动摘要与验证结果。
