/**
 * What an evaluation may spend and make. One budget belongs to the outermost evaluation and to
 * everything it reaches (a `<let>` it names, a function it calls), so neither a chain of names nor
 * a function that calls itself starts afresh: fuel bounds the time, the steps inside one another
 * the stack. What it makes is bounded where it is made: a text's length, a list's items, how deep
 * a value nests and how much it holds. The Rust crate has the same limits (`eval/budget.rs`) and
 * pays the same for the same work, so a reply leaves the same blank in both.
 */
import { ExprError } from './parse'
import { MAX_TEXT, written } from './show'
import { functionDepth, isMadeAction, type Action, type Scope, type Value } from './value'

/** A step of the tree, an item, or 64 characters or values gone through, made or read by name. */
const FUEL = 200_000
/** What the expressions of one reply spend in a frame at most: twenty of them at their dearest. */
const REPLY_FUEL = 20 * FUEL
/** The most steps inside one another: what the crate's stack holds (`MAX_STEPS` there). */
const MAX_STEPS = 200
/** The most items a list an expression makes may hold. */
export const MAX_ITEMS = 10_000
/** How deep a value may nest: as deep as an expression can write one. */
const MAX_NEST = 64
/**
 * The most values one may hold in all, 64 characters of its texts counted as one and a value held
 * twice counted twice: a list of itself doubles at every step, and is written out whole.
 */
const MAX_HELD = 200_000

/** What `v` costs to copy beside its place: a text by its length, a list or a record is shared. */
const weight = (v: Value | undefined): number => (typeof v === 'string' ? v.length >> 6 : 0)

/** What the expressions of a part of a reply may spend, and have. */
export interface Meter {
  left(): number
  spend(fuel: number): void
}

/** The meter of a reply by the scope its expressions are evaluated in (`scopeOf`). */
const meters = new WeakMap<Scope, Meter>()

/** `scope`, what is evaluated in it paid from `meter`. */
export function metered(scope: Scope, meter: Meter): Scope {
  meters.set(scope, meter)
  return scope
}

/**
 * What a reply's expressions have spent in this frame, by the part that evaluated them: an
 * expression ends by itself, and thousands of them, one for each item of a loop, end here. A part
 * drawn again in the same frame (React may draw a component twice) gives back what it spent.
 */
export class ReplyFuel {
  private readonly parts = new Map<string, number>()
  spent = 0

  /** A new frame: nothing spent yet. */
  reset(): void {
    this.parts.clear()
    this.spent = 0
  }

  /** The part `id` is drawn anew, or is gone. */
  forget(id: string): void {
    this.spent -= this.parts.get(id) ?? 0
    this.parts.delete(id)
  }

  spend(id: string, fuel: number): void {
    this.parts.set(id, (this.parts.get(id) ?? 0) + fuel)
    this.spent += fuel
  }

  meter(id: string): Meter {
    return {
      left: () => Math.max(0, REPLY_FUEL - this.spent),
      spend: (fuel) => this.spend(id, fuel),
    }
  }
}

export class Budget {
  /** The steps being done, inside one another. */
  steps = 0

  constructor(private fuel = FUEL) {}

  /** What is left; none once more was asked for than there was. */
  get left(): number {
    return Math.max(0, this.fuel)
  }

  /** Spends `steps` of work; throws once the fuel is gone. NaN, a count of nothing, is free. */
  spend(steps: number): void {
    if (steps > 0) this.fuel -= steps
    if (this.fuel < 0) throw new ExprError('out of fuel')
  }

  /** One step inside those being done; `leave` when it gave its value. */
  enter(): void {
    if (this.steps >= MAX_STEPS) throw new ExprError('too deep')
    this.steps++
  }

  leave(): void {
    this.steps--
  }

  /** `v` as text inside an expression, which may not pass `MAX_TEXT`. */
  text(v: Value | undefined): string {
    const { text, whole, seen } = written(v)
    if (!whole) throw new ExprError('text too long')
    this.spend((text.length + seen) >> 6)
    return text
  }

  /** `v` read or made by a step: a text costs its length, as the crate copies it. */
  read(v: Value): Value {
    this.spend(weight(v))
    return v
  }

  /** Pays for going through `items` and copying them. */
  through(items: Iterable<Value>): void {
    let cost = 0
    for (const item of items) cost += 1 + weight(item)
    this.spend(cost)
  }

  /** `v`, a list, a record or an action just made, when it nests and holds no more than one may. */
  made<T extends Value>(v: T): T {
    this.deepest([checked(v)])
    return v
  }

  /** How deep the deepest of `values` nests, what they hold paid for; throws past the limits. */
  deepest(values: Iterable<Value>): number {
    const room = { left: MAX_HELD }
    let depth = 0
    for (const value of values) depth = Math.max(depth, nest(value, 0, room))
    this.spend((MAX_HELD - room.left) >> 6)
    return depth
  }
}

/** The budget of the evaluation being done; evaluating never waits, so there is one at most. */
let current: Budget | null = null

/**
 * Does `work` on the budget of the evaluation it is part of, or on a new one when of none: a whole
 * one, or what the reply whose `scope` it is has left in this frame.
 */
export function budgeted<T>(scope: Scope, work: (budget: Budget) => T): T {
  const outer = current
  const meter = outer === null ? meters.get(scope) : undefined
  const given = Math.min(FUEL, meter?.left() ?? FUEL)
  const budget = outer ?? new Budget(given)
  const steps = budget.steps
  current = budget
  try {
    return work(budget)
  } finally {
    // A `<let>` that failed inside is one blank to the expression that named it, which goes on.
    budget.steps = steps
    current = outer
    meter?.spend(given - budget.left)
  }
}

/** `v`, when it holds no text and no list past the limits. */
export function checked<T extends Value>(v: T): T {
  if (typeof v === 'string' && v.length > MAX_TEXT) throw new ExprError('text too long')
  if (Array.isArray(v) && v.length > MAX_ITEMS) throw new ExprError('list too long')
  return v
}

/** Whether `v` nests no deeper and holds no more than an expression may make. */
export function fits(v: Value): boolean {
  try {
    nest(v, 0, { left: MAX_HELD })
    return true
  } catch {
    return false
  }
}

/** The values an action holds, the names and texts it was given among them. */
function held(action: Action): Value[] {
  switch (action.action) {
    case 'set':
    case 'push':
      return [action.name, action.value]
    case 'send':
      return action.data === undefined ? [action.text] : [action.text, action.data]
    case 'app':
      return [action.name, ...action.args]
    case 'seq':
      return action.steps
    case 'toggle':
      return [action.name]
  }
}

/** How deep `v` nests, `above` values around it already; `room` is what may still be counted. */
function nest(v: Value, above: number, room: { left: number }): number {
  room.left -= 1 + weight(v)
  if (room.left < 0) throw new ExprError('value too large')
  if (typeof v !== 'object' || v === null) return 0
  const known = functionDepth(v)
  if (above + (known ?? 1) > MAX_NEST) throw new ExprError('value too deep')
  if (known !== undefined) return known
  const record = !Array.isArray(v) && !isMadeAction(v)
  if (record) for (const key of Object.keys(v)) room.left -= weight(key)
  const inner = Array.isArray(v) ? v : isMadeAction(v) ? held(v) : Object.values(v)
  let depth = 0
  for (const item of inner) depth = Math.max(depth, nest(item, above + 1, room))
  return depth + 1
}
