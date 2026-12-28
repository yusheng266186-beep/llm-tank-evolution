import { useEffect, useState } from 'react'
import type { RoundSummary } from '../server/types'
import { initialLiveState } from './botStream'

export const isStaticPages = import.meta.env.VITE_STATIC_PAGES === '1'

export function roundName(round: RoundSummary) {
  if (round.phase === 'verification') return '终局验证'
  if (round.phase === 'eval') return '独立评测'
  return `第 ${round.round} 轮`
}

export function versions(round: RoundSummary) {
  switch (round.phase) {
    case 'seed': return '起跑 v1'
    case 'evolution': return round.outputVersion ? `v${round.playedVersion} → v${round.outputVersion}` : `v${round.playedVersion} · 待复盘`
    case 'verification': return 'v' + round.playedVersion
    case 'eval': return '当前脚本'
  }
}

export function archivePath(seasonId: string, folder: string, file: string, params: Record<string, string> = {}) {
  return `/seasons/${encodeURIComponent(seasonId)}/${file}?` + new URLSearchParams({ folder, ...params })
}

function pagesFile(route: string, params: URLSearchParams) {
  if (route === '/config') return 'config.json'
  if (route === '/seasons') return 'seasons.json'
  const match = route.match(/^\/seasons\/([^/]+)(?:\/(round|replay|agent))?$/)
  if (!match) throw new Error('未找到指定的静态档案。')
  const dir = 'seasons/' + match[1]
  const round = dir + '/' + params.get('folder')
  switch (match[2]) {
    case 'round': return round + '/round.json.gz'
    case 'replay': return round + '/replays/match-' + params.get('match')!.padStart(2, '0') + '.json.gz'
    case 'agent': return round + '/agents/' + encodeURIComponent(params.get('agent')!) + '.json.gz'
    default: return dir + '/index.json'
  }
}

async function readCompressedJson(res: Response) {
  // CDN 可能已通过 Content-Encoding 解压。只探测前两个字节，录像主体仍按流读取。
  const [probe, body] = res.body!.tee()
  const reader = probe.getReader()
  const header: number[] = []
  while (header.length < 2) {
    const { value, done } = await reader.read()
    if (done) break
    header.push(...value.subarray(0, 2 - header.length))
  }
  void reader.cancel()
  const gzip = header[0] === 0x1f && header[1] === 0x8b
  return new Response(gzip ? body.pipeThrough(new DecompressionStream('gzip')) : body).json()
}

export async function leagueRequest<T>(path: string, options?: RequestInit): Promise<T> {
  if (isStaticPages) {
    if (options?.method && options.method.toUpperCase() !== 'GET') {
      throw new Error('当前为 GitHub Pages 静态只读展示站，如需启动新赛季或编辑实录，请 Clone 仓库在本地运行。')
    }
    const [route, query] = path.split('?')
    if (route === '/live/state') return initialLiveState() as T
    const file = pagesFile(route, new URLSearchParams(query))
    const res = await fetch(import.meta.env.BASE_URL + 'pages-data/' + file, options)
    if (!res.ok) throw new Error(`读取赛季档案失败（${res.status}），请稍后重试。`)
    return file.endsWith('.gz') ? readCompressedJson(res) : res.json()
  }
  if (location.protocol === 'file:') throw new Error('离线单文件仅提供自由沙盒。')
  const res = await fetch('/api/league' + path, options)
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('当前站点未提供联赛接口。')
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  return body
}

// 快速切换轮次或选手时，旧请求不能覆盖新档案，也不能把上一版脚本误送入车库。
export function useArchive<T>(path: string): { data?: T; error?: string } {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    leagueRequest<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setState({ path, data }) },
      error => {
        if (!controller.signal.aborted) setState({ path, error: error.message })
      },
    )
    return () => controller.abort()
  }, [path])
  return state?.path === path ? state : {}
}

export const modeLabels = {
  squad2: '双雄军团·6v6', squad4: '四方争霸·3v3v3v3',
  ffa: '自由混战', boss: '泰坦讨伐 1vN', koth: '山丘之王', ricochet: '弹射暗室', mutator: '规则突变场',
}

const labels: Record<string, string> = {
  maxHp: '生命值', tankSpeed: '移速', bulletSpeed: '弹速', damage: '伤害', bounces: '反弹次数', cooldown: '冷却',
  shrinking: '缩圈', friendlyFire: '友伤', vision: '视野', autoPickups: '道具', timeout: '超时', mode: '模式',
  targetScore: '目标分', hillShiftSec: '据点转移', ricochetDamageBonus: '反弹增伤', bossHpMultiplier: '泰坦血量倍率',
  bossDamageMultiplier: '泰坦伤害倍率', bossHealRatio: '泰坦维修比例', bossShieldRegenSec: '护盾再生', mutatorName: '突变', mapIndex: '地图',
  zoneDamagePerSec: '圈外伤害', zoneShrinkRate: '缩圈速度', mudSpeedScale: '泥地移速系数', totalMatches: '局数',
}

const value = (v: unknown) => v === null ? '无' : v === true ? '开' : v === false ? '关' : String(v)

export function ruleText(key: string, v: unknown) {
  return (labels[key] ?? key) + ' ' + value(v)
}

export function deltaText(delta: RoundSummary['environmentDelta']) {
  return delta.map(d => ruleText(d.key, d.from) + ' → ' + value(d.to)).join('，')
}

export function thinkingLabel(info: import('../server/types').ThinkingInfo) {
  const label = info.thinkingSource === 'raw_cot' ? 'RAW COT 原始思考链'
    : info.thinkingSource === 'explicit_reflection' ? '车手公开复盘' : '未提供思考正文'
  return label + (info.thinkingTokens === undefined ? '' : `（内部思考 ${info.thinkingTokens} tokens）`)
}
