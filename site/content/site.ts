import type { SiteConfig } from '@/shared/config'

// What the site knows about itself.
const GITHUB = 'https://github.com/localixai/flowdown'
const CHANGELOG = `${GITHUB}/blob/main/packages/flowdown/CHANGELOG.md`
const DESCRIPTION =
  'A lightweight, high-performance Markdown renderer for streaming AI replies, in React and the terminal: its own parser, no dependencies, and steps, tabs, diagrams and math.'

const site: SiteConfig = {
  name: 'flowdown',
  title: 'flowdown: a lightweight, high-performance Markdown renderer for AI replies',
  description: DESCRIPTION,
  url: 'https://localix.ai/flowdown',
  github: GITHUB,
  install: [
    ['npm', 'npm install @localix-ai/flowdown'],
    ['pnpm', 'pnpm add @localix-ai/flowdown'],
    ['bun', 'bun add @localix-ai/flowdown'],
    ['yarn', 'yarn add @localix-ai/flowdown'],
    ['Cargo', 'cargo add flowdown --git https://github.com/localixai/flowdown --tag rust-v0.3.1'],
  ],
  image: {
    path: '/og.png',
    alt: 'flowdown: a lightweight, high-performance Markdown renderer for streaming AI replies, with one reply drawn on a page and in a terminal',
  },
  bar: {
    brand: { parent: { label: 'Localix', href: 'https://localix.ai' }, label: 'flowdown' },
    links: [
      { label: 'Docs', href: '/docs' },
      { label: 'Syntax', href: '/docs/syntax' },
      { label: 'Changelog', href: CHANGELOG },
      { label: 'GitHub', href: GITHUB },
    ],
    action: { label: 'Get started', href: '/#start' },
  },
  maker: { label: 'Localix Lab', href: 'https://localix.ai' },
  support: { label: 'Buy us a coffee', href: 'https://buymeacoffee.com/localix' },
  footer: {
    note: 'flowdown is MIT-licensed and open source.',
    links: [
      { label: 'Docs', href: '/docs' },
      { label: 'npm', href: 'https://www.npmjs.com/package/@localix-ai/flowdown' },
      { label: 'GitHub', href: GITHUB },
      { label: 'Changelog', href: CHANGELOG },
    ],
    ecosystem: {
      label: 'Localix Lab',
      links: [
        { label: 'All projects', href: 'https://localix.ai' },
        { label: 'Code', href: 'https://localix.ai/code' },
        { label: 'CLI', href: 'https://localix.ai/cli' },
        { label: 'Twin', href: 'https://localix.ai/twin' },
        { label: 'Plugins', href: 'https://localix.ai/plugins' },
        { label: 'flowdown', href: 'https://localix.ai/flowdown' },
        { label: 'flowschema', href: 'https://localix.ai/flowschema' },
        { label: 'flowapi', href: 'https://localix.ai/flowapi' },
        { label: 'Grammar', href: 'https://localix.ai/grammar' },
        { label: 'Privacy', href: 'https://localix.ai/privacy' },
        { label: 'X', href: 'https://x.com/localixai' },
      ],
    },
  },
  jsonLd: {
    '@type': 'SoftwareSourceCode',
    name: 'flowdown',
    description: DESCRIPTION,
    codeRepository: GITHUB,
    programmingLanguage: ['TypeScript', 'Rust'],
    license: 'https://opensource.org/licenses/MIT',
    author: { '@type': 'Organization', name: 'Localix Lab', url: 'https://localix.ai' },
  },
  indexnow: '11254c49281269eef603b4537b75fb4c',
  // Usage statistics: Google Analytics 4, only after a visitor's yes (the lab's one property).
  analytics: {
    ga4: 'G-Q8WCW7ZLDD',
    notice: 'We count visits with Google Analytics, only with your yes, to see which pages help.',
    privacy: 'https://localix.ai/privacy',
  },
  llms: '> flowdown is a lightweight, high-performance Markdown renderer for streaming AI replies, in React and the terminal: GitHub Markdown plus a dialect of steps, tabs, figures, callouts, sources, diagrams and math, drawn while the text streams.',
}

export default site
