/**
 * Exam (protected). The host contract in React (`src/widgets/CONTRACT.md`): what a reader does in
 * a reply reaches the page as one typed event, with the reply's id, through the page's policy.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import {
  Provider,
  settle,
  until,
  W,
  type Host,
  type WidgetEvent,
  type WidgetPolicy,
} from '../../test/exam/contract'
import { registerDom } from '../../test/exam/dom'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
})
afterAll(() => teardown())

/** One reply on a page, with the host's props: its element, and pressing and submitting in it. */
async function mount(reply: string, host: Host) {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { Markdown } = await import('../index')
  const { widgetsComponents } = await import('../widgets-react')
  const extensions = [W.widgets()]
  const element = document.createElement('div')
  document.body.append(element)
  const root = createRoot(element)
  await act(async () =>
    root.render(
      <Provider {...host}>
        <Markdown extensions={extensions} components={widgetsComponents}>
          {reply}
        </Markdown>
      </Provider>,
    ),
  )
  const buttons = () => [...element.querySelectorAll('button')] as HTMLButtonElement[]
  return {
    element,
    async press(label: string) {
      const button = buttons().find((b) => b.textContent?.trim() === label)
      if (!button) throw new Error(`no button "${label}" in ${element.innerHTML}`)
      await act(async () => {
        button.click()
      })
      await settle()
    },
    async submit() {
      const form = element.querySelector('form')
      if (!form) throw new Error('no form')
      await act(async () => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      })
      await settle()
    },
    async unmount() {
      await act(async () => root.unmount())
      element.remove()
    },
  }
}

