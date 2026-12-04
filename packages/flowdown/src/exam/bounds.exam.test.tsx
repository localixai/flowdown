/**
 * Exam (protected). Any text is a document: a reply of widgets, however it is cut or nested,
 * draws on a page and in a terminal without a throw and in bounded time.
 */
import { describe, expect, test } from 'bun:test'
import { fuzzTexts } from '../../test/exam/docs'
import { drawPage, drawTerminal } from '../../test/exam/draw'
import { parse } from '../engine'
import { widgets } from '../widgets'

const extensions = [widgets()]

describe('bounds', () => {
  test('bounds: any text of widget pieces parses and draws, without a throw, in time', () => {
    const slow: string[] = []
    for (const text of fuzzTexts(0x5eed, 300)) {
      const started = performance.now()
      parse(text, { extensions })
      drawPage(text, { extensions })
      drawPage(text, { extensions, streaming: true })
      drawTerminal(text, { extensions })
      drawTerminal(text, { extensions, streaming: true })
      const ms = performance.now() - started
      if (ms > 2000) slow.push(`${Math.round(ms)} ms: ${JSON.stringify(text.slice(0, 120))}`)
    }
    expect(slow).toEqual([])
  })

  test('bounds: components nested deep parse and draw in time', () => {
    for (const text of [
      '<card>\n'.repeat(5000),
      '{#if a}\n'.repeat(5000),
      '<row><card>'.repeat(3000),
      `${'<badge>'.repeat(3000)}x${'</badge>'.repeat(3000)}`,
      `<card>\n${'[a]{.blue} '.repeat(20000)}\n</card>\n`,
    ]) {
      const started = performance.now()
      parse(text, { extensions })
      drawPage(text, { extensions })
      drawTerminal(text, { extensions })
      expect(performance.now() - started, text.slice(0, 40)).toBeLessThan(5000)
    }
  })
})
