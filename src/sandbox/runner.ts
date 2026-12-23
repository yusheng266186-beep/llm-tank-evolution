import { defaults, type Command, type State } from '../engine/types'
import { workerCode } from './workerCode'

const url = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))
type Reply = { id: number; compiled?: boolean; command?: Command; error?: string; ms: number; compile?: boolean; ready?: boolean }

export class Runner {
  ms = 0
  timeouts = 0
  error = ''
  private worker!: Worker
  private launched!: Promise<boolean>
  private notify!: (ready: boolean) => void
  private streak = 0
  private last: Command = {}
  private pending = 0
  private serial = 0
  private watchdog = 0
  private failed = false
  private finish?: (cmd: Command) => void
  private code: string

  constructor(code: string, private timeout = defaults.timeout) {
    this.code = code
    this.start()
  }

  private start() {
    this.streak = 0
    this.serial = 0
    this.pending = 0
    this.launched = new Promise(resolve => { this.notify = resolve })
    this.worker = new Worker(url)
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.ready) {
        const limit = Math.max(500, this.timeout * 20)
        this.watchdog = window.setTimeout(() => {
          this.error = `预编译超时（${limit} ms）`
          this.failed = true
          this.stop()
        }, limit)
        this.pending = ++this.serial
        this.worker.postMessage({ id: this.pending, code: this.code, compileOnly: true })
        return
      }
      if (data.id !== this.pending) return
      clearTimeout(this.watchdog)
      this.pending = 0
      if (data.error !== undefined) this.error = data.error || '脚本抛出了空错误消息'
      if (data.compile || data.compiled) {
        if (data.compile) {
          this.failed = true
          this.stop()
        } else this.notify(true)
        return
      }
      this.ms = data.ms
      // 超时后到达的结果只能解除忙碌状态，不能替换有效指令。
      const late = this.streak > 0
      this.streak = 0
      if (data.command && !late) this.last = data.command
      this.finish?.(late ? this.last : data.command ?? {})
    }
    this.worker.onerror = event => {
      this.error = event.message
      this.stop()
      this.start()
    }
  }

  async run(state: State): Promise<Command> {
    // Worker 加载时间不计入模型的计算预算。
    if (this.failed || !await this.launched) return {}
    return new Promise(resolve => {
      const limit = state.rules.timeout
      const timer = window.setTimeout(() => {
        this.ms = limit
        this.timeouts++
        this.finish?.(this.last)
        if (++this.streak >= 3) this.restart()
        // 单步后即使没有新帧，也要终止仍在死循环的线程。
        else if (this.streak === 1) this.watchdog = window.setTimeout(() => this.restart(), Math.max(100, 4 * limit))
      }, limit)
      this.finish = command => {
        clearTimeout(timer)
        this.finish = undefined
        resolve(command)
      }
      if (this.pending) return
      this.pending = ++this.serial
      this.worker.postMessage({ id: this.pending, state })
    })
  }

  private restart() {
    this.stop()
    this.start()
  }

  stop() {
    clearTimeout(this.watchdog)
    this.worker.terminate()
    this.notify(false)
    this.finish?.(this.last)
  }
}
