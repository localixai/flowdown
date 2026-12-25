import { describe, expect, test } from 'bun:test'
import { evaluate, show } from './evaluate'
import type { Value } from './value'
import { ExprError, parseExpr } from './parse'

const run = (source: string): Value => evaluate(parseExpr(source), () => undefined)

/** A list of fifty texts of nearly the limit each: cheap to make, huge to join. */
const HUGE = 'range(50).map(x => "".padStart(99999))'

describe('a value as text', () => {
  test('a list reads as its items, a record as JSON', () => {
    expect(show([1.1, 'a', [2, 3], { x: 1 }])).toBe('1.1, a, 2, 3, {"x":1}')
    const record = { a: [1, 'x', { b: null }], c: 'q"' }
    expect(show(record)).toBe(JSON.stringify(record))
    expect(show(0.1 + 0.2)).toBe('0.3')
  })

  test('a page shows at most the limit, whatever the value holds', () => {
    expect(show(run(HUGE)).length).toBe(100_000)
    expect(show({ list: run(HUGE) }).length).toBe(100_000)
  })

  test.each([
    `String(${HUGE})`,
    `\`\${${HUGE}}\``,
    `${HUGE}.join("")`,
    `${HUGE} + ""`,
    `send(${HUGE})`,
    '"ab".padStart(1e9)',
    '"".padStart(99999).replace("", "x")',
  ])('an expression that makes a text past the limit fails: %s', (source) => {
    expect(() => run(source)).toThrow(ExprError)
  })
})

describe('work costs fuel', () => {
  test.each([
    'range(0, 9999).map(x => range(0, 9999).join(","))',
    'range(0, 9999).map(x => range(0, 9999).includes(-1))',
    'range(0, 9999).map(x => range(0, 9999).slice(0).length)',
    'range(0, 9999).map(x => sum(range(0, 9999)))',
    'range(0, 9999).reduce((a, x) => [...a, x], [])',
    'range(0, 9999).map(x => "".padStart(99999).toUpperCase().length)',
    // A count that is no number spends nothing, and gives no fuel for nothing either.
    '[range("x")].map(z => range(9999).map(a => range(9999).map(b => b).length).length)',
    // A step too small to move the number.
    'range(1e17, 1e17 + 100)',
    // A text read as a number, by name and inside a list.
    '["".padStart(100000, "1")].map(s => range(9999).map(i => +s).length)',
    '[["".padStart(100000, "1")]].map(l => range(9999).map(i => +l).length)',
    '[["".padStart(100000, "1")]].map(l => range(9999).map(i => sum(l)).length)',
    // A text held many times over: the crate copies it each time.
    '["".padStart(100000, "1")].map(s => range(9999).map(i => [s, s, s, s, s]).length)',
    '["".padStart(100000, "1")].map(s => range(9999).map(i => () => i).length)',
  ])('a builtin that walks a list or a text pays for it: %s', (source) => {
    const started = performance.now()
    expect(() => run(source)).toThrow(ExprError)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('a list is read as a number without being written out', () => {
    const wide = `[range(10000)].map(l => [${Array(19).fill('l').join()}])`
    const started = performance.now()
    expect(run(`${wide}.map(l => range(9999).map(i => +l).length)`)).toEqual([9999])
    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('ordinary work is far from the bound', () => {
    expect(run('range(0, 1000).filter(x => x % 2).map(x => x * 2).join(",").length')).toBe(2222)
    expect(run('sum(range(0, 10000))')).toBe(49_995_000)
  })
})
