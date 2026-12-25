import { expect, test } from 'bun:test'
import { mathSyntax } from './math-syntax'
import { looksLikeFormula } from './math-brackets'
import { parse, toHtml } from '../engine'

/** The Rust crate tells the same texts apart (`src/formula_tests.rs`). */
test('what brackets hold is a formula by its look', () => {
  for (const tex of [
    'x',
    '2n',
    'a, b',
    'f(x)',
    'x = y',
    '\\alpha',
    '95\\%',
    'kx + b',
    '\\int f dx dy',
    'n \\text{ is even or odd}',
  ])
    expect(looksLikeFormula(tex, false), tex).toBe(true)
  for (const tex of [
    '',
    ' ',
    'optional',
    'see below',
    'rate = price times quantity',
    'note\\_that',
    '\\*',
    '`x`',
  ])
    expect(looksLikeFormula(tex, false), tex).toBe(false)
  expect(looksLikeFormula('x^2', true)).toBe(true)
  for (const tex of ['1', 'x', 'link']) expect(looksLikeFormula(tex, true), tex).toBe(false)
})

test('LaTeX brackets are escapes where formulas are not read', () => {
  expect(toHtml(parse('\\(x\\)\n\n\\[ x^2 \\]'))).toBe('<p>(x)</p>\n<p>[ x^2 ]</p>\n')
})

test('a formula ends with its line whatever the line ends with, and says where it is', () => {
  const root = parse('a\r\n\\[\r\nx\r\n= y\r\n\\]\r\nb', { extensions: [mathSyntax] })
  expect(root.children?.map((node) => [node.type, node.value])).toEqual([
    ['paragraph', undefined],
    ['math', 'x\n= y'],
    ['paragraph', undefined],
  ])
  const place = root.children?.[1]?.position
  expect([place?.start.line, place?.start.offset, place?.end.line]).toEqual([2, 3, 5])
})

test('brackets that close nothing are read in time', () => {
  const texts = [
    '\\(a '.repeat(60_000),
    '\\[\n'.repeat(60_000),
    '\\[\nx\n'.repeat(60_000),
    '\\[ a = b\n'.repeat(60_000) + 'x\n\\]',
    `\\[\n${'x\n'.repeat(60_000)}\n\\]`,
    `\\(${'{'.repeat(200_000)}`,
  ]
  const started = performance.now()
  for (const text of texts) parse(text, { extensions: [mathSyntax] })
  expect(performance.now() - started).toBeLessThan(5000)
})
