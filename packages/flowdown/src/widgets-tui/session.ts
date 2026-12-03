/**
 * One reply's components in a terminal: the values (`widgets/runtime.ts`), which control the
 * keyboard is on, and what each key does to it. A frame is drawn from the state; every control it
 * draws takes a place in the order Tab walks, and a key goes to the one with the focus.
 *
 * The terminal is the host's: it reads keys and draws the rows. This keeps no screen and no time.
 */
import type { Action, Scope, Value } from '../widgets/expr/evaluate'
import {
  applyAction,
  createDeclarations,
  scopeOf,
  type Declarations,
  type Effects,
} from '../widgets/runtime'

/** A key as the host read it. `text` is what a printable key types. */
export type Key =
  | {
      name:
        | 'tab'
        | 'backtab'
        | 'up'
        | 'down'
        | 'left'
        | 'right'
        | 'home'
        | 'end'
        | 'pageup'
        | 'pagedown'
    }
  | { name: 'enter' | 'space' | 'backspace' }
  | { name: 'text'; text: string }

/** A control drawn in this frame: what a key does to it, true when that changed anything. */
export type Control = (key: Key) => boolean

export interface SessionOptions {
  /** The values a reader left the reply with, to restore it. */
  state?: Record<string, Value>
  onStateChange?: (state: Record<string, Value>) => void
  /** `send("…")`: the reader's message, for the host to send to the model. */
  onSend?: (text: string) => void
  /** An action of the host's own (`app.copy(text)`), by name. */
  onAction?: (name: string, args: Value[]) => void
  /**
   * Tab past the last control comes back to the first. Off for a reply among others (a chat):
   * the key is then not taken, and the host moves on to the next reply.
   */
  wrap?: boolean
}

/** A number for each session, so anchors of two replies on one screen differ. */
let sessions = 0

export class Session {
  /** What every anchor of this session's controls starts with. */
  readonly id = `w${++sessions}`
  readonly values: Map<string, Value>
  readonly declared: Declarations = createDeclarations()
  /** The controls of the frame drawn last, in the order Tab walks them. */
  private controls: Control[] = []
  private drawing: Control[] = []
  focus = 0
  /** The names a `{#each}` gives, innermost last. */
  private locals: Record<string, Value>[] = [{}]
  /** The groups and forms being drawn, innermost last. */
  readonly groups: (string | undefined)[] = []
  readonly forms: string[] = []
  /** Inside a grid cell or a form: a button there takes the whole width. */
  wide = 0
  /** What each form's submit runs, read where the form is drawn. */
  readonly submits = new Map<string, () => Action | undefined>()
  /** Forms already sent, by where they stand in the reply. */
  readonly sent = new Set<string>()

  constructor(private readonly options: SessionOptions = {}) {
    this.values = new Map(Object.entries(options.state ?? {}))
  }

  /** Draws a frame: `draw` calls the drawer for each component, which registers its controls. */
  frame<T>(draw: () => T): T {
    this.drawing = []
    this.locals = [{}]
    try {
      return draw()
    } finally {
      this.controls = this.drawing
      if (this.focus >= this.controls.length) this.focus = this.controls.length - 1
    }
  }

  /** What a name means where the drawer is now. */
  scope(): Scope {
    return scopeOf(this.values, this.declared, this.locals.at(-1))
  }

  /** Draws `body` with the names of one item of a loop. */
  within<T>(names: Record<string, Value>, body: () => T): T {
    this.locals.push({ ...this.locals.at(-1), ...names })
    try {
      return body()
    } finally {
      this.locals.pop()
    }
  }

  /** Adds a control to the frame: whether the keyboard is on it, and its anchor. */
  control(handle: Control): { focused: boolean; anchor: string } {
    this.drawing.push(handle)
    const index = this.drawing.length - 1
    return { focused: index === this.focus, anchor: `${this.id}:${index}` }
  }

  /** Whether controls drawn now take keys: not inside a form already sent. */
  get disabled(): boolean {
    return this.forms.some((form) => this.sent.has(form))
  }

  /** A key from the host: moves the focus, or goes to the control it is on. */
  key(key: Key): boolean {
    const count = this.controls.length
    if (count === 0 || this.focus < 0) return false
    if (key.name === 'tab') return this.move(1, count)
    if (key.name === 'backtab') return this.move(-1, count)
    // An arrow the control does not take (a slider takes ← →) is the host's: it moves the
    // keyboard to the nearest control that way (`nearest`).
    return this.controls[this.focus]?.(key) ?? false
  }

  private move(by: number, count: number): boolean {
    const next = this.focus + by
    if (this.options.wrap === false && (next < 0 || next >= count)) return false
    this.focus = (next + count) % count
    return true
  }

  /** How many controls the frame drawn last has. */
  get count(): number {
    return this.controls.length
  }

  run(action: Action): void {
    const effects: Effects = { send: [], app: [] }
    applyAction(this.values, this.declared, action, effects)
    this.options.onStateChange?.(Object.fromEntries(this.values))
    for (const text of effects.send) this.options.onSend?.(text)
    for (const [name, args] of effects.app) this.options.onAction?.(name, args)
  }

  set(name: string, value: Value): void {
    this.run({ action: 'set', name, value })
  }

  /** The values as the reader left them. */
  state(): Record<string, Value> {
    return Object.fromEntries(this.values)
  }
}
