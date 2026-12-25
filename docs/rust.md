---
title: The Rust crate
description: >-
  The same dialect read into a tree by a Rust crate with no dependency: how to take it, what the
  tree holds, the prompt, and Generative Markdown in Rust.
---

# The Rust crate

flowdown is also a Rust crate: a parser that reads what a model writes into a tree, for a terminal,
a server or an agent written in Rust. It reads the same Markdown and the same forms as the npm
package, passes the same cases of the forms and teaches a model with the same prompt. It has no
dependency at all and does no I/O; how it is drawn is the program's.

## Taking it

The crate is taken from this repository by its tag; it is not on crates.io yet.

```toml
[dependencies]
flowdown = { git = "https://github.com/localixai/flowdown", tag = "rust-v0.4.0" }
# Generative Markdown's state, expressions and actions, when a reply's components are worked:
flowdown-widgets = { git = "https://github.com/localixai/flowdown", tag = "rust-v0.4.0" }
```

It builds on Rust 1.89 and later, and for `wasm32-unknown-unknown`. Its versions are its own,
apart from the npm package's: [its changelog](https://github.com/localixai/flowdown/blob/main/crates/flowdown/CHANGELOG.md)
says what each holds.

## Reading a reply

```rust
use flowdown::{Callout, Kind, parse};

let doc = parse("> [!WARNING] Downtime\n> The table is locked.\n");
let callout = doc.blocks().next().unwrap();
assert_eq!(callout.kind(), Kind::Callout(Callout::Warning));
assert_eq!(callout.title(), "Downtime");
```

- `parse(text)` reads a reply: GitHub's Markdown, the forms and formulas. `parse_as(text,
  dialect)` takes `Dialect::CommonMark`, `Dialect::Github` or `Dialect::Reply`.
- Any text is a document: nothing fails, and a reply cut mid-stream reads as far as it goes. A
  program that draws a reply as it arrives reads the whole text again on every piece; the crate is
  built for that.
- A `Node` is a place in the tree, `Copy`: its `kind()`, its `text()`, `info()`, `dest()`,
  `title()` (a form's title and a tab's label too), `start()` and `aligns()`, then its
  `children()`.
- `Kind` is matched exhaustively: a renderer that forgets a node does not compile.

## The forms

The forms are in the tree as what they are: `Kind::Callout`, `Steps`, `Tabs` (its children are
`Kind::Tab`, each with its label), `Stats`, `Pros`, `Cons`, `Details` and `Sources`, each holding
what it took. The markers, what each takes and when a quote stays a quote are those of
[the syntax](syntax.md); `spec/forms/spec.txt` in the repository holds the cases both parsers
read alike.

## The prompt

`flowdown::prompt()` is the section that teaches a model the forms, for a system prompt: the same
text as `answerFormatPrompt({ math: true })` of [the prompt entry](prompting.md), written into the
crate from it. The crate's tests read every example in it into the form it shows.

## Generative Markdown in Rust

A reply can hold [components](widgets.md) too. `parse_widgets` reads them with the tags a host
names, and leaves every other tag text:

```rust
use flowdown::{Kind, Widgets, parse_widgets};

let widgets = Widgets { blocks: &["card", "slider"], inlines: &[], colors: false };
let doc = parse_widgets("<card>\n<slider bind=\"pods\" min=1 max=40 />\n</card>\n", &widgets);
let card = doc.blocks().next().unwrap();
assert_eq!((card.kind(), card.name()), (Kind::Component, "card"));
```

A component of the host's own ends at its closing tag or at its `/>`. The npm package's `empty: true`,
which ends a component that holds nothing with its tag however it is written, is here for
flowdown's own primitives alone: a host's tag a model leaves open takes what follows it.

The tree says what was written; the crate `flowdown-widgets`, beside this one in the repository
and released with it, says what it comes to. Its `Reply` holds a reply's `<state>` and `<let>`
names, computes each `{value}` and attribute as the npm package does, walks `{#each}` and
`{#if}`, and turns a press into its effect: `set`, `toggle`, `push` and `seq` applied, `send` and
`app.*` handed back for the host to act on. Its `Catalog` takes a choice of sections, the same as
`widgets({ sections })`: the tags to read, and `prompt()`, the system prompt's section that
teaches exactly those, the forms' lines first. The host draws; a terminal and a page given one
reply show the same numbers, since the package writes the cases the crate is tested against.

## One dialect, two parsers

The npm package and the crate are two parsers, in two languages, of one dialect. They are held to
the same files, in the repository's `spec/`:

- CommonMark's 652 examples and GitHub's extensions, run by both test suites. Two differences
  are known and named in the crate's tests: it leaves a bare e-mail address as text (GitHub's
  three examples of one), and it does not filter raw HTML, which it never writes.
- `spec/forms/spec.txt`: the forms, the table of their markers, and cases whose expected result is
  the forms a text holds. Each suite prints its own tree that way and checks its list of markers
  against the table.
- The crate's prompt, its named references and its Unicode punctuation are written from the
  package's, and the package's tests fail when they differ.

## Speed

The crate is measured against `pulldown-cmark` and `comrak`, the Rust parsers a program would
otherwise take, on replies of 1 KB to 512 KB, pulldown-cmark's own benchmark text and the
CommonMark specification:

| Parser | Gives | Throughput | Allocations |
| --- | --- | ---: | ---: |
| `flowdown` | a tree | 414 MB/s | 89 |
| `pulldown-cmark` | events | 349 MB/s | 262 |
| `comrak` | a tree | 87 MB/s | 217,548 |

A 128 KB reply read again from its start as each of its 4,098 pieces arrives takes 446 ms in all,
against 682 ms and 2.85 s. Every figure, how it is taken and where the lead is small are in
[the crate's README](https://github.com/localixai/flowdown/tree/main/crates/flowdown#measured),
from `crates/flowdown/bench/results/`.
