# 工单：审阅、修补并精修「实况转播大厅 + 赛前规则简报 + 不限时/降档保护 + 人性化车手须知」

## 背景与目标
当前工作区已有上一轮留下的未提交改动（请先用 `git status` 和 `git diff` 完整回顾所有修改与新增文件）。请你作为本次唯一实现与质检官，全面审阅现有改动，**没问题的沿用，有漏洞、粗糙或体验不佳的地方直接修补重写**，最终达成以下全部目标并通过完整构建与单测验收。

## 逐项审阅与打磨要求

### 1. 正式赛不限时 + 统一 `high` + 豆包云端截断自动降档保护
- 核查 `league/config.json`、`server/config.ts`、`server/adapters/index.ts`：
  - `timeoutMs: 0` 表示正式赛不限时（绝不因本地 timer 掐断思考中的模型，但 `AbortSignal` 手动停止必须依然立刻终止子进程）；
  - `league/config.json` 设为 `timeoutMs: 0`，`hy-4-flash` 使用 `hy4flash`，Codex 2 席与 Doubao 4 席统一 `effort: "high"`；同步检查 `league/config.example.json` 与单元测试是否一致、无需破坏既有契约。
- 精修 `server/iteration.ts` 的豆包云端长连接截断降档逻辑：
  - 豆包云端网关存在约 500s 的单次 SSE 响应硬上限，截断时可能以 `exitCode === 0` 返回残缺正文；
  - 当 `adapter === 'doubao'` 且当前 `effort === 'high'` 首次调用耗时过长（例如 `>= 360_000 ms`）且未产出完整 JS 代码（或因超时/残缺触发急救）时，现场急救自动降一档重试，并把降档事件写入 `raw-stream.jsonl` 与 `meta.json`（`effortFallback`）；
  - **关键边界**：`person-kimi-k3-2-flash` 不支持 `medium`（仅支持 `low / high / max`），请按模型实际支持的降档目标处理（`person-kimi-k3-2-flash` 降为 `low`，其余支持 `medium` 的豆包模型如 `seed-2-2-preview` 降为 `medium`），防止降档命令直接参数报错。

### 2. 赛前规则全量清晰预告（杜绝模型不知道缩圈或下轮打什么）
- 审阅并完善 `server/telemetry.ts`（`upcomingBriefing`、`buildFeedbackPrompt`）和 `src/sandbox/prompt.ts`：
  - 无论第 0 轮起跑还是每一轮复盘升级，题面最前方必须清楚列出**下一轮**的完整《赛前规则简报》：即将开打的模式、总计局数、**逐局地图名称顺序**、单局帧数与秒数上限、核心战斗参数、胜负与计分方式；
  - **把缩圈与道具物理写透**：明确告知安全区中心 `(560, 360)`、初始半径 `665.7px`、只要 `shrinking=true` 从第 1 帧（0 秒）就立刻按 `zoneShrinkRate px/s` 连续缩圈（给出打满时长时的终点半径与最低 `55px`）、圈外按 `zoneDamagePerSec/s` 持续掉血且无视护盾；明确告知开局 3 道具位置与每 7 秒补刷；
  - 核查跨轮（包括 `ffa → ricochet → boss → mutator → ffa` 混合赛程和进入终局验证前）下一轮规则、模式机制与相对本轮的 `environmentDelta` 是否准确无错位、无冗余重复。

### 3. 去官腔、人性化的《车手须知》（`server/charter.ts`）
- 审阅 `server/charter.ts` 与 `buildFeedbackPrompt` 里的指令语感：
  - 彻底去掉“黑石战术实验场 · 首席战车总师委任状”“各位总师”“先热热身”“赛场见真章”这类官腔播音模板；
  - 用自然、有锋芒、不油腻的实战车手口吻（像真人参加一场真坦克大战，赢了硬气、被阴记仇吐槽、代码写崩自嘲、看不顺眼苟命打法直说，不想说也可以留空），保留诚实底线（只说实测数据、承认误判、不编造战绩、不说“作为 AI 助手”套话），避免堆砌机械负面禁令。

