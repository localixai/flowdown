/**
 * Exam (protected). The host contract in a terminal (`src/widgets/CONTRACT.md`): the same events,
 * with the reply's id, through the same policy, from the keys a reader presses.
 */
import { describe, expect, test } from 'bun:test'
import {
  createTerminal,
  settle,
  until,
  W,
  type Host,
  type WidgetEvent,
  type WidgetPolicy,
} from '../../test/exam/contract'
import { createTerminalView } from '../tui'

/** One reply in a terminal: drawn once, then Enter pressed on its control at `at` (-1 the last). */
async function pressIn(reply: string, host: Host, at = 0, times = 1) {
  const ui = createTerminal(host)
  const view = createTerminalView({
    width: 80,
    extensions: [W.widgets()],
    components: ui.components,
  })
  const draw = () => ui.frame(() => view.render(reply))
  draw()
  for (let n = 0; n < times; n++) {
    ui.focus(at)
    ui.key({ name: 'enter' })
    draw()
    await settle()
  }
  return ui
}

function recorder(policy?: WidgetPolicy, reply = 't7') {
  const events: WidgetEvent[] = []
  const sends: string[] = []
  const actions: [string, unknown[]][] = []
  const host: Host = {
    reply,
    ...(policy ? { policy } : {}),
    onEvent: (event) => events.push(event),
    onSend: (text) => sends.push(text),
    onAction: (name, args) => actions.push([name, args]),
  }
  const of = <T extends WidgetEvent['type']>(type: T) =>
    events.filter((event): event is Extract<WidgetEvent, { type: T }> => event.type === type)
  return { host, events, sends, actions, of }
}

describe('contract tui', () => {
  test("contract tui: send reaches the host with the reply's id and the text", async () => {
    const r = recorder()
    await pressIn('<button onpress={send("Hello there")}>Go</button>\n', r.host)
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([{ type: 'send', reply: 't7', text: 'Hello there' }])
  })

  test('contract tui: send("text", { … }) carries the record as data', async () => {
    const r = recorder()
    await pressIn(
      '<state city="Limassol" days={3} />\n\n<button onpress={send("Plan", { city, days })}>Plan</button>\n',
      r.host,
    )
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([
      { type: 'send', reply: 't7', text: 'Plan', data: { city: 'Limassol', days: 3 } },
    ])
  })

  test("contract tui: a form's onsubmit sends its fields as data, once", async () => {
    const r = recorder()
    await pressIn(
      [
        '<state name="Ann" />',
        '',
        '<form onsubmit={send("My answers", { name })}>',
        '<button submit>Send</button>',
        '</form>',
        '',
      ].join('\n'),
      r.host,
      -1,
      2,
    )
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([
      { type: 'send', reply: 't7', text: 'My answers', data: { name: 'Ann' } },
    ])
  })

  test('contract tui: a change of the values is a state event', async () => {
    const r = recorder()
    await pressIn('<state n={0} />\n\n<button onpress={set(n, n + 1)}>Add</button>\n', r.host, 0, 2)
    await until(() => r.of('state').length >= 2)
    const states = r.of('state')
    expect(states.length).toBe(2)
    expect(states.map((event) => event.reply)).toEqual(['t7', 't7'])
    expect(states[1]!.state.n).toBe(2)
  })

  test('contract tui: an app action the policy lists reaches the host', async () => {
    const r = recorder({ actions: ['copy'] })
    await pressIn('<button onpress={app.copy("the text")}>Copy</button>\n', r.host)
    await until(() => r.of('action').length > 0)
    expect(r.of('action')).toEqual([
      { type: 'action', reply: 't7', name: 'copy', args: ['the text'] },
    ])
  })

  test('contract tui: an app action the policy does not list never reaches the host', async () => {
    const r = recorder()
    await pressIn('<button onpress={seq(app.copy("x"), send("after"))}>Copy</button>\n', r.host)
    await until(() => r.of('send').length > 0)
    expect(r.of('action')).toEqual([])
    expect(r.actions).toEqual([])
    expect(r.of('send').map((event) => event.text)).toEqual(['after'])
  })

  test('contract tui: an event the policy denies reaches no callback', async () => {
    const r = recorder({ decide: (event) => (event.type === 'send' ? 'deny' : 'allow') })
    await pressIn(
      '<state n={0} />\n\n<button onpress={seq(set(n, 1), send("secret"))}>Go</button>\n',
      r.host,
    )
    await until(() => r.of('state').length > 0)
    await settle(5)
    expect(r.of('send')).toEqual([])
    expect(r.sends).toEqual([])
    expect(r.of('state').length).toBe(1)
  })

  test('contract tui: ask with an async yes delivers the event', async () => {
    const r = recorder({
      decide: () => 'ask',
      confirm: async () => {
        await settle(1)
        return true
      },
    })
    await pressIn('<button onpress={send("Book it")}>Book</button>\n', r.host)
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([{ type: 'send', reply: 't7', text: 'Book it' }])
  })

  test('contract tui: two replies keep their own ids', async () => {
    const first = recorder(undefined, 'a1')
    const second = recorder(undefined, 'a2')
    await pressIn('<button onpress={send("one")}>One</button>\n', first.host)
    await pressIn('<button onpress={send("two")}>Two</button>\n', second.host)
    await until(() => first.of('send').length > 0 && second.of('send').length > 0)
    expect(first.of('send')).toEqual([{ type: 'send', reply: 'a1', text: 'one' }])
    expect(second.of('send')).toEqual([{ type: 'send', reply: 'a2', text: 'two' }])
  })
})
