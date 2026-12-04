/**
 * A ```svg fence on the web targets: code unless the page asks for pictures, then the same figure
 * from React, the HTML text and the DOM; at every prefix of a stream what one parse of that prefix
 * draws, a quiet box while the fence is written and never its source.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { comparable } from '../../test/compare'
import { registerDom } from '../../test/dom'
import { closePartialMarkdown } from '../core/heal'
import { flowdownDialect } from '../core/remark-answer-blocks'
import { mount } from '../dom'
import { defaultUrlTransform } from '../engine/url'
import { Markdown } from '../index'
import { pictures } from '../pictures'
import { buildComponents, draw } from '../react/markdown'
import { renderToHtml } from './index'

const FIGURE = [
  '<svg viewBox="0 0 170 210" width="116px" fill="currentColor">',
  '<title>Where it hurts</title>',
  '<path d="M66 12 L66 30 Q55 37 31 43Z" fill="#c6a792" fill-opacity=".35" onclick="x()"/>',
  '<path d="M85 49 L59 64 L62 108 L85 91Z" fill="#dc5353" fill-opacity=".85"/>',
  '<text x="85" y="207" font-size="10" text-anchor="middle">Back view</text>',
  '</svg>',
].join('\n')

const REPLY = `Here is where it is.\n\n\`\`\`svg\n${FIGURE}\n\`\`\`\n\n**The lower back**\n\nThe muscles on either side of the spine.\n\n\`\`\`ts\nconst a = 1\n\`\`\`\n`

/** As a server draws it: the pictures entry given, so they are in the first render. */
const react = (markdown: string, streaming = false, on = true) =>
  comparable(
    renderToStaticMarkup(
      <Markdown pictures={on ? pictures : false} streaming={streaming}>
        {markdown}
      </Markdown>,
    ),
  )

const options = { ...buildComponents(undefined, pictures), pictures: true }

/** The document as one parse draws it: what a block-by-block render must match. */
const whole = (markdown: string, streaming: boolean) =>
  comparable(
    renderToStaticMarkup(
      <div
        className="flowdown"
        data-streaming={streaming || undefined}
        data-caret={streaming || undefined}
      >
        {draw(streaming ? closePartialMarkdown(markdown) : markdown, 0, null, {
          ...options,
          extensions: [flowdownDialect],
          urlTransform: defaultUrlTransform,
          ownCode: false,
          ownTable: false,
          ownList: false,
        })}
      </div>,
    ),
  )

/** The SVG a page's `<img>` shows, read back from its data URL. */
const shown = (page: string): string[] =>
  [...page.matchAll(/src="data:image\/svg\+xml;charset=utf-8,([^"]*)"/g)].map((hit) =>
    decodeURIComponent(hit[1]!.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&')),
  )

describe('a ```svg fence', () => {
  test('is code where the page did not ask for pictures', () => {
    for (const page of [react(REPLY, false, false), renderToHtml(REPLY)]) {
      expect(page).toContain('<code class="language-svg">')
      expect(page).not.toContain('fd-picture')
    }
  })

  test('is a picture beside the text after it, the same from React and as HTML text', () => {
    const page = react(REPLY)
    expect(comparable(renderToHtml(REPLY, { pictures }))).toBe(page)
    expect(page).toContain('<figure class="fd-picture" data-place="side">')
    expect(page).toContain('width="116" height="143"/>')
    expect(page).toContain('<figcaption class="fd-picture-caption">Where it hurts</figcaption>')
    expect(page).not.toContain('language-svg')
    const [svg] = shown(page)
    expect(svg).toContain('<text x="85" y="207" font-size="10" text-anchor="middle">Back view')
    expect(svg).not.toContain('onclick')
  })

  test('a wide picture is a block; one that is not SVG stays code', () => {
    const wide = react('```svg\n<svg viewBox="0 0 640 200"><rect width="9"/></svg>\n```')
    expect(wide).toContain('data-place="block"')
    expect(react('```svg\n<svg><script>x</svg>\n```')).toContain('language-svg')
  })

  test('at every prefix of a stream, what one parse of the prefix draws, and never its source', () => {
    const failures: string[] = []
    for (let end = 1; end <= REPLY.length; end++) {
      const prefix = REPLY.slice(0, end)
      const page = react(prefix, true)
      if (page !== whole(prefix, true)) failures.push(`one parse: ${JSON.stringify(prefix)}`)
      if (page !== comparable(renderToHtml(prefix, { pictures, streaming: true })))
        failures.push(`static: ${JSON.stringify(prefix)}`)
      if (page.includes('language-svg') || page.includes('&lt;svg'))
        failures.push(`source shown: ${JSON.stringify(prefix)}`)
    }
    expect(failures.slice(0, 5)).toEqual([])
  })

  test('with `pictures` alone, nothing stands in its place until the entry is fetched', () => {
    // A server render runs no effect, so the entry is never fetched: neither source nor box.
    const page = renderToStaticMarkup(<Markdown pictures>{REPLY}</Markdown>)
    expect(page).not.toContain('language-svg')
    expect(page).not.toContain('fd-picture')
    expect(page).toContain('<strong>The lower back</strong>')
  })

  test('while the fence is written, a box of the picture size holds its place', () => {
    const open = REPLY.slice(0, REPLY.indexOf('<path'))
    const page = react(open, true)
    expect(page).toContain('data-state="drawing"')
    expect(page).toContain('width="116" height="143"/>')
    expect(shown(page)).toEqual([
      '<svg xmlns="http://www.w3.org/2000/svg" width="116" height="143"/>',
    ])
  })
})

describe('the DOM target', () => {
  let teardown: () => Promise<void>
  beforeAll(() => {
    teardown = registerDom()
  })
  afterAll(() => teardown())

  test('draws the box, then the picture, in the same image element', () => {
    const target = document.body.appendChild(document.createElement('div'))
    const mounted = mount(target, { pictures })
    mounted.update(REPLY.slice(0, REPLY.indexOf('<path')), { streaming: true })
    const box = mounted.element.querySelector('img.fd-picture-image')
    expect(box?.getAttribute('width')).toBe('116')
    mounted.update(REPLY)
    const image = mounted.element.querySelector('img.fd-picture-image')
    expect(image?.getAttribute('src')).toContain(encodeURIComponent('Back view'))
    expect(mounted.element.querySelector('figure.fd-picture')?.hasAttribute('data-state')).toBe(
      false,
    )
    expect(mounted.element.querySelector('pre code.language-svg')).toBeNull()
    mounted.destroy()
  })
})
