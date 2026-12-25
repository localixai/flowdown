/**
 * The functions a reply may call by name or on `Math`, and the methods of its numbers, texts and
 * lists. Each pays for the items and the characters it goes through.
 */
import { checked, MAX_ITEMS, type Budget } from './budget'
import { ExprError } from './parse'
import { MAX_TEXT } from './show'
import type { Value } from './value'

/** Calls a function the reply wrote. */
type Call = (f: Value, args: Value[]) => Value

/**
 * `Number(v)`, a text paid for by its length. A list is read as the text of its items joined by
 * commas: never a number when it holds two, and what the item reads as when it holds one. So it is
 * never joined, however much it holds.
 */
export function num(budget: Budget, v: Value): number {
  if (typeof v === 'number') return v
  let one: Value = v ?? null
  while (Array.isArray(one) && one.length === 1) one = one[0] ?? null
  if (typeof one === 'string') return Number(budget.read(one))
  if (Array.isArray(one)) return one.length === 0 ? 0 : Number.NaN
  // In a list `true` is read as its word, and -0 is written `0`.
  if (typeof one === 'boolean') return !Array.isArray(v) ? +one : Number.NaN
  return typeof one === 'number' ? one + 0 : one === null ? 0 : Number.NaN
}

/** The items' texts joined by `by`, failing once the text passes `MAX_TEXT`. */
const join = (budget: Budget, items: readonly Value[], by: string): string => {
  let out = ''
  for (const [i, item] of items.entries()) {
    out += (i > 0 ? by : '') + budget.text(item)
    if (out.length > MAX_TEXT) throw new ExprError('text too long')
  }
  return out
}

const BUILTINS: Record<string, (budget: Budget, ...a: Value[]) => Value> = {
  range: (budget, a, b, s) => {
    const n = (v: Value) => num(budget, v)
    const [from, to, step] =
      b === undefined ? [0, n(a), 1] : [n(a), n(b), s === undefined ? 1 : n(s)]
    if (step <= 0 || (to - from) / step > MAX_ITEMS) throw new ExprError('bad range')
    budget.spend((to - from) / step)
    const out: number[] = []
    for (let x = from; x < to; x += step) {
      // A step too small for a number this large leaves it where it was, without end.
      if (x + step === x) throw new ExprError('bad range')
      out.push(x)
    }
    return checked(out)
  },
  round: (b, x, d) => {
    const f = 10 ** num(b, d ?? 0)
    return Math.round(num(b, x) * f) / f
  },
  min: (b, ...a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a).map((v) => num(b, v))),
  max: (b, ...a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a).map((v) => num(b, v))),
  sum: (b, l) => (Array.isArray(l) ? l.reduce<number>((s, x) => s + num(b, x), 0) : num(b, l)),
  avg: (b, l) =>
    Array.isArray(l) && l.length > 0 ? l.reduce<number>((s, x) => s + num(b, x), 0) / l.length : 0,
  abs: (b, x) => Math.abs(num(b, x)),
  floor: (b, x) => Math.floor(num(b, x)),
  ceil: (b, x) => Math.ceil(num(b, x)),
  sqrt: (b, x) => Math.sqrt(num(b, x)),
  pow: (b, x, y) => num(b, x) ** num(b, y),
  String: (budget, x) => budget.text(x),
  Number: (b, x) => num(b, x),
  format: (b, x, d) => num(b, x).toFixed(num(b, d ?? 2)),
}

/** The builtin `name` called with `args`; a builtin given a list goes through it once. */
export function builtin(budget: Budget, name: string, args: Value[]): Value {
  if (!Object.hasOwn(BUILTINS, name)) throw new ExprError(`no function ${name}`)
  for (const a of args) if (Array.isArray(a)) budget.through(a)
  return BUILTINS[name]!(budget, ...args)
}

/** The methods of a list that call a function for each item. */
const CALLING = new Set(['map', 'filter', 'find', 'some', 'every', 'reduce'])

/** `obj.name(args)`; `call` calls the function the reply wrote as an argument. */
export function method(budget: Budget, obj: Value, name: string, args: Value[], call: Call): Value {
  if (typeof obj === 'number') {
    if (name === 'toFixed') return obj.toFixed(Math.min(20, Math.max(0, num(budget, args[0] ?? 0))))
    if (name === 'toString') return budget.text(obj)
  }
  if (typeof obj === 'string') {
    budget.spend(obj.length >> 6)
    return textMethod(budget, obj, name, args)
  }
  if (Array.isArray(obj)) {
    budget.through(obj)
    if (!CALLING.has(name)) return listMethod(budget, obj, name, args)
    // What the function does is a step inside the method, as well as inside the call.
    budget.enter()
    const value = calling(budget, obj, name, args, call)
    budget.leave()
    return value
  }
  throw new ExprError(`no method ${name}`)
}

function textMethod(budget: Budget, s: string, name: string, args: Value[]): Value {
  const textOf = (v: Value) => budget.text(v)
  switch (name) {
    case 'includes':
      return s.includes(textOf(args[0] ?? ''))
    case 'startsWith':
      return s.startsWith(textOf(args[0] ?? ''))
    case 'endsWith':
      return s.endsWith(textOf(args[0] ?? ''))
    case 'slice':
      return s.slice(
        num(budget, args[0] ?? 0),
        args[1] === undefined ? undefined : num(budget, args[1]),
      )
    case 'split':
      return checked(s.split(textOf(args[0] ?? '')))
    case 'toUpperCase':
      return s.toUpperCase()
    case 'toLowerCase':
      return s.toLowerCase()
    case 'trim':
      return s.trim()
    case 'replace':
      return join(budget, s.split(textOf(args[0] ?? '')), textOf(args[1] ?? ''))
    case 'padStart': {
      const width = num(budget, args[0] ?? 0)
      if (width > MAX_TEXT) throw new ExprError('text too long')
      return s.padStart(width, textOf(args[1] ?? ' '))
    }
  }
  throw new ExprError(`no method ${name}`)
}

/** The methods of a list that call a function for each item. */
function calling(budget: Budget, l: Value[], name: string, args: Value[], call: Call): Value {
  const f = args[0] ?? null
  switch (name) {
    case 'map':
      return budget.made(l.map((x, i) => call(f, [x, i])))
    case 'filter':
      return l.filter((x, i) => !!call(f, [x, i]))
    case 'find':
      return l.find((x, i) => !!call(f, [x, i])) ?? null
    case 'some':
      return l.some((x, i) => !!call(f, [x, i]))
    case 'every':
      return l.every((x, i) => !!call(f, [x, i]))
    default:
      return l.reduce<Value>((acc, x, i) => call(f, [acc, x, i]), args[1] ?? null)
  }
}

function listMethod(budget: Budget, l: Value[], name: string, args: Value[]): Value {
  switch (name) {
    case 'includes':
      return l.some((x) => x === (args[0] ?? null))
    case 'indexOf':
      return l.indexOf(args[0] ?? null)
    case 'slice':
      return l.slice(
        num(budget, args[0] ?? 0),
        args[1] === undefined ? undefined : num(budget, args[1]),
      )
    case 'join':
      return join(budget, l, args[0] === undefined ? ',' : budget.text(args[0]))
    case 'concat':
      return budget.made(l.concat(...args.map((a) => (Array.isArray(a) ? a : [a]))))
    case 'reverse':
      return l.toReversed()
  }
  throw new ExprError(`no method ${name}`)
}
