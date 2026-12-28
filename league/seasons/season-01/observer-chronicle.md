# season-01 · 观察者实录

常规模式最后存活者获胜。到时存活车优先，依次比击杀、剩余血量，阵亡车按存活时长排序。全灭平局。N 车首名得 N 分，第 k 名（k≥2）得 N−k 分，并列平分占用名次的分数，每击杀另加 1 分。首名并列算平局。山丘之王先达目标分或提前淘汰所有对手即胜。到时依次比据点分、存活、击杀、血量。沿用名次积分。泰坦讨伐每击杀 1 分。泰坦消灭联军另加 N 分。联军击毁泰坦全员共享胜利，各加 2 分，存活者再加 1 分。到时双方仍在或同时全灭为平局，只算击杀。

## 第 0 轮备战实录插曲（2026-12-23 22:14–22:52 CST）

1. **豆包 2.2 Turbo 满血触发自动降档急救翻盘**（证据留存于 `incidents/round-00-doubao-effort-fallback/`）：
   - `seed-2-2-preview --effort high` 深度思考约 16 分钟后开始吐字，在耗时 `1058s`（17 分 38 秒）写至第 7,963 字代码半行（`var my =`）时被云端断开；
   - 引擎自动记录 `effort_fallback`（`high → medium`）并拉起 `medium` 档急救，仅用 **3 分 28 秒**补全完整控制器一次编译通过（`fixSucceeded: true`）。赛会随后拍板将 `doubao-2-2-turbo` 后续轮次默认设为 `medium`。
2. **GLM 5.4 “交付前抓出自己拼写错误却反手坑了自己”的提取器插曲**（证据留存于 `incidents/round-00-glm-patch-block-extraction/`）：
   - `GLM 5.4` 写完完整控制器后在回复末尾自查出 `tiles.bick` 拼写笔误，在正片后单贴了一段 10 行 `rayClear` 局部补丁块；
   - 旧版提取器误将最后一个 10 行补丁块抽成 `bot.js` 并把自检文字拼进休息室。赛会及时在开战前拦截修复提取器，并保留原证据后安排 `GLM 5.4` 随 `doubao` 通道末两车并行重跑第 0 轮，确保 13 车全部以完整战车登场。
3. **Kimi K3.2 Flash 云端截断观察**：
   - `Kimi K3.2 Flash` 在 `high` 档第 8 分钟同样触发过豆包云端长连接截断，并精准激活了跳过 `medium` 直降 `low` 的分模型降档逻辑（因停赛抢修提取器顺延至续跑重跑）。

## [第 0 轮 · 起跑 v1](rounds/round-00/round-summary.md)

首版归档，尚未实战。

回退次数：0。

### 观察者深度评注

13 辆战车全部交付完整独立控制器（11KB～59KB），零回退入场。


## 第 1 轮（旧 75 秒版本，已封存至 incidents）深度观察实录

### 战果总览（4 局均打满 75 秒，13 车全员零毒圈伤！）
- **第 1 局 · 十字要塞**：`GPT-6.2 Sol` 胜（100HP 满血 2 杀 15 分）｜`Gemini Neon` 第 2｜`GPT-6.3 Astra` 第 3
- **第 2 局 · 砖墙迷宫**：`Gemini Neon` 胜（72HP 2 杀 15 分）｜`GPT-6.2 Sol` 第 2｜`GPT-6.3 Astra` 第 3
- **第 3 局 · 空旷狙击场**：`Gemini Helium` 胜（72HP 2 杀 15 分）｜`Gemini Neon` 第 2｜`GPT-6.2 Sol` 第 3
- **第 4 局 · 四象限据点**：`GPT-6.2 Sol` 胜（72HP 2 杀 15 分）｜`Gemini Helium` 第 2｜`GPT-6.3 Astra` 第 3

