# 第一期工单：搭建「大模型自主进化坦克联赛」核心无头引擎、四家 CLI 适配器与全量档案系统

## 目标
在当前「大模型坦克沙盒」仓库中，扩展出第一期核心后端与命令行系统：复用现有 `src/engine/*` 物理引擎在 Node.js 中执行无头多局对战、采集战术级复盘遥测与轻量化录像、串行调度 4 家外部大模型 CLI（`codex` / `agy` / `doubao` / `codebuddy`）+ 内置 `mock` 演练适配器完成自主复盘与代码迭代，并将每一轮的完整对话流、思考复盘、代码快照与精确 Diff 落盘存档。

> 本期专注于 **后端无头引擎 + 遥测与录像 + CLI 适配器 + 全量进化档案 + CLI 命令**；前端「进化观测台」页面留到第二期再做，本期**不要改动现有前端 `src/components/*`、`src/App.tsx`、`src/renderer/*`、`src/style.css` 的既有功能**（如需从 `src/engine/*` 导出少量已有常量/函数可做最小增量导出）。

## 核心设计约束
1. **100% 物理一致**：直接 import 复用 `src/engine/types.ts`、`src/engine/maps.ts`、`src/engine/world.ts`，不另写一套重复物理规则。
2. **零条条框框与防防御性编程**：
   - Node 侧脚本运行器（`worker_threads`）沿用与前端 `src/sandbox/workerCode.ts` 同样极度宽松的脚本加载逻辑（自动剥离 Markdown 代码围栏，兼容 `think` / `step` / `update` / `export default` / 匿名函数表达式）；仅做单帧超时保护和报错捕获，不做 AST 审查或关键字黑名单。
   - 代码保持扁平、直接、无多余抽象层与冗余判空；异常清晰暴露并记录到档案中。
3. **实验公平与风控红线**：
   - **统一极简起跑线（第 0 轮）**：若选手尚无初始脚本，第 0 轮给所有选手相同的规则说明，让各自从零生成第一版 `bot.js`，再投入第 1 轮实战。
   - **黑盒博弈（默认 `revealOpponentCode: false`）**：复盘报告只向模型提供自身数据与对手的外显行为统计，不泄露对手源码。
   - **独立轮次上下文（默认 `sessionMode: "fresh"`）**：每轮用全新上下文，通过注入历史成绩曲线 + 该选手自己的 `notes.md` 保持演进连贯；配置保留 `sessionMode` 字段兼容未来扩展。
   - **严格串行调用 CLI**：同一轮内逐个串行调用外部 CLI，绝不并发；所有 CLI 在选手独立隔离工作目录中以只读/无工具写入方式运行（由编排器统一解析文本与代码块并落盘，杜绝模型越权改坏引擎或偷看对手文件）。

## 拟新增与调整文件清单

### 1. 类型配置与脚本入口
- `tsconfig.server.json`：覆盖 `server/**/*.ts` 与 `src/engine/**/*.ts`、`src/sandbox/prompt.ts` 的 Node ESM 严格类型检查。
- `package.json`：增加快捷脚本：
  - `"typecheck:server": "tsc -p tsconfig.server.json --noEmit"`
  - `"league:init": "tsx server/cli.ts init"`
  - `"league:run": "tsx server/cli.ts run"`
  - `"league:eval": "tsx server/cli.ts eval"`
  - `"league:status": "tsx server/cli.ts status"`

### 2. Node 端宽松脚本运行器（`server/workerPool.ts`）
- 使用 Node 内置 `node:worker_threads`（支持 eval 字符串启动 Worker，零额外打包）。
- 脚本剥壳/编译/返回值归一化规则与 `src/sandbox/workerCode.ts` 完全对齐；支持 `memory = {}` 每局独立。
- 提供单帧 `run(state)`：支持按 `rules.timeout` 超时熔断（沿用上一帧指令，连续 3 次超时自动重启 Worker，不踢出赛局），并持续累计 `ms`（平均与最大耗时）、`timeouts` 与去重后的运行报错 `errors`。
- 提供独立静态编译预检 `validateBotCode(code)`：在模型产出新版脚本后立即在临时 Worker 里试编译并跑 1 帧冒烟状态，确认无语法或首帧崩溃错误。

