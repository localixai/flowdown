/**
 * Exam (protected). Prompts the host chooses (`src/widgets/CONTRACT.md`, "Prompt sections"): the
 * widgets prompt teaches only the sections chosen, the parser of the same choice reads exactly
 * what its prompt teaches, every tag a prompt shows draws, and the dialect's prompt and the
 * widgets' compose into one with nothing twice.
 */
import { describe, expect, test } from 'bun:test'
import { composePrompt, SECTIONS, W, type Section } from '../../test/exam/contract'
import { drawPage, pageLeaks } from '../../test/exam/draw'
import { parse, type Node } from '../engine'
import { answerFormatPrompt } from '../prompt'
import { PRIMITIVES, type Catalog } from '../widgets'

/** A marker only its own section's prompt writes. */
const OWN: Partial<Record<Section, string>> = {
  colors: '{.',
  layout: '<grid',
  figures: '<chart',
  input: '<slider',
  forms: '<radio-group',
  state: '<state',
  logic: '{#',
  actions: 'toggle(',
}

const prompt = (sections?: readonly Section[], own: Catalog = {}) =>
  W.widgetPrompt(own, sections ? { sections } : {})

/** Whether the parser reads `name` as a component when written as a model writes it. */
function reads(sections: readonly Section[], name: string): boolean {
  const spec = PRIMITIVES[name]!
  const text = spec.empty ? `<${name} />` : `<${name}>x</${name}>`
  const written = spec.kind === 'inline' ? `A ${text} b.\n` : `${text}\n`
  let found = false
  const walk = (node: Node) => {
    const component = node.data?.component as { name?: string } | undefined
    if (node.type === 'component' && component?.name === name) found = true
    for (const child of node.children ?? []) walk(child)
  }
  walk(parse(written, { extensions: [W.widgets({ sections })] }))
  return found
}

/** The tags of the primitives a prompt shows. */
const taught = (text: string): string[] =>
  Object.keys(PRIMITIVES).filter((name) =>
    new RegExp(`<${name.replace(/-/g, '\\-')}(?=[\\s/>])`).test(text),
  )

/** What a prompt shows as code: its code spans and fences, as Markdown reads them. */
function shownCode(text: string): string[] {
  const out: string[] = []
  const walk = (node: Node) => {
    if (node.type === 'inlineCode' || node.type === 'code') out.push(node.value ?? '')
    for (const child of node.children ?? []) walk(child)
  }
  walk(parse(text))
  return out
}

