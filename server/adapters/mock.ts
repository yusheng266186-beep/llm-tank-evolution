import { setTimeout as delay } from 'node:timers/promises'
import { defaults, gameModes, type GameMode, type SandboxRules } from '../../src/engine/types'
import type { AdapterInput, AdapterResult, Metrics } from '../types'
import { percent, roundTo } from '../telemetry'

const styles: Record<string, { tactic: string; range: number; side: number; arc: number }> = {
  'gpt-6-3-astra': { tactic: '侧翼压制', range: 185, side: 1, arc: .68 },
  'gpt-6-2-sol': { tactic: '中程牵制', range: 245, side: -1, arc: .82 },
  'gemini-neon': { tactic: '远距游击', range: 295, side: -1, arc: .95 },
  'gemini-helium': { tactic: '轻装穿插', range: 140, side: 1, arc: .56 },
  'doubao-2-2-turbo': { tactic: '贴身突击', range: 95, side: -1, arc: .39 },
  'kimi-k3-1-pro': { tactic: '长距封锁', range: 320, side: 1, arc: .76 },
  'kimi-k3-2-flash': { tactic: '快速侧切', range: 125, side: -1, arc: .66 },
  'deepseek-v4-1-flash': { tactic: '绕后伏击', range: 205, side: -1, arc: 1.25 },
  'hy-4-flash': { tactic: '绕圈牵制', range: 220, side: 1, arc: 1.17 },
  'minimax-m4': { tactic: '正面强攻', range: 110, side: 1, arc: .32 },
  'qwen-4-max': { tactic: '斜向追击', range: 170, side: -1, arc: .48 },
  'glm-5-4': { tactic: '后撤狙击', range: 340, side: 1, arc: .88 },
  codex: { tactic: '侧翼压制', range: 185, side: 1, arc: .68 },
  antigravity: { tactic: '远距游击', range: 295, side: -1, arc: .95 },
  doubao: { tactic: '贴身突击', range: 95, side: -1, arc: .39 },
  workbuddy: { tactic: '绕圈牵制', range: 220, side: 1, arc: 1.17 },
}
type Plan = { lead: number; probe: number; dodge: number; heal: number; checkSteel: boolean }

