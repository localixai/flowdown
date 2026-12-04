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
  steps: { at: number; gap?: number; keys: Key['name'][] }[]
  end: number
}
/** A frame of the picture: the page half is captured at 20 a second. */
const FRAME = 50
/** The time between two keys of one step, unless the step names its own. */
const KEY_GAP = 0.3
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

/**
 * Draws the reply and a line under it over the whole window, its last rows when it is taller:
 * the window is all a recording shows, and a frame drawn whole never leaves a stale row behind.
 */
function draw(text: string, streaming: boolean, under: string): void {
  const rows = ui.frame(() => view.render(text, { streaming, width: columns() }))
  const lines = [...rows.map((row) => toAnsi([row])), '', `\x1b[2m${under}\x1b[0m`]
  const shown = lines.slice(Math.max(0, lines.length - (out.rows || 24)))
  out.write(`\x1b[H${shown.map((line) => `${line}\x1b[K`).join('\r\n')}\x1b[J`)
}

out.write('\x1b[?25l\x1b[H\x1b[2J')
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

// Each step's keys, the last one at its moment; under the reply, the key and how many in a row.
let last = ''
let times = 0
for (const step of tour.steps) {
  const gap = (step.gap ?? KEY_GAP) * 1000
  for (const [index, name] of step.keys.entries()) {
    await until(whole + step.at * 1000 - (step.keys.length - 1 - index) * gap)
    ui.press(
      { name } as Key,
      ui.frame(() => view.render(reply, { width: columns() })),
    )
    const label = NAMES[name] ?? name
    times = label === last ? times + 1 : 1
    last = label
    draw(reply, false, `key  ${label}${times > 1 ? ` ×${times}` : ''}`)
  }
}
await until(whole + tour.end * 1000)
