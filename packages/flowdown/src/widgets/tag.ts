/**
 * What a component's opening tag says: its attributes as written. The parser (`engine/component.ts`)
 * only finds where a tag ends; the widgets read it, as the page's components need it.
 */
import { closingBrace } from '../engine/component'

/** An attribute as written: quoted text, a bare word (`size=lg`, `age=29`), an `{expression}`, or a name alone. */
export type RawAttribute = { text: string; bare?: true } | { expr: string } | { flag: true }

/**
 * A `$` as written: a page that typesets math escapes the dollars it takes for prices before the
 * parser reads the text (`core/dollars.ts`), and a tag is not prose, so the escape is undone.
 */
const undollar = (value: string) => value.replace(/\\\$/g, '$')

/**
 * The attributes of an opening tag (`<name …>`, as `openingTag` of the engine cut it), in the
 * order written, read up to the first that is not one: `<card title="a" </button>` is a card
 * titled `a`, as the Rust crate reads it. A key written twice keeps its first value, as in HTML.
 */
export function tagAttributes(tag: string): Record<string, RawAttribute> {
  const attributes: Record<string, RawAttribute> = {}
  const name = /^\s*<[a-z][a-z0-9-]*/.exec(tag)
  let at = name === null ? tag.length : name[0].length
  const put = (key: string, value: RawAttribute) => {
    if (!Object.hasOwn(attributes, key)) attributes[key] = value
  }
  for (;;) {
    while (at < tag.length && /\s/.test(tag[at]!)) at++
    const key = /^[A-Za-z_][\w-]*/.exec(tag.slice(at))
    if (key === null) return attributes
    at += key[0].length
    if (tag[at] !== '=') {
      put(key[0], { flag: true })
      continue
    }
    at++
    const quote = tag[at]
    if (quote === '"' || quote === "'") {
      const close = tag.indexOf(quote, at + 1)
      if (close === -1) return attributes
      put(key[0], { text: undollar(tag.slice(at + 1, close)) })
      at = close + 1
    } else if (quote === '{') {
      const close = closingBrace(tag, at)
      if (close === -1) return attributes
      put(key[0], { expr: undollar(tag.slice(at + 1, close)) })
      at = close + 1
    } else {
      const bare = /^[^\s/>]+/.exec(tag.slice(at))
      if (bare === null) return attributes
      put(key[0], { text: bare[0], bare: true })
      at += bare[0].length
    }
  }
}
