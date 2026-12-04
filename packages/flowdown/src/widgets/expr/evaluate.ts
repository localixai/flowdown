/**
 * Evaluates an expression tree against a scope. Every step costs fuel and the fuel is bounded, so
 * no expression a model writes can hang the page or the terminal; a function cannot reach itself,
 * so nothing recurses. Time and randomness are not here: the host passes them in as data.
 *
 * An action (`set`, `toggle`, `push`, `seq`, `send`) evaluates to a description of the change, not
 * the change: the runtime applies it when the reader presses, and the host decides what `send`
 * and its own actions may do.
 */
import { ExprError, type Expr } from './parse'
import { MAX_TEXT, written } from './show'

export type Value =
  | null
  | boolean
  | number
  | string
  | Value[]
  | { [key: string]: Value }
  | Fn
  | Action
export interface Fn {
  fn: true
  params: string[]
  body: Expr
  scope: Scope
}
export type Action =
  | { action: 'set'; name: string; value: Value }
  | { action: 'push'; name: string; value: Value }
  | { action: 'toggle'; name: string }
  | { action: 'send'; text: string; data?: Record<string, Value> }
  | { action: 'app'; name: string; args: Value[] }
  | { action: 'seq'; steps: Action[] }

export type Scope = (name: string) => Value | undefined

const FUEL = 200_000
const MAX_ITEMS = 10_000

const isFn = (v: unknown): v is Fn => typeof v === 'object' && v !== null && 'fn' in v
/** A plain record: what `send`'s data may be. */
const isRecord = (v: Value | undefined): v is Record<string, Value> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !isFn(v) && !isAction(v)
export const isAction = (v: unknown): v is Action =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && 'action' in v

const num = (v: Value): number =>
  typeof v === 'number' ? v : typeof v === 'boolean' ? +v : Number(v ?? 0)
/** A value as the page shows it: at most `MAX_TEXT` characters (`show.ts`). */
export const show = (v: Value | undefined): string => written(v).text

/** A value as text inside an expression, which may not pass `MAX_TEXT`. */
const str = (v: Value | undefined): string => {
  const out = written(v)
  if (!out.whole) throw new ExprError('text too long')
  return out.text
}

/** The items' texts joined by `by`, failing once the text passes `MAX_TEXT`. */
const join = (items: readonly Value[], by: string): string => {
  let out = ''
  for (const [i, item] of items.entries()) {
    out += (i > 0 ? by : '') + str(item)
    if (out.length > MAX_TEXT) throw new ExprError('text too long')
  }
  return out
}

const checked = <T extends Value>(v: T): T => {
  if (typeof v === 'string' && v.length > MAX_TEXT) throw new ExprError('text too long')
  if (Array.isArray(v) && v.length > MAX_ITEMS) throw new ExprError('list too long')
  return v
}

const ACTIONS = new Set(['set', 'toggle', 'push', 'seq', 'send'])

