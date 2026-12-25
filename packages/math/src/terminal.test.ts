import { describe, expect, test } from 'bun:test'
import { CORPUS } from '../scripts/corpus'
import { toRows, toText } from './index'
import { cells } from './rows'

describe('toText', () => {
  test('writes scripts small where Unicode has them, after ^ and _ where it has not', () => {
    expect(toText('x^2 + y_i')).toBe('x² + yᵢ')
    expect(toText('e^{i\\pi}')).toBe('e^(iπ)')
    expect(toText('a_{\\text{max}}')).toBe('aₘₐₓ')
  })

  test('writes fractions with a slash, bracketing what is more than a term', () => {
    expect(toText('\\frac{1}{2}')).toBe('1/2')
    expect(toText('\\frac{a+b}{2}')).toBe('(a + b)/2')
    expect(toText('\\sqrt{x} + \\sqrt{a+b}')).toBe('√x + √(a + b)')
  })

  test('stands a name apart from any term before it', () => {
    expect(toText('y_i \\log x')).toBe('yᵢ log x')
    expect(toText('x^2 \\sin y')).toBe('x² sin y')
    expect(toText('a + \\log b')).toBe('a + log b')
    expect(toRows('y_i \\log x')).toEqual(['yᵢ log x'])
  })

  test('draws an arrow under words with its head where it points', () => {
    expect(toRows('A \\xrightarrow{f} B')).toEqual(['   f', 'A ──⟶ B'])
    expect(toRows('A \\xleftarrow{f} B')).toEqual(['   f', 'A ⟵── B'])
  })

  test('bars each letter, over the marks it has, twice at most', () => {
    expect(toText('\\overline{ab}')).toBe('a\u0305b\u0305')
    expect(toText('\\overline{\\hat x}')).toBe('x\u0302\u0305')
    for (const levels of [2, 20])
      expect(toText(`${'\\overline{'.repeat(levels)}x${'}'.repeat(levels)}`)).toBe('x\u0305\u0305')
  })

  test('keeps typefaces and signs', () => {
    expect(toText('x \\in \\mathbb{R}')).toBe('x ∈ ℝ')
    expect(toText('-x')).toBe('−x')
    expect(toText('\\hat n')).toBe('n̂')
  })

  test('writes \\middle’s delimiter in a group and with no \\left', () => {
    expect(toText('\\left( {a \\middle| b} \\right)')).toBe('(a|b)')
    expect(toText('P(a \\middle| b)')).toBe('P(a|b)')
  })
})

describe('toRows', () => {
  test('sets a fraction over its rule', () => {
    expect(toRows('\\frac{a+b}{2}')).toEqual(['a + b', '─────', '  2'])
  })

  test('sets a sum’s limits above and below, tightly', () => {
    expect(toRows('\\sum_{i=1}^{n} i')).toEqual([' n', ' ∑  i', 'i=1'])
  })

  test('stands a matrix in brackets as tall as its rows', () => {
    expect(toRows('\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}')).toEqual(['⎛a  b⎞', '⎝c  d⎠'])
  })

  test('runs a brace under what it counts, its label under it', () => {
    expect(toRows('\\underbrace{a+b+c}_{3}')).toEqual(['a + b + c', '╰───┬───╯', '    3'])
  })

  test('writes on one line what has no rows, or does not fit', () => {
    expect(toRows('x^2 + y^2 = r^2')).toEqual(['x² + y² = r²'])
    expect(toRows('\\frac{a}{b}', 0)).toEqual(['a/b'])
  })

  test('writes on one line, and at once, what would take far more cells than it has characters', () => {
    const wide = `\\begin{matrix}${'&'.repeat(9000)}${'\\\\'.repeat(5400)}`
    const tall = `\\begin{matrix}a${'\\\\b'.repeat(3000)}\\end{matrix}`
    for (const tex of [
      wide,
      `${tall}${'x'.repeat(9000)}`,
      `${'x'.repeat(9000)}^{${tall}}`,
      `\\frac{${'x'.repeat(9000)}}{${tall}}`,
      `\\begin{matrix}${'\\\\'.repeat(3000)}${'x'.repeat(9000)}\\end{matrix}`,
    ]) {
      const start = performance.now()
      expect(toRows(tex, 100_000), tex.slice(0, 20)).toHaveLength(1)
      expect(performance.now() - start, tex.slice(0, 20)).toBeLessThan(500)
    }
    // A long matrix that fits is still drawn.
    const rows = toRows(`\\begin{pmatrix}a & b${'\\\\ c & d'.repeat(399)}\\end{pmatrix}`)
    expect(rows).toHaveLength(400)
    expect(rows[1]).toBe('⎜c  d⎟')
  })

  test('keeps every row of every formula, and every prefix, within its columns', () => {
    for (const [, tex] of CORPUS) {
      for (let at = 0; at <= tex.length; at += 3) {
        for (const row of toRows(tex.slice(0, at), 60)) {
          if (cells(row) > 60 && toRows(tex.slice(0, at), 60).length > 1)
            throw new Error(`${tex.slice(0, at)}: ${row}`)
        }
      }
    }
  })
})