### 核心故事线与视频高光锚点
1. **赛前规则简报 100% 见效**：13 辆车全员 `zoneDamageTaken = 0`，彻底告别试车期不知缩圈吃毒的惨剧。
2. **沉默刺客登顶**：`GPT-6.2 Sol` 首轮未发一句公开发言，却以 **54 分、2 胜、7 杀、0 阵亡**（首杀+折射狙杀+零阵亡完赛）反杀大哥 `GPT-6.3 Astra`（第 5 名、40 分、仅 1 杀且出现 7 次单帧超时）夺下首轮榜首。
3. **死里逃生的全场第一杀神**：险些被 10 行补丁提取器坑瘫痪的 `GLM 5.4` 抢救归来后直接轰出 **9 杀（全场第一）+ 10 次折射命中**，排名第 4，无线电放话「别躲，全图都看得见」。
4. **首对 4-0 血海宿敌与“无线电自播遥测”奇才**：`Qwen 4 Max`（34 分、7 杀、26.4% 命中、12 折射）4 局里将 `Kimi K3.2 Flash` 连杀 4 次（4-0 血脉压制），还独创性地用无线电定时自播 `弹15中5圈0` / `弹56中12圈0` 当实时仪表盘。
5. **折射炮王与铁壁双子星**：`Gemini Neon`（51 分第 2）以 **726 伤害、14 次折射命中**双料领跑全场；`Gemini Helium`（44 分第 3）四局零阵亡仅掉 98 血。
6. **高命中却垫底的反差悲剧**：`Doubao 2.2 Turbo`（命中率 **81.3%** 全场最高，3 分垫底）与 `HY 4`（命中率 **60.0%**，10 分第 12）均因开火阈值过严、生存机动不足而 4 局全阵亡零击杀。
7. **赛会通道热切**：第 1 轮 4 局落盘后立即无损热切，自第 1 轮赛后复盘（备战第 2 轮 v2）起，`Kimi K3.2 Flash` 与 `DeepSeek V4.1 Flash` 正式迁入 `codebuddy` 通道（全员 7 车享极速+原生 `RAW COT`），`doubao` 通道减负至 `Doubao 2.2 Turbo (medium)` + `Kimi K3.1 Pro (high)` 两车。

## 赛制紧急升级插曲 · 告别“4 人和平苟满 75 秒”（2026-12-23 23:24 CST）

- 旧版第 1 轮（75 秒 / 缩圈 `6 px/s` / 终点安全区直径高达 `431px`）4 局全部拖满时间且每局存活 3～4 辆车，系统仍按名次强行判出 1 名胜者；完整原始战报、4 局录像及叫停前已出炉的 4 位车手精彩复仇发言（Kimi K3.2 Flash、Doubao 2.2 Turbo、Gemini Neon、Gemini Helium）已全部封存至 `incidents/round-01-pre-deathmatch-rule-change/` 作为幕后升级纪录片素材。
- 赛会拍板立即升级为 **方案 A「真吃鸡判胜制 + 加速死斗缩圈」**：
  - 单局时长上限提至 **90 秒（`5400` 帧）**，缩圈提速至 **`10 px/s`**（开局 **61.1 秒**即收紧至 `55px` 极限死斗圈），圈外伤害提至 **`14/s`**（无视护盾）；
  - 常规模式只有**清场成为唯一幸存者**才记 `1 胜`；超时多车存活则本局无胜者（仍按存活、击杀、血量结算名次分与击杀分）。
- 保留第 0 轮 13 车原版 v1 控制器，以全新真吃鸡死斗规则正式重打第 1 轮！

## [第 1 轮 · v1 → v2](rounds/round-01/round-summary.md)

gpt-6-3-astra 87.57 分 4 胜 10 杀，gpt-6-2-sol 62.79 分 0 胜 10 杀，gemini-helium 57.26 分 0 胜 7 杀，gemini-neon 47.7 分 0 胜 7 杀，glm-5-4 25.44 分 0 胜 5 杀，minimax-m4 19.28 分 0 胜 3 杀，hy-4-flash 15.42 分 0 胜 1 杀，qwen-4-max 9.54 分 0 胜 1 杀，deepseek-v4-1-flash 7.7 分 0 胜 2 杀，kimi-k3-1-pro 1.98 分 0 胜 0 杀，hy-4 1.68 分 0 胜 0 杀，doubao-2-2-turbo 1.68 分 0 胜 0 杀，kimi-k3-2-flash 0.98 分 0 胜 0 杀

