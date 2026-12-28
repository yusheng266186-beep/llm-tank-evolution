# 工单 2：实施「每大轮固定 400 分池等比兑换」+ 前端实时 AI 群聊大厅与团战战场可视化

## 总体目标
完成两项紧密联动的核心交付：
1. **每大轮固定总分池（`roundPointPool = 400`）等比兑换**：让每一大轮（无论 `ffa`、`ricochet`、`boss` 13 局、`squad2` 12 车 6v6、`squad4` 12 车 3v3v3v3 还是 `koth`）的全场总分权重严格等于 **400 分**，彻底消除跨模式、跨局数、跨人数时演化曲线与赛季总榜的纵轴落差。
2. **前端实时 AI 群聊大厅 + 历史群聊回看 + 团战战场视觉**：延续现有 Monolith FUI 深色军工战术视觉风格（`src/observatory.css` / `src/style.css`），打造可一键切换「公共选秀大厅 / 蓝队 / 红队 / 绿队 / 金队私密战术群」的实时群聊室、分队花名册卡片、战场阵营外环与团队据点进度 HUD，并兼容显示季中淘汰状态。

**硬性约束**：严禁修改 `league/config.json` 及 `league/seasons/` 下任何既有赛事归档文件（既有 `season-01` R1～R4 历史分数的迁移重算由总指挥在验收后独立脚本执行）。

---

## 模块一：每大轮固定 400 分池等比兑换（引擎 + 实时榜 + 简报 + 单测）

### 1. `src/engine/world.ts`
- 导出常量 `export const roundPointPool = 400`；
- 导出工具函数 `normalizeRoundPoints<T extends { points: number }>(rows: T[], pool = roundPointPool): number[]`（或 `scaleRoundPoints(rawScores: Map<string, number>, pool = roundPointPool): Map<string, number>`）：
  - 计算全场原始分总和 `rawTotal = sum(Math.max(0, v))`；
  - 若 `rawTotal <= 0`，所有人得 `0`；
  - 否则每人标准轮次分 = `Number((Math.max(0, v) / rawTotal * pool).toFixed(2))`（保留 2 位小数，各人之和恒约等于 `400.00`；注意排序时先按精确未舍入的原始分 `raw` 降序再比胜场/击杀，确保同轮名次与原始表现 100% 一致，不因小数舍入反转名次）。

### 2. `server/telemetry.ts` & `server/types.ts` & `server/headless.ts` & `server/orchestrator.ts`
- 在 `Metrics`（`server/types.ts`）上新增可选字段 `rawPoints?: number`（记录兑换前的原始累计分，便于对账审计，旧存档缺省时完全兼容）；
- 在 `Telemetry.summarize(matches)` 中：
  - 单局 `match.standings[].points` 仍保留**单局原始战绩分**（方便单局结算页与回放直接核对击杀/伤害/胜负分）；
  - 汇总轮次 `metrics` 时：先保留 `rawPoints = roundTo(s.points, 2)`，再统一通过 `roundPointPool (400)` 等比兑换生成 `m.points = rawTotal > 0 ? roundTo(s.points / rawTotal * roundPointPool, 2) : 0`！
  - 排序与名次 `rank` 沿用 `b.points - a.points || b.wins - a.wins || b.kills - a.kills`（同轮等比缩放严格保序）；
  - `RoundEnvironment.pointScale` 可保留可选字段以兼容旧存档，但轮次汇总与实时榜不再依赖 `4/13` 局部缩放，而是全部由每轮固定 `400` 分池统一归一！
- 在 `server/liveHub.ts` 中升级 `result()` 累计逻辑：
  - 按 `folder`（轮次）分组缓存各轮每车的原始单局累计分（并缓存各轮每车的胜场/击杀）；
  - 每收到一局新战果或恢复一局历史战果时，对**每个已出现过的 `folder` 轮次**分别按该轮当前总原始分等比兑换到 `roundPointPool (400)`，再将各轮兑换后的分值累加为 `this.state.standings`！
  - **效果**：无论已完成轮次还是正在进行中的轮次，`LiveHub` 实时总榜与归档赛季总榜（`season.json`）在任意时刻、任何模式下都精确对齐，且每大轮权重严格等于 `400` 分！
