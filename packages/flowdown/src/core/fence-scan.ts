/**
 * Incremental fenced-code scan for streaming markdown.
 *
 * A streaming reply is re-stabilized on every token, and every call has to know whether the text
 * ends inside an open fence. Rescanning the whole reply each time is quadratic in its length, so
 * the scan state after the last complete line is remembered and resumed when the next text extends
 * it. Any other text simply rescans from the start.
 *
 * A fence may stand in a quote or a list item, so the scan follows those as the engine does: what
 * is a line of the code, and what ends it, depends on what holds the fence.
 */
import { closesFence, fenceRun, HEADING, RULE } from './blocks'
import { checked, continues, type Grown } from './continues'

export interface OpenFence {
  marker: string
  bodyStart: number
  /**
   * What stands before the marker on the line that closes the fence: the marks of the quotes and
   * the indents of the list items that hold it, and the opening line's own spaces. A closing line
   * without them would end what holds the fence and open another one below it.
   */
  lead: string
  /** What holds the fence, from the outermost in. */
  containers: readonly Container[]
}

/** A quote, a list item or a footnote's definition that is still open. */
interface Container {
  quote: boolean
  /** How a line in it starts: `> `, or as many spaces as its text stands in. */
  lead: string
  /** How many blocks hold what is in it, as the engine counts them (a list and its item are two). */
  depth: number
}

/** The scan after a line. */
interface Scan {
  containers: readonly Container[]
  open: OpenFence | null
  /** The line was text: the next may go on its paragraph without the marks of what holds it. */
  text: boolean
  /** The line opened an item and wrote nothing in it: a blank line ends such an item. */
  bare: boolean
}

const START: Scan = { containers: [], open: null, text: false, bare: false }

const UNDERLINE = /^(?:=+|-+) *$/
const ITEM = /^(?:[-+*]|(\d{1,9})[.)])(?= |$)/
const FOOTNOTE = /^\[\^[^\]\s]+\]: */
/** The engine's limit on blocks in blocks: a mark past it is text. */
const MAX_NESTING = 100

interface ScanState {
  /** Text through the end of the last complete line (ends with `\n`, or is empty). */
  prefix: string
  scan: Scan
  /** The whole text that prefix was read from: what a caller's `Grown` names. */
  seen: string
}

/** Complete lines scanned so far; tests read it to prove the scan resumes instead of restarting. */
export const fenceScanStats = { lines: 0 }

/** A line with its tabs as the spaces they stand for: a place in it is then a column. */
function untab(line: string): string {
  if (!line.includes('\t')) return line
  let out = ''
  for (const char of line) out += char === '\t' ? ' '.repeat(4 - (out.length % 4)) : char
  return out
}

function spacesAt(line: string, at: number): number {
  let end = at
  while (line.charCodeAt(end) === 32) end += 1
  return end - at
}

/** How many of the open containers the line goes on with, and the column its text in them starts at. */
function within(
  line: string,
  { containers, bare }: Pick<Scan, 'containers' | 'bare'>,
): { matched: number; at: number } {
  let at = 0
  let matched = 0
  for (const { quote, lead } of containers) {
    const indent = spacesAt(line, at)
    const next = at + indent
    if (quote) {
      if (indent > 3 || line[next] !== '>') break
      at = next + (line[next + 1] === ' ' ? 2 : 1)
    } else if (next >= line.length) {
      if (bare && matched === containers.length - 1) break
      at = next
    } else if (indent >= lead.length) at += lead.length
    else break
    matched += 1
  }
  return { matched, at }
}

/**
 * The scan after one more line, by the engine's rules for what a fence can stand in: the line is
 * matched against the open quotes and items, then opens its own, and what is left is a fence, a
 * line of one, or text.
 */
