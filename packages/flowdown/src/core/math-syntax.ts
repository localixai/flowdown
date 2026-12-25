/**
 * How a formula is written: `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and a ```` ```math ```` fence, read
 * into `inlineMath` and `math` nodes that hold the LaTeX as written. What a formula is drawn as is
 * the target's: `@localix-ai/flowdown/math` writes it as MathML for a page, a terminal sets it in
 * Unicode.
 */
import type { Extension, InlineState, Node } from '../engine/types'
import { visit } from '../engine/visit'
import { bracketMath, displayFormula } from './math-brackets'
import { closesInlineMath, opensInlineMath } from './math-delimiters'

const DOLLAR = 36

/**
 * `$x$`, read the way a code span is: a run of dollars opens it, the next run of the same length
 * closes it, and nothing between them is Markdown. A single dollar also follows pandoc's rule
 * (`math-delimiters.ts`): `$ x $`, `$a$5` and a shell line's `$(seq 1 12) … $i` are text.
 */
function inlineMath(state: InlineState): boolean {
  const { text, pos } = state
  let open = pos
  while (text.charCodeAt(open) === DOLLAR) open++
  const size = open - pos
  if (size === 1 && !opensInlineMath(text, pos)) return false
  for (let at = text.indexOf('$', open); at !== -1; at = text.indexOf('$', at)) {
    let end = at
    while (text.charCodeAt(end) === DOLLAR) end++
    if (end - at === size && (size > 1 || closesInlineMath(text, at))) {
      let value = text.slice(open, at).replace(/\n/g, ' ')
      // One space of padding inside `$$ … $$` is not part of the formula.
      if (value.length > 2 && value.startsWith(' ') && value.endsWith(' ') && value.trim() !== '')
        value = value.slice(1, -1)
      state.push({ type: 'inlineMath', value })
      state.pos = end
      return true
    }
    at = end
  }
  if (size === 1) return false
  // A run with no closer is text, all of it, as a code span's backticks are: `$$x$` is not a
  // dollar sign before `$x$`.
  state.push({ type: 'text', value: text.slice(pos, open) })
  state.pos = open
  return true
}

/** What an extension that reads formulas reads: in a line, and on lines of their own. */
export const MATH_READING = {
  mathFences: true,
  display: displayFormula,
  inline: [
    { chars: '$', parse: inlineMath },
    { chars: '\\', parse: bracketMath },
  ],
} satisfies Partial<Extension>

/** A formula of a tree, with GitHub's third way to write a display one made one: a `math` fence. */
export function eachFormula(root: Node, each: (node: Node, display: boolean) => void): void {
  visit(root, (node) => {
    if (node.type === 'code' && node.lang === 'math') node.type = 'math'
    if (node.type === 'inlineMath' || node.type === 'math') each(node, node.type === 'math')
  })
}

/** Formulas read and left as their LaTeX: for a target that draws them its own way. */
export const mathSyntax: Extension = {
  name: 'math',
  ...MATH_READING,
  transform(root) {
    eachFormula(root, () => {})
  },
}
