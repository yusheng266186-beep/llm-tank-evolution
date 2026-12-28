# 第二期工单：搭建网页「进化观测台（Observatory）」、录像回放剧场与思维/Diff 透视面板

## 背景与目标
第一期已经完成了无头联赛引擎、战术遥测、20Hz 录像、四家 CLI 适配器与全量档案落盘（`league/seasons/<seasonId>/...`，数据结构详见 `server/types.ts`、`server/orchestrator.ts` 与 `server/headless.ts`）。

第二期需要在现有 Web 应用中无缝加入 **「进化观测台」** 模式，让用户能像科研观察员一样直观复盘多模型自主迭代的全过程：
1. 查看各模型随轮次演化的指标折线图与《观察者实录》；
2. 在暖砂战术沙盘上按进度条、倍速原汁原味回放每一轮、每一局的真实录像；
3. 横向/深度透视每个模型每一轮「看到了什么战报 → 如何思考复盘 → 改了哪几行代码（红绿 Diff 高亮） → 完整原始对话/事件流」；
4. 一键把任意模型任意轮次的历史脚本载入「自由沙盒」现场试跑或亲自下场对线。

## 核心设计约束
1. **保持原有「自由沙盒」100% 完好**：原有画图、拖拽、车库、人类玩家、规则滑块、离线单文件 `dist/tank-sandbox.html` 构建全部保持正常工作。
2. **零新增第三方依赖**：折线图用精炼 SVG 自绘，Diff 高亮与 Markdown 轻排版用简洁纯 TS 实现，不引入图表库或重型编辑器。
3. **视觉高度统一**：延续暖砂战术兵棋台（`#E8E1D3` 暖砂画布 + `#1E2226` / `#262B30` 深石板控台 + `#D95D2E` 橙 / `#2D7D6F` 青，数值 `tabular-nums`），信息密度克制清晰，不堆砌花哨装饰。
4. **代码扁平直接**：不套冗余抽象和防御性废代码；仅在 API 路径参数防穿越与离线模式无后端接口时做清晰提示。

## 模块与实现要求

### 1. Vite 本地档案 API 中间件（`server/apiPlugin.ts` 与 `vite.config.ts`）
在 `vite.config.ts` 接入 `leagueApiPlugin()`（同时挂到 `configureServer` 和 `configurePreviewServer`，构建离线单文件不受影响），提供以下接口（统一 JSON 响应，明确错误状态码与中文错误信息）：
- `GET /api/league/seasons`：扫描 `league/seasons/*/season.json`，返回赛季摘要数组（按 `createdAt` 倒序，含 `id`、`createdAt`、`finishedAt`、`roundsCount`、`matchesCount`、`competitors`、`isMock`）。
- `GET /api/league/seasons/:seasonId`：返回完整 `season.json`、以及 `observer-chronicle.md` 文本。
- `GET /api/league/seasons/:seasonId/round?folder=<folder>`：返回该轮 `telemetry.json` 和 `round-summary.md`（校验 `folder` 只能是 `rounds/round-XX` 或 `verification`，严防路径穿越）。
- `GET /api/league/seasons/:seasonId/replay?folder=<folder>&match=<matchIndex>`：返回对应 `replays/match-XX.json`。
- `GET /api/league/seasons/:seasonId/agent?folder=<folder>&agent=<agentId>`：返回该选手该轮完整资料包：
  `{ meta, prompt, reflection, response, notes, botCode, playedCode, diff, rawStream }`（其中不存在的可选文件如第 0 轮 `playedCode` 返回空字符串）。
- `POST /api/league/mock-demo`：当本机尚无赛季或用户想立即体验时，调用已有 `runSeason({ season: 'demo-...', rounds: 3, matches: 4, mock: true, evalOnly: false })` 生成一个完整的 3 轮模拟演示赛季并返回新赛季 ID（用简单运行中互斥标志防重复点击并发触发）。

### 2. 复用暖砂渲染能力的录像回放渲染器（`src/renderer/canvas.ts`、`src/components/ReplayPlayer.tsx`）
- 从 `src/renderer/canvas.ts` 提取/复用地图底板、安全区、道具、炮弹、坦克、血条/喊话气泡等公共绘制函数（最小增量重构，保持原有 `createRenderer` 签名与行为不变）。
- 在 `ReplayPlayer.tsx` 中实现 20Hz `ReplayData` 高清回放器：
  - **严格精确的砖墙破坏与进度条拖拽**：根据 `initialGrid` 和每帧 `tileDiffs` 增量重构任意目标帧索引的精确地形网格与耐久度（拖动进度条往回跳或往前跳都与真实战局完全一致，且底图仅在网格变化时重绘以保证流畅）。
  - 控件：本轮局次切换按钮（显示地图名与胜者）、播放/暂停、`0.5x / 1x / 2x / 4x` 倍速、可拖动时间进度条（显示当前时间/总时长与帧号）、可选显示喊话/网格/瞄准线。
  - 右侧或下方附带本局战报事件列表（点击某条击杀/破盾事件可直接把录像跳转到该事件发生前 1.5 秒，方便复盘关键瞬间！）。

