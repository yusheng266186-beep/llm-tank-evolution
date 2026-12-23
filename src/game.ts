import { builtins, human } from './bots/builtins'
import { makeMap, presets, spawns } from './engine/maps'
import {
  defaults, DT, WIDTH, HEIGHT, type Bot, type Command, type Layers, type Point,
  type SandboxRules, type Tank, type Tool,
} from './engine/types'
import {
  addStartingItems, angleDiff, clamp, getState, makeWorld, report, spawn, step, updateZone,
} from './engine/world'
import { Runner } from './sandbox/runner'

const STORAGE = 'llm-tank-garage-v1'
function loadBots(): Bot[] {
  const raw = localStorage.getItem(STORAGE)
  if (!raw) return builtins
  try {
    return JSON.parse(raw)
  } catch (error) {
    console.error('无法读取模型车库', error)
    return builtins
  }
}

export const clock = (tick: number) => [Math.floor(tick * DT / 60), Math.floor(tick * DT) % 60]
  .map(v => String(v).padStart(2, '0')).join(':')

interface Score { bot: Bot; wins: number; kills: number }
interface Series { completed: number; scores: Score[] }

export class Game {
  rules = { ...defaults }
  mapIndex = 0
  map = makeMap(0)
  world = makeWorld(this.map)
  bots = loadBots()
  player = { ...human }
  runners = new Map<number, Runner>()
  layers: Layers = { aim: false, vision: false, grid: true, speech: true }
  tool: Tool = 'select'
  selected = this.bots[0]?.id
  hover?: Point
  dragging?: number
  keys = new Set<string>()
  firing = false
  paused = false
  speed = 1
  series?: Series
  result = ''
  private autoNext = 0
  private frames = 0
  private generation = 0
  private running = false
  private lastTime = 0
  private singleSteps = 0

  get batch() { return !!this.series && this.series.completed < 5 }
  get alive() { return this.world.tanks.filter(t => t.hp > 0) }
  get entrants() { return [...this.bots, this.player].filter(b => b.enabled) }

  toggleLayer(key: keyof Layers) {
    this.layers[key] = !this.layers[key]
    if (key === 'vision' && this.layers.vision && !this.rules.vision) {
      report(this.world, '当前全图可见，在规则中设置视野半径可显示视野圈')
    }
  }

  persist() { localStorage.setItem(STORAGE, JSON.stringify(this.bots)) }

  private invalidate() {
    this.generation++
    this.frames = 0
    this.singleSteps = 0
  }

  dispose() {
    this.invalidate()
    this.runners.forEach(runner => runner.stop())
    this.runners.clear()
  }

  round() {
    this.dispose()
    this.world = makeWorld(this.map)
    this.dragging = undefined
    this.result = ''
    this.autoNext = 0
    updateZone(this.world, this.rules)
    if (this.rules.autoPickups) addStartingItems(this.world)
    this.entrants.forEach((bot, i) => {
      const index = (i + (this.batch ? this.series!.completed : 0)) % spawns.length
      this.addTank(bot, spawns[index])
    })
    report(this.world, presets[this.mapIndex] + ' · ' + this.alive.length + ' 辆坦克入场')
    this.checkTeams()
  }

  restart() {
    this.series = undefined
    this.round()
  }

  setMap(index: number) {
    this.mapIndex = index
    this.map = makeMap(index)
    this.restart()
  }

  startSeries() {
    this.series = { completed: 0, scores: this.entrants.map(bot => ({ bot, wins: 0, kills: 0 })) }
    this.paused = false
    this.round()
  }

  stopSeries() {
    this.series = undefined
    this.paused = true
    this.invalidate()
  }

  private checkTeams() {
    const live = this.alive
    this.world.contested = live.length > 1 && (this.rules.friendlyFire || new Set(live.map(t => t.botId)).size > 1)
  }

  private addTank(bot: Bot, point: Point) {
    const t = spawn(this.world, bot, this.rules, point)
    if (t && bot.id !== human.id) this.runners.set(t.id, new Runner(bot.code))
    if (t && this.batch && !this.series!.scores.some(s => s.bot.id === bot.id))
      this.series!.scores.push({ bot, wins: 0, kills: 0 })
    return t
  }

  drop(bot: Bot, point: Point) {
    if (!bot.enabled) {
      bot.enabled = true
      this.persist()
    }
    if (this.addTank(bot, point)) {
      report(this.world, bot.name + ' 空降战场', bot.color)
      this.checkTeams()
      if (this.world.contested) this.result = ''
    }
  }

  useTool(tool: Tool) {
    this.tool = tool
    this.firing = false
    this.dragging = undefined
  }

  toggleBot(bot: Bot) {
    bot.enabled = !bot.enabled
    if (bot.enabled) {
      this.drop(bot, spawns[this.alive.length % spawns.length])
      if (bot.id === human.id) this.useTool('select')
    } else {
      this.removeTanks(bot.id)
      report(this.world, bot.name + ' 已撤离', bot.color)
    }
    this.persist()
  }

  private removeTanks(id: string) {
    for (const t of this.world.tanks) {
      if (t.botId !== id) continue
      this.runners.get(t.id)?.stop()
      this.runners.delete(t.id)
    }
    this.world.tanks = this.world.tanks.filter(t => t.botId !== id)
    this.world.bullets = this.world.bullets.filter(b => b.botId !== id)
    this.checkTeams()
    this.invalidate()
  }

