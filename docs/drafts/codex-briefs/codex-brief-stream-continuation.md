# 工单：修复 `server/adapters/stream.ts` 多轮自动续写时末轮 `result` 丢弃前半截正文的 Bug

## 背景与根因
在 `season-01` 第 2 轮复盘中，`GLM 5.4` 通过 `codebuddy --output-format stream-json` 输出超长代码时触顶自身 `32K` 输出上限，`codebuddy` CLI 内部自动发起了续写（`num_turns: 6`）：
- 第 1 段 `assistant` 消息输出了完整回复与代码前半截（`17,880` 字，包含开头 ```` ```javascript ```` 与 `function think(...)`）；
- 第 2 段 `assistant` 消息无缝续写了代码后半截（`8,176` 字，以 ```` ``` ```` 闭合）；
- 但 `codebuddy` 最后发出的 `{"type":"result", "result": "..."}` 事件里，`result` 字段**只包含最后一次续写的后半截（`8,176` 字）**！

而在 `server/adapters/stream.ts` 第 132 行：
```ts
const responseText = final || response || textDelta || plain.join('\n')
```
由于 `final` 非空，它直接丢弃了前面已经完整拼接好的 `response`（或 `textDelta`），导致 `extractResponse` 拿到半截代码找不到开头围栏而误判 `GLM 5.4` 没有完整控制器并强制回退！

## 修复要求（最小高内聚改动）
1. **修改 `server/adapters/stream.ts`**：
   - 在 `parseStream` 中处理 `responseText` 与 `emit`：
     - 当 `response`（各 `assistant` 消息块依次拼接）比 `final` 更长，且 `final` 只是 `response` 的末尾一段（例如 `response.trimEnd().endsWith(final.trim())` 或多轮 `assistant` 文本已经累积了前缀且末尾正是 `final`）时，**必须优先保留完整拼接的 `response` 而不是被末轮 `final` 截断**！
     - 同理检查 `textDelta`（当某些 CLI 仅走增量流 + 末轮 `result` 时，如果 `textDelta` 明显长于并包含结尾 `final`，也不能被末轮 `final` 截断）；
     - 特别注意 `codebuddy` 续写时，第 1 段 `assistant` 文本与第 2 段 `assistant` 文本在 `collect(block, false)` 中是直接 `response += text` 拼接的——**不要**在两段之间强插换行符（因为 `GLM 5.4` 续写可能正好从一行代码中间接续，例如前半截停在 `for (let dr = -`、后半截紧接 `1; dc++)`，直接拼接才能还原合法语法！）；
     - 同时确保常规单轮场景（例如 `agy` / `codex` / `doubao` 单轮输出，`result` 即完整回复或略有不同的最终规范文本）完全不受影响，所有现有 61 项单测继续全绿！
   - 核查 `lineStream` 增量推送是否会在多轮 `result` 回显时重复拼接：
     - 因为 `sent.text` 已累积了第 1 段 + 第 2 段，`sent.text.endsWith(text)` 已能跳过末轮 `result` 的重复回显，请一并核查并在测试中覆盖。
2. **补充回归单测（`server/league.test.ts`）**：
   - 新增单测模拟 `codebuddy` 多轮自动续写（`assistant` #1 输出 `## 复盘与思考` + `## 赛后发言` + ```` ```javascript ```` 前半截代码恰好断在表达式中间，`assistant` #2 无缝续写后半截并闭合 ```` ``` ````，最后 `type: "result"` 的 `result` 仅含后半截）：
     - 验证 `parseStream` 返回的 `responseText` 完整保留前后两段无缝拼接；
     - 验证 `extractResponse(parsed.responseText)` 能准确抽出完整可编译的 `code` 以及 `reflection` 和 `speech`；
     - 验证 `lineStream` 流式增量推送不重复回显也不丢前半截。
3. **全量验收（必须全部通过，无需提交 Git）**：
   - `npm run typecheck:server`
   - `npm run build`
   - `node --import tsx --test server/league.test.ts`
