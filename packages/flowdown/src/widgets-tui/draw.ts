/**
 * flowdown's components as terminal rows: panels in rounded frames, rows and grids in columns,
 * titles in bold and captions dim, figures as numbers and bars. What a component holds is drawn
 * by the terminal renderer itself (`draw.blocks`), so Markdown inside a card is drawn as anywhere.
 *
 * Children are stacked with the air a page puts between them: a caption keeps to what it is
 * under, a field to its question, the boxes of one list to each other; other parts have a blank
 * row between.
 */
import type { Node } from '../engine/types'
import { hueStyle, type ComponentDrawer } from '../tui/render'
import { BOLD, DIM, patch, PLAIN, type Line } from '../tui/style'
import { show } from '../widgets/expr/evaluate'
import type { Scope, Value } from '../widgets/expr/value'
import { attributesOf, bindingOf, declare, logicOf, valueOf, type UiNode } from '../widgets/runtime'
import { controls } from './controls'
import { besides, columns, framed, padded, restyled, span, widest } from './layout'
import type { Session } from './session'
import { fit } from '../tui/wrap'

/** What one component is drawn with. */
export interface Ctx {
  node: Node
  width: number
  attrs: Record<string, Value | undefined>
  scope: Scope
  session: Session
  /** Draws nodes of the tree as rows: Markdown by the renderer, components by this drawer. */
  blocks: (nodes: Node[], width: number) => Line[]
  /** What the component holds, stacked at `width`. */
  stack: (width?: number) => Line[]
  /** What the component holds as one row: a button's label. */
  text: () => Line
}

const BLOCK = new Set([
  'paragraph',
  'heading',
  'list',
  'blockquote',
  'code',
  'math',
  'table',
  'thematicBreak',
  'html',
  'logic',
  'footnotes',
])
const isBlock = (node: Node) =>
  BLOCK.has(node.type) || (node.type === 'component' && !componentOf(node)?.inline)
const componentOf = (node: Node) =>
  (node.data as UiNode['data'] & { component?: { inline?: boolean } })?.component

/** A component's name, or what its loop repeats (`{#each}` of checkboxes is a list of checkboxes). */
function kindOf(node: Node): string {
  if (node.type === 'component') return componentOf(node)?.name ?? ''
  if (node.type === 'logic')
    return node.children?.[0]?.children?.find((child) => child.type === 'component')
      ? kindOf(node.children[0]!.children!.find((child) => child.type === 'component')!)
      : 'logic'
  return node.type
}

const FIELDS = new Set([
  'input',
  'textarea',
  'slider',
  'radio-group',
  'checkbox',
  'switch',
  'progress',
  'chart',
])
const CHOICES = new Set(['checkbox', 'radio', 'switch'])
const HEADS = new Set(['title', 'caption', 'paragraph', 'heading'])

/** Whether `next` keeps to `before` with no blank row between. */
const tight = (before: string, next: string) =>
  next === 'caption' ||
  next === 'progress' ||
  (before === 'caption' && next === 'title') ||
  (HEADS.has(before) && FIELDS.has(next)) ||
  (CHOICES.has(before) && CHOICES.has(next)) ||
  (before === 'radio-group' && next === 'input')

/** The tree with each `{value}` written as its text, here; a component inside computes its own. */
export function resolved(nodes: Node[], scope: Scope): Node[] {
  return nodes.map((node) => {
    if (node.type === 'value') {
      const source = (node.data as { value?: string } | undefined)?.value ?? ''
      const value = valueOf(source, scope)
      return { type: 'text', value: value === undefined ? '' : show(value) }
    }
    if (!node.children || (isBlock(node) && (node.type === 'component' || node.type === 'logic')))
      return node
    return { ...node, children: resolved(node.children, scope) }
  })
}

/** Inlines next to each other made into a paragraph: a one-line component holds them bare. */
function grouped(nodes: Node[]): Node[] {
  const out: Node[] = []
  let inline: Node[] = []
  const close = () => {
    if (inline.length > 0) out.push({ type: 'paragraph', children: inline })
    inline = []
  }
  for (const node of nodes) {
    if (isBlock(node)) {
      close()
      out.push(node)
    } else inline.push(node)
  }
  close()
  return out
}

/** The blank row between two parts: one row, so a frame kept by its rows keeps it too. */
const AIR: Line = []

