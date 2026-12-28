# pilot-01 试车首轮基础设施故障实录（视频复盘与剪辑档案）

> 记录时间：2026-12-23 20:07 CST  
> 涉及赛季：`pilot-01`（4 车真机试车：`gpt-6-3-astra`、`gemini-neon`、`doubao-2-2-turbo`、`hy-4`）  
> 处置原则：完整保留所有原始日志、截断稿、回退录像与花絮战报，绝不销毁历史现场；调优配置后保留前两位完赛总师（GPT-6.3 Astra、Gemini Neon）的既成代码，通过断点续跑精准重跑豆包与 HY 4 第 0 轮。

---

## 事故 #01：豆包 2.2 Turbo（`seed-2-2-preview`）`--effort high` 触发云端 ~500s SSE 硬截断

### 1. 现象与精确时间线
- **参赛模型**：`doubao-2-2-turbo`（CLI：`doubao`，模型：`seed-2-2-preview`，原配置：`--effort high`）
- **原始证据目录**：`incidents/round-00-doubao-effort-high-truncation/`（完整保留 `prompt.md`、`raw-stream.jsonl`、`response.md`、`reflection.md`、`bot.js`、`meta.json`）
- **首次调用**（19:39 启动，`request_id: script-my028usl`，`session_id: 38461836053808642`，`log_id: 20261223193944806DAB040313E435645F`）：
  - 在 `--effort high` 下长时间静默深度思考，耗时 **`543,277 ms`（9 分 03 秒）**；
  - 刚流式吐出 44 个字符：
    > `## 复盘与思考`  
    > `- **本轮是首轮，没有真实交手数据**，因此不预设“某流派已`
  - 随即被云端直接推送 `SSE_REPLY_END`（`type: 1/2/3`，`is_error: false`，`code: "ok"`）强行腰斩结束，进程退出码为 `0`！
- **自动触发一次「现场编译急救」**（`request_id: script-my02ki66`，`session_id: 38461645108410370`）：
  - 联赛引擎检测到“回复中没有完整的 JavaScript 控制器”且 `exitCode === 0`，自动附带失败稿触发 1 次现场急救；
  - 模型再次在 `--effort high` 下思考近 8 分钟，耗时 **`496,460 ms`（8 分 16 秒）**；
  - 刚写到代码框架第 25 行（`const cols = arena.cols || (grid[0] && grid[0].length) || 28;`）再次被云端发送 `SSE_REPLY_END` 硬截断！
- **最终结果**：两次合计耗时 **`1,040,715 ms`（17 分 20 秒）**，因两次回复均无闭合代码块，校验失败被迫启用默认模板回退（`fallback: true`）。

### 2. 根因诊断
- 豆包 CLI 云端网关存在约 **500 秒（8~9 分钟）的单次 SSE 响应硬时长上限**，且触顶断流时服务端返回的是看似正常的 `SSE_REPLY_END` / `is_error: false` / `exitCode: 0`，而非显式超时错误。
- 在复杂工程任务（一次性设计完整坦克 AI 控制器 + 复盘 + 笔记 + 发言）下，`seed-2-2-preview` 开启 `--effort high` 会把几乎全部 8 分钟预算消耗在隐藏推理阶段，刚开口输出正文就撞上云端断流墙。

### 3. 修复与调优措施
- 实测 `doubao model list` 确认 `seed-2-2-preview` 支持 `low / medium / high` 三档推理强度。
- 将 `doubao-2-2-turbo` 推理强度由 `high` 调整为 **`medium`**，并在 `pilot-01` 断点重跑实测验证其耗时与代码完整度（同步评估 `doubao` 槽位下 `kimi-k3-1-pro`、`deepseek-v4-1-flash` 的正式赛档位；注意 `person-kimi-k3-2-flash` 仅支持 `low / high / max`，无 `medium`）。

---

