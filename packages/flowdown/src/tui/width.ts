/**
 * How many columns of a terminal a text takes. Most characters take one; a CJK ideograph or an
 * emoji takes two; a combining mark or a joiner takes none. A row is wrapped by these columns,
 * not by its length: a row counted short would be wrapped again by the terminal itself, and every
 * row under it would be one lower than the renderer believes.
 */

/**
 * Characters drawn two columns wide: East Asian Wide and Fullwidth, and what is drawn as an emoji
 * by itself. A flag is two letters of the regional alphabet, a column each.
 */
const WIDE =
  /^(?![\u{1f1e6}-\u{1f1ff}])[\p{Emoji_Presentation}\u1100-\u115f\u2329\u232a\u2e80-\u303e\u3041-\u4dbf\u4e00-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\u{16fe0}-\u{18aff}\u{1b000}-\u{1b2ff}\u{1f200}-\u{1f251}\u{20000}-\u{2fffd}\u{30000}-\u{3fffd}]$/u

/** Marks that sit on the character before them, and the invisible joiners and selectors. */
const ZERO = /^[\p{Mn}\p{Me}\p{Cf}]$/u

/** The columns one character takes: 0, 1 or 2. */
export function charWidth(char: string): number {
  const code = char.codePointAt(0)!
  // Everything Latin, and most of what a reply is written in.
  if (code < 0x300) return code < 0x20 || (code >= 0x7f && code < 0xa0) ? 0 : 1
  // The vowels and finals of a Hangul syllable written in parts are drawn in its first part's cell.
  if ((code >= 0x1160 && code <= 0x11ff) || ZERO.test(char)) return 0
  return code >= 0x1100 && WIDE.test(char) ? 2 : 1
}

const NARROW = /^[ -~]*$/

/** The columns `text` takes. */
export function width(text: string): number {
  if (NARROW.test(text)) return text.length
  let columns = 0
  for (const char of text) columns += charWidth(char)
  return columns
}
