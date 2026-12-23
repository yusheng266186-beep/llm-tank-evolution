# 自主进化坦克联赛

在仓库根目录运行。首次执行 `run` 或 `eval` 也会自动初始化配置。已有的 `league/config.json` 会保留。

```sh
npm run league:init
npm run league:run -- --season mock-smoke --rounds 3 --mock --matches 4
npm run league:status -- --season mock-smoke
```

新赛季或独立评测使用新的赛季 ID。省略 `--season` 会自动生成 ID，`league:status` 省略此参数则列出全部赛季。

## 体检、混合赛程与中断恢复

```sh
npm run league:doctor -- --mock
npm run league:run -- --season mix --schedule ffa,ricochet,boss --matches 2 --mock
npm run league:export-video -- --season mix
```

去掉 `--mock` 后会调用真实 CLI。体检支持 `--agents id1,id2`，每车只做一次短握手，串行、单车限时 45 秒，可用 Ctrl+C 取消。网页指挥台的体检跟随运行方式，真实 CLI 会使用额度。

赛程从实战第 1 轮开始，起跑沿用首项。未指定 `--rounds` 时命令行的 `--schedule` 末项用于终局验证，至少进化一轮。显式指定轮数时，实战总轮次为进化轮数加一次终局，超出赛程长度沿用末项。网页全能锦标赛预设五轮进化加一次终局。

停止后可使用 `npm run league:run -- --season mix --resume` 或观测台的「从断点续跑」。原赛季的选手、调用方式和轮数由档案决定。未结束的单局或尚未提交 meta.json 的选手会重新执行。已完成录像、遥测与选手档案保留，恢复后的新增发言写入 lounge.json 和赛季摘要。正式 CLI 瞬时失败会等 3 秒重试一次，重试和急救记录见 raw-stream.jsonl，急救问答也保存在 response.md。

### 每阶段人工放行

指挥台勾选「每阶段完成后暂停（人工审阅放行）」，或在 `league:run` 加 `--manual-gate`。已有赛季可在观测台勾选「续跑后每阶段暂停，人工放行」，也可以在 `--resume` 时加 `--manual-gate`。默认自动连续运行。

- 第 0 轮归档 v1 后暂停，放行才开打第 1 轮。
- 每轮进化赛打完后，录像、战绩和休息室记录均已落盘，状态为 `waiting_approval`。可在观测台查看本轮战绩和录像。点击「允许大模型开始复盘」后，模型基于已完成的对战复盘。
- 复盘归档后再次暂停，点击「放行开打第 X 轮」才开始下一轮。终局验证和独立评测结束后直接归档。
- 暂停时释放赛季锁与 CLI 锁。用 `npm run league:status -- --season mix` 查看当前阶段，`npm run league:run -- --season mix --resume` 每次放行一个阶段。待审批记录保存在 `season.json` 的 `awaiting` 字段。

思考来源按 CLI 实际交付的内容标记。明确的原生思考块记为 raw_cot，公开战术手记记为 explicit_reflection，不提供正文记为 none。内部 token 数仅在 CLI 给出数值时显示。模拟赛使用本地生成的战术说明。

## 实况转播

在本地服务打开首页，开赛后自动暂停本地沙盒，进入实况转播大厅。第 0 轮可以看车手准备和实时输出。第一局落盘后按局次连播，能手选局次、跳到最新局或点击战报从事发前 1.5 秒回看。切到本地沙盒或指挥与思潮会暂停转播，切回来续播。

备战卡片和实时积分榜会同时点亮正在输出的车手。点击卡片、榜单行或并行通道按钮可锁定车手，在「实况转播」与「指挥与思潮」间切换时保留选择。点击「恢复自动跟随」可继续跟随活跃车手。

终端开赛时，网页通过赛季目录里的 `live.json` 跟随当前进度，终端按 Ctrl+C 停止。网页开赛可在指挥台停止。重启服务后，历史赛季从进化观测台回看。

## 广播与剪辑

从沙盒底栏或录像播放工具栏进入「16:9 广播模式」。点车或榜单切换追踪，空格暂停，Esc 退出。战术波形反映车辆运动、开火、受击与喊话。录屏按 1920×1080 合成画面与战斗音轨，支持 0.5×～8×，监听静音仍会录制。停止后下载 WebM，录像播完会自动收尾。请保持页面在前台。

只有手动录屏才生成视频。`league:export-video` 只导出结构化剪辑清单、字幕和贴片。导出目录为 `league/seasons/<id>/video-kit/`。先查 edit-manifest.md 中的时间线和高光依据。highlights.json 给出局内原速秒数，半速素材对应时间乘二。subtitles.srt 按整季原速编排，为起跑与赛后发言预留时间。cards/ 下四张 SVG 可作为 1080p 贴片。未命中的高光类别保持为零。

## 进化观测台

运行 `npm run dev`，在终端显示的本地地址打开「进化观测台」。构建后也可用 `npm run preview` 查看本机档案。双击 `dist/tank-sandbox.html` 可离线使用自由沙盒，观测台需要连接本地服务。