  deleteBot(bot: Bot) {
    this.removeTanks(bot.id)
    this.bots = this.bots.filter(b => b.id !== bot.id)
    if (this.selected === bot.id) {
      this.selected = this.bots[0]?.id
      this.useTool('select')
    }
    this.persist()
  }

  save(bot: Bot) {
    const existing = this.bots.find(b => b.id === bot.id)
    if (existing) Object.assign(existing, bot)
    else this.bots.push(bot)
    this.selected = bot.id
    this.invalidate()
    const tanks = this.world.tanks.filter(t => t.botId === bot.id && t.hp > 0)
    for (const t of tanks) {
      t.name = bot.name
      t.color = bot.color
      t.say = ''
      this.runners.get(t.id)?.stop()
      this.runners.set(t.id, new Runner(bot.code))
    }
    if (!tanks.length) this.drop(bot, spawns[this.alive.length % spawns.length])
    else report(this.world, bot.name + ' 脚本已更新', bot.color)
    this.persist()
  }

  changeRules(next: SandboxRules) {
    const w = this.world
    for (const t of w.tanks) {
      t.hp *= next.maxHp / t.maxHp
      t.maxHp = next.maxHp
      t.cooldown *= next.cooldown / this.rules.cooldown
    }
    for (const b of w.bullets) {
      b.vx *= next.bulletSpeed / this.rules.bulletSpeed
      b.vy *= next.bulletSpeed / this.rules.bulletSpeed
    }
    this.rules = next
    updateZone(w, next)
    this.checkTeams()
  }

  private controls(t: Tank): Command {
    const held = (key: string) => Number(this.keys.has(key))
    const dx = held('KeyD') - held('KeyA'), dy = held('KeyS') - held('KeyW')
    const diff = angleDiff(Math.atan2(dy, dx), t.angle)
    const reverse = Math.abs(diff) > Math.PI / 2
    const turn = reverse ? angleDiff(diff, Math.PI) : diff
    const aim = this.hover && this.tool === 'select' ? Math.atan2(this.hover.y - t.y, this.hover.x - t.x) : t.turretAngle
    return {
      move: dx || dy ? Math.cos(diff) : 0, turn: dx || dy ? clamp(turn * 5, -1, 1) : 0,
      aimAngle: aim, fire: this.firing && this.tool === 'select',
    }
  }

  pause() {
    this.paused = !this.paused
    this.invalidate()
  }

  singleStep() {
    if (!this.paused) this.pause()
    if (this.result) this.restart()
    this.singleSteps++
    void this.pump()
  }

  // 渲染只累积时间，物理帧依次等待所有活跃控制器返回。
  animate(now: number) {
    const elapsed = this.lastTime ? Math.min(100, now - this.lastTime) : 0
    this.lastTime = now
    if (this.paused) return
    if (this.result) {
      this.autoNext -= elapsed
      if (this.autoNext <= 0) this.round()
      return
    }
    this.frames = Math.min(60, this.frames + elapsed / (DT * 1000) * this.speed)
    void this.pump()
  }

  private async pump() {
    if (this.running || this.result) return
    this.running = true
    const start = performance.now()
    try {
      while (this.singleSteps || (!this.paused && (this.batch || this.frames >= 1))) {
        if (this.singleSteps) this.singleSteps--
        else if (!this.batch) this.frames--
        const gen = this.generation, w = this.world
        const commands = new Map<number, Command>()
        const actors = this.alive
        await Promise.all(actors.map(async t => {
          const cmd = t.botId === human.id ? this.controls(t) : await this.runners.get(t.id)!.run(getState(w, t, this.rules))
          commands.set(t.id, cmd)
        }))
        if (gen !== this.generation) continue
        step(w, this.rules, commands, this.dragging)
        for (const t of actors) if (t.hp <= 0) this.runners.get(t.id)?.stop()
        const live = this.alive
        const teams = this.rules.friendlyFire ? live.length : new Set(live.map(t => t.botId)).size
        if ((w.contested && teams < 2) || (this.batch && (teams < 2 || w.tick * DT >= 60))) {
          this.finishRound(live)
          break
        }
        // 快速测分也要为绘制和输入留出时间。
        if (performance.now() - start > 13 && !this.singleSteps) break
      }
    } finally {
      this.running = false
    }
  }

  private finishRound(live: Tank[]) {
    live.sort((a, b) => b.kills - a.kills || b.hp - a.hp)
    const first = live[0], second = live[1]
    const tie = second && first.botId !== second.botId && first.kills === second.kills && first.hp === second.hp
    const winner = tie ? undefined : this.entrants.find(bot => bot.id === first?.botId)
    this.result = winner ? winner.name + ' 获胜' : '本局平局'
    report(this.world, this.result, winner?.color)
    if (winner) {
      winner.wins++
      this.persist()
    }
    this.autoNext = 2800
    if (this.series && this.batch) {
      for (const score of this.series.scores) {
        if (winner?.id === score.bot.id) score.wins++
        for (const t of this.world.tanks) if (t.botId === score.bot.id) score.kills += t.kills
      }
      if (++this.series.completed < 5) this.round()
      else this.paused = true
    }
  }
}

export function randomPoint(): Point {
  return { x: Math.random() * WIDTH, y: Math.random() * HEIGHT }
}
