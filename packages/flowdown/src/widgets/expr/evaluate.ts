/**
 * Evaluates an expression tree against a scope. Every step costs fuel, and the steps inside one
 * another are counted: one budget (`budget.ts`) for an expression and all it reaches, its `<let>`s
 * and the functions it calls, itself among them. So no expression a model writes can hang the page
 * or the terminal or run out of stack. Time and randomness are not here: the host passes them in
 * as data.
 *
 * An action (`set`, `toggle`, `push`, `seq`, `send`) evaluates to a description of the change, not
 * the change: the runtime applies it when the reader presses, and the host decides what `send`
 * and its own actions may do.
 */
import { budgeted, checked, type Budget } from './budget'
import { builtin, method, num as numberOf } from './builtins'
import { ExprError, type Expr } from './parse'
import { written } from './show'
import {
  isFn,
  isRecord,
  madeAction,
  madeFunction,
  pressable,
  type Action,
  type Scope,
  type Value,
} from './value'

/** A value as the page shows it: at most `MAX_TEXT` characters (`show.ts`). */
export const show = (v: Value | undefined): string => written(v).text

const ACTIONS = new Set(['set', 'toggle', 'push', 'seq', 'send'])

/**
 * The names a call gave its function's parameters, by the scope its body reads: what a function
 * written there holds on to.
 */
const calls = new WeakMap<Scope, { own: Map<string, Value>; up: Scope }>()

/** The values a function written in `scope` holds. */
function* captured(scope: Scope): Generator<Value> {
  for (let at = calls.get(scope); at !== undefined; at = calls.get(at.up)) yield* at.own.values()
}

/** Evaluates `expr`; throws `ExprError` on a mistake or past a limit of its budget. */
export function evaluate(expr: Expr, root: Scope): Value {
  return budgeted(root, (budget) => evaluateOn(budget, expr, root))
}

