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
import type { Extension } from './types'

/** Whether an extension of a page reads components or values in braces. */
export const readsComponents = (extensions: readonly Extension[]): boolean =>
  extensions.some(({ tags, logic }) => tags !== undefined || logic === true)

export interface TagScan {
  name: string
  depth: number
  /** 0 outside a tag, 1 in an opening tag, 2 in a closing tag. */
  inTag: 0 | 1 | 2
  braces: number
  quote: number
  /** The last character of the tag read so far that was not a space: `/` before `>` closes it. */
  last: number
  /** The fence of a code block the component holds, while in it: its tags are code. */
  fence: string
  /** A component that holds nothing (`<metric … />`): it ends with its tag, `/>` or not. */
  empty?: boolean | undefined
  /**
   * Not 0 for a tag its extension reads as an assignment (`Extension.tags.assignment`): it ends
   * with its line.
   */
  assigned?: boolean | number | undefined
  /** How much of its last line stands after the tag that closed it, once one did. */
  after?: number
}

/** The deepest a component holds components of its own name: past it, the tags are text. */
const MAX_DEPTH = 32

export const startScan = (name: string): TagScan => ({
  name,
  depth: 0,
  inTag: 0,
  braces: 0,
  quote: 0,
  last: 0,
  fence: '',
})

/**
 * Whether a line of a component is code of a fenced block it holds (the fence's lines included):
 * a `<card>` in a code block does not open a card. A tag still being written is not code.
 */
export function inFence(scan: TagScan, line: string): boolean {
  if (scan.inTag !== 0) return false
  // Most lines open with neither of a fence's marks: code goes on, or there is none.
  let at = 0
  while (line.charCodeAt(at) === 32 || line.charCodeAt(at) === 9) at++
  if (line.charCodeAt(at) !== 96 && line.charCodeAt(at) !== 126) return scan.fence !== ''
  const found = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line)
  if (scan.fence !== '') {
    if (found && found[1]![0] === scan.fence[0] && found[1]!.length >= scan.fence.length)
      if (found[2]!.trim() === '') scan.fence = ''
    return true
  }
  if (found === null || (found[1]![0] === '`' && found[2]!.includes('`'))) return false
  scan.fence = found[1]!
  return true
}

const nameEnds = (char: string) => /[ \t/>]|^$/.test(char)

/** Reads one line of a component: where its outermost tag closed on it (after the `>`), or -1. */
export function scanLine(scan: TagScan, line: string): number {
  const { name } = scan
  for (let at = 0; at < line.length; at++) {
    if (scan.inTag === 0) {
      // Text up to the next tag, which most of a component is.
      at = line.indexOf('<', at)
      if (at === -1) return -1
      const closing = line.charCodeAt(at + 1) === 47
      const from = at + (closing ? 2 : 1)
      if (line.startsWith(name, from) && nameEnds(line.charAt(from + name.length))) {
        scan.inTag = closing ? 2 : 1
        scan.last = 0
        at = from + name.length - 1
      }
      continue
    }
    if (scan.quote !== 0) {
      at = line.indexOf(scan.quote === 34 ? '"' : "'", at)
      if (at === -1) return -1
      scan.quote = 0
      continue
    }
    const code = line.charCodeAt(at)
    if (code === 34 || code === 39) {
      if (scan.braces === 0) scan.quote = code
    } else if (code === 123) scan.braces++
    else if (code === 125) scan.braces = Math.max(0, scan.braces - 1)
    else if (code === 62 && scan.braces === 0) {
      if (scan.inTag === 2) scan.depth = Math.max(0, scan.depth - 1)
      else if (scan.last !== 47) scan.depth = Math.min(MAX_DEPTH, scan.depth + 1)
      scan.inTag = 0
      if (scan.depth === 0) return at + 1
      continue
    }
    if (code !== 32 && code !== 9) scan.last = code
  }
  return -1
}

