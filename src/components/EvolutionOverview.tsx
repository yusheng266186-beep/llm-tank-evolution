import { useEffect, useRef, useState } from 'react'
import { Activity, ChartNoAxesCombined, Swords, TriangleAlert, Trophy } from 'lucide-react'
import type { RoundSummary, Season } from '../../server/types'
import { deltaText, isStaticPages, modeLabels, roundName } from '../league'
import { Led } from './Signal'
import { Chronicle } from './Chronicle'
import { isSquadMode } from '../engine/types'
import { roundPointPool } from '../engine/world'
import { RosterStrip } from './GroupChatRoom'
import { EliminationBadge, SeasonPodium } from './Settlement'
import type { ArchiveActions } from './AgentInspector'

const metrics = [
  ['points', '积分', '分'], ['wins', '胜场', '胜'], ['kills', '击杀', '杀'],
  ['hitRate', '命中率', '%'], ['stuckRatio', '卡墙率', '%'],
  ['ricochetHits', '折射命中', '次'], ['hillScore', '据点得分', '分'],
  ['avgSurvivalSec', '平均存活秒', '秒'], ['avgMs', '单帧耗时', 'ms'],
] as const
const percent = (n: number) => +(n * 100).toFixed(2) + '%'

interface RoundProps {
  season: Season
  round: RoundSummary
  choose: (folder: string) => void
}

// 缺席后重新出赛时另起一段，避免把中间的空白画成连续趋势。
function trendPath(points: (readonly [number, number, number])[]) {
  return points.map(([x, y, i], index) => (points[index - 1]?.[2] === i - 1 ? 'L' : 'M') + x + ',' + y).join(' ')
}

function Graph({ season, round, choose }: RoundProps) {
  const [metric, setMetric] = useState<typeof metrics[number]>(metrics[0])
  const [hover, setHover] = useState<RoundSummary>()
  const chart = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    resize.observe(chart.current!)
    return () => resize.disconnect()
  }, [])

  const [key, label, unit] = metric
  const rounds = season.rounds.filter(r => r.metrics.length)
  const active = hover ?? (round.metrics.length ? round : rounds[0])
  const values = rounds.flatMap(r => r.metrics.map(m => m[key] ?? 0))
  const max = Math.max(...values) || 1
  const step = Math.pow(10, Math.floor(Math.log10(max / 4)))
  const ceiling = Math.ceil(max / (step * 4)) * step * 4
  const format = (n: number) => unit === '%' ? percent(n) : String(+n.toFixed(6))
  const left = 67, right = 38, height = 166
  const size = width
  const gap = (size - left - right) / Math.max(1, rounds.length - 1)
  const x = (i: number) => left + gap * (rounds.length > 1 ? i : .5)
  const y = (value: number) => 15 + height * (1 - value / ceiling)

  return <section className="paper chart-panel">
    <div className="paper-heading">
      <h3><ChartNoAxesCombined/>演化曲线</h3>
      {key === 'points' && <small>每轮固定 {roundPointPool} 分池</small>}
      <div className="obs-options">
        {metrics.filter(([key]) => rounds.some(r => r.metrics[0][key] !== undefined)).map(m => <button key={m[0]} aria-pressed={metric === m} onClick={() => setMetric(m)}>{m[1]}</button>)}
      </div>
    </div>
    <div className="graph-row">
      <div className="plot" ref={chart}>
        <svg style={{ width: size }} height={216} aria-label={label + '随轮次变化'} onMouseLeave={() => setHover(undefined)}>
          {[0, 1, 2, 3, 4].map(i => {
            const value = ceiling * i / 4
            return <g key={i}>
              <line x1={left - 8} y1={y(value)} x2={size - 15} y2={y(value)} stroke="#2e3c4a" strokeDasharray="3 4"/>
              <text x={left - 16} y={y(value) + 4} textAnchor="end">{format(value)}</text>
            </g>
          })}
          <line x1={x(rounds.indexOf(active))} x2={x(rounds.indexOf(active))} y1={8} y2={190}
            stroke="#627689" strokeDasharray="4 4"/>
          {season.config.competitors.map(bot => {
            const points = rounds.flatMap((r, i) => {
              const value = r.metrics.find(m => m.botId === bot.id)?.[key]
              return value === undefined ? [] : [[x(i), y(value), i] as const]
            })
            return <g key={bot.id} stroke={bot.color}>
              <path d={trendPath(points)} strokeWidth={1.6} fill="none" strokeLinejoin="round"/>
              {points.map(([cx, cy, i]) => <circle key={i} cx={cx} cy={cy} r={rounds[i] === active ? 5 : 3.5}
                fill={rounds[i] === active ? bot.color : '#0e1217'} strokeWidth={2}/>)}
            </g>
          })}
          {rounds.map((r, i) => <g key={r.folder} className="round-point" role="button" tabIndex={0}
            onMouseEnter={() => setHover(r)} onFocus={() => setHover(r)} onBlur={() => setHover(undefined)}
            onClick={() => choose(r.folder)} onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(r.folder) }
            }}>
            <text x={x(i)} y={205} textAnchor="middle" className={active === r ? 'active' : ''}>{roundName(r)}</text>
            <rect x={x(i) - gap / 2} width={gap} height={216} fill="transparent"/>
          </g>)}
        </svg>
      </div>
      <div className="graph-values">
        <strong>{roundName(active)} · {label}</strong>
        {season.config.competitors.map(bot => {
          const record = active.metrics.find(m => m.botId === bot.id)
          const value = record?.[key]
          return <div key={bot.id}>
            <i className="swatch-dot" style={{ background: bot.color }}/><span title={bot.name}>{bot.name}</span><EliminationBadge season={season} id={bot.id}/>
            <b>{!record ? '缺席' : value === undefined ? '未记录' : format(value) + (unit !== '%' ? ' ' + unit : '')}</b>
          </div>
        })}
      </div>
    </div>
  </section>
}

