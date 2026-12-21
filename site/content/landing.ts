import type { Block, Card, LandingContent, Media, Tone } from '@/shared/config';
import diagram from './diagram.md?raw';
import dialect from './dialect.md?raw';
import terminalReply from './terminal.md?raw';
// Recorded by demo/src/capture.ts (`bun run shots play`) from demo/scenes/play.md.
import playClip from '../../docs/assets/site/landing-play.mp4';
import playStill from '../../docs/assets/site/landing-play-still.png';
// The README's first picture as a clip, recorded by demo/src/tour.ts (`bun run shots tour`).
import tourClip from '../../docs/assets/site/landing-tour.mp4';
import tourStill from '../../docs/assets/site/landing-tour-still.png';

// The landing's words. Every figure is one of the repository's: bench/results and docs/comparison.md.
const DOCS = '/docs';
const GITHUB = 'https://github.com/localixai/flowdown';

const out = (text: string, tone: Tone = 'hi'): Block => ({ out: text, tone });
const terminal = (blocks: Block[], label: string): Media => ({ kind: 'terminal', blocks, label });

const CARDS: Card[] = [
  {
    tag: 'Streaming',
    title: 'Nothing half-written reaches the reader',
    text: 'A reply arrives mid-word. Unfinished `**bold`, a half-typed link and an open code fence are repaired as they come, so raw syntax never shows and nothing flickers when it closes.',
    links: [{ href: `${DOCS}/streaming`, label: 'How streaming works' }],
    media: terminal(
      [
        {
          grid: [
            [['dim', 'arrives'], ['dim', 'is drawn as']],
            [['hi', 'The **answer is'], ['ok', 'The answer is  (bold)']],
            [['hi', 'see [the guide](https://ex'], ['ok', 'see the guide  (a link)']],
            [['hi', '```ts⏎const a ='], ['ok', 'a code block, still open']],
            [['hi', '| a | b |⏎|---|---|⏎| 1 | t'], ['ok', 'the table, its row once whole']],
            [['hi', '$$ \\frac{1'], ['ok', 'held until it can be set']],
          ],
        },
        out('only the block being written is parsed again', 'dim'),
      ],
      'What a reader sees of a reply that is still arriving',
    ),
  },
  {
    tag: 'Dialect',
    title: 'Forms a model can write and a reader can scan',
    text: 'Steps, tabs, headline figures, the case for and against, callouts, folded sections, sources and file trees, on top of GitHub Markdown. Each is a quote line and a list: where it is not rendered, it still reads.',
    links: [
      { href: `${DOCS}/syntax`, label: 'The syntax' },
      { href: `${DOCS}/prompting`, label: 'The prompt that teaches it' },
    ],
    media: {
      kind: 'reply',
      text: dialect,
      label: 'A reply streaming in the dialect: a warning, numbered steps, headline figures, a file tree, a folded section, a quote with its source, a checklist and sources',
    },
  },
  {
    tag: 'Generative Markdown',
    title: 'A reply the reader can use',
    text: 'A model writes a question, a slider, a progress bar or a chart, and keeps the values the reader changes, all in one stream of text. The page picks the components; what the reader does reaches it as a typed event. Optional: `@localix-ai/flowdown/widgets`.',
    links: [{ href: `${DOCS}/widgets`, label: 'Generative Markdown' }],
    media: {
      kind: 'video',
      src: playClip,
      poster: playStill,
      label: 'A reply worked by the reader: a wrong answer to a grammar question shows Not quite, the right one shows Right, the goal slider is dragged from 5 to 7 lessons, and + lesson is pressed until the badge reads goal reached',
      width: 1344,
      height: 1114,
    },
  },
  {
    tag: 'Speed',
    title: 'A long reply costs what a short one does',
    text: 'A 100k-character reply streams in 0.15 s of main-thread time; the next fastest of six React renderers takes 2.4 s. No update takes more than 5 ms, so a stream never drops a frame.',
    links: [
      { href: `${DOCS}/comparison`, label: 'The comparison' },
      { href: `${GITHUB}/tree/main/bench`, label: 'The benchmark' },
    ],
    media: terminal(
      [
        {
          align: 'lrrr',
          grid: [
            [['dim', 'streaming, ms'], ['dim', 'chat 5k'], ['dim', 'code 50k'], ['dim', 'answer 100k']],
            [['ok', 'flowdown'], ['ok', '9'], ['ok', '42'], ['ok', '152']],
            [['hi', 'markdown-to-jsx'], ['', '15'], ['', '63'], ['', '2,393']],
            [['hi', 'markstream'], ['', '41'], ['', '1,076'], ['', '5,714']],
            [['hi', 'Streamdown'], ['', '51'], ['', '5,926'], ['', '6,529']],
            [['hi', 'marked-react'], ['', '37'], ['', '80'], ['', '7,709']],
            [['hi', 'react-markdown'], ['', '213'], ['', '3,808'], ['bad', 'stopped']],
          ],
        },
        out('40 KB gzipped, one package, no dependencies', 'dim'),
      ],
      'Main-thread time to stream a reply, in milliseconds, for six React renderers',
    ),
  },
  {
    tag: 'Targets',
    title: 'The same reply outside React',
    text: 'As HTML text on a server, in a page with no framework, as a `<flow-down>` element, or as the rows of a terminal: this one is `@localix-ai/flowdown/tui`, live. One parser draws them all, and none of these entries imports React.',
    links: [{ href: `${DOCS}/targets`, label: 'The targets' }],
    media: {
      kind: 'reply',
      target: 'terminal',
      text: terminalReply,
      label: 'A reply streaming as a terminal draws it, by @localix-ai/flowdown/tui: a warning, steps, highlighted code, a diff, a table, a checklist and a formula as styled text',
    },
  },
  {
    tag: 'Diagrams and math',
    title: 'A diagram a reader can open',
    text: 'A `mermaid` fence is drawn once it is whole, every kind Mermaid has, in the page’s colours, and opens in a viewer that zooms and pans: try it. Formulas are MathML the browser lays out. Both are built in, and load only for a reply that has one.',
    links: [
      { href: `${DOCS}/diagrams`, label: 'Diagrams' },
      { href: `${DOCS}/math`, label: 'Math' },
    ],
    media: {
      kind: 'reply',
      rich: true,
      text: diagram,
      label: 'A reply streaming with a sequence diagram, drawn once its source is whole, and a formula',
    },
  },
  {
    tag: 'Safety',
    title: 'A reply cannot act on the page',
    text: 'A model’s text is untrusted. Raw HTML is parsed and sanitized, scripts and handlers are dropped, and a link keeps only a safe protocol. It needs no setup and no second library.',
    links: [{ href: `${DOCS}/security`, label: 'What is allowed' }],
    media: terminal(
      [
        out('the reply', 'dim'),
        out('<img src=x onerror="steal()">'),
        out('[click](javascript:alert(1))'),
        out("<script>fetch('/token')</script>"),
        out('the page', 'dim'),
        out('<img src="x"/>', 'ok'),
        out('<p><a>click</a></p>', 'ok'),
        out('(nothing)', 'ok'),
      ],
      'A hostile reply, and the HTML flowdown makes of it',
    ),
  },
  {
    tag: 'Rust',
    title: 'The same dialect in Rust',
    text: 'A crate with no dependency reads a reply into a tree, for a terminal, a server or an agent written in Rust. Both parsers pass the same cases of the dialect and teach a model with the same prompt, and the crate builds its tree faster than `pulldown-cmark` pulls its events.',
    links: [
      { href: `${DOCS}/rust`, label: 'The Rust crate' },
      { href: `${GITHUB}/tree/main/crates/flowdown`, label: 'Its benchmarks' },
    ],
    media: terminal(
      [
        {
          align: 'lrr',
          grid: [
            [['dim', 'reading a reply'], ['dim', 'MB/s'], ['dim', 'allocations']],
            [['ok', 'flowdown'], ['ok', '414'], ['ok', '89']],
            [['hi', 'pulldown-cmark'], ['', '349'], ['', '262']],
            [['hi', 'comrak'], ['', '87'], ['', '217,548']],
          ],
        },
        out('one crate in the build, no unsafe, any text a document', 'dim'),
      ],
      'Throughput and allocations of three Rust Markdown parsers over the same seven texts',
    ),
  },
];

