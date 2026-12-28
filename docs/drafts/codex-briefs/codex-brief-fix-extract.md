# 工单：修复 `extractResponse` 局部补丁误提与残稿/补注污染 `speech` 问题

## 背景与真实事故
在 `season-01` 第 0 轮真实对战准备中，同时暴露出两个由 `server/iteration.ts` 的 `extractResponse()` 引发的边界 Bug：
1. **局部补丁块覆盖整车控制器（GLM 5.4 事故）**：模型先输出了完整的 `function think(state, memory) { ... }` 代码块，随后自己在文末写了一句 `**交付前发现一处笔误**：...请用下面这段替换整个 rayClear 函数` 并附了一个仅 10 行的 `function rayClear(...)` 代码块。当前 `extractResponse` 直接取最后一个 JS 围栏块，把 10 行的 `rayClear` 抽成了 `bot.js`（且因为 `validateBotCode` 接受任意顶级函数，竟通过了编译预检！）。
2. **代码残稿与代码块后文字污染 `## 赛后发言`（Doubao & GLM 事故）**：
   - 当回复因云端截断出现未闭合的 ```` ```javascript... ```` 时，`prose = text.replace(fence, '')` 不会删掉未闭合代码块，导致 `## 赛后发言` 把后面 6,700 字未闭合代码全都吞了进去；
   - 当模型在代码块后面追加自检文字（如 GLM 5.4 的 `**交付前发现一处笔误**...`）时，原逻辑先全局删掉所有闭合围栏再按 `^## ` 切段，导致代码块后面的文字被拼进了前面的 `## 赛后发言`（或其它末尾段落）！

## 具体修复要求
1. **精修 `server/iteration.ts` 中的 `extractResponse(text: string)`**：
   - **选块策略**：在所有匹配的 JS 围栏块（`javascript` / `js`，否则无语言标签围栏）中，**优先选取包含控制器入口特征（如 `function think` / `function step` / `function update`、`const|let|var think|step|update`、`export default`、`export function` 等，与 `src/sandbox/worker.ts` / `server/workerPool.ts` 支持的入口约定一致）的最后一个完整围栏块**；只有当没有任何代码块含显式控制器入口时，才退回到最后一个围栏块（保持对匿名箭头函数 `() => ({})` 及现有测试的完全兼容）。
   - **章节正文提取（杜绝代码污染）**：解析 `## 复盘与思考`、`## 战术笔记`、`## 赛后发言` 时，**先保留原文顺序再提取每个标题段，且每个章节内容严格在遇到下一个 `^## ` 标题或任意代码块围栏起始行（`^[ \t]*``` `，无论该围栏是否闭合）处截断！** 这样：
     - 未闭合的代码残稿绝不会混入 `speech` / `reflection` / `notes`；
     - 代码块之后出现的自检说明或额外补丁说明也绝不会拼进 `## 赛后发言`；
     - 注意检查现有单测里 `多围栏回复选最后一段完整 JS，复盘和笔记分别归档` 是否在 `## 复盘与思考` 和 `## 战术笔记` 之间有代码块——按“在下一个 `## ` 或围栏起始行截断”，每个章节正好干净拿到自己那段文字，且完全兼容现有所有测试！
2. **检查 `src/components/LiveArena.tsx` 与 `src/components/LiveStudio.tsx`**：
   - 刚才我在两处临时加了 `entry.text.split('```')[0].trim() || entry.text`，保持干净或提炼统一小辅助函数（顺便保证若历史档案有未清洗发言也能优雅显示）。
3. **检查 `server/workerPool.ts`（可选审慎确认）**：
   - 看一下 `function rayClear(x0, y0, x1, y1)` 为什么能过 `validateBotCode`——如果不想破坏“允许任意单个函数/箭头函数如 `function(){}` 的宽松沙盒精神”，就保持沙盒宽松、主要靠 `extractResponse` 优先认领标准入口块来防止把局部补丁盖掉完整 `think` 块（如确有更优方案可微调，但**严禁破坏既有 `兼容前端脚本入口` 测试用例**）。
4. **补充单元测试（`server/league.test.ts`）并全量验收**：
   - 新增测试用例覆盖：
     - 回复中先有完整 `function think(...)` 块、后面附自检文字和 `function rayClear(...)` 局部补丁块时，`extractResponse` 正确选中完整的 `think` 控制器，且 `speech` 不包含自检文字；
     - 回复末尾存在未闭合 ```` ```javascript ```` 残稿时，`speech` / `reflection` 不吞入未闭合代码。
   - 跑通以下三项命令并零失败汇报：
     1. `npm run typecheck:server`
     2. `npm run build`
     3. `node --import tsx --test server/league.test.ts`

请直接修改仓库文件并完成验收（无需提交 Git）。
