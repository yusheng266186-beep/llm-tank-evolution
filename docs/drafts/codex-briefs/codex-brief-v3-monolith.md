# 全面视觉重构与 12 模型竞技架构工单（严格对标附件参考图 `design-refs/style-b-monolith-fui.png`）

## 核心目标
以附件视觉参考图 `design-refs/style-b-monolith-fui.png`（**Monolith Tactical Command FUI · 电影级暗黑战术指挥室**）为唯一视觉标准，**彻底告别塑料网游风与暖砂纸板风**，将整个前端（自由沙盒、实况直播间、进化观测台、录像回放剧场）全面重构为电影级暗黑精密战术指挥台；同时完成 **12 大模型竞技架构**（精确配置 12 个模型、12 车公平出生点、12 套暗底高辨识度 FUI 涂装色）。

> 注：16:9 广播录屏模式与剪辑素材包导出管线将在下一张独立工单落地；本工单请全力把 **按参考图的电影级视觉还原 + 12 模型架构** 做到极致精致！

## 一、1:1 对标参考图 `style-b-monolith-fui.png` 的视觉规范（核心硬要求）

### 1. 配色与排版系统（全面替换 `src/style.css`、`src/observatory.css`、`src/contours.svg`）
- **绝对暗黑工业磨砂基底**：
  - 主框架与侧栏底色：`#090C10` / `#0E1217`
  - 战场底板：`#0F141A` ~ `#151B22` 径向微妙深石墨暗光（无廉价高光渐变）
  - 面板卡片与浮层：`#12171E` 配超细锐利 `1px solid #232C37` 精密框线（直角或极微 `2px` 倒角，拒绝臃肿圆角 SaaS 卡片风），重要区块四角可点缀极细 `+` 测绘十字准星角标
  - 主文本：`#E8EEF5`，次文本：`#7E8E9F`，精密标尺/坐标：`#4E5E70`
  - 主强调信号色：冰青激光 `#22D3EE`（思维波形、激活态、实时聚焦），战术琥珀 `#F59E0B`（泰坦 Boss、热弹道、预警），朱砂红 `#EF4444`（击毁、缩圈危险区），冷翡翠 `#10B981`（编译通过、LIVE）
- **字体与数据质感**：
  - 数值、时间戳、标尺刻度、排行分全部使用等宽 `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace` + `font-variant-numeric: tabular-nums`；
  - 中文与标题采用锐利无衬线体，克制字重与间距，整体干净如高端科幻电影作战室大屏。

### 2. 战场画布全面重绘（`src/renderer/pieces.ts`、`src/renderer/canvas.ts`、`src/renderer/replay.ts`、`src/renderer/fx.ts`）
严格对照参考图 `style-b-monolith-fui.png` 消除一切卡通/塑料质感：
- **深石墨精密等高线地形底板**：
  - 保留程序化微细磨砂噪点（非粗糙杂点），叠加柔和流畅的暗灰青地形等高线曲线（含低调等高线高程标注如 `+1240`、`+1200`、`+1180`）与极细暗格线 + 稀疏 `+` 十字校准点；
  - 画布外框升级为参考图同款**精密测绘像素刻度尺**（顶部 `000, 100, 200 ... 1100`、左侧 `000, 100 ... 700` 带短刻度线，替代原先的暖砂字母数字框）。
- **玄武岩冷暗掩体与残垣材质（彻底干掉卡通橘红砖与亮塑料钢块）**：
  - **钢墙（`tile = 1`）**：厚重深玄武岩/暗钛金属几何切块（`#1E252E` → `#2B3440`），带定向立体投射软阴影、顶部斜切冷灰暗面与极细的**暗琥珀/冷钢高光折边**（像参考图里的工业金属防壁），完全无塑料铆钉卡通感；
  - **可破坏砖墙/混凝土掩体（`tile = 2`）**：深冷灰风化混凝土块与堆叠碎岩墙体（`#2C333C` / `#3A424D`），带定向软阴影与周边散布细小碎石渣；2 格与 1 格耐久展现锐利断裂缺口与碎石崩落层次；
  - **泥地（`tile = 3`）**：深暗淤泥洼地（`#151A1C` 叠加微弱暗纹与湿地深影轮廓），克制清晰不突兀；
  - **加速带（`tile = 4`）**：暗钛导轨底槽 + 流动的冰青/翡翠精密导流箭纹微光。
