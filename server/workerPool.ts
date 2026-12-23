import type { RoundEnvironment } from './types'
import { Worker } from 'node:worker_threads'
import { defaults, TILE, WIDTH, type Command, type State } from '../src/engine/types'
import { makeMap, presets } from '../src/engine/maps'
import { addStartingItems, getState, makeWorld, spawn, step, updateZone } from '../src/engine/world'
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
type Reply = { ready?: boolean; compiled?: boolean; id: number; command?: Command; error?: string; ms: number; compile?: boolean }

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

  constructor(private code: string, private timeout = defaults.timeout) {
    this.start()
  }

  private start() {
    const worker = this.worker = new Worker(source, { eval: true, execArgv: [] })
    this.serial = this.streak = 0
    this.ready = new Promise(resolve => {
      worker.on('message', (reply: Reply) => {
        if (worker !== this.worker) return
        if (!reply.ready) {
          if (reply.id === this.serial) this.finish?.(reply)
          return
        }
        const limit = Math.max(500, this.timeout * 20)
        const timer = setTimeout(() => this.finish?.(), limit)
        this.finish = result => {
          clearTimeout(timer)
          this.finish = undefined
          if (!result?.compiled) {
            this.failed = true
            this.errors.add(result ? result.error || '预编译失败' : `预编译超时（${limit} ms）`)
            void worker.terminate()
          }
          resolve()
        }
        worker.postMessage({ id: ++this.serial, code: this.code, compileOnly: true })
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
        if (reply.command) this.last = reply.command
        resolve(reply.command ?? {})
      }
      this.worker.postMessage({ id, state })
    })
  }

  async stop() { await this.worker.terminate() }
}

export async function validateBotCode(code: string, rules = defaults, env?: RoundEnvironment): Promise<string | undefined> {
  const mapIndex = env?.mapIndices[0] ?? 0
  const map = makeMap(mapIndex)
  // 在场地上方留出直射通道，随机图也不会把首发实弹挡在墙内。
  for (const row of map.slice(0, 2)) row.fill(0, 10, 18)
  const world = makeWorld(map, env?.mode, env?.modeConfig, env && {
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
  const self = spawn(world, bot, rules, { x: WIDTH / 2 - 110, y: TILE })!
  const enemy = spawn(world, { ...bot, id: 'enemy', name: '靶车' }, rules, { x: WIDTH / 2 + 110, y: TILE })!
  enemy.angle = enemy.turretAngle = Math.PI
  enemy.cooldown = 0
  const runner = new WorkerRunner(code, rules.timeout)
  const commands = new Map<number, Command>([[enemy.id, { move: .6, fire: true }]])
  let streak = 0
  try {
    for (let tick = 0; tick < 12; tick++) {
      const timeouts = runner.timeouts
      commands.set(self.id, await runner.run(getState(world, self, rules)))
      const frame = `冒烟测试第 ${tick + 1} 帧（tick=${tick}）`
      if (runner.errors.size) return frame + '：' + [...runner.errors][0]
      streak = runner.timeouts > timeouts ? streak + 1 : 0
      if (streak >= 3) return `${frame}连续 3 帧超时（每帧 ${rules.timeout} ms）`
      step(world, rules, commands)
    }
  } finally {
    await runner.stop()
  }
}
