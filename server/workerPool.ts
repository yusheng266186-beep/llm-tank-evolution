import type { RoundEnvironment } from './types'
import { Worker } from 'node:worker_threads'
import { defaults, type Command, type State } from '../src/engine/types'
import { makeMap, presets, spawns } from '../src/engine/maps'
import { addStartingItems, getState, makeWorld, spawn, updateZone } from '../src/engine/world'
import { workerCode } from '../src/sandbox/workerCode'

// 使用浏览器原有编译器和指令归一化。tsx 在函数序列化时会保留 __name。
const source = `
const { parentPort } = require('node:worker_threads')
const self = { postMessage: data => parentPort.postMessage(data) }
parentPort.on('message', data => self.onmessage({ data }))
require('node:vm').runInNewContext(${JSON.stringify(workerCode)}, {
  self, performance, console, setTimeout, clearTimeout, setInterval, clearInterval, __name: fn => fn
})
`
type Reply = { ready?: boolean; id: number; command?: Command; error?: string; ms: number; compile?: boolean }

export class WorkerRunner {
  totalMs = 0
  maxMs = 0
  frames = 0
  timeouts = 0
  errors = new Set<string>()
  private worker!: Worker
  private ready!: Promise<void>
  private serial = 0
  private streak = 0
  private last: Command = {}
  private failed = false
  private finish?: (reply?: Reply) => void

  constructor(private code: string) {
    this.start()
  }

  private start() {
    const worker = this.worker = new Worker(source, { eval: true, execArgv: [] })
    this.serial = this.streak = 0
    this.ready = new Promise(resolve => {
      worker.on('message', (reply: Reply) => {
        if (worker !== this.worker) return
        if (reply.ready) resolve()
        else if (reply.id === this.serial) this.finish?.(reply)
      })
      worker.on('error', err => {
        if (worker !== this.worker) return
        this.errors.add(String(err))
        this.failed = true
        resolve()
        this.finish?.({ id: this.serial, ms: 0 })
      })
    })
  }

  get avgMs() { return this.frames ? this.totalMs / this.frames : 0 }

  async run(state: State): Promise<Command> {
    await this.ready
    if (this.failed) return {}
    const id = ++this.serial
    const limit = state.rules.timeout
    return new Promise(resolve => {
      const timer = setTimeout(() => this.finish?.(), limit)
      this.finish = reply => {
        clearTimeout(timer)
        this.finish = undefined
        const ms = reply?.ms ?? limit
        this.totalMs += ms
        this.maxMs = Math.max(ms, this.maxMs)
        this.frames++
        if (!reply) {
          this.timeouts++
          if (++this.streak === 3) {
            void this.worker.terminate()
            this.start()
          }
          resolve(this.last)
          return
        }
        this.streak = 0
        if (reply.error !== undefined) this.errors.add(reply.error || '脚本抛出了空错误消息')
        if (reply.compile) this.failed = true
        if (reply.command) this.last = reply.command
        resolve(reply.command ?? {})
      }
      this.worker.postMessage({ id, code: id === 1 ? this.code : undefined, state })
    })
  }

  async stop() { await this.worker.terminate() }
}

export async function validateBotCode(code: string, rules = defaults, env?: RoundEnvironment): Promise<string | undefined> {
  const mapIndex = env?.mapIndices[0] ?? 0
  const world = makeWorld(makeMap(mapIndex), env?.mode, env?.modeConfig, env && {
    mapIndex, mapName: presets[mapIndex], maxTicks: env.maxTicks, totalMatches: env.totalMatches,
    mutatorName: env.mutatorName, mutatorSummary: env.mutatorSummary,
  })
  if (env) {
    world.rulesDelta = env.environmentDelta
    world.rulesVersion = env.rulesVersion
  }
  updateZone(world, rules)
  if (rules.autoPickups) addStartingItems(world)
  const bot = { id: 'self', name: '测试车', color: '#2563EB', enabled: true, wins: 0, code }
  const self = spawn(world, bot, rules, spawns[0])!
  spawn(world, { ...bot, id: 'enemy' }, rules, spawns[1])
  const runner = new WorkerRunner(code)
  try {
    await runner.run(getState(world, self, rules))
    if (runner.timeouts) return `冒烟测试首帧超时（${rules.timeout} ms）`
    return [...runner.errors][0]
  } finally {
    await runner.stop()
  }
}
