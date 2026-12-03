/**
 * Generative Markdown in a terminal: a reply's cards, sliders, forms and charts, worked from the
 * keyboard. Tab and Shift+Tab (or the up and down arrows) walk the controls, left and right move a
 * slider, Space and Enter press, tick and choose, a field takes what is typed. Ctrl+C leaves.
 *
 *     bun widgets.ts ../../demo/scenes/cards.md     # a reply of the demo; the part after `---`
 *     bun widgets.ts reply.md                       # a reply of your own
 *
 * What the reply sends (`send("…")`) is printed under it, where a chat would send it to the model.
 */
import { readFileSync } from 'node:fs'
import { createTerminalView, toAnsi } from '@localix-ai/flowdown/tui'
import { widgets } from '@localix-ai/flowdown/widgets'
import { createWidgetTerminal, keysOf } from '@localix-ai/flowdown/widgets/tui'

const file = process.argv[2]
if (!file) {
  console.error('usage: bun widgets.ts <reply.md>')
  process.exit(1)
}
const text = readFileSync(file, 'utf8')
// A demo scene holds the question, `---`, then the reply.
const reply = text.includes('\n---\n') ? text.split('\n---\n').slice(1).join('\n---\n') : text
const out = process.stdout
const sent: string[] = []

const ui = createWidgetTerminal({ onSend: (message) => sent.push(message) })
const view = createTerminalView({
  width: Math.min(out.columns || 80, 80),
  extensions: [widgets()],
  components: ui.components,
})

function draw(): void {
  const rows = ui.frame(() => view.render(reply))
  const footer = sent.map((message) => `\x1b[2m→ sent:\x1b[0m ${message}`)
  // The alternate screen, from its top: the reply is drawn whole each time a key changes it.
  out.write(
    `\x1b[H\x1b[2J${toAnsi(rows)}\n\n${footer.join('\n')}\n\x1b[2mTab move · ←→ slide · Space/Enter press · Ctrl+C quit\x1b[0m`,
  )
}

out.write('\x1b[?1049h\x1b[?25l')
const leave = () => {
  out.write('\x1b[?25h\x1b[?1049l')
  for (const message of sent) console.log(`sent: ${message}`)
  process.exit(0)
}
process.stdin.setRawMode(true)
process.stdin.on('data', (data: Buffer) => {
  if (data.includes(3)) return leave()
  if (
    keysOf(data)
      .map((key) => ui.key(key))
      .some(Boolean)
  )
    draw()
})
draw()