function step(before: Scan, raw: string, bodyStart: number): Scan {
  const line = untab(raw)
  const { matched, at: from } = within(line, before)
  const all = matched === before.containers.length
  const { open } = before
  if (open && all)
    return closesFence(line.slice(from), open.marker)
      ? { ...START, containers: before.containers }
      : before
  const containers = before.containers.slice(0, matched)
  const hold = (quote: boolean, lead: string, blocks: number) =>
    containers.push({ quote, lead, depth: (containers.at(-1)?.depth ?? 0) + blocks })
  // What the line may go on: a paragraph, until the line opens a block.
  let paragraph = before.text
  let bare = false
  for (let at = from; ;) {
    const indent = spacesAt(line, at)
    at += indent
    const rest = line.slice(at)
    if (rest === '') return { ...START, containers, bare }
    // Four spaces are code, or the rest of a paragraph.
    if (indent > 3) return paragraph ? before : { ...START, containers }
    const marker = fenceRun(rest)
    if (marker !== null) {
      const lead = containers.map((container) => container.lead).join('') + ' '.repeat(indent)
      return { ...START, containers, open: { marker, bodyStart, lead, containers } }
    }
    // The line may go on the paragraph above it, in the same containers: only some blocks end that.
    const under = paragraph && all
    if (HEADING.test(rest) || RULE.test(rest) || (under && UNDERLINE.test(rest)))
      return { ...START, containers }
    const depth = containers.at(-1)?.depth ?? 0
    const footnote = FOOTNOTE.exec(rest)
    const item = ITEM.exec(rest)
    bare = false
    if (rest[0] === '>' && depth < MAX_NESTING) {
      hold(true, '> ', 1)
      at += rest[1] === ' ' ? 2 : 1
    } else if (footnote && depth < MAX_NESTING - 1) {
      hold(false, '    ', 1)
      at += footnote[0].length
    } else if (item && depth < MAX_NESTING - 1) {
      const mark = item[0].length
      const spaces = spacesAt(rest, mark)
      bare = mark + spaces >= rest.length
      if (under && (bare || (item[1] ?? '1') !== '1')) return before
      const width = mark + (bare || spaces > 4 ? 1 : spaces)
      hold(false, ' '.repeat(indent + width), 2)
      at += width
    } else return paragraph ? before : { ...START, containers, text: true }
    paragraph = false
  }
}

/** What the healer writes after a text that ends inside `fence`: the line that closes it. */
export function closingLine(text: string, { lead, marker }: OpenFence): string {
  const last = text.slice(text.lastIndexOf('\n') + 1)
  // A line that has only started what holds the fence (`> `) is not a line of the code yet.
  return lead.startsWith(last) ? lead.slice(last.length) + marker : `\n${lead}${marker}`
}

/** The code of the fence the text ends inside: its lines without what holds them. */
export function openBody(text: string, fence: OpenFence): string {
  const body = text.slice(fence.bodyStart)
  if (fence.lead === '') return body
  const own = fence.containers.reduce((left, { lead }) => left - lead.length, fence.lead.length)
  return body
    .split('\n')
    .map((raw) => {
      const line = untab(raw)
      const { at } = within(line, { containers: fence.containers, bare: false })
      const to = at + Math.min(own, spacesAt(line, at))
      // `to` is a column of the line: the place in it as written, a tab cut by it as its rest.
      let column = 0
      let index = 0
      for (; column < to && index < raw.length; index += 1)
        column += raw[index] === '\t' ? 4 - (column % 4) : 1
      return ' '.repeat(Math.max(0, column - to)) + raw.slice(index)
    })
    .join('\n')
}

/**
 * The fence the text is currently inside — its marker (e.g. "```") and where its body starts —
 * or null when all fenced code blocks are closed. A closing fence must use the same character,
 * be at least as long as the opener, and carry no info string.
 */
export type FenceScanner = (text: string, grown?: Grown | null) => OpenFence | null

/**
 * A scan that remembers one growing text. Each rendered document has its own: two replies that
 * stream at once would otherwise take turns forgetting each other and scan from the start on
 * every token.
 */
export function createFenceScanner(): FenceScanner {
  let cached: ScanState = { prefix: '', scan: START, seen: '' }

  return (text, grown) => {
    let { prefix, scan } = cached
    if (!continues(text, prefix, prefix.length, checked(grown, cached.seen))) {
      prefix = ''
      scan = START
    }
    let offset = prefix.length
    for (let nl = text.indexOf('\n', offset); nl !== -1; nl = text.indexOf('\n', offset)) {
      scan = step(scan, text.slice(offset, nl), nl + 1)
      fenceScanStats.lines += 1
      offset = nl + 1
    }
    // The prefix is always one of `seen`: a caller's check of `seen` then holds for it too.
    if (offset !== prefix.length) prefix = text.slice(0, offset)
    cached = { prefix, scan, seen: text }
    // The unterminated last line is evaluated but never committed: it may still change. One that
    // is so far the start of what holds the fence (`>` in `> > `) goes on with it.
    const last = text.slice(offset)
    if (last === '' || scan.open?.lead.startsWith(last)) return scan.open
    // Outside a fence, only a line with a run of its marks opens one.
    if (scan.open === null && !last.includes('```') && !last.includes('~~~')) return null
    return step(scan, last, text.length).open
  }
}

/** The scan for a caller that follows one text at a time: `@localix-ai/flowdown/stream`'s functions. */
export const openFence: FenceScanner = createFenceScanner()
