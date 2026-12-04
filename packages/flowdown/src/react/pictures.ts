/**
 * Pictures in `<Markdown pictures>`: the entry that draws them (`@localix-ai/flowdown/pictures`)
 * is fetched the first time a document holds a ```svg fence, as the HTML stage is for raw HTML, so
 * a page with no picture never loads it.
 *
 * Whether a block holds such a fence is worked out once per block, as `core/block-facts.ts` does
 * for math and HTML, but kept here: the document layer is shared with the terminal's entry, which
 * draws no picture and must not carry the check.
 */
import { isFenceBlock, type MarkdownBlock } from '../core/blocks'

/** The pictures entry, fetched as a chunk of its own. */
export const loadPictures = () => import('../pictures/index').then((module) => module.pictures)

/** A fence whose language is `svg`. */
const PICTURE_FENCE = /(?:^|\n) {0,3}(?:`{3,}|~{3,})[ \t]*svg(?:[ \t]|\n|$)/

const facts = new WeakMap<MarkdownBlock, boolean>()

/** Whether a block holds a ```svg fence; of a fenced block only the opening line is read. */
const hasPicture = (block: MarkdownBlock): boolean => {
  let has = facts.get(block)
  if (has === undefined) {
    has = PICTURE_FENCE.test(isFenceBlock(block) ? block.source.slice(0, 40) : block.source)
    facts.set(block, has)
  }
  return has
}

/** Whether any block holds a ```svg fence: the entry is fetched only then. */
export const usesPictures = (blocks: readonly MarkdownBlock[]): boolean => blocks.some(hasPicture)
