<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo.svg">
    <img src="docs/assets/logo-light.svg" width="72" height="72" alt="">
  </picture>
</p>

<h1 align="center">flowdown</h1>

<p align="center">
  <strong>Ultrafast, lightweight streaming Markdown for React and AI replies</strong><br>
  Its own parser · 0 dependencies · 40 KB gzipped · 16× faster on a long stream
</p>

<p align="center">
  <a href="https://github.com/localixai/flowdown/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/localixai/flowdown/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/@localix-ai/flowdown"><img alt="npm" src="https://img.shields.io/npm/v/@localix-ai/flowdown?color=black&label=npm"></a>
  <a href="crates/flowdown/README.md"><img alt="Rust crate" src="https://img.shields.io/github/v/tag/localixai/flowdown?filter=rust-v%2A&label=crate&color=black"></a>
  <a href="packages/flowdown/LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-black"></a>
  <a href="https://buymeacoffee.com/localix"><img alt="Buy us a coffee" src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://flowdown.localix.ai"><b>flowdown.localix.ai</b></a> ·
  <a href="https://flowdown.localix.ai/docs/getting-started">Get started</a> ·
  <a href="https://flowdown.localix.ai/docs/syntax">Syntax</a> ·
  <a href="https://flowdown.localix.ai/docs/api">API</a> ·
  <a href="https://flowdown.localix.ai/docs/comparison">Comparison</a> ·
  <a href="https://flowdown.localix.ai/docs/rust">Rust</a>
</p>

<p align="center">
  <a href="https://flowdown.localix.ai/docs/widgets"><img alt="A reply on a dark page streams in with two cards, then a pointer works them: a wrong answer to a grammar question shows Not quite, the right one shows Right, the goal slider is dragged from 5 to 7 lessons, and + lesson is pressed until the progress bar fills and the badge reads goal reached" src="docs/assets/readme/play-dark.png" width="760"></a>
</p>

<p align="center">
  <sub>A reply the reader works: it streams in, then a question is answered, a slider dragged and a button pressed. It is all the model's text, drawn by <a href="#generative-markdown">Generative Markdown</a>.</sub>
</p>

flowdown draws a model's reply as it arrives: GitHub Markdown, plus the forms a model can write
and a reader can scan, such as steps, tabs, headline figures, pros and cons, callouts, folded
sections, sources, file trees, titled code, diagrams and math. Nothing flickers, and no raw syntax
shows while the text is still coming in. It works in React, on a page with no framework, on a
server and in a terminal, and a Rust crate reads the same dialect.

| | |
| --- | --- |
| npm | `npm install @localix-ai/flowdown` |
| pnpm | `pnpm add @localix-ai/flowdown` |
| bun | `bun add @localix-ai/flowdown` |
| yarn | `yarn add @localix-ai/flowdown` |
| Cargo | `cargo add flowdown --git https://github.com/localixai/flowdown --tag rust-v0.2.0` |

```tsx
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

export function Reply({ text, done }: { text: string; done: boolean }) {
  return <Markdown streaming={!done}>{text}</Markdown>
}
```