const landing: LandingContent = {
  hero: {
    title: { chip: 'Markdown', after: '', rest: 'that draws while the model is still writing' },
    lede: 'A lightweight, high-performance Markdown renderer for streaming AI replies, in React and the terminal: GitHub Markdown plus steps, tabs, figures, diagrams, math and components a reader can use. Its own parser, no dependencies, 40 KB.',
    under: 'React 18 and 19 · MIT · [Docs](/docs) · also [outside React](/docs/targets) and [in Rust](/docs/rust)',
    clip: {
      src: tourClip,
      poster: tourStill,
      label: 'One reply streamed twice, side by side: on a page by <Markdown> and in a terminal by @localix-ai/flowdown/tui. Coloured text, figures, a warning, steps with code, tabs, a table, pros and cons, a file tree, math, details and sources, then three cards worked by the pointer and by keys: a slider and a switch, a checklist filling a progress bar, and a quick check answered wrong, then right',
      width: 1756,
      height: 1614,
    },
  },
  loop: {
    title: 'Built for a reply, not a document',
    aside: 'Seven things it does',
    cards: CARDS,
  },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: `${GITHUB}/blob/main/packages/flowdown/CHANGELOG.md` } },
  related: {
    title: 'Part of Localix Lab',
    aside: 'Sibling libraries and tools built on flowdown',
    items: [
      { name: 'flowschema', text: 'Validate tool calls and structured output against JSON Schema as models stream.', href: 'https://localix.ai/flowschema' },
      { name: 'flowapi', text: 'Generate TypeScript and Rust types and SDKs from OpenAPI and JSON Schema.', href: 'https://localix.ai/flowapi' },
      { name: 'Localix Code', text: 'Uses flowdown to render streaming AI replies across desktop, web and mobile.', href: 'https://localix.ai/code' },
    ],
  },
  closing: {
    title: 'Start in three steps',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Install', text: '`npm install @localix-ai/flowdown`. React is its only peer, and only for `<Markdown>`.' },
      { title: 'Render', text: 'Import `@localix-ai/flowdown/styles.css` once, then `<Markdown streaming={!done}>{text}</Markdown>`.' },
      { title: 'Teach the model', text: 'Add `answerFormatPrompt()` from `@localix-ai/flowdown/prompt` to the system prompt.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

export default landing;
