---
title: API reference
description:
  Every entry point and export of flowdown, and every prop of `<Markdown>`.
---

# API reference

Every entry point and export of flowdown, and every prop of `<Markdown>`.

## Entry points

| Import                             | Holds                                                                     | Needs                    |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------ |
| `@localix-ai/flowdown`             | `<Markdown>`, its components, types and labels. No dependencies.          | `react` 18.2 or 19       |
| `@localix-ai/flowdown/styles.css`  | The stylesheet and its `--fd-*` tokens.                                   |                          |
| `@localix-ai/flowdown/static`      | `renderToHtml`: the same HTML as text. No React.                          |                          |
| `@localix-ai/flowdown/dom`         | `mount`: a page with no framework. No React.                              | a browser                |
| `@localix-ai/flowdown/element`     | `defineMarkdownElement`: a custom element. No React.                      | a browser                |
| `@localix-ai/flowdown/tui`         | `renderToAnsi`: the rows of a terminal. No React.                         |                          |
| `@localix-ai/flowdown/tui/diagram` | `drawDiagram`: Mermaid in a terminal. No React.                           |                          |
| `@localix-ai/flowdown/document`    | A growing text as blocks, for a target of your own.                       |                          |
| `@localix-ai/flowdown/engine`      | The parser alone: `parse` and `toHtml`.                                   |                          |
| `@localix-ai/flowdown/remark`      | The dialect as a remark plugin, blocks, headings, helpers. No React.      |                          |
| `@localix-ai/flowdown/stream`      | Completing a partial reply, without React.                                |                          |
| `@localix-ai/flowdown/prompt`      | The instructions that teach a model the dialect. Plain text.              |                          |
| `@localix-ai/flowdown/html`        | The raw HTML stage (reader and sanitizer).                                |                          |
| `@localix-ai/flowdown/pictures`    | ` ```svg ` fences drawn as pictures, their SVG kept to what draws.        |                          |
| `@localix-ai/flowdown/math`        | The math stage.                                                           | none                     |
| `@localix-ai/flowdown/highlight`   | A highlighter for fenced code, built in.                                  |                          |
| `@localix-ai/flowdown/mermaid`     | The diagram renderer, for a page that draws ` ```mermaid ` fences itself. |                          |
| `@localix-ai/flowdown/quiz`        | The questions and cards stage, and reading and scoring forms. No React.   |                          |
| `@localix-ai/flowdown/quiz/react`  | `QuizProvider` and `quizComponents`: the forms drawn, answers to the page. | `react` 18.2 or 19       |
| `@localix-ai/flowdown/quiz.css`    | The forms' stylesheet.                                                    |                          |
| `@localix-ai/flowdown/widgets`     | Generative Markdown: the extension, its catalog, prompt and host contract. No React. |              |
| `@localix-ai/flowdown/widgets/react` | `WidgetsProvider` and `widgetsComponents`: the components drawn, events to the page. | `react` 18.2 or 19 |
| `@localix-ai/flowdown/widgets/tui` | `createWidgetTerminal`: the components drawn as rows and worked from the keyboard. |          |
| `@localix-ai/flowdown/widgets.css` | The components' stylesheet.                                               |                          |

The package is ESM only. Every module that uses React hooks starts with `'use client'`.
Only `@localix-ai/flowdown`, `/quiz/react` and `/widgets/react` import React. `/static`, `/tui`, `/document`, `/engine`,
`/remark`, `/stream`, `/prompt`, `/quiz`, `/widgets` and `/widgets/tui` touch no page either and run anywhere; `/dom` and `/element` need a browser.
`@localix-ai/flowdown/react` is the same entry as `@localix-ai/flowdown`.

## `<Markdown>`

```tsx
import { Markdown } from '@localix-ai/flowdown'
import '@localix-ai/flowdown/styles.css'

;<Markdown streaming={!done}>{text}</Markdown>
```

