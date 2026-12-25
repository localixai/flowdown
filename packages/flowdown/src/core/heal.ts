/**
 * Streaming-tail markdown stabilization.
 *
 * While a reply streams, the accumulated markdown frequently ends mid-construct:
 * an unterminated ``` fence renders the partial code as raw text, a dangling
 * `**` or backtick shows literal markers, a half-typed `[link](url` shows raw
 * syntax — and each of these "pops" into its formatted form a few frames later
 * once the model closes it. `closePartialMarkdown` conservatively completes
 * (or hides) those trailing constructs so the streamed view stays visually
 * stable. It is applied ONLY while streaming; the final text renders verbatim.
 */
import { closingBrace, openingTag } from '../engine/component'
import { parseContainerMarker } from '../dialect'
import { closingLine, openBody, openFence } from './fence-scan'
import { bracketEnd, readsAsProse } from '../engine/formula'
import { completeInline } from './heal-inline'
import { codeSpanEnd, maskCode } from './prose'

/** Whether a stabilized fence is the one incomplete body still being written. */
export function isGrowingFence(growing: string | null, source: string): boolean {
  return growing !== null && growing.trimEnd() === source.trimEnd()
}

/**
 * The body of the fence a streaming text ends inside, or null when every fence is closed.
 *
 * Only the LAST fence can be unterminated, so this is how a renderer tells the one block that is
 * still being written from the finished blocks above it — a diagram above the tail is complete
 * and can be drawn now, instead of waiting for the whole reply to settle.
 */
export function openFenceBody(text: string): string | null {
  const fence = openFence(text)
  return fence ? openBody(text, fence) : null
}

/**
 * What the paragraph ends inside and shows nothing of until it is whole. In a code span each is
 * code, and stays.
 *
 * - An image (`![alt](partial-url`, `![alt]` or `![alt`): a broken-image flash is worse than a
 *   beat of nothing. So is the `[` of the link it stands in, when it is a badge
 *   (`[![alt](src)](href)`); and a badge whose image is written and whose link is not,
 *   `[![alt](src)` or `[![alt](src)]`, is drawn as its image, without the brackets that make it a
 *   link a few tokens later.
 * - A colour still being named (`[words]{.bl`), where components are read: its words are drawn
 *   plain until the `}`.
 * - A footnote reference (`[^`, `[^note`): `[^` opens nothing else, so it was never prose.
 */
function dropTrailingPartial(tail: string, components: boolean): string {
  const drop = (pattern: RegExp, keep = false) => {
    const { plain, open } = maskCode(tail)
    const found = open === -1 && pattern.exec(plain)
    if (!found) return
    const from = found.index + 1
    tail = tail.slice(0, from - 1) + (keep ? tail.slice(from, from + found[1]!.length) : '')
  }
  if (!tail.includes('[')) return tail
  drop(/\[?!\[[^\]]*(?:\](?:\([^)]*)?)?$/)
  drop(/\[(!\[[^\]]*\]\([^)]*\))\]?$/, true)
  if (components) drop(/\[([^[\]\n]*)\]\{[^}\n]*$/, true)
  drop(/\[\^[^\]\s]*$/)
  return tail
}

/**
 * An HTML tag that ends the line unfinished (its name, attributes with values, one half-typed), or
 * an address in angle brackets.
 */
