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
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ReplyFuel } from '../widgets/expr/budget'
import { restored, type Action, type Scope, type Value } from '../widgets/expr/value'
import { press, type WidgetHost } from '../widgets/host'
import {
  actionOf,
  attributesOf,
  createDeclarations,
  declare,
  scopeOf,
  ItemBudget,
  type Declarations,
  type UiNode,
} from '../widgets/runtime'

export { rawAttributes, valueOf, type UiNode } from '../widgets/runtime'
export type { WidgetEvent, WidgetHost, WidgetPolicy, WidgetVerdict } from '../widgets/host'

interface Store {
  values: ReadonlyMap<string, Value>
  declared: Declarations
  run: (action: Action) => void
  items: ItemBudget
  /** Not given outside a provider: no frame starts there. */
  fuel?: ReplyFuel
}

const inert: Store = {
  values: new Map(),
  declared: createDeclarations(),
  run: () => {},
  items: new ItemBudget(),
}
const StoreContext = createContext<Store>(inert)
const LocalContext = createContext<Readonly<Record<string, Value>>>({})

/**
 * The host's side of a reply (`widgets/host.ts`): `reply` its id, `policy` what may reach the
 * page, `onEvent` every event let through, and `onSend`, `onAction`, `onStateChange` by kind.
 */
export interface WidgetsProviderProps extends WidgetHost {
  children?: ReactNode
  /** The values a reader left the reply with, to restore it. */
  state?: Record<string, Value>
}

export function WidgetsProvider({ children, state, ...host }: WidgetsProviderProps) {
  const [declared] = useState<Declarations>(createDeclarations)
  // A frame of the reply starts here: its `{#each}` blocks share one count of items, and its
  // expressions what they may spend.
  const [items] = useState(() => new ItemBudget())
  const [fuel] = useState(() => new ReplyFuel())
  items.reset()
  fuel.reset()
  const [values, setValues] = useState<ReadonlyMap<string, Value>>(() => restored(state))
  // What a press reads: the values as the last press left them, and the host as last drawn.
  const current = useRef(values)
  const hostRef = useRef(host)
  useLayoutEffect(() => {
    hostRef.current = host
  })
  const run = useCallback(
    (action: Action) => {
      const next = new Map(current.current)
      press(next, declared, action, hostRef.current)
      current.current = next
      setValues(next)
    },
    [declared],
  )
  const store = useMemo<Store>(
    () => ({ values, declared, run, items, fuel }),
    [values, declared, run, items, fuel],
  )
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

/** What a name means here: an item of a loop, a value the reader set, a declared one, a `<let>`. */
export function useScope(): Scope {
  const store = useContext(StoreContext)
  const local = useContext(LocalContext)
  const { fuel } = store
  // What this component's expressions spend is its own: drawn again it starts anew, gone it frees it.
  const id = useId()
  fuel?.forget(id)
  useEffect(() => () => fuel?.forget(id), [fuel, id])
  return useMemo(
    () => scopeOf(store.values, store.declared, local, undefined, fuel?.meter(id)),
    [store, local, fuel, id],
  )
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

/** How many of `wanted` items a `{#each}` may draw, of what the reply has left. */
export function useItems(wanted: number): number {
  const store = useContext(StoreContext)
  return store.items.take(useId(), wanted)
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
