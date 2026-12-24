import { availableParallelism } from 'node:os'
import { makeMap, presets, squadStartPoint, startPoint } from '../src/engine/maps'
import { isSquadMode } from '../src/engine/types'
import { defaultSquadRoster } from './groupChat'
import { addStartingItems, getState, hillWon, makeWorld, mulberry32, outcome, placements, report, resultText, spawn, step, teamCount, updateZone } from '../src/engine/world'
import type { Bot, Command, Report, SandboxRules, Tank, Track, World } from '../src/engine/types'
import { roundEnvironment, roundTo, Telemetry, type Checkpoint } from './telemetry'
import type { BattleChatter, LeagueConfig, MatchSummary, ReplayData, ReplayFrame, RoundEnvironment, RoundTelemetry, SquadRoster, TileDiff } from './types'
import { WorkerRunner } from './workerPool'

function frame(w: World, tileDiffs: TileDiff[]): ReplayFrame {
  const h = w.hill
  return {
    hill: h.active ? [h.x, h.y, h.radius, h.ownerBotId, h.contested, { ...h.scores }, h.ownerTeam, { ...h.teamScores }] : undefined,
    tick: w.tick, zoneRadius: w.zone.radius, tileDiffs,
    tanks: w.tanks.map(t => [t.id, t.x, t.y, t.angle, t.turretAngle, t.hp, Number(t.shield), t.rapid, t.cooldown, t.kills,
      t.flash, t.hit, t.say, t.vx, t.vy, t.trackDistance, t.shieldRegen, t.recoil, t.speechTime]),
    bullets: w.bullets.map(b => [b.owner, b.x, b.y, b.vx, b.vy, b.bounces, b.life]),
    pickups: w.pickups.map(p => [p.type, p.x, p.y]),
  }
}

export function standings(w: World, survival: (t: Tank) => number, rules?: SandboxRules, damageDealt?: (t: Tank) => number) {
  const result = outcome(w, survival, rules, damageDealt)
  const rows = placements(w, result, damageDealt, rules).map(({ tank: t, rank, points }) => ({
    botId: t.botId, rank, points, role: t.role, team: t.team, hillScore: roundTo(t.hillScore),
    kills: t.kills, damageDealt: roundTo(damageDealt?.(t) ?? 0), hp: roundTo(t.hp), survivalTicks: survival(t),
  }))
  return { rows, winners: result.winners }
}

export interface MatchProgress { matches: MatchSummary[]; counters: Checkpoint }

interface MatchUpdates {
  squadRoster?: SquadRoster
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
  const roster = isSquadMode(mode)
    ? liveUpdates.squadRoster ?? defaultSquadRoster(mode, round, bots.map(b => b.id)) : undefined
  const seats = new Map(roster?.teams.flatMap((team, teamIndex) =>
    team.memberIds.map((id, memberIndex) => [id, { teamIndex, memberIndex, team: team.id }] as const)))
  if (roster) {
    const count = roster.teams.reduce((sum, team) => sum + team.memberIds.length, 0)
    if (roster.targetRound !== round || roster.mode !== mode || count !== bots.length || bots.some(b => !seats.has(b.id))) {
      throw new Error('战队名单与本轮模式或参赛选手不匹配')
    }
  }
  const batchSize = Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2) || 1))
  const { totalMatches, pointScale } = environment
  const matches = liveUpdates.progress?.matches ?? []
  if (liveUpdates.progress) telemetry.restore(liveUpdates.progress.counters)
  for (let n = matches.length; n < totalMatches; n++) {
    signal?.throwIfAborted()
    const matchIndex = n + 1
    liveUpdates.match?.(matchIndex)
    const mapIndex = mapIndices[n % mapIndices.length]
    const mapName = presets[mapIndex]
    // 地图与空投各用独立随机流。泰坦局不混入局号，续跑也无需回放前面的局。
    const seed = (Math.imul(round, 2654435761) ^ Math.imul(mapIndex, 40503) ^ 0x51a7b3
      ^ (mode === 'boss' ? 0 : Math.imul(matchIndex, 0x85ebca6b))) >>> 0
    const initialGrid = makeMap(mapIndex, mulberry32(seed ^ 0x9e3779b9))
    const scenario = { mapIndex, mapName, matchIndex, totalMatches, maxTicks, mutatorName, mutatorSummary }
    const w = makeWorld(initialGrid, mode, modeConfig, scenario, seed)
    w.rulesVersion = rulesVersion
    w.rulesDelta = environmentDelta
    updateZone(w, rules)
    if (rules.autoPickups) addStartingItems(w)
    const offset = (liveUpdates.completedMatches ?? (round - 1) * config.matches) + n
    const bossSeat = mode === 'boss'
      ? (liveUpdates.bossOrder?.length ? liveUpdates.bossOrder[n % liveUpdates.bossOrder.length] : offset % bots.length)
      : undefined
    for (const [i, bot] of bots.entries()) {
      const seat = seats.get(bot.id)
      const point = seat && roster ? squadStartPoint(seat.teamIndex, roster.teams.length, seat.memberIndex, n)
        : startPoint(i, bots.length, offset, bossSeat)
      if (!spawn(w, bot, rules, point, i === bossSeat, seat?.team)) throw new Error(`${mapName} 无法放置 ${bot.name}`)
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
    const runners = new Map(w.tanks.map((t, i) => [t.id, new WorkerRunner(bots[i].code, rules.timeout)]))
    try {
      let live = w.tanks
      while (w.tick < maxTicks && !hillWon(w) && (teamCount(w, rules, live) > 1 || (bots.length === 1 && live.length))) {
        signal?.throwIfAborted()
        const start = w.tick % live.length
        const states = live.map((_, i) => getState(w, live[(start + i) % live.length], rules))
        for (let i = 0; i < states.length; i += batchSize) {
          await Promise.all(states.slice(i, i + batchSize).map(async state => {
            const id = state.self.id
            commands.set(id, await runners.get(id)!.run(state))
          }))
        }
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
      const { rows, winners } = standings(w, t => lookup.get(t.id)!.deathTick || w.tick, rules,
        t => lookup.get(t.id)!.matchDamageDealt)
      const winnerBotIds = winners.map(t => t.botId)
      report(w, resultText(winners, live.length), winners[0]?.color)
      for (const tank of w.tanks) {
        const row = rows.find(r => r.botId === tank.botId)!
        telemetry.finishTank(tank, runners.get(tank.id)!, row.points, winners.includes(tank), mapName)
      }
      const summary = { matchIndex, mapIndex, mapName, durationTicks: w.tick, winnerBotIds,
        winnerBotId: winnerBotIds[0] ?? null, standings: rows }
      matches.push(summary)
      await saveReplay({ ...scenario, ...summary, roster, mode, modeConfig, rules, rulesVersion, rulesDelta: environmentDelta,
        initialGrid, reports, frames, tracks, effects: w.effects, bots: w.tanks.map(t => ({
          tankId: t.id, id: t.botId, name: t.name, color: t.color, role: t.role, team: t.team, radius: t.radius,
        })) })
      liveUpdates.checkpoint?.({ matches, counters: telemetry.checkpoint() })
      liveUpdates.result?.(summary)
    } finally {
      await Promise.all([...runners.values()].map(runner => runner.stop()))
    }
  }
  return { ...environment, round, roster, matches, lounge: [], ...telemetry.summarize(matches.length, pointScale) }
}
