/**
 * flowdown's own components: the few a reply lays out, shows figures and takes input with. Every
 * renderer draws them (a slider is a bar under the pointer on a page, a scale moved by the arrow
 * keys in a terminal); a page adds its own beside them and cannot replace them.
 *
 * Tables, tabs, steps, callouts, code, file trees, formulas and diagrams are not here: they are
 * the dialect's Markdown forms, cheaper to write than tags.
 */
import type { Catalog } from './catalog'

const t = (description: string) => ({ type: 'text' as const, description })
const n = (description: string) => ({ type: 'number' as const, description })

export const PRIMITIVES: Catalog = {
  // Declarations: they draw nothing.
  state: {
    kind: 'block',
    empty: true,
    description: 'Declares variables and their first values: `<state flow={10} name="Ann" />`.',
  },
  let: {
    kind: 'block',
    empty: true,
    description: 'A value computed from others, kept current: `<let cost={flow * 15 / 1000} />`.',
  },
  // Layout.
  card: {
    kind: 'block',
    description:
      'A panel that groups what belongs together; a card inside a card is a sunk panel (a screen).',
    attributes: {
      size: { type: ['sm', 'md'], description: 'sm: as narrow as a tool, md: a form' },
    },
  },
  row: {
    kind: 'block',
    description: 'Its children side by side, wrapping on a narrow screen.',
    attributes: {
      justify: { type: ['start', 'center', 'end', 'between'] },
      align: { type: ['start', 'center', 'end'] },
    },
  },
  col: { kind: 'block', description: 'Its children one under another.' },
  grid: {
    kind: 'block',
    description: 'A grid of `<grid-item>`s.',
    attributes: { columns: n('how many columns') },
  },
  'grid-item': {
    kind: 'block',
    description: 'One cell of a grid.',
    attributes: { span: n('how many columns it takes') },
  },
  divider: { kind: 'block', empty: true, description: 'A line between parts.' },
  // Text.
  title: {
    kind: 'block',
    description: 'A heading inside a component.',
    attributes: {
      size: { type: ['sm', 'md', 'lg', 'xl', '2xl'] },
      align: { type: ['start', 'center', 'end'] },
    },
  },
  caption: {
    kind: 'block',
    description: 'Quiet small text under or over something.',
    attributes: { align: { type: ['start', 'center', 'end'] } },
  },
  badge: {
    kind: 'inline',
    description: 'A short label: `<badge color=green>online</badge>`.',
    attributes: { color: { type: 'color' } },
  },
  // Figures.
  metric: {
    kind: 'block',
    empty: true,
    description: 'A headline figure with its label.',
    attributes: {
      label: t('what it is'),
      value: { type: 'any', required: true },
      unit: t('after the value'),
      color: { type: 'color' },
      align: { type: ['start', 'center', 'end'] },
    },
  },
  progress: {
    kind: 'block',
    empty: true,
    description: 'A bar filled to a share.',
    attributes: {
      value: n('how much'),
      max: n('of how much'),
      label: t('its name'),
      color: { type: 'color' },
    },
  },
  chart: {
    kind: 'block',
    empty: true,
    description:
      'A chart drawn from data: `<chart type=line x="month" y="users" data={[{month: "Jan", users: 12}]} />`.',
    attributes: {
      type: { type: ['line', 'bar'] },
      data: { type: 'any', required: true, description: 'a list of records' },
      x: t('the key along the bottom'),
      y: t('the key (or keys, comma-separated) drawn'),
      unit: t('after the values'),
      color: { type: 'color' },
    },
  },
  // Input.
  slider: {
    kind: 'block',
    empty: true,
    description: 'A number the reader drags.',
    attributes: {
      bind: { type: 'bind', required: true },
      min: n('lowest'),
      max: n('highest'),
      step: n('step'),
      label: t('its name'),
      unit: t('after the value'),
    },
  },
  input: {
    kind: 'block',
    empty: true,
    description: 'A field the reader types into.',
    attributes: {
      bind: { type: 'bind', required: true },
      label: t('its name'),
      placeholder: t('hint inside'),
    },
  },
  switch: {
    kind: 'block',
    empty: true,
    description: 'On or off.',
    attributes: { bind: { type: 'bind', required: true }, label: t('its name') },
  },
  button: {
    kind: 'block',
    description:
      'A button: `<button onpress={set(count, count + 1)}>One more</button>`; in a form, `<button submit>` sends it.',
    attributes: {
      onpress: { type: 'action' },
      submit: { type: 'boolean' },
      color: { type: 'color' },
      variant: {
        type: ['solid', 'soft', 'ghost'],
        description: 'solid: the main action, soft: a quiet one',
      },
      size: { type: ['sm', 'lg'], description: 'lg: a key of a keypad' },
    },
  },
  pressable: {
    kind: 'block',
    description:
      'An area pressed as a whole, any content inside: `<pressable onpress={toggle(flip)}>…</pressable>` turns a card over.',
    attributes: { onpress: { type: 'action', required: true } },
  },
  // A questionnaire.
  form: {
    kind: 'block',
    description:
      'Fields the reader fills in; its `onsubmit` runs once, usually `send(…)` with their answers.',
    attributes: { onsubmit: { type: 'action', required: true } },
  },
  textarea: {
    kind: 'block',
    empty: true,
    description: 'A longer field.',
    attributes: {
      bind: { type: 'bind', required: true },
      label: t('its name'),
      placeholder: t('hint inside'),
      rows: n('lines'),
    },
  },
  'radio-group': {
    kind: 'block',
    description: 'One choice of several `<radio>`s.',
    attributes: { bind: { type: 'bind', required: true }, label: t('its name') },
  },
  radio: {
    kind: 'block',
    description: 'One choice: `<radio value="Cyprus">Cyprus</radio>`.',
    attributes: { value: { type: 'any', required: true } },
  },
  checkbox: {
    kind: 'block',
    description:
      'A box to tick: with `value`, ticking adds it to the list in `bind`; without, `bind` is yes or no.',
    attributes: { bind: { type: 'bind', required: true }, value: { type: 'any' } },
  },
}
