/**
 * The inline constructs the last paragraph of a streaming text ends inside, completed: one pass
 * that keeps the runs left open on a stack, as the parser does, and closes them last opened first.
 * A construct already closed adds nothing. What is no emphasis (code, a formula, a link's address)
 * is stepped over.
 */
import { CAN_CLOSE, CAN_OPEN, flanking } from '../engine/flanking'
import { bracketEnd, readsAsProse } from '../engine/formula'
import { inlineMathClose, isLiteralDollar, MATH_SIGN } from './dollars'
import { opensInlineMath } from './math-delimiters'
import { isEscaped, maskCode } from './prose'

/** A run of `*`, `_` or `~` that is open. */
interface Opener {
  char: string
  start: number
  end: number
  /** How many of its characters are still open, and how many it was written with. */
  num: number
  orig: number
  canClose: boolean
  /** Reads as a glob or a product (`*.ts`, `2*3`): it may be closed, and is never completed. */
  literal: boolean
}

/** The characters the pass stops at: words between them are stepped over in one search. */
const SIGNS = /[$\\<:[\]*_~]/g

/** Runs open at once past this are not completed: each closer would be looked for among them all. */
const MAX_OPEN = 100

/** The code span opened at `at` closed: what is written of its closing run is completed. */
function closeCode(text: string, at: number): string {
  const run = /^`+/.exec(text.slice(at))![0]
  // The backticks alone open nothing yet.
  if (at + run.length === text.length) return text.slice(0, at)
  const last = /`*$/.exec(text)![0].length
  // Code written after a space ends in one too, and shows neither: without it, what is written is
  // still the code's.
  const spaced = text[at + run.length] === ' '
  if (last > 0 && last < run.length && (!spaced || text.at(-last - 1) === ' '))
    return text + run.slice(last)
  // A backtick at the end that is the code's own stands apart from the run that closes it.
  return `${text}${last > 0 || spaced ? ' ' : ''}${run}`
}

/**
 * The address and title after a link's `](`: where the link ends, the text with the link closed
 * when it stops inside them, or null when what stands there makes no link. An unfinished title is
 * left out, and as many parentheses close as the address opened.
 */
