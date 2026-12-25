/**
 * What a streamed reply keeps in memory: its blocks, and not the reply as it was at each token. A
 * slice of a text holds the whole of it, so a block cut from a reply that grows by `+=` would keep
 * one old reply alive for as long as the page shows it. Texts cut from one finished string share it
 * and show none of this, so the reply here is grown the way a host grows it.
 */
import { heapStats } from 'bun:jsc'
import { expect, test } from 'bun:test'
import { createDocument } from '.'

const kept = (): number => {
  Bun.gc(true)
  const { heapSize, extraMemorySize } = heapStats()
  return heapSize + extraMemorySize
}

test('a long reply streamed in small steps keeps its own size, not one reply a block', () => {
  const paragraph = 'words of a paragraph in a reply that goes on for a while. '.repeat(2)
  const code = '```ts\nconst a = "some code of a line"\n```'
  const reply = Array.from({ length: 700 }, (_, at) => (at % 7 ? `${at} ${paragraph}` : code))
  const full = reply.join('\n\n')
  const before = kept()
  const doc = createDocument({ refs: true })
  let text = ''
  let state = doc.update(text, { streaming: true })
  for (let at = 0; at < full.length; at += 20) {
    text += full.slice(at, at + 20)
    state = doc.update(text, { streaming: true, math: true })
  }
  const grown = kept() - before
  expect(state.blocks).toHaveLength(700)
  // The reply is 77 KB. Kept by every block it was 64 MB; what the blocks need is about two.
  expect(grown).toBeLessThan(8_000_000)
}, 30_000)
