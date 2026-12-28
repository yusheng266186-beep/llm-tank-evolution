import { readFileSync } from 'node:fs'
import { readdir, readFile, realpath } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import type { Connect, Plugin } from 'vite'
import { initLeague, leagueId, replace, validateConfig, type Options } from './config'
import { runDoctor } from './doctor'
import { cliReader } from './cliLive'
import { exportVideoKit } from './videoKit'
import { liveHub } from './liveHub'
import { runSeason } from './orchestrator'
import type { AgentArchive, LeagueConfig, Season, SeasonSummary } from './types'

const roundFolder = /^(rounds\/round-(?:\d{2}|[1-9]\d{2,})|verification)$/
const missing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT'
const decompress = promisify(gunzip)

// 文件名由服务端指定。根目录已取真实路径，拒绝档案内部指向其他位置的软链接。
async function read(path: string, optional = false) {
  for (const file of [path, path + '.gz']) {
    try {
      if (await realpath(file) !== file) throw new RangeError('档案路径不能包含软链接')
      if (file === path) return await readFile(file, 'utf8')
      return (await decompress(await readFile(file))).toString('utf8')
    } catch (err) {
      if (!missing(err) || (file !== path && !optional)) throw err
    }
  }
  return ''
}

async function listSeasons(root: string) {
  const summaries: SeasonSummary[] = []
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !leagueId.test(entry.name)) continue
    const text = await read(join(root, entry.name, 'season.json'), true)
    if (!text) continue
    const { id, createdAt, finishedAt, stoppedAt, awaiting, config, rounds }: Season = JSON.parse(text)
    summaries.push({
      id, createdAt, finishedAt: finishedAt ?? null, ...(awaiting && { awaiting }), ...(stoppedAt && { stoppedAt }), roundsCount: rounds.length,
      matchesCount: rounds.reduce((sum, r) => sum + r.matches.length, 0),
      competitors: config.competitors, isMock: config.competitors.every(c => c.adapter === 'mock'),
    })
  }
  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

async function agentFiles(dir: string): Promise<AgentArchive> {
  const botCode = await read(join(dir, 'bot.js'))
  const [meta, prompt, reflection, response, notes, playedCode, diff, rawStream] = await Promise.all([
    'meta.json', 'prompt.md', 'reflection.md', 'response.md', 'notes.md', 'played.js', 'diff.patch', 'raw-stream.jsonl',
  ].map(name => read(join(dir, name), true)))
  const thinking = await read(join(dir, 'thinking.md'), true)
  return { ...(thinking && { thinking }), meta: meta ? JSON.parse(meta) : null, prompt, reflection, response, notes, botCode, playedCode, diff, rawStream }
}

async function body(req: IncomingMessage) {
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 2 ** 20) throw new RangeError('请求内容过长')
  }
  let data
  try { data = JSON.parse(raw) }
  catch { throw new RangeError('请求需要有效的 JSON') }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RangeError('需要 JSON 对象')
  return data
}

