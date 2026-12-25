/**
 * A block that is one long list, read a piece of items at a time: what a renderer needs to draw a
 * list that grows by an item a token without reading the items above it again.
 *
 * A list's items are read on their own when nothing between them reaches across: a line that
 * starts an item at the left edge with the list's own marker ends the item before it, whatever that
 * item holds. So a piece of items parses as the same items one parse of the whole list makes, and
 * the list is that list with them all. Only a list that is surely so is cut:
 *
 * - every line at the left edge starts an item with the list's marker: no lazy line, no other block;
 * - no blank line: one makes the list loose, which is the whole list's to say;
 * - no definition of a link (`[a]: /u`), which every item reads, nor a footnote, numbered across;
 * - no line that is a thematic break, which ends the list.
 *
 * Anything else, and a list short enough to read whole, is read whole, as ever.
 */
import { closesFence, FENCE_LINE, fenceRun, RULE } from '../core/blocks'
import { formOf } from '../core/forms'
import { createPieceReader, type Cut, type PieceReader } from './pieces'

/**
 * How many items a piece holds: a complete piece is read once, a token reads the last again. Two, so
 * that a list of three is read so already: a reply is half lists, and most of them are short.
 */
export const LIST_ITEMS = 2

/** A line that raw HTML opens, the marker of its item aside. */
const HTML = /^[ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*</

/** An item's line: its marker, the space after it, and something written after that. */
const ITEM = /^(?:([-*+])|\d{1,9}([.)]))[ \t]+\S/

/** Whether `text`, a line of the list, starts an item; null when it keeps the list from being cut. */
function step(cut: Cut, text: string): boolean | null {
  const under = /^(?:[ \t]|$)/.test(text)
  if (under && cut.fence !== null) {
    // Code: a blank line in it parts no blocks, and what it says is not Markdown.
    if (closesFence(text, cut.fence, FENCE_LINE)) cut.fence = null
    return false
  }
  if (text.trim() === '' || text.includes(']:') || text.includes('[^')) return null
  if (under) {
    if (cut.starts.length === 0) return null
    cut.fence = fenceRun(text, FENCE_LINE)
    // A block of raw HTML goes over the lines under it, and a fence among them is its text: which
    // of the two this one is, the whole list says.
    if (cut.fence !== null && cut.html) return null
    cut.html ||= HTML.test(text)
    return false
  }
  // At the left edge: an item of this list, which ends the one before it and any fence it held.
  const item = ITEM.exec(text)
  if (item === null || RULE.test(text)) return null
  const marker = (item[1] ?? item[2])!
  if (cut.starts.length > 0 && marker !== cut.marker) return null
  // A fence opened on an item's own line is not followed here: such a list is read whole.
  if (/^(?:[-*+]|\d{1,9}[.)])[ \t]+(?:`{3,}|~{3,})/.test(text)) return null
  cut.marker = marker
  cut.fence = null
  cut.html = HTML.test(text)
  return true
}

/** The reader of one document's long list. */
export const createListReader = (): PieceReader =>
  createPieceReader({
    type: 'list',
    size: LIST_ITEMS,
    step,
    // A tight list of the kind of the first, all its items read, with no form of the dialect on it.
    fits: (list, first, count) =>
      !list.spread &&
      !formOf(list) &&
      (!first || Boolean(first.ordered) === Boolean(list.ordered)) &&
      list.children?.length === count,
  })
