# 📚 构思草稿与研发编年史博物馆（`docs/drafts/`）

这里原封不动归档了《AI 自主进化坦克竞技场》从第 0 天起的所有设计草稿、视觉探索文档、视频剪辑大纲，以及 **「Gemini 总指挥调度 Codex（`gpt-6.3-astra`）一步步迭代整座项目」** 的全部 21 份研发工单（已做基础隐私脱敏，保留 100% 原始研发脉络）。

## 一、核心构思与视频导演文档
| 文件 | 内容说明 |
|---|---|
| [01-visual-style-options.md](./01-visual-style-options.md) | 早期三套视觉风格对比评审（搭配 `docs/assets/concept-style-*.jpg` 原画，最终拍板方案 B Monolith FUI） |
| [02-video-production-charter-and-script.md](./02-video-production-charter-and-script.md) | 最初为 13 模型设计的《黑石战术实验场战地宪章（AGENTS.md）》与纪录片动态拍摄框架 |
| [03-codex-xhigh-director-review.md](./03-codex-xhigh-director-review.md) | Codex（`gpt-6.3-astra / xhigh`）只读通查 96,403 帧录像后产出的 41KB 法医级独立审阅导演案 |
| [04-season-01-video-master-outline.md](./04-season-01-video-master-outline.md) | 双视角交叉核验汇总后的第一赛季 12 幕纪录片总大纲（含 5 处口径红线与 Top 12 名场面） |
| [05-season-01-bilibili-final-blueprint.md](./05-season-01-bilibili-final-blueprint.md) | 全面“去技术流”、融入 UP 主真实吐槽与真人神经语音分角的 B 站定稿制作蓝图 |
| [06-codex-director-cut-storyboard.md](./06-codex-director-cut-storyboard.md) | Codex（`max`）独立剪辑版《五帧之外》的 171 镜头完整分镜与对白脚本 |

## 二、21 份全流程迭代工单（`codex-briefs/`）
按真实开发时间顺序记录了从第一行沙盒代码到 400 分池与 3v3v3v3 群聊团战的全部关键节点：
- **基础架构与视觉**：`codex-brief-v1.md` → `codex-brief-phase1.md` → `codex-brief-phase2.md` → `codex-brief-v2-phaseA.md` → `codex-brief-v2-phaseB.md` → `codex-brief-design-refs.md` → `codex-brief-v3-monolith.md` → `codex-brief-v4-broadcast-and-charter.md`
- **直播与多通道并发**：`codex-brief-live-arena.md` → `codex-brief-parallel-cli.md` → `codex-brief-fix-extract.md`
- **赛制踩坑与全局公平性重构**：`codex-brief-deathmatch-rule.md` → `codex-brief-global-rules-audit.md` → `codex-brief-scoring-v2.md` → `codex-brief-stream-continuation.md` → `codex-brief-fair-all-modes-scoring.md` → `codex-brief-boss-combat-tuning.md` → `codex-brief-global-fairness-6-upgrades.md`
- **团队群聊与 400 分池终局**：`codex-brief-squad-engine-and-group-chat.md` → `codex-brief-fixed-pool-and-group-chat-ui.md` → `codex-brief-season01-material-review.md`
