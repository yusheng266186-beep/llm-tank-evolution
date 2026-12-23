import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Activity, CircleDashed, Crosshair, Grid2X2, MessageCircle, Pause, Play, RotateCcw, StepBack, StepForward, Tv, Trophy, Vibrate } from 'lucide-react'
import type { ReplayData, RoundSummary, Season } from '../../server/types'
import { DT, type Layers } from '../engine/types'
import { shortDraw } from '../engine/world'
import { clock } from '../game'
import { archivePath, useArchive } from '../league'
import { createBattleRenderer, viewHeight, viewWidth } from '../renderer/canvas'
import type { createBroadcast } from '../renderer/broadcast'
import { enableAudio } from '../renderer/sound'
import { BroadcastView } from './BroadcastView'
import { Led } from './Signal'
import { frameAt, replayWorld } from '../renderer/replay'

const overlays = [
  ['speech', '喊话', MessageCircle], ['grid', '网格', Grid2X2], ['aim', '瞄准线', Crosshair],
  ['vision', '视野圈', CircleDashed], ['shake', '震屏', Vibrate],
] as const
const time = (tick: number) => clock(tick) + '.' + String(Math.floor(tick % 60 * 100 / 60)).padStart(2, '0')

export function useReplaySettings() {
  const [speed, setSpeed] = useState(1)
  const [layers, setLayers] = useState<Layers>({ speech: true, grid: true, aim: false, vision: false, shake: true })
  const [broadcasting, setBroadcasting] = useState(false)
  return { speed, setSpeed, layers, setLayers, broadcasting, setBroadcasting }
}

interface LiveControls {
  auto: boolean
  next?: () => void
  events: HTMLDivElement | null
  showEvents: () => void
}

