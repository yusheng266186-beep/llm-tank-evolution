import { COLS, HEIGHT, ROWS, TILE, WIDTH, type Grid, type Tile } from './types'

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

// 每对点关于场心对称，前四席分居四角。14 席均留足车身半径与安全间距，避免出生时触发落点修正。
export const spawns = [
  [140, 120], [WIDTH - 140, 120], [WIDTH / 2, 72],
  [34, HEIGHT / 2], [350, 50], [WIDTH - 350, 50], [280, 280],
].flatMap(([x, y]) => [{ x, y }, { x: WIDTH - x, y: HEIGHT - y }])

export function startPoint(seat: number, count: number, match: number, bossSeat?: number) {
  if (seat === bossSeat) return { x: WIDTH / 2, y: HEIGHT / 2 }
  const turn = match % count
  let slot = (seat + turn) % count
  // 偶数车直接轮转，泰坦移至场心后只会空出偶数位。先让前 N-1 车轮转，
  // 每局末车和泰坦的下一席交换，最后一局再让各车补上换走的位置。
  if (bossSeat !== undefined && count % 2 === 0) {
    const last = count - 1
    const next = (turn + 1) % last
    if (count === 2) slot = seat
    else if (turn === last) slot = seat === last ? last : (2 * seat + last - 1) % last
    else if (seat === next) slot = last
    else slot = ((seat === last ? next : seat) + turn) % last
  }
  return spawns[slot % spawns.length]
}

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
          const n = Math.random()
          if (n < .21) mirror(x, y, Math.random() < .4 ? 2 : 1, 1, n < .08 ? 1 : n < .15 ? 2 : n < .19 ? 3 : 4)
        }
      for (const {x, y} of spawns) grid[Math.floor(y / TILE)][Math.floor(x / TILE)] = 0
      rect(13, 8, 2, 2, 0)
      mirror(5, 8, 1, 1, 0)
      mirror(13, 5, 1, 1, 0)
  }
  return grid
}
