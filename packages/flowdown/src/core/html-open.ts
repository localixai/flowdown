/**
 * Whether a run of pieces leaves an HTML tag open, read a piece at a time. A block that opens
 * with `<card>` and holds a long reply grows by a piece on every few tokens; reading the joined
 * text from its first line again for each piece made one update cost the square of the block, and
 * a stream of it the cube. Each piece here is read once, and the answer is the one the whole
 * text gives: a tag that opens at the start of a line is open while its opening tags outnumber
 * its closing ones, read as the parser reads a component's (`scanLine`: a `>` in quotes or braces,
 * `value={a > b}`, does not end it), and a comment is open while its `<!--` outnumber its `-->`. A
 * closing tag with nothing open is dropped, as the HTML parser drops it, and does not close the
 * tag opened after it (`<p>a</p></p><p>` leaves one open).
 *
 * The pieces are whole lines (the scan cuts after a `\n`), so no tag, comment marker or name is
 * cut between two of them; only the last piece of a stream may end inside a line, and nothing
 * follows it.
 */

import { scanLine, startScan, type TagScan } from '../engine/component'

/** A line that starts with a tag: its name. */
const OPENERS = /^ {0,3}<([A-Za-z][\w:-]*)(?=[\s>/])/gm

/**
 * Tags that never hold anything: they open no block. Not `col`: a page's components may name one
 * (`<row>` of `<col>`s), which holds Markdown up to its `</col>`; HTML's own `<col>` then joins the
 * blocks after it, which draws the same.
 */
const VOID_TAGS = /^(?:area|br|embed|hr|img|input|source|wbr)$/

/**
 * Where a closing tag may be text: after a backslash, in a comment, in a code span, in a fence that
 * a list item or a quote holds (one still open runs to the end). An opening tag there still counts:
 * one too many joins more blocks, which is safe, and a closing tag too many cuts where one parse
 * does not. So a closing tag in raw HTML between two backticks is not counted either.
 */
const QUOTED =
  /\\(?:<\/|[^])|<!--[^]*?(?:-->|$)|(?<!`)(`{1,2})(?!`)[^]*?[^`]\1(?!`)|(`{3,}|~{3,})[^]*?(?:\2|$)/g

/** `piece` without the closing tags that may be text. */
const markup = (piece: string): string =>
  piece.includes('</') ? piece.replace(QUOTED, (quoted) => quoted.replaceAll('</', '')) : piece

/** A tag that opened a line: its name as first written, its next opening, its open span's scan. */
interface Tag {
  name: string
  opens: RegExp
  scan: TagScan | null
}

/** What the pieces read so far leave open: comments not closed, and each tag by its name in lower case. */
export interface OpenHtml {
  comments: number
  tags: Map<string, Tag>
}

export const openHtml = (): OpenHtml => ({ comments: 0, tags: new Map() })

/** Reads the next piece. */
export function readHtml(state: OpenHtml, text: string): void {
  const piece = markup(text)
  state.comments += piece.split('<!--').length - piece.split('-->').length
  for (const tag of state.tags.values()) follow(tag, piece, 0)
  for (const opener of piece.matchAll(OPENERS)) {
    const key = opener[1]!.toLowerCase()
    if (state.tags.has(key) || VOID_TAGS.test(key)) continue
    const tag: Tag = {
      name: opener[1]!,
      opens: new RegExp(`<${opener[1]}(?=[\\s>/])`, 'g'),
      scan: null,
    }
    state.tags.set(key, tag)
    follow(tag, piece, opener.index)
  }
}

/** Whether what was read leaves a comment or a tag open. */
export const isOpen = (state: OpenHtml): boolean =>
  state.comments > 0 ||
  [...state.tags.values()].some(({ scan }) => scan !== null && (scan.depth > 0 || scan.inTag === 1))

/** Reads `piece` from `at` for one tag: on through its open span, then from its next opening. */
function follow(tag: Tag, piece: string, at: number): void {
  for (;;) {
    if (tag.scan === null) {
      tag.opens.lastIndex = at
      const next = tag.opens.exec(piece)
      if (next === null) return
      tag.scan = startScan(tag.name)
      at = next.index
    }
    const end = scanLine(tag.scan, piece.slice(at))
    if (end === -1) return
    tag.scan = null
    at += end
  }
}