export function ReplayScreen({ data, round, settings, live }: {
  data: ReplayData; round: number; settings: ReturnType<typeof useReplaySettings>; live?: LiveControls
}) {
  const { speed, setSpeed, layers, setLayers, broadcasting, setBroadcasting } = settings
  const { frames, durationTicks, reports } = data
  const initial = live ? 'playing' : 'paused'
  const [status, setStatus] = useState<'playing' | 'paused' | 'ended'>(initial)
  const [cursor, setCursor] = useState({ frames, index: 0 })
  const index = cursor.frames === frames ? cursor.index : 0
  const playing = status === 'playing'
  const position = useRef(0)
  const director = useRef<ReturnType<typeof createBroadcast>>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const draw = useRef<(speed: number) => number>(null)
  const last = frames.length - 1
  const tick = frames[index].tick

  const readFrame = useMemo(() => replayWorld(data), [data])
  // 连播换局只换数据和游标，保留导播台、全屏状态与播放设置。
  useLayoutEffect(() => {
    if (cursor.frames !== frames) {
      position.current = 0
      setCursor({ frames, index: 0 })
      setStatus(initial)
    }
  }, [cursor.frames, frames, initial])

  useLayoutEffect(() => {
    const render = broadcasting ? undefined : createBattleRenderer(canvas.current!)
    draw.current = speed => {
      const t = Math.min(position.current, durationTicks)
      const i = frameAt(frames, t)
      const w = readFrame(i, t)
      const extra = (position.current - t) * DT
      if (render) render(w, w.tanks.filter(t => t.hp > 0), layers, data.rules.vision, speed, extra)
      else director.current!.draw(w, data.rules, speed, round, extra, layers)
      return i
    }
    draw.current(0)
    if (broadcasting) return
    const observer = new ResizeObserver(() => draw.current!(0))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [data, durationTicks, frames, layers, readFrame, broadcasting, round])

  // 只在播放中持有一个时钟。推流、积分和队列变化都不重建动画循环。
  useLayoutEffect(() => {
    if (!playing) return
    let raf: number, previous = performance.now()
    function update(now: number) {
      const elapsed = Math.max(0, Math.min(100, now - previous))
      previous = now
      position.current += elapsed * speed / (1000 * DT)
      const index = draw.current!(speed)
      setCursor(c => c.index === index ? c : { frames, index })
      if ((position.current - durationTicks) * DT >= 1.45) setStatus('ended')
      else raf = requestAnimationFrame(update)
    }
    raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, durationTicks, frames])

  // 自然播完才续播，下一局晚到也能唤醒。手动暂停和拖到片尾都保留原位。
  const advance = live?.auto && cursor.frames === frames && status === 'ended' ? live.next : undefined
  useLayoutEffect(() => { advance?.() }, [advance])

  function seek(tick: number, play = false) {
    position.current = Math.max(0, Math.min(tick, durationTicks))
    setCursor({ frames, index: draw.current!(0) })
    setStatus(play ? 'playing' : 'paused')
  }
  function toggle() {
    enableAudio()
    if (!playing && index === last) seek(0, true)
    else setStatus(playing ? 'paused' : 'playing')
  }
  function review(tick: number) {
    enableAudio()
    seek(tick - 1.5 / DT, true)
  }

  const living = frames[index].tanks.filter(t => t[5] > 0).length
  const future = reports.findIndex(r => r.tick > tick)
  const recent = reports[(future < 0 ? reports.length : future) - 1]
  const winners = data.winnerBotIds ?? (data.winnerBotId ? [data.winnerBotId] : [])
  const events = (!live || live.events) && <>
    <small>点击事件，从发生前 1.5 秒开始播放</small>
    <div>{reports.map((event, i) =>
      <button key={i} className={event.tick <= tick ? 'past' : ''} onClick={() => review(event.tick)}>
        <time>{clock(event.tick)}</time><i className="swatch-dot" style={{ background: event.color }}/>
        <span>{event.text}</span>
      </button>)}</div>
  </>
  return <>
    <section className={live ? 'live-screen' : 'replay-screen'}>
      <div className="replay-board">
        <canvas ref={canvas} width={viewWidth} height={viewHeight} aria-label={live ? '实况转播战场' : '战局录像'} onClick={toggle}/>
        {live && status === 'ended' && <div className="live-finish-banner">
          <strong><Trophy/>{winners.length > 1 ? '联军获胜' : winners.length
            ? (data.bots.find(b => b.id === winners[0])?.name ?? winners[0]) + ' 获胜' : shortDraw(frames[last].tanks.filter(t => t[5] > 0).length)}</strong>
          <button className="outline" onClick={() => seek(0, true)}><RotateCcw/>重播本局</button>
          {live.next && <button className="primary" onClick={live.next}>播放下一局</button>}
        </div>}
      </div>
      <div className="transport">
        <div className="transport-row">
          <time>{time(tick)}</time>
          <input type="range" aria-label={live ? '实况进度' : '录像进度'} min={0} max={last} value={index}
            onChange={e => seek(frames[+e.target.value].tick)}/>
          <time>{time(durationTicks)}</time>
        </div>
        <div className="transport-row replay-tools">
          <button className="icon" title="上一帧" disabled={!index} onClick={() => seek(frames[index - 1].tick)}><StepBack/></button>
          <button className="primary icon" title={live ? playing ? '暂停转播' : '继续转播' : playing ? '暂停录像' : '播放录像'} onClick={toggle}>
            {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
          </button>
          <button className="icon" title="下一帧" disabled={index === last} onClick={() => seek(frames[index + 1].tick)}><StepForward/></button>
          <small>{live && `存活 ${living}/${data.bots.length} · `}帧 {tick}/{durationTicks}</small>
          <div className="obs-options">
            {[.5, 1, 2, 4, 8].map(n => <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}
          </div>
          <button className="outline" onClick={() => setBroadcasting(true)}><Tv/>16:9 广播模式</button>
          <div className="overlay-toggles">{overlays.map(([key, text, Icon]) =>
            <button key={key} aria-label={text} title={text} aria-pressed={layers[key]}
              onClick={() => setLayers({ ...layers, [key]: !layers[key] })}><Icon/><span>{text}</span></button>)}
          </div>
        </div>
      </div>
      {live && <footer className="arena-footer live-arena-footer">
        <button onClick={live.showEvents}><Activity/>本局战报 · {reports.length}</button>
        {recent ? <button className="event" title="回看事件前 1.5 秒" onClick={() => review(recent.tick)}>
          <time>{clock(recent.tick)}</time><i style={{ background: recent.color }}/><span>{recent.text}</span>
        </button> : <small>等待交火…</small>}
      </footer>}
      {broadcasting && <BroadcastView close={() => setBroadcasting(false)} replay={{
        renderer: director, paused: !playing, ended: status === 'ended', speed, setSpeed, toggle,
        redraw: () => draw.current!(0),
      }}/>}
    </section>
    {live ? live.events && createPortal(events, live.events) : <aside className="match-events">
      <section className="replay-status">
        <strong>{data.mapName}</strong><Led value={living} max={data.bots.length}/>
        <span>存活 {living} / {data.bots.length}</span>
      </section>
      <h3><Activity/>本局战报 <small>{reports.length} 条</small></h3>
      {events}
    </aside>}
  </>
}

export function Playback({ data, round = 1 }: { data: ReplayData; round?: number }) {
  const settings = useReplaySettings()
  return <div className="replay-layout">
    <ReplayScreen key={round + '/' + data.matchIndex} data={data} round={round} settings={settings}/>
  </div>
}

export function ReplayPlayer({ season, round }: { season: Season; round: RoundSummary }) {
  const [match, setMatch] = useState(round.matches[0].matchIndex)
  const settings = useReplaySettings()
  const { data, error } = useArchive<ReplayData>(archivePath(season.id, round.folder, 'replay', { match: String(match) }))
  return <>
    <nav className="matches" aria-label="本轮局次">
      {round.matches.map(m => {
        const ids = m.winnerBotIds ?? (m.winnerBotId ? [m.winnerBotId] : [])
        const winner = ids.length > 1 ? '联军' : season.config.competitors.find(c => c.id === ids[0])?.name ?? ids[0]
        return <button key={m.matchIndex} aria-pressed={m.matchIndex === match} onClick={() => setMatch(m.matchIndex)}>
          <strong>第 {m.matchIndex} 局 · {m.mapName}</strong>
          <small><Trophy/>{winner ? winner + ' 获胜' : shortDraw(m.standings.filter(t => t.hp > 0).length)}</small>
        </button>
      })}
    </nav>
    {data ? <div className="replay-layout"><ReplayScreen data={data} round={round.round} settings={settings}/></div> : <p className="obs-message">{error || '正在读取录像…'}</p>}
  </>
}