export async function mock({ competitor, prompt, onStream, fastMock, signal }: AdapterInput): Promise<AdapterResult> {
  const start = performance.now()
  if (prompt === '只回十字确认连接正常') return {
    responseText: '战车通信链路连接正常', thinkingText: '', thinkingSource: 'none', commandLine: 'mock ' + competitor.id,
    rawStream: '', exitCode: 0, durationMs: roundTo(performance.now() - start, 3),
  }
  const style = styles[competitor.id] ?? styles.codex
  const round = Number(prompt.match(/^# 第 (\d+) 轮/)?.[1] ?? 0)
  const mode = (prompt.match(/^下一轮模式 (\w+)/m)?.[1] ?? 'ffa') as GameMode
  const rules: SandboxRules = JSON.parse(prompt.match(/^rules (\{.*\})$/m)?.[1] ?? JSON.stringify(defaults))
  const alert = prompt.match(/^rulesVersion .+\n([\s\S]*?)\nrules /m)?.[1] ?? ''
  const mutation = prompt.match(/^本轮突变「([^」]+)」/m)?.[1]
  const tactic = {
    ffa: '绕开掩体，跟进安全区',
    boss: '泰坦先打残血目标，联军分散侧击并集中破盾',
    koth: '优先赶往据点，在内圈调整炮塔',
    squad2: '左右半场轮换，跟队占点并集火',
    squad4: '随象限轮换，从侧翼支援据点',
    ricochet: '利用边界镜像瞄准，尝试反弹增伤',
    mutator: '按实时视野调距离，跟随弹速和缩圈速度调整提前量与回撤',
  }[mode]
  let detail = ''
  const plan: Plan = { lead: 0, probe: 0, dodge: 0, heal: 0, checkSteel: false }
  let review = `采用${style.tactic}。以最近敌人为目标，在 ${style.range} 像素附近切换进退，炮塔对正后开火。先记录直瞄命中率和受阻时间。`
  let notes = `观察${style.tactic}能否在缩圈前保持射界。`
  if (round) {
    const m: Metrics = JSON.parse(prompt.match(/^## 自身指标.*\n(.+)$/m)![1])
    const worst = Object.entries(m.perMap).sort((a,b) => b[1].stuckRatio - a[1].stuckRatio)[0]
    const threat = Object.entries(m.headToHead).sort((a,b) => b[1].damageTaken - a[1].damageTaken)[0]
    const roles = m.roleStats
    detail = `${worst[0]}卡墙率 ${percent(worst[1].stuckRatio)}。${threat ? '来自 ' + threat[0] + ' 的伤害 ' + threat[1].damageTaken + '。' : ''}`
    if (mode === 'boss') detail += `泰坦 ${roles.bossWins}/${roles.bossMatches} 胜，联军 ${roles.hunterWins}/${roles.hunterMatches} 胜。`
    if (mode === 'koth') detail += `圈内 ${m.hillSec} 秒，拿到 ${m.hillScore} 分，缩短离圈追击时间。`
    if (mode === 'ricochet') detail += `折射命中 ${m.ricochetHits} 发，伤害 ${m.ricochetDamage}。`
    const previous = prompt.split('## 自己的 bot.js').at(-1)!.match(/^  const plan = (\{.*\})$/m)
    if (previous) Object.assign(plan, JSON.parse(previous[1]))
    const seconds = Number(prompt.match(/每局上限 (\d+) 帧/)![1]) / 60
    const early = m.deaths > 0 && (m.avgSurvivalSec < .72 * seconds || m.deaths > m.wins)
    const blocked = worst[1].stuckRatio > .06
    const miss = m.hitRate < .35
    plan.lead = roundTo(Math.min(1, plan.lead + (miss ? .48 : .12)))
    plan.probe = Math.min(84, Math.max(32, plan.probe) + (blocked ? 14 : 4))
    plan.dodge = Math.min(215, plan.dodge + (early ? 100 : 35))
    plan.heal = Math.min(.85, Math.max(plan.heal, early ? .68 : .42))
    plan.checkSteel ||= m.blockedShotRatio > .03 || round >= 2
    review = `第 ${round} 轮，${m.points} 分、${m.wins} 胜，${m.kills} 杀 ${m.deaths} 死。
卡墙 ${percent(m.stuckRatio)}，${blocked ? '频繁受阻，延长前方探针并在贴墙时倒车转向' : '保持短距离探测，减少绕行'}。
${m.shotsFired} 发命中 ${m.shotsHit} 发（${percent(m.hitRate)}），${miss ? '命中率不足，增大对移动目标的提前量' : '保留直瞄为主的节奏，小幅修正提前量'}。钢墙阻挡 ${percent(m.blockedShotRatio)}，${plan.checkSteel ? '开火前检查钢墙射线' : '保留主动破砖'}。
平均存活 ${m.avgSurvivalSec} 秒，圈外受伤 ${m.zoneDamageTaken}。${early ? '损失偏早，扩大躲弹半径，优先抢维修包' : '延续侧移节奏，低血量时再找补给'}。`
    notes = `${style.tactic}，第 ${round} 轮基线为命中 ${percent(m.hitRate)}、卡墙 ${percent(m.stuckRatio)}、均存 ${m.avgSurvivalSec} 秒。下一轮检验 ${plan.probe}px 探针、${percent(plan.lead)} 飞行时间预判和 ${plan.dodge}px 躲弹范围。`
  }

  const modeName = mutation ?? gameModes[mode].name
  review += `\n${modeName}，${detail}${tactic}。弹速 ${rules.bulletSpeed}，反弹上限 ${rules.bounces}，视野 ${rules.vision || '全图'}。\n环境变更 ${alert}`
  notes += ` ${modeName}，${tactic}。`
  const speech = `${modeName}，第 ${round + 1} 版继续${style.tactic}！${tactic}。`
  const code = `function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = ${JSON.stringify(plan)}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = t.role === 'boss' ? enemies.sort((a,b) => a.hp - b.hp)[0] : nearest(enemies)
  const hill = state.hill
  if (memory.version !== state.rulesVersion) {
    memory.version = state.rulesVersion
    memory.until = 0
  }
  const target = enemy || { x: zone.x, y: zone.y, vx: 0, vy: 0 }
  const range = dist(target)
  const side = Math.floor(tick / 155) % 2 ? ${-style.side} : ${style.side}
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  let aimAngle = Math.atan2(target.y + dt * target.vy - t.y, target.x + dt * target.vx - t.x)
  let heading = bearing(target) + side * (enemy ? ${style.arc} : .2)
  const spacing = t.role === 'hunter' ? Math.max(190, ${style.range}) : ${style.range}
  let move = range > (rules.vision ? Math.min(spacing, rules.vision * .6) : spacing) ? 1 : -0.72
  if (t.role === 'hunter') heading += side * .33
  if (enemy && state.modeConfig.ricochetDamageBonus && rules.bounces && tick % 240 < 100) {
    const mirrorY = t.y < arena.height / 2 ? -enemy.y : 2 * arena.height - enemy.y
    aimAngle = Math.atan2(mirrorY - t.y, enemy.x - t.x)
  }
  let fire = !!enemy && Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13
${round ? `  const tile = (angle, d) => {
    const x = Math.floor((t.x + d * Math.cos(angle)) / arena.tileSize)
    const y = Math.floor((t.y + d * Math.sin(angle)) / arena.tileSize)
    return arena.grid[y]?.[x] ?? 1
  }
  if (fire && plan.checkSteel && !state.modeConfig.ricochetDamageBonus) {
    for (let d = t.radius; d < Math.min(range, 175); d += 6) {
      const wall = tile(aimAngle, d)
      if (wall === 2) break
      if (wall === 1) { fire = false; break }
    }
  }
  const pack = nearest(state.pickups.filter(p => p.type === 'heal'))
  if (pack && t.hp < plan.heal * t.maxHp && dist(pack) < 380) {
    heading = bearing(pack)
    move = 1
  }
  for (const b of state.bullets) {
    if (b.team === t.team || dist(b) > plan.dodge) continue
    const dx = t.x - b.x, dy = t.y - b.y
    if (dx * b.vx + dy * b.vy <= 0) continue
    const offset = (b.vx * dy - b.vy * dx) / rules.bulletSpeed
    if (Math.abs(offset) > 35) continue
    heading = Math.atan2(b.vy, b.vx) + (offset >= 0 ? 1 : -1) * Math.PI / 2
    move = 1
    break
  }` : ''}
  if (hill.active) {
    move = dist(hill) > hill.radius * .45 ? 1 : 0
    heading = bearing(hill)
  }
  if (zone.active && dist(zone) > zone.radius - ${round ? 55 : 25} - state.constants.zoneShrinkRate * 4) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7
${round ? `  const wall = a => [1,2].includes(tile(a, plan.probe))
  if (arena.tiles.mudSpeedScale < .5 && tile(heading, plan.probe) === arena.tiles.mud) turn = side
  const front = t.angle + (move < 0 ? Math.PI : 0)
  if (move && tick >= (memory.until ?? 0) && (wall(front) || (tick > 5 && Math.hypot(t.vx,t.vy) < 8))) {
    memory.until = tick + 23
    memory.reverse = -Math.sign(move)
    memory.turn = wall(front + .8) ? -1 : 1
  }
  if (tick < memory.until) {
    move = memory.reverse
    turn = memory.turn
  }` : ''}
  return { move, turn, aimAngle, fire, say: tick % 420 ? '' : '${style.tactic}，第 ${round + 1} 版！' }
}`
  const thinkingText = `${modeName}，${detail}${tactic}。按弹速 ${rules.bulletSpeed} 校正瞄准。`
  const responseText = `## 复盘与思考\n\n${review}\n\n## 战术笔记\n\n${notes}\n\n## 赛后发言\n\n${speech}\n\n\`\`\`javascript\n${code}\n\`\`\`\n`
  const rawStream = JSON.stringify({ type: 'assistant', message: { content: [
    { type: 'thinking', thinking: thinkingText }, { type: 'text', text: responseText },
  ] } }) + '\n'
  if (onStream) {
    const split = (text: string, count: number) => {
      const width = Math.ceil(text.length / count)
      return Array.from({ length: count }, (_, i) => text.slice(i * width, (i + 1) * width))
    }
    for (const text of split(thinkingText, 4)) {
      await delay(fastMock ? 1 : 115, undefined, { signal })
      onStream({ kind: 'thinking', text, thinkingSource: 'explicit_reflection' })
    }
    for (const text of split(responseText, 16)) {
      await delay(fastMock ? 1 : 65, undefined, { signal })
      onStream({ kind: 'text', text })
    }
    onStream({ kind: 'speech', text: speech })
  }
  return { responseText, rawStream, thinkingText, thinkingSource: 'explicit_reflection', exitCode: 0, commandLine: 'mock ' + competitor.id,
    durationMs: roundTo(performance.now() - start, 3) }
}