### 4. 「自由沙盒」在比赛期间自动变身「实况转播大厅」（重点体验打磨！）
- 全面审阅并修补 `server/liveHub.ts`、`server/orchestrator.ts`、`src/liveStream.ts`、`src/components/LiveArena.tsx`、`src/App.tsx`、`src/components/TopBar.tsx`、`src/components/LiveStudio.tsx`、`src/style.css`：
  - **自动切换逻辑**：无比赛且无当前赛季实况数据时，默认仍是自由沙盒；一旦开赛（或当前有实况对局流），首页自动变为**实况转播大厅**，并暂停本地沙盒防止 CPU 抢占与音效串音；同时保留一键切去“本地沙盒”或“指挥与思潮（LiveStudio）”的按钮。
  - **修复实况队列播放体验（重要！）**：检查 `LiveArena.tsx` 当前的选局逻辑——当一轮 4 局在几秒内快速落盘推送过来时，**不要跳过前 3 局直接只放最后一局**！请实现顺滑的「队列按序实况连播」：
    - 第 0 轮备战期展示全部车手待命格纳库 + 正在写代码车手的实时思考滚动流；
    - 新一轮首局落盘即刻自动切入主画布开始播放第 1 局，播完自动顺延第 2 局 → 第 3 局 → 第 4 局，顶部状态栏标清队列进度（如 `第 1 轮 · 正在转播 1/4 局 · 队列待播 3 局`），并提供「跳到最新局」按钮和局次选择器；
    - 确保实况画布、进度条、倍速（`0.5×~8×`）、图层开关、16:9 广播导播台、点击战报回看 1.5 秒、右侧栏（实时积分榜 + 当前思考车手动态波形与流式思考 + 休息室/无线电交流 + 局内战报）全部无缝联动且无闪烁、无竞态、无内存/RAF 泄漏。
  - **视觉打磨**：严格贴合当前暗黑 Monolith 战术指挥室 FUI 视觉语言，主画布占视觉中心、不裁切不溢屏、文字不挤压重叠，检查桌面常见宽度（如 1440×900 / 1280×800）布局是否干净克制。

### 5. 全流程纯结构化数据留存 + 音画 100% 还原
- 核查后端落盘与前端还原链路（`server/headless.ts`、`server/orchestrator.ts`、`src/renderer/replay.ts`、`src/renderer/canvas.ts`、`src/components/ReplayPlayer.tsx`、`src/components/LiveArena.tsx`）：
  - 确认全流程不自动生成任何视频文件，仅保存完整结构化数据（对局帧/砖墙耐久 diff/全量战斗 `effects`/战报/遥测/思考/笔记/无线电/发言/代码/Diff/原始流）；
  - 确认 `ReplayPlayer` 与 `LiveArena` 用 JSON 数据还原场景时，物理装甲音效（`src/renderer/sound.ts`）与视觉特效完整同步触发，且在暂停、拖动进度条、倒拖重播、切换局次时不会爆音或静音卡死（检查 `createBattleRenderer` 中 `previousTick` 在倒拖/切帧时的重置边界！）。

### 6. 单元测试与全量构建验证
- 更新并扩展 `server/league.test.ts`：
  - 更新旧的宪章文案断言；
  - 新增测试覆盖：`timeoutMs: 0` 校验与无超时放行；豆包 `high` 档长耗时截断自动降档（含支持 `medium` 与仅支持 `low` 的模型分支）；第 0 轮及后续轮次《赛前规则简报》完整包含缩圈机制与逐局地图顺序；`LiveHub` 实时推送 `replays` 队列与快照恢复。
- 依次运行并确保全部通过：
  1. `npm run typecheck:server`
  2. `npm run build`
  3. `node --import tsx --test server/league.test.ts`

## 交付说明
直接修改仓库文件并完成上述全部验证。完成后简明汇报：你发现并修补了哪些现有草稿中的问题、修改了哪些文件、以及每一项验证命令的实际结果。
