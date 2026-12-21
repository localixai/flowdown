<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/logo.svg">
    <img src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/logo-light.svg" width="72" height="72" alt="">
  </picture>
</p>

<h1 align="center">flowdown</h1>

<p align="center">
  <strong>A lightweight, high-performance Markdown renderer for streaming AI replies, in React and the terminal</strong><br>
  16× faster on a long reply · 40 KB gzipped · 0 dependencies
</p>

<p align="center">
  <a href="https://github.com/localixai/flowdown/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/localixai/flowdown/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/@localix-ai/flowdown"><img alt="npm" src="https://img.shields.io/npm/v/@localix-ai/flowdown?color=black&label=npm"></a>
  <a href="https://github.com/localixai/flowdown/blob/main/crates/flowdown/README.md"><img alt="Rust crate" src="https://img.shields.io/github/v/tag/localixai/flowdown?filter=rust-v%2A&label=crate&color=black"></a>
  <a href="https://github.com/localixai/flowdown/blob/main/packages/flowdown/LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-black"></a>
  <a href="https://buymeacoffee.com/localix"><img alt="Buy us a coffee" src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://localix.ai/flowdown"><b>localix.ai/flowdown</b></a> ·
  <a href="https://localix.ai/flowdown/docs/getting-started">Get started</a> ·
  <a href="https://localix.ai/flowdown/docs/syntax">Syntax</a> ·
  <a href="https://localix.ai/flowdown/docs/api">API</a> ·
  <a href="https://localix.ai/flowdown/docs/comparison">Comparison</a> ·
  <a href="https://localix.ai/flowdown/docs/rust">Rust</a>
</p>

<p align="center">
  <img alt="One reply streamed twice, side by side on black, on a page and in a terminal: a heading with colored, italic, struck-through and code text, figures, a warning, numbered steps with code, tabs, a table, pros and cons, a file tree, math, details and sources, then three cards worked by the pointer on the page and by keys in the terminal. A slider moves from 12 to 24 pods and a switch turns the figures into hours a year; three boxes are ticked, a progress bar fills and a badge reads ready; a quick check is answered wrong, then right" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tour.gif" width="878">
</p>

<p align="center">
  <sub>One reply, streamed and then worked twice: by <code>&lt;Markdown&gt;</code> on a page, with the pointer, and by <code>@localix-ai/flowdown/tui</code> in a terminal, with keys.</sub>
</p>

flowdown draws a model's reply as it arrives: GitHub Markdown, plus the forms a model can write
and a reader can scan, such as steps, tabs, headline figures, callouts, sources, file trees,
diagrams and math. Unfinished syntax is repaired as it streams, so a half-written
`**bold` or link address is never shown raw.

<p align="center">
  <a href="https://localix.ai/flowdown/docs/comparison">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/localixai/flowdown/main/bench/results/charts/speed-dark.svg">
      <img alt="Main-thread time to stream a 100k-character reply: flowdown 0.15 s, markdown-to-jsx 2.4 s, markstream 5.7 s, Streamdown 6.5 s, marked-react 7.7 s, react-markdown stopped after 30 s" src="https://raw.githubusercontent.com/localixai/flowdown/main/bench/results/charts/speed-light.svg" width="760">
    </picture>
  </a>
</p>

<p align="center">
  <sub>Main-thread time to stream one 100k-character reply into a page, on an Apple M5. <a href="#measured">How it is measured</a>.</sub>
</p>

## Highlights

- **Fast at any length.** Only the block being written is parsed again: a 100k-character reply takes
  0.15 s, 16 times less than the next fastest renderer.
- **Light.** One package, no dependencies, 40 KB gzipped. Math and diagrams are built in and load
  only for a reply that has them.
- **Made for a stream.** An open `**bold`, a link whose address is still arriving and an unclosed
  code fence are drawn as what they are about to be.
