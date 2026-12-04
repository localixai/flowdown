import type { Block, Card, LandingContent, Media, Tone } from '@/shared/config';
import diagram from './diagram.md?raw';
import dialect from './dialect.md?raw';
import reply from './reply.md?raw';
import terminalReply from './terminal.md?raw';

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
            [['hi', 'see [the gui'], ['ok', 'see the gui']],
            [['hi', '```ts⏎const a ='], ['ok', 'a code block, still open']],
            [['hi', '| a | b |⏎| -'], ['ok', 'a table, its first row']],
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
    text: 'With `@localix-ai/flowdown/widgets` a model can colour words, lay out cards, metrics and charts, keep a value and change it when the reader drags a slider or presses a button, all in one stream of text. The page chooses the components and the parts of the prompt; what the reader does reaches it as a typed event, through a policy that allows, denies or asks. A page that does not import it loads none of it.',
    links: [{ href: `${DOCS}/widgets`, label: 'Generative Markdown' }],
    media: terminal(
      [
        out('the model writes', 'dim'),
        out('<state minutes={15} />'),
        out('<card>'),
        out('<slider bind="minutes" min=1 max=30 label="Running time" unit="min" />'),
        out('<metric label="Cost a month" value={`€${(minutes * 0.6).toFixed(2)}`} />'),
        out('</card>'),
        out('the reader gets', 'dim'),
        out('a card with a slider; the figure follows it', 'ok'),
        out('in React, on a page, and in a terminal', 'ok'),
      ],
      'Generative Markdown: the tags a model writes for a card with a slider and a figure that follows it',
    ),
  },
  {
    tag: 'Speed',
    title: 'A long reply costs what a short one does',
    text: 'A 100k-character reply streams in 0.14 s of main-thread time; the next fastest of six React renderers takes 2.4 s. No update takes more than 5 ms, so a stream never drops a frame.',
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
            [['ok', 'flowdown'], ['ok', '10'], ['ok', '48'], ['ok', '141']],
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
    lede: 'flowdown renders an AI reply in React as it streams: GitHub Markdown plus steps, tabs, figures, diagrams, math and components a reader can use. Its own parser, no dependencies, 40 KB.',
    under: 'React 18 and 19 · MIT · [Docs](/docs) · also [outside React](/docs/targets) and [in Rust](/docs/rust)',
    stream: {
      text: reply,
      label: 'A reply streaming into the page, drawn by flowdown as it arrives: a callout, numbered steps with code, headline figures, tabs, a table, pros and cons, and sources',
    },
  },
  loop: {
    title: 'Built for a reply, not a document',
    aside: 'Seven things it does',
    cards: CARDS,
  },
  docs: { title: 'Documentation' },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: `${GITHUB}/blob/main/packages/flowdown/CHANGELOG.md` } },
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
