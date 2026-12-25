/**
 * A block that is one long quote, read a piece of its blocks at a time: what a renderer needs to
 * draw a quote (a callout, a quoted passage) that grows on every token without reading all of it
 * again.
 *
 * A quote's blocks are read on their own when they are parted by a blank line of the quote and the
 * next one starts at its left edge: nothing before such a line reaches past it. A piece is lines
 * of the quote as written, `>` and all, so it parses as a quote with those blocks in it, and the
 * quote is the first piece's (a callout marked on it, as its first line says) with every piece's
 * blocks. Only a quote that is surely so is cut:
 *
 * - every line is marked (`>`, no tab after it): no lazy line;
 * - no form of the dialect but a callout on the first line (`[!STEPS]` takes the list after it,
 *   and an attribution, `— Name`, is read off the quote's last paragraph);
 * - no raw HTML at the start of a line, whose blocks blank lines do not all end;
 * - not between an image and the line under it that may be its caption;
 * - no definition of a link nor a footnote, which every block reads.
 *
 * Anything else, and a quote short enough to read whole, is read whole, as ever.
 */
import { closesFence, fenceRun } from '../core/blocks'
import { formOf } from '../core/forms'
import { parseContainerMarker } from '../dialect'
import { createPieceReader, type Cut, type PieceReader } from './pieces'

/** How many of a quote's blocks a piece holds, as few as a list's items (`LIST_ITEMS`). */
export const QUOTE_BLOCKS = 2

const MARK = /^ {0,3}> ?/
const FENCE = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/
const FORMULA = /^[ \t]{0,3}\$\$[ \t]*$/
const ATTRIBUTION = /^[ \t]*(?:—|--)[ \t]+/
const ITEM = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/

/** Whether a line of the quote starts a block that may start a piece; null when it keeps the quote whole. */
function step(cut: Cut, line: string): boolean | null {
  const mark = MARK.exec(line)
  if (mark === null || line.charCodeAt(mark[0].length) === 9) return null
  const inside = line.slice(mark[0].length)
  if (cut.fence !== null) {
    // Code or a formula: its blank lines part nothing, and what it says is not Markdown.
    if (cut.fence === '$$' ? FORMULA.test(inside) : closesFence(inside, cut.fence, FENCE))
      cut.fence = null
    return false
  }
  if (inside.trim() === '') {
    cut.blank = true
    return false
  }
  if (cut.read === 0 && cut.starts.length === 0) {
    // The first line may mark a callout, which is the first piece's; not a form that takes more.
    if (parseContainerMarker(inside.trim())) return null
  } else if (inside.includes('[!')) return null
  if (inside.includes(']:') || inside.includes('[^') || ATTRIBUTION.test(inside)) return null
  if (/^[ \t]*</.test(inside)) return null
  // After a blank line, a line at the left edge starts a block of its own; an item does not, since a
  // list goes on over blank lines to an item of its kind, nor a line that may be the caption of an
  // image above it (`*…*`, `_…_`), which is read with the image.
  const starts =
    cut.starts.length === 0 || (cut.blank && /^[^ \t*_]/.test(inside) && !ITEM.test(inside))
  cut.blank = false
  cut.fence = FORMULA.test(inside) ? '$$' : fenceRun(inside, FENCE)
  return starts
}

/** The reader of one document's long quote. */
export const createQuoteReader = (): PieceReader =>
  createPieceReader({
    type: 'blockquote',
    size: QUOTE_BLOCKS,
    step,
    // Only the first piece may be marked as a form.
    fits: (quote, first) => !first || !(formOf(quote) || quote.data),
  })