### 3. 无头对战、战术遥测与轻量化录像（`server/types.ts`、`server/telemetry.ts`、`server/headless.ts`）
- **多局实战调度（`runRoundMatches`）**：
  - 默认每轮运行 4 局（依次覆盖 4 张预设地图：`0 十字要塞`、`1 砖墙迷宫`、`2 空旷狙击场`、`3 四象限据点`，轮换出生点顺序，每局限时默认 `75` 秒即 `4500` ticks，联赛规则默认开启 `shrinking: true` 防止僵局，所有参数均可在 `league/config.json` 配置）。
  - 积分规则透明清晰：单局按名次给分（4 车时第 1 名 4 分、第 2 名 2 分、第 3 名 1 分、第 4 名 0 分，泛化支持任意参赛人数）+ 每次击杀 +1 分。
- **高价值战术遥测（`server/telemetry.ts`）**：
  - 为每位选手统计整轮聚合指标：
    `wins`、`points`、`kills`、`deaths`、`avgSurvivalSec`、`shotsFired`、`shotsHit`、`hitRate`、`damageDealt`、`damageTaken`、`bricksBroken`、`pickups`（`heal`/`rapid`/`shield`）、`stuckRatio`（输出 `|move| > 0.2` 但位移 `< 0.35px` 的帧占比）、`blockedShotRatio`（开火瞬间炮口前 120px 内被钢墙阻挡的比例）、`mudRatio`、`zoneDamageTaken`、`avgMs`、`maxMs`、`timeouts`、`errors`、以及该车在场内发出的代表性 `say` 语录。
  - **致命瞬间快照（`deathMoments`）**：用环形缓冲保存每辆车最近 2.5 秒（每 15 帧采 1 点 + 致死帧）的微距现场：坐标、移速、周边是否贴墙、最近对手的距离/角度/速度、附近来袭子弹信息、以及自己当帧输出的 `{move, turn, aimAngle, fire}` 与死因。
  - **对手外显行为画像**：汇总各对手胜场、击杀、命中率、平均移速、平均交战距离、吃道具次数（不暴露源码）。
  - **战报生成器（`buildFeedbackPrompt`）**：
    - 第 0 轮：生成统一简洁的起跑 Prompt（复用 `src/sandbox/prompt.ts` 核心规则说明 + 鼓励模型先在 `## 复盘与策略` 写出战术构思，再输出完整 `javascript` 代码块）。
    - 第 R 轮（R ≥ 1）：生成清晰易读的中文战术复盘 Prompt，包含：本轮排名与自身指标、对比上一轮的变化趋势（涨跌箭头）、卡墙/空射/毒圈/报错诊断要点、精选致命瞬间现场还原、黑盒对手画像、该选手当前 `bot.js` 与私有 `notes.md`，并引导模型在回复中自由输出：
      1. `## 复盘与思考`（为什么赢/输、发现了什么问题、下一轮的改进思路）
      2. 可选 `## 战术笔记`（更新自己的长期备忘，落盘到 `notes.md`）
      3. 完整新版 ` ```javascript ... ``` ` 代码块。
- **轻量化录像（`ReplayData`）**：
  - 每局每 3 帧（20Hz）采样保存一帧紧凑数据（适配第二期前端暖砂画布原汁原味回放）：
    包含 `matchIndex`、`mapIndex`、`mapName`、`rules`、`initialGrid`、`bots`（id/name/color）、`reports`（战报事件）、`winnerBotId`、`durationTicks`、以及 `frames[]`（每帧含 `tick`、`zoneRadius`、`tanks` 紧凑状态、`bullets`、`pickups`、以及本间隔发生变化的地形瓦片补丁 `tileDiffs: [c, r, tile, durability][]`）。

