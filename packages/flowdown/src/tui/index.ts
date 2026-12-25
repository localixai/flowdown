/**
 * `@localix-ai/flowdown/tui`: Markdown as the rows of a terminal.
 *
 *     import { renderToAnsi } from '@localix-ai/flowdown/tui'
 *
 *     process.stdout.write(renderToAnsi(reply, { width: process.stdout.columns }) + '\n')
 *
 * The same text every other target reads, parsed by the same parser with the same dialect, and
 * drawn in a terminal's terms: words wrapped to the width by the columns they take, tables in
 * columns, a callout behind a coloured bar, steps down a numbered rail. No row is wider than the
 * width, and nothing a reply holds reaches the terminal as an instruction to it (`printable.ts`).
 *
 * A reply still arriving is drawn with a view, which keeps what it drew: each token costs the
 * block it lands in, and the rows of every block before it are the very same objects.
 *
 *     const view = createTerminalView({ width: 80 })
 *     for await (const text of reply) draw(view.render(text, { streaming: true }))
 *     draw(view.render(text))
 *
 * The rows are plain values (`Line`, a list of `{ text, style }`): `toAnsi` writes them for a
 * terminal, and a TUI library with a screen of its own reads them as they are.
 */
import { mathSyntax } from '../core/math-syntax'
import { flowdownForms } from '../core/remark-answer-blocks'
import { DIAGRAM_FENCE_LANGUAGE, TREE_FENCE_LANGUAGE } from '../dialect'
import { createDocument, grownOf, type MarkdownBlock } from '../document'
import {
  createCutter,
  createFenceMemory,
  createLineColourer,
  growingFence,
  type GrowingFence,
} from '../document/fence'
import { createListReader } from '../document/list'
import { createQuoteReader } from '../document/quote'
import { TABLE_ROWS, tableRows, type TableRows } from '../document/table'
import { readsComponents } from '../engine/component'
import { parse } from '../engine'
import type { Extension, Node, References } from '../engine/types'
import { codeRows, codeRowsOfHtml, createCodeDrawer, isColoured, type Highlighter } from './code'
import {
  createRowMemo,
  DEFAULT_LABELS,
  drawBlock,
  drawCodeRows,
  drawFenceTitle,
  lastFence,
  type ComponentDrawer,
  type DiagramDrawer,
  type KeptDrawing,
  MIN_WIDTH,
  tableCells,
  turnRowMemo,
  type TerminalLabels,
} from './render'
import { createTableMemo, drawTable } from './table'
import { toAnsi, type Line } from './style'

export { toAnsi, lineText, sgr, type Colour, type Line, type Span, type Style } from './style'
export type { Highlighter } from './code'
export { printable } from './printable'
export { width as textWidth } from './width'
export { lineWidth } from './wrap'
export {
  DEFAULT_LABELS,
  MIN_WIDTH,
  type ComponentDrawer,
  type ComponentMemo,
  type DiagramDrawer,
  type KeptDrawing,
  type TerminalLabels,
} from './render'
export type { Extension, Node } from '../engine/types'

/** The words the renderer adds, any of them replaced. */
export type TerminalLabelOverrides = Partial<Omit<TerminalLabels, 'callouts'>> & {
  callouts?: Partial<TerminalLabels['callouts']>
}

export interface TerminalOptions {
  /** The columns of the terminal; 80 when not given, and never under 8. */
  width?: number
  /** Your own syntax, after the dialect's (`Extension`). A node the renderer does not know is drawn as its text. */
  extensions?: Extension[]
  /** The words the renderer adds (callout names), for a terminal in another language. */
  labels?: TerminalLabelOverrides
  /**
   * Colour fenced code: `@localix-ai/flowdown/highlight`, or any function that returns highlight.js's
   * HTML. Off by default; a language it does not know is drawn in the one colour of code.
   */
  highlight?: Highlighter | null
  /**
   * Read `$…$`, `$$…$$` and a `math` fence as formulas and write them in Unicode: `x^2` as `x²`,
   * `\frac{a}{b}` as `a/b`. On by default; `false` leaves them as the text they were written as.
   */
  math?: boolean
  /**
   * Draw ```` ```mermaid ```` diagrams once their fence is closed: `drawDiagram` of
   * `@localix-ai/flowdown/tui/diagram` draws flowcharts and sequence diagrams in boxes and lines,
   * or as an outline when the picture would not fit. Off by default: a diagram is its source under
   * a `Diagram` label.
   */
  diagrams?: DiagramDrawer | null
  /**
   * Draw the components of a page's syntax: `widgets/tui`'s drawer draws Generative Markdown's
   * cards, sliders and forms from the reply's state. Without one, a component is what it holds.
   */
  components?: ComponentDrawer | null
}