function linkTarget(text: string, from: number): number | string | null {
  const space = (at: number) => {
    while (/\s/.test(text[at] ?? '')) at++
    return at
  }
  let at = space(from)
  let depth = 0
  if (text[at] === '<') {
    const end = /[>\n]/g
    end.lastIndex = at
    const found = end.exec(text)
    if (!found) return `${text}>)`
    if (found[0] === '\n') return null
    at = found.index + 1
  } else
    for (; at < text.length && !/\s/.test(text[at]!); at++) {
      if (text[at] === '\\') at++
      else if (text[at] === '(') depth++
      else if (text[at] === ')' && --depth < 0) break
      // As deep as the parser reads them.
      if (depth > 32) return null
    }
  if (at >= text.length) return text + ')'.repeat(depth + 1)
  if (depth > 0) return null
  const address = at
  at = space(at)
  if (at > address && /["'(]/.test(text[at] ?? '')) {
    const quote = text[at] === '(' ? ')' : text[at]!
    do at = text.indexOf(quote, at + 1)
    while (at !== -1 && isEscaped(text, at))
    at = at === -1 ? text.length : space(at + 1)
  }
  if (at >= text.length) return `${text.slice(0, address)})`
  return text[at] === ')' ? at + 1 : null
}

/** The longest a formula that nothing closes is waited for. */
const MAX_FORMULA = 200

/**
 * Whether what follows a `$` or a `\(` (its last character at `opener`) that nothing closes
 * yet may still be a formula: no prose is one, and none leaves its table cell.
 */
function mayBeFormula(text: string, opener: number): boolean {
  if (text.length - opener > MAX_FORMULA) return false
  const written = text.slice(opener + 1)
  const line = text.slice(text.lastIndexOf('\n', opener) + 1)
  return !(/^\s{0,3}\|/.test(line) && /[|\n]/.test(written)) && !readsAsProse(written)
}

/**
 * Where the formula opened by the `$` or the `\(` at `at` ends; `at` when that is no formula's, and
 * -2 when no `$` after it is either; -1 when the formula is still being typed. Math is typeset while
 * a reply streams, so a half-typed `$\frac{a}{` would print as raw LaTeX and then jump into a
 * formula. Dollars are paired by the renderer's own rule (`literalDollars`), so the two never
 * disagree about one `$`.
 */
function formulaEnd(text: string, at: number, seen: { unclosed: boolean }): number {
  // The last character: the one after it, which says whether it opens, is not written yet.
  if (at === text.length - 1) return -1
  if (text[at] === '\\') {
    if (text[at + 1] !== '(') return at
    const end = bracketEnd(text, at + 2, ')')
    return end !== -1 ? end + 2 : mayBeFormula(text, at + 1) ? -1 : at
  }
  if (text[at + 1] === '$') {
    let end = text.indexOf('$$', at + 2)
    while (end !== -1 && isEscaped(text, end)) end = text.indexOf('$$', end + 2)
    return end === -1 ? -1 : end + 2
  }
  if (!opensInlineMath(text, at)) return at
  const price = /\d/.test(text[at + 1]!)
  const close = seen.unclosed ? -1 : inlineMathClose(text, at)
  // One that ends the text may as well open the next price (`**$20** and **$`).
  const next = price && close === text.length - 1 && !mayBeFormula(text, at)
  if (close !== -1 && !next) return isLiteralDollar(text, at) ? at : close + 1
  // What closes nothing here closes nothing further on: it is not looked for at every price.
  seen.unclosed = true
  // A price, until a sign only math writes.
  if (price && !(mayBeFormula(text, at) && MATH_SIGN.test(text.slice(at)))) return at
  if (isLiteralDollar(text, at)) return at
  // A `$` that came and did not close it (`$(seq 1 12); do printf "%s" $i`): these are text.
  if (!price && text.includes('$', at + 1)) return -2
  return mayBeFormula(text, at) ? -1 : at
}

/** Whether a run that can open reads as no emphasis: a glob's (`*.ts`), a product's (`2*3`), `"*"`. */
function readsLiteral(text: string, start: number, end: number): boolean {
  const before = text[start - 1] ?? ' '
  const after = text[end]!
  const single = end - start === 1
  if (/[)\]}|,;]/.test(after)) return true
  // A longer run before a slash is bold (`**/compact`, `**/etc/hosts`), unless a glob goes on.
  if (after === '/' && (single || text[end + 1] === '*')) return true
  if (single && (/[.:!?=]/.test(after) || (text[start] === '_' && after === '('))) return true
  if ((single ? /[\dA-Za-z]/ : /\d/).test(before)) return /[\p{L}\d]/u.test(after)
  return /[^\p{L}\p{N}\s([{>|*_~]/u.test(before) && /[^\p{L}\p{N}\s]/u.test(after)
}

/** Closes what `opened` holds with the run from `start`; how many of its characters are left. */
function closeRuns(opened: Opener[], char: string, num: number, both: boolean, atEnd: boolean) {
  let left = num
  for (let i = opened.length - 1; i >= 0 && left > 0;) {
    const opener = opened[i]!
    // The specification's rule of three: a run that may do both pairs with no other of such a sum.
    const odd = (both || opener.canClose) && num % 3 !== 0 && (opener.orig + num) % 3 === 0
    if (opener.char !== char || (char === '~' ? num !== opener.num && !atEnd : odd)) {
      i--
      continue
    }
    const use = Math.min(2, left, opener.num)
    left -= use
    opener.num -= use
    // What was opened inside it and not closed is text.
    opened.length = opener.num === 0 ? i : i + 1
    if (opener.num === 0) i--
  }
  return left
}

/**
 * The last paragraph of a streaming text, without the space it ends in, completed. `settled` says
 * there was such a space: a run at the end is then all there, not one still being typed.
 */
export function completeInline(tail: string, math: boolean, settled = false): string {
  const { plain: masked, open } = maskCode(tail)
  const plain = open === -1 ? masked : masked.slice(0, open)
  const opened: Opener[] = []
  /** The brackets open, each by how many runs were open before it. */
  const brackets: Array<{ start: number; opened: number }> = []
  let healed = open === -1 ? tail : closeCode(tail, open)
  let address = 0
  const seen = { unclosed: false }

  for (let at = 0; at < plain.length;) {
    const char = plain[at]!
    if (math && (char === '$' || char === '\\')) {
      const stop = formulaEnd(plain, at, seen)
      if (stop === -1) {
        healed = tail.slice(0, at).trimEnd()
        break
      }
      if (stop === -2) math = false
      at = Math.max(stop, char === '$' ? at + 1 : at + 2)
    } else if (char === '\\') {
      at += 2
    } else if (char === '<') {
      // A tag or an address in angle brackets.
      const tag = /<[a-z/][^<>]*>/iy
      tag.lastIndex = at
      at = tag.test(plain) ? tag.lastIndex : at + 1
    } else if (char === ':' && plain.startsWith('//', at + 1)) {
      address = at + 1 + plain.slice(at + 1).search(/\s|$/)
      at++
    } else if (char === '[') {
      brackets.push({ start: plain[at - 1] === '!' ? at - 1 : at, opened: opened.length })
      at++
    } else if (char === ']') {
      const bracket = brackets.pop()
      const target = bracket && plain[++at] === '(' ? linkTarget(tail, at + 1) : null
      if (!bracket) at++
      if (target === null) continue
      // Emphasis opened in a link's words does not leave them.
      opened.length = Math.min(opened.length, bracket!.opened)
      if (typeof target === 'number') at = target
      else {
        // A picture shows once its address is whole.
        healed = plain[bracket!.start] === '!' ? tail.slice(0, bracket!.start) : target
        break
      }
    } else if (char === '*' || char === '_' || char === '~') {
      const start = at
      while (plain[at] === char) at++
      const num = at - start
      const atEnd = !settled && at === tail.length
      if (char === '~' && num !== 2 && !(atEnd && num === 1)) continue
      const can = flanking(tail, start, at, tail.length, char.charCodeAt(0))
      const canOpen = (can & CAN_OPEN) !== 0
      const canClose = (can & CAN_CLOSE) !== 0
      const left = canClose ? closeRuns(opened, char, num, canOpen, atEnd) : num
      if (atEnd) {
        // Not a run yet: what it opens or closes is not written.
        const inWord = char !== '~' && /[\p{L}\p{N}_]/u.test(tail[start - 1] ?? '')
        if (left > 0 && (left < num || num > 1 || opened.length > 0 || inWord))
          healed = tail.slice(0, at - left)
      } else if (left > 0) {
        let same = opened.length - 1
        while (same >= 0 && (opened[same]!.char !== char || opened[same]!.num !== num)) same--
        // Written to close the run that is open, where it cannot (`**a: ** b`): both are text.
        const meant = canOpen ? /[^\s([{]/.test(tail[start - 1] ?? ' ') : num > 1
        if (!canClose && same !== -1 && meant) opened.splice(same, 1)
        else if (canOpen && opened.length < MAX_OPEN && !(char === '_' && at < address))
          opened.push({
            char,
            start,
            end: at,
            num: left,
            orig: num,
            canClose,
            literal: readsLiteral(tail, start, at),
          })
      }
    } else {
      SIGNS.lastIndex = at + 1
      at = SIGNS.test(plain) ? SIGNS.lastIndex - 1 : plain.length
    }
  }
  return closeOpened(healed, opened)
}

/** `text` with its open runs closed before the space it ends in, the last opened first. */
function closeOpened(text: string, opened: Opener[]): string {
  let words = text.trimEnd()
  let space = text.slice(words.length)
  let closers = ''
  for (let i = opened.length - 1; i >= 0; i--) {
    const { char, start, end, num, literal } = opened[i]!
    // Nothing is left after it: closing it would draw its characters.
    if (closers === '' && end >= words.length) {
      words = text.slice(0, start).trimEnd()
      space = text.slice(words.length, start)
    } else if (!literal) closers += char.repeat(num)
  }
  if (closers === '') return words + space
  // A backslash still waiting for its character would take the first closer for it.
  return (isEscaped(words, words.length) ? words.slice(0, -1) : words) + closers + space
}
