import { parseArgs } from 'node:util'
import type { GameMode } from '../src/engine/types'
import { initLeague, positive } from './config'
import { printStatus, runSeason } from './orchestrator'

async function main() {
  const [command, ...args] = process.argv.slice(2)
  const { values } = parseArgs({
    args, options: {
      season: { type: 'string' }, rounds: { type: 'string' }, matches: { type: 'string' },
      agents: { type: 'string' }, mode: { type: 'string' }, mock: { type: 'boolean' },
    },
  })
  switch (command) {
    case 'init': {
      const config = initLeague()
      console.log(`league/config.json 已就绪，已准备 ${config.competitors.length} 个选手目录`)
      break
    }
    case 'status':
      printStatus(values.season)
      break
    case 'eval':
    case 'run':
      await runSeason({
        season: values.season ?? command + '-' + Date.now(),
        mode: values.mode as GameMode | undefined,
        rounds: positive(Number(values.rounds ?? 1), 'rounds'),
        matches: values.matches === undefined ? undefined : Number(values.matches),
        agents: values.agents?.split(',').map(s => s.trim()),
        evalOnly: command === 'eval', mock: command === 'run' && !!values.mock,
      })
      break
    default: throw new Error('用法：npm run league:init、league:run、league:eval 或 league:status')
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
