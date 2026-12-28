import { useState } from 'react'
import {
  Archive, ArrowUpRight, ChartLine, Download, Play, FileCode2, Film, FlaskConical, Github, ListTree, LockKeyhole, MessagesSquare, RefreshCw, ServerOff, Trophy,
} from 'lucide-react'
import type { LiveState } from '../../server/liveHub'
import type { GroupChatArchive, RoundSummary, RoundTelemetry, Season, SeasonSummary } from '../../server/types'
import { archivePath, isStaticPages, leagueRequest, roundName, useArchive, versions } from '../league'
import { approvalLabel } from '../liveStream'
import { AgentInspector, type ArchiveActions } from './AgentInspector'
import { EvolutionOverview } from './EvolutionOverview'
import { GroupChatRoom } from './GroupChatRoom'
import { ReplayPlayer } from './ReplayPlayer'

const views = [['演化总览', ChartLine], ['战局录像剧场', Film], ['AI 群聊室', MessagesSquare], ['思维与代码 Diff 透视', FileCode2]] as const

export function Offline({ error }: { error: string }) {
  return <section className="obs-message paper" role="alert">
    <ServerOff/><h2>未能连接本地联赛档案</h2>
    <p>{error}</p>
    <p>请在项目根目录运行 <code>npm run dev</code>，用浏览器打开终端显示的本地地址。</p>
    <p>也可运行 <code>npm run league:status</code> 在终端查看赛季。</p>
  </section>
}

