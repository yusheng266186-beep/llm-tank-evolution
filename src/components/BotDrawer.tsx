import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import {
  ArrowLeft, Check, Crown, ChevronRight, Crosshair, Clipboard, Code2, Cpu, Download, Gamepad2, Keyboard, Pencil,
  Plus, Rocket, Swords, Trash2, Upload, Warehouse, X,
} from 'lucide-react'
import { BattleSignal, Led } from './Signal'
import { colors, type Bot } from '../engine/types'
import { type Game, randomPoint } from '../game'
import { tankPiece } from '../renderer/pieces'
import { template } from '../sandbox/prompt'
import { Switch, type Copy } from './TopBar'

interface Props {
  game: Game; refresh: () => void; copy: Copy; copied: string; close: () => void
}

export function Portrait({ color, boss }: { color: string; boss?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 128, 128)
    const scale = boss ? 1.34 : 1.84
    ctx.setTransform(scale, 0, 0, scale, 57, 71)
    tankPiece(ctx, color, -.77, -.77, 0, 0, boss ? 'boss' : 'normal')
    ctx.resetTransform()
  }, [color, boss])
  return <canvas width="128" height="128" className="portrait" ref={ref}/>
}

function Editor({ game, initial, exit }: { game: Game; initial: Bot; exit: () => void }) {
  const [name, setName] = useState(initial.name)
  const [color, setColor] = useState(initial.color)
  const [code, setCode] = useState(initial.code)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  function indent(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const area = e.currentTarget, { selectionStart: start, selectionEnd: end } = area
    const from = start === end && !e.shiftKey ? start : code.lastIndexOf('\n', start - 1) + 1
    const original = code.slice(from, end)
    const changed = e.shiftKey ? original.replace(/^ {1,2}/gm, '') : original.replace(/^/gm, '  ')
    setCode(code.slice(0, from) + changed + code.slice(end))
    requestAnimationFrame(() => area.setSelectionRange(start === end ? from + changed.length : from, from + changed.length))
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setCode(await file.text())
      setName(file.name.replace(/\.js$/i, ''))
      setError('')
    } catch (err) {
      setError(String(err))
    }
    e.target.value = ''
  }
  function exportFile() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([code], { type: 'text/javascript;charset=utf-8' }))
    link.download = name + '.js'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return <aside className="drawer editor">
    <div className="drawer-title">
      <button className="icon" aria-label="返回模型车库" onClick={exit}><ArrowLeft/></button><h2>脚本工坊</h2>
      <Code2/>
    </div>
    <form onSubmit={e => {
      e.preventDefault()
      const prev = game.bots.find(b => b.id === initial.id)
      game.save({ ...initial, name: name.trim(), color, code, wins: prev?.wins ?? 0, enabled: true })
      exit()
    }}>
      <label>模型名称<input value={name} onChange={e => setName(e.target.value)} placeholder="给坦克起个名字"/></label>
      <fieldset><legend>坦克涂装</legend>
        {colors.map((v, i) => <button type="button" className="swatch" aria-label={'涂装 ' + (i + 1)} style={{ background: v }}
          key={v} aria-pressed={v === color} onClick={() => setColor(v)}>{v === color && <Check/>}</button>)}
      </fieldset>
      <div className="file-bar">
        <strong>JavaScript</strong>
        <input ref={fileRef} type="file" accept=".js,text/javascript" hidden onChange={importFile}/>
        <button type="button" onClick={() => fileRef.current!.click()}><Upload/>导入 .js</button>
        <button type="button" onClick={exportFile}><Download/>导出 .js</button>
      </div>
      <textarea aria-label="控制脚本" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} onKeyDown={indent}/>
      <small>可直接粘贴大模型回复，支持 Markdown 代码块。</small>
      {error && <div role="alert">{error}</div>}
      <button className="primary wide" disabled={!name.trim() || !code.trim()}><Rocket/>保存并热更新上场</button>
    </form>
  </aside>
}