- **暗甲发光灯带隐身坦克 & 双联炮暗金泰坦 Boss**：
  - **普通坦克（12 模型）**：哑光深炭钛灰金属车体（`#1B212A` ~ `#2B3442`）+ 精密机械履带节纹 + 柔和真实地面软投影 + **高辨识度阵营识别发光色条/装甲镶边与炮塔色标**（彻底告别整辆车涂满糖果高饱和塑料漆的廉价感！在深黑战场上通过锐利的发光色条让 12 辆车一眼分辨）；
  - **泰坦 Boss（参考图正中主角级造型！）**：重型加宽暗钛八角重甲底盘 + 宽幅装甲履带 + 醒目**琥珀金机械高光条纹** + **双联修长重炮管** + 环绕的精密雷达准星刻度圆环；
  - **头顶标签精炼**：去掉笨重纯色大块牌子，改为超薄半透明暗底细边微标（色条 + 模型短名 + 超薄分段式血条 + 简洁喊话浮层）。
- **电影级热弹道、微火花与大气烟尘（`fx.ts` + `canvas.ts`）**：
  - **炮弹**：彻底告别粗大亮黄卡通糖果球！改为参考图同款**针状炽白热芯 + 极细拉长橙金/冰青热成像拖尾光束**（折射强化弹切换为炽烈电青/紫金锐利射线）；
  - **击中与墙面反弹**：迸发细密真实的**白炽→橙红微型碎火花四溅** + 极克制的细线冲击波圆环 + 半透明柔和飘散烟雾（坦克移动尾部与炮口开火释放极轻薄的暗灰尾烟，爆炸后留真实焦黑炭化弹坑与暗色碎石残骸）；
  - **据点圈（`koth`）与缩圈（`zone`）**：参考图中央那种**极细白色/冰青精密雷达准星刻度圆环**（带内外分度线、十字瞄准线与旋转刻度），毒圈外覆盖极淡的暗红警戒扫描纹，克制高级。

### 3. FUI 侧栏、实时思维波形与全站组件视觉统一（`TopBar.tsx`、`Arena.tsx`、`BotDrawer.tsx`、`LiveStudio.tsx`、`Observatory.tsx`、`EvolutionOverview.tsx`、`AgentInspector.tsx`、`ReplayPlayer.tsx`）
- **参考图同款右侧栏语言**：
  - 顶栏纤细冷峻（`#0B0E13` + 1px 底线），紧凑整合标题、模式切换、时间/轮次状态与操作图标；
  - 车库/排行榜融入参考图同款 **分段式 LED 进度条**（由一排微细矩形格组成的血量/积分条，视觉辨识度与科技感极强）；
  - 在「实况直播间」和「自由沙盒/观测台」的活跃思考模型区加入参考图同款 **实时冰青色动态思维波形（Canvas/SVG 频谱波形动画）** 与 **`[时间戳] OBSERVE / PREDICT / EVALUATE / DECIDE`** 风格的精密推理终端卡片；
  - 全面修正此前窄屏与宽表格（如 `EvolutionOverview` 的泰坦/联军多列表格）横向溢出细节，保证 1280×800 与 1440×900 均严丝合缝、无杂乱滚动条。

## 二、12 大模型竞技架构升级（`src/engine/types.ts`、`src/engine/maps.ts`、`league/config.example.json`、`league/config.json`、`src/bots/builtins.ts`）

### 1. 12 套暗底高辨识度 FUI 阵营色板与 12 个对称出生点
- 在 `src/engine/types.ts` 将 `colors` 扩展为 **12 种**专为深石墨底板精调的高区分度电影识别色（涵盖冰青 `#22D3EE`、朱砂橙 `#F97316`、钴蓝 `#3B82F6`、电紫 `#A855F7`、琥珀金 `#EAB308`、翡翠绿 `#10B981`、绯红 `#F43F5E`、薄荷青 `#2DD4BF`、珊瑚粉 `#FB7185`、亮靛蓝 `#6366F1`、石灰绿 `#84CC16`、纯钛白 `#E2E8F0`）。
- 在 `src/engine/maps.ts` 将 `spawns` 扩展为 **12 个**在全部 5 张内置固定地图上均**确保不落墙、彼此间距均衡、覆盖外围与侧翼**的安全出生点坐标（并经单测遍历全部 5 张预设地图验证 12 车同时生成零重叠零失败！）。
- 在 `src/game.ts` 与 `server/headless.ts` 中确保 12 车同场时（包括自由混战、1v11 泰坦讨伐、山丘之王、弹射暗室、规则突变场）均平稳流畅、积分公式与轮换出生点逻辑完美适配 12 车。

