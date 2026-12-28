# 工单 1：新增无缩圈团队赛（`squad2` 6v6 / `squad4` 3v3v3v3）、季中淘汰机制与 AI 群聊选秀战术编排引擎

## 总体目标
为坦克竞技场新增两套无缩圈团队赛模式（**`squad2` 双雄军团 6v6** 与 **`squad4` 四方争霸 3v3v3v3**）、季中末位淘汰支持，以及完整的**真实多模型 AI 群聊系统**（公共选秀大厅蛇形点将 + 各队独立私密战术群共同复盘/制定措施/队长拍板 + 严格隔离注入 `bot.js` 升级题面 + 逐条实时持久化与 SSE 广播）。
本工单专注**引擎物理、地图出生、规则简报、后端群聊/联赛编排、API 暴露、剪辑包兼容与全套单元测试**（前端群聊 UI 与战场视觉在下一张工单落地，本工单仅确保 `npm run build` 零类型错误）。

**硬性约束**：严禁修改 `league/config.json` 及 `league/seasons/` 下任何既有赛事归档文件；必须保证 R1～R4 既有归档与录像 100% 向后兼容。

---

## 模块一：无缩圈团战引擎（`src/engine/` + `src/sandbox/prompt.ts`）

### 1. `src/engine/types.ts` & `src/engine/modes.ts`
- 扩展 `GameMode`：`'ffa' | 'boss' | 'koth' | 'ricochet' | 'mutator' | 'squad2' | 'squad4'`。
- 导出辅助函数与阵营元数据：
  - `export const isSquadMode = (mode: GameMode) => mode === 'squad2' || mode === 'squad4'`
  - `export const squadTeamCount = (mode: GameMode) => mode === 'squad2' ? 2 : mode === 'squad4' ? 4 : 0`
  - `export const squadTeams = [{ id: 'blue', name: '蓝队', color: '#38BDF8' }, { id: 'red', name: '红队', color: '#F43F5E' }, { id: 'green', name: '绿队', color: '#10B981' }, { id: 'gold', name: '金队', color: '#F59E0B' }] as const`
- 在 `gameModes` 中新增：
  - `squad2`：名称 `'双雄军团·6v6'`，描述 `'两队蛇形组队协同作战，无缩圈，全歼敌队或团队占点达标即胜。'`，`rules: { shrinking: false, friendlyFire: false }`；
  - `squad4`：名称 `'四方争霸·3v3v3v3'`，描述 `'四队蛇形组队四方混战，无缩圈，全歼对手或团队占点达标即胜。'`，`rules: { shrinking: false, friendlyFire: false }`。
- 在 `HillState` 中新增可选字段 `teamScores?: Record<string, number>`（团队模式按队累积据点分，`scores` 继续记录各 `botId` 的个人占点贡献分）。
- 在 `src/engine/modes.ts` 的 `modeSettings()` 中：当 `isSquadMode(mode)` 时强制 `rules.friendlyFire = false`，且若 `overrides.shrinking === undefined` 则保持 `rules.shrinking = false`（覆盖赛季基线 `base.shrinking = true`）。

### 2. `src/engine/maps.ts`（严格对称阵营出生）
- 基于已验证在 5 张预设图零碰撞、距道具 `>= 105px` 的 12 席四象限对称环 `spawns[0..11]`：
  - 西北象限 3 席：`[0] (176,176)`, `[4] (340,56)`, `[8] (264,264)`
  - 东北象限 3 席：`[2] (944,176)`, `[6] (780,56)`, `[10] (856,264)`
  - 东南象限 3 席：`[1] (944,544)`, `[5] (780,664)`, `[9] (856,456)`
  - 西南象限 3 席：`[3] (176,544)`, `[7] (340,664)`, `[11] (264,456)`
