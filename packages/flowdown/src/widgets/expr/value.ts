/**
 * The values an expression computes. A function and an action are plain objects, as a host reads
 * them, and so is every record a reply writes: `{ action: "Call the bank" }` is a task, not
 * something to press. What tells them apart is where they were made, which is remembered here and
 * never read from their keys.
 */
import type { Expr } from './parse'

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

/** Every function an expression made, and how many values deep it nests. */
const functions = new WeakMap<object, number>()
const actions = new WeakSet<object>()

export function madeFunction(fn: Fn, depth: number): Fn {
  functions.set(fn, depth)
  return fn
}
export function madeAction(action: Action): Action {
  actions.add(action)
  return action
}

/** How many values deep a function nests; undefined when `v` is not one. */
export const functionDepth = (v: unknown): number | undefined =>
  typeof v === 'object' && v !== null ? functions.get(v) : undefined
export const isFn = (v: unknown): v is Fn => functionDepth(v) !== undefined
/** An action an expression made, and no record that looks like one. */
export const isMadeAction = (v: unknown): v is Action =>
  typeof v === 'object' && v !== null && actions.has(v)

/** Whether `v` has an action's shape: what a host asks of a value it was handed. */
export const isAction = (v: unknown): v is Action =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && 'action' in v

/** A plain record: what `send`'s data may be. */
export const isRecord = (v: unknown): v is Record<string, Value> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !isFn(v) && !isMadeAction(v)

/** The records of a state a host restored that say all an action says. */
const restoredActions = new WeakSet<object>()

/**
 * The values of a reply as its host kept them, to restore it. An action among them came back from
 * JSON as a plain record: it is still something to press, as no record the reply writes is.
 */
export function restored(state: Readonly<Record<string, Value>> = {}): Map<string, Value> {
  const values = new Map(Object.entries(state))
  const waiting: unknown[] = [...values.values()]
  const seen = new Set<object>()
  while (waiting.length > 0) {
    const v = waiting.pop()
    if (typeof v !== 'object' || v === null || seen.has(v) || isFn(v)) continue
    seen.add(v)
    if (shapedAsAction(v)) restoredActions.add(v)
    for (const item of Object.values(v)) waiting.push(item)
  }
  return values
}

/** `v` as something to press: an action an expression made, or one restored with the state. */
export const pressable = (v: unknown): v is Action =>
  isMadeAction(v) || (typeof v === 'object' && v !== null && restoredActions.has(v))

/** Whether `v` is a record with every field its `action` needs. */
function shapedAsAction(v: unknown): boolean {
  if (isMadeAction(v)) return true
  if (!isRecord(v)) return false
  const named = typeof v.name === 'string'
  switch (v.action) {
    case 'set':
    case 'push':
      return named && v.value !== undefined
    case 'toggle':
      return named
    case 'send':
      return typeof v.text === 'string' && (v.data === undefined || isRecord(v.data))
    case 'app':
      return named && Array.isArray(v.args)
    case 'seq':
      return Array.isArray(v.steps) && v.steps.every(shapedAsAction)
    default:
      return false
  }
}
