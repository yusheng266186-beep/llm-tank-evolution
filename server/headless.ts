import { makeMap, presets, spawns } from '../src/engine/maps'
import { addStartingItems, getState, makeWorld, report, spawn, step, updateZone } from '../src/engine/world'
import type { Bot, Command, Report, Tank, World } from '../src/engine/types'
import { roundTo, Telemetry } from './telemetry'
import type { LeagueConfig, MatchSummary, ReplayData, ReplayFrame, RoundTelemetry, TileDiff } from './types'
import { WorkerRunner } from './workerPool'

function frame(w: World, tileDiffs: TileDiff[]): ReplayFrame {
  return {
    tick: w.tick, zoneRadius: roundTo(w.zone.radius), tileDiffs,
    tanks: w.tanks.map(t => [t.id, roundTo(t.x), roundTo(t.y), roundTo(t.angle, 4), roundTo(t.turretAngle, 4),
      roundTo(t.hp), Number(t.shield), roundTo(t.rapid), roundTo(t.cooldown), t.kills,
      roundTo(t.flash), roundTo(t.hit), t.speechTime > 0 ? t.say : '']),
    bullets: w.bullets.map(b => [b.owner, roundTo(b.x), roundTo(b.y), roundTo(b.vx), roundTo(b.vy), b.bounces]),
    pickups: w.pickups.map(p => [p.type, roundTo(p.x), roundTo(p.y)]),
  }
}

function standings(tanks: Tank[], survival: (t: Tank) => number) {
  const compare = (a: Tank, b: Tank) => Number(b.hp > 0) - Number(a.hp > 0)
    || (a.hp ? b.kills - a.kills || b.hp - a.hp : survival(b) - survival(a))
  const sorted = [...tanks].sort(compare)
  const rows: MatchSummary['standings'] = []
  let i = 0
  while (i < sorted.length) {
    let end = i + 1
    let score = i === 0 ? sorted.length : sorted.length - i - 1
    while (end < sorted.length && compare(sorted[i], sorted[end]) === 0) {
      score += sorted.length - 1 - end
      end++
    }
    for (const t of sorted.slice(i, end)) {
      rows.push({ botId: t.botId, rank: i + 1, points: score / (end - i) + t.kills,
        kills: t.kills, hp: roundTo(t.hp), survivalTicks: survival(t) })
    }
    i = end
  }
  return rows
}

// 各车读取同一物理帧。每局单独交付录像，不在内存中积攒整个赛季。
export async function runRoundMatches(config: LeagueConfig, bots: Bot[], round: number,
  saveReplay: (data: ReplayData) => Promise<void> | void): Promise<RoundTelemetry> {
  const { rules, mapIndices, maxTicks } = config
  const telemetry = new Telemetry(bots)
  const matches: MatchSummary[] = []
  for (let n = 0; n < config.matches; n++) {
    const matchIndex = n + 1
    const mapIndex = mapIndices[n % mapIndices.length]
    const mapName = presets[mapIndex]
    const initialGrid = makeMap(mapIndex)
    const w = makeWorld(initialGrid)
    updateZone(w, rules)
    if (rules.autoPickups) addStartingItems(w)
    for (const [i, bot] of bots.entries()) {
      const point = spawns[((i + n) % bots.length) % spawns.length]
      if (!spawn(w, bot, rules, point)) throw new Error(`${mapName} 无法放置 ${bot.name}`)
    }
    const commands = new Map<number, Command>()
    const { events, afterStep, lookup } = telemetry.track(w, matchIndex, commands)
    const reports: Report[] = []
    const frames = [frame(w, [])]
    let patches: TileDiff[] = []
    w.observer = {
      ...events,
      report: event => reports.push(event),
      brick(b, c, r, hp) {
        events.brick(b, hp)
        patches.push([c, r, w.grid[r][c], hp])
      },
    }
    const runners = new Map(w.tanks.map((t, i) => [t.id, new WorkerRunner(bots[i].code)]))
    try {
      let live = w.tanks
      while (w.tick < maxTicks && (live.length > 1 || (bots.length === 1 && live.length))) {
        await Promise.all(live.map(async t => {
          commands.set(t.id, await runners.get(t.id)!.run(getState(w, t, rules)))
        }))
        step(w, rules, commands)
        afterStep()
        live = live.filter(t => t.hp > 0)
        if (w.tick % 3 === 0) {
          frames.push(frame(w, patches))
          patches = []
        }
      }
      if (w.tick % 3) frames.push(frame(w, patches))
      const rows = standings(w.tanks, t => lookup.get(t.id)!.deathTick || w.tick)
      const winner = live.length && rows[1]?.rank !== 1 ? live.find(t => t.botId === rows[0].botId) : undefined
      report(w, winner ? winner.name + ' 获胜' : '本局平局', winner?.color)
      for (const tank of w.tanks) {
        const row = rows.find(r => r.botId === tank.botId)!
        telemetry.finishTank(tank, runners.get(tank.id)!, row.points, tank === winner)
      }
      const summary = { matchIndex, mapIndex, mapName, durationTicks: w.tick,
        winnerBotId: winner?.botId ?? null, standings: rows }
      matches.push(summary)
      await saveReplay({ ...summary, rules, initialGrid, reports, frames,
        bots: w.tanks.map(t => ({ tankId: t.id, id: t.botId, name: t.name, color: t.color })) })
    } finally {
      await Promise.all([...runners.values()].map(runner => runner.stop()))
    }
  }
  return { round, matches, ...telemetry.summarize(matches.length) }
}
