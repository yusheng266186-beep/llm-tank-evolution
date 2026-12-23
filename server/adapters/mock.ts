import type { AdapterInput, AdapterResult, Metrics } from '../types'
import { percent, roundTo } from '../telemetry'

const styles = {
  codex: { tactic: '侧翼压制', range: 185, side: 1, arc: .68 },
  antigravity: { tactic: '远距游击', range: 295, side: -1, arc: .95 },
  doubao: { tactic: '贴身突击', range: 95, side: -1, arc: .39 },
  workbuddy: { tactic: '绕圈牵制', range: 220, side: 1, arc: 1.17 },
}
type Plan = { lead: number; probe: number; dodge: number; heal: number; checkSteel: boolean }

export function mock({ competitor, prompt }: AdapterInput): AdapterResult {
  const start = performance.now()
  const style = styles[competitor.id as keyof typeof styles] ?? styles.codex
  const round = Number(prompt.match(/^# 第 (\d+) 轮/)![1])
  const plan: Plan = { lead: 0, probe: 0, dodge: 0, heal: 0, checkSteel: false }
  let review = `采用${style.tactic}。以最近敌人为目标，在 ${style.range} 像素附近切换进退，炮塔对正后开火。先记录直瞄命中率和受阻时间。`
  let notes = `观察${style.tactic}能否在缩圈前保持射界。`
  if (round) {
    const m: Metrics = JSON.parse(prompt.match(/^## 自身指标.*\n(.+)$/m)![1])
    const previous = prompt.match(/^  const plan = (\{.*\})$/m)
    if (previous) Object.assign(plan, JSON.parse(previous[1]))
    const seconds = Number(prompt.match(/每局上限 (\d+) 帧/)![1]) / 60
    const early = m.deaths > 0 && (m.avgSurvivalSec < .72 * seconds || m.deaths > m.wins)
    const blocked = m.stuckRatio > .06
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

  const code = `function think(state, memory) {
  const { self: t, enemies, arena, zone, rules, tick } = state
  const plan = ${JSON.stringify(plan)}
  const dist = p => Math.hypot(p.x - t.x, p.y - t.y)
  const bearing = p => Math.atan2(p.y - t.y, p.x - t.x)
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const nearest = list => list.sort((a,b) => dist(a) - dist(b))[0]
  const enemy = nearest(enemies)
  if (!enemy) return { move: 1, turn: wrap(bearing(zone) - t.angle) }
  const range = dist(enemy)
  const side = Math.floor(tick / 155) % 2 ? ${-style.side} : ${style.side}
  const dt = Math.min(1.25, range / rules.bulletSpeed) * plan.lead
  const aimAngle = Math.atan2(enemy.y + dt * enemy.vy - t.y, enemy.x + dt * enemy.vx - t.x)
  let heading = bearing(enemy) + side * ${style.arc}
  let move = range > ${style.range} ? 1 : -0.72
  let fire = Math.abs(wrap(aimAngle - t.turretAngle)) < 0.13
${round ? `  const tile = (angle, d) => {
    const x = Math.floor((t.x + d * Math.cos(angle)) / arena.tileSize)
    const y = Math.floor((t.y + d * Math.sin(angle)) / arena.tileSize)
    return arena.grid[y]?.[x] ?? 1
  }
  if (fire && plan.checkSteel) {
    for (let d = 18; d < Math.min(range, 175); d += 6) {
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
    if (b.owner === t.id || dist(b) > plan.dodge) continue
    const dx = t.x - b.x, dy = t.y - b.y
    if (dx * b.vx + dy * b.vy <= 0) continue
    const offset = (b.vx * dy - b.vy * dx) / rules.bulletSpeed
    if (Math.abs(offset) > 35) continue
    heading = Math.atan2(b.vy, b.vx) + (offset >= 0 ? 1 : -1) * Math.PI / 2
    move = 1
    break
  }` : ''}
  if (zone.active && dist(zone) > zone.radius - ${round ? 85 : 45}) {
    move = 1
    heading = bearing(zone)
  }
  let turn = wrap(heading - t.angle) * 1.7
${round ? `  const wall = a => [1,2].includes(tile(a, plan.probe))
  const front = t.angle + (move < 0 ? Math.PI : 0)
  if (tick >= (memory.until ?? 0) && (wall(front) || (tick > 5 && Math.hypot(t.vx,t.vy) < 8))) {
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
  const heading = round ? '复盘与思考' : '复盘与策略'
  const responseText = `## ${heading}\n\n${review}\n\n## 战术笔记\n\n${notes}\n\n\`\`\`javascript\n${code}\n\`\`\`\n`
  const rawStream = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: responseText }] } }) + '\n'
  return { responseText, rawStream, thinkingText: '', exitCode: 0, commandLine: 'mock ' + competitor.id,
    durationMs: roundTo(performance.now() - start, 3) }
}
