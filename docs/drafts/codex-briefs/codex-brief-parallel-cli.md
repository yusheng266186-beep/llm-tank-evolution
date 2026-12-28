# 工单：实现「跨 CLI 通道并行、同 CLI 内严格串行」编排与多路并行实时观摩

## 背景与目标
目前 13 辆车在每轮设计/复盘阶段是全局单队列串行（一轮约 13 × 6 分钟），但实际分属 4 条互不干扰的本机 CLI 通道：
- `codex`（2 车）
- `agy`（2 车）
- `doubao`（4 车）
- `codebuddy`（5 车）

请你把每轮的模型迭代阶段改造为 **「按 CLI 通道并行起跑、同一 CLI 通道内部严格串行」**，同时升级实时 SSE 流与前端「实况转播大厅 / 指挥与思潮」界面，让用户可以同时看到全部正在并行推进的车手并随时点选切屏观摩，最后补齐并发单测并通过全量验收。

## 必须落地的具体改动

### 1. 后端按 CLI 分通道并行编排（`server/orchestrator.ts`）
- 在 `phase === 'seed' || phase === 'evolution'` 的迭代阶段：
  - 将 `bots` 按所属通道分组（一般按 `competitor.adapter` 分组；如果 `adapter === 'command'` 且自定义 `cmd` 不同，也可按 `adapter + ':' + (cmd || '')` 分组；对于 `mock` 同样支持按原配置逻辑或单/多通道测试，注意不要破坏已有依赖顺序的 mock/replay 既有测试！特别是验证下 `league.test.ts` 里已有测试是否依赖 `mock` 顺序或消息顺序）；
  - **严格铁律**：同一通道（尤其是 `codex`！）内部必须严格 `for ... await` 串行，绝不能同时启动两个同通道进程；不同通道之间通过 `Promise.all` 并行执行；
  - 全部车手依然读取本轮固定的赛前快照 `played`、`notes`、`season.rounds` 与当轮 `data`，彼此零泄露、零干扰；
  - 共享落盘保护：多通道几乎同时完成时，向 `data.lounge` 追加发言以及原子覆写 `lounge.json`、`telemetry.json` 必须做串行化/安全防护（注意 Node 单线程 JS 里同步 `replace()` 本身不跨 await 竞态，但要确保写入前判断去重、写入顺序一致且不会把其他通道刚写入的内容覆写掉；并且 `replace()` 的临时文件名如果仅用 `process.pid`，同一进程并发写**同一文件**理论上若跨步会冲突——最好在 `server/config.ts` 的 `replace()` 给 staging 临时文件名加上递增序号防同进程并发写碰撞！）；
  - `iterations` 数组和 `bots` / `notes` 回填必须严格保持与 `config.competitors` 一致的顺序；
  - 错误与中止语义：如果触发 `signal` 手动停止，所有并发通道立刻同步中止；如果某条通道抛出未捕获异常（注意 `iterate()` 自身会捕获 CLI 错误并回退，只有真正中断/IO 异常会抛出），安全收敛并记录 `stoppedAt`；已落盘 `meta.json` 的车手依然支持 `--resume` 断点跳过。

### 2. 多路实时思考流按车手隔离（`server/liveHub.ts`、`server/types.ts`、`src/liveStream.ts`）
- 扩展 `LiveState`：
  - 新增 `activeBotIds: string[]`（当前正在同时运行的所有 `botId` 列表）；
  - 新增 `streams: Record<string, LiveBotStream>`，每路包含：`botId`、`round`、`thinking`、`text`、`speech`、`status`（最近状态/提示文本）、`thinkingSource`、`thinkingTokens`、`active`（是否仍在输出中）；
  - 保留已有顶层兼容字段（`activeBotId`、`speakerId`、`thinking`、`text`、`speech`、`thinkingSource`、`thinkingTokens`），始终同步指向当前主焦点（例如最新活跃或最新有流更新的 `botId`），保证既有测试与老消费者完全兼容！
- 在 `LiveHub` 中新增清晰的多路生命周期方法：
  - `startBot(botId)`：加入 `activeBotIds`，初始化/清空该车手的 `streams[botId]`，推送 `state`；
  - `stream(chunk, botId?)`：精准写入 `streams[targetBotId]`（独立维护每路 `thinking`、`text`、`speech`、`thinkingSource`、`thinkingTokens`、`status`），并发出带精确 `botId` 的 SSE `stream` 事件，确保 4 路并发吐字**完全隔离、绝不串台**；
  - `finishBot(botId, compilation)`：从 `activeBotIds` 移除该车手、标记 `streams[botId].active = false`、更新 `compilation` 与 `activeBotId`（切向剩余仍在跑的车手或 `null`）；
  - `resetStreams()`：跨轮或新赛季开始时清理。
- 同步更新 `src/liveStream.ts`：SSE 收到 `stream` 事件时，按 `chunk.botId` 更新对应 `s.streams[chunk.botId]`，不再把非 `activeBotId` 的增量静默丢弃！确保 4 路正在跑的车手后台都在实时累积最新流内容，用户切到谁就能立刻看到谁的完整实时思考与代码。

### 3. 前端多路并行围观 UI（`src/components/LiveArena.tsx`、`src/components/LiveStudio.tsx`、`src/style.css`）
- **实况转播大厅（`LiveArena.tsx`）**：
  - 第 0 轮备战格纳库（`StandbyGrid`）：同时点亮全部在 `activeBotIds` 中的车手卡片（卡片本身支持**点击切换当前围观的思考流**！卡片上展示实时思考/回复字数或当前状态），下方预览区实时显示你选中车手的思考/代码流；
  - 右侧实况侧栏「积分与思潮」：积分榜同时高亮全部 `activeBotIds`（支持点击任意车手行切换当前盯防的模型信号！），在模型信号上方增加紧凑的 **并行思考快捷切换胶囊栏**（展示所有正在并行思考的车手与实时字数），让你一键切换围观 4 路并行流。
- **指挥与思潮（`LiveStudio.tsx`）**：
  - 实时积分榜同样同时高亮所有 `activeBotIds`，点击任意车手行或主监控台顶部的 **并行通道切换栏** 即可切换查看该车手的完整 `RAW COT / 公开复盘` 与 `复盘推演与代码` 实时流；未手动锁定时自动跟进当前活跃车手，手动点选后稳稳停在你想看的那位车手上，不会乱跳。
- 样式严格贴合暗黑 Monolith FUI，紧凑清晰无溢出。

### 4. 单元测试与全量验收（`server/league.test.ts`）
- 新增专门的并发与多路流测试用例：
  1. 跨 `adapter`（如 `codex` / `agy` / `doubao` / `codebuddy` 或自定义通道）**真正并发执行**（总耗时显著短于串行，且记录到的最大跨通道并发数 >= 2），同时 **同一 `adapter` 内的多辆车严格串行互不重叠**；
  2. 多路并发吐字时，`LiveHub` 的 `streams[botId]` 各自独立完整、绝不串字，`activeBotIds` 动态增减正确，`lounge.json` 保留全部车手发言无丢失，`iterations` 保持原配置顺序；
  3. 并发执行期间触发手动 `AbortSignal`，全部通道立即同步终止。
- 运行并确保全部通过：
  1. `npm run typecheck:server`
  2. `npm run build`
  3. `node --import tsx --test server/league.test.ts`

## 交付要求
直接修改仓库文件，完成后简洁汇报：关键实现逻辑、改动文件清单与三项命令的实际验收结果（无需提交 Git）。
