<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/logo.svg">
    <img src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/logo-light.svg" width="72" height="72" alt="">
  </picture>
</p>

<h1 align="center">flowdown</h1>

<p align="center">
  <strong>A lightweight, high-performance Markdown renderer for streaming AI replies, in React and the terminal</strong><br>
  21× faster on a long reply · 44 KB gzipped · 0 dependencies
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

flowdown draws a model's reply as it arrives: GitHub Markdown, plus steps, tabs, figures, callouts,
sources, diagrams, math and controls the reader can use. It has its own parser and no dependencies.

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

It needs React 18 or 19. To have the model write steps, tabs and the other forms, add
`answerFormatPrompt()` from `@localix-ai/flowdown/prompt` to its system prompt
([prompting](https://localix.ai/flowdown/docs/prompting)). There are guides for
[moving from another renderer](https://localix.ai/flowdown/docs/recipes/migrating) and for the
[Vercel AI SDK](https://localix.ai/flowdown/docs/recipes/ai-sdk).

## Repaired while it streams

<p align="center">
  <img alt="Three replies stopped mid-syntax, as text and as drawn: a link whose address is half-typed is a link, a table shows the rows that are whole, and an open code fence is a highlighted code block" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/midstream.png" width="880">
</p>

A reply stops mid-word many times a second. flowdown completes what is open, holds back a table row
until it is whole, and parses again only the block being written
([streaming](https://localix.ai/flowdown/docs/streaming)).

## Fast at any length

<p align="center">
  <a href="https://localix.ai/flowdown/docs/comparison"><img alt="Main-thread time to stream a 100k-character reply, gzipped download and packages installed: flowdown 0.11 s, 44 KB, 1; markdown-to-jsx 2.4 s, 31 KB, 1; markstream 5.7 s, 212 KB, 19; Streamdown 6.5 s, 156 KB, 118; marked-react 7.7 s, 27 KB, 3; react-markdown over 30 s, 50 KB, 82" src="https://raw.githubusercontent.com/localixai/flowdown/main/bench/results/charts/speed.svg" width="880"></a>
</p>

This is main-thread time on an Apple M5, 20 characters an update. On a 5k chat answer the gap is
smaller, 9 ms against 15 ms for the next. [The comparison](https://localix.ai/flowdown/docs/comparison)
has every reply, a run in a real browser and the cases where another renderer suits better.

## What a reply can hold

<table>
  <tr>
    <td width="50%"><a href="https://localix.ai/flowdown/docs/syntax"><img alt="Three numbered steps to roll back a deploy, one with a shell command, and a warning about migrations" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-steps.png"></a></td>
    <td width="50%"><a href="https://localix.ai/flowdown/docs/highlighting"><img alt="A file tree with a note beside each file, and a titled block of highlighted TypeScript" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-code.png"></a></td>
  </tr>
  <tr>
    <td><a href="https://localix.ai/flowdown/docs/syntax"><img alt="Two headline figures, a table of build times before and after, and a numbered source" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-figures.png"></a></td>
    <td><a href="https://localix.ai/flowdown/docs/diagrams"><img alt="A sequence diagram between you, the app and the model" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-diagram.png"></a></td>
  </tr>
  <tr>
    <td><a href="https://localix.ai/flowdown/docs/math"><img alt="Two formulas: a loss with a sum and a softmax fraction, and its gradient with a labelled brace" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-math.png"></a></td>
    <td><a href="https://localix.ai/flowdown/docs/widgets"><img alt="A card with a goal slider, a progress bar, a badge that reads 2 to go and two buttons" src="https://raw.githubusercontent.com/localixai/flowdown/main/docs/assets/readme/tile-card.png"></a></td>
  </tr>
</table>

The model writes all of it as text. Steps, figures and sources are quote lines and lists, so where
they are not rendered they still read as Markdown ([syntax](https://localix.ai/flowdown/docs/syntax)).
The last card is [Generative Markdown](https://localix.ai/flowdown/docs/widgets), turned on with
`widgets` from `@localix-ai/flowdown/widgets`: tags with values the reader changes, none of it run
as code. Raw HTML is held to a list of tags and links to safe protocols
([security](https://localix.ai/flowdown/docs/security)).

## One reply, every screen

| Where | Import | Draws |
| :--- | :--- | :--- |
| React | `@localix-ai/flowdown` | React elements |
| Terminal | `@localix-ai/flowdown/tui` | rows of styled text |
| Server, email | `@localix-ai/flowdown/static` | HTML text |
| No framework | `@localix-ai/flowdown/dom` | a page kept up to date in place |
| Vue, Svelte, Solid, Angular | `@localix-ai/flowdown/element` | `<flow-down>` |
| Rust | [`crates/flowdown`](https://github.com/localixai/flowdown/blob/main/crates/flowdown/README.md) | a tree, for a program that draws its own |

Only the first import loads React. Each one's options are in
[other targets](https://localix.ai/flowdown/docs/targets), and the parser, the remark plugin and the
other pieces are in [the API](https://localix.ai/flowdown/docs/api). Both parsers, the npm package's
and the crate's, are held to every example of the CommonMark and GitHub specifications
([conformance](https://localix.ai/flowdown/docs/conformance)).

## Documentation

| Start here | [localix.ai/flowdown/docs](https://localix.ai/flowdown/docs) |
| :--- | :--- |
| Begin | [Getting started](https://localix.ai/flowdown/docs/getting-started) · [Introduction](https://localix.ai/flowdown/docs/introduction) · [Comparison](https://localix.ai/flowdown/docs/comparison) |
| Write | [Syntax](https://localix.ai/flowdown/docs/syntax) · [Prompting](https://localix.ai/flowdown/docs/prompting) · [Conformance](https://localix.ai/flowdown/docs/conformance) |
| Render | [Streaming](https://localix.ai/flowdown/docs/streaming) · [Styling](https://localix.ai/flowdown/docs/styling) · [Components](https://localix.ai/flowdown/docs/components) · [Highlighting](https://localix.ai/flowdown/docs/highlighting) · [Math](https://localix.ai/flowdown/docs/math) · [Diagrams](https://localix.ai/flowdown/docs/diagrams) |
| Interact | [Generative Markdown](https://localix.ai/flowdown/docs/widgets) · [Questions and cards](https://localix.ai/flowdown/docs/quiz) |
| Beyond React | [Other targets](https://localix.ai/flowdown/docs/targets) · [Extensions and remark](https://localix.ai/flowdown/docs/remark) · [The Rust crate](https://localix.ai/flowdown/docs/rust) |
| Recipes | [Vercel AI SDK](https://localix.ai/flowdown/docs/recipes/ai-sdk) · [A documentation site](https://localix.ai/flowdown/docs/recipes/docs-site) · [Migrating](https://localix.ai/flowdown/docs/recipes/migrating) |
| Reference | [API](https://localix.ai/flowdown/docs/api) · [Security](https://localix.ai/flowdown/docs/security) · [npm changelog](https://github.com/localixai/flowdown/blob/main/packages/flowdown/CHANGELOG.md) · [Rust changelog](https://github.com/localixai/flowdown/blob/main/crates/flowdown/CHANGELOG.md) |

## Support

flowdown is free and made by a small lab without investors. If it saves you time, you can [buy us a coffee](https://buymeacoffee.com/localix).

Questions, ideas and what you built are welcome on Reddit, in [r/LocalixLab](https://www.reddit.com/r/LocalixLab/).

## Contributing

Start with [CONTRIBUTING.md](https://github.com/localixai/flowdown/blob/main/CONTRIBUTING.md): what a change keeps, and the checks.

## License

[MIT](https://github.com/localixai/flowdown/blob/main/packages/flowdown/LICENSE)