/** `nodes` drawn one under another at `width`, with the air between them. */
export function stacked(
  nodes: Node[],
  width: number,
  session: Session,
  blocks: Ctx['blocks'],
): Line[] {
  const out: Line[] = []
  let before: string | null = null
  for (const node of grouped(nodes)) {
    // A part is kept by its node as parsed: the same object while a growing component's piece
    // is read again (`document/component.ts`); its values are worked out when it is drawn.
    const rows = session.part(node, width, () => blocks(resolved([node], session.scope()), width))
    if (rows.length === 0) continue
    const kind = kindOf(node)
    if (before !== null && !tight(before, kind)) out.push(AIR)
    out.push(...rows)
    before = kind
  }
  return out
}

/** A loop's or a choice's branches. */
function logic(ctx: Ctx): Line[] {
  const raw = (ctx.node.data as { logic?: { kind: string; head: string } } | undefined)?.logic
  const [then, otherwise] = ctx.node.children ?? []
  const shown = logicOf(raw?.kind ?? 'if', raw?.head ?? '', ctx.scope)
  const draw = (branch: Node | undefined) =>
    branch ? stacked(branch.children ?? [], ctx.width, ctx.session, ctx.blocks) : []
  if (shown.kind === 'if') return draw(shown.on ? then : otherwise)
  if (shown.items.length === 0) return draw(otherwise)
  const allowed = ctx.session.items.take(String(ctx.session.loops++), shown.items.length)
  const items = shown.items
    .slice(0, allowed)
    .map((item, index) =>
      ctx.session.within(
        shown.index ? { [shown.item]: item, [shown.index]: index } : { [shown.item]: item },
        () => draw(then),
      ),
    )
  // Items of one row each are a list; taller ones have air between them.
  const apart = items.some((rows) => rows.length > 1)
  return items.flatMap((rows, index) => (apart && index > 0 ? [[], ...rows] : rows))
}

/** Children side by side: as wide as they are (buttons, `justify`), or in equal columns. */
function row(ctx: Ctx): Line[] {
  const kids = grouped(resolved(ctx.node.children ?? [], ctx.scope))
  const drawn = (width: number) =>
    kids.map((kid) => ctx.blocks([kid], width)).filter((rows) => rows.length > 0)
  const justify = typeof ctx.attrs.justify === 'string' ? ctx.attrs.justify : undefined
  const natural =
    justify !== undefined || kids.every((kid) => ['button', 'badge'].includes(kindOf(kid)))
  if (natural) {
    const cells = drawn(ctx.width)
    const widths = cells.map(widest)
    const used = widths.reduce((sum, w) => sum + w, 0)
    const free = ctx.width - used
    if (free >= 2 * (cells.length - 1)) {
      const gap =
        justify === 'between' && cells.length > 1 ? Math.floor(free / (cells.length - 1)) : 2
      const lead =
        justify === 'end'
          ? free - 2 * (cells.length - 1)
          : justify === 'center'
            ? Math.floor((free - 2 * (cells.length - 1)) / 2)
            : 0
      return besides(cells, widths, gap).map((r) =>
        lead > 0 ? [span(' '.repeat(lead), PLAIN), ...r] : r,
      )
    }
  }
  // Each child is drawn once, at its column's width: drawn first at the whole width to count
  // them, a row inside a row was drawn twice, and a row nested twelve deep four thousand times.
  // The columns are the children that draw (a `<state>` draws nothing); one that drew nothing
  // after all leaves its column to the others.
  const shown = kids.filter((kid) => !['state', 'let'].includes(componentOf(kid)?.name ?? ''))
  let widths = columns(shown.length, ctx.width, 3)
  if (widths === null) return stacked(ctx.node.children ?? [], ctx.width, ctx.session, ctx.blocks)
  let cells = drawn(widths[0]!)
  if (cells.length !== widths.length) {
    const fewer = columns(cells.length, ctx.width, 3)
    if (fewer === null) return stacked(ctx.node.children ?? [], ctx.width, ctx.session, ctx.blocks)
    if (fewer[0] !== widths[0]) cells = drawn(fewer[0]!)
    widths = fewer
  }
  return besides(cells, widths, 3)
}

/** How many columns a grid item takes (`span`), read from its attributes. */
function spanOf(node: Node, scope: Scope, most: number): number {
  const wanted = Number(attributesOf(node as UiNode, scope).span ?? 1)
  return Math.min(most, Math.max(1, Math.round(wanted) || 1))
}

