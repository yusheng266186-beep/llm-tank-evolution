import { useEffect, useState } from 'react'
import type { RoundSummary } from '../server/types'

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

export async function leagueRequest<T>(path: string, options?: RequestInit): Promise<T> {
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
