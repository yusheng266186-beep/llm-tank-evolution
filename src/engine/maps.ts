import { COLS, ROWS, TILE, type Grid, type Tile } from './types'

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

export const spawns = [
  [3, 3], [24, 14], [24, 3], [3, 14], [13, 2], [14, 15], [2, 8], [25, 9],
].map(([x, y]) => ({ x: (x + .5) * TILE, y: (y + .5) * TILE }))

export function makeMap(index: number | string): Grid {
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
          const n = Math.random()
          if (n < .21) mirror(x, y, Math.random() < .4 ? 2 : 1, 1, n < .08 ? 1 : n < .15 ? 2 : n < .19 ? 3 : 4)
        }
      for (const {x, y} of spawns) grid[Math.floor(y / TILE)][Math.floor(x / TILE)] = 0
      rect(13, 8, 2, 2, 0)
  }
  return grid
}
