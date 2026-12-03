/**
 * Components written as tags (`<card>…</card>`, `<slider bind="flow" min=2 />`) and the blocks of
 * logic around them (`{#each list as item}…{/each}`, `{#if test}…{:else}…{/if}`): how far one
 * reaches, and what its opening tag says. Only names an extension registers are components; any
 * other tag stays HTML, read as CommonMark reads it.
 *
 * A component ends at its own closing tag, not at a blank line, as a model writes Markdown inside
 * one with blank lines in it. An expression's braces and a value's quotes are skipped while the
 * tags are counted, so `value={a > b}` does not end a tag.
 */

/** One attribute as written: text, the source of an expression, or a bare flag. */
/** An attribute as written: quoted text, a bare word (`size=lg`, `age=29`), an `{expression}`, or a name alone. */
export type RawAttribute = { text: string; bare?: true } | { expr: string } | { flag: true }

export interface TagScan {
  name: string
  depth: number
  /** 0 outside a tag, 1 in an opening tag, 2 in a closing tag. */
  inTag: 0 | 1 | 2
  braces: number
  quote: number
  opened: boolean
  /** The last character of the tag read so far that was not a space: `/` before `>` closes it. */
  last: number
}

/** The deepest a component holds components of its own name: past it, the tags are text. */
const MAX_DEPTH = 32

export const startScan = (name: string): TagScan => ({
  name,
  depth: 0,
  inTag: 0,
  braces: 0,
  quote: 0,
  opened: false,
  last: 0,
})

const nameEnds = (code: number) =>
  code !== code || code === 32 || code === 9 || code === 47 || code === 62

/** Reads one line of a component: where its outermost tag closed on it (after the `>`), or -1. */
export function scanLine(scan: TagScan, line: string): number {
  const { name } = scan
  for (let at = 0; at < line.length; at++) {
    const code = line.charCodeAt(at)
    if (scan.inTag === 0) {
      if (code !== 60) continue
      if (line.startsWith(name, at + 1) && nameEnds(line.charCodeAt(at + 1 + name.length))) {
        scan.inTag = 1
        scan.last = 0
        at += name.length
      } else if (
        line.charCodeAt(at + 1) === 47 &&
        line.startsWith(name, at + 2) &&
        nameEnds(line.charCodeAt(at + 2 + name.length))
      ) {
        scan.inTag = 2
        at += name.length + 1
      }
      continue
    }
    if (scan.quote !== 0) {
      if (code === scan.quote) scan.quote = 0
      continue
    }
    if (code === 34 || code === 39) {
      if (scan.braces === 0) scan.quote = code
    } else if (code === 123) scan.braces++
    else if (code === 125) scan.braces = Math.max(0, scan.braces - 1)
    else if (code === 62 && scan.braces === 0) {
      if (scan.inTag === 2) scan.depth = Math.max(0, scan.depth - 1)
      else if (scan.last !== 47) scan.depth = Math.min(MAX_DEPTH, scan.depth + 1)
      scan.opened = true
      scan.inTag = 0
      if (scan.depth === 0) return at + 1
      continue
    }
    if (code !== 32 && code !== 9) scan.last = code
  }
  return -1
}

/**
 * One line cut into what it holds side by side: components of `names` (`<button>7</button>`), each
 * to its closing tag, and the text between them.
 */
export function splitLine(
  line: string,
  names: ReadonlySet<string>,
): { component: boolean; text: string }[] {
  const out: { component: boolean; text: string }[] = []
  let at = 0
  let textStart = 0
  while (at < line.length) {
    const lt = line.indexOf('<', at)
    if (lt === -1) break
    const name = componentOpener(line.slice(lt), names)
    if (name === null) {
      at = lt + 1
      continue
    }
    const end = scanLine(startScan(name), line.slice(lt))
    const stop = end === -1 ? line.length : lt + end
    if (lt > textStart) out.push({ component: false, text: line.slice(textStart, lt) })
    out.push({ component: true, text: line.slice(lt, stop) })
    at = textStart = stop
  }
  if (textStart < line.length) out.push({ component: false, text: line.slice(textStart) })
  return out
}