- 在 `src/sandbox/prompt.ts` & `server/telemetry.ts` 的 `scoring` 与 `upcomingBriefing` 中写清：
  - 「单局按上述规则累计原始分；每大轮结束时，全员原始分按占比等比兑换进本轮固定总分池 400 分（个人轮次分 = 个人原始分 / 全场原始总分 × 400），确保跨模式、跨局数与跨人数时每一大轮总分权重一致。」

### 3. `server/league.test.ts`
- 适配受固定 400 分池影响的既有断言（如 2 车均分变成各 `200` 分、3 车泰坦轮总和精确约 `400` 分等），并新增专项测试验证：
  1. 任意人数（2 车 / 3 车 / 12 车 / 13 车）与任意模式（`ffa` / `boss` / `squad2` / `squad4`）下，非零战局的 `round.metrics` 积分之和精确等于 `400`（误差 `<= 0.05`），全员 0 分局不产生 `NaN`；
  2. `LiveHub` 在逐局推送与断点恢复时，跨轮累计 `standings` 与最终归档 `season.rounds` 汇总逐分一致。

---

## 模块二：前端实时「AI 群聊大厅」+ 历史群聊回看 + 团战视觉

### 1. 通用组件：新增 `src/components/GroupChatRoom.tsx`
打造与现有 Monolith FUI 视觉体系高度一致（深黑碳灰底、细单线框、等宽字号索引、阵营高饱和点缀色、零花哨渐变/塑料气泡）的**战术群聊大厅组件**，同时服务于**实况直播**和**历史档案馆回看**：
- **Props**：`messages: GroupChatMessage[]`, `roster?: SquadRoster`, `competitors?: Pick<Bot, 'id' | 'name' | 'color'>[]`, `live?: boolean`（live 时新消息自动滚底，支持手动上滚暂停跟随并给「回到底部」按钮）。
- **频道切换顶栏**：
  - `公共选秀大厅`（`channel === 'draft'`，显示消息数徽标）；
  - 各队私密战术群标签（按 `roster.teams` 或消息中出现的 `team:*` 频道自动生成，如 `蓝队私密群` / `红队私密群` / `绿队私密群` / `金队私密群`，带对应队徽色点与消息数，以及「仅本队可见」的锁/密聊标识）。
- **分队阵容花名册条（Roster Strip）**：
  - 当 `roster` 存在时，以紧凑卡片网格并排展示各队（蓝/红 或 蓝/红/绿/金），队名 + 队色顶条 + 队长皇冠/标识 + 全体队员色点与顺位（如 `#1`、`#2` 蛇形签号）。
- **聊天气泡流**：
  - 系统公告（`phase === 'system'`）：居中战术分隔条；
  - 车手消息：左侧车手 `Portrait` 缩略图，头部显示**车手名（车色）** + **阵营/队长徽章** + **阶段标签**（`拉票` / `蛇形点将` / `复盘定调` / `群策讨论` / `战术拍板`） + 时间戳；点将消息高亮显示「选中 → 被选车手名」芯片；正文保留换行排版，清晰易读且适合录屏特写！

### 2. 接入直播室与大屏转播（`src/components/LiveStudio.tsx` & `src/components/LiveArena.tsx`）
- **`LiveStudio.tsx`**：
  - 在 `Channel` 区域（右侧实时动态区）增加清晰的顶层标签切换（或当 `live.groupChat.length > 0 || live.squadRoster` 时自动醒目呈现 **`群聊室`** 标签并带未读/消息数，与原有的 **`休息室 / 无线电 / 赛事日志`** 并列，方便观众一秒切进 AI 群聊实时围观选秀与红蓝密聊！）；
  - 当群聊刚开启（`live.groupChat` 有新消息进入）时，若用户尚未手动切走，可默认优先展示 `群聊室` 视图；
  - 在 `LiveRows` 实时积分榜中：若 `live.eliminatedBotIds` 包含某车，或 `live.squadRoster` 包含某车，轻量显示对应阵营色标（`蓝`/`红`/`绿`/`金` 小徽章）或「已淘汰」灰标，且标题小字注明 `每轮固定 400 分池`。
  - `CommandDesk` 模式下拉与混排预设顺手支持 `squad2` / `squad4`。
