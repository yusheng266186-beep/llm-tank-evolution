import { useLayoutEffect, useRef, useState } from 'react'
import { Activity, Crosshair, Grid2X2, MessageCircle, Pause, Play, StepBack, StepForward, Tv, Trophy, Vibrate } from 'lucide-react'
import type { ReplayData, RoundSummary, Season } from '../../server/types'
import { DT, type Layers } from '../engine/types'
import { clock } from '../game'
import { archivePath, useArchive } from '../league'
import { createBattleRenderer, viewHeight, viewWidth } from '../renderer/canvas'
import { BroadcastView } from './BroadcastView'
import { Led } from './Signal'
import { frameAt, replayWorld } from '../renderer/replay'

const overlays = [['speech', '喊话', MessageCircle], ['grid', '网格', Grid2X2], ['aim', '瞄准线', Crosshair], ['shake', '震屏', Vibrate]] as const
const time = (tick: number) => clock(tick) + '.' + String(Math.floor(tick % 60 * 100 / 60)).padStart(2, '0')

export function Playback({ data, round = 1 }: { data: ReplayData; round?: number }) {
  const [broadcasting, setBroadcasting] = useState(false)
  const { frames, durationTicks, reports } = data
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [index, setIndex] = useState(0)
  const [layers, setLayers] = useState<Layers>({ speech: true, grid: true, aim: false, vision: false, shake: true })
  const position = useRef(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const draw = useRef<(index: number, layers: Layers, speed: number) => void>(null)
  const last = frames.length - 1
  const tick = frames[index].tick

  useLayoutEffect(() => {
    const render = createBattleRenderer(canvas.current!)
    const readFrame = replayWorld(data)
    let redraw: () => void
    draw.current = (index, layers, speed) => {
      const w = readFrame(index, Math.min(position.current, data.durationTicks))
      const extra = Math.max(0, position.current - data.durationTicks) * DT
      redraw = () => render(w, w.tanks.filter(t => t.hp > 0), layers, data.rules.vision, speed, extra)
      redraw()
    }
    const observer = new ResizeObserver(() => redraw())
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [data])

  useLayoutEffect(() => {
    if (!playing) draw.current!(index, layers, 0)
  }, [index, layers, data, playing])

  useLayoutEffect(() => {
    if (!playing) return
    let raf: number, previous = performance.now()
    function update(now: number) {
      position.current += (now - previous) * speed / (1000 * DT)
      previous = now
      const current = frameAt(frames, position.current)
      draw.current!(current, layers, speed)
      setIndex(current)
      if ((position.current - durationTicks) * DT >= 1.45) setPlaying(false)
      else raf = requestAnimationFrame(update)
    }
    raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, durationTicks, frames, layers])

  function seek(target: number) {
    position.current = frames[target].tick
    if (!playing && index === target) draw.current!(target, layers, 0)
    setIndex(target)
    setPlaying(false)
  }
  function toggle() {
    if (!playing && index === last) seek(0)
    setPlaying(!playing)
  }

  const living = frames[index].tanks.filter(t => t[5] > 0).length
  return <div className="replay-layout">
    <section className="replay-screen">
      <div className="replay-board">
        <canvas ref={canvas} width={viewWidth} height={viewHeight} aria-label="战局录像" onClick={toggle}/>
      </div>
      <div className="transport">
        <div className="transport-row">
          <time>{time(tick)}</time>
          <input type="range" aria-label="录像进度" min={0} max={last} value={index}
            onChange={e => seek(+e.target.value)}/>
          <time>{time(durationTicks)}</time>
        </div>
        {broadcasting && <BroadcastView data={data} round={round} start={position.current} close={tick => {
          seek(frameAt(frames, tick))
          setBroadcasting(false)
        }}/>}
        <div className="transport-row replay-tools">
          <button className="icon" title="上一帧" disabled={!index} onClick={() => seek(index - 1)}><StepBack/></button>
          <button className="primary icon" title={playing ? '暂停录像' : '播放录像'} onClick={toggle}>
            {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
          </button>
          <button className="icon" title="下一帧" disabled={index === last} onClick={() => seek(index + 1)}><StepForward/></button>
          <small>帧 {index} / {last}</small>
          <div className="obs-options">
            {[.5, 1, 2, 4, 8].map(n => <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}
          </div>
          <button className="outline" onClick={() => { setPlaying(false); setBroadcasting(true) }}><Tv/>16:9 广播模式</button>
          <div className="overlay-toggles">{overlays.map(([key, text, Icon]) =>
            <button key={key} aria-label={text} title={text} aria-pressed={layers[key]}
              onClick={() => setLayers({ ...layers, [key]: !layers[key] })}><Icon/><span>{text}</span></button>)}
          </div>
        </div>
      </div>
    </section>
    <aside className="match-events">
      <section className="replay-status">
        <strong>{data.mapName}</strong><Led value={living} max={data.bots.length}/>
        <span>存活 {living} / {data.bots.length}</span>
      </section>
      <h3><Activity/>本局战报 <small>{reports.length} 条</small></h3>
      <small>点击事件，回看发生前 1.5 秒</small>
      <div>{reports.map((event, i) =>
        <button key={i} className={event.tick <= tick ? 'past' : ''}
          onClick={() => seek(frameAt(frames, event.tick - 1.5 / DT))}>
          <time>{clock(event.tick)}</time><i className="swatch-dot" style={{ background: event.color }}/>
          <span>{event.text}</span>
        </button>)}</div>
    </aside>
  </div>
}

export function ReplayPlayer({ season, round }: { season: Season; round: RoundSummary }) {
  const [match, setMatch] = useState(round.matches[0].matchIndex)
  const { data, error } = useArchive<ReplayData>(archivePath(season.id, round.folder, 'replay', { match: String(match) }))
  return <>
    <nav className="matches" aria-label="本轮局次">
      {round.matches.map(m => {
        const winner = m.winnerBotIds?.length > 1 ? '联军' : season.config.competitors.find(c => c.id === m.winnerBotId)?.name
        return <button key={m.matchIndex} aria-pressed={m.matchIndex === match} onClick={() => setMatch(m.matchIndex)}>
          <strong>第 {m.matchIndex} 局 · {m.mapName}</strong>
          <small><Trophy/>{winner ? winner + ' 获胜' : '平局'}</small>
        </button>
      })}
    </nav>
    {data ? <Playback key={match} data={data} round={round.round}/> : <p className="obs-message">{error || '正在读取录像…'}</p>}
  </>
}
