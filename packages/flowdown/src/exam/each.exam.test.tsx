/**
 * Exam (protected). `{#each}` draws a bounded number of items, one at most 1,000 and a reply at
 * most 10,000 in all (`src/widgets/CONTRACT.md`, "Limits"), on a page and in a terminal.
 */
import { describe, expect, test } from 'bun:test'
import { drawPage, drawTerminal } from '../../test/exam/draw'
import { widgets } from '../widgets'

const extensions = [widgets()]

const count = (text: string, part: string) => text.split(part).length - 1

describe('bounds', () => {
  test('bounds: one {#each} draws at most 1,000 items, and short lists whole', () => {
    const many = drawPage('{#each range(0, 5000) as k}\n<badge>item</badge>\n{/each}\n', {
      extensions,
    })
    const drawnMany = count(many, '>item<')
    expect(drawnMany).toBeGreaterThanOrEqual(100)
    expect(drawnMany).toBeLessThanOrEqual(1000)
    const few = drawPage('{#each range(0, 80) as k}\n<badge>item</badge>\n{/each}\n', {
      extensions,
    })
    expect(count(few, '>item<')).toBe(80)
  })

  test('bounds: nested {#each} draw at most 10,000 items in all, on a page and in a terminal', () => {
    const reply = [
      '{#each range(0, 30) as a}',
      '{#each range(0, 30) as b}',
      '{#each range(0, 30) as c}',
      '<badge>item</badge>',
      '{/each}',
      '{/each}',
      '{/each}',
      '',
    ].join('\n')
    const started = performance.now()
    const page = drawPage(reply, { extensions })
    expect(count(page, '>item<')).toBeLessThanOrEqual(10_000)
    const terminal = drawTerminal(reply, { extensions }).text
    expect(count(terminal, 'item')).toBeLessThanOrEqual(10_000)
    expect(performance.now() - started).toBeLessThan(10_000)
  })

  test('bounds: a {#each} over a list a value builds stays bounded too', () => {
    const reply = [
      '<let rows={range(0, 120).map(i => ({ n: i }))} />',
      '{#each rows as r}',
      '{#each rows as s}',
      '<badge>item</badge>',
      '{/each}',
      '{/each}',
      '',
    ].join('\n')
    const started = performance.now()
    expect(count(drawPage(reply, { extensions }), '>item<')).toBeLessThanOrEqual(10_000)
    expect(performance.now() - started).toBeLessThan(10_000)
  })
})