function evaluateOn(budget: Budget, expr: Expr, root: Scope): Value {
  const spend = (steps: number) => budget.spend(steps)
  const textOf = (v: Value | undefined) => budget.text(v)
  const num = (v: Value) => numberOf(budget, v)
  const made = <T extends Value>(v: T) => budget.made(v)
  const call = (f: Value, args: Value[]): Value => {
    if (!isFn(f)) throw new ExprError('not a function')
    spend(f.params.length)
    const own = new Map(f.params.map((p, i) => [p, args[i] ?? null]))
    const scope: Scope = (n) => (own.has(n) ? own.get(n) : f.scope(n))
    calls.set(scope, { own, up: f.scope })
    return ev(f.body, scope)
  }
  const nameOf = (e: Expr | undefined): string => {
    if (e?.k === 'id') return e.name
    if (e?.k === 'lit' && typeof e.v === 'string') return e.v
    throw new ExprError('an action names a variable')
  }
  const action = (name: string, args: Expr[], scope: Scope): Action => {
    if (name === 'set')
      return {
        action: 'set',
        name: nameOf(args[0]),
        value: ev(args[1] ?? { k: 'lit', v: null }, scope),
      }
    if (name === 'push')
      return {
        action: 'push',
        name: nameOf(args[0]),
        value: ev(args[1] ?? { k: 'lit', v: null }, scope),
      }
    if (name === 'toggle') return { action: 'toggle', name: nameOf(args[0]) }
    if (name === 'send') {
      const text = textOf(ev(args[0] ?? { k: 'lit', v: '' }, scope))
      const data = args[1] === undefined ? undefined : ev(args[1], scope)
      return isRecord(data) ? { action: 'send', text, data } : { action: 'send', text }
    }
    const steps: Action[] = []
    for (const a of args) {
      const v = ev(a, scope)
      if (pressable(v)) steps.push(v)
    }
    return { action: 'seq', steps }
  }
  const ev = (e: Expr, scope: Scope): Value => {
    spend(1)
    budget.enter()
    const value = budget.read(step(e, scope))
    budget.leave()
    return value
  }
  const step = (e: Expr, scope: Scope): Value => {
    switch (e.k) {
      case 'lit':
        return e.v as Value
      case 'id': {
        const v = scope(e.name)
        if (v !== undefined) return v
        if (e.name === 'Math') return null
        throw new ExprError(`unknown ${e.name}`)
      }
      case 'list':
        return made(
          e.items.flatMap((x) => {
            if (x.k !== 'spread') return [ev(x, scope)]
            const v = ev(x.a, scope)
            if (!Array.isArray(v)) throw new ExprError('spread of a non-list')
            budget.through(v)
            return v
          }),
        )
      case 'rec': {
        const out: Record<string, Value> = {}
        for (const entry of e.entries) {
          if (Array.isArray(entry)) {
            budget.read(entry[0])
            out[entry[0]] = ev(entry[1], scope)
          } else {
            const v = ev(entry.a, scope)
            if (!isRecord(v)) throw new ExprError('spread of a non-record')
            for (const key of Object.keys(v)) budget.read(key)
            budget.through(Object.values(v))
            Object.assign(out, v)
          }
        }
        return made(out)
      }
      case 'tpl':
        return checked(
          e.parts.map((p) => (typeof p === 'string' ? p : textOf(ev(p, scope)))).join(''),
        )
      case 'un': {
        const a = ev(e.a, scope)
        return e.op === '!' ? !a : e.op === '-' ? -num(a) : num(a)
      }
      case 'cond':
        return ev(ev(e.test, scope) ? e.yes : e.no, scope)
      case 'fn': {
        const held = [...captured(scope)]
        budget.through(held)
        return madeFunction(
          { fn: true, params: e.params, body: e.body, scope },
          1 + budget.deepest(held),
        )
      }
      case 'get': {
        const obj = ev(e.obj, scope)
        const key = ev(e.key, scope)
        if (obj === null && e.obj.k === 'id' && e.obj.name === 'Math') return null
        if (Array.isArray(obj) || typeof obj === 'string')
          return key === 'length' ? obj.length : ((obj as Value[])[num(key)] ?? null)
        if (isRecord(obj)) {
          const name = textOf(key)
          return Object.hasOwn(obj, name) ? ((obj as Record<string, Value>)[name] ?? null) : null
        }
        return null
      }
      case 'call': {
        const f = e.fn
        if (f.k === 'id' && ACTIONS.has(f.name) && scope(f.name) === undefined) {
          // What it is given is a step inside the action, as well as inside the call.
          budget.enter()
          const value = made(madeAction(action(f.name, e.args, scope)))
          budget.leave()
          return value
        }
        const args = e.args.map((x) => ev(x, scope))
        if (f.k === 'get' && f.obj.k === 'id' && f.obj.name === 'Math') {
          return builtin(budget, textOf(ev(f.key, scope)), args)
        }
        if (f.k === 'get' && f.obj.k === 'id' && f.obj.name === 'app') {
          // Any name: whether the host takes it is its policy's call (`widgets/host.ts`).
          return made(madeAction({ action: 'app', name: textOf(ev(f.key, scope)), args }))
        }
        if (f.k === 'get')
          return method(budget, ev(f.obj, scope), textOf(ev(f.key, scope)), args, call)
        if (f.k === 'id') {
          const own = scope(f.name)
          return own === undefined ? builtin(budget, f.name, args) : call(own, args)
        }
        throw new ExprError('not a function')
      }
      case 'bin': {
        if (e.op === '&&') {
          const a = ev(e.a, scope)
          return a ? ev(e.b, scope) : a
        }
        if (e.op === '||') return ev(e.a, scope) || ev(e.b, scope)
        if (e.op === '??') return ev(e.a, scope) ?? ev(e.b, scope)
        const a = ev(e.a, scope)
        const b = ev(e.b, scope)
        switch (e.op) {
          case '+':
            return typeof a === 'string' || typeof b === 'string'
              ? checked(textOf(a) + textOf(b))
              : num(a) + num(b)
          case '-':
            return num(a) - num(b)
          case '*':
            return num(a) * num(b)
          case '/':
            return num(a) / num(b)
          case '%':
            return num(a) % num(b)
          case '==':
          case '===':
            return (
              a === b ||
              (a !== null &&
                b !== null &&
                typeof a !== 'object' &&
                typeof b !== 'object' &&
                String(a) === String(b) &&
                typeof a === typeof b)
            )
          case '!=':
          case '!==':
            return !(a === b)
          case '<':
            return typeof a === 'string' && typeof b === 'string' ? a < b : num(a) < num(b)
          case '<=':
            return typeof a === 'string' && typeof b === 'string' ? a <= b : num(a) <= num(b)
          case '>':
            return typeof a === 'string' && typeof b === 'string' ? a > b : num(a) > num(b)
          case '>=':
            return typeof a === 'string' && typeof b === 'string' ? a >= b : num(a) >= num(b)
        }
        throw new ExprError(`bad operator ${e.op}`)
      }
    }
  }
  return ev(expr, root)
}
