---
title: Generative Markdown
description:
  Replies that colour words, lay out cards, compute values and react to the reader, written by a
  model in Markdown and drawn by a page or a terminal.
---
# Generative Markdown

A reply can do more than tell. It can colour the words that matter, put a calculator in a card,
recount a figure as the reader drags a slider, and send a questionnaire back filled in. Generative
Markdown is that reply written as text: tags with Markdown inside them, values in braces, and a
few lines of logic. Nothing in it runs as code. The page (or a terminal) draws what the text
describes, keeps its state, and hands the reader's actions to the host as typed events, through a
policy the host sets.

![One reply streamed and then worked twice, on a page by the pointer and in a terminal by keys: a slider moved from 12 to 24 pods, a switch to hours a year, a checklist ticked until its bar is full and its badge reads ready, and a quick check answered wrong, then right](assets/readme/tour.gif)

```md
Water at **€2 per 1,000 litres**: move the slider and the cost follows.

<state minutes={15} />
<card>
<slider bind="minutes" min=1 max=30 label="Running time" unit="min" />
<metric label="Cost a month" value={`€${(minutes * 10 / 1000 * 2 * 30).toFixed(2)}`} />
</card>
```

The parts:

| Import                                 | What it is                                                  |
| -------------------------------------- | ----------------------------------------------------------- |
| `@localix-ai/flowdown/widgets`         | the extension the parser reads with, the prompt, the events |
| `@localix-ai/flowdown/widgets/react`   | the components and `WidgetsProvider`, which keeps the state |
| `@localix-ai/flowdown/widgets/tui`     | the same reply as terminal rows, worked from the keyboard   |
| `@localix-ai/flowdown/widgets.css`     | the look of the components on a page                        |

## On a page

```tsx
import { Markdown } from '@localix-ai/flowdown'
import { widgets } from '@localix-ai/flowdown/widgets'
import { WidgetsProvider, widgetsComponents } from '@localix-ai/flowdown/widgets/react'
import '@localix-ai/flowdown/widgets.css'

const extensions = [widgets()]

export function Reply({ id, text }: { id: string; text: string }) {
  return (
    <WidgetsProvider reply={id} policy={{ actions: ['copy'] }} onEvent={(event) => handle(event)}>
      <Markdown extensions={extensions} components={widgetsComponents}>
        {text}
      </Markdown>
    </WidgetsProvider>
  )
}
```

Make the extension once, as a module constant: a new one on every render reads every block
again. One provider goes around each reply, so two replies keep their own values and their own
id.

## In a terminal

