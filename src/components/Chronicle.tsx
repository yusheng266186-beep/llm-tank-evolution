import { useEffect, useState } from 'react'
import { BookOpen, ClipboardCopy, Pencil, RefreshCw, Save } from 'lucide-react'
import { leagueRequest } from '../league'
import { Markdown } from './ArchiveText'
import type { Copy } from './TopBar'

// 在直播间和观测台之间来回查看时，未保存的笔记按赛季留在当前页面内。
const drafts = new Map<string, { base: string; text: string }>()

interface Props {
  id: string
  folder?: string
  revision?: string
  copy?: Copy
  readOnlyText?: string
}

export function Chronicle({ id, folder, revision, copy, readOnlyText }: Props) {
  const path = '/seasons/' + encodeURIComponent(id)
  const [base, setBase] = useState(drafts.get(id)?.base)
  const [draft, setDraft] = useState(readOnlyText ?? drafts.get(id)?.text ?? '')
  const [editing, setEditing] = useState(!copy && readOnlyText === undefined)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [reload, setReload] = useState(0)
  const dirty = base !== undefined && draft !== base
  useEffect(() => {
    if (dirty) drafts.set(id, { base, text: draft })
    else drafts.delete(id)
  }, [base, dirty, draft, id])

  useEffect(() => {
    if (readOnlyText !== undefined || dirty || busy) return
    const controller = new AbortController()
    leagueRequest<{ chronicle: string }>(path, { signal: controller.signal }).then(({ chronicle }) => {
      if (controller.signal.aborted) return
      setBase(chronicle)
      setDraft(chronicle)
    }, err => { if (!controller.signal.aborted) setMessage(err.message) })
    return () => controller.abort()
  }, [path, revision, reload, dirty, busy, readOnlyText])

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      const result = await leagueRequest<{ chronicle: string }>(path + '/chronicle', {
        method: 'PUT', body: JSON.stringify({ chronicle: draft, base }),
      })
      setBase(result.chronicle)
      setDraft(result.chronicle)
      setMessage('已保存')
    } catch (err) {
      setMessage(String(err))
    } finally {
      setBusy(false)
    }
  }
  const [intro, ...sections] = draft.split(/^##\s+/m)
  return <section className="paper chronicle">
    <div className="paper-heading">
      <h3><BookOpen/>观察者实录</h3>
      <div className="note-actions">
        {copy && <button className="outline" onClick={() => copy(draft, 'chronicle')}><ClipboardCopy/>复制实录全文</button>}
        {readOnlyText === undefined && <>
          <button className="outline" onClick={() => setEditing(!editing)}><Pencil/>{editing ? '预览' : '编辑实录'}</button>
          <button className="primary" disabled={busy || base === undefined} onClick={save}>
            <Save/>{busy ? '保存中…' : '保存实录'}
          </button>
          <button className="icon" title="重新载入实录" disabled={busy} onClick={() => {
            if (dirty && !confirm('重新载入会丢弃未保存的草稿，继续吗？')) return
            setDraft(base ?? '')
            setMessage('')
            setReload(n => n + 1)
          }}><RefreshCw/></button>
        </>}
      </div>
    </div>
    {(message || dirty) && <div role="status" className="note-message">{message || '草稿尚未保存'}</div>}
    {editing ? <textarea aria-label="观察者实录" disabled={busy || base === undefined} placeholder="正在读取 observer-chronicle.md…"
      value={draft} onChange={e => { setDraft(e.target.value); setMessage('') }}/> : <>
      <Markdown text={intro}/>
      {sections.map((section, i) => {
        const [heading, ...body] = section.split('\n')
        const title = heading.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        return <details key={folder + '-' + i} open={!folder || heading.includes('(' + folder + '/')}>
          <summary>{title}</summary><Markdown text={body.join('\n')}/>
        </details>
      })}
    </>}
  </section>
}
