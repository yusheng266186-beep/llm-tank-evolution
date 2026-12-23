import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown, BrainCircuit, ChevronDown, Code2, FileDiff, Film, MessagesSquare, NotebookPen, Radio,
  Save, SlidersHorizontal, Square, Trophy, X,
} from 'lucide-react'
import type { Compilation, LiveState } from '../../server/liveHub'
import type { AgentArchive, DoctorResult, LeagueConfig, LiveStreamChunk, ReplayData } from '../../server/types'
import { gameModes, type GameMode } from '../engine/types'
import { clock } from '../game'
import { archivePath, deltaText, leagueRequest, modeLabels, thinkingLabel, useArchive } from '../league'
import { Led, Signal } from './Signal'
import { Patch } from './ArchiveText'
import { Portrait } from './BotDrawer'
import { Chronicle } from './Chronicle'
import { Offline } from './Observatory'
import { Playback } from './ReplayPlayer'

type Entry = LiveState['messages'][number]
const statuses = { idle: '等待开赛', stopping: '正在停止', stopped: '已停止', finished: '赛季已归档', failed: '赛季异常', running: '进行中' }

function phase(s: LiveState) {
  if (!s.running || s.status === 'stopping') return statuses[s.status]
  if (s.phase === 'seed') return '第 0 轮 · 起跑'
  const match = '第 ' + s.matchIndex + ' / ' + s.matches + ' 局'
  if (s.phase === 'verification') return '终局验证 · ' + match
  if (s.activeBotId || s.compilation?.round === s.round) return '第 ' + s.round + ' 轮 · 模型复盘迭代'
  return s.matchIndex ? '第 ' + s.round + ' 轮实战 · ' + match : '正在准备战场'
}

// 全站只有一个订阅。服务端在重连时先给完整快照，后续增量只能追加到当前发言人。
function useLive(onRunning: (running: boolean) => void) {
  const [live, setLive] = useState<LiveState>()
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')
  useEffect(() => {
    if (location.protocol === 'file:') {
      setError('离线单文件仅提供自由沙盒。')
      return
    }
    let source: EventSource, retry: number, closed = false
    function connect() {
      source = new EventSource('/api/league/live/stream')
      function receive(e: MessageEvent) {
        const state: LiveState = JSON.parse(e.data)
        setLive(state)
        setError('')
        setHint('')
        onRunning(state.running)
      }
      source.addEventListener('snapshot', receive)
      source.addEventListener('state', receive)
      source.addEventListener('stream', e => {
        const chunk: LiveStreamChunk & { botId: string; round: number } = JSON.parse(e.data)
        const { kind, text } = chunk
        if (kind === 'status' || kind === 'error' || kind === 'tool') {
          if (text) setHint(text)
        }
        setLive(s => s && s.activeBotId === chunk.botId && s.round === chunk.round
          ? { ...s, thinkingSource: chunk.thinkingSource, thinkingTokens: chunk.thinkingTokens,
            ...((kind === 'thinking' || kind === 'text' || kind === 'speech') && { [kind]: chunk.replace ? text : s[kind] + text }) } : s)
      })
      for (const event of ['chatter', 'lounge', 'notice']) source.addEventListener(event, e => {
        const entry: Entry = JSON.parse((e as MessageEvent).data)
        setLive(s => s && { ...s, messages: [...s.messages.slice(-199), entry] })
      })
      source.addEventListener('match', e => {
        const { standings } = JSON.parse(e.data)
        setLive(s => s && { ...s, standings })
      })
      source.onerror = () => {
        setError('直播信号中断，正在自动重连…')
        if (source.readyState === EventSource.CLOSED) retry = window.setTimeout(connect, 3000)
      }
    }
    function probe() {
      leagueRequest<LiveState>('/live/state').then(state => {
        if (closed) return
        setLive(state)
        onRunning(state.running)
        connect()
      }, err => {
        if (closed) return
        setError(err.message)
        retry = window.setTimeout(probe, 5000)
      })
    }
    probe()
    return () => { closed = true; source?.close(); clearTimeout(retry) }
  }, [onRunning])
  return { live, error, hint }
}

