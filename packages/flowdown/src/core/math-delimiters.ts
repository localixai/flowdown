/**
 * When one `$` is a delimiter of inline math: pandoc's rule, which GitHub follows. The parser, the
 * KaTeX sniffer, the literal-dollar escaper and the streaming stabilizer all ask here, so they
 * agree about every `$`.
 *
 * - The opening `$` has something other than a space right after it.
 * - The closing `$` has something other than a space right before it, and no digit right after.
 *   An escaped `\$` closes nothing: it is a dollar sign inside the formula.
 *
 * So `$x$` is math, and `$ x $`, `$a$5` and a shell line's `$(seq 1 12) … $i` are not.
 */

import { isEscaped } from './prose'

/** Whether a formula does not go up to this character: a space, another `$`, or the text's end. */
const parted = (char: string | undefined) => char === undefined || /[ \t\n\r$]/.test(char)

/** Whether a single `$` at `index` can open a formula. At the end of the text it cannot. */
export function opensInlineMath(text: string, index: number): boolean {
  return !parted(text[index + 1])
}

/**
 * Whether a single `$` at `index` can close a formula. At the end of the text it can: a stream
 * that has not yet written the next character is read as if it ends there.
 */
export function closesInlineMath(text: string, index: number): boolean {
  return !parted(text[index - 1]) && !/\d/.test(text[index + 1] ?? '') && !isEscaped(text, index)
}