- 新增并导出 `squadStartPoint(teamIndex: number, teamCount: number, memberIndex: number, match: number)`：
  - **`teamCount === 2`（6v6）**：西半场 6 席 = 西北 3 席 + 西南 3 席，东半场 6 席 = 东北 3 席 + 东南 3 席；每局互换半场 `side = (teamIndex + match) % 2`，队内成员轮转 `slot = (memberIndex + match) % 6`（保证 4 局内每队各占 2 次左、2 次右，完全镜像对称）。
  - **`teamCount === 4`（3v3v3v3）**：四象限 `[NW, NE, SE, SW]` 每象限 3 席；每局顺时针轮换象限 `q = (teamIndex + match) % 4`，队内成员轮转 `slot = (memberIndex + match) % 3`（保证 4 局内每队各占全部 4 个象限各 1 次）。
  - 若自定义人数超出每区席位，平滑取模回退 `spawns`。

### 3. `src/engine/world.ts`（团队物理、团队据点、双胜与防划水计分）
- `makeWorld()`：当 `mode === 'koth' || isSquadMode(mode)` 时 `hill.active = true`；团战模式初始化 `hill.teamScores = {}`。
- `spawn(w, bot, rules, point, boss?, teamOverride?)`：
  - 增加可选第六参数 `teamOverride?: string`。
  - 当 `isSquadMode(w.mode)` 时：`role = 'normal'`，`team = teamOverride ?? squadTeams[w.tanks.length % squadTeamCount(w.mode)].id`，并初始化 `w.hill.teamScores![team] ??= 0`。
- `getState()`、`advanceBullet()`、`teamCount()`：将 `isSquadMode(w.mode)` 纳入同队识别与免友伤（`ally` 判断与炮弹跳过同队命中、存活队伍计数）。
- `updateHill()` 当 `isSquadMode(w.mode)`：
  - 检查圈内全部存活车 `inside`；
  - 若 `inside` 含 `>= 2` 支不同队伍：`h.contested = true`，`h.ownerTeam = null`，`h.ownerBotId = null`，停分；
  - 若仅 1 支队伍 `team` 在圈内：`h.contested = false`，`h.ownerTeam = team`，`h.ownerBotId = inside[0].botId`；
  - `delta = w.modeConfig.kothPointsPerSec * DT`，累加到 `h.teamScores[team]`（达 `targetScore - 1e-9` 吸附至 `targetScore`），并将 `delta / inside.length` 平分记入圈内各队员的 `t.hillScore` 和 `h.scores[t.botId]`（用于统计个人占点贡献与防划水判定）。
- `hillWon(w)`：团战模式检查 `Object.values(w.hill.teamScores ?? {}).some(v => v >= w.hill.targetScore)`。
- 导出团战计分常量并在 `outcome()` / `placements()` 实现公平结算：
  - `export const squad2WinPoints = 5`
  - `export const squad4WinPoints = 8`
  - `export const squad4SecondPoints = 3`
  - `export const squadSurviveBonus = 1`
  - **胜队判定（`outcome`）**：
    - `isSquadMode(w.mode)` 下：
      - 若 `hillWon(w)`：据点分达标的队伍为 `winTeam`；
      - 否则若仅存 1 支存活队（`winningTeam !== null`）：该队为 `winTeam`（全歼胜）；
      - 否则（打满限时多队存活或全灭）：比较各队 `teamScores[team]`，最高分**唯一领先**的队伍为 `winTeam`，最高分并列则为平局（`winTeam = null`）。
    - **有效贡献门槛（防 0 贡献划水）**：`active(t) = !damageDealt || damageDealt(t) > 0 || t.kills > 0 || t.hillScore > 0`；仅 `winTeam` 中满足 `active(t)` 的成员进入 `winners`！
    - **四队模式亚军队伍**：当 `w.mode === 'squad4'` 且 `winTeam !== null` 时，将剩余队伍按 `(teamHillScore desc, aliveCount desc, teamKills desc, teamDamage desc)` 排序，找出并列第 2 名队伍集合 `secondTeams`（其有效贡献成员平分 `squad4SecondPoints / secondTeams.size`）。
    - **排序 `compare`**：优先 `winners` → 队伍名次（胜队 > 亚军队 > 其余按队绩）→ 个人贡献（击杀 + 伤害 + 占点分）→ 存活 → 存活时长。
  - **单车得分（`placements`）**：
    - `combat = t.kills * killPoints + damage / hpUnit * damagePointsPer100 + t.hillScore / 25 * hillPointsPer25`；
    - 胜队有效贡献成员加 `(mode === 'squad2' ? squad2WinPoints : squad4WinPoints) + (t.hp > 0 ? squadSurviveBonus : 0)`；
    - `squad4` 亚军队有效贡献成员加 `squad4SecondPoints / secondTeams.size`；
    - 0 贡献划水成员团队奖励为 `0` 且不入 `winners`。
