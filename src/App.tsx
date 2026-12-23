import { useEffect, useReducer, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Arena, LayerPanel } from './components/Arena'
import { BotDrawer } from './components/BotDrawer'
import { RulesPopover, TopBar, type Popup } from './components/TopBar'
import { Game } from './game'

export default function App() {
  const [game] = useState(() => new Game())
  const [, refresh] = useReducer(n => n + 1, 0)
  const [drawer, setDrawer] = useState(window.innerWidth > 840 || window.innerHeight > window.innerWidth)
  const [popup, setPopup] = useState<Popup>(null)
  const [copied, setCopied] = useState('')
  const [clipboardError, setClipboardError] = useState('')
  const dismiss = useRef(0)
  const toggle = (name: Popup) => setPopup(current => current === name ? null : name)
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
      game.dispose()
      window.clearTimeout(dismiss.current)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', resetKeys)
      window.removeEventListener('pointerdown', outside)
    }
  }, [game])

  return <>
    <TopBar game={game} refresh={refresh} popup={popup} toggle={toggle} copied={copied} copy={copy}
      drawer={drawer} onDrawer={() => setDrawer(!drawer)}/>
    <div className="workspace">
      <Arena game={game} refresh={refresh} popup={popup} toggle={toggle}/>
      {drawer && <BotDrawer game={game} refresh={refresh} copy={copy} copied={copied} close={() => setDrawer(false)}/>}
    </div>
    {popup === 'rules' && <RulesPopover game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {popup === 'layers' && <LayerPanel game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {copied && <div className="toast" role="status"><Check/>{copied === 'prompt' ? 'Prompt 已复制' : '报错已复制'}</div>}
    {clipboardError && <div className="popover clipboard-error" role="alert">
      <div className="panel-title">剪贴板不可用，请手动复制<button className="icon" onClick={() => setClipboardError('')}><X/></button></div>
      <textarea readOnly value={clipboardError} onFocus={e => e.target.select()} autoFocus/>
    </div>}
  </>
}
