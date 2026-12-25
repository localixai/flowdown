'use client'
/**
 * A document's blocks, as React draws them while a reply grows: each block remembered by its text,
 * the blocks in groups, and what stands from one token to the next handed to React as the very same
 * elements.
 */
import { Fragment, memo, useState, type ReactElement, type ReactNode } from 'react'
import {
  blockHasHtml,
  blockHasMath,
  blockHasRareEntity,
  createFinder,
  sameBlocks,
} from '../core/block-facts'
import type { MarkdownBlock } from '../core/blocks'
import type { Grown } from '../core/continues'
import { DIAGRAM_FENCE_LANGUAGE, PICTURE_FENCE_LANGUAGE } from '../dialect'
import { grownOf } from '../document/grown'
import { createListReader } from '../document/list'
import { createQuoteReader } from '../document/quote'
import { parse } from '../engine'
import type { Extension, References } from '../engine/types'
import { createKept } from '../render/tree'
import { GrowingFence } from './context'
import { draw, drawTree, type BlockOptions } from './draw'
import { createFenceMemory, GrowingCode, growingFence } from './growing-code'
import { hasPicture } from './pictures'
import { TableRows, tableRows } from './table-rows'

interface BlockProps {
  source: string
  /**
   * The line that closes the fence the reply ends inside, on the last block only: kept beside
   * the text, not joined to it, so a long fence is not copied on every token.
   */
  closer: string
  offset: number
  growing: boolean
  /** The anchors of the headings inside this block, by their offset in the document. */
  headingIds: ReadonlyMap<number, string> | null
  /** The same anchors as text: the memo compares this, since the map is new on every render. */
  headingKey: string
  /** The document's link definitions as this block asks them: another object when they changed. */
  refs: References | undefined
  options: BlockOptions
  /**
   * What the document checked of the source against its last block's (`grownOf`), on the last
   * block only. Not compared by the memo: it changes only with the source.
   */
  grown: Grown | null
}

/** Whether one of the page's extensions draws fences of this language its own way. */
const claimed = (extensions: readonly Extension[] | undefined, language: string): boolean =>
  extensions?.some((extension) => extension.fences?.[language] !== undefined) ?? false

/** How a block that may be a long list or quote starts: an item's marker, or a quote's `>`. */
const PIECED = /^ {0,3}(?:[-*+>]|\d)/

