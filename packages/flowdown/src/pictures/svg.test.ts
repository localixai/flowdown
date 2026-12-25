/**
 * The SVG a reply writes in a ```svg fence, as `readPicture` keeps it: every guard of
 * `docs/security.md` ("Pictures") by a payload that would pass it, the size it draws at, and
 * the beginning of a picture told apart from what is no picture at all.
 */
import { describe, expect, test } from 'bun:test'
import { seeded } from '../../test/random'
import { PICTURE_MAX_SOURCE, readPicture, type PictureReading } from './svg'

const THEME = { light: '#111111', dark: '#eeeeee', font: 'system-ui' }
const read = (source: string): PictureReading => readPicture(source, THEME)
const svgOf = (source: string): string => {
  const reading = read(source)
  if (reading === null || !reading.done) throw new Error(`no picture: ${source}`)
  return reading.svg
}
/** The picture's own markup, without the style the renderer adds to its root. */
const drawn = (source: string) => svgOf(source).replace(/<style>[^<]*<\/style>/, '')

const SAMPLE =
  '<svg viewBox="0 0 170 210" width="116px" fill="currentColor"><path d="M66 12 L66 30 Q55 37 31 43Z" fill="#c6a792" fill-opacity=".35" stroke="#998779" stroke-width="1.5"/><path d="M85 49 L59 64 L62 108 L85 91Z" fill="#dc5353" fill-opacity=".85" stroke="#bf4141"/><text x="85" y="207" font-size="10" text-anchor="middle" fill="currentColor">Back view</text></svg>'

describe('what a picture keeps', () => {
  test('its shapes, paint and labels, sized from its width and viewBox', () => {
    const reading = read(SAMPLE)
    expect(reading).toMatchObject({ done: true, width: 116, height: 143, title: '' })
    const svg = drawn(SAMPLE)
    expect(svg).toContain('<path d="M85 49 L59 64 L62 108 L85 91Z" fill="#dc5353"')
    expect(svg).toContain('text-anchor="middle" fill="currentColor">Back view</text>')
    expect(svg).toStartWith(
      '<svg xmlns="http://www.w3.org/2000/svg" width="116" height="143" viewBox="0 0 170 210"',
    )
  })

  test('a size from the viewBox alone, from one side, or the browser default of 300 by 150', () => {
    expect(read('<svg viewBox="0 0 800 400"/>')).toMatchObject({ width: 800, height: 400 })
    expect(read('<svg viewBox="0,0,170,210" height="105"/>')).toMatchObject({
      width: 85,
      height: 105,
    })
    expect(read('<svg width="50%"/>')).toMatchObject({ width: 300, height: 150 })
    // With no viewBox of its own, one is given, so the image scales in a narrow column.
    expect(svgOf('<svg width="40" height="20"/>')).toContain('viewBox="0 0 40 20"')
  })

  test("its title is its caption; XML's references in text are read, and only those", () => {
    const reading = read('<svg><title>Fuse &amp; box</title><text>&#x41;&lt;&#176;</text></svg>')
    expect(reading).toMatchObject({ done: true, title: 'Fuse & box' })
    expect(svgOf('<svg><text>&#x41;&lt;&#176;&#0;</text></svg>')).toContain(
      '<text>A&lt;°\ufffd</text>',
    )
    // An HTML name is not XML's: it stays the text it is.
    expect(svgOf('<svg><text>&deg;</text></svg>')).toContain('<text>&amp;deg;</text>')
  })

  test('currentColor and the font come from the theme, light and dark, unless the picture sets them', () => {
    const svg = svgOf('<svg/>')
    expect(svg).toContain('svg{color:#111111;font-family:system-ui;}')
    expect(svg).toContain('@media (prefers-color-scheme:dark){svg{color:#eeeeee}}')
    expect(svgOf('<svg font-family="serif"/>')).not.toContain('font-family:system-ui')
    expect(svgOf('<svg color="red" font-family="serif"/>')).not.toContain('<style>')
  })

  test('gradients, clips and a <use> of the picture itself', () => {
    const svg = drawn(
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><clipPath id="c"><rect width="5" height="5"/></clipPath></defs><rect id="r" fill="url(#g)" clip-path="url(\'#c\')"/><use xlink:href="#r" x="5"/></svg>',
    )
    expect(svg).toContain('<linearGradient id="g"><stop offset="0" stop-color="#fff"></stop>')
    expect(svg).toContain('fill="url(#g)" clip-path="url(\'#c\')"')
    expect(svg).toContain('<use href="#r" x="5"></use>')
  })
})

