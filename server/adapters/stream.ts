import { StringDecoder } from 'node:string_decoder'
import type { LiveStreamChunk, ThinkingSource } from '../types'

type Block = {
  type?: string
  role?: string
  text?: string
  text_delta?: string
  thinking_delta?: string
  response?: string
  thinking?: string
  reasoning?: string
  reasoning_content?: string
  content?: Block[] | string
  parts?: Block[]
  thought?: boolean
  usage?: Record<string, unknown>
}
type Event = Block & {
  item?: Block & { delta?: string }
  content_block?: Block
  message?: Block
  delta?: Block | string
  result?: string | Block
  step_update?: Block
  event?: Event
  token_usage?: Block['usage']
  choices?: { delta?: Block; message?: Block }[]
  error?: string | { message?: string }
  is_error?: boolean
}

// 保留原始 JSON 行；普通命令的文本、调度器日志及标准错误用带来源的事件封装。
export function parseStream(stdout: string, stderr = '', emit?: (chunk: LiveStreamChunk, incremental: boolean) => void) {
  const raw: string[] = [], plain: string[] = []
  let structured = false
  let response = '', thinking = '', textDelta = '', thoughtDelta = '', final = '', error: string | undefined
  let tokenUsage: Block['usage']
  let rawThought = false
  // 自动续写的 result 可能只回显末段。忽略首尾空白比较，保留原文和代码接缝。
  function continuedResponse() {
    const tail = final.trim()
    if (!tail) return
    return [response, textDelta].find(text => text.trim().length > tail.length && text.trimEnd().endsWith(tail))
  }
  function usage(data: Block['usage']) {
    if (data) tokenUsage = { ...tokenUsage, ...data }
  }
  function collect(block: Block, incremental = false) {
    if (block.role === 'user') return
    if (/tool|command_execution|file_change/.test(block.type ?? '')) {
      emit?.({ kind: 'tool', text: block.type! }, false)
      return
    }
    const thought = block.thought || /thinking|reasoning|thought/.test(block.type ?? '')
    const text = typeof block.text_delta === 'string' ? block.text_delta : typeof block.text === 'string' ? block.text : typeof block.content === 'string' ? block.content : ''
    const reasoning = [block.thinking_delta, block.thinking, block.reasoning_content, block.reasoning].find(v => typeof v === 'string') ?? (thought ? text : '')
    if (reasoning) {
      // Codex 的 reasoning 可能只是公开摘要，不能据此声称拿到了原始链。
      const raw = Boolean(block.thinking_delta || block.thinking || block.reasoning_content || block.type?.startsWith('thinking'))
      rawThought ||= raw
      emit?.({ kind: 'thinking', text: reasoning, ...(raw && { thinkingSource: 'raw_cot' }) }, incremental)
    }
    if (text && !thought) emit?.({ kind: 'text', text }, incremental)
    if (incremental) {
      thoughtDelta += reasoning
      if (!thought) textDelta += text
    } else {
      if (reasoning) thinking += (thinking ? '\n' : '') + reasoning
      if (!thought) response += text
    }
    usage(block.usage)
    const parts = Array.isArray(block.content) ? block.content : block.parts
    if (Array.isArray(parts)) for (const part of parts) if (part && typeof part === 'object') collect(part, incremental)
  }
  for (const line of stdout.split(/\r?\n/)) {
    let event: Event
    try {
      event = JSON.parse(line)
      if (!event || typeof event !== 'object') throw new Error('普通文本')
    } catch {
      plain.push(line)
      if (line) emit?.({ kind: 'text', text: line + '\n' }, true)
      if (line) raw.push(JSON.stringify({ type: 'stdout', text: line }))
      continue
    }
    structured = true
    raw.push(line)
    if (event.event && typeof event.event === 'object') event = event.event
    if (event.type === 'user' || event.role === 'user') continue
    usage(event.usage ?? event.token_usage)
    if (event.type === 'error' || event.type === 'turn.failed' || event.is_error) {
      error = typeof event.error === 'string' ? event.error : event.error?.message ?? line
      emit?.({ kind: 'error', text: error }, false)
      continue
    }
    if (event.step_update || event.type === 'step_update') {
      const step = event.step_update ?? event
      collect(step, true)
      continue
    }
    if (event.result !== undefined || event.type === 'result') {
      const result = event.result ?? event
      if (typeof result === 'string') final = result
      else {
        usage(result.usage)
        if (typeof result.response === 'string') final = result.response
        else if (typeof result.content === 'string') final = result.content
        else if (Array.isArray(result.content)) {
          const parts = result.content
          final = parts.filter(p => !/thinking|reasoning/.test(p.type ?? '')).map(p => p.text ?? '').join('')
          if (!thinking && !thoughtDelta) for (const p of parts) if (/thinking|reasoning/.test(p.type ?? '')) collect(p)
        } else collect(result)
      }
      if (final && emit && !continuedResponse()) emit({ kind: 'text', text: final }, false)
      continue
    }
    if (event.item && /tool|command_execution|file_change/.test(event.item.type ?? '')) {
      collect(event.item)
    } else if (event.content_block) {
      collect(event.content_block, true)
    } else if (event.item?.delta) {
      collect({ type: event.item.type, text: event.item.delta }, true)
    } else if (event.type === 'item.completed' && event.item) {
      if (event.item.type === 'agent_message' && response) response += '\n\n'
      if (event.item.type === 'agent_message' || event.item.type === 'reasoning') collect(event.item)
    } else if (event.type === 'item.delta' && event.item && !event.delta) {
      collect(event.item, true)
    } else if (event.type === 'item.updated' && event.item && !event.delta) {
      const { text, type } = event.item
      if (typeof text === 'string') emit?.({ kind: type === 'reasoning' ? 'thinking' : 'text', text }, false)
    } else if (event.choices?.[0]) {
      const { delta, message } = event.choices[0]
      if (delta) collect(delta, true)
      if (message) collect(message)
    } else if (event.delta) {
      collect(typeof event.delta === 'string' ? { type: event.item?.type ?? event.type, text: event.delta } : { type: event.type, ...event.delta }, true)
    } else if (event.message && typeof event.message === 'object') collect(event.message)
    else if (/^(status|system|init|progress|thread\.|turn\.|item\.started|message_start|message_stop)/.test(event.type ?? '')) {
      emit?.({ kind: 'status', text: event.text ?? (typeof event.message === 'string' ? event.message : event.type!) }, false)
    } else if (!event.item) collect(event, event.type?.endsWith('delta'))
  }
  if (!structured && stdout) raw.splice(0, raw.length, JSON.stringify({ type: 'stdout', text: stdout }))
  if (stderr) raw.push(JSON.stringify({ type: 'stderr', text: stderr }))
  const count = tokenUsage?.reasoning_output_tokens ?? tokenUsage?.thinking_tokens
  const thinkingTokens = typeof count === 'number' ? count : undefined
  const responseText = continuedResponse() || final || response || textDelta || plain.join('\n')
  const thinkingSource: ThinkingSource = rawThought ? 'raw_cot' : /^##\s+复盘与(思考|策略)\s*\n\s*[^#`\s]/m.test(responseText)
    ? 'explicit_reflection' : 'none'
  return {
    rawStream: raw.length ? raw.join('\n') + '\n' : '',
    responseText, thinkingTokens, thinkingSource,
    thinkingText: thinking || thoughtDelta, tokenUsage, error,
  }
}

// stdout 和调度器文件共用增量解码，保留跨块汉字与半行，跳过已播出的整段回显。
export function lineStream(emit: (chunk: LiveStreamChunk) => void) {
  const decoder = new StringDecoder('utf8')
  let pending = ''
  const sent = { thinking: '', text: '' }
  function line(value: string) {
    if (!value) return
    const parsed = parseStream(value, '', ({ kind, text, ...info }, incremental) => {
      if (kind === 'thinking' || kind === 'text') {
        if (!incremental) {
          if (sent[kind].endsWith(text)) return
          if (text.startsWith(sent[kind])) text = text.slice(sent[kind].length)
        }
        sent[kind] += text
      }
      if (text) emit({ kind, text, ...info })
    })
    if (parsed.thinkingTokens !== undefined) emit({ kind: 'status', text: '', thinkingTokens: parsed.thinkingTokens })
  }
  return {
    write(bytes: Buffer) {
      const lines = (pending + decoder.write(bytes)).split(/\r?\n/)
      pending = lines.pop()!
      for (const value of lines) line(value)
    },
    end() {
      line(pending + decoder.end())
      pending = ''
    },
  }
}