/** Grid items, `columns` to a row of the grid; an item with `span` takes several. */
function grid(ctx: Ctx): Line[] {
  const items = (ctx.node.children ?? []).filter(
    (kid) => kid.type === 'component' || kid.type === 'logic',
  )
  const count = Math.min(12, Math.max(1, Math.round(Number(ctx.attrs.columns ?? 2)) || 2))
  const gap = 2
  const one = (columns(count, ctx.width, gap, 4) ?? columns(1, ctx.width, gap, 1)!)[0]!
  const per = Math.min(count, Math.max(1, Math.floor((ctx.width + gap) / (one + gap))))
  // Items laid out row by row, each as wide as the columns it takes and the gaps between them.
  const rows: { item: Node; width: number }[][] = [[]]
  let used = 0
  for (const item of items) {
    const taken = spanOf(item, ctx.scope, per)
    if (used + taken > per) {
      rows.push([])
      used = 0
    }
    rows.at(-1)!.push({ item, width: one * taken + gap * (taken - 1) })
    used += taken
  }
  const out: Line[] = []
  // What the columns leave of the width goes half to each side: the grid sits in the middle.
  const lead = Math.floor(Math.max(0, ctx.width - (per * one + gap * (per - 1))) / 2)
  ctx.session.wide++
  try {
    rows.forEach((placed, index) => {
      if (placed.length === 0) return
      const cells = placed.map(({ item, width }) => ctx.blocks([item], width))
      if (index > 0 && cells.some((cell) => cell.length > 1)) out.push([])
      for (const line of besides(
        cells,
        placed.map(({ width }) => width),
        gap,
      ))
        out.push(lead > 0 && line.length > 0 ? [span(' '.repeat(lead), PLAIN), ...line] : line)
    })
  } finally {
    ctx.session.wide--
  }
  return out
}

/** Rows set to the end of `width` (`align=end`) or its middle; as they are otherwise. */
function aligned(rows: Line[], align: Value | undefined, width: number): Line[] {
  if (align !== 'end' && align !== 'center') return rows
  return rows.map((line) => {
    const room = Math.max(0, width - widest([line]))
    const lead = align === 'end' ? room : Math.floor(room / 2)
    return lead > 0 ? [span(' '.repeat(lead), PLAIN), ...line] : line
  })
}

function metric(ctx: Ctx): Line[] {
  const { label, value, unit, color } = ctx.attrs
  const out: Line[] = []
  if (label !== undefined) out.push([span(show(label), DIM)])
  const figure: Line = [
    span(value === undefined ? '—' : show(value), patch(BOLD, hueStyle(color) ?? {})),
  ]
  if (unit !== undefined) figure.push(span(` ${show(unit)}`, DIM))
  out.push(figure)
  return out
}

function progress(ctx: Ctx): Line[] {
  const value = Number(ctx.attrs.value ?? 0) || 0
  const max = Number(ctx.attrs.max ?? 100) || 100
  const share = Math.min(1, Math.max(0, value / max))
  const out: Line[] = []
  if (ctx.attrs.label !== undefined) {
    const label = show(ctx.attrs.label)
    const count = `${show(value)} / ${show(max)}`
    const gap = Math.max(
      1,
      ctx.width - widest([[span(label, PLAIN)]]) - widest([[span(count, PLAIN)]]),
    )
    out.push([span(label, DIM), span(' '.repeat(gap), PLAIN), span(count, DIM)])
  }
  const room = Math.max(4, ctx.width)
  const full = Math.round(share * room)
  out.push([
    span('━'.repeat(full), hueStyle(ctx.attrs.color) ?? PLAIN),
    span('─'.repeat(room - full), DIM),
  ])
  return out
}

const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

/** A chart as bars across: a terminal draws a bar exactly, a line only roughly. */
function chart(ctx: Ctx): Line[] {
  const data = Array.isArray(ctx.attrs.data) ? ctx.attrs.data : []
  const x = typeof ctx.attrs.x === 'string' ? ctx.attrs.x : 'x'
  const y = (typeof ctx.attrs.y === 'string' ? ctx.attrs.y : 'y').split(',')[0]!.trim()
  const points = data.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return []
    const record = item as Record<string, Value>
    const v = Number(record[y])
    return Number.isFinite(v) ? [{ label: show(record[x] ?? ''), v }] : []
  })
  if (points.length === 0) return []
  const unit = ctx.attrs.unit === undefined ? '' : ` ${show(ctx.attrs.unit)}`
  const numbers = points.map((p) => `${Number(p.v.toFixed(2))}${unit}`)
  const labelWidth = Math.min(14, widest(points.map((p) => [span(p.label, PLAIN)])))
  const numberWidth = widest(numbers.map((n) => [span(n, PLAIN)]))
  const room = Math.max(4, ctx.width - labelWidth - numberWidth - 4)
  const top = Math.max(...points.map((p) => Math.abs(p.v))) || 1
  const style = hueStyle(ctx.attrs.color) ?? DIM
  return points.map((p, index) => {
    const eighths = Math.round((Math.abs(p.v) / top) * room * 8)
    const bar = '█'.repeat(Math.floor(eighths / 8)) + EIGHTHS[eighths % 8]
    return [
      ...padded([span(p.label, DIM)], labelWidth),
      span('  ', PLAIN),
      span(bar, style),
      span(` ${numbers[index]}`, DIM),
    ]
  })
}

