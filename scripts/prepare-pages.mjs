import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const root = realpathSync('league/seasons')
const output = 'dist/pages-data'
const compress = data => gzipSync(data, { level: 9 })
const size = bytes => `${bytes} B（${(bytes / 1e6).toFixed(2)} MB）`
const directories = dir => readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)

function compressRepo() {
  let total = 0, compressed = 0, count = 0, updated = 0
  for (const id of directories(root)) {
    let replays = 0, streams = 0, before = 0, after = 0
    for (const entry of readdirSync(join(root, id), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue
      if (entry.name === 'raw-stream.jsonl') streams++
      else if (basename(entry.parentPath) === 'replays' && entry.name.endsWith('.json')) replays++
      else continue

      const file = join(entry.parentPath, entry.name)
      const target = file + '.gz'
      const source = statSync(file)
      const saved = statSync(target, { throwIfNoEntry: false })
      if (!saved || saved.mtimeMs < source.mtimeMs) {
        const temp = target + '.' + process.pid + '.tmp'
        writeFileSync(temp, compress(readFileSync(file)), { flag: 'wx' })
        renameSync(temp, target)
        updated++
      }
      before += source.size
      after += statSync(target).size
    }
    console.log(`${id} · ${replays} 局录像，${streams} 份原始流 · ${size(before)} → ${size(after)}`)
    total += before
    compressed += after
    count += replays + streams
  }
  console.log(`合计 ${count} 份，写入 ${updated} 份 · ${size(total)} → ${size(compressed)}，节省 ${size(total - compressed)}`)
}

// 只读归档目录内的真实文件，不让软链接把本机其他文件打进站点。
function source(path, optional = false) {
  const file = existsSync(path) ? path : path + '.gz'
  if (optional && !existsSync(file)) return
  if (realpathSync(file) !== file) throw new Error('档案路径不能包含软链接：' + file)
  return file
}

function read(path, optional = false) {
  const file = source(path, optional)
  if (!file) return ''
  return file === path ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file)).toString('utf8')
}

function agentArchive(dir) {
  const optional = name => read(join(dir, name), true)
  const thinking = optional('thinking.md')
  return {
    ...(thinking && { thinking }),
    meta: JSON.parse(optional('meta.json') || 'null'),
    prompt: optional('prompt.md'), reflection: optional('reflection.md'), response: optional('response.md'),
    notes: optional('notes.md'), botCode: read(join(dir, 'bot.js')), playedCode: optional('played.js'),
    diff: optional('diff.patch'), rawStream: '',
  }
}

function buildPages() {
  const seasons = []
  let count = 0, bytes = 0
  rmSync(output, { recursive: true, force: true })
  function write(path, data) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
    count++
    bytes += Buffer.byteLength(data)
  }

  // 仅发布正式赛季，排除本地 demo、live、pilot 和事故备份。
  for (const id of directories(root).filter(name => /^season-\d+$/.test(name))) {
    const dir = join(root, id)
    const season = JSON.parse(read(join(dir, 'season.json')))
    if (season.id !== id) throw new Error('赛季 ID 与目录不一致：' + id)
    const { createdAt, finishedAt, awaiting, stoppedAt, config, rounds } = season
    const target = join(output, 'seasons', id)
    const chatFolders = []
    let agents = 0, messages = 0, matches = 0
    for (const { folder, matches: games } of rounds) {
      if (!/^(rounds\/round-\d+|verification)$/.test(folder)) throw new Error('非法轮次目录：' + folder)
      const round = join(dir, folder)
      const dest = join(target, folder)
      const telemetry = JSON.parse(read(join(round, 'telemetry.json')))
      const lounge = read(join(round, 'lounge.json'), true)
      if (lounge) telemetry.lounge = JSON.parse(lounge)
      const chat = read(join(round, 'group-chat.json'), true)
      const groupChat = chat ? JSON.parse(chat) : undefined
      if (groupChat) {
        chatFolders.push(folder)
        messages += groupChat.messages.length
      }
      const summary = read(join(round, 'round-summary.md'), true)
      write(join(dest, 'round.json.gz'), compress(JSON.stringify({ telemetry, summary, groupChat })))

      for (const { matchIndex } of games) {
        if (!Number.isSafeInteger(matchIndex) || matchIndex < 1) throw new Error('非法局次：' + matchIndex)
        const name = 'match-' + String(matchIndex).padStart(2, '0') + '.json'
        const file = source(join(round, 'replays', name))
        const data = readFileSync(file)
        // 干净检出中的录像已经是 gzip，直接分发，避免重新编码逐帧数据。
        write(join(dest, 'replays', name + '.gz'), file.endsWith('.gz') ? data : compress(data))
        matches++
      }
      for (const agent of directories(join(round, 'agents'))) {
        const archive = agentArchive(join(round, 'agents', agent))
        write(join(dest, 'agents', agent + '.json.gz'), compress(JSON.stringify(archive)))
        if (archive.meta) agents++
      }
    }
    const chronicle = read(join(dir, 'observer-chronicle.md'))
    write(join(target, 'index.json'), JSON.stringify({ season, chronicle, ...(chatFolders.length && { chatFolders }) }))
    const competitors = config.competitors
    seasons.push({
      id, createdAt, finishedAt: finishedAt ?? null, ...(awaiting && { awaiting }), ...(stoppedAt && { stoppedAt }),
      roundsCount: rounds.length, matchesCount: matches, competitors, isMock: competitors.every(c => c.adapter === 'mock'),
    })
    console.log(`${id} · ${matches} 局录像，${messages} 条群聊，${agents} 份迭代档案`)
  }

  if (!seasons.length) throw new Error('未找到可发布的正式赛季')
  seasons.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  write(join(output, 'seasons.json'), JSON.stringify(seasons))
  // 快照取自最新公开赛季，不读取开发者的 league/config.json。
  const latest = JSON.parse(read(join(root, seasons[0].id, 'season.json')))
  write(join(output, 'config.json'), JSON.stringify(latest.config))
  console.log(`${output} · 共 ${count} 个文件，${size(bytes)}`)
}

if (process.argv.includes('--compress-repo')) compressRepo()
if (process.argv.includes('--build-pages')) buildPages()
