type Block = {
  type?: string
  role?: string
  text?: string
  thinking?: string
  reasoning?: string
  reasoning_content?: string
  content?: Block[] | string
  parts?: Block[]
  thought?: boolean
  usage?: Record<string, unknown>
}
type Event = Block & {
  item?: Block
  message?: Block
  delta?: Block | string
  result?: string | Block
  event?: Event
  token_usage?: Block['usage']
  choices?: { delta?: Block; message?: Block }[]
  error?: string | { message?: string }
  is_error?: boolean
}

// 保留原始 JSON 行；普通命令的文本、调度器日志及标准错误用带来源的事件封装。
export function parseStream(stdout: string, stderr = '') {
  const raw: string[] = [], plain: string[] = []
  let structured = false
  let response = '', thinking = '', textDelta = '', thoughtDelta = '', final = '', error: string | undefined
  let tokenUsage: Block['usage']
  function collect(block: Block, incremental = false) {
    if (block.role === 'user' || block.type === 'tool_result' || block.type === 'tool_use') return
    const thought = block.thought || /thinking|reasoning|thought/.test(block.type ?? '')
    const text = block.text ?? (typeof block.content === 'string' ? block.content : '')
    const reasoning = block.thinking ?? block.reasoning_content ?? block.reasoning ?? (thought ? text : '')
    if (incremental) {
      thoughtDelta += reasoning
      if (!thought) textDelta += text
    } else {
      if (reasoning) thinking += (thinking ? '\n' : '') + reasoning
      if (!thought) response += text
    }
    if (block.usage) tokenUsage = block.usage
    const parts = Array.isArray(block.content) ? block.content : block.parts
    if (parts) for (const part of parts) collect(part, incremental)
  }
  for (const line of stdout.split(/\r?\n/)) {
    let event: Event
    try {
      event = JSON.parse(line)
      if (!event || typeof event !== 'object') throw new Error('普通文本')
    } catch {
      plain.push(line)
      if (line) raw.push(JSON.stringify({ type: 'stdout', text: line }))
      continue
    }
    structured = true
    raw.push(line)
    if (event.event && typeof event.event === 'object') event = event.event
    if (event.type === 'user' || event.role === 'user') continue
    tokenUsage = event.usage ?? event.token_usage ?? tokenUsage
    if (event.type === 'error' || event.type === 'turn.failed' || event.is_error) {
      error = typeof event.error === 'string' ? event.error : event.error?.message ?? line
    }
    if (typeof event.result === 'string') final = event.result
    else if (event.result) collect(event.result)
    if (event.type === 'item.completed' && event.item) {
      if (event.item.type === 'agent_message' && response) response += '\n\n'
      if (event.item.type === 'agent_message' || event.item.type === 'reasoning') collect(event.item)
    } else if (event.choices?.[0]) {
      const { delta, message } = event.choices[0]
      if (delta) collect(delta, true)
      if (message) collect(message)
    } else if (event.delta) {
      collect(typeof event.delta === 'string' ? { type: event.type, text: event.delta } : event.delta, true)
    } else if (event.message && typeof event.message === 'object') collect(event.message)
    else if (!event.item) collect(event, event.type?.endsWith('delta'))
  }
  if (!structured && stdout) raw.splice(0, raw.length, JSON.stringify({ type: 'stdout', text: stdout }))
  if (stderr) raw.push(JSON.stringify({ type: 'stderr', text: stderr }))
  return {
    rawStream: raw.length ? raw.join('\n') + '\n' : '',
    responseText: final || response || textDelta || plain.join('\n'),
    thinkingText: thinking || thoughtDelta, tokenUsage, error,
  }
}