export interface RenderOptions {
  /** The text is a reply still arriving: its unfinished end is completed. */
  streaming?: boolean
  /** The terminal was resized: draw for this width from now on. */
  width?: number
}

export interface TerminalView {
  /**
   * The rows for `text`. The rows of a block that did not change are the same objects as at the
   * last render: a screen that compares by identity repaints only what is new.
   */
  render(text: string, options?: RenderOptions): Line[]
}

const DEFAULT_WIDTH = 80

/** One text drawn more than once: a reply while it streams. */
export function createTerminalView(options: TerminalOptions = {}): TerminalView {
  const labels: TerminalLabels = {
    ...DEFAULT_LABELS,
    ...options.labels,
    callouts: { ...DEFAULT_LABELS.callouts, ...options.labels?.callouts },
  }
  const math = options.math ?? true
  const diagrams = options.diagrams ?? null
  const components = options.components ?? null
  const extensions = [flowdownForms, ...(math ? [mathSyntax] : []), ...(options.extensions ?? [])]
  const tagged = readsComponents(extensions)
  const highlight = options.highlight ?? null
  const code = createCodeDrawer(highlight)
  const doc = createDocument({ refs: true })
  let columns = options.width ?? DEFAULT_WIDTH
  let drawn = new WeakMap<
    MarkdownBlock,
    { closer: string; rows: Line[]; pieced: boolean; live?: boolean; kept?: KeptDrawing }
  >()

  // A block that is one fence still being written (an agent writing a file) is read without its
  // block being parsed, and drawn in the pieces `document/fence.ts` cuts: a piece that is complete
  // keeps its rows, so a token costs the last piece, not the file.
  const memory = createFenceMemory()
  const cut = createCutter()
  const colour = createLineColourer()
  /** The pieces drawn last: `text` is a piece's code, without the line break a complete one ends in. */
  let pieces: Array<{ text: string; run: number; key: string; code: Line[]; rows: Line[] }> = []
  /**
   * The complete lines of the last piece, when a highlighter reads lines: each is read from its
   * HTML once, so a token costs the line it lands in. `coloured` says whether any line of the
   * fence has a colour yet; until one has, the fence is drawn in the one colour of code.
   */
  let lined = { key: '', run: -1, piece: -1, from: 0, code: [] as Line[], rows: [] as Line[] }
  let coloured = { run: -1, language: '', known: false }
  const fenceRows = (fence: GrowingFence): Line[] => {
    // A fence's code is drawn without its last line breaks, as `drawBlock` draws it.
    let end = fence.body.length
    while (end > 0 && fence.body.charCodeAt(end - 1) === 10) end -= 1
    const body = end === fence.body.length ? fence.body : fence.body.slice(0, end)
    const language = fence.language ?? ''
    // A highlighter that reads a line at a time colours each line once, from the state above it.
    const reader = language && highlight?.lines ? highlight.lines(language) : null
    const cuts = reader ? colour(body, reader, language, memory.checked) : null
    const { parts, run } = cuts ?? cut(body, memory.checked)
    if (cuts) {
      if (coloured.run !== run || coloured.language !== language)
        coloured = { run, language, known: false }
      // Every line passes through the open one or the last piece's: those above were asked before.
      coloured.known ||= isColoured(cuts.html.slice(-2).join(''))
    }
    const key = `${language}\u0000${columns}\u0000${cuts ? coloured.known : ''}`
    const draw = (text: string, html?: string): Line[] =>
      html === undefined
        ? codeRows(text, fence.language, highlight)
        : codeRowsOfHtml(text, language, html, coloured.known)
    /** The last piece of a fence read by lines: the lines it had, the ones completed since, the open one. */
    const byLines = (text: string, { lines, open }: NonNullable<typeof cuts>) => {
      const piece = parts.length
      if (
        lined.key !== key ||
        lined.run !== run ||
        lined.piece !== piece ||
        lined.code.length > lines.length
      )
        lined = { key, run, piece, from: 0, code: [], rows: [] }
      for (let at = lined.code.length; at < lines.length; at++) {
        const stop = text.indexOf('\n', lined.from)
        const made = draw(text.slice(lined.from, stop), lines[at]!.slice(0, -1))
        lined.from = stop + 1
        lined.code.push(...made)
        for (const row of drawCodeRows(made, columns)) lined.rows.push(row)
      }
      const made = draw(text.slice(lined.from), open)
      return {
        code: [...lined.code, ...made],
        rows: [...lined.rows, ...drawCodeRows(made, columns)],
      }
    }
    const kept = pieces
    pieces = parts.map((part, index) => {
      const was = kept[index]
      const done = index < parts.length - 1
      const text = done ? part.slice(0, -1) : part
      // A complete piece of the same run has the same code; the last one is compared, so the
      // piece that a line break has just completed keeps the rows it had as the last.
      if (
        was !== undefined &&
        was.key === key &&
        ((done && index < kept.length - 1 && was.run === run) || (was.text === text && !cuts))
      )
        return was.run === run ? was : { ...was, run }
      if (cuts && !done) return { text, run, key, ...byLines(text, cuts) }
      const made = draw(text, cuts?.html[index]!.slice(0, -1))
      return { text, run, key, code: made, rows: drawCodeRows(made, columns) }
    })
    // The drawer holds them too: a fence it draws next with this code (closed, but still the
    // end of the reply) is not highlighted again, and one of one piece is drawn whole from them.
    if (language) code.keep(pieces, language)
    const out = fence.title ? drawFenceTitle(fence.title, columns, labels) : []
    for (const piece of pieces) for (const row of piece.rows) out.push(row)
    return out
  }
  // The block that grows is drawn again on every token: its parts that did not change (the items
  // of a list above the last, the paragraphs of a quote) keep their rows, by text and place.
  let memo = createRowMemo()
  /** A number for each set of link definitions: a part is kept with the definitions it was read with. */
  const scopes = new WeakMap<object, string>()
  let scopeCount = 0
  const scopeOf = (refs: object | undefined): string => {
    if (refs === undefined) return ''
    let id = scopes.get(refs)
    if (id === undefined) {
      id = String(++scopeCount)
      scopes.set(refs, id)
    }
    return id
  }

  // A table that grows a row at a time (an agent printing results) is read in the pieces of rows
  // `document/table.ts` cuts, each under the table's header: a piece that is complete is parsed
  // once. A terminal lays a table out by its widest cells, so the rows are measured whole; a row
  // is laid out again only when the widths of the columns changed.
  const tableMemo = createTableMemo()
  type Piece = NonNullable<ReturnType<typeof tableCells>>
  let read = new Map<string, Piece>()
  let readBefore = new Map<string, Piece>()
  const tableBlock = (table: TableRows, refs: References | undefined): Line[] | null => {
    const scope = scopeOf(refs)
    const rows: Line[][] = []
    let aligns: Piece['aligns'] = []
    for (let at = 0; at < table.rows.length; at += TABLE_ROWS) {
      const own = table.rows.slice(at, at + TABLE_ROWS)
      const text = table.head + own.join('\n')
      const key = `${scope}\u0000${text}`
      const piece =
        read.get(key) ??
        readBefore.get(key) ??
        tableCells(parse(text, { extensions, refs }), own.length)
      if (piece === null) return null
      read.set(key, piece)
      if (at === 0) {
        rows.push(piece.head)
        aligns = piece.aligns
      }
      for (const row of piece.body) rows.push(row)
    }
    return drawTable(rows, aligns, Math.max(MIN_WIDTH, Math.floor(columns)), [], [], tableMemo)
  }

  const lists = createListReader()
  const quotes = createQuoteReader()
  /** A long component (`<card>` holding a reply) is read a piece at a time, by its extension. */
  const held = options.extensions?.find((extension) => extension.reader)?.reader?.()
  /** The page's extensions may read a list whole: a long list is then parsed whole. */
  const ownList = (options.extensions?.length ?? 0) > 0

  /** The languages an extension reads fences of itself: such a fence is drawn by its block. */
  const ruled = new Set(extensions.flatMap((extension) => Object.keys(extension.fences ?? {})))

  /** Whether a fence is drawn as its code: a diagram, a file tree or a formula is drawn by its block. */
  const asCode = (fence: GrowingFence | null): fence is GrowingFence =>
    fence !== null &&
    fence.language !== DIAGRAM_FENCE_LANGUAGE &&
    fence.language !== TREE_FENCE_LANGUAGE &&
    !(math && fence.language === 'math') &&
    !ruled.has(fence.language ?? '') &&
    // A language or a title the parser would read escapes or references in is read by the parser.
    !/[\\&]/.test(fence.language ?? '') &&
    !/[\\&]/.test(fence.title)

  // The rows of the blocks above the growing one, with the blank rows between them, and where each
  // block's end: a token adds to them and does not lay a long reply's rows out again. They stop at
  // the first block drawn from the state of the reply, which is asked for every time.
  let settled: Line[] = []
  let placed: Array<{ block: MarkdownBlock; end: number }> = []

  return {
    render(text, { streaming = false, width } = {}) {
      if (width !== undefined && width !== columns) {
        columns = width
        placed = []
        drawn = new WeakMap()
        memo = createRowMemo()
      }
      const state = doc.update(text, { streaming, math, components: tagged })
      const last = state.blocks.length - 1
      let from = 0
      while (from < placed.length && from < last && placed[from]!.block === state.blocks[from])
        from++
      placed.length = from
      settled.length = placed.at(-1)?.end ?? 0
      const rest: Line[] = []
      // Whether the block that grows was drawn now: the caches for it are turned only then, so a
      // token that left it as it was (a row held back until its line ends) keeps them.
      let redrawn = false
      for (let index = from; index <= last; index++) {
        const block = state.blocks[index]!
        const closer = index === last ? state.closer : ''
        // The end of a reply still arriving: its last fence may gain code with the next token.
        const growing = streaming && index === last
        let made = drawn.get(block)
        // A fence drawn in pieces is drawn whole once nothing more can come to it.
        if (
          made === undefined ||
          made.closer !== closer ||
          (made.live && !made.kept?.fresh()) ||
          (made.pieced && !growing)
        ) {
          if (growing) redrawn = true
          // What the document checked of the block: the fence, a list or a quote compares only past it.
          const grown = growing ? grownOf(block) : null
          const fence =
            growing && state.growing ? growingFence(block.source, closer, memory, grown) : null
          const source = block.source + closer
          const table = growing && !closer ? tableRows(source) : null
          const tabled = table ? tableBlock(table, block.refs) : null
          if (asCode(fence)) made = { closer, rows: fenceRows(fence), pieced: true }
          else if (tabled) made = { closer, rows: tabled, pieced: true }
          else {
            const parsed = (piece: string) => parse(piece, { extensions, refs: block.refs })
            // A long list is read a piece of items at a time: a token reads the last piece.
            const scope = scopeOf(block.refs)
            // A long component is read so by its extension, which reads a list its own way.
            const tree =
              (ownList
                ? held?.read(block.source, closer, parsed, scope, grown)
                : (lists.read(block.source, closer, parsed, scope, grown) ??
                  quotes.read(block.source, closer, parsed, scope, grown))) ?? parsed(source)
            const keep = components?.memo?.begin()
            const rows = drawBlock(
              tree,
              columns,
              labels,
              code,
              growing,
              growing ? { source, memo, scope: scopeOf(block.refs) } : null,
              diagrams,
              components,
            )
            // A diagram still being written is its source: drawn again once its block is not the
            // end of the reply, it is its picture.
            const diagram =
              growing && diagrams !== null && lastFence(tree)?.lang === DIAGRAM_FENCE_LANGUAGE
            // A block with components is drawn from the state, each time: one at any depth, as a
            // card under a tab, in a callout or in a list item draws its controls there too.
            const fromState = components !== null && holdsState(tree)
            made = { closer, rows, pieced: code.pieced() || diagram, live: fromState === true }
            if (made.live && keep) made.kept = keep()
          }
          drawn.set(block, made)
        } else made.kept?.replay()
        const settles = index < last && placed.length === index && !made.live
        const out = settles ? settled : rest
        // A blank row between blocks, as between the blocks of one.
        if (made.rows.length > 0 && settled.length + rest.length > 0) out.push([])
        for (const row of made.rows) out.push(row)
        if (settles) placed.push({ block, end: settled.length })
      }
      code.turn()
      if (redrawn) {
        turnRowMemo(memo)
        readBefore = read
        read = new Map()
      }
      return settled.concat(rest)
    },
  }
}

/** `markdown` as terminal rows. */
export function renderToLines(
  markdown: string,
  options: TerminalOptions & RenderOptions = {},
): Line[] {
  return createTerminalView(options).render(markdown, { streaming: options.streaming ?? false })
}

/**
 * `markdown` as text for a terminal, rows parted by `\n`. `color: false` leaves the escape
 * sequences out: for a pipe, a file, a terminal that asked for none (`NO_COLOR`).
 */
export function renderToAnsi(
  markdown: string,
  options: TerminalOptions & RenderOptions & { color?: boolean } = {},
): string {
  return toAnsi(renderToLines(markdown, options), options.color ?? true)
}

/** Whether a component or a block of logic stands anywhere in `node`. */
const holdsState = (node: Node): boolean =>
  node.type === 'component' || node.type === 'logic' || (node.children?.some(holdsState) ?? false)