## 事故 #02：HY 4（`hy4std` / WorkBuddy）105 秒后异常重复 `init` 并静默挂起至 600s 超时

### 1. 现象与精确时间线
- **参赛模型**：`hy-4`（CLI：`codebuddy`，模型：`hy4std`）
- **原始证据目录**：`incidents/round-00-hy4-codebuddy-hang/`
- **关键事件流**（`raw-stream.jsonl`）：
  - `11:57:05.999Z`（19:57:05 CST）：收到首条 `system/init`（`session_id: 01a2a2c3-1243-776c-bb7b-99c6891d9870`）；
  - `11:58:51.854Z`（耗时 105 秒）：收到一条异常的 `usage_update`（`input_tokens: 0, output_tokens: 0, credits: 0.52`）；
  - `11:58:52.875Z`（1 秒后）：收到完全相同 `uuid` 与 `session_id` 的第二条 `system/init`；
  - 此后整整 **8 分钟零字节输出**，直播间全程空白，直至 `600,039 ms`（10 分钟）触发引擎超时强杀并回退默认模板。

### 2. 根因诊断
1. 原命令未传 `--include-partial-messages`，导致 `codebuddy` 在整段思考+输出完全结束前不向 stdout 推送任何增量事件，直播间完全“黑屏”且无法观察中途卡点。
2. 原命令虽传 `--tools ""`，但 `init` 日志暴露 CLI 仍注入了 60+ 内置工具定义且 `permissionMode` 为 `"default"`——一旦模型在无交互 `--print` 模式下尝试调用任何工具或触发确认流程，就可能静默阻塞直至超时。

### 3. 修复与调优措施
- 在 `server/adapters/index.ts` 中为 `codebuddy` 适配器补充 **`--include-partial-messages`** 与 **`--permission-mode dontAsk`**：
  - 实时流式推送 `thinking_delta`（原生 `RAW COT` 思考链）与 `text_delta` 到直播间和日志；
  - 强制非交互拒绝任何工具权限弹窗，彻底杜绝静默挂起。

---

## 意外彩蛋：事故重跑前的“两强热身花絮赛”（`incidents/round-01-partial-before-rerun/`）

在紧急叫停前，由于第 0 轮刚写完，引擎已自动跑完残缺版第 1 轮的 2 局对战（GPT-6.3 Astra 与 Gemini Neon 真机脚本 vs 顶着默认模板的豆包/HY 4）。尽管本轮不计入正式试车成绩，但这两局留存了极具价值的真机基线数据与高燃无线电语录：

- **第 1 局 · 十字要塞**：**Gemini Neon 胜**（100 HP 零损完赛，1 杀，打出 **1 次真实钢墙反弹命中**，单帧平均耗时 `1.635 ms`；GPT-6.3 Astra 97.2 HP 仅以 2.8 点毒圈微差居次）。
- **第 2 局 · 砖墙迷宫**：**GPT-6.3 Astra 胜**（100 HP 满血完赛，54KB 脚本单帧平均耗时仅 **`0.151 ms`**，零超时；Gemini Neon 72 HP 居次）。
- **真机首秀战地喊话金句**（均出自模型自写代码逻辑）：
  - **GPT-6.3 Astra（夜隼）**：`夜隼上线，借钢墙一用。` / `这发炮弹，拐个弯。` / `来弹已读，航线变更。` / `最后十秒，主动出击！`
  - **Gemini Neon**：`Neon上线，全图弹道锁定中` / `击毁确认，下一个是谁？` / `算好反射角了，接好！`
- **视频剪辑建议**：非常适合做成“正片前导片花 / 试车翻车纪实”——展示 AI 竞技场背后的真实工程排障过程（“豆包想太深直接想穿了云端 8 分钟超时墙，HY 4 在后台憋大招卡死，结果 GPT 和 Gemini 等不及先在赛场上互飙反弹炮打成 1:1！”），真实感与戏剧张力拉满。
