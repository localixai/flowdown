/**
 * The controls a reader works from the keyboard: Tab walks them, the arrows move a slider, Space
 * and Enter press, ticks and choose, and a field takes what is typed. The one with the focus is
 * drawn in the terminal's accent (cyan), a pressed button swapped to the ground's colours.
 *
 * Inside a form already sent, a control is drawn as answered and takes no keys.
 */
import { CODE, DIM, patch, PLAIN, BOLD, type Line, type Style } from '../tui/style'
import { hueStyle } from '../tui/render'
import { wrap } from '../tui/wrap'
import { show, type Value } from '../widgets/expr/evaluate'
import { actionOf, bindingOf, type UiNode } from '../widgets/runtime'
import type { Ctx } from './draw'
import { centred, framed, lineWidth, span } from './layout'
import type { Key } from './session'

const FOCUS: Style = CODE

/**
 * A control taken into the frame: whether the keyboard is on it, and `pin`, which marks the style
 * of its first run with the control's anchor, so a host finds where it stands on the screen (to
 * scroll to it, to move to the nearest one with an arrow). A control in a sent form takes nothing.
 */
function take(
  ctx: Ctx,
  handle: (key: Key) => boolean,
): { focused: boolean; pin: (style: Style) => Style } {
  if (ctx.session.disabled) return { focused: false, pin: (style) => style }
  const { focused, anchor } = ctx.session.control(handle)
  return { focused, pin: (style) => ({ ...style, anchor }) }
}

const pressing = (key: Key) => key.name === 'enter' || key.name === 'space'

/** A number kept to the step's decimals: 0.1 + 0.2 is 0.3 on a slider. */
const stepped = (value: number, step: number) => {
  const places = (String(step).split('.')[1] ?? '').length
  return Number(value.toFixed(Math.min(10, places)))
}

function slider(ctx: Ctx): Line[] {
  const { bind, label, unit } = ctx.attrs
  const name = bindingOf(bind)
  const min = Number(ctx.attrs.min ?? 0) || 0
  const max = Number(ctx.attrs.max ?? 100) || 100
  const step = Number(ctx.attrs.step ?? 1) || 1
  const value = Math.min(max, Math.max(min, Number(name ? ctx.scope(name) : min) || min))
  const set = (next: number) => {
    const kept = stepped(Math.min(max, Math.max(min, next)), step)
    if (!name || kept === value) return false
    ctx.session.set(name, kept)
    return true
  }
  const { focused, pin } = take(ctx, (key) => {
    if (key.name === 'right') return set(value + step)
    if (key.name === 'left') return set(value - step)
    if (key.name === 'pageup') return set(value + step * 10)
    if (key.name === 'pagedown') return set(value - step * 10)
    if (key.name === 'home') return set(min)
    if (key.name === 'end') return set(max)
    return false
  })
  const figure = `${show(value)}${unit === undefined ? '' : ` ${show(unit)}`}`
  const head = label === undefined ? '' : show(label)
  const gap = Math.max(
    1,
    ctx.width - lineWidth([span(head, PLAIN)]) - lineWidth([span(figure, PLAIN)]),
  )
  const room = Math.max(4, ctx.width)
  const at = Math.round(((value - min) / (max - min || 1)) * (room - 1))
  return [
    [
      span(head || ' ', pin(focused ? FOCUS : PLAIN)),
      span(' '.repeat(gap), PLAIN),
      span(figure, BOLD),
    ],
    [
      span('━'.repeat(at), PLAIN),
      span('●', focused ? patch(FOCUS, BOLD) : BOLD),
      span('─'.repeat(room - 1 - at), DIM),
    ],
  ]
}

/** What typing does to a field: a number stays a number while it reads as one. */
function typed(before: Value | undefined, text: string): Value {
  if (typeof before === 'number' && text.trim() !== '' && Number.isFinite(Number(text)))
    return Number(text)
  return text
}

function field(ctx: Ctx, multiline: boolean): Line[] {
  const { bind, label, placeholder } = ctx.attrs
  const name = bindingOf(bind)
  const current = name ? ctx.scope(name) : undefined
  const text = current === undefined || current === null ? '' : show(current)
  const edit = (next: string) => {
    if (!name) return false
    ctx.session.set(name, typed(current, next))
    return true
  }
  const { focused, pin } = take(ctx, (key) => {
    if (key.name === 'text') return edit(text + key.text)
    if (key.name === 'space') return edit(`${text} `)
    if (key.name === 'backspace') return edit([...text].slice(0, -1).join(''))
    if (key.name === 'enter' && multiline) return edit(`${text}\n`)
    return false
  })
  // A field is a prompt and what is typed after it, as a terminal asks; the hint is dim.
  const empty = text === '' && typeof placeholder === 'string'
  const parts = empty ? [placeholder] : text.split('\n')
  const look: Style = empty ? { dim: true, italic: true } : PLAIN
  const rows: Line[] = parts.flatMap((part) => wrap([span(part, look)], ctx.width - 2, [], []))
  const lines = multiline ? Math.min(8, Math.max(1, Number(ctx.attrs.rows ?? 2) || 2)) : 1
  while (rows.length < lines) rows.push([])
  const out: Line[] = label === undefined ? [] : [[span(show(label), DIM)]]
  rows.forEach((row, index) => {
    const prompt =
      index === 0 ? span('› ', pin(focused ? patch(FOCUS, BOLD) : DIM)) : span('  ', PLAIN)
    const cursor =
      focused && index === (empty ? 0 : parts.length - 1) ? [span(' ', { inverse: true })] : []
    out.push(
      empty && focused && index === 0 ? [prompt, ...cursor, ...row] : [prompt, ...row, ...cursor],
    )
  })
  return out
}