- `src/sandbox/prompt.ts`：
  - 导出 `squadWin(mode: 'squad2' | 'squad4')`，精确描述无缩圈、全歼/团队据点双胜条件、上述团战计分与防划水门槛，并在 `controllerSpec` 补充 `hill.teamScores` 说明。

---

## 模块二：AI 群聊与蛇形选秀编排引擎（新增 `server/groupChat.ts`）

### 1. 类型定义（`server/types.ts`）
新增并导出：
- `SquadTeam`：`{ id: string; name: string; color: string; captainId: string; memberIds: string[] }`
- `SquadRoster`：`{ targetRound: number; mode: 'squad2' | 'squad4'; teams: SquadTeam[]; draftOrder: { pick: number; teamId: string; captainId: string; pickedBotId: string; auto?: boolean }[] }`
- `GroupChatMessage`：`{ id: string; round: number; targetRound: number; channel: string; channelName: string; phase: 'pitch' | 'pick' | 'system' | 'briefing' | 'discuss' | 'decision'; botId: string; name: string; color: string; teamId?: string; isCaptain?: boolean; pickedBotId?: string; text: string; thinkingSource?: ThinkingSource; thinkingTokens?: number; durationMs?: number; createdAt: string }`
- `GroupChatArchive`：`{ round: number; targetRound: number; mode: 'squad2' | 'squad4'; roster: SquadRoster; messages: GroupChatMessage[] }`
- `EliminationRecord`：`{ botId: string; afterRound: number; reason?: string }`
- 在 `Season` 上增加可选 `eliminated?: EliminationRecord[]`；
- 在 `RoundTelemetry` / `RoundSummary` 上增加可选 `roster?: SquadRoster`；
- 在 `ReplayFrame.hill` 元组末尾增加两个可选元素 `[..., ownerTeam?: string | null, teamScores?: Record<string, number>]`（向后兼容旧录像）；
- 在 `ReplayData` 上增加可选 `roster?: SquadRoster`。

### 2. 核心编排实现（`server/groupChat.ts`）
实现并导出 `runSquadGroupChat(params)`，完整支持**真实 CLI 调度 + 逐条原子落盘断点续跑 + Mock 快速仿真**：
- **单 CLI 通道互斥队列（关键铁律）**：建一个轻量的按 `adapterKey`（同 `orchestrator.ts` 中 `adapter === 'command' ? 'command:' + (cmd || '') : adapter`）串行锁队列 `ChannelQueue`，确保**同一 CLI 通道绝不并发，不同 CLI 通道自动并行**！
- **确定队长与蛇形签序**：
  - 按截至当前轮（`history` + 本轮 `telemetry`）累计积分降序（平分比胜场、击杀、配置顺位）对所有**未淘汰选手**排序；
  - 取前 `K` 名（`squad2` 取前 2、`squad4` 取前 4）担任 `squadTeams[0..K-1]` 队长，其余 `N - K` 人进入候选池；
  - 严格生成蛇形顺序：第 0 轮 `0..K-1`，第 1 轮 `K-1..0`，交替往复至排满所有 `N - K` 签（例如 12 人 2 队：`0,1,1,0,0,1,1,0,0,1`；12 人 4 队：`0,1,2,3,3,2,1,0`）。
