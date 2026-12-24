import type { LandingContent } from '@/shared/config';
import press from './press.md?raw';
import reply from './reply.md?raw';

// The landing's words. Every figure is one of the repository's: docs/comparison.md, bench/results.
const DOCS = '/docs';

const landing: LandingContent = {
  show: {
    title: 'Markdown that draws as the model writes',
    lede: 'A React component for AI answers. Text, code and tables look finished from the first word, and a long answer stays as fast as a short one. 40 KB, no dependencies.',
    under: 'React 18 and 19. Terminals, plain HTML and Rust too. Free, MIT.',
    reply: {
      text: reply,
      terminal: true,
      label: 'The same reply drawn by flowdown: a heading, two large figures, highlighted code, a table, numbered steps and a tip',
    },
  },
  verbs: {
    label: 'How it is used',
    items: [
      { title: 'Show the answer', runs: '<Markdown>', text: 'Give it the text as it comes. Half a link, an open table or unclosed bold never shows as raw signs.', link: { label: 'Getting started', href: `${DOCS}/getting-started` } },
      { title: 'Teach the model', runs: 'answerFormatPrompt()', text: 'A short text for your system prompt, so the model writes steps, figures and tabs where they help.', link: { label: 'Prompting', href: `${DOCS}/prompting` } },
      { title: 'Leave React', runs: '<flow-down>', text: 'The same answer in Vue, Svelte or a plain page, as HTML from a server, or as rows of a terminal.', link: { label: 'Other targets', href: `${DOCS}/targets` } },
    ],
  },
  press: {
    title: 'Answers people can use',
    lede: 'The model can write sliders, buttons, charts and quizzes as text. They work right in the answer, and your app hears what was pressed.',
    link: { label: 'Generative Markdown', href: `${DOCS}/widgets` },
    reply: {
      text: press,
      widgets: true,
      label: 'A card that works: two sliders, for people and days, a price that follows them, and a button that sends the choice',
    },
  },
  speed: {
    title: 'Long answers stay fast',
    lede: 'Only the part still being written is read again. This is the time each library spends on one answer of 100,000 characters as it streams.',
    items: [
      { name: 'flowdown', seconds: 0.15 },
      { name: 'markdown-to-jsx', seconds: 2.4 },
      { name: 'markstream', seconds: 5.7 },
      { name: 'Streamdown', seconds: 6.5 },
      { name: 'marked-react', seconds: 7.7 },
      { name: 'react-markdown', seconds: 7.7, said: 'stopped at 65%' },
    ],
    note: 'Main-thread time on an Apple M5, median of three runs, drawn without a browser to compare the libraries alone. On a short answer of 5,000 characters the difference is small: 9 ms here, 15 ms for the next.',
    link: { label: 'All the numbers, and how to repeat them', href: `${DOCS}/comparison#speed-while-streaming` },
  },
  rest: {
    title: 'Also in it',
    items: [
      { name: 'Diagrams', text: 'Mermaid diagrams drawn in your page’s colours, with a viewer to zoom in', href: `${DOCS}/diagrams` },
      { name: 'Math', text: 'Formulas the browser lays out itself, loaded only when an answer has one', href: `${DOCS}/math` },
      { name: 'More than Markdown', text: 'Steps, tabs, figures, file trees, pros and cons, sources. Plain text where they are not supported', href: `${DOCS}/syntax` },
      { name: 'Safe by default', text: 'Scripts, handlers and unsafe links in an answer are dropped', href: `${DOCS}/security` },
      { name: 'Your look', text: 'Light and dark out of the box, and every colour and element is yours to change', href: `${DOCS}/styling` },
      { name: 'Rust', text: 'The same Markdown read into a tree, for a terminal or a server written in Rust', href: `${DOCS}/rust` },
      { name: 'Moving over', text: 'What to change when you come from another Markdown library', href: `${DOCS}/recipes/migrating` },
    ],
  },
};

export default landing;
