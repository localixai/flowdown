/**
 * A table drawn in columns: each as wide as what it holds while the row fits, and shared out by
 * what each needs when it does not. A grid is drawn only where its words are whole: when the
 * columns cannot hold them, each row is written as a record, every cell under the last after the
 * name of its column. Nothing is lost, only the grid.
 */
import type { Align } from '../engine/types'
import { BOLD, DIM, lineText, merged, patch, type Line } from './style'
import { lineWidth, span, wrap } from './wrap'
import { width } from './width'

/** Where a cell's own row ends (`<br>`): a run of this text, between the runs of the two rows. */
export const ROW_END = '\n'

/** A cell as the rows it was written on. */
function rowsOf(cell: Line): Line[] {
  const out: Line[] = [[]]
  for (const run of cell) {
    if (run.text === ROW_END) out.push([])
    else out.at(-1)!.push(run)
  }
  return out
}

/** The longest word a column is widened for: a longer one (an address, a path) is broken. */
const WORD = 12

/**
 * What a table's rows were measured and laid out as, kept by a view while the table grows: a row
 * that is the same object as last time is not measured again, and is laid out again only when
 * the widths of the columns changed. Given only for a table with nothing before its rows (no
 * quote, no list): what a row is drawn as is then its own.
 */
export type TableMemo = WeakMap<Line[], Measured>

interface Measured {
  count: number
  /** For each column, the width the row's cell takes on one line, and its longest word. */
  most: number[]
  least: number[]
  /** What it was last laid out for, and its rows then (merged, as a block's are). */
  sizes?: string
  laid?: Line[][]
  lines?: Line[]
}

export const createTableMemo = (): TableMemo => new WeakMap()

function measure(row: Line[], count: number, memo: TableMemo | undefined): Measured {
  const kept = memo?.get(row)
  if (kept && kept.count === count) return kept
  const most = Array.from({ length: count }, () => 1)
  const least = Array.from({ length: count }, () => 1)
  for (let at = 0; at < Math.min(count, row.length); at++) {
    const cell = row[at]!
    most[at] = Math.max(1, ...rowsOf(cell).map(lineWidth))
    for (const run of cell)
      for (const word of run.text.split(' ')) least[at] = Math.max(least[at]!, width(word))
  }
  const made = { count, most, least }
  memo?.set(row, made)
  return made
}

/**
 * The width of each column: what it holds when the table fits `budget`; when not, its longest
 * word and a share of the rest by what it wants. Null when the columns cannot hold their words.
 */
function widths(measured: Measured[], columns: number, budget: number): number[] | null {
  const most = Array.from({ length: columns }, () => 1)
  const least = Array.from({ length: columns }, () => 1)
  for (const row of measured) {
    for (let at = 0; at < columns; at++) {
      most[at] = Math.max(most[at]!, row.most[at]!)
      least[at] = Math.max(least[at]!, row.least[at]!)
    }
  }
  const sum = (list: number[]): number => list.reduce((all, own) => all + own, 0)
  if (sum(most) <= budget) return most
  const words = least.map((own) => Math.min(own, WORD))
  if (sum(words) > budget) return null
  const whole = sum(least) <= budget
  const base = whole ? least : words
  const more = (at: number) => (whole ? most : least)[at]! - base[at]!
  const spare = budget - sum(base)
  const wanted = Math.max(1, sum(base.map((_, at) => more(at))))
  const out = base.map((own, at) => own + Math.floor((more(at) * spare) / wanted))
  let left = Math.max(0, budget - sum(out))
  while (left > 0) {
    const before = left
    for (let at = 0; at < columns; at++) {
      if (left > 0 && out[at]! < most[at]!) {
        out[at]!++
        left--
      }
    }
    if (left === before) break
  }
  return out
}

