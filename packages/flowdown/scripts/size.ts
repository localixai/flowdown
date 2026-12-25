/**
 * What each entry costs a page, minified and gzipped: the code it loads at once, and beside it
 * what it fetches on demand (the HTML stage, the rarer character references) and the peer
 * packages it imports (a page may already have them). The package has no dependencies, so this is
 * all of it. Fails when an entry grows past its budget, so a change that bloats the renderer is a
 * decision, not an accident. Run after `build`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { packageOf, reach } from './graph'

const root = join(import.meta.dir, '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  exports: Record<string, string>
}

/** Budgets for what each entry loads at once, minified and gzipped, in KB: today's size and a margin. */
const BUDGET: Record<string, number> = {
  // The parser is the package's own now (it was react-markdown's, 52 KB of dependencies). Counted
  // with the chunk the entry shares with what it loads on demand: 4.5 KB that this script used to
  // leave out, which is why the figure is past the 30 it was held to.
  // A kilobyte more since a document with link definitions is read block by block: collecting
  // them and handing them to each block (`document/references.ts`, 0.4 KB), and the cut that
  // joins a paragraph of definitions to the block above it (`core/blocks.ts`, 0.4 KB). Every
  // entry that cuts a document carries it.
  // 0.2 KB more since the healer holds a bare block marker (`-`, `##`, `1.`) back until its first
  // word, and completes `**bold` where the text stops rather than after the line break it ends in
  // (`core/heal.ts`). Every entry that heals a reply carries it.
  // 0.3 KB more since the sniffers for HTML and math and the escaper of dollars find code where
  // the parser finds it (`engine/code-ranges.ts`): a scan of lines alone missed the HTML of 442 in
  // 46,334 blocks of the fuzz corpus, and dropped it from the page. Every entry that cuts one.
  // 0.7 KB more since a copy of a selection takes the reply's elements and none of the page's
  // styles (`browser/clipboard.ts`): a browser's own copy pasted a dark page's reply as grey on
  // white. Every entry that draws on a page carries it.
  // 1.2 KB more since a long list is read a piece of items at a time and its items kept as they
  // were drawn (`document/list.ts`, `render/tree.ts`): a token of a 240-item list reads its last
  // piece, not the list. Every entry that cuts a document carries it. 0.6 KB more for a long
  // quote, a callout among them, read in pieces the same way (`document/quote.ts`).
  // 0.1 KB more since a `---` between two tabs parts them rather than ending the tabs
  // (`core/blocks.ts`) and a formula may start with a number, `$2 + 2 = 4$` (`core/dollars.ts`).
  // 0.2 KB more since a fence's code is code to the cut (`core/blocks.ts`): a render prop's `=>`
  // or an `<li>` in a snippet read as a tag left open and made the rest of a reply one block, an
  // update cost the whole reply, and 80,000 characters after one such fence streamed in seconds
  // where they took a fraction of one. With it, an item that opens empty holds one blank line,
  // and the healer holds back a row of dashes, a `[^1` and a task's box until they mean something
  // (`core/heal.ts`). Every entry that cuts and heals a reply carries it.
  // 0.2 KB more since a fence still being written is coloured a line at a time by a highlighter
  // that reads lines (`createLineColourer`, `document/fence.ts`): a token costs its line, not its
  // piece, and a comment opened in one piece is still one in the next. Every entry that draws a
  // growing fence carries it.
  // 0.1 KB more since `mermaid={true}` draws diagrams with the package's own engine
  // (`@localix-ai/diagram`, fetched with the first diagram, so not counted here).
  // 0.7 KB more since a token compares the reply with the last one once, not four times. The
  // document checks it and hands what it checked down (`Grown`, `core/continues.ts`): the scan
  // for an open fence, the splitter, a growing fence, its cutter and colourer, a long list or
  // quote each compare only what is past it, and the healer says how much of the text it left as
  // it was (`healProse`, `core/heal.ts`). The splitter remembers where the text had no `[!`, so a
  // fence still being written is not searched whole for a marker (`core/blocks.ts`). The reply
  // is no longer scanned three times for `\r`, and a block with no `<` before a letter is not
  // parsed for its prose to learn it has no HTML (`core/syntax.ts`). A long reply, a long fence
  // and the dialect's forms stream in less main-thread time (`bench/`).
  // 1.9 KB more since the parser reads components and blocks of logic for an extension that
  // registers them (`engine/component.ts`, `engine/blocks.ts`; Generative Markdown, `./widgets`):
  // where a tag ends, its content to its own closing tag, side by side on a line; the splitter
  // reads a tag's end as the parser does, so `onpress={(k) => …}` does not keep the rest of a
  // reply one block; and the healer holds a tag, a value or a colour back until it is whole
  // (`core/heal.ts`). Every entry that parses carries it; the attributes are read by `./widgets`.
  // 0.2 KB more since the splitter reads the HTML a block leaves open a piece at a time, each
  // piece once (`core/html-open.ts`): reading it from the block's first line for every piece made
  // a long `<card>` cubic to stream. A run of dollars with no closer is text (`$$x$`), and a
  // tag's dollars are not escaped as prices (`core/dollars.ts`), as the Rust crate reads them.
  // 0.2 KB more since a component that holds nothing ends with its tag, `/>` or not, and the
  // parser asks the extension where a tag it reads as an assignment ends (`engine/blocks.ts`,
  // `Extension.tags`): one `<metric …>` or `<let rate = a > 0 ? b : 0 />` a model wrote took the
  // rest of a reply, its card drawn with nothing in it. The splitter (`./stream`) carries none of it.
  // 0.1 KB more since `<Markdown pictures>` draws a ```svg fence: the check that a document holds
  // one, which fetches `./pictures` (`react/pictures.ts`), and the fence kept from code meanwhile.
  // The reader itself is that entry's, fetched on demand.
  // 1.6 KB more since the healer closes what the parser would (`core/heal-inline.ts`): one pass with
  // the parser's own flanking rule and a stack, code spans paired by the length of their runs, a
  // link's address read by its parentheses and title, and a `$` told from a price. Counting
  // markers hid the text after a bold price and drew stray `*`, `_` and backticks in every
  // paragraph with a finished `*Note:*`. Every entry that heals a reply carries it.
  // 0.5 KB more since the scan for an open fence follows the quotes and the list items it can stand
  // in (`core/fence-scan.ts`): code in a quote, or under an item indented four or more, was healed
  // as prose and drew a stray backtick on every token. Every entry that heals a reply carries it.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars
  // (`core/dollars.ts`), which put a backslash into where they lead.
  // 0.4 KB more since prose is searched by an expression rather than read a character at a time,
  // a paragraph is one cut of the document, and the healer and the splitter step over what holds
  // none of the signs they look for: a reply parses in two thirds of the time and streams in half
  // (`engine/inlines.ts`, `engine/blocks.ts`, `core/`). Every entry that parses or heals carries it.
  // And a kilobyte since what stands of a reply is handed on as the very same objects, blocks,
  // groups and the items of a list or quote (`react/block-groups.tsx`, `render/view.ts`,
  // `document/pieces.ts`): a token of a long reply is a third less script in React and half on a
  // page. The room above that is the owner's word (2026-12-25).
  '.': 44.5,
  // The renderer with no framework under it: as HTML text, on a page, as an element of the page's.
  // The code ranges of the sniffers, and on a page the copy of a selection, as for `.`.
  // And the pieces of a long list and a long quote, as for `.`.
  // And a fence's code read as code to the cut, as for `.`.
  // And a growing fence coloured a line at a time, as for `.`.
  // And a reply compared with the last one once a token, as for `.` (0.6 KB).
  // And components read by the parser and held back while written, as for `.` (1.8 KB).
  // 0.2 KB more for the HTML a block leaves open read once a piece, and dollars, as for `.`.
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And a healer that closes what the parser would, as for `.`.
  // And an open fence followed through what holds it, as for `.`.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './static': 39,
  // 0.2 KB more for the HTML read once a piece and dollars, as for `.`, and the component reader
  // a widgets extension hands the view (`Extension.reader`).
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And a healer that closes what the parser would, as for `.`.
  // And an open fence followed through what holds it, as for `.`.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './dom': 41,
  // 0.1 KB more, as for `./dom`.
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And a healer that closes what the parser would, as for `.`.
  // And an open fence followed through what holds it, as for `.`.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './element': 41.5,
  // The renderer for a terminal: the parser, the dialect, and rows wrapped by their columns.
  // 2.4 KB more since a block that grows costs its end: a fence still being written is read
  // without parsing its block and drawn in pieces (`document/fence.ts`, 0.7 KB of it); a table is
  // read a piece of rows at a time, and a row laid out again only when the columns change
  // (`tui/table.ts`); and the parts of a list or a quote that grows keep their rows
  // (`tui/render.ts`). A 900-line file streams in a seventh of the time it took, a 160-row table in
  // a fifth, a 240-item list in a third (`bench/results/growth.md`).
  // 3.6 KB more since a display formula is set on rows (`@localix-ai/math`): fractions over their
  // rule, limits above and below, roots, matrices and brackets as tall as what they hold.
  // And 1.6 KB for the pieces of a long list and a long quote, as for `.`; 0.6 KB more since a
  // paragraph that grows is wrapped again from its last rows (`tui/wrap.ts`).
  // 0.1 KB for a fence's code read as code to the cut, as for `.`. 0.2 KB for a growing fence
  // coloured a line at a time, as for `.`.
  // 5.1 KB more since a formula is read by `@localix-ai/math`, the parser a page's MathML is
  // written by: every environment (cases, aligned, array, matrices), typefaces as Unicode's math
  // letters, braces with their labels, `\xrightarrow`; the two outputs never read a formula apart.
  // 0.6 KB more for a reply compared with the last one once a token, as for `.`.
  // 2.4 KB more for components, as for `.`, drawn by a drawer the host passes (`components`,
  // `./widgets/tui`), whose rows a view keeps while nothing they were drawn from changed, and
  // coloured words in the hues every terminal has (`tui/render.ts`).
  // 0.3 KB more for the HTML read once a piece and dollars, as for `.`, and for a long component
  // streamed in pieces: the view takes the component reader of `./widgets` and keeps each
  // finished row's fitting and merging by the row (`tui/render.ts`), so a token of a long card
  // redraws its last part (2.2 s to 0.3 s for a 32 KB card), not the card.
  // 0.1 KB more for the closing tags the splitter does not count, as for `./stream`.
  // And a healer that closes what the parser would, as for `.`.
  // And an open fence followed through what holds it, as for `.`.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './tui': 54,
  // Mermaid flowcharts and sequence diagrams drawn in a terminal, parsed, laid out and routed with
  // no dependency (`tui/diagram/`). An entry of its own, as `./highlight` is: a terminal that does
  // not draw diagrams does not load them. 31 KB more since it draws every kind Mermaid has that
  // cells can say: state, class, ER, requirement, C4, architecture and block diagrams on the same
  // layered layout; Gantt charts, timelines, journeys, git graphs, kanban boards, mind maps and
  // ZenUML; pie, XY, quadrant, Sankey, packet, radar and treemap charts. 4.5 KB more for git graphs
  // across and up, activations on lifelines, notes beside their states, C4 placement hints, and
  // architecture services on a grid by the sides their edges name.
  './tui/diagram': 51,
  // A growing text as blocks with the dialect to parse them by (2.6 KB of the figure, and a page
  // that imports only `createDocument` does not ship it), and the parser alone. 0.2 KB more for
  // what the healer holds back and where it completes, 0.3 KB for the code ranges (see `.`), and
  // the parser's four readings the differential fuzz found (`engine/blocks.ts`). 0.1 KB more for
  // tabs parted by a `---` and a formula that starts with a number, as for `.`. 0.2 KB more for a
  // fence's code read as code to the cut and what the healer holds back, as for `.`. 0.6 KB more
  // for a reply compared with the last one once a token, as for `.`. 1.8 KB more for components,
  // as for `.`.
  // 0.2 KB more for the HTML read once a piece and dollars, as for `.`.
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And a healer that closes what the parser would, as for `.`.
  // And an open fence followed through what holds it, as for `.`.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './document': 29,
  // And prose searched by an expression, with the room to spare, as for `.`.
  './engine': 16,
  // The plugin and the helpers; `extractHeadings` reads Markdown, so the parser is here too.
  // 0.1 KB more for a fence's code read as code to the cut, as for `.`. 0.2 KB more for the
  // splitter and the healer that take what a caller checked, as for `.`. 1.7 KB more for
  // components, as for `.`.
  // 0.1 KB more for dollars, as for `.`.
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './remark': 24.5,
  // Past 4.5 KB by twenty bytes: the check that a text continues the last one (`continues.ts`);
  // then 0.4 KB for the cut of a document with link definitions.
  // 0.1 KB more since the repair of an unfinished end reads from the item being written, and holds
  // a marker left bare once a half-typed `*` is hidden (`core/heal.ts`). Then a few bytes for a
  // formula that starts with a number, which the repair reads as the renderer does.
  // 0.2 KB more for a fence's code read as code to the cut, an item that opens empty, and the row
  // of dashes, `[^1` and task box the repair holds back (see `.`). 0.3 KB more for the scan and
  // the repair that take what a caller checked and say what they kept, as for `.`. 0.6 KB more
  // for the tag, value and colour the repair holds back, and the splitter that reads a tag's end
  // as the parser does (see `.`).
  // 0.1 KB more since the splitter does not count a closing tag that is text, in code, after a
  // backslash or in a comment (`core/html-open.ts`): it cut where one parse does not.
  // 1.8 KB more for a healer that closes what the parser would, as for `.`: the pass itself, and
  // the flanking rule and the pairing of code spans, which the other entries had for the parser.
  // 0.7 KB more for an open fence followed through what holds it, as for `.`; `openFenceBody` gives
  // its code without the marks of a quote or an item.
  // 0.1 KB more for the addresses in angle brackets kept from the escaping of dollars, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './stream': 10.5,
  // 0.1 KB more for `composePrompt`, which joins this prompt with the widgets' and a host's own.
  // 0.3 KB more for `pictures: true`, the two lines that teach a ```svg picture: what to draw,
  // and how to draw it so it is recognised (a real outline, landmarks, the true side, a label
  // that fits), which real models' drawings needed.
  './prompt': 2.4,
  // The HTML reader and sanitizer, and every HTML5 character reference (11.7 KB of it).
  './html': 16.5,
  // A ```svg fence as a picture: its SVG read and kept to what draws, and the figure it is shown
  // in. `<Markdown pictures>` fetches it with a document's first picture. 0.1 KB more for the count
  // of what it draws again through `<use>`, masks and clip paths, without which a reply's picture
  // of two kilobytes holds the page.
  './pictures': 2.5,
  // Formulas as MathML, `@localix-ai/math`, built in: the parser, the symbols, the writer. It was
  // a 1.5 KB setup of KaTeX, an optional peer that added 75 KB and its stylesheet on demand; the
  // math font is `math.css`'s (80 KB, and 37.5 KB of letters only when `\mathbb` shows).
  // 0.4 KB more for the formulas in LaTeX's own brackets, `\(…\)` and `\[…\]`: what tells one from
  // an escaped bracket, and the lines of a display one (`core/math-brackets.ts`). The other entries
  // that hold a formula back while it is written took it with no more room.
  './math': 11.7,
  // The highlighter itself, `@localix-ai/highlight`, built in: 26 languages read a line at a
  // time. It was a 1.1 KB setup of highlight.js, an optional peer that added 37.6 KB on demand
  // (`flowdown + highlight` in `bench`); there is nothing to install now, and less to load.
  // 0.4 KB more for a Markdown fence read as its language and JSX text read as text.
  './highlight': 12.3,
  // Mermaid diagrams on a page: the component that fetches `@localix-ai/diagram` with the first
  // diagram and draws its SVG, which is counted on demand, not here.
  // 0.1 KB more for the series' colours: which token colours which (`mermaid/loader.ts`), and the
  // eight Mermaid's engine gets where a page sets none, which were the stylesheet's.
  './mermaid': 3.4,
  // Past 5 KB since a drawn diagram has a toolbar and an enlarged viewer (`diagram.css`).
  // 0.2 KB more for pictures beside the text, their box while written and their caption
  // (`picture.css`).
  './styles.css': 5.8,
  // Questions in the text: the forms read from a fence, checked, said for a model. It holds the
  // parser to read a fence's body, as `./engine` does, and so grew with it (components, see `.`).
  // 0.2 KB more for components that hold nothing, as for `.`.
  // And prose searched by an expression, with the room to spare, as for `.`.
  './quiz': 17,
  // Drawing them in React: a form's state and steps, its choices, fields and cards.
  './quiz/react': 3.5,
  './quiz.css': 1.5,
  // The rules of MathML on a page and the math font's two files they name, counted with them (80
  // KB, and 37.5 KB of letters a browser fetches only when `\mathbb` shows): loaded only by a page
  // that typesets formulas.
  './math.css': 119.5,
  // Generative Markdown: the extension and its rules, the catalog of primitives and the prompt
  // by sections, the expression language and the state a reply keeps, with no framework. 0.2 KB
  // of it shows a value a piece at a time and makes a builtin pay fuel for the list or text it
  // walks, so no value can build a text past the limit and no expression can run for seconds.
  // 1.9 KB more since a long component is read in pieces of 8 of its blocks, each piece once and
  // kept while it stands (`widgets/pieces.ts`), as a long quote is: a token of a card that holds a
  // whole reply reads its last piece, not the card.
  // 0.3 KB more for components that hold nothing, as for `.`, and `<let name = expression />` read
  // as `name={expression}` (`widgets/tag.ts`): the empty components and the reader of an assignment
  // handed to the parser, and to the reader of a long component.
  // 0.7 KB more since an expression, the names it reads and the functions it calls share one budget,
  // and what they make is measured where it is made (`widgets/expr/budget.ts`): a reply of thirty
  // `<let>`s froze the page, and a list nested without end threw while React drew it. With it,
  // functions and actions are known by where they were made, not by a key of the reply's own data.
  // 0.2 KB more since a reply's expressions share a budget for a frame and pay for the text they
  // read, and an action is told from a record that looks like one when a state is restored.
  './widgets': 13.4,
  // Its components in React, over the same state: the provider, layout, figures, inputs, forms.
  // It and the terminal's carry the expression language too, so they grew with it by 0.2 KB.
  // 0.7 KB more with that budget, and the terminal 0.3 KB. 0.6 KB more in both with the frame's,
  // kept by component here and by the parts replayed there.
  './widgets/react': 11.8,
  // In a terminal: the drawer, the controls worked from the keyboard, the places the arrows
  // move between.
  // 0.3 KB more since the parts of a stack keep their rows while nothing they were drawn from
  // changed, and a row of columns draws each column once (`widgets-tui/draw.ts`): a `<row>` nested
  // 5,000 deep drew each level twice, 2.3 s, now 32 ms.
  './widgets/tui': 16.9,
  './widgets.css': 3,
}