- **One reply, every screen.** React, plain HTML, a custom element and the terminal, from the same
  parser. A [Rust crate](#in-rust) reads the same dialect.
- **Complete.** Every example of the CommonMark and GitHub specifications passes
  ([conformance](https://localix.ai/flowdown/docs/conformance)).
- **Safe by default.** Raw HTML is held to a list of tags and links to safe protocols; scripts and
  event handlers are dropped ([security](https://localix.ai/flowdown/docs/security)).

## Quick start

```sh
npm install @localix-ai/flowdown
```

```tsx
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

export function Reply({ text, done }: { text: string; done: boolean }) {
  return <Markdown streaming={!done}>{text}</Markdown>
}
```

It needs React 18 or 19. To have the model write steps, tabs and the other
forms, add `answerFormatPrompt()` from `@localix-ai/flowdown/prompt` to its system prompt
([prompting](https://localix.ai/flowdown/docs/prompting)). Coming from another renderer:
[migrating](https://localix.ai/flowdown/docs/recipes/migrating). With the Vercel AI SDK:
[the recipe](https://localix.ai/flowdown/docs/recipes/ai-sdk).

In a terminal, the same reply is rows of styled text:

```ts
import { renderToAnsi } from '@localix-ai/flowdown/tui'

console.log(renderToAnsi(reply, { width: process.stdout.columns }))
```

## What a reply can look like

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Steps and callouts</b><br><br>
      <a href="https://localix.ai/flowdown/docs/syntax"><img alt="Three numbered steps to roll back a deploy, one with a shell command, and a warning about migrations" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/steps-dark.png"></a>
    </td>
    <td width="50%" valign="top">
      <b>File trees and highlighted code</b><br><br>
      <a href="https://localix.ai/flowdown/docs/highlighting"><img alt="A file tree with notes beside its files, then a titled block of highlighted TypeScript and a tip" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/code-dark.png"></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Diffs, folded sections and sources</b><br><br>
      <a href="https://localix.ai/flowdown/docs/syntax"><img alt="A diff of a build config, a folded section of timings and two numbered sources" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/sources-dark.png"></a>
    </td>
    <td width="50%" valign="top">
      <b>Math, as MathML</b><br><br>
      <a href="https://localix.ai/flowdown/docs/math"><img alt="A reply explaining cross-entropy with sums, fractions, a labelled brace, labelled arrows and cases" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/math-dark.png"></a>
    </td>
  </tr>
</table>

Each form is a quote line and a list, so where it is not rendered it still reads as Markdown.
[The syntax](https://localix.ai/flowdown/docs/syntax) shows them all.

## Measured

| Renderer | 100k-character reply | Against flowdown | Download, gzip | Packages |
| :--- | ---: | ---: | ---: | ---: |
| **flowdown** | **0.15 s** | **1×** | **40 KB** | **1** |
| markdown-to-jsx | 2.4 s | 16× | 31 KB | 1 |
| markstream | 5.7 s | 38× | 212 KB | 19 |
| Streamdown | 6.5 s | 43× | 156 KB | 118 |
| marked-react | 7.7 s | 51× | 27 KB | 3 |
| react-markdown | stopped after 30 s | not finished | 50 KB | 82 |

The time is the main-thread work of streaming the reply 20 characters an update
([results](https://github.com/localixai/flowdown/blob/main/bench/results/latest.md)); the download leaves React out
([results](https://github.com/localixai/flowdown/blob/main/bench/results/size.md)). On a 5k chat answer the gap is smaller: 9 ms against 15 ms for
the next. The other replies, a run in a real browser, and when another renderer suits better are in
[the comparison](https://localix.ai/flowdown/docs/comparison). Your own run: `bun run bench`.

## Generative Markdown

A reply can hold parts the reader uses: a slider that recounts a figure, a checklist, a
questionnaire that is sent back filled in. The model writes them as text, tags with Markdown inside
them and values in braces, and nothing in it is run as code. The cards at the end of the recording
above are such a reply. This is a slider and the figure it changes:

```md
<state minutes={15} />
<card>
<slider bind="minutes" min=1 max=30 label="Running time" unit="min" />
<metric label="Cost a month" value={`€${(minutes * 0.6).toFixed(2)}`} />
</card>
```

`@localix-ai/flowdown/widgets` reads it and writes the prompt that teaches it, by the sections a
page chooses; `/widgets/react` and `/widgets/tui` draw it, and hand what the reader does to the
page as typed events through a policy of the page's own
([Generative Markdown](https://localix.ai/flowdown/docs/widgets)).

## Beyond React

One package covers every target, each behind its own import path. Only the first one imports
React.

| Import                         | Draws                                              |
| ------------------------------ | -------------------------------------------------- |
| `@localix-ai/flowdown`         | React elements                                     |
| `@localix-ai/flowdown/static`  | HTML text, for a server or an email                |
| `@localix-ai/flowdown/dom`     | a page with no framework, kept up to date in place |
| `@localix-ai/flowdown/element` | `<flow-down>`, for Vue, Svelte, Solid or Angular   |
| `@localix-ai/flowdown/tui`     | the rows of a terminal                             |

Each target's options are in [other targets](https://localix.ai/flowdown/docs/targets). The parser
(`/engine`), a growing reply as blocks (`/document`), a remark plugin (`/remark`) and the rest of the
pieces are entries of their own, listed in [the API](https://localix.ai/flowdown/docs/api).

## In Rust

A Rust crate with no dependencies reads the same dialect into a tree, for a terminal, a server
or an agent written in Rust. It is held to the same specifications as the npm package, passes the
same cases of the dialect's forms ([spec/](https://github.com/localixai/flowdown/blob/main/spec/README.md)) and teaches a model with the same
prompt.

```toml
[dependencies]
flowdown = { git = "https://github.com/localixai/flowdown", tag = "rust-v0.3.1" }
```

```rust
let doc = flowdown::parse("> [!STEPS] Cut a release\n1. **Run the checks**\n2. **Tag it**\n");
```

It builds its tree faster than `pulldown-cmark` pulls its events. Beside it,
[flowdown-widgets](https://github.com/localixai/flowdown/blob/main/crates/flowdown-widgets/README.md) works a reply's components as the npm
package does: state, expressions, `{#each}` and `{#if}`, and what a press does, with the prompt
for the sections a host chooses. What it reads, how fast and how it is made:
[crates/flowdown](https://github.com/localixai/flowdown/blob/main/crates/flowdown/README.md) and
[the Rust crate](https://localix.ai/flowdown/docs/rust) page of the docs.

## Documentation

Everything is at **[localix.ai/flowdown/docs](https://localix.ai/flowdown/docs)**.

| | |
| :--- | :--- |
| Start | [Getting started](https://localix.ai/flowdown/docs/getting-started) · [Introduction](https://localix.ai/flowdown/docs/introduction) · [Comparison](https://localix.ai/flowdown/docs/comparison) |
| Write | [Syntax](https://localix.ai/flowdown/docs/syntax) · [Prompting](https://localix.ai/flowdown/docs/prompting) · [Conformance](https://localix.ai/flowdown/docs/conformance) |
| Render | [Streaming](https://localix.ai/flowdown/docs/streaming) · [Styling](https://localix.ai/flowdown/docs/styling) · [Components](https://localix.ai/flowdown/docs/components) · [Highlighting](https://localix.ai/flowdown/docs/highlighting) · [Math](https://localix.ai/flowdown/docs/math) · [Diagrams](https://localix.ai/flowdown/docs/diagrams) |
| Interact | [Generative Markdown](https://localix.ai/flowdown/docs/widgets) · [Questions and cards](https://localix.ai/flowdown/docs/quiz) |
| Beyond React | [Other targets](https://localix.ai/flowdown/docs/targets) · [Extensions and remark](https://localix.ai/flowdown/docs/remark) · [The Rust crate](https://localix.ai/flowdown/docs/rust) |
| Recipes | [Vercel AI SDK](https://localix.ai/flowdown/docs/recipes/ai-sdk) · [A documentation site](https://localix.ai/flowdown/docs/recipes/docs-site) · [Migrating](https://localix.ai/flowdown/docs/recipes/migrating) |
| Reference | [API](https://localix.ai/flowdown/docs/api) · [Security](https://localix.ai/flowdown/docs/security) · [npm changelog](https://github.com/localixai/flowdown/blob/main/packages/flowdown/CHANGELOG.md) · [Rust changelog](https://github.com/localixai/flowdown/blob/main/crates/flowdown/CHANGELOG.md) |


## Support

flowdown is free and made by a small lab without investors. If it saves you time, you can [buy us a coffee](https://buymeacoffee.com/localix).

## Contributing

Start with [CONTRIBUTING.md](https://github.com/localixai/flowdown/blob/main/CONTRIBUTING.md): what a change keeps, and the checks.

## License

[MIT](https://github.com/localixai/flowdown/blob/main/packages/flowdown/LICENSE)
