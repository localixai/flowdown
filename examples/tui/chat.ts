/**
 * The demo chat in a terminal: every kind of reply Generative Markdown draws, streamed in turn
 * after turn as a model sends them, then worked from the keyboard.
 *
 *     bun chat.ts                       # from this folder
 *     bun run chat:build                # one file to open anywhere: dist/flowdown-chat
 *
 * The arrows move to the nearest control that way, across replies (a slider takes ← → itself);
 * Tab and Shift+Tab walk them in order; Space and Enter press, tick and choose; a field takes
 * what is typed. The wheel and PgUp / PgDn scroll. A message
 * a reply sends (`send("…")`) appears as yours, with a note where a model would answer. Any key
 * while the replies stream shows them whole. Ctrl+C leaves.
 */
import {
  createTerminalView,
  lineText,
  toAnsi,
  type Line,
  type TerminalView,
} from '@localix-ai/flowdown/tui'
import { widgets } from '@localix-ai/flowdown/widgets'
import {
  createWidgetTerminal,
  hueStyle,
  keysOf,
  nearest,
  type Direction,
  type Place,
  type WidgetTerminal,
} from '@localix-ai/flowdown/widgets/tui'
import { chat, NO_MODEL } from '../../demo/chat'

const out = process.stdout
const width = () => Math.min(out.columns || 80, 84)
const height = () => Math.max(8, (out.rows || 24) - 2)

/** The lesson's own components: a case is a coloured bar with its word, a word is its text. */
const catalog = {
  case: {
    kind: 'block' as const,
    description: 'One grammatical case of a word.',
    attributes: {
      color: { type: 'color' as const },
      word: { type: 'text' as const },
      title: { type: 'text' as const },
    },
  },
  word: {
    kind: 'inline' as const,
    description: 'A word with its translation.',
    attributes: { tr: { type: 'text' as const } },
  },
}
const extensions = [widgets({ catalog })]

interface Message {
  role: 'user' | 'reply'
  text: string
  /** How much of a reply has arrived. */
  shown: number
  view?: TerminalView
  ui?: WidgetTerminal
}

const messages: Message[] = []
/** The reply the keyboard is in. */
let active = -1
let scroll = 0
/** Follow the end while replies stream, until the reader scrolls or moves the focus. */
let follow = true

function reply(text: string): Message {
  const ui = createWidgetTerminal({
    wrap: false,
    onSend: (message) => {
      messages.push({ role: 'user', text: message, shown: message.length }, reply(NO_MODEL))
      follow = true
    },
    own: {
      case: ({ attrs, stack, width: room }) => {
        const hue = hueStyle(attrs.color) ?? {}
        const bar = { text: '▌ ', style: hue }
        const head: Line = [bar, { text: String(attrs.word ?? ''), style: { ...hue, bold: true } }]
        if (attrs.title !== undefined)
          head.push({ text: `   ${String(attrs.title)}`, style: { dim: true } })
        return [head, ...stack(room - 2).map((row): Line => [bar, ...row])]
      },
    },
  })
  ui.focus(null)
  const view = createTerminalView({ width: width(), extensions, components: ui.components })
  return { role: 'reply', text, shown: 0, view, ui }
}

for (const turn of chat)
  messages.push(
    { role: 'user', text: turn.question, shown: turn.question.length },
    reply(turn.reply),
  )

/** A message of the reader: set off by a bar, in bold. */
function userRows(text: string): Line[] {
  return createTerminalView({ width: width() - 2 })
    .render(text)
    .map((row): Line => [
      { text: '▎ ', style: { color: 'cyan' } },
      ...row.map((run) => ({ ...run, style: { ...run.style, bold: true } })),
    ])
}

/** Every row of the chat, and where each reply's controls stand on it. */
function layout(): { rows: Line[]; places: Place[] } {
  const rows: Line[] = [
    [
      { text: 'flowdown · Generative Markdown', style: { bold: true } },
      { text: '  demo chat', style: { dim: true } },
    ],
    [],
  ]
  const places: Place[] = []
  for (const message of messages) {
    if (message.role === 'user') {
      if (message.shown === 0) continue
      rows.push(...userRows(message.text), [])
      continue
    }
    if (message.shown === 0) break
    const streaming = message.shown < message.text.length
    const drawn = message.ui!.frame(() =>
      message.view!.render(message.text.slice(0, message.shown), { streaming, width: width() }),
    )
    for (const place of message.ui!.places(drawn))
      places.push({ ...place, row: place.row + rows.length })
    rows.push(...drawn, [], [])
    if (streaming) break
  }
  return { rows, places }
}

/** The chat as drawn last: what the arrows move by. */
let last: { rows: Line[]; places: Place[] } = { rows: [], places: [] }
let shown: string[] = []

const anchorOf = (ui: WidgetTerminal): string | undefined => ui.focused(last.rows)?.anchor

