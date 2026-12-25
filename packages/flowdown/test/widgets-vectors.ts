/**
 * The cases the Rust crate `flowdown-widgets` is held to, computed by this package: expressions
 * evaluated against one scope, replies' state declared, read and pressed, the sections' tags and
 * the prompt for a choice of sections. `scripts/widgets-vectors.ts` writes them to
 * `crates/flowdown-widgets/tests/vectors.json`; `src/widgets/vectors.test.ts` fails when that
 * file is not what this computes. Test and script only; nothing a bundle loads imports it.
 */
import { composePrompt, answerFormatPrompt } from '../src/prompt'
import { widgets, widgetPrompt, WIDGET_SECTIONS, type WidgetSection } from '../src/widgets'
import { evaluate } from '../src/widgets/expr/evaluate'
import { parseExpr } from '../src/widgets/expr/parse'
import { written } from '../src/widgets/expr/show'
import { isFn, isMadeAction, type Value } from '../src/widgets/expr/value'
import {
  applyAction,
  actionOf,
  createDeclarations,
  declare,
  logicOf,
  scopeOf,
  valueOf,
  type Effect,
  type UiNode,
} from '../src/widgets/runtime'
import { tagAttributes } from '../src/widgets/tag'
import { EXPRESSIONS, REPLIES, SCOPE, type Reply } from './widgets-cases'

export const WIDGET_VECTORS = new URL(
  '../../../crates/flowdown-widgets/tests/vectors.json',
  import.meta.url,
)

type Encoded =
  | null
  | boolean
  | string
  | { n: string }
  | Encoded[]
  | { rec: [string, Encoded][] }
  | {
      fn: true
    }
  | { action: unknown }

/** A number as its text, `-0` kept apart from `0`. */
const numberText = (n: number) => (Object.is(n, -0) ? '-0' : String(n))

/** A value as JSON can carry it exactly: numbers as their text, records with their keys in order. */
export function encode(v: Value | undefined): Encoded {
  if (v === null || v === undefined) return null
  if (typeof v === 'boolean' || typeof v === 'string') return v
  if (typeof v === 'number') return { n: numberText(v) }
  if (Array.isArray(v)) return v.map(encode)
  if (isFn(v)) return { fn: true }
  if (isMadeAction(v)) return { action: encodeAction(v as never) }
  return { rec: Object.entries(v).map(([key, item]) => [key, encode(item)]) }
}

function encodeAction(action: Record<string, unknown>): unknown {
  return Object.fromEntries(
    Object.entries(action).map(([key, item]) => [
      key,
      key === 'steps'
        ? (item as Record<string, unknown>[]).map(encodeAction)
        : key === 'action' || key === 'name' || key === 'text'
          ? item
          : key === 'args'
            ? (item as Value[]).map(encode)
            : encode(item as Value),
    ]),
  )
}

/** An encoded value back as a value: the scope is written once, for both sides. */
export function decode(e: Encoded): Value {
  if (e === null || typeof e === 'boolean' || typeof e === 'string') return e
  if (Array.isArray(e)) return e.map(decode)
  if ('n' in e) return Number(e.n)
  if ('rec' in e) return Object.fromEntries(e.rec.map(([key, item]) => [key, decode(item)]))
  throw new Error('a scope holds data only')
}

/** What an expression comes to: its value and how a page shows it, or that it fails. */
function outcome(source: string, scope: (name: string) => Value | undefined) {
  try {
    const value = evaluate(parseExpr(source), scope)
    return { value: encode(value), shown: written(value).text }
  } catch {
    return { error: true }
  }
}

function replyCase(reply: Reply) {
  const declared = createDeclarations()
  const values = new Map<string, Value>()
  const scope = (local: Record<string, Value> = {}) => scopeOf(values, declared, local)
  const node = (tag: string): UiNode => ({
    data: { component: { name: '', attributes: tagAttributes(tag) } },
  })
  for (const tag of reply.declare) {
    const kind = /^<let\b/.test(tag) ? 'let' : 'state'
    declare(declared, kind, node(tag), scope())
  }
  const steps = reply.steps.map((step) => {
    const local = Object.fromEntries(
      Object.entries(step.locals ?? {}).map(([key, item]) => [key, decode(item as Encoded)]),
    )
    if ('show' in step) {
      const value = valueOf(step.show, scope(local))
      return { show: value === undefined ? '' : written(value).text }
    }
    if ('logic' in step) {
      const logic = logicOf(step.logic, step.head, scope(local))
      return logic.kind === 'if'
        ? { if: logic.on }
        : { each: logic.items.map(encode), item: logic.item, index: logic.index ?? null }
    }
    if ('attribute' in step) {
      const raw = tagAttributes(step.attribute)
      const out: [string, Encoded][] = Object.entries(raw).map(([key, attr]) => [
        key,
        'flag' in attr
          ? true
          : 'text' in attr
            ? attr.text
            : encode(valueOf(attr.expr, scope(local))),
      ])
      return { attributes: out }
    }
    // A press: the action an `onpress` holds, applied; the values after it and what it asks.
    const action = actionOf(node(step.press), 'onpress', scope(local))
    const effects: Effect[] = []
    if (action) applyAction(values, declared, action, effects)
    return {
      pressed: action !== undefined,
      values: [...values.entries()].map(([key, item]) => [key, encode(item)]),
      effects: effects.map((effect) =>
        effect.type === 'send'
          ? {
              send: effect.text,
              data: effect.data === undefined ? null : encode(effect.data),
            }
          : { app: effect.name, args: effect.args.map(encode) },
      ),
    }
  })
  return { declare: reply.declare, steps: reply.steps, outcomes: steps }
}

const CHOICES: (WidgetSection[] | null)[] = [
  null,
  [],
  ...WIDGET_SECTIONS.map((section) => [section]),
  ['layout', 'figures'],
  ['input', 'forms'],
  ['forms', 'state'],
  ['state', 'logic', 'actions'],
  ['colors', 'layout', 'input'],
  ['layout', 'figures', 'input', 'forms', 'state', 'logic', 'actions'],
  ['practice', 'actions', 'state'],
]

function sectionCase(choice: WidgetSection[] | null) {
  const options = choice ? { sections: choice } : {}
  const extension = widgets(options)
  return {
    sections: choice,
    blocks: [...(extension.tags?.block ?? [])].toSorted(),
    inlines: [...(extension.tags?.inline ?? [])].toSorted(),
    colors: extension.colors,
    prompt: composePrompt(answerFormatPrompt({ math: true }), widgetPrompt({}, options)),
  }
}

/** Every case, as `vectors.json` holds them. */
export function widgetVectors(): string {
  // Each name decoded once: a list read twice is the same list, as a reply's state is.
  const names = new Map(Object.entries(SCOPE).map(([key, item]) => [key, decode(item as Encoded)]))
  const scope = (name: string) => names.get(name)
  const vectors = {
    scope: SCOPE,
    expressions: EXPRESSIONS.map((source) => ({ source, ...outcome(source, scope) })),
    replies: REPLIES.map(replyCase),
    sections: CHOICES.map(sectionCase),
  }
  // ASCII alone, every other character escaped: the crate's files stay English (R5).
  const text = JSON.stringify(vectors, null, 1).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
  return `${text}\n`
}
