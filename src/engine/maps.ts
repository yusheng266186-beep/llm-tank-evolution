import { COLS, HEIGHT, RADIUS, ROWS, TILE, WIDTH, type Grid, type Tile } from './types'

export const presets = ['十字要塞', '砖墙迷宫', '空旷狙击场', '四象限据点', '折射密室', '随机地图', '空白地图']
export const mapSources = new WeakMap<Grid, number>()
export const randomMap = 5, emptyMap = 6

// 旧存档的 4、5 分别指随机与空白。有名称时优先按名称恢复。
export function mapIndex(value: number | string, legacy = false) {
  if (typeof value === 'number') return legacy && (value === 4 || value === 5) ? value + 1 : value
  if (value === '随机对称地图' || value === '随机对称') return randomMap
  if (value === '清空场地' || value === '清空') return emptyMap
  return presets.indexOf(value)
}

// 相邻两席关于场心对称，前 12 席在四个象限各占三席。
export const spawns = [
  [176, 176], [WIDTH - 176, 176],
  [340, 56], [WIDTH - 340, 56],
  [264, 264], [WIDTH - 264, 264],
  [WIDTH / 2, 40],
].flatMap(([x, y]) => [{ x, y }, { x: WIDTH - x, y: HEIGHT - y }])

// 从西北顺时针排席，左右半场的同一席位关于中线镜像。
const quadrants = [[0, 4, 8], [2, 6, 10], [1, 5, 9], [3, 7, 11]]
const halves = [quadrants[0].concat(quadrants[3]), quadrants[1].concat(quadrants[2])]

export function squadStartPoint(teamIndex: number, teamCount: number, memberIndex: number, match: number) {
  const areas = teamCount === 2 ? halves : quadrants
  const seats = areas[(teamIndex + match) % areas.length]
  if (memberIndex >= seats.length) return spawns[(memberIndex * areas.length + teamIndex) % spawns.length]
  return spawns[seats[(memberIndex + match) % seats.length]]
}

// 步长与车数互质，优先拉开连续两局的出生距离，并避开四局内最近的邻位。
const strides: Record<number, number> = { 5: 2, 7: 2, 8: 3, 9: 2, 10: 3, 11: 2, 12: 5, 13: 2, 14: 5 }

export function startPoint(seat: number, count: number, match: number, bossSeat?: number) {
  if (seat === bossSeat) return { x: WIDTH / 2, y: HEIGHT / 2 }
  if (bossSeat !== undefined) {
    const hunterIdx = seat < bossSeat ? seat : seat - 1
    const slot = (hunterIdx + match) % Math.max(1, count - 1)
    return spawns[slot % spawns.length]
  }
  const slot = (seat + match * (strides[count] ?? 1)) % count
  return spawns[slot % spawns.length]
}

export function makeMap(index: number | string, rand = Math.random): Grid {
  const grid: Grid = Array.from({ length: ROWS }, () => Array<Tile>(COLS).fill(0))
  function rect(x: number, y: number, w: number, h: number, type: Tile) {
    for (let row = y; row < y + h; row++) grid[row].fill(type, x, x + w)
  }
  function mirror(x: number, y: number, w: number, h: number, type: Tile) {
    for (const c of [x, COLS - x - w])
      for (const r of [y, ROWS - y - h]) rect(c, r, w, h, type)
  }
  const source = mapIndex(index)
  mapSources.set(grid, source)
  switch (source) {
    case 0:
      mirror(6, 2, 3, 1, 1)
      mirror(6, 3, 1, 2, 1)
      mirror(3, 6, 3, 1, 2)
      mirror(9, 5, 2, 2, 3)
      mirror(12, 4, 2, 1, 2)
      mirror(1, 8, 3, 1, 4)
      mirror(7, 8, 1, 1, 2)
      mirror(13, 6, 1, 1, 1)
      rect(10, 8, 2, 2, 1)
      rect(16, 8, 2, 2, 1)
      mirror(10, 1, 2, 1, 4)
      break
    case 1:
      mirror(5, 1, 1, 5, 2)
      mirror(2, 5, 3, 1, 1)
      mirror(2, 8, 6, 1, 2)
      // 留出护盾和极速的对称入口，车心能到达投放点。
      mirror(5, 8, 1, 1, 0)
      mirror(8, 3, 4, 1, 2)
      mirror(8, 4, 1, 3, 1)
      mirror(11, 6, 3, 1, 2)
      mirror(10, 8, 2, 1, 1)
      mirror(2, 1, 2, 1, 3)
      mirror(12, 1, 1, 2, 4)
      break
    case 2:
      mirror(7, 4, 1, 2, 1)
      mirror(11, 8, 1, 1, 2)
      mirror(4, 8, 2, 1, 3)
      mirror(13, 3, 1, 1, 4)
      break
    case 3:
      mirror(7, 2, 4, 1, 1)
      mirror(7, 3, 1, 3, 2)
      mirror(8, 5, 3, 1, 1)
      mirror(10, 3, 1, 1, 2)
      mirror(3, 8, 3, 1, 4)
      mirror(13, 3, 1, 3, 3)
      mirror(12, 7, 1, 1, 1)
      break
    case 4:
      mirror(5, 1, 1, 5, 1)
      mirror(6, 5, 3, 1, 1)
      mirror(9, 2, 3, 1, 1)
      mirror(11, 4, 1, 3, 1)
      mirror(2, 7, 2, 1, 1)
      mirror(7, 8, 3, 1, 1)
      mirror(13, 6, 1, 1, 2)
      mirror(8, 3, 1, 1, 4)
      break
    case randomMap:
      for (let y = 1; y < ROWS / 2; y++)
        for (let x = 1; x < COLS / 2; x++) {
          const n = rand()
          if (n < .21) mirror(x, y, rand() < .4 ? 2 : 1, 1, n < .08 ? 1 : n < .15 ? 2 : n < .19 ? 3 : 4)
        }
      // 出生点可能跨格，连同车身覆盖的相邻格一起清空。
      for (const { x, y } of spawns) {
        const margin = RADIUS + 3
        const c = Math.floor((x - margin) / TILE), r = Math.floor((y - margin) / TILE)
        rect(c, r, Math.floor((x + margin) / TILE) - c + 1, Math.floor((y + margin) / TILE) - r + 1, 0)
      }
      rect(13, 8, 2, 2, 0)
      mirror(5, 8, 1, 1, 0)
      mirror(13, 5, 1, 1, 0)
  }
  return grid
}
