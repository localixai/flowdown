/**
 * A block that is one long component (a `<card>` holding a long reply), read a piece of what it
 * holds at a time: what a renderer needs to draw a component that grows on every token without
 * reading all it holds again. A component reaches to its own closing tag, over blank lines, so a
 * reply written inside one is one block, and read whole it costs the block on every token.
 *
 * What a component holds is read on its own when it is parted by a blank line and the next line
 * starts at the left edge: nothing before such a line reaches past it. A piece is the opening tag,
 * those lines and a closing tag, so it parses as the component with those blocks in it, and the
 * component is the first piece's with every piece's blocks. Only a component that is surely so is
 * cut, at a line where:
 *
 * - no fence or `$$` formula is open, no tag that opened a line is left open (`html-open.ts`), and
 *   no `{#each}` or `{#if}`: a nested component, a loop, a code block hold their blank lines;
 * - the line is not an item (a list goes on over blank lines to an item of its kind), nor a line
 *   that may be an image's caption (`*…*`, `_…_`), which is read with the image above it;
 * - the component's own closing tag has not come: what follows it is the last piece's.
 *
 * A component whose first line is indented (what it holds is dedented as a whole), or that holds a
 * definition of a link, a footnote, a form of the dialect (`[!…]`) or a rare kind of HTML, is read
 * whole, as is one short enough to read whole.
 */
import { checked, continues, type Grown } from '../core/continues'
import { isOpen, openHtml, readHtml, type OpenHtml } from '../core/html-open'
import {
  inFence,
  logicLine,
  openingTag,
  scanLine,
  startScan,
  type TagScan,
} from '../engine/component'
import type { BlockReader, Node, Point } from '../engine/types'

/** How many of a component's blocks a piece holds. */
export const COMPONENT_BLOCKS = 8

