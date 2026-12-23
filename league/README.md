# 自主进化坦克联赛

在仓库根目录运行。首次执行 `run` 或 `eval` 也会自动初始化配置。已有的 `league/config.json` 会保留。

```sh
npm run league:init
npm run league:run -- --season mock-smoke --rounds 3 --mock --matches 4
npm run league:status -- --season mock-smoke
```

每次开赛或独立评测使用新的赛季 ID。省略 `--season` 会自动生成 ID，`league:status` 省略此参数则列出全部赛季。

## 进化观测台

运行 `npm run dev`，在终端显示的本地地址打开「进化观测台」。构建后也可用 `npm run preview` 查看本机档案。双击 `dist/tank-sandbox.html` 可离线使用自由沙盒，观测台需要连接本地服务。

- 点击「生成 3 轮模拟演示」可直接生成本地模拟赛季。选择轮次或点击曲线节点，查看该轮战绩和实录。
- 在录像剧场拖动进度条逐帧定位，点击战报可跳到事件前约 1.5 秒。
- 打开「思维与代码 Diff 透视」对比复盘与补丁。「送入自由沙盒」会把本轮生效的 `bot.js` 作为新车加入车库并上场，保留已有车辆。终局验证和独立评测只展示参赛脚本。

## 版本和档案

- 第 0 轮将已有 `league/competitors/<id>/bot.js` 预检后作为 v1。没有脚本的选手收到同一份起跑题面。第 0 轮没有比赛。
- 第 R 轮用 vR 实战，记录 `played.js`，再按配置顺序串行复盘。`rounds/round-XX/agents/<id>/bot.js` 是生效的 v(R+1)。`diff.patch` 相对上一版，首版相对空文件，无变化时补丁为空。
- 最后在 `verification/` 用最新版补赛，只记录实战成绩、脚本和录像。三轮、每轮四局，共计 16 局。`season.json` 以 `playedVersion` 和 `outputVersion` 区分实战和产出。
- `--mock` 本地生成脚本和笔记，后续版本只保存在该赛季中。正式赛会同步更新 `league/competitors/<id>/bot.js` 和私有 `notes.md`。新代码缺失、首帧失败或 CLI 报错时保留上一版，首版回退到沙盒模板。查看选手的 `meta.json` 和 `raw-stream.jsonl` 可定位原因。
- 每个实战阶段都有 `telemetry.json`、`round-summary.md` 和 `replays/match-XX.json`。录像从第 0 帧开始，每 3 个物理帧采样，并保留结束帧。初始砖墙耐久为 3，按时间顺序应用 `tileDiffs`，字段顺序见 `server/types.ts`。

## 正式赛与独立评测

先在 `league/config.json` 确认已启用的选手、模型名和推理档位。正式赛会调用本机已登录的 CLI，可能产生费用。`--agents` 从已启用选手中过滤，顺序仍按配置。独立评测只读取正式选手目录中已有的 `bot.js`。

```sh
npm run league:run -- --season season-01 --rounds 3
npm run league:eval -- --season eval-01 --agents codex,doubao
npm run league:status
```

每次调用新建只读临时工作区，输入仅包含本轮题面。默认 `revealOpponentCode: false`。外部 CLI 使用 macOS 的 `sandbox-exec` 或 Linux 的 `bwrap` 隔离仓库，若当前环境不允许启动隔离进程，会记录失败并回退。`--mock` 和 `eval` 无需这两个命令。

Codex 默认走本机调度脚本。直连时在该选手配置中加上 `"binary": "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"`。其他三家也可用 `binary` 指定安装位置。自定义 `command` 选手配置 `cmd` 和字符串数组 `args`，支持 `{{promptFile}}`、`{{workspace}}`、`{{model}}` 和 `{{effort}}`。题面同步写入标准输入。

`league/seasons/` 可被 Git 跟踪，其中包含完整对话、模型日志、私有笔记和选手源代码。分享或提交前请检查内容。

## 本地检查

```sh
npm run typecheck:server && npm run build
node --import tsx --test server/league.test.ts
```
