import { useEffect, useRef, useState } from 'react'
import { Activity, BrainCircuit, CheckCircle2, FastForward, MessagesSquare, Radio, Trophy, X } from 'lucide-react'
import type { LiveReplayRef, LiveState } from '../../server/liveHub'
import type { ReplayData } from '../../server/types'
import { displaySpeech } from '../botStream'
import { roundPointPool, shortDraw } from '../engine/world'
import { clock } from '../game'
import { archivePath, leagueRequest, modeLabels } from '../league'
import { livePhaseLabel, liveStatuses, type LiveFocus } from '../liveStream'
import { GroupChatRoom } from './GroupChatRoom'
import { Portrait } from './BotDrawer'
import { ApprovalBanner, LiveRows, liveThought, ModelSignal, StreamTabs, TextStream } from './LiveStudio'
import { ReplayScreen, useReplaySettings } from './ReplayPlayer'

const pathOf = (r?: LiveReplayRef) => r ? archivePath(r.seasonId, r.folder, 'replay', { match: String(r.matchIndex) }) : ''
const roundLabel = (r: LiveReplayRef) => r.folder === 'verification' ? '终局验证' : `第 ${r.round} 轮`

interface Props {
  live: LiveState
  focus: LiveFocus
  error: string
  drawer: boolean
  setDrawer: (open: boolean) => void
}

// 按地址缓存正在播和紧随其后的一局。快照刷新不会重下，切台即取消无关请求。
function useLiveReplay(current: string, next: string) {
  const [cache, setCache] = useState<Record<string, { data?: ReplayData; error?: string }>>({})
  const pending = useRef(new Map<string, AbortController>())
  useEffect(() => {
    const requests = pending.current
    return () => {
      for (const request of requests.values()) request.abort()
      requests.clear()
    }
  }, [])
  useEffect(() => {
    const paths = [current, next].filter(Boolean)
    for (const [path, request] of pending.current) {
      if (paths.includes(path)) continue
      request.abort()
      pending.current.delete(path)
    }
    if (Object.keys(cache).some(path => !paths.includes(path))) {
      setCache(c => Object.fromEntries(Object.entries(c).filter(([path]) => paths.includes(path))))
    }
    for (const path of paths) {
      if (cache[path] || pending.current.has(path)) continue
      const request = new AbortController()
      pending.current.set(path, request)
      function done(entry: { data?: ReplayData; error?: string }) {
        if (request.signal.aborted) return
        setCache(c => ({ ...c, [path]: entry }))
      }
      leagueRequest<ReplayData>(path, { signal: request.signal }).then(data => done({ data }), err => done({ error: err.message }))
    }
  }, [current, next, cache])
  function retry() {
    pending.current.delete(current)
    setCache(entries => {
      const copy = { ...entries }
      delete copy[current]
      return copy
    })
  }
  return { ...cache[current], nextReady: !!cache[next], retry }
}

function preview({ stream, visibleThought }: ReturnType<typeof liveThought>) {
  if (!stream.text) return visibleThought || stream.speech
  return visibleThought && !stream.text.includes(visibleThought) ? visibleThought + '\n\n' + stream.text : stream.text
}

function StandbyGrid({ live, focus }: Pick<Props, 'live' | 'focus'>) {
  const compiled = new Map(live.messages.flatMap(m => 'type' in m && m.type === 'compile' && m.round === 0
    ? [[m.result.botId, m.result] as const] : []))
  const thought = liveThought(live, focus.id)
  const { bot, stream, thoughtTitle, status } = thought
  return <div className="live-standby">
    <div className="standby-head">
      <div>
        <span className="settlement-kicker">备战格纳库　/　{live.mock ? '本地演练' : '正式联赛'}</span>
        <h2><Radio/>{live.phase === 'seed' ? '第 0 轮 · 车手备战' : '首局进行中'}</h2>
        <p>共 {live.competitors.length} 辆战车 · 首局结束后自动切入战场</p>
      </div>
      <strong>{compiled.size} / {live.competitors.length} 已就绪</strong>
    </div>
    <div className="standby-roster">
      {live.competitors.map(c => {
        const current = live.activeBotIds.includes(c.id)
        const output = live.streams[c.id]
        const done = compiled.get(c.id)
        return <button key={c.id} aria-pressed={focus.id === c.id} onClick={() => focus.select(c.id)}
          className={'standby-card' + (current ? ' active' : done ? ' ready' : '')}
          style={{ borderTopColor: c.color }}>
          <Portrait color={c.color}/>
          <span><strong title={c.name}>{c.name}</strong>
            <small>{current ? `思考 ${output.thinking.length} · 回复 ${output.text.length}` : done?.fallback ? '启用备用脚本' : done ? '已就绪' : '排队待命'}</small>
          </span>
          {done && <CheckCircle2 className="ready-icon"/>}
        </button>
      })}
    </div>
    <section className="standby-stream">
      <h3><BrainCircuit/><span title={status}>{bot ? bot.name + ' · ' + (stream.status && stream.active ? stream.status : thoughtTitle) : '战场准备'}</span>
        {focus.pinned && <button onClick={() => focus.select()}>恢复自动跟随</button>}
      </h3>
      <TextStream key={bot?.id} text={preview(thought)}
        placeholder={stream.active ? '已发送赛前规则简报，等待车手回复…' : bot ? status : '等待首局信号…'}/>
    </section>
  </div>
}