### 3. 进化观测台主界面（`src/components/Observatory.tsx`）
- **TopBar 接入（`src/components/TopBar.tsx` & `src/App.tsx`）**：
  - 顶部栏标题旁增加紧凑二段切换：**「自由沙盒」 / 「进化观测台」**。
  - 切入观测台时暂停沙盒物理循环；观测台状态下隐藏只属于沙盒画布的播放/倍速/规则按钮（或保留清爽顶栏），视觉干净不杂乱。
- **观测台结构**：
  - **左侧边栏（赛季与轮次轴）**：
    - 赛季选择器 + 刷新按钮 + **「生成 3 轮模拟演示」**按钮（当前无赛季或想试玩时一键生成并自动选中）。
    - 轮次时间轴列表：清晰标注 `第 0 轮 起跑 v1`、`第 1 轮 v1→v2` … `终局验证`，显示每轮胜者或回退红标，点击切换当前轮次。
    - 离线/无后端兜底：如果请求 `/api/league/seasons` 失败（如双击打开 `dist/tank-sandbox.html`），显示清晰说明卡片引导运行 `npm run dev` 或使用 CLI。
  - **右侧主区（3 个清晰切换视图）**：
    1. **演化总览**：
       - **自绘 SVG 演化折线图**：顶部指标药丸切换（`积分`、`胜场`、`击杀`、`命中率`、`卡墙率`、`平均存活秒`、`单帧耗时`），按各选手涂装色绘出多轮折线与节点，悬停或选中节点显示当轮各选手数值对比卡片。
       - **本轮战绩表**：展示排名、积分、胜/杀/死、命中率、卡墙率、隔墙空射率、超时/报错数、较上轮趋势。
       - **观察者实录面板**：清晰渲染该赛季 `observer-chronicle.md` 的内容（支持章节折叠或分段阅读），并支持在观测台一键复制当前实录全文。
    2. **战局录像剧场**：嵌入 `ReplayPlayer`，直接在暖砂兵棋台上回放本轮各局实战（第 0 轮无对局时清晰提示并给出跳转到第 1 轮的按钮）。
    3. **思维与代码 Diff 透视**：
       - 顶部选手切换栏 + **「双模型对比」开关**（单栏深读 / 双栏横向并排对比两位选手同一轮的思考与改动）。
       - 每栏头部展示模型名、适配器、CLI 耗时、Token 用量（如有）、编译/回退徽章，以及 **「送入自由沙盒」** 按钮（点击后将该版本脚本加入自由沙盒车库并自动切回「自由沙盒」开打）。
       - 每栏内提供 5 个子视图切换：
         - **复盘思考**：展示 `reflection.md`（如有 `notes.md` 同步在下方附带「战术笔记」块）；
         - **代码 Diff**：逐行渲染 `diff.patch`（`+` 绿底、`-` 红底、`@@` 灰蓝块头，等宽字体，支持水平滚动与行号感知）；
         - **完整回复与原始流**：上半看 `response.md`，下半提供可折叠的 `raw-stream.jsonl` 逐条事件结构化列表（方便观察模型原始思考/工具/Token 事件）；
         - **输入战报**：查看喂给该模型的完整 `prompt.md`（确认它到底看到了哪些数据与致命瞬间）；
         - **本版脚本**：查看完整 `bot.js` 并支持一键复制。

## 验收要求（务必全部跑通）
1. 通过全部类型检查、单测与构建（包含离线单文件 `dist/tank-sandbox.html`）：
   ```bash
   npm run typecheck:server && npm run build && node --import tsx --test server/league.test.ts
   ```
2. 编写或补充针对 `server/apiPlugin.ts` 的路径安全与 API 返回测试（可加在 `server/league.test.ts` 中并全部跑通）。
3. 端到端实测验证：
   - 运行一次 `npm run league:run -- --season obs-verify --rounds 2 --mock --matches 2`，确保有真实落盘的赛季档案；
   - 启动 `vite` 或验证 `/api/league/seasons`、`/api/league/seasons/obs-verify`、round telemetry、replay、agent 全部接口返回 200 且数据完整准确；
   - 测试完成后清理临时赛季 `league/seasons/obs-verify`（或保留说明），确保仓库整洁。
4. 最终汇报简洁列出：新增/修改文件清单、关键设计点、以及上述验收命令原始输出。
