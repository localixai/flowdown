# Generative Markdown: the contract the exam holds

What `src/exam/*.exam.test.ts(x)`, `crates/flowdown/tests/widgets_exam.rs` and the widget cases
of `spec/forms/spec.txt` test, by name. Names here are fixed; how they are built is free. The
score: `node scripts/loop-score.mjs` from the repository's root (every gate and every case).

## Host events (`@localix-ai/flowdown/widgets`)

```ts
type WidgetEvent =
  | { type: 'send'; reply: string; text: string; data?: Record<string, Value> }
  | { type: 'action'; reply: string; name: string; args: Value[] }
  | { type: 'state'; reply: string; state: Record<string, Value> }

type WidgetVerdict = 'allow' | 'deny' | 'ask'

interface WidgetPolicy {
  /** The app actions a reply may call, by name: `copy` for `app.copy(text)`. */
  actions?: readonly string[]
  /** Per event; 'allow' when not given. */
  decide?: (event: WidgetEvent) => WidgetVerdict
  /** Asked on 'ask': true lets the event through. Not given, 'ask' is 'deny'. */
  confirm?: (event: WidgetEvent) => boolean | Promise<boolean>
}
```

- `send("text")` is a `send` event with `text`; `send("text", { name, age })` adds `data`, the
  record as computed (`{ name: 'Ann', age: 29 }`). A form's `onsubmit` is the same action.
- `app.<name>(…args)` is an `action` event with `name` and the computed `args`, only when
  `name` is in `policy.actions`. Any other app action never reaches the host: not `decide`, not
  `confirm`, not `onEvent`, not `onAction`. The other steps of the same press still happen.
- A press that changes the reply's values is one `state` event, `state` all the values as the
  reader left them, before the `send` and `action` events of the same press (those in written
  order).
- `reply` is the id the host gave the reply (`''` when it gave none).
- `decide` says per event; `deny` drops it, `ask` calls `confirm` (sync or async) and delivers
  only on `true` (false, a throw or a rejection drop it). A dropped event reaches no callback of
  the host: `onEvent`, `onSend`, `onAction` and `onStateChange` alike.

React (`@localix-ai/flowdown/widgets/react`): `WidgetsProvider` takes `reply?: string`,
`policy?: WidgetPolicy`, `onEvent?: (event: WidgetEvent) => void`, beside its other props.

Terminal (`@localix-ai/flowdown/widgets/tui`): `createWidgetTerminal` takes the same three in its
options.

## Prompt sections

- `WIDGET_SECTIONS` (`@localix-ai/flowdown/widgets`), in this order: `colors`, `layout`,
  `figures`, `input`, `forms`, `state`, `logic`, `actions`, `practice`; `WidgetSection` is one.
- `widgetPrompt(own, { sections })` teaches only those sections (all when not given), and the
  page's own catalog `own` always.
- `widgets({ catalog, sections })` reads only those sections: the primitives of each, `[words]{.blue}`
  only with `colors`, `{#each}` and `{#if}` only with `logic`; the page's own catalog always. Its
  `prompt()` is `widgetPrompt(catalog, { sections })` of the same choice. A tag a prompt shows is
  a tag the parser of the same choice reads, and no other primitive is read. At least: `layout`
  reads `card`, `figures` reads `metric`, `input` reads `slider` and `button`, `forms` reads
  `form`, `radio-group`, `radio` and `checkbox`, `state` reads `state` and `let`.
- `composePrompt(...parts)` (`@localix-ai/flowdown/prompt`) joins the sections it is given
  (`answerFormatPrompt()`, a widgets extension's `prompt()`, any other; `false`, `null`,
  `undefined` and `''` skipped) into one, in order, with no line twice; a part alone comes back
  as it is (trimmed). The dialect's and the widgets' sections composed say "GitHub Markdown" once.
- Every tag a prompt shows in code (`` `<card>` ``) is read as that component and drawn.

## The Rust crate

```rust
pub struct Widgets<'w> {
    pub blocks: &'w [&'w str],   // components that open a block
    pub inlines: &'w [&'w str],  // components inside a line
    pub colors: bool,            // `[words]{.blue}` spans
}
pub fn parse_widgets<'a>(text: &'a str, widgets: &Widgets<'_>) -> Document<'a>
pub enum Attribute<'d> { Text(&'d str), Word(&'d str), Expr(&'d str), Flag }
```

`parse_widgets` reads the reply dialect (as `parse`) and the components named. `Kind` gains
`Component`, `Logic`, `Branch`, `Value` and `Color { mark: bool }`. On a `Node`: `name()` is a
component's name, a logic block's `each` or `if`, a colour's hue (`""` for `.mark` alone);
`text()` is a logic block's head and a value's expression; `attributes()` iterates a component's
attributes as written, in order. A logic block holds two `Branch` children: before `{:else}`, and
after it (empty when there is none). The outline both print is described in `spec/forms/spec.txt`
under "Widgets".

## Limits

- An expression throws `ExprError` (never another error) when it runs out of fuel, nests too
  deep, or makes a text over 100,000 characters or a list over 10,000 items.
- Its fuel, and the 200 steps it may have inside one another, are shared by everything it reaches:
  the `<let>`s it names, the functions it calls. A value it makes nests at most 64 deep and holds
  at most 200,000 values, 64 characters of text counted as one. The Rust crate has the same limits.
- The expressions of a reply spend at most twenty times that fuel in a frame, a drawing of the
  whole reply; past it each has no value.
- An action is what an action expression made, or what a host restored with the reply's state. A
  record the reply writes is never one, whatever its keys.
- `{#each}` draws at most 1,000 items, and a reply at most 10,000 in all, nested or not.
- No expression reaches a global, a constructor or a prototype.

## Docs and demo

`docs/widgets.md` is the page (front matter with `title` and `description`, one `#` title, listed
once in `site/content/docs/nav.ts`), in English, with at least five ```` ```md ```` examples that
draw on a page and in a terminal, naming the host contract and the prompt's API. The root
`README.md` names "Generative Markdown" and `@localix-ai/flowdown/widgets` and links the page; a
changeset bumps `'@localix-ai/flowdown': minor` and names the widgets. The prepared chat (`demo/chat.ts`) is English and has a lesson with coloured
words, a quiz, a questionnaire, flash cards, a water calculator, a keypad calculator and a
showcase.

The exam imports these internals as `src/core/blocks.test.tsx` does, and needs them kept:
`draw` and `buildComponents` (`src/react/markdown`), `closePartialMarkdown` (`src/core/heal`),
`createDocument` (`src/document`), `parse` (`src/engine`), `parseExpr`, `evaluate`, `ExprError`,
`PRIMITIVES`, `widgets`, `widgetPrompt` (`src/widgets`), `widgetsComponents`, `WidgetsProvider`
(`src/widgets-react`), `createWidgetTerminal` (`src/widgets-tui`), `createTerminalView`,
`lineText` (`src/tui`), and the budget table `BUDGET` of `scripts/size.ts` as a literal.
