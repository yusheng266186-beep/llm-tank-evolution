import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Circle, Maximize, Pause, Play, Square, X } from 'lucide-react'
import type { Game } from '../game'
import { createBroadcast, videoHeight, videoWidth } from '../renderer/broadcast'
import { enableAudio, recordingAudio, releaseAudio } from '../renderer/sound'

type Source = { game: Game; replay?: never } | { game?: never; replay: {
  renderer: RefObject<ReturnType<typeof createBroadcast> | null>
  paused: boolean
  ended: boolean
  toggle: () => void
  speed: number
  setSpeed: (value: number) => void
  redraw: () => void
} }

function record(canvas: HTMLCanvasElement, ended: (message: string) => void) {
  if (!canvas.captureStream || !window.MediaRecorder || !window.AudioContext) throw new Error('当前浏览器不支持合轨录屏')
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(t => MediaRecorder.isTypeSupported(t))
  if (!mimeType) throw new Error('当前浏览器不支持 WebM 音画录制')
  const audio = recordingAudio()
  let stream: MediaStream | undefined
  const release = () => {
    stream?.getVideoTracks().forEach(track => track.stop())
    releaseAudio(audio)
  }
  try {
    stream = canvas.captureStream(60)
    stream.addTrack(audio.stream.getAudioTracks()[0])
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 160_000 })
    const chunks: Blob[] = []
    let error = ''
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
    recorder.onerror = () => { error = '浏览器录屏中断，请检查编码器与可用内存。' }
    recorder.onstop = () => {
      release()
      if (chunks.length) {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }))
        link.download = 'tank-evolution-' + Date.now() + '.webm'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      }
      ended(error || (chunks.length ? '' : '未录到有效画面，请重新录制。'))
    }
    recorder.start(1000)
    return recorder
  } catch (error) {
    release()
    throw error
  }
}

export function BroadcastView({ game, replay, close }: Source & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const sandboxRenderer = useRef<ReturnType<typeof createBroadcast>>(null)
  const renderer = replay?.renderer ?? sandboxRenderer
  const recorder = useRef<MediaRecorder | null>(null)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(true)
  const [sandboxSpeed, setSandboxSpeed] = useState(game?.speed ?? 1)
  const [sandboxPaused, pause] = useState(game?.paused ?? true)
  const { paused, speed, setSpeed } = replay ?? { paused: sandboxPaused, speed: sandboxSpeed, setSpeed: setSandboxSpeed }
  const hide = useRef(0)
  function reveal() {
    setVisible(true)
    window.clearTimeout(hide.current)
    hide.current = window.setTimeout(() => setVisible(false), 2300)
  }
  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }
  function toggle() {
    enableAudio()
    if (game) {
      game.pause()
      pause(game.paused)
    } else replay.toggle()
    reveal()
  }
  function capture() {
    if (recording) return stop()
    setError('')
    try {
      recorder.current = record(canvas.current!, message => {
        setRecording(false)
        setError(message)
        recorder.current = null
      })
      setRecording(true)
      if (paused) toggle()
      reveal()
    } catch (err) {
      setError('无法录屏 · ' + String(err))
    }
  }

  useLayoutEffect(() => {
    if (game) game.speed = speed
  }, [speed, game])

  useLayoutEffect(() => {
    if (replay?.ended) {
      stop()
      reveal()
    }
  }, [replay?.ended])

  useLayoutEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    reveal()
    const render = renderer.current = createBroadcast(canvas.current!)
    let raf = 0, ended = 0
    // 录像和转播复用主画布的播放时钟，只有本地沙盒需要在这里驱动物理。
    if (game) {
      const update = (now: number) => {
        game.animate(now)
        pause(game.paused)
        if (!game.result) ended = 0
        else if (!ended) ended = now
        render.draw(game.world, game.rules, game.paused ? 0 : game.speed, game.roundNumber, ended ? (now - ended) / 1000 : 0)
        raf = requestAnimationFrame(update)
      }
      update(performance.now())
    }
    return () => {
      cancelAnimationFrame(raf)
      renderer.current = null
      clearTimeout(hide.current)
      stop()
      modal.close()
    }
  }, [game, renderer])

  function exit() {
    stop()
    close()
  }
  async function full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await screen.current!.requestFullscreen()
    } catch (err) {
      setError('无法全屏 · ' + String(err))
    }
  }
  return <dialog className="director" ref={dialog} aria-label="16:9 广播模式" onCancel={e => { e.preventDefault(); exit() }}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.key === 'Escape') { e.preventDefault(); exit() }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle() }
    }}>
    <div ref={screen} className="director-screen" onPointerMove={reveal} onPointerDown={reveal} data-show={visible || !!error}>
      <canvas width={videoWidth} height={videoHeight} ref={canvas} aria-label="广播画面，点选坦克或排行追踪"
        onClick={e => {
          const r = e.currentTarget.getBoundingClientRect()
          renderer.current?.select((e.clientX - r.left) / r.width * videoWidth, (e.clientY - r.top) / r.height * videoHeight)
          if (replay?.paused) replay.redraw()
        }}/>
      <nav aria-label="导播控制" onFocus={reveal}>
        <button onClick={toggle}>{paused ? <Play/> : <Pause/>}{paused ? '播放' : '暂停'}</button>
        {[.5, 1, 2, 4, 8].map(n => <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}
        <button className="record" aria-pressed={recording} onClick={capture}>
          {recording ? <Square fill="currentColor"/> : <Circle fill="currentColor"/>}{recording ? '停止并下载' : '合轨录屏'}
        </button>
        <button onClick={full}><Maximize/>全屏</button>
        <button onClick={exit}><X/>退出</button>
      </nav>
      {error && <button className="record-error" role="alert" onClick={() => setError('')}>{error}<X/></button>}
    </div>
  </dialog>
}
