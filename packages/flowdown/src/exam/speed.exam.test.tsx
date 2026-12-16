/**
 * Exam (protected). Speed: a long reply of widgets parses and draws within a few times what a
 * plain reply of the same size costs, and streaming one stays linear: a reply four times longer
 * costs about four times more, not sixteen. What is measured is the processor time this thread
 * spent, not the clock: on a machine busy with other work a long run waits for its turn many
 * times and a short one hardly at all, so by the clock a linear cost looked quadratic and a
 * busy laptop or a shared runner failed. Each figure is the least of several runs, the sides
 * of a comparison taken turn by turn.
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

/** The processor time one call cost this thread, in ms: the collector's threads are not it. */
function timed(body: () => unknown): number {
  const before = process.threadCpuUsage()
  body()
  const spent = process.threadCpuUsage(before)
  return (spent.user + spent.system) / 1000
}

/** The least of `runs` calls of each body, in ms, taken turn by turn after one warm call each. */
function fastest(runs: number, ...bodies: (() => unknown)[]): number[] {
  for (const body of bodies) body()
  const best = bodies.map(() => Infinity)
  for (let n = 0; n < runs; n++)
    for (const [at, body] of bodies.entries()) best[at] = Math.min(best[at]!, timed(body))
  return best
}

/** A busy machine makes every run slow by the clock; the figures are ratios, not seconds. */
const PATIENCE = 60_000

/** Runs of a streamed reply; a single parse or draw is cheaper and gets more. */
const RUNS = 5

const SIZE = 80_000
const widgetText = widgetReply(SIZE)
const plainText = plainReply(SIZE)

/** Streams `text` in pieces of `piece` characters, as `update` takes each: the total time. */
function streamed(text: string, piece: number, update: (prefix: string) => unknown): void {
  for (let end = piece; end < text.length + piece; end += piece)
    update(text.slice(0, Math.min(end, text.length)))
}

/** The document cut into blocks, each block that changed read again: what a page does per token. */
const documentStream = (text: string, piece: number) => () => {
  const doc = createDocument()
  const seen = new WeakSet<object>()
  streamed(text, piece, (prefix) => {
    for (const block of doc.update(prefix, { streaming: true }).blocks) {
      if (seen.has(block)) continue
      seen.add(block)
      parse(block.source, { extensions })
    }
  })
}

const terminalStream = (text: string, piece: number) => () => {
  const ui = createWidgetTerminal()
  const view = createTerminalView({ width: 80, extensions, components: ui.components })
  streamed(text, piece, (prefix) => ui.frame(() => view.render(prefix, { streaming: true })))
}

const exponent = (short: number, long: number) => Math.log(long / short) / Math.log(4)

describe('speed', () => {
  test('speed: the replies measured are about 80 KB each', () => {
    expect(widgetText.length).toBeGreaterThan(70_000)
    expect(widgetText.length).toBeLessThan(100_000)
    expect(Math.abs(plainText.length - widgetText.length)).toBeLessThan(5_000)
  })

  test(
    'speed: an 80 KB reply of widgets parses within 4x a plain one',
    () => {
      const [widgetMs, plainMs] = fastest(
        RUNS * 8,
        () => parse(widgetText, { extensions }),
        () => parse(plainText, { extensions }),
      )
      expect(widgetMs! / plainMs!).toBeLessThan(4)
    },
    PATIENCE,
  )

  test(
    'speed: an 80 KB reply of widgets draws on a page within 5x a plain one',
    () => {
      const [widgetMs, plainMs] = fastest(
        RUNS * 3,
        () => drawPage(widgetText, { extensions }),
        () => drawPage(plainText, { extensions }),
      )
      expect(widgetMs! / plainMs!).toBeLessThan(5)
    },
    PATIENCE,
  )

  test(
    'speed: an 80 KB reply of widgets draws in a terminal within 5x a plain one',
    () => {
      const [widgetMs, plainMs] = fastest(
        RUNS * 3,
        () => drawTerminal(widgetText, { extensions }),
        () => drawTerminal(plainText, { extensions }),
      )
      expect(widgetMs! / plainMs!).toBeLessThan(5)
    },
    PATIENCE,
  )

  test(
    'speed: streaming a reply of widgets block by block stays linear',
    () => {
      const [short, long] = fastest(
        RUNS,
        documentStream(widgetReply(8_000), 24),
        documentStream(widgetReply(32_000), 24),
      )
      expect(exponent(short!, long!)).toBeLessThan(1.3)
    },
    PATIENCE,
  )

  test(
    'speed: streaming a reply of widgets into a terminal grows as a plain one does',
    () => {
      // A terminal draws its rows whole on every frame: plain Markdown streams there at an
      // exponent near 1.4 too. Widgets may not add more than a little to it.
      const [plainShort, plainLong, widgetShort, widgetLong] = fastest(
        RUNS,
        terminalStream(plainReply(8_000), 24),
        terminalStream(plainReply(32_000), 24),
        terminalStream(widgetReply(8_000), 24),
        terminalStream(widgetReply(32_000), 24),
      )
      const plain = exponent(plainShort!, plainLong!)
      const widget = exponent(widgetShort!, widgetLong!)
      expect(widget).toBeLessThan(Math.max(1.5, plain + 0.2))
    },
    PATIENCE,
  )

  test(
    'speed: streaming a reply of widgets into a terminal costs within 5x a plain one',
    () => {
      const [widgetMs, plainMs] = fastest(
        RUNS,
        terminalStream(widgetReply(16_000), 24),
        terminalStream(plainReply(16_000), 24),
      )
      expect(widgetMs! / plainMs!).toBeLessThan(5)
    },
    PATIENCE,
  )
})
