/**
 * The state of one reply's components, with no screen: the variables `<state>` declares, the
 * values `<let>` computes, what the reader changed, the names a `{#each}` gives each item, and
 * what an action does to them. Every renderer (React, a terminal, a host's own) draws from this
 * and sends the reader's presses back to it, so a reply behaves the same wherever it is drawn.
 *
 * Nothing here keeps time, reads a clock or touches a page: values in, values out.
 */
import { createBoundedCache } from '../core/bounded-cache'
import type { RawAttribute } from './tag'
import { fits, metered, type Meter } from './expr/budget'
import { evaluate } from './expr/evaluate'
import { parseExpr, type Expr } from './expr/parse'
import { pressable, type Action, type Scope, type Value } from './expr/value'

/** What a reply declared as it was drawn: first values, and the expressions of `<let>`. */
export interface Declarations {
  state: Map<string, Value>
  lets: Map<string, Expr>
}

export const createDeclarations = (): Declarations => ({ state: new Map(), lets: new Map() })

/** What an action asks of the host once the values are set, in the order it was written. */
export type Effect =
  | { type: 'send'; text: string; data?: Record<string, Value> }
  | { type: 'app'; name: string; args: Value[] }

/** Expressions read once each: a reply is drawn again on every token and every press. */
const parsed = createBoundedCache<string, Expr | null>({ maxEntries: 2000 })
export function expressionOf(source: string): Expr | null {
  const kept = parsed.get(source)
  if (kept !== undefined) return kept
  let expr: Expr | null = null
  try {
    expr = parseExpr(source)
  } catch {
    expr = null
  }
  parsed.set(source, expr)
  return expr
}

/** A value of an expression, or undefined when it has none: one mistake leaves one blank. */
export function valueOf(source: string, scope: Scope): Value | undefined {
  const expr = expressionOf(source)
  if (expr === null) return undefined
  try {
    return evaluate(expr, scope)
  } catch {
    return undefined
  }
}

/**
 * What a name means: an item of a loop, a value the reader set, a declared one, a `<let>`. A
 * `<let>` that reaches itself as it is computed has no value; one that holds a function which calls
 * itself ends at the budget, which it shares with whatever names it (`expr/budget.ts`). `missed`
 * hears of a name that means nothing yet: one declared later changes what was drawn with it. `meter`
 * is what the reply's expressions may still spend in this frame.
 */
export function scopeOf(
  values: ReadonlyMap<string, Value>,
  declared: Declarations,
  local: Readonly<Record<string, Value>> = {},
  missed?: (name: string) => void,
  meter?: Meter,
): Scope {
  const busy = new Set<string>()
  const scope: Scope = (name) => {
    if (Object.hasOwn(local, name)) return local[name]
    if (values.has(name)) return values.get(name)
    if (declared.state.has(name)) return declared.state.get(name)
    const computed = declared.lets.get(name)
    if (computed === undefined) missed?.(name)
    if (computed === undefined || busy.has(name)) return undefined
    busy.add(name)
    try {
      return evaluate(computed, scope)
    } catch {
      return null
    } finally {
      busy.delete(name)
    }
  }
  return meter ? metered(scope, meter) : scope
}

/** The component a node of the tree is, as the parser left it. */
export interface UiNode {
  data?: {
    component?: { name: string; attributes: Record<string, RawAttribute>; closed?: boolean }
    [key: string]: unknown
  }
}

/** The raw attributes, for a declaration (`<state>`) or an action (`onpress`) read later. */
export const rawAttributes = (node: UiNode | undefined): Record<string, RawAttribute> =>
  node?.data?.component?.attributes ?? {}

/** A component's attributes with their expressions computed. */
export function attributesOf(
  node: UiNode | undefined,
  scope: Scope,
): Record<string, Value | undefined> {
  const out: Record<string, Value | undefined> = {}
  for (const [key, raw] of Object.entries(rawAttributes(node)))
    out[key] = 'flag' in raw ? true : 'text' in raw ? raw.text : valueOf(raw.expr, scope)
  return out
}

/**
 * A written value as a value: a bare `age=29` is a number, as `age={29}` is; a quoted one is
 * text, as in HTML and JSX (`cur="0"` is the text a display shows).
 */
const literal = (raw: RawAttribute, scope: Scope): Value | undefined => {
  if ('flag' in raw) return true
  if ('expr' in raw) return valueOf(raw.expr, scope)
  return raw.bare && raw.text !== '' && Number.isFinite(Number(raw.text))
    ? Number(raw.text)
    : raw.text
}