- 点击「生成 3 轮模拟演示」可直接生成本地模拟赛季。选择轮次或点击曲线节点，查看该轮战绩和实录。
- 在录像剧场拖动进度条逐帧定位，点击战报可跳到事件前约 1.5 秒。
- 打开「思维与代码 Diff 透视」对比复盘与补丁。「送入自由沙盒」会把本轮生效的 `bot.js` 作为新车加入车库并上场，保留已有车辆。终局验证和独立评测只展示参赛脚本。

## 版本和档案

- 第 0 轮将已有 `league/competitors/<id>/bot.js` 预检后作为 v1。没有脚本的选手收到同一份起跑题面。第 0 轮没有比赛。
- 第 R 轮用 vR 实战，记录 `played.js`，再按同一份赛前快照复盘。`rounds/round-XX/agents/<id>/bot.js` 是生效的 v(R+1)。`diff.patch` 相对上一版，首版相对空文件，无变化时补丁为空。
- 最后在 `verification/` 用最新版补赛，只记录实战成绩、脚本和录像。三轮、每轮四局，共计 16 局。`season.json` 以 `playedVersion` 和 `outputVersion` 区分实战和产出。
- `--mock` 本地生成脚本和笔记，后续版本只保存在该赛季中。正式赛会同步更新 `league/competitors/<id>/bot.js` 和私有 `notes.md`。控制器预编译单独计时。缺少控制器、编译失败、12 帧实弹预检中运行报错或连续 3 帧超时时，原选手获一次现场修复机会。修复失败或 CLI 报错时保留上一版，首版回退到沙盒模板。查看选手的 `meta.json` 和 `raw-stream.jsonl` 可定位原因。
- 每个实战阶段都有 `telemetry.json`、`round-summary.md` 和 `replays/match-XX.json`。录像从第 0 帧到结束逐帧保存，包含履带印记、完整战斗事件 `effects` 和战报。旧版每 3 帧采样的录像可以继续播放，缺失的运动和事件按相邻帧推算。初始砖墙耐久为 3，按时间顺序应用 `tileDiffs`，字段顺序见 `server/types.ts`。

## 正式赛与独立评测

起跑设计和赛后复盘按 CLI 并行。同一 CLI 内严格按配置顺序执行，含重试和急救。自定义 `command` 按 `cmd` 分组，`--mock` 仍按单队列执行。发言按完成顺序记录，版本记录按阵容顺序展示。

默认阵容包含 13 车。直播间的「核心 4 车」从 Codex、Gemini、Doubao、CodeBuddy 各选首位。
出生点按已完成的局数跨轮轮换。已有实战积分时，泰坦按累计积分从高到低依次出场。

先在 `league/config.json` 确认已启用的选手、模型名和推理档位。正式赛会调用本机已登录的 CLI，可能产生费用。`--agents` 从已启用选手中过滤，顺序仍按配置。独立评测只读取正式选手目录中已有的 `bot.js`。

```sh
npm run league:run -- --season season-01 --rounds 3
npm run league:eval -- --season eval-01 --agents gpt-6-3-astra,doubao-2-2-turbo
npm run league:status
```

正式赛默认 `timeoutMs: 0`，本地不给模型调用设截止时间，仍可手动停止。`rules.timeout` 单独限制战车控制器每帧的运行时间。两席 Codex 和四席 Doubao 默认均用 `high`。Doubao 长请求达到 360 秒后若返回残稿或超时，现场急救会降一档，仅重试一次。Kimi K3.2 Flash 用 `low`，其余当前豆包选手用 `medium`。降档记录见 `raw-stream.jsonl` 与 `meta.json` 的 `effortFallback`，下一轮仍从原档位起跑。

每次调用新建只读临时工作区，写入本轮题面和载有同一份《车手须知》的 AGENTS.md、CLAUDE.md。默认 `revealOpponentCode: false`。外部 CLI 使用 macOS 的 `sandbox-exec` 或 Linux 的 `bwrap` 隔离仓库，若当前环境不允许启动隔离进程，会记录失败并回退。`--mock` 和 `eval` 无需这两个命令。

Codex 默认走本机调度脚本。直连时在该选手配置中加上 `"binary": "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"`。其他三家也可用 `binary` 指定安装位置。自定义 `command` 选手配置 `cmd` 和字符串数组 `args`，支持 `{{promptFile}}`、`{{workspace}}`、`{{model}}` 和 `{{effort}}`。题面同步写入标准输入。

`league/seasons/` 可被 Git 跟踪，其中包含完整对话、模型日志、私有笔记和选手源代码。分享或提交前请检查内容。

## 本地检查

```sh
npm run typecheck:server && npm run build
node --import tsx --test server/league.test.ts
```

## 模式与环境

```sh
npm run league:run -- --season titan --mode boss --rounds 2 --matches 4 --mock
npm run league:run -- --season lab --mode mutator --rounds 2 --matches 2 --mock
```