const Block = memo(
  function Block({
    source: open,
    closer,
    offset,
    growing,
    headingIds,
    headingKey,
    refs,
    options,
    grown,
  }: BlockProps) {
    // What the block keeps between its renders, in one place: a growing fence's last reading, the
    // readers of a long list or quote, and what they drew, for as long as it is drawn the same way.
    const [kept] = useState(() => ({
      memory: createFenceMemory(),
      lists: createListReader(),
      quotes: createQuoteReader(),
      held: options.extensions?.find((extension) => extension.reader)?.reader?.(),
      scope: { options, refs },
      offset,
      headingKey,
      drawn: createKept<ReactNode>(),
    }))
    if (kept.scope.options !== options || kept.scope.refs !== refs)
      Object.assign(kept, { scope: { options, refs }, drawn: createKept<ReactNode>() })
    if (kept.offset !== offset || kept.headingKey !== headingKey)
      Object.assign(kept, { offset, headingKey, drawn: createKept<ReactNode>() })
    const memory = kept.memory
    const fence = growing && !options.ownCode ? growingFence(open, closer, memory, grown) : null
    if (
      fence &&
      fence.language !== DIAGRAM_FENCE_LANGUAGE &&
      fence.language !== 'tree' &&
      // A `math` fence is a formula where the page typesets math, and code where it does not.
      !(fence.language === 'math' && options.extensions?.some((stage) => stage.name === 'math')) &&
      // A picture is read from its text as it grows: a box of its size until it is whole.
      !(fence.language === PICTURE_FENCE_LANGUAGE && options.pictures) &&
      // A fence an extension draws its own way is drawn so while it is written, told by
      // `GrowingFence` that it is not finished: a quiz shows its questions, inert, not its source.
      !(fence.language !== undefined && claimed(options.extensions, fence.language))
    )
      return <GrowingCode {...fence} grown={memory.checked ?? null} />
    const source = closer ? open + closer : open
    // A table that is the whole block is drawn row by row, unless the page reads tables itself
    // (its own elements or extensions see the table whole).
    const table = options.ownTable ? null : tableRows(source)
    if (table) return <TableRows {...table} options={options} refs={refs} />
    // A long list or quote is read a piece at a time: a token reads the last piece, not the block.
    // Only a block that opens as one is asked.
    const opens = PIECED.test(open) ? open.trimStart()[0] : undefined
    const parsed = (text: string) => parse(text, { extensions: options.extensions, refs })
    // A long component (`<card>` holding a reply) is read so too; only a page's extensions make one.
    const list =
      options.ownList && open.startsWith('<')
        ? (kept.held?.read(open, closer, parsed, kept.scope, grown) ?? null)
        : options.ownList || opens === undefined
          ? null
          : opens === '>'
            ? kept.quotes.read(open, closer, parsed, kept.scope, grown)
            : kept.lists.read(open, closer, parsed, kept.scope, grown)
    if (list)
      return (
        <GrowingFence.Provider value={growing}>
          {drawTree(list, offset, headingIds, options, kept.drawn)}
        </GrowingFence.Provider>
      )
    return (
      <GrowingFence.Provider value={growing}>
        {draw(source, offset, headingIds, options, refs)}
      </GrowingFence.Provider>
    )
  },
  (before, after) =>
    before.source === after.source &&
    before.closer === after.closer &&
    before.offset === after.offset &&
    before.growing === after.growing &&
    before.headingKey === after.headingKey &&
    before.refs === after.refs &&
    before.options === after.options,
)

/**
 * How many blocks a group holds. Small enough that the group a reply is growing in is cheap to
 * go through on every token, large enough that a long reply is few groups.
 */
const GROUP = 32

const headingKeyOf = (own: ReadonlyMap<number, string> | null | undefined): string =>
  own ? [...own].map(([at, id]) => `${at}:${id}`).join(';') : ''

interface BlockGroupProps {
  /** The document's blocks and anchors; the group draws the ones from `from` up to `to`. */
  blocks: readonly MarkdownBlock[]
  ids: ReadonlyArray<ReadonlyMap<number, string>> | null
  from: number
  to: number
  /** The closing line and the growing fence of the document's last block, when it is in here. */
  closer: string
  growing: boolean
  options: BlockOptions
}

/** Whether two drawings of a group are of the same run of places, drawn the same way. */
const sameFrame = (before: BlockGroupProps, after: BlockGroupProps): boolean =>
  before.from === after.from &&
  before.to === after.to &&
  before.closer === after.closer &&
  before.growing === after.growing &&
  before.options === after.options &&
  (before.ids === null) === (after.ids === null)

/** Whether a group would draw what it drew. */
function sameGroup(before: BlockGroupProps, after: BlockGroupProps): boolean {
  if (!sameFrame(before, after)) return false
  // From the end: in the group a reply is growing in, the block that changed is the last one.
  for (let index = after.to - 1; index >= after.from; index--) {
    const was = before.blocks[index]!
    const is = after.blocks[index]!
    // The splitter hands back a block that did not change as the same object.
    if (
      was !== is &&
      (was.source !== is.source || was.offset !== is.offset || was.refs !== is.refs)
    )
      return false
    if (after.ids) {
      const had = before.ids![index]
      const has = after.ids[index]
      // Most blocks have no heading: two empty maps are not spelled out to be compared.
      if (had !== has && ((had?.size ?? 0) > 0 || (has?.size ?? 0) > 0)) {
        if (headingKeyOf(had) !== headingKeyOf(has)) return false
      }
    }
  }
  return true
}

