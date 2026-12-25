/**
 * A whole document as plain elements (`vnode.ts`): what `<Markdown>` draws with React, for the
 * targets that have no framework. The HTML text of one (`@localix-ai/flowdown/static`) and the page kept
 * up to date from one (`@localix-ai/flowdown/dom`) are both made here, so they hold the same elements.
 */
import { parseFileTree, type TreeRow } from '../core/file-tree-parse'
import { flowdownDialect } from '../core/remark-answer-blocks'
import { DIAGRAM_FENCE_LANGUAGE, PICTURE_FENCE_LANGUAGE } from '../dialect'
import { blockHasHtml, blockHasMath, createFinder, sameBlocks } from '../core/block-facts'
import type { Grown } from '../core/continues'
import { createDocument, grownOf, type MarkdownBlock } from '../document'
import {
  createCutter,
  createFenceMemory,
  createLineColourer,
  growingFence,
} from '../document/fence'
import { createListReader } from '../document/list'
import { createQuoteReader } from '../document/quote'
import { TABLE_ROWS, tableRows } from '../document/table'
import { readsComponents } from '../engine/component'
import { parse } from '../engine'
import type { Extension, Node, References } from '../engine/types'
import { defaultUrlTransform, type UrlTransform } from '../engine/url'
import type { Factory, Props } from './factory'
import { mergeLabels, type LabelOverrides, type MarkdownLabels } from './labels'
import { createKept, createRenderer, tableDirection, type Kept } from './tree'
import * as views from './views'
import { expand, vnode, type Drawn, type DrawnElement, type VComponent, type VNode } from './vnode'

/** Your own elements for any tag (`a`, `img`, `pre`, `table`, …) or the dialect's. */
export type ViewComponents = Record<string, VComponent | undefined>

export interface ViewOptions {
  components?: ViewComponents
  /** Your own drawing of a ```mermaid fence; `growing` while the fence is still being written. */
  diagram?: (source: string, growing: boolean) => VNode
  /** Your own drawing of a ```tree fence. */
  tree?: (source: string) => VNode
  /**
   * Draw ```svg fences as pictures: `pictures` from `@localix-ai/flowdown/pictures`. Without it
   * they show as code.
   */
  pictures?: Pictures | null
  /** Your own syntax, after the dialect's (`Extension`). */
  extensions?: Extension[]
  /** Give headings ids (`setup`, `setup-1`) to link to. */
  headingIds?: boolean
  /** Raw HTML in the text, parsed and sanitized: `@localix-ai/flowdown/html`. Without it the tags are left out. */
  html?: Extension | null
  /** Typeset `$…$`: `@localix-ai/flowdown/math`. */
  math?: Extension | null
  /** Highlight fenced code: `@localix-ai/flowdown/highlight`, or your own. */
  highlight?: views.Highlighter | null
  /** The words the renderer adds (callout names, button labels), for a page in another language. */
  labels?: LabelOverrides
  /** Rewrite or refuse a link or image URL; by default only safe protocols are kept. */
  urlTransform?: UrlTransform | null
  className?: string
  /** Leaves the `flowdown` class off the root element, so the package's stylesheet does not apply. */
  unstyled?: boolean
  /** The caret after streaming text; on by default while streaming. */
  caret?: boolean
  /**
   * What the ids of a `[!TABS]` form's tabs and panels start with. Two documents on one page need
   * two prefixes; `@localix-ai/flowdown/dom` gives each of its own.
   */
  idPrefix?: string
  /** The page the view is drawn on: with one, its tabs, trees and buttons answer the reader. */
  host?: ViewHost
}

/**
 * What draws a ```svg fence as a picture, for any target: `pictures` from
 * `@localix-ai/flowdown/pictures`, an entry of its own so a page that draws none does not carry it.
 */
export interface Pictures {
  /** The figure for a fence's text, or undefined when the text is no picture: it stays code. */
  draw<E, C>(f: Factory<E, C>, source: string): E | undefined
}

/**
 * What makes a view alive. A view drawn as HTML text has none, and its tabs, file trees and code
 * buttons are drawn and nothing more; given one, they carry listeners (`onClick`, `onKeyDown`)
 * that change what the view shows and ask the host to draw it again.
 */
