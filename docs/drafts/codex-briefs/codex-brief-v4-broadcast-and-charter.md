# 收官补强工单：沉浸式总师《战地宪章》、四家 CLI 真机协议对齐、断点续跑/急救/体检、混合赛程与 16:9 广播录屏及剪辑素材包

## 目标
基于当前已完成的暗黑 Monolith FUI 视觉体系与 12 模型架构，一次性补齐正式开跑「12 大模型真实 CLI 自主进化赛季 + 社交平台爆款视频出片」所需的全部前后端核心拼图，做到零遗漏、可长跑、高沉浸、易剪辑。

## 一、沉浸式选手《战地宪章（AGENTS.md）》与真实思考生态（`server/charter.ts`、`server/telemetry.ts`、`server/iteration.ts`）
1. **战地宪章生成器（`server/charter.ts`）**：
   - 为每位选手按代号动态生成沉浸式专业《黑石战术实验场 · 首席战车总师委任状》：
     - 赋予独立首席战车总师兼现场指挥官身份与夺冠使命，直面另外 11 位顶尖总师，强调零人类干预、自由探索流派；
     - **真实思考铁律**：严禁“作为一个 AI 助手…”等套话与隐瞒；要求写代码前必须坦诚摊开真实判断（从数据里看出的病根、上轮判断失误、脑中闪过但最终否决的方案、本轮准备赌的策略）；
     - **克制、自然的隐秘生态**：自然介绍机密手记 `notes.md`、宿敌交手账本、车载无线电 `say`（24 字内）、战后公共选手席 `## 赛后发言` 与客观荣誉事实记录，绝不强行指定人设或演戏。
   - 每次 `invoke` 创建隔离工作区时，同步在 `workspaceDir` 写入只读（`0o400`）`AGENTS.md` 与 `CLAUDE.md`，同时把精简版总师委任状与完整对战规则融进 `prompt.md` 开头，确保 `codex`、`agy`、`doubao`、`codebuddy` 四家 100% 稳定读取。
2. **宿敌账本与客观荣誉事实（`server/telemetry.ts` & `server/types.ts`）**：
   - 基于真实 `headToHead` 计算每位选手的客观宿敌事实（本轮击毁自己最多的对手、自己击毁最多的对手），无渲染、纯事实地写入复盘 Prompt；
   - 统计并记录真实高光荣誉事实（`honors: string[]`）：如「首杀」「折射狙杀（bounces>=1）」「10HP 以下残血反杀」「泰坦终结者」「零阵亡完赛」，写入 `Metrics` 与复盘报告。
3. **思考来源透明标记**：
   - 在 `AgentArchive.meta` 与实时 SSE 流中区分 `thinkingSource: 'raw_cot' | 'explicit_reflection' | 'none'` 与 `thinkingTokens?: number`（兼容 `codex` 的 `reasoning_output_tokens` 与 `agy` 的 `thinking_tokens`）；
   - 前端直播间与观测台清晰标注「RAW COT 原始思考链」或「总师显式思考手记（内部思考 N tokens）」，绝不造假、也不因闭源隐藏原始 CoT 而留白板。

## 二、四家 CLI 真机协议对齐、断点续跑、1 次编译急救与开赛前体检（`server/adapters/*`、`server/iteration.ts`、`server/orchestrator.ts`、`server/doctor.ts`、`server/cli.ts`）
1. **实测协议精准修正（`server/adapters/index.ts` & `stream.ts`）**：
   - **`agy`**：修正为 `[binary, '--output-format', 'stream-json', '--disable-slash-commands', '--sandbox', ...model, ...effort, '--print', prompt]`（当 `prompt` 字节长度超过 400KB 时自动切为 `--input-format stream-json` 通过 stdin 发送 NDJSON）；流解析器新增原生支持 `agy` 的 `step_update.text_delta`、`step_update.usage.thinking_tokens` 与 `result.response`！
   - **`doubao`**：保持 `-C <workspaceDir> -p - --output-format stream-json`（stdin 传 prompt），完整解析 `stream_event.event.delta.text_delta` / `thinking_delta` 与 `result.result.content`，`stderr` 里的 `[cli-chat]` 日志仅入 `raw-stream.jsonl` 不污染正文。
   - **`codebuddy`**：保持 `--print --output-format stream-json --tools "" --strict-mcp-config --no-session-persistence`，解析 `message.content[].type === 'thinking'` 并置 `thinkingSource = 'raw_cot'`。
   - **`codex`**：解析并提取 `turn.completed.usage.reasoning_output_tokens` 作为思考深度计数，其余保持隔离池与增量日志读取不变。
