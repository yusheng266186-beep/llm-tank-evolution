import { DT, HEIGHT, RADIUS, TILE, WIDTH, type Bot, type Bullet, type Command, type Tank, type World } from '../src/engine/types'
import { distance, solid, walls } from '../src/engine/world'
import { prompt } from '../src/sandbox/prompt'
import type { DeathMoment, LeagueConfig, Metrics, RoundSummary, RoundTelemetry, Snapshot } from './types'
import type { WorkerRunner } from './workerPool'

export const roundTo = (n: number, digits = 2) => Number(n.toFixed(digits))
const speed = (t: Tank) => Math.hypot(t.vx, t.vy)

function nearest(w: World, t: Tank) {
  let target: Tank | undefined
  let range = Infinity
  for (const other of w.tanks) {
    if (other === t || other.hp <= 0) continue
    const d = distance(t, other)
    if (d < range) {
      range = d
      target = other
    }
  }
  return target
}

// 沿炮口射线逐格检查首个障碍，砖墙是可破坏目标。
function blocked(w: World, b: Bullet, angle: number) {
  const dx = Math.cos(angle), dy = Math.sin(angle)
  let c = Math.floor(b.x / TILE), r = Math.floor(b.y / TILE)
  let tx = dx ? ((c + Number(dx > 0)) * TILE - b.x) / dx : Infinity
  let ty = dy ? ((r + Number(dy > 0)) * TILE - b.y) / dy : Infinity
  while (w.grid[r]?.[c] !== undefined) {
    const tile = w.grid[r][c]
    if (solid(tile)) return tile === 1
    const next = Math.min(tx, ty)
    if (next > 120) break
    if (tx === next) { c += Math.sign(dx); tx += TILE / Math.abs(dx) }
    if (ty === next) { r += Math.sign(dy); ty += TILE / Math.abs(dy) }
  }
  return false
}

function snapshot(w: World, t: Tank, command: Command, fatal?: Bullet): Snapshot {
  const target = nearest(w, t)
  const margin = RADIUS + 3
  const incoming = w.bullets.filter(b => b === fatal || (b.owner !== t.id && distance(t, b) < 200
    && (t.x - b.x) * b.vx + (t.y - b.y) * b.vy > 0))
  return {
    tick: w.tick, x: roundTo(t.x), y: roundTo(t.y), hp: roundTo(t.hp), speed: roundTo(speed(t)),
    nearWall: Math.min(t.x, t.y, WIDTH - t.x, HEIGHT - t.y) < margin || walls(w.grid, t, margin, false),
    nearest: target ? {
      botId: target.botId, distance: roundTo(distance(t, target)),
      angle: roundTo(Math.atan2(target.y - t.y, target.x - t.x), 3), speed: roundTo(speed(target)),
    } : null,
    incoming: incoming.map(b => ({
      botId: b.botId, x: roundTo(b.x), y: roundTo(b.y), vx: roundTo(b.vx), vy: roundTo(b.vy),
    })),
    command: { move: command.move ?? 0, turn: command.turn ?? 0, aimAngle: command.aimAngle,
      turretTurn: command.turretTurn, fire: Boolean(command.fire) },
  }
}

function counters(botId: string) {
  return {
    botId, wins: 0, points: 0, kills: 0, deaths: 0, ticks: 0, shotsFired: 0, shotsHit: 0,
    damageDealt: 0, damageTaken: 0, bricksBroken: 0, pickups: { heal: 0, rapid: 0, shield: 0 },
    stuck: 0, blockedShots: 0, mud: 0, zoneDamageTaken: 0, totalSpeed: 0, engagement: 0,
    totalMs: 0, calls: 0, maxMs: 0, timeouts: 0, errors: new Set<string>(), say: new Set<string>(),
    deathsLog: [] as DeathMoment[],
  }
}

export class Telemetry {
  private totals: Map<string, ReturnType<typeof counters>>

  constructor(bots: Bot[]) {
    this.totals = new Map(bots.map(bot => [bot.id, counters(bot.id)]))
  }