const PARTIAL_HTML =
  /<\/?(?:[a-z][\w+.-]*(?:[:@][^\s<>]*|(?:\s+[^\s"'=<>`]+=(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))*(?:\s+[^\s"'=<>`]*(?:=(?:"[^"]*|'[^']*|[^\s"'=<>`]*))?)?))?$/y

/** What the scan of a line's tags stops at: all else on it is stepped over in one search. */
const TAG_SIGNS = /[\\`<{]/g

/**
 * A tag or a block marker still being written on the last line (`<slider bind="fl`, `</car`,
 * `{#each items as`) is hidden until its `>` or `}`: drawn raw for a few tokens, then gone, it
 * would shift everything under it twice. A tag counts where a line opens with it, right after
 * another tag closes (`<grid-item><button …`) or after a space; a closing tag and a value count
 * anywhere. Quotes and braces inside a tag are its attributes', so a `>` in them closes nothing,
 * and in a code span each is code. Where nothing reads components, a brace is a character and a
 * `<` opens HTML at most: it is held while it reads as a tag of attributes with values, which
 * `if a <b then` stops doing a word later.
 */
function dropTrailingPartialTag(text: string, start: number, components: boolean): string {
  const line = text.slice(start)
  if (line === '') return text
  if (components && /^ {0,3}\{[#/:]/.test(line) && !line.includes('}')) return text.slice(0, start)
  // A tag's name may not have arrived yet: a `<` or `</` that ends the text is held too.
  const named = (at: number) => at >= line.length || /[a-z]/.test(line[at]!)
  for (let at = 0; ; at++) {
    TAG_SIGNS.lastIndex = at
    if (!TAG_SIGNS.test(line)) return text
    at = TAG_SIGNS.lastIndex - 1
    const code = line.charCodeAt(at)
    const starts = code === 60 && (at === 0 || /[\s>}]/.test(line[at - 1]!))
    let end = at
    if (code === 92) end = at + 1
    else if (code === 96) {
      end = codeSpanEnd(line, at) - 1
      if (end < at) return text
    } else if (!components) {
      PARTIAL_HTML.lastIndex = at
      if (code === 60 && (starts || line[at + 1] === '/') && PARTIAL_HTML.test(line)) end = -1
    } else if (code === 60 && (line[at + 1] === '/' ? named(at + 2) : starts && named(at + 1)))
      end = (openingTag(line.slice(at))?.end ?? 0) + at - 1
    // A value anywhere (`**{goal - done}**`, `{a}/{b}`); after a `]` the braces are a colour's.
    else if (code === 123 && line[at - 1] !== ']' && /^$|[\w$("'`[!-]/.test(line[at + 1] ?? ''))
      end = closingBrace(line, at)
    if (end < at) return text.slice(0, start + at)
    at = end
  }
}

/** Where the last line of `text` starts. */
const lineStart = (text: string): number => text.lastIndexOf('\n') + 1

const ROW_START = /^\s{0,3}\|/
/** The row of dashes under a table's header: `|---|:--:|`, its outer pipes optional. */
const DELIMITER_ROW = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/

/**
 * What a healer kept from the last text, for the next one that goes on from it: where a row of an
 * established table ended. A table of hundreds of rows is then not gone up to its header on every
 * token of a row. -1 for none; the caller empties it when the text is another one.
 */
export interface HealMemory {
  row: number
}

/** Hide only a partial row of an already established GFM table. A line starting
 * with `|` outside a table may be ordinary prose and must remain visible. */
function dropTrailingPartialTableRow(text: string, start: number, memory: HealMemory): string {
  const nl = start - 1
  if (start === text.length || nl === -1 || !ROW_START.test(text.slice(start))) return text

  // Up the lines above, one at a time: the rows of the table, to the row of dashes under its
  // header, or to a row known to be under one. The reply is not cut into its lines; a long one
  // would be on every token of a row. The first line of the text has no header above it.
  for (let end = nl; ;) {
    if (end === memory.row) {
      memory.row = nl
      return text.slice(0, nl)
    }
    const from = text.lastIndexOf('\n', end - 1) + 1
    const line = text.slice(from, end)
    if (from === 0) return text
    const dashes = DELIMITER_ROW.test(line)
    if (!dashes && !ROW_START.test(line)) return text
    end = from - 1
    if (dashes) {
      const above = text.slice(text.lastIndexOf('\n', end - 1) + 1, end)
      if (!ROW_START.test(above)) return text
      memory.row = nl
      return text.slice(0, nl)
    }
  }
}

/** A row of dashes under a header still being typed: pipes, colons, dashes and space, one pipe. */
const PARTIAL_DELIMITER = /^ {0,3}[|:\- \t]*\|[|:\- \t]*$/

/**
 * The row of dashes under a table's header (`|--`, `| --- | -`) is held back while it is the line
 * being typed: drawn as it comes it prints under the header as text, and a token later both turn
 * into a table. Only under a line with a pipe in it: a row of dashes is never prose.
 */
function dropTrailingPartialDelimiterRow(text: string, start: number): string {
  const nl = start - 1
  if (nl <= 0 || !PARTIAL_DELIMITER.test(text.slice(start))) return text
  const header = text.slice(text.lastIndexOf('\n', nl - 1) + 1, nl)
  return header.includes('|') && !PARTIAL_DELIMITER.test(header) ? text.slice(0, nl + 1) : text
}

/**
 * A quote line that is still typing its callout marker (`> [`, `> [!`, `> [!WARN`) is hidden
 * until the `]` arrives: it would otherwise print as a grey quote reading "[!WARN" and a beat
 * later turn into a note. A complete marker is kept — it already renders as the empty note.
 */
function dropTrailingPartialCalloutMarker(text: string, start: number): string {
  const partial = /^\s{0,3}>[ \t]?\[(?:!\w*)?$/.test(text.slice(start))
  return partial ? text.slice(0, Math.max(start - 1, 0)) : text
}

/**
 * A form's marker that arrived before its content (`> [!STEPS]` and nothing yet) is hidden: alone,
 * it is a quote reading "[!STEPS]", and the steps replace it a token later. Hidden only while
 * nothing follows it but blank space; once the list starts, the form renders.
 */
function dropTrailingBareFormMarker(text: string, start: number): string {
  // `trimEnd`, not `/\s+$/`: the pattern is tried at every run of blank space in the text.
  const trimmed = text.trimEnd()
  const from = trimmed.length > start ? start : lineStart(trimmed)
  const line = trimmed.slice(from)
  if (!line.includes('[!')) return text
  const quoted = /^\s{0,3}>[ \t]?(.*)$/.exec(line)
  return quoted && parseContainerMarker(quoted[1]!.trim()) ? trimmed.slice(0, from) : text
}

/**
 * A last line that is so far only the marker of a block (`-`, `*`, `+`, `##`, `12.`, `>`), or a run
 * of `-` or `=`, is held back until the first word of what it opens. Drawn at once it is an empty
 * list item, heading or quote for a frame; and a `-` under a paragraph is read as the line that
 * makes the paragraph a heading, so the paragraph flashes as one until the item's text arrives.
 * The marker is shown with that word, a token later.
 */
// Inside a quote too (`> -`): the dialect's forms are quotes, and their lists and headings are in them.
// A task's box before its first word (`- [`, `- [x`, `1. [ ]`) is the item's marker too: drawn, it
// is an item reading "[x" a token before it is a checkbox.
const BARE_BLOCK_MARKER =
  /^[ \t]*(?:>[ \t]?)*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+\[[ xX]?\]?|[-*+=]+|#{1,6}|\d{1,9}[.)]?|>)[ \t]*$/

function dropTrailingBareBlockMarker(text: string, start: number): string {
  // A marker is short: a long last line is read no further.
  if (text.length - start > 15) return text
  return BARE_BLOCK_MARKER.test(text.slice(start)) ? text.slice(0, start) : text
}

/** A bullet item's first line: one ends the paragraph above it, whatever that paragraph holds. */
const BULLET_LINE = /^ {0,3}[-*+][ \t]+\S/

/** A line that is a fence of code: with no fence left open, the last one closes its block. */
const FENCE_LINE = /[ \t>]*(?:`{3,}[^`\n]*|~{3,}.*)(?:\n|$)/y

/**
 * Where the last paragraph of `text` starts: after its last blank line or its last closed fence, or
 * at its last line that starts a bullet item, which no inline construct runs across. A long list
 * with no blank line in it is one run of lines; read from the item being written, a token costs
 * that item, not the list. `start` is where its last line does; the lines are gone up from there.
 */
function lastParagraph(text: string, start: number): number {
  for (let from = start; ; from = text.lastIndexOf('\n', from - 2) + 1) {
    FENCE_LINE.lastIndex = from
    if (FENCE_LINE.test(text)) return FENCE_LINE.lastIndex
    if (BULLET_LINE.test(text.slice(from, from + 15))) return from
    // The first line, or one under a blank line.
    if (from < 2 || text.charCodeAt(from - 2) === 10) return from < 2 ? 0 : from
  }
}

/** A display formula's `\[` where it opens its line, in whatever quotes and items hold it. */
const DISPLAY = /^[ \t>\d.)*+-]*\\\[/gm

/** How far back an open display formula is looked for: a long list is one paragraph, read on every token. */
const MAX_DISPLAY = 4000

/**
 * Where the display formula that the text ends inside opens; -1 when it is in none. It is waited for
 * until it reads as prose or a blank line ends it.
 */
function openDisplay(text: string): number {
  const near = text.slice(-MAX_DISPLAY)
  if (!near.includes('\\[')) return -1
  const from = near.lastIndexOf('\n\n') + 1
  const last = [...near.slice(from).matchAll(DISPLAY)].at(-1)
  if (!last) return -1
  const at = from + last.index + last[0].length
  return bracketEnd(near, at, ']') === -1 && !readsAsProse(near.slice(at))
    ? text.length - near.length + at - 2
    : -1
}

/** What the renderer of a text reads past Markdown: only that is held back while it is written. */
export interface HealOptions {
  /** `$…$` and `\(…\)` are typeset: a formula is withheld until it is whole. On by default. */
  math?: boolean
  /** Components and their values (`<slider …>`, `{total}`) are read. On by default. */
  components?: boolean
}

export function closePartialMarkdown(text: string, options?: HealOptions): string {
  if (!text) return text

  // Inside an unterminated fence: close it and skip inline fixes — everything
  // after the opener is code, where emphasis/link syntax has no meaning.
  const fence = openFence(text)
  if (fence) return text + closingLine(text, fence)
  return closePartialProse(text, options)
}

/**
 * `closePartialMarkdown` for a text known to end outside a fenced code block: the renderer asks
 * its own scanner about the fence, and comes here with the answer.
 */
export function closePartialProse(text: string, options?: HealOptions): string {
  return healProse(text, options).text
}

/**
 * `closePartialProse`, and how much of the text it left as it was: the healed text starts with
 * `kept` characters of the text. Every step holds back an end or completes the last paragraph, so
 * what is above is the same; a document that checked the text against the last one knows, from
 * this, how much of what it splits it checked too.
 */
export function healProse(
  text: string,
  options: HealOptions = {},
  memory: HealMemory = { row: -1 },
  untagged = false,
): { text: string; kept: number } {
  if (!text) return { text, kept: 0 }
  const { math = true, components = true } = options
  // Where the last line starts: looked for once, for everything below that reads that line.
  const start = lineStart(text)

  // A half-typed table row, a callout marker still being typed on its quote line and a form's with
  // nothing under it are each their own kind of flash: hidden, and nothing else to stabilize.
  let left = dropTrailingPartialTableRow(text, start, memory)
  if (left === text) left = dropTrailingPartialCalloutMarker(text, start)
  if (left === text) left = dropTrailingBareFormMarker(text, start)
  if (left !== text) return { text: left, kept: left.length }
  // The row of dashes that would make a table of the line above it, or a block's marker with no word
  // yet: the text above may itself end mid-construct (`**bold` on the line before).
  left = dropTrailingPartialDelimiterRow(text, start)
  if (left === text) left = dropTrailingBareBlockMarker(text, start)
  if (left !== text) return healProse(left, options, memory, untagged)

  // A component's tag or a block of logic still being written: the rest is healed without it.
  // Once: the tag before it (`<a <a <a`) is text.
  const whole = untagged ? text : dropTrailingPartialTag(text, start, components)
  if (whole !== text) return healProse(whole, options, memory, true)

  // A display formula is drawn once it is whole; its lines (`- b`, `= c`) are no blocks meanwhile.
  const display = math ? openDisplay(text) : -1
  if (display !== -1) return healProse(text.slice(0, display), options, memory, untagged)

  // Inline constructs cannot span a blank line, so only the last paragraph can
  // be dangling — operate on it alone and keep the rest byte-identical.
  const splitAt = lastParagraph(text, start)
  const head = text.slice(0, splitAt)
  const written = text.slice(splitAt)
  let tail = written
  if (!tail) return { text, kept: text.length }
  // What is completed goes where the text stops, before the line break or the space it may end
  // in: `**` after a line break opens nothing and closes nothing, and shows, with the `**` it was
  // to close (`A **long bold⏎`).
  let end = tail.length
  while (end > 0 && /\s/.test(tail[end - 1]!)) end -= 1
  const after = end === tail.length ? '' : tail.slice(end)
  if (after) tail = tail.slice(0, end)

  tail = completeInline(dropTrailingPartial(tail, components), math, after !== '')
  tail += after
  // Nothing to complete: the very text, so a long reply is not copied on every token.
  if (tail === written) return { text, kept: text.length }
  // What was hidden may leave a marker bare (`- *` is `- `): it is held back as one typed so, and
  // with it a form's marker above that has nothing else yet.
  const joined = head + tail
  const healed = dropTrailingBareBlockMarker(joined, lineStart(joined))
  const again = healed === joined ? null : healProse(healed, options, memory, true)
  return {
    text: again?.text ?? healed,
    kept: Math.min(splitAt, healed.length, again?.kept ?? splitAt),
  }
}
