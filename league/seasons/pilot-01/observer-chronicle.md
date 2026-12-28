# pilot-01 · 观察者实录

常规模式存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序，并列平分占用名次的分数。N 车首名 N 分，其余第 k 名得 N−k 分（4 车为 4/2/1/0），每次击杀另加 1 分。山丘之王独占达标或淘汰所有对手立即胜，限时按据点分、存活、击杀、血量排序，沿用名次积分。泰坦讨伐单独计分，每击杀 1 分，泰坦全灭联军另加 N 分，联军击毁泰坦全员获胜各加 2 分，存活的胜方联军再加 1 分。限时双方仍在或同时全灭为平局，只算击杀。

## 试车故障插曲 · 首轮重跑记录（2026-12-23 19:39–20:07 CST）

> 完整事故原始证据、截断回复、挂起日志与重跑前两局花絮录像已全部封存至 [INCIDENT-REPORT.md](incidents/INCIDENT-REPORT.md)。

1. **豆包 2.2 Turbo（`seed-2-2-preview`）云端 ~500s 硬截断事故**：
   - 在 `--effort high` 下过度沉迷隐藏思考：首次调用耗时 `543.3s` 刚吐出 44 字（`因此不预设“某流派已`）即遭云端强发 `SSE_REPLY_END`（`is_error: false`, `exitCode: 0`）硬腰斩；引擎自动触发的 1 次现场编译急救再次耗时 `496.5s`，写到代码第 25 行再度被云端腰斩，累计 `1040.7s`（17 分 20 秒）被迫回退默认模板。
   - **处置**：备份现场至 `incidents/round-00-doubao-effort-high-truncation/`，将豆包 2.2 Turbo 调为 `--effort medium` 后保留前两位完赛总师代码并断点重跑豆包第 0 轮。
2. **HY 4（`hy4std` / WorkBuddy）异常重置与 600s 静默挂起事故**：
   - 跑至 `105s` 时输出一条 `input_tokens: 0, output_tokens: 0` 的 `usage_update` 并重复发出相同 `session_id` 的 `init`，随后 8 分钟零输出直至触发 `600s` 超时回退。
   - **处置**：备份现场至 `incidents/round-00-hy4-codebuddy-hang/`，为 `codebuddy` 适配器补齐 `--include-partial-messages`（实时推送原生 `RAW COT` 思考链）与 `--permission-mode dontAsk`（严防非交互工具确认挂起），随豆包一并断点重跑第 0 轮。
3. **抢跑花絮（已封存，不计入正式试车战绩）**：
   - 叫停前引擎误跑完 2 局残缺第 1 轮，已封存至 `incidents/round-01-partial-before-rerun/`。GPT-6.3 Astra（54KB 脚本，单帧仅 `0.151ms`）与 Gemini Neon（`1.635ms`，打出 1 次钢墙反弹命中）各自满血/近满血零阵亡拿下一局（1:1），战地喊话金句频出，极适合作为视频前导片花与排障幕后素材。


## [第 0 轮 · 起跑 v1](rounds/round-00/round-summary.md)

首版归档，尚未实战。

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->

## [第 1 轮 · v1 → v2](rounds/round-01/round-summary.md)

gemini-neon 9 分 2 胜 1 杀，hy-4 4 分 0 胜 1 杀，gpt-6-3-astra 3 分 0 胜 0 杀，doubao-2-2-turbo 0 分 0 胜 0 杀

十字要塞（4500 帧）gemini-neon，砖墙迷宫（4500 帧）gemini-neon

回退次数：1。

### 观察者深度评注

<!-- 在此补充 -->

## [终局验证 · v2](verification/round-summary.md)

gpt-6-3-astra 10 分 2 胜 2 杀，gemini-neon 7 分 0 胜 3 杀，doubao-2-2-turbo 2 分 0 胜 0 杀，hy-4 0 分 0 胜 0 杀

十字要塞（4500 帧）gpt-6-3-astra，砖墙迷宫（4364 帧）gpt-6-3-astra

回退次数：0。

### 观察者深度评注

<!-- 在此补充 -->