describe('what a picture never keeps', () => {
  test('script, foreignObject, style, links, images, animation: with all they hold', () => {
    const svg = drawn(
      '<svg><script>alert(1)</script><foreignObject><div>x</div></foreignObject><style>rect{fill:url(http://x)}</style><a href="https://x"><rect/></a><image href="https://x/y.png"/><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onclick"/><rect width="1"/></svg>',
    )
    expect(svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150"><rect width="1"></rect></svg>',
    )
  })

  test('event handlers, style, classes and attributes nobody listed', () => {
    const svg = drawn(
      '<svg onload="alert(1)" style="background:url(http://x)" class="a" data-x="1"><rect onclick="x" ONMOUSEOVER="x" style="fill:red" requiredExtensions="x" fill="red"/></svg>',
    )
    expect(svg).not.toMatch(/on\w+=|style=|class=|data-|requiredExtensions/i)
    expect(svg).toContain('<rect fill="red">')
  })

  test('a reference to anything but the picture itself', () => {
    const svg = drawn(
      '<svg><use href="https://x/s.svg#a"/><use xlink:href="data:image/svg+xml,x"/><use/><linearGradient id="g" href="http://x#g"/><rect fill="url(http://x/a.svg#g)" stroke="url(#g) url(//x)" mask="u\\72l(http://x)" filter="url(#f)"/></svg>',
    )
    expect(svg).not.toContain('<use')
    expect(svg).not.toMatch(/\/\/x|data:/)
    expect(svg).not.toContain('\\')
    expect(svg).toContain('<linearGradient id="g"></linearGradient><rect></rect>')
  })

  test('a DOCTYPE, an entity of its own, a CDATA section: no picture at all', () => {
    expect(read('<!DOCTYPE svg [<!ENTITY a "b">]><svg>&a;</svg>')).toBeNull()
    expect(read('<svg><!ENTITY a "b"></svg>')).toBeNull()
    expect(read('<svg><text><![CDATA[<script>]]></text></svg>')).toBeNull()
    // A name the text does not define is text, never markup.
    expect(svgOf('<svg><text>&evil;</text></svg>')).toContain('<text>&amp;evil;</text>')
  })

  test('what is not one well-formed SVG is code', () => {
    for (const source of [
      'hello',
      '<div/>',
      '<svgx/>',
      '<svg><rect></svg>',
      '<svg><rect x=1/></svg>',
      '<svg><rect x="<"/></svg>',
      '<svg/><svg/>',
      '<svg></svg>trailing',
      '<svg><script>if (a<b) x()</script></svg>',
    ])
      expect(read(source), source).toBeNull()
    expect(read(`<svg>${' '.repeat(PICTURE_MAX_SOURCE)}</svg>`)).toBeNull()
  })

  test('random markup comes out as listed elements and attributes only', () => {
    const random = seeded(18)
    const pieces = [
      '<rect x="1" fill="red">',
      '</rect>',
      '<script>',
      '</script>',
      '<a href="javascript:x">',
      '</a>',
      '<g onclick="x" style="y">',
      '</g>',
      '<use href="http://x"/>',
      '<text>&lt;script&gt;</text>',
      '<image href="x"/>',
      '<foreignObject>',
      '</foreignObject>',
      '<path d="M0 0" fill="url(http://x)"/>',
      '<!-- c -->',
      'text',
    ]
    for (let run = 0; run < 400; run++) {
      let source = '<svg>'
      for (let index = random.int(0, 12); index > 0; index--) source += random.pick(pieces)
      const reading = read(`${source}</svg>`)
      if (reading === null || !reading.done) continue
      const svg = reading.svg.replace(/<style>[^<]*<\/style>/, '')
      for (const [, name] of svg.matchAll(/<\/?([\w:-]+)/g))
        expect(['svg', 'g', 'rect', 'path', 'text']).toContain(name!)
      expect(svg).not.toMatch(/\son\w+=|style=|href=|url\(h|<script|javascript/)
    }
  })
})

describe('how much a picture may ask for', () => {
  const uses = (count: number, id: string) => `<use href="#${id}"/>`.repeat(count)

  test('copies of copies are code: ten of ten of ten asks for a thousand shapes', () => {
    const groups = `<g id="a"><rect width="1"/></g><g id="b">${uses(10, 'a')}</g>`
    expect(read(`<svg>${groups}<g id="c">${uses(10, 'b')}</g></svg>`)).toBeNull()
    // Wherever the copied group stands, and however deep in it the copy is.
    expect(read(`<svg>${uses(10, 'b')}<g id="b"><g>${uses(10, 'a')}</g></g></svg>`)).toBeNull()
    expect(read(`<svg id="s">${uses(1, 's')}</svg>`)).toBeNull()
  })

  test('a marker used again and again is a picture, up to a hundred times', () => {
    const marker = '<defs><g id="m"><circle r="2"/></g></defs>'
    const picture = (count: number) => `<svg>${marker}<g id="legend">${uses(count, 'm')}</g></svg>`
    expect(read(picture(100))?.done).toBe(true)
    expect(read(picture(101))).toBeNull()
  })

  /** Six levels, each element of one drawn through the whole level before it. */
  const levels = (level: (i: number) => string) =>
    Array.from({ length: 6 }, (_, i) => level(i + 1)).join('')
  const shape = '<rect width="190" height="190"/>'

  test.each([
    ['mask', 'mask'],
    ['clipPath', 'clip-path'],
  ])('a <%s> of shapes that carry one multiplies as copies do', (tag, attribute) => {
    const carried = (i: number) => `<rect width="9" ${attribute}="url( '#m${i}' )"/>`
    const nested = levels((i) => `<${tag} id="m${i}">${carried(i - 1).repeat(10)}</${tag}>`)
    expect(read(`<svg><${tag} id="m0">${shape}</${tag}>${nested}${carried(6)}</svg>`)).toBeNull()
    expect(read(`<svg><${tag} id="m0">${carried(0)}</${tag}></svg>`)).toBeNull()
  })

  test('copies behind a mask are counted too, and every layer of a mask', () => {
    const masked = (i: number, url: string) =>
      `<mask id="m${i}">${uses(10, `g${i - 1}`)}</mask><g id="g${i}"><rect mask="${url}"/></g>`
    const hidden = levels((i) => masked(i, `url(#m${i})`))
    expect(read(`<svg><g id="g0">${shape}</g>${hidden}${uses(1, 'g6')}</svg>`)).toBeNull()
    const layers = Array.from({ length: 101 }, () => 'url(#m)').join()
    expect(read(`<svg><mask id="m">${shape}</mask><rect mask="${layers}"/></svg>`)).toBeNull()
  })

  test('a few levels that stay under a hundred drawings are a picture', () => {
    const clip = `<clipPath id="c">${shape}</clipPath>`
    const wheel = '<g id="wheel"><circle r="9" clip-path="url(#c)"/></g>'
    const cart = `<g id="cart">${uses(2, 'wheel')}</g>`
    expect(read(`<svg>${clip}${wheel}${cart}${uses(5, 'cart')}</svg>`)?.done).toBe(true)
  })
})

describe('a picture still being written', () => {
  test('every beginning of a picture is one not finished, sized once its root tag is whole', () => {
    for (let end = 0; end < SAMPLE.length; end++) {
      const reading = read(SAMPLE.slice(0, end))
      expect(reading?.done, SAMPLE.slice(0, end)).toBe(false)
      if (end > SAMPLE.indexOf('>')) expect(reading).toMatchObject({ width: 116, height: 143 })
    }
    expect(read(SAMPLE)?.done).toBe(true)
  })

  test('an XML declaration and comments before it are a beginning too', () => {
    const source = '<?xml version="1.0"?>\n<!-- a figure -->\n' + SAMPLE
    for (let end = 0; end < source.length; end++)
      expect(read(source.slice(0, end))?.done, source.slice(0, end)).toBe(false)
    expect(read(source)?.done).toBe(true)
  })
})
