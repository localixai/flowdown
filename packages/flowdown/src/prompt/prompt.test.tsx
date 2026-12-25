import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { CRATE_PROMPT, cratePrompt } from '../../test/crate-prompt'
import { render } from '../../test/render'
import { answerFormatPrompt } from './index'

/** The examples the prompt shows, as a model reads them: each indented run under its rule. */
function examplesIn(prompt: string): string[] {
  const examples: string[] = []
  let current: string[] = []
  for (const line of [...prompt.split('\n'), '-']) {
    if (line.startsWith('  ') || (line === '' && current.length)) current.push(line.slice(2))
    else if (current.length) {
      examples.push(current.join('\n').trim())
      current = []
    }
  }
  return examples
}

test('docs/prompting.md says how long the prompt is', () => {
  const page = readFileSync(new URL('../../../../docs/prompting.md', import.meta.url), 'utf8')
  const said = (call: string) => page.split('\n').find((line) => line.startsWith(`| \`${call}\``))
  const length = (prompt: string) => `| ${prompt.length.toLocaleString('en-US')} `
  expect(said('answerFormatPrompt()')).toContain(length(answerFormatPrompt()))
  expect(said('answerFormatPrompt({ math: true, diagrams: true })')).toContain(
    length(answerFormatPrompt({ math: true, diagrams: true })),
  )
})

describe('the prompt teaches only what the page renders', () => {
  test('every example it shows renders as its form, with no marker left as text', () => {
    const examples = examplesIn(answerFormatPrompt())
    expect(examples.length).toBeGreaterThanOrEqual(4)
    for (const example of examples) {
      const html = render(example)
      expect(html).not.toContain('[!')
      expect(html).toMatch(/class="fd-(steps|tabs|stats|pros|cons|sides|verdict|details|sources)/)
    }
  })

  test('math and diagrams are taught only when the page turns them on, as <Markdown> does', () => {
    const plain = answerFormatPrompt()
    expect(plain).not.toContain('mermaid')
    expect(plain).not.toContain('$…$')
    const full = answerFormatPrompt({ math: true, diagrams: true })
    expect(full).toContain('```mermaid')
    expect(full).toContain('$…$')
  })

  test('pictures are taught only when the page draws them, as <Markdown pictures> does', () => {
    expect(answerFormatPrompt()).not.toContain('```svg')
    const taught = answerFormatPrompt({ pictures: true })
    expect(taught).toContain('```svg fence')
    expect(taught).toContain('currentColor')
    // The lines are added, never changed: the section without them is the same text.
    expect(taught.split('\n').filter((line) => !/svg|picture/i.test(line))).toEqual(
      answerFormatPrompt().split('\n'),
    )
  })
})

describe('the Rust crate teaches the same text', () => {
  test('crates/flowdown/src/prompt.md is what scripts/prompt.ts writes (bun run prompt)', () => {
    expect(readFileSync(CRATE_PROMPT, 'utf8')).toBe(cratePrompt())
  })
})