describe('prompts', () => {
  test('prompts: the sections are named, in order', () => {
    expect([...W.WIDGET_SECTIONS]).toEqual([...SECTIONS])
  })

  for (const section of SECTIONS)
    test(`prompts: the section ${section} alone teaches its own forms and no other's`, () => {
      const text = prompt([section])
      const own = OWN[section]
      if (own !== undefined) expect(text).toContain(own)
      for (const [other, marker] of Object.entries(OWN))
        if (other !== section) expect(text, `${section} shows ${marker}`).not.toContain(marker)
      expect(text.length).toBeLessThan(prompt().length * 0.6)
    })

  test('prompts: with no sections chosen, every section is taught', () => {
    const text = prompt()
    for (const marker of Object.values(OWN)) expect(text).toContain(marker)
    expect(prompt([...SECTIONS])).toBe(text)
  })

  for (const section of SECTIONS)
    test(`prompts: the section ${section} reads exactly the tags its prompt teaches`, () => {
      const shown = taught(prompt([section]))
      const read = Object.keys(PRIMITIVES).filter((name) => reads([section], name))
      expect(read).toEqual(shown)
      expect(read.length).toBeLessThan(Object.keys(PRIMITIVES).length)
    })

  test('prompts: the named primitives belong to their sections', () => {
    expect(reads(['layout'], 'card')).toBe(true)
    expect(reads(['figures'], 'metric')).toBe(true)
    expect(reads(['input'], 'slider')).toBe(true)
    expect(reads(['input'], 'button')).toBe(true)
    for (const name of ['form', 'radio-group', 'radio', 'checkbox'])
      expect(reads(['forms'], name)).toBe(true)
    expect(reads(['state'], 'state')).toBe(true)
    expect(reads(['state'], 'let')).toBe(true)
    expect(reads(['colors'], 'card')).toBe(false)
    expect(reads(['figures'], 'slider')).toBe(false)
  })

  test('prompts: colours and logic are read only when chosen', () => {
    const outline = (sections: readonly Section[]) =>
      JSON.stringify(
        parse('A [word]{.blue} b.\n\n{#if a}\nYes.\n{/if}\n', {
          extensions: [W.widgets({ sections })],
        }),
      )
    const without = outline(['layout'])
    expect(without).not.toContain('"span"')
    expect(without).not.toContain('"logic"')
    const withThem = outline(['layout', 'colors', 'logic'])
    expect(withThem).toContain('"span"')
    expect(withThem).toContain('"logic"')
  })

  test("prompts: a page's own widgets are taught and read whatever the sections", () => {
    const own: Catalog = {
      'price-tag': {
        kind: 'block',
        description: 'A price with its currency.',
        attributes: { amount: { type: 'number', required: true } },
        example: '<price-tag amount={12} />',
        empty: true,
      },
    }
    const extension = W.widgets({ catalog: own, sections: ['colors'] })
    expect(extension.prompt()).toContain('<price-tag')
    expect(extension.prompt()).not.toContain('<card')
    const tree = JSON.stringify(parse('<price-tag amount={12} />\n', { extensions: [extension] }))
    expect(tree).toContain('"price-tag"')
    expect(tree).toContain('"component"')
  })

  test("prompts: the extension's prompt is widgetPrompt of its own choice", () => {
    const own: Catalog = { tip: { kind: 'inline', description: 'A short tip.' } }
    for (const sections of [['layout', 'input'], ['colors'], [...SECTIONS]] as Section[][])
      expect(W.widgets({ catalog: own, sections }).prompt()).toBe(prompt(sections, own))
    expect(W.widgets({ catalog: own }).prompt()).toBe(prompt(undefined, own))
    expect(prompt(['colors'], own)).not.toBe(prompt(undefined, own))
  })

  test('prompts: every tag the full prompt shows is read as its component and drawn', () => {
    const text = prompt()
    const snippets = shownCode(text).filter((code) => /^<[a-z]/.test(code))
    expect(snippets.length).toBeGreaterThanOrEqual(15)
    const extension = W.widgets()
    const problems: string[] = []
    for (const snippet of snippets) {
      const name = /^<([a-z][a-z0-9-]*)/.exec(snippet)![1]!
      if (!Object.hasOwn(PRIMITIVES, name)) {
        problems.push(`${snippet}: <${name}> is not a component`)
        continue
      }
      const tree = parse(`${snippet}\n`, { extensions: [extension] })
      const first = (node: Node): Node | undefined =>
        node.type === 'component' ? node : (node.children ?? []).map(first).find(Boolean)
      const component = first(tree)?.data?.component as { name?: string } | undefined
      if (component?.name !== name) problems.push(`${snippet}: not read as <${name}>`)
      const markup = drawPage(`${snippet}\n`, { extensions: [extension] })
      const leaked = pageLeaks(markup)
      if (leaked.length > 0) problems.push(`${snippet}: shows ${leaked.join(' ')}`)
    }
    expect(problems).toEqual([])
  })

  test('prompts: composePrompt joins the parts with no line twice', () => {
    const answer = answerFormatPrompt()
    const widgets = W.widgets().prompt()
    const composed = composePrompt(answer, widgets)
    const lines = composed.split('\n').filter((line) => line.trim() !== '')
    const twice = lines.filter((line, index) => lines.indexOf(line) !== index)
    expect(twice).toEqual([])
    for (const part of [answer, widgets])
      for (const line of part.split('\n')) if (line.trim()) expect(composed).toContain(line)
  })

  test('prompts: the dialect and the widgets composed say "GitHub Markdown" once', () => {
    const composed = composePrompt(answerFormatPrompt(), W.widgets().prompt())
    expect(composed.match(/GitHub Markdown/g)?.length).toBe(1)
    expect(W.widgets().prompt()).toContain('GitHub Markdown')
    expect(answerFormatPrompt()).toContain('GitHub Markdown')
  })

  test('prompts: every part of composePrompt is optional', () => {
    const answer = answerFormatPrompt()
    const widgets = W.widgets({ sections: ['colors'] }).prompt()
    expect(composePrompt()).toBe('')
    expect(composePrompt(answer)).toBe(answer.trim())
    expect(composePrompt(undefined, widgets, false, null, '')).toBe(widgets.trim())
    const both = composePrompt(answer, widgets)
    expect(both.indexOf(answer.split('\n')[0]!)).toBeLessThan(both.indexOf(widgets.split('\n')[0]!))
  })
})
