import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  Activity, Check, ChevronDown, ChevronUp, CircleDashed, Crosshair,
  Tv, Dices, Eraser, Grid2X2, Layers, Map as MapIcon, MessageCircle, MousePointer2,
  Crown, Flag, Shuffle, Swords, Vibrate, Waypoints, PackageOpen, ScanLine, Trash2, Trophy, X,
} from 'lucide-react'
import { BroadcastView } from './BroadcastView'
import { emptyMap, presets, randomMap } from '../engine/maps'
import { modeLabels } from '../league'
import { gameModes, TILE, type Point, type Tool } from '../engine/types'
import { distance, dropItem, landing, paint } from '../engine/world'
import { clock, type Game } from '../game'
import { createRenderer, toWorld, viewHeight, viewWidth } from '../renderer/canvas'
import { pickup, terrain } from '../renderer/pieces'
import { type Popup, type TogglePopup, Switch } from './TopBar'

interface Props { game: Game; refresh: () => void }
const tools: [Tool, string][] = [
  ['select', '手操 / 选择与拖拽'], [1, '钢墙 · 不可破坏'], [2, '砖墙 · 3 格耐久'],
  [3, '泥地 · 移速 55%'], [4, '加速带 · 移速 145%'], [0, '橡皮擦'],
  ['heal', '血包 · 回复 40%'], ['rapid', '极速 · 8 秒双倍射速'], ['shield', '护盾 · 抵挡一发炮弹'], ['drop', '空降选中模型'],
]
const layers = [
  ['aim', '瞄准线', Crosshair], ['vision', '视野圈', CircleDashed], ['grid', '坐标网格', Grid2X2], ['speech', '喊话气泡', MessageCircle], ['shake', '击毁震屏', Vibrate],
] as const

function ToolIcon({ tool }: { tool: Exclude<Tool, 'select' | 0 | 'drop'> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 64, 64)
    ctx.save()
    if (typeof tool === 'number') {
      ctx.scale(1.6, 1.6)
      terrain(ctx, tool)
    } else {
      ctx.translate(32, 32)
      ctx.scale(1.85, 1.85)
      pickup(ctx, tool)
    }
    ctx.restore()
  }, [tool])
  return <canvas ref={ref} width="64" height="64"/>
}

function ToolRail({ game, refresh }: Props) {
  const selected = game.bots.find(b => b.id === game.selected)
  return <nav className="tool-rail" aria-label="战场工具">
    {tools.map(([tool, title]) => <button key={tool} data-tip={tool === 'drop' && selected ? '空降 · ' + selected.name : title}
      aria-label={title} aria-pressed={game.tool === tool} disabled={tool === 'drop' && !selected}
      onClick={() => { game.useTool(tool); refresh() }}>
      {tool === 'select' ? <MousePointer2 fill="currentColor"/> : tool === 0 ? <Eraser/> : tool === 'drop' ? <PackageOpen/> : <ToolIcon tool={tool}/>}
    </button>)}
  </nav>
}

export function LayerPanel({ game, refresh, close }: Props & { close: () => void }) {
  return <section className="popover layer-panel" data-popup>
    <div className="panel-title"><Layers/>调试图层<button className="icon" aria-label="关闭图层" onClick={close}><X/></button></div>
    {layers.map(([key, label, Icon]) => <div key={key} className="flag"><Icon/>{label}
      <Switch label={label} checked={game.layers[key]} toggle={() => { game.toggleLayer(key); refresh() }}/>
    </div>)}
    {game.layers.vision && !game.rules.vision && <small>当前全图可见，调小规则中的视野半径即可显示视野圈。</small>}
  </section>
}

const modes = [['ffa', Swords], ['boss', Crown], ['koth', Flag], ['ricochet', Waypoints], ['mutator', Shuffle]] as const