/** `rows` of cells (the first is the header) as terminal rows no wider than `columns`. */
export function drawTable(
  rows: Line[][],
  aligns: readonly Align[],
  columns: number,
  first: Line,
  rest: Line,
  memo?: TableMemo,
): Line[] {
  const count = aligns.length
  if (count === 0) return []
  const room = Math.max(0, columns - Math.max(lineWidth(rest), lineWidth(first)))
  const out: Line[] = []
  const keep = first.length === 0 && rest.length === 0 ? memo : undefined
  const measured = rows.map((row) => measure(row, count, keep))
  const sizes = widths(measured, count, Math.max(0, room - (count * 3 + 1)))
  if (sizes === null) return records(rows, measured, columns, first, rest, keep !== undefined)
  const key = sizes.join(',')
  const rule = sizes.map((size) => '─'.repeat(size + 2)).join('┼')
  const ruleRow: Line = [...rest, span(`├${rule}┤`, DIM)]
  const laid = rows.map((row, index) => {
    const own = measured[index]!
    if (keep && own.sizes === key && own.laid) return own.laid
    const cells = sizes.map((size, at) =>
      rowsOf(row[at] ?? []).flatMap((line) => wrap(line, size, [], [])),
    )
    if (keep) Object.assign(own, { sizes: key, laid: cells, lines: undefined })
    return cells
  })
  // Rows of one line each need no rule between them; once one wraps, every row is ruled apart.
  const ruled = laid.slice(1).some((row) => row.some((cell) => cell.length > 1))
  const last = laid.length - 1
  laid.forEach((cells, index) => {
    const own = measured[index]!
    const header = index === 0
    // A row is the header or not for as long as it is the same object.
    if (keep && own.lines) {
      for (const line of own.lines) out.push(line)
    } else {
      const from = out.length
      const height = Math.max(1, ...cells.map((cell) => cell.length))
      for (let line = 0; line < height; line++) {
        const drawn: Line = [...(out.length === 0 ? first : rest), span('│', DIM)]
        for (let at = 0; at < count; at++) {
          const cell = cells[at]![line] ?? []
          const padding = Math.max(0, sizes[at]! - lineWidth(cell))
          const align = aligns[at]
          const left = align === 'right' ? padding : align === 'center' ? padding >> 1 : 0
          drawn.push(span(' '.repeat(left + 1), {}))
          for (const run of cell) drawn.push(header ? span(run.text, patch(run.style, BOLD)) : run)
          drawn.push(span(' '.repeat(padding - left + 1), {}), span('│', DIM))
        }
        out.push(keep ? merged(drawn) : drawn)
      }
      if (keep) own.lines = out.slice(from)
    }
    if (index === 0 || (ruled && index < last)) out.push(keep ? merged(ruleRow) : ruleRow)
  })
  return out
}

/** A table's rows as records: each cell after its column's name, a blank row between two rows. */
function records(
  rows: Line[][],
  measured: Measured[],
  columns: number,
  first: Line,
  rest: Line,
  keep: boolean,
): Line[] {
  const out: Line[] = []
  const names = rows[0]!
  // A row past the first of its cell is set in, where the width leaves room to.
  const hung = columns - lineWidth(rest) > 2 * WORD ? [...rest, span('  ', {})] : rest
  const put = (line: Line, before: Line): void => {
    for (const row of wrap(line, columns, before, hung)) out.push(keep ? merged(row) : row)
  }
  const key = `:${columns}:${names.map(lineText).join('\u0001')}`
  for (let index = rows.length > 1 ? 1 : 0; index < rows.length; index++) {
    const own = measured[index]!
    if (index > 1) out.push([...rest])
    if (keep && own.sizes === key && own.lines) {
      for (const line of own.lines) out.push(line)
      continue
    }
    const from = out.length
    names.forEach((name, at) => {
      const cell = index === 0 ? [] : rowsOf(rows[index]![at] ?? [])
      const label = name.map((run) =>
        span(run.text === ROW_END ? ' ' : run.text, patch(run.style, BOLD)),
      )
      if (index > 0 && label.length > 0) label.push(span(': ', DIM))
      const line = [...label, ...(cell[0] ?? [])]
      if (index > 0 && !cell[0]?.length) line.push(span('–', DIM))
      put(line, out.length === 0 ? first : rest)
      for (const more of cell.slice(1)) put(more, hung)
    })
    if (keep) Object.assign(own, { sizes: key, laid: undefined, lines: out.slice(from) })
  }
  return out
}
