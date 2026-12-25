/**
 * Splitting a document into top-level blocks that can be rendered, and remembered, one by one.
 *
 * A streaming reply grows at its end, and re-rendering the whole of it on every token is work
 * proportional to its length, repeated per token. Cut at its top-level blocks instead, every block
 * but the last is text that no longer changes: a renderer that memoizes each block by its source
 * parses and reconciles only the tail.
 *
 * The cut must never change the result, so the text is cut only where one parse of the whole
 * document is certain to start a new top-level block, and a block is merged with its neighbours
 * wherever that parse would read them together:
 *   - the dialect's forms: a marker-only quote (`> [!STEPS]`) governs the list after it, `[!TABS]`
 *     the run of sections after it, and a `[!PROS]` right before a `[!CONS]` is one pair;
 *   - an image alone in its paragraph and an emphasis-only line under it, its caption;
 *   - an HTML block whose tag is closed further down;
 *   - a `$$` display formula with blank lines inside;
 *   - a document with footnote definitions, which resolve across blocks, is not split at all;
 *   - nor is one with link reference definitions, unless the caller resolves them across blocks
 *     (`refs`): then a paragraph of definitions, which one parse leaves nothing of, is joined to
 *     the block before it, and what it stands between is read as if it were not there.
 *
 * The boundaries are found by a scan of the lines (`step`), not by a Markdown lexer: it follows
 * only what decides where a top-level block can end (a fence, a list, an HTML block that blank
 * lines do not end), and where it cannot tell, it stops cutting for the rest of the document.
 * Merging is always safe, a wrong cut never is. The tests render a corpus both ways and require
 * the same markup, at every prefix.
 */
import { parseContainerMarker, type ContainerKind } from '../dialect'
import { isOpen, openHtml, readHtml, type OpenHtml } from './html-open'
import type { References } from '../engine/types'
import { checked, continues, type Grown } from './continues'

export interface MarkdownBlock {
  /** The block's own source. */
  source: string
  /** Where it starts in the document: characters before it, and its 1-based line. */
  offset: number
  line: number
  /**
   * The document's link definitions, for a block that may refer to one: what `parse` takes as
   * `refs`. Only a document made with `refs` hands them out.
   */
  refs?: References | undefined
}

/** How a document is cut. */
export interface SplitOptions {
  /**
   * The caller resolves link reference definitions across blocks (each block is parsed with the
   * document's, as `createDocument({ refs: true })` hands them out), so a document that has them
   * is cut like any other. Without it such a document stays one block.
   */
  refs?: boolean
}