function Overview({ live, focus }: Pick<Props, 'live' | 'focus'>) {
  const thought = liveThought(live, focus.id)
  return <div className="live-drawer-body">
    <section className="live-drawer-scores">
      <div className="live-subhead"><strong>实时积分榜</strong><small>每轮固定 {roundPointPool} 分池 · 胜 / 杀　积分</small></div>
      <LiveRows live={live} focus={focus}/>
    </section>
    <section className="live-drawer-brain">
      <StreamTabs live={live} focus={focus}/>
      <ModelSignal live={live} thought={thought}/>
      <TextStream key={thought.stream.round + '/' + focus.id} text={preview(thought)}
        placeholder="等待车手输出复盘与代码…"/>
    </section>
  </div>
}

function Lounge({ live }: { live: LiveState }) {
  const messages = live.messages.flatMap(m => 'type' in m ? [] : [m])
  return <div className="live-drawer-feed">
    {!messages.length && <p className="empty-feed">车手发言和战场无线电会显示在这里。</p>}
    {messages.reverse().map((entry, i) => <article className="chat" key={i}>
      <Portrait color={entry.color}/>
      <div>
        <strong style={{ color: entry.color }}>{entry.name}</strong>
        <time>第 {entry.round} 轮 · {'tick' in entry ? `第 ${entry.matchIndex} 局 · 无线电 ${clock(entry.tick)}` : '休息室'}</time>
        <p>{'tick' in entry ? entry.text : displaySpeech(entry.text)}</p>
      </div>
    </article>)}
  </div>
}

export function LiveArena({ live, focus, error, drawer, setDrawer }: Props) {
  const [selected, select] = useState('')
  const [auto, setAuto] = useState(true)
  const [selectedTab, setTab] = useState<'overview' | 'chat' | 'group' | 'events'>('overview')
  const tab = selectedTab === 'group' && !live.groupChat.length ? 'overview' : selectedTab
  const [events, setEvents] = useState<HTMLDivElement | null>(null)
  const settings = useReplaySettings()
  const queue = live.replays
  // 首次快照可能一次带来整轮。保持当前局不变，只有自然播完或手动选局才移动游标。
  const index = Math.max(0, queue.findIndex(r => pathOf(r) === selected))
  const current = queue[index]
  const path = pathOf(current)
  const next = pathOf(queue[index + 1])
  const replay = useLiveReplay(path, auto ? next : '')
  const waiting = queue.length - index - 1

  return <div className="workspace live-arena-workspace">
    <main className="arena live-arena-stage">
      <div className="map-bar live-arena-bar">
        <div className="live-bar-title">
          <b className={'live-pill' + (live.running ? ' on' : '')} title={live.seasonId ?? ''}>
            <i/>{live.running ? '实况转播' : liveStatuses[live.status]}
          </b>
          {current ? <>
            <strong>{roundLabel(current)} · 正在转播 {current.matchIndex}/{current.totalMatches} 局</strong>
            <span className="live-waiting">队列待播 {waiting} 局</span>
          </> : <strong>{livePhaseLabel(live)}</strong>}
          <span className="badge">{replay.data?.mutatorName || modeLabels[current?.mode ?? live.mode]}</span>
        </div>
        {current && <div className="live-bar-controls">
          <select aria-label="选择实况局次" value={path} onChange={e => select(e.target.value)}>
            {queue.map(r => <option key={pathOf(r)} value={pathOf(r)}>
              {roundLabel(r)} · {r.matchIndex} · {r.mapName}
              {r.winnerBotIds?.length === 0 && ' · ' + shortDraw(r.standings.filter(t => t.hp > 0).length)}
            </option>)}
          </select>
          <button aria-pressed={auto} onClick={() => setAuto(a => !a)}>自动连播</button>
          <button className="outline" disabled={!waiting} onClick={() => select(pathOf(queue.at(-1)))}>
            <FastForward/>跳到最新局
          </button>
        </div>}
      </div>
      <ApprovalBanner live={live}/>
      {(error || live.error) && <p className="agent-alert" role="alert">{error || live.error}</p>}
      {!current ? <StandbyGrid live={live} focus={focus}/> : replay.data ? <ReplayScreen
        data={replay.data} round={current.round} settings={settings}
        live={{ auto, events, next: next && (!auto || replay.nextReady) ? () => select(next) : undefined,
          showEvents: () => { setDrawer(true); setTab('events') } }}/>
        : <div className="live-loading">{replay.error ? <div role="alert">{replay.error}
          <button className="outline" onClick={replay.retry}>重试</button></div> : '正在读取战场数据…'}</div>}
    </main>
    {drawer && <aside className="drawer live-drawer">
      <div className="drawer-title">
        <nav className="live-drawer-tabs" aria-label="实况侧栏">
          <button aria-pressed={tab === 'overview'} onClick={() => setTab('overview')}><Trophy/>战况</button>
          <button aria-pressed={tab === 'chat'} onClick={() => setTab('chat')}><MessagesSquare/>发言</button>
          {!!live.groupChat.length && <button aria-pressed={tab === 'group'} onClick={() => setTab('group')}>群聊 {live.groupChat.length}</button>}
          <button aria-pressed={tab === 'events'} onClick={() => setTab('events')}><Activity/>事件</button>
        </nav>
        <button className="icon close-mobile" aria-label="收起侧栏" onClick={() => setDrawer(false)}><X/></button>
      </div>
      {tab === 'overview' && <Overview live={live} focus={focus}/>}
      {tab === 'chat' && <Lounge live={live}/>}
      {tab === 'group' && <GroupChatRoom live key={live.groupChat[0].targetRound}
        messages={live.groupChat} roster={live.squadRoster} competitors={live.competitors}/>}
      {tab === 'events' && <div className="live-drawer-events" ref={setEvents}>
        {!replay.data && <p className="empty-feed">等待对局战报…</p>}
      </div>}
    </aside>}
  </div>
}
