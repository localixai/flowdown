/**
 * The terminal half of the README's first picture: `demo/scenes/tour.md` streamed in, then worked
 * from the keyboard at the moments `demo/scenes/tour.json` names, each key named under the reply.
 * The page half follows the same file (`demo/src/tour.ts`), so the two move together.
 *
 *     bun tour.ts          # from this folder
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { highlight } from '@localix-ai/flowdown/highlight'
import { createTerminalView, toAnsi } from '@localix-ai/flowdown/tui'
import { widgets } from '@localix-ai/flowdown/widgets'
import { createWidgetTerminal, type Key } from '@localix-ai/flowdown/widgets/tui'

const scenes = join(import.meta.dirname, '../../demo/scenes')
const reply = readFileSync(join(scenes, 'tour.md'), 'utf8')
  .split('\n---\n')
  .slice(1)
  .join('\n---\n')
const tour = JSON.parse(readFileSync(join(scenes, 'tour.json'), 'utf8')) as {
  characters: number
  steps: { at: number; keys: Key['name'][] }[]
  end: number
}
/** A frame of the picture: the page half is captured at 20 a second. */
const FRAME = 50
/** The time between two keys of one step. */
const KEY_GAP = 120
const NAMES: Partial<Record<Key['name'], string>> = {
  tab: 'Tab',
  space: 'Space',
  right: '→',
  left: '←',
  enter: 'Enter',
}

const out = process.stdout
const columns = () => Math.min(out.columns || 80, 80)
const ui = createWidgetTerminal()
const view = createTerminalView({
  width: columns(),
  highlight,
  extensions: [widgets()],
  components: ui.components,
})
const start = performance.now()
/** Waits until `ms` after the start, so a slow frame does not push the rest later. */
const until = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, start + ms - performance.now())))

let shown: string[] = []
/** Writes the reply's rows and a line under them, from the first row that changed. */
function draw(text: string, streaming: boolean, under: string): void {
  const rows = ui.frame(() => view.render(text, { streaming, width: columns() }))
  const lines = [...rows.map((row) => toAnsi([row])), '', `\x1b[2m${under}\x1b[0m`]
  let same = 0
  while (same < shown.length && same < lines.length && shown[same] === lines[same]) same++
  const up = Math.min(shown.length - same, (out.rows || 24) - 1)
  const from = shown.length - up
  const rest = lines.slice(from).map((line) => `${line}\n`)
  out.write(`${up > 0 ? `\x1b[${up}A` : ''}\r\x1b[J${rest.join('')}`)
  shown = lines
}

out.write('\x1b[?25l')
process.on('exit', () => out.write('\x1b[?25h'))

// The reply streams in, as many characters a frame as the page half takes.
const characters = [...reply]
const frames = Math.ceil(characters.length / tour.characters)
for (let frame = 1; frame <= frames; frame++) {
  await until(frame * FRAME)
  draw(characters.slice(0, frame * tour.characters).join(''), frame < frames, '')
}
const whole = frames * FRAME
draw(reply, false, '')

// Each step's keys, the last one at its moment.
for (const step of tour.steps) {
  for (const [index, name] of step.keys.entries()) {
    await until(whole + step.at * 1000 - (step.keys.length - 1 - index) * KEY_GAP)
    ui.press(
      { name } as Key,
      ui.frame(() => view.render(reply, { width: columns() })),
    )
    draw(reply, false, `key: ${NAMES[name] ?? name}`)
  }
}
await until(whole + tour.end * 1000)
