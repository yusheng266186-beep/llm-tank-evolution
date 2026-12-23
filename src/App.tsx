import { Activity, useEffect, useReducer, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Arena, LayerPanel } from './components/Arena'
import { BotDrawer } from './components/BotDrawer'
import { RulesPopover, TopBar, type Popup } from './components/TopBar'
import { Observatory } from './components/Observatory'
import type { Bot } from './engine/types'
import { Game } from './game'

const copyLabels: Record<string, string> = { prompt: 'Prompt', chronicle: '实录', script: '脚本' }

export default function App() {
  const [game] = useState(() => new Game())
  const [, refresh] = useReducer(n => n + 1, 0)
  const [drawer, setDrawer] = useState(window.innerWidth > 840 || window.innerHeight > window.innerWidth)
  const [observing, setObserving] = useState(false)
  const resume = useRef(false)
  const [popup, setPopup] = useState<Popup>(null)
  const [copied, setCopied] = useState('')
  const [clipboardError, setClipboardError] = useState('')
  const dismiss = useRef(0)
  const toggle = (name: Popup) => setPopup(current => current === name ? null : name)
  function switchMode(next: boolean) {
    if (next === observing) return
    setPopup(null)
    if (next) {
      resume.current = !game.paused
      if (resume.current) game.pause()
      game.keys.clear()
      game.firing = false
      game.dragging = undefined
      game.hover = undefined
    } else if (resume.current) game.pause()
    setObserving(next)
  }

  function deploy(bot: Pick<Bot, 'name' | 'code' | 'color'>) {
    if (game.series) game.stopSeries()
    game.useTool('select')
    game.save({ ...bot, id: crypto.randomUUID(), wins: 0, enabled: true })
    if (game.result) game.restart()
    game.paused = false
    setDrawer(true)
    setObserving(false)
  }

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch (error) {
      console.error('剪贴板写入失败', error)
      const input = document.createElement('textarea')
      input.value = text
      document.body.appendChild(input)
      input.select()
      const success = document.execCommand('copy')
      input.remove()
      if (!success) {
        setClipboardError(text)
        return
      }
    }
    setCopied(id)
    window.clearTimeout(dismiss.current)
    dismiss.current = window.setTimeout(() => setCopied(''), 1800)
  }

  useEffect(() => {
    game.round()
    refresh()
    return () => {
      game.dispose()
      window.clearTimeout(dismiss.current)
    }
  }, [game])

  useEffect(() => {
    if (observing) return
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPopup(null)
        game.useTool('select')
        refresh()
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space' || e.code === 'Period') {
        e.preventDefault()
        if (e.code === 'Period') game.singleStep()
        else if (!e.repeat) game.pause()
        refresh()
      }
      game.keys.add(e.code)
    }
    function keyup(e: KeyboardEvent) { game.keys.delete(e.code) }
    function resetKeys() {
      game.keys.clear()
      game.firing = false
      game.dragging = undefined
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Element && !e.target.closest('[data-popup]')) setPopup(null)
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', resetKeys)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', resetKeys)
      window.removeEventListener('pointerdown', outside)
    }
  }, [game, observing])

  return <>
    <TopBar game={game} refresh={refresh} popup={popup} toggle={toggle} copied={copied} copy={copy}
      observing={observing} switchMode={switchMode} drawer={drawer} onDrawer={() => setDrawer(!drawer)}/>
    {observing && <Observatory copy={copy} deploy={deploy}/>}
    <Activity mode={observing ? 'hidden' : 'visible'}>
      <div className="workspace">
        <Arena game={game} refresh={refresh} popup={popup} toggle={toggle}/>
        {drawer && <BotDrawer game={game} refresh={refresh} copy={copy} copied={copied} close={() => setDrawer(false)}/>}
      </div>
    </Activity>
    {popup === 'rules' && <RulesPopover game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {popup === 'layers' && <LayerPanel game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {copied && <div className="toast" role="status"><Check/>{copyLabels[copied] ?? '报错'}已复制</div>}
    {clipboardError && <div className="popover clipboard-error" role="alert">
      <div className="panel-title">剪贴板不可用，请手动复制<button className="icon" onClick={() => setClipboardError('')}><X/></button></div>
      <textarea readOnly value={clipboardError} onFocus={e => e.target.select()} autoFocus/>
    </div>}
  </>
}
