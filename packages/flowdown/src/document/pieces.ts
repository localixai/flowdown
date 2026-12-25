/**
 * A block that grows on every token, read a piece of its parts at a time: a long list by its items
 * (`list.ts`), a long quote by its blocks (`quote.ts`). A complete piece is read once; a token
 * reads the last one again.
 */
import { checked, continues, type Grown } from '../core/continues'
import type { Node } from '../engine/types'

/** A block's cut, kept between two readings of a text that grew. */
export interface Cut {
  /** A number of its own: a cut that goes on from another keeps the other's. */
  id: number
  /** The text read up to `read`: the end of its last line read whole. */
  text: string
  read: number
  line: number
  /** Where each part starts, and on which line. */
  starts: number[]
  lines: number[]
  /** The run that opened the fence the lines read are inside: blank lines among them part nothing. */
  fence: string | null
  /** A list's marker: its bullet, or its numbers' delimiter. */
  marker: string
  /** Whether the last line read was a blank line of the quote. */
  blank: boolean
  /** Whether raw HTML opened a line of the item being read: a fence after it may be its text. */
  html: boolean
  /** Whether the lines read hold what keeps the block from being cut. */
  whole: boolean
}

/** A kind of block read in pieces. */
interface Kind {
  type: 'list' | 'blockquote'
  /** How many parts a piece holds. */
  size: number
  /** Whether a line of the block starts a part; null when it keeps the block from being cut. */
  step: (cut: Cut, line: string) => boolean | null
  /**
   * Whether the node a piece of `count` parts reads as is a piece of the block that `first`, the
   * first piece's, opens (null for the first itself).
   */
  fits: (node: Node, first: Node | null, count: number) => boolean
}

/** A piece read: its text, where it stands, what it was read with, and its node. */
interface Piece {
  text: string
  from: number
  /** Where the next piece starts; undefined for the last. */
  to: number | undefined
  /** The cut it was read in. */
  cut: number
  scope: unknown
  node: Node | null
}

export interface PieceReader {
  /**
   * The tree of `source`, a block of a document, when it is one long block of the kind read in
   * pieces, each by `parse`; null when the block is read whole. `closer` is the line that closes
   * the fence the block ends inside, read after the last piece and not as a line of the block.
   * `scope` is what `parse` reads with besides the text (its extensions, the document's link
   * definitions): a piece read with another is read again. `grown`: what the document checked of
   * `source` against the block it was last update (`grownOf`), so the source is not compared again.
   */
  read(
    source: string,
    closer: string,
    parse: (text: string) => Node,
    scope: unknown,
    grown?: Grown | null,
  ): Node | null
}

/** The reader of one document's growing block: it remembers its cut and the pieces it read. */
export function createPieceReader(kind: Kind): PieceReader {
  let cut: Cut | null = null
  let pieces: Piece[] = []
  return {
    read(source, closer, parse, scope, grown) {
      cut = cutOf(kind, source, cut, grown)
      if (cut.whole) return null
      let { starts, lines } = cut
      const rest = source.slice(cut.read)
      // The line still being written is read each time, on a copy: what it opens is not the cut's
      // yet. The spaces it may start with are nothing until something is after them.
      if (rest && !(starts.length > 0 && /^[ \t]+$/.test(rest))) {
        const step = kind.step({ ...cut }, rest)
        if (step === null) return null
        if (step) {
          starts = [...starts, cut.read]
          lines = [...lines, cut.line]
        }
      }
      if (starts.length <= kind.size) return null
      const read: Piece[] = []
      const children: Node[] = []
      let first: Node | null = null
      let last: Node | null = null
      for (let at = 0; at < starts.length; at += kind.size) {
        // The first piece starts where the block does: a quote may open with lines that hold nothing.
        const from = at === 0 ? 0 : starts[at]!
        const to = starts[at + kind.size]
        let piece: Piece | undefined = pieces[read.length]
        // A complete piece of the same cut reads as it did: the cut went on only over text that is
        // the same, so it is neither cut out of the source nor compared again on every token.
        const stands =
          to !== undefined &&
          piece?.to === to &&
          piece.from === from &&
          piece.cut === cut.id &&
          piece.scope === scope
        if (!stands) {
          const text = to === undefined ? source.slice(from) + closer : source.slice(from, to)
          if (!piece || piece.text !== text || piece.from !== from || piece.scope !== scope) {
            const [node, more]: Array<Node | undefined> = parse(text).children ?? []
            const count = Math.min(kind.size, starts.length - at)
            const fits: boolean = node?.type === kind.type && !more && kind.fits(node, first, count)
            if (fits && at > 0) moved(node!, from, lines[at]!)
            piece = { text, from, to, cut: cut.id, scope, node: fits ? node! : null }
          } else piece = { ...piece, to, cut: cut.id }
        }
        last = piece!.node
        // A piece that does not read as a part of this block: the block is read whole.
        if (last === null) {
          pieces = []
          return null
        }
        read.push(piece!)
        first ??= last
        for (const child of last.children ?? []) children.push(child)
      }
      pieces = read
      const node: Node = { ...first!, children }
      const start = first?.position?.start
      const end = last?.position?.end
      if (start && end) node.position = { start, end }
      return { type: 'root', children: [node] }
    },
  }
}

/** How many cuts were started: each one's id. */
let cuts = 0

/**
 * The cut of `source` over its lines read whole, going on from `before` where `source` continues
 * the text it read: a token costs the lines it added, not the block.
 */
function cutOf(kind: Kind, source: string, before: Cut | null, grown?: Grown | null): Cut {
  const cut: Cut =
    before && continues(source, before.text, before.read, checked(grown, before.text))
      ? { ...before, starts: [...before.starts], lines: [...before.lines], text: source }
      : {
          id: (cuts += 1),
          text: source,
          read: 0,
          line: 0,
          starts: [],
          lines: [],
          fence: null,
          marker: '',
          blank: false,
          html: false,
          whole: false,
        }
  if (cut.whole) return cut
  for (let end = source.indexOf('\n', cut.read); end !== -1; end = source.indexOf('\n', cut.read)) {
    const step = kind.step(cut, source.slice(cut.read, end))
    if (step) {
      cut.starts.push(cut.read)
      cut.lines.push(cut.line)
    }
    cut.read = end + 1
    // The line that stops the cut is kept in the text compared next time: should it change, the
    // block is cut again.
    if (step === null) {
      cut.whole = true
      return cut
    }
    cut.line++
  }
  return cut
}

/** `node` and everything in it moved by `offset` characters and `lines` lines. */
export function moved(node: Node, offset: number, lines: number): void {
  const at = node.position
  if (at) {
    node.position = {
      start: { ...at.start, offset: at.start.offset + offset, line: at.start.line + lines },
      end: { ...at.end, offset: at.end.offset + offset, line: at.end.line + lines },
    }
  }
  for (const child of node.children ?? []) moved(child, offset, lines)
}