const championship: GameMode[] = ['ffa', 'ffa', 'ricochet', 'boss', 'mutator', 'ffa']
const CommandDesk = memo(function CommandDesk({ initial, running, agents, setAgents }: {
  initial: LeagueConfig; running: boolean; agents: string[]; setAgents: (ids: string[]) => void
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
  const [open, setOpen] = useState(!running)
  useEffect(() => { if (running) setOpen(false) }, [running])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const minimum = (schedule.length ? schedule.includes('boss') : mode === 'boss') ? 2 : 1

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
        await leagueRequest('/live/start', { method: 'POST', body: JSON.stringify({ mode, schedule, rounds, matches: +matches, agents, mock }) })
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
      {!open && !running && <small>{schedule.length ? '全能锦标赛' : modeLabels[mode]} · {rounds} 轮 × {matches} 局 · {agents.length} 车 · {mock ? '本地演练' : '真实 CLI'}</small>}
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
        <label>每轮局数<input type="number" min={1} step={1} value={matches} onChange={e => setMatches(e.target.value)}/></label>
        <label>运行方式<select value={mock ? 'mock' : 'cli'} onChange={e => { setMock(e.target.value === 'mock'); setHealth([]) }}>
          <option value="mock">本地模拟演练</option><option value="cli">真实 CLI 联赛</option>
        </select></label>
      </div>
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
function TextStream({ text, placeholder }: { text: string; placeholder: string }) {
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
  return <Scroller update={length}>{text ? <pre>{text.slice(0, length)}</pre> : <small>{placeholder}</small>}</Scroller>
}

type Destination = { folder: string; agent?: string; match?: number; matches: number }
type Inspect = (destination: Destination) => void
function CompileBadge({ result, inspect, name }: { result: Compilation; inspect: Inspect; name: string }) {
  return <div className={'compile-badge' + (result.fallback ? ' fallback' : '')} title={result.error}>
    <span>{name} · {result.fallback ? '编译异常 · 回退上版' : '编译通过 · 进入下一轮'}</span>
    <button onClick={() => inspect({ folder: result.folder, agent: result.botId, matches: result.matches })}><FileDiff/>代码 Diff</button>
    {!!result.matches && <button onClick={() => inspect({ folder: result.folder, match: 1, matches: result.matches })}><Film/>本轮录像</button>}
    {result.error && <small>{result.error}</small>}
  </div>
}

const nameOf = (s: LiveState, id: string) => s.competitors.find(c => c.id === id)?.name ?? id
const Channel = memo(function Channel({ live, inspect }: { live: LiveState; inspect: Inspect }) {
  const [notes, setNotes] = useState(false)
  const id = live.seasonId
  return <aside className="lounge">
    <nav>
      <button aria-pressed={!notes} onClick={() => setNotes(false)}><MessagesSquare/>交流频道</button>
      <button aria-pressed={notes} onClick={() => setNotes(true)}><NotebookPen/>观察者笔记</button>
    </nav>
    {!notes && <Scroller update={live.messages}>
      {!live.messages.length && <p className="empty-feed">开赛后将在这里播报战场喊话、赛后发言与脚本更新。</p>}
      {live.messages.map((entry, index) => {
        const label = '第 ' + entry.round + ' 轮'
        if ('type' in entry) {
          if (entry.type === 'compile') return <CompileBadge key={index} result={entry.result} inspect={inspect}
            name={label + ' · ' + nameOf(live, entry.result.botId)}/>
          const winners = entry.type === 'match' && entry.winners.map(id => nameOf(live, id)).join('、')
          return <div className="bulletin" key={index}><Radio/>{label} · {entry.type === 'match'
            ? '第 ' + entry.matchIndex + ' 局 · ' + entry.map + ' · ' + (winners ? winners + ' 获胜' : '平局')
            : [entry.mutation && '突变 · ' + entry.mutation, deltaText(entry.delta)].filter(Boolean).join(' · ')}</div>
        }
        return <article className="chat" key={index}>
          <Portrait color={entry.color}/>
          <div><strong style={{ color: entry.color }}>{entry.name}</strong>
            <time>{label} · {'tick' in entry ? '第 ' + entry.matchIndex + ' 局 ' + clock(entry.tick) : '赛后发言'}</time>
            <p>{entry.text}</p>
          </div>
        </article>
      })}
    </Scroller>}
    <div hidden={!notes} className="live-notes">
      {id ? <Chronicle key={id} id={id} revision={live.round + live.status}/> : <p className="empty-feed">开赛后即可编辑本赛季实录。</p>}
    </div>
  </aside>
}, (a, b) => a.live.messages === b.live.messages && a.live.status === b.live.status && a.live.round === b.live.round)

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

function Stage({ live: s, hint, error, initial }: { live: LiveState; hint: string; error: string; initial: LeagueConfig }) {
  const [agents, setAgents] = useState(initial.competitors.filter(c => c.enabled).map(c => c.id))
  const [target, inspect] = useState<Destination>()
  useEffect(() => inspect(undefined), [s.seasonId])
  const speaker = s.speakerId
  const reflection = s.text.match(/^##[ \t]+复盘与(?:思考|策略)[^\n]*\n([\s\S]*?)(?=^## |^```|(?![\s\S]))/m)?.[1].trim()
  const visibleThought = s.thinkingSource === 'raw_cot' ? s.thinking : reflection || s.thinking
  const thoughtTitle = s.thinkingSource === 'none' && s.thinking
    ? thinkingLabel(s).replace('未提供思考正文', 'CLI 公开摘要') : thinkingLabel(s)
  const bot = s.competitors.find(c => c.id === speaker)
  const seats = s.seasonId ? s.competitors : initial.competitors.filter(c => agents.includes(c.id))
  const scores = seats.map(c => ({ ...c, wins: 0, kills: 0, points: 0, ...s.standings.find(row => row.botId === c.id) }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills)

  return <>
    <CommandDesk initial={initial} running={s.running} agents={agents} setAgents={setAgents}/>
    <div className="broadcast">
      <div className="on-air">
        <Radio/><strong>{phase(s)}</strong>
        {s.seasonId && <>
          <span className="badge">{modeLabels[s.mode]}</span>
          {s.environment?.mutatorName && <span className="badge" title={s.environment.mutatorSummary}>{s.environment.mutatorName}</span>}
          <span>{s.mock ? '本地演练' : '真实 CLI'} · {s.rounds} 轮</span>
          <code>{s.seasonId}</code>
        </>}
        <small>{error || '直播信号已连接'}</small>
      </div>
      {s.error && <p className="agent-alert" role="alert">{s.error}</p>}
      <aside className="live-scores">
        <h2><Trophy/>{s.seasonId ? '实时积分榜' : '待赛阵容'}<small>胜 / 杀　　积分</small></h2>
        <div className="live-rows">
          {scores.map((row,i) => <article key={row.id} className={row.id === s.activeBotId ? 'speaking' : ''}>
            <span className="row-id">{String(i+1).padStart(2,'0')}</span>
            <i className="swatch-dot" style={{ background: row.color }}/>
            <strong title={row.name}>{row.name}</strong>
            <Led value={row.points} max={scores[0].points}/>
            <small>{row.wins}/{row.kills}</small>
            <b>{+row.points.toFixed(2)}</b>
          </article>)}
        </div>
        <div className="focused">
          <div className="focus-heading">
            <i className="swatch-dot" style={{ background: bot?.color ?? 'var(--signal)' }}/>
            <h3>{bot?.name ?? '模型信号'}</h3>
            {s.activeBotId && <b className="live-light"><i/>思考中</b>}
          </div>
          <Signal key={speaker} running={!!s.activeBotId} signal={s.activeBotId ? .4 + Math.min(.6, Math.log10(1+s.thinking.length+s.text.length)/6) : 0}
            title="推理终端 · 公开输出" time={new Date().toTimeString().slice(0,8)}
            lines={[phase(s), visibleThought.trim() || '等待公开思考',
              '思考 ' + visibleThought.length + ' 字 · 回复 ' + s.text.length + ' 字',
              s.speech || (s.activeBotId ? '正在接收' : s.compilation ? s.compilation.fallback ? '回退上版' : '编译通过' : '等待输出')]}/>
        </div>
      </aside>
      <div className="studio-grid" key={s.seasonId}>
        <section className="brain" style={{ borderTopColor: bot?.color }}>
          <div className="speaker">
            {bot ? <Portrait color={bot.color}/> : <Radio/>}
            <h3>{bot?.name ?? (s.running ? '战场实况' : '模型实时监控台')}</h3>
            {s.activeBotId ? <b className="live-light"><i/>输出中</b> : speaker && <small>上次输出</small>}
            <small>{hint || (s.activeBotId ? '第 ' + s.round + ' 轮' : statuses[s.status])}</small>
          </div>
          <div className="streams" key={s.round + '/' + speaker}>
            <h3><BrainCircuit/>{thoughtTitle}{s.mock && <small>本地模拟</small>}</h3>
            <TextStream text={visibleThought || s.speech} placeholder={s.activeBotId ? '等待公开复盘…' : s.speakerId ? '未提供公开复盘，可查阅下方回复与编译记录。' : '等待模型开始推演…'}/>
            <h3><Code2/>复盘推演与代码 <small>Response / Code</small></h3>
            <TextStream text={s.text || s.speech} placeholder="模型的战术笔记、赛后发言与 JavaScript 将在这里实时显示。"/>
          </div>
          {s.compilation && <CompileBadge key={s.compilation.round + '/' + s.compilation.botId} result={s.compilation} inspect={inspect}
            name={'第 ' + s.compilation.round + ' 轮 · ' + nameOf(s, s.compilation.botId)}/>}
        </section>
        <Channel live={s} inspect={inspect}/>
        {target && s.seasonId && <Detail id={s.seasonId} target={target} close={() => inspect(undefined)}/>}
      </div>
    </div>
  </>
}

export const LiveStudio = memo(function LiveStudio({ visible, onRunning }: {
  visible: boolean; onRunning: (running: boolean) => void
}) {
  const { live, error, hint } = useLive(onRunning)
  const config = useArchive<LeagueConfig>(visible && location.protocol !== 'file:' ? '/config' : '')
  if (!visible) return null
  return <main className="observatory studio">
    {config.error || (!live && error) ? <Offline error={config.error || error}/> :
      live && config.data ? <Stage live={live} error={error} hint={hint} initial={config.data}/> :
        <div className="obs-message paper">正在连接联赛信号…</div>}
  </main>
})
