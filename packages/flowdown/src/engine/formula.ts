/**
 * What the rules of a formula in LaTeX's own brackets (`core/math-brackets.ts`), the sniffer of
 * math and the healer all ask of one, so they agree: where it ends, and whether it is prose.
 */

/** Where the `\)` or `\]` that closes a formula written from `from` is; -1 when another opens first. */
export const bracketEnd = (text: string, from: number, close: string): number => {
  for (let at = text.indexOf('\\', from); at !== -1; at = text.indexOf('\\', at + 2)) {
    if (text[at + 1] === close) return at
    if (text[at + 1] === (close === ')' ? '(' : '[')) break
  }
  return -1
}

/** `tex` with its escaped characters blank, and a sign for each command and what braces hold. */
export const bare = (tex: string): string =>
  tex.replace(/\\[^a-z]/gi, ' ').replace(/\\[a-z]+|\{[^}]*\}?/gi, '=')

/**
 * Whether `tex` holds code, `**`, or two words side by side past its commands and braces; the first
 * of three letters, so `dx dy` is none.
 */
export const readsAsProse = (tex: string): boolean =>
  /`|\*\*|\p{Alpha}{3}[\s.,;:]+\p{Alpha}{2}/u.test(bare(tex))
