/**
 * A long component read in pieces is the component one parse of it reads, node for node and place
 * for place, at every step of a stream; one that cannot be cut so is read whole.
 */
import { expect, test } from 'bun:test'
import { prefixes } from '../../test/chunks'
import { seeded, type Random } from '../../test/random'
import { mathSyntax } from '../core/math-syntax'
import { flowdownDialect } from '../core/remark-answer-blocks'
import { parse } from '../engine'
import type { Node } from '../engine/types'
import { createDocument } from '../document'
import { widgets } from './index'
import { COMPONENT_BLOCKS, createComponentReader } from './pieces'

const extensions = [flowdownDialect, mathSyntax, widgets()]
const read = (text: string): Node => parse(text, { extensions })

const WORDS = 'the cache request worker session token reply stream block parser layout'.split(' ')
const words = (r: Random, count = r.int(2, 9)) =>
  Array.from({ length: count }, () => r.pick(WORDS)).join(' ')

/** One block of what a component holds, as a model writes them, blank lines inside some. */
function block(r: Random): string {
  switch (r.int(0, 21)) {
    case 0:
      return `## ${words(r, 3)}`
    case 1:
      return `- ${words(r)}\n- ${words(r)}\n\n- ${words(r)}`
    case 2:
      return `1. ${words(r)}\n   ${words(r)}\n2. ${words(r)}`
    case 3:
      return `\`\`\`ts\nconst ${r.pick(WORDS)} = 1\n\n</card>\n\nlet x = 2\n\`\`\``
    case 4:
      return `$$\nx^${r.int(2, 9)}\n\n+ y\n$$`
    case 5:
      return `> ${words(r)}\n>\n> ${words(r)}`
    case 6:
      return `| a | b |\n| - | - |\n| ${r.pick(WORDS)} | {${r.int(1, 9)} + 1} |`
    case 7:
      return `<row>\n<col>\n${words(r)}\n\n${words(r)}\n</col>\n<col>\n${words(r)}\n</col>\n</row>`
    case 8:
      return `<metric label="${r.pick(WORDS)}" value={${r.int(1, 99)} * 2} />`
    case 9:
      return `{#each [1, 2, 3] as x}\n${words(r)} {x}\n\n${words(r)}\n{/each}`
    case 10:
      return `{#if ${r.int(0, 1)} > 0}\n${words(r)}\n\n{:else}\n${words(r)}\n{/if}`
    case 11:
      return `![${r.pick(WORDS)}](https://example.com/a.png)\n\n*${words(r, 3)}*`
    case 12:
      return `<div>\n${words(r)}\n\n${words(r)}\n</div>`
    case 13:
      return `<card size=sm>\n${words(r)}\n\n<badge color=green>${r.pick(WORDS)}</badge>\n</card>`
    case 14:
      return `    indented ${words(r, 2)}\n\n    more code`
    case 15:
      return `<!-- ${words(r, 2)}\n\n${words(r, 2)} -->`
    case 16:
      return `<slider bind="n" min=1 max={\n10\n} label="${r.pick(WORDS)}" />`
    case 17:
      return `${words(r)} [${r.pick(WORDS)}]{.blue} and $x$ with {n * 2}`
    case 18:
      return `<state n={${r.int(1, 9)}} />`
    case 19:
      return `${words(r)}\n${'='.repeat(r.int(3, 6))}`
    default:
      return `${words(r)} **${r.pick(WORDS)}** {n + ${r.int(1, 9)}}`
  }
}

