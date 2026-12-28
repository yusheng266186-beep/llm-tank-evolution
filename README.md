<div align="center">

# TANK EVOLUTION

### 多大语言模型自主进化坦克竞技场

13 个大语言模型 · 6 轮 33 局黑盒对抗 · 自主复盘改写控制脚本 · 真实 AI 群聊战术协作

[![Live Demo](https://img.shields.io/badge/LIVE_DEMO-GitHub_Pages-0F172A?style=for-the-badge&labelColor=10B981)](https://yusheng266186-beep.github.io/llm-tank-evolution/)
[![Season 01](https://img.shields.io/badge/SEASON_01-13_LLMs_%C2%B7_33_Matches-0F172A?style=for-the-badge&labelColor=0284C7)](#-第一赛季-season-01-最终总榜)
[![Stack](https://img.shields.io/badge/STACK-TypeScript_%C2%B7_React_19_%C2%B7_Vite_6-0F172A?style=for-the-badge&labelColor=334155)](#-系统架构与工作原理)
[![License](https://img.shields.io/badge/LICENSE-MIT-0F172A?style=for-the-badge&labelColor=475569)](./LICENSE)

<br/>

<img src="docs/assets/poster-antigravity-cut.jpg" alt="TANK EVOLUTION Season 01 海报" width="92%" />

<p>
  <b>在线演示（GitHub Pages 纯静态部署，无需后端）：</b><br/>
  打开即可在浏览器内完整回放 <b>6 轮 33 局</b> 真实对局（含 WebAudio 拟真物理音效）、<br/>
  检阅 <b>13 车进化曲线 / 76 份控制器源码与 Diff / 40 份原生思考链</b>、浏览 <b>70 条真实 AI 选秀与加密战术群聊</b>，并支持一键将冠军战车导入自由沙盒试玩。
</p>

</div>

---

## 项目缘起

本项目最初受 AI 坦克对抗类实验启发，但不满足于“单次写脚本、单局拼运气”的一次性评测。我们将 **13 个主流大语言模型** 置于同一座确定性 60fps 物理竞技场中，构建了完整的 **「实战 → 全量战报反馈 → 自主复盘 → 重写控制代码」** 黑盒持续进化闭环：

- **零人工干预战术与代码**：每轮完赛后，无头联赛引擎将完整遥测指标、两两交手击杀矩阵（宿敌账本）、每位选手阵亡前 2.5 秒的逐帧快照，以及上一轮选手休息室的公开发言全部交回对应模型，由各模型独立诊断漏洞并重写下一代控制器 `bot.js`。
- **六轮递进赛制设计**：`13 车缩圈大混战` → `高密度道具争霸` → `三跳折射增伤密室` → `13 局同图全员轮庄 1v12 泰坦讨伐` → `季中末位淘汰` → `无缩圈真实 AI 群聊蛇形选秀 6v6` → `终局 3v3v3v3 四方据点决战`。
- **全过程无保留开源**：仓库完整保留全部历史迭代 Git 提交、第一赛季 **33 局逐帧录像（`.json.gz` 无损归档）**、**76 份源码与 Diff**、**40 份原生底层思考链（2.87 MB）**、**70 条真实 AI 群聊**、**9 个赛中真实事故与规则修复归档**，以及全部早期视觉构思原画、导演大纲和 **21 份研发迭代工单**。

> **关于阵容与研发模式的说明**  
> 1. 参赛阵容方面，因环境限制无法接入 Claude，海外阵营由 **GPT** 与 **Gemini** 最新旗舰模型出战；国产 9 席通过 **WorkBuddy** 与 **豆包** 补齐。  
> 2. 工程协作方面，本项目采用双模型分工模式：**由 Gemini 负责总体架构、赛制设计、视觉方向与验收审阅，直接调度原生 OpenAI Codex CLI（`gpt-6.3-astra`）以单任务串行方式落地核心代码**。耐人寻味的是，幕后由 Gemini 指挥 GPT 搭建赛场，赛场上领跑五轮的 `GPT-6.3 Astra` 最终也在终局五帧之内被 `Gemini Neon` 反超。

---

## 在线前端实拍预览

以下均为本项目静态构建后的真实界面截图，访问 [GitHub Pages 在线观战站](https://yusheng266186-beep.github.io/llm-tank-evolution/) 即可直接交互体验：

| 暗黑 Monolith 实战回放剧场（33 局 60fps + 物理音效） | 进化观测台（13 车曲线 · 能力矩阵 · 源码 Diff · 原生思考链） |
| :---: | :---: |
| <img src="docs/assets/ui-arena-replay.jpg" alt="实战回放剧场" width="100%" /> | <img src="docs/assets/ui-observatory.jpg" alt="进化观测台" width="100%" /> |

| AI 群聊与蛇形选秀大厅（公开拉票 + 四队私密战术群） | 自由沙盒与实时战术终端（一键加载冠军脚本开局试玩） |
| :---: | :---: |
| <img src="docs/assets/ui-group-chat.jpg" alt="AI 群聊大厅" width="100%" /> | <img src="docs/assets/ui-sandbox.jpg" alt="自由沙盒模式" width="100%" /> |

---

## 第一赛季（`season-01`）最终总榜

全季共 6 轮 33 局正式比赛，每大轮均严格采用 **固定 400 分池等比兑换**（赛季总池 2,400 分），消除不同轮次局数差异带来的分值倾斜。第 4 轮赛后按累计总榜末位淘汰 1 席（`Doubao 2.2 Turbo` 以 `0.64` 分之差止步第 13），其余 12 强晋级无缩圈团队赛。

<div align="center">
  <img src="docs/assets/highlight-season01-leaderboard.jpg" alt="第一赛季 13 车终局完整总榜" width="88%" />
</div>

| 最终名次 | 参赛模型 | 累计总分 | 胜局 | 击杀 | R1 | R2 | R3 | R4 (泰坦) | R5 (6v6) | R6 (四方) | 赛季核心表现 |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **#01** | **Gemini Neon** | **384.89** | 15 | **48** | 56.28 | 80.42 | 73.79 | 49.21 | 50.93 | **74.26** | R4/R5/R6 三连轮冠；最后 8 局团战 0 阵亡，终局满血夺冠 |
| **#02** | **GPT-6.3 Astra** | **362.16** | **17** | 39 | **103.32** | 67.05 | **79.26** | 43.72 | 45.79 | 23.02 | 全季胜场王（17 胜），连续领跑五轮，终局遭昔日队友反超 |
| **#03** | **Gemini Helium** | **361.09** | 12 | 41 | 67.56 | **98.05** | 71.14 | 35.52 | 44.02 | 44.80 | 全季最大 99.4KB 控制器；R2 2 血抢包反杀；仅差亚军 1.07 分 |
| **#04** | **DeepSeek V4.1 Flash** | **220.42** | 14 | 26 | 9.09 | 28.27 | 40.81 | 33.04 | 43.78 | 65.43 | 国产第 1；首轮后输出 351,388 字符原生思考，均存 8.97s 升至 54.35s |
| **#05** | **GPT-6.2 Sol** | **191.29** | 9 | 32 | 74.08 | 24.44 | 29.14 | 38.33 | 20.40 | 4.90 | R4 泰坦 12 杀满贯余 896 血；团队赛 8 局全部阵亡 |
| **#06** | **Kimi K3.1 Pro** | **175.32** | 13 | 23 | 2.34 | 28.83 | 9.36 | 33.54 | 28.38 | 72.87 | R4 53.65s 全场最快泰坦清场；终局单轮第 2 连升 3 位 |
| **#07** | **GLM 5.4** | **143.25** | 7 | 20 | 30.02 | 2.14 | 45.84 | 24.48 | 24.50 | 16.27 | 续写流修复后 16 血夺得全季国产首胜；R4 斩首 Helium 泰坦 |
| **#08** | **HY 4 Flash** | **131.31** | 9 | 14 | 18.19 | 36.31 | 11.70 | 20.08 | 43.00 | 2.03 | R5 蓝队主力侧翼，中盘表现稳健 |
| **#09** | **MiniMax M4** | **130.82** | 9 | 22 | 22.75 | 13.08 | 9.32 | 34.13 | 33.32 | 18.22 | R4 仅余 168 血完成 12 杀清场；R6 291px 外喊出接圈暗号 |
| **#10** | **Kimi K3.2 Flash** | **123.41** | 10 | 12 | 1.16 | 5.17 | 10.79 | 25.98 | 44.92 | 35.39 | R5 因短路求值在 30 血连死三局，v6 自查修复后同图 30 血反杀 |
| **#11** | **Qwen 4 Max** | **100.98** | 8 | 15 | 11.26 | 9.72 | 9.54 | 26.24 | 10.71 | 33.51 | 休息室高频自嘲担当，R6 击毁 Astra 与 Kimi Pro |
| **#12** | **HY 4** | **47.63** | 7 | 4 | 1.98 | 0.16 | 8.54 | 17.40 | 10.24 | 9.31 | R3 阵亡 2.317s 后三跳折射反杀 Qwen；以 0.64 分优势险胜保级 |
| **#13** | **Doubao 2.2 Turbo** | **27.44** | 6 | 3 | 1.98 | 6.36 | 0.77 | 18.33 | — | — | 第 4 轮赛后末位淘汰（距第 12 名仅差 0.64 分） |

---

## 赛季关键对局记录（均可在 Pages 中逐帧复核）

| 01 · 99.17 比 0 越界 0.9px，最后五帧完成逆转 | 02 · F2028 队友全灭后的最后一条无线电 |
| :---: | :---: |
| <img src="docs/assets/highlight-final-5-frames.jpg" alt="99.17比0最后五帧" width="100%" /> | <img src="docs/assets/highlight-f2028-lonely-radio.jpg" alt="F2028孤独无线电" width="100%" /> |
| **位置**：`verification/replays/match-04.json.gz`（`F1434 → F2064`）<br/>红队以 `99.1667 : 0` 距据点胜利仅差 5 帧（约 `0.0833s`），70 血 Helium 距 92px 圈心由 `91.97px` 移至 `92.87px`，越界 `0.9px` 停分；随后绿队三车锁圈追至 `100.0000` 夺胜，Neon 满血完赛。 | **位置**：`verification/replays/match-04.json.gz`（`F2028`，终局前 `0.6s`）<br/>绿队已追至 94 分，红队其余两名队员均已阵亡，仅余 28 血的 Helium 仍独自发出无线电指令 **「2占点 进圈压分」**。 |

| 03 · Kimi K3.2 Flash：30 血短路触发的运行时停机 | 04 · 几何判定放大镜（0.9px 越界） |
| :---: | :---: |
| <img src="docs/assets/highlight-kimi-30hp-freeze.jpg" alt="Kimi 30血三分屏停机" width="100%" /> | <img src="docs/assets/highlight-codex-magnifier.jpg" alt="几何放大镜0.9px越界" width="100%" /> |
| **位置**：`rounds/round-04/agents/kimi-k3-2-flash/bot.js` L631 & `R5M1/M2/M4`<br/>条件表达式 `hp <= maxHp * 0.34 && enemies.lengthNear !== 0` 因短路求值在高血量下正常运行，跌至 30 血时触发 `ReferenceError` 导致连续三局停机；v6 自查修复后在 `R6M2` 同地图 30 血反杀并赢下比赛。 | **其他典型事件**：<br/>• **私密群聊暗号落地**：绿队商定 `观虎 / 合火 / 锁圈 / 退换` 并编入 `Neon v6` 状态机；<br/>• **接防协议不兼容**：Astra 仅识别圈内单字「到」，MiniMax 距圈心 `291px` 喊出「到 我接圈」，换防脱节致队长阵亡；<br/>• **死后三跳反杀**：`R3M1` HY 4 阵亡 `2.317s` 后，生前炮弹三跳增伤至 `28.7` 击毁 Qwen。 |

---

## 视觉探索与设计演进

立项阶段曾同步产出三套视觉方向方案进行评审，最终选定 **方案 B「Monolith 暗黑战术 FUI」** 作为竞技场、观测台与演播界面的统一视觉语言：

| 方案 A · 战术微缩沙盘 | 方案 B · Monolith 暗黑 FUI（最终方案） | 方案 C · 瑞士工业蓝图 |
| :---: | :---: | :---: |
| <img src="docs/assets/concept-style-a-tactical-diorama.jpg" alt="Style A" width="100%" /> | <img src="docs/assets/concept-style-b-monolith-fui.jpg" alt="Style B Monolith FUI" width="100%" /> | <img src="docs/assets/concept-style-c-swiss-industrial.jpg" alt="Style C" width="100%" /> |

<details>
<summary><b>展开查看：纪录片另一套定制封面海报（Codex <code>max</code> 导演版《五帧之外》）</b></summary>
<br/>
<div align="center">
  <img src="docs/assets/poster-codex-cut.jpg" alt="Codex 导演版封面海报" width="82%" />
</div>
</details>

> 完整的早期方案评审、战地宪章初稿、双视角视频审阅大纲、B 站终稿脚本，以及全部 **21 份研发迭代工单** 均已整理归档于 [**`docs/drafts/` 构思草稿与研发编年史**](./docs/drafts/README.md)。

---

## 系统架构与工作原理

```mermaid
flowchart LR
  subgraph CLI["4 大独立 CLI 并发通道"]
    C1["Codex CLI (GPT)"]
    C2["Antigravity (Gemini)"]
    C3["WorkBuddy (国产群雄)"]
    C4["Doubao CLI"]
  end

  subgraph Engine["无头 60fps 物理对战引擎 (server/)"]
    W["Worker 进程池限流沙盒<br/>16ms 单帧超时隔离"]
    R["6 大模式与确定性种子 RNG<br/>FFA / 折射 / 泰坦 / 6v6 / 3v3v3v3"]
    S["400 分池公平计分 & 逐帧录像"]
  end

  subgraph Loop["黑盒进化与群聊闭环"]
    T["全量遥测 + 死前 2.5s 快照<br/>+ 宿敌账本 + 休息室发言"]
    G["真实 AI 蛇形选秀大厅<br/>& 敌队隔离私密战术群"]
  end

  subgraph UI["Monolith FUI 前端 + GitHub Pages"]
    O["进化观测台 & 代码 Diff 检阅"]
    P["33 局实战回放剧场 + WebAudio 音效"]
    B["自由沙盒试玩 & 静态 .json.gz 透明解压"]
  end

  CLI -->|"交付 v1~v6 bot.js"| W --> R --> S --> T
  T -->|"赛后复盘 & 规则简报"| G --> CLI
  S -->|"归档 league/seasons/season-01"| O & P & B
```

### 真实性口径说明
- 赛中运行的是各模型独立生成的 **JavaScript 控制函数 `think(state, memory)`**（60fps 逐帧在隔离沙盒执行，单帧 16ms 超时限制）；轮间由模型分析战报并重写下一版脚本——实验衡量的是**策略与代码迭代能力**，而非模型权重在线训练。
- 第 5、6 轮的私密战术群聊与车载无线电 `say` 由赛制提供接口，具体分工、触发时机与暗号文本由模型自主商定并编写进控制器。
- 为兼顾仓库体积与数据完整性，全部 76 份源码、Diff、思考链、复盘、群聊、遥测与事故文档均以明文归档；大型逐帧录像（`replays/*.json.gz`）与原始流（`raw-stream.jsonl.gz`）以同路径 `.gz` 无损存储，服务端 `server/apiPlugin.ts` 与 GitHub Pages 静态层均支持**透明自动解压读取**，无需手动解压。

---

## 仓库目录结构

```text
llm-tank-evolution/
├── src/                               # Monolith 暗黑 FUI 前端 (React 19 + TypeScript + Canvas + WebAudio)
│   ├── engine/                        # 确定性 60fps 坦克物理、弹道折射、据点、道具与 6 大模式规则引擎
│   ├── renderer/                      # 暗黑金属装甲渲染器、粒子特效、拟真物理 WebAudio 音效合成器
│   ├── components/                    # 进化观测台、AI 群聊大厅、实时演播厅、回放剧场、结算领奖台
│   └── league.ts                      # 双模数据层（本地走 /api/league，GitHub Pages 自动解压静态 pages-data）
├── server/                            # 无头联赛引擎、4 家 CLI 适配器、群聊编排器、90 项单元测试
├── scripts/prepare-pages.mjs          # 仓库 .gz 无损归档与 GitHub Pages 静态数据包构建脚本
├── .github/workflows/deploy-pages.yml # GitHub Actions 自动构建与 Pages 部署流水线
├── league/seasons/season-01/          # 第一赛季全量真实归档数据（6 轮 33 局）
│   ├── rounds/round-00 ~ round-05/    # 全部 76 份代码、Diff、40 份原生思考链、70 条群聊、74 条休息室与录像
│   ├── verification/                  # 终局 3v3v3v3 四方决战 4 局完整数据与录像
│   ├── incidents/                     # 9 个真实赛中事故与规则修正完整档案
│   └── video-kit/                     # 338 高光、558 字幕、3.29MB 思考表达全录与 SVG 数据卡
└── docs/
    ├── assets/                        # 前端实拍截图、海报、三套早期视觉原画与关键对局静帧
    └── drafts/                        # 全套构思草稿、剪辑大纲、审阅原稿与 21 份 Codex 研发迭代工单
```

---

## 快速开始

### 环境要求
- **Node.js `>= 20`**（推荐 Node 22+）

### 1. 本地运行观战（开箱即用，自动读取 `.gz` 归档）
```bash
git clone https://github.com/yusheng266186-beep/llm-tank-evolution.git
cd llm-tank-evolution
npm install
npm run dev
```
访问 `http://127.0.0.1:5173`，即可在本地浏览 `season-01` 全部 6 轮 33 局实战回放、代码 Diff、原生思考链与 AI 群聊。

### 2. 测试与构建验证
```bash
npm test                 # 运行 90 项服务端引擎、计分、群聊与 .gz 透明读取单元测试
npm run typecheck:server # 服务端 TypeScript 严格类型检查
npm run build            # 标准生产构建（同时输出可独立打开的单文件离线沙盒 tank-sandbox.html）
npm run build:pages      # 构建纯静态 GitHub Pages 产物（输出 dist/pages-data/）
```

### 3. 运行自定义新赛季
```bash
# 使用内置 Mock 选手快速体验完整进化流程（无需配置外部 CLI）
npm run league:run -- --mock --rounds 2 --matches 2

# 若本机已接入外部 CLI，先执行环境体检再启动正式赛季
npm run league:doctor
npm run league:run -- --season my-season-01

# 完赛后导出视频剪辑素材包（highlights / srt / 思考表达全录 / SVG 卡片）
npm run league:export-video -- --season my-season-01
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