export const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
/** A fence's line however far it is indented: under a list item. */
export const FENCE_LINE = /^[ \t]*(`{3,}|~{3,})(.*)$/
const ITEM = /^( {0,3})([-+*]|\d{1,9}[.)])(.*)$/
/** A list item that may interrupt a paragraph: a bullet, or the number 1, with text after it. */
const INTERRUPTING_ITEM = /^ {0,3}(?:[-+*]|1[.)]) +\S/
export const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/
export const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/
const UNDERLINE = /\n {0,3}(?:=+|-+)[ \t]*(?:\n|$)/
const QUOTE = /^ {0,3}>[ \t]?(.*)$/
/** HTML blocks that a blank line does not end: how each opens, and what closes it. */
const LONG_HTML: ReadonlyArray<readonly [RegExp, RegExp]> = [
  // A `<textarea … />` that closes itself is a component's field (`widgets`), not raw text to a
  // `</textarea>`.
  [
    /^ {0,3}<(?:pre|script|style|textarea(?![^\n>]*\/>\s*$))(?=[\s>]|$)/i,
    /<\/(?:pre|script|style|textarea)>/i,
  ],
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<!\[CDATA\[/, /\]\]>/],
  [/^ {0,3}<![A-Za-z]/, />/],
]
const HTML_START = /^ {0,3}<[A-Za-z/!?]/
const FOOTNOTE_DEFINITION = /\[\^[^\]\s]{1,200}\]:/
const LINK_DEFINITION = /^ {0,3}\[[^\]]+\]:/
/** A line of a quote that may be a link definition written in it. */
const QUOTED_DEFINITION = /^ {0,3}>[ \t]? {0,3}\[[^\]]+\]:/
const OPEN_LABEL = /^ {0,3}\[[^\]]*$/
/**
 * How a piece that is link definitions starts: with one, its label on one line or over several,
 * under the blank lines a document may open with.
 */
const DEFINITION_OPENS = /^(?:[ \t]*\n)* {0,3}\[(?:[^\]\\]|\\[^])*\]:/
/** An image alone, written out or as a definition may complete it: `![alt][label]`, `![alt]`. */
const IMAGE_ONLY = /^!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])?$/
const DOUBLE_DOLLAR = /(?<!\\)\$\$/g

const whole = (markdown: string): MarkdownBlock[] => [{ source: markdown, offset: 0, line: 1 }]

/** The run of marks a fence line opens with, or null: a backtick fence has no backtick after it. */
export const fenceRun = (line: string, pattern = FENCE): string | null => {
  const [, run = null, rest = ''] = pattern.exec(line) ?? []
  return run?.[0] === '`' && rest.includes('`') ? null : run
}

/** Whether `line` closes the fence `run` opened: as many of its marks or more, and nothing else. */
export const closesFence = (line: string, run: string, pattern = FENCE): boolean => {
  const [, closing = '', rest = ''] = pattern.exec(line) ?? []
  return closing.startsWith(run) && rest.trim() === ''
}

/**
 * What the scan knows after a line: only what decides where a top-level block can end. What is not
 * set yet is not so.
 */
interface Scan {
  /** The opening run of the top-level fence the text is inside. */
  fence: string | null
  /** What closes the HTML block the text is inside, one that blank lines do not end. */
  html: RegExp | null
  /** The content column of the open top-level list item; 0 outside a list. */
  list: number
  /** The list may already be over: a line left of the item that was a lazy continuation or not. */
  unsure?: boolean
  /**
   * The open item has no text yet: its marker line had nothing after it. Such an item holds at
   * most one blank line, so a blank line now ends it (`ended`), and the next line, however far it
   * is indented, is not in it: the next item, or a block after the list.
   */
  empty?: boolean
  ended?: boolean
  /** The lines since the last blank one may be an HTML block, where a fence line is not a fence. */
  markup?: boolean
  /** The next line starts a block: the last one was blank or closed a fence, or there was none. */
  fresh: boolean
  /** An odd number of `$$` so far in this block: a display formula may be open. */
  odd?: boolean
  /** A `[label` that has not closed yet: it may turn out to be a link definition. */
  label?: boolean
  /**
   * The last line with text was indented four or more: code, or the rest of a paragraph. The
   * parser still has indented code open when it reads the next line, and reads it as one that
   * interrupts: `2. two` or an empty `-` is then text, not a list. The line after is never cut.
   */
  indented?: boolean
  /** The last line with text closed a top-level fence: whatever comes next is a new block. */
  closed?: boolean
  /** Text follows a closed fence in the same piece: that piece is not only a fence. */
  mixed?: boolean
  /** The opening run of a fence inside the open list item. */
  inner: string | null
  /** A line with text has been read: blank lines at the very start belong to the first block. */
  seen?: boolean
  /** The scan cannot tell what the next lines are: no more cuts. */
  stuck?: boolean
  /** A definition that resolves across blocks: the document stays one block. */
  whole?: boolean
}

const start = (): Scan => ({ fence: null, html: null, list: 0, fresh: true, inner: null })

/** The column a line's text starts at, tabs to the next multiple of four; -1 for a blank line. */
function indentOf(line: string): number {
  let column = 0
  for (let index = 0; index < line.length; index += 1) {
    const code = line.charCodeAt(index)
    if (code === 32) column += 1
    else if (code === 9) column += 4 - (column % 4)
    else return column
  }
  return -1
}

/**
 * The content column of a list item's line, 0 when the line is not one, -1 when it is one whose
 * column a tab after the marker leaves unknown.
 */
function itemColumn(line: string): number {
  const item = ITEM.exec(line)
  if (!item) return 0
  const base = item[1]!.length + item[2]!.length
  const rest = item[3]!
  if (rest === '') return base + 1
  if (rest[0] === '\t') return -1
  if (rest[0] !== ' ') return 0
  const text = rest.trimStart()
  const spaces = rest.length - text.length
  if (text === '') return base + 1
  if (rest.slice(0, spaces).includes('\t')) return -1
  return base + (spaces > 4 ? 1 : spaces)
}

/**
 * One line through the scan. True when the line starts a new top-level block for certain: after a
 * blank line outside every open construct, or as the fence line of a top-level fence.
 */
function step(scan: Scan, line: string, refs: boolean): boolean {
  const seen = scan.seen
  const closed = scan.closed
  if (!seen && line.trim() !== '') scan.seen = true
  const cut = advance(scan, line, refs)
  // A line with text right after a fence that did not start a block: the scan was stuck on it.
  if (closed && !scan.closed && !cut) scan.mixed = true
  return cut && seen === true
}

function advance(scan: Scan, line: string, refs: boolean): boolean {
  if (scan.stuck || scan.whole) return false
  if (scan.fence) {
    if (closesFence(line, scan.fence)) {
      scan.fence = null
      scan.fresh = true
      scan.closed = true
    }
    return false
  }
  if (scan.html) {
    // Opened on a line of another HTML block, it is that block's text, which this blank line ends.
    if (scan.markup && line.trim() === '') return stick(scan)
    if (scan.html.test(line)) scan.html = null
    return false
  }
  const indent = indentOf(line)
  if (indent === -1) {
    scan.fresh = true
    scan.markup = false
    scan.label = false
    if (scan.list > 0 && scan.empty) scan.ended = true
    return false
  }
  const fresh = scan.fresh
  const closed = scan.closed
  scan.fresh = false
  scan.closed = false

  if (FOOTNOTE_DEFINITION.test(line)) return definition(scan)
  // A link definition keeps the document whole only when nobody resolves it across blocks.
  if (!refs) {
    if (LINK_DEFINITION.test(line)) return definition(scan)
    if (scan.label) {
      const close = line.indexOf(']')
      if (close !== -1) {
        if (line[close + 1] === ':') return definition(scan)
        scan.label = false
      }
    } else if (OPEN_LABEL.test(line)) scan.label = true
  }

  const odd = scan.odd
  if (line.includes('$$') && (line.match(DOUBLE_DOLLAR)?.length ?? 0) % 2 === 1) scan.odd = !odd

  // A backtick fence has no backtick in its info string: ```` ```a``` ```` is inline code.
  const run = fenceRun(line)
  const opensFence = run !== null
  // Inside a formula or an HTML block a fence line is text, and which of the two it is here
  // cannot be told from the lines alone.
  if (opensFence && (odd || scan.markup)) return stick(scan)

  if (scan.list > 0) {
    if (indent >= scan.list && !scan.ended) {
      scan.empty = false
      // In the item, if the list is still open; a top-level fence if it is not.
      if (opensFence && scan.unsure) return stick(scan)
      if (scan.unsure && HTML_START.test(line)) scan.markup = true
      if (scan.inner) {
        if (closesFence(line, scan.inner, FENCE_LINE)) scan.inner = null
      } else scan.inner = fenceRun(line, FENCE_LINE)
      return false
    }
    // A fence in the item that a line left of the item ends: where its last blank lines go
    // depends on what follows, so nothing is cut from here on.
    if (scan.inner) return stick(scan)
    const column = RULE.test(line) ? 0 : itemColumn(line)
    if (column === -1) return stick(scan)
    if (column > 0) {
      // The next item of the list (or of a new one right after it).
      scan.list = column
      openItem(scan, line)
      if (fresh) scan.unsure = false
      return false
    }
    if (
      fresh ||
      opensFence ||
      HEADING.test(line) ||
      RULE.test(line) ||
      QUOTE.test(line) ||
      LONG_HTML.some(([opens]) => opens.test(line))
    ) {
      // Left of the item after a blank line, or a block that cannot be a lazy continuation: the
      // list is over, and the line is read as a top-level one below.
      scan.list = 0
      scan.unsure = scan.empty = scan.ended = false
    } else {
      // A lazy continuation of the item's paragraph, or, if the item did not end in a paragraph,
      // the first line after the list.
      scan.unsure = true
      if (HTML_START.test(line)) scan.markup = true
      return false
    }
  }

  // Indented four or more after a blank line: indented code, which goes on over blank lines.
  // Right after a fence, any line starts a block.
  const indented = scan.indented
  scan.indented = indent >= 4
  const cut = closed || (fresh && indent < 4 && !odd && !indented)
  for (const [opens, closes] of LONG_HTML) {
    if (!opens.test(line)) continue
    if (!closes.test(line.replace(opens, ''))) scan.html = closes
    return cut
  }
  if (opensFence) {
    scan.fence = run
    // A fence starts a block wherever it is written, and is one whatever follows it.
    return !odd
  }
  const column = indent < 4 && !RULE.test(line) ? itemColumn(line) : 0
  if (column === -1) return stick(scan)
  // After a line indented four, which was code or the rest of a paragraph, only the scan of the
  // lines before it could say which a list item that cannot interrupt is.
  if (column > 0 && indented && !INTERRUPTING_ITEM.test(line)) return stick(scan)
  if (column > 0) {
    scan.list = column
    openItem(scan, line)
    scan.unsure = scan.markup || (!fresh && !INTERRUPTING_ITEM.test(line))
    return cut
  }
  if (HTML_START.test(line)) scan.markup = true
  return cut
}

/** A list item opens on `line`: whether it has text yet. */
function openItem(scan: Scan, line: string): void {
  scan.empty = ITEM.exec(line)![3]!.trim() === ''
  scan.ended = false
}

function stick(scan: Scan): false {
  scan.stuck = true
  return false
}

function definition(scan: Scan): false {
  scan.whole = true
  return false
}

/** The line of `text` that starts at `at`, without its newline. */
function lineAt(text: string, at: number): string {
  const end = text.indexOf('\n', at)
  return text.slice(at, end === -1 ? text.length : end)
}

/**
 * The pieces the scan cut (`starts`, offsets into `text`) joined into the blocks that must render
 * together: the offsets where a block starts. Read by the same grammar as the remark pass.
 */
function group(
  text: string,
  starts: readonly number[],
  refs: boolean,
  free: Free = { from: 0, to: 0 },
): number[] {
  const count = starts.length
  const endOf = (piece: number) => (piece + 1 < count ? starts[piece + 1]! : text.length)
  const first = (piece: number) => (piece < count ? lineAt(text, starts[piece]!) : '')
  /**
   * Whether a piece may be link definitions and nothing else: a paragraph one parse leaves nothing
   * of. What it stands between is then next to each other, so every test below of what comes
   * "right after" looks past it, and it is drawn with the block before it. Read loosely (a piece
   * that opens with what looks like a definition): joining more is safe.
   */
  const vanishes = (piece: number): boolean =>
    refs && piece < count && DEFINITION_OPENS.test(text.slice(starts[piece]!, endOf(piece)))
  /**
   * The pieces that may be what comes right after: each one that may vanish, since read loosely
   * it may also be more than definitions, and the first that cannot.
   */
  const ahead = (piece: number): number[] => {
    const out: number[] = []
    let at = piece
    for (; vanishes(at); at += 1) out.push(at)
    if (at < count) out.push(at)
    return out
  }
  /** A piece's first line as one parse has it: under the definitions it may start with. */
  const top = (piece: number): string => {
    if (!vanishes(piece)) return first(piece)
    for (const line of text.slice(starts[piece]!, endOf(piece)).split('\n'))
      if (line.trim() !== '' && !LINK_DEFINITION.test(line)) return line
    return ''
  }
  /**
   * A piece's text as HTML can be in it. A piece that opens with a fence line is that fence: the
   * scan cuts before a top-level fence only where it is one, so what the fence holds is code, and
   * a tag in it (`<li>` left to the parser to close, a render prop whose `=>` reads as the end of
   * a tag) neither opens an HTML block nor closes one. What follows its closing line, when the
   * scan got stuck there, is read as it is; a fence still open at the end is code to the end.
   */
  const markupOf = (piece: number): string => {
    const body = text.slice(starts[piece]!, endOf(piece))
    const lines = body.split('\n')
    let at = 0
    while (at < lines.length && lines[at]!.trim() === '') at += 1
    const run = fenceRun(lines[at] ?? '')
    if (run === null) return body
    while (++at < lines.length)
      if (closesFence(lines[at]!, run)) return lines.slice(at + 1).join('\n')
    return ''
  }
  /** Whether a piece may open or close a tag or a comment: most hold no `<`, and are not read. */
  const mayTouch = (html: OpenHtml, piece: number): boolean => {
    if (html.tags.size > 0) return true
    const body = text.slice(starts[piece]!, endOf(piece))
    return body.includes('<') || body.includes('-->')
  }
  const kindOf = (line: string): ContainerKind | null => {
    const quoted = QUOTE.exec(line)
    return quoted ? (parseContainerMarker(quoted[1]!.trimStart())?.kind ?? null) : null
  }
  const isItem = (line: string) => !RULE.test(line) && itemColumn(line) !== 0

  /** The piece after the tabs whose first heading is in `holder`, on `line` or underlined. */
  const tabsEnd = (holder: number, line: string, fallback: number): number => {
    if (holder >= count) return fallback
    const opening = HEADING.exec(line)
    // A heading underlined with `===` has a depth this scan does not read: it ends at a `---`.
    if (!opening && !UNDERLINE.test(text.slice(starts[holder]!, endOf(holder)))) return fallback
    const depth = opening ? opening[1]!.length : 1
    let end = holder + 1
    for (; end < count; end += 1) {
      const next = first(end)
      // A rule right before a heading of this depth parts two tabs; any other ends them.
      if (RULE.test(next) && HEADING.exec(belowRule(end))?.[1]!.length !== depth) break
      const heading = HEADING.exec(next)
      if (heading && heading[1]!.length < depth) break
    }
    return end
  }
  /** The line under a piece's opening rule: its own next line, or the next piece's first. */
  const belowRule = (piece: number): string => {
    const own = text.slice(starts[piece]!, endOf(piece)).split('\n')[1]
    if (own !== undefined && own.trim() !== '') return own
    return piece + 1 < count ? top(piece + 1) : ''
  }
  /**
   * The form a piece holds a marker line for, and the piece after everything it governs. A list
   * form takes the one list right after it; tabs take the sections from the heading right after
   * them up to a shallower heading, a `---` or the end. The marker is a quote of its own, on any
   * line of the piece: on the last, what it governs is the next piece. A marker whose quote goes
   * on (`> [!PROS]\n> - a`) holds its own content. Of several markers, the one that reaches
   * furthest decides.
   */
  const form = (piece: number): { kind: ContainerKind; end: number } | null => {
    if (piece >= count) return null
    // Most pieces hold no marker, and a fence still being written is one piece: it is not read
    // whole on every token only to be told so.
    if (markerFrom(text, starts[piece]!, free) >= endOf(piece)) return null
    const body = text.slice(starts[piece]!, endOf(piece)).trimEnd()
    if (!body.includes('[!')) return null
    const lines = body.split('\n')
    let found: { kind: ContainerKind; end: number } | null = null
    for (let index = 0; index < lines.length; index += 1) {
      const kind = kindOf(lines[index]!)
      if (!kind) continue
      // The marker opens its quote: the line above it is not of the same quote, or only
      // definitions are, which one parse leaves nothing of.
      let above = index - 1
      if (refs) while (above >= 0 && QUOTED_DEFINITION.test(lines[above]!)) above -= 1
      if (above >= 0 && QUOTE.test(lines[above]!)) continue
      // What the marker governs starts at its next line with text: a blank line ends the marker's
      // quote but not the form, and is in the same piece when the scan did not cut there (a `$$`
      // left odd above it).
      let below = index + 1
      while (below < lines.length && lines[below]!.trim() === '') below += 1
      const next = lines[below]
      let end = piece + 1
      if (next === undefined) {
        for (const after of ahead(piece + 1)) {
          if (kind === 'tabs') end = Math.max(end, tabsEnd(after, top(after), piece + 1))
          else if (isItem(top(after))) end = Math.max(end, after + 1)
        }
      } else if (kind === 'tabs' && !QUOTE.test(next)) end = tabsEnd(piece, next, piece + 1)
      const reach: number = found ? found.end : 0
      found = { kind, end: Math.max(end, reach) }
    }
    return found
  }

  /**
   * Whether a piece may end in an image alone in its paragraph. Its last line is read: the lines
   * above may be definitions, or a block the image does not continue (an empty list item).
   */
  const imageAlone = (piece: number): boolean => {
    const body = text.slice(starts[piece]!, endOf(piece)).trimEnd()
    if (!body.endsWith(')') && !body.endsWith(']')) return false
    return IMAGE_ONLY.test(body.slice(body.lastIndexOf('\n') + 1).trim())
  }

  /** The piece after everything the piece `head` holds to itself: its form, a pair, a caption. */
  const reach = (head: number): number => {
    const found = form(head)
    let end = found ? found.end : head + 1

    // A pros right before a cons (or the reverse) is set as one pair.
    if (found && (found.kind === 'pros' || found.kind === 'cons')) {
      for (const next of ahead(end)) {
        const other = form(next)
        if (other && other.kind === (found.kind === 'pros' ? 'cons' : 'pros'))
          end = Math.max(end, other.end)
      }
    }

    // An image alone in its paragraph takes the emphasis line under it as its caption. Merging is
    // always safe (it is what one parse does anyway), so the test here can be loose.
    if (end === head + 1 && end < count && imageAlone(head)) {
      for (const under of ahead(end))
        if (/^[*_]/.test(top(under).trimStart())) end = Math.max(end, under + 1)
    }
    return end
  }

  const blocks: number[] = []
  let piece = 0
  while (piece < count) {
    const from = piece
    piece += 1
    // The block's pieces as HTML, each read once however far the block reaches.
    const html = openHtml()
    let read = from
    const htmlOpenTo = (to: number): boolean => {
      for (; read < to; read += 1) if (mayTouch(html, read)) readHtml(html, markupOf(read))
      return isOpen(html)
    }
    // Whether the block has anything one parse leaves: definitions alone would be a block of
    // nothing, and a place between two blocks where one parse has none.
    let solid = !refs
    for (let at = from; ;) {
      // What a piece holds to itself is in its block, and so is what each of those holds: a
      // list a form governs may end in the marker of the next form.
      for (; at < piece; at += 1) {
        piece = Math.max(piece, reach(at))
        if (!solid) solid = !vanishes(at)
      }
      // The definitions after a block are drawn with it; at the very start, where no block is
      // before them, they open the first one.
      if (vanishes(piece) || (!solid && piece < count)) piece += 1
      // An HTML block whose tag closes further down.
      else if (piece < count && htmlOpenTo(piece)) piece += 1
      else break
    }

    blocks.push(starts[from]!)
  }
  return blocks
}

/** The last text `normalizeLineEndings` gave back. */
let normalized = ''

/**
 * Line endings as the scan reads them: `\r\n` and `\r` become `\n`. Offsets of the blocks are into
 * the normalized text, which is what the renderer draws from. `clean`: how much of the text the
 * caller knows to be as a normalized one, which is not searched again.
 */
export const normalizeLineEndings = (markdown: string, clean = 0): string => {
  // A reply is normalized by `<Markdown>`, again by its document and again by the splitter, and
  // each scan is the whole reply on every token. A text equal to the last result has no `\r`:
  // the same string object answers `===` without reading it.
  if (markdown === normalized) return markdown
  normalized = markdown.includes('\r', clean) ? markdown.replace(/\r\n?/g, '\n') : markdown
  return normalized
}

/** Blocks that are one fenced code block and nothing else: no prose, HTML, math or heading. */
const fenced = new WeakSet<MarkdownBlock>()

/** Whether the splitter cut this block as one fenced code block. */
export const isFenceBlock = (block: MarkdownBlock): boolean => fenced.has(block)

/** The scan after a complete line: the next text can go on from there. */
interface Mark {
  /** The offset after that line. */
  at: number
  scan: Scan
  /** How many pieces had been cut by then. */
  count: number
}

/** Where a scan can be resumed. */
interface Progress {
  /** Where the scan started: the end of the blocks kept as final. */
  from: number
  /** The pieces cut up to the last mark, `from` first. */
  starts: number[]
  /**
   * The scan after each of the last complete lines, oldest first. Several, because a healed
   * stream rewrites its end: the fence it closes or the row it drops is a line that the next
   * update does not have, and the scan then goes on from the line before.
   */
  marks: Mark[]
}

const MARKS = 3

/** What a scan found: the offsets where it cut, and what the next one can go on from. */
interface Pieces {
  starts: number[]
  progress: Progress
  mixed: boolean | undefined
  /** The text ends inside a top-level fence, the last piece. */
  open: boolean
}

/**
 * The pieces of `text` from `from` on: the offsets where the scan cut, or null when a definition
 * keeps the document whole. `progress` and `mark` are where an earlier scan of the same start
 * can go on from.
 */
function pieces(
  text: string,
  from: number,
  progress: Progress | null,
  mark: Mark | null,
  refs: boolean,
): Pieces | null {
  const scan = mark ? { ...mark.scan } : start()
  const starts = progress && mark ? progress.starts.slice(0, mark.count) : [from]
  const marks = progress && mark ? progress.marks.filter((kept) => kept.at <= mark.at) : []
  let at = mark ? mark.at : from
  const ends: number[] = []
  for (let end = text.indexOf('\n', at); end !== -1; end = text.indexOf('\n', end + 1))
    ends.push(end)
  // Marks are left after the last complete lines only.
  let left = ends.length
  for (const end of ends) {
    if (step(scan, text.slice(at, end), refs) && at > from) starts.push(at)
    at = end + 1
    left -= 1
    if (left < MARKS) marks.push({ at, scan: { ...scan }, count: starts.length })
  }
  const next: Progress = { from, starts: [...starts], marks: marks.slice(-MARKS) }
  // The last line is still being written: read, but not remembered.
  if (at < text.length && step(scan, text.slice(at), refs) && at > from) starts.push(at)
  return scan.whole
    ? null
    : { starts, progress: next, mixed: scan.mixed, open: scan.fence !== null }
}

/**
 * A stretch of a text in which no `[!` starts, from `from` up to `to`: what a split found, kept
 * for the next one, which searches only what is past it.
 */
interface Free {
  from: number
  to: number
}

/** Where the first `[!` at or after `at` is (`Infinity` for none), and the stretch it leaves free. */
function markerFrom(text: string, at: number, free: Free): number {
  const inside = at >= free.from && at <= free.to
  const found = text.indexOf('[!', inside ? free.to : at)
  const end = found === -1 ? text.length : found
  if (inside) free.to = Math.max(free.to, end)
  else Object.assign(free, { from: at, to: end })
  return found === -1 ? Infinity : found
}

/**
 * `text` in characters of its own. A slice is a view into the string it was cut from and keeps all
 * of it: a block of a reply that streams would hold the whole reply as it was at that token, and
 * every block another one. Joined from an array: an engine writes that out at once, where it keeps
 * `a + b` as its two parts, and a slice of it as a slice of one of them.
 */
const own = (text: string): string => [text.slice(0, 1), text.slice(1)].join('')

/** How many lines `text` ends. */
const linesIn = (text: string): number => {
  let lines = 0
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) lines += 1
  return lines
}

/**
 * The blocks of `text` that its pieces make, the first on line `line`. `before`: the blocks the
 * last text had from there on; one that reads the same is handed back as the same object, with
 * what was worked out from it.
 */
function build(
  text: string,
  { starts: cuts, mixed, open }: Pieces,
  line: number,
  refs: boolean,
  before: readonly MarkdownBlock[] = [],
  free?: Free,
): MarkdownBlock[] {
  const starts = group(text, cuts, refs, free)
  const blocks: MarkdownBlock[] = []
  let current = line
  let piece = 0
  for (let index = 0; index < starts.length; index += 1) {
    const offset = starts[index]!
    const end = starts[index + 1] ?? text.length
    const source = text.slice(offset, end)
    const same = before[index]
    if (same && same.offset === offset && same.source === source) blocks.push(same)
    else {
      // A fence that grows is not copied on every token: it is once its last line is written, and
      // until then it is one block, holding one text.
      const growing = open && end === text.length
      const block = { source: growing ? source : own(source), offset, line: current }
      while (cuts[piece]! < offset) piece += 1
      // One piece that opens with a fence line is that fence and the blank lines after it: the scan
      // cuts before a top-level fence and after the line that closes it.
      // (When the scan got stuck after a fence, the last piece holds more than that fence.)
      if ((cuts[piece + 1] ?? text.length) === end && !(mixed && end === text.length)) {
        if (fenceRun(lineAt(text, offset))) fenced.add(block)
      }
      blocks.push(block)
    }
    // The last block's lines place nothing: a fence that grows is not counted on every token.
    if (index + 1 === starts.length) break
    current += linesIn(source)
  }
  return blocks
}

/** The top-level blocks of a document, cut where one parse of the whole would not join them. */
export function splitBlocks(input: string, { refs = false }: SplitOptions = {}): MarkdownBlock[] {
  const markdown = normalizeLineEndings(input)
  if (!markdown) return whole(markdown)
  const cut = pieces(markdown, 0, null, null, refs)
  return cut ? build(markdown, cut, 1, refs) : whole(markdown)
}

/**
 * How many blocks at the end are read again. Text appended to a document can change only the
 * group it is appended to, and that group can join the one before it (a `[!CONS]` arriving
 * under a `[!PROS]`); every group above those two is final.
 */
const REOPENED = 2

export interface BlockSplitter {
  /**
   * The same blocks as `splitBlocks(markdown)`; the ones that did not change are the same objects.
   * `grown`: what the caller has checked of `markdown` against the text it split last.
   */
  split(markdown: string, grown?: Grown | null): MarkdownBlock[]
  /** Characters scanned so far: the work the splitter has done. */
  readonly lexed: number
}

/**
 * `splitBlocks` for a document that grows at its end, as a streaming reply does. It remembers the
 * blocks it cut last time and where its scan stopped: when the new text still starts with all of
 * them but the last two, it keeps those, as the very same objects, and scans only the lines that
 * are new. Any other text (a reply that was regenerated, or edited above its end) is split afresh.
 * Each update then costs the new characters, not the reply: a stream is linear in its length.
 */
export function createBlockSplitter({ refs = false }: SplitOptions = {}): BlockSplitter {
  let text = ''
  let blocks: MarkdownBlock[] = []
  let progress: Progress | null = null
  let lexed = 0
  /** Where `text` has no `[!` (`Free`). */
  let free: Free = { from: 0, to: 0 }

  return {
    get lexed() {
      return lexed
    },
    split(input, grown) {
      const known = checked(grown, text)
      const markdown = normalizeLineEndings(input, known)
      let kept = blocks.slice(0, Math.max(0, blocks.length - REOPENED))
      let last = kept.at(-1)
      let from = last ? last.offset + last.source.length : 0
      // Compared once, up to the last block kept: past what the caller checked of the same text.
      if (from > 0 && !continues(markdown, text, from, known)) {
        kept = []
        last = undefined
        from = 0
      }
      // The scan goes on from the last line it read that is still there, when it started at the
      // same place.
      let mark: Mark | null = null
      if (progress !== null && progress.from === from) {
        for (let index = progress.marks.length - 1; index >= 0 && !mark; index -= 1) {
          const tried = progress.marks[index]!
          if (continues(markdown, text, tried.at, Math.max(from, known))) mark = tried
        }
      }
      lexed += markdown.length - (mark ? mark.at : from)
      const cut = markdown ? pieces(markdown, from, mark ? progress : null, mark, refs) : null
      // Where the last text had no `[!`, as far as this one is the same as it (a `[!` starting
      // at the last character the two share may end in what is new): a fence still being written
      // is then searched for a marker only in what it gained.
      const same = Math.max(known, mark ? mark.at : from)
      free = { from: free.from, to: Math.min(free.to, same - 1) }
      text = markdown
      if (!cut) {
        // No text, or a definition arrived: what was cut before it is one block with it now.
        blocks = []
        progress = null
        return whole(markdown)
      }
      progress = cut.progress
      const line = last ? last.line + linesIn(last.source) : 1
      const rest = build(markdown, cut, line, refs, blocks.slice(kept.length), free)
      blocks = [...kept, ...rest]
      return blocks
    },
  }
}