  track(w: World, matchIndex: number, commands: Map<number, Command>) {
    const byTank = w.tanks.map(t => ({
      t, stats: this.totals.get(t.botId)!, samples: [] as Snapshot[], cursor: 0, deathTick: 0, x: t.x, y: t.y,
    }))
    const lookup = new Map(byTank.map(entry => [entry.t.id, entry]))
    const events = {
      shot(t: Tank, b: Bullet) {
        const { stats } = lookup.get(t.id)!
        stats.shotsFired++
        if (blocked(w, b, t.turretAngle)) stats.blockedShots++
        const target = nearest(w, t)
        if (target) stats.engagement += distance(t, target)
      },
      hit(t: Tank, damage: number, b?: Bullet) {
        const entry = lookup.get(t.id)!
        entry.stats.damageTaken += damage
        if (b) {
          const shooter = lookup.get(b.owner)!.stats
          shooter.shotsHit++
          shooter.damageDealt += damage
        } else entry.stats.zoneDamageTaken += damage
        if (t.hp <= 0) {
          entry.deathTick = w.tick
          entry.stats.deaths++
          entry.stats.deathsLog.push({
            matchIndex, tick: w.tick, cause: b ? `被 ${b.botId} 的炮弹击毁（反弹 ${b.bounces} 次）` : '安全区外持续掉血',
            samples: [...entry.samples.slice(entry.cursor), ...entry.samples.slice(0, entry.cursor),
              snapshot(w, t, commands.get(t.id)!, b)],
          })
        }
      },
      brick(b: Bullet, hp: number) {
        if (!hp) lookup.get(b.owner)!.stats.bricksBroken++
      },
      pickup(t: Tank, item: keyof Metrics['pickups']) {
        lookup.get(t.id)!.stats.pickups[item]++
      },
    }
    function afterStep() {
      for (const entry of byTank) {
        const { t, stats, samples, deathTick } = entry
        if (deathTick && deathTick < w.tick) continue
        const cmd = commands.get(t.id)!
        stats.ticks++
        stats.totalSpeed += speed(t)
        if (Math.abs(cmd.move ?? 0) > .2 && distance(entry, t) < .35) stats.stuck++
        if (w.grid[Math.floor(entry.y / TILE)][Math.floor(entry.x / TILE)] === 3) stats.mud++
        if (cmd.say && stats.say.size < 8) stats.say.add(cmd.say)
        if (!deathTick && w.tick % 15 === 0) {
          samples[entry.cursor] = snapshot(w, t, cmd)
          entry.cursor = (entry.cursor + 1) % 10
        }
        entry.x = t.x
        entry.y = t.y
      }
    }
    return { events, afterStep, lookup }
  }

  finishTank(t: Tank, runner: WorkerRunner, points: number, won: boolean) {
    const stats = this.totals.get(t.botId)!
    stats.points += points
    stats.kills += t.kills
    if (won) stats.wins++
    stats.calls += runner.frames
    stats.totalMs += runner.totalMs
    stats.maxMs = Math.max(stats.maxMs, runner.maxMs)
    stats.timeouts += runner.timeouts
    for (const error of runner.errors) stats.errors.add(error)
  }

  summarize(matches: number) {
    const metrics: Metrics[] = []
    const deathMoments: Record<string, DeathMoment[]> = Object.create(null)
    for (const s of this.totals.values()) {
      deathMoments[s.botId] = s.deathsLog
      metrics.push({
        botId: s.botId, rank: 0, wins: s.wins, points: roundTo(s.points, 4), kills: s.kills, deaths: s.deaths,
        avgSurvivalSec: roundTo(s.ticks * DT / matches), shotsFired: s.shotsFired, shotsHit: s.shotsHit,
        hitRate: roundTo(s.shotsHit / (s.shotsFired || 1), 4), damageDealt: roundTo(s.damageDealt),
        damageTaken: roundTo(s.damageTaken), bricksBroken: s.bricksBroken, pickups: s.pickups,
        stuckRatio: roundTo(s.stuck / s.ticks, 4), blockedShotRatio: roundTo(s.blockedShots / (s.shotsFired || 1), 4),
        mudRatio: roundTo(s.mud / s.ticks, 4), zoneDamageTaken: roundTo(s.zoneDamageTaken),
        avgSpeed: roundTo(s.totalSpeed / s.ticks), avgEngagementDistance: roundTo(s.engagement / (s.shotsFired || 1)),
        avgMs: roundTo(s.totalMs / (s.calls || 1), 5), maxMs: roundTo(s.maxMs, 4), timeouts: s.timeouts,
        errors: [...s.errors], say: [...s.say],
      })
    }
    metrics.sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)
    for (const [i, m] of metrics.entries()) {
      const prev = metrics[i - 1]
      m.rank = prev && prev.points === m.points && prev.wins === m.wins && prev.kills === m.kills ? prev.rank : i + 1
    }
    return { metrics, deathMoments }
  }
}

export const scoring = '存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序，并列平分占用名次的分数。N 车首名 N 分，其余第 k 名得 N−k 分（4 车为 4/2/1/0），每次击杀另加 1 分。'
export const percent = (n: number) => roundTo(n * 100) + '%'