/**
 * Declares a `<state>` or a `<let>` as the reply is drawn, so a block below sees it. A state's
 * first value is kept: a reply drawn again does not reset what it started with.
 */
export function declare(
  declared: Declarations,
  kind: 'state' | 'let',
  node: UiNode | undefined,
  scope: Scope,
): void {
  for (const [name, raw] of Object.entries(rawAttributes(node))) {
    if (kind === 'let') {
      const expr = 'expr' in raw ? expressionOf(raw.expr) : null
      if (expr !== null) declared.lets.set(name, expr)
    } else if (!declared.state.has(name)) declared.state.set(name, literal(raw, scope) ?? null)
  }
}

/** The action an attribute holds (`onpress`, `onsubmit`), computed where it is pressed. */
export function actionOf(node: UiNode | undefined, key: string, scope: Scope): Action | undefined {
  const raw = rawAttributes(node)[key]
  if (raw === undefined || !('expr' in raw)) return undefined
  const value = valueOf(raw.expr, scope)
  return pressable(value) ? value : undefined
}

/**
 * Applies an action to `values` (changed in place). Every step reads what was there before the
 * press; what the host is asked to do is added to `effects`, to be done after the values are set
 * (`host.ts` hands it over).
 */
export function applyAction(
  values: Map<string, Value>,
  declared: Declarations,
  action: Action,
  effects: Effect[],
): void {
  const current = (name: string) =>
    values.has(name) ? values.get(name)! : (declared.state.get(name) ?? null)
  switch (action.action) {
    case 'set':
      values.set(action.name, action.value)
      return
    case 'toggle':
      values.set(action.name, !current(action.name))
      return
    case 'push': {
      const list = current(action.name)
      const pushed = [...(Array.isArray(list) ? list : []), action.value].slice(-10_000)
      // A list pushed into itself, press after press, stops growing at the limits.
      if (fits(pushed)) values.set(action.name, pushed)
      return
    }
    case 'send':
      effects.push(
        action.data === undefined
          ? { type: 'send', text: action.text }
          : { type: 'send', text: action.text, data: action.data },
      )
      return
    case 'app':
      effects.push({ type: 'app', name: action.name, args: action.args })
      return
    case 'seq':
      for (const step of action.steps) applyAction(values, declared, step, effects)
  }
}

/** A name a bound field may set: a variable's, never a path or an expression. */
export const bindingOf = (value: Value | undefined): string | undefined =>
  typeof value === 'string' && /^[A-Za-z_$][\w$]*$/.test(value) ? value : undefined

/** What `{#each list as item, i}` and `{#if test}` say, read from the head of the block. */
export function logicOf(
  kind: string,
  head: string,
  scope: Scope,
):
  | { kind: 'each'; items: Value[]; item: string; index: string | undefined }
  | { kind: 'if'; on: boolean } {
  if (kind === 'each') {
    const m = /^(.*?)\s+as\s+([A-Za-z_$][\w$]*)(?:\s*,\s*([A-Za-z_$][\w$]*))?\s*$/.exec(head)
    const list = m ? valueOf(m[1]!, scope) : undefined
    return {
      kind: 'each',
      items: Array.isArray(list) ? list.slice(0, MAX_ITEMS) : [],
      item: m?.[2] ?? 'item',
      index: m?.[3],
    }
  }
  return { kind: 'if', on: !!valueOf(head, scope) }
}

/** The most items a `{#each}` draws: a reply cannot make a renderer draw without end. */
export const MAX_ITEMS = 1000

/** The most items the `{#each}` blocks of one reply draw in all, nested or not. */
export const MAX_REPLY_ITEMS = 10_000

/**
 * What a reply's `{#each}` blocks have drawn in this frame, by block: each takes what it wants of
 * what is left. A block drawn again in the same frame (React may draw a component twice) takes
 * its own share again rather than more.
 */
export class ItemBudget {
  private readonly taken = new Map<string, number>()
  private total = 0

  /** A new frame: nothing drawn yet. */
  reset(): void {
    this.taken.clear()
    this.total = 0
  }

  /** How many items the block `id` drew. */
  given(id: string): number {
    return this.taken.get(id) ?? 0
  }

  /** How many of `wanted` items the block `id` may draw. */
  take(id: string, wanted: number): number {
    const before = this.taken.get(id) ?? 0
    const left = MAX_REPLY_ITEMS - (this.total - before)
    const given = Math.max(0, Math.min(wanted, left))
    this.taken.set(id, given)
    this.total += given - before
    return given
  }
}
