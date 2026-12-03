/**
 * Where controls stand on the screen, read from the rows drawn: each control's first run carries
 * its anchor (`w1:3`, the third control of the first reply), and its column is the width of what
 * is before it. The arrows move the keyboard by these places, as a page's would by sight.
 */
import type { Line } from '../tui/style'
import { width as columnsOf } from '../tui/width'

export interface Place {
  /** The control's anchor: its session, then its place in Tab's order. */
  anchor: string
  row: number
  col: number
}

/** The places of the anchored controls in `rows`, top to bottom. */
export function placesOf(rows: readonly Line[]): Place[] {
  const out: Place[] = []
  rows.forEach((row, index) => {
    let col = 0
    for (const run of row) {
      if (run.style.anchor !== undefined) out.push({ anchor: run.style.anchor, row: index, col })
      col += columnsOf(run.text)
    }
  })
  return out
}

export type Direction = 'up' | 'down' | 'left' | 'right'

/**
 * The control an arrow moves to from `from`: across, the nearest on the same row; up and down,
 * the nearest row that way, and on it the one nearest in column. Undefined when there is none.
 */
export function nearest(
  places: readonly Place[],
  from: Place,
  direction: Direction,
): Place | undefined {
  const across = direction === 'left' || direction === 'right'
  const sign = direction === 'right' || direction === 'down' ? 1 : -1
  let best: Place | undefined
  let score = Infinity
  for (const place of places) {
    if (place.anchor === from.anchor) continue
    const along = across ? (place.col - from.col) * sign : (place.row - from.row) * sign
    if (along <= 0) continue
    if (across && place.row !== from.row) continue
    const aside = across ? 0 : Math.abs(place.col - from.col)
    // Rows first: the next row that way wins over a nearer column further down.
    const own = across ? along : along * 1000 + aside
    if (own < score) {
      score = own
      best = place
    }
  }
  return best
}
