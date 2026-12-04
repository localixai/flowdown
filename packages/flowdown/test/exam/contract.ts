/**
 * Exam (protected): the host contract of `src/widgets/CONTRACT.md` as the exam reads it. The
 * entries are read through these shapes, so a test fails on its own when a name is missing,
 * rather than the whole file failing to load.
 */
import type { ComponentType, ReactNode } from 'react'
import * as Prompt from '../../src/prompt'
import type { Line } from '../../src/tui'
import * as Widgets from '../../src/widgets'
import * as WidgetsReact from '../../src/widgets-react'
import * as WidgetsTui from '../../src/widgets-tui'

export type Value = Widgets.Value

export type WidgetEvent =
  | { type: 'send'; reply: string; text: string; data?: Record<string, Value> }
  | { type: 'action'; reply: string; name: string; args: Value[] }
  | { type: 'state'; reply: string; state: Record<string, Value> }

export type WidgetVerdict = 'allow' | 'deny' | 'ask'

export interface WidgetPolicy {
  actions?: readonly string[]
  decide?: (event: WidgetEvent) => WidgetVerdict
  confirm?: (event: WidgetEvent) => boolean | Promise<boolean>
}

export interface Host {
  reply?: string
  policy?: WidgetPolicy
  onEvent?: (event: WidgetEvent) => void
  onSend?: (text: string) => void
  onAction?: (name: string, args: Value[]) => void
  onStateChange?: (state: Record<string, Value>) => void
}

export type Section =
  | 'colors'
  | 'layout'
  | 'figures'
  | 'input'
  | 'forms'
  | 'state'
  | 'logic'
  | 'actions'
  | 'practice'

export const SECTIONS: readonly Section[] = [
  'colors',
  'layout',
  'figures',
  'input',
  'forms',
  'state',
  'logic',
  'actions',
  'practice',
]

interface WidgetsEntry {
  WIDGET_SECTIONS: readonly string[]
  widgets: (options?: {
    catalog?: Widgets.Catalog
    sections?: readonly Section[]
    colors?: boolean
  }) => Widgets.WidgetsExtension
  widgetPrompt: (own: Widgets.Catalog, options?: { sections?: readonly Section[] }) => string
}

/** `@localix-ai/flowdown/widgets`, read through the contract's shapes. */
export const W = Widgets as unknown as WidgetsEntry & typeof Widgets

/** `composePrompt` of `@localix-ai/flowdown/prompt`. */
export const composePrompt = (...parts: (string | false | null | undefined)[]): string =>
  (Prompt as unknown as { composePrompt: (...parts: unknown[]) => string }).composePrompt(...parts)

/** `WidgetsProvider` with the contract's props. */
export const Provider = WidgetsReact.WidgetsProvider as unknown as ComponentType<
  Host & { children?: ReactNode; state?: Record<string, Value> }
>

export interface Terminal {
  components: ReturnType<typeof WidgetsTui.createWidgetTerminal>['components']
  frame<T>(draw: () => T): T
  key(key: WidgetsTui.Key): boolean
  focus(at: number | null): void
  count(): number
  state(): Record<string, Value>
  press(key: WidgetsTui.Key, rows: readonly Line[]): boolean
}

/** `createWidgetTerminal` with the contract's options. */
export const createTerminal = (options: Host & { wrap?: boolean } = {}): Terminal =>
  (WidgetsTui.createWidgetTerminal as unknown as (options: Host & { wrap?: boolean }) => Terminal)(
    options,
  )

/** Lets queued work finish: a microtask, a timer, React's updates. */
export async function settle(times = 3): Promise<void> {
  for (let i = 0; i < times; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** Waits until `ready` holds, or the time is up. */
export async function until(ready: () => boolean, ms = 1000): Promise<void> {
  const stop = Date.now() + ms
  while (!ready() && Date.now() < stop) await new Promise((resolve) => setTimeout(resolve, 5))
}
