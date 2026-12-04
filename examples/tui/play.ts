/**
 * A reply worked from the keyboard, played by itself: the demo's `play` scene streams into the
 * terminal, then the keys a reader would press arrive one by one, each named under the reply. A
 * wrong answer and the right one, the goal moved with the arrows, lessons added with Enter. It is
 * what `widgets.ts` does with your own keys, recorded by `record.sh` for the README.
 *
 *     bun play.ts                   # from this folder
 *     bun play.ts reply.md          # a reply of your own, with no keys to play
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createTerminalView, toAnsi } from '@localix-ai/flowdown/tui'
import { widgets } from '@localix-ai/flowdown/widgets'
import { createWidgetTerminal, type Key } from '@localix-ai/flowdown/widgets/tui'

const file = process.argv[2] ?? join(import.meta.dirname, '../../demo/scenes/play.md')
const source = readFileSync(file, 'utf8')
// A demo scene holds the question, `---`, then the reply.
const reply = source.includes('\n---\n') ? source.split('\n---\n').slice(1).join('\n---\n') : source
const out = process.stdout
const columns = () => Math.min(out.columns || 80, 80)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const ui = createWidgetTerminal()
const view = createTerminalView({
  width: columns(),
  extensions: [widgets()],
  components: ui.components,
})

/** The keys of the scene, each with what it is called and how long it is held on screen. */
const KEYS: [Key, string, number][] = process.argv[2]
  ? []
  : [
      [{ name: 'tab' }, 'Tab', 450],
      [{ name: 'tab' }, 'Tab', 450],
      [{ name: 'space' }, 'Space', 1300],
      [{ name: 'backtab' }, 'Shift+Tab', 450],
      [{ name: 'space' }, 'Space', 1500],
      [{ name: 'tab' }, 'Tab', 400],
      [{ name: 'tab' }, 'Tab', 600],
      [{ name: 'right' }, '→', 450],
      [{ name: 'right' }, '→', 900],
      [{ name: 'tab' }, 'Tab', 600],
      [{ name: 'enter' }, 'Enter', 450],
      [{ name: 'enter' }, 'Enter', 450],
      [{ name: 'enter' }, 'Enter', 450],
      [{ name: 'enter' }, 'Enter', 1800],
    ]

/** The rows on the screen, as they were written. */
let shown: string[] = []

/** Writes the reply's rows and a line under them over what is shown, from the first that changed. */
function draw(text: string, streaming: boolean, under = ''): void {
  const rows = ui.frame(() => view.render(text, { streaming, width: columns() }))
  const lines = [...rows.map((row) => toAnsi([row])), '', `\x1b[2m${under}\x1b[0m`]
  let same = 0
  while (same < shown.length && same < lines.length && shown[same] === lines[same]) same++
  const up = Math.min(shown.length - same, (out.rows || 24) - 1)
  const from = shown.length - up
  out.write(
    `${up > 0 ? `\x1b[${up}A` : ''}\r\x1b[J${lines
      .slice(from)
      .map((line) => `${line}\n`)
      .join('')}`,
  )
  shown = lines
}

out.write('\x1b[?25l')
process.on('exit', () => out.write('\x1b[?25h'))
process.on('SIGINT', () => process.exit(130))

// The reply streams in, a few characters a token, as a model sends it.
const characters = [...reply]
for (let at = 0, turn = 0; at < characters.length; turn++) {
  at += 1 + ((turn * 7) % 5)
  draw(characters.slice(0, at).join(''), true)
  await sleep(10)
}
draw(reply, false, KEYS.length > 0 ? 'Tab moves · Space and Enter press · arrows slide' : '')
await sleep(1200)

for (const [key, name, hold] of KEYS) {
  ui.press(
    key,
    ui.frame(() => view.render(reply, { width: columns() })),
  )
  draw(reply, false, `key: ${name}`)
  await sleep(hold)
}