- **`LiveArena.tsx`**：
  - 侧边抽屉顶部标签在 `战况 / 发言 / 事件` 旁新增 **`群聊`** 标签（只要 `live.groupChat.length > 0` 即可一键在观战大屏旁直接看红蓝队在群里商量了啥战术！）。

### 3. 接入档案馆历史回看与演化总览（`src/components/Observatory.tsx` & `src/components/EvolutionOverview.tsx` & `src/components/Settlement.tsx`）
- **`Observatory.tsx`**：
  - 在顶部观测视图栏中新增 **`AI 群聊室`** 视图（与 `演化总览 / 战局录像剧场 / 思维与代码 Diff 透视` 并列）；
  - 当打开任意轮次时，复用 `archivePath(season.id, round.folder, 'round')` 获取 `groupChat?: GroupChatArchive`（工单 1 的 `/api/league/seasons/:id/round` 已返回该字段！），传入 `GroupChatRoom` 完整回看该轮的选秀拉票、蛇形点将与各队私密战术群聊；若该轮无群聊（如 R0～R3）则给出友好引导并列举存在群聊的轮次快捷跳转按钮。
- **`EvolutionOverview.tsx` & `Settlement.tsx`**：
  - 在积分图表/榜单处清晰标注「每轮固定 400 分池」；
  - 若 `season.eliminated` 包含某选手，在榜单/选手名旁展示简洁的「R4 淘汰」标记，且在某轮缺席时不显示误导性的 0 分或崩溃；
  - 若 `round.roster` 存在，在轮次概览顶部紧凑展示本轮红蓝/四队分组卡片。

### 4. 团战战场可视化（`src/renderer/canvas.ts` & `src/renderer/fx.ts`）
- **坦克阵营外环与名牌队标（`src/renderer/canvas.ts`）**：
  - 当 `isSquadMode(w.mode)` 时，在每辆存活坦克车身外绘制清晰的**阵营色环**（从 `squadTeams` 匹配 `t.team` 的队色，蓝/红/绿/金），并在头顶 `label()` 左侧增加阵营色条，让观众在 12 车混战中一秒分辨敌我阵营！
- **团队能量据点着色与 HUD 进度条（`src/renderer/fx.ts` & `src/renderer/canvas.ts`）**：
  - 在 `fx.ts` 的 `field()` 绘制 `w.hill` 时：若 `isSquadMode(w.mode)` 且 `h.ownerTeam` 存在，直接用对应 `squadTeams` 队色点亮据点光圈与进度环（争夺中保持警示色闪烁）；
  - 在 `canvas.ts` 顶部居中（紧贴棋盘上缘、不遮挡战报横幅）绘制紧凑的 **团队战况 HUD 记分条**：展示各支队伍的**队名 + 存活人数 + 团队据点进度条（如 `蓝队 6活 · 据点 42/100` vs `红队 5活 · 据点 18/100`）**，实时直播和录像回放均可见！

### 5. 样式（`src/observatory.css`）
- 新增 `GroupChatRoom` 的专属样式，严格遵循现有 `--bg`, `--surface`, `--line`, `--ink`, `--muted`, `--signal` 变量体系，保证在桌面端与窄窗下布局整齐、无横向溢出、气泡排版利落耐看。

---

## 验收标准
完成后依次执行并确认全部零报错：
1. `npm run typecheck:server`
2. `npm run build`
3. `npm test`
确认 `league/config.json` 与 `league/seasons/` 未被触碰。
