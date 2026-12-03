/**
 * The lines that teach a model Generative Markdown, written from the catalog the parser reads: a
 * model is told of exactly what will be drawn. The wording is the one models followed best in the
 * experiment of 2026-12-03 (tags over directives; every rule a line).
 */
import { PALETTE, type AttributeSpec, type Catalog, type WidgetSpec } from './catalog'

export interface WidgetPromptOptions {
  /** The section's heading line. */
  header?: string
  /** Teach `[text]{.blue}`. */
  colors?: boolean
}

const typeOf = (spec: AttributeSpec): string =>
  Array.isArray(spec.type)
    ? spec.type.join('|')
    : spec.type === 'color'
      ? 'colour'
      : (spec.type as string)

const usage = (name: string, spec: WidgetSpec): string => {
  const attributes = Object.entries(spec.attributes ?? {})
    .map(([key, attribute]) => `${key}=${attribute.type === 'text' ? '"…"' : '{…}'}`)
    .join(' ')
  const open = attributes ? `<${name} ${attributes}` : `<${name}`
  return spec.empty ? `${open} />` : `${open}>…</${name}>`
}

function ownLines(name: string, spec: WidgetSpec): string {
  const lines = [`- \`${usage(name, spec)}\`: ${spec.description}`]
  for (const [key, attribute] of Object.entries(spec.attributes ?? {})) {
    const note = attribute.description ? ` — ${attribute.description}` : ''
    lines.push(
      `  - \`${key}\`: ${typeOf(attribute)}${attribute.required ? ', required' : ''}${note}`,
    )
  }
  if (spec.example) lines.push(...spec.example.split('\n').map((line) => `  ${line}`))
  return lines.join('\n')
}

/** The section, ready to place in a system prompt. `own` is the page's catalog, without the primitives. */
export function widgetPrompt(own: Catalog, options: WidgetPromptOptions = {}): string {
  const { header = '# Components', colors = true } = options
  const parts = [
    header,
    'Write GitHub Markdown. Where a reply is better shown than told, use the components below: lowercase tags with Markdown inside them. Only these names exist; any other tag prints as text. Write them unindented.',
  ]
  const rules = []
  if (colors)
    rules.push(
      `- Colour a few words with \`[words]{.blue}\` (${PALETTE.join(', ')}; add \`.mark\` for a highlight). One meaning, one colour, said once. Never decorate.`,
    )
  rules.push(
    '- Layout: `<card>` (`size=sm` for a tool like a calculator; a card inside a card is a screen), `<row>`, `<col>`, `<grid columns=2>` with `<grid-item span=2>`, `<divider />`. Text: `<title size=xl align=end>`, `<caption>`, `<badge color=green>`.',
    '- Figures: `<metric label="…" value={…} unit="…" />`, `<progress value={…} max={…} />`, `<chart type=line x="key" y="key" data={[…]} />` (never draw a chart by hand).',
    '- Input: `<slider bind="name" min=… max=… step=… label="…" />`, `<input bind="name" label="…" placeholder="…" />`, `<textarea bind="name" rows=3 placeholder="…" />`, `<switch bind="name" label="…" />`, `<button onpress={…}>Label</button>` (`variant=solid|soft|ghost`, `size=lg` for keypad keys), `<pressable onpress={…}>…</pressable>` (an area pressed as a whole: a card that turns over).',
    '- A questionnaire: `<form onsubmit={send(`…${name}…`)}>` … `<button submit>…</button></form>`; one of several: `<radio-group bind="name">` with `<radio value="…">…</radio>`; several: `<checkbox bind="list" value="…">…</checkbox>`. Put what you already know about the reader into `<state>` so the fields arrive filled; leave the rest empty with a `placeholder`.',
    '- State: `<state name={value} other={value} />` declares variables before they are used; `<let name={expression} />` computes a value from them, and may be a function: `<let press={v => …} />`. Inside a component, `{expression}` shows a value.',
    '- Expressions are JavaScript expressions only: arithmetic, comparisons, `?:`, `??`, template strings, `.toFixed(2)`, `.map(x => …)`, `.filter`, `.includes`, `String()`, `Number()`, `range(a, b, step)`, `round`, `min`, `max`, `sum`. No statements and no assignment.',
    '- Repetition and choice: `{#each list as item, i}…{/each}`, `{#if test}…{:else}…{/if}`, each marker alone on its line.',
    '- Actions in `onpress`: `set(name, value)`, `toggle(name)`, `push(name, value)`, `seq(a, b, …)` (all read the values from before the press), `send("text")` sends the reader\'s message to you. Lists and records grow by spread: `set(known, [...known, i])`.',
    '- Practice from data (cards, quizzes, steps): put the items in `<let cards={[…]} />` and the position in `<state i={0} />`; show `cards[i]` and move with `set(i, (i + 1) % cards.length)`. Offer next steps as `<button onpress={send("…")}>`.',
    '- Tables, steps, tabs, callouts and code stay Markdown.',
  )
  parts.push(rules.join('\n'))
  const widgets = Object.entries(own)
  if (widgets.length > 0)
    parts.push(
      `This page also draws:\n${widgets.map(([name, spec]) => ownLines(name, spec)).join('\n')}`,
    )
  return parts.join('\n\n')
}
