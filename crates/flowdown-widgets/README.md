# flowdown-widgets

Generative Markdown for Rust hosts: the state, expressions and actions of the components a model
writes in its reply (`<card>`, `<slider>`, `<checkbox>`, `{#each}`, `{#if}`, `{value}`), with no
screen. [flowdown](../flowdown) reads the reply into a tree; this crate says what its components
come to and what a press does, computed as the npm package `@localix-ai/flowdown/widgets`
computes them, so one reply behaves the same on a page and in a terminal. The host draws.

No dependency but flowdown. Any text is a reply: an expression that is not one, runs too long or
makes too much leaves one blank, and nothing a model writes can hang or crash the program.

```rust
use flowdown_widgets::{Catalog, Locals, Logic, Reply, Sections};

let catalog = Catalog::new(Sections::all());
let text = "<state pods={12} />\n\n<card>\n<slider bind=\"pods\" min=1 max=40 />\n</card>\n";
let doc = flowdown::parse_widgets(text, &catalog.widgets());

let mut reply = Reply::new();
let here = Locals::default();
// Each time the reply is drawn: its expressions have a budget for a frame.
reply.begin();
for block in doc.blocks() {
    // A host walks the tree as it draws it, and declares what it meets.
    reply.declare(block, &here);
}
assert_eq!(reply.show("(pods * 1.4).toFixed(1)", &here), "16.8");

// The reader moved the slider: the host sets what it is bound to.
reply.set("pods", flowdown_widgets::Value::Number(24.0));
assert_eq!(reply.show("pods * 2", &here), "48");

// What the model is told, for a system prompt: the dialect's forms and these components.
assert!(catalog.prompt().contains("# Components"));
# let _ = Logic::If(true);
```

## What it gives a host

- `Catalog::new(sections)`: the tags `flowdown::parse_widgets` reads (`widgets()`) and the system
  prompt that teaches exactly those (`prompt()`), for a choice of `Section`s (`colors`, `layout`,
  `figures`, `input`, `forms`, `state`, `logic`, `actions`, `practice`).
- `Reply`: one reply's state. `begin` starts a frame, each time the reply is drawn: what its
  expressions may do in one is bounded. `declare` a `<state>` or `<let>` as the walk meets it; `attribute`,
  `show` and `value` compute what is written; `logic` says what a `{#each}` or `{#if}` draws;
  `action` reads an `onpress`, `press` applies it and returns the `Effect`s for the host (`Send`,
  the reader's message to the model, and `App`, an action of the host's own); `get` and `set` for
  a bound control.
- `Value`: what an expression computes, as JavaScript has it; `shown()` is how a page shows it,
  `json()` how `send` hands data over.

The cases it is held to are computed by the npm package (`tests/vectors.json`, written by `bun run
widgets-vectors` in `packages/flowdown`): every operator, method and builtin, the numbers
JavaScript writes its own way, replies declared, read and pressed, and the prompt for many choices
of sections.

One difference is the language's: JavaScript counts text in UTF-16 units and can hold half of a
pair (`"😀"[0]`); a Rust string cannot, so a half cut apart reads as U+FFFD.

## License

MIT
