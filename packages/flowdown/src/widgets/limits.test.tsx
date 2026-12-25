/**
 * What a reply may cost whoever draws it: its `<let>`s, its functions and its presses share one
 * budget and one set of limits (`expr/budget.ts`), through the runtime and on a page. The cases both
 * languages must read alike are in `test/widgets-cases.ts`.
 */
import { describe, expect, test } from 'bun:test'
import { drawPage, drawTerminal } from '../../test/exam/draw'
import { evaluate, parseExpr, show, type Value } from './index'
import { restored } from './expr/value'
import { ReplyFuel } from './expr/budget'
import {
  actionOf,
  applyAction,
  createDeclarations,
  declare,
  scopeOf,
  valueOf,
  type Effect,
  type UiNode,
} from './runtime'

const node = (attributes: Record<string, string>): UiNode => ({
  data: {
    component: {
      name: '',
      attributes: Object.fromEntries(
        Object.entries(attributes).map(([name, expr]) => [name, { expr }]),
      ),
    },
  },
})

/** A list in a list, tens of thousands deep, within the fuel of one expression. */
const DEEP = 'range(4).reduce((b, i) => range(9000).reduce((a, x) => [a], b), 0)'

describe('one budget for all an expression reaches', () => {
  test('names, each read twice by the next, end at once', () => {
    const declared = createDeclarations()
    const scope = scopeOf(new Map([['a0', 1]]), declared)
    for (let i = 1; i <= 24; i++)
      declare(declared, 'let', node({ [`a${i}`]: `a${i - 1} + a${i - 1}` }), scope)
    const started = performance.now()
    expect(show(valueOf('a24', scope))).toBe('')
    expect(performance.now() - started).toBeLessThan(1000)
    // The next expression has a budget of its own.
    expect(valueOf('a10', scope)).toBe(1024)
  })

  test('a function that calls itself leaves its blank, and what stands beside it is drawn', () => {
    const reply = '<let f={() => f()} />\n<card>\nBefore {f()} after {1 + 1}.\n</card>\n'
    expect(drawPage(reply)).toContain('after 2.')
    expect(drawTerminal(reply).text).toContain('after 2.')
  })

  test('a dear value drawn for each item of a loop ends too, and is dear again in the next frame', () => {
    const reply = [
      '<state a0={1} />',
      ...Array.from({ length: 40 }, (_, i) => `<let a${i + 1}={a${i} + a${i}} />`),
      '<card>',
      'Before {1 + 1}.',
      '{#each range(1000) as i}',
      '{a40}',
      '{/each}',
      '</card>',
      '',
    ].join('\n\n')
    for (const draw of [drawPage, (text: string) => drawTerminal(text).text]) {
      const started = performance.now()
      expect(draw(reply)).toContain('Before 2.')
      expect(performance.now() - started).toBeLessThan(4000)
    }
  })

  test('a reply has its fuel back in each frame, and a part of it when drawn again', () => {
    const fuel = new ReplyFuel()
    const scope = scopeOf(new Map(), createDeclarations(), {}, undefined, fuel.meter('a'))
    const dear = 'range(9000).map(v => v + v).length'
    const drawn = () =>
      Array.from({ length: 200 }, () => valueOf(dear, scope)).filter(Boolean).length
    const first = drawn()
    expect(first).toBeGreaterThan(20)
    expect(first).toBeLessThan(200)
    expect(drawn()).toBe(0)
    fuel.forget('a')
    expect(drawn()).toBe(first)
    fuel.reset()
    expect(drawn()).toBe(first)
  })

  test('a value nested without end is a blank, not a page torn down', () => {
    const reply = `<card>\nBefore {${DEEP}} after.\n</card>\n`
    expect(drawPage(reply)).toContain('after.')
    expect(drawTerminal(reply).text).toContain('after.')
  })

  test('a list pushed into itself, press after press, stops growing', () => {
    const values = new Map<string, Value>([['l', []]])
    const declared = createDeclarations()
    const effects: Effect[] = []
    const lengths = new Set<number>()
    for (let i = 0; i < 40; i++) {
      const action = actionOf(node({ onpress: 'push(l, l)' }), 'onpress', scopeOf(values, declared))
      if (action) applyAction(values, declared, action, effects)
      lengths.add((values.get('l') as Value[]).length)
    }
    expect(Math.max(...lengths)).toBeLessThan(20)
  })
})

describe('data that looks like an action', () => {
  const pressed = (value: Value, onpress = 'go') => {
    const values = restored({ go: value })
    const declared = createDeclarations()
    const effects: Effect[] = []
    const action = actionOf(node({ onpress }), 'onpress', scopeOf(values, declared))
    if (action) applyAction(values, declared, action, effects)
    return { effects, values }
  }

  test('a record with a key named action is drawn, and a press on it does nothing', () => {
    const reply = [
      '<state tasks={[{action: "Call the bank", who: "Ann"}]} />',
      '<card>',
      '{#each tasks as t}',
      '<caption>{t.who}: {t.action}</caption>',
      '{/each}',
      '</card>',
      '',
    ].join('\n')
    expect(drawPage(reply)).toContain('Ann: Call the bank')
    expect(drawTerminal(reply).text).toContain('Ann: Call the bank')
    for (const record of [{ action: 'seq' }, { action: 'set' }, { action: 'app', name: 'copy' }])
      expect(pressed(record).effects).toEqual([])
  })

  test('a whole action the reply wrote as a record is a record, whatever was restored', () => {
    const written = '{ action: "send", text: "Call the bank" }'
    for (const onpress of [written, `seq(${written})`, '({ ...go })'])
      expect(pressed({ action: 'send', text: 'Go' }, onpress).effects).toEqual([])
  })

  test('an action a host kept as JSON with the reply is pressed when it is restored', () => {
    const made = evaluate(parseExpr('seq(set(n, 2), send("Go", { n: 1 }))'), () => undefined)
    const { effects, values } = pressed(JSON.parse(JSON.stringify(made)) as Value)
    expect(values.get('n')).toBe(2)
    expect(effects).toEqual([{ type: 'send', text: 'Go', data: { n: 1 } }])
  })
})
