import { useState } from 'react'
import {
  Award, Crown, Flame, Medal, Pause, Play, Rocket, RotateCcw, Shield, Skull, Swords, Target, Trash2, Trophy, X,
} from 'lucide-react'
import type { AgentArchive, Season } from '../../server/types'
import { archivePath, useArchive } from '../league'
import type { ArchiveActions } from './AgentInspector'
import { type CareerRecord, type Game, tierOf } from '../game'
import { roundPointPool } from '../engine/world'
import { Portrait } from './BotDrawer'
import { Led } from './Signal'

const pct = (hits: number, shots: number) => shots ? Math.round((hits / shots) * 100) + '%' : '—'

interface MatchProps {
  game: Game
  refresh: () => void
  openLeaderboard: () => void
}

export function MatchSettlementOverlay({ game, refresh, openLeaderboard }: MatchProps) {
  const s = game.settlement
  if (!s || game.series) return null
  const mvp = s.winners[0] ?? s.rows[0]
  const countdown = Math.max(0, Math.ceil(game.autoNext / 1000))
  const progress = game.holdResult ? 0 : Math.min(100, Math.max(0, (game.autoNext / 5500) * 100))
  const maxPts = Math.max(1, ...s.rows.map(r => r.points))

  return <div className="settlement-backdrop" role="dialog" aria-label="本局战绩结算">
    <section className="settlement-card">
      <header className="settlement-head">
        <div>
          <span className="settlement-kicker">MATCH SETTLEMENT · 战局结算</span>
          <h2><Trophy/>{s.title}</h2>
          <p>{s.subtitle}</p>
        </div>
        <div className="settlement-actions">
          <button className="outline" onClick={openLeaderboard}><Medal/>段位榜</button>
          {!game.holdResult && <button className="outline" onClick={() => { game.holdSettlement(); refresh() }}><Pause/>停留细看</button>}
          <button className="primary" onClick={() => { game.nextRound(); refresh() }}><Play fill="currentColor"/>立即下局</button>
        </div>
      </header>

      <div className="settlement-body">
        {mvp && <aside className="mvp-panel" style={{ '--accent': mvp.color } as React.CSSProperties}>
          <div className="mvp-badge">
            <Crown/><span>{s.winners.length > 1 ? '联军核心 MVP' : s.winners.length ? '本局冠军 MVP' : '平局 · 名次领先'}</span>
            {mvp.badge && <b>{mvp.badge}</b>}
          </div>
          <div className="mvp-portrait">
            <Portrait color={mvp.color} boss={mvp.role === 'boss'}/>
          </div>
          <h3><i style={{ background: mvp.color }}/>{mvp.name}</h3>
          <div className="mvp-kpis">
            <div><span>击杀</span><strong>{mvp.kills}</strong></div>
            <div><span>输出伤害</span><strong>{mvp.damage}</strong></div>
            <div><span>命中率</span><strong>{pct(mvp.hits, mvp.shots)}</strong></div>
            <div><span>本局积分</span><strong>+{mvp.points}</strong></div>
          </div>
          {!!s.honors.length && <div className="honor-strip">
            {s.honors.map(h => <div className="honor-chip" key={h.label}>
              <span className="honor-label"><Award/>{h.label}</span>
              <span className="honor-who"><i style={{ background: h.color }}/>{h.name}</span>
              <b>{h.value}</b>
            </div>)}
          </div>}
        </aside>}

        <div className="settlement-table-wrap">
          <table className="settlement-table">
            <thead>
              <tr>
                <th>#</th>
                <th>战车</th>
                <th>状态 / 装甲</th>
                <th>击杀</th>
                <th>伤害</th>
                <th>命中</th>
                {s.mode === 'koth' && <th>据点</th>}
                <th>积分</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.map(r => <tr key={r.botId} className={r.won ? 'winner-row' : ''}>
                <td className="rank-cell">{String(r.rank).padStart(2, '0')}</td>
                <td className="name-cell"><div className="cell-flex">
                  <i style={{ background: r.color }}/>
                  <span>{r.name}</span>
                  {r.role === 'boss' && <b className="tag-boss">泰坦</b>}
                  {r.badge && <b className="tag-honor">{r.badge}</b>}
                </div></td>
                <td className="led-cell"><div className="cell-flex">
                  <Led value={r.hp} max={r.maxHp}/>
                  <span>{r.hp > 0 ? `${r.hp}/${r.maxHp}` : `阵亡 ${r.survivalSec}s`}</span>
                </div></td>
                <td><b>{r.kills}</b></td>
                <td>{r.damage}</td>
                <td>{pct(r.hits, r.shots)}</td>
                {s.mode === 'koth' && <td><b>{r.hillScore}</b></td>}
                <td className="pts-cell">
                  <b>+{r.points}</b>
                  <span className="pts-bar" style={{ width: Math.round((r.points / maxPts) * 100) + '%', background: r.color }}/>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>

      <footer className="settlement-foot">
        {game.holdResult
          ? <span>已暂停自动切局，可细看战报或点击「立即下局」继续。</span>
          : <>
            <span>{countdown} 秒后自动开始下一局</span>
            <div className="countdown-track"><i style={{ width: progress + '%' }}/></div>
          </>}
      </footer>
    </section>
  </div>
}

export function EliminationBadge({ season, id }: { season: Season; id: string }) {
  const record = season.eliminated?.find(e => e.botId === id)
  return record ? <span className="unit-badge" title={record.reason}>R{record.afterRound} 淘汰</span> : null
}

interface PodiumEntry {
  id: string
  name: string
  color: string
  points: number
  wins: number
  kills: number
  damage?: number
  hitRate?: string
  tier: ReturnType<typeof tierOf>
}

function PodiumStage({ entries, season }: { entries: PodiumEntry[]; season?: Season }) {
  // 视觉阶梯顺序：2（银）- 1（金）- 3（铜）
  const slots = [
    { pos: 2, cls: 'silver', label: 'RUNNER-UP · 亚军', item: entries[1] },
    { pos: 1, cls: 'gold', label: 'CHAMPION · 冠军', item: entries[0] },
    { pos: 3, cls: 'bronze', label: 'THIRD · 季军', item: entries[2] },
  ].filter(s => s.item)

  return <div className="podium-stage">
    {slots.map(({ pos, cls, label, item }) => <div key={item!.id} className={'podium-slot ' + cls} style={{ '--accent': item!.color } as React.CSSProperties}>
      <div className="podium-crown">
        {pos === 1 ? <Crown/> : <Medal/>}
        <span>{label}</span>
      </div>
      <div className="podium-avatar"><Portrait color={item!.color}/></div>
      <h4><i style={{ background: item!.color }}/>{item!.name}{season && <EliminationBadge season={season} id={item!.id}/>}</h4>
      <span className={'tier-badge ' + item!.tier.cls}>{item!.tier.code} · {item!.tier.label}</span>
      <div className="podium-pedestal">
        <strong className="pedestal-rank">0{pos}</strong>
        <div className="pedestal-stats">
          <b>{item!.points} 分</b>
          <span>{item!.wins} 胜 · {item!.kills} 杀{item!.hitRate ? ' · ' + item!.hitRate : ''}</span>
        </div>
      </div>
    </div>)}
  </div>
}

export function SeriesPodiumOverlay({ game, refresh }: { game: Game; refresh: () => void }) {
  const series = game.series
  if (!series || game.batch) return null
  const ranked = [...series.scores]
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills || b.damage - a.damage)
  const entries: PodiumEntry[] = ranked.map(s => ({
    id: s.bot.id, name: s.bot.name, color: s.bot.color,
    points: s.points, wins: s.wins, kills: s.kills, damage: s.damage,
    hitRate: pct(s.hits, s.shots),
    tier: tierOf({ matches: 5, wins: s.wins, kills: s.kills, deaths: Math.max(0, 5 - s.wins), points: s.points, damage: s.damage }),
  }))

  return <div className="settlement-backdrop" role="dialog" aria-label="5 局锦标赛终局领奖台">
    <section className="settlement-card podium-card">
      <header className="settlement-head">
        <div>
          <span className="settlement-kicker">CHAMPIONSHIP PODIUM · 5 局测分终局</span>
          <h2><Trophy/>锦标赛荣耀领奖台</h2>
          <p>共 5 局轮换出生点 · {game.mode === 'boss' ? '阵营胜利分' : '名次分'} + 击杀分 + 伤害分</p>
        </div>
        <div className="settlement-actions">
          <button className="primary" onClick={() => { game.startSeries(); refresh() }}><RotateCcw/>再来 5 局</button>
          <button className="outline" onClick={() => { game.stopSeries(); refresh() }}><X/>关闭</button>
        </div>
      </header>
      <PodiumStage entries={entries}/>
      <div className="settlement-table-wrap compact">
        <table className="settlement-table">
          <thead>
            <tr><th>#</th><th>选手</th><th>段位</th><th>总积分</th><th>胜场</th><th>总击杀</th><th>总伤害</th><th>命中率</th></tr>
          </thead>
          <tbody>
            {entries.map((e, i) => <tr key={e.id} className={i === 0 ? 'winner-row' : ''}>
              <td className="rank-cell">{String(i + 1).padStart(2, '0')}</td>
              <td className="name-cell"><div className="cell-flex"><i style={{ background: e.color }}/><span>{e.name}</span></div></td>
              <td><span className={'tier-badge ' + e.tier.cls}>{e.tier.code}</span></td>
              <td><b>{e.points}</b></td>
              <td>{e.wins} / 5</td>
              <td>{e.kills}</td>
              <td>{e.damage}</td>
              <td>{e.hitRate}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>
  </div>
}

type SortKey = 'rating' | 'points' | 'winRate' | 'kills' | 'damage' | 'accuracy'
const sortTabs: [SortKey, string][] = [
  ['rating', '综合战力'], ['points', '总积分'], ['winRate', '胜率'], ['kills', '击杀'], ['damage', '输出伤害'], ['accuracy', '命中率'],
]

export function LeaderboardModal({ game, refresh, close }: { game: Game; refresh: () => void; close: () => void }) {
  const [sort, setSort] = useState<SortKey>('rating')
  const [confirmClear, setConfirmClear] = useState(false)

  // 合并当前车库里尚未出战的选手，确保 4/12 车都能在榜上看见
  const map = new Map<string, CareerRecord>(Object.entries(game.career))
  for (const bot of [...game.bots, ...(game.player.enabled ? [game.player] : [])]) {
    if (!map.has(bot.id)) {
      map.set(bot.id, {
        botId: bot.id, name: bot.name, color: bot.color,
        matches: 0, wins: 0, kills: 0, deaths: 0, shots: 0, hits: 0, ricochetHits: 0, damage: 0, points: 0, streak: 0, bestStreak: 0,
      })
    }
  }
  const rows = [...map.values()].map(r => {
    const tier = tierOf(r)
    const winRate = r.matches ? r.wins / r.matches : 0
    const accuracy = r.shots ? r.hits / r.shots : 0
    return { ...r, tier, winRate, accuracy }
  })
  rows.sort((a, b) => {
    switch (sort) {
      case 'points': return b.points - a.points || b.wins - a.wins
      case 'winRate': return b.winRate - a.winRate || b.wins - a.wins
      case 'kills': return b.kills - a.kills || b.damage - a.damage
      case 'damage': return b.damage - a.damage || b.kills - a.kills
      case 'accuracy': return b.accuracy - a.accuracy || b.hits - a.hits
      default: return b.tier.rating - a.tier.rating || b.points - a.points || b.wins - a.wins
    }
  })
  const champion = rows.find(r => r.matches > 0)

  return <div className="settlement-backdrop" role="dialog" aria-label="竞技段位排行榜" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <section className="settlement-card leaderboard-card" data-popup>
      <header className="settlement-head">
        <div>
          <span className="settlement-kicker">HALL OF FAME · 竞技段位排行榜</span>
          <h2><Trophy/>黑石竞技场荣耀榜</h2>
          <p>跨对局自动累积战绩 · 按胜率、场均得分与 K/D 实时评定 S+ 至 C 级段位</p>
        </div>
        <div className="settlement-actions">
          {confirmClear ? <>
            <button className="outline" onClick={() => setConfirmClear(false)}>取消</button>
            <button className="danger" onClick={() => { game.resetCareer(); setConfirmClear(false); refresh() }}><Trash2/>确认清空</button>
          </> : <button className="outline" onClick={() => setConfirmClear(true)}><Trash2/>重置生涯</button>}
          <button className="icon" aria-label="关闭排行榜" onClick={close}><X/></button>
        </div>
      </header>

      {champion && <div className="champ-banner" style={{ '--accent': champion.color } as React.CSSProperties}>
        <div className="champ-avatar"><Portrait color={champion.color}/></div>
        <div className="champ-meta">
          <span className="champ-tag"><Crown/>当前卫冕榜首</span>
          <h3><i style={{ background: champion.color }}/>{champion.name}</h3>
          <div className="champ-pills">
            <span className={'tier-badge ' + champion.tier.cls}>{champion.tier.code} · {champion.tier.label}</span>
            <span><Swords/>{champion.wins} 胜 / {champion.matches} 局 ({Math.round(champion.winRate * 100)}%)</span>
            <span><Skull/>{champion.kills} 杀 / {champion.deaths} 亡</span>
            <span><Target/>{pct(champion.hits, champion.shots)} 命中</span>
            {champion.bestStreak >= 2 && <span><Flame/>最高 {champion.bestStreak} 连胜</span>}
          </div>
        </div>
        <div className="champ-score">
          <span>综合战力</span>
          <strong>{champion.tier.rating}</strong>
        </div>
      </div>}

      <div className="lb-toolbar">
        <div className="obs-options">
          {sortTabs.map(([key, label]) => <button key={key} aria-pressed={sort === key} onClick={() => setSort(key)}>{label}</button>)}
        </div>
        <small>共收录 {rows.length} 辆战车 · 已完赛 {rows.filter(r => r.matches > 0).length} 辆</small>
      </div>

      <div className="settlement-table-wrap">
        <table className="settlement-table">
          <thead>
            <tr>
              <th>#</th><th>战车</th><th>段位</th><th>战力指数</th><th>胜 / 局 (胜率)</th>
              <th>击杀 / 阵亡</th><th>总伤害</th><th>命中率</th><th>折射</th><th>连胜</th><th>总积分</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.botId} className={i === 0 && r.matches > 0 ? 'winner-row' : ''}>
              <td className="rank-cell">{String(i + 1).padStart(2, '0')}</td>
              <td className="name-cell"><div className="cell-flex"><i style={{ background: r.color }}/><span>{r.name}</span></div></td>
              <td><span className={'tier-badge ' + r.tier.cls}>{r.tier.code}</span></td>
              <td className="led-cell"><div className="cell-flex"><Led value={r.tier.rating} max={100}/><span>{r.tier.rating}</span></div></td>
              <td>{r.wins} / {r.matches} <em>({r.matches ? Math.round(r.winRate * 100) + '%' : '—'})</em></td>
              <td><b>{r.kills}</b> / {r.deaths}</td>
              <td>{r.damage}</td>
              <td>{pct(r.hits, r.shots)}</td>
              <td>{r.ricochetHits}</td>
              <td>{r.bestStreak > 0 ? <span className="streak-val"><Flame/>{r.bestStreak}</span> : '—'}</td>
              <td><b>{r.points}</b></td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>
  </div>
}

// 进化观测台顶部嵌入式赛季全季三强领奖台
export function SeasonPodium({ season, deploy }: { season: Season; deploy?: ArchiveActions['deploy'] }) {
  const played = season.rounds.filter(r => r.metrics.length > 0)
  const totals = season.config.competitors.filter(bot => played.some(r => r.metrics.some(m => m.botId === bot.id))).map(bot => {
    let points = 0, wins = 0, kills = 0, deaths = 0, shots = 0, hits = 0, damage = 0, matches = 0
    for (const r of played) {
      const m = r.metrics.find(item => item.botId === bot.id)
      if (!m) continue
      points += m.points
      wins += m.wins
      kills += m.kills
      deaths += m.deaths
      shots += m.shotsFired
      hits += m.shotsHit
      damage += m.damageDealt
      matches += r.matches.length
    }
    const tier = tierOf({ matches, wins, kills, deaths, points, damage })
    return {
      id: bot.id, name: bot.name, color: bot.color,
      points: Number(points.toFixed(4)), wins, kills, damage: Math.round(damage),
      hitRate: pct(hits, shots), tier,
    }
  }).sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)

  const final = played.at(-1)
  const champion = totals[0]
  const script = useArchive<AgentArchive>(deploy && final?.phase === 'verification'
    ? archivePath(season.id, final.folder, 'agent', { agent: champion.id }) : '')
  if (!final) return null
  return <section className="paper season-podium-panel">
    <div className="paper-heading">
      <h3><Shield/>{season.finishedAt ? '赛季总冠军领奖台' : '当前赛季总榜领跑三强'}</h3>
      <small>每轮固定 {roundPointPool} 分池 · 累计 {played.length} 个实战阶段 · 共 {played.reduce((s, r) => s + r.matches.length, 0)} 局总积分</small>
      {deploy && final.phase === 'verification' && <button className="primary" disabled={!script.data}
        onClick={() => deploy({ name: champion.name + ' v' + final.playedVersion, color: champion.color, code: script.data!.botCode })}>
        <Rocket/>试玩冠军脚本
      </button>}
      {script.error && <small role="alert">{script.error}</small>}
    </div>
    <PodiumStage entries={totals} season={season}/>
  </section>
}