export interface ViewHost {
  /** Something the reader did changed what the document shows: draw it again, now. */
  redraw(): void
  /** Put `text` on the clipboard; resolves whether it got there. */
  copy(text: string): Promise<boolean>
  /** Save `text` as a file named after its fence's title, or its language. */
  download(text: string, title: string | undefined, language: string | undefined): void
  /**
   * The box of a table or the `<pre>` of a code block, each time it is drawn: a host that can
   * measure makes a wide one a Tab stop.
   */
  table?(box: unknown): void
}

/** What a listener is given, as far as the view reads it. */
interface KeyPress {
  key: string
  preventDefault(): void
  stopPropagation(): void
}

/** How long "Copied" stays before the button reads "Copy" again. */
const COPIED_MS = 1_600

const focusOn = (element: unknown): void =>
  (element as { focus?: () => void } | undefined)?.focus?.()

export interface View {
  /**
   * The document's root element for `text`; `streaming` while the reply is still arriving. What
   * a block drew is kept: a block that did not change gives the very same elements again, so a
   * target that compares by identity leaves them alone.
   */
  render(text: string, streaming?: boolean): DrawnElement
  /** Stops what a reader's action left running (a "Copied" that has yet to go back to "Copy"). */
  dispose(): void
}

const draw = createRenderer(vnode)

const NOTHING: VComponent = () => []
const CHILDREN: VComponent = (_props, children) => children

const headingKeyOf = (own: ReadonlyMap<number, string> | null): string =>
  own ? [...own].map(([at, id]) => `${at}:${id}`).join(';') : ''

/** What a block drew, and what it was drawn with. */
interface DrawnBlock {
  stages: string
  closer: string
  growing: boolean
  offset: number
  headingKey: string
  nodes: Drawn[]
}