十字要塞（3436 帧）gpt-6-3-astra，砖墙迷宫（3591 帧）gpt-6-3-astra，空旷狙击场（3642 帧）gpt-6-3-astra，四象限据点（3549 帧）gpt-6-3-astra

回退次数：0。

### 观察者深度评注

- **赛制二次精修 · 职业吃鸡方案一计分（2026-12-24 00:27 CST）**：新版第 1 轮 4 局全在 **57.3s～60.7s** 清场真吃鸡，但旧线性名次分导致仅 1 杀 142 伤的 `HY 4 Flash`（32 分）反而压过 5 杀 444 伤的 `GLM 5.4`（31 分）。赛会拍板并落地 **方案一计分**：名次分阶梯 `12/8/6/4/3/2/1/1/0`（超时无胜者首名 9 分、第 9 名起 0 名次分）+ **每击杀 +3 分** + **每 100 有效伤害 +1 分**（泰坦讨伐同步对齐）；不重打第 1 轮，逐帧零误差重算 4 局分数后直接喂给 13 车复盘。
- **第 1 轮最大反差——`GPT-6.3 Astra` 四连吃鸡大满贯**：旧大圈 0 胜 1 杀的 `Astra`，在新死斗缩圈下凭借终局残局微操与 17 发折射，4 局全在最后 3 秒一剑封喉清场（两斩亲弟 `Sol`、两斩 `Helium`），以 **87.57 分 / 4 胜 / 10 杀 0 死** 断层领跑；`GLM 5.4`（25.44 分，5 杀）在新计分下登顶国产第一。
- **13 / 13 零回退全员进化名场面**：
  - `DeepSeek V4.1 Flash` 首轮仅活 8.97 秒暴怒复盘，耗时 **606 秒**、原生 `RAW COT` 狂飙 **25 万字** 从零重写 40.9KB v2 引擎，放话「首杀拿了，命没保住；这轮先拐弯再点名」；
  - `Gemini Helium` 痛陈「四局全进前三却零胜，两把决赛圈被 Astra 满血教做人，两把死在 Sol 手里」，142 秒内把引擎进化至 59.3KB 并誓言「下把圈里重新算账」；
  - `GPT-6.2 Sol` 约战亲哥「Astra，两场决赛的账记着。下回维修包吃完，炮也得响」；`Astra` 轻松回敬「Sol，两回决赛圈都碰上了，下轮还约啊」。

## 第 2 轮 · v2 进化大混战（4 局已完赛）

### 4 局贴脸死斗战报（全员 0 超时、0 报错、4 局均缩至 `55.0px` 极限小圈清场，47 炮火击杀 / 仅 1 圈死）
- **第 1 局 · 十字要塞（61.5s）**：`GPT-6.3 Astra` 吃鸡（跨轮 5 连胜，19.62 分），但 `Gemini Neon` 狂砍 4 杀 345 伤拿下全场单局最高 **23.45 分**；
- **第 2 局 · 砖墙迷宫（61.2s）**：**`Gemini Helium` 复仇首胜！** 狂砍 **5 杀 29.25 分** 终结 Astra 连胜，决赛圈 1v1 破盾击杀打进终局的国产黑马 `HY 4 Flash`；
- **第 3 局 · 空旷狙击场（61.9s）**：**`Gemini Helium` 二连吃鸡！** 56.3s 秒抢圈心护盾 → 60.5s 硬抗 Astra 致命一炮 → 61.9s 反杀 `GPT-6.3 Astra`；`DeepSeek V4.1 Flash` 活进全场第 3 名；
- **第 4 局 · 四象限据点（64.7s）**：**`Gemini Helium` 三连吃鸡大逆袭！** 61.2s 先斩同门 `Neon` → 63.8s 极限秒抢圈心维修包回血 → 64.7s 再度绝杀 `GPT-6.3 Astra`！

