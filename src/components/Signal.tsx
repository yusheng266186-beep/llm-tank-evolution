import { useEffect, useRef } from 'react'
import { distance, getState } from '../engine/world'
import type { Tank } from '../engine/types'
import { clock, type Game } from '../game'

export function Led({ value, max }: { value: number; max: number }) {
  return <span className="led" aria-hidden><i style={{ width: (max ? Math.min(100, 100*value/max) : 0) + '%' }}/></span>
}

export function timestamp(tick: number) {
  return clock(tick) + '.' + String(Math.floor(tick % 60 * 1000 / 60)).padStart(3, '0')
}

// 波形显示控制指令或公开文本的活动强度，停帧时保留最后一次采样。
function Waveform({ running, signal }: { running: boolean; signal: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const level = useRef(signal)
  useEffect(() => { level.current = signal }, [signal])
  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    let raf: number, last = 0, phase = 0
    const animate = running && !matchMedia('(prefers-reduced-motion: reduce)').matches
    function paint(now: number) {
      if (animate) raf = requestAnimationFrame(paint)
      if (now && now-last < 32) return
      last = now
      const w = el.clientWidth, h = el.clientHeight, scale = devicePixelRatio
      if (!w || !h) return
      if (el.width !== Math.round(w*scale) || el.height !== Math.round(h*scale)) {
        el.width = Math.round(w*scale)
        el.height = Math.round(h*scale)
        ctx.setTransform(scale,0,0,scale,0,0)
      }
      ctx.clearRect(0,0,w,h)
      ctx.fillStyle = '#22d3ee70'
      ctx.fillRect(0,h/2,w,1)
      const energy = level.current
      phase += animate ? .09 : 0
      ctx.beginPath()
      for (let x=1; x<w; x+=4) {
        const u = x/w
        const group = (.5+.5*Math.sin(31*u+phase))**5
        const pulse = (.5+.5*Math.cos(14*u-phase*.7+2))**2
        const peak = (.09+.76*group+.2*pulse)*(.34+.66*pulse)
        const amp = 1+h*.45*energy*peak*(.71+.29*Math.sin(1.7*x+phase*3))
        ctx.moveTo(x,h/2-amp)
        ctx.lineTo(x,h/2+amp)
      }
      ctx.shadowColor = '#22d3ee'
      ctx.shadowBlur = 3
      ctx.strokeStyle = '#8aeeff'
      ctx.lineWidth = 1.65
      ctx.stroke()
      ctx.shadowBlur = 0
    }
    paint(0)
    const resize = new ResizeObserver(() => { if (!animate) paint(0) })
    resize.observe(el)
    return () => { cancelAnimationFrame(raf); resize.disconnect() }
  }, [running])
  return <canvas className="waveform" aria-label="思维活动波形" ref={canvas}/>
}

const stages = ['OBSERVE','PREDICT','EVALUATE','DECIDE']
export function Signal({ running, signal, time, lines, title }: {
  running: boolean; signal: number; time: string; lines: string[]; title: string
}) {
  return <section className="signal">
    <Waveform running={running} signal={signal}/>
    <div className="terminal">
      <h4>{title}</h4>
      {lines.map((line,i) => <div className="log-line" key={stages[i]} title={line}>
        <time>[{time}]</time><b>{stages[i]}</b><span>{line}</span>
      </div>)}
    </div>
  </section>
}

export function BattleSignal({ game, tank }: { game: Game; tank?: Tank }) {
  const { world, rules } = game
  const time = timestamp(world.tick)
  if (!tank) return <Signal running={false} signal={0} time={time} title="战术终端"
    lines={['无活动车辆','等待目标','遥测中断','等待部署']}/>
  const { enemies, bullets } = getState(world, tank, rules)
  const nearest = enemies.sort((a,b) => distance(a,tank)-distance(b,tank))[0]
  const cmd = game.decisions.get(tank.id)
  const move = cmd?.move ?? 0, turn = cmd?.turn ?? 0
  const flight = nearest ? distance(tank, nearest) / rules.bulletSpeed : 0
  const target = nearest ? '最近 · ' + nearest.name : '视野内无敌车'
  const projected = nearest ? Math.round(nearest.x+nearest.vx*flight) + ', ' + Math.round(nearest.y+nearest.vy*flight) : '—'
  const action = (move > 0 ? '前进' : move < 0 ? '倒车' : '驻车') +
    (turn > .1 ? ' · 右转' : turn < -.1 ? ' · 左转' : '') + (cmd?.fire ? ' · 开火' : '')
  const signal = cmd ? .45 + .27*Math.abs(move) + .15*Math.abs(turn) + (cmd.fire ? .25 : 0) : 0
  return <Signal running={!game.paused && !game.result && !!cmd} signal={signal}
    time={time} title="战术终端 · 遥测与指令" lines={[
      target, nearest ? '+' + flight.toFixed(2) + ' s  (' + projected + ')' : '无预测',
      '可见弹体 ' + bullets.length + ' · 冷却 ' + tank.cooldown.toFixed(2) + ' s', cmd ? action : '等待指令',
    ]}/>
}
