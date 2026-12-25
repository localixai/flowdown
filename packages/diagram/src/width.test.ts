/** An emoji composed of several characters is one glyph of two columns, in cells and on a page. */
import { expect, test } from 'bun:test'
import { drawDiagram, toSVG } from './index'
import { lineText } from './style'
import { width } from './width'

const COMPOSED = [
  '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}',
  '\u{1f44d}\u{1f3fd}',
  '\u2764\ufe0f',
  '1\ufe0f\u20e3',
  '\u{1f1e8}\u{1f1fe}',
]

test.each(COMPOSED)('a box holding %s is as wide as its border', (emoji) => {
  const rows = drawDiagram(`flowchart TD\n  A["${emoji} ok"]`, 40)!.map(lineText)
  expect(width(emoji)).toBe(2)
  expect(rows.join('\n')).toContain(emoji)
  // The same box around a letter that takes two columns by itself.
  const plain = drawDiagram('flowchart TD\n  A["\u6f22 ok"]', 40)!.map(lineText)
  expect(rows).toEqual(plain.map((row) => row.replace('\u6f22', emoji)))
})

test.each(COMPOSED)('a page sets %s where it sets a letter as wide', (emoji) => {
  const source = (word: string) => `flowchart TD\n  A["${word} ok"] --> B["${word}"]`
  expect(toSVG(source(emoji))).toBe(toSVG(source('\u6f22'))!.replaceAll('\u6f22', emoji))
})

test.each(COMPOSED)('an active lifeline is drawn heavy beside %s', (emoji) => {
  const source = (word: string) =>
    `sequenceDiagram\n  A->>+B: go\n  Note left of B: ${word} ok\n  B-->>-A: ${word}`
  const rows = drawDiagram(source(emoji), 60)!.map(lineText)
  const plain = drawDiagram(source('\u6f22'), 60)!.map(lineText)
  expect(rows).toEqual(plain.map((row) => row.replace('\u6f22', emoji)))
})