/** A box to tick, a choice of a group, a switch: one row, the mark then the words. */
function choice(ctx: Ctx, kind: 'radio' | 'checkbox' | 'switch'): Line[] {
  const own = ctx.attrs.value ?? null
  const name = kind === 'radio' ? ctx.session.groups.at(-1) : bindingOf(ctx.attrs.bind)
  const current = name ? ctx.scope(name) : undefined
  const list = Array.isArray(current) ? current : []
  const on =
    kind === 'radio'
      ? current === own
      : kind === 'checkbox' && ctx.attrs.value !== undefined
        ? list.includes(own)
        : !!current
  const { focused, pin } = take(ctx, (key) => {
    if (!pressing(key) || !name) return false
    if (kind === 'radio') ctx.session.set(name, own)
    else if (kind === 'checkbox' && ctx.attrs.value !== undefined)
      ctx.session.set(name, on ? list.filter((item: Value) => item !== own) : [...list, own])
    else ctx.session.set(name, !on)
    return true
  })
  const sign = kind === 'radio' ? (on ? '(•)' : '( )') : on ? '[✓]' : '[ ]'
  const words: Line =
    kind === 'switch' && ctx.attrs.label !== undefined
      ? [span(show(ctx.attrs.label), PLAIN)]
      : ctx.text()
  const style = pin(focused ? FOCUS : on ? BOLD : DIM)
  return [
    [
      span(sign, style),
      span(' ', PLAIN),
      ...words.map((run) => (focused ? span(run.text, patch(run.style, FOCUS)) : run)),
    ],
  ]
}

/** A button: `[ words ]`, the whole width in a grid cell or a form; swapped colours under focus. */
function button(ctx: Ctx): Line[] {
  const submit = ctx.attrs.submit === true
  const form = ctx.session.forms.at(-1)
  const sent = form !== undefined && ctx.session.sent.has(form)
  const { focused, pin } = take(ctx, (key) => {
    if (!pressing(key)) return false
    if (submit) {
      if (form === undefined || ctx.session.sent.has(form)) return false
      const action = ctx.session.submits.get(form)?.()
      ctx.session.sent.add(form)
      if (action) ctx.session.run(action)
      return true
    }
    const action = actionOf(ctx.node as UiNode, 'onpress', ctx.scope)
    if (action) ctx.session.run(action)
    return action !== undefined
  })
  // A solid button (the action that matters) is drawn in its colour, its brackets too; any other
  // keeps its colour to its words. Under focus it is one plate: a hue would part it.
  const solid = ctx.attrs.variant === 'solid'
  const hue = hueStyle(ctx.attrs.color) ?? (solid ? BOLD : undefined)
  const words = ctx
    .text()
    .map((run) => span(run.text, patch(patch(run.style, BOLD), focused ? {} : (hue ?? {}))))
  const edge = solid && hue ? hue : DIM
  const label: Line = [span(' ', PLAIN), ...words, span(' ', PLAIN)]
  const wide = ctx.session.wide > 0
  const inner = wide ? Math.max(lineWidth(label), ctx.width - 2) : lineWidth(label)
  const middle = wide ? centred(label, inner) : label
  if (focused)
    return [
      [
        span('[', pin(FOCUS)),
        ...middle.map((run) =>
          span(run.text, run.style.bold ? { bold: true, inverse: true } : { inverse: true }),
        ),
        span(']', FOCUS),
      ],
    ]
  return [
    [
      span('[', pin(edge)),
      ...middle.map((run) => (sent && submit ? span(run.text, DIM) : run)),
      span(']', edge),
    ],
  ]
}

/** An area pressed as a whole: its content centred in a frame, the frame in the accent under focus. */
function pressable(ctx: Ctx): Line[] {
  const { focused, pin } = take(ctx, (key) => {
    if (!pressing(key)) return false
    const action = actionOf(ctx.node as UiNode, 'onpress', ctx.scope)
    if (action) ctx.session.run(action)
    return action !== undefined
  })
  const rows = ctx.stack(ctx.width - 4)
  const framedRows = framed([[], ...rows, []], ctx.width, focused ? FOCUS : DIM, true)
  const [corner, ...top] = framedRows[0]!
  return [[span(corner!.text, pin(corner!.style)), ...top], ...framedRows.slice(1)]
}

/** A form: its fields; its submit runs `onsubmit` once, and the answered form is drawn dim. */
function form(ctx: Ctx): Line[] {
  const key = `${(ctx.node as { position?: { start?: { offset?: number } } }).position?.start?.offset ?? 0}`
  ctx.session.submits.set(key, () => actionOf(ctx.node as UiNode, 'onsubmit', ctx.session.scope()))
  ctx.session.forms.push(key)
  ctx.session.wide++
  try {
    const rows = ctx.stack()
    return ctx.session.sent.has(key)
      ? rows.map((row) => row.map((run) => span(run.text, patch(run.style, DIM))))
      : rows
  } finally {
    ctx.session.wide--
    ctx.session.forms.pop()
  }
}

/** The rows of a control by its name; null for a name that is not one. */
export function controls(name: string, ctx: Ctx): Line[] | null {
  switch (name) {
    case 'slider':
      return slider(ctx)
    case 'input':
      return field(ctx, false)
    case 'textarea':
      return field(ctx, true)
    case 'radio':
    case 'checkbox':
    case 'switch':
      return choice(ctx, name)
    case 'button':
      return button(ctx)
    case 'pressable':
      return pressable(ctx)
    case 'form':
      return form(ctx)
    default:
      return null
  }
}
