# Changelog

The Rust crate `flowdown`. Its versions are its own, apart from the npm package's: a tag
`rust-v<version>` releases one. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the crate follows
[Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- Two `[!TABS]` in one reply with no rule between them no longer panic (R1). The second stood in a
  tab of the first and asked for the heading that opens the next one, which was gone: any text that
  held the two, and every piece of it as it streamed, ended the program. A marker in a tab now takes
  what is in that tab, as the npm package reads it, and stays a quote where that is nothing
  (`spec/forms/spec.txt`, "Tabs"). In every release up to 0.4.0.

### Changed

- Read in less time, the tree the same: a table in about half of it, a list in seven tenths, an
  answer in four fifths. Text is searched for its next mark sixteen bytes at a time, and a `w`, a colon
  or a `!` that starts nothing no longer stops the search; a cell, a heading or a paragraph with no
  mark in it is one text at once; a line that opens with a dash or a star is read as a rule only
  while it holds nothing else.

## 0.4.0

### Added

- Formulas in LaTeX's own brackets, in a reply: `\(x^2\)` in a line (`Kind::Math`) and `\[ … \]` on
  lines of its own (`Kind::MathBlock`), which lost their backslashes and read as text. A bracket that
  holds no formula by its look (`\(optional\)`, `\[1\]`) stays text (`spec/forms/inlines.txt`).

### Fixed

- A bold, italic or struck phrase that ends or begins with a mark reads as one beside Chinese,
  Japanese and Korean letters, which no space parts from it: it kept its asterisks. A step past
  CommonMark, whose examples all read as before (`spec/forms/inlines.txt`).
- A `~` that closes nothing no longer keeps `~~` from closing: `~~a b~ c~~` is struck through.
- One `~` between two letters or digits is a character of the word, as `_` is: `from 10~20 to
  30~40` had its middle struck through. `~word~` and `~~any text~~` strike as before
  (`spec/forms/inlines.txt`).
- A bare address ends at a full-width or CJK punctuation mark or space (`https://a.b/c。…`), and
  at a curly quote, `…` or `—`, when it is ASCII so far. It took the rest of the sentence, and led
  nowhere.
- A bare address with a scheme starts after anything but a letter or a `<`, as in the npm package:
  `"https://a.b"`, `url=https://a.b` and one right after Chinese or Japanese text are links and
  were plain text. `www.` still starts a word.
- `flowdown-widgets`: no reply ends the program by running out of its stack. A `<let>` function that
  calls itself (`<let f={() => f()} />`), a chain of thousands of `<let>`s or of operators, and a list
  nested in itself tens of thousands deep each leave one blank. An expression has at most 200
  steps inside one another, and a value nests at most 64 deep and holds at most 200,000 values,
  64 characters of text counted as one.
- `flowdown-widgets`: an expression, the `<let>`s it names and the functions it calls share one
  budget of steps. Each use of a name had a budget of its own, so thirty `<let>`s that each read the
  one before twice held the program for minutes.
- `flowdown-widgets`: the expressions of a reply share a budget in each frame too, twenty times
  that of one, so a dear value inside `{#each}` ends. `Reply::begin` starts a frame: a host that
  draws a reply again and never calls it runs out, and its values are blank.
- `flowdown-widgets`: a text costs its length where it is read or copied. A short expression could
  hold gigabytes of copies of one. A list is read as a number without being written out, which took
  minutes for a list of lists. `range` with a step too small to move the number is a blank.

## 0.3.1

### Fixed

- Generative Markdown: flowdown's primitives that hold nothing (`state`, `let`, `divider`,
  `metric`, `progress`, `chart`, `slider`, `input`, `textarea`, `switch`) end with their tag; one
  written without `/>` ends with its line, so a malformed tag no longer takes the rest of a
  reply. `<let name = expression />`, an assignment as a model may write it, reads as
  `<let name={expression} />`: the expression is the text up to the first `/>` outside quotes on
  its line, and `flowdown-widgets` computes it. The npm package reads both the same way
  (`spec/forms/spec.txt`, "Tags that hold nothing").

## 0.3.0

### Added

- `flowdown-widgets`, a crate of this workspace released with this one (same tag, same
  version): the runtime of Generative Markdown, what the npm package's `flowdown/widgets` does
  with no screen. `Reply` holds a reply's state, `<let>` names and values; it reads each
  component's attributes and expressions, walks `{#each}` and `{#if}`, and turns an `onpress`
  into its effect (`set`, `toggle`, `push`, `seq` applied, `send` and `app.*` handed back).
  Expressions are JavaScript's as the package reads them, counted in UTF-16 units and written
  as JavaScript writes numbers, with the package's limits on work, text and lists; vectors
  written by the package hold the two to the same results. `Catalog` and `Sections` choose
  which parts of the dialect a host reads and teaches, and `Catalog::prompt()` is the package's
  `widgetPrompt` for that choice.

