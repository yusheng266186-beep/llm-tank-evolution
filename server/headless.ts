import { makeMap, presets, startPoint } from '../src/engine/maps'
import { addStartingItems, getState, hillWon, makeWorld, outcome, report, spawn, step, teamCount, updateZone } from '../src/engine/world'
import type { Bot, Command, Report, Tank, Track, World } from '../src/engine/types'
import { roundEnvironment, roundTo, Telemetry, type Checkpoint } from './telemetry'
import type { BattleChatter, LeagueConfig, MatchSummary, ReplayData, ReplayFrame, RoundEnvironment, RoundTelemetry, TileDiff } from './types'
import { WorkerRunner } from './workerPool'

function frame(w: World, tileDiffs: TileDiff[]): ReplayFrame {
  const h = w.hill
  return {
    hill: h.active ? [h.x, h.y, h.radius, h.ownerBotId, h.contested, { ...h.scores }] : undefined,
    tick: w.tick, zoneRadius: w.zone.radius, tileDiffs,
    tanks: w.tanks.map(t => [t.id, t.x, t.y, t.angle, t.turretAngle, t.hp, Number(t.shield), t.rapid, t.cooldown, t.kills,
      t.flash, t.hit, t.say, t.vx, t.vy, t.trackDistance, t.shieldRegen, t.recoil, t.speechTime]),
    bullets: w.bullets.map(b => [b.owner, b.x, b.y, b.vx, b.vy, b.bounces, b.life]),
    pickups: w.pickups.map(p => [p.type, p.x, p.y]),
  }
}

export function standings(w: World, survival: (t: Tank) => number) {
  const { sorted, compare, winners } = outcome(w, survival)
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
      let points = score / (end - i) + t.kills
      if (w.mode === 'boss') {
        points = t.kills
        if (winners.includes(t)) points += t.role === 'boss' ? sorted.length : 2 + Number(t.hp > 0)
      }
      rows.push({ botId: t.botId, rank: i + 1, points, role: t.role, team: t.team, hillScore: roundTo(t.hillScore),
        kills: t.kills, hp: roundTo(t.hp), survivalTicks: survival(t) })
    }
    i = end
  }
  return { rows, winners }
}

export interface MatchProgress { matches: MatchSummary[]; counters: Checkpoint }

interface MatchUpdates {
  progress?: MatchProgress
  checkpoint?: (progress: MatchProgress) => void
  completedMatches?: number
  bossOrder?: number[]
  signal?: AbortSignal
  match?: (index: number) => void
  result?: (summary: MatchSummary) => void
  chatter?: (msg: BattleChatter) => void
}

// 各车读取同一物理帧。每局单独交付录像，不在内存中积攒整个赛季。
export async function runRoundMatches(config: LeagueConfig, bots: Bot[], round: number,
  saveReplay: (data: ReplayData) => Promise<void> | void, previous?: RoundEnvironment,
  liveUpdates: MatchUpdates = {}): Promise<RoundTelemetry> {
  const environment = roundEnvironment(config, round, previous)
  const { rules, mode, modeConfig, mapIndices, maxTicks, mutatorName, mutatorSummary, rulesVersion, environmentDelta } = environment
  const telemetry = new Telemetry(bots, liveUpdates.chatter)
  const { signal } = liveUpdates
  const matches = liveUpdates.progress?.matches ?? []
  if (liveUpdates.progress) telemetry.restore(liveUpdates.progress.counters)
  for (let n = matches.length; n < config.matches; n++) {
    signal?.throwIfAborted()
    const matchIndex = n + 1
    liveUpdates.match?.(matchIndex)
    const mapIndex = mapIndices[n % mapIndices.length]
    const mapName = presets[mapIndex]
    const initialGrid = makeMap(mapIndex)
    const scenario = { mapIndex, mapName, matchIndex, totalMatches: config.matches, maxTicks, mutatorName, mutatorSummary }
    const w = makeWorld(initialGrid, mode, modeConfig, scenario)
    w.rulesVersion = rulesVersion
    w.rulesDelta = environmentDelta
    updateZone(w, rules)
    if (rules.autoPickups) addStartingItems(w)
    const offset = (liveUpdates.completedMatches ?? (round - 1) * config.matches) + n
    const bossSeat = mode === 'boss'
      ? (liveUpdates.bossOrder?.length ? liveUpdates.bossOrder[n % liveUpdates.bossOrder.length] : offset % bots.length)
      : undefined
    for (const [i, bot] of bots.entries()) {
      const point = startPoint(i, bots.length, offset, bossSeat)
      if (!spawn(w, bot, rules, point, i === bossSeat)) throw new Error(`${mapName} 无法放置 ${bot.name}`)
    }
    const commands = new Map<number, Command>()
    const { events, afterStep, lookup } = telemetry.track(w, matchIndex, commands)
    const reports: Report[] = []
    const frames = [frame(w, [])]
    const tracks: Track[] = []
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
      while (w.tick < maxTicks && !hillWon(w) && (teamCount(w, rules, live) > 1 || (bots.length === 1 && live.length))) {
        signal?.throwIfAborted()
        await Promise.all(live.map(async t => {
          commands.set(t.id, await runners.get(t.id)!.run(getState(w, t, rules)))
        }))
        step(w, rules, commands)
        afterStep()
        live = live.filter(t => t.hp > 0)
        // 每个物理帧都保留。履带只追加本帧新印记，不重复存储尚未消散的旧印记。
        frames.push(frame(w, patches))
        patches = []
        let first = w.tracks.length
        while (first && w.tracks[first - 1].tick === w.tick) first--
        for (let i = first; i < w.tracks.length; i++) tracks.push(w.tracks[i])
      }
      signal?.throwIfAborted()
      const { rows, winners } = standings(w, t => lookup.get(t.id)!.deathTick || w.tick)
      const winnerBotIds = winners.map(t => t.botId)
      report(w, winners.length ? winners.map(t => t.name).join('、') + ' 获胜' : '本局平局', winners[0]?.color)
      for (const tank of w.tanks) {
        const row = rows.find(r => r.botId === tank.botId)!
        telemetry.finishTank(tank, runners.get(tank.id)!, row.points, winners.includes(tank), mapName)
      }
      const summary = { matchIndex, mapIndex, mapName, durationTicks: w.tick, winnerBotIds,
        winnerBotId: winnerBotIds[0] ?? null, standings: rows }
      matches.push(summary)
      await saveReplay({ ...scenario, ...summary, mode, modeConfig, rules, rulesVersion, rulesDelta: environmentDelta,
        initialGrid, reports, frames, tracks, effects: w.effects, bots: w.tanks.map(t => ({
          tankId: t.id, id: t.botId, name: t.name, color: t.color, role: t.role, team: t.team, radius: t.radius,
        })) })
      liveUpdates.checkpoint?.({ matches, counters: telemetry.checkpoint() })
      liveUpdates.result?.(summary)
    } finally {
      await Promise.all([...runners.values()].map(runner => runner.stop()))
    }
  }
  return { ...environment, round, matches, lounge: [], ...telemetry.summarize(matches.length) }
}
