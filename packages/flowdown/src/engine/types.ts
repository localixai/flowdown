/**
 * The tree the engine parses Markdown into. One node shape for every kind, so the parser and the
 * renderers stay monomorphic: a kind uses the fields it needs and leaves the rest unset.
 */

/** A place in the text: line and column from 1, offset from 0. */
export interface Point {
  line: number
  column: number
  offset: number
}

export interface Position {
  start: Point
  end: Point
}

/**
 * Any Markdown tree: the engine's own, or the mdast one a unified pipeline hands a plugin. The
 * dialect's passes read and write the fields the two share.
 */
export interface Tree {
  type: string
  children?: unknown[]
}

export type Align = 'left' | 'right' | 'center' | null

export type NodeType =
  | 'root'
  // Blocks.
  | 'paragraph'
  | 'heading'
  | 'thematicBreak'
  | 'blockquote'
  | 'list'
  | 'listItem'
  | 'code'
  | 'html'
  | 'table'
  | 'tableRow'
  | 'tableCell'
  | 'footnoteDefinition'
  | 'footnotes'
  // Inlines.
  | 'text'
  | 'break'
  | 'emphasis'
  | 'strong'
  | 'delete'
  | 'inlineCode'
  | 'link'
  | 'image'
  | 'footnoteReference'
  // Formulas, when an extension reads them, and elements made of raw HTML.
  | 'math'
  | 'inlineMath'
  | 'element'
  // Anything an extension adds.
  | (string & {})

export interface Node {
  type: NodeType
  children?: Node[]
  /** The text of a `text`, `inlineCode`, `code` or `html` node. A line ending in a paragraph is `\n` in its text. */
  value?: string
  /** A heading's level, 1 to 6. */
  depth?: number
  /** A list: numbered or bulleted, its first number, and whether blank lines part its items. */
  ordered?: boolean
  start?: number
  spread?: boolean
  /** A task list item: checked, unchecked, or (unset) not a task. */
  checked?: boolean
  /** A code block's info string: its first word, and the rest. */
  lang?: string
  meta?: string
  /** A link's or image's destination and title. */
  url?: string
  title?: string
  /** An image's description, as plain text. */
  alt?: string
  /** A table's column alignments; a cell's own alignment and whether it is a header cell. */
  align?: Align[]
  cellAlign?: Align
  header?: boolean
  /** A footnote's label as its definition writes it, the same folded for matching, and its number. */
  label?: string
  identifier?: string
  index?: number
  /** A footnote reference: which reference to its footnote this is, from 1. */
  occurrence?: number
  /** A footnote definition: how many references lead to it. */
  count?: number
  /** Where a block sits in the text it was parsed from. */
  position?: Position
  /** Whatever an extension keeps on its node. */
  data?: Record<string, unknown>
}

/** A link reference definition: `[label]: url "title"`. */
export interface Reference {
  url: string
  title: string
}

/** What one inline rule sees: the text being read and where the parser is in it. */
export interface InlineState {
  /** The inline text of one block. */
  text: string
  /** Where the parser is. A rule that matches moves it past what it read. */
  pos: number
  /** Adds a node at the current place. */
  push: (node: Node) => void
  /** Reads a piece of text as inline Markdown with this parse's syntax: the content of a span. */
  inline: (text: string) => Node[]
  /** The component the text is inside of (`card`, `#each`), or undefined at the top. */
  within: () => string | undefined
}

/**
 * An inline construct: the characters it can start with, and a function that reads it. The
 * function returns false when the text at `state.pos` is not its construct, leaving `pos` alone.
 */
export interface InlineRule {
  chars: string
  parse: (state: InlineState) => boolean
}

/**
 * Reads a display formula written `\[ … \]`: `at` is where its `\[` stands in `input`, `lineStart`
 * where that line starts, and `offset` how much of the line the quotes and items that hold it take.
 * The formula and where it ends, after its `\]`; null when the bracket is text.
 */
export type DisplayRule = (
  input: string,
  lineStart: number,
  offset: number,
  at: number,
) => { value: string; end: number } | null

/** A fenced block an extension draws its own way: ```` ```tree ````, ```` ```mermaid ````. */
export type FenceRule = (node: Node) => Node | null | undefined

/**
 * An extension to the syntax. Everything past CommonMark is one: GFM, and each form of the
 * flowdown dialect.
 */
export interface Extension {
  name: string
  /** Inline constructs, tried when the parser meets one of their characters. */
  inline?: InlineRule[]
  /** Reads a `$$` line as the fence of a display formula: a `math` node with the lines between. */
  mathFences?: boolean
  /** Reads a line that opens with `\[` as a display formula: a `math` node. */
  display?: DisplayRule
  /** Fenced blocks by language: the rule gets the `code` node and returns what replaces it. */
  fences?: Record<string, FenceRule>
  /**
   * Rewrites the finished tree: how a blockquote becomes a callout, a list becomes steps. `source`
   * is the text the tree was read from, the one every node's position counts in.
   */
  transform?: (root: Node, source: string) => void
  /**
   * Components written as tags: names a line opens a block with (`<card>…</card>`, which ends at
   * its closing tag, not a blank line), names read inside a paragraph (`<badge>`), and the block
   * names that hold nothing (`<metric … />`), which end with their tag, `/>` or not. `assignment`
   * reads the opening line of one that holds nothing as the extension writes an assignment
   * (`<let name = expression />`): where its tag ends (after its `/>`, -1 while it is still being
   * written), or 0 for a tag of another form. Such a tag ends with its line.
   */
  tags?: {
    block?: readonly string[]
    inline?: readonly string[]
    empty?: readonly string[]
    assignment?: (text: string) => number
  }
  /** `{#each list as item}…{/each}` and `{#if test}…{:else}…{/if}` lines open blocks of logic. */
  logic?: boolean
  /**
   * A reader of the long blocks this syntax makes (a `<card>` holding a reply), a piece at a
   * time while one grows, as a long list is read: one for each document a page draws.
   */
  reader?: () => BlockReader
}

/** Reads a document's growing block in pieces, or says it is to be read whole. */
export interface BlockReader {
  /**
   * The tree of `source`, a block of a document, read in pieces, each by `parse`; null when the
   * block is read whole. `closer` is the line that closes the fence the block ends inside;
   * `scope` is what `parse` reads with besides the text (a piece read with another is read
   * again); `grown` is what the document checked of `source` against the block of the last update.
   */
  read(
    source: string,
    closer: string,
    parse: (text: string) => Node,
    scope: unknown,
    grown?: { previous: string; same: number } | null,
  ): Node | null
}

/**
 * Link reference definitions from outside the text being read. `get` is asked with a label as it
 * is matched: without its brackets or its case, its whitespace collapsed.
 */
export interface References {
  get(label: string): Reference | undefined
}

export interface ParseOptions {
  /** GitHub's extensions: tables, strikethrough, task lists, bare links, footnotes. On by default. */
  gfm?: boolean
  extensions?: Extension[]
  /**
   * The definitions of the document the text is one block of: `[text][label]` then finds a
   * definition written in another block. They come before the text's own, as the first
   * definition of a label in a document is the one that counts.
   */
  refs?: References | undefined
}