/** The name a line opens a component with, when it starts with a tag of `names`. */
export function componentOpener(rest: string, names: ReadonlySet<string>): string | null {
  const found = /^<([a-z][a-z0-9-]*)(?=[\s/>]|$)/.exec(rest)
  return found !== null && names.has(found[1]!) ? found[1]! : null
}

/**
 * The opening tag at the start of `text` read into its attributes, and where it ends; null when
 * the tag is not closed.
 */
export function readOpeningTag(
  text: string,
): {
  name: string
  attributes: Record<string, RawAttribute>
  selfClosing: boolean
  end: number
} | null {
  const head = /^\s*<([a-z][a-z0-9-]*)/.exec(text)
  if (head === null) return null
  const attributes: Record<string, RawAttribute> = {}
  let at = head[0].length
  for (;;) {
    while (at < text.length && /\s/.test(text[at]!)) at++
    if (at >= text.length) return null
    if (text.startsWith('/>', at))
      return { name: head[1]!, attributes, selfClosing: true, end: at + 2 }
    if (text[at] === '>') return { name: head[1]!, attributes, selfClosing: false, end: at + 1 }
    const key = /^[A-Za-z_][\w-]*/.exec(text.slice(at))
    if (key === null) return null
    at += key[0].length
    if (text[at] !== '=') {
      attributes[key[0]] = { flag: true }
      continue
    }
    at++
    const quote = text[at]
    if (quote === '"' || quote === "'") {
      const close = text.indexOf(quote, at + 1)
      if (close === -1) return null
      attributes[key[0]] = { text: undollar(text.slice(at + 1, close)) }
      at = close + 1
    } else if (quote === '{') {
      const close = closingBrace(text, at)
      if (close === -1) return null
      attributes[key[0]] = { expr: undollar(text.slice(at + 1, close)) }
      at = close + 1
    } else {
      const bare = /^[^\s/>]+/.exec(text.slice(at))
      if (bare === null) return null
      attributes[key[0]] = { text: bare[0], bare: true }
      at += bare[0].length
    }
  }
}

/**
 * A `$` as written: a page that typesets math escapes the dollars it takes for prices before the
 * parser reads the text (`core/dollars.ts`), and a tag is not prose, so the escape is undone.
 */
const undollar = (value: string) => value.replace(/\\\$/g, '$')

/** Where the `{` at `open` closes, strings and template strings skipped; -1 when it does not. */
export function closingBrace(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at++) {
    const c = text[at]
    if (c === '"' || c === "'" || c === '`') {
      const close = text.indexOf(c, at + 1)
      if (close === -1) return -1
      at = close
    } else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return at
  }
  return -1
}

/** Lines with their common indentation taken off: models indent what a tag holds. */
export function dedent(text: string): string {
  const lines = text.split('\n')
  let common = Infinity
  for (const line of lines) {
    if (line.trim() === '') continue
    common = Math.min(common, /^[ \t]*/.exec(line)![0].length)
  }
  return common === Infinity || common === 0
    ? text
    : lines.map((line) => line.slice(common)).join('\n')
}

/** A line that opens a block of logic: `{#each …}` or `{#if …}`, alone on it. */
export const LOGIC_OPEN = /^\{#(each|if)\s([^\n]*)\}\s*$/

/** How a line moves the depth of logic blocks, and whether it is an `{:else}` at the top. */
export function logicLine(line: string): { delta: number; otherwise: boolean } {
  const trimmed = line.trim()
  if (/^\{#(?:each|if)\s.*\}$/.test(trimmed)) return { delta: 1, otherwise: false }
  if (/^\{\/(?:each|if)\}$/.test(trimmed)) return { delta: -1, otherwise: false }
  return { delta: 0, otherwise: /^\{:else\}$/.test(trimmed) }
}
