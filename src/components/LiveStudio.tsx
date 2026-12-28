import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown, BrainCircuit, ChevronDown, Code2, FileDiff, Film, MessagesSquare, NotebookPen, Radio,
  Save, SlidersHorizontal, Square, Trophy, Tv, X,
} from 'lucide-react'
import type { Compilation, LiveState } from '../../server/liveHub'
import type { AgentArchive, DoctorResult, LeagueConfig, ReplayData } from '../../server/types'
import { displaySpeech, emptyStream } from '../botStream'
import { gameModes, type GameMode } from '../engine/types'
import { roundPointPool, shortDraw } from '../engine/world'
import { clock } from '../game'
import { archivePath, deltaText, isStaticPages, leagueRequest, modeLabels, thinkingLabel, useArchive } from '../league'
import { approvalLabel, livePhaseLabel as phase, liveStatuses as statuses, type LiveFeed, type LiveFocus } from '../liveStream'
import { Led, Signal } from './Signal'
import { Patch } from './ArchiveText'
import { Portrait } from './BotDrawer'
import { GroupChatRoom } from './GroupChatRoom'
import { Chronicle } from './Chronicle'
import { Offline } from './Observatory'
import { Playback } from './ReplayPlayer'

export function ApprovalBanner({ live }: { live: LiveState }) {
  const [submitted, setSubmitted] = useState<string>()
  const [error, setError] = useState('')
  if (live.status !== 'waiting_approval' || !live.awaiting) return null
  const gate = live.awaiting
  async function approve() {
    setSubmitted(gate.pausedAt)
    setError('')
    try {
      await leagueRequest('/live/resume', { method: 'POST', body: JSON.stringify({ season: live.seasonId }) })
    } catch (err) {
      setError(String(err))
      setSubmitted(undefined)
    }
  }
  return <section className="approval-banner" aria-label="阶段审批">
    <span>{gate.reason}</span>
    <button className="primary" disabled={submitted === gate.pausedAt} onClick={approve}>{approvalLabel(gate)}</button>
    {error && <span role="alert">{error}</span>}
  </section>
}