/**
 * Reads one line of a component as `scanLine` does, and as what the component is: one that holds
 * nothing, its tag written without `/>`, ends with the line its tag ends on, and a tag read as an
 * assignment with its line. The splitter reads any tag with `scanLine` alone, and knows neither.
 */
export function scanComponent(scan: TagScan, line: string): number {
  const end = scanLine(scan, line)
  return end === -1 && (scan.assigned || (scan.empty && scan.inTag === 0)) ? line.length : end
}

/** The name a line opens a component with, when it starts with a tag of `names`. */
export function componentOpener(rest: string, names: ReadonlySet<string>): string | null {
  if (rest.charCodeAt(0) !== 60) return null
  const found = /^<([a-z][a-z0-9-]*)(?=[\s/>]|$)/.exec(rest)
  return found !== null && names.has(found[1]!) ? found[1]! : null
}

/**
 * Where the opening tag at the start of `text` ends (after its `>`), and whether it closes itself
 * (`/>`); null while its `>` has not arrived. Quotes and braces are skipped: `value={a > b}` does
 * not end it. What its attributes say is the extension's to read (`widgets/tag.ts`).
 */
export function openingTag(text: string): { end: number; selfClosing: boolean } | null {
  for (let at = text.indexOf('<') + 1; at > 0 && at < text.length; at++) {
    const code = text.charCodeAt(at)
    if (code === 34 || code === 39) at = text.indexOf(code === 34 ? '"' : "'", at + 1)
    else if (code === 123) at = closingBrace(text, at)
    else if (code === 62) {
      let last = at - 1
      while (last > 0 && text[last]!.trim() === '') last--
      return { end: at + 1, selfClosing: text.charCodeAt(last) === 47 }
    }
    if (at === -1) return null
  }
  return null
}

/** Where the `{` at `open` closes, strings and template strings skipped; -1 when it does not. */
export function closingBrace(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at++) {
    const code = text.charCodeAt(at)
    if (code === 34 || code === 39 || code === 96) {
      at = text.indexOf(text[at]!, at + 1)
      if (at === -1) return -1
    } else if (code === 123) depth++
    else if (code === 125 && --depth === 0) return at
  }
  return -1
}

/** Lines with their common indentation taken off: models indent what a tag holds. */
export function dedent(text: string): string {
  let common = Infinity
  for (let from = 0; from < text.length;) {
    const newline = text.indexOf('\n', from)
    const end = newline === -1 ? text.length : newline
    let at = from
    while (at < end && (text.charCodeAt(at) === 32 || text.charCodeAt(at) === 9)) at++
    // A line of blanks alone is indented by nothing in particular.
    if (at - from < common && text.slice(at, end).trim() !== '') {
      common = at - from
      if (common === 0) return text
    }
    from = end + 1
  }
  if (common === Infinity) return text
  return text
    .split('\n')
    .map((line) => line.slice(common))
    .join('\n')
}

/**
 * A line that opens a block of logic: `{#each …}` or `{#if …}` alone on it, its braces closing
 * at the line's end. `{#if x} inline {/if}` is text: the marker is not alone.
 */
export function logicOpen(line: string): { kind: 'each' | 'if'; head: string } | null {
  const trimmed = line.trim()
  const m = /^\{#(each|if)\s/.exec(trimmed)
  if (m === null || closingBrace(trimmed, 0) !== trimmed.length - 1) return null
  return { kind: m[1] as 'each' | 'if', head: trimmed.slice(m[0].length, -1).trim() }
}

/** How a line moves the depth of logic blocks, and whether it is an `{:else}` at the top. */
export function logicLine(line: string): { delta: number; otherwise: boolean } {
  const trimmed = line.trim()
  if (logicOpen(trimmed) !== null) return { delta: 1, otherwise: false }
  if (/^\{\/(?:each|if)\}$/.test(trimmed)) return { delta: -1, otherwise: false }
  return { delta: 0, otherwise: /^\{:else\}$/.test(trimmed) }
}