function Standings({ season, round }: Omit<RoundProps, 'choose'>) {
  const previous = season.rounds[season.rounds.indexOf(round) - 1]
  const hill = round.mode === 'koth' || isSquadMode(round.mode)
  const columns = ['排名', '选手', '积分', '胜/杀/死', '命中率', '折射命中/伤害',
    ...(hill ? ['据点分/占领秒'] : []),
    ...(round.mode === 'boss' ? ['泰坦局/胜/杀', '联军局/胜/杀'] : []),
    '卡墙率', '隔墙空射率', '超时/报错', '积分较上轮']
  return <section className="paper standings">
    <div className="paper-heading">
      <h3><Trophy/>本轮战绩</h3>
      <small>每轮固定 {roundPointPool} 分池 · {roundName(round)} · {round.playedVersion ? '参赛 v' + round.playedVersion : '当前脚本'} · {round.matches.length} 局</small>
    </div>
    <div className="table-scroll">
      <table>
        <thead><tr>{columns.map(title => <th key={title}>{title}</th>)}</tr></thead>
        <tbody>{round.metrics.map(m => {
          const bot = season.config.competitors.find(c => c.id === m.botId)!
          const last = previous?.metrics.find(item => item.botId === m.botId)
          const delta = last && +(m.points - last.points).toFixed(4)
          const cells = [
            m.rank, <><i className="swatch-dot" style={{ background: bot.color }}/>{bot.name}<EliminationBadge season={season} id={bot.id}/></>,
            <><b title={m.rawPoints === undefined ? undefined : '原始分 ' + m.rawPoints}>{m.points}</b><Led value={m.points} max={round.metrics[0].points}/></>,
            [m.wins, m.kills, m.deaths].join(' / '), percent(m.hitRate),
            m.ricochetHits === undefined ? '—' : m.ricochetHits + ' / ' + m.ricochetDamage,
          ]
          if (hill) cells.push(m.hillScore + ' / ' + m.hillSec)
          if (round.mode === 'boss') {
            const roles = m.roleStats
            cells.push([roles.bossMatches, roles.bossWins, roles.bossKills].join(' / '),
              [roles.hunterMatches, roles.hunterWins, roles.hunterKills].join(' / '))
          }
          cells.push(percent(m.stuckRatio), percent(m.blockedShotRatio),
            <span title={m.errors.join('\n')}>{m.timeouts} / {m.errors.length}</span>,
            <span className={!delta ? '' : delta > 0 ? 'gain' : 'loss'}>
              {delta === undefined ? '首次实战' : delta > 0 ? '↑ ' + delta : delta < 0 ? '↓ ' + -delta : '持平'}
            </span>)
          return <tr key={m.botId}>
            {cells.map((cell, i) => <td key={columns[i]} data-label={columns[i]}>{cell}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
  </section>
}

function Matrix({ season, round }: Omit<RoundProps, 'choose'>) {
  const bots = season.config.competitors.filter(b => round.metrics.some(m => m.botId === b.id))
  const [focus, setFocus] = useState(bots[0].id)
  return <section className="paper standings matrix">
    <div className="paper-heading">
      <h3><Swords/>两两交手矩阵</h3>
      <select className="duel-picker" value={focus} aria-label="查看选手交手记录" onChange={e => setFocus(e.target.value)}>
        {bots.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <small>行对列 · 击杀 / 阵亡 · 造成伤害 / 承受伤害</small>
    </div>
    <div className="table-scroll"><table>
      <thead><tr><th>选手</th>{bots.map((c,i) => <th key={c.id} title={c.name}>
        <i className="swatch-dot" style={{ background: c.color }}/>{String(i+1).padStart(2,'0')}</th>)}</tr></thead>
      <tbody>{bots.map((a,i) => {
        const duels = round.metrics.find(m => m.botId === a.id)!.headToHead
        return <tr key={a.id} data-focus={a.id === focus}>
          <td><i className="swatch-dot" style={{ background: a.color }}/>{String(i+1).padStart(2,'0')} {a.name}</td>
          {bots.map(b => {
            const d = duels[b.id]
            return <td key={b.id} data-label={b.name} title={a.name + ' → ' + b.name}>{d ? <>
              <b className={d.kills > d.deaths ? 'gain' : d.kills < d.deaths ? 'loss' : ''}>{d.kills} / {d.deaths}</b>
              <small>{d.damageDealt} / {d.damageTaken}</small>
            </> : '—'}</td>
          })}
        </tr>
      })}</tbody>
    </table></div>
  </section>
}

function CapabilityMatrix({ season }: { season: Season }) {
  const [focus, setFocus] = useState<string>('')
  const rounds = season.rounds.filter(r => r.metrics.length > 0)
  if (!rounds.length) return null
  const first = rounds[0], last = rounds[rounds.length - 1]
  const dims: { key: string; title: string; unit: string; value: (m: RoundSummary['metrics'][number]) => number; ceiling?: number }[] = [
    { key: 'points', title: '作战积分', unit: '分', value: m => m.points },
    { key: 'hitRate', title: '弹道命中率', unit: '%', value: m => +(m.hitRate * 100).toFixed(1), ceiling: 100 },
    { key: 'avoidStuck', title: '避障无卡墙率', unit: '%', value: m => +((1 - m.stuckRatio) * 100).toFixed(1), ceiling: 100 },
    { key: 'clearShot', title: '射线非空射率', unit: '%', value: m => +((1 - m.blockedShotRatio) * 100).toFixed(1), ceiling: 100 },
    { key: 'survival', title: '平均存活秒', unit: '秒', value: m => m.avgSurvivalSec },
  ]
  const bots = season.config.competitors
  const progress = bots.flatMap(bot => {
    const f = first.metrics.find(m => m.botId === bot.id)
    const l = last.metrics.find(m => m.botId === bot.id)
    if (!f || !l) return []
    return [{
      bot, rankDelta: f.rank - l.rank,
      pointsDelta: +(l.points - f.points).toFixed(1),
      hitDelta: +((l.hitRate - f.hitRate) * 100).toFixed(1),
      avoidDelta: +((f.stuckRatio - l.stuckRatio) * 100).toFixed(1),
    }]
  }).sort((a, b) => b.pointsDelta - a.pointsDelta || b.rankDelta - a.rankDelta)

  return <section className="paper capability-panel">
    <div className="paper-heading">
      <h3><Activity/>多维能力定期迭代图</h3>
      <small>对比各轮次（R{first.round} → R{last.round}）五大核心工程能力演化 · 点击选手聚焦追踪</small>
    </div>
    <div className="cap-filter">
      <button aria-pressed={!focus} onClick={() => setFocus('')}>全部 {bots.length} 位总师</button>
      {bots.map(bot => <button key={bot.id} aria-pressed={focus === bot.id}
        onClick={() => setFocus(cur => cur === bot.id ? '' : bot.id)}>
        <i className="swatch-dot" style={{ background: bot.color }}/>{bot.name}<EliminationBadge season={season} id={bot.id}/>
      </button>)}
    </div>
    <div className="cap-grid">
      {dims.map(dim => {
        const vals = rounds.flatMap(r => r.metrics.map(m => dim.value(m)))
        const ceil = dim.ceiling ?? Math.max(10, Math.ceil((Math.max(...vals, 1) * 1.15) / 5) * 5)
        const w = 280, h = 132, l = 34, rPad = 14, top = 14, botPad = 24
        const gw = w - l - rPad, gh = h - top - botPad
        const px = (i: number) => l + (rounds.length > 1 ? (gw * i) / (rounds.length - 1) : gw / 2)
        const py = (v: number) => top + gh * (1 - Math.min(ceil, Math.max(0, v)) / (ceil || 1))
        return <div className="cap-card" key={dim.key}>
          <div className="cap-card-head">
            <strong>{dim.title}{dim.key === 'points' && <small> · 每轮固定 {roundPointPool} 分池</small>}</strong>
            <span>0–{ceil}{dim.unit}</span>
          </div>
          <svg viewBox={`0 0 ${w} ${h}`} className="cap-svg" aria-label={dim.title + '定期迭代图'}>
            {[0, 0.5, 1].map(ratio => {
              const yPos = top + gh * (1 - ratio)
              return <g key={ratio}>
                <line x1={l} y1={yPos} x2={w - rPad} y2={yPos} stroke="#1f2c38" strokeDasharray="2 3"/>
                <text x={l - 5} y={yPos + 3} textAnchor="end">{Math.round(ceil * ratio)}</text>
              </g>
            })}
            {rounds.map((rd, i) => <text key={rd.folder} x={px(i)} y={h - 6} textAnchor="middle">R{rd.round}</text>)}
            {bots.map(bot => {
              const active = !focus || focus === bot.id
              const pts = rounds.flatMap((rd, i) => {
                const m = rd.metrics.find(item => item.botId === bot.id)
                return m ? [[px(i), py(dim.value(m)), i] as const] : []
              })
              return <g key={bot.id} opacity={active ? (focus ? 1 : 0.85) : 0.14}>
                <path fill="none" stroke={bot.color} strokeWidth={focus === bot.id ? 2.6 : 1.5}
                  d={trendPath(pts)}/>
                {pts.map(([cx, cy, i]) => <circle key={i} cx={cx} cy={cy} r={focus === bot.id ? 3.5 : 2.2} fill={bot.color}/>)}
              </g>
            })}
          </svg>
        </div>
      })}
    </div>
    {rounds.length >= 2 && <div className="cap-delta-bar">
      <strong>持续进化斜率（R{first.round} → R{last.round} 净进步）</strong>
      <div className="cap-delta-list">
        {progress.slice(0, 6).map(p => <button key={p.bot.id} className="cap-delta-chip" aria-pressed={focus === p.bot.id}
          onClick={() => setFocus(cur => cur === p.bot.id ? '' : p.bot.id)}>
          <i className="swatch-dot" style={{ background: p.bot.color }}/>
          <span>{p.bot.name}</span>
          <b className={p.pointsDelta >= 0 ? 'gain' : 'loss'}>{p.pointsDelta >= 0 ? '+' : ''}{p.pointsDelta}分</b>
          <em>命中{p.hitDelta >= 0 ? '+' : ''}{p.hitDelta}% · 避障{p.avoidDelta >= 0 ? '+' : ''}{p.avoidDelta}%</em>
        </button>)}
      </div>
    </div>}
  </section>
}

export function EvolutionOverview({ copy, deploy, chronicle, ...props }: RoundProps & ArchiveActions & { chronicle: string }) {
  const { season, round } = props
  return <div className="overview">
    <div className="round-environment">
      <strong>{modeLabels[round.mode ?? 'ffa']} · 规则 v{round.rulesVersion ?? 1}</strong>
      {round.mutatorName && <b>{round.mutatorName} · {round.mutatorSummary}</b>}
      {!!round.environmentDelta?.length && <span><TriangleAlert/>本轮参数变更 · {deltaText(round.environmentDelta)}</span>}
    </div>
    {round.roster && <RosterStrip roster={round.roster} competitors={season.config.competitors}/>}
    {season.rounds.some(r => r.metrics.length > 0) && <SeasonPodium season={season} deploy={isStaticPages ? deploy : undefined}/>}
    {season.rounds.some(r => r.metrics.length > 0) && <CapabilityMatrix season={season}/>}
    {season.rounds.some(r => r.metrics.length > 0) && <Graph {...props}/>}
    {round.metrics.length ? <Standings season={season} round={round}/> :
      <p className="paper obs-message">第 0 轮仅归档初始脚本，尚无战绩。可在「思维与代码 Diff 透视」查看起跑策略。</p>}
    {round.metrics[0]?.headToHead && <Matrix key={round.folder} season={season} round={round}/>}
    <Chronicle id={season.id} folder={round.folder} copy={copy} readOnlyText={isStaticPages ? chronicle : undefined}/>
  </div>
}
