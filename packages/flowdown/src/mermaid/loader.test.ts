import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { toSVG } from '@localix-ai/diagram'
import { builtInDiagrams } from './loader'
import type { MermaidEngine } from './renderer'

const drawn = async (source: string): Promise<string> =>
  (await ((await builtInDiagrams()) as MermaidEngine).render('id', source)).svg

test("a built-in diagram's series are the page's `--fd-chart-…`, and its own colours without them", async () => {
  const slices = Array.from({ length: 10 }, (_, at) => `"${at}" : ${at + 1}`).join('\n')
  const pie = await drawn(`pie\n${slices}`)
  expect(pie).toContain('class="fd-diagram-c0" fill="var(--fd-chart-1, #3e63dd)"')
  expect(pie).toContain('class="fd-diagram-c7" fill="var(--fd-chart-8, #d6409f)"')
  // Eight tokens, ten colours: the ninth slice takes the first token again.
  expect(pie).toContain('class="fd-diagram-c8" fill="var(--fd-chart-1, #12a594)"')
  const chart = await drawn('xychart-beta\nx-axis [Jan, Feb]\nbar [10, 20]\nline [12, 18]')
  expect(chart).toContain('var(--fd-chart-1, #0090ff)')
  expect(chart).toContain('var(--fd-chart-2, #8e4ec6)')
  // What is critical is red whatever the series are.
  const gantt = await drawn('gantt\ndateFormat YYYY-MM-DD\nTask :crit, a, 2026-01-01, 2d')
  expect(gantt).toContain('"#e5484d"')
  for (const source of [`pie\n${slices}`, 'gitGraph\ncommit\nbranch a\ncommit'])
    expect((await drawn(source)).replace(/var\(--fd-chart-\d, (#\w+)\)/g, '$1')).toBe(
      toSVG(source, { columns: 120 })!,
    )
})

test('no style sheet of ours sets a series colour: a drawing keeps its own until a page does', () => {
  for (const name of ['tokens', 'markdown', 'forms', 'code', 'diagram', 'picture'])
    expect(readFileSync(new URL(`../../styles/${name}.css`, import.meta.url), 'utf8')).not.toMatch(
      /--fd-chart-\d+\s*:/,
    )
})
