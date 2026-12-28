import {
  Check, ChevronDown, Volume2, VolumeX, ClipboardCopy, Layers, Medal, PanelRightClose, PanelRightOpen,
  Pause, Play, RotateCcw, SlidersHorizontal, StepForward, Trophy, X,
} from 'lucide-react'
import { mutators } from '../engine/modes'
import { muted, toggleSound } from '../renderer/sound'
import { deltaText, isStaticPages, modeLabels, ruleText } from '../league'
import { gameModes, type SandboxRules } from '../engine/types'
import { clock, type Game } from '../game'
import { prompt } from '../sandbox/prompt'

export type Page = 'sandbox' | 'arena' | 'live' | 'observatory'
export type Popup = 'modes' | 'rules' | 'layers' | 'maps' | 'speed' | 'leaderboard' | null
export type TogglePopup = (p: Popup) => void
export type Copy = (text: string, id: string) => void

interface BarProps {
  game: Game
  refresh: () => void
  popup: Popup
  toggle: TogglePopup
  copy: Copy
  copied: string
  page: Page
  live: boolean
  hasLiveFeed: boolean
  switchMode: (page: Page) => void
  drawer: boolean
  onDrawer: () => void
}
export function TopBar({
  game, refresh, popup, toggle, copy, copied, drawer, onDrawer,
  page, live, hasLiveFeed, switchMode,
}: BarProps) {
  const showSandboxTools = page === 'sandbox'
  const showingLiveArena = page === 'arena'
  const audioLabel = muted() ? '开启音效' : '静音'
  const speeds = [0.5, 1, 2, 4, 8]
  const pauseLabel = game.paused ? '播放' : '暂停'
  const drawerLabel = drawer ? (showingLiveArena ? '收起实况侧栏' : '收起车库') : (showingLiveArena ? '展开实况侧栏' : '展开车库')
  return <header className={showSandboxTools ? 'topbar' : 'topbar observing'}>
    <h1 title="大模型坦克沙盒">TANK EVOLUTION</h1>
    <nav className="mode-switch" aria-label="工作模式">
      {hasLiveFeed && <button aria-pressed={showingLiveArena} onClick={() => switchMode('arena')}>
        实况转播{live && <b className="live-light"><i/>LIVE</b>}
      </button>}
      <button aria-pressed={showSandboxTools} onClick={() => switchMode('sandbox')}>{hasLiveFeed ? '本地沙盒' : '自由沙盒'}</button>
      {!isStaticPages && <button aria-pressed={page === 'live'} onClick={() => switchMode('live')}>指挥与思潮</button>}
      <button aria-pressed={page === 'observatory'} onClick={() => switchMode('observatory')}>进化观测台</button>
    </nav>
    {showSandboxTools && <>
      <div className="control-set">
        <button className="primary pause" title={pauseLabel + '（空格）'} aria-label={pauseLabel} onClick={() => { game.pause(); refresh() }}>
          {game.paused ? <Play fill="currentColor"/> : <Pause fill="currentColor"/>}<span>{pauseLabel}</span>
        </button>
        <button className="icon step" title="单步（.）" aria-label="单步" onClick={() => { game.singleStep(); refresh() }}><StepForward/></button>
      </div>
      <div className="speed-group" data-popup>
        <button className="speed-mini" onClick={() => toggle('speed')}>{game.speed}× <ChevronDown/></button>
        <div className={'speeds' + (popup === 'speed' ? ' open' : '')}>
          {speeds.map(n => <button key={n} aria-pressed={n === game.speed} disabled={game.batch}
            onClick={() => { game.speed = n; toggle(null) }}>{n}×</button>)}
        </div>
      </div>
      <div className="control-set middle-tools">
        <button title="重开本局" aria-label="重开本局" onClick={() => { game.restart(); refresh() }}><RotateCcw/><span>重开</span></button>
        <button className={game.batch ? 'highlight' : ''} title="轮换出生点，快速测分" aria-label={game.batch ? '停止连跑' : '连跑 5 局'}
          onClick={() => { if (game.batch) game.stopSeries(); else game.startSeries(); refresh() }}>
          <Trophy/><span>{game.batch ? '停止连跑' : '连跑 5 局'}</span>
        </button>
        <button data-popup title="竞技段位排行榜" aria-label="排行榜" aria-expanded={popup === 'leaderboard'}
          onClick={() => toggle('leaderboard')}>
          <Medal/><span>排行榜</span>
        </button>
      </div>
      <div className="match-time"><time>{clock(game.world.tick)}</time>
        <span>第 {String(game.roundNumber).padStart(2,'0')}{game.series && ' / 05'} 局</span>
      </div>
      <div className="control-set end-tools">
        <button className="copy-prompt" title="复制给大模型的 Prompt" aria-label="复制 Prompt" onClick={() => copy(prompt, 'prompt')}>
          {copied === 'prompt' ? <Check/> : <ClipboardCopy/>}<span>{copied === 'prompt' ? '已复制' : '复制 Prompt'}</span>
        </button>
        <button data-popup title="对战规则" aria-label="规则" aria-expanded={popup === 'rules'} onClick={() => toggle('rules')}>
          <SlidersHorizontal/><span>规则</span></button>
        <button data-popup title="调试图层" aria-label="图层" aria-expanded={popup === 'layers'} onClick={() => toggle('layers')}>
          <Layers/><span>图层</span></button>
        <button className="icon drawer-toggle" title={drawerLabel} aria-label={drawerLabel} onClick={onDrawer}>
          {drawer ? <PanelRightClose/> : <PanelRightOpen/>}
        </button>
      </div>
    </>}
    {showingLiveArena && (
      <button className="icon drawer-toggle" title={drawerLabel} aria-label={drawerLabel} onClick={onDrawer}>
        {drawer ? <PanelRightClose/> : <PanelRightOpen/>}
      </button>
    )}
    <button className="icon audio-toggle" aria-label={audioLabel} title={audioLabel} onClick={() => { toggleSound(); refresh() }}>
      {muted() ? <VolumeX/> : <Volume2/>}
    </button>
  </header>
}