/** A long component, now and then with what keeps it from being cut, or closed and followed. */
function component(seed: number): string {
  const r = seeded(seed)
  const blocks = Array.from({ length: r.int(COMPONENT_BLOCKS, COMPONENT_BLOCKS * 5) }, () =>
    block(r),
  )
  if (r.next() < 0.2) {
    const at = r.int(1, blocks.length - 1)
    blocks[at] = r.pick(['[a]: /u', 'see[^1]', '> [!NOTE]\n> a note', '  indented first'])
  }
  const indent = r.next() < 0.1 ? '  ' : ''
  const body = blocks.map((text) => text.replace(/^/gm, indent)).join('\n\n')
  const [open, name] = r.pick([
    ['<card>', 'card'],
    ['<card size=md>', 'card'],
    ['<col>', 'col'],
    ['<form onsubmit={send("x")}>', 'form'],
  ] as const)
  const close = `</${name}>`
  const tail = r.pick(['', `${close}\n`, `${close}\n\nAfter it.\n`, `${words(r)} ${close}\n`])
  return `${open}\n${body}\n${tail}`
}

test('a component read in pieces is the component one parse reads, at every step of a stream', () => {
  let cut = 0
  let steps = 0
  for (let seed = 1; seed <= 150; seed++) {
    const markdown = component(seed)
    const doc = createDocument()
    const reader = createComponentReader()
    for (const prefix of prefixes(markdown, seed % 2 ? 'token' : 'frame', seed)) {
      const { blocks, closer } = doc.update(prefix, { streaming: true, math: true })
      const last = blocks.at(-1)
      if (!last) continue
      const pieced = reader.read(last.source, closer, read, 'scope')
      steps++
      if (pieced === null) continue
      cut++
      expect(JSON.stringify(pieced), `seed ${seed}`).toBe(
        JSON.stringify(read(last.source + closer)),
      )
    }
  }
  // The pieces are what many steps of a long component are read as: not the steps before it is
  // long, nor a third of the components, which hold what keeps them whole or close early.
  expect(cut).toBeGreaterThan(steps / 8)
}, 60_000)

test('what keeps a component from being cut', () => {
  const paragraphs = (count: number) =>
    Array.from({ length: count }, (_, at) => `Paragraph ${at}.`).join('\n\n')
  const reader = () => createComponentReader()
  const long = `<card>\n${paragraphs(COMPONENT_BLOCKS + 2)}\n`
  // Long enough, and nothing in the way.
  expect(reader().read(long, '', read, 0)).not.toBeNull()
  // Short enough to read whole.
  expect(reader().read(`<card>\n${paragraphs(COMPONENT_BLOCKS)}\n`, '', read, 0)).toBeNull()
  // A definition, a footnote, a form, text beside the tag, an indented first line, not a component.
  for (const breaking of [
    `${long}[a]: /u\n`,
    `${long}see[^1]\n`,
    `${long}> [!NOTE]\n`,
    `<card> hi\n${paragraphs(20)}\n`,
    `<card>\n  ${paragraphs(20)}\n`,
    `Text.\n\n${paragraphs(20)}\n`,
    `<card />\n${paragraphs(20)}\n`,
  ])
    expect(reader().read(breaking, '', read, 0), JSON.stringify(breaking.slice(0, 30))).toBeNull()
})

test('a piece is read again only when its text, its place or its scope changed', () => {
  const asked: string[] = []
  const counted = (text: string) => {
    asked.push(text)
    return read(text)
  }
  const reader = createComponentReader()
  const lines = Array.from({ length: COMPONENT_BLOCKS * 3 }, (_, at) => `Paragraph ${at}.\n\n`)
  const text = (count: number) => `<card>\n${lines.slice(0, count).join('')}`
  reader.read(text(COMPONENT_BLOCKS * 2 + 1), '', counted, 'a')
  asked.length = 0
  reader.read(text(COMPONENT_BLOCKS * 2 + 2), '', counted, 'a')
  // Two complete pieces kept, the last one read again.
  expect(asked).toEqual([
    `<card>\n${lines.slice(COMPONENT_BLOCKS * 2, COMPONENT_BLOCKS * 2 + 2).join('')}`,
  ])
  asked.length = 0
  reader.read(text(COMPONENT_BLOCKS * 2 + 2), '', counted, 'b')
  expect(asked).toHaveLength(3)
})