const championship: GameMode[] = ['ffa', 'ffa', 'ricochet', 'boss', 'squad2', 'squad4', 'mutator', 'ffa']
const CommandDesk = /* @__PURE__ */ memo(function CommandDesk({ initial, running, agents, setAgents, hasChat }: {
  initial: LeagueConfig; running: boolean; hasChat: boolean; agents: string[]; setAgents: (ids: string[]) => void
}) {
  const [config, setConfig] = useState(initial)
  const [mode, setMode] = useState<GameMode>(initial.mode ?? 'ffa')
  const [schedule, setSchedule] = useState(initial.schedule ?? [])
  const [rounds, setRounds] = useState(schedule.length ? Math.max(1, schedule.length - 1) : 3)
  const [health, setHealth] = useState<DoctorResult[]>([])
  const [doctor, setDoctor] = useState<AbortController>()
  useEffect(() => () => doctor?.abort(), [doctor])
  const [matches, setMatches] = useState(String(initial.matches))
  const [mock, setMock] = useState(true)
  const [manualGate, setManualGate] = useState(false)
  const [open, setOpen] = useState(!running && !hasChat)
  useEffect(() => { if (running) setOpen(false) }, [running])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const hasBoss = schedule.length ? schedule.includes('boss') : mode === 'boss'
  const minimum = hasBoss ? 2 : 1

  const all = config.competitors
  const core = all.filter((c,i) => all.findIndex(a => a.adapter === c.adapter) === i)
  const presets = [
    { label: '全部 ' + all.length + ' 车', seats: all },
    { label: '核心 ' + core.length + ' 车', seats: core },
    { label: '仅 Codex+Gemini', seats: all.filter(c => ['codex','agy'].includes(c.adapter)) },
    { label: '国产', seats: all.filter(c => ['doubao','codebuddy'].includes(c.adapter)) },
  ]
  function select(ids: string[]) {
    setHealth([])
    setAgents(ids)
    setMessage('')
    if (all.some(c => ids.includes(c.id) && !c.enabled)) {
      setConfig({ ...config, competitors: all.map(c => ids.includes(c.id) ? { ...c, enabled: true } : c) })
      setDirty(true)
    }
  }

  async function checkCLI() {
    const control = new AbortController()
    setDoctor(control)
    setHealth([])
    setMessage('')
    try {
      if (dirty) {
        setConfig(await leagueRequest<LeagueConfig>('/config', { method: 'PUT', body: JSON.stringify(config) }))
        setDirty(false)
      }
      const res = await fetch('/api/league/doctor', { method: 'POST', body: JSON.stringify({ agents, mock }),
        headers: { Accept: 'application/x-ndjson' }, signal: control.signal })
      if (!res.ok) throw new Error((await res.json()).error)
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const lines = (buffer + value).split('\n')
        buffer = lines.pop()!
        const rows = lines.filter(Boolean).map(line => JSON.parse(line) as DoctorResult)
        setHealth(old => [...old, ...rows])
      }
    } catch (error) {
      setMessage(control.signal.aborted ? '体检已取消' : String(error))
    } finally {
      setDoctor(undefined)
    }
  }

  async function action(task: 'save' | 'start' | 'stop') {
    setMessage('')
    setBusy(true)
    try {
      if (task === 'save' || (task === 'start' && dirty)) {
        const saved = await leagueRequest<LeagueConfig>('/config', { method: 'PUT', body: JSON.stringify(config) })
        setConfig(saved)
        setDirty(false)
        if (task === 'save') setMessage('选手配置已保存')
      }
      if (task === 'start') {
        await leagueRequest('/live/start', { method: 'POST', body: JSON.stringify({ mode, schedule, rounds, matches: +matches, agents, mock, manualGate }) })
        setOpen(false)
      }
      if (task === 'stop') await leagueRequest('/live/stop', { method: 'POST' })
    } catch (err) {
      setMessage(String(err))
    } finally {
      setBusy(false)
    }
  }

  return <section className="command-desk" data-open={open}>
    <div className="desk-head">
      <button aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal/>开赛指挥台<ChevronDown/></button>
      {!open && !running && <small>{schedule.length ? '全能锦标赛' : modeLabels[mode]} · {rounds} 轮 · 基础 {matches} 局{hasBoss && ` · 泰坦轮 ${agents.length} 局`} · {agents.length} 车 · {mock ? '本地演练' : '真实 CLI'}</small>}
      <button className={'primary ' + (running ? 'stop-live' : '')} disabled={busy || !!doctor || (!running &&
        (agents.length < minimum || !Number.isSafeInteger(+matches) || +matches < 1))}
        onClick={() => action(running ? 'stop' : 'start')}>{running ? <Square/> : <Radio/>}{running ? '停止赛季' : '开始自主进化赛季'}</button>
    </div>
    {open && <div className="desk-check">
      <button className="outline" disabled={busy || running || !agents.length} onClick={() => doctor ? doctor.abort() : checkCLI()}>
        <Radio/>{doctor ? '取消体检' : 'CLI 体检'}</button>
      <small>{doctor ? `已检测 ${health.length} / ${agents.length}` : mock ? '当前为模拟握手，切换到真实 CLI 可测试连通性' : '串行握手，每车限时 45 秒，将使用模型额度'}</small>
    </div>}
    {open && <fieldset disabled={busy || running || !!doctor}>
      <div className="presets">
        <button aria-pressed={!schedule.length} onClick={() => setSchedule([])}>单模式</button>
        <button aria-pressed={!!schedule.length} onClick={() => { setSchedule(championship); setRounds(championship.length - 1) }}>全能锦标赛混合赛程</button>
        {!!schedule.length && <small>{Array.from({ length: rounds + 1 }, (_, i) => modeLabels[schedule[i] ?? schedule.at(-1)!]).join(' → ')}（含终局）</small>}
      </div>
      <div className="desk-options">
        {!schedule.length && <label>游戏模式<select value={mode} title={gameModes[mode].description} onChange={e => setMode(e.target.value as GameMode)}>
          {Object.entries(modeLabels).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select></label>}
        <label>进化轮数<select value={rounds} onChange={e => setRounds(+e.target.value)}>
          {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 轮</option>)}
        </select></label>
        <label>基础局数<input type="number" min={1} step={1} value={matches} onChange={e => setMatches(e.target.value)}/></label>
        <label>运行方式<select value={mock ? 'mock' : 'cli'} onChange={e => { setMock(e.target.value === 'mock'); setHealth([]) }}>
          <option value="mock">本地模拟演练</option><option value="cli">真实 CLI 联赛</option>
        </select></label>
        <label className="gate-option"><input type="checkbox" checked={manualGate} onChange={e => setManualGate(e.target.checked)}/>
          每阶段完成后暂停（人工审阅放行）
        </label>
      </div>
      {hasBoss && agents.length >= 2 && <small>泰坦轮共 {agents.length} 局，每车担任一次泰坦。每轮固定 {roundPointPool} 分池。</small>}
      <div className="presets" role="group" aria-label="快捷阵容">
        {presets.map(({ label, seats }) => <button key={label} disabled={!seats.length}
          aria-pressed={seats.length === agents.length && seats.every(c => agents.includes(c.id))}
          onClick={() => select(seats.map(c => c.id))}>
          {label === '国产' ? label + ' ' + seats.length + ' 车' : label}
        </button>)}
        <output>{agents.length} / {all.length}</output>
      </div>
      <div className="seats">
        {all.map(c => <div className="seat" key={c.id}>
          <label><input type="checkbox" checked={agents.includes(c.id)}
            onChange={e => select(e.target.checked ? [...agents,c.id] : agents.filter(id => id !== c.id))}/>
            <i className="swatch-dot" style={{ background: c.color }}/>{c.name}
            <small>{c.adapter}</small>
          </label>
          {(['model', 'effort'] as const).map(key => {
            const label = key === 'model' ? '模型名' : '推理档位'
            return <input key={key} className={key} value={c[key] ?? ''} aria-label={c.name + label} title={c[key] || label} placeholder={label}
              onChange={e => {
                setHealth([])
                setConfig({ ...config, competitors: config.competitors.map(a => a === c ? { ...a, [key]: e.target.value } : a) })
                setDirty(true)
                setMessage('')
              }}/>
          })}
          {health.filter(h => h.botId === c.id).map(h => <output key={h.botId} className="doctor-row" data-ok={h.ok} title={h.error || h.snippet}>
            ● {h.ok ? '连通' : '失败'} · {h.durationMs} ms　{h.error || h.snippet}
          </output>)}
        </div>)}
      </div>
      <div className="desk-foot">
        <small>{agents.length < minimum ? '此模式至少选择 ' + minimum + ' 辆车' : '已选 ' + agents.length + ' 车'}
          {' · '}{mock ? '模拟赛仅写入赛季档案' : '将调用本机 CLI，使用模型额度并更新正式脚本和笔记'}
          {dirty && ' · 开赛时自动保存选手配置'}</small>
        <button className="outline" onClick={() => action('save')}><Save/>保存选手配置</button>
      </div>
    </fieldset>}
    {message && <p role="status">{message}</p>}
  </section>
})