2. **断点续跑 `--resume` 与瞬时失败重试（`server/orchestrator.ts` & `server/apiPlugin.ts`）**：
   - `runSeason` 支持 `resume?: boolean`（CLI `--resume` + API `POST /api/league/live/resume`）：
     - 打开已有未完成/已中断赛季目录，读取既有 `season.json`、已完成轮次及当前轮已归档的 `telemetry.json` 和选手 `agents/<id>/meta.json` & `bot.js`；
     - 精确跳过已完成轮次、已打完的本轮实战、以及本轮已完成的选手，**从断点无缝接续**，绝不覆写已存档历史。
   - 外部 CLI 遇非 0 退出码且疑似瞬时网络/限频/空响应时自动做 **1 次退避重试（默认 3s，测试可配）**，重试事件完整记入 `raw-stream.jsonl`。
3. **1 次现场编译急救（Compile-Fix Loop，`server/iteration.ts`）**：
   - 当某选手产出的新脚本缺失代码块或 `validateBotCode` 报语法/首帧异常时，若未中断且非本地导入，自动把精确错误栈与失败代码发回给该选手进行 **1 次现场修复**，把修复对话追加记入 `raw-stream.jsonl` 与 `response.md`，并在 `meta.json` 标记 `fixAttempted: true, fixSucceeded: boolean`；二修仍败再回退上版。
4. **多模式混合赛程（`schedule?: GameMode[]`）**：
   - `LeagueConfig` 与开赛参数支持可选 `schedule` 数组（按实战轮次依次指定模式，如 `['ffa', 'ffa', 'ricochet', 'boss', 'mutator', 'ffa']`，超出长度则沿用最后一个或默认 `mode`）；
   - 跨轮模式变化自动记录到 `environmentDelta` 与 `round-summary.md`；网页开赛指挥台提供「单模式」与「全能锦标赛混合赛程」一键切换！
5. **开赛前 12 模型真机连通性体检（`server/doctor.ts`、`npm run league:doctor`、`POST /api/league/doctor`）**：
   - 严格串行向已勾选选手发一句极短 10 字握手测试（单模型超时 45s，支持取消），实测返回 `{ botId, name, adapter, model, ok, durationMs, thinkingSource, thinkingTokens, snippet, error }`；
   - 网页「实况直播间」开赛指挥台新增「CLI 体检」按钮并内联展示每个模型的绿灯/红灯状态与延迟。

## 三、16:9 纯净广播导播模式（含音画合轨录屏）与 `video-kit/` 剪辑素材包导出
1. **16:9 纯净广播导播视图（`src/components/BroadcastView.tsx` + `src/renderer/broadcast.ts`）**：
   - 在自由沙盒与战局录像剧场均提供 **「16:9 广播模式」** 入口（支持全屏与 `Esc` 退出）；
   - 严格锁定 16:9 黄金画幅，1:1 对标 `design-refs/style-b-monolith-fui.png`：
     - 顶部极窄赛事条（标题 / 当前模式与突变 / 计时 / 轮次）；
     - 左侧 72% 暗黑 Monolith 实时战场（无画笔/编辑器杂项，支持点击任意坦克或右侧排行切换**聚焦追踪目标**，画布上绘制纤细冰青追踪准星框）；
     - 右侧 28% 12 车 LED 分段实时排行榜 + 聚焦坦克冰青动态思维波形 + 实时战术状态/无线电/推演日志；
   - **音画合轨一键录屏（`1×` / `0.5×` 慢放）**：
     - 将完整 16:9 导播界面绘制到离屏或主合成 Canvas（`1920×1080` 或等比高清），配合 `src/renderer/sound.ts` 导出的 `MediaStreamAudioDestinationNode` 战斗音效流，使用原生 `MediaRecorder` 一键录制并下载带炮声/爆炸音效的高清 `.webm` 视频文件（不支持录制时清晰提示，零第三方依赖）。
