/**
 * A fence in a quote or a list item, held to the engine: at every prefix of a stream the scan says
 * the text ends inside a fence exactly where one parse does, and the line it closes it with leaves
 * the same tree with nothing added.
 */
import { describe, expect, test } from 'bun:test'
import { createDocument } from '../document'
import { parse } from '../engine'
import type { Node } from '../engine/types'
import { prefixes } from '../../test/chunks'
import { seeded } from '../../test/random'
import { closingLine, createFenceScanner } from './fence-scan'
import { openFenceBody } from './heal'

const codes = (node: Node): string[] => [
  ...(node.type === 'code' ? [String(node.value)] : []),
  ...(node.children ?? []).flatMap(codes),
]

/** What a reader of the stream sees as code, at every character. */
const frames = (markdown: string): string[][] => {
  const doc = createDocument()
  return Array.from({ length: markdown.length }, (_, end) => {
    const { blocks, closer } = doc.update(markdown.slice(0, end + 1), { streaming: true })
    return blocks.flatMap((block, at) =>
      codes(parse(block.source + (at === blocks.length - 1 ? closer : ''))),
    )
  })
}

const CODE = [
  'if (a) {',
  '  echo $file && ls',
  '',
  '**kwargs',
  '<div className="a">',
  'a `b',
  'end',
]
const within = (opening: string, lead: string) =>
  [`${opening}\`\`\`sh`, ...CODE.map((line) => `${lead}${line}`.trimEnd()), `${lead}\`\`\``].join(
    '\n',
  )

describe('code in a container is drawn as code while it is written', () => {
  const cases: Record<string, string> = {
    'a quote': within('> ', '> '),
    'a quote in a quote': within('> > ', '> > '),
    'an item numbered 10': `10. Run\n\n${within('    ', '    ')}`,
    'a nested bullet': `- a\n  - b\n${within('    ', '    ')}`,
    'an item with the fence on its line': within('- ', '  '),
    'an item indented by four': `1. a\n\n${within('    ', '    ')}`.replace('1. a', '1.  a'),
    'a list in a quote': `> - a\n${within('>   ', '>   ')}`,
    'an item under a tab': `-\ta\n${within('\t', '\t')}`,
    'a footnote': `A[^1]\n\n[^1]: note\n\n${within('    ', '    ')}`,
  }
  for (const [name, markdown] of Object.entries(cases))
    test(name, () => {
      const final = `${CODE.join('\n')}\n`
      expect(codes(parse(markdown))).toEqual([final])
      for (const [at, drawn] of frames(markdown).entries()) {
        const code = drawn.join('\n---\n')
        // The closing run is code until it is whole, as it is at the top level.
        const shown = code.replace(/\n$/, '').replace(/(^|\n)`{1,2}$/, '')
        if (!final.startsWith(shown)) expect([markdown.slice(0, at + 1), code]).toEqual([])
      }
    })
})

test('a fence closed at four spaces is closed: the text after it is healed', () => {
  const text = '1. a\n   ```sh\n   x\n    ```\n\nnext **bo'
  expect(createFenceScanner()(text)).toBeNull()
  const { blocks, closer } = createDocument().update(text, { streaming: true })
  expect([blocks.at(-1)?.source, closer]).toEqual(['next **bo**', ''])
})

test('what ends a container ends the fence in it', () => {
  for (const text of ['> ```\n> a\nb', '- ```\n  a\nb', '- ```\n  a\n- b', '> ```\n> a\n\n'])
    expect(createFenceScanner()(text)).toBeNull()
  for (const text of ['> a\nlazy\n> ```\n> x', '- ```\n  a\n\n  b', '-\n  ```\n  a'])
    expect(createFenceScanner()(text)).not.toBeNull()
  // Four spaces under no item are code already, or the rest of a paragraph.
  for (const text of ['a\n    ```\n    b', '-\n\n  a\n\n      ```\n', 'a\n2. ```\nb'])
    expect(createFenceScanner()(text)).toBeNull()
})

test('the body of an open fence is its code, without what holds it', () => {
  expect(openFenceBody('> ```mermaid\n> flowchart LR\n>   A --> B')).toBe('flowchart LR\n  A --> B')
  expect(openFenceBody('10. a\n    ```go\n    x\n\n    \ty')).toBe('x\n\n\ty')
  expect(openFenceBody('  ```\n  a\n b\n   c')).toBe('a\nb\n c')
})

test('a line of a thousand marks is read to the depth the engine reads', () => {
  for (const mark of ['>', '- ', '> - '])
    expect(createFenceScanner()(`${mark.repeat(20_000)}\n\`\`\`\na`)?.marker).toBe('```')
})

/** The last block of a tree, down to its leaf. */
const leaf = (node: Node): Node => {
  const last = node.children?.at(-1)
  return last && node.type !== 'paragraph' && node.type !== 'heading' ? leaf(last) : node
}

/** Whether one parse of `text`, whose last leaf is `last`, leaves a fence open at its end. */
const endsInFence = (text: string, last: Node): boolean => {
  if (last.type !== 'code') return false
  const own = text.slice(last.position?.start.offset)
  const run = /^(?:`{3,}(?![^\n]*`)|~{3,})/.exec(own)?.[0]
  // Indented code holds its first line; a fence does not.
  if (run === undefined || String(last.value).trimStart().startsWith(run)) return false
  const lines = own.split('\n')
  // After a line break the parser has read no line that could end the fence's container.
  return lines.length === 1 || !/^[ \t>]*(?:`{3,}|~{3,})?[ \t]*$/.test(lines.at(-1)!)
}

const bare = (code: string) => code.replace(/\n[ \t]*$/, '')

test('the scan and the parser agree at every step, on nested text of every shape', () => {
  const PARTS = ['> ', '>', '- ', '-', '1. ', '10. ', '2) ', '  ', '    ', ' ', '\t', '-     ']
  const REST = [
    'a',
    'b c',
    '',
    '```',
    '```js',
    '~~~',
    '````',
    '# h',
    '---',
    '===',
    '```x```',
    '* * *',
  ]
  let inside = 0
  for (let seed = 1; seed <= 4_000; seed++) {
    const r = seeded(seed)
    const lines = Array.from(
      { length: r.int(2, 9) },
      () => Array.from({ length: r.int(0, 3) }, () => r.pick(PARTS)).join('') + r.pick(REST),
    )
    const scan = createFenceScanner()
    const markdown = lines.join('\n')
    for (const text of prefixes(markdown, 'token', seed)) {
      const fence = scan(text)
      const tree = parse(text)
      if (fence === null) {
        if (endsInFence(text, leaf(tree))) expect([seed, text]).toEqual([])
        continue
      }
      inside++
      const closing = closingLine(text, fence)
      const closed = codes(parse(text + closing))
      // The line being written may be only the start of what holds the fence: it adds no code.
      const above = text.slice(0, text.lastIndexOf('\n') + 1)
      const written = codes(closing.startsWith('\n') ? tree : parse(above))
      if (closed.map(bare).join('\0') !== written.map(bare).join('\0'))
        expect([seed, text, closing, closed]).toEqual([written])
      // The fence is closed by it: what follows is no code.
      expect(codes(parse(`${text}${closing}\n\nq`))).toEqual(closed)
    }
  }
  expect(inside).toBeGreaterThan(1_000)
})
