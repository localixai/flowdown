/**
 * Exam (protected). Speed: a long reply of widgets parses and draws within a few times what a
 * plain reply of the same size costs, and streaming one stays linear: a reply four times longer
 * costs about four times more, not sixteen. Medians of several runs, bounds with room for a busy
 * laptop.
 */
import { describe, expect, test } from 'bun:test'
import { plainReply, widgetReply } from '../../test/exam/docs'
import { drawPage, drawTerminal } from '../../test/exam/draw'
import { SPEC_CATALOG } from '../../test/exam/catalog'
import { createDocument } from '../document'
import { parse } from '../engine'
import { createTerminalView } from '../tui'
import { widgets } from '../widgets'
import { createWidgetTerminal } from '../widgets-tui'

const extensions = [widgets({ catalog: SPEC_CATALOG })]

/** The median time of `runs` calls, in ms. */
function median(runs: number, body: () => unknown): number {
  const times: number[] = []
  body()
  for (let n = 0; n < runs; n++) {
    const started = performance.now()
    body()
    times.push(performance.now() - started)
  }
  times.sort((a, b) => a - b)
  return times[Math.floor(times.length / 2)]!
}

const SIZE = 80_000
const widgetText = widgetReply(SIZE)
const plainText = plainReply(SIZE)

/** Streams `text` in pieces of `piece` characters, as `update` takes each: the total time. */
function streamed(text: string, piece: number, update: (prefix: string) => unknown): number {
  const started = performance.now()
  for (let end = piece; end < text.length + piece; end += piece)
    update(text.slice(0, Math.min(end, text.length)))
  return performance.now() - started
}

/** The document cut into blocks, each block that changed read again: what a page does per token. */
function documentStream(text: string, piece: number): number {
  return median(3, () => {
    const doc = createDocument()
    const seen = new WeakSet<object>()
    return streamed(text, piece, (prefix) => {
      for (const block of doc.update(prefix, { streaming: true }).blocks) {
        if (seen.has(block)) continue
        seen.add(block)
        parse(block.source, { extensions })
      }
    })
  })
}

function terminalStream(text: string, piece: number): number {
  return median(3, () => {
    const ui = createWidgetTerminal()
    const view = createTerminalView({ width: 80, extensions, components: ui.components })
    return streamed(text, piece, (prefix) =>
      ui.frame(() => view.render(prefix, { streaming: true })),
    )
  })
}

const exponent = (short: number, long: number) => Math.log(long / short) / Math.log(4)

describe('speed', () => {
  test('speed: the replies measured are about 80 KB each', () => {
    expect(widgetText.length).toBeGreaterThan(70_000)
    expect(widgetText.length).toBeLessThan(100_000)
    expect(Math.abs(plainText.length - widgetText.length)).toBeLessThan(5_000)
  })

  test('speed: an 80 KB reply of widgets parses within 4x a plain one', () => {
    const widgetMs = median(7, () => parse(widgetText, { extensions }))
    const plainMs = median(7, () => parse(plainText, { extensions }))
    expect(widgetMs / plainMs).toBeLessThan(4)
  })

  test('speed: an 80 KB reply of widgets draws on a page within 5x a plain one', () => {
    const widgetMs = median(5, () => drawPage(widgetText, { extensions }))
    const plainMs = median(5, () => drawPage(plainText, { extensions }))
    expect(widgetMs / plainMs).toBeLessThan(5)
  })

  test('speed: an 80 KB reply of widgets draws in a terminal within 5x a plain one', () => {
    const widgetMs = median(5, () => drawTerminal(widgetText, { extensions }))
    const plainMs = median(5, () => drawTerminal(plainText, { extensions }))
    expect(widgetMs / plainMs).toBeLessThan(5)
  })

  test('speed: streaming a reply of widgets block by block stays linear', () => {
    const short = documentStream(widgetReply(8_000), 24)
    const long = documentStream(widgetReply(32_000), 24)
    expect(exponent(short, long)).toBeLessThan(1.3)
  })

  test('speed: streaming a reply of widgets into a terminal grows as a plain one does', () => {
    // A terminal draws its rows whole on every frame: plain Markdown streams there at an
    // exponent near 1.4 too. Widgets may not add more than a little to it.
    const plain = exponent(
      terminalStream(plainReply(8_000), 24),
      terminalStream(plainReply(32_000), 24),
    )
    const widget = exponent(
      terminalStream(widgetReply(8_000), 24),
      terminalStream(widgetReply(32_000), 24),
    )
    expect(widget).toBeLessThan(Math.max(1.5, plain + 0.2))
  })

  test('speed: streaming a reply of widgets into a terminal costs within 5x a plain one', () => {
    const widgetMs = terminalStream(widgetReply(16_000), 24)
    const plainMs = terminalStream(plainReply(16_000), 24)
    expect(widgetMs / plainMs).toBeLessThan(5)
  })
})
