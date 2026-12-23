import { useState } from 'react'

// 只排版常用 Markdown，模型输出始终作为文本节点显示。
function inline(text: string) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) =>
    i % 2 === 0 ? part : part.startsWith('*')
      ? <strong key={i}>{part.slice(2, -2)}</strong> : <code key={i}>{part.slice(1, -1)}</code>)
}

export function Markdown({ text }: { text: string }) {
  return <div className="archive-text">
    {text.replace(/\r\n/g, '\n').split(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm).map((block, i) => {
      if (i % 2) return <pre key={i}>{block}</pre>
      return block.split('\n').map((line, j) => {
        if (!line.trim() || line.trim() === '<!-- 在此补充 -->') return null
        const heading = line.match(/^(#{1,6})\s+(.+)/)
        if (heading) return <h4 key={j}>{inline(heading[2])}</h4>
        if (/^[-*] /.test(line)) return <p key={j} className="archive-bullet">{inline(line.slice(2))}</p>
        return <p key={j}>{inline(line)}</p>
      })
    })}
  </div>
}

export function Patch({ text }: { text: string }) {
  let old = 0, next = 0, inHunk = false
  return <div className="patch-scroll"><div className="patch">
    {text.replace(/\n$/, '').split('\n').map((line, i) => {
      const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/)
      if (hunk) {
        old = +hunk[1]
        next = +hunk[2]
        inHunk = true
      }
      if (hunk || !inHunk || line.startsWith('\\')) return <div className="patch-header" key={i}>{line}</div>
      const add = line.startsWith('+'), del = line.startsWith('-')
      return <div className={add ? 'patch-add' : del ? 'patch-delete' : ''} key={i}>
        <span>{!add && old++}</span><span>{!del && next++}</span>{line}
      </div>
    })}
  </div></div>
}

export function RawEvents({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const lines = text.split(/\r?\n/).filter(Boolean)
  return <details className="raw-events" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>原始事件流 · {lines.length} 条</summary>
    {open && lines.map((line, i) => {
      let name = '事件', body = line
      try {
        const event = JSON.parse(line)
        name = [event.type, event.event?.type, event.item?.type, event.delta?.type].filter(Boolean).join(' / ') || name
        body = JSON.stringify(event, null, 2)
      } catch {
        name = '非 JSON 原文'
      }
      return <details key={i}><summary>{i + 1} · {name}</summary><pre>{body}</pre></details>
    })}
  </details>
}