// 网页可以调整联赛配置，外部可执行文件和自定义命令只允许由本地配置指定。
function checkCommands(current: LeagueConfig, next: LeagueConfig) {
  for (const c of next.competitors) {
    const old = current.competitors.find(item => item.id === c.id)
    if (c.cmd !== old?.cmd || c.binary !== old?.binary || JSON.stringify(c.args) !== JSON.stringify(old?.args)
      || (c.adapter === 'command' && old?.adapter !== 'command') || (c.binary && c.adapter !== old?.adapter)) {
      throw new RangeError('请在本地配置文件中修改 CLI 命令')
    }
    if ([c.model, c.effort].some(v => v && (v.startsWith('-') || /[\r\n\0"]/.test(v)))) {
      throw new RangeError('模型或推理档位不合法')
    }
  }
}

export function leagueMiddleware(directory = resolve('league/seasons'), hub = liveHub): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const [path, query] = req.url!.split(/\?(.*)/s, 2)
    if (!/^\/api\/league(?:\/|$)/.test(path)) return next()
    function send(data: unknown, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }

    const doctor = path === '/api/league/doctor'
    const exportKit = path.match(/^\/api\/league\/seasons\/([^/]+)\/export-video-kit$/)
    const demo = path === '/api/league/mock-demo'
    const live = path.match(/^\/api\/league\/live\/(stream|state|start|stop|resume)$/)?.[1]
    const config = path === '/api/league/config'
    const chronicle = path.match(/^\/api\/league\/seasons\/([^/]+)\/chronicle$/)
    const methods = config ? ['GET', 'PUT'] : chronicle ? ['PUT'] : doctor || exportKit || demo || live === 'resume' || live === 'start' || live === 'stop' ? ['POST'] : ['GET']
    if (!methods.includes(req.method!)) return send({ error: '请求方法不支持' }, 405)
    try {
      const origin = req.headers?.origin
      if (req.method !== 'GET' && origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host) {
        return send({ error: '仅允许同源写入' }, 403)
      }
      if (live === 'stream') return hub.subscribe(res)
      if (live === 'state') return send(hub.state)
      if (live === 'stop') {
        if (hub.state.fromCli && hub.state.running) return send({ error: '请在启动赛季的终端按 Ctrl+C 停止' }, 409)
        hub.stop()
        return send(hub.state)
      }
      if (exportKit) {
        const id = decodeURIComponent(exportKit[1])
        if (!leagueId.test(id)) throw new RangeError('赛季 ID 不合法')
        return send(exportVideoKit(id, directory))
      }
      if (doctor) {
        const { agents, mock } = await body(req)
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        const streaming = req.headers?.accept === 'application/x-ndjson'
        const onResult = streaming ? (row: unknown) => {
          if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
          res.write(JSON.stringify(row) + '\n')
        } : undefined
        try {
          const results = await runDoctor({ agents, mock, signal: controller.signal, onResult }, directory)
          if (streaming) res.end()
          else send({ results })
        } catch (error) {
          if (controller.signal.aborted) return
          if (res.headersSent) res.destroy(error as Error)
          else throw error
        }
        return
      }
      if (demo || live === 'start' || live === 'resume') {
        const input = demo ? { rounds: 3, matches: 4, mock: true, fastMock: true } : await body(req)
        if (hub.state.running) return send({ error: '已有赛季运行中' }, 409)
        const { mode, schedule, rounds = Array.isArray(schedule) ? Math.max(1, schedule.length - 1) : 1, matches, mock = true, agents, rules, modeConfig, manualGate, fastMock = false } = input
        if (manualGate !== undefined && typeof manualGate !== 'boolean') throw new RangeError('manualGate 必须为布尔值')
        if (typeof mock !== 'boolean' || typeof fastMock !== 'boolean') throw new RangeError('mock 与 fastMock 必须为布尔值')
        const id = input.season ?? input.seasonId ?? ((demo ? 'demo-' : 'live-') + Date.now())
        if (live === 'resume') {
          if (typeof id !== 'string' || !leagueId.test(id)) throw new RangeError('赛季 ID 不合法')
          const saved: Season = JSON.parse(await read(join(await realpath(directory), id, 'season.json')))
          if (!saved.config.competitors.every(c => c.adapter === 'mock')) checkCommands(initLeague(directory), saved.config)
          if (hub.state.running) return send({ error: '已有赛季运行中' }, 409)
        }
        const options: Options = { season: id, mode, schedule, resume: live === 'resume', rounds, matches, agents, rules, modeConfig, mock, manualGate, fastMock, evalOnly: false }
        const task = runSeason(options, directory, hub)
        if (demo) {
          await task
          return send({ id })
        }
        void task.catch(error => console.error('直播赛季失败', error))
        return send({ id, seasonId: id }, 202)
      }
      if (config) {
        if (req.method === 'GET') return send(initLeague(directory))
        const next = validateConfig(await body(req))
        checkCommands(initLeague(directory), next)
        replace(join(dirname(directory), 'config.json'), JSON.stringify(next, null, 2) + '\n')
        return send(next)
      }
      if (chronicle) {
        const id = decodeURIComponent(chronicle[1])
        if (!leagueId.test(id)) throw new RangeError('赛季 ID 不合法')
        const data = await body(req)
        let text = data.chronicle ?? data.content
        if (typeof text !== 'string') throw new RangeError('实录内容必须为字符串')
        const dir = join(await realpath(directory), id)
        await read(join(dir, 'season.json'))
        const file = join(dir, 'observer-chronicle.md')
        await read(file, true)
        // 最后一次读与替换之间不让出事件循环，保留编辑期间自动追加的轮次。
        if (typeof data.base === 'string') {
          const current = readFileSync(file, 'utf8')
          const suffix = current.slice(data.base.length)
          if (!current.startsWith(data.base) || (suffix && !suffix.startsWith('\n## ['))) {
            return send({ error: '实录已被其他观察者修改，请复制草稿并重新载入。' }, 409)
          }
          text += suffix
        }
        replace(file, text)
        return send({ id, chronicle: text })
      }

      const list = path === '/api/league/seasons'
      const route = path.match(/^\/api\/league\/seasons\/([^/]+)(?:\/(round|replay|agent))?$/)
      if (!list && !route) return send({ error: '未知的联赛接口' }, 404)
      const id = route ? decodeURIComponent(route[1]) : ''
      if (route && !leagueId.test(id)) return send({ error: '赛季 ID 不合法' }, 400)
      const action = route?.[2]
      const params = new URLSearchParams(query)
      const folder = params.get('folder') ?? ''
      const agent = params.get('agent') ?? ''
      const match = params.get('match') ?? ''
      if (action && !roundFolder.test(folder)) return send({ error: '轮次目录不合法' }, 400)
      if (action === 'agent' && !leagueId.test(agent)) return send({ error: '选手 ID 不合法' }, 400)
      if (action === 'replay' && (!/^\d+$/.test(match) || !Number.isSafeInteger(+match) || +match < 1)) {
        return send({ error: '局次必须为正整数' }, 400)
      }

      const root = await realpath(directory)
      if (list) return send(await listSeasons(root))
      const season = join(root, id)
      const round = join(season, folder)
      switch (action) {
        case 'round': {
          const telemetry = JSON.parse(await read(join(round, 'telemetry.json')))
          const lounge = await read(join(round, 'lounge.json'), true)
          if (lounge) telemetry.lounge = JSON.parse(lounge)
          const chat = await read(join(round, 'group-chat.json'), true)
          return send({ telemetry, summary: await read(join(round, 'round-summary.md'), true),
            ...(chat && { groupChat: JSON.parse(chat) }) })
        }
        case 'replay': {
          // 逐帧录像已原子写成 JSON，直接传给播放器，避免再次解析和序列化整局。
          const json = await read(join(round, 'replays', 'match-' + String(+match).padStart(2, '0') + '.json'))
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          return res.end(json)
        }
        case 'agent':
          return send(await agentFiles(join(round, 'agents', agent)))
        default: {
          const saved: Season = JSON.parse(await read(join(season, 'season.json')))
          // 仅探测文件是否存在，避免为了列出跳转按钮下载每轮完整遥测。
          const chatFolders: string[] = []
          for (const { folder } of saved.rounds) {
            if (!roundFolder.test(folder)) continue
            const file = join(season, folder, 'group-chat.json')
            try {
              if (await realpath(file) === file) chatFolders.push(folder)
            } catch (err) {
              if (!missing(err)) throw err
            }
          }
          return send({ season: saved, ...(chatFolders.length && { chatFolders }),
            chronicle: await read(join(season, 'observer-chronicle.md')) })
        }
      }
    } catch (err) {
      if (err instanceof RangeError) return send({ error: err.message }, 400)
      if (err instanceof URIError) return send({ error: '档案路径不合法' }, 400)
      if (missing(err) && !demo) {
        if (path === '/api/league/seasons') return send([])
        return send({ error: '未找到指定的赛季或档案文件' }, 404)
      }
      console.error(err)
      send({ error: demo ? '生成演示赛季失败，请查看终端日志' : '读取联赛档案失败，请检查档案格式' }, 500)
    }
  }
}

export function leagueApiPlugin(): Plugin {
  const handle = leagueMiddleware()
  function install(server: { middlewares: Connect.Server; httpServer: import('node:events').EventEmitter | null }) {
    server.middlewares.use(handle)
    const sync = cliReader(liveHub)
    function readCli() {
      try { sync() }
      catch (err) { if (!missing(err)) console.error('同步终端实况失败', err) }
    }
    readCli()
    const timer = setInterval(readCli, 250).unref()
    server.httpServer?.once('close', () => clearInterval(timer))
  }
  return { name: 'league-api', configureServer: install, configurePreviewServer: install }
}