| Prop           | Type                                    | Default            | What it does |
| -------------- | --------------------------------------- | ------------------ | ------------ |
| `children`     | `string`                                |                    | The Markdown. While streaming, the whole text so far, not the new part. |
| `streaming`    | `boolean`                               | `false`            | The text is still arriving: its unfinished end is completed and a caret follows it. See [Streaming](streaming.md). |
| `caret`        | `boolean`                               | `streaming`        | Show the caret after streaming text. |
| `smooth`       | `boolean \| number`                     | `false`            | Show a streaming reply at an even pace, in whole words; a number is the time in ms a burst takes to show. See [Streaming](streaming.md#smoothing). |
| `components`   | `MarkdownComponents`                    |                    | Your own elements for any tag or the dialect's, and `diagram` / `tree` for the two fences that are not code. Keep the object stable. See [Components](components.md). |
| `extensions`   | `Extension[]`                           |                    | Your own syntax: inline rules, fences, passes over the tree, on each block. Keep the list stable. See [Extensions](remark.md#your-own-syntax-in-markdown). |
| `headingIds`   | `boolean`                               | `false`            | Give headings ids (`setup`, `setup-1`), the ids `extractHeadings` returns. |
| `html`         | `boolean \| StageOption<Extension>`     | `true`             | Raw HTML. `true` loads the reader the first time a document holds HTML and leaves the tags out until then; `html` from `@localix-ai/flowdown/html` reads it in the first render; `false` drops raw HTML. See [Security](security.md). |
| `math`         | `StageOption<Extension>`                | `null`             | Typeset `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and ` ```math `: `@localix-ai/flowdown/math`, or a loader for it. See [Math](math.md). |
| `mermaid`      | `boolean \| MermaidLoader \| null`      | `null`             | Draw ` ```mermaid ` fences: `true` with the built-in diagrams, or a loader such as `() => import('mermaid')`. See [Diagrams](diagrams.md). |
| `pictures`     | `boolean \| StageOption<Pictures>`      | `false`            | Draw ` ```svg ` fences as pictures, kept to what draws and shown as an image. `true` fetches `@localix-ai/flowdown/pictures` with the first one; `pictures` from it draws them in the first render. See [Diagrams](diagrams.md#pictures). |
| `highlight`    | `Highlighter \| null`                   | `null`             | Highlight fenced code. See [Highlighting](highlighting.md). |
| `labels`       | `LabelOverrides`                        | `DEFAULT_LABELS`   | The words the renderer adds, for another language. See [Components](components.md#labels). |
| `urlTransform` | `UrlTransform \| null`                  | `defaultUrlTransform` | Rewrite or refuse a link or image URL. See [Security](security.md#links-and-images). |
| `className`    | `string`                                |                    | Added to the root element beside `flowdown`. |
| `unstyled`     | `boolean`                               | `false`            | Leaves the `flowdown` class off the root, so the stylesheet does not apply: for a surface drawn entirely by `components`. |

The root element is a `div.flowdown`. While streaming it has `data-streaming`, and
`data-caret` while the caret shows.

Functions and objects passed as props are compared by reference. Define loaders, the highlighter,
`components` and `labels` once (at module level or in `useMemo`); a new one on every render makes
every block render again.

## `@localix-ai/flowdown`

### Components

| Export                 | Draws                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `Callout`              | `blockquote`: a typed callout, or a plain quote.                                         |
| `Code`                 | `code`: inline or fenced code, highlighted when a highlighter is set.                    |
| `CodeBlock`            | `pre`: the fenced block with its language, download and copy buttons.                   |
| `Diagram`              | A Mermaid diagram from `source`.                                                         |
| `FileTree`             | A directory tree from `source`, the body of a ` ```tree ` fence. `getIcon` picks icons.  |
| `Tabs`, `Tab`          | `answer-tabs` and `answer-tab`: the `[!TABS]` form.                                      |

### Helpers

| Export                              | Returns                                                     |
| ----------------------------------- | ----------------------------------------------------------- |
| `extractHeadings(markdown)`         | `MarkdownHeading[]`: `{ depth, text, id }` for each heading. |
| `getLanguage(className)`            | The language of a `language-*` class, or `undefined`.       |
| `childrenToText(children)`          | The text of React children.                                 |
| `isCodeBlock(children, className)`  | Whether a `code` element is a block rather than inline.     |
| `DEFAULT_LABELS`                    | The English labels, a `MarkdownLabels`.                     |
| `useSmoothText(text, streaming, catchUpMs?)` | `[shown, behind]`: the pacing of `smooth`, for text a page draws itself. See [Streaming](streaming.md#smoothing). |
| `defaultUrlTransform(url)`          | The URL when it is relative or of a safe protocol, else `''`: what `urlTransform` replaces. |

### Types

| Type                         | Shape                                                                       |
| ---------------------------- | --------------------------------------------------------------------------- |
| `MarkdownProps`              | The props above.                                                            |
| `Components`                 | The element map: a component for any tag name, which gets the tag's props and `node`. |
| `MarkdownComponents`         | `Components`, with `diagram` and `tree` for the two fences that are not code. |
| `Highlighter`                | `(code: string, language: string) => string \| null`: HTML, escaped, or `null` to leave the code plain. |
| `StageLoader<T>`             | `() => Promise<T \| { default: T }>`: a dynamic `import()` of a stage.      |
| `StageOption<T>`             | `T \| StageLoader<T> \| null`.                                              |
| `Extension`                  | `{ name, inline?, fences?, transform? }`: syntax added to the parser. The HTML and math stages are extensions. |
| `InlineRule`, `InlineState`, `FenceRule` | The parts of an extension. See [Extensions](remark.md#your-own-syntax-in-markdown). |
| `Node`                       | A node of the parsed tree: `{ type, children?, value?, position?, data? }` and the fields of its kind. |
| `UrlTransform`               | `(url, key, node) => string \| null \| undefined`.                         |
| `MermaidLoader`              | `() => Promise<MermaidEngine \| { default: MermaidEngine }>`.               |
| `MarkdownLabels`             | Every label. `LabelOverrides` is the same with every key optional.          |
| `FileTreeProps`              | `{ source: string; getIcon?: (row: TreeRow, open: boolean) => TreeIcon }`.   |
| `TreeRow`                    | `{ depth, name, comment, folder, path, parent }`: one row of a tree.        |
| `TreeIcon`                   | A component that takes SVG props.                                           |
| `MarkdownHeading`            | `{ depth: number; text: string; id: string }`.                              |

A stage loader is called once per `<Markdown>`, the first time its document needs the stage. A
load that fails leaves the document readable without it.

## `@localix-ai/flowdown/static`, `/dom`, `/element`, `/tui`, `/tui/diagram`

See [Other targets](targets.md).

| Export                                   | What it does                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `renderToHtml(markdown, options?)`       | `/static`. The HTML `<Markdown>` draws, as text. `options.streaming` completes an unfinished end.        |
| `mount(target, options?)`                | `/dom`. A `Mounted`: `update(markdown, { streaming })`, `destroy()`, `element`.                          |
| `defineMarkdownElement(name?, options?)` | `/element`. Registers `<flow-down>`: a `markdown` property and a `streaming` attribute.                  |
| `renderToAnsi(markdown, options?)`       | `/tui`. Text for a terminal; `width`, `color`, `streaming`, `highlight`, `math`, `diagrams`, `components`, `labels`, `extensions`. |
| `renderToLines(markdown, options?)`      | `/tui`. The same as rows: `Line[]`, each a list of `{ text, style }`.                                    |
| `createTerminalView(options?)`           | `/tui`. A view for a reply that streams: `render(text, { streaming, width })`.                           |
| `toAnsi(lines, color?)`                  | `/tui`. Rows as text with escape sequences, or without.                                                  |
| `textWidth(text)`, `lineWidth(line)`     | `/tui`. The columns a text or a row takes.                                                               |
| `printable(text)`                        | `/tui`. The text with what a terminal would act on written out as text.                                  |
| `lineText(line)`, `sgr(style)`           | `/tui`. A row's text without its styles, and the parameters of the escape sequence that turns a style on. |
| `MIN_WIDTH`                              | `/tui`. 8: the fewest columns a reply is drawn for.                                                      |
| `drawDiagram(source, columns)`           | `/tui/diagram`. A Mermaid diagram as rows, or null: `diagrams`.                                           |
| `DEFAULT_LABELS`                         | `/static`, `/dom`, `/tui`. The English labels; the terminal has a shorter list of its own.               |
| `defaultUrlTransform(url)`               | `/static`, `/dom`. The same as the main entry's.                                                         |
| `toHtml(node)`, `escapeHtml(text)`       | `/static`. A `VNode` as HTML text, and a text with `&`, `<`, `>` and `"` escaped.                        |

Their types:

| Entry      | Types |
| ---------- | ----- |
| `/static`  | `StaticOptions`, `ViewComponents`, `VNode`, `VElement`, `VComponent`, `Highlighter`, `UrlTransform`, `MarkdownLabels`, `LabelOverrides`, `Extension`, `Node`. |
| `/dom`     | `Mounted`, `MountOptions`, `UpdateOptions`, `ViewComponents`, `VNode`, `VElement`, `VComponent`, `Highlighter`, `UrlTransform`, `MarkdownLabels`, `LabelOverrides`, `Extension`, `Node`. |
| `/element` | `MarkdownElement`, `MountOptions`. |
| `/tui`     | `TerminalOptions`, `RenderOptions`, `TerminalView`, `Line`, `Span`, `Style`, `Colour`, `Highlighter`, `DiagramDrawer`, `ComponentDrawer`, `ComponentMemo`, `KeptDrawing`, `TerminalLabels`, `TerminalLabelOverrides`, `Extension`, `Node`. |

A `VNode` is what `components`, `diagram` and `tree` give: a text, `{ tag, props, children }`, or a
list of either.

The options of `/static`, `/dom` and `/element` are the props of `<Markdown>` that are not React's:
`extensions`, `headingIds`, `html`, `math`, `pictures`, `highlight`, `labels`, `urlTransform`,
`className`, `unstyled`, `caret`, and `components`, `diagram` and `tree` for drawing of your own. `html`,
`math` and `pictures` take the entry's export itself (`import { html } from '@localix-ai/flowdown/html'`),
not a loader.

## `@localix-ai/flowdown/document`, `/engine`

| Export                          | What it is                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `createDocument(options?)`      | `/document`. `update(text, { streaming, math, components, headingIds })` gives a `DocumentState`: `blocks`, `closer`, `growing`, `headingIds`. An unchanged block is the same object. With `{ refs: true }` a text with link reference definitions is cut into blocks too, each with the `refs` to pass to `parse`; without it such a text is one block. |
| `usesMath(blocks)`, `usesHtml(blocks)`, `usesRareEntity(blocks)` | `/document`. Whether the document needs a stage a renderer loads on demand. |
| `splitBlocks(markdown)`         | `/document`. The top-level blocks.                                                  |
| `growingFence(source, closer?, memory?, grown?)`, `grownOf(block)` | `/document`. The last block when it is one open fence, read without parsing it: its `language`, `title` and `body` so far. `memory` (`createFenceMemory()`) is the block's own, so the next read starts where this one stopped. `grownOf(block)` is what the document checked of its last block against the last update's; passed as `grown`, the code is not compared again on the next token. |
| `isFenceBlock(block)`           | `/document`. Whether a block of `splitBlocks` is one code fence and nothing else.   |
| `tableRows(source)`             | `/document`. The header and the rows of a block that is one table, read without parsing it: `{ head, rows }`, or null for any other block. |
| `flowdownDialect`, `formOf(node)`    | `/document`. The dialect as an extension for `parse`, and the `Form` it marked a node as: `{ form, kind?, title?, label? }`. |
| `parse(markdown, options?)`     | `/engine`. The tree of a text. `refs` are link definitions from the rest of a document, for a text that is one block of it. |
| `definitions(markdown)`         | `/engine`. The link reference definitions a text holds, by label: its blocks are read, not what they say. |
| `toHtml(tree, options?)`        | `/engine`. The tree as HTML text.                                                   |
| `visit(tree, visitor)`, `toText(node)` | `/engine`. A walk over a tree, and a node's plain text.                      |
| `escapeHtml(text)`              | `/engine`. The text with `&`, `<`, `>` and `"` escaped.                             |
| `defaultUrlTransform(url)`      | `/engine`. The same as the main entry's.                                            |

Their types:

| Entry       | Types |
| ----------- | ----- |
| `/document` | `MarkdownDocument`, `DocumentOptions`, `UpdateOptions`, `DocumentState`, `MarkdownBlock`, `SplitOptions`, `GrowingFence`, `FenceMemory`, `Grown`, `TableRows`, `Form`, `FormName`. |
| `/engine`   | `Node`, `NodeType`, `Align`, `ParseOptions`, `HtmlOptions`, `Reference`, `References`, `Extension`, `InlineRule`, `InlineState`, `FenceRule`, `DisplayRule`, `UrlTransform`, `Visitor`. |

## `@localix-ai/flowdown/remark`

See [Extensions and remark](remark.md). The entry has no dependencies: unified is your pipeline's.

| Export                                              | What it is                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| `remarkFlowdown`                                         | The dialect as a remark plugin: callouts, forms, quote sources, figures, section numbers. Use it after `remark-gfm`. |
| `remarkAnswerBlocks`                                | The same plugin under its older name.                                           |
| `sanitizeSchemaFor(schema)`                         | A `rehype-sanitize` schema with the dialect's classes, attributes and elements added. |
| `extractHeadings(markdown)`                         | Every heading with its id.                                                      |
| `remarkHeadingIds`                                  | Gives each heading its id.                                                      |
| `headingIdsByOffset(markdown)`                      | `Map<offset, id>` for every heading.                                            |
| `splitBlocks(markdown)`                             | `MarkdownBlock[]`: the top-level blocks, `{ source, offset, line }`.            |
| `createBlockSplitter()`                             | A `BlockSplitter`: `split(markdown)` for a growing text, reusing unchanged blocks; `lexed`, the characters scanned so far. |
| `escapeLiteralDollars(markdown)`                    | The text with every `$` that is not a math delimiter escaped.                   |
| `isLiteralDollar(text, index)`                      | Whether one `$` is a price or a shell variable.                                 |
| `hasMathSyntax(markdown)`, `hasHtmlSyntax(markdown)` | Whether the text holds math, or raw HTML, outside code.                        |
| `markdownProseWithoutCode(markdown, mathFences?)`   | The text with code blanked out, same length, code read as the parser reads it.  |
| `parseFileTree(source)`                             | `TreeRow[]` from a ` ```tree ` fence body.                                      |
| `parseCalloutMarker(text)`                          | `{ kind, title, consumed }` for a `[!NOTE]`-style marker, or `null`.            |
| `parseContainerMarker(text)`                        | The same for `[!STEPS]`, `[!TABS]`, `[!STATS]`, `[!PROS]`, `[!CONS]`, `[!DETAILS]`, `[!SOURCES]`. |
| `containerMarker(kind)`                             | The marker text for a kind: `[!STEPS]`.                                         |
| `CALLOUT_KINDS`                                     | `note`, `tip`, `important`, `warning`, `caution`.                               |
| `CONTAINER_KINDS`                                   | `steps`, `tabs`, `stats`, `pros`, `cons`, `details`, `sources`.                 |
| `DIAGRAM_FENCE_LANGUAGE`, `TREE_FENCE_LANGUAGE`, `PICTURE_FENCE_LANGUAGE` | `'mermaid'`, `'tree'` and `'svg'`.                        |
| `fenceTitle(meta)`                                  | The file a code fence names after its language (`title="src/app.ts"`, or the path alone), or `''`. |
| `DIAGRAM_KINDS`                                     | The Mermaid kinds the prompt teaches.                                           |
| `ANSWER_FORM_EXAMPLES`                              | The examples the prompt shows.                                                  |
| `ATTRIBUTION_PREFIX`                                | The pattern of a quote's source line, `— Author`.                               |

Types: `MarkdownHeading`, `MarkdownBlock`, `BlockSplitter`, `SplitOptions`, `TreeRow`, `CalloutKind`,
`CalloutMarker`, `ContainerKind`, `ContainerMarker`.

## `@localix-ai/flowdown/stream`

See [Streaming](streaming.md#without-react).

| Export                                 | What it does                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `closePartialMarkdown(text, options?)` | Completes or hides the constructs a partial reply ends inside: a fence, `**bold`, a link, a formula, a half-typed marker. `{ math: false }` or `{ components: false }`: the renderer reads none, and none is waited for. Never apply it to the final text. |
| `openFenceBody(text)`                  | The body of the code fence `text` ends inside, or `null` when every fence is closed. |
| `isGrowingFence(growing, source)`      | Whether a block's source is that fence body: the one block still being written. |
| `splitBlocks(markdown)`                | The top-level blocks.                                                         |

Types: `MarkdownBlock`, `SplitOptions`.

## `@localix-ai/flowdown/prompt`

See [Prompting](prompting.md).

| Export                                   | What it is                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `answerFormatPrompt(options?)`           | The section that teaches the dialect. Options: `header`, `math`, `diagrams`, `pictures`. |
| `answerFormsPrinciple(header?)`          | Its first line alone, for a system prompt's leading rules.              |
| `ANSWER_FORMAT_HEADER`                   | `'# Answer formatting'`.                                                |
| `ANSWER_FORM_EXAMPLES`                   | The examples, as arrays of lines.                                       |
| `CALLOUT_KINDS`, `DIAGRAM_KINDS`         | The callout kinds and the Mermaid diagram kinds, for a prompt of your own. |
| `DIAGRAM_FENCE_LANGUAGE`, `TREE_FENCE_LANGUAGE` | `'mermaid'` and `'tree'`.                                         |
| `PICTURE_FENCE_LANGUAGE`                 | `'svg'`.                                                                |
| `AnswerFormatOptions`, `CalloutKind`     | The options' type, and one of `CALLOUT_KINDS`.                          |
| `composePrompt(...parts)`                 | Sections joined into one system prompt: empty parts skipped, a line an earlier part said once not said again. |

## `@localix-ai/flowdown/html`

| Export               | What it is                                                                 |
| -------------------- | -------------------------------------------------------------------------- |
| `html` (and default) | The raw HTML stage, an `Extension`: reads the HTML in a block, sanitizes it and makes elements of it. |

It is its own entry, fetched only when a document holds HTML, and it brings every HTML5 character
reference with it (`&nrarr;`); the main entry knows the 253 of HTML 4 and fetches the rest when a
document uses one.

## `@localix-ai/flowdown/pictures`

| Export                     | What it is                                                                       |
| -------------------------- | -------------------------------------------------------------------------------- |
| `pictures`                 | What draws a ` ```svg ` fence, for `<Markdown pictures>` and the other web targets. |
| `readPicture(source)`      | A fence's text as a picture: `{ done: true, svg, title, width, height }`, `{ done: false, width, height }` while it is being written, or `null` (code). |
| `PICTURE_MAX_SOURCE`       | 16 KB: a longer fence is code.                                                   |

Types: `Pictures`, `Picture`, `PartialPicture`, `PictureReading`. See [Diagrams](diagrams.md#pictures)
and [Security](security.md#pictures).

## `@localix-ai/flowdown/math`

| Export                          | What it is                                                         |
| ------------------------------- | ------------------------------------------------------------------ |
| `math` (and default)            | The math stage, an `Extension`: `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and ` ```math `, written as MathML and cached by expression. |
| `typesetMath(source, display)`  | One expression as MathML, from the cache when it was written before: a `Typeset`. |

Import `@localix-ai/flowdown/math.css` on the page: the math font.

## `@localix-ai/flowdown/highlight`

| Export                            | What it is                                                                 |
| --------------------------------- | -------------------------------------------------------------------------- |
| `highlight` (and default)         | A `Highlighter` that reads a line at a time (`lines`): HTML, or `null` for a language it does not know. |
| `highlightCode(code, language?)`  | The same, returning escaped plain text instead of `null`.                  |

Languages: 26, from shell sessions and diffs to Rust and SQL; see
[Highlighting](highlighting.md#languages).

## `@localix-ai/flowdown/quiz`

Questions and flash cards written in the text. See [Questions and cards](quiz.md).

| Export                                   | What it is                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `quiz(options?)`                         | The stage, an `Extension`: ` ```quiz `, ` ```ask ` and ` ```cards ` fences as forms. `languages` renames the fences. |
| `readForms(markdown, options?)`          | Every form in a text with its questions and key, without drawing it.       |
| `readForm`, `readCards`                  | One fence's body as a form, for a reader of your own.                      |
| `grade(question, answer, normalize?)`    | Whether one answer is right; `null` for a question that checks nothing.    |
| `resultOf(form, answers)`                | A form's answers counted: `right` and `total`.                             |
| `answerText(form, answers)`              | A form's answers as a short Markdown list, for a model.                    |
| `normalizeAnswer(text)`                  | Typed words as they are compared by default.                               |
| `QuizForm`, `QuizQuestion`, `QuizOption`, `QuizKind`, `QuizAnswerMode`, `QuizAnswer`, `QuizResult`, `QuizOptions` | Their types. |

## `@localix-ai/flowdown/quiz/react`

| Export                                   | What it is                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `quizComponents`                         | The forms' parts, for `<Markdown components>`; spread with a page's own.   |
| `QuizProvider`                           | Where the answers go (`onAnswer`, `onComplete`, `answers`) and how forms behave. Its props are in [Questions and cards](quiz.md#what-the-page-gets). |
| `useFormState()`                         | The form a part is drawn in, with its answers, for a part of your own.     |
| `DEFAULT_QUIZ_LABELS`, `QuizLabels`, `QuizHostProps`, `FormState` | The buttons' words in English, and the types. |

Import `@localix-ai/flowdown/quiz.css` on the page: the forms' styles.

## `@localix-ai/flowdown/widgets`

Components, values, logic, actions and coloured words written in a reply. See
[Generative Markdown](widgets.md).

| Export                                   | What it is                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `widgets(options?)`                      | The extension. Options: `catalog` (the page's own components), `sections` (the parts read and taught, all when not given), `colors`. Its `prompt(options?)` is the section that teaches what it reads. |
| `widgetPrompt(catalog, options?)`        | That section for a catalog, without the extension. Options: `header`, `sections`, `colors`. |
| `WIDGET_SECTIONS`                        | The sections in the prompt's order: `colors`, `layout`, `figures`, `input`, `forms`, `state`, `logic`, `actions`, `practice`. |
| `widgetComponents(byName)`               | A page's components keyed as `<Markdown components>` looks them up.        |
| `PRIMITIVES`, `PALETTE`, `isColor`, `widgetTag` | flowdown's own components, the colours a reply may name, and the element name a component is drawn as. |
| `evaluate`, `parseExpr`, `show`, `isAction`, `ExprError` | The expressions in braces: read, computed and shown, for a target of your own. |
| `readAttributes(text, at)`               | The attributes of the opening tag at `at`, and where they end.            |
| `WidgetEvent`, `WidgetHost`, `WidgetPolicy`, `WidgetVerdict` | The host contract: what a reply sends the page, and what the page lets through. |
| `Catalog`, `WidgetSpec`, `WidgetKind`, `AttributeSpec`, `AttributeType`, `PaletteColor`, `WidgetSection`, `WidgetsOptions`, `WidgetsExtension`, `WidgetPromptOptions`, `Value`, `Scope`, `Action`, `Expr`, `Attributes`, `RawAttribute` | Their types. |

## `@localix-ai/flowdown/widgets/react`

| Export                                   | What it is                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `widgetsComponents`                      | The primitives, values and logic, for `<Markdown components>`; spread with the page's own. |
| `WidgetsProvider`                        | Keeps a reply's state and hands its events to the page: `reply`, `policy`, `onEvent`, `onSend`, `onAction`, `onStateChange`, `state`. |
| `useAttributes(node)`, `useScope()`      | A component's attributes computed, and the names in scope, for a component of your own. |
| `WidgetsProviderProps`, `UiProps`, `WidgetEvent`, `WidgetHost`, `WidgetPolicy`, `WidgetVerdict` | Their types. |

Import `@localix-ai/flowdown/widgets.css` on the page: the components' styles.

## `@localix-ai/flowdown/widgets/tui`

| Export                                   | What it is                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `createWidgetTerminal(options?)`         | A reply's components for `createTerminalView`, its state and its keys. Takes the host's options and `own`, the page's components drawn as rows. |
| `keysOf(data)`                           | The keys in what the terminal sent.                                        |
| `placesOf`, `nearest`                    | Where the controls stand in the rows drawn, and the nearest one in a direction. |
| `hueStyle(color)`                        | A palette colour as a terminal style.                                      |
| `WidgetTerminal`, `WidgetTerminalOptions`, `SessionOptions`, `OwnDrawer`, `Key`, `Place`, `Direction`, `WidgetEvent`, `WidgetHost`, `WidgetPolicy`, `WidgetVerdict` | Their types. |

## `@localix-ai/flowdown/mermaid`

For a page that draws ` ```mermaid ` fences itself, with `components.diagram`. See
[Diagrams](diagrams.md#your-own-diagram).

| Export                         | What it is                                                                  |
| ------------------------------ | --------------------------------------------------------------------------- |
| `mermaidRendererFor(load)`     | The page's one renderer: `peek(source, look)` for an SVG already drawn, `render(source, look, signal?)` to draw one. The same queue and cache `<Markdown mermaid>` uses. |
| `builtInDiagrams`              | The loader of the built-in engine, what `mermaid` uses when it is `true`.   |
| `resolveMermaidLook(element)`  | The Mermaid configuration from the `--fd-*` tokens around `element`.        |
| `MermaidEngine`, `MermaidLoader`, `MermaidRenderer`, `MermaidLook` | Their types.            |
