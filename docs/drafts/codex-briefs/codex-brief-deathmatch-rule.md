# 工单：升级为「真吃鸡判胜制 + 加速死斗缩圈」竞技规则（方案 A）

## 背景与痛点
在 `season-01` 第 1 轮 13 车混战（4 局）中，因为每局仅 75 秒且缩圈速度仅 6 px/s（打满 75 秒时安全区直径还剩 431px），4 局全部拖满时间且每局都剩 3~4 辆车存活，但系统仍把存活者里排第 1 的车记为「获胜（1 胜）」，导致高手只要苟满时间就能白嫖胜场，既不合理也不刺激。

现在请你一次性落地以下两项硬核规则改造，并跑通全部构建与单测验收：

### 1. 真·吃鸡判胜逻辑（仅清场唯一幸存才记胜）
- 修改 `src/engine/world.ts` 中的 `outcome(w, survival)`（以及受影响的文案/结算处）：
  - **常规模式（`ffa`、`ricochet`、`mutator`）**：
    - `sorted` 与 `compare` 排序规则保持不变（仍按存活优先，存活者比击杀、残血；阵亡者比存活时长），因此名次分与击杀分依然公平结算；
    - **胜者 `winners` 严格判定**：只有在场上**清场仅剩 1 支存活队伍 / 唯一存活车**（`live.length === 1`，或者在 `friendlyFire === false` 同模型组队下 `new Set(live.map(t => t.team)).size === 1`）且无并列争议时，才记为获胜（`winners` 包含该胜者）；
    - 如果打到 `maxTicks` 限时结束时**场上仍有多方（≥2 支队伍/车）存活**，**`winners` 必须为空 `[]`（本局无胜者，无人加 `wins`！）**；
    - 注意：如果 `bots.length === 1`（单车测试），不要破坏既有单测边界，按正常逻辑处理即可。
  - **其他两种特殊模式保持正确语义**：
    - **`koth`（山丘之王）**：达标提前胜或限时据点分最高（且不并列）者获胜；
    - **`boss`（泰坦讨伐）**：已有逻辑即“一方全灭才算另一方胜，限时双方仍在则平局无胜者”，保持不变。
- 检查调用 `outcome` 的各处（`server/headless.ts`、`src/game.ts`、`src/components/Settlement.tsx`、`src/components/LiveArena.tsx`、`src/components/ReplayPlayer.tsx`）：
  - 当常规模式限时结束且多车存活导致 `winners.length === 0` 时，战报与结算横幅准确显示「超时多车存活 · 本局平局（无胜者）」或「本局平局（未决出唯一幸存者）」，而不是误把某辆车标成胜者；
  - 结算表 / 联赛积分榜依然照常按 `sorted` 排名给名次分和击杀分（只是无人加 `wins`）。
- 同步更新 `server/telemetry.ts` 中的 `regularWin` / `scoring` 文本（以及 `src/sandbox/prompt.ts` 如有提及）：
  - 清楚写明：「常规模式只有清场成为最后唯一存活者才记 1 胜；若到时仍有多车存活则本局无胜者（不计胜场），仍按存活优先、击杀、剩余血量排序并结算名次分和击杀分。」让 13 位车手在《赛前规则简报》里明明白白看到新规则，主动进圈收割清场！

### 2. 加速死斗缩圈 + 90 秒单局上限（靠物理逼出真决战）
- 更新 `league/config.json` 与 `league/config.example.json`（确认不破坏 `league.test.ts` 里对 `config.example.json` 的既有断言，若有涉及同步更新）：
  - `maxTicks`: `5400`（90 秒）
  - `modeConfig`: 增加/更新 `"zoneShrinkRate": 10`, `"zoneDamagePerSec": 14`（保留已有的 `"bossHpMultiplier": 6.5, "bossShieldRegenSec": 8`）；
  - 算术核验：初始半径 `665.7px`，以 `10 px/s` 缩圈在第 **61.1 秒**即收紧至 `55px` 极限死斗小圈（直径仅 110px），留下整整 ~29 秒圈心绝死团战 + 每秒 `14` 点无视护盾圈伤，绝不给多车和平绕圈的空间！
- 核查 `server/telemetry.ts` 的 `zoneBrief(m, maxTicks)`：
  - 当 `zoneShrinkRate = 10`、`maxTicks = 5400`（90 秒）时，简报能精确算出「开局约 61.1 秒缩至最低半径 55px，打满时半径 55px，圈外每秒扣 14 血且无视护盾」。

### 3. 单元测试与全量验证
- 更新 `server/league.test.ts` 中受新规则或 `config.example.json` 影响的断言；
- 新增针对性单测覆盖：
  1. 常规模式打到 `maxTicks` 仍有多车存活时，`outcome().winners` 为空、无人记胜（`wins === 0`），但名次分与击杀分按存活/击杀/血量正常结算；
  2. 常规模式淘汰所有对手仅剩最后 1 车时，正常记 `1 胜`；
  3. `koth` 限时按据点分唯一领先判胜与 `boss` 限时双存平局不受影响；
  4. `zoneBrief` 在 `zoneShrinkRate=10, maxTicks=5400` 时正确显示 `55px` 下限而非负数。
- 运行并确保全部通过：
  1. `npm run typecheck:server`
  2. `npm run build`
  3. `node --import tsx --test server/league.test.ts`

请直接修改仓库文件并完成全量验收（无需提交 Git）。