/** Evaluates `expr`; throws `ExprError` on a mistake or when the fuel runs out. */
export function evaluate(expr: Expr, root: Scope): Value {
  let fuel = FUEL
  // A step of work a builtin does costs as a step of the expression: an item, or 64 characters.
  const spend = (steps: number) => {
    fuel -= steps
    if (fuel < 0) throw new ExprError('out of fuel')
  }
  // A builtin given a list goes through it once.
  const spent = (args: Value[]): Value[] => {
    for (const a of args) if (Array.isArray(a)) spend(a.length)
    return args
  }
  const textOf = (v: Value | undefined): string => {
    const text = str(v)
    spend(text.length >> 6)
    return text
  }
  const call = (f: Value, args: Value[]): Value => {
    if (!isFn(f)) throw new ExprError('not a function')
    const own = new Map(f.params.map((p, i) => [p, args[i] ?? null]))
    return ev(f.body, (n) => (own.has(n) ? own.get(n) : f.scope(n)))
  }
  const BUILTINS: Record<string, (...a: Value[]) => Value> = {
    range: (a, b, s) => {
      const [from, to, step] =
        b === undefined ? [0, num(a), 1] : [num(a), num(b), s === undefined ? 1 : num(s)]
      if (step <= 0 || (to - from) / step > MAX_ITEMS) throw new ExprError('bad range')
      spend(Math.max(0, (to - from) / step))
      const out: number[] = []
      for (let x = from; x < to; x += step) out.push(x)
      return out
    },
    round: (x, d) => {
      const f = 10 ** num(d ?? 0)
      return Math.round(num(x) * f) / f
    },
    min: (...a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a).map(num)),
    max: (...a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a).map(num)),
    sum: (l) => (Array.isArray(l) ? l.reduce<number>((s, x) => s + num(x), 0) : num(l)),
    avg: (l) =>
      Array.isArray(l) && l.length > 0 ? l.reduce<number>((s, x) => s + num(x), 0) / l.length : 0,
    abs: (x) => Math.abs(num(x)),
    floor: (x) => Math.floor(num(x)),
    ceil: (x) => Math.ceil(num(x)),
    sqrt: (x) => Math.sqrt(num(x)),
    pow: (x, y) => num(x) ** num(y),
    String: (x) => textOf(x),
    Number: (x) => num(x),
    format: (x, d) => num(x).toFixed(num(d ?? 2)),
  }
  const method = (obj: Value, name: string, args: Value[]): Value => {
    if (typeof obj === 'number') {
      if (name === 'toFixed') return obj.toFixed(Math.min(20, Math.max(0, num(args[0] ?? 0))))
      if (name === 'toString') return textOf(obj)
    }
    if (typeof obj === 'string') {
      const s = obj
      spend(s.length >> 6)
      switch (name) {
        case 'includes':
          return s.includes(textOf(args[0] ?? ''))
        case 'startsWith':
          return s.startsWith(textOf(args[0] ?? ''))
        case 'endsWith':
          return s.endsWith(textOf(args[0] ?? ''))
        case 'slice':
          return s.slice(num(args[0] ?? 0), args[1] === undefined ? undefined : num(args[1]))
        case 'split':
          return checked(s.split(textOf(args[0] ?? '')))
        case 'toUpperCase':
          return s.toUpperCase()
        case 'toLowerCase':
          return s.toLowerCase()
        case 'trim':
          return s.trim()
        case 'replace':
          return join(s.split(textOf(args[0] ?? '')), textOf(args[1] ?? ''))
        case 'padStart': {
          const width = num(args[0] ?? 0)
          if (width > MAX_TEXT) throw new ExprError('text too long')
          return s.padStart(width, textOf(args[1] ?? ' '))
        }
      }
    }
    if (Array.isArray(obj)) {
      const l = obj
      spend(l.length)
      const f = args[0] ?? null
      switch (name) {
        case 'map':
          return checked(l.map((x, i) => call(f, [x, i])))
        case 'filter':
          return l.filter((x, i) => !!call(f, [x, i]))
        case 'find':
          return l.find((x, i) => !!call(f, [x, i])) ?? null
        case 'some':
          return l.some((x, i) => !!call(f, [x, i]))
        case 'every':
          return l.every((x, i) => !!call(f, [x, i]))
        case 'reduce':
          return l.reduce<Value>((acc, x, i) => call(f, [acc, x, i]), args[1] ?? null)
        case 'includes':
          return l.some((x) => x === (args[0] ?? null))
        case 'indexOf':
          return l.indexOf(args[0] ?? null)
        case 'slice':
          return l.slice(num(args[0] ?? 0), args[1] === undefined ? undefined : num(args[1]))
        case 'join':
          return join(l, args[0] === undefined ? ',' : textOf(args[0]))
        case 'concat':
          return checked(l.concat(...args.map((a) => (Array.isArray(a) ? a : [a]))))
        case 'reverse':
          return l.toReversed()
      }
    }
    throw new ExprError(`no method ${name}`)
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
      if (isAction(v)) steps.push(v)
    }
    return { action: 'seq', steps }
  }
  const ev = (e: Expr, scope: Scope): Value => {
    if (--fuel < 0) throw new ExprError('out of fuel')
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
        return checked(
          e.items.flatMap((x) => {
            if (x.k !== 'spread') return [ev(x, scope)]
            const v = ev(x.a, scope)
            if (!Array.isArray(v)) throw new ExprError('spread of a non-list')
            spend(v.length)
            return v
          }),
        )
      case 'rec': {
        const out: Record<string, Value> = {}
        for (const entry of e.entries) {
          if (Array.isArray(entry)) out[entry[0]] = ev(entry[1], scope)
          else {
            const v = ev(entry.a, scope)
            if (v === null || typeof v !== 'object' || Array.isArray(v) || isAction(v))
              throw new ExprError('spread of a non-record')
            spend(Object.keys(v).length)
            Object.assign(out, v)
          }
        }
        return out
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
      case 'fn':
        return { fn: true, params: e.params, body: e.body, scope }
      case 'get': {
        const obj = ev(e.obj, scope)
        const key = ev(e.key, scope)
        if (obj === null && e.obj.k === 'id' && e.obj.name === 'Math') return null
        if (Array.isArray(obj) || typeof obj === 'string')
          return key === 'length' ? obj.length : ((obj as Value[])[num(key)] ?? null)
        if (typeof obj === 'object' && obj !== null && !isFn(obj) && !isAction(obj))
          return Object.hasOwn(obj, textOf(key))
            ? ((obj as Record<string, Value>)[textOf(key)] ?? null)
            : null
        return null
      }
      case 'call': {
        const f = e.fn
        if (f.k === 'id' && ACTIONS.has(f.name) && scope(f.name) === undefined)
          return action(f.name, e.args, scope)
        const args = e.args.map((x) => ev(x, scope))
        if (f.k === 'get' && f.obj.k === 'id' && f.obj.name === 'Math') {
          const name = textOf(ev(f.key, scope))
          const builtin = BUILTINS[name]
          if (builtin) return builtin(...spent(args))
          throw new ExprError(`no Math.${name}`)
        }
        if (f.k === 'get' && f.obj.k === 'id' && f.obj.name === 'app') {
          // Any name: whether the host takes it is its policy's call (`widgets/host.ts`).
          return { action: 'app', name: textOf(ev(f.key, scope)), args }
        }
        if (f.k === 'get') return method(ev(f.obj, scope), textOf(ev(f.key, scope)), args)
        if (f.k === 'id') {
          const own = scope(f.name)
          if (own !== undefined) return call(own, args)
          const builtin = BUILTINS[f.name]
          if (builtin) return builtin(...spent(args))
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
