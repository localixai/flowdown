/**
 * Raw HTML as a terminal shows it. A page makes elements of the tags on its list and drops the
 * rest (`html/`); a terminal has no elements, so a tag here is what it does to the text around it:
 * `<b>` makes it bold, `<br>` ends its row, `<li>` starts one, `<div>` says nothing and is left
 * out. A tag not listed (`Vec<T>`, `<script>`) is text the reader is shown, as it was written.
 */
import { decodeEntity, ENTITY } from '../engine/entities'
import { BOLD, CODE, DIM, patch, type Style } from './style'

/** What a tag draws the text inside it as. */
const LOOKS = new Map<string, Style>()
const looks: Array<[string, Style]> = [
  ['b strong mark summary h1 h2 h3 h4 h5 h6 th', BOLD],
  ['i em var cite dfn', { italic: true }],
  ['u ins a', { underline: true }],
  ['s del strike', { strike: true }],
  ['code kbd samp tt', CODE],
]
for (const [tags, style] of looks) for (const tag of tags.split(' ')) LOOKS.set(tag, style)

/** Tags whose text is on rows of its own; the cells of a row stand side by side on it. */
const ROWS = /^(?:p|div|br|hr|li|tr|[uod]l|d[td]|h[1-6]|table|details|summary|blockquote|center)$/

/** Tags that change nothing a terminal draws. */
const SILENT =
  /^(?:su[bp]|small|big|span|font|abbr|img|picture|source|t[dh]|t(?:head|body|foot)|section|fig(?:ure|caption)|wbr|q)$/

const isDrawn = (tag: string): boolean => LOOKS.has(tag) || ROWS.test(tag) || SILENT.test(tag)

// Attributes are read up to a length, and a comment never closed is one to the end, as in a page: a
// text of nothing but `<a` or `<!--` costs what it holds.
const TAG =
  /<!--[^]*?(?:-->|$)|<(\/?)([a-z][a-z0-9]*)((?:\s(?:[^<>"']|"[^"]{0,999}"|'[^']{0,999}'){0,999})?)\/?>/gi
const REFERENCE = new RegExp(ENTITY, 'gi')

/** The one attribute of a tag a terminal has a use for: an image's text, a link's address. */
const SAID = /\s(?:alt|href)\s*=\s*["']?([^"'>]*)/i

/** Whether every tag in `html` is one drawn here: a block with another is shown as written. */
export const drawsAll = (html: string): boolean =>
  !/<\/?[a-z!]/i.test(
    html.replace(TAG, (tag, _closes, name?: string) => {
      return name === undefined || isDrawn(name.toLowerCase()) ? '' : tag
    }),
  )

/** What is read of a run of tags: where the text goes, and what it is drawn as. */
export interface Tags {
  /** Reads `html`: hands `text` what is to be drawn and `row` each place a row ends. */
  read(html: string): void
  /** What text is drawn as where the reading has come to. */
  style(): Style
}

export function createTags(
  base: Style,
  text: (value: string, style: Style) => void,
  row: () => void,
): Tags {
  const open: Array<{ tag: string; style: Style; href: string }> = []
  const style = (): Style => open.at(-1)?.style ?? base
  const plain = (value: string): void => {
    if (value)
      text(
        value.replace(REFERENCE, (whole) => decodeEntity(whole) ?? whole),
        style(),
      )
  }
  return {
    style,
    read(html) {
      let from = 0
      for (const match of html.matchAll(TAG)) {
        plain(html.slice(from, match.index))
        from = match.index + match[0].length
        const tag = match[2]?.toLowerCase()
        if (tag === undefined) continue
        const said = SAID.exec(match[3]!)?.[1] ?? ''
        const look = LOOKS.get(tag)
        if (!isDrawn(tag)) {
          text(match[0], style())
          continue
        }
        if (match[1]) {
          const at = open.findLastIndex((own) => own.tag === tag)
          if (at >= 0) {
            const { href } = open[at]!
            open.length = at
            if (href) text(` (${href})`, DIM)
          }
          if (/^t[dh]$/.test(tag)) text('  ', base)
        }
        if (ROWS.test(tag)) row()
        if (match[1]) continue
        if (tag === 'li') text('• ', DIM)
        if (tag === 'summary') text('▾ ', BOLD)
        if (tag === 'img') text(said, style())
        if (look)
          open.push({
            tag,
            style: patch(style(), look),
            href: tag === 'a' && /^https?:/i.test(said) ? said : '',
          })
      }
      plain(html.slice(from))
    },
  }
}