```ts
import { createTerminalView, toAnsi } from '@localix-ai/flowdown/tui'
import { widgets } from '@localix-ai/flowdown/widgets'
import { createWidgetTerminal, keysOf } from '@localix-ai/flowdown/widgets/tui'

const ui = createWidgetTerminal({ reply: 'm1', onEvent: (event) => handle(event) })
const view = createTerminalView({ extensions: [widgets()], components: ui.components })
// The screen is cleared first: the reply is drawn whole each time a key changes it.
const draw = () =>
  process.stdout.write(`\x1b[H\x1b[2J${toAnsi(ui.frame(() => view.render(reply)))}\n`)

// Raw mode gives each key as it is pressed, and Ctrl+C as a key like any other.
process.stdin.setRawMode(true)
process.stdin.on('data', (data: Buffer) => {
  if (data.includes(3)) process.exit()
  const changed = keysOf(data).map((key) => ui.key(key))
  if (changed.some(Boolean)) draw()
})
draw()
```

[`examples/tui/widgets.ts`](https://github.com/localixai/flowdown/blob/main/examples/tui/widgets.ts)
is this as a program to run.

Tab walks the controls, the arrows move a slider, Space and Enter press, tick and choose, and a
field takes what is typed. `press(key, rows)` adds arrow keys that move to the nearest control
that way, as a chat of several replies needs.

## Colours

Words in a hue of the palette: `[words]{.blue}`. The hues are `red`, `orange`, `yellow`, `green`,
`teal`, `blue`, `purple`, `pink` and `gray`; `.mark` adds a highlight. The page's theme defines
them, so a colour means the same in light and dark.

```md
Colour marks the case: [green]{.green} is the nominative, [blue]{.blue} the accusative.
The key: [the accusative answers "whom? what?"]{.blue .mark}.
```

This page draws it:

Colour marks the case: [green]{.green} is the nominative, [blue]{.blue} the accusative.
The key: [the accusative answers "whom? what?"]{.blue .mark}.

## Components

Lowercase tags with Markdown inside them, each written unindented on lines of its own. flowdown's
primitives are `<card>`, `<row>`, `<col>`, `<grid>` with `<grid-item>`, `<divider />`, `<title>`,
`<caption>`, `<badge>`; figures `<metric />`, `<progress />`, `<chart />`; input `<slider />`,
`<input />`, `<textarea />`, `<switch />`, `<button>`, `<pressable>`; a questionnaire `<form>`,
`<radio-group>` with `<radio>`, `<checkbox>`. Any other tag prints as text, unless the page
names it in its own catalog. A component that holds nothing (the ones written `/>` above,
`<state />`, `<let />`, and a page's own marked `empty`) ends where its tag ends, so one a model
leaves without its `/>` never takes the rest of the reply.

```md
<card size=sm>
<row justify=between>
<title>A week of lessons</title>
<badge color=green>in progress</badge>
</row>
<progress value={5} max={8} label="Lessons done" color=blue />
<chart type=bar x="day" y="min" unit="min" data={[{day: "Mon", min: 20}, {day: "Tue", min: 35}, {day: "Wed", min: 10}]} />
</card>
```

And draws it so:

<card size=sm>
<row justify=between>
<title>A week of lessons</title>
<badge color=green>in progress</badge>
</row>
<progress value={5} max={8} label="Lessons done" color=blue />
<chart type=bar x="day" y="min" unit="min" data={[{day: "Mon", min: 20}, {day: "Tue", min: 35}, {day: "Wed", min: 10}]} />
</card>

A page adds its own widgets beside the primitives, with a description a model reads:

```ts
const extensions = [
  widgets({
    catalog: {
      'price-tag': {
        kind: 'block',
        empty: true,
        description: 'A price with its currency.',
        attributes: { amount: { type: 'number', required: true } },
      },
    },
  }),
]
const components = { ...widgetsComponents, ...widgetComponents({ 'price-tag': PriceTag }) }
```

## State and values

`<state>` declares variables with their first values; `<let>` computes one from others and is
kept current, and may be a function. Inside a component, `{expression}` shows a value. Expressions
are JavaScript expressions only: arithmetic, comparisons, `?:`, `??`, template strings, methods of
text and lists, `range`, `round`, `min`, `max`, `sum`. There are no statements, no assignment, no
globals and no way to reach a constructor or a prototype; every expression runs on a fixed budget
of steps, which the `<let>`s it names and the functions it calls share, and a function that calls
itself without end, or a text, a list or a nesting that grows past its limit, leaves one blank.
The expressions of one reply have a budget in all for each time it is drawn, twenty times that of
one expression: past it, what is left is blank. `<let doubled = count * 2 />`, an assignment as a
model may write it, reads as `<let doubled={count * 2} />`: the expression is the text up to the
`/>` on its line.

```md
<state count={0} />
<let doubled={count * 2} />
<card>
<title>Pressed {count} times</title>
<caption>Twice that is {doubled}.</caption>
<button onpress={set(count, count + 1)}>Press</button>
</card>
```

## Repetition and choice

`{#each list as item, i}…{/each}` repeats what it holds for each item; `{#if test}…{:else}…{/if}`
draws one side. Each marker stands alone on its line. A `{#each}` draws at most 1,000 items, and
a reply at most 10,000 in all.

```md
<state answer="" />
<card>
<title>Εγώ βλέπω ___ .</title>
<radio-group bind="answer">
{#each ["ο αδελφός", "τον αδελφό", "του αδελφού"] as option}
<radio value={option}>{option}</radio>
{/each}
</radio-group>
{#if answer === "τον αδελφό"}
[Right.]{.green} After βλέπω comes the accusative.
{:else}
Pick one.
{/if}
</card>
```

## Actions

An `onpress` (or a form's `onsubmit`) holds an action: `set(name, value)`, `toggle(name)`,
`push(name, value)`, `seq(a, b, …)` (every step reads the values from before the press),
`send("text")`, which is the reader's message to the model, `send("text", { name, age })`, which
adds those values as data, and `app.copy(text)`, an action of the host's own by name.

```md
<state name="Ann" langs={["el"]} />
<form onsubmit={send("My answers", { name, langs })}>
<input bind="name" label="Name" />
<checkbox bind="langs" value="el">Greek</checkbox>
<checkbox bind="langs" value="fr">French</checkbox>
<button submit>Send</button>
</form>
```

## What reaches the host

Every reader's action reaches the host as one event, with the id the host gave the reply:

```ts
type WidgetEvent =
  | { type: 'send'; reply: string; text: string; data?: Record<string, Value> }
  | { type: 'action'; reply: string; name: string; args: Value[] }
  | { type: 'state'; reply: string; state: Record<string, Value> }
```

- A press that changes values is one `state` event with all of them, as the reader left them: keep
  it, and pass it back as `state` to restore the reply.
- Then its `send` and `action` events, in the order the reply wrote them.
- `onEvent(event)` receives every event. `onSend(text)`, `onAction(name, args)` and
  `onStateChange(state)` receive their own kind. A form's answers (`data`) come only with `onEvent`:
  a page with forms listens to that.

What gets through is the host's policy:

```ts
const policy: WidgetPolicy = {
  // The app actions a reply may call. Any other never reaches the host.
  actions: ['copy', 'open'],
  // Per event: 'allow' (the default), 'deny' or 'ask'.
  decide: (event) => (event.type === 'action' && event.name === 'open' ? 'ask' : 'allow'),
  // Asked on 'ask'; true lets the event through. Without it, 'ask' denies.
  confirm: (event) => window.confirm(`Open ${String(event.type === 'action' && event.args[0])}?`),
}
```

`confirm` may return a promise: the event waits for the answer, and the events after it wait
with it. A denied event, or one the reader declined, reaches no callback at all. `WidgetsProvider`
and `createWidgetTerminal` take the same `reply`, `policy` and `onEvent`.

## The prompt

A model writes what its system prompt taught it, and nothing else draws. `widgetPrompt(catalog)`
writes the lines that teach the primitives and the page's own catalog; the extension's `prompt()`
is the same text for what it reads. The host chooses what to teach by section: `colors`, `layout`,
`figures`, `input`, `forms`, `state`, `logic`, `actions` and `practice` (`WIDGET_SECTIONS`). The
parser of the same choice reads exactly the tags that prompt shows, so a page that only wants
coloured words teaches and reads only those.

```ts
import { answerFormatPrompt, composePrompt } from '@localix-ai/flowdown/prompt'
import { widgets } from '@localix-ai/flowdown/widgets'

const extension = widgets({ sections: ['colors', 'layout', 'figures'] })

const system = composePrompt(
  'You are a patient tutor.',
  answerFormatPrompt(),
  settings.widgets && extension.prompt(),
)
```

`composePrompt` joins the parts in order and skips a part left out (`false`, `null`, `undefined`,
`''`), so a host builds the list from its settings; a line one part already said is not said
again. A part alone comes back as it is.

## While it streams

A reply is drawn as it arrives, and nothing half-written shows: a tag still being typed, a marker
without its closing brace, a colour before its name is whole. A component draws once its tag is
complete, and grows as its content arrives; every prefix of a reply draws what a parse of the
whole would draw up to it.

## In Rust

The crate reads the same forms into its tree with `parse_widgets(text, &Widgets { blocks, inlines,
colors })`: components, their attributes as written, values, blocks of logic and coloured words,
for a program in Rust that draws them itself ([the Rust crate](rust.md)).
