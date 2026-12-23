import { parseArgs } from 'node:util'
import type { GameMode } from '../src/engine/types'
import { runDoctor } from './doctor'
import { exportVideoKit } from './videoKit'
import { initLeague, positive } from './config'
import { printStatus } from './orchestrator'
import { runCliSeason } from './cliLive'

async function main() {
  const [command, ...args] = process.argv.slice(2)
  const { values } = parseArgs({
    args, options: {
      schedule: { type: 'string' }, resume: { type: 'boolean' }, 'manual-gate': { type: 'boolean' },
      season: { type: 'string' }, rounds: { type: 'string' }, matches: { type: 'string' },
      agents: { type: 'string' }, mode: { type: 'string' }, mock: { type: 'boolean' },
    },
  })
  const controller = new AbortController()
  const cancel = () => controller.abort()
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  const agents = values.agents?.split(',').map(s => s.trim())
  const schedule = values.schedule?.split(',').map(s => s.trim()) as GameMode[] | undefined
  if ((values.resume || command === 'export-video') && !values.season) throw new Error('请提供 --season')
  switch (command) {
    case 'init': {
      const config = initLeague()
      console.log(`league/config.json 已就绪，已准备 ${config.competitors.length} 个选手目录`)
      break
    }
    case 'status':
      printStatus(values.season)
      break
    case 'doctor': {
      const rows = await runDoctor({ agents, mock: values.mock, signal: controller.signal, onResult: row => console.log(JSON.stringify(row)) })
      if (rows.some(r => !r.ok)) process.exitCode = 1
      break
    }
    case 'export-video':
      console.log(exportVideoKit(values.season!))
      break
    case 'eval':
    case 'run':
      await runCliSeason({
        season: values.season ?? command + '-' + Date.now(),
        mode: values.mode as GameMode | undefined,
        rounds: positive(Number(values.rounds ?? Math.max(1, (schedule?.length ?? 0) - 1)), 'rounds'),
        matches: values.matches === undefined ? undefined : Number(values.matches),
        agents, schedule, signal: controller.signal, resume: values.resume, manualGate: values['manual-gate'],
        evalOnly: command === 'eval', mock: command === 'run' && !!values.mock,
      })
      break
    default: throw new Error('用法：npm run league:init、league:run、league:eval、league:doctor、league:export-video 或 league:status')
  }
}

main().catch(error => {
  const aborted = error.name === 'AbortError'
  console.error(aborted ? '操作已取消，已完成的记录保留在档案中。' : error)
  process.exitCode = aborted ? 130 : 1
})
