'use client'
/**
 * The reply's state in React: `widgets/runtime.ts` holds what the values are and what an action
 * does; this keeps them in a provider, so a slider moved re-draws every figure that depends on it.
 *
 * One provider around a reply (or a conversation, with a key per reply). Its state is the page's
 * to keep: `state` and `onStateChange` restore a reply as the reader left it.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Action, Scope, Value } from '../widgets/expr/evaluate'
import {
  actionOf,
  applyAction,
  attributesOf,
  createDeclarations,
  declare,
  scopeOf,
  type Declarations,
  type Effects,
  type UiNode,
} from '../widgets/runtime'

export { rawAttributes, valueOf, type UiNode } from '../widgets/runtime'

interface Store {
  values: ReadonlyMap<string, Value>
  declared: Declarations
  run: (action: Action) => void
}

const inert: Store = { values: new Map(), declared: createDeclarations(), run: () => {} }
const StoreContext = createContext<Store>(inert)
const LocalContext = createContext<Readonly<Record<string, Value>>>({})

export interface WidgetsProviderProps {
  children?: ReactNode
  /** The values a reader left the reply with, to restore it. */
  state?: Record<string, Value>
  onStateChange?: (state: Record<string, Value>) => void
  /** `send("…")`: the reader's message, for the page to send to the model. */
  onSend?: (text: string) => void
  /** An action of the page's own (`app.copy(text)`), by name. */
  onAction?: (name: string, args: Value[]) => void
}

export function WidgetsProvider({
  children,
  state,
  onStateChange,
  onSend,
  onAction,
}: WidgetsProviderProps) {
  const declared = useRef<Declarations>(createDeclarations()).current
  const [values, setValues] = useState<ReadonlyMap<string, Value>>(
    () => new Map(Object.entries(state ?? {})),
  )
  const hooks = useRef({ onStateChange, onSend, onAction })
  hooks.current = { onStateChange, onSend, onAction }
  const run = useCallback(
    (action: Action) => {
      const effects: Effects = { send: [], app: [] }
      setValues((before) => {
        const next = new Map(before)
        effects.send.length = 0
        effects.app.length = 0
        applyAction(next, declared, action, effects)
        hooks.current.onStateChange?.(Object.fromEntries(next))
        return next
      })
      // After the state: a message sent reads the reply as the reader left it.
      queueMicrotask(() => {
        for (const text of effects.send) hooks.current.onSend?.(text)
        for (const [name, args] of effects.app) hooks.current.onAction?.(name, args)
      })
    },
    [declared],
  )
  const store = useMemo<Store>(() => ({ values, declared, run }), [values, declared, run])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

/** What a name means here: an item of a loop, a value the reader set, a declared one, a `<let>`. */
export function useScope(): Scope {
  const store = useContext(StoreContext)
  const local = useContext(LocalContext)
  return useMemo(() => scopeOf(store.values, store.declared, local), [store, local])
}

/** A component's attributes with their expressions computed. */
export function useAttributes(node: UiNode | undefined): Record<string, Value | undefined> {
  return attributesOf(node, useScope())
}

/** Declares `<state>` and `<let>` values as the reply is drawn: a block below sees them. */
export function useDeclare(kind: 'state' | 'let', node: UiNode | undefined) {
  const store = useContext(StoreContext)
  declare(store.declared, kind, node, useScope())
}

/** Sets a bound variable, and runs the action an attribute of `node` holds. */
export function useActions(node?: UiNode) {
  const store = useContext(StoreContext)
  const scope = useScope()
  return {
    set: (name: string, value: Value) => store.run({ action: 'set', name, value }),
    run: (key: string) => {
      const action = actionOf(node, key, scope)
      if (action) store.run(action)
    },
  }
}

/** Gives the children the names of one item of a loop. */
export function LocalScope({
  names,
  children,
}: {
  names: Record<string, Value>
  children?: ReactNode
}) {
  const outer = useContext(LocalContext)
  const merged = useMemo(() => ({ ...outer, ...names }), [outer, names])
  return <LocalContext.Provider value={merged}>{children}</LocalContext.Provider>
}
