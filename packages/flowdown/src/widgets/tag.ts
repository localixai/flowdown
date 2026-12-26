/**
 * What a component's opening tag says: its attributes as written, a `\$` too (a page that
 * typesets math leaves a tag's dollars alone, `core/dollars.ts`). The parser (`engine/component.ts`)
 * only finds where a tag ends; the widgets read it, as the page's components need it.
 */
import { closingBrace } from '../engine/component'

/** Text with its ASCII white space at both ends taken off, as the Rust crate trims it. */
const blankTrimmed = (text: string) => text.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '')

/**
 * `<let name = …`: the name, the blanks around the `=`, the value up to the first `/>` outside
 * quotes on the line (a quote not closed on it ends the value), and that `/>`.
 */
const ASSIGNMENT =
  /[ \t]*<let[ \t]+([A-Za-z_$][\w$]*)([ \t]*)=([ \t]*)((?:[^"'`\n/]|\/(?!>)|"[^"\n]*"|'[^'\n]*'|`[^`\n]*`)*)(\/>)?/y

/**
 * `<let name = expression />`: a `let`, whose value is an expression by nature, written as a model
 * writes an assignment; any `<let name = …` but the taught `<let name={…}`. Its expression is the
 * text after the `=` up to the first `/>` outside quotes on the tag's line, one pair of braces
 * around the whole taken off. Where the tag ends (after the `/>`; -1 while it has not come), the
 * name and the expression; null for a tag of another form.
 */
export function assignment(text: string): { end: number; name: string; expr: string } | null {
  ASSIGNMENT.lastIndex = 0
  const found = ASSIGNMENT.exec(text)
  if (found === null || (found[2] === '' && found[3] === '' && found[4]![0] === '{')) return null
  let expr = blankTrimmed(found[4]!)
  if (expr[0] === '{' && closingBrace(expr, 0) === expr.length - 1)
    expr = blankTrimmed(expr.slice(1, -1))
  return { end: found[5] === undefined ? -1 : ASSIGNMENT.lastIndex, name: found[1]!, expr }
}

/** Where an assignment's tag ends, 0 for a tag of another form (`Extension.tags.assignment`). */
export const assignmentEnd = (text: string): number => assignment(text)?.end ?? 0

/**
 * An attribute with the space before it: its name, and its value where that is quoted or bare. What
 * else stands after the `=`, an expression in braces or nothing that reads, is left after the name.
 */
const ATTRIBUTE = /\s*([A-Za-z_][\w-]*)(?:="([^"]*)"|='([^']*)'|=([^\s"'{/>][^\s/>]*))?/y

/** An attribute as written: quoted text, a bare word (`size=lg`, `age=29`), an `{expression}`, or a name alone. */
export type RawAttribute = { text: string; bare?: true } | { expr: string } | { flag: true }

/**
 * The attributes of an opening tag (`<name …>`, as `openingTag` of the engine cut it), in the
 * order written, read up to the first that is not one: `<card title="a" </button>` is a card
 * titled `a`, as the Rust crate reads it. A key written twice keeps its first value, as in HTML.
 */
export function tagAttributes(tag: string): Record<string, RawAttribute> {
  const attributes: Record<string, RawAttribute> = {}
  // `<let name = expression />` reads as `<let name={expression} />`.
  const assigned = assignment(tag)
  if (assigned !== null && assigned.end !== -1) {
    attributes[assigned.name] = { expr: assigned.expr }
    return attributes
  }
  const name = /^\s*<[a-z][a-z0-9-]*/.exec(tag)
  let at = name === null ? tag.length : name[0].length
  const put = (key: string, value: RawAttribute) => {
    if (!Object.hasOwn(attributes, key)) attributes[key] = value
  }
  for (;;) {
    ATTRIBUTE.lastIndex = at
    const found = ATTRIBUTE.exec(tag)
    if (found === null) return attributes
    at = ATTRIBUTE.lastIndex
    const [, key, double, single, bare] = found as unknown as [string, string, ...string[]]
    const quoted = double ?? single
    if (quoted !== undefined) put(key, { text: quoted })
    else if (bare !== undefined) put(key, { text: bare, bare: true })
    else if (tag[at] !== '=') put(key, { flag: true })
    else {
      const close = tag[at + 1] === '{' ? closingBrace(tag, at + 1) : -1
      if (close === -1) return attributes
      put(key, { expr: tag.slice(at + 2, close) })
      at = close + 1
    }
  }
}