export function Observatory({ copy, deploy, live }: ArchiveActions & { live?: LiveState }) {
  const [manualGate, setManualGate] = useState(false)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState('')
  const [folder, choose] = useState('')
  const [view, setView] = useState<typeof views[number][0]>('演化总览')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [demoError, setDemoError] = useState('')
  const refresh = '?refresh=' + revision + '&status=' + encodeURIComponent(live?.awaiting?.pausedAt ?? live?.status ?? '')
  const list = useArchive<SeasonSummary[]>('/seasons' + refresh)
  const summary = list.data?.find(s => s.id === selected) ?? list.data?.[0]
  const path = summary ? '/seasons/' + encodeURIComponent(summary.id) : ''
  const detail = useArchive<{ season: Season; chronicle: string; chatFolders?: string[] }>(path && path + refresh)
  const saved = detail.data?.season
  const gate = saved?.awaiting
  // 审批前只有遥测和录像，临时展示本轮战绩，不提前归档或请求尚未生成的复盘。
  const pendingFolder = gate?.stage === 'evolution' ? 'rounds/round-' + String(gate.round).padStart(2, '0') : ''
  const review = useArchive<{ telemetry: RoundTelemetry }>(saved && pendingFolder ? archivePath(saved.id, pendingFolder, 'round') : '')
  const pending: RoundSummary | undefined = review.data && { ...review.data.telemetry, folder: pendingFolder,
    phase: 'evolution', playedVersion: review.data.telemetry.round, outputVersion: null, iterations: [] }
  const season = saved && pending ? { ...saved, rounds: [...saved.rounds, pending] } : saved
  const firstMatch = saved?.rounds.find(r => r.matches.length)
  const round = season?.rounds.find(r => r.folder === folder) ?? pending ?? (gate && season?.rounds.at(-1)) ?? firstMatch ?? season?.rounds[0]

  const chat = useArchive<{ groupChat?: GroupChatArchive }>(view === 'AI 群聊室' && season && round
    ? archivePath(season.id, round.folder, 'round') + '&refresh=' + revision : '')
  const archive = chat.data?.groupChat
  const chatRounds = season?.rounds.filter(r => detail.data?.chatFolders?.includes(r.folder)) ?? []

  function select(id: string) {
    setNotice('')
    setDemoError('')
    setSelected(id)
    setManualGate(false)
    choose('')
    setView('演化总览')
  }
  async function operate(resume: boolean) {
    if (!season) return
    setBusy(true)
    setNotice('')
    setDemoError('')
    try {
      if (resume) {
        await leagueRequest('/live/resume', { method: 'POST', body: JSON.stringify({
          season: season.id, manualGate: !gate && manualGate ? true : undefined,
        }) })
        setNotice(gate ? '已放行，可在实况转播查看进度。' : '已从断点续跑，可在实况转播查看进度。')
        setRevision(n => n + 1)
      } else {
        const kit = await leagueRequest<{ path: string; highlights: number }>(path + '/export-video-kit', { method: 'POST' })
        setNotice(`已导出 ${kit.highlights} 条高光 · ${kit.path}`)
      }
    } catch (error) {
      setDemoError(String(error))
    } finally {
      setBusy(false)
    }
  }

  async function generate() {
    setBusy(true)
    setDemoError('')
    try {
      const { id } = await leagueRequest<{ id: string }>('/mock-demo', { method: 'POST' })
      select(id)
      setRevision(n => n + 1)
    } catch (err) {
      setDemoError(String(err))
    } finally {
      setBusy(false)
    }
  }

  return <div className={isStaticPages ? 'observatory pages' : 'observatory'}>
    {isStaticPages && <div className="archive-banner" role="note">
      <strong><LockKeyhole/>只读</strong>
      <b>{summary?.id.replace('season-', 'Season ')} 完整归档</b>
      <span>{summary && `${summary.matchesCount} 局回放 · `}AI 群聊 · 代码与复盘</span>
      <a href="https://github.com/yusheng266186-beep/llm-tank-evolution" target="_blank" rel="noopener noreferrer" aria-label="前往 GitHub 仓库，克隆到本地运行">
        <Github/>克隆到本地运行<ArrowUpRight/>
      </a>
    </div>}
    <aside className="season-rail">
      <div className="season-head">
        <h2><Archive/>赛季档案</h2>
        <button className="icon" title="刷新赛季" aria-label="刷新赛季" disabled={busy}
          onClick={() => setRevision(n => n + 1)}><RefreshCw/></button>
      </div>
      <select aria-label="选择赛季" title={summary?.id} value={summary?.id ?? ''} onChange={e => select(e.target.value)} disabled={busy || !summary}>
        {!summary && <option value="">{list.error ? '档案未连接' : list.data ? '暂无赛季' : '读取中…'}</option>}
        {list.data?.map(s => <option key={s.id} value={s.id}>{s.id}</option>)}
      </select>
      {summary && <div className="season-info">
        <span className="badge">{summary.isMock ? '模拟赛' : '联赛'}</span>
        <span>{summary.competitors.length} 车 · {summary.matchesCount + (pending?.matches.length ?? 0)} 局</span>
        <span>{summary.awaiting ? '待审批暂停' : summary.stoppedAt ? '已停止' : summary.finishedAt ? '已归档' : '进行中'}</span>
      </div>}
      {!isStaticPages && <button className="primary wide" onClick={generate} disabled={busy || !list.data}>
        <FlaskConical/>生成 3 轮模拟演示
      </button>}
      {!isStaticPages && season && <div className="season-actions">
        {season.awaiting && <output>{season.awaiting.reason}</output>}
        {!season.finishedAt && !gate && !season.plan?.manualGate && <label className="gate-option">
          <input type="checkbox" checked={manualGate} disabled={busy || live?.running} onChange={e => setManualGate(e.target.checked)}/>
          续跑后每阶段暂停，人工放行
        </label>}
        {!season.finishedAt && <button disabled={busy || live?.running} onClick={() => operate(true)}><Play/>
          {season.awaiting ? approvalLabel(season.awaiting) : '从断点续跑'}
        </button>}
        <button disabled={!firstMatch || busy} onClick={() => operate(false)}><Download/>一键导出剪辑素材包</button>
        {notice && <output>{notice}</output>}
      </div>}
      {(demoError || review.error) && <p role="alert" className="agent-alert">{demoError || review.error}</p>}
      {season && <nav className="round-rail" aria-label="轮次时间轴">
        <h3><ListTree/>轮次时间轴</h3>
        <div>{season.rounds.map(r => {
          const leaders = r.metrics.filter(m => m.rank === 1).map(m => season.config.competitors.find(c => c.id === m.botId)!.name)
          const fallback = r.iterations.filter(i => i.fallback)
          return <button key={r.folder} onClick={() => choose(r.folder)} aria-pressed={r === round}>
            <span><strong>{roundName(r)}</strong>{versions(r)}</span>
            <small>{leaders.length ? <><Trophy/><span title={leaders.join('、')}>{leaders.length === 1 ? leaders[0] : leaders.length + ' 车并列第一'}</span></> : '首版归档'}
              {!!fallback.length && <b className="badge warning" title={fallback.map(f => f.botId).join('、')}>
                回退 {fallback.length}
              </b>}
            </small>
          </button>
        })}</div>
      </nav>}
    </aside>
    <main className="observatory-main">
      {list.error && !isStaticPages ? <Offline error={list.error}/> : !summary || !season || !round ?
        <section className="obs-message paper">
          {list.error || detail.error ? <p role="alert">{list.error || detail.error}</p> : !list.data || (summary && !season) ? '正在读取赛季…' :
            season || isStaticPages ? '赛季尚无已归档的轮次，请稍后刷新。' : <>
              <FlaskConical/><h2>还没有联赛档案</h2>
              <p>点击「生成 3 轮模拟演示」，用本地模拟选手体验复盘，无需调用模型 CLI。</p>
              <p>也可以运行 <code>npm run league:run -- --rounds 3 --mock --matches 4</code> 后刷新。</p>
            </>}
        </section> : <>
        <nav className="obs-views" aria-label="观测视图">
          {views.map(([title, Icon]) => <button key={title} aria-pressed={view === title} onClick={() => {
            if (isStaticPages && title === 'AI 群聊室' && chatRounds.length && !chatRounds.includes(round)) choose(chatRounds[0].folder)
            setView(title)
          }}><Icon/>{title}</button>)}
          <span>{roundName(round)} · {versions(round)}</span>
        </nav>
        <div className="obs-scroll" data-theater={view === '战局录像剧场'} key={season.id + view}>
          {view === '演化总览' && <EvolutionOverview season={season} round={round} choose={choose}
            copy={copy} deploy={deploy} chronicle={detail.data!.chronicle}/>}
          {view === '战局录像剧场' && (round.matches.length
            ? <ReplayPlayer key={round.folder} season={season} round={round}/>
            : <section className="obs-message paper">
              <Film/><h2>第 0 轮仅生成脚本，没有对局录像</h2>
              {firstMatch && <button className="primary" onClick={() => choose(firstMatch.folder)}>前往{roundName(firstMatch)}</button>}
            </section>)}
          {view === 'AI 群聊室' && (archive
            ? <GroupChatRoom key={round.folder} messages={archive.messages} roster={archive.roster} competitors={season.config.competitors}/>
            : <section className="paper obs-message">
              <MessagesSquare/>
              {chat.error ? <p role="alert">{chat.error}</p> : !chat.data ? '正在读取群聊记录…' : <>
                <h2>{roundName(round)}没有群聊记录</h2>
                <p>选秀和私密战术讨论归档在团战前一轮。{!chatRounds.length && '本赛季暂无群聊存档。'}</p>
                {!!chatRounds.length && <div className="chat-jumps">{chatRounds.map(r =>
                  <button className="outline" key={r.folder} onClick={() => choose(r.folder)}>
                    {roundName(r)} · 备战 R{r.round + 1}
                  </button>)}</div>}
              </>}
            </section>)}
          {view === '思维与代码 Diff 透视' && (round === pending
            ? <p className="obs-message">本轮战况待审阅，放行后才会生成复盘与代码差异。</p>
            : <AgentInspector season={season} round={round} copy={copy} deploy={deploy}/>)}
        </div>
      </>}
    </main>
  </div>
}