function MapBar({ game, popup, toggle, refresh }: Props & { popup: Popup; toggle: TogglePopup }) {
  function select(index: number) {
    game.setMap(index)
    toggle(null)
    refresh()
  }
  const ModeIcon = modes.find(([mode]) => mode === game.mode)![1]
  const { mutatorName, mutatorSummary } = game.world.scenario
  return <div className="map-bar">
    <div className="map-controls mode-controls" data-popup>
      <button aria-label="切换模式" aria-expanded={popup === 'modes'} title={gameModes[game.mode].description}
        onClick={() => toggle('modes')}><ModeIcon/>{modeLabels[game.mode]}<ChevronDown/></button>
      {mutatorName && <button className="next-mutator" aria-label="切换下一突变" title={mutatorSummary + ' 点击切换下一突变'}
        onClick={() => { game.nextMutation(); toggle(null); refresh() }}><Shuffle/>{mutatorName}</button>}
      {popup === 'modes' && <div className="map-menu mode-menu popover">
        {modes.map(([mode, Icon]) => <button key={mode} onClick={() => { game.setMode(mode); toggle(null); refresh() }}>
          <Icon/><span>{modeLabels[mode]}<small>{gameModes[mode].description}</small></span>{game.mode === mode && <Check/>}
        </button>)}
      </div>}
    </div>
    <div className="map-controls" data-popup>
      <button aria-label="切换地图" aria-expanded={popup === 'maps'} onClick={() => toggle('maps')}>
        <MapIcon/>{presets[game.mapIndex]}<ChevronDown/>
      </button>
      <button aria-label="随机对称地图" title="随机对称地图" onClick={() => select(randomMap)}><Dices/></button>
      <button aria-label="清空场地" title="清空场地" onClick={() => select(emptyMap)}><Trash2/></button>
      {popup === 'maps' && <div className="map-menu popover">
        {presets.slice(0, randomMap).map((name, i) => <button key={name} onClick={() => select(i)}>{name}{game.mapIndex === i && <Check/>}</button>)}
      </div>}
    </div>
    <ToolRail game={game} refresh={refresh}/>
    <div className="status">
      <b className={game.paused || game.result ? 'stopped' : ''}><i/>{game.result ? '已结束' : game.paused ? '已暂停' : game.batch ? '测分中' : '交战中'}</b>
      <time>{clock(game.world.tick)}</time>
      <span><ScanLine/>存活 {game.alive.length} / {game.world.tanks.length}</span>
    </div>
  </div>
}

function Footer({ game, refresh, broadcast }: Props & { broadcast: () => void }) {
  const [open, setOpen] = useState(false)
  return <footer className="arena-footer">
    <div className={'reports' + (open ? ' expanded' : '')}>
      <button onClick={() => setOpen(!open)} aria-expanded={open}><Activity/>实时战报{open ? <ChevronDown/> : <ChevronUp/>}</button>
      <div className="events">
        {game.world.reports.slice(0, open ? 40 : 1).map((r, i) =>
          <div className="event" key={i}><time>{clock(r.tick)}</time><i style={{ background: r.color }}/>{r.text}</div>)}
      </div>
    </div>
    <div className="quick-layers">
      <button aria-label="16:9 广播模式" title="16:9 广播模式" onClick={broadcast}><Tv/><span>16:9 广播模式</span></button>
      {layers.map(([key, label, Icon]) => <button key={key} title={label} aria-label={'切换' + label} aria-pressed={game.layers[key]}
        onClick={() => { game.toggleLayer(key); refresh() }}><Icon/><span>{key === "grid" ? '网格' : key === "speech" ? '喊话' : label}</span></button>)}
    </div>
  </footer>
}

function Scoreboard({ game, refresh }: Props) {
  const series = game.series!
  const scores = series.scores.map(s => ({
    ...s, kills: s.kills + (game.batch ? game.world.tanks.filter(t => t.botId === s.bot.id).reduce((n, t) => n + t.kills, 0) : 0),
  })).sort((a, b) => b.wins - a.wins || b.kills - a.kills)
  return <section className="scoreboard popover">
    <div className="panel-title"><Trophy/>{game.batch ? '连跑 ' + (series.completed + 1) + ' / 5 局' : '5 局测分完成'}
      <button className="icon" title={game.batch ? '停止测分' : '关闭战绩榜'} onClick={() => { game.stopSeries(); refresh() }}><X/></button></div>
    <div className="score-row"><span>模型</span><span>胜场</span><span>击杀</span></div>
    {scores.map(s => <div className="score-row" key={s.bot.id}><span><i style={{ background: s.bot.color }}/>{s.bot.name}</span><b>{s.wins}</b><b>{s.kills}</b></div>)}
    <small>每局限时 60 秒，{game.mode === 'boss' ? '双方均存活则平局。' : game.mode === 'koth' ? '超时按据点得分优先判定。' : '超时按击杀数、剩余生命依次判定。'}</small>
  </section>
}