/**
 * A component of the page's own, drawn in a terminal: its attributes computed, the width it has,
 * and what it holds as rows. Return rows; `hueStyle` gives a colour the reply named its terminal
 * colour.
 */
export type OwnDrawer = (part: {
  attrs: Record<string, Value | undefined>
  width: number
  /** What it holds, stacked at a width (its own by default). */
  stack: (width?: number) => Line[]
}) => Line[]

/** The drawer `createTerminalView` takes as `components`. */
/** The deepest components draw in one another; deeper, what they hold is its text. */
const MAX_NESTED = 12

/** The text a node holds, read without recursion, wrapped to `width`. */
function textOf(node: Node, width: number): Line[] {
  const words: string[] = []
  const todo: Node[] = [node]
  while (todo.length > 0) {
    const next = todo.pop()!
    if (typeof next.value === 'string' && next.type === 'text') words.push(next.value)
    for (let at = (next.children ?? []).length - 1; at >= 0; at--) todo.push(next.children![at]!)
  }
  const text = words.join(' ').replace(/\s+/g, ' ').trim()
  return text === '' ? [] : fit([span(text, PLAIN)], Math.max(1, width))
}

export function drawer(session: Session, own: Record<string, OwnDrawer> = {}): ComponentDrawer {
  const draw = drawOne(session, own)
  return (node, at) => {
    if (session.depth >= MAX_NESTED) return textOf(node, at.width)
    session.depth++
    try {
      return draw(node, at)
    } finally {
      session.depth--
    }
  }
}

function drawOne(session: Session, own: Record<string, OwnDrawer>): ComponentDrawer {
  return (node, draw) => {
    const scope = session.scope()
    const name = node.type === 'component' ? (componentOf(node)?.name ?? '') : ''
    // Before its attributes are computed: a `<let>` is computed where it is read.
    if (name === 'state' || name === 'let') {
      declare(session.declared, name, node as UiNode, scope)
      return []
    }
    const ctx: Ctx = {
      node,
      width: draw.width,
      attrs: attributesOf(node as UiNode, scope),
      scope,
      session,
      blocks: draw.blocks,
      stack: (width = draw.width) => stacked(node.children ?? [], width, session, draw.blocks),
      text: () => stacked(node.children ?? [], 1000, session, draw.blocks)[0] ?? [],
    }
    if (node.type === 'logic') return logic(ctx)
    switch (name) {
      case 'card': {
        // A tool's card is as narrow as one; a card inside a card is its screen.
        const wide =
          ctx.attrs.size === 'sm'
            ? Math.min(draw.width, 40)
            : ctx.attrs.size === 'md'
              ? Math.min(draw.width, 60)
              : draw.width
        return framed(ctx.stack(wide - 4), wide)
      }
      case 'col':
      case 'grid-item':
        return ctx.stack()
      case 'row':
        return row(ctx)
      case 'grid':
        return grid(ctx)
      case 'divider':
        return [[span('─'.repeat(draw.width), DIM)]]
      case 'title':
        return aligned(restyled(ctx.stack(), BOLD), ctx.attrs.align, draw.width)
      case 'caption':
        return aligned(restyled(ctx.stack(), DIM), ctx.attrs.align, draw.width)
      case 'metric':
        return aligned(metric(ctx), ctx.attrs.align, draw.width)
      case 'progress':
        return progress(ctx)
      case 'chart':
        return chart(ctx)
      case 'radio-group': {
        session.groups.push(bindingOf(ctx.attrs.bind))
        try {
          return ctx.stack()
        } finally {
          session.groups.pop()
        }
      }
      default: {
        // A control; a component of the page's own, by its drawer, or else what it holds.
        const drawn = controls(name, ctx)
        if (drawn !== null) return drawn
        const mine = Object.hasOwn(own, name) ? own[name] : undefined
        return mine ? mine({ attrs: ctx.attrs, width: draw.width, stack: ctx.stack }) : ctx.stack()
      }
    }
  }
}