/** The events a host receives, by kind. */
function recorder(policy?: WidgetPolicy, reply = 'm42') {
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

describe('contract react', () => {
  test("contract react: send reaches the host with the reply's id and the text", async () => {
    const r = recorder()
    const page = await mount('<button onpress={send("Hello there")}>Go</button>\n', r.host)
    await page.press('Go')
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([{ type: 'send', reply: 'm42', text: 'Hello there' }])
    await page.unmount()
  })

  test('contract react: send("text", { … }) carries the record as data', async () => {
    const r = recorder()
    const page = await mount(
      '<state name="Ann" age={29} />\n\n<button onpress={send("Profile", { name, age })}>Go</button>\n',
      r.host,
    )
    await page.press('Go')
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([
      { type: 'send', reply: 'm42', text: 'Profile', data: { name: 'Ann', age: 29 } },
    ])
    await page.unmount()
  })

  test("contract react: a form's onsubmit sends its fields as data, once", async () => {
    const r = recorder()
    const page = await mount(
      [
        '<state name="Ann" langs={["el"]} />',
        '',
        '<form onsubmit={send("My answers", { name, langs })}>',
        '<input bind="name" label="Name" />',
        '<checkbox bind="langs" value="el">Greek</checkbox>',
        '<button submit>Send</button>',
        '</form>',
        '',
      ].join('\n'),
      r.host,
    )
    await page.submit()
    await until(() => r.of('send').length > 0)
    await page.submit()
    await settle()
    expect(r.of('send')).toEqual([
      { type: 'send', reply: 'm42', text: 'My answers', data: { name: 'Ann', langs: ['el'] } },
    ])
    await page.unmount()
  })

  test('contract react: a change of the values is a state event', async () => {
    const r = recorder()
    const page = await mount(
      '<state n={0} />\n\n<button onpress={set(n, n + 1)}>Add</button>\n',
      r.host,
    )
    await page.press('Add')
    await page.press('Add')
    await until(() => r.of('state').length >= 2)
    const states = r.of('state')
    expect(states.length).toBe(2)
    expect(states.map((event) => event.reply)).toEqual(['m42', 'm42'])
    expect(states[1]!.state.n).toBe(2)
    await page.unmount()
  })

  test('contract react: an app action the policy lists reaches the host', async () => {
    const r = recorder({ actions: ['copy'] })
    const page = await mount('<button onpress={app.copy("the text")}>Copy</button>\n', r.host)
    await page.press('Copy')
    await until(() => r.of('action').length > 0)
    expect(r.of('action')).toEqual([
      { type: 'action', reply: 'm42', name: 'copy', args: ['the text'] },
    ])
    await page.unmount()
  })

  test('contract react: an app action the policy does not list never reaches the host', async () => {
    const asked: WidgetEvent[] = []
    const r = recorder({
      actions: ['copy'],
      decide: (event) => {
        asked.push(event)
        return 'allow'
      },
      confirm: (event) => {
        asked.push(event)
        return true
      },
    })
    const page = await mount(
      '<state n={0} />\n\n<button onpress={seq(app.open("https://example.com"), set(n, 5), send("after"))}>Open</button>\n',
      r.host,
    )
    await page.press('Open')
    await until(() => r.of('send').length > 0)
    expect(r.of('action')).toEqual([])
    expect(r.actions).toEqual([])
    expect(asked.filter((event) => event.type === 'action')).toEqual([])
    // The rest of the press still happens.
    expect(r.of('send').map((event) => event.text)).toEqual(['after'])
    expect(r.of('state').at(-1)?.state.n).toBe(5)
    await page.unmount()
  })

  test('contract react: an event the policy denies reaches no callback', async () => {
    const r = recorder({ decide: (event) => (event.type === 'send' ? 'deny' : 'allow') })
    const page = await mount(
      '<state n={0} />\n\n<button onpress={seq(set(n, 1), send("secret"))}>Go</button>\n',
      r.host,
    )
    await page.press('Go')
    await until(() => r.of('state').length > 0)
    await settle(5)
    expect(r.of('send')).toEqual([])
    expect(r.sends).toEqual([])
    expect(r.of('state').length).toBe(1)
    await page.unmount()
  })

  test('contract react: ask calls confirm, and a yes delivers the event', async () => {
    const asked: WidgetEvent[] = []
    const r = recorder({
      decide: (event) => (event.type === 'send' ? 'ask' : 'allow'),
      confirm: (event) => {
        asked.push(event)
        return true
      },
    })
    const page = await mount('<button onpress={send("Book it")}>Book</button>\n', r.host)
    await page.press('Book')
    await until(() => r.of('send').length > 0)
    expect(asked).toEqual([{ type: 'send', reply: 'm42', text: 'Book it' }])
    expect(r.of('send')).toEqual([{ type: 'send', reply: 'm42', text: 'Book it' }])
    await page.unmount()
  })

  test('contract react: ask with an async no delivers nothing', async () => {
    let asked = 0
    const r = recorder({
      decide: () => 'ask',
      confirm: async () => {
        asked++
        await settle(1)
        return false
      },
    })
    const page = await mount('<button onpress={send("Delete all")}>Delete</button>\n', r.host)
    await page.press('Delete')
    await until(() => asked > 0)
    await settle(10)
    expect(asked).toBe(1)
    expect(r.events).toEqual([])
    expect(r.sends).toEqual([])
    await page.unmount()
  })

  test('contract react: an async yes delivers the event after the answer', async () => {
    let answer: (yes: boolean) => void = () => {}
    const r = recorder({
      decide: () => 'ask',
      confirm: () => new Promise<boolean>((resolve) => (answer = resolve)),
    })
    const page = await mount('<button onpress={send("Go on")}>Next</button>\n', r.host)
    await page.press('Next')
    await settle(5)
    expect(r.of('send')).toEqual([])
    answer(true)
    await until(() => r.of('send').length > 0)
    expect(r.of('send')).toEqual([{ type: 'send', reply: 'm42', text: 'Go on' }])
    await page.unmount()
  })

  test('contract react: two replies on a page keep their own ids', async () => {
    const first = recorder(undefined, 'm1')
    const second = recorder(undefined, 'm2')
    const a = await mount('<button onpress={send("from one")}>One</button>\n', first.host)
    const b = await mount('<button onpress={send("from two")}>Two</button>\n', second.host)
    await b.press('Two')
    await a.press('One')
    await until(() => first.of('send').length > 0 && second.of('send').length > 0)
    expect(first.of('send')).toEqual([{ type: 'send', reply: 'm1', text: 'from one' }])
    expect(second.of('send')).toEqual([{ type: 'send', reply: 'm2', text: 'from two' }])
    await a.unmount()
    await b.unmount()
  })

  test('contract react: one press is its state event first, then its sends in order', async () => {
    const r = recorder()
    const page = await mount(
      '<state n={0} />\n\n<button onpress={seq(send("first"), set(n, 1), send("second"))}>Go</button>\n',
      r.host,
    )
    await page.press('Go')
    await until(() => r.of('send').length >= 2)
    expect(r.events.map((event) => (event.type === 'send' ? event.text : event.type))).toEqual([
      'state',
      'first',
      'second',
    ])
    await page.unmount()
  })
})