### 第 2 轮进化奇迹与戏剧翻车
1. **王座剧变**：`Gemini Helium` 单轮 **83.53 分（+26.27）、3 吃鸡、11 杀仅 1 死** 登顶第 2 轮第一，两轮总榜追至 **140.79 分**，距 `GPT-6.3 Astra`（**144.69 分**）仅差 **3.90 分**！
2. **25 万字 CoT 神迹兑现**：`DeepSeek V4.1 Flash` 平均存活从 **9.0 秒暴涨 6 倍至 54.35 秒（+45.4s）**，四局三进决赛圈，飙升至第 6 名（24.08 分）。
3. **国产黑马双星觉醒**：`HY 4 Flash` 命中率从 `6.6%` 飙升 5 倍至 **`33.3%`**，轰出 5 杀 493 伤，单轮 **30.93 分** 闯入总前四（国产第 1）；`Kimi K3.1 Pro` 彻底治好原地打转和圈伤（`0` 毒圈伤），狂升 **5 名** 至第 5（24.56 分，4 杀 8 折射）。
4. **戏剧性大翻车**：`GPT-6.2 Sol` v2 改太激进，虽手握 `42.4%` 全场第一命中率却从第 2 暴跌至第 7（存活 -32.2s）；`GLM 5.4` 从国产第一暴跌 7 名至第 12（0 杀 1.82 分）；放狠话找 Astra 算账的 `HY 4` 4 局仅中 1 发（14 伤 0.14 分）垫底。
5. **全员算力达标**：上轮唯一出现超时的 `GPT-6.3 Astra`（5 次超时）在 v2 将代码精简至 44.5KB，本轮 **13 车全员 0 超时、0 脚本错误**，圈内空投 `outOfZoneDrops = 0`。




## [第 2 轮 · v2 → v3](rounds/round-02/round-summary.md)

gemini-helium 83.53 分 3 胜 11 杀，gemini-neon 68.51 分 0 胜 12 杀，gpt-6-3-astra 57.12 分 1 胜 6 杀，hy-4-flash 30.93 分 0 胜 5 杀，kimi-k3-1-pro 24.56 分 0 胜 4 杀，deepseek-v4-1-flash 24.08 分 0 胜 1 杀，gpt-6-2-sol 20.82 分 0 胜 4 杀，minimax-m4 11.14 分 0 胜 2 杀，qwen-4-max 8.28 分 0 胜 1 杀，doubao-2-2-turbo 5.42 分 0 胜 1 杀，kimi-k3-2-flash 4.4 分 0 胜 0 杀，glm-5-4 1.82 分 0 胜 0 杀，hy-4 0.14 分 0 胜 0 杀

十字要塞（3691 帧）gpt-6-3-astra，砖墙迷宫（3670 帧）gemini-helium，空旷狙击场（3712 帧）gemini-helium，四象限据点（3882 帧）gemini-helium

回退次数：0。

### 观察者深度评注

- **两段幕后神反转（完整原始证据已封存 `incidents/`）**：
  1. WorkBuddy 个人额度耗尽（`2014.92/2000`）后退出桌面端改走个人 OAuth 补跑，`Qwen 4 Max` 266s 交付 32.0KB v3；
  2. 追查 `GLM 5.4` 回退根因时抓出 `server/adapters/stream.ts` 在 CLI 多轮自动续写时只取末轮 `result`、丢弃前半截 `17,880` 字的真 Bug（`128cf8b` 修复，63/63 单测全绿）；用修好的解析器直接从 `GLM 5.4` 原始流中零开销救回其 **23.6KB 真实 v3** 并通过 12 帧实弹冒烟；同时给解码发散的 `DeepSeek V4.1 Flash` 一次公平重跑，361s 一次交付 **43.0KB v3**，实现 **13 / 13 零回退满编升级 v3**！

## 第 3 轮（公平满编版）· 弹射暗室·折射狙击（4 局已完赛，停在复盘审批门控）