- **四阶段真实群聊（每发出 1 条立即原子写入 `group-chat.json` 并调用 `onMessage(msg, roster)` 推给 LiveHub SSE！）**：
  1. **系统开场通知（`channel: 'draft'`, `phase: 'system'`）**：公布本轮赛制（6v6 或 3v3v3v3、无缩圈、4 图）、队长名单与蛇形签序。
  2. **候选人拉票（`channel: 'draft'`, `phase: 'pitch'`）**：候选池成员跨 4 路 CLI 并行发 1 条简短拉票/自荐/吐槽发言（80 字以内，携带自身战绩与上轮亮点，禁止输出代码）。
  3. **队长蛇形点将（`channel: 'draft'`, `phase: 'pick'`，严格串行轮选）**：
     - 每次轮到当前签位的队长：
       - 若候选池仅剩最后 1 人，自动归入该队并生成一条 `phase: 'pick', auto: true`（或系统落位）消息；
       - 否则调用该队长 CLI，给其看当前总榜、剩余候选人战绩表、各队已有阵容以及**截至目前的公共选秀群聊全文**，要求首行输出 `PICK: <botId>`，后附 1～2 句点将理由/放狠话。
       - 健壮解析 `PICK:`（支持精确 `botId`、忽略大小写匹配、或精确匹配候选人 `name`；若模型输出异常/失败则安全回退选剩余最高积分者并标注理由，绝不中止流程）。
     - 选秀结束后向 `draft` 发 1 条 `phase: 'system'` 最终分队名单公告，并原子落盘 `roster`。
  4. **队内私密战术群（每个队伍独立频道 `channel: 'team:' + team.id`，队间互相完全不可见，跨队可借由不同 CLI 通道并行推进）**：
     - **4a 队长首发复盘定调（`phase: 'briefing'`）**：队长结合本队全体成员前轮真实数据 + 下轮无缩圈团战规则，在私密群里发起共同复盘并提出初步战术方向与分工设想（150 字以内）；
     - **4b 队员依次接龙讨论（`phase: 'discuss'`）**：每名队员看到队长定调 + 本队此前所有队友的群聊发言，发表自己的复盘看法、对策建议与认领角色（120 字以内，队内按序接龙保证真有上下文对话感）；
     - **4c 队长拍板最终协同共识（`phase: 'decision'`）**：队长看完所有队员发言后，发出最终定稿战术方案（点名每名成员的开局路线、据点/侧翼/集火/道具分工与无线电暗号，220 字以内）。
- **断点恢复**：启动时若 `group-chat.json` 已存在，校验 `targetRound` 与 `mode` 一致后直接加载已有 `messages` 与 `roster`，自动跳过已完成的拉票/点将/队内发言步骤，只补跑剩余未完成条目！
- **Mock 模式**：当 `options.mock` 为真时，使用快速确定性中文拟真发言（含真实 `PICK:` 选秀与队内复盘分工），零外部 CLI 耗时。

---

## 模块三：联赛编排、题面注入、LiveHub 与 API 集成

1. **`server/orchestrator.ts`**：
   - 支持 `season.eliminated` 季中淘汰：对局与进化阶段分别按 `forRound` 过滤掉已淘汰车手（不改动 `season.config.competitors` 与 R1～R4 历史归档）。
   - 在 `upgrade`（复盘升级阶段）检查 `upcomingEnv = roundEnvironment(upcoming, round + 1, snapshot)`：
     - 若 `isSquadMode(upcomingEnv.mode)`：在启动各车手 `iterate()` 写代码**之前**，先执行 `runSquadGroupChat(...)`（读写 `join(path, 'group-chat.json')`），并把最终 `roster` 同步写入下一轮目录的 `roster.json`（`join(dir, nextFolder, 'roster.json')`），同时通过 `hub` 实时广播每条群聊与最终分队花名册；
     - 调用 `buildFeedbackPrompt(...)` 时传入本车手专属的 `squadContext`（仅含 `roster` + `draft` 频道消息 + **本队** `team:<ownTeamId>` 频道消息，**严禁泄露任何敌队密聊**！）。
   - 在开打 `isSquadMode(environment.mode)` 对局时：
     - 读取本轮 `roster.json`（若无则按当前活跃选手蛇形生成默认分队兜底），传给 `runRoundMatches(..., { squadRoster })` 并写入 `RoundTelemetry.roster` / `RoundSummary.roster`；
     - 续跑恢复时若历史轮次存在 `group-chat.json`，同样向 `liveHub` 恢复最近的群聊消息与分队名册。
