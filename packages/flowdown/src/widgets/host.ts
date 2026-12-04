/**
 * What a reader does in a reply, as the host receives it: one typed event at a time, carrying the
 * id the host gave the reply, through the host's policy. A press is applied to the values first
 * (`runtime.ts`); what it changed is one `state` event, and what it asks of the host (`send`, an
 * app action) follows in the order the reply wrote it.
 *
 * Nothing a reply writes reaches the host unless the policy lets it: an app action the policy does
 * not list never reaches it at all, and an event the policy denies, or the reader declines when
 * asked, reaches no callback.
 */
import type { Action, Value } from './expr/evaluate'
import { applyAction, type Declarations, type Effect } from './runtime'

/** One thing the reader did in a reply, for the host. */
export type WidgetEvent =
  | { type: 'send'; reply: string; text: string; data?: Record<string, Value> }
  | { type: 'action'; reply: string; name: string; args: Value[] }
  | { type: 'state'; reply: string; state: Record<string, Value> }

/** What the policy says of one event. */
export type WidgetVerdict = 'allow' | 'deny' | 'ask'

/** Which events reach the host. */
export interface WidgetPolicy {
  /** The app actions a reply may call, by name: `copy` for `app.copy(text)`. */
  actions?: readonly string[]
  /** Per event; 'allow' when not given. */
  decide?: (event: WidgetEvent) => WidgetVerdict
  /** Asked on 'ask': true lets the event through. Not given, 'ask' is 'deny'. */
  confirm?: (event: WidgetEvent) => boolean | Promise<boolean>
}

/** What a renderer of replies takes from the host: the reply's id, the policy, the callbacks. */
export interface WidgetHost {
  /** The id the host gave the reply; every event carries it. */
  reply?: string
  policy?: WidgetPolicy
  /** Every event the policy lets through. */
  onEvent?: (event: WidgetEvent) => void
  /** A `send` event's text: the reader's message, for the host to send to the model. */
  onSend?: (text: string) => void
  /** An `action` event: an action of the host's own (`app.copy(text)`), by name. */
  onAction?: (name: string, args: Value[]) => void
  /** A `state` event: the values as the reader left them, to restore the reply. */
  onStateChange?: (state: Record<string, Value>) => void
}

/** Every value a reply has: what it declared, with what the reader changed over it. */
export function stateOf(
  values: ReadonlyMap<string, Value>,
  declared: Declarations,
): Record<string, Value> {
  return { ...Object.fromEntries(declared.state), ...Object.fromEntries(values) }
}

/**
 * Applies a press to `values` (changed in place) and hands its events to the host: the `state`
 * event first when a value changed, then the effects in written order.
 */
export function press(
  values: Map<string, Value>,
  declared: Declarations,
  action: Action,
  host: WidgetHost,
): void {
  const before = stateOf(values, declared)
  const effects: Effect[] = []
  applyAction(values, declared, action, effects)
  const reply = host.reply ?? ''
  const after = stateOf(values, declared)
  const events: WidgetEvent[] = []
  if (!same(before, after)) events.push({ type: 'state', reply, state: after })
  const allowed = new Set(host.policy?.actions ?? [])
  for (const effect of effects) {
    if (effect.type === 'send')
      events.push(
        effect.data === undefined
          ? { type: 'send', reply, text: effect.text }
          : { type: 'send', reply, text: effect.text, data: effect.data },
      )
    else if (allowed.has(effect.name))
      events.push({ type: 'action', reply, name: effect.name, args: effect.args })
  }
  deliver(host, events, 0)
}

/** Hands `events` from `at` on to the host in order; an answer awaited holds the ones after it. */
function deliver(host: WidgetHost, events: readonly WidgetEvent[], at: number): void {
  for (let index = at; index < events.length; index++) {
    const event = events[index]!
    const verdict = verdictOf(host.policy, event)
    if (verdict === 'deny') continue
    if (verdict === 'allow') {
      handOver(host, event)
      continue
    }
    let answer: boolean | Promise<boolean>
    try {
      answer = host.policy?.confirm?.(event) ?? false
    } catch {
      continue
    }
    if (answer === true) handOver(host, event)
    else if (typeof answer === 'object' && answer !== null) {
      Promise.resolve(answer).then(
        (yes) => {
          if (yes === true) handOver(host, event)
          deliver(host, events, index + 1)
        },
        () => deliver(host, events, index + 1),
      )
      return
    }
  }
}

function verdictOf(policy: WidgetPolicy | undefined, event: WidgetEvent): WidgetVerdict {
  if (!policy?.decide) return 'allow'
  try {
    const verdict = policy.decide(event)
    return verdict === 'allow' || verdict === 'ask' ? verdict : 'deny'
  } catch {
    return 'deny'
  }
}

function handOver(host: WidgetHost, event: WidgetEvent): void {
  host.onEvent?.(event)
  if (event.type === 'send') host.onSend?.(event.text)
  else if (event.type === 'action') host.onAction?.(event.name, event.args)
  else host.onStateChange?.(event.state)
}

/** Whether two values are the same, as data. */
function same(a: Value | undefined, b: Value | undefined): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  const recordA = a as Record<string, Value>
  const recordB = b as Record<string, Value>
  return keysA.every((key) => Object.hasOwn(recordB, key) && same(recordA[key], recordB[key]))
}
