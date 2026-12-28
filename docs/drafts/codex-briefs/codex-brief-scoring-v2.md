# 工单：升级竞技计分系统为「职业吃鸡方案 1（阶梯名次分 + 3 分/杀 + 伤害折算分）」

## 背景与目标
在 13 车大混战中，原有线性名次分（0～13 分）跨度过大而击杀仅 1 分、伤害不算分，导致“仅 1 杀、输出 142 血靠晚死几秒”的车手总分反而压过“5 杀、输出 444 血”的进攻型车手。

现在请你用最小高内聚改动，把全站计分公式（引擎、无头联赛、浏览器沙盒、赛前规则简报与单元测试）统一升级为 **方案 1（职业吃鸡赛制）** 并通过全部构建与单测（无需提交 Git）。

---

## 一、统一核心计分公式（`src/engine/world.ts`）

导出清晰的计分常量并在 `placements(w, result, damageDealt?)` 中统一实现：
- `export const placementLadder = [12, 8, 6, 4, 3, 2, 1, 1] as const`
- `export const noWinnerTopPoints = 9`
- `export const killPoints = 3`
- `export const damagePointsPer100 = 1`
- `export const bossWinPoints = 12`
- `export const hunterWinPoints = 4`
- `export const hunterSurviveBonus = 2`

具体计算规则（所有模式单局分统一保留至多 2 位小数，如 `Number(raw.toFixed(2))`）：
1. **常规模式（`ffa`、`ricochet`、`mutator`）与 `koth`（山丘之王）**：
   - **名次分阶梯**：
     - 第 1 名：若独占第 1 且为真胜者（`i === 0 && end === 1 && winners.includes(sorted[0])`）得 **12 分**；若超时无胜者或首名并列无胜者，第 1 位置基准为 **9 分**（无吃鸡加分）；
     - 第 2 名 **8 分**、第 3 名 **6 分**、第 4 名 **4 分**、第 5 名 **3 分**、第 6 名 **2 分**、第 7～8 名 **1 分**、第 9 名及以后 **0 分**；
     - **小局末名归零规则**：多车局中（`sorted.length > 1`）最后一名位置（`pos === sorted.length - 1`）名次分固定为 **0 分**（13 车局第 9～13 名本就是 0；2 车局第 1 名 12/9、第 2 名 0；4 车局 12/8/6/0，保证任意人数局末名都不白拿名次分）；
     - **并列平分**：若第 `i .. end-1` 名并列，平分这些位置对应的名次分之和。
   - **击杀分**：`tank.kills * 3`（每击杀 +3 分）。
   - **有效伤害分**：`Math.max(0, damageDealt?.(tank) ?? 0) / 100 * damagePointsPer100`（每造成 100 点有效伤害 +1 分，仅计对敌方炮弹真实掉血，护盾吸收 0 伤和毒圈伤不计）。
   - 单局总分 = `名次分 + 击杀分 + 有效伤害分`（精确四舍五入至 2 位小数）。
2. **`boss`（泰坦讨伐）模式**：
   - 同样计入 **击杀分（每杀 +3 分）+ 有效伤害分（每 100 伤害 +1 分）**；
   - 胜负团队奖励：
     - 泰坦消灭全联军胜出：泰坦另加 **12 分**；
     - 联军击毁泰坦共享胜利：全体联军各加 **4 分**，存活联军再加 **2 分**；
     - 超时双方仍在或全灭平局：无胜负奖励，只算击杀分与有效伤害分。

---

## 二、无头联赛与浏览器沙盒全链路接入

1. **`server/telemetry.ts` & `server/headless.ts` & `server/types.ts`**：
   - `Telemetry.track()` 中为每辆车记录单局有效输出伤害 `matchDamageDealt`（仅在 `hit(t, damage, b)` 有 `b` 且 `b.botId !== t.botId` 时累加 `damage`），暴露给 `headless.ts`；
   - `standings(w, survival, rules?, damageDealt?)` 把 `damageDealt` 传给 `placements()`，并在 `MatchSummary['standings']` 每行记录 `damageDealt: roundTo(damageDealt?.(t) ?? 0)`（类型设为可选 `damageDealt?: number` 保持旧录像兼容）；
   - 更新 `rankPoints`、`bossWin`、`scoring` 文本，在《赛前规则简报》里清楚写明：
     - 常规/山丘名次分阶梯：`吃鸡第 1 名 12 分（超时无胜者首名 9 分），第 2～8 名依次 8/6/4/3/2/1/1 分，第 9 名及末名 0 分，并列平分；每击杀 +3 分；每造成 100 点有效伤害 +1 分`；
     - 泰坦讨伐：`每击杀 +3 分、每 100 有效伤害 +1 分；泰坦清场胜另加 12 分；联军击毁泰坦全员共享胜利各加 4 分，存活者再加 2 分；平局只算击杀与伤害分`。
2. **`src/sandbox/prompt.ts`**：
   - 同步更新积分与胜负简述，确保网页与联赛一致。
3. **`src/game.ts` & `src/components/Settlement.tsx`**：
   - `src/game.ts` `finishRound()` 调用 `placements(w, result, t => this.tracker.get(t.botId)?.damage ?? 0)`，将本局真实输出伤害纳入积分计算；
   - `Settlement.tsx` 的说明文案（如“总积分 = 名次分 + 击杀分 + 伤害分”）同步更新，并保留最多 2 位小数清爽展示（如 `+25.4` 或整数不带 `.00`）。

---

## 三、测试与验收

1. 同步更新 `server/league.test.ts` 中涉及旧名次分/击杀分数值的断言；
2. 新增针对性单测验证方案 1：
   - 13 车单局中，高击杀高输出车手（如第 6 名 + 3 杀 + 300 伤 = `2 + 9 + 3 = 14` 分）稳压零杀低伤多苟 1 名的车手（第 5 名 + 0 杀 + 50 伤 = `3 + 0 + 0.5 = 3.5` 分）；
   - 常规模式吃鸡首名 12 分 vs 超时无胜者首名 9 分，末名（及第 9～13 名）0 名次分，并列平分；
   - 泰坦讨伐模式下击杀 +3、每 100 伤 +1、泰坦胜 +12、联军胜 +4/+2（存活）与网页端 `Game` 结算完全一致；
   - `upcomingBriefing` 简报准确告知新版 12/8/6/4/3/2/1/1、3 分/杀、每 100 伤 1 分规则。
3. 运行并确保 100% 通过：
   - `npm run typecheck:server`
   - `npm run build`
   - `node --import tsx --test server/league.test.ts`