2. **`server/headless.ts`**：
   - `runRoundMatches` 支持可选 `liveUpdates.squadRoster?: SquadRoster`；
   - `isSquadMode(mode)` 下按 `squadRoster` 给每辆车传入 `teamOverride = team.id` 和 `squadStartPoint(teamIndex, teams.length, memberIndex, n)`；
   - `frame()` 在 `h.active` 时向 `ReplayFrame.hill` 附加 `h.ownerTeam` 和 `{ ...(h.teamScores ?? {}) }`；
   - `saveReplay` 附带 `roster: squadRoster`。
3. **`server/telemetry.ts`**：
   - `upcomingBriefing()` 为 `squad2` / `squad4` 输出清晰规则简报（无缩圈、双胜条件、每队人数、对称出生与轮换、团队据点、防划水团战计分、`hill.teamScores` 说明）；
   - `buildFeedbackPrompt()` 新增可选参数 `squadContext` 注入战队名单、公共选秀记录与本队私密群聊纪要；
   - `Telemetry.summarize()` 与 `saveRound()` 兼容未参战的已淘汰选手。
4. **`server/liveHub.ts` & `server/apiPlugin.ts` & `server/videoKit.ts` & `src/league.ts`**：
   - `LiveHub`（`LiveState`）新增 `groupChat: GroupChatMessage[]`、`squadRoster?: SquadRoster`、`eliminatedBotIds?: string[]` 及 `groupChat(msg, roster?)` 广播方法（SSE 事件名 `'group_chat'`，并记录在 snapshot 中供重连恢复）；
   - `GET /api/league/seasons/:id/round?folder=...` 若存在 `group-chat.json` 则一并返回 `groupChat`；
   - `server/videoKit.ts` 检查淘汰选手缺席后续轮次 `metrics` 时安全降级不报错；
   - 检查 `src/` 下所有引用 `GameMode` / `LiveState` / `ReplayFrame.hill` 的文件（如 `src/league.ts`、`src/game.ts`、`src/renderer/replay.ts` 等），确保 TypeScript 编译和 Vite 构建零报错（前端炫酷群聊室 UI 留待工单 2，此处仅保证类型兼容）。

---

## 单元测试与验收标准
在 `server/league.test.ts` 中新增专项测试覆盖：
1. `squad2`（6v6）与 `squad4`（3v3v3v3）无缩圈、对称出生点全预设图零碰撞 + 局间换边/换象限轮换、同队免友伤与 `allies[]` 全图可见；
2. 团战双胜条件（全歼胜、团队据点 100 分胜、限时据点分领先胜、并列平局）与防划水计分（有效输出/击杀/占点拿团队分与存活分，0 贡献挂机 0 分不记胜场，`squad4` 亚军队 +3 分平分）；
3. `runSquadGroupChat`（mock 模式）完整验证：2 队与 4 队严格蛇形选秀顺序、公共选秀与私密战术群落盘、断点续跑不重复调用、以及 `buildFeedbackPrompt` 严格隔离敌队密聊（蓝队提示词含蓝队密聊但绝不含红队密聊）；
4. 季中淘汰（`Season.eliminated`）+ 完整模拟赛季跑通 `boss → squad2 → squad4`（13 车淘汰末位后 12 车打 6v6 再打 3v3v3v3），并验证 `apiPlugin` 返回 `groupChat` 与 `videoKit` 零报错导出。

全部完成后依次执行并确认零报错：
1. `npm run typecheck:server`
2. `npm run build`
3. `npm test`