2. **结构化视频剪辑素材包导出（`server/videoKit.ts`、`npm run league:export-video`、`POST /api/league/seasons/:id/export-video-kit`）**：
   - 在 `league/seasons/<id>/video-kit/` 下生成可直接供 Codex + `ffmpeg` 剪辑的纯事实素材包：
     - `highlights.json`：自动扫描全季遥测、录像与复盘，按 7 类高光雷达（言行反差打脸、排名飙升拐点、宿敌恩怨、折射穿墙击杀、泰坦极限时刻、原生 CoT 碎碎念、规则突变众生相）输出精确 `round / matchIndex / startSec / endSec / category / summary / botIds`；
     - `subtitles.srt`：按局次与时间轴生成的标准 UTF-8 SRT 字幕（涵盖首杀/关键击杀、无线电喊话、赛后发言）；
     - `cards/`：4 类 1920×1080 暗黑 Monolith 风格高清矢量 SVG 贴片（`leaderboard.svg` 12 车总榜、`evolution-curve.svg` 全季演化折线、`top-diffs.svg` 最大逆袭/翻车红绿 Diff 对比、`quotes.svg` 精选总师真实思考与赛后金句）；
     - `edit-manifest.md`：纯事实驱动的剪辑素材索引清单（标明每条高光镜头与贴片路径，绝不编造虚构剧情）。
   - 在网页「进化观测台」新增 **「一键导出剪辑素材包」** 按钮（显示导出产物路径与高光数量摘要）以及未完成赛季的 **「从断点续跑」** 按钮。

## 验收要求（务必全部跑通）
1. 全部类型检查、单测与构建（含离线单文件 `dist/tank-sandbox.html`）必须零报错通过：
   ```bash
   npm run typecheck:server && npm run build && node --import tsx --test server/league.test.ts
   ```
2. 在 `server/league.test.ts` 中新增并跑通覆盖以下能力的真实测试：
   - `agy` 新参数格式（`--print <prompt>`）与 `step_update.text_delta` / `result.response` / `thinking_tokens` 解析、`codebuddy` `raw_cot` 标记、`doubao` 流解析；
   - `AGENTS.md` / `CLAUDE.md` 战地宪章写入隔离区、宿敌账本与荣誉事实注入复盘 Prompt；
   - 编译失败 1 次现场急救修复成功与二修失败回退；
   - 混合赛程 `schedule` 跨轮切换模式 + 中断后 `--resume` 断点续跑无重复打已完轮次且无缝续齐终局验证；
   - `videoKit` 导出器（核实 `highlights.json`、`subtitles.srt`、`cards/*.svg`、`edit-manifest.md` 均真实生成且非空合法）；
   - `doctor` 体检 API 与逻辑测试（mock 适配器零外部消耗）。
3. 端到端命令行实测：
   ```bash
   npm run league:run -- --season smoke-mix --schedule ffa,ricochet,boss --matches 2 --mock
   npm run league:export-video -- --season smoke-mix
   ```
   核查 `league/seasons/smoke-mix/video-kit/` 全部素材落盘无误后清理临时 `smoke-mix` 目录（保留既有 `demo-*` / `live-*`）。
4. 零新增第三方 npm 依赖；汇报简洁列出文件清单、核心设计与验收命令原始输出。
