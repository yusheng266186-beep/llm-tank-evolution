import { useState } from 'react'
import { ClipboardCopy, MessagesSquare, NotebookPen, Rocket } from 'lucide-react'
import type { AgentArchive, Competitor, RoundSummary, Season } from '../../server/types'
import type { Bot } from '../engine/types'
import { archivePath, isStaticPages, thinkingLabel, useArchive } from '../league'
import { Markdown, Patch, RawEvents } from './ArchiveText'
import { Signal, timestamp } from './Signal'
import { Switch, type Copy } from './TopBar'

export interface ArchiveActions {
  copy: Copy
  deploy: (bot: Pick<Bot, 'name' | 'code' | 'color'>) => void
}

interface Props extends ArchiveActions {
  season: Season
  round: RoundSummary
}

const tabs = ['复盘思考', '代码 Diff', '完整回复与原始流', '输入战报', '本版脚本'] as const

function AgentColumn({ season, round, bot, copy, deploy }: Props & { bot: Competitor }) {
  const [tab, setTab] = useState<typeof tabs[number]>('复盘思考')
  const out = season.eliminated?.find(e => e.botId === bot.id && e.afterRound < (round.outputVersion ?? round.round)
    && !round.iterations.some(i => i.botId === bot.id))
  const path = out ? '' : archivePath(season.id, round.folder, 'agent', { agent: bot.id })
  const { data, error } = useArchive<AgentArchive>(path)
  if (out) return <p className="obs-message">{bot.name} 已于 R{out.afterRound} 淘汰，本轮没有新的脚本和复盘。</p>
  if (!data) return <p className="obs-message">{error || '正在读取选手档案…'}</p>
  const { meta, reflection, notes, diff, response, rawStream, prompt, botCode } = data
  const speech = meta?.speech || round.lounge?.find(entry => entry.botId === bot.id)?.text
  const maps = round.metrics.find(m => m.botId === bot.id)?.perMap
  const version = round.outputVersion ?? round.playedVersion
  const name = bot.name + (version ? ' v' + version : ' · 评测版')
  const current = !meta ? '本版脚本' : tab
  return <article className="agent-column">
    <div className="agent-heading">
      <h3><i className="swatch-dot" style={{ background: bot.color }}/>{name}</h3>
      {meta ? <>
        <span className={meta.compiled ? 'badge' : 'badge warning'}>{meta.compiled ? '编译通过' : '预检失败'}</span>
        {meta.fallback && <span className="badge warning">已回退</span>}
      </> : <span className="badge">仅实战</span>}
      <button className="primary" onClick={() => deploy({ name, code: botCode, color: bot.color })}>
        <Rocket/>送入自由沙盒
      </button>
    </div>
    <div className="agent-info">
      <span>{meta?.adapter ?? bot.adapter}</span>
      {bot.model && <span>{bot.model}</span>}
      {meta && <span>{meta.source === 'import' ? '本地导入' : 'CLI ' + meta.durationMs + ' ms'}</span>}
      {meta && <span>{thinkingLabel(meta)}{meta.adapter === 'mock' && ' · 本地模拟'}</span>}
      {meta?.fixAttempted && <span>现场急救{meta.fixSucceeded ? '成功' : '失败'}</span>}
      {meta?.tokenUsage && <span>Token · {Object.entries(meta.tokenUsage).map(([k, v]) =>
        k + ' ' + JSON.stringify(v)).join(' · ')}</span>}
      {!meta && <span>本轮未调用模型，仅归档参赛脚本。</span>}
    </div>
    {meta && current === '复盘思考' && <Signal key={path} title="推理终端 · 归档摘要与耗时" running={!!response}
      signal={Math.min(1, .4+reflection.length/500)} time={timestamp(meta.durationMs*60/1000)}
      lines={['输入战报 ' + prompt.length + ' 字', reflection || '没有公开复盘', notes || '没有战术笔记',
        meta.fallback ? '预检失败 · 回退上版' : meta.changed ? '编译通过 · 更新脚本' : '保留当前版本']}/>}
    {meta?.error && <p className="agent-alert" role="alert">{meta.error}</p>}
    {speech && <section className="agent-notes speech"><h3><MessagesSquare/>赛后发言</h3><p>{speech}</p></section>}
    {maps && <details className="map-stats">
      <summary>每张地图得分明细 · {Object.keys(maps).length} 张</summary>
      <div className="table-scroll"><table>
        <thead><tr>{['地图', '局数', '原始均分', '胜场', '击杀', '命中率', '卡墙率'].map(k => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>{Object.entries(maps).map(([map, m]) => <tr key={map}>
          <td>{map}</td><td>{m.matches}</td><td>{m.avgPoints}</td><td>{m.wins}</td><td>{m.kills}</td>
          <td>{+(m.hitRate * 100).toFixed(2)}%</td><td>{+(m.stuckRatio * 100).toFixed(2)}%</td>
        </tr>)}</tbody>
      </table></div>
    </details>}
    <nav className="agent-tabs" aria-label={bot.name + ' 的档案'}>
      {tabs.map(t => <button key={t} aria-pressed={current === t} disabled={!meta && t !== '本版脚本'}
        onClick={() => setTab(t)}>{isStaticPages && t === '完整回复与原始流' ? '完整回复' : t}</button>)}
    </nav>
    <div className="agent-content" key={path + current}>
      {current === '复盘思考' && <>
        {data.thinking && <section><h3>RAW COT 原始思考链</h3><Markdown text={data.thinking}/></section>}
        {data.thinking !== reflection.trim() && <Markdown text={reflection}/>}
        {notes && <section className="agent-notes"><h3><NotebookPen/>战术笔记</h3><Markdown text={notes}/></section>}
      </>}
      {current === '代码 Diff' && (diff ? <Patch text={diff}/> : <p>本轮脚本无变化。</p>)}
      {current === '完整回复与原始流' && <>
        {meta?.source === 'import' ? <pre>{response}</pre> : <Markdown text={response}/>}
        {rawStream && <RawEvents text={rawStream}/>}
      </>}
      {current === '输入战报' && <pre className="prompt-text">{prompt}</pre>}
      {current === '本版脚本' && <>
        <div className="script-heading"><strong>bot.js</strong>
          <button className="outline" onClick={() => copy(botCode, 'script')}><ClipboardCopy/>复制脚本</button>
        </div>
        <pre>{botCode}</pre>
      </>}
    </div>
  </article>
}

export function AgentInspector(props: Props) {
  const { competitors } = props.season.config
  const [first, setFirst] = useState(competitors[0])
  const [second, setSecond] = useState(competitors[1])
  const [compare, setCompare] = useState(false)
  return <>
    <div className="agent-picker">
      <div className="obs-options">
        {competitors.map(bot => <button key={bot.id} aria-pressed={first === bot} onClick={() => {
          if (bot === second) setSecond(first)
          setFirst(bot)
        }}><i className="swatch-dot" style={{ background: bot.color }}/>{bot.name}</button>)}
      </div>
      {competitors.length > 1 && <div className="compare-choice">
        双模型对比<Switch checked={compare} toggle={() => setCompare(!compare)} label="双模型对比"/>
        {compare && <select aria-label="对比选手" value={second.id}
          onChange={e => setSecond(competitors.find(bot => bot.id === e.target.value)!)}>
          {competitors.filter(bot => bot !== first).map(bot => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
        </select>}
      </div>}
    </div>
    <div className={compare ? 'agent-columns comparing' : 'agent-columns'}>
      <AgentColumn {...props} bot={first}/>
      {compare && <AgentColumn {...props} bot={second}/>}
    </div>
  </>
}
