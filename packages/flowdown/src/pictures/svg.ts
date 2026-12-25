/**
 * A hand-written SVG from a reply (a ```svg fence), read by the package's own code and written out
 * again as a picture that can only draw. Nothing of the text reaches the page as markup: what is
 * kept is a list of known elements and presentation attributes, serialized anew, and drawn as an
 * `<img>` (`figure.ts`), which runs no script and loads nothing from outside.
 *
 * Read as a pure function of the text, so a fence still being written draws what one parse of
 * that text draws: a well-formed beginning is a picture not finished yet (`done: false`), and
 * anything that is not SVG, or not well-formed, is no picture and stays code.
 */
/** Past this many characters a fence is code: a schematic is one or two kilobytes. */
export const PICTURE_MAX_SOURCE = 16 * 1024

/**
 * Past this many drawings of a `<use>`, a mask or a clip path a fence is code. Each draws another
 * element again, so one inside another multiplies: six levels of ten are a million drawings, from
 * two kilobytes, and hold the page.
 */
const MAX_REDRAWN = 100

/** A picture's size in CSS pixels, from its `width`, `height` and `viewBox`. */
export interface PictureSize {
  width: number
  height: number
}

/** A whole picture: its SVG rewritten, and its `<title>` (empty when it has none). */
export interface Picture extends PictureSize {
  done: true
  svg: string
  title: string
}

/** A picture whose text is a well-formed beginning: its size, once its root tag says it. */
export interface PartialPicture extends PictureSize {
  done: false
}

/** What draws and nothing else. Every other element is dropped with all it holds. */
const ELEMENTS = new Set(
  'svg g path rect circle ellipse line polyline polygon text tspan title desc defs linearGradient radialGradient stop clipPath mask use'.split(
    ' ',
  ),
)

/** Geometry and paint: no event handler, no `style`, no link but a local `href` (below). */
const ATTRIBUTES = new Set(
  'id x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy d points width height viewBox preserveAspectRatio transform pathLength fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity color display visibility font-family font-size font-weight font-style letter-spacing text-anchor dominant-baseline alignment-baseline textLength lengthAdjust offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits vector-effect paint-order'.split(
    ' ',
  ),
)

/** Where text is drawn or said; whitespace anywhere else is left out. */
const TEXTUAL = new Set(['text', 'tspan', 'title', 'desc'])

/**
 * The text colour of `--fd-fg` (`styles/tokens.css`) in light and dark, and a system font: what
 * `currentColor` and the labels are drawn with, since an image cannot read the page's variables.
 */
const THEME = {
  light: '#1c1c1b',
  dark: '#f4f4f2',
  font: 'system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif',
}

/**
 * A last line of backticks or tildes alone is the fence's closer being typed (`` ` ``, ``` `` ```),
 * not the picture's: read with it, a whole picture would show as code for a token or two.
 */