export function Switch({ checked, toggle, label }: { checked: boolean; toggle: () => void; label: string }) {
  return <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} title={label} onClick={toggle}><i/></button>
}

const sliders = [
  ['maxHp', '生命值', 10, 500, 10, ''],
  ['tankSpeed', '坦克移速', 25, 300, 5, ' px/s'],
  ['bulletSpeed', '炮弹速度', 80, 900, 10, ' px/s'],
  ['cooldown', '射击冷却', .1, 3, .02, ' 秒'],
  ['damage', '单发伤害', 1, 100, 1, ''],
  ['bounces', '反弹次数', 0, 6, 1, ' 次'],
  ['vision', '视野半径', 0, 1000, 20, ' px'],
  ['timeout', '每帧超时上限', 2, 100, 1, ' ms'],
] as const
const settings = [
  ['bossHpMultiplier', '泰坦血量倍率', 1, 10, .1, '×'],
  ['bossDamageMultiplier', '泰坦伤害倍率', 1, 4, .05, '×'],
  ['bossShieldRegenSec', '护盾再生', 1, 60, 1, ' 秒'],
  ['targetScore', '据点目标分', 10, 500, 5, ' 分'],
  ['hillShiftSec', '据点转移', 5, 60, 1, ' 秒'],
  ['zoneShrinkRate', '缩圈速度', 0, 30, 1, ' px/s'],
  ['zoneDamagePerSec', '圈外伤害', 0, 50, 1, ' 点/秒'],
  ['ricochetDamageBonus', '每次反弹增伤', 0, 2, .05, '×'],
] as const
const flags = [['shrinking', '安全区缩圈'], ['autoPickups', '道具自动刷新'], ['friendlyFire', '同模型友伤']] as const

export function RulesPopover({ game, refresh, close }: { game: Game; refresh: () => void; close: () => void }) {
  const rules = game.rules
  const { rulesVersion, rulesDelta, mode, scenario, modeConfig } = game.world
  const mutation = mutators.find(m => m.name === scenario.mutatorName)
  const change = (next: SandboxRules) => { game.changeRules(next); refresh() }
  return <section className="popover rules" data-popup>
    <div className="panel-title"><SlidersHorizontal/>对战规则<button className="icon" aria-label="关闭规则" onClick={close}><X/></button></div>
    <div className="rule-info">
      <strong>{modeLabels[mode]} · rulesVersion {rulesVersion}</strong>
      <small>{scenario.mutatorSummary ?? gameModes[mode].description}</small>
      {mutation && <small>突变预设 · {Object.entries({ ...mutation.rules, ...mutation.config })
        .map(([key, v]) => ruleText(key, v)).join('，')}</small>}
      {mode === 'boss' && <small>模式覆盖 · 联军免友伤</small>}
      {mode === 'ricochet' && <small>模式预设 · 反弹 3 次，每次增伤 35%</small>}
      {!!rulesDelta.length && <small>最近变更 · {deltaText(rulesDelta)}</small>}
    </div>
    {settings.map(([key, title, min, max, step, unit]) => {
      if (key.startsWith('boss') && mode !== 'boss') return null
      if ((key === 'targetScore' || key === 'hillShiftSec') && mode !== 'koth') return null
      if (key.startsWith('zone') && !rules.shrinking && mode !== 'mutator') return null
      return <label className="mode-param" key={key}>
        {title}
        <input type="range" min={min} max={max} step={step} aria-label={title} value={modeConfig[key]}
          onChange={e => { game.changeRules(rules, { [key]: Number(e.target.value) }); refresh() }}/>
        <output>{modeConfig[key]}{unit}</output>
      </label>
    })}
    {sliders.map(([key, title, min, max, step, unit]) => <label key={key}>
      {title}
      <input type="range" min={min} max={max} step={step} aria-label={title} value={rules[key]}
        onChange={e => change({ ...rules, [key]: Number(e.target.value) })}/>
      <output>{key === 'vision' && !rules.vision ? '全图' : rules[key] + unit}</output>
    </label>)}
    <div className="flags">{flags.filter(([key]) => key !== 'friendlyFire' || mode !== 'boss').map(([key, title]) => <div className="flag" key={key}>
      {title}<Switch label={title} checked={rules[key]} toggle={() => change({ ...rules, [key]: !rules[key] })}/>
    </div>)}</div>
    <button className="outline wide" onClick={() => { game.resetRules(); refresh() }}><RotateCcw/>恢复默认参数</button>
  </section>
}
