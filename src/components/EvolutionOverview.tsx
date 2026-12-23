import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChartNoAxesCombined, ClipboardCopy, Trophy } from 'lucide-react'
import type { RoundSummary, Season } from '../../server/types'
import { roundName } from '../league'
import { Markdown } from './ArchiveText'
import type { Copy } from './TopBar'

const metrics = [
  ['points', '积分', '分'], ['wins', '胜场', '胜'], ['kills', '击杀', '杀'],
  ['hitRate', '命中率', '%'], ['stuckRatio', '卡墙率', '%'],
  ['avgSurvivalSec', '平均存活秒', '秒'], ['avgMs', '单帧耗时', 'ms'],
] as const
const percent = (n: number) => +(n * 100).toFixed(2) + '%'

interface RoundProps {
  season: Season
  round: RoundSummary
  choose: (folder: string) => void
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
  const values = rounds.flatMap(r => r.metrics.map(m => m[key]))
  const max = Math.max(...values) || 1
  const step = Math.pow(10, Math.floor(Math.log10(max / 4)))
  const ceiling = Math.ceil(max / (step * 4)) * step * 4
  const format = (n: number) => unit === '%' ? percent(n) : String(+n.toFixed(6))
  const left = 67, right = 38, height = 166
  const size = Math.max(width, left + right + (rounds.length - 1) * 86)
  const gap = (size - left - right) / Math.max(1, rounds.length - 1)
  const x = (i: number) => left + gap * (rounds.length > 1 ? i : .5)
  const y = (value: number) => 15 + height * (1 - value / ceiling)

  return <section className="paper chart-panel">
    <div className="paper-heading">
      <h3><ChartNoAxesCombined/>演化曲线</h3>
      <div className="obs-options">
        {metrics.map(m => <button key={m[0]} aria-pressed={metric === m} onClick={() => setMetric(m)}>{m[1]}</button>)}
      </div>
    </div>
    <div className="graph-row">
      <div className="plot" ref={chart}>
        <svg style={{ width: size }} height={216} aria-label={label + '随轮次变化'} onMouseLeave={() => setHover(undefined)}>
          {[0, 1, 2, 3, 4].map(i => {
            const value = ceiling * i / 4
            return <g key={i}>
              <line x1={left - 8} y1={y(value)} x2={size - 15} y2={y(value)} stroke="#d9d3c6" strokeDasharray="3 4"/>
              <text x={left - 16} y={y(value) + 4} textAnchor="end">{format(value)}</text>
            </g>
          })}
          <line x1={x(rounds.indexOf(active))} x2={x(rounds.indexOf(active))} y1={8} y2={190}
            stroke="#b7ad98" strokeDasharray="4 4"/>
          {season.config.competitors.map(bot => {
            const points = rounds.map((r, i) => [x(i), y(r.metrics.find(m => m.botId === bot.id)![key])])
            return <g key={bot.id} stroke={bot.color}>
              <polyline points={points.join(' ')} strokeWidth={2.5} fill="none" strokeLinejoin="round"/>
              {points.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={rounds[i] === active ? 5 : 3.5}
                fill={rounds[i] === active ? bot.color : '#faf8f2'} strokeWidth={2}/>)}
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
          const value = active.metrics.find(m => m.botId === bot.id)![key]
          return <div key={bot.id}>
            <i className="swatch-dot" style={{ background: bot.color }}/><span>{bot.name}</span>
            <b>{format(value)}{unit !== '%' && ' ' + unit}</b>
          </div>
        })}
      </div>
    </div>
  </section>
}

function Standings({ season, round }: Omit<RoundProps, 'choose'>) {
  const previous = season.rounds[season.rounds.indexOf(round) - 1]
  return <section className="paper standings">
    <div className="paper-heading">
      <h3><Trophy/>本轮战绩</h3>
      <small>{roundName(round)} · {round.playedVersion ? '参赛 v' + round.playedVersion : '当前脚本'} · {round.matches.length} 局</small>
    </div>
    <div className="table-scroll">
      <table>
        <thead><tr>{['排名', '选手', '积分', '胜 / 杀 / 死', '命中率', '卡墙率', '隔墙空射率', '超时 / 报错', '积分较上轮'].map(t =>
          <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{round.metrics.map(m => {
          const bot = season.config.competitors.find(c => c.id === m.botId)!
          const last = previous?.metrics.find(item => item.botId === m.botId)
          const delta = last && +(m.points - last.points).toFixed(4)
          return <tr key={m.botId}>
            <td>{m.rank}</td>
            <td><i className="swatch-dot" style={{ background: bot.color }}/>{bot.name}</td>
            <td><b>{m.points}</b></td><td>{m.wins} / {m.kills} / {m.deaths}</td>
            <td>{percent(m.hitRate)}</td><td>{percent(m.stuckRatio)}</td><td>{percent(m.blockedShotRatio)}</td>
            <td title={m.errors.join('\n')}>{m.timeouts} / {m.errors.length}</td>
            <td className={!delta ? '' : delta > 0 ? 'gain' : 'loss'}>
              {delta === undefined ? '首次实战' : delta > 0 ? '↑ ' + delta : delta < 0 ? '↓ ' + -delta : '持平'}
            </td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </section>
}

interface Props extends RoundProps { chronicle: string; copy: Copy }

export function EvolutionOverview({ chronicle, copy, ...props }: Props) {
  const { season, round } = props
  const [intro, ...sections] = chronicle.split(/^##\s+/m)
  return <div className="overview">
    {season.rounds.some(r => r.metrics.length > 0) && <Graph {...props}/>}
    {round.metrics.length ? <Standings season={season} round={round}/> :
      <p className="paper obs-message">第 0 轮仅归档初始脚本，尚无战绩。可在「思维与代码 Diff 透视」查看起跑策略。</p>}
    <section className="paper chronicle">
      <div className="paper-heading">
        <h3><BookOpen/>观察者实录</h3>
        <button className="outline" onClick={() => copy(chronicle, 'chronicle')}><ClipboardCopy/>复制实录全文</button>
      </div>
      <Markdown text={intro}/>
      {sections.map((section, i) => {
        const [heading, ...body] = section.split('\n')
        const title = heading.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        return <details key={round.folder + i} open={heading.includes('(' + round.folder + '/')}>
          <summary>{title}</summary><Markdown text={body.join('\n')}/>
        </details>
      })}
    </section>
  </div>
}
