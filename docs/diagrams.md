---
title: Diagrams
description:
  Draw `mermaid` fences, every kind Mermaid has, in the colours of the page and with no
  dependency, loaded only when a reply holds a diagram.
---

# Diagrams

A ` ```mermaid ` fence is a diagram. Without `mermaid` it is shown as its source; pass `mermaid` to
draw it:

```tsx
import { Markdown } from '@localix-ai/flowdown'

export function Reply({ text }: { text: string }) {
  return <Markdown mermaid>{text}</Markdown>
}
```

Nothing to install: diagrams are drawn by [`@localix-ai/diagram`](#the-package-underneath), built
into flowdown and fetched the first time a document holds a diagram, so a page without one never
loads it. It reads every kind Mermaid has (flowchart, sequence, class, state, ER, gantt, pie,
mindmap, timeline, journey, gitGraph, quadrant, xychart, sankey, requirement, C4, block, packet,
kanban, architecture, radar, treemap, ZenUML) and draws it as SVG: rounded boxes lightly filled,
thin edges, a sans-serif label, every colour the page's own text colour at an opacity, so a diagram
sits on a light page and a dark one alike.

To draw with Mermaid itself instead, pass a loader: `mermaid={() => import('mermaid')}`, and
install `mermaid`. What is below holds for either, unless it names one.

````markdown
```mermaid
flowchart LR
  Model -- tokens --> Page
  Page --> Split[Split into blocks]
  Split --> Last[Parse the last block]
```
````

```mermaid
flowchart LR
  Model -- tokens --> Page
  Page --> Split[Split into blocks]
  Split --> Last[Parse the last block]