function Scroller({ children, update }: { children: ReactNode; update: unknown }) {
  const ref = useRef<HTMLDivElement>(null)
  const [follow, setFollow] = useState(true)
  useLayoutEffect(() => {
    if (follow) ref.current!.scrollTop = ref.current!.scrollHeight
  }, [follow, update])
  return <div className="scroll-frame">
    <div ref={ref} className="stream-scroll" onScroll={({ currentTarget: el }) =>
      setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24)}>{children}</div>
    {!follow && <button className="follow" onClick={() => setFollow(true)}><ArrowDown/>回到底部</button>}
  </div>
}

// CLI 分块大小不固定。短块逐字呈现，长块加速追上推送进度。
export function TextStream({ text, placeholder }: { text: string; placeholder: string }) {
  const [length, setLength] = useState(text.length)
  const target = useRef(text.length)
  useLayoutEffect(() => { target.current = text.length }, [text])
  const revealing = length < text.length
  useEffect(() => {
    if (!revealing) return
    const raf = requestAnimationFrame(() => {
      const end = target.current
      setLength(n => n + Math.ceil((end - n) / 3))
    })
    return () => cancelAnimationFrame(raf)
  }, [length, revealing])
  return <Scroller update={text.slice(0, length)}>{text ? <pre>{text.slice(0, length)}</pre> : <small>{placeholder}</small>}</Scroller>
}

