/**
 * The page's download is measured once, by `bun run size`; every text that states it says that
 * figure, to a whole kilobyte.
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import sizes from '../../../bench/results/size.json'

/** Where flowdown's own download is told, and the words around the figure there. */
const TOLD: Array<[file: string, words: RegExp]> = [
  ['README.md', /· (\d+) KB gzipped/],
  ['README.md', /flowdown [\d.]+ s, (\d+) KB/],
  ['bench/results/charts/speed.svg', /class="ours"[^>]*>(\d+) KB</],
  ['docs/introduction.md', /(\d+) KB gzipped/],
  ['docs/comparison.md', /one package of (\d+) KB/],
  ['packages/flowdown/package.json', /(\d+) KB gzipped/],
  ['site/content/landing.ts', /(\d+) KB, no dependencies/],
  ['site/content/site.ts', /no dependencies, (\d+) KB/],
  // The link preview: the words of its picture, and what is said of it.
  ['site/public/og-card.html', /(\d+) KB<\/span> gzipped/],
  ['site/content/site.ts', /figures: (\d+) KB gzipped/],
]

const measured = String(Math.round(sizes.flowdown.atOnce))

for (const [file, words] of TOLD)
  test(`${file} says the download as measured: ${words.source}`, () => {
    const text = readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8')
    expect(text.match(words)?.[1]).toBe(measured)
  })
