/**
 * What a renderer needs to know about each block, worked out once per block.
 *
 * The splitter hands back the blocks that did not change as the same objects, so anything
 * computed from a block's text can be kept beside it: on the next token only the reply's end is
 * scanned again. Each answer is the one a scan of the whole document gives, because every
 * construct these scans look for lies inside one top-level block (footnotes, which resolve across
 * blocks, keep a document whole; link definitions are handed to each block, `document/references`).
 */
import { hasRareEntity } from '../engine/entities'
import { isFenceBlock, type MarkdownBlock } from './blocks'
import { escapeLiteralDollars } from './dollars'
import { headingBases } from './headings'
import { hasHtmlSyntax, hasMathSyntax } from './syntax'

/** How many blocks from the first are the very same objects in both: what was made of them stands. */
export const sameBlocks = (
  before: readonly MarkdownBlock[],
  blocks: readonly MarkdownBlock[],
): number => {
  const shared = Math.min(before.length, blocks.length)
  let at = 0
  while (at < shared && before[at] === blocks[at]) at += 1
  return at
}

function remembered<T>(compute: (block: MarkdownBlock) => T) {
  const cache = new WeakMap<MarkdownBlock, T>()
  return (block: MarkdownBlock): T => {
    if (cache.has(block)) return cache.get(block) as T
    const value = compute(block)
    cache.set(block, value)
    return value
  }
}

/** A fence whose language is `math`: a display formula, as GitHub writes one. */
const MATH_FENCE = /(?:^|\n) {0,3}(?:`{3,}|~{3,})[ \t]*math[ \t]*(?:\n|$)/

/**
 * Whether the block has a formula. A block that is one fenced code block has no prose to look in
 * (only its opening line says whether it is a formula): a long fence that is still streaming is
 * not scanned again on every token.
 */
export const blockHasMath = /* @__PURE__ */ remembered((block) =>
  isFenceBlock(block)
    ? MATH_FENCE.test(block.source.slice(0, 40))
    : hasMathSyntax(block.source) || MATH_FENCE.test(block.source),
)

/** Whether the block names a character reference outside the common ones (`&nrarr;`). */
export const blockHasRareEntity = /* @__PURE__ */ remembered(
  (block) => !isFenceBlock(block) && block.source.includes('&') && hasRareEntity(block.source),
)

/** Whether the block has raw HTML in its prose. */
export const blockHasHtml = /* @__PURE__ */ remembered(
  (block) => !isFenceBlock(block) && hasHtmlSyntax(block.source),
)

/**
 * The block with its literal dollars escaped (`$5`), for a page that typesets `$…$`. The same
 * block always gives back the same object, so a memoized renderer still skips it.
 */
const escapedBlock = /* @__PURE__ */ remembered((block): MarkdownBlock => {
  if (isFenceBlock(block)) return block
  const source = escapeLiteralDollars(block.source)
  return source === block.source ? block : { ...block, source }
})

/** The blocks of a growing document escaped so, asked of the ones that are new alone. */
export function createEscaper(): (blocks: readonly MarkdownBlock[]) => MarkdownBlock[] {
  let before: readonly MarkdownBlock[] = []
  let escaped: MarkdownBlock[] = []
  return (blocks) => {
    const same = sameBlocks(before, blocks)
    escaped = escaped.slice(0, same)
    for (const block of blocks.slice(same)) escaped.push(escapedBlock(block))
    before = blocks
    return escaped
  }
}

/**
 * Whether any of a growing document's blocks `has` something, asked on every token: the blocks that
 * are the ones of the last asking are not asked again, so a long reply costs its end.
 */
export function createFinder(has: (block: MarkdownBlock) => boolean) {
  let asked: readonly MarkdownBlock[] = []
  /** The first block that has it, or -1. */
  let first = -1
  /** `same`: how many of `blocks` are those of `before` (`sameBlocks`). */
  return (
    blocks: readonly MarkdownBlock[],
    before: readonly MarkdownBlock[],
    same: number,
  ): boolean => {
    const known = asked === before ? same : 0
    asked = blocks
    if (first === -1 || first >= known) {
      first = -1
      for (let at = known; at < blocks.length && first === -1; at += 1)
        if (has(blocks[at]!)) first = at
    }
    return first !== -1
  }
}

/** The headings in a block: where each starts in it, and the text its id is made from. */
const blockHeadings = /* @__PURE__ */ remembered((block) =>
  !isFenceBlock(block) && (block.source.includes('#') || /\n *(=+|-+) *(\n|$)/.test(block.source))
    ? headingBases(block.source)
    : [],
)

/** A heading's id by where it starts in the document: what one block is handed. */
type HeadingIds = ReadonlyMap<number, string>
const NO_HEADINGS: HeadingIds = new Map()

/**
 * Every heading's id across the blocks of a growing document, keyed by where it starts in it,
 * numbered in document order (the second `## Setup` is `setup-1`) just as one parse of the whole
 * would. Returned per block, so a block is handed only its own anchors; the blocks above the first
 * that changed keep the very maps they had.
 */
export function createHeadingIds(): (blocks: readonly MarkdownBlock[]) => readonly HeadingIds[] {
  const used = new Set<string>()
  let before: readonly MarkdownBlock[] = []
  let ids: readonly HeadingIds[] = []
  return (blocks) => {
    const same = sameBlocks(before, blocks)
    for (const gone of ids.slice(same)) for (const id of gone.values()) used.delete(id)
    const next = ids.slice(0, same)
    for (const block of blocks.slice(same)) {
      const headings = blockHeadings(block)
      const own = headings.length === 0 ? NO_HEADINGS : new Map<number, string>()
      for (const { offset, base } of headings) {
        let id = base
        let suffix = 1
        while (used.has(id)) id = `${base}-${suffix++}`
        used.add(id)
        ;(own as Map<number, string>).set(block.offset + offset, id)
      }
      next.push(own)
    }
    before = blocks
    ids = next
    return next
  }
}
