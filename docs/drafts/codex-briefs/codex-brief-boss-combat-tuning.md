# 任务简报：升级泰坦（`boss`）专属射速与移速倍率参数并同步前后端简报

## 背景与目标
在 1v12 泰坦讨伐实战中，原版泰坦仅加血量和 1.35× 伤害，冷却仍为 0.82s、移速仍为 105 px/s，导致 12 辆联军 20～35 秒内即可融化泰坦，泰坦数学上几乎无法获胜。现需在 `ModeConfig` 中为泰坦补齐专属**射击冷却倍率**和**移速倍率**，使 1v12 泰坦能通过参数调优与联军打成有来有回的拉锯战，同时保持对既有 `season-01` 存档的完全向后兼容。

## 精确改动要求

### 1. `src/engine/types.ts`
- 在 `modeDefaults` 中为泰坦新增两个参数（不改变已有字段名）：
  - `bossCooldownMultiplier: 0.6`（泰坦射击冷却倍率，如 0.6 表示冷却为 `rules.cooldown * 0.6`；若泰坦拾取极速道具，继续叠乘 `physics.rapidCooldownScale`）
  - `bossSpeedMultiplier: 1.12`（泰坦移动速度倍率，如 1.12 表示移速为 `rules.tankSpeed * 1.12`；泥地/加速带仍按原逻辑叠乘）
- 保持 `modeDefaults` 既有其它默认值不变（`bossHpMultiplier: 3.2`, `bossDamageMultiplier: 1.35`, `bossRadius: 24`, `bossShieldRegenSec: 14` 等，以免破坏面向 2～4 人自由沙盒的旧基线测试；13 车联赛专属大魔王数值由 `league/config.json` 配置）。

### 2. `src/engine/world.ts`
- 在 `drive(w, t, cmd, rules)` 中：
  - **泰坦移速**：`const bossSpeed = t.role === 'boss' ? (w.modeConfig.bossSpeedMultiplier ?? 1) : 1`，将 `speed` 乘以 `bossSpeed`；
  - **泰坦射击冷却**：开火设置 `t.cooldown` 时乘以 `const bossCooldown = t.role === 'boss' ? (w.modeConfig.bossCooldownMultiplier ?? 1) : 1`，即：
    `t.cooldown = rules.cooldown * bossCooldown * (t.rapid > 0 ? physics.rapidCooldownScale : 1)`。
  - 注意对缺省旧存档用 `?? 1` 兜底，保证任何不含这两个字段的旧 `modeConfig` 均不产生 `NaN`。

### 3. `server/telemetry.ts` & `src/sandbox/prompt.ts`
- 在 `server/telemetry.ts` 的 `upcomingBriefing`（`mode === 'boss'` 分支）中，把泰坦的实际面板完整写清：
  - 生命 `roundTo(r.maxHp * m.bossHpMultiplier)`
  - 伤害 `roundTo(r.damage * m.bossDamageMultiplier)`
  - 射击冷却 `roundTo(r.cooldown * (m.bossCooldownMultiplier ?? 1), 2)` 秒
  - 移速 `roundTo(r.tankSpeed * (m.bossSpeedMultiplier ?? 1))` px/s
  - 半径 `m.bossRadius`px、开局带盾、每 `m.bossShieldRegenSec` 秒补盾
- 在 `src/sandbox/prompt.ts` 的 `prompt` 默认说明句中也同步提一句泰坦的默认冷却/移速倍率，与 `modeDefaults` 保持一致。

### 4. `server/league.test.ts`
- 补充单元测试验证：
  1. `boss` 模式下泰坦开火后 `cooldown` 精确等于 `rules.cooldown * modeConfig.bossCooldownMultiplier`（且拾取 `rapid` 时再乘 `0.5`），联军保持 `rules.cooldown`；
  2. `boss` 模式下泰坦前进 1 帧的速度精确等于 `rules.tankSpeed * modeConfig.bossSpeedMultiplier`，联军保持 `rules.tankSpeed`；
  3. `upcomingBriefing` 在 `boss` 模式下清晰包含泰坦冷却与移速数值；
  4. 缺失这两个新字段的旧 `modeConfig`（如旧存档）回退为 `1` 不报错、不产生 `NaN`。

## 约束与验收
- 不要修改 `league/config.json`、`league/config.example.json` 和 `league/seasons/` 下任何文件（联赛参数由指挥官在本地压测后统一配置）。
- 完成后依次执行并确认全部通过：
  1. `npm run typecheck:server`
  2. `npm run build`
  3. `npm test`