type Destination = { folder: string; agent?: string; match?: number; matches: number }
type Inspect = (destination: Destination) => void
function CompileBadge({ result, inspect, name }: { result: Compilation; inspect: Inspect; name: string }) {
  return <div className={'compile-badge' + (result.fallback ? ' fallback' : '')} title={result.error}>
    <span>{name} · {result.fallback ? '编译异常 · 回退上版' : '编译通过 · 已归档'}</span>
    <button onClick={() => inspect({ folder: result.folder, agent: result.botId, matches: result.matches })}><FileDiff/>代码 Diff</button>
    {!!result.matches && <button onClick={() => inspect({ folder: result.folder, match: 1, matches: result.matches })}><Film/>本轮录像</button>}
    {result.error && <small>{result.error}</small>}
  </div>
}

const nameOf = (s: LiveState, id: string) => s.competitors.find(c => c.id === id)?.name ?? id
const Channel = /* @__PURE__ */ memo(function Channel({ live, inspect }: { live: LiveState; inspect: Inspect }) {
  const [manual, setManual] = useState<string>()
  const id = live.seasonId
  const hasChat = !!live.groupChat.length || !!live.squadRoster
  const tab = manual ?? (live.groupChat.length ? '群聊室' : '综合')
  const messages = live.messages.filter(entry => tab === '综合' ||
    tab === ('type' in entry ? '赛事日志' : 'tick' in entry ? '无线电' : '休息室'))
  return <aside className="lounge">
    <nav aria-label="直播动态">
      {hasChat && <button className="group-tab" aria-pressed={tab === '群聊室'} onClick={() => setManual('群聊室')}>
        <MessagesSquare/>群聊室 <code>{live.groupChat.length}</code>
      </button>}
      {['综合', '休息室', '无线电', '赛事日志'].map(name =>
        <button key={name} aria-pressed={tab === name} onClick={() => setManual(name)}>{name}</button>)}
      <button aria-label="观察者笔记" title="观察者笔记" aria-pressed={tab === '笔记'} onClick={() => setManual('笔记')}><NotebookPen/></button>
    </nav>
    {tab === '群聊室' && <GroupChatRoom live key={live.squadRoster?.targetRound ?? live.groupChat[0]?.targetRound}
      messages={live.groupChat} roster={live.squadRoster} competitors={live.competitors}/>}
    {tab !== '笔记' && tab !== '群聊室' && <Scroller key={tab} update={live.messages}>
      {!messages.length && <p className="empty-feed">{tab === '综合' ? '开赛后将在这里播报战场喊话、赛后发言与脚本更新。' : '等待频道消息…'}</p>}
      {messages.map((entry, index) => {
        const label = '第 ' + entry.round + ' 轮'
        if ('type' in entry) {
          if (entry.type === 'compile') return <CompileBadge key={index} result={entry.result} inspect={inspect}
            name={label + ' · ' + nameOf(live, entry.result.botId)}/>
          const winners = entry.type === 'match' && entry.winners.map(id => nameOf(live, id)).join('、')
          return <div className="bulletin" key={index}><Radio/>{label} · {entry.type === 'match'
            ? '第 ' + entry.matchIndex + ' 局 · ' + entry.map + ' · ' + (winners ? winners + ' 获胜' :
              shortDraw(entry.survivors ?? live.replays.find(r => r.round === entry.round && r.matchIndex === entry.matchIndex)
                ?.standings.filter(t => t.hp > 0).length ?? 0))
            : [entry.mutation && '突变 · ' + entry.mutation, deltaText(entry.delta)].filter(Boolean).join(' · ')}</div>
        }
        return <article className="chat" key={index}>
          <Portrait color={entry.color}/>
          <div><strong style={{ color: entry.color }}>{entry.name}</strong>
            <time>{label} · {'tick' in entry ? '第 ' + entry.matchIndex + ' 局 ' + clock(entry.tick) : '赛后发言'}</time>
            <p>{'tick' in entry ? entry.text : displaySpeech(entry.text)}</p>
          </div>
        </article>
      })}
    </Scroller>}
    <div hidden={tab !== '笔记'} className="live-notes">
      {id ? <Chronicle key={id} id={id} revision={live.round + live.status}/> : <p className="empty-feed">开赛后即可编辑本赛季实录。</p>}
    </div>
  </aside>
}, (a, b) => a.live.messages === b.live.messages && a.live.groupChat === b.live.groupChat &&
  a.live.squadRoster === b.live.squadRoster && a.live.status === b.live.status && a.live.round === b.live.round)

