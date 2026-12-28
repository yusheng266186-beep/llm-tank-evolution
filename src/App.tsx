import { Activity, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Arena, LayerPanel } from './components/Arena'
import { BotDrawer } from './components/BotDrawer'
import { LiveArena } from './components/LiveArena'
import { LeaderboardModal, MatchSettlementOverlay, SeriesPodiumOverlay } from './components/Settlement'
import { RulesPopover, TopBar, type Popup, type Page } from './components/TopBar'
import { Observatory } from './components/Observatory'
import { LiveStudio } from './components/LiveStudio'
import { enableAudio } from './renderer/sound'
import type { Bot } from './engine/types'
import { Game } from './game'
import { isStaticPages } from './league'
import { useLiveStream } from './liveStream'

const copyLabels: Record<string, string> = { prompt: 'Prompt', chronicle: '实录', script: '脚本' }

export default function App() {
  const [game] = useState(() => new Game())
  const [, refresh] = useReducer(n => n + 1, 0)
  const [drawer, setDrawer] = useState(window.innerWidth > 840 || window.innerHeight > window.innerWidth)
  const [page, setPage] = useState<Page>(isStaticPages ? 'observatory' : 'sandbox')
  const feed = useLiveStream()
  const live = feed.live
  const liveRunning = Boolean(live?.running)
  const hasLiveFeed = !isStaticPages && Boolean(live && (live.running || live.status === 'waiting_approval' || live.replays.length > 0))
  const sandboxActive = page === 'sandbox'
  const previousFeed = useRef<{ id: string | null; running: boolean }>({ id: null, running: false })
  const resume = useRef(false)
  const [popup, setPopup] = useState<Popup>(null)
  const [copied, setCopied] = useState('')
  const [clipboardError, setClipboardError] = useState('')
  const dismiss = useRef(0)
  const toggle = (name: Popup) => setPopup(current => current === name ? null : name)

  // 只在首次接收、开赛或续跑时切入，之后尊重手动选台。重连快照不抢焦点。
  useLayoutEffect(() => {
    const previous = previousFeed.current
    const id = hasLiveFeed ? live!.seasonId : null
    if (id && (id !== previous.id || (liveRunning && !previous.running))) {
      setPopup(null)
      setPage(current => current === 'observatory' ? current : 'arena')
    } else if (!id) {
      setPage(current => current === 'arena' ? 'sandbox' : current)
    }
    previousFeed.current = { id, running: liveRunning }
  }, [hasLiveFeed, live?.seasonId, liveRunning])

  useLayoutEffect(() => {
    if (!sandboxActive) {
      if (!game.paused) {
        resume.current = true
        game.pause()
      }
      game.keys.clear()
      game.firing = false
      game.dragging = undefined
      game.hover = undefined
    } else if (resume.current) {
      resume.current = false
      if (game.paused) game.pause()
      refresh()
    }
  }, [game, sandboxActive])

  function switchMode(next: Page) {
    if (next === page) return
    setPopup(null)
    setPage(next)
  }

  function deploy(bot: Pick<Bot, 'name' | 'code' | 'color'>) {
    if (game.series) game.stopSeries()
    game.useTool('select')
    game.save({ ...bot, id: crypto.randomUUID(), wins: 0, enabled: true })
    if (game.result) game.restart()
    game.paused = false
    setDrawer(true)
    setPage('sandbox')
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
    window.addEventListener('pointerdown', enableAudio)
    window.addEventListener('keydown', enableAudio)
    game.round()
    refresh()
    return () => {
      window.removeEventListener('pointerdown', enableAudio)
      window.removeEventListener('keydown', enableAudio)
      game.dispose()
      window.clearTimeout(dismiss.current)
    }
  }, [game])

  useEffect(() => {
    if (!sandboxActive) return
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
  }, [game, sandboxActive])

  return <>
    <TopBar
      game={game}
      refresh={refresh}
      popup={popup}
      toggle={toggle}
      copied={copied}
      copy={copy}
      page={page}
      live={liveRunning}
      hasLiveFeed={hasLiveFeed}
      switchMode={switchMode}
      drawer={drawer}
      onDrawer={() => setDrawer(!drawer)}
    />
    <LiveStudio
      visible={page === 'live'}
      feed={feed}
      onOpenArena={() => switchMode('arena')}
    />
    {page === 'observatory' && <Observatory copy={copy} deploy={deploy} live={live}/>}
    {hasLiveFeed && live && <Activity mode={page === 'arena' ? 'visible' : 'hidden'}>
      <LiveArena key={live.seasonId} live={live} focus={feed.focus} error={feed.error} drawer={drawer}
        setDrawer={setDrawer}/>
    </Activity>}
    <Activity mode={sandboxActive ? 'visible' : 'hidden'}>
      <div className="workspace">
        <Arena game={game} refresh={refresh} popup={popup} toggle={toggle}/>
        {drawer && <BotDrawer game={game} refresh={refresh} copy={copy} copied={copied} close={() => setDrawer(false)}/>}
      </div>
    </Activity>
    {sandboxActive && popup === 'rules' && <RulesPopover game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {sandboxActive && popup === 'layers' && <LayerPanel game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {sandboxActive && popup === 'leaderboard' && <LeaderboardModal game={game} refresh={refresh} close={() => setPopup(null)}/>}
    {sandboxActive && !game.broadcasting && game.series && !game.batch && <SeriesPodiumOverlay game={game} refresh={refresh}/>}
    {sandboxActive && !game.broadcasting && !game.series && game.settlement && <MatchSettlementOverlay game={game} refresh={refresh} openLeaderboard={() => toggle('leaderboard')}/>}
    {copied && <div className="toast" role="status"><Check/>{copyLabels[copied] ?? '报错'}已复制</div>}
    {clipboardError && <div className="popover clipboard-error" role="alert">
      <div className="panel-title">剪贴板不可用，请手动复制<button className="icon" onClick={() => setClipboardError('')}><X/></button></div>
      <textarea readOnly value={clipboardError} onFocus={e => e.target.select()} autoFocus/>
    </div>}
  </>
}