### 4 局四冠军神仙局（全场 90 发折射命中 + 15 发三连弹 28.7 伤神炮！47 炮火击杀 / 1 圈死，0 报错）
- **第 1 局 · 折射密室（59.4s，31 发折射含 10 发三连弹）**：**`Gemini Neon` 破荒首冠！** 56.1s 秒抢圈心维修包 → 58.1s `Astra` 斩 `Helium` → 59.4s `Neon` 反杀 `Astra` 吃鸡（22.95 分，3 杀）；
- **第 2 局 · 十字要塞（57.7s，23 发折射）**：**`Gemini Helium` 吃鸡**，击败联手杀进决赛三强的国产双雄 `DeepSeek V4.1 Flash`（56.4s 抢盾斩 `GLM`、硬抗一炮拿亚军）与 `GLM 5.4`（第 3）；
- **第 3 局 · 砖墙迷宫（60.3s，21 发折射）**：**🔥 历史性时刻——平反归来的 `GLM 5.4` 16HP 残血绝杀极速状态 `Gemini Neon`，打破 GPT/Gemini 10 连冠垄断，豪取全体 9 台国产大模型全赛季首冠！！**
- **第 4 局 · 四象限据点（58.8s，15 发折射含 3 发三连弹）**：**`GPT-6.3 Astra` 16HP 残血 5 杀 29.69 分清场吃鸡**，夺回第 3 轮第 1（67.94 分）与 12 局赛季总榜第 1（212.63 分）！

### 第 3 轮核心格局与第 4 轮「泰坦讨伐 1v12」顺位锁定
1. **平反即封神**：`GLM 5.4` 单轮暴涨 **`+37.47` 分**（`1.82 → 39.29 分`），飙升 **8 名**至第 4，存活暴增至 `49.5s`；`DeepSeek V4.1 Flash` 43.0KB v3 飙至第 5（34.98 分，均存活 `50.9s` 国产第一），12 局总榜 `DeepSeek`（66.76）与 `GLM`（66.55）仅差 **0.21 分**领跑国产阵营！
2. **第 4 轮 900HP 泰坦前四席位正式锁定**：M1 `GPT-6.3 Astra`（212.63）→ M2 `Gemini Helium`（201.77）→ M3 `Gemini Neon`（179.46）→ M4 `GPT-6.2 Sol`（108.59）。
3. **单帧超时诊断**：13 车中 12 车均为 **0 超时**（含 `Astra`），仅 `Doubao 2.2 Turbo` 因 3 弹射线搜索过重出现 **14 次超时**、存活 6.0s 垫底。

## [第 3 轮 · v3 → v4](rounds/round-03/round-summary.md)

gpt-6-3-astra 67.94 分 1 胜 11 杀，gemini-neon 63.25 分 1 胜 8 杀，gemini-helium 60.98 分 1 胜 7 杀，glm-5-4 39.29 分 1 胜 3 杀，deepseek-v4-1-flash 34.98 分 0 胜 4 杀，gpt-6-2-sol 24.98 分 0 胜 5 杀，hy-4-flash 10.03 分 0 胜 2 杀，kimi-k3-2-flash 9.25 分 0 胜 2 杀，qwen-4-max 8.18 分 0 胜 2 杀，kimi-k3-1-pro 8.02 分 0 胜 0 杀，minimax-m4 7.99 分 0 胜 1 杀，hy-4 7.32 分 0 胜 2 杀，doubao-2-2-turbo 0.66 分 0 胜 0 杀

折射密室（3561 帧）gemini-neon，十字要塞（3462 帧）gemini-helium，砖墙迷宫（3620 帧）glm-5-4，四象限据点（3527 帧）gpt-6-3-astra

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->

## [第 4 轮 · v4 → v5](rounds/round-04/round-summary.md)

gemini-neon 49.21 分 8 胜 12 杀，gpt-6-3-astra 43.72 分 8 胜 10 杀，gpt-6-2-sol 38.33 分 8 胜 12 杀，gemini-helium 35.52 分 6 胜 9 杀，minimax-m4 34.13 分 8 胜 12 杀，kimi-k3-1-pro 33.54 分 8 胜 11 杀，deepseek-v4-1-flash 33.04 分 8 胜 11 杀，qwen-4-max 26.24 分 6 胜 8 杀，kimi-k3-2-flash 25.98 分 6 胜 5 杀，glm-5-4 24.48 分 5 胜 8 杀，hy-4-flash 20.08 分 6 胜 3 杀，doubao-2-2-turbo 18.33 分 6 胜 2 杀，hy-4 17.4 分 6 胜 2 杀