function Board({ game, refresh }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<Point | null>(null)
  const offset = useRef<Point>({ x: 0, y: 0 })
  useEffect(() => {
    const render = createRenderer(ref.current!)
    let frame: number, last = 0
    function loop(now: number) {
      game.animate(now)
      render(game)
      if (now - last >= 90) {
        last = now
        refresh()
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [game, refresh])

  function draw(p: Point) {
    if (typeof game.tool !== 'number') return
    const from = stroke.current ?? p
    const steps = Math.max(1, Math.ceil(distance(from, p) / (TILE / 3)))
    for (let i = 1; i <= steps; i++) {
      const c = Math.floor((from.x + (p.x - from.x) * i / steps) / TILE)
      const r = Math.floor((from.y + (p.y - from.y) * i / steps) / TILE)
      paint(game.world, c, r, game.tool)
      game.map[r][c] = game.world.grid[r][c]
    }
    stroke.current = p
  }
  function pointer(e: PointerEvent<HTMLCanvasElement>, start = false) {
    const p = toWorld(e.currentTarget, e.clientX, e.clientY)
    const { tool, world } = game
    game.hover = p
    if (!p) return
    if (start) {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      if (tool === 'select') {
        const tank = game.alive.find(t => distance(t, p) <= t.radius + 5)
        if (tank && (!game.player.enabled || tank.botId === game.player.id || e.shiftKey)) {
          game.dragging = tank.id
          offset.current = { x: tank.x - p.x, y: tank.y - p.y }
          if (tank.botId !== game.player.id) game.selected = tank.botId
        } else if (game.player.enabled) game.firing = true
      } else if (tool === 'drop') {
        const bot = game.bots.find(b => b.id === game.selected)
        if (bot) game.drop(bot, p)
      } else if (typeof tool === 'number') draw(p)
      else dropItem(world, tool, p)
      refresh()
    } else if (game.dragging) {
      const t = game.alive.find(t => t.id === game.dragging)
      if (t) {
        const pos = landing(world, { x: p.x + offset.current.x, y: p.y + offset.current.y }, t)
        if (pos) Object.assign(t, pos)
      }
    } else if (stroke.current) draw(p)
  }
  function release() {
    stroke.current = null
    game.firing = false
    game.dragging = undefined
  }
  return <div className="board">
    <canvas ref={ref} className={game.tool === 'select' && !game.player.enabled ? 'selectable' : ''}
      width={viewWidth} height={viewHeight} aria-label="战术沙盘"
      onPointerDown={e => pointer(e, true)} onPointerMove={e => pointer(e)} onPointerUp={release}
      onLostPointerCapture={release} onPointerCancel={release} onPointerLeave={() => { game.hover = undefined }}/>
  </div>
}

export function Arena({ game, refresh, popup, toggle }: Props & { popup: Popup; toggle: TogglePopup }) {
  const [broadcasting, setBroadcasting] = useState(false)
  const priorSpeed = useRef(game.speed)
  const bot = game.bots.find(b => b.id === game.selected)
  return <main className="arena">
    <MapBar game={game} refresh={refresh} popup={popup} toggle={toggle}/>
    {broadcasting ? <BroadcastView game={game} close={() => {
      game.speed = priorSpeed.current
      game.broadcasting = false
      setBroadcasting(false)
    }}/> : <Board game={game} refresh={refresh}/>}
    <Footer game={game} refresh={refresh} broadcast={() => {
      priorSpeed.current = game.speed
      game.keys.clear()
      game.broadcasting = true
      setBroadcasting(true)
    }}/>
    {game.tool !== 'select' && <button className="mode-hint" onClick={() => { game.useTool('select'); refresh() }}>
      {game.tool === 'drop' ? '点选空降 · ' + bot?.name : tools.find(t => t[0] === game.tool)?.[1]}<kbd>Esc</kbd>
    </button>}
    {game.series ? <Scoreboard game={game} refresh={refresh}/> : game.result && <div className="result"><Trophy/>{game.result}</div>}
  </main>
}
