/**
 * `@localix-ai/flowdown/widgets/tui`: Generative Markdown in a terminal. The cards, sliders,
 * forms and charts a reply writes are drawn as rows, and worked from the keyboard: Tab walks the
 * controls, the arrows move a slider, Space and Enter press, a field takes what is typed.
 *
 * ```ts
 * const ui = createWidgetTerminal({ onSend: (text) => ask(text) })
 * const view = createTerminalView({ extensions: [widgets()], components: ui.components })
 * const draw = () => write(toAnsi(ui.frame(() => view.render(reply))))
 * process.stdin.on('data', (data) => { if (keysOf(data).some(ui.key)) draw() })
 * ```
 *
 * The state is the same `widgets/runtime.ts` the page's React parts keep: a reply behaves alike
 * in both, and `state()` restores one as the reader left it.
 */
import type { ComponentDrawer } from '../tui/render'
import type { Value } from '../widgets/expr/evaluate'
import type { Line } from '../tui/style'
import { drawer, type OwnDrawer } from './draw'
import { nearest, placesOf, type Place } from './places'
import { Session, type Key, type SessionOptions } from './session'

export { keysOf } from './keys'
export { nearest, placesOf, type Direction, type Place } from './places'
export { hueStyle } from '../tui/render'
export type { OwnDrawer } from './draw'
export type { Key, SessionOptions } from './session'
export type { WidgetEvent, WidgetHost, WidgetPolicy, WidgetVerdict } from '../widgets/host'

export interface WidgetTerminal {
  /** The drawer `createTerminalView` takes as `components`. */
  components: ComponentDrawer
  /** Draws a frame: call the view's `render` inside, so the controls drawn take the keys. */
  frame<T>(draw: () => T): T
  /** A key the reader pressed; true when the reply should be drawn again. */
  key(key: Key): boolean
  /** The values as the reader left them. */
  state(): Record<string, Value>
  /** How many controls the frame drawn last has. */
  count(): number
  /** Puts the keyboard on a control (its place in Tab's order; -1 for the last), or on none. */
  focus(at: number | null): void
  /** Puts the keyboard on the control a place names, if it is one of this reply's. */
  focusPlace(place: Place): boolean
  /** Where this reply's controls stand in `rows` (the rows it drew). */
  places(rows: readonly Line[]): Place[]
  /** The place of the control the keyboard is on, or undefined. */
  focused(rows: readonly Line[]): Place | undefined
  /**
   * A key, with the rows drawn: Tab walks, the control takes what it takes, and an arrow it does
   * not take moves to the nearest control that way. True when the reply should be drawn again.
   */
  press(key: Key, rows: readonly Line[]): boolean
}

export interface WidgetTerminalOptions extends SessionOptions {
  /** How the page's own components (its catalog) are drawn in a terminal, by name. */
  own?: Record<string, OwnDrawer>
}

export function createWidgetTerminal(options: WidgetTerminalOptions = {}): WidgetTerminal {
  const session = new Session(options)
  return {
    components: Object.assign(drawer(session, options.own), { memo: session.memo }),
    frame: (draw) => session.frame(draw),
    key: (key) => session.key(key),
    state: () => session.state(),
    count: () => session.count,
    focus: (at) => {
      session.focus = at === null ? -1 : at < 0 ? session.count + at : at
    },
    focusPlace,
    places,
    focused: (rows) =>
      places(rows).find((place) => place.anchor === `${session.id}:${session.focus}`),
    press(key, rows) {
      if (session.key(key)) return true
      if (key.name !== 'up' && key.name !== 'down' && key.name !== 'left' && key.name !== 'right')
        return false
      const all = places(rows)
      const from = all.find((place) => place.anchor === `${session.id}:${session.focus}`)
      const to = from && nearest(all, from, key.name)
      return to ? focusPlace(to) : false
    },
  }
  function places(rows: readonly Line[]): Place[] {
    return placesOf(rows).filter((place) => place.anchor.startsWith(`${session.id}:`))
  }
  function focusPlace(place: Place): boolean {
    const [id, at] = place.anchor.split(':')
    if (id !== session.id) return false
    session.focus = Number(at)
    return true
  }
}