```

## What is drawn when

| Situation                         | Shown                                                                   |
| --------------------------------- | ----------------------------------------------------------------------- |
| No `mermaid`                      | The source, as code.                                                    |
| The fence is still being written  | The source, as code. A diagram is drawn only once its fence is closed.  |
| The engine is loading or drawing  | The source, with "Drawing diagram…" under it.                           |
| Drawn                             | The diagram, `figure.fd-diagram` labelled "Diagram" for screen readers, with its [toolbar](#toolbar-and-viewer). |
| The source does not parse         | The source, with "Diagram could not be drawn:" and the reason: "Not a diagram this draws", or the first line of Mermaid's own error. |

Waiting for the closed fence keeps a streaming reply calm: a half-written diagram would otherwise
fail to parse on every token and flash an error, or redraw its layout dozens of times.

Diagrams are drawn in the browser only. On a server, and in the first render of a hydrating page,
the source is shown; the diagram replaces it after hydration.

## Toolbar and viewer

A drawn diagram has a small toolbar in its top right corner. It shows when the pointer is over the
diagram or the focus is in it, and always on a touch screen, where its buttons are 44 px targets.

| Button                       | Does                                                                     |
| ---------------------------- | ------------------------------------------------------------------------ |
| Enlarge diagram              | Opens the viewer.                                                        |
| Show source / Show diagram   | Swaps the picture for its Mermaid source, and back.                      |
| Copy source                  | Copies the source; the button reads "Copied" for a moment. Uses the Clipboard API, and the copy command where the page has no access to it. |
| Download SVG                 | Saves the picture as `diagram.svg`, sized by its own `viewBox`.          |

A fence still being written, a diagram still being drawn, and one that failed show their source
and no toolbar: there is no picture to enlarge or save.

The viewer is a modal `<dialog>` over most of the window (all of it on a phone), with the diagram
fitted to it:

| To                     | Pointer                         | Keys            |
| ---------------------- | ------------------------------- | --------------- |
| Pan                    | Drag                            | Arrow keys      |
| Zoom                   | Wheel, trackpad pinch, two fingers, or **−** and **+** | `-` and `+` |
| Fit to the window      | The fit button                  | `0`             |
| See it at its own size | The percentage (100%)           |                 |
| Close                  | The close button, or a click outside | Escape     |

On close the focus returns to the Enlarge button. The zoom buttons and keys glide unless the reader
has asked for reduced motion; a drag or a pinch follows the hand. The viewer's code is its own
chunk, loaded the first time the pointer or the focus reaches an Enlarge button, so a page whose
diagrams are never enlarged does not download it.

The words are [labels](components.md#labels) (`enlarge`, `showSource`, `zoomIn`, `close`, …), and
the classes are in [Styling](styling.md#restyling-an-element).

## Colours and themes

A built-in diagram takes the text colour of the Markdown around it, at different opacities, so it
follows a light or a dark page by itself. Its series have colours of their own, and take yours where
you set them:

```css
:root {
  --fd-chart-1: #0f766e;
  --fd-chart-2: #b45309;
}
```

| Token | Colours | Class |
| --- | --- | --- |
| `--fd-chart-1` … `--fd-chart-8` | A pie's slices, in order; the ninth takes the first token again. | `fd-diagram-c0` … `fd-diagram-c9` |
| `--fd-chart-1` | The first series: a chart's bars, the main branch, a Gantt chart's tasks. | `fd-diagram-cyan`, `fd-diagram-bar` |
| `--fd-chart-2` | The second series or branch. | `fd-diagram-magenta` |
| `--fd-chart-3` | The third branch, and what is done. | `fd-diagram-green` |
| `--fd-chart-4` | The fourth branch, and what is active. | `fd-diagram-yellow` |

A token you leave out leaves its series as it was. Red (`fd-diagram-red`) follows no token: it marks a
critical task or a low score, whatever the series are. For one kind of mark alone, set its class: a
shape carries its colour as its fill, its stroke or its `color`.

With Mermaid's own engine, flowdown reads the resolved tokens and passes them to Mermaid's `base`
theme, in place of its default palette:

| Token                                   | Used for                          |
| --------------------------------------- | --------------------------------- |
| `--fd-bg`, `--fd-fg`                  | The background and text.          |
| `--fd-fg-soft`, `--fd-fg-faint`       | Secondary text and lines.         |
| `--fd-border`, `--fd-border-strong`   | Node borders and edges.           |
| `--fd-chart-1` … `--fd-chart-8`       | Series and categories: pie slices, chart lines, sections. Eight colours of flowdown's own where you set none. |

When the colours change, such a diagram is drawn again: the system's light or dark scheme, or the
`class`, `data-theme` or `style` attribute of `<html>` (where theme switchers put it). A look that
was drawn before comes from the cache, so switching back is instant.

## Kinds

The built-in engine draws the kinds listed at the top of this page; Mermaid's own draws any kind the
version you installed knows. The prompt teaches the model the ones that are stable
and useful in a reply: `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`,
`pie`, `xychart-beta`, `classDiagram`, `mindmap`, `timeline`, `quadrantChart`, `sankey-beta`,
`radar-beta`, `treemap-beta` and `gitGraph`. Turn diagrams on in the prompt and the renderer
together:

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = answerFormatPrompt({ diagrams: true })
```

## In a terminal