/** The entry's bundle, and the chunks it imports on demand (split out, as a page's bundler does). */
async function minified(target: string) {
  const result = await Bun.build({
    entrypoints: [join(root, target)],
    minify: true,
    splitting: true,
    packages: 'external',
    target: 'browser',
    throw: false,
  })
  if (!result.success) throw new AggregateError(result.logs, `could not bundle ${target}`)
  // A stylesheet is an asset, not an entry point: it is the one output there is.
  const entry = result.outputs.find((output) => output.kind === 'entry-point') ?? result.outputs[0]
  if (!entry) throw new Error(`no entry in the bundle of ${target}`)
  const name = (path: string) => `./${path.split('/').pop()!}`
  const texts = new Map<string, string>()
  for (const output of result.outputs) texts.set(name(output.path), await output.text())
  // What loads at once is the entry and every chunk it imports statically, through any number of
  // chunks: code two entries share is split into a chunk of its own, and it is still loaded with
  // the page. Only what is behind an `import()` waits.
  const atOnce = new Set<string>()
  const follow = (chunk: string) => {
    if (atOnce.has(chunk)) return
    atOnce.add(chunk)
    for (const hit of (texts.get(chunk) ?? '').matchAll(/(?:\bfrom|\bimport)\s*"(\.\/[^"]+)"/g))
      if (texts.has(hit[1]!)) follow(hit[1]!)
  }
  follow(name(entry.path))
  const text = (chunks: string[]) => chunks.map((chunk) => texts.get(chunk)!).join('\n')
  return {
    atOnce: text([...atOnce]),
    onDemand: text([...texts.keys()].filter((chunk) => !atOnce.has(chunk))),
  }
}
const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
let over = false
for (const [path, target] of Object.entries(manifest.exports)) {
  const budget = BUDGET[path]
  if (budget === undefined) continue
  const { atOnce, onDemand } = await minified(target)
  const size = gzipSync(atOnce).length
  const lazy = onDemand ? gzipSync(onDemand).length : 0
  const imports = target.endsWith('.css')
    ? []
    : [...new Set([...reach(join(root, target)).packages].map(packageOf))].toSorted()
  const fits = size <= budget * 1024
  over ||= !fits
  console.log(
    `${fits ? '✓' : '✗'} ${path.padEnd(13)} ${kb(size).padStart(8)} / ${String(budget).padEnd(4)} KB  ${(lazy ? `+${kb(lazy)} on demand` : '').padEnd(20)} ${imports.join(', ')}`,
  )
}
if (over) process.exit(1)
