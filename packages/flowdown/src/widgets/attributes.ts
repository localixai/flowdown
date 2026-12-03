/**
 * The attribute list a span, a widget or a fence carries: `{#id .class key=value key="two words"}`,
 * the syntax Pandoc, djot and the generic directives share, so a model has seen it before.
 *
 * Read on one line and bounded: a `{` that opens no list (a JSON object, a set in prose) is not
 * one, and the text stays as written.
 */

export interface Attributes {
  classes: string[]
  values: Record<string, string>
}

/** The longest list read: a list is a few words, and a `{` with no `}` near it is prose. */
const MAX_LENGTH = 256

const NAME = /[A-Za-z][\w-]*/y
const BARE = /[^\s"'{}=]+/y

/**
 * The list that opens at `text[at]` (a `{`), and where it ends (after the `}`), or null when no
 * list starts there.
 */
export function readAttributes(
  text: string,
  at: number,
): { attributes: Attributes; end: number } | null {
  if (text.charCodeAt(at) !== 123) return null
  const attributes: Attributes = { classes: [], values: {} }
  const limit = Math.min(text.length, at + MAX_LENGTH)
  let pos = at + 1
  const word = (re: RegExp): string | null => {
    re.lastIndex = pos
    const found = re.exec(text)
    if (found === null || re.lastIndex > limit) return null
    pos = re.lastIndex
    return found[0]
  }
  while (pos < limit) {
    const code = text.charCodeAt(pos)
    if (code === 32 || code === 9) {
      pos++
      continue
    }
    if (code === 125) return { attributes, end: pos + 1 }
    if (code === 10 || code === 13) return null
    if (code === 46 || code === 35) {
      // `.class`, and `#id`, read as a class: an id from a reply must not name an element of the page.
      pos++
      const name = word(NAME)
      if (name === null) return null
      attributes.classes.push(name.toLowerCase())
      continue
    }
    const key = word(NAME)
    if (key === null) return null
    if (text.charCodeAt(pos) !== 61) {
      // A bare word: `{blue}` reads as `{.blue}`, the way a model shortens it.
      attributes.classes.push(key.toLowerCase())
      continue
    }
    pos++
    const value = quoted(text, pos, limit) ?? word(BARE)
    if (value === null) return null
    if (typeof value === 'object') {
      pos = value.end
      attributes.values[key.toLowerCase()] = value.text
    } else attributes.values[key.toLowerCase()] = value
  }
  return null
}

/** A value in quotes at `at`, and where it ends, or null when none starts there. */
function quoted(text: string, at: number, limit: number): { text: string; end: number } | null {
  const quote = text.charCodeAt(at)
  if (quote !== 34 && quote !== 39) return null
  const close = text.indexOf(String.fromCharCode(quote), at + 1)
  if (close === -1 || close >= limit) return null
  const value = text.slice(at + 1, close)
  return value.includes('\n') ? null : { text: value, end: close + 1 }
}