export function BotDrawer({ game, refresh, copy, copied, close }: Props) {
  const [edit, setEdit] = useState<Bot>()
  const [deleting, setDeleting] = useState('')
  const selectedCard = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!edit) selectedCard.current?.scrollIntoView({ block: 'nearest' })
  }, [edit, game.selected])
  function create() {
    setEdit({
      id: crypto.randomUUID(), name: '新模型', color: colors.find(c => !game.bots.some(b => b.color === c)) ?? colors[game.bots.length % colors.length],
      code: template, enabled: true, wins: 0,
    })
  }
  if (edit) return <Editor game={game} initial={edit} exit={() => { setEdit(undefined); refresh() }}/>
  const selected = game.bots.find(b => b.id === game.selected)
  const rows = game.bots.map(bot => {
    const tanks = game.world.tanks.filter(t => t.botId === bot.id)
    const live = tanks.filter(t => t.hp > 0)
    const runners = (live.length ? live : tanks).map(t => game.runners.get(t.id)!)
    return {
      bot, live, boss: tanks.some(t => t.role === 'boss'),
      kills: tanks.reduce((sum,t) => sum+t.kills,0),
      hp: Math.ceil(live.reduce((sum,t) => sum+t.hp,0)),
      max: live.reduce((sum,t) => sum+t.maxHp,0),
      errors: [...new Set(runners.map(r => r.error).filter(Boolean))].join('\n'),
      timeouts: runners.reduce((sum,r) => sum+r.timeouts,0),
      ms: Math.max(0,...runners.map(r => r.ms)),
    }
  })
  const active = rows.find(row => row.bot === selected)
  const full = game.entrants.length === 12 && game.entrants.every(b => b.id.startsWith('ai-'))
  function focus(bot: Bot) {
    game.selected = bot.id
    setDeleting('')
    refresh()
  }
  return <aside className="drawer garage">
    <div className="drawer-title">
      <Warehouse/><h2>模型车库</h2><span className="count">{String(game.bots.length).padStart(2,'0')}</span>
      <button className="primary" onClick={create}><Plus/>新建模型</button>
      <button className="icon close-mobile" aria-label="关闭车库" onClick={close}><X/></button>
    </div>
    <button className="lineup" title="切换基准车阵容并重开，保留已有脚本与胜场"
      onClick={() => { game.setLineup(full ? 4 : 12); setDeleting(''); refresh() }}>
      <Swords/>{full ? '切回 4 车基准阵容' : '填入 12 车大乱斗阵容'}<ChevronRight/>
    </button>
    <div className="bot-list" data-compact={rows.length > 6}>
      {rows.map(({ bot, live, boss, hp, max, kills, timeouts, errors },i) =>
        <article className={'bot' + (bot.enabled ? '' : ' disabled') + (bot === selected ? ' chosen' : '')}
          key={bot.id} ref={bot === selected ? selectedCard : undefined}>
          <button className="pick-bot" aria-label={'选中' + bot.name} onClick={() => focus(bot)}
            aria-pressed={bot === selected} title={bot.name + ' · ' + hp + '/' + max + ' HP · 击杀 ' + kills + ' · 胜场 ' + bot.wins}>
            <span className="row-id">{String(i+1).padStart(2,'0')}</span>
            <i className="swatch-dot" style={{ background: bot.color }}/>
            <strong>{bot.name}{live.length > 1 && ' ×' + live.length}</strong>
            {boss && <Crown className="crown" aria-label="泰坦 Boss"/>}
            <Led value={hp} max={max}/>
            <span className={'hitpoints' + (bot.enabled && !hp ? ' loss' : '')}>{!bot.enabled ? '待命' : hp || '击毁'}</span>
            <small>{game.mode === 'koth' && '据点 ' + Math.floor(game.world.hill.scores[bot.id] ?? 0) + '　'}
              击杀 {kills}　胜场 {bot.wins}</small>
          </button>
          <Switch label={bot.name + '上场'} checked={bot.enabled} toggle={() => { game.toggleBot(bot); refresh() }}/>
          {!!timeouts && <div className="timeout">超时 {timeouts} 次 · 沿用上帧指令</div>}
          {errors && <div className="script-error" role="alert">
            <pre>{errors}</pre><button onClick={() => copy(errors,bot.id)}><Clipboard/>{copied === bot.id ? '已复制' : '复制报错'}</button>
          </div>}
        </article>)}
      {!rows.length && <button className="empty" onClick={create}><Code2/>添加第一辆模型坦克</button>}
    </div>
    {active && selected && <section className="focused">
      <div className="focus-heading">
        <i className="swatch-dot" style={{ background: selected.color }}/><h3>{selected.name}</h3>
        <span><Cpu/>{active.ms.toFixed(2)} ms</span>
      </div>
      <BattleSignal key={selected.id} game={game} tank={active.live[0]}/>
      <div className="stats">
        <span>装甲 <b>{active.hp} HP</b></span>
        <span>击杀 <b>{active.kills}</b></span>
        <span>胜场 <b>{selected.wins}</b></span>
        {game.mode === 'koth' && <span>据点 <b>{Math.floor(game.world.hill.scores[selected.id] ?? 0)}</b></span>}
      </div>
      <div className="bot-controls">
        {deleting === selected.id ? <>
          <span>确认删除模型？</span>
          <button onClick={() => setDeleting('')}>取消</button>
          <button className="danger" onClick={() => { game.deleteBot(selected); setDeleting(''); refresh() }}>删除</button>
        </> : <>
          <button title="立即空降一辆" onClick={() => { game.drop(selected, randomPoint()); refresh() }}><Plus/>空降</button>
          <button title="点选空降" aria-label={'点选空降' + selected.name} aria-pressed={game.tool === 'drop'}
            onClick={() => { game.useTool(game.tool === 'drop' ? 'select' : 'drop'); refresh() }}><Crosshair/>定点</button>
          <button onClick={() => setEdit(selected)}><Pencil/>编辑</button>
          {game.mode === 'boss' && <button className="boss-choice" disabled={active.boss}
            title="设为泰坦 Boss 并重开本局" onClick={() => { game.assignBoss(selected); refresh() }}>
            <Crown/>{active.boss ? '泰坦' : '设为泰坦'}
          </button>}
          <button className="icon" title="删除模型" aria-label={'删除' + selected.name} onClick={() => setDeleting(selected.id)}><Trash2/></button>
        </>}
      </div>
    </section>}
    <section className="human">
      <div><Gamepad2/><h3>人类玩家</h3>
        {game.player.enabled && <span>{Math.ceil(game.alive.find(t => t.botId === game.player.id)?.hp ?? 0)} HP</span>}
        <Switch label="人类玩家坦克" checked={game.player.enabled} toggle={() => { game.toggleBot(game.player); refresh() }}/>
      </div>
      <p><Keyboard/>WASD 移动 · 鼠标瞄准 · 左键开火</p>
      {game.player.enabled && <small>选择工具下按住 Shift 可拖拽对手</small>}
    </section>
  </aside>
}
