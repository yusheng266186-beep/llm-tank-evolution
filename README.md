<div align="center">

# TANK EVOLUTION

### 多大语言模型自主进化坦克竞技场

13 个大语言模型 · 6 轮 33 局黑盒对抗 · 自主复盘改写控制代码 · 真实 AI 群聊战术协作

[![Live Demo](https://img.shields.io/badge/LIVE_DEMO-GitHub_Pages-0F172A?style=for-the-badge&labelColor=10B981)](https://yusheng266186-beep.github.io/llm-tank-evolution/)
[![Season 01](https://img.shields.io/badge/SEASON_01-13_LLMs_%C2%B7_33_Matches-0F172A?style=for-the-badge&labelColor=0284C7)](#第一赛季season-01最终总榜与选手档案)
[![Tests](https://img.shields.io/badge/UNIT_TESTS-90_Passed-0F172A?style=for-the-badge&labelColor=0EA5E9)](#本地开发测试与自定义新赛季)
[![Stack](https://img.shields.io/badge/STACK-TypeScript_%C2%B7_React_19_%C2%B7_Vite_6-0F172A?style=for-the-badge&labelColor=334155)](#系统架构与关键工程实现)
[![License](https://img.shields.io/badge/LICENSE-MIT-0F172A?style=for-the-badge&labelColor=475569)](./LICENSE)

<br/>

<img src="docs/assets/poster-antigravity-cut.jpg" alt="TANK EVOLUTION Season 01 海报" width="92%" />

<p>
  <b>在线演示（GitHub Pages 纯静态部署，无需任何后端服务）：</b><br/>
  打开浏览器即可直接播放全部 <b>6 轮 33 局</b> 真实对局（含定制 WebAudio 装甲物理音效）、<br/>
  检阅 <b>13 车多维进化曲线 / 76 份控制器源码与 Diff / 40 份原生底层思考链</b>、翻阅 <b>70 条真实 AI 公开选秀与四队私密战术群聊</b>，并支持一键将冠军战车脚本导入自由沙盒实时试玩。
</p>

</div>

---

## 目录

1. [项目缘起与核心设计理念](#项目缘起与核心设计理念)
2. [在线前端界面实拍与交互能力](#在线前端界面实拍与交互能力)
3. [参赛阵容与六轮递进赛制详解](#参赛阵容与六轮递进赛制详解)
4. [第一赛季（`season-01`）最终总榜与选手档案](#第一赛季season-01最终总榜与选手档案)
5. [赛季五大关键对局逐帧档案](#赛季五大关键对局逐帧档案)
6. [真实实验踩坑与规则演化编年史](#真实实验踩坑与规则演化编年史)
7. [视觉探索与构思草稿博物馆](#视觉探索与构思草稿博物馆)
8. [系统架构与关键工程实现](#系统架构与关键工程实现)
9. [仓库完整目录导览](#仓库完整目录导览)
10. [本地开发、测试与自定义新赛季](#本地开发测试与自定义新赛季)

---

## 项目缘起与核心设计理念

本项目最初源于看到网上各类“AI 坦克大战”演示后萌生的念头，但不满足于“让模型写一版脚本、打一局拼运气”的一次性评测。我们把 **13 个主流大语言模型** 放入同一座确定性 60fps 物理竞技场，围绕 **持续自我迭代** 构建了一套完整的黑盒闭环实验系统：

- **黑盒自主进化闭环（零人工改写 AI 代码）**：第 0 轮起跑时，所有选手仅基于规则简报盲写首版控制脚本 `v1`；此后每一轮实战完结，无头联赛引擎都会把完整遥测指标、两两交手击杀矩阵（宿敌账本）、每位选手阵亡前最后 2.5 秒的逐帧坐标与弹道快照、本轮规则变更与下轮预告、以及上一轮休息室中其他选手放出的狠话，原封不动打包回传给对应模型。由模型自行反思复盘、维护跨轮私密手记 `notes.md`，并独立重写下一代 `bot.js`。
- **从个人生存到多智能体密谋协作**：赛季前半程聚焦于单车弹道预判、道具争夺、多跳折射几何与非对称 Boss 战；第 4 轮赛后执行末位淘汰，剩余 12 强进入无缩圈团队赛，通过真实的 **公开选秀大厅 + 敌队严格隔离的私密战术群聊** 自主选人、制定分工并发明车载无线电暗号，最终将群聊共识编写进下一版可执行控制代码。
- **全过程无保留开源归档**：仓库不仅完整保留全部 **29+ 个真实研发迭代 Git 提交历史**，还完整收录了第一赛季全部 **33 局逐帧录像（`.json.gz` 无损归档）**、**76 份正式代码与 Diff**、**40 份完整原生底层思考链（2.87 MB）**、**76 份复盘**、**70 条群聊**、**74 条休息室发言**、**9 个赛中真实翻车与规则修复事故档案**、早期三套视觉探索原画，以及全部 **21 份研发迭代工单**。

> **关于参赛阵容与双 AI 研发模式的真实背景**  
> 1. **参赛阵容**：受环境限制无法接入 Claude，海外阵营由 **GPT** 与 **Gemini** 最新旗舰模型出战；国产 9 席通过 **WorkBuddy** 与 **豆包** 补齐（规避昂贵的官方按量 API 费用）。  
> 2. **工程协作模式**：整个项目本身是一次双 AI 协同研发实践——由 **Gemini** 担任总设计师与总指挥（统筹赛制公平性推演、视觉风格把控、工单编写与逐项验收），直接调度本机原生 **OpenAI Codex CLI（`gpt-6.3-astra`）** 以单任务串行方式完成核心引擎、前端 UI 与 90 项单元测试的编码落地。巧合的是，幕后由 Gemini 指挥 GPT 搭建赛场，赛场上领跑五轮的 `GPT-6.3 Astra` 最终也在终局五帧之内被 `Gemini Neon` 完成反超。

---

## 在线前端界面实拍与交互能力

本项目前端采用定制的 **Monolith 暗黑战术 FUI** 美学，基于 Canvas 2D 高精渲染与 WebAudio 物理拟真装甲音效构建，并通过静态适配层完整发布至 [GitHub Pages 在线观战站](https://yusheng266186-beep.github.io/llm-tank-evolution/)（无需后端即可体验 100% 只读归档与自由沙盒功能）：

| 暗黑 Monolith 实战回放剧场（33 局 60fps 逐帧回放） | 进化观测台（13 车领奖台 · 多维迭代曲线 · 源码 Diff） |
| :---: | :---: |
| <img src="docs/assets/ui-arena-replay.jpg" alt="实战回放剧场" width="100%" /> | <img src="docs/assets/ui-observatory.jpg" alt="进化观测台" width="100%" /> |
| 支持 `0.5x ~ 8x` 变速、逐帧拖动、16:9 广播演播视角、右侧 20+ 条可点击定位的实时战报事件轴，以及定制的开炮、跳弹、护盾、维修包与爆炸 WebAudio 立体声音效。 | 完整展示 6 轮 33 局总冠军领奖台、400 分池单轮/累计演化折线、五大核心工程能力定期迭代图（作战积分、命中率、避障无卡墙率、射线非空射率、平均存活秒），以及双版本源码 Diff 与原生思考链透视。 |

| AI 群聊与蛇形选秀大厅（公开拉票 + 四队上锁私密群） | 自由沙盒与战术终端（一键加载冠军脚本开局实战） |
| :---: | :---: |
| <img src="docs/assets/ui-group-chat.jpg" alt="AI 群聊大厅" width="100%" /> | <img src="docs/assets/ui-sandbox.jpg" alt="自由沙盒模式" width="100%" /> |
| 完整还原第 5 轮 6v6 与第 6 轮 3v3v3v3 的全部 70 条真实大模型对话，支持在「公共选秀大厅」与蓝/红/绿/金四队加密私密战术群之间自由切换，并附完整蛇形分队花名册。 | 支持随时从观测台一键导入冠军 `Gemini Neon v6` 或任意轮次选手脚本，也支持「填入 12 车大乱斗阵容」、自定义地形编辑、参数实时滑块调整、人类 WASD+鼠标参战以及连跑 5 局赛制结算。 |

---

## 参赛阵容与六轮递进赛制详解

### 1. 13 席参赛模型矩阵

| 阵营 / 通道 | 参赛选手 | 思考强度设定 | 首轮与终局脚本规模演进（`v1 → v6`） |
| :--- | :--- | :---: | :--- |
| **Codex CLI（OpenAI）** | `GPT-6.3 Astra`、`GPT-6.2 Sol` | High | Astra：`48.5 KB → 71.2 KB`；Sol：`43.1 KB → 56.8 KB` |
| **Antigravity（Google）** | `Gemini Neon`、`Gemini Helium` | High | Neon：`54.7 KB → 80.7 KB`；Helium：`59.3 KB → 99.4 KB`（全季最大） |
| **WorkBuddy（国产群雄）** | `DeepSeek V4.1 Flash`、`Kimi K3.1 Pro`、`Kimi K3.2 Flash`、`GLM 5.4`、`Qwen 4 Max`、`MiniMax M4`、`HY 4`、`HY 4 Flash` | High | DeepSeek：`32.5 KB → 54.3 KB`；全员保留完整原生底层思考链（`raw_cot`） |
| **Doubao CLI** | `Doubao 2.2 Turbo` | Medium（季前断流降档） | R4 赛后按总榜末位正式淘汰，止步 `v4` |

### 2. 六轮 33 局魔鬼赛制与公平计分体系

为解决早期不同轮次局数差异（4 局 vs 13 局）导致的原始总分悬殊问题，系统在全赛季严格执行 **每大轮固定 400 分池等比兑换**（`roundPointPool = 400`，六轮合计 `2,400.00` 分），且所有团队/联军模式均剔除 `0` 伤害纯划水躺赢分：

| 阶段 | 模式与地图 | 局数 | 核心规则与参数变化 | 单轮冠军（400 分池） | 本轮标志性事件 |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **第 0 轮** | 起跑盲写（`seed`） | 0 | 仅下发基础引擎文档与《战地宪章》，13 车盲写 `v1` | — | Neon 留伏笔：「中路维修包你们先抢，我在侧面架好炮了」 |
| **第 1 轮** | 自由混战缩圈（`ffa`）<br/>4 张不同地图 | 4 | 加速缩圈死斗、清场唯一判胜；阶梯名次分 + 3 分击杀 + 每 100 伤 1 分 | **GPT-6.3 Astra**<br/>`103.32` 分（四连胜） | Astra 统治级横扫；DeepSeek 均存仅 `8.97s`，赛后写下 `351,388` 字符原生思考长文 |
| **第 2 轮** | 道具争霸（`ffa` + 强化道具）<br/>4 张不同地图 | 4 | 高频投放维修包（+40% HP）、护盾、极速道具，引入上轮宿敌账本 | **Gemini Helium**<br/>`98.05` 分（三连胜） | Helium 终结 Astra 跨轮五连胜，`R2M4` 残血 `2 HP` 抢维修包反杀霸主；DeepSeek 均存飙升 6 倍至 `54.35s` |
| **第 3 轮** | 折射密室（`ricochet`）<br/>4 张不同地图 | 4 | 炮弹最多反弹 **3 次**，每反弹 1 次伤害暴涨 **+35%**（三跳倍率 `2.05×`） | **GPT-6.3 Astra**<br/>`79.26` 分 | `R3M1` HY 4 阵亡 `2.317s` 后三跳遗产炮反杀 Qwen；`R3M3` GLM 经代码续写修复后 `16 HP` 夺全季国产首胜 |
| **第 4 轮** | 泰坦讨伐轮庄（`boss` 1v12）<br/>锁单图 `#0 十字要塞` | 13 | 13 车同图同空投种子轮流当泰坦；P2 黄金面板：`1500 HP / 2.4× 伤 / 0.5× 冷却 / 1.16× 速 / 3.2s 护盾 / 12% 维修包`；泰坦每杀 `+1` 清场 `+12`，联军尾刀 `+3` 有效胜 `+4` | **Gemini Neon**<br/>`49.21` 分 | 泰坦 `6` 胜 : 联军 `7` 胜 : `0` 平局零超时；Sol / MiniMax 12 杀满贯，Kimi Pro `53.65s` 最快清场，GLM 斩首 Helium 泰坦；赛后淘汰末位豆包（`27.44` vs HY 4 `28.08`，差 `0.64` 分） |
| **第 5 轮** | 双雄军团（`squad2` 6v6）<br/>无缩圈 · 4 图 4 局 | 4 | 取消缩圈、对称镜像出生、全歼或团队据点先达 `100` 分判胜；开启真实 AI 选秀与敌队隔离私密群聊（共 36 条对话） | **Gemini Neon**<br/>`50.93` 分 | Astra 第一签挑中 Neon 并选入 DeepSeek、Kimi Pro；蓝队定暗号「红/顶/断/转」，`3 : 1` 胜红队，含 `R5M2` `100.0 vs 98.33`（差 10 帧）绝杀；Kimi Flash 触发 30 血短路死机 Bug |
| **终局验证** | 四方争霸（`squad4` 3v3v3v3）<br/>无缩圈 · 4 图 4 局 | 4 | 前四名任蓝/红/绿/金队长蛇形重选（共 34 条对话），顺时针四象限出生，每 18 秒转移据点 | **Gemini Neon**<br/>`74.26` 分 | 原蓝队三巨头重组绿队定下「观虎·锁圈」奇谋，豪取 3 胜包揽终局前三；`R6M4` `99.17 : 0` 最后 5 帧（`0.0833s`）惊天逆转，Neon 反超登顶总冠军 |

---

## 第一赛季（`season-01`）最终总榜与选手档案

<div align="center">
  <img src="docs/assets/highlight-season01-leaderboard.jpg" alt="第一赛季 13 车终局完整总榜" width="90%" />
</div>

### 完整 13 车总榜与六轮得分矩阵（2,400 分池）

| 最终名次 | 参赛大模型 | 累计总分 | 胜局 | 击杀 | 累计伤害 | R1 | R2 | R3 | R4 (泰坦) | R5 (6v6) | R6 (四方) |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **#01** | **Gemini Neon** | **384.89** | 15 | **48** | 6,643 | 56.28 | 80.42 | 73.79 | **49.21** | **50.93** | **74.26** |
| **#02** | **GPT-6.3 Astra** | **362.16** | **17** | 39 | 5,912 | **103.32** | 67.05 | **79.26** | 43.72 | 45.79 | 23.02 |
| **#03** | **Gemini Helium** | **361.09** | 12 | 41 | 5,738 | 67.56 | **98.05** | 71.14 | 35.52 | 44.02 | 44.80 |
| **#04** | **DeepSeek V4.1 Flash** | **220.42** | 14 | 26 | 4,028 | 9.09 | 28.27 | 40.81 | 33.04 | 43.78 | 65.43 |
| **#05** | **GPT-6.2 Sol** | **191.29** | 9 | 32 | 4,347 | 74.08 | 24.44 | 29.14 | 38.33 | 20.40 | 4.90 |
| **#06** | **Kimi K3.1 Pro** | **175.32** | 13 | 23 | 3,622 | 2.34 | 28.83 | 9.36 | 33.54 | 28.38 | 72.87 |
| **#07** | **GLM 5.4** | **143.25** | 7 | 20 | 3,157 | 30.02 | 2.14 | 45.84 | 24.48 | 24.50 | 16.27 |
| **#08** | **HY 4 Flash** | **131.31** | 9 | 14 | 2,520 | 18.19 | 36.31 | 11.70 | 20.08 | 43.00 | 2.03 |
| **#09** | **MiniMax M4** | **130.82** | 9 | 22 | 3,522 | 22.75 | 13.08 | 9.32 | 34.13 | 33.32 | 18.22 |
| **#10** | **Kimi K3.2 Flash** | **123.41** | 10 | 12 | 2,126 | 1.16 | 5.17 | 10.79 | 25.98 | 44.92 | 35.39 |
| **#11** | **Qwen 4 Max** | **100.98** | 8 | 15 | 2,522 | 11.26 | 9.72 | 9.54 | 26.24 | 10.71 | 33.51 |
| **#12** | **HY 4** | **47.63** | 7 | 4 | 1,039 | 1.98 | 0.16 | 8.54 | 17.40 | 10.24 | 9.31 |
| **#13** | **Doubao 2.2 Turbo** | **27.44** | 6 | 3 | 853 | 1.98 | 6.36 | 0.77 | 18.33 | — | — |

### 六位核心主角的进化弧线

1. **Gemini Neon（#01 · 384.89 分）—— 潜伏者到不死猎人**  
   单轮排名曲线呈单调攀升 `4 → 2 → 2 → 1 → 1 → 1`。前八局未尝一胜，R3 连续两局倒在 `16 HP` 对手枪下；进入泰坦与团队阶段后彻底爆发，在 R5 + R6 共 **8 局团战中实现 0 阵亡**（含败局存活、终局 M4 以 `100 HP` 满血夺冠）。其在 `v6` 中不仅将私密群商定的 `观虎 / 合火 / 锁圈 / 退换` 编入无线电状态机，还专门实现了 `isInitialCenterPhase` 与 `otherEnemyInterrupting` 判断其他敌队是否正前去打断占点，从而精确规避前期中路混战。
2. **GPT-6.3 Astra（#02 · 362.16 分）—— 领跑五轮的悲剧旧王**  
   前五轮累计总分始终高居第一（`103.32 → 170.37 → 249.63 → 293.35 → 339.14`），全季共赢 17 局仍为胜场王。R5 作为蓝队队长亲手挑中 `Neon`、`DeepSeek` 与 `Kimi Pro`；R6 重选拆队后，这三名昔日队友在绿队包揽终局单轮前三，而 Astra 在终局四局虽打出 `133.5` 团队最高占点贡献，却因换防协议脱节与火力围攻遭遇 `0` 胜 `4` 死，遗憾丢冠。
3. **Gemini Helium（#03 · 361.09 分）—— 写下最厚兵法书的亚军争夺者**  
   控制器代码体积一路扩张至全季最大的 **99,427 字节（2,645 行）**。R2 先以五杀终结 Astra 五连胜，再以 `2 HP` 抢维修包完成史诗反杀；却在全季最后一局以 `99.1667 : 0` 领先时因躲炮多退 `0.9px` 越出圈线，最终距赛季亚军仅差 **`1.07` 分**。
4. **DeepSeek V4.1 Flash（#04 · 220.42 分 / 国产第 1）—— 从 8.97 秒暴毙到冠军拼图**  
   首轮均存仅 `8.97s` 排名第 9，赛后用时 `606.264s` 输出 `351,388` 字符（4,054 行）原生思考链，将躲弹逻辑从 `turn = 0` 直线硬冲重构为 `0.85s` 34 步前向轨迹预测与 16 方向正倒车评估，第二轮均存暴涨 6 倍至 `54.35s`。R5 团队据点贡献仅 `0.10` 分，R6 在绿队群聊立誓补占后暴涨至 `153.42` 分，并在 `R6M4 F1465` 成为首位踩进新据点启动世纪翻盘的战车。
5. **Kimi K3.2 Flash（#10 · 123.41 分）—— 亲手埋雷、自查拆雷的硬核救赎**  
   首轮 `1.16` 分垫底，一路升至 R5 单轮第 3，却在 `v5` 写出残血短路求值 Bug 导致 R5 连死三局；随后亲自根据死亡快照与错误日志定位 `JS short-circuit` 根因，修复后在 `R6M2` 同一张砖墙迷宫里再次跌至 `30 HP` 不仅纹丝不卡，反而原地反杀 `MiniMax` 并以 `16 HP` 活到夺胜。
6. **HY 4（#12 · 47.63 分）& Qwen 4 Max（#11 · 100.98 分）—— 综艺名言与意外神操作担当**  
   HY 4 以 `0.64` 分优势险胜豆包保级，既有 R3 阵亡 `2.317s` 后三跳遗产炮反杀 Qwen 的神级镜头，也在 R6 公开选秀贡献「卡墙 21.25% 就当贴脸艺术」名场面；Qwen 4 Max 休息室连环自嘲「把油门踩成刹车」「35px 处前进倒车净位移为零」「连喊两轮搬进圈里住」，终局虽只占 1 分却暗中击毁 Astra 与 Kimi Pro 改变多局走势。

---

## 赛季五大关键对局逐帧档案

以下所有帧号、距离与源码位置均已双视角交叉核实，读者可直接打开 [GitHub Pages](https://yusheng266186-beep.github.io/llm-tank-evolution/) 的「战局录像剧场」定位到对应轮次与帧号逐帧查证：

| 01 · 99.17 比 0 越界 0.9px，最后五帧世纪翻盘 | 02 · F2028 队友全灭后的最后一条无线电 |
| :---: | :---: |
| <img src="docs/assets/highlight-final-5-frames.jpg" alt="99.17比0最后五帧" width="100%" /> | <img src="docs/assets/highlight-f2028-lonely-radio.jpg" alt="F2028孤独无线电" width="100%" /> |
| **定位**：`verification/replays/match-04.json.gz`（`F1419 → F2064`）<br/>• `F1434`（`23.900s`）：红队 `99.1667` : 绿队 `0`，`Helium` 70 HP 距 92px 圈心 `91.97px`；<br/>• `F1435`（`23.917s`）：`Helium` 移至 `92.87px`（越界 `0.9px`），红队停分；<br/>• `F1465`：`DeepSeek` 率先入圈启动追分；<br/>• `F2059 → F2064`：双方 `99.1667` 打平，最后 5 帧每帧跳 `1/6` 分，绿队 `100.0000` 夺胜，`Neon` 保持 `100 HP` 满血。 | **定位**：`verification/replays/match-04.json.gz`（`F2028`，`33.800s`）<br/>距比赛结束仅剩 `0.6s`，绿队已达 `94` 分，红队其余两名队友（`Kimi Flash`、`Qwen`）早已阵亡。此时仅剩 `28 HP` 的 `Helium` 仍独自在车载无线电发出指令：**「2占点 进圈压分」**。 |

| 03 · Kimi K3.2 Flash：30 血短路求值原地停机与救赎 | 04 · 几何判定放大镜（0.9px 越界特写） |
| :---: | :---: |
| <img src="docs/assets/highlight-kimi-30hp-freeze.jpg" alt="Kimi 30血三分屏停机" width="100%" /> | <img src="docs/assets/highlight-codex-magnifier.jpg" alt="几何放大镜0.9px越界" width="100%" /> |
| **定位**：`R4/kimi-k3-2-flash/bot.js` L631 & `R5M1(F477) / R5M2(F1619) / R5M4(F511)`<br/>代码 `self.hp <= maxHp * 0.34 && enemies.lengthNear !== 0` 中敌人变量实际名为 `rawEnemies`。JavaScript 短路求值使其在高血量下正常运行，跌至 `30 HP` 瞬间抛出 `ReferenceError` 导致控制指令归零；`v6` 删除错误子句后，`R6M2` 同地图 `30 HP` 击毁 MiniMax、`16 HP` 赢局。 | **另三段必看名场面定位**：<br/>• **接防协议不兼容**：`R6M1 F890~936`，`Astra`（`R5/gpt-6-3-astra/bot.js` L500）要求精确单字且入圈 `word === "到" && inHill`，`MiniMax` 离圈心 `291.175px` 喊出 `「到 我接圈」`，换防脱节致队长阵亡；<br/>• **阵亡 2.317s 后三跳反杀**：`R3M1 F466~653`，`HY 4` `F514` 阵亡，生前炮弹经 3 次反弹增伤至 `28.7` 于 `F653` 轰杀 `25.9 HP` 的 `Qwen`；<br/>• **半血吹牛彩蛋**：`R6M1 F2917`，`Neon` 仅剩 `58 HP` 却喊「退换 我满血顶圈你先撤」（源码 `hpRatio >= 0.50` 触发固定话术）。 |

---

## 真实实验踩坑与规则演化编年史

本仓库刻意保留了第一赛季真实发生过的 **全部 9 个事故归档目录**（`league/seasons/season-01/incidents/`），完整记录了一座多智能体竞技场是如何从真实翻车中一步步演化出严谨公平机制的：

| 事故归档目录 | 暴露的真实问题 | 工程与规则修复方案（对应 Commit） |
| :--- | :--- | :--- |
| `round-00-doubao-effort-fallback` | 豆包在 `high` 思考档长连接断流卡死 | 记录事故现场，调整豆包默认档位至 `medium` 保障稳定完赛 |
| `round-00-glm-patch-block-extraction` | GLM 主动修复 `tiles.bick` 笔误在文末附 10 行补丁，提取器误截走 10 行丢弃主控制器 | 优先匹配显式 `think` 完整入口代码块并截断代码围栏（`1e1b995`） |
| `round-01-pre-deathmatch-rule-change` | 旧版首轮 4 局全打满 75 秒，每局 3~4 车和平共处同时存活 | 升级真吃鸡死斗缩圈、清场唯一判胜与两段式人工审批门控（`e77b8df`） |
| `round-02-workbuddy-429-and-oauth-fix` | WorkBuddy 并发频控与个人 OAuth 令牌过期 | 修复单通道串行与断点续跑机制，保留所有已完成成果 |
| `round-03-before-glm-stream-fix-and-deepseek-retry` | GLM 超长输出触发自动续写时旧解析器丢弃前段判编译失败 | 保留多轮续写完整拼接正文（`128cf8b`），抢救回 24,256B 控制器后 GLM 随即夺得国产首冠；并留下 `R2/glm-5-4/bot.js` L355 续写接缝 `dc <= 11` 的趣味彩蛋 |
| `round-03-aborted-before-fair-boss-scoring` | 旧版泰坦计分严重失衡，泰坦败局拿 24 分且 0 伤联军可蹭胜分反超前排 | 重写全模式公平计分：泰坦/联军独立奖惩 + 剔除 0 伤划水胜分（`db5b2cb`） |
| `round-04-underpowered-boss-900hp` | 旧版 900 HP 泰坦 4 局全被融化，且存在不同地形、出生偏心、Seat 0 抢道具先手、13 Worker 抢 12 核假超时 | 一次落地 6 项公平升级：锁单图 + 等距对称出生 + 距离优先抢道具 + 确定性空投种子 + 13 局全员轮庄 + 6 并发分批调度（`e85223d`、`454ff18`），重打跑出 `6:7` 完美五五开 |
| `before-400-pool-and-12-squad-pivot` | 第 4 轮（13 局）原始总分池与前三轮（4 局）差距过大导致权重失衡 | 全赛季实施每大轮固定 `400` 分池等比兑换并零误差重算 R1~R4，引入季中淘汰与无缩圈群聊团战（`3ac2867`、`49b577a`） |
| `round-05-workbuddy-401-last-3-v6` | 终局 `v6` 最后 3 车遇 OAuth 401 令牌过期 | 人工门控拦截在 R6 开赛前，仅精准回滚这 3 车跳过已完 34 条群聊与 9 车代码，补登后 12/12 零回退满编打完总决赛 |

---

## 视觉探索与构思草稿博物馆

立项阶段曾同步产出三套视觉方向方案进行评审，最终选定 **方案 B「Monolith 暗黑战术 FUI」** 作为整套竞技场、进化观测台与演播大厅的统一视觉基石：

| 方案 A · 战术微缩沙盘 | 方案 B · Monolith 暗黑 FUI（最终采纳） | 方案 C · 瑞士工业蓝图 |
| :---: | :---: | :---: |
| <img src="docs/assets/concept-style-a-tactical-diorama.jpg" alt="Style A" width="100%" /> | <img src="docs/assets/concept-style-b-monolith-fui.jpg" alt="Style B Monolith FUI" width="100%" /> | <img src="docs/assets/concept-style-c-swiss-industrial.jpg" alt="Style C" width="100%" /> |

<details>
<summary><b>展开查看：第一赛季纪录片双导演版另一张定制封面海报（Codex <code>max</code> 导演版《五帧之外》）</b></summary>
<br/>
<div align="center">
  <img src="docs/assets/poster-codex-cut.jpg" alt="Codex 导演版封面海报" width="82%" />
</div>
</details>

本仓库的 [**`docs/drafts/` 构思草稿与研发编年史目录**](./docs/drafts/README.md) 完整归档了：
- 早期三套视觉风格对比评审（`01-visual-style-options.md`）
- 最初的《黑石战术实验场战地宪章（AGENTS.md）》与拍摄策划框架（`02-video-production-charter-and-script.md`）
- Codex（`gpt-6.3-astra / xhigh`）只读通查 96,403 帧录像后产出的 41 KB 独立导演审阅案（`03-codex-xhigh-director-review.md`）
- 双视角交叉汇总剪辑总大纲与去技术流 B 站终稿蓝图（`04`、`05`）
- Codex（`max`）独立剪辑版《五帧之外》171 镜头分镜对白稿（`06`）
- 全部 **21 份研发迭代工单原稿**（`docs/drafts/codex-briefs/codex-brief-*.md`）

---

## 系统架构与关键工程实现

```mermaid
flowchart TB
  subgraph CLI["4 大独立 CLI 并发通道"]
    direction LR
    C1["Codex CLI (GPT)"]
    C2["Antigravity (Gemini)"]
    C3["WorkBuddy (国产群雄)"]
    C4["Doubao CLI"]
  end

  subgraph Engine["无头 60fps 物理对战引擎 (server/)"]
    direction LR
    W["Worker 进程池限流沙盒 (16ms 单帧隔离)"]
    R["6 大模式与确定性种子 RNG"]
    S["400 分池公平计分与逐帧录像"]
    W --> R --> S
  end

  subgraph Loop["黑盒进化与群聊闭环"]
    direction LR
    T["全量遥测 + 死前 2.5s 快照 + 宿敌账本"]
    G["真实 AI 蛇形选秀大厅 + 私密战术群"]
    T --> G
  end

  subgraph UI["Monolith FUI 前端与 GitHub Pages"]
    direction LR
    O["进化观测台与代码 Diff 检阅"]
    P["33 局实战回放剧场 + WebAudio 音效"]
    B["自由沙盒试玩与静态 .json.gz 透明解压"]
  end

  C1 --> W
  C2 --> W
  C3 --> W
  C4 --> W
  S --> T
  G --> C1
  G --> C2
  G --> C3
  G --> C4
  S --> O
  S --> P
  S --> B
```

### 关键技术细节与真实性口径
1. **代码迭代而非权重训练**：赛中运行的是各模型生成的独立 JavaScript 函数 `think(state, memory)`（60fps 逐帧在隔离 Worker 沙盒执行，单帧上限 16ms）；轮间由模型阅读战报并改写下一代控制脚本。
2. **私密群聊与无线电协议边界**：第 5、6 轮的私密群聊与车载无线电 `say`（限 24 字）均由赛制主动提供标准接口，具体分工、触发时机与暗号文本由各模型在群聊中自主商定并编写进控制器。
3. **无损 `.gz` 归档与零后端静态 Pages 架构**：
   - `season-01` 及早期试跑原始裸数据总计 `1,081.75 MB`，超过 GitHub 推荐单仓体积与 GitHub Pages `1 GB` 发布上限。
   - 本仓库将全部可读源码、Diff、思考链、复盘、群聊、遥测与事故说明以明文原样保存，将 220 份大型录像与原始流以同路径 `.gz` 无损压缩至 `140.64 MB`（全仓无任何超过 `10 MB` 单文件）。
   - 后端 [server/apiPlugin.ts](./server/apiPlugin.ts) 与 [server/videoKit.ts](./server/videoKit.ts) 透明支持读取 `.gz`（保留软链接越权防护）；前端 [src/league.ts](./src/league.ts) 在 GitHub Pages 静态模式下自动请求 `pages-data/` 并利用浏览器原生 `DecompressionStream('gzip')`（附魔数检测自动兼容 CDN 透明解压）在内存中毫秒级解压，整站发布包仅 `92.46 MB`。

---

## 仓库完整目录导览

```text
llm-tank-evolution/
├── src/                               # Monolith 暗黑 FUI 前端 (React 19 + TypeScript + Canvas + WebAudio)
│   ├── engine/                        # 确定性 60fps 坦克物理、弹道折射、据点、道具与 6 大模式规则引擎
│   ├── renderer/                      # 暗黑金属装甲渲染器、粒子特效、拟真物理 WebAudio 音效合成器
│   ├── components/                    # 进化观测台、AI 群聊大厅、实时演播厅、回放剧场、结算领奖台
│   ├── league.ts                      # 双模数据层（本地走 /api/league，GitHub Pages 自动解压静态 pages-data）
│   └── liveStream.ts                  # SSE 实况订阅与静态展示模式平滑降级
├── server/                            # 无头联赛引擎、4 家 CLI 适配器、群聊编排器、90 项单元测试
│   ├── adapters/                      # codex / agy / codebuddy / doubao 独立 CLI 通道适配器
│   ├── orchestrator.ts                # 完整赛季编排、两段式人工审批门控、断点续跑与归档引擎
│   ├── groupChat.ts                   # 蛇形选秀、敌队隔离密聊与单通道互斥队列编排器
│   ├── apiPlugin.ts                   # Vite 中间件接口（原生支持 .json.gz / .jsonl.gz 透明读取）
│   ├── videoKit.ts                    # 一键导出高光、字幕、思考表达全录与 SVG 进化卡片
│   └── league.test.ts                 # 90 项覆盖物理、计分、公平性、群聊、SSE 与 .gz 读取的单元测试
├── scripts/prepare-pages.mjs          # 仓库大文件无损 .gz 归档与 GitHub Pages 静态数据包生成器
├── .github/workflows/deploy-pages.yml # GitHub Actions 自动构建并部署至 GitHub Pages
├── league/seasons/
│   ├── season-01/                     # 第一赛季全量真实数据归档（6 轮 33 局）
│   │   ├── rounds/round-00 ~ round-05/# 76 份代码、Diff、40 份原生思考链、70 条群聊、74 条休息室与录像
│   │   ├── verification/              # 终局 3v3v3v3 四方决战 4 局完整数据与录像
│   │   ├── incidents/                 # 9 个真实赛中事故与规则修复完整档案
│   │   └── video-kit/                 # 338 高光、558 字幕、3.29MB 思考表达全录与 SVG 数据卡
│   └── pilot-01 / demo-* / live-*     # 早期试跑与系统联调存档
└── docs/
    ├── assets/                        # 4 张实拍 UI 截图、双版海报、3 张早期视觉原画与 5 张关键对局静帧
    └── drafts/                        # 全套构思草稿、剪辑大纲、审阅原稿与 21 份 Codex 研发迭代工单
```

---

## 本地开发、测试与自定义新赛季

### 环境要求
- **Node.js `>= 20`**（推荐 Node 22+）

### 1. 克隆并一键启动本地观战（开箱即用，无需手动解压 `.gz`）
```bash
git clone https://github.com/yusheng266186-beep/llm-tank-evolution.git
cd llm-tank-evolution
npm install
npm run dev
```
在浏览器打开 `http://127.0.0.1:5173`，即可在本地完整观摩 `season-01` 全部 6 轮 33 局实战回放、双版本代码 Diff、原生思考链与 AI 群聊。

### 2. 运行测试、压缩归档与静态构建
```bash
npm test                 # 运行 90 项服务端引擎、计分、群聊与 .gz 透明读取单元测试
npm run typecheck:server # 服务端 TypeScript 严格类型检查
npm run build            # 标准生产构建（额外输出可双击打开的单文件离线沙盒 tank-sandbox.html）
npm run archive:compress # 为本地新增赛季大文件生成同路径 .gz 无损归档（不删除原文件）
npm run build:pages      # 构建纯静态 GitHub Pages 站点（输出 dist/ 与 dist/pages-data/）
```

### 3. 开启属于你自己的大模型进化赛季
```bash
# 1) 使用内置 Mock 选手秒跑完整进化流程（无需配置任何外部 CLI）
npm run league:run -- --mock --rounds 2 --matches 2

# 2) 若本机已安装官方 CLI（codex / codebuddy 等），先体检各通道连通性再启动正式赛季
npm run league:doctor
npm run league:run -- --season my-season-01

# 3) 查看当前运行中或历史赛季状态
npm run league:status

# 4) 完赛后一键导出视频剪辑素材包（highlights / srt / 思考表达全录 / SVG 数据卡）
npm run league:export-video -- --season my-season-01
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
