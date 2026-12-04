/**
 * What a line of text holds: a coloured span, `[τον]{.blue}`; an inline component,
 * `<badge color=green>A2</badge>`; and, inside a component, a value, `{flow * 15}`. Each is read
 * where its first character is met and gives way to the parser's own reading when what follows
 * is not its own.
 */
import { closingBrace, componentOpener, openingTag, scanLine, startScan } from '../engine/component'
import type { InlineRule, InlineState } from '../engine/types'
import { readAttributes, type Attributes } from './attributes'
import { isColor } from './catalog'
import { tagAttributes } from './tag'

/** The longest content a span holds: a few words, not a paragraph. */
const MAX_CONTENT = 300

/** Where the `[` at `open` closes within reach, nested brackets counted, escapes skipped; -1 when not. */
function closing(text: string, open: number): number {
  const limit = Math.min(text.length, open + MAX_CONTENT)
  let depth = 0
  for (let at = open + 1; at < limit; at++) {
    const code = text.charCodeAt(at)
    if (code === 92) at++
    else if (code === 91) depth++
    else if (code === 93) {
      if (depth === 0) return at
      depth--
    }
  }
  return -1
}

/**
 * The next `]{` in the text being read, remembered per text and the place searched from: many `[`
 * cost one search. A text read again from an earlier place (the same reply parsed twice) searches
 * again.
 */
let seen = ''
let searchedFrom = 0
let nextOpener = -1
const mayHoldSpanAt = (text: string, at: number): boolean => {
  if (text !== seen || at < searchedFrom || (nextOpener !== -1 && nextOpener < at)) {
    seen = text
    searchedFrom = at
    nextOpener = text.indexOf(']{', at)
  }
  return nextOpener !== -1
}

function spanLook(attributes: Attributes): Record<string, string> | null {
  const color = attributes.values.color ?? attributes.classes.find((name) => isColor(name))
  const mark = attributes.classes.includes('mark') || attributes.values.mark !== undefined
  if ((color === undefined && !mark) || (color !== undefined && !isColor(color))) return null
  const props: Record<string, string> = {}
  if (color !== undefined) props.dataColor = color
  if (mark) props.dataMark = ''
  return props
}

/** `[content]{.blue}`: the content in a hue of the palette, `.mark` behind it. */
export const spanRule: InlineRule = {
  chars: '[',
  parse: (state: InlineState) => {
    const { text, pos } = state
    const first = text.charCodeAt(pos + 1)
    // `[!NOTE]` is a marker, `[^1]` a footnote: neither is a span.
    if (first === 33 || first === 94 || !mayHoldSpanAt(text, pos)) return false
    const close = closing(text, pos)
    if (close === -1 || text.charCodeAt(close + 1) !== 123) return false
    const read = readAttributes(text, close + 1)
    const look = read && spanLook(read.attributes)
    if (!read || !look) return false
    state.push({
      type: 'span',
      children: state.inline(text.slice(pos + 1, close)),
      data: { hName: 'span', hProperties: { className: ['fd-color'], ...look } },
    })
    state.pos = read.end
    return true
  },
}

/** `{expression}` inside a component: the value, drawn as text. Outside one, `{` is a character. */
export const valueRule: InlineRule = {
  chars: '{',
  parse: (state: InlineState) => {
    if (state.within() === undefined) return false
    const close = closingBrace(state.text, state.pos)
    if (close === -1) return false
    const source = state.text.slice(state.pos + 1, close)
    if (source.trim() === '' || /^[#/:]/.test(source)) return false
    state.push({ type: 'value', data: { hName: 'fd-ui-value', value: source } })
    state.pos = close + 1
    return true
  },
}

/** The deepest inline components stand in one another; deeper, a tag is the parser's to read. */
const MAX_INLINE_DEPTH = 16
/** How deep the inline components being read now are: reading is synchronous, one line at a time. */
let inlineDepth = 0

/** `<badge color=green>A2</badge>`, `<icon name="check" />`: a component of `names` in a line. */
export const inlineTagRule = (names: ReadonlySet<string>): InlineRule => ({
  chars: '<',
  parse: (state: InlineState) => {
    if (inlineDepth >= MAX_INLINE_DEPTH) return false
    const rest = state.text.slice(state.pos)
    const name = componentOpener(rest, names)
    const tag = name === null ? null : openingTag(rest)
    if (name === null || tag === null) return false
    let content = ''
    let end = tag.end
    if (!tag.selfClosing) {
      const close = scanLine(startScan(name), rest)
      const closer = close === -1 ? -1 : rest.lastIndexOf(`</${name}`, close - 1)
      content = rest.slice(tag.end, closer === -1 ? undefined : closer)
      end = close === -1 ? rest.length : close
    }
    let children: ReturnType<InlineState['inline']> = []
    if (content !== '') {
      inlineDepth++
      try {
        children = state.inline(content)
      } finally {
        inlineDepth--
      }
    }
    state.push({
      type: 'component',
      children,
      data: {
        component: {
          name,
          attributes: tagAttributes(rest.slice(0, tag.end)),
          closed: true,
          inline: true,
        },
      },
    })
    state.pos += end
    return true
  },
})
