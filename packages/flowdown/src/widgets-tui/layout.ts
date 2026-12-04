/**
 * Rows laid out the way components lay out a page: a panel inside a rounded frame, children side
 * by side in columns, text centred or pushed apart. Every row stays within its width, counted in
 * the columns a terminal gives each character (`tui/width.ts`), so a Greek word and an emoji line
 * up as Latin does.
 */
import { DIM, patch, PLAIN, type Line, type Style } from '../tui/style'
import { width as columnsOf } from '../tui/width'
import { fit, lineWidth, span } from '../tui/wrap'

export { lineWidth, span }

/** `line` cut to `width` and filled with spaces to it: a cell of a column. */
export function padded(line: Line, width: number): Line {
  const [row = []] = fit(line, Math.max(1, width))
  const room = width - lineWidth(row)
  return room > 0 ? [...row, span(' '.repeat(room), PLAIN)] : row
}

/** `line` set in the middle of `width`. */
export function centred(line: Line, width: number): Line {
  const room = Math.max(0, width - lineWidth(line))
  const left = Math.floor(room / 2)
  return padded([span(' '.repeat(left), PLAIN), ...line], width)
}

/** Every run of `rows` drawn with `over` laid on its style: a title's weight, a caption's dimness. */
export const restyled = (rows: Line[], over: Style): Line[] =>
  rows.map((row) => row.map((run) => ({ text: run.text, style: patch(run.style, over) })))

/** The widest of `rows`. */
export const widest = (rows: Line[]): number =>
  rows.reduce((most, row) => Math.max(most, lineWidth(row)), 0)

/**
 * `rows` inside a rounded frame `width` wide, one column of air on each side. `edge` is how the
 * frame is drawn: dim for a panel, the focus colour for what the keyboard is on.
 */
export function framed(rows: Line[], width: number, edge: Style = DIM, centre = false): Line[] {
  const inner = Math.max(1, width - 4)
  const line = '─'.repeat(inner + 2)
  const out: Line[] = [[span(`╭${line}╮`, edge)]]
  for (const row of rows) {
    // A row kept from the last frame (a part of a card that grows) is framed as it was.
    const was = FRAMED.get(row)
    if (was !== undefined && was.inner === inner && was.edge === edge && was.centre === centre) {
      out.push(was.row)
      continue
    }
    const made = [
      span('│ ', edge),
      ...(centre ? centred(row, inner) : padded(row, inner)),
      span(' │', edge),
    ]
    FRAMED.set(row, { inner, edge, centre, row: made })
    out.push(made)
  }
  out.push([span(`╰${line}╯`, edge)])
  return out
}

/** Each row framed last, by the row inside the frame. */
const FRAMED = new WeakMap<Line, { inner: number; edge: Style; centre: boolean; row: Line }>()

/**
 * Cells side by side, each `widths[i]` wide, `gap` columns apart; a cell shorter than the others
 * is filled with blank rows, so every row of the result is as wide as all of them.
 */
export function besides(cells: Line[][], widths: number[], gap: number): Line[] {
  const height = cells.reduce((most, cell) => Math.max(most, cell.length), 0)
  const out: Line[] = []
  for (let y = 0; y < height; y++) {
    const row: Line = []
    cells.forEach((cell, index) => {
      if (index > 0) row.push(span(' '.repeat(gap), PLAIN))
      row.push(...padded(cell[y] ?? [], widths[index]!))
    })
    out.push(trimEnd(row))
  }
  return out
}

/** A row without the spaces it ends in: a terminal copies what it shows. */
function trimEnd(row: Line): Line {
  const out = [...row]
  while (out.length > 0 && out.at(-1)!.text.trim() === '' && out.at(-1)!.style === PLAIN) out.pop()
  return out
}

/** Columns for `count` cells across `width`, `gap` apart; null when each would be too narrow. */
export function columns(count: number, width: number, gap: number, least = 12): number[] | null {
  const each = Math.floor((width - gap * (count - 1)) / count)
  if (count === 0 || each < least) return null
  return Array.from({ length: count }, () => each)
}

/** How many columns `text` takes. */
export const textColumns = columnsOf