const CLOSING = /\n {0,3}(?:`+|~+)$/

const LOCAL = /^#[\w.:-]+$/
const LOCAL_URL = /url\(\s*(['"]?)#([\w.:-]+)\1\s*\)/gi
/**
 * The references XML has without a DTD: its five names and character numbers. Any other name
 * (`&deg;`) means nothing in an SVG, which a browser refuses whole; here it stays text.
 */
const REFERENCE = /&(?:#x([\dA-Fa-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/g
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const character = (code: number) =>
  code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
    ? '\ufffd'
    : String.fromCodePoint(code)

/**
 * One token of the text: a comment, a declaration (`<?xml …?>`), a tag with its quoted attributes,
 * or a run of text. Where none fits, the text stops inside a tag or is not well-formed. Each part
 * is bounded by the next quote or `>`, so a token is read in time linear in its length.
 */
const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|([^<]+)/y
const ATTRIBUTE = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

const decode = (text: string) =>
  text.indexOf('&') === -1
    ? text
    : text.replace(REFERENCE, (_, hex?: string, decimal?: string, name?: string) =>
        name ? NAMED[name]! : character(hex ? parseInt(hex, 16) : Number(decimal)),
      )
const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;',
  )

/**
 * A value an attribute may keep: a `url()` only to an element of the picture's own (a gradient,
 * a clip path), and no backslash, which CSS reads as an escape that could spell `url(` again.
 */
const safeValue = (value: string) =>
  value.indexOf('\\') === -1 && !/url\(/i.test(value.replace(LOCAL_URL, ''))

/** A length in pixels (`116`, `116px`); a percentage or an `em` says nothing of the size. */
const pixels = (value: string | undefined): number => {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/.exec(value ?? '')
  return match ? Number(match[1]) : 0
}

/** The size a root tag gives: what it states, else the shape of its `viewBox`, else 300 by 150. */
function sizeOf(attributes: ReadonlyMap<string, string>): PictureSize {
  const box = (attributes.get('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const shape = box.length === 4 && box[2]! > 0 && box[3]! > 0 ? box[2]! / box[3]! : 0
  const width = pixels(attributes.get('width'))
  const height = pixels(attributes.get('height'))
  const w = width || (height && shape ? height * shape : shape ? box[2]! : 300)
  const h = height || (shape ? w / shape : 150)
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }
}

/** A fence's text as a picture: whole, begun, or none (code). */
export type PictureReading = Picture | PartialPicture | null

/**
 * The text of a ```svg fence as a picture: whole, begun, or none. `theme` is the text colour for
 * light and dark and a font, given to `currentColor` inside the image, which cannot inherit the
 * page's.
 */
export function readPicture(
  fence: string,
  theme: { light: string; dark: string; font: string } = THEME,
): PictureReading {
  if (fence.length > PICTURE_MAX_SOURCE) return null
  const source = fence.replace(CLOSING, '')
  /** The names of the tags open, the root first. */
  const open: string[] = []
  /** The `id` of each, and what is drawn again within which of them (`''` is the whole picture). */
  const ids: (string | undefined)[] = []
  const redrawn: Redrawn[] = []
  /** How deep inside an element that is dropped (with all it holds) the text is; 0 outside. */
  let dropped = 0
  let size: PictureSize = { width: 160, height: 120 }
  let out = ''
  let title = ''
  let inTitle = false
  let at = 0
  for (;;) {
    if (at >= source.length) return { done: false, ...size }
    TOKEN.lastIndex = at
    const token = TOKEN.exec(source)
    if (token === null) {
      // The text stops inside a tag, a comment or the declaration: a beginning. A `<!` that opens
      // no comment is a DOCTYPE or an entity of its own, never in a picture.
      const rest = source.slice(at)
      const begun =
        rest.startsWith('<!--') || (rest.indexOf('>') === -1 && !/^<!(?!-?-?$)/.test(rest))
      return begun ? { done: false, ...size } : null
    }
    at = TOKEN.lastIndex
    const [whole, closing, name, attributes, selfClosing, text] = token
    const top = open.at(-1)
    if (text !== undefined) {
      if (text.trim() === '') {
        if (top !== undefined && dropped === 0 && TEXTUAL.has(top)) out += text
        continue
      }
      // Text outside the root is not SVG; inside, it is kept only where it is drawn.
      if (top === undefined) return null
      if (dropped === 0 && TEXTUAL.has(top)) out += escape(decode(text))
      if (inTitle) title += decode(text)
      continue
    }
    if (name === undefined) {
      // A comment, or the XML declaration, which only comes first.
      if (whole[1] === '?' && (open.length > 0 || out !== '')) return null
      continue
    }
    if (closing) {
      if (attributes || selfClosing || open.pop() !== name) return null
      if (dropped > 0) dropped--
      else out += `</${name}>`
      inTitle = false
      if (open.length === 0) break
      continue
    }
    if (open.length === 0 && name !== 'svg') return null
    const read = new Map<string, string>()
    for (const [, key, double, single] of attributes!.matchAll(ATTRIBUTE))
      read.set(key!, decode(double ?? single ?? ''))
    const root = open.length === 0
    if (root) size = sizeOf(read)
    if (dropped > 0 || !ELEMENTS.has(name) || !keepUse(name, read)) dropped++
    else {
      out += openTag(name, read, root ? size : null)
      if (root) out += themeStyle(read, theme)
      const within = new Set(['', ...ids.slice(0, open.length), read.get('id')])
      for (const target of redrawnBy(name, read)) redrawn.push({ within, target })
      inTitle = name === 'title' && open.length === 1 && title === ''
    }
    if (selfClosing) {
      if (dropped > 0) dropped--
      else out += `</${name}>`
      if (root) break
      continue
    }
    ids[open.length] = read.get('id')
    open.push(name)
  }
  if (drawings(redrawn) > MAX_REDRAWN) return null
  // After the root only space and comments.
  if (
    source
      .slice(at)
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim() !== ''
  )
    return null
  return { done: true, svg: out, title: title.trim(), ...size }
}

const targetOf = (attributes: ReadonlyMap<string, string>) =>
  (attributes.get('href') ?? attributes.get('xlink:href') ?? '').trim()

/** `<use>` draws another element of the picture, never a file: kept only with a local `href`. */
const keepUse = (name: string, attributes: ReadonlyMap<string, string>) =>
  name !== 'use' || LOCAL.test(targetOf(attributes))

/** The ids an element draws again: a `<use>`'s, and those of its masks and its clip path. */
function redrawnBy(name: string, attributes: ReadonlyMap<string, string>): string[] {
  const targets = name === 'use' ? [targetOf(attributes).slice(1)] : []
  for (const key of ['mask', 'clip-path'])
    for (const [, , id] of (attributes.get(key) ?? '').matchAll(LOCAL_URL)) targets.push(id!)
  return targets
}

/** The `id` of an element drawn again, and the ids of all that stand round the place it is drawn. */
interface Redrawn {
  within: ReadonlySet<string | undefined>
  target: string
}

/** How many times the picture draws an element again, all levels multiplied out; a loop has no end. */
function drawings(redrawn: readonly Redrawn[], id = '', counted = new Map<string, number>()) {
  let sum = counted.get(id)
  if (sum === undefined) {
    // What is met again while it is being counted draws itself.
    counted.set(id, Infinity)
    sum = 0
    for (const { within, target } of redrawn)
      if (within.has(id)) sum += 1 + drawings(redrawn, target, counted)
    counted.set(id, sum)
  }
  return sum
}

/** An element's tag as the picture writes it: only the attributes it keeps. */
function openTag(name: string, attributes: ReadonlyMap<string, string>, root: PictureSize | null) {
  let out = `<${name}`
  if (root) {
    // Its own size, and a viewBox so that it scales when the column is narrower than it.
    out += ` xmlns="http://www.w3.org/2000/svg" width="${root.width}" height="${root.height}"`
    if (!attributes.has('viewBox')) out += ` viewBox="0 0 ${root.width} ${root.height}"`
  }
  for (const [key, value] of attributes) {
    if (root && (key === 'width' || key === 'height')) continue
    // `xlink:` is not declared in what is written, so a local reference is written as `href`.
    if (key === 'href' || key === 'xlink:href') {
      if (LOCAL.test(value.trim())) out += ` href="${escape(value.trim())}"`
    } else if (ATTRIBUTES.has(key) && safeValue(value)) out += ` ${key}="${escape(value)}"`
  }
  return `${out}>`
}

/**
 * What an `<img>` cannot inherit from the page: the text colour `currentColor` stands for, light
 * and dark (an image follows the colour scheme of the element it is drawn in), and a font. Left
 * out where the picture sets its own.
 */
function themeStyle(
  attributes: ReadonlyMap<string, string>,
  theme: { light: string; dark: string; font: string },
): string {
  const font = attributes.has('font-family') ? '' : `font-family:${theme.font};`
  if (attributes.has('color')) return font ? `<style>svg{${font}}</style>` : ''
  return `<style>svg{color:${theme.light};${font}}@media (prefers-color-scheme:dark){svg{color:${theme.dark}}}</style>`
}