### 2. 写入用户拍板的 12 个正式参赛模型（4 vs 4 均衡 CLI 分配）
同步更新 `league/config.example.json` 与 `league/config.json`（保留现有结构与规则默认值，将 `competitors` 精确更新为以下 12 位正式选手，并补齐对应 `league/competitors/<id>/` 空目录）：
1. `gpt-6-3-astra`｜名称 `GPT-6.3 Astra`｜`adapter: "codex"`｜`model: "gpt-6.3-astra"`｜`effort: "high"`
2. `gpt-6-2-sol`｜名称 `GPT-6.2 Sol`｜`adapter: "codex"`｜`model: "gpt-6.2-sol"`｜`effort: "high"`
3. `gemini-neon`｜名称 `Gemini Neon`｜`adapter: "agy"`｜`model: "gemini-4-neon-high"`
4. `gemini-helium`｜名称 `Gemini Helium`｜`adapter: "agy"`｜`model: "gemini-helium-high"`
5. `doubao-2-2-turbo`｜名称 `Doubao 2.2 Turbo`｜`adapter: "doubao"`｜`model: "seed-2-2-preview"`｜`effort: "high"`
6. `kimi-k3-1-pro`｜名称 `Kimi K3.1 Pro`｜`adapter: "doubao"`｜`model: "person-kimi-k3-1-pro-261111"`｜`effort: "high"`
7. `kimi-k3-2-flash`｜名称 `Kimi K3.2 Flash`｜`adapter: "doubao"`｜`model: "person-kimi-k3-2-flash"`｜`effort: "high"`
8. `deepseek-v4-1-flash`｜名称 `DeepSeek V4.1 Flash`｜`adapter: "doubao"`｜`model: "person-deepseek-v4-1-flash-261017"`｜`effort: "high"`
9. `hy-4-flash`｜名称 `HY 4 Flash`｜`adapter: "codebuddy"`｜`model: "hy4flash"`
10. `minimax-m4`｜名称 `MiniMax M4`｜`adapter: "codebuddy"`｜`model: "minimax-m4"`
11. `qwen-4-max`｜名称 `Qwen 4 Max`｜`adapter: "codebuddy"`｜`model: "qwen4-max"`
12. `glm-5-4`｜名称 `GLM 5.4`｜`adapter: "codebuddy"`｜`model: "glm-5.4"`

- 同步优化 `LiveStudio.tsx` 的开赛指挥台选手列表排版：12 个模型支持清晰紧凑的网格展示（含按 CLI 快捷全选/筛选标签：`全部 12 车` / `核心 4 车` / `仅 Codex+Gemini` / `国产 8 车`），方便用户随时跑 12 车大乱斗或 4 车快速赛！
- 自由沙盒车库保持开箱默认 4 辆精选基准 AI（流畅轻量），并增加一键 **「填入 12 车大乱斗阵容」** 快捷按钮，方便用户立即预览 12 车同场在暗黑 Monolith 战场上的震撼画面！

## 验收要求（务必全部跑通）
1. 全部类型检查、构建（含离线单文件 `dist/tank-sandbox.html`）与单元测试必须零报错通过：
   ```bash
   npm run typecheck:server && npm run build && node --import tsx --test server/league.test.ts
   ```
2. 在 `server/league.test.ts` 中补充测试验证：
   - 全部 5 张固定地图（含折射密室）均可无重叠、无卡墙地同时生成全部 **12 辆坦克**并稳定跑帧；
   - `league/config.example.json` 精准包含上述 12 个模型且通过 `validateConfig`，`doubao` 与 `codebuddy` 恰好各 4 个、`codex` 与 `agy` 各 2 个；
   - 12 车 `--mock` 端到端演练 1 轮（如 `npm run league:run -- --season smoke-12 --rounds 1 --matches 2 --mock`）零回退零报错完成，验证后清理临时 `smoke-12` 目录（保留既有 `demo-*` 和 `live-*` 目录）。
3. 严禁引入新的第三方 npm 依赖；严禁遗留暖砂米黄底色或塑料亮面卡通样式。
4. 最终汇报简洁列出：修改/新增文件清单、对标参考图的核心视觉重构点、以及验收命令原始输出。
