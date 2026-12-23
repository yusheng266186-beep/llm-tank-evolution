import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { leagueId, replace, seasons, type Options } from './config'
import { LiveHub, type LiveState } from './liveHub'
import { runSeason } from './orchestrator'

// 终端与网页分属两个进程。定期合并文字增量，只发布最近一份快照，录像仍按局读取。
export async function runCliSeason(options: Options, directory = seasons) {
  const { signal } = options
  signal?.throwIfAborted()
  const folder = join(directory, options.season)
  let revision = -1
  function publish() {
    if (revision === hub.revision || !existsSync(folder)) return
    replace(join(folder, 'live.json'), JSON.stringify({ ...hub.state, fromCli: true }))
    revision = hub.revision
  }
  // 在释放赛季锁之前发布终态，读端看到解锁时已经能取到完整的末局。
  const hub = new LiveHub(publish)
  const task = runSeason(options, directory, hub)
  const stop = () => hub.stop()
  signal?.addEventListener('abort', stop, { once: true })
  const timer = setInterval(publish, 200)
  try {
    publish()
    await task
    signal?.throwIfAborted()
  } finally {
    clearInterval(timer)
    signal?.removeEventListener('abort', stop)
  }
}

// 只跟随持有赛季锁的终端。收尾时再读一次末局，重启网页服务不会把旧档当成直播。
export function cliReader(hub: LiveHub, directory = seasons) {
  let following = '', modified = 0
  return () => {
    if (hub.state.running && !hub.state.fromCli) return
    if (!existsSync(directory)) return
    const root = realpathSync(directory)
    const ids = following ? [following] : readdirSync(root).flatMap(file => {
      const id = file.slice(1, -5)
      return file.startsWith('.') && file.endsWith('.lock') && leagueId.test(id) ? [id] : []
    })
    for (const id of ids) {
      const path = join(root, id, 'live.json')
      const stat = statSync(path, { throwIfNoEntry: false })
      if (!stat || realpathSync(path) !== path) continue
      const lock = join(root, '.' + id + '.lock')
      const locked = existsSync(lock)
      let active = locked
      if (locked) {
        const pid = Number(readFileSync(lock, 'utf8'))
        try { process.kill(pid, 0) }
        catch (err) {
          if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err
          if (!following) continue
          active = false
        }
      }
      if (active && following && modified === stat.mtimeMs) return
      const state: LiveState = JSON.parse(readFileSync(path, 'utf8'))
      if (state.seasonId !== id || !state.fromCli || (!following && !state.running)) continue
      if (!active && state.running) {
        state.running = false
        state.activeBotId = null
        state.status = 'stopped'
      }
      following = state.running ? id : ''
      modified = stat.mtimeMs
      hub.acceptSnapshot(state)
      return
    }
  }
}