export function trend(m: Metrics, previous?: Metrics) {
  if (!previous) return '首次实战'
  function delta(n: number) {
    return n === 0 ? '→' : (n > 0 ? '↑' : '↓') + roundTo(Math.abs(n))
  }
  return `名次${delta(previous.rank - m.rank)} 积分${delta(m.points - previous.points)} 击杀${delta(m.kills - previous.kills)} 命中率${delta(100 * (m.hitRate - previous.hitRate))} 个百分点 生存${delta(m.avgSurvivalSec - previous.avgSurvivalSec)} 秒`
}

const rulesText = prompt.split('参考模板如下')[0].replace('，只输出可直接运行的代码', '')

export function buildFeedbackPrompt(config: LeagueConfig, bot: Bot, notes: string, history: RoundSummary[],
  telemetry?: RoundTelemetry, bots: Bot[] = []) {
  const rules = `${rulesText}
本轮共 ${config.matches} 局，每局上限 ${config.maxTicks} 帧。规则 ${JSON.stringify(config.rules)}
${scoring}
仅根据题面作答，不调用工具、不读取或写入文件。请把完整的独立控制器放在最后一个 \`\`\`javascript 代码块中，省略补丁和外部依赖。`
  if (!telemetry) return `# 第 0 轮 · 从零设计
${rules}

先在「## 复盘与策略」简述战术构思和取舍，可在「## 战术笔记」记录长期备忘，再给出第一版代码。`

  const { round, metrics, deathMoments, matches } = telemetry
  const self = metrics.find(m => m.botId === bot.id)!
  const past = history.flatMap(r => r.metrics.filter(m => m.botId === bot.id).map(m => ({ round: r.round, m })))
  const curve = [...past, { round, m: self }].map(({ round, m }) =>
    `第 ${round} 轮 第 ${m.rank} 名 / ${m.points} 分 / ${m.wins} 胜 / ${m.kills} 杀 / 命中 ${percent(m.hitRate)} / 存活 ${m.avgSurvivalSec} 秒`)
  const opponents = metrics.filter(m => m !== self).map(m => {
    const count = Object.values(m.pickups).reduce((a, b) => a + b, 0)
    return `- ${m.botId} 第 ${m.rank} 名，${m.points} 分，${m.wins} 胜，${m.kills} 杀，命中 ${percent(m.hitRate)}，均速 ${m.avgSpeed} px/s，开火时距最近对手平均 ${m.avgEngagementDistance} px，拾取 ${count} 次`
  })
  const moments = deathMoments[bot.id].slice(-2).map(d =>
    `第 ${d.matchIndex} 局（${matches[d.matchIndex - 1].mapName}）第 ${d.tick} 帧，${d.cause}。每 15 帧及致死时的快照按时间排列。\n${d.samples.map(s => JSON.stringify(s)).join('\n')}`)
  const revealed = config.revealOpponentCode ? bots.filter(b => b.id !== bot.id)
    .map(b => `\n## 公开的对手代码 · ${b.id}\n\`\`\`javascript\n${b.code}\n\`\`\``).join('\n') : ''
  return `# 第 ${round} 轮 · ${bot.name} 战术复盘
${rules}

## 自身指标（本轮第 ${self.rank} 名）
${JSON.stringify(self)}

## 成绩曲线
${curve.join('\n')}
相对上轮：${trend(self, past.at(-1)?.m)}

## 诊断
- 卡墙 ${percent(self.stuckRatio)}（有移动指令但位移不足），泥地 ${percent(self.mudRatio)}。检查转向与倒车脱困。
- 空射风险：${self.shotsFired} 发命中 ${self.shotsHit} 发，炮口前 120px 钢墙阻挡 ${percent(self.blockedShotRatio)}。检查射线与提前量。
- 毒圈伤害 ${self.zoneDamageTaken}，总受伤 ${self.damageTaken}。检查进圈时机和补给路线。
- 超时 ${self.timeouts} 次，报错：${self.errors.join('\n') || '无'}。

## 致命瞬间
${moments.join('\n\n') || '本轮未阵亡。'}

## 对手外显行为
${opponents.join('\n')}${revealed}

## 私有 notes.md
${notes || '暂无笔记'}

## 自己的 bot.js
\`\`\`javascript
${bot.code}
\`\`\`

先写「## 复盘与思考」，根据数据简述胜负原因、问题和下一轮的改进计划。可写「## 战术笔记」来整体更新长期备忘。最后给出完整新版 JavaScript 代码块。`
}