const NAME = /^<([a-z][a-z0-9-]*)(?=[\s/>])/
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const FORMULA = /^ {0,3}\$\$[ \t]*$/
const ITEM = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/
/** What every block of the component reads, or what takes blocks after it: it is read whole. */
const WHOLE = /\]:|\[\^|\[!/
/** HTML that ends at a marker of its own (`<?…?>`, `<!DOCTYPE …>`, CDATA), not followed here. */
const OTHER_HTML = /^ {0,3}<(?:\?|![A-Za-z[])/

interface Cut {
  /** A number of its own, so a piece read in an earlier cut of other text is read again. */
  id: number
  text: string
  /** Where the lines read end: after the last whole line. */
  read: number
  /** Lines read since what the component holds started. */
  line: number
  name: string
  /** Where what the component holds starts: the line after its opening tag. */
  content: number
  /** Where each piece may start, and its line, counted from `content`. */
  starts: number[]
  lines: number[]
  /** The component's own tag, read as the parser reads it: its closing tag ends the cuts. */
  outer: TagScan
  closed: boolean
  html: OpenHtml
  logic: number
  fence: { char: string; length: number } | null
  blank: boolean
  /** Whether a line with text came yet: the first must start at the left edge. */
  seen: boolean
  whole: boolean
}

interface Piece {
  text: string
  from: number
  /** Where the next piece starts; undefined for the last. */
  to?: number | undefined
  /** The cut it was read in. */
  cut?: number
  scope: unknown
  component: Node | null
  /** What the last piece holds after the component: what stands beside its closing tag. */
  after: Node[]
}

/**
 * The reader of one document's growing block, when it is one long component (`BlockReader`).
 * `empty` names the components that hold nothing: one of them is never cut, it is read whole.
 */
export function createComponentReader(empty: readonly string[] = []): BlockReader {
  let cut: Cut | null = null
  let pieces: Piece[] = []
  return {
    read(source, closer, parse, scope, grown) {
      cut = cutOf(source, cut, grown, empty)
      if (cut === null || cut.whole || cut.starts.length <= COMPONENT_BLOCKS) return null
      // The line still being written may be a definition, which every piece reads.
      if (WHOLE.test(source.slice(cut.read))) return null
      const { starts, lines, content, name } = cut
      const prefix = source.slice(0, content)
      const kept = pieces
      const read: Piece[] = []
      const children: Node[] = []
      for (let at = 0, index = 0; at < starts.length; at += COMPONENT_BLOCKS, index++) {
        const from = starts[at]!
        const to = starts[at + COMPONENT_BLOCKS]
        const was = kept[index]
        // A complete piece of the same cut reads as it did: the cut went on only over text that
        // is the same, so it is not built and compared again on every token.
        if (
          was !== undefined &&
          to !== undefined &&
          was.to === to &&
          was.from === from &&
          was.cut === cut.id &&
          was.scope === scope
        ) {
          read.push(was)
          for (const child of was.component!.children ?? []) children.push(child)
          continue
        }
        const text =
          prefix +
          (to === undefined ? source.slice(from) + closer : `${source.slice(from, to)}</${name}>\n`)
        const piece =
          was && was.text === text && was.from === from && was.scope === scope
            ? was
            : pieceOf(
                parse(text),
                text,
                from,
                scope,
                from - content,
                lines[at]!,
                name,
                to === undefined,
              )
        piece.to = to
        piece.cut = cut.id
        if (piece.component === null) {
          pieces = []
          return null
        }
        read.push(piece)
        for (const child of piece.component.children ?? []) children.push(child)
      }
      pieces = read
      const first = read[0]!.component!
      const last = read.at(-1)!
      const component: Node = { ...last.component!, children }
      const opens = first.position?.start
      const closes = last.component!.position?.end
      if (opens && closes) component.position = { start: opens, end: closes }
      return { type: 'root', children: [component, ...last.after] }
    },
  }
}

/** A piece as parsed, its places moved to where it stands in the block; no component when it is not one. */
function pieceOf(
  root: Node,
  text: string,
  from: number,
  scope: unknown,
  offset: number,
  line: number,
  name: string,
  last: boolean,
): Piece {
  const [component, ...after] = root.children ?? []
  const data = (component?.data as { component?: { name: string; closed: boolean } } | undefined)
    ?.component
  const fits =
    component?.type === 'component' &&
    data?.name === name &&
    (last || (data.closed && after.length === 0))
  if (!fits) return { text, from, scope, component: null, after: [] }
  // What a component holds is placed from where it starts, as in the whole block; the piece's own
  // place and what follows it, from the block's start.
  for (const child of component.children ?? []) placed(child, offset, line)
  if (last) {
    const at = component.position
    if (at) component.position = { start: at.start, end: shifted(at.end, offset, line) }
    for (const node of after) placed(node, offset, line)
  }
  return { text, from, scope, component, after }
}

/**
 * Moves a node by `offset` and `lines`, and what it holds; not into a component's or a branch's
 * blocks, which are placed from where that component's own text starts.
 */
function placed(node: Node, offset: number, lines: number): void {
  const at = node.position
  if (at)
    node.position = { start: shifted(at.start, offset, lines), end: shifted(at.end, offset, lines) }
  if (node.type === 'component' || node.type === 'branch') return
  for (const child of node.children ?? []) placed(child, offset, lines)
}

const shifted = (at: Point, offset: number, lines: number): Point => ({
  ...at,
  line: at.line + lines,
  offset: at.offset + offset,
})

/** The cut of `source` as far as its whole lines go: from the last one when the text grew. */
function cutOf(
  source: string,
  before: Cut | null,
  grown: Grown | null | undefined,
  empty: readonly string[],
): Cut | null {
  const cut =
    before && continues(source, before.text, before.read, checked(grown, before.text))
      ? // The cut before is not read again: it goes on in place.
        Object.assign(before, { text: source })
      : start(source, empty)
  if (cut === null || cut.whole) return cut
  for (let end = source.indexOf('\n', cut.read); end !== -1; end = source.indexOf('\n', cut.read)) {
    if (!step(cut, source.slice(cut.read, end))) return { ...cut, read: end + 1, whole: true }
    cut.read = end + 1
    cut.line++
  }
  return cut
}

/** How many cuts were started: each one's id. */
let cuts = 0

/** A cut at the start of a block: its opening tag read; null while the tag is still being written. */
function start(source: string, empty: readonly string[]): Cut | null {
  const name = NAME.exec(source)?.[1]
  const tag = name === undefined ? null : openingTag(source)
  // Read whole up to its first line: a block that opens with another line is cut afresh.
  const first = source.indexOf('\n') + 1 || source.length
  const whole = { whole: true, read: first, starts: [] as number[], lines: [] as number[] } as Cut
  if (name === undefined || empty.includes(name)) return { ...whole, text: source }
  if (tag === null) return null
  const end = source.indexOf('\n', tag.end)
  if (end === -1) return null
  // Text after the tag on its line is a part of its own; a tag that closes itself holds nothing.
  if (tag.selfClosing || source.slice(tag.end, end).trim() !== '') return { ...whole, text: source }
  const outer = startScan(name)
  let closed = false
  for (const row of source.slice(0, end).split('\n'))
    if (!inFence(outer, row) && scanLine(outer, row) !== -1) closed = true
  return {
    id: ++cuts,
    text: source,
    read: end + 1,
    line: 0,
    name,
    content: end + 1,
    starts: [end + 1],
    lines: [0],
    outer,
    closed,
    html: openHtml(),
    logic: 0,
    fence: null,
    blank: false,
    seen: false,
    whole: closed,
  }
}

/** Reads a whole line into the cut: false when the component is to be read whole. */
function step(cut: Cut, line: string): boolean {
  if (WHOLE.test(line) || OTHER_HTML.test(line)) return false
  // The component's own closing tag, found as the parser finds it: nothing after it is cut.
  if (!cut.closed && !inFence(cut.outer, line) && scanLine(cut.outer, line) !== -1)
    cut.closed = true
  // A loop's markers are counted on every line inside one, as the parser counts them.
  if (cut.logic > 0) cut.logic = Math.max(0, cut.logic + logicLine(line).delta)
  if (cut.fence !== null) {
    if (closes(line, cut.fence)) cut.fence = null
    cut.blank = false
    return true
  }
  if (/^[ \t]*$/.test(line)) {
    cut.blank = true
    return true
  }
  if (!cut.seen) {
    cut.seen = true
    if (!/^[^ \t]/.test(line)) return false
  } else if (
    cut.blank &&
    !cut.closed &&
    cut.outer.fence === '' &&
    cut.logic === 0 &&
    !isOpen(cut.html) &&
    /^[^ \t*_]/.test(line) &&
    !ITEM.test(line)
  ) {
    cut.starts.push(cut.read)
    cut.lines.push(cut.line)
  }
  cut.blank = false
  if (cut.logic === 0) cut.logic = Math.max(0, logicLine(line).delta)
  readHtml(cut.html, `${line}\n`)
  const opens = FENCE.exec(line)
  if (FORMULA.test(line)) cut.fence = { char: '$', length: 2 }
  else if (opens && !(opens[1]![0] === '`' && opens[2]!.includes('`')))
    cut.fence = { char: opens[1]![0]!, length: opens[1]!.length }
  // `$$` inside a line may open a formula over the lines after it: read whole.
  else if (line.split('$$').length % 2 === 0) return false
  return true
}

const closes = (line: string, fence: { char: string; length: number }): boolean => {
  if (fence.char === '$') return FORMULA.test(line)
  const found = FENCE.exec(line)
  return (
    found !== null &&
    found[1]![0] === fence.char &&
    found[1]!.length >= fence.length &&
    found[2]!.trim() === ''
  )
}
