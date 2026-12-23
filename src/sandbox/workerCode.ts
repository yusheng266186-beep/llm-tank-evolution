// 整个函数会被序列化到独立的 Worker，控制器和记忆只在该实例中存活。
function workerMain() {
  const memory = {}
  let think: (state: unknown, memory: object) => unknown

  function compile(source: string) {
    const blocks = Array.from(source.matchAll(/```(?:javascript|js)?\s*([\s\S]*?)```/gi))
    const code = (blocks.length ? blocks.map(b => b[1]).join('\n') : source).trim()
    const body = code.replace(/\bexport\s+default\s+/, 'return ').replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var)\b)/g, '')
    const resolve = '\n;return typeof think==="function"?think:typeof step==="function"?step:typeof update==="function"?update:undefined'
    let factory: Function
    try {
      factory = new Function(body + resolve)
    } catch (bodyError) {
      // 匿名函数声明仅在表达式位置合法。
      try {
        factory = new Function('return (\n' + code.replace(/;+$/, '') + '\n)')
      } catch {
        throw bodyError
      }
    }
    let fn = factory()
    if (typeof fn !== 'function') {
      fn = new Function('return (\n' + code.replace(/;+$/, '') + '\n)')()
    }
    if (typeof fn !== 'function') throw new TypeError('请提供 think、step、update 或直接返回一个控制函数')
    return fn
  }

  function normalize(result: unknown) {
    const cmd = (result ?? {}) as Record<string, unknown>
    const axis = (v: unknown) => Math.min(1, Math.max(-1, Number(v) || 0))
    return {
      move: axis(cmd.move), turn: axis(cmd.turn), turretTurn: axis(cmd.turretTurn),
      aimAngle: cmd.aimAngle != null && Number.isFinite(+cmd.aimAngle) ? +cmd.aimAngle : undefined,
      fire: Boolean(cmd.fire), say: Array.from(String(cmd.say ?? '')).slice(0, 24).join(''),
    }
  }

  self.onmessage = async ({ data }) => {
    const start = performance.now()
    let compiling = data.code !== undefined
    try {
      if (compiling) think = compile(data.code)
      if (data.compileOnly) {
        self.postMessage({ id: data.id, compiled: true, ms: performance.now() - start })
        return
      }
      compiling = false
      const command = normalize(await think(data.state, memory))
      self.postMessage({ id: data.id, command, ms: performance.now() - start })
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error)
      self.postMessage({ id: data.id, error: message, ms: performance.now() - start, compile: compiling })
    }
  }
  self.postMessage({ ready: true })
}

export const workerCode = '(' + workerMain.toString() + ')()'
