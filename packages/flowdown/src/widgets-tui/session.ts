/**
 * One reply's components in a terminal: the values (`widgets/runtime.ts`), which control the
 * keyboard is on, and what each key does to it. A frame is drawn from the state; every control it
 * draws takes a place in the order Tab walks, and a key goes to the one with the focus.
 *
 * The terminal is the host's: it reads keys and draws the rows. This keeps no screen and no time.
 */
import type { Node } from '../engine/types'
import type { Line } from '../tui/style'
import { ReplyFuel } from '../widgets/expr/budget'
import { restored, type Action, type Scope, type Value } from '../widgets/expr/value'
import { press, stateOf, type WidgetHost } from '../widgets/host'
import { createDeclarations, ItemBudget, scopeOf, type Declarations } from '../widgets/runtime'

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

/**
 * The host's side of a reply (`widgets/host.ts`): `reply` its id, `policy` what may reach the
 * host, `onEvent` every event let through, and `onSend`, `onAction`, `onStateChange` by kind.
 */
export interface SessionOptions extends WidgetHost {
  /** The values a reader left the reply with, to restore it. */
  state?: Record<string, Value>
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
  /** What the reply's `{#each}` blocks drew in this frame, in all. */
  readonly items = new ItemBudget()
  /** What the reply's expressions spent in this frame, in all. */
  private readonly fuel = new ReplyFuel()
  private readonly meter = this.fuel.meter('')
  /** How many components deep the drawer is now: past a bound, what they hold is drawn as text. */
  depth = 0
  /** A number for each `{#each}` drawn in this frame. */
  loops = 0
  /** A number for each form drawn in this frame: its place, which a form sent is known by. */
  formCount = 0
  /** Grows with every change a key or an action makes: rows drawn before it are stale. */
  private version = 0
  /** The names a block being drawn looked up and found nothing for, while one is recorded. */
  private misses: Set<string> | null = null

  constructor(private readonly options: SessionOptions = {}) {
    this.values = restored(options.state)
  }

  /** Draws a frame: `draw` calls the drawer for each component, which registers its controls. */
  frame<T>(draw: () => T): T {
    this.drawing = []
    this.locals = [{}]
    this.items.reset()
    this.fuel.reset()
    this.depth = 0
    this.loops = 0
    this.formCount = 0
    try {
      return draw()
    } finally {
      this.controls = this.drawing
      // A frame with no controls yet (a reply still streaming) leaves the focus where it was: on
      // none it would stay on none once they come, and the keys would reach nothing.
      if (this.controls.length > 0 && this.focus >= this.controls.length)
        this.focus = this.controls.length - 1
    }
  }

  /** What a name means where the drawer is now. */
  scope(): Scope {
    const misses = this.misses
    return scopeOf(
      this.values,
      this.declared,
      this.locals.at(-1),
      misses ? (name) => misses.add(name) : undefined,
      this.meter,
    )
  }

  /**
   * How a block drawn by a terminal view is kept (`tui/render.ts`, `ComponentMemo`): its rows hold
   * while no key or action changed anything, the focus and the block's place are the same, and
   * no name it found nothing for has been declared since.
   */
  readonly memo = {
    begin: () => {
      const at = this.where()
      const misses = new Set<string>()
      const before = this.fuel.spent
      // A part kept inside a block kept: what the part missed, the block missed too.
      const outer = this.misses
      this.misses = misses
      return () => {
        this.misses = outer
        if (outer !== null) for (const name of misses) outer.add(name)
        const controls = this.drawing.slice(at.controls)
        const loops = Array.from({ length: this.loops - at.loops }, (_, n) =>
          this.items.given(String(at.loops + n)),
        )
        const forms = this.formCount - at.forms
        const spent = this.fuel.spent - before
        return {
          fresh: () =>
            this.stands(at) &&
            ![...misses].some(
              (name) => this.declared.state.has(name) || this.declared.lets.has(name),
            ),
          replay: () => {
            this.drawing.push(...controls)
            for (const given of loops) this.items.take(String(this.loops++), given)
            this.formCount += forms
            this.meter.spend(spent)
          },
        }
      }
    },
  }

  /** What each part of a component drew, by the part: a component that grows keeps the rest. */
  private readonly parts = new WeakMap<
    Node,
    { key: string; kept: { fresh(): boolean; replay(): void }; rows: Line[] }
  >()

  /**
   * `draw`'s rows for a part of a component, or the rows it drew last time while they hold (as
   * `memo` keeps a block's): a card that grows on every token draws its last part again, and the
   * parts above it once. A part inside a loop is drawn each time, with each item's names.
   */
  part(node: Node, width: number, draw: () => Line[]): Line[] {
    if (this.locals.length !== 1) return draw()
    const key = `${width}|${this.depth}|${this.wide}|${this.groups.join(',')}|${this.forms.join(',')}`
    const was = this.parts.get(node)
    if (was !== undefined && was.key === key && was.kept.fresh()) {
      was.kept.replay()
      return was.rows
    }
    const finish = this.memo.begin()
    const rows = draw()
    this.parts.set(node, { key, kept: finish(), rows })
    return rows
  }

  /** Whether the frame stands where it stood at `at`. */
  private stands(at: ReturnType<Session['where']>): boolean {
    return (
      at.version === this.version &&
      at.focus === this.focus &&
      at.controls === this.drawing.length &&
      at.loops === this.loops &&
      at.forms === this.formCount &&
      at.sent === this.sent.size
    )
  }

  /** Where the frame being drawn stands: what a block's rows depend on beside its source. */
  private where() {
    return {
      version: this.version,
      focus: this.focus,
      controls: this.drawing.length,
      loops: this.loops,
      forms: this.formCount,
      sent: this.sent.size,
    }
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
    const taken = this.controls[this.focus]?.(key) ?? false
    if (taken) this.version++
    return taken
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
    this.version++
    press(this.values, this.declared, action, this.options)
  }

  set(name: string, value: Value): void {
    this.run({ action: 'set', name, value })
  }

  /** The values as the reader left them. */
  state(): Record<string, Value> {
    return stateOf(this.values, this.declared)
  }
}