`drawDiagram` of `@localix-ai/flowdown/tui/diagram`, passed to the terminal target as `diagrams`,
draws every kind of diagram itself, with no Mermaid and no package: graphs in boxes and lines, time
in bars and rails, charts in bars, plots and grids. A diagram too wide for the terminal is written
as an outline of what it holds, and one that does not read shows its source.
[Other targets](targets.md#a-terminal) shows what it draws.

## Safety and cost

- A built-in diagram is SVG with no script, event handler or link in it, and it loads nothing.
- Mermaid's own engine runs with `securityLevel: 'strict'`: labels are sanitized and click handlers
  are off, so a diagram in a reply cannot run script or open links on its own. It can still request
  a picture a diagram names; [Security](security.md#diagrams) says how to stop that.
- Each source is parsed before it is rendered, so an invalid one costs a parse, not a layout.
- All diagrams on the page are drawn through one queue, one at a time, because Mermaid's own
  renderer is global. A diagram that unmounts before its turn is dropped from the queue.
- Drawn diagrams are cached by source and colours. A thread that re-renders, or a reply that is
  remounted, does not lay them out again.

## Your own diagram

To put your own frame around a diagram, draw the fence with `components.diagram`. It replaces the
whole of the built-in one: the toolbar and the viewer too, so a page that wants other buttons, or
none, draws its own. Keep the page's renderer, so your diagrams and the built-in ones share one
queue and one cache:

```tsx
import { useEffect, useRef, useState } from 'react'
import type { MarkdownComponents } from '@localix-ai/flowdown'
import { builtInDiagrams, mermaidRendererFor, resolveMermaidLook } from '@localix-ai/flowdown/mermaid'

const renderer = mermaidRendererFor(builtInDiagrams)

function MyDiagram({ source }: { source: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const look = resolveMermaidLook(frame.current!)
    renderer.render(source, look, controller.signal).then(setSvg, () => setSvg(null))
    return () => controller.abort()
  }, [source])
  // The SVG holds no script, handler, link or style: what a model wrote is text in it.
  return <div ref={frame} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
}

const components: MarkdownComponents = {
  // The fence still being written has `growing` set: wait for it to close.
  diagram: ({ source, growing }) => (growing ? <p>Drawing…</p> : <MyDiagram source={source} />),
}
```

## Pictures

A small schematic explains some answers better than words: where a muscle is, which port on a
device, how a room is laid out. A model draws one as hand-written SVG in a ` ```svg ` fence. Pass
`pictures` to draw it, and teach it with `answerFormatPrompt({ pictures: true })`; without it the
fence is code, as it is on GitHub.

```tsx
<Markdown pictures>{text}</Markdown>
```

Pictures are drawn by `@localix-ai/flowdown/pictures`, fetched the first time a document
holds one; until it is there the fence draws nothing. On a server, and for `renderToHtml`, `mount`
and `defineMarkdownElement`, pass the entry itself, as `html` takes `@localix-ai/flowdown/html`:

```ts
import { pictures } from '@localix-ai/flowdown/pictures'

renderToHtml(reply, { pictures }) // or <Markdown pictures={pictures}> on a server
```

````markdown
```svg
<svg viewBox="0 0 170 210" width="116">
  <path d="M85 49 L59 64 L62 108 L85 91Z" fill="#dc5353" fill-opacity=".85"/>
  <text x="85" y="200" font-size="10" text-anchor="middle" fill="currentColor">Back view</text>
</svg>
```
````

The SVG is read by flowdown's own code and kept to what draws: shapes, text, gradients and clip
paths, with their geometry and paint (see [Security](security.md#pictures)). It is shown as an
`<img>`, `figure.fd-picture`, with its `<title>` as the caption when it has one. Text in
`currentColor` takes the reply's text colour, light or dark.

| Situation                          | Shown                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------- |
| No `pictures`                      | The source, as code.                                                      |
| The fence is still being written   | A quiet box of the picture's size, never the half-written SVG.            |
| 240 px wide or less                | Beside the text after it, at the start of the line; above it on a phone.  |
| Wider                              | A block of its own, centred, scaled down to the column.                   |
| Not one well-formed SVG, or over 16 KB | The source, as code.                                                  |

Code, tables, rules, diagrams and the next picture start below a picture beside the text.

## Trees are not diagrams

A ` ```tree ` fence draws a directory layout without Mermaid; see [Syntax](syntax.md). It needs no
loader and is drawn on the server too.

## The package underneath

Diagrams are [`@localix-ai/diagram`](https://github.com/localixai/flowdown/tree/main/packages/diagram),
a package of its own with no dependency. It lays a diagram out once, on a grid, and draws that
layout two ways: as SVG for a page and as boxes and lines for a terminal, so a reply's diagram
reads the same in both. It needs no browser, so a server can draw a diagram into its HTML:

```ts
import { drawDiagram, toSVG } from '@localix-ai/diagram'

toSVG('flowchart LR\n  A --> B') // '<svg …>', or null when the text is not a diagram it reads
drawDiagram('flowchart LR\n  A --> B', 80) // terminal rows
```

On one diagram of every kind it is over 20 times faster than Mermaid in Chromium, and 56 KB
gzipped against Mermaid's 1.6 MB (`bun run bench` in `packages/diagram`).
