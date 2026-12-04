/**
 * Exam (protected). Streaming replies with widgets: drawn block by block, every prefix is what one
 * parse of it draws (as `src/core/blocks.test.tsx` holds for the dialect), and no prefix shows a
 * half-written tag, marker, value or colour, on a page or in a terminal.
 */
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { REPLIES } from '../../test/exam/docs'
import { drawPage, drawTerminal, leaks, pageLeaks } from '../../test/exam/draw'
import { SPEC_CATALOG } from '../../test/exam/catalog'
import { closePartialMarkdown } from '../core/heal'
import { flowdownDialect } from '../core/remark-answer-blocks'
import { defaultUrlTransform } from '../engine/url'
import { buildComponents, draw, Markdown } from '../react/markdown'
import { widgets } from '../widgets'
import { WidgetsProvider, widgetsComponents } from '../widgets-react'

const extension = widgets({ catalog: SPEC_CATALOG })
const drawn = buildComponents(widgetsComponents)

const sameIds = (markup: string) => markup.replace(/_R_[0-9a-z]+_/g, '_R_')

/** The reply as ONE parse of it draws (healed while it streams). */
function whole(markdown: string, streaming: boolean): string {
  const source = streaming ? closePartialMarkdown(markdown) : markdown
  return sameIds(
    renderToStaticMarkup(
      <WidgetsProvider>
        <div
          className="flowdown"
          data-streaming={streaming || undefined}
          data-caret={streaming || undefined}
        >
          {draw(source, 0, null, {
            ...drawn,
            extensions: [flowdownDialect, extension],
            urlTransform: defaultUrlTransform,
            ownCode: false,
            ownTable: false,
            ownList: false,
          })}
        </div>
      </WidgetsProvider>,
    ),
  )
}

/** The reply as `<Markdown>` draws it, block by block. */
function split(markdown: string, streaming: boolean): string {
  return sameIds(
    renderToStaticMarkup(
      <WidgetsProvider>
        <Markdown streaming={streaming} extensions={[extension]} components={widgetsComponents}>
          {markdown}
        </Markdown>
      </WidgetsProvider>,
    ),
  )
}

/** Every prefix of a reply, a few characters apart, and the whole. */
function* prefixes(markdown: string, step: number): Generator<string> {
  for (let end = 1; end < markdown.length; end += step) yield markdown.slice(0, end)
  yield markdown
}

describe('streaming', () => {
  for (const [name, reply] of Object.entries(REPLIES)) {
    test(`streaming: the ${name} reply, block by block, draws what one parse of it draws`, () => {
      expect(split(reply, false)).toBe(whole(reply, false))
      for (const frame of prefixes(reply, 3))
        expect(split(frame, true), `@${frame.length}`).toBe(whole(frame, true))
    })

    test(`streaming: no prefix of the ${name} reply shows its source on a page`, () => {
      const extensions = [extension]
      const shown: string[] = []
      for (const frame of prefixes(reply, 1)) {
        const leaked = pageLeaks(drawPage(frame, { streaming: true, extensions }))
        if (leaked.length > 0) shown.push(`@${frame.length}: ${leaked.join(' ')}`)
      }
      expect(shown.slice(0, 5)).toEqual([])
    })

    test(`streaming: no prefix of the ${name} reply shows its source in a terminal`, () => {
      const extensions = [extension]
      const shown: string[] = []
      for (const frame of prefixes(reply, 1)) {
        const leaked = leaks(drawTerminal(frame, { streaming: true, extensions }).text)
        if (leaked.length > 0) shown.push(`@${frame.length}: ${leaked.join(' ')}`)
      }
      expect(shown.slice(0, 5)).toEqual([])
    })
  }

  test('streaming: the whole of each reply shows none of its source', () => {
    const extensions = [extension]
    for (const [name, reply] of Object.entries(REPLIES)) {
      expect(pageLeaks(drawPage(reply, { extensions })), name).toEqual([])
      expect(leaks(drawTerminal(reply, { extensions }).text), name).toEqual([])
    }
  })
})
