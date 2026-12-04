/**
 * The keyboard reaches a reply that streamed in: its first frames have no controls yet, and the
 * focus they leave must still land on the controls that come after them.
 */
import { expect, test } from 'bun:test'
import { createTerminalView } from '../tui'
import { widgets } from '../widgets'
import { createWidgetTerminal } from './index'

const REPLY = `A check.

<state answer="" />

<card>
<radio-group bind="answer">
<radio value="a">a</radio>
<radio value="b">b</radio>
</radio-group>
</card>
`

test('keys reach the controls of a reply that streamed in', () => {
  const ui = createWidgetTerminal()
  const view = createTerminalView({ width: 40, extensions: [widgets()], components: ui.components })
  for (let end = 1; end < REPLY.length; end += 3)
    ui.frame(() => view.render(REPLY.slice(0, end), { streaming: true }))
  let rows = ui.frame(() => view.render(REPLY))
  for (const name of ['tab', 'space'] as const) {
    ui.press({ name }, rows)
    rows = ui.frame(() => view.render(REPLY))
  }
  expect(ui.state().answer).toBe('b')
})

test('a focus put on none stays on none', () => {
  const ui = createWidgetTerminal()
  const view = createTerminalView({ width: 40, extensions: [widgets()], components: ui.components })
  ui.frame(() => view.render(REPLY))
  ui.focus(null)
  const rows = ui.frame(() => view.render(REPLY))
  expect(ui.press({ name: 'space' }, rows)).toBe(false)
  expect(ui.state().answer).toBe('')
})

test('keys reach the controls of a card under a tab, after the first key', () => {
  const ui = createWidgetTerminal()
  const reply = `<state answer="" />

> [!TABS] Pick
#### One
<card>
<radio-group bind="answer">
<radio value="a">a</radio>
<radio value="b">b</radio>
</radio-group>
</card>
#### Two
text
`
  const view = createTerminalView({ width: 40, extensions: [widgets()], components: ui.components })
  let rows = ui.frame(() => view.render(reply))
  for (const name of ['tab', 'space'] as const) {
    ui.press({ name }, rows)
    rows = ui.frame(() => view.render(reply))
  }
  expect(ui.state().answer).toBe('b')
})
