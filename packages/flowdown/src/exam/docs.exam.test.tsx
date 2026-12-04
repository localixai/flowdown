/**
 * Exam (protected). The documentation of Generative Markdown: a page of `docs/` the site lists,
 * in English, its Markdown examples drawn without a tag showing; the README and a changeset tell
 * of it.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { catalogOf, drawPage, drawTerminal, leaks, pageLeaks } from '../../test/exam/draw'
import { parse, type Node } from '../engine'
import { widgets } from '../widgets'

const repo = join(import.meta.dir, '..', '..', '..', '..')
const page = join(repo, 'docs', 'widgets.md')
const read = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const CYRILLIC = /[Ѐ-ӿ]/

/** The page's fences of Markdown that write widgets. */
function examples(text: string): string[] {
  const out: string[] = []
  const walk = (node: Node) => {
    if (node.type === 'code' && /^(md|markdown)$/.test(node.lang ?? '')) out.push(node.value ?? '')
    for (const child of node.children ?? []) walk(child)
  }
  walk(parse(text.replace(/^---\n[\s\S]*?\n---\n/, '')))
  return out.filter((code) => /<[a-z]|\{#|\]\{\./.test(code))
}

describe('docs', () => {
  test('docs: docs/widgets.md is a page with a title and a description', () => {
    const text = read(page)
    expect(text).toMatch(/^---\ntitle: .+\ndescription:/)
    const body = text.replace(/^---\n[\s\S]*?\n---\n/, '')
    expect(body.match(/^# /gm)?.length).toBe(1)
    expect(body).toMatch(/^# .+\n\n\S/)
  })

  test("docs: the page is in the site's menu", () => {
    const nav = read(join(repo, 'site', 'content', 'docs', 'nav.ts'))
    expect(nav.match(/'widgets'/g)?.length).toBe(1)
  })

  test('docs: every Markdown example on the page parses and draws, on a page and in a terminal', () => {
    const found = examples(read(page))
    expect(found.length).toBeGreaterThanOrEqual(5)
    const problems: string[] = []
    for (const example of found) {
      const extensions = [widgets({ catalog: catalogOf(example) })]
      const markup = drawPage(example, { extensions })
      if (!markup.includes('fd-ui') && !markup.includes('fd-color'))
        problems.push(`draws no widget: ${example.slice(0, 80)}`)
      const shown = [...pageLeaks(markup), ...leaks(drawTerminal(example, { extensions }).text)]
      if (shown.length > 0) problems.push(`shows ${shown.join(' ')}: ${example.slice(0, 80)}`)
    }
    expect(problems).toEqual([])
  })

  test('docs: the page teaches the host contract and the prompt', () => {
    const text = read(page)
    for (const name of [
      'WidgetsProvider',
      'createWidgetTerminal',
      'onEvent',
      'policy',
      'reply',
      'widgetPrompt',
      'sections',
      'composePrompt',
      '{#each',
      '{#if',
      '<state',
      '<let',
      'send(',
      'app.',
    ])
      expect(text, name).toContain(name)
  })

  test('docs: the page is in English', () => {
    const text = read(page)
    expect(text.length).toBeGreaterThan(2000)
    expect(CYRILLIC.test(text)).toBe(false)
  })

  test('docs: the README tells of Generative Markdown', () => {
    const readme = read(join(repo, 'README.md'))
    expect(readme.includes('Generative Markdown'), 'names Generative Markdown').toBe(true)
    expect(readme.includes('@localix-ai/flowdown/widgets'), 'names the entry').toBe(true)
    expect(/docs\/widgets\.md|\/docs\/widgets/.test(readme), 'links the page').toBe(true)
  })

  // A changeset before the release; once `changeset version` has taken it, the changelog's
  // minor or major version that it became (owner, 2026-12-04).
  test('docs: a changeset announces Generative Markdown', () => {
    const folder = join(repo, '.changeset')
    const notes = readdirSync(folder)
      .filter((name) => name.endsWith('.md') && name !== 'README.md')
      .map((name) => readFileSync(join(folder, name), 'utf8'))
    const pending = notes.some(
      (note) =>
        /['"]@localix-ai\/flowdown['"]\s*:\s*(minor|major)/.test(note) &&
        /Generative Markdown|widgets/i.test(note),
    )
    const changelog = read(join(repo, 'packages', 'flowdown', 'CHANGELOG.md'))
    const released = changelog
      .split(/^## /m)
      .some((part) => /^\d+\.\d+\.0\n[\s\S]*### Minor Changes[\s\S]*Generative Markdown/.test(part))
    expect(pending || released).toBe(true)
  })
})