function draw(): void {
  const atEnd = scroll >= Math.max(0, last.rows.length - height()) - 1
  last = layout()
  const { rows } = last
  const room = height()
  const most = Math.max(0, rows.length - room)
  // While replies arrive the view follows the end, but only if the reader is there.
  if (follow && atEnd) scroll = most
  else if (!follow) {
    const focus = focusRow()
    if (focus !== -1) {
      // The focused row in view, with a little of what is around it.
      if (focus < scroll + 2) scroll = Math.max(0, focus - 2)
      if (focus > scroll + room - 4) scroll = Math.min(most, focus - room + 4)
    }
  }
  scroll = Math.min(Math.max(0, scroll), most)
  const screen = rows.slice(scroll, scroll + room).map((row) => toAnsi([row]))
  while (screen.length < room) screen.push('')
  const streaming = messages.some(
    (message) => message.role === 'reply' && message.shown < message.text.length,
  )
  const hint = streaming
    ? 'replies are arriving… any key shows them whole · wheel up holds the screen'
    : '←↑↓→ move · Tab in order · ← → move a slider · Space/Enter press · wheel/PgUp/PgDn scroll · Ctrl+C quits'
  screen.push('', `\x1b[2m${hint.slice(0, width())}\x1b[0m`)
  // Only the rows that changed are written: the screen does not flicker.
  let text = ''
  screen.forEach((row, index) => {
    if (shown[index] !== row) text += `\x1b[${index + 1};1H${row}\x1b[K`
  })
  shown = screen
  out.write(text)
}

/** The row the keyboard is on, or -1. */
function focusRow(): number {
  const ui = replies()[active]?.ui
  const anchor = ui ? anchorOf(ui) : undefined
  return anchor === undefined
    ? -1
    : (last.places.find((place) => place.anchor === anchor)?.row ?? -1)
}

/** Streams the replies one after another, a few characters a tick, as a model sends them. */
let timer: ReturnType<typeof setInterval> | null = setInterval(() => {
  const next = messages.find(
    (message) => message.role === 'reply' && message.shown < message.text.length,
  )
  if (!next) return stopStreaming()
  next.shown = Math.min(next.text.length, next.shown + 9)
  draw()
}, 12)

function stopStreaming(): void {
  if (timer) clearInterval(timer)
  timer = null
  for (const message of messages) message.shown = message.text.length
  last = layout()
  if (active === -1) focusReply(0, 'first')
  follow = false
  draw()
}

const replies = () => messages.filter((message) => message.role === 'reply')

/** Puts the keyboard in the `index`-th reply that has controls, at its first or last one. */
function focusReply(from: number, end: 'first' | 'last', by = 1): boolean {
  const list = replies()
  for (let index = from; index >= 0 && index < list.length; index += by) {
    if (list[index]!.ui!.count() === 0) continue
    list[active]?.ui!.focus(null)
    active = index
    list[index]!.ui!.focus(end === 'first' ? 0 : -1)
    return true
  }
  return false
}

/** An arrow no control took: the keyboard goes to the nearest control that way, in any reply. */
function arrow(direction: Direction): boolean {
  const ui = replies()[active]?.ui
  const anchor = ui ? anchorOf(ui) : undefined
  const from = last.places.find((place) => place.anchor === anchor)
  if (!from) return focusReply(0, 'first')
  const to = nearest(last.places, from, direction)
  if (!to) return false
  const list = replies()
  const owner = list.findIndex((message) => message.ui!.focusPlace(to))
  if (owner === -1) return false
  if (owner !== active) list[active]?.ui!.focus(null)
  active = owner
  return true
}

// oxlint-disable-next-line no-control-regex -- the wheel comes as an escape sequence.
const MOUSE = /\x1b\[<(\d+);\d+;\d+[Mm]/g

function onData(data: Buffer): void {
  if (data.includes(3)) return leave()
  let text = data.toString('utf8')
  // The wheel scrolls; up leaves the end, down to the end follows it again.
  text = text.replace(MOUSE, (_, button: string) => {
    if (button === '64') {
      scroll -= 3
      follow = false
    }
    if (button === '65') {
      scroll += 3
      if (scroll >= last.rows.length - height()) follow = true
    }
    return ''
  })
  if (timer) {
    if (text.length > 0) stopStreaming()
    return draw()
  }
  for (const key of keysOf(text)) {
    if (key.name === 'pageup' || key.name === 'pagedown') {
      scroll += (key.name === 'pageup' ? -1 : 1) * (height() - 2)
      follow = false
      continue
    }
    const list = replies()
    const ui = list[active]?.ui
    const before = messages.length
    const taken = ui?.key(key) ?? false
    if (!taken && key.name === 'tab') focusReply(active + 1, 'first')
    if (!taken && key.name === 'backtab') focusReply(active - 1, 'last', -1)
    if (
      !taken &&
      (key.name === 'up' || key.name === 'down' || key.name === 'left' || key.name === 'right')
    )
      arrow(key.name)
    // A message sent: the chat grows, and the view goes to its end.
    if (messages.length > before) {
      messages.at(-1)!.shown = messages.at(-1)!.text.length
      follow = true
      scroll = Number.MAX_SAFE_INTEGER
    } else follow = false
    last = layout()
  }
  draw()
}

function leave(): void {
  out.write('\x1b[?1000l\x1b[?1006l\x1b[?25h\x1b[?1049l')
  process.exit(0)
}

if (!process.stdin.isTTY || !out.isTTY) {
  // Not a terminal: the chat as text, once.
  for (const message of messages) message.shown = message.text.length
  for (const row of layout().rows) console.log(lineText(row))
  process.exit(0)
}
out.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[?1000h\x1b[?1006h')
process.stdin.setRawMode(true)
process.stdin.on('data', onData)
out.on('resize', () => {
  shown = []
  out.write('\x1b[2J')
  draw()
})
draw()