`<Markdown>` needs React 18 or 19. A model writes the forms once its system prompt teaches them:
add `answerFormatPrompt()` from `@localix-ai/flowdown/prompt`
([prompting](https://flowdown.localix.ai/docs/prompting)).

## Why

- **Fast.** A 100k-character reply streams in 0.15 s. The next fastest renderer takes 2.4 s, and
  Streamdown takes 6.5 s.
- **Linear.** A reply four times longer costs 2.5 times more, not sixteen, and no update takes
  more than 5 ms.
- **Repairs a reply mid-stream.** Unfinished `**bold`, half-typed links and open code fences never
  show their raw syntax.
- **Complete.** Its parser passes every example of CommonMark and of GitHub's extensions
  ([conformance](https://flowdown.localix.ai/docs/conformance)).
- **Light.** One package with no dependencies, 40 KB gzipped, styled without Tailwind.
- **Safe.** Raw HTML from a reply is sanitized, and links are held to safe protocols.

<p align="center">
  <a href="https://flowdown.localix.ai/docs/comparison"><img alt="flowdown beside five other React Markdown renderers: time to stream six kinds of reply, download size, packages installed, and the cost of a four times longer reply" src="bench/results/charts/compare.png" width="878"></a>
</p>

Every figure, how it was measured, and the cases where another renderer suits better are in
[the comparison](https://flowdown.localix.ai/docs/comparison).

<p align="center">
  <a href="https://flowdown.localix.ai/docs/math"><img alt="A reply on a dark page explaining cross-entropy: a sum with limits, a softmax fraction, a brace under p minus y labelled prediction minus truth, arrows labelled softmax and minus log, and a Jacobian written as cases" src="docs/assets/readme/math-dark.png" width="760"></a>
</p>

<p align="center">
  <sub>Formulas as MathML, with a math font of its own and no dependency (<a href="https://flowdown.localix.ai/docs/math">math</a>).</sub>
</p>

## Generative Markdown

A reply can do more than tell: colour the words that matter, put a calculator in a card, recount a
figure as the reader drags a slider, send a questionnaire back filled in. Generative Markdown is
that reply written as text, tags with Markdown inside them and values in braces, drawn on a page
or in a terminal, with nothing in it run as code. The reply at the top of this page is one; here it
is in a terminal, worked from the keyboard (`examples/tui/play.ts`):

<p align="center">
  <img alt="The same reply in a terminal, worked by keys named under it: Tab and Space answer the question wrong and then right, the arrows move the goal to 7 lessons, and Enter adds lessons until the badge reads goal reached" src="docs/assets/readme/play-terminal.gif" width="455">
</p>

Its text is tags like these:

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
([Generative Markdown](https://flowdown.localix.ai/docs/widgets)).

## Beyond React

<p align="center">
  <img alt="One reply streaming twice, side by side on black: on a page as a card of figures and a chart, callouts, steps, tabs, highlighted code, a table, a diagram and a formula, and in a terminal as the same forms in styled text" src="docs/assets/readme/pair.gif" width="878">
</p>

<p align="center">
  <sub>One reply, streamed twice: by <code>&lt;Markdown&gt;</code> on a page and by <code>@localix-ai/flowdown/tui</code> in a terminal.</sub>
</p>

One package covers every target, each behind its own import path. Only the first one imports
React.

| Import                         | Draws                                              |
| ------------------------------ | -------------------------------------------------- |
| `@localix-ai/flowdown`         | React elements                                     |
| `@localix-ai/flowdown/static`  | HTML text, for a server or an email                |
| `@localix-ai/flowdown/dom`     | a page with no framework, kept up to date in place |
| `@localix-ai/flowdown/element` | `<flow-down>`, for Vue, Svelte, Solid or Angular   |
| `@localix-ai/flowdown/tui`     | the rows of a terminal                             |

Each target's options are in [other targets](https://flowdown.localix.ai/docs/targets). Further entries
give you the pieces for a renderer of your own: the parser (`/engine`), a growing reply as blocks
(`/document`), a remark plugin (`/remark`), the prompt (`/prompt`), code, math and diagrams
(`/highlight`, `/math`, `/mermaid`), and questions and flash cards a reader answers (`/quiz`,
`/quiz/react`). [The API](https://flowdown.localix.ai/docs/api) lists them all.

## In Rust

A Rust crate with no dependencies reads the same dialect into a tree, for a terminal, a server
or an agent written in Rust. It is held to the same specifications as the npm package, passes the
same cases of the dialect's forms ([spec/](spec/README.md)) and teaches a model with the same
prompt.

```toml
[dependencies]
flowdown = { git = "https://github.com/localixai/flowdown", tag = "rust-v0.2.0" }
```

```rust
let doc = flowdown::parse("> [!STEPS] Cut a release\n1. **Run the checks**\n2. **Tag it**\n");
```

It builds its tree faster than `pulldown-cmark` pulls its events. What it reads, how fast and how
it is made: [crates/flowdown](crates/flowdown/README.md) and
[the Rust crate](https://flowdown.localix.ai/docs/rust) page of the docs.

## Documentation

Everything is at **[flowdown.localix.ai](https://flowdown.localix.ai/docs)**:

- **Start:** [introduction](https://flowdown.localix.ai/docs/introduction) ·
  [getting started](https://flowdown.localix.ai/docs/getting-started) ·
  [comparison](https://flowdown.localix.ai/docs/comparison)
- **Writing:** [syntax](https://flowdown.localix.ai/docs/syntax) ·
  [prompting](https://flowdown.localix.ai/docs/prompting) ·
  [conformance](https://flowdown.localix.ai/docs/conformance)
- **Rendering:** [streaming](https://flowdown.localix.ai/docs/streaming) ·
  [styling](https://flowdown.localix.ai/docs/styling) ·
  [components](https://flowdown.localix.ai/docs/components) ·
  [math](https://flowdown.localix.ai/docs/math) · [diagrams](https://flowdown.localix.ai/docs/diagrams) ·
  [Generative Markdown](https://flowdown.localix.ai/docs/widgets) ·
  [questions and cards](https://flowdown.localix.ai/docs/quiz) ·
  [highlighting](https://flowdown.localix.ai/docs/highlighting) ·
  [security](https://flowdown.localix.ai/docs/security)
- **Beyond React:** [other targets](https://flowdown.localix.ai/docs/targets) ·
  [extensions and remark](https://flowdown.localix.ai/docs/remark) ·
  [the Rust crate](https://flowdown.localix.ai/docs/rust)
- **Recipes:** [Vercel AI SDK](https://flowdown.localix.ai/docs/recipes/ai-sdk) ·
  [a documentation site](https://flowdown.localix.ai/docs/recipes/docs-site) ·
  [migrating](https://flowdown.localix.ai/docs/recipes/migrating)
- **Reference:** [API](https://flowdown.localix.ai/docs/api) · releases of the
  [npm package](packages/flowdown/CHANGELOG.md) and of the
  [Rust crate](crates/flowdown/CHANGELOG.md)

## Development

```sh
bun install
bun run test     # the library's tests
bun run check    # the build's exports, types and entry isolation
bun run bench    # the benchmarks, against other renderers

crates/flowdown/scripts/check   # the Rust crate: fmt, clippy, tests, docs, the wasm build
```

| Folder | What it holds |
| --- | --- |
| [`packages/flowdown`](packages/flowdown) | The npm package. |
| [`crates/flowdown`](crates/flowdown/README.md) | The Rust crate, with its own benchmarks. |
| [`spec/`](spec/README.md) | What both parsers are held to: CommonMark's and GitHub's specifications, and the dialect's forms. |
| [`docs/`](docs) | The documentation, each file a page of the site. |
| [`site/`](site/README.md) | flowdown.localix.ai. |
| [`bench/`](bench/README.md) | The benchmarks every published figure comes from. |

How to work on it: [CONTRIBUTING.md](CONTRIBUTING.md).

## Support

flowdown is free and made by a small lab without investors. If it saves you time, you can [buy us a coffee](https://buymeacoffee.com/localix).

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md): what a change keeps, and the checks.

## License

[MIT](packages/flowdown/LICENSE)
