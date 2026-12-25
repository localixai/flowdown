/**
 * A formula in LaTeX's own brackets: `\(…\)` in a line, `\[…\]` on lines of its own. `\(` and `\[`
 * are also how Markdown writes a bracket that is only text, so what they hold must look like a
 * formula.
 */
import { bare, bracketEnd, readsAsProse } from '../engine/formula'
import type { DisplayRule, InlineState } from '../engine/types'

/**
 * Whether what stands between the brackets is a formula: no prose, and a sign only math writes,
 * or, in a line, no word at all (`\(x\)`, `\(2n\)`), which `\(optional\)` and `\[1\]` are not.
 */
export const looksLikeFormula = (tex: string, display: boolean): boolean =>
  !readsAsProse(tex) &&
  (/[=^_<>+]/.test(bare(tex)) || !(display || /^\s*$|\p{Alpha}{2}/u.test(bare(tex))))

/** `\(x\)` in a line. */
export function bracketMath(state: InlineState): boolean {
  const { text, pos } = state
  if (text[pos + 1] !== '(') return false
  const end = bracketEnd(text, pos + 2, ')')
  const value = text.slice(pos + 2, end)
  if (end === -1 || !looksLikeFormula(value, false)) return false
  state.push({ type: 'inlineMath', value: value.replace(/\n/g, ' ').trim() })
  state.pos = end + 2
  return true
}

/**
 * The formula that `\[` at `at` opens, and where it ends; null when it is text. The `\]` ends a
 * line, and every line up to it stands where the first one does, `offset` characters into its own
 * inside the same quotes and items, none of them blank or able to open a quote, a fence or HTML.
 */
export const displayFormula: DisplayRule = (input, lineStart, offset, at) => {
  if (input[at + 1] !== '[') return null
  const end = bracketEnd(input, at + 2, ']') + 2
  if (end === 1 || !/^[ \t]*(?:[\r\n]|$)/.test(input.slice(end, end + 40))) return null
  const holder = input.slice(lineStart, lineStart + offset).replace(/[^>\t]/g, ' ')
  const [first = '', ...rest] = input.slice(at + 2, end).split(/\r\n?|\n/)
  for (const line of rest)
    if (!line.startsWith(holder) || /^\s*(?:$|```|~~~|>|<[a-z!?/])/i.test(line.slice(offset)))
      return null
  const lines = [first, ...rest.map((line) => line.slice(offset))]
  const value = lines.join('\n').slice(0, -2).trim()
  return value && (first.trim() ? looksLikeFormula(value, true) : !readsAsProse(value))
    ? { value, end }
    : null
}
