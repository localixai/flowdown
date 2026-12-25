/**
 * Which characters of a markdown source are prose — the text outside fenced, indented and inline
 * code — as one mask the math sniffer, the HTML sniffer and the literal-dollar escaper all read.
 *
 * The mask keeps the source's exact length and line breaks: code characters become spaces, so an
 * index into the mask is an index into the source. The escaper depends on that — it inserts a
 * backslash at a position found in the mask — and a mask that dropped code lines (as the first
 * version here did) would shift every position after the first code block.
 */
import { codeRanges } from '../engine/code-ranges'

export function markdownProseWithoutCode(markdown: string, mathFences = true): string {
  // Nothing here can be code: no backtick or tilde run, no line indented four.
  if (!CODE_HINT.test(markdown)) return markdown
  // The blocks as the parser reads them. A scan of lines alone does not know what holds a fence:
  // under a list item a fence indented four is a fence, not indented code, and the scan took the
  // line that closes it for one that opens another, and all the text after it for code. Nor does
  // it know where a block ends: a backtick run in one paragraph and one in an HTML block below
  // it are not a code span, and were blanked as one with every line between them.
  // `mathFences`: read as a page that typesets math reads it, where `$$` fences a formula.
  const { code, inline } = codeRanges(markdown, mathFences)
  let out = ''
  let kept = 0
  // Both lists are in the order of the text, and a code block and a run of text never share a
  // line: walked together, each range is taken once, in order.
  for (let c = 0, i = 0; c < code.length || i < inline.length;) {
    const isCode = i >= inline.length || (c < code.length && code[c]! < inline[i]!)
    const from = Math.max(kept, isCode ? code[c]! : inline[i]!)
    const to = isCode ? code[c + 1]! : inline[i + 1]!
    if (isCode) c += 2
    else i += 2
    if (to <= from) continue
    const own = markdown.slice(from, to)
    out +=
      markdown.slice(kept, from) + (isCode ? own.replace(NOT_NEWLINE, ' ') : maskCode(own).plain)
    kept = to
  }
  return kept === 0 ? out + markdown : out + markdown.slice(kept)
}

/** Where the code span opened by the backticks at `at` ends; -1 while nothing closes it. */
export function codeSpanEnd(text: string, at: number): number {
  let from = at
  while (text[from] === '`') from += 1
  const length = from - at
  for (let run = text.indexOf('`', from); run !== -1; run = text.indexOf('`', from)) {
    from = run
    while (text[from] === '`') from += 1
    if (from - run === length) return from
  }
  return -1
}

/**
 * The text of one block with its code spans blanked, and where the first run of backticks nothing
 * closes is, or -1. A span may cross line breaks inside the block; only complete spans are
 * blanked, and an unmatched backtick stays prose, as CommonMark reads it.
 */
export function maskCode(text: string): { plain: string; open: number } {
  let plain = ''
  let copied = 0
  let open = -1
  for (let at = text.indexOf('`'); at !== -1; at = text.indexOf('`', at)) {
    if (isEscaped(text, at)) {
      at += 1
      continue
    }
    const end = codeSpanEnd(text, at)
    if (end === -1) {
      if (open === -1) open = at
      while (text[at] === '`') at += 1
      continue
    }
    plain += text.slice(copied, at) + text.slice(at, end).replace(NOT_NEWLINE, ' ')
    copied = at = end
  }
  return { plain: plain + text.slice(copied), open }
}

const CODE_HINT = /`|~~~|^(?: {4}|\t)/m
const NOT_NEWLINE = /[^\n]/g

/** Whether the character at `index` is backslash-escaped (an odd run of `\` before it). */
export function isEscaped(text: string, index: number): boolean {
  let slashCount = 0
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) {
    slashCount += 1
  }
  return slashCount % 2 === 1
}
