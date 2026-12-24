import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ChevronDown, Crown, LockKeyhole, MessagesSquare, Users } from 'lucide-react'
import type { GroupChatMessage, SquadRoster } from '../../server/types'
import { squadTeams, type Bot } from '../engine/types'
import { Portrait } from './BotDrawer'

type Competitor = Pick<Bot, 'id' | 'name' | 'color'>
interface ChatProps {
  messages: GroupChatMessage[]
  roster?: SquadRoster
  competitors?: Competitor[]
  live?: boolean
}

const phases = { pitch: '拉票', pick: '蛇形点将', briefing: '复盘定调', discuss: '群策讨论', decision: '战术拍板' }
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function RosterStrip({ roster, competitors }: { roster: SquadRoster; competitors: Competitor[] }) {
  return <div className="squad-strip" aria-label={`第 ${roster.targetRound} 轮分队名单`}>
    {roster.teams.map(team => <section key={team.id} style={{ borderTopColor: team.color }}>
      <header style={{ color: team.color }}>{team.name}<small>{team.memberIds.length} 车</small></header>
      {team.memberIds.map(id => {
        const bot = competitors.find(c => c.id === id)
        const pick = roster.draftOrder.find(p => p.pickedBotId === id)
        return <div key={id} title={bot?.name ?? id}>
          {id === team.captainId ? <Crown aria-label="队长" style={{ color: team.color }}/> : <code>{pick ? '#' + pick.pick : '—'}</code>}
          <i className="unit-dot" style={{ background: bot?.color ?? team.color }}/>
          <span>{bot?.name ?? id}</span>
        </div>
      })}
    </section>)}
  </div>
}

function Conversation({ messages, roster, competitors, live }: ChatProps) {
  const feed = useRef<HTMLDivElement>(null)
  const [follow, setFollow] = useState(true)
  const lastId = messages.at(-1)?.id
  useLayoutEffect(() => {
    if (!live || !follow) return
    const el = feed.current!
    const scroll = () => { el.scrollTop = el.scrollHeight }
    scroll()
    const resize = new ResizeObserver(scroll)
    resize.observe(el)
    return () => resize.disconnect()
  }, [live, follow, lastId])

  return <div className="group-conversation">
    <div ref={feed} className="group-feed" role="log" aria-live={live ? 'polite' : 'off'} onScroll={({ currentTarget: el }) => {
      if (live) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 20)
    }}>
      {!messages.length && <p className="empty-feed">{live ? '等待该频道的第一条发言…' : '该频道没有发言记录。'}</p>}
      {messages.map(msg => {
        if (msg.phase === 'system') return <div key={msg.id} className="group-system"><span>{msg.text}</span></div>
        const squad = roster?.teams.find(t => t.memberIds.includes(msg.botId))
        const team = squad ?? squadTeams.find(t => t.id === msg.teamId || 'team:' + t.id === msg.channel)
        const captain = msg.isCaptain || squad?.captainId === msg.botId
        const picked = competitors?.find(c => c.id === msg.pickedBotId)
        return <article key={msg.id} className="group-post">
          <Portrait color={msg.color}/>
          <div>
            <header>
              <strong style={{ color: msg.color }}>{msg.name}</strong>
              {(team || captain) && <span className="unit-badge" style={{ color: team?.color }}>
                {captain && <Crown/>}{team?.name}{captain && '队长'}
              </span>}
              <span>{phases[msg.phase]}</span>
              <time dateTime={msg.createdAt}>{clock.format(new Date(msg.createdAt))}</time>
            </header>
            {msg.pickedBotId && <b className="draft-pick" style={{ color: picked?.color ?? team?.color }}>
              {msg.auto && '自动'}选中 → {picked?.name ?? msg.pickedBotId}
            </b>}
            <p>{msg.text}</p>
          </div>
        </article>
      })}
    </div>
    {live && !follow && <button className="follow" onClick={() => setFollow(true)}><ArrowDown/>回到底部</button>}
  </div>
}

export function GroupChatRoom({ messages, roster, competitors = [], live = false }: ChatProps) {
  const [selected, select] = useState('draft')
  const [expanded, expand] = useState(true)
  const teams = new Map<string, { name: string; color: string }>(roster?.teams.map(t => ['team:' + t.id, t]))
  const people = new Map(competitors.map(c => [c.id, c]))
  for (const m of messages) {
    if (!people.has(m.botId)) people.set(m.botId, { id: m.botId, name: m.name, color: m.color })
    if (!m.channel.startsWith('team:') || teams.has(m.channel)) continue
    const team = squadTeams.find(t => 'team:' + t.id === m.channel)
    teams.set(m.channel, team ?? { name: m.channelName, color: m.color })
  }
  const channel = teams.has(selected) ? selected : 'draft'
  const target = roster?.targetRound ?? messages[0]?.targetRound
  const source = messages[0]?.round
  const members = [...people.values()]
  const count = (id: string) => messages.filter(m => m.channel === id).length

  return <section className="group-room" aria-label="AI 群聊室">
    <div className="group-heading">
      <strong>{live ? '实时' : '回看'}{source !== undefined && ` R${source}`}{target !== undefined && ` · 备战 R${target}`}</strong>
      {roster && <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
        <Users/>分队名单<ChevronDown/>
      </button>}
    </div>
    <div className="group-channels" role="group" aria-label="群聊频道">
      <button aria-pressed={channel === 'draft'} onClick={() => select('draft')}>
        <MessagesSquare/>公共选秀大厅<code>{count('draft')}</code>
      </button>
      {[...teams].map(([id, team]) => <button key={id} aria-pressed={channel === id} onClick={() => select(id)}
        title="仅本队可见" style={{ color: team.color }}>
        <i className="unit-dot" style={{ background: team.color }}/>{team.name}私密群<LockKeyhole aria-label="仅本队可见"/><code>{count(id)}</code>
      </button>)}
    </div>
    {expanded && roster && <RosterStrip roster={roster} competitors={members}/>}
    <Conversation key={target + '/' + channel} messages={messages.filter(m => m.channel === channel)}
      competitors={members} roster={roster} live={live}/>
  </section>
}
