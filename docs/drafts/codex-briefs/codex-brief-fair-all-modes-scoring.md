# 任务简报：升级泰坦讨伐及全模式公平计分与赛前规则简报

## 目标
修正泰坦讨伐（`boss`）现行计分的角色分值池失衡（原规则泰坦 1v12 战败也能刷 24 分、清场拿 60 分，且联军 0 伤害划水能反超前排高伤阵亡者），并同步堵住 `koth`（山丘之王）与 `mutator`（变血量突变）的计分公平性漏洞，确保全模式单局分值量级统一、前后端与《赛前规则简报》单一真相源完全一致，且对已归档的 R1～R3（`maxHp=100` 的 `ffa`/`ricochet`）结果逐分零差异。

## 精确改动要求

### 1. `src/engine/world.ts`（单一计分真相源）
1. **导出新增计分常量**：
   - `bossKillPoints = 1`（原通用 3）
   - `bossDamagePointsPer100 = 0.5`（原通用 1）
   - `bossWinPoints = 12`（保持 12）
   - `hunterKillPoints = 3`
   - `hunterDamagePointsPer100 = 2`
   - `hunterWinPoints = 4`
   - `hunterSurviveBonus = 1`（原为 2）
   - `hillPointsPer25 = 1`（山丘之王每 25 点据点分 +1 分，满 100 分 +4 分）
2. **修复 `outcome(w, survival, rules?, damageDealt?)`**：
   - 给 `outcome` 增加可选的第四个参数 `damageDealt?: (tank: Tank) => number`（保持向后兼容，不传时按原有最小逻辑回退）。
   - **`boss` 联军有效参战门槛**：当 `w.mode === 'boss'` 且联军获胜（`winningTeam === 'hunters'`）时，若传入了 `damageDealt`，仅本局对敌方造成有效伤害（`damageDealt(t) > 0`）或完成击杀（`t.kills > 0`）的联军成员进入 `winners`（0 伤害纯划水车不进 `winners`，也不排在有效参战联军之前）；且在 `boss` 的 `compare` 排序中，同为胜者或同为非胜者时，若传入 `damageDealt`，优先按胜者身份、再按击杀/伤害贡献排序（避免 0 伤害苟活排在前排高伤阵亡前面）。
   - **`koth` 提前清场判胜修复**：当 `w.mode === 'koth'` 时，若尚无人达到 `w.hill.targetScore`（`!hillWon(w)`），且场上仅存唯一存活方（`live.length > 0 && teams === 1`），则判定该唯一存活方为胜者（`winners = live`），并在 `compare` 中将胜者排在首位，禁止「已阵亡但据点分更高的对手反杀拿胜」。若无人清场（多人存活或全灭，或有人达标），保持按 `hillScore` 唯一领先者胜、并列平局。
3. **升级 `placements(w, result, damageDealt?, rules?)`**：
   - 增加可选第四参数 `rules?: SandboxRules`（默认按 `baseHp = rules?.maxHp ?? 100`）。
   - **`boss` 模式计分**：
     - 泰坦（`tank.role === 'boss'`）：`bonus = winners.includes(tank) ? bossWinPoints : 0`；`raw = bonus + tank.kills * bossKillPoints + damage / 100 * bossDamagePointsPer100`。
     - 联军（`tank.role === 'hunter'`）：有效参战判定为 `const active = damageDealt ? (damage > 0 || tank.kills > 0) : true`；仅当 `winners.includes(tank) && active` 时获得 `bonus = hunterWinPoints + (tank.hp > 0 ? hunterSurviveBonus : 0)`，否则 `bonus = 0`；`raw = bonus + tank.kills * hunterKillPoints + damage / 100 * hunterDamagePointsPer100`。
   - **`koth` 模式计分**：在常规名次分 + 战斗分基础上，额外加上据点贡献分 `tank.hillScore / 25 * hillPointsPer25`。
   - **非 `boss` 模式伤害分按标准满血归一化**：`const hpUnit = Math.max(1, rules?.maxHp ?? 100)`，伤害分为 `damage / hpUnit * damagePointsPer100`（当 `maxHp = 100` 时与 `damage / 100 * 1` 数学完全一致；当 `mutator` 出现「重甲近战」`maxHp = 210` 时每打空 1 管基础血量固定 +1 分，防止血量膨胀扭曲分值）。

### 2. 调用点与前后端规则文案同步
- **`server/headless.ts`**：`standings()` 调用 `outcome(w, survival, rules, damageDealt)` 和 `placements(w, result, damageDealt, rules)`，确保 `winnerBotIds` 与 `finishTank(..., won)` 同步排除 `boss` 模式下 0 伤害纯划水联军。
- **`src/game.ts`**：`finishRound()` 先构造 `damageDealt`，同样传给 `outcome(w, ..., this.rules, damageDealt)` 与 `placements(w, result, damageDealt, this.rules)`，保证网页实时直播/自由沙盒与后端无头仿真 100% 同源。
- **`src/sandbox/prompt.ts` & `server/telemetry.ts`**：
  - 由 `world.ts` 导出的常量拼装 `bossWin`、`hillPoints`、`rankPoints` 与 `upcomingBriefing`：
    - `bossWin` 明确写清：泰坦每击杀 `+1` 分、每 100 有效伤害 `+0.5` 分、清场胜另加 `+12` 分；联军击毁泰坦最后一击 `+3` 分、对泰坦每 100 有效伤害 `+2` 分，击毁泰坦时造成过有效伤害（或击杀）的参战联军共享胜利各加 `+4` 分、存活再加 `+1` 分，0 伤害纯划水车不享胜利与加分；超时双方仍在或同归于尽平局仅算击杀与伤害分。
    - `koth` 说明写清：沿用常规名次与战斗计分，并额外按每 25 点据点分 `+1` 分计据点贡献分；先达目标分或提前清场唯一存活方获胜。
    - `mutator` / 常规伤害分说明：标准 100 血下每 100 有效伤害 `+1` 分（若模式调整了基础生命值 `rules.maxHp`，按每造成 1 倍 `rules.maxHp` 有效伤害 `+1` 分归一化）。
- 搜索全仓 `src/` 与 `server/` 中所有提及旧泰坦分值（如「存活者再加 2 分」「每击杀 +3 分」用于泰坦等）的 UI/文案，若有硬编码一并同步，没有就不动无关文件。

### 3. 测试覆盖（`server/league.test.ts`）
补充或更新单元测试验证：
1. `boss` 泰坦清场胜（12 杀 + 1200 伤 → 30 分）、泰坦战败（6 杀 + 600 伤 → 9 分）、联军胜时主 C（250 伤 + 1 杀 + 存活 → 13 分）、前排阵亡（150 伤 + 阵亡 → 7 分）、0 伤害纯划水存活联军（`0` 分且不在 `winners` 中）、平局仅算各自角色战斗分；
2. `koth` 提前清场唯一存活方（即使据点分低于已阵亡对手）正确判胜，且据点分按每 25 分 +1 计入总分；
3. `mutator` 高基础血量（`maxHp=210`）下造成 210 伤得 1 分伤害分，标准 `maxHp=100` 下与原方案一分值逐位一致；
4. 赛前规则简报文本包含最新 `boss` 与 `koth` 计分细则。

## 验收标准
完成后依次跑通并确认零报错：
1. `npm run typecheck:server`
2. `npm run build`
3. `npm test`
不要触碰 `league/seasons/season-01/` 下任何既有赛事归档文件。