| 模式 | 规则 |
| --- | --- |
| `ffa` | 自由混战。只在清场后判胜。存活车按击杀与剩余血量排序，阵亡车按存活时间排名。 |
| `boss` | 泰坦从场心出发。联赛配置的生命和伤害倍率为 9 和 1.35，半径 24，自带护盾并每 6 秒补盾。联军免友伤。每击杀 1 分，泰坦胜利另得参赛人数等值的分数，联军胜利则每人另得 2 分，存活者再加 1 分。限时双方仍在或同时全灭算平局。 |
| `koth` | 独占半径 92 的据点每秒得 10 分，每 18 秒转移。争夺时停分。先得 100 分或淘汰其他车获胜。限时据点分唯一领先者获胜，并列第一则平局。 |
| `ricochet` | 默认可反弹 3 次，每次增加基础伤害的 35%。多图池含 2 且不含 4 时，用 4「折射密室」替换 2 并置于首局。 |
| `mutator` | 每轮从赛季基线重新计算，按高速折射、重甲近战、迷雾雷达、狂暴连射、急速缩圈、泥潭风暴循环。起跑题面与首轮一致，终局验证进入下一组突变。 |

常规模式（`ffa`、`ricochet`、`mutator`）仅唯一存活方获胜。超时仍有多方存活或全灭时平局，无人加胜场。常规模式和山丘之王均按 N 车第 k 名得 N-k 分，并列平分占用名次分。独占首名且获胜再加 1 分，每击杀另加 1 分。

联赛每局默认 5400 帧（90 秒）。缩圈速度为每秒 10px，圈外每秒扣 14 点生命，约 61.1 秒达到最低半径 55px。自动补给每 7 秒尝试投放一次，场上已有 6 个时暂停补刷，缩圈开启时只在圈内投放。

地图编号从 0 开始。`mapVersion: 2` 中编号 0～3 保持原样，4 为折射密室，5 为随机对称，6 为空白。配置也可用地图名称。未声明版本和模式的旧配置会自动将 4、5 映射到 5、6。旧录像直接读取内嵌底图。

`rules` 和 `modeConfig` 提供赛季基线，突变预设优先于基线，单次开赛显式传入的参数优先于突变。折射模式会保留基线中区别于默认值 1 的反弹次数。如要强制指定任意反弹次数，包括 1，使用 `ruleOverrides.bounces`。开赛请求里的 `rules` 优先于突变预设，泰坦模式始终免友伤。每轮开始时重新读取环境配置，显式开赛选项保持优先。本赛季选手、CLI 和代码公开策略在开赛时固定。

`season.json` 保留开赛配置和各轮实际参数。每轮的 `telemetry.json` 包含生效规则、`environmentDelta`、分图统计、交手矩阵和场内喊话。每局 `winnerBotIds` 记录完整胜方，旧字段 `winnerBotId` 保留第一位。选手公开发言同时写入 `meta.json`、轮次 `lounge.json` 和遥测，下一轮才进入所有选手的复盘题面。终局验证和独立评测没有模型回复。

## 本地直播接口

所有路径以 `/api/league` 开头。写入请求使用 JSON。仅在受信任的本地环境运行，正式赛季可以启动已登录的 CLI 并覆盖正式脚本。

| 方法与路径 | 行为 |
| --- | --- |
| `GET /live/state` | 返回赛季状态、轮次、局次、当前模型、流缓冲、最近 200 条消息、累计成绩与已落盘的 `replays` 队列。 |
| `GET /live/stream` | SSE。连接先收到 `snapshot`，随后有 `state`、`match`、`notice`、`chatter`、`lounge`、`stream` 事件，每 15 秒心跳。流事件携带 round、botId、kind、text，kind 可为 thinking、text、speech、status、tool、error。流携带 thinkingSource 和可选的 thinkingTokens，replace 为 true 时使用本条完整内容替换对应缓冲。 |
| `POST /live/start` | 返回 HTTP 202 和赛季 ID。默认开一轮模拟赛。可传 season、mode、schedule、rounds、matches、agents、mock、fastMock、rules、modeConfig、manualGate。并发开赛返回 409。 |
| `POST /doctor` | 传 agents 与 mock，返回 results。指定 Accept 为 application/x-ndjson 可逐车接收，断开请求取消。默认调用真实 CLI。 |
| `POST /live/resume` | 传 season，按存档恢复并放行当前阶段，返回 HTTP 202。可传布尔值 manualGate 开关后续审批，省略时沿用存档。正式赛继续使用原有 CLI 额度。 |
| `POST /seasons/:id/export-video-kit` | 导出已归档轮次，返回目录 path、高光数 highlights、字幕数 subtitles 和贴片数 cards。 |
| `POST /live/stop` | 请求停止，等待子进程和 Worker 结束后状态变为 stopped，保留已落盘档案。 |
| `GET /config`、`PUT /config` | 读取或整体替换配置。自定义可执行文件及命令参数在本地配置文件中编辑。 |
| `PUT /seasons/:seasonId/chronicle` | 传入 `{"chronicle":"# 观察者实录"}` 覆盖本赛季的实录。 |

网页开赛示例

```json
{"mode":"ricochet","rounds":2,"matches":2,"mock":true,"fastMock":true,"agents":["gpt-6-3-astra","doubao-2-2-turbo"],"rules":{"bounces":4},"modeConfig":{"ricochetDamageBonus":0.4}}
```