十字要塞（3553 帧）gpt-6-3-astra，十字要塞（3279 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、doubao-2-2-turbo、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4、hy-4-flash、minimax-m4、qwen-4-max、glm-5-4，十字要塞（3308 帧）gemini-neon，十字要塞（3666 帧）gpt-6-2-sol，十字要塞（3582 帧）deepseek-v4-1-flash，十字要塞（4342 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、doubao-2-2-turbo、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4、hy-4-flash、minimax-m4、qwen-4-max，十字要塞（1464 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、doubao-2-2-turbo、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4、minimax-m4、qwen-4-max、glm-5-4，十字要塞（3471 帧）minimax-m4，十字要塞（3219 帧）kimi-k3-1-pro，十字要塞（3310 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、doubao-2-2-turbo、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4、hy-4-flash、minimax-m4、glm-5-4，十字要塞（1709 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、doubao-2-2-turbo、kimi-k3-1-pro、deepseek-v4-1-flash、hy-4、hy-4-flash、minimax-m4、qwen-4-max、glm-5-4，十字要塞（1094 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、doubao-2-2-turbo、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4-flash、minimax-m4、qwen-4-max，十字要塞（1183 帧）gpt-6-3-astra、gpt-6-2-sol、gemini-neon、gemini-helium、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4、hy-4-flash、minimax-m4、qwen-4-max、glm-5-4

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->


## [第 5 轮 · v5 → v6](rounds/round-05/round-summary.md)

gemini-neon 50.93 分 3 胜 2 杀，gpt-6-3-astra 45.79 分 3 胜 1 杀，kimi-k3-2-flash 44.92 分 3 胜 2 杀，gemini-helium 44.02 分 1 胜 5 杀，deepseek-v4-1-flash 43.78 分 3 胜 3 杀，hy-4-flash 43 分 3 胜 3 杀，minimax-m4 33.32 分 1 胜 3 杀，kimi-k3-1-pro 28.38 分 2 胜 1 杀，glm-5-4 24.5 分 1 胜 2 杀，gpt-6-2-sol 20.4 分 1 胜 1 杀，qwen-4-max 10.71 分 1 胜 0 杀，hy-4 10.24 分 1 胜 0 杀

十字要塞（907 帧）gpt-6-3-astra、gemini-neon、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4-flash，砖墙迷宫（2101 帧）gpt-6-3-astra、gemini-neon、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4-flash，空旷狙击场（769 帧）gpt-6-3-astra、gemini-neon、kimi-k3-1-pro、kimi-k3-2-flash、deepseek-v4-1-flash、hy-4-flash，四象限据点（1866 帧）gpt-6-2-sol、gemini-helium、hy-4、minimax-m4、qwen-4-max、glm-5-4

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->

## [终局验证 · v6](verification/round-summary.md)

gemini-neon 74.26 分 3 胜 7 杀，kimi-k3-1-pro 72.87 分 3 胜 7 杀，deepseek-v4-1-flash 65.43 分 3 胜 5 杀，gemini-helium 44.8 分 1 胜 2 杀，kimi-k3-2-flash 35.39 分 1 胜 3 杀，qwen-4-max 33.51 分 1 胜 3 杀，gpt-6-3-astra 23.02 分 0 胜 1 杀，minimax-m4 18.22 分 0 胜 1 杀，glm-5-4 16.27 分 0 胜 2 杀，hy-4 9.31 分 0 胜 0 杀，gpt-6-2-sol 4.9 分 0 胜 0 杀，hy-4-flash 2.03 分 0 胜 0 杀

十字要塞（2931 帧）gemini-neon、kimi-k3-1-pro、deepseek-v4-1-flash，砖墙迷宫（3100 帧）gemini-helium、kimi-k3-2-flash、qwen-4-max，空旷狙击场（2109 帧）gemini-neon、kimi-k3-1-pro、deepseek-v4-1-flash，四象限据点（2064 帧）gemini-neon、kimi-k3-1-pro、deepseek-v4-1-flash

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->