/** Draws a group's blocks, handing back for each one that stands the very element it was. */
function createGroupDrawer() {
  let made: Array<{ block: MarkdownBlock; props: BlockProps; element: ReactElement }> = []
  return ({ blocks, ids, from, to, closer, growing, options }: BlockGroupProps): ReactNode[] => {
    const kept = made
    made = []
    for (let index = from; index < to; index++) {
      const block = blocks[index]!
      const last = index === to - 1
      // A block gets only its own anchors, keyed by their text: a map may be new on every render,
      // and comparing it would redraw every block.
      const own = ids?.[index] ?? null
      const headingKey = headingKeyOf(own)
      const was = kept[index - from]
      if (
        was !== undefined &&
        was.block === block &&
        was.props.closer === (last ? closer : '') &&
        was.props.growing === (last && growing) &&
        was.props.headingKey === headingKey &&
        was.props.options === options
      ) {
        made.push(was)
        continue
      }
      const props: BlockProps = {
        source: block.source,
        closer: last ? closer : '',
        offset: block.offset,
        growing: last && growing,
        headingIds: own && own.size > 0 ? own : null,
        headingKey,
        refs: block.refs,
        options,
        grown: last ? grownOf(block) : null,
      }
      const element = (
        <Fragment key={index}>
          {/* One parse puts a line break between top-level blocks; so does this, so the text of
              the page (and a copy of it) is the same either way. */}
          {index > 0 ? '\n' : null}
          <Block {...props} />
        </Fragment>
      )
      made.push({ block, props, element })
    }
    return made.map(({ element }) => element)
  }
}

/**
 * The blocks at one run of places in the document. A block never moves to another group, so it
 * keeps what it holds (an open tab, a drawn diagram) for as long as it is there. While a reply
 * streams only its last group changes: React passes over each group above as one element, where
 * a flat list had it compare every block of the reply on every token. In the group that changes,
 * React goes past an element that is the very same object without asking what is in it.
 */
const BlockGroup = memo(function BlockGroup(props: BlockGroupProps) {
  const [drawer] = useState(createGroupDrawer)
  return drawer(props)
}, sameGroup)

/**
 * What a document drew last, kept between its renders: what of it stands is neither asked about nor
 * made again, so a token of a long reply costs the reply's end.
 */
export function createDrawing() {
  let blocks: readonly MarkdownBlock[] = []
  let before = blocks
  let same = 0
  let groups: Array<ReactElement<BlockGroupProps>> = []
  const finder = (has: (block: MarkdownBlock) => boolean) => {
    const find = createFinder(has)
    return () => find(blocks, before, same)
  }
  return {
    /** The blocks of this render: what is asked and drawn below is of them. */
    take(next: readonly MarkdownBlock[]): void {
      before = blocks
      blocks = next
      same = sameBlocks(before, next)
    },
    hasMath: finder(blockHasMath),
    hasHtml: finder(blockHasHtml),
    hasRareEntity: finder(blockHasRareEntity),
    hasPicture: finder(hasPicture),
    groupsOf(
      ids: BlockGroupProps['ids'],
      closer: string,
      growing: boolean,
      options: BlockOptions,
    ): ReactNode[] {
      const kept = groups
      groups = []
      for (let from = 0; from < blocks.length; from += GROUP) {
        const to = Math.min(from + GROUP, blocks.length)
        const last = to === blocks.length
        const props: BlockGroupProps = {
          blocks,
          ids,
          from,
          to,
          closer: last ? closer : '',
          growing: last && growing,
          options,
        }
        const was = kept[groups.length]
        // Of a group whose blocks are all the very same objects, only how it is drawn is asked.
        const stands =
          was !== undefined &&
          (to <= same && ids === null ? sameFrame : sameGroup)(was.props, props)
        groups.push(stands ? was : <BlockGroup key={from} {...props} />)
      }
      return groups
    },
  }
}
