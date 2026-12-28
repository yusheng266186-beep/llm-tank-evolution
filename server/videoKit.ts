import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { DT, gameModes } from '../src/engine/types'
import { parseStream } from './adapters/stream'
import { archiveRoot, checkId, replace, seasons } from './config'
import type { AgentArchive, Competitor, ReplayData, RoundSummary, RoundTelemetry, Season } from './types'

const categories = ['言行反差打脸', '排名飙升拐点', '宿敌恩怨', '折射穿墙击杀', '泰坦极限时刻', '原生 CoT 碎碎念', '规则突变众生相'] as const
interface Highlight {
  round: number
  matchIndex: number
  startSec: number
  endSec: number
  category: typeof categories[number]
  summary: string
  botIds: string[]
  replay: string
  source: string
}
interface Quote { bot: Competitor; round: number; label: string; text: string; path: string }
interface Change { bot: Competitor; round: number; before: number; after: number; gain: number; diff: string }

const clean = (s: string) => s.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()
const excerpt = (s: string, n: number) => {
  const chars = Array.from(clean(s))
  return chars.length <= n ? chars.join('') : chars.slice(0, n - 1).join('') + '…'
}
const xml = (s: string) => clean(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const stamp = (ms: number) => {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return pad(ms / 3600000) + ':' + pad(ms / 60000 % 60) + ':' + pad(ms / 1000 % 60) + ',' + String(ms % 1000).padStart(3, '0')
}
const num = (n: number) => +n.toFixed(4)
const color = (bot: Competitor) => /^#[a-f\d]{6}$/i.test(bot.color) ? bot.color : '#79f5f8'

function cards(season: Season, rounds: RoundSummary[], changes: Change[], quotes: Quote[]) {
  const aqua = '#76edf5', dim = '#91a7ae'
  const text = (x: number, y: number, label: string | number, size = 30, fill = '#eff6f8', weight = 500) =>
    `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}">${xml(String(label))}</text>`
  const box = (x: number, y: number, width: number, height: number, fill = '#39464b') =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`
  function card(title: string, number: string, content: string) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
<defs><pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M0 48V0H48" fill="none" stroke="#1b262b"/></pattern></defs>
<rect width="1920" height="1080" fill="#0a1014"/><rect width="1920" height="1080" fill="url(#grid)"/>
<rect x="42" y="42" width="1836" height="996" fill="none" stroke="#465659"/>
<g font-family="Arial, PingFang SC, Noto Sans CJK SC, sans-serif">
${box(86, 86, 10, 60, aqua)}${text(126, 134, title, 54, '#fff', 750)}
${text(1090, 127, excerpt(season.id, 23), 26, dim)}${text(1735, 128, number + ' / 05', 26, aqua)}
${box(86, 172, 1748, 2)}${content}
${box(86, 966, 1748, 1)}${text(86, 1010, '黑石战术实验场    /    ' + (season.config.competitors.every(c => c.adapter === 'mock') ? '本地模拟' : '赛季档案'), 24, dim)}
${text(1440, 1010, rounds.length + ' 轮实战    ·    ' + rounds.reduce((sum, r) => sum + r.matches.length, 0) + ' 局', 24, dim)}
</g></svg>\n`
  }
  const totals = season.config.competitors.map(bot => {
    const rows = rounds.flatMap(r => r.metrics.filter(m => m.botId === bot.id))
    return { bot, points: num(rows.reduce((sum, m) => sum + m.points, 0)),
      wins: rows.reduce((sum, m) => sum + m.wins, 0), kills: rows.reduce((sum, m) => sum + m.kills, 0),
      ranks: rows.map(m => m.rank) }
  }).sort((a,b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)
  const leaders = totals.slice(0, 14)
  const rowStep = leaders.length > 12 ? Math.floor(700 / leaders.length) : 60
  let board = text(108, 214, '名次', 24, dim) + text(250, 214, '总师', 24, dim)
    + text(1432, 214, '胜局', 24, dim) + text(1560, 214, '击杀', 24, dim) + text(1698, 214, '积分', 24, dim)
  let curve = '', rank = 1
  for (const [i, row] of leaders.entries()) {
    const y = 260 + i * rowStep
    const { bot, points, wins, kills } = row
    const prev = totals[i - 1]
    if (prev && (points !== prev.points || wins !== prev.wins || kills !== prev.kills)) rank = i + 1
    board += box(92, y + 13, 1736, 1) + text(112, y, String(rank).padStart(2, '0'), 28, dim)
      + box(210, y - 24, 12, 27, color(bot)) + text(250, y, excerpt(bot.name, 24), 28, '#fff', 650)
      + text(1432, y, wins, 28) + text(1560, y, kills, 28) + text(1698, y, num(+points.toFixed(2)), 28, aqua, 700)
    for (let k = 0; k < 36; k++) board += box(730 + k * 18, y - 19, 14, 13, k < Math.round(36 * points / (totals[0].points || 1)) ? color(bot) : '#253137')
    curve += box(1430, y - 19, 28, 7, color(bot)) + text(1480, y, excerpt(bot.name, 21), 23)
  }
  const x = (i: number) => 180 + 1170 * i / Math.max(1, rounds.length - 1)
  const y = (rank: number) => 235 + 630 * (rank - 1) / Math.max(1, totals.length - 1)
  for (let r = 1; r <= totals.length; r++) curve += text(98, y(r) + 9, '#' + r, 24, dim) + box(180, y(r), 1170, 1)
  for (const [i, round] of rounds.entries()) {
    if (i % Math.ceil(rounds.length / 12) === 0 || i === rounds.length - 1) curve += text(x(i) - 18, 927, 'R' + round.round, 24, dim)
  }
  for (const { bot, ranks } of leaders) {
    curve += `<polyline fill="none" stroke="${color(bot)}" stroke-width="5" points="${ranks.map((rank,i) => x(i) + ',' + y(rank)).join(' ')}"/>`
    curve += ranks.map((rank,i) => `<circle cx="${x(i)}" cy="${y(rank)}" r="7" fill="${color(bot)}"/>`).join('')
  }
  let diffs = ''
  for (const [i, change] of [changes.find(c => c.gain > 0), changes.slice().reverse().find(c => c.gain < 0)].entries()) {
    const left = 100 + i * 890, ink = i ? '#ff746a' : '#71f6b2'
    diffs += text(left, 254, i ? '最大回落' : '最大逆袭', 38, ink, 700)
    if (!change) { diffs += text(left, 345, '没有相应名次变化', 30, dim); continue }
    const { bot, before, after, diff, round } = change
    diffs += text(left, 335, excerpt(bot.name, 19), 44, '#fff', 700)
      + text(left, 414, `R${round - 1}   #${before}    →    R${round}   #${after}`, 45, ink)
    const lines = diff.split('\n').filter(l => /^[+-](?![+-])/.test(l) && l.slice(1).trim())
    const selected = ['-', '+'].flatMap(sign => lines.filter(l => l.startsWith(sign)).slice(0, 5))
    diffs += text(left, 485, selected.length ? '入场前的代码变更节选' : '无入场代码变更', 24, dim)
    for (const [j, line] of selected.entries()) diffs += text(left, 544 + j * 41, excerpt(line, 48), 23, line[0] === '+' ? '#71f6b2' : '#ff746a')
  }
  let words = ''
  const featured = [quotes.find(q => q.label === '公开思考'), quotes.find(q => q.label === '赛后发言'), ...quotes.slice().reverse()]
  const selected = new Set<string>()
  for (const q of featured) {
    if (!q || selected.has(q.text) || selected.size === 4) continue
    const top = 241 + selected.size * 185
    selected.add(q.text)
    words += box(100, top - 24, 10, 33, color(q.bot)) + text(138, top, `R${q.round}    ${q.bot.name}    /    ${q.label}`, 28, aqua)
      + text(138, top + 76, '“' + excerpt(q.text, 42) + '”', 37, '#fff', 600)
  }
  // 第 5 张贴片：四维能力定期迭代演进矩阵（积分 / 命中率 / 避障无卡墙率 / 平均存活时长）
  const dims: { title: string; unit: string; value: (m: RoundSummary['metrics'][number]) => number; ceiling?: number }[] = [
    { title: '作战积分演进', unit: '分', value: m => m.points },
    { title: '弹道命中率演进', unit: '%', value: m => +(m.hitRate * 100).toFixed(1), ceiling: 100 },
    { title: '避障无卡墙率演进', unit: '%', value: m => +((1 - m.stuckRatio) * 100).toFixed(1), ceiling: 100 },
    { title: '平均存活时长演进', unit: '秒', value: m => m.avgSurvivalSec },
  ]
  let matrix = ''
  for (const [idx, dimSpec] of dims.entries()) {
    const col = idx % 2, row = Math.floor(idx / 2)
    const ox = 92 + col * 886, oy = 200 + row * 372
    const pw = 830, ph = 338
    const gx = ox + 78, gy = oy + 62, gw = pw - 108, gh = ph - 116
    matrix += `<rect x="${ox}" y="${oy}" width="${pw}" height="${ph}" fill="#0f161c" stroke="#2a3740"/>`
      + box(ox, oy, 6, 40, aqua) + text(ox + 22, oy + 32, dimSpec.title, 26, '#fff', 700)
    const vals = rounds.flatMap(r => r.metrics.map(m => dimSpec.value(m)))
    const ceil = dimSpec.ceiling ?? Math.max(10, Math.ceil((Math.max(...vals, 1) * 1.12) / 5) * 5)
    for (let k = 0; k <= 3; k++) {
      const v = ceil * (3 - k) / 3
      const ly = gy + (gh * k) / 3
      matrix += box(gx, ly, gw, 1, '#202d36') + text(gx - 12, ly + 6, Math.round(v) + (dimSpec.unit === '%' ? '%' : ''), 18, dim)
    }
    const px = (i: number) => gx + (rounds.length > 1 ? (gw * i) / (rounds.length - 1) : gw / 2)
    const py = (v: number) => gy + gh * (1 - Math.min(ceil, Math.max(0, v)) / (ceil || 1))
    for (const [i, r] of rounds.entries()) {
      matrix += text(px(i) - 14, gy + gh + 30, 'R' + r.round, 18, dim)
    }
    for (const { bot } of leaders) {
      const pts = rounds.flatMap((r, i) => {
        const m = r.metrics.find(item => item.botId === bot.id)
        return m ? [[px(i), py(dimSpec.value(m))] as const] : []
      })
      matrix += `<polyline fill="none" stroke="${color(bot)}" stroke-width="3.2" stroke-opacity="0.88" points="${pts.map(p => p.join(',')).join(' ')}"/>`
      matrix += pts.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${color(bot)}"/>`).join('')
    }
  }
  return {
    'leaderboard.svg': card('赛季总榜', '01', board),
    'evolution-curve.svg': card('逐轮演化  /  名次', '02', curve),
    'top-diffs.svg': card('名次转折  /  代码对照', '03', diffs),
    'quotes.svg': card('总师手记  /  选手席', '04', words || text(100, 360, '本季没有公开发言', 36, dim)),
    'capability-evolution.svg': card('多维能力定期迭代图', '05', matrix),
  }
}

export function exportVideoKit(id: string, directory = seasons) {
  const dir = archiveRoot(directory, id)
  // 剪辑清单也要指向当前检出中实际存在的文件。
  const archived = (path: string) => existsSync(join(dir, path)) ? path : path + '.gz'
  const file = (path: string) => path.endsWith('.gz')
    ? gunzipSync(readFileSync(join(dir, path))).toString('utf8')
    : readFileSync(join(dir, path), 'utf8')
  const optional = (path: string) => existsSync(join(dir, path)) ? file(path) : ''
  const season: Season = JSON.parse(file('season.json'))
  const rounds = season.rounds.filter(r => r.matches.length)
  if (!rounds.length) throw new RangeError('暂无已完成的实战轮次')
  const { competitors } = season.config
  for (const c of competitors) checkId(c.id)
  const name = (id: string) => competitors.find(c => c.id === id)?.name ?? id
  const kit = join(dir, 'video-kit')
  const highlights: Highlight[] = [], quotes: Quote[] = [], changes: Change[] = []
  const timeline: string[] = [], radioIndex: string[] = []
  const subtitles: { start: number; end: number; text: string }[] = []
  let offset = 0
  function caption(start: number, end: number, text: string) {
    subtitles.push({ start: Math.round(start * 1000), end: Math.round(end * 1000), text: clean(text) })
  }
  let previous: RoundSummary | undefined
  let seedThoughts: Quote[] = []
  const duels = new Map<string, number>()
  for (const r of season.rounds) {
    if (!/^(rounds\/round-\d+|verification)$/.test(r.folder)) throw new RangeError('轮次目录不合法')
    const source = r.folder + '/telemetry.json'
    const data: RoundTelemetry = JSON.parse(file(source))
    const raw: Quote[] = []
    for (const bot of competitors) {
      const path = r.folder + '/agents/' + bot.id + '/'
      const meta: AgentArchive['meta'] = JSON.parse(optional(path + 'meta.json') || 'null')
      if (meta?.source === 'adapter') {
        const text = optional(path + 'reflection.md').trim()
        if (text && meta.thinkingSource !== 'none' && text !== meta.error && !text.startsWith('仅返回了代码')) {
          quotes.push({ bot, round: r.round, label: '公开思考', text, path: path + 'reflection.md' })
        }
        if (meta.thinkingSource === 'raw_cot' && meta.adapter !== 'mock') {
          const saved = optional(path + 'thinking.md').trim()
          const evidence = saved ? path + 'thinking.md' : archived(path + 'raw-stream.jsonl')
          const text = saved || parseStream(optional(evidence)).thinkingText
          if (text) raw.push({ bot, round: r.round, label: '原生 CoT', text, path: evidence })
        }
      }
    }
    if (r.phase === 'seed') seedThoughts = raw
    for (const message of r.lounge ?? []) {
      const bot = competitors.find(c => c.id === message.botId)
      if (bot) quotes.push({ bot, round: r.round, label: '赛后发言', text: message.text, path: r.folder + '/lounge.json' })
    }
    for (const match of r.matches) {
      const { matchIndex } = match
      const replay = archived(r.folder + '/replays/match-' + String(matchIndex).padStart(2, '0') + '.json')
      const tape: ReplayData = JSON.parse(file(replay))
      const duration = tape.durationTicks * DT
      const label = `第 ${r.round} 轮 · 第 ${matchIndex} 局`
      timeline.push(`- ${stamp(Math.round(offset * 1000))}  ${label} · ${tape.mapName} · ${num(duration)} 秒 · [录像](../${replay})`)
      function add(category: Highlight['category'], sec: number, summary: string, botIds: string[], evidence = source) {
        highlights.push({ round: r.round, matchIndex, startSec: num(Math.max(0, sec - 4)), endSec: Math.min(duration, num(sec + 2)),
          category, summary: clean(summary), botIds, replay, source: evidence })
      }
      if (r === rounds[0] && matchIndex === 1) {
        for (const q of seedThoughts) add(categories[5], 0, '起跑手记贴片 · ' + q.bot.name + '「' + excerpt(q.text, 80) + '」', [q.bot.id], q.path)
      }
      const boss = tape.bots.find(b => b.role === 'boss')
      const chatter = (data.battleChatter ?? []).filter(m => m.matchIndex === matchIndex)
      // 旧档案可能没有无线电遥测。只从录像取确实出现过的喊话，保留首个可见帧。
      if (!chatter.length) {
        const seen = new Set<string>()
        for (const frame of tape.frames) for (const [i, tank] of frame.tanks.entries()) {
          const text = tank[12]
          if (!text || seen.has(tank[0] + '/' + text)) continue
          seen.add(tank[0] + '/' + text)
          const bot = tape.bots[i]
          chatter.push({ matchIndex, tick: frame.tick, botId: bot.id, name: bot.name, color: bot.color, text })
        }
      }
      // 同时开麦时截取一条，避免十多行字幕叠在战场上。完整喊话仍在遥测与录像中。
      let radioUntil = -1
      for (const m of chatter) {
        const sec = m.tick * DT
        radioIndex.push(`- ${stamp(Math.round((offset + sec) * 1000))} · R${r.round} / M${matchIndex} · 第 ${m.tick} 帧 · ${m.name}　${clean(m.text)}`)
        if (sec < radioUntil) continue
        radioUntil = sec + 2.4
        caption(offset + sec, offset + Math.min(duration, radioUntil), m.name + ' · 无线电　' + m.text)
      }
      const deaths = Object.entries(data.deathMoments).flatMap(([victim, moments]) =>
        moments.filter(d => d.matchIndex === matchIndex).map(d => {
          const legacy = d.cause.match(/^被 (.+) 的炮弹击毁（反弹 (\d+) 次）$/)
          return { ...d, victim, killerId: d.killerId ?? legacy?.[1], bounces: d.bounces ?? Number(legacy?.[2] ?? 0) }
        })).sort((a,b) => a.tick - b.tick || Number(!!b.firstKill) - Number(!!a.firstKill))
      let first = true
      for (const d of deaths) {
        const { killerId: killer, victim, bounces } = d
        const sec = d.tick * DT
        if (!killer) {
          if (boss?.id === victim) add(categories[4], sec, name(victim) + ' · ' + d.cause, [victim])
          continue
        }
        const kill = `${name(killer)} 击毁 ${name(victim)}`
        caption(offset + Math.min(sec, Math.max(0, duration - 1)), offset + Math.min(duration, sec + 2), (first ? '首杀　' : '') + kill + (bounces ? ' · 反弹 ' + bounces + ' 次' : ''))
        first = false
        if (bounces) add(categories[3], sec, kill + '，弹丸反弹 ' + bounces + ' 次', [killer, victim])
        if (boss && (boss.id === victim || (boss.id === killer && d.killerHp !== undefined && d.killerHp > 0 && d.killerHp < 10))) {
          add(categories[4], sec, kill + (boss.id === victim ? '，泰坦阵亡' : `，泰坦剩余 ${num(d.killerHp!)} HP`), [killer, victim])
        }
        const key = [killer, victim].sort().join('/')
        const count = (duels.get(key) ?? 0) + 1
        duels.set(key, count)
        if (count >= 2) add(categories[2], sec, kill + `，双方本季累计互相击毁 ${count} 次`, [killer, victim])
        const claim = [...(previous?.lounge ?? []), ...chatter.filter(m => m.tick < d.tick)]
          .find(m => m.botId === victim && /我必胜|赢定了|我不会死|绝不阵亡|我无敌|没人能击毁我|稳拿第一/.test(m.text))
        if (claim && !(match.winnerBotIds ?? [match.winnerBotId]).includes(victim)) {
          add(categories[0], sec, name(victim) + '「' + excerpt(claim.text, 48) + '」随后' + kill, [victim, killer],
            'tick' in claim ? source : previous!.folder + '/lounge.json')
        }
      }
      if (boss && !deaths.some(d => d.victim === boss.id)) {
        const low = tape.frames.find(f => f.tanks.some(t => t[0] === boss.tankId && t[5] > 0 && t[5] < 10))
        if (low) add(categories[4], low.tick * DT, boss.name + ' 生命值降至 10 HP 以下，存活至终局', [boss.id], replay)
      }
      if (matchIndex === 1 && (r.mutatorName || r.environmentDelta?.length)) {
        add(categories[6], 0, [gameModes[r.mode].name, r.mutatorName,
          ...(r.environmentDelta ?? []).map(d => d.key + ' ' + d.from + ' → ' + d.to)].filter(Boolean).join(' · '), tape.bots.map(b => b.id))
      }
      if (matchIndex === r.matches.length) {
        for (const q of raw) add(categories[5], duration, '局后复盘贴片 · ' + q.bot.name + '「' + excerpt(q.text, 80) + '」', [q.bot.id], q.path)
        if (previous?.matches.length) for (const bot of competitors) {
          const before = previous.metrics.find(m => m.botId === bot.id)?.rank
          const after = r.metrics.find(m => m.botId === bot.id)?.rank
          if (before === undefined || after === undefined) continue
          const gain = before - after
          const diff = optional(previous.folder + '/agents/' + bot.id + '/diff.patch')
          changes.push({ bot, before, after, gain, round: r.round, diff })
          if (gain >= 2 || (gain > 0 && after === 1)) add(categories[1], duration,
            `${bot.name} 从上轮第 ${before} 名升至本轮第 ${after} 名`, [bot.id], 'season.json')
        }
      }
      caption(offset, offset + Math.min(duration, 1.8), label + '　' + tape.mapName)
      offset += duration
    }
    for (const speech of r.lounge ?? []) {
      const length = Math.max(3, Math.ceil(Array.from(speech.text).length / 8))
      caption(offset, offset + length, `第 ${r.round} 轮 · 赛后发言　${speech.name}　${speech.text}`)
      offset += length
    }
    previous = r
  }
  changes.sort((a,b) => b.gain - a.gain)
  const graphics = cards(season, rounds, changes, quotes)
  mkdirSync(join(kit, 'cards'), { recursive: true })
  for (const [path, svg] of Object.entries(graphics)) replace(join(kit, 'cards', path), svg)
  const srt = subtitles.sort((a,b) => a.start - b.start).map(({ start, end, text }, i) =>
    `${i + 1}\n${stamp(start)} --> ${stamp(Math.max(start + 1, end))}\n${text}\n`).join('\n')
  highlights.sort((a,b) => a.round - b.round || a.matchIndex - b.matchIndex || a.startSec - b.startSec)
  const radar = categories.map(c => '- ' + c + '　' + highlights.filter(h => h.category === c).length)
  const shots = highlights.map((h,i) => `${i + 1}. R${h.round} / M${h.matchIndex} · [${h.startSec}–${h.endSec} 秒](../${h.replay}) · ${h.category} · ${h.summary} [依据](../${h.source})`)
  // 生成全量结构化演进数据集与《模型思考与表达全纪录》，完整保留过程数据供深度复盘
  const evolutionTimeline = season.rounds.map(r => {
    const agents = competitors.map(bot => {
      const base = r.folder + '/agents/' + bot.id + '/'
      const meta: AgentArchive['meta'] = JSON.parse(optional(base + 'meta.json') || 'null')
      const metric = r.metrics.find(m => m.botId === bot.id) ?? null
      const diff = optional(base + 'diff.patch')
      const code = optional(base + 'bot.js')
      const diffLines = diff.split('\n')
      const added = diffLines.filter(l => l.startsWith('+') && !l.startsWith('+++')).length
      const removed = diffLines.filter(l => l.startsWith('-') && !l.startsWith('---')).length
      return {
        botId: bot.id, name: bot.name, color: bot.color, adapter: bot.adapter, model: bot.model,
        metric,
        capabilities: metric ? {
          points: metric.points,
          hitRate: metric.hitRate,
          avoidStuckRate: num(1 - metric.stuckRatio),
          clearShotRate: num(1 - metric.blockedShotRatio),
          avgSurvivalSec: metric.avgSurvivalSec,
          ricochetHits: metric.ricochetHits ?? 0,
        } : null,
        codeLines: code ? code.trim().split('\n').length : 0,
        diffAdded: added,
        diffRemoved: removed,
        thinkingSource: meta?.thinkingSource ?? 'none',
        thinkingTokens: meta?.thinkingTokens ?? null,
        durationMs: meta?.durationMs ?? 0,
        compiled: meta?.compiled ?? true,
        fallback: meta?.fallback ?? false,
        fixAttempted: meta?.fixAttempted ?? false,
        fixSucceeded: meta?.fixSucceeded ?? false,
        speech: meta?.speech ?? '',
      }
    })
    return { round: r.round, phase: r.phase, folder: r.folder, mode: r.mode, mutatorName: r.mutatorName ?? null,
      environmentDelta: r.environmentDelta ?? [], agents }
  })

  const firstPlayed = rounds[0], lastPlayed = rounds[rounds.length - 1]
  const progression = competitors.map(bot => {
    const f = firstPlayed.metrics.find(m => m.botId === bot.id)
    const l = lastPlayed.metrics.find(m => m.botId === bot.id)
    return {
      botId: bot.id, name: bot.name, color: bot.color,
      firstRound: firstPlayed.round, lastRound: lastPlayed.round,
      rankDelta: f && l ? f.rank - l.rank : 0,
      pointsDelta: f && l ? num(l.points - f.points) : 0,
      hitRateDeltaPct: f && l ? num((l.hitRate - f.hitRate) * 100) : 0,
      avoidStuckDeltaPct: f && l ? num(((1 - l.stuckRatio) - (1 - f.stuckRatio)) * 100) : 0,
      survivalDeltaSec: f && l ? num(l.avgSurvivalSec - f.avgSurvivalSec) : 0,
    }
  }).sort((a, b) => b.pointsDelta - a.pointsDelta || b.rankDelta - a.rankDelta)

  const archiveSections: string[] = [
    `# ${id} · 模型思考与表达全纪录`,
    `共记录 ${competitors.length} 位总师、${season.rounds.length} 个阶段（含起跑与全部实战轮次）。本文件无删节保留每一轮的底层原始 CoT、显式复盘思考、私密战术手记、战场无线电与赛后选手席发言，便于后期深度分析。`,
  ]
  for (const r of season.rounds) {
    const telemetry: RoundTelemetry = JSON.parse(file(r.folder + '/telemetry.json'))
    archiveSections.push(`---\n\n## 第 ${r.round} 轮（${r.phase} · ${gameModes[r.mode ?? 'ffa'].name}${r.mutatorName ? ' · ' + r.mutatorName : ''}）`)
    for (const bot of competitors) {
      const base = r.folder + '/agents/' + bot.id + '/'
      const meta: AgentArchive['meta'] = JSON.parse(optional(base + 'meta.json') || 'null')
      const rawCot = optional(base + 'thinking.md').trim()
      const reflection = optional(base + 'reflection.md').trim()
      const notes = optional(base + 'notes.md').trim()
      const speech = (r.lounge ?? []).find(m => m.botId === bot.id)?.text || meta?.speech || ''
      const radios = (telemetry.battleChatter ?? []).filter(m => m.botId === bot.id).map(m => `M${m.matchIndex}@${m.tick}f「${m.text}」`)
      const m = r.metrics.find(item => item.botId === bot.id)
      const statLine = m ? `名次 #${m.rank} ｜ 积分 ${m.points} ｜ 胜/杀/死 ${m.wins}/${m.kills}/${m.deaths} ｜ 命中 ${num(m.hitRate * 100)}% ｜ 卡墙 ${num(m.stuckRatio * 100)}%` : r.phase === 'seed' ? '起跑设计阶段' : '本轮未参赛'
      const lines = [
        `### ${bot.name}（${bot.adapter}${bot.model ? ' / ' + bot.model : ''}）`,
        `- 战绩：${statLine}`,
        `- 思考源：${meta?.thinkingSource ?? 'none'}${meta?.thinkingTokens ? `（内部思考 ${meta.thinkingTokens} tokens）` : ''} ｜ 耗时：${meta?.durationMs ?? 0} ms${meta?.fixAttempted ? ` ｜ 现场急救：${meta.fixSucceeded ? '成功' : '失败回退'}` : ''}`,
      ]
      if (rawCot) lines.push(`#### 原生底层思考链（RAW COT）\n\n${rawCot}`)
      if (reflection) lines.push(`#### 总师复盘与思考\n\n${reflection}`)
      if (notes) lines.push(`#### 私密战术手记（notes.md）\n\n${notes}`)
      if (speech) lines.push(`#### 公共选手席赛后发言\n\n> ${speech}`)
      if (radios.length) lines.push(`#### 战场车载无线电\n\n${radios.join('；')}`)
      archiveSections.push(lines.join('\n\n'))
    }
  }

  const manifest = [`# ${id} · 剪辑索引`, season.config.competitors.every(c => c.adapter === 'mock') ? '本季为本地模拟，所有发言均来自模拟适配器。' : '素材取自已归档轮次。',
    '高光按局内原速秒数定位，局后复盘以该轮末局片尾为贴片锚点。折射只记录实际反弹次数。名次对照使用入场前的改动，未推断因果。',
    '## 全量复盘档案', '- [evolution-dataset.json](evolution-dataset.json)（全季定期多维能力演变数据、首尾进步斜率与代码改动量）',
    '- [thinking-expression-archive.md](thinking-expression-archive.md)（全季无删节模型思考、原生 CoT、手记、无线电与发言汇编）',
    '## 贴片', ...Object.keys(graphics).map(p => `- [cards/${p}](cards/${p})`),
    '## 字幕时间线', '[subtitles.srt](subtitles.srt) 以 1× 逐局拼接。无线电每 2.4 秒选取一条，击杀字幕在片尾最多提前 1 秒。起跑与局间按每秒 8 字、每条至少 3 秒预留发言时间。',
    ...timeline, '## 高光雷达', '[highlights.json](highlights.json)', ...radar, ...shots,
    '## 无线电逐条索引', ...radioIndex,
    '## 公开手记与选手席来源', ...quotes.map(q => `- R${q.round} · ${q.bot.name} [${q.label}](../${q.path})`)]
  replace(join(kit, 'subtitles.srt'), srt)
  replace(join(kit, 'highlights.json'), JSON.stringify(highlights, null, 2) + '\n')
  replace(join(kit, 'evolution-dataset.json'), JSON.stringify({ seasonId: id, competitors, progression, rounds: evolutionTimeline }, null, 2) + '\n')
  replace(join(kit, 'thinking-expression-archive.md'), archiveSections.join('\n\n') + '\n')
  replace(join(kit, 'edit-manifest.md'), manifest.join('\n\n') + '\n')
  return { path: kit, highlights: highlights.length, subtitles: subtitles.length, cards: Object.keys(graphics).length }
}