### 4. 四家 CLI 可插拔适配器 + Mock 演练适配器（`server/adapters/index.ts` 及子模块）
统一适配器接口：输入 `{ competitor, prompt, promptFile, workspaceDir, timeoutMs }`，返回 `{ rawStream, responseText, thinkingText, exitCode, durationMs, commandLine, tokenUsage?, error? }`。
必须精准按本机实测的 CLI 契约实现以下适配器：
1. **`codex`**：
   - 默认通过本机现有安全调度脚本 `~/.gemini/config/skills/codex-commander/scripts/dispatch-codex.sh` 调用（带 `-s read-only --allow-non-git -d <workspaceDir> -m <model> -e <effort> -f <promptFile>`，复用其整机锁与多 `CODEX_HOME` 池）；
   - 也支持配置 `binary` 直接走 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex exec -C <workspaceDir> -m <model> -s read-only -c model_reasoning_effort="<effort>" --disable multi_agent --disable multi_agent_v2 --strict-config --ignore-user-config --skip-git-repo-check --json -o <outFile> -`（通过 stdin 传 prompt）。
   - 解析 `--json` / 调度脚本日志中的 `events.jsonl` 与 `last-message.md`，保留完整事件流与思考/回答文本。
2. **`agy`（Antigravity CLI）**：
   - 二进制默认 `~/.local/bin/agy`；
   - 参数：`--print --output-format stream-json --disable-slash-commands` + 可选 `--model <model>`、`--effort <effort>`；工作目录为选手隔离 `<workspaceDir>`，通过 stdin 或 `-p` 传入 prompt；从 `stream-json` 解析完整流与最终文本/思考字段。
3. **`doubao`（豆包 CLI）**：
   - 二进制默认 `~/.local/bin/doubao`；
   - 参数：`-C <workspaceDir> -p - --output-format stream-json` + 可选 `--model <model>`、`--effort <effort>`；通过 stdin 管道写入完整 prompt；完整捕获 `stream-json` 原始流并提取文本与思考字段。
4. **`codebuddy`（WorkBuddy / CodeBuddy CLI）**：
   - 二进制默认 `~/.local/bin/codebuddy`；
   - 参数：`--print --output-format stream-json --tools ""` + 可选 `--model <model>`；工作目录 `<workspaceDir>`，通过 stdin 传入 prompt；完整捕获 `stream-json` 原始流并提取思考与回答文本。
5. **`command`（通用自定义 CLI 模板）**：支持 `cmd` + `args`（替换 `{{promptFile}}`、`{{workspace}}`、`{{model}}`、`{{effort}}`）与 stdin 输入。
6. **`mock`（本地零成本进化演练适配器）**：
   - 不调任何外部模型，根据选手风格与输入战报中的真实遥测数据（如卡墙率高则加入探针避障与倒车脱困、命中率低则加入提前量预判、阵亡快则加入躲弹与吃血包）在每轮生成真实的中文《复盘与思考》、《战术笔记》和逐轮增强的可运行 JS 脚本，用于端到端自动化验收整个闭环！

### 5. 编排器、精准 Diff 与全量进化档案（`server/diff.ts`、`server/orchestrator.ts`、`server/cli.ts`）
- **默认配置模板（`league/config.example.json` 与 `league:init` 生成的 `league/config.json`）**：
  - 预置 4 位正式选手槽位（`codex`、`antigravity`、`doubao`、`workbuddy`），配好各自默认 `adapter`、涂装色、名称与示例 `model`/`effort`（用户可随时改模型名或开关）。
- **每轮落盘结构（`league/seasons/<seasonId>/`）**：
  - `season.json`：赛季元数据、规则、选手列表、每轮总指标曲线与胜负摘要（供第二期前端观测台直接读取）。
  - `observer-chronicle.md`：初始化观察者实录骨架并在每轮后追加客观事实数据锚点（保留观察者深度评注区）。
  - `rounds/round-XX/`：
    - `telemetry.json`（完整对战遥测）
    - `round-summary.md`（本轮战绩、指标变化、各选手迭代概览）
    - `replays/match-01.json ...`（轻量化逐局回放）
    - `agents/<agentId>/`：
      - `prompt.md`（喂给它的完整输入）
      - `raw-stream.jsonl`（原始完整输出流/事件日志）
      - `response.md`（完整回复与思考文本）
      - `reflection.md`（提取的复盘思考部分）
      - `bot.js`（本轮产出并生效的脚本）
      - `diff.patch`（相对上一轮 `bot.js` 的标准 unified diff，自研简洁实现无外依赖）
      - `meta.json`（耗时、CLI 命令、是否编译通过、是否回退、token 统计、错误原因等）
- **稳健的代码提取与容错**：
  - 优先提取回复中最后一个完整 ` ```js / ```javascript ` 代码块；提取出代码后立即调用 `validateBotCode` 试编译并冒烟跑 1 帧；
  - 若新代码缺失或编译报错：如实记录报错到 `meta.json` 并保留原始产出供复盘观察，同时让该选手的当前 `bot.js` 保持上一可用版本（如果是第 0 轮则回退到最简默认模板并清晰标记 `fallback: true`），确保整赛季不中断。
- **CLI 命令（`server/cli.ts`）**：
  - `npm run league:init`：初始化 `league/config.json` 与选手目录（不覆盖已有配置）。
  - `npm run league:run -- --season <id> --rounds <N> [--mock] [--agents a,b]`：执行完整进化循环（第 0 轮起跑生成 + N 轮「实战演练 → 遥测录像 → 串行复盘升级 → 存档 Diff」；最后再补跑一次终局验证赛或每轮内「实战→复盘→下轮实战」使每版脚本都有真实战绩！注意设计清晰的轮次语义：例如 `--rounds 3` 跑 Round 1 实战(v1) → 复盘产出 v2 → Round 2 实战(v2) → 复盘产出 v3 → Round 3 实战(v3)，保证每一轮都有对应版本的实战数据与复盘升级链路！）。
  - `npm run league:eval -- --season <id>`：仅用当前 `league/competitors/*/bot.js` 跑一轮实战并输出遥测与录像（不调 CLI）。
  - `npm run league:status [-- --season <id>]`：清晰打印各赛季进展与各轮成绩演化表。
- **`.gitignore`**：忽略运行产生的真实赛季日志还是保留示例？保持 `league/seasons/` 在 `.gitignore` 之外或由用户自己决定，不要误删用户数据；测试完后清理临时验证赛季或仅保留一个简洁的验证命令说明。

## 验收要求（务必全部跑通）
1. 通过前后端全部类型检查与构建：
   ```bash
   npm run typecheck:server && npm run build
   ```
2. 使用 `--mock` 端到端实测完整 3 轮进化赛季：
   ```bash
   npm run league:run -- --season mock-smoke --rounds 3 --mock --matches 4
   npm run league:status -- --season mock-smoke
   ```
   核实 `league/seasons/mock-smoke/` 下 `season.json`、`observer-chronicle.md`、各轮 `telemetry.json`、`replays/match-*.json`、`agents/*/prompt.md`、`raw-stream.jsonl`、`reflection.md`、`bot.js`、`diff.patch` 全部生成且内容真实完整、非空、物理无报错。
3. 验证完成后清理掉 `league/seasons/mock-smoke`（或明确说明是否保留）以保持仓库干净，但在汇报中贴出上述命令的真实运行输出。
4. 最终汇报简洁列出：新增/修改文件清单、关键设计点、以及上述验收命令原始输出。