function Detail({ id, target, close }: { id: string; target: Destination; close: () => void }) {
  const [match, setMatch] = useState(target.match)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { dialog.current!.showModal() }, [])
  const { folder, agent, matches } = target
  const diff = useArchive<AgentArchive>(agent ? archivePath(id, folder, 'agent', { agent }) : '')
  const replay = useArchive<ReplayData>(match ? archivePath(id, folder, 'replay', { match: String(match) }) : '')
  return <dialog className="live-detail" ref={dialog} onClose={close}>
    <div className="panel-title">{agent ? agent + ' · 代码 Diff' : '本轮录像'}
      {match && <select aria-label="录像局次" value={match} onChange={e => setMatch(+e.target.value)}>
        {Array.from({ length: matches }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 局</option>)}
      </select>}
      <button className="icon" aria-label="关闭" onClick={close}><X/></button>
    </div>
    {replay.data ? <Playback key={match} data={replay.data} round={Number(folder.split('-').at(-1)) || 1}/> : diff.data
      ? diff.data.diff ? <Patch text={diff.data.diff}/> : '本轮脚本无变化。'
      : <p>{diff.error || replay.error || '读取中…'}</p>}
  </dialog>
}

type LiveView = { live: LiveState; focus: LiveFocus }

export function liveThought(live: LiveState, id?: string) {
  const bot = live.competitors.find(c => c.id === id)
  const s = id && Object.hasOwn(live.streams, id) ? live.streams[id] : emptyStream(id ?? '', live.round)
  const reflection = s.text.match(/^##[ \t]+复盘与(?:思考|策略)[^\n]*\n([\s\S]*?)(?=^## |^```|(?![\s\S]))/m)?.[1].trim()
  const visibleThought = s.thinkingSource === 'raw_cot' ? s.thinking : reflection || s.thinking
  const thoughtTitle = s.thinkingSource === 'none' && s.thinking
    ? thinkingLabel(s).replace('未提供思考正文', 'CLI 公开摘要') : thinkingLabel(s)
  const notice = live.messages.find(m => 'type' in m && m.type === 'compile' && m.round === s.round && m.result.botId === id)
  const compilation = notice && 'type' in notice && notice.type === 'compile' ? notice.result : undefined
  const status = s.active ? s.status || '正在接收' : compilation ? compilation.fallback ? '回退上版' : '编译通过'
    : s.text || s.thinking ? '上次输出' : '待命'
  return { stream: s, bot, visibleThought, thoughtTitle, compilation, status }
}

export function StreamTabs({ live, focus }: LiveView) {
  const active = live.competitors.filter(bot => live.activeBotIds.includes(bot.id))
  if (!active.length && !focus.pinned) return null
  return <nav className="stream-tabs" aria-label="并行思考通道">
    <div><strong><Radio/>{active.length} 路并行</strong>
      <button aria-pressed={!focus.pinned} onClick={() => focus.select()}>{focus.pinned ? '恢复自动跟随' : '自动跟随'}</button>
    </div>
    {active.map(({ id, color, name }) => {
      const { thinking, text } = live.streams[id]
      return <button key={id} title={name + ' · 思考 ' + thinking.length + ' 字 · 回复 ' + text.length + ' 字'}
        aria-pressed={focus.id === id} onClick={() => focus.select(id)}>
        <i className="swatch-dot" style={{ background: color }}/><span>{name}</span>
        <small>{thinking.length + text.length} 字</small>
      </button>
    })}
  </nav>
}

export function ModelSignal({ live, thought }: { live: LiveState; thought: ReturnType<typeof liveThought> }) {
  const { stream, bot, visibleThought, thoughtTitle, status } = thought
  const size = stream.thinking.length + stream.text.length
  return <>
    <div className="focus-heading">
      <i className="swatch-dot" style={{ background: bot?.color ?? 'var(--signal)' }}/>
      <h3>{bot?.name ?? '模型信号'}</h3>
      {stream.active ? <b className="live-light"><i/>思考中</b> : bot && <small>{status}</small>}
    </div>
    <Signal key={bot?.id} running={stream.active}
      signal={stream.active ? .4 + Math.min(.6, Math.log10(1 + size) / 6) : 0}
      title={thoughtTitle} time={new Date().toTimeString().slice(0, 8)}
      lines={[phase(live), visibleThought.trim().slice(-90) || '等待公开复盘',
        '思考 ' + visibleThought.length + ' 字 · 回复 ' + stream.text.length + ' 字', stream.speech || status]}/>
  </>
}

export function LiveRows({ live: s, focus, seats = s.competitors }: LiveView & { seats?: LiveState['competitors'] }) {
  // 保留服务端按未舍入原始分确定的同轮顺序，未出赛选手排在末尾。
  const order = new Map(s.standings.map((row, i) => [row.botId, i]))
  const scores = seats.map(c => {
    const index = order.get(c.id) ?? s.standings.length
    const team = s.squadRoster?.teams.find(t => t.memberIds.includes(c.id))
    return { ...c, index, team, eliminated: s.eliminatedBotIds?.includes(c.id), ...(s.standings[index] ?? { wins: 0, kills: 0, points: 0 }) }
  }).sort((a, b) => a.index - b.index)

  return <div className="live-rows">
    {scores.map((row,i) => <button key={row.id} className={s.activeBotIds.includes(row.id) ? 'speaking' : ''}
      aria-pressed={focus.id === row.id} onClick={() => focus.select(row.id)} title={'观摩 ' + row.name}>
      <span className="row-id">{String(i+1).padStart(2,'0')}</span>
      <i className="swatch-dot" style={{ background: row.color }}/>
      <strong title={row.name}>
        {row.eliminated ? <span className="unit-badge">已淘汰</span> : row.team &&
          <span className="unit-badge" style={{ color: row.team.color }}>{row.team.name[0]}</span>}
        {row.name}
      </strong>
      <Led value={row.points} max={scores[0].points}/>
      <small>{row.wins}/{row.kills}</small>
      <b>{row.points}</b>
    </button>)}
  </div>
}

function Stage({ live: s, focus, error, initial, onOpenArena }: LiveView & {
  error: string; initial: LeagueConfig; onOpenArena: () => void
}) {
  const [agents, setAgents] = useState(initial.competitors.filter(c => c.enabled).map(c => c.id))
  const [target, inspect] = useState<Destination>()
  useEffect(() => inspect(undefined), [s.seasonId])
  const thought = liveThought(s, focus.id)
  const { stream, bot, visibleThought, thoughtTitle, compilation, status } = thought
  const seats = s.seasonId ? s.competitors : initial.competitors.filter(c => agents.includes(c.id))
  return <>
    {s.fromCli && s.running
      ? <section className="command-desk"><p>正在转播终端赛季。如需停止，请在启动赛季的终端按 Ctrl+C。</p></section>
      : <CommandDesk hasChat={!!s.groupChat.length} initial={initial} running={s.running} agents={agents} setAgents={setAgents}/>}
    <div className="broadcast">
      <div className="on-air">
        <Radio/><strong>{phase(s)}</strong>
        {s.seasonId && <>
          <span className="badge">{modeLabels[s.mode]}</span>
          {s.environment?.mutatorName && <span className="badge" title={s.environment.mutatorSummary}>{s.environment.mutatorName}</span>}
          <span>{s.mock ? '本地演练' : '真实 CLI'} · {s.rounds} 轮</span>
          <code>{s.seasonId}</code>
          {(s.running || s.awaiting || s.replays.length > 0) && <button className="outline studio-arena-btn" onClick={onOpenArena}><Tv/>大屏实况转播</button>}
        </>}
        <small>{error || '直播信号已连接'}</small>
        <ApprovalBanner live={s}/>
      </div>
      {s.error && <p className="agent-alert" role="alert">{s.error}</p>}
      <aside className="live-scores">
        <h2><Trophy/>{s.seasonId ? '实时积分榜' : '待赛阵容'}<small>每轮固定 {roundPointPool} 分池<br/>胜 / 杀　　积分</small></h2>
        <LiveRows live={s} seats={seats} focus={focus}/>
        <div className="focused"><ModelSignal live={s} thought={thought}/></div>
      </aside>
      <div className="studio-grid" key={s.seasonId}>
        <section className="brain" style={{ borderTopColor: bot?.color }}>
          <StreamTabs live={s} focus={focus}/>
          <div className="speaker">
            {bot ? <Portrait color={bot.color}/> : <Radio/>}
            <h3>{bot?.name ?? (s.running ? '战场实况' : '模型实时监控台')}</h3>
            {stream.active && <b className="live-light"><i/>输出中</b>}
            <small title={status}>{bot ? status : statuses[s.status]}</small>
          </div>
          <div className="streams" key={stream.round + '/' + stream.botId}>
            <h3><BrainCircuit/>{thoughtTitle}{s.mock && <small>本地模拟</small>}</h3>
            <TextStream text={visibleThought || stream.speech} placeholder={stream.active ? '等待公开复盘…' : compilation ? '未提供公开复盘，可查阅下方回复与编译记录。' : '等待模型开始推演…'}/>
            <h3><Code2/>复盘推演与代码 <small>Response / Code</small></h3>
            <TextStream text={stream.text || stream.speech} placeholder="模型的战术笔记、赛后发言与 JavaScript 将在这里实时显示。"/>
          </div>
          {compilation && <CompileBadge result={compilation} inspect={inspect}
            name={'第 ' + compilation.round + ' 轮 · ' + nameOf(s, compilation.botId)}/>}
        </section>
        <Channel live={s} inspect={inspect}/>
        {target && s.seasonId && <Detail id={s.seasonId} target={target} close={() => inspect(undefined)}/>}
      </div>
    </div>
  </>
}

export const LiveStudio = memo(function LiveStudio({ visible, feed, onOpenArena }: {
  visible: boolean; feed: LiveFeed; onOpenArena: () => void
}) {
  const { live, error, focus } = feed
  const show = visible && !isStaticPages
  const config = useArchive<LeagueConfig>(show && location.protocol !== 'file:' ? '/config' : '')
  if (!show) return null
  return <main className="observatory studio">
    {config.error || (!live && error) ? <Offline error={config.error || error}/> :
      live && config.data ? <Stage live={live} error={error} focus={focus} initial={config.data} onOpenArena={onOpenArena}/> :
        <div className="obs-message paper">正在连接联赛信号…</div>}
  </main>
})
