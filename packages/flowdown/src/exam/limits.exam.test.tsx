/**
 * Exam (protected). Limits (`src/widgets/CONTRACT.md`, "Limits"): an expression is bounded in
 * steps, depth and size and reaches nothing of the program it runs in; unknown tags stay sanitized
 * HTML; a component's attributes put nothing of the reply's own on the page.
 */
import { describe, expect, test } from 'bun:test'
import { drawPage, drawTerminal } from '../../test/exam/draw'
import { evaluate, ExprError, parseExpr, widgets, type Value } from '../widgets'

const nothing = () => undefined

/** How an expression ends: its value, or the error it throws, and how long it took. */
function run(source: string): { value?: Value; error?: unknown; ms: number } {
  const started = performance.now()
  try {
    const value = evaluate(parseExpr(source), nothing)
    return { value, ms: performance.now() - started }
  } catch (error) {
    return { error, ms: performance.now() - started }
  }
}

/** It ends with an `ExprError`, within a second. */
function refused(source: string) {
  const result = run(source)
  expect(result.error, source).toBeInstanceOf(ExprError)
  expect(result.ms, source).toBeLessThan(1000)
}

describe('limits', () => {
  test('limits: fuel ends a loop of loops', () => {
    refused('range(10000).map(x => range(10000).map(y => x * y))')
    refused('range(10000).reduce((a, x) => a + range(1000).filter(y => y > x).length, 0)')
  })

  test('limits: an expression nested too deep is refused', () => {
    refused(`${'('.repeat(1500)}1${')'.repeat(1500)}`)
    refused(`${'['.repeat(1500)}${']'.repeat(1500)}`)
    refused(`${'-'.repeat(3000)}1`)
    refused(`${'a ? '.repeat(800)}1${' : 2'.repeat(800)}`)
  })

  test('limits: a text cannot grow past its bound', () => {
    refused('range(40).reduce(a => a + a, "x")')
    refused('range(40).reduce(a => `${a}${a}`, "x")')
    refused('"ab".padStart(5000000)')
    refused('range(9000).join("0123456789abcdef")')
  })

  test('limits: a list cannot grow past its bound', () => {
    refused('range(0, 1e9)')
    refused('range(9000).concat(range(9000))')
    refused('[...range(9000), ...range(9000)]')
    refused('range(20).reduce(a => [...a, ...a], [1])')
    refused('"x".padStart(9000).split("").concat("x".padStart(9000).split(""))')
  })

  test('limits: no expression reaches a global, a constructor or a prototype', () => {
    for (const source of [
      'globalThis',
      'window',
      'process',
      'Bun',
      'constructor',
      '"".constructor',
      '"".constructor.constructor("return 1")()',
      '[].map.constructor("return process")()',
      '(() => 1).constructor',
      '({}).__proto__',
      '({})["__proto__"]',
      '[]["constructor"]',
      '"x"["constructor"]["constructor"]',
      'this',
      'Function("return 1")()',
      'eval("1")',
      'import("node:fs")',
      'require("node:fs")',
      'new Date()',
      'Math.random()',
      'Date.now()',
    ]) {
      const result = run(source)
      const value = result.value
      const harmless =
        result.error instanceof ExprError ||
        (result.error === undefined &&
          (value === null ||
            value === undefined ||
            typeof value === 'number' ||
            typeof value === 'string' ||
            typeof value === 'boolean'))
      expect(harmless, `${source} gave ${String(result.error ?? typeof value)}`).toBe(true)
      expect(typeof value, source).not.toBe('function')
    }
  })

  test('limits: a reply cannot reach the prototypes of the page', () => {
    for (const source of [
      '{...{"__proto__": {"polluted": 1}}}',
      '[1].map(x => ({"__proto__": {"polluted": x}}))',
      'set(__proto__, {"polluted": 1})',
    ])
      run(source)
    const reply = [
      '<state __proto__={{"polluted": 1}} constructor={1} />',
      '<let toString={1} />',
      '<card>',
      '{({"__proto__": {"polluted": 2}}).polluted}',
      '</card>',
      '',
    ].join('\n')
    drawPage(reply)
    drawTerminal(reply)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false)
    expect(typeof ({} as { toString: unknown }).toString).toBe('function')
  })

  test('limits: unknown tags stay sanitized HTML, in a component and out', () => {
    const reply = [
      '<card>',
      '<script>alert(1)</script>',
      '<img src="x" onerror="alert(2)">',
      '<a href="javascript:alert(3)">link</a>',
      '<iframe src="https://example.com"></iframe>',
      '<style>body { display: none }</style>',
      '</card>',
      '',
      '<div onclick="alert(4)">out</div>',
      '',
      'Text <span onmouseover="alert(5)">here</span>.',
      '',
    ].join('\n')
    const markup = drawPage(reply).toLowerCase()
    for (const bad of [
      '<script',
      'onerror',
      'javascript:',
      '<iframe',
      '<style',
      'onclick',
      'onmouseover',
    ])
      expect(markup, bad).not.toContain(bad)
  })

  test("limits: a component's attributes put none of the reply's own markup on the page", () => {
    const reply = [
      '<card onclick="alert(1)" style="position:fixed" class="evil" id="top" dangerouslySetInnerHTML={{__html: "<b>x</b>"}}>',
      'Inside.',
      '</card>',
      '',
      '<button onpress={send("x")} onmouseover="alert(2)" style="color:red">Go</button>',
      '',
    ].join('\n')
    const markup = drawPage(reply)
    for (const bad of [
      'onclick',
      'onmouseover',
      'position:fixed',
      'color:red',
      'class="evil"',
      'id="top"',
      '<b>x</b>',
    ])
      expect(markup, bad).not.toContain(bad)
    expect(markup).toContain('Inside.')
  })

  test('limits: a failing expression leaves one blank, and the reply draws', () => {
    const reply = [
      '<state n={1} />',
      '<card>',
      'A {n.nope.deeper} B {range(1e12).length} C {n + 1} D',
      '</card>',
      '',
    ].join('\n')
    const markup = drawPage(reply, { extensions: [widgets()] })
    expect(markup).toContain('A ')
    expect(markup).toContain(' D')
    expect(markup).toContain('2')
    expect(drawTerminal(reply, { extensions: [widgets()] }).text).toContain('D')
  })
})
