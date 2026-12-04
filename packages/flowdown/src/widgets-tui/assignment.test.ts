/**
 * A reply a model wrote with its values as assignments (`<let rate = income > 0 ? … : 0 />`), not
 * the taught `<let rate={…} />`: once read as an open tag, the first `let` took the rest of the
 * card, and the card drew only its title and caption. Each `let` is a value, and the card draws
 * every control under it, while it streams in and once it has.
 */
import { expect, test } from 'bun:test'
import { createTerminalView } from '../tui'
import { widgets } from '../widgets'
import { createWidgetTerminal } from './index'

const REPLY = `I'll build the planner as an interactive card.

<card>
<title size=xl>Monthly budget planner</title>
<caption>Move the sliders. Savings and the chart update as you go.</caption>

<state income=4000 housing=1400 food=600 transport=300 utilities=250 leisure=300 />

<let expenses = housing + food + transport + utilities + leisure />
<let savings = income - expenses />
<let rate = income > 0 ? savings / income * 100 : 0 />
<let cats = [{ name: "Housing", value: housing }, { name: "Food", value: food }, { name: "Transport", value: transport }, { name: "Utilities", value: utilities }, { name: "Leisure", value: leisure }] />

<slider bind="income" min=1000 max=12000 step=50 label="Monthly household income" />
<slider bind="housing" min=0 max=4000 step=25 label="Housing (rent or mortgage)" />
<slider bind="leisure" min=0 max=1500 step=25 label="Leisure and savings extras" />

<row>
<metric label="Total expenses" value={expenses} unit="per month" />
<metric label="Savings rate" value={rate.toFixed(1)} unit="%" />
</row>

{#if savings < 0}
> [!WARNING] Expenses exceed income
> Lower a category or raise income.
{:else}
> [!TIP] Savings target
> You are at {rate.toFixed(1)}%.
{/if}

<chart type=bar x="name" y="value" data={cats} />

<button variant=solid onpress={send("Here is our monthly budget plan", { income, expenses, savings })}>Send me this plan</button>
</card>

> [!NOTE] Assumptions
> The starting figures are examples.
`

const text = (rows: readonly (readonly { text: string }[])[]) =>
  rows.map((row) => row.map((run) => run.text).join('')).join('\n')

const EXTENSIONS = [widgets()]

const terminal = () => {
  const ui = createWidgetTerminal()
  const view = createTerminalView({ width: 72, extensions: EXTENSIONS, components: ui.components })
  return (reply: string, streaming = false) =>
    text(ui.frame(() => view.render(reply, { streaming })))
}

const drawn = (reply: string, streaming = false) => terminal()(reply, streaming)

test('a card of assigned values draws its controls, figures, chart and button', () => {
  const page = drawn(REPLY)
  for (const label of [
    'Monthly household income',
    'Housing (rent or mortgage)',
    'Leisure and savings extras',
    'Total expenses',
    'Savings rate',
    'Send me this plan',
    'Leisure',
  ])
    expect(page).toContain(label)
  // 1,400 + 600 + 300 + 250 + 300 spent of 4,000: 1,150 kept, 28.749… % in floating point.
  expect(page).toContain('2850 per month')
  expect(page).toContain('28.7 %')
  expect(page).toContain('Savings target')
  expect(page).toContain('Assumptions')
})

test('every prefix of the stream draws as one parse of it does', () => {
  const stream = terminal()
  for (let end = 1; end <= REPLY.length; end += 7) {
    const prefix = REPLY.slice(0, end)
    expect(stream(prefix, true)).toBe(drawn(prefix, true))
  }
  expect(stream(REPLY)).toBe(drawn(REPLY))
})
