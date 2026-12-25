/**
 * A value as text, built a piece at a time so that no value makes a text longer than the limit:
 * a list of ten thousand long texts is shown as its first hundred thousand characters, never
 * joined whole first. A list reads `a, b`; a record reads as JSON, as `JSON.stringify` writes it.
 */
import { isFn, isMadeAction } from './value'

/** The characters a value is shown in at most. */
export const MAX_TEXT = 100_000

interface Out {
  parts: string[]
  left: number
  /** The values gone through: a value nested deep is few characters. */
  seen: number
}

/** Adds `text` to `out`; false once the limit is passed. */
function put(out: Out, text: string): boolean {
  out.left -= text.length
  out.parts.push(out.left < 0 ? text.slice(0, text.length + out.left) : text)
  return out.left >= 0
}

const isCallable = (v: unknown): boolean => typeof v === 'function' || isFn(v)

/** `v` written as `JSON.stringify` writes it. */
function json(v: unknown, out: Out): boolean {
  out.seen++
  if (v === null || typeof v !== 'object') return put(out, JSON.stringify(v) ?? 'null')
  if (Array.isArray(v)) {
    if (!put(out, '[')) return false
    for (let i = 0; i < v.length; i++) {
      if (i > 0 && !put(out, ',')) return false
      const item: unknown = v[i]
      if (!json(item === undefined || isCallable(item) ? null : item, out)) return false
    }
    return put(out, ']')
  }
  if (!put(out, '{')) return false
  let first = true
  for (const [key, item] of Object.entries(v)) {
    if (item === undefined || isCallable(item)) continue
    if (!put(out, `${first ? '' : ','}${JSON.stringify(key)}:`)) return false
    first = false
    if (!json(item, out)) return false
  }
  return put(out, '}')
}

/** `v` written as a value reads on the page. */
function plain(v: unknown, out: Out): boolean {
  out.seen++
  if (v === null || v === undefined) return true
  if (typeof v === 'number')
    return put(out, String(Number.isFinite(v) ? Number(v.toPrecision(12)) : v))
  if (typeof v === 'string' || typeof v === 'boolean') return put(out, String(v))
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++)
      if ((i > 0 && !put(out, ', ')) || !plain(v[i], out)) return false
    return true
  }
  // A function or an action shows nothing; a record shows as JSON.
  if (isFn(v) || isMadeAction(v)) return true
  return json(v, out)
}

/**
 * `v` as text, at most `limit` characters; `whole` is false when it was cut there, `seen` how many
 * values were gone through.
 */
export function written(
  v: unknown,
  limit = MAX_TEXT,
): { text: string; whole: boolean; seen: number } {
  const out: Out = { parts: [], left: limit, seen: 0 }
  const whole = plain(v, out)
  return { text: out.parts.join(''), whole, seen: out.seen }
}
