import { readdir, readFile, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'
import { leagueId, runSeason } from './orchestrator'
import type { AgentArchive, Season, SeasonSummary } from './types'

const missing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT'

// 文件名由服务端指定。根目录已取真实路径，拒绝档案内部指向其他位置的软链接。
async function read(path: string, optional = false) {
  try {
    if (await realpath(path) !== path) throw new RangeError('档案路径不能包含软链接')
    return await readFile(path, 'utf8')
  } catch (err) {
    if (optional && missing(err)) return ''
    throw err
  }
}

async function listSeasons(root: string) {
  const summaries: SeasonSummary[] = []
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !leagueId.test(entry.name)) continue
    const text = await read(join(root, entry.name, 'season.json'), true)
    if (!text) continue
    const { id, createdAt, finishedAt, config, rounds }: Season = JSON.parse(text)
    summaries.push({
      id, createdAt, finishedAt: finishedAt ?? null, roundsCount: rounds.length,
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
  return { meta: meta ? JSON.parse(meta) : null, prompt, reflection, response, notes, botCode, playedCode, diff, rawStream }
}

export function leagueMiddleware(directory = resolve('league/seasons')): Connect.NextHandleFunction {
  let running = false
  return async (req, res, next) => {
    const [path, query] = req.url!.split(/\?(.*)/s, 2)
    if (!/^\/api\/league(?:\/|$)/.test(path)) return next()
    function send(data: unknown, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }

    const demo = path === '/api/league/mock-demo'
    if (req.method !== (demo ? 'POST' : 'GET')) return send({ error: '请求方法不支持' }, 405)
    try {
      if (demo) {
        if (running) return send({ error: '演示赛季正在生成，请稍候' }, 409)
        running = true
        try {
          const id = 'demo-' + Date.now()
          await runSeason({ season: id, rounds: 3, matches: 4, mock: true, evalOnly: false })
          return send({ id })
        } finally {
          running = false
        }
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
      if (action && !/^(rounds\/round-(?:\d{2}|[1-9]\d{2,})|verification)$/.test(folder)) return send({ error: '轮次目录不合法' }, 400)
      if (action === 'agent' && !leagueId.test(agent)) return send({ error: '选手 ID 不合法' }, 400)
      if (action === 'replay' && (!/^\d+$/.test(match) || !Number.isSafeInteger(+match) || +match < 1)) {
        return send({ error: '局次必须为正整数' }, 400)
      }

      const root = await realpath(directory)
      if (list) return send(await listSeasons(root))
      const season = join(root, id)
      const round = join(season, folder)
      switch (action) {
        case 'round':
          return send({ telemetry: JSON.parse(await read(join(round, 'telemetry.json'))),
            summary: await read(join(round, 'round-summary.md')) })
        case 'replay':
          return send(JSON.parse(await read(join(round, 'replays', 'match-' + String(+match).padStart(2, '0') + '.json'))))
        case 'agent':
          return send(await agentFiles(join(round, 'agents', agent)))
        default:
          return send({ season: JSON.parse(await read(join(season, 'season.json'))),
            chronicle: await read(join(season, 'observer-chronicle.md')) })
      }
    } catch (err) {
      if (err instanceof URIError || err instanceof RangeError) return send({ error: '档案路径不合法' }, 400)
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
  function install(server: { middlewares: Connect.Server }) {
    server.middlewares.use(handle)
  }
  return { name: 'league-api', configureServer: install, configurePreviewServer: install }
}