export function createView(options: ViewOptions = {}): View {
  const labels: MarkdownLabels = mergeLabels(options.labels)
  const highlight = options.highlight ?? null
  const own = options.components
  // What the document is read with. Math and raw HTML are passes a document without either does
  // not pay for, exactly as `<Markdown>` leaves them out: set for each `render`.
  let extensions: Extension[] = [flowdownDialect]
  /** The lists made so far, by their stages: the parser makes a list ready once, by the list. */
  const extensionsOf = new Map<string, Extension[]>()
  let math: Extension | null = null
  /** Which of those passes this render has: what a kept drawing was made with is compared to it. */
  let stages = ''
  const urlTransform = options.urlTransform ?? defaultUrlTransform
  const ownCode = Boolean(own?.pre || own?.code)
  const ownTable = Boolean(
    own?.table || own?.thead || own?.tbody || (options.extensions?.length ?? 0) > 0,
  )
  const ownList = (options.extensions?.length ?? 0) > 0
  const prefix = options.idPrefix ?? 'fd-'
  const { diagram: pageDiagram, tree: pageTree } = options

  /** Where the block being drawn starts in the document, and whether it is the fence still growing. */
  let offset = 0
  let growing = false
  /** The document's link definitions as the block being drawn asks them. */
  let refs: References | undefined

  const host = options.host ?? null
  /** Blocks, by where they start, that a reader's action changed: drawn again at the next render. */
  const stale = new Set<number>()
  /** How many live parts with no place of their own the block being drawn has made. */
  let serial = 0
  /**
   * A live part's name: its block's offset, and its own place in the block, which it keeps while
   * the parts above it are not drawn again. One that raw HTML made has none, and is told by its turn.
   */
  const partOf = (place: number | undefined): string =>
    place === undefined ? `${offset}.${serial++}` : `${offset}@${place}`
  const tabStates = new Map<string, { active: number; buttons: unknown[] }>()
  const treeStates = new Map<
    string,
    { collapsed: Set<string>; focused: string | null; elements: Map<string, unknown> }
  >()
  /** The code blocks that read "Copied", each with the timer that ends it. */
  const copied = new Map<string, ReturnType<typeof setTimeout>>()

  const changed = (at: number) => {
    stale.add(at)
    host!.redraw()
  }

  const buttons = (
    text: string,
    title: string | undefined,
    language: string | undefined,
    place: number | undefined,
  ): VNode[] => {
    if (!host) return [views.downloadButton(vnode, labels), views.copyButton(vnode, labels, false)]
    const at = offset
    const id = partOf(place)
    const copy = () => {
      // When the clipboard refuses there is nothing to say: the code is still selectable.
      void host.copy(text).then((done) => {
        if (!done) return
        clearTimeout(copied.get(id))
        copied.set(
          id,
          setTimeout(() => {
            copied.delete(id)
            changed(at)
          }, COPIED_MS),
        )
        changed(at)
      })
    }
    return [
      views.downloadButton(vnode, labels, () => host.download(text, title, language)),
      views.copyButton(vnode, labels, copied.has(id), copy),
    ]
  }

  /** `[!TABS]` on a page: the WAI-ARIA tabs pattern, as `<Markdown>` has it. */
  const liveTabs = (list: Array<views.TabView<VNode>>, id: string): VNode => {
    const at = offset
    let state = tabStates.get(id)
    if (!state) tabStates.set(id, (state = { active: 0, buttons: [] }))
    const tab = state
    tab.buttons = []
    // A streamed form can lose a tab between renders only by being re-parsed; never point past it.
    const current = tab.active < list.length ? tab.active : 0
    const select = (index: number, focus: boolean) => {
      const next = (index + list.length) % list.length
      tab.active = next
      changed(at)
      if (focus) focusOn(tab.buttons[next])
    }
    return views.tabs(vnode, list, current, id, labels, (index) => ({
      ref: (element: unknown) => {
        tab.buttons[index] = element
      },
      onClick: () => select(index, false),
      onKeyDown: (event: KeyPress) => {
        const moves: Record<string, number> = {
          ArrowRight: index + 1,
          ArrowLeft: index - 1,
          Home: 0,
          End: list.length - 1,
        }
        const target = moves[event.key]
        if (target === undefined) return
        event.preventDefault()
        select(target, true)
      },
    }))
  }

  /** A ```tree fence on a page: folders fold, and the arrow keys walk the rows (the tree pattern). */
  const liveTree = (rows: TreeRow[], place: number | undefined): VNode => {
    const at = offset
    const id = partOf(place)
    let state = treeStates.get(id)
    if (!state)
      treeStates.set(id, (state = { collapsed: new Set(), focused: null, elements: new Map() }))
    const tree = state
    tree.elements = new Map()
    const toggle = (path: string) => {
      if (!tree.collapsed.delete(path)) tree.collapsed.add(path)
      changed(at)
    }
    const focus = (row: TreeRow | undefined) => {
      if (row) focusOn(tree.elements.get(row.path))
    }
    return views.fileTree(
      vnode,
      {
        rows,
        collapsed: tree.collapsed,
        focused: tree.focused,
        on: (row, visible) => ({
          ref: (element: unknown) => {
            tree.elements.set(row.path, element)
          },
          onFocus: () => {
            if (tree.focused === row.path) return
            tree.focused = row.path
            changed(at)
          },
          onClick: (event: { currentTarget: unknown }) => {
            // Safari leaves a clicked row unfocused; the keys must carry on from it.
            focusOn(event.currentTarget)
            if (row.folder) toggle(row.path)
          },
          onKeyDown: (event: KeyPress) => {
            const index = visible.indexOf(row)
            const open = row.folder && !tree.collapsed.has(row.path)
            const parent = row.parent === null ? undefined : rows[row.parent]
            const actions: Record<string, () => void> = {
              ArrowDown: () => focus(visible[index + 1]),
              ArrowUp: () => focus(visible[index - 1]),
              Home: () => focus(visible[0]),
              End: () => focus(visible.at(-1)),
              ArrowRight: () => (open ? focus(visible[index + 1]) : row.folder && toggle(row.path)),
              ArrowLeft: () => (open ? toggle(row.path) : focus(parent)),
              Enter: () => row.folder && toggle(row.path),
              ' ': () => row.folder && toggle(row.path),
            }
            const action = actions[event.key]
            if (!action) return
            // Handled here, so not also by the page around the reply; the keys the tree leaves
            // (Escape, Tab) still reach it.
            event.preventDefault()
            event.stopPropagation()
            action()
          },
        }),
      },
      labels,
    )
  }

  const components: Record<string, VComponent | undefined> = {
    blockquote: (props, children) => views.callout(vnode, props, children, labels),
    table: (props, children) =>
      views.table(
        vnode,
        props,
        children,
        false,
        labels,
        host?.table ? { ref: host.table } : undefined,
      ),
    'answer-tabs': (props, children) => {
      const list = views.readTabs(vnode, children)
      if (list.length === 0) return []
      const at = (props.node as Node | undefined)?.position?.start.offset ?? 0
      const id = `${prefix}${offset + at}`
      return host ? liveTabs(list, id) : views.tabs(vnode, list, 0, id, labels)
    },
    pre: ({ node, ...props }, children) => {
      const { language, title, text } = views.readCodeBlock(vnode, children)
      const place = (node as Node | undefined)?.position?.start.offset
      return views.codeFrame(
        vnode,
        language,
        views.codeBar(vnode, language, title, buttons(text, title, language, place)),
        host?.table ? { ...props, ref: host.table } : props,
        children,
      )
    },
    code: (props, children) => views.code(vnode, props, children, highlight),
    ...own,
  }

  const special = (language: string, source: string, node: Node): VNode | undefined =>
    language === PICTURE_FENCE_LANGUAGE
      ? options.pictures?.draw(vnode, source)
      : language === DIAGRAM_FENCE_LANGUAGE
        ? pageDiagram
          ? pageDiagram(source, growing)
          : views.diagramSource(vnode, source, null, false)
        : pageTree
          ? pageTree(source)
          : treeOf(source, node.position?.start.offset)

  const treeOf = (source: string, place: number | undefined): VNode => {
    const rows = parseFileTree(source)
    if (rows.length === 0) return []
    if (host) return liveTree(rows, place)
    return views.fileTree(vnode, { rows, collapsed: new Set(), focused: null }, labels)
  }

  const drawTree = (
    tree: Node,
    at: number,
    ids: ReadonlyMap<number, string> | null,
    using: Record<string, VComponent | undefined>,
    kept?: Kept<VNode>,
  ): VNode =>
    draw(tree, {
      components: using,
      urlTransform,
      special,
      labels,
      offset: at,
      headingIds: ids,
      kept,
    })
  const one = (
    source: string,
    at: number,
    ids: ReadonlyMap<number, string> | null,
    using: Record<string, VComponent | undefined>,
  ): VNode => drawTree(parse(source, { extensions, refs }), at, ids, using)

  // A long list is read a piece of items at a time, as `<Markdown>` reads it.
  const lists = createListReader()
  const quotes = createQuoteReader()
  const held = options.extensions?.find((extension) => extension.reader)?.reader?.()
  /** What the pieces were read with: another object when the passes or the definitions changed. */
  let scope: { stages: string; refs: References | undefined } = { stages: '', refs: undefined }
  const scopeNow = () =>
    scope.stages === stages && scope.refs === refs ? scope : (scope = { stages, refs })
  let listed: {
    scope: typeof scope
    offset: number
    ids: ReadonlyMap<number, string> | null
    growing: boolean
    kept: Kept<VNode>
  } = { scope, offset: -1, ids: null, growing, kept: createKept() }
  /**
   * What a growing list or quote drew, each part kept as the elements it was expanded to: handed out
   * again, they are the very same, and a page that compares by identity goes past them.
   */
  const keepExpanded = (): Kept<VNode> => {
    const kept = createKept<VNode>()
    return {
      take: kept.take,
      keep(node, loose, out) {
        const before = serial
        const drawn = expand([...out])
        for (const element of drawn) if (typeof element !== 'string') element.expanded = true
        // A part told by its turn is drawn each time: kept, it would leave its turn to another.
        return serial === before ? kept.keep(node, loose, drawn) : drawn
      },
    }
  }

  // A table's own shell taken off: a piece yields its rows alone.
  const headParts = { ...components, table: CHILDREN, tbody: NOTHING }
  const bodyParts = { ...components, table: CHILDREN, thead: NOTHING, tbody: CHILDREN }

  /**
   * The pieces of the table drawn last, by place: a piece whose text, passes and definitions are
   * the same is not read again. Without this a token of a table of 160 rows read all ten pieces.
   */
  let tablePieces: Array<{
    text: string
    stages: string
    refs: References | undefined
    node: VNode
  }> = []
  const tablePiece = (index: number, text: string, using: ViewComponents): VNode => {
    const was = tablePieces[index]
    if (was && was.text === text && was.stages === stages && was.refs === refs) return was.node
    const node = one(text, 0, null, using)
    tablePieces[index] = { text, stages, refs, node }
    return node
  }

  const memory = createFenceMemory()
  const cut = createCutter()
  const colour = createLineColourer()
  /**
   * The pieces of the fence being written, each highlighted once: a piece that is complete keeps
   * its markup for as long as its run lasts, and a token highlights only the last piece. Without
   * this a file of 900 lines was highlighted whole on every token.
   */
  let codePieces: Array<{
    text: string
    run: number
    language: string | undefined
    html?: string
    node: VNode
  }> = []

  /** A code fence still being written, in the pieces it is highlighted by. */
  const growingCode = (language: string | undefined, title: string, body: string): VNode => {
    const grown = memory.checked ?? null
    // The class a finished block gets when its language is one the highlighter knows.
    const known = Boolean(language && highlight && highlight('', language) !== null)
    const className = [language ? `language-${language}` : null, known ? 'fd-highlighted' : null]
      .filter(Boolean)
      .join(' ')
    const lang = known ? language : undefined
    // A highlighter that reads a line at a time colours each line once, from the state above it.
    const reader = lang && highlight?.lines ? highlight.lines(lang) : null
    const coloured = reader && lang ? colour(body, reader, lang, grown) : null
    const { parts, run } = coloured ?? cut(body, grown)
    const kept = codePieces
    /** A piece's HTML as a node, the one drawn last when its HTML is the same. */
    const node = (was: (typeof codePieces)[number] | undefined, text: string, html: string) =>
      was?.html === html
        ? was
        : { text, run, language: lang, html, node: vnode.element('span', { innerHTML: html }, []) }
    if (coloured) {
      // The complete pieces, then the last as its complete lines and its open line: a token
      // sets only the open line's HTML again.
      const last = parts.length - 1
      codePieces = parts
        .slice(0, last)
        .map((text, index) => node(kept[index], text, coloured.html[index]!))
      for (const html of coloured.lines) codePieces.push(node(kept[codePieces.length], '', html))
      codePieces.push(node(kept[codePieces.length], parts[last]!, coloured.open))
    } else
      codePieces = parts.map((text, index) => {
        const was = kept[index]
        // A complete piece of the same run has the same text; the last one is compared.
        const same =
          was !== undefined &&
          was.language === lang &&
          ((index < parts.length - 1 && index < kept.length - 1 && was.run === run) ||
            was.text === text)
        if (same) return was
        const html = lang ? highlight!(text, lang) : null
        return {
          text,
          run,
          language: lang,
          node: html === null ? text : vnode.element('span', { innerHTML: html }, []),
        }
      })
    const pieces: VNode[] = codePieces.map((piece) => piece.node)
    // A finished block's text ends in a newline unless it is highlighted; so does this.
    if (!known && body) pieces.push('\n')
    return views.codeFrame(
      vnode,
      language,
      views.codeBar(vnode, language, title, buttons(body, title, language, 0)),
      host?.table ? { ref: host.table } : null,
      // The file a finished block names is on its `<code>` too, for a page's own styles.
      [
        vnode.element(
          'code',
          { className: className || undefined, 'data-title': title || undefined },
          pieces,
        ),
      ],
    )
  }

  const block = (
    open: string,
    closer: string,
    ids: ReadonlyMap<number, string> | null,
    /** What the document checked of `open` against its last block's (`grownOf`). */
    grown: Grown | null,
  ): VNode => {
    const fence = growing && !ownCode ? growingFence(open, closer, memory, grown) : null
    if (
      fence &&
      fence.language !== DIAGRAM_FENCE_LANGUAGE &&
      fence.language !== 'tree' &&
      // A `math` fence is a formula where the page typesets math, and code where it does not.
      !(fence.language === 'math' && math) &&
      // A picture is read from its text as it grows: a box of its size until it is whole.
      !(fence.language === PICTURE_FENCE_LANGUAGE && options.pictures)
    )
      return growingCode(fence.language, fence.title, fence.body)
    const source = closer ? open + closer : open
    // A table that is the whole block is drawn as its header and its rows, as `<Markdown>` does.
    const rows = ownTable ? null : tableRows(source)
    if (rows) {
      const pieces: VNode[] = []
      for (let at = 0; at < rows.rows.length; at += TABLE_ROWS)
        pieces.push(
          tablePiece(
            1 + at / TABLE_ROWS,
            rows.head + rows.rows.slice(at, at + TABLE_ROWS).join('\n'),
            bodyParts,
          ),
        )
      return vnode.element(components.table!, tableDirection(rows.head), [
        tablePiece(0, rows.head, headParts),
        vnode.element('tbody', null, pieces),
      ])
    }
    const parsed = (text: string) => parse(text, { extensions, refs })
    // A long component (`<card>` holding a reply) is read so too; only a page's extensions make one.
    const list = ownList
      ? (held?.read(open, closer, parsed, scopeNow(), grown) ?? null)
      : (lists.read(open, closer, parsed, scopeNow(), grown) ??
        quotes.read(open, closer, parsed, scopeNow(), grown))
    if (list) {
      // The items of its complete pieces are the same nodes, drawn as they were: the page keeps
      // their elements, and a token draws the last piece.
      const now = scopeNow()
      const stands =
        listed.scope === now &&
        listed.offset === offset &&
        listed.ids === ids &&
        // A page's diagram is told whether the reply still writes the fence it ends in.
        listed.growing === growing &&
        // What a reader's action changed in the block is drawn from what it changed.
        !stale.has(offset)
      if (!stands) listed = { scope: now, offset, ids, growing, kept: keepExpanded() }
      return drawTree(list, offset, ids, components, listed.kept)
    }
    return one(source, offset, ids, components)
  }

  const doc = createDocument({ refs: true })
  /** What each block drew last: a block that did not change is not drawn again. */
  const drawn = new WeakMap<MarkdownBlock, DrawnBlock>()
  /**
   * What the last render drew: the document's blocks, their nodes in a row, and where each one's
   * end. The blocks above the first that changed are not gone through again.
   */
  let shown: {
    blocks: readonly MarkdownBlock[]
    stages: string
    children: Drawn[]
    ends: number[]
  } = { blocks: [], stages: '', children: [], ends: [] }
  const hasMath = createFinder(blockHasMath)
  const hasHtml = createFinder(blockHasHtml)

  return {
    render(text, streaming = false) {
      const state = doc.update(text, {
        streaming,
        math: Boolean(options.math),
        components: readsComponents(options.extensions ?? []),
        headingIds: options.headingIds ?? false,
      })
      const { blocks } = state
      const same = sameBlocks(shown.blocks, blocks)
      math = options.math && hasMath(blocks, shown.blocks, same) ? options.math : null
      // Whether the document has HTML is decided for the whole of it, not per block: a tag still
      // being typed (`<div`) is its own block, and only the whole document says it is HTML.
      const html = options.html && hasHtml(blocks, shown.blocks, same) ? options.html : null
      stages = `${math ? 'm' : ''}${html ? 'h' : ''}`
      extensions = extensionsOf.get(stages) ?? [
        flowdownDialect,
        ...(math ? [math] : []),
        ...(options.extensions ?? []),
        // Raw HTML is made into elements last, so every pass before it sees the text as written.
        ...(html ? [html] : []),
      ]
      extensionsOf.set(stages, extensions)
      const last = blocks.length - 1
      // The last block, of this render or of the one before, may be drawn with a closing line.
      const from =
        shown.stages === stages && stale.size === 0
          ? Math.max(0, Math.min(same, last, shown.blocks.length - 1))
          : 0
      const ends = shown.ends.slice(0, from)
      const children = shown.children.slice(0, ends.at(-1) ?? 0)
      for (let index = from; index <= last; index++) {
        const item = blocks[index]!
        const closer = index === last ? state.closer : ''
        const grows = index === last && state.growing
        const ids = state.headingIds?.[index] ?? null
        const headingKey = headingKeyOf(ids)
        let made = drawn.get(item)
        if (
          made === undefined ||
          stale.has(item.offset) ||
          made.stages !== stages ||
          made.closer !== closer ||
          made.growing !== grows ||
          made.offset !== item.offset ||
          made.headingKey !== headingKey
        ) {
          offset = item.offset
          growing = grows
          refs = item.refs
          serial = 0
          const anchors = ids && ids.size > 0 ? ids : null
          const nodes = expand(
            block(item.source, closer, anchors, index === last ? grownOf(item) : null),
          )
          made = { stages, closer, growing: grows, offset: item.offset, headingKey, nodes }
          drawn.set(item, made)
        }
        // One parse puts a line break between top-level blocks; so does this.
        if (index > 0) children.push('\n')
        for (const node of made.nodes) children.push(node)
        ends.push(children.length)
      }
      stale.clear()
      shown = { blocks, stages, children, ends }
      const caret = options.caret ?? streaming
      const { className, unstyled } = options
      const props: Props = {
        className: unstyled ? className : className ? `flowdown ${className}` : 'flowdown',
        'data-streaming': streaming || undefined,
        'data-caret': (streaming && caret) || undefined,
      }
      return { tag: 'div', props, children }
    },
    dispose() {
      for (const timer of copied.values()) clearTimeout(timer)
      copied.clear()
    },
  }
}
