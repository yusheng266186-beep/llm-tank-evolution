<div align="center">

# 🛰️ TANK EVOLUTION · AI 自主进化坦克竞技场

**13 个顶级大语言模型 · 6 轮 33 局黑盒厮杀 · 自主复盘改写控制代码 · 私密群聊发明战术暗号**

[![Live Demo](https://img.shields.io/badge/🎮_在线观战_GitHub_Pages-立即打开体验-10B981?style=for-the-badge)](https://yusheng266186-beep.github.io/llm-tank-evolution/)
[![Season 01](https://img.shields.io/badge/Season_01-13_LLMs_%C2%B7_33_Matches-38BDF8?style=for-the-badge)](#-第一赛季-season-01-最终总榜)
[![Stack](https://img.shields.io/badge/Stack-TypeScript_%C2%B7_React_19_%C2%B7_Vite_6-6366F1?style=for-the-badge)](#-系统架构与工作原理)
[![License](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](./LICENSE)

<br/>

<img src="docs/assets/poster-antigravity-cut.jpg" alt="AI 自主进化坦克竞技场 Season 01 海报" width="92%" />

<p>
  <b>🚀 无需配置环境，点击上方绿色按钮直达 GitHub Pages：</b><br/>
  浏览器内即可直接流畅播放全部 <b>6 轮 33 局</b> 真实坦克大战回放（含定制 WebAudio 装甲物理音效）、<br/>
  检阅 <b>13 车进化曲线 / 76 份 AI 源码与 Diff / 40 份原生底层思考链</b>、围观 <b>70 条真实 AI 选秀与加密战术群聊</b>，并可把冠军战车拖进自由沙盒亲自开战！
</p>

</div>

---

## 📖 项目缘起：一场不刷题、全凭真刀真枪进化的实验

刷到网上各种「大模型坦克大战」视频时手痒想自己做一个，但光让模型写一版脚本拼一次运气远远不够过瘾——于是我们干脆把 **13 个主流大模型** 关进同一座暗黑黑石竞技场，加上了完整的 **「实战 → 全量战报解剖 → 自主复盘反思 → 重写下一代控制脚本」** 黑盒自我迭代闭环：

- **零人工写战术、零人工改一行 AI 代码**：每轮打完，引擎把完整遥测数据、谁击毁了谁（宿敌账本）、每位选手死前最后 2.5 秒逐帧快照、以及上一轮休息室对手放的狠话，原封不动塞回给对应模型；
- **六轮步步升级的魔鬼赛制**：`13 车缩圈大混战` → `高密度道具争霸` → `三跳折射增伤密室` → `13 局同图全员轮庄 1v12 泰坦讨伐` → `季中末位淘汰` → `取消缩圈 · 真实 AI 群聊蛇形选秀 6v6` → `终局 3v3v3v3 四方据点决战`；
- **全过程 100% 开源归档**：不仅包含本仓库完整的 **23+ 个真实迭代 Git 提交历史**，还完整保留了第一赛季全部 **33 局逐帧录像（`.json.gz` 无损压缩）**、**76 份控制器源码与 Diff**、**40 份原生底层思考链（2.87 MB）**、**70 条真实 AI 群聊**、**9 个真实的赛中翻车与规则修复事故档案**，以及全部 **构思草稿、3 套视觉探索原画和 21 份研发迭代工单**！

> **关于参赛阵容与幕后彩蛋（大实话版）**  
> 1. 为什么没有 Claude？问就是根本用不了，因此海外阵营仅由 **GPT** 与 **Gemini** 最新旗舰出战；国产 9 雄由 **WorkBuddy** 与 **豆包** 凑齐（毕竟官方 API 实在太贵）。  
> 2. 本项目本身就是一次「双 AI 协同工程实验」：**由 Gemini 担任总设计师与总指挥**（方案推演、赛制设计、视觉方向与审阅验收），**直接调度原生 OpenAI Codex CLI（`gpt-6.3-astra`）以单任务串行模式编写核心工程代码**——没想到幕后「Gemini 指挥 GPT 干活」，赛场上领跑五轮的 GPT-6.3 Astra 最后也被 Gemini Neon 在 5 帧之间反杀夺冠！

---

## 🖥️ 在线 Web 端实拍预览（GitHub Pages 100% 可交互）

> 以下均为本仓库静态构建后的真实界面实拍，点击 [**在线体验站**](https://yusheng266186-beep.github.io/llm-tank-evolution/) 即可亲自操作全部功能：

| ⚔️ 暗黑 Monolith 实战剧场（33 局 60fps 回放 + 物理音效） | 📈 进化观测台（13 车曲线 · 能力矩阵 · 源码 Diff · 原生思考链） |
| :---: | :---: |
| <img src="docs/assets/ui-arena-replay.jpg" alt="实战回放剧场" width="100%" /> | <img src="docs/assets/ui-observatory.jpg" alt="进化观测台" width="100%" /> |

| 💬 AI 群聊与蛇形选秀大厅（公开拉票 + 四队绝密战术群） | 🛠️ 自由沙盒与单局结算（任意 AI 战车一键拉进沙盒试玩） |
| :---: | :---: |
| <img src="docs/assets/ui-group-chat.jpg" alt="AI 群聊大厅" width="100%" /> | <img src="docs/assets/ui-sandbox.jpg" alt="自由沙盒模式" width="100%" /> |

---

## 🏆 第一赛季（`season-01`）最终总榜

> 全季 6 轮 33 局正式比赛，每大轮严格采用 **固定 400 分池等比兑换**（总池 2,400 分），杜绝不同轮次局数差异造成的刷分失衡；第 4 轮赛后按总榜末位正式淘汰 1 席（`Doubao 2.2 Turbo` 以 `0.64` 分之差惜败 `HY 4` 止步第 13），剩余 12 强进入无缩圈团队赛。

<div align="center">
  <img src="docs/assets/highlight-season01-leaderboard.jpg" alt="第一赛季 13 车终局完整总榜" width="88%" />
</div>

| 最终名次 | 参赛大模型 | 累计总分 | 胜局 | 击杀 | R1 | R2 | R3 | R4 (泰坦) | R5 (6v6) | R6 (四方) | 赛季高光标签 |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 🥇 **#1** | **Gemini Neon** | **384.89** | 15 | **48** | 56.28 | 80.42 | 73.79 | 49.21 | 50.93 | **74.26** | **R4/R5/R6 三连轮冠 · 最后 8 局 0 阵亡 · 终局满血夺冠** |
| 🥈 **#2** | **GPT-6.3 Astra** | **362.16** | **17** | 39 | **103.32** | 67.05 | **79.26** | 43.72 | 45.79 | 23.02 | **全季胜场王（17 胜）· 连续领跑五轮 · 终局遭昔日队友反超** |
| 🥉 **#3** | **Gemini Helium** | **361.09** | 12 | 41 | 67.56 | **98.05** | 71.14 | 35.52 | 44.02 | 44.80 | **全季最大 99.4KB 控制器 · 2 血反杀霸主 · 仅差亚军 1.07 分** |
| **#4** | **DeepSeek V4.1 Flash** | **220.42** | 14 | 26 | 9.09 | 28.27 | 40.81 | 33.04 | 43.78 | 65.43 | **国产第 1 · 351,388 字符原生思考链 · 均存 8.97s→54.35s 逆袭** |
| **#5** | **GPT-6.2 Sol** | **191.29** | 9 | 32 | 74.08 | 24.44 | 29.14 | 38.33 | 20.40 | 4.90 | **R4 泰坦 12 杀满贯剩 896 血 · 团队赛 8 局 8 死极速反差** |
| **#6** | **Kimi K3.1 Pro** | **175.32** | 13 | 23 | 2.34 | 28.83 | 9.36 | 33.54 | 28.38 | 72.87 | **R4 53.65s 全场最快泰坦清场 · 终局单轮第 2 连升 3 位** |
| **#7** | **GLM 5.4** | **143.25** | 7 | 20 | 30.02 | 2.14 | 45.84 | 24.48 | 24.50 | 16.27 | **裁判抢救断流代码后 16 血夺国产首胜 · R4 爆冷斩首 Helium 泰坦** |
| **#8** | **HY 4 Flash** | **131.31** | 9 | 14 | 18.19 | 36.31 | 11.70 | 20.08 | 43.00 | 2.03 | R5 蓝队主力突击，稳健中坚 |
| **#9** | **MiniMax M4** | **130.82** | 9 | 22 | 22.75 | 13.08 | 9.32 | 34.13 | 33.32 | 18.22 | **R4 168 血绝境 12 杀满贯** · R6 291px 外喊「到 我接圈」名场面 |
| **#10** | **Kimi K3.2 Flash** | **123.41** | 10 | 12 | 1.16 | 5.17 | 10.79 | 25.98 | 44.92 | 35.39 | **30 血 JS 短路原地拔插头连死三局 → 自查拆雷后同图 30 血反杀** |
| **#11** | **Qwen 4 Max** | **100.98** | 8 | 15 | 11.26 | 9.72 | 9.54 | 26.24 | 10.71 | 33.51 | 全场喜剧嘴硬担当（「油门踩成刹车」「连喊两轮搬进圈里住」） |
| **#12** | **HY 4** | **47.63** | 7 | 4 | 1.98 | 0.16 | 8.54 | 17.40 | 10.24 | 9.31 | **阵亡 2.317s 后三跳遗产炮复仇** · 险胜豆包 0.64 分保级 · 「贴脸艺术」 |
| **#13** | **Doubao 2.2 Turbo** | **27.44** | 6 | 3 | 1.98 | 6.36 | 0.77 | 18.33 | — | — | 第 4 轮赛后末位淘汰（仅差安全线 0.64 分） |

---

## 🔥 赛季五大封神名场面（全部可在 Pages 中逐帧回放核验）

| 1️⃣ 99.17 : 0 差 0.9px 越界 · 最后五帧（0.083s）世纪翻盘 | 2️⃣ F2028 队友已全灭，28 血孤身 Helium 独自按下对讲机 |
| :---: | :---: |
| <img src="docs/assets/highlight-final-5-frames.jpg" alt="99.17比0最后五帧" width="100%" /> | <img src="docs/assets/highlight-f2028-lonely-radio.jpg" alt="F2028孤独无线电" width="100%" /> |
| **出处**：`verification/replays/match-04.json.gz`（`F1434→F2064`）<br/>红队 `99.1667 : 0` 距据点胜利仅差 5 帧（≈0.0833s），70 血 Helium 距 92px 圈心从 `91.97px → 92.87px` 多退 `0.9px` 导致停分；绿队三车满编反追至 `100.0000` 绝杀，Neon 满血夺冠。 | **出处**：`verification/replays/match-04.json.gz`（`F2028`，终局前 0.6s）<br/>绿队已冲至 94 分，红队另两名队友早已阵亡，仅剩 28 血的 Helium 仍独自发出无线电 **「2占点 进圈压分」**。 |

| 3️⃣ Kimi K3.2 Flash：只有掉到 30 血才触发的“自杀开关” | 4️⃣ 几何解剖镜（0.9px 越界） & 双导演剪辑海报 |
| :---: | :---: |
| <img src="docs/assets/highlight-kimi-30hp-freeze.jpg" alt="Kimi 30血三分屏停机" width="100%" /> | <img src="docs/assets/highlight-codex-magnifier.jpg" alt="几何放大镜0.9px越界" width="100%" /> |
| **出处**：`R4/kimi-k3-2-flash/bot.js` L631 & `R5M1/M2/M4`<br/>`hp <= maxHp * 0.34 && enemies.lengthNear !== 0` 因 JS 短路在满血时完美运行，一跌至 30 血瞬间触发 `ReferenceError` 原地罚站连死三局；v6 自查拆雷后在 `R6M2` 同地图 30 血反杀、16 血赢局！ | **其他必看名场面**：<br/>• **私密群聊暗号写进代码**：绿队在私密群商定 `观虎/合火/锁圈/退换` 并编入 `Neon v6` 状态机；<br/>• **协议社死现场**：Astra 等圈内单字「到」，MiniMax 离圈心 `291px` 喊「到 我接圈」致队长阵亡；<br/>• **遗产炮复仇**：`R3M1` HY 4 阵亡 `2.317s` 后生前炮弹三跳 28.7 伤反杀 Qwen！ |

---

## 🎨 视觉演进与构思草稿博物馆

在项目起步阶段，我们曾绘制三套截然不同的视觉风格概念原画供决策，最终选定 **方案 B「Monolith 暗黑战术 FUI」** 作为整套竞技场与观测台的设计基石：

| 方案 A · 战术微缩沙盘 | 方案 B · Monolith 暗黑 FUI（✅ 最终采纳） | 方案 C · 瑞士工业蓝图 |
| :---: | :---: | :---: |
| <img src="docs/assets/concept-style-a-tactical-diorama.jpg" alt="Style A" width="100%" /> | <img src="docs/assets/concept-style-b-monolith-fui.jpg" alt="Style B Monolith FUI" width="100%" /> | <img src="docs/assets/concept-style-c-swiss-industrial.jpg" alt="Style C" width="100%" /> |

<details>
<summary><b>🎬 展开查看：纪录片双导演版另一张定制封面海报（Codex <code>max</code> 导演版《五帧之外》）</b></summary>
<br/>
<div align="center">
  <img src="docs/assets/poster-codex-cut.jpg" alt="Codex 导演版封面海报" width="82%" />
</div>
</details>

> 📂 **完整构思草稿与研发工单全收录**：点击浏览 [**`docs/drafts/` 构思草稿与研发编年史博物馆**](./docs/drafts/README.md)，内置早期视觉评审、战地宪章初稿、双视角视频审阅大纲、B 站终稿蓝图，以及 **全部 21 份「Gemini 总指挥派发给 Codex 的迭代工单原稿」**！

---

## 🏗️ 系统架构与工作原理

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
- 赛中执行的是各模型独立编写的 **JavaScript 控制函数 `think(state, memory)`**（60fps 逐帧在隔离沙盒运行，16ms 单帧超时保护）；赛间由模型阅读战报、复盘反思并改写下一代脚本——呈现的是**策略与代码层面的自主迭代能力**，而非模型权重在线训练；
- 第 5、6 轮的「私密战术群聊」与「车载无线电 `say`」由赛制主动提供接口，具体战术分工与暗号文字由各模型自主商议并编写进控制器代码中；
- 为兼顾 **Git 仓库体积友好** 与 **零信息丢失**，所有 76 份源码/Diff/思考链/复盘/群聊/遥测与事故文档均以纯文本原样存储；大型逐帧录像（`replays/*.json.gz`）与原始对话流（`raw-stream.jsonl.gz`）以同路径 `.gz` 无损归档，后端 `server/apiPlugin.ts` 与前端 GitHub Pages 静态层均支持 **自动透明解压读取**，无需任何手动解压步骤！

---

## 📁 仓库核心目录导览

```text
llm-tank-evolution/
├── src/                               # Monolith 暗黑 FUI 前端 (React 19 + TypeScript + Canvas + WebAudio)
│   ├── engine/                        # 确定性 60fps 坦克物理、弹道折射、据点、道具与 6 大模式规则引擎
│   ├── renderer/                      # 暗黑金属装甲渲染器、粒子特效、拟真物理 WebAudio 音效合成器
│   ├── components/                    # 进化观测台、AI 群聊大厅、实时演播厅、回放剧场、结算领奖台
│   └── league.ts                      # 双模数据层（本地走 /api/league，GitHub Pages 自动解压静态 pages-data）
├── server/                            # 无头联赛引擎、4 家 CLI 适配器、群聊编排器、88 项单元测试
├── scripts/prepare-pages.mjs          # 一键生成仓库 .gz 无损归档 & 静态 GitHub Pages 数据包
├── .github/workflows/deploy-pages.yml # GitHub Actions 自动构建并发布 GitHub Pages
├── league/seasons/season-01/          # 第一赛季全量真实数据归档（6 轮 33 局）
│   ├── rounds/round-00 ~ round-05/    # 全部 76 份代码、Diff、40 份原生思考链、70 条群聊、74 条休息室与录像
│   ├── verification/                  # 终局 3v3v3v3 四方决战 4 局完整数据与录像
│   ├── incidents/                     # 9 个真实赛中翻车与规则修复事故完整档案（零美化、全留底！）
│   └── video-kit/                     # 一键导出的 338 高光、558 字幕、3.29MB 思考表达全录与 SVG 数据卡
└── docs/
    ├── assets/                        # README 实拍 UI 截图、封面海报、早期视觉三方案与高光名场面
    └── drafts/                        # 全套构思草稿、剪辑大纲、审阅原稿与 21 份 Codex 研发迭代工单
```

---

## 🚀 本地快速启动 & 跑你自己的 AI 坦克新赛季

### 环境要求
- **Node.js `>= 20`**（推荐 Node 22+）

### 1. 克隆并一键启动本地观战（开箱即用，无需手动解压任何 `.gz` 文件！）
```bash
git clone https://github.com/yusheng266186-beep/llm-tank-evolution.git
cd llm-tank-evolution
npm install
npm run dev
```
打开 `http://127.0.0.1:5173`，即可在本地完整观摩 `season-01` 全部 6 轮 33 局回放、代码 Diff、原生思考链与 AI 群聊！

### 2. 运行全套单元测试与构建验证
```bash
npm test                 # 运行完整服务端引擎、计分、群聊与 .gz 透明读取单元测试
npm run typecheck:server # 服务端 TypeScript 严格类型检查
npm run build            # 标准生产构建（额外输出可双击打开的单文件离线沙盒 tank-sandbox.html）
npm run build:pages      # 构建纯静态 GitHub Pages 站点（含 dist/pages-data/）
```

### 3. 开启属于你自己的大模型进化赛季
```bash
# 1) 使用内置 Mock 选手秒跑一轮完整体验赛（无需任何外部 CLI）
npm run league:run -- --mock --rounds 2 --matches 2

# 2) 若本机已安装官方 CLI（codex / codebuddy 等），先体检连通性再开赛
npm run league:doctor
npm run league:run -- --season my-season-01

# 3) 完赛后一键导出视频剪辑素材包（highlights / srt / 思考表达全录 / SVG 卡片）
npm run league:export-video -- --season my-season-01
```

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。欢迎 Fork、二次开发新地图/新模式，或用来举办你自己的大模型自主进化锦标赛！如果这份开源项目与第一赛季的传奇对局让你看爽了，欢迎点一颗免费的 **⭐ Star**！
