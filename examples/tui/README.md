# A reply streamed into a terminal

`reply.md` holds every form `flowdown` knows: headings, lists, tasks, callouts, steps, tabs, a
file tree, code, a diff, stats, a table, the case for and against, a diagram, math, a figure, a
folded section, sources and a footnote, and a card of figures and a chart in
[Generative Markdown](../../docs/widgets.md). `stream.ts` feeds it to
[`@localix-ai/flowdown/tui`](../../docs/targets.md) a few characters at a time, the way a model sends it,
and redraws the terminal as the text grows. Code is coloured by `@localix-ai/flowdown/highlight`,
formulas are written in Unicode, and the card is drawn by `@localix-ai/flowdown/widgets/tui`.

<p align="center">
  <img alt="bun stream.ts streaming reply.md into a terminal, token by token" src="../../docs/assets/readme/tui.gif" width="760">
</p>

```sh
bun install          # once, at the root of the repository
cd examples/tui
bun start
```

| Command                    | What it does                                              |
| :------------------------- | :-------------------------------------------------------- |
| `bun start`                | builds the package, then streams `reply.md`               |
| `bun stream.ts notes.md`   | streams a file of your own                                |
| `DELAY=0 bun stream.ts`    | as fast as the terminal takes it; 12 ms a token otherwise |
| `NO_COLOR=1 bun stream.ts` | the same rows without colours                             |
| `bun stream.ts \| cat`     | not a terminal: the finished reply, once, without colours |
| `bun run record`           | records the README's terminal demos                       |

## How it draws

`createTerminalView` keeps the reply between renders, so a block that did not change is not drawn
again. Each render returns every row; `draw` compares them with the rows on the screen, moves the
cursor up to the first one that differs, clears from there down and writes the rest. While the last
block grows, that is a few rows per token.

```ts
import { highlight } from '@localix-ai/flowdown/highlight'
import { createTerminalView, toAnsi } from '@localix-ai/flowdown/tui'

const view = createTerminalView({ width: process.stdout.columns, highlight })
let text = ''
for await (const token of stream) {
  text += token
  draw(view.render(text, { streaming: true }))
}
draw(view.render(text))
```

A terminal cannot rewrite a row that has scrolled out of its window. A footnote or a link defined
far below the place that uses it resolves only when the definition arrives, so the row above stays
as it was first written; `reply.md` keeps its footnote next to its definition for that reason. An
application that owns the whole screen, with its own scrolling, has no such limit.

## The recording

`bun run record` runs `record.sh`: asciinema records the example headless, agg draws the frames on
black at 20 a second and twice the width the README shows them, and gifsicle fits them to 48
colours, about half the size. It needs `brew install asciinema agg gifsicle`.

It makes two recordings into `docs/assets/readme`; `bun run record tui` or `bun run record tour`
makes one of them.

| Recording           | Window   | Where it is shown                                            |
| :------------------ | :------- | :----------------------------------------------------------- |
| `tui.gif`           | 90 by 26 | above, and in the README's terminal section                  |
| `tour-terminal.gif` | 50 by 28 | the right half of the README's first picture; not committed  |

`tour-terminal.gif` is `tour.ts` running: the demo's `tour` reply (`demo/scenes/tour.md`) streamed
in, then worked by the keys `demo/scenes/tour.json` names at its moments, each key named under the
reply. The first picture, `tour.gif`, is one animation of two halves: the same reply streamed and
worked by the pointer on a page, and `tour-terminal.gif` beside it. After recording `tour`,
`bun run shots tour` in [`demo`](../../demo) captures the page to the recording's size and on its
clock and joins the two, so the halves stay in step.
