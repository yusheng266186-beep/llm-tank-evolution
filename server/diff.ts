// 按行做最长公共子序列，保留换行符以区分文件末尾是否换行。
// 分治时只保存一行长度表，避免为整份脚本分配二维矩阵。
function lengths(a: string[], b: string[]) {
  const row = new Uint32Array(b.length + 1)
  for (const x of a) {
    let diagonal = 0
    for (let j = 0; j < b.length; j++) {
      const above = row[j + 1]
      row[j + 1] = x === b[j] ? diagonal + 1 : Math.max(above, row[j])
      diagonal = above
    }
  }
  return row
}

function edits(a: string[], b: string[]): string[] {
  if (!a.length) return b.map(line => '+' + line)
  if (!b.length) return a.map(line => '-' + line)
  if (a.length === 1) {
    const index = b.indexOf(a[0])
    if (index < 0) return ['-' + a[0], ...b.map(line => '+' + line)]
    return b.map((line, i) => (i === index ? ' ' : '+') + line)
  }
  const mid = a.length >> 1
  const left = lengths(a.slice(0, mid), b)
  const right = lengths(a.slice(mid).reverse(), [...b].reverse())
  let split = 0
  for (let j = 1; j <= b.length; j++) {
    if (left[j] + right[b.length - j] > left[split] + right[b.length - split]) split = j
  }
  return edits(a.slice(0, mid), b.slice(0, split)).concat(edits(a.slice(mid), b.slice(split)))
}

function lines(text: string) {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? []
}

export function unifiedDiff(before: string, after: string) {
  if (before === after) return ''
  const a = lines(before), b = lines(after)
  let start = 0, tail = 0
  while (start < a.length && a[start] === b[start]) start++
  while (tail < Math.min(a.length, b.length) - start && a.at(-1 - tail) === b.at(-1 - tail)) tail++
  const ops = [
    ...a.slice(0, start).map(s => ' ' + s),
    ...edits(a.slice(start, a.length - tail), b.slice(start, b.length - tail)),
    ...a.slice(a.length - tail).map(s => ' ' + s),
  ]
  const hunks: [number, number][] = []
  for (const [i, op] of ops.entries()) {
    if (op[0] === ' ') continue
    const end = Math.min(ops.length, i + 4)
    const last = hunks.at(-1)
    if (last && i - 3 <= last[1]) last[1] = end
    else hunks.push([Math.max(0, i - 3), end])
  }
  let result = `--- ${before ? 'a/bot.js' : '/dev/null'}\n+++ ${after ? 'b/bot.js' : '/dev/null'}\n`
  let oldLine = 0, newLine = 0, previous = 0
  for (const [from, to] of hunks) {
    oldLine += from - previous
    newLine += from - previous
    const chunk = ops.slice(from, to)
    const removed = chunk.filter(op => op[0] !== '+').length
    const added = chunk.filter(op => op[0] !== '-').length
    result += `@@ -${oldLine + Number(removed > 0)},${removed} +${newLine + Number(added > 0)},${added} @@\n`
    for (const op of chunk) result += op.endsWith('\n') ? op : op + '\n\\ No newline at end of file\n'
    oldLine += removed
    newLine += added
    previous = to
  }
  return result
}