### Changed

- The version is 0.3.0, to be taken by the tag `rust-v0.3.0` together with `flowdown-widgets`.

## 0.2.0

### Added

- Generative Markdown, read as the npm package reads it: `parse_widgets(text, &Widgets { blocks,
  inlines, colors })` reads a reply with the components it names. A line that opens with a block
  component's tag holds Markdown, blank lines and all, up to its own closing tag; components side
  by side on a line are siblings; an inline component stands inside a line. `{#each …}` and
  `{#if …}` alone on a line open a block of logic, `{:else}` parts it; `{expression}` inside a
  component or a block of logic is a value; `[words]{.blue}` colours words when `colors` is set.
  New kinds: `Kind::Component`, `Logic`, `Branch`, `Value` and `Color { mark }`; `Node::name()`
  (a component's name, `each` or `if`, a hue) and `Node::attributes()`, each an `Attribute`
  (`Text`, `Word`, `Expr`, `Flag`) as written. Deep nesting is capped, so any text reads in time
  that grows with it (R7). `parse` and `parse_as` read as they did. A key written twice is its
  first, as the npm package reads it; `Attributes` is no longer `Copy`.

## 0.1.2

### Fixed

- A wide table no longer asks for room for millions of nodes, and a long one no longer stops the
  program. A row's cells are made before their text is read, and the room for the nodes still to
  come was reckoned from them as if the text had made them: 500 columns over 20 KB asked room for
  12 million nodes, and a 112 KB table with rows short of its columns (`bench/`'s worst texts, at
  sixteen times) for 69 GB, which aborts. The cells now count as the block pass's own, each cell's
  inlines are reckoned from where it is in its row, the guess is held to two nodes a byte still to
  read, and the product is saturated so it cannot wrap where `usize` is 32 bits (R1, R7). That
  table grows 3.9 times at four times its length, where it grew 8.5.

## 0.1.1

### Changed

- A `---` right before a heading of the tabs' level parts two tabs instead of ending `[!TABS]`,
  and is dropped: models write one between variants (`spec/forms/spec.txt`).
- A formula may start with a number: `$2 + 2 = 4$` is one. A price-looking `$` opens a formula
  only when it closes with no other `$` inside and holds `=`, `^`, `_`, `\`, `{`, `}`, `<` or `>`,
  so `$5 and $10` and `pay $5 now and 7$ later` stay text.
- The crate's homepage is https://flowdown.localix.ai; flowdown.dev redirects there.
- `prompt()`'s first rule says the reader sees the forms drawn, not that the page renders them:
  the text teaches a model whatever draws its reply, a terminal among them.

### Fixed

Four readings the npm package's differential fuzz found (`bench/src/differential.ts`), where
micromark and markdown-it agree with each other, fixed in both parsers:

- A blank line after indented code in a list item makes the list loose: the code's trailing blank
  lines were counted as its own lines, and the gap after them was not seen.
- A link reference definition is a block of its list item, so a blank line before it makes the
  list loose (CommonMark's example 317 counts it so).
- A list item that can interrupt a paragraph is read before a table's row of dashes: `b\n- |` is a
  paragraph and a list, as GitHub's parser reads it, not a table.
- A header that is a pipe alone heads no table.

## 0.1.0

The crate's first version in this repository, as it left Localix CLI's `packages/markdown`.

### Added

- `parse` and `parse_as`: any text read into a `Document`, as CommonMark, as GitHub's dialect or
  as an agent's reply with its forms (callouts, steps, tabs, figures, the case for and against,
  folded sections, sources) and formulas. Nothing fails, and a reply cut mid-stream reads as far
  as it goes.
- `Node`, a place in the tree, and `Kind`, matched exhaustively.
- `prompt`: the text that teaches a model to write the forms, the npm package's own.

### Changed since Localix CLI's copy

- Unicode's punctuation is Unicode 17's, the table the npm package's parser reads (it was
  Unicode 13's): emphasis next to a character added since is delimited as both parsers agree.
- `prompt()` returns the npm package's section, formulas taught, in place of Localix CLI's own.
- A bare address lets go of a `;` at its end, as cmark-gfm and the npm package do: it kept one
  that ended no character reference (`spec/github/bare-links.txt`).

### Fixed since Localix CLI's copy

- A bare address followed by a long run of `)` took time that grew with the square of the run
  (160 KB of them, 3 s): the brackets were counted again for each `)` let go. They are counted
  once, and only when a `)` ends the address (R7). The bench's `worst` measures the case.
