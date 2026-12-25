'use client'
import { DEFAULT_CATCH_UP_MS, useSmoothText } from './use-smooth-text'
import { useContext, useMemo, useState, type ReactNode } from 'react'
import { copySelection } from '../browser/clipboard'
import { createDocument } from '../document'
import { readsComponents } from '../engine/component'
import { flowdownDialect } from '../core/remark-answer-blocks'
import { DIAGRAM_FENCE_LANGUAGE, PICTURE_FENCE_LANGUAGE } from '../dialect'
import { addEntities, hasAllEntities } from '../engine/entities'
import type { Extension } from '../engine/types'
import { Diagram } from '../mermaid/diagram'
import { builtInDiagrams, setMermaidLoader, type MermaidLoader } from '../mermaid/loader'
import { createDrawing } from './block-groups'
import { Callout } from './callout'
import { Code, CodeBlock } from './code-block'
import {
  GrowingFence,
  RenderContextValue,
  type Highlighter,
  type MarkdownComponents,
  type RenderContext,
} from './context'
import { FileTree } from './file-tree'
import { LabelsContext, mergeLabels, type LabelOverrides } from './labels'
import { defaultUrlTransform, type UrlTransform } from '../engine/url'
import type { BlockOptions } from './draw'
import type { Pictures } from '../render/view'
import { react, type Components, type RenderOptions } from './render'
import { loadPictures } from './pictures'
import { useStages, type StageOption } from './use-stage'
import { Table } from './table'
import { Tab, Tabs } from './tabs'

export interface MarkdownProps {
  /** The Markdown. */
  children: string
  /**
   * The text is a reply still arriving. Its unfinished end is completed so it does not flash raw
   * syntax (`**bo` reads as bold, a fence still being written as code), and a caret follows it.
   */
  streaming?: boolean
  /**
   * Show a streaming reply at an even pace instead of in the bursts it arrives in: whole words,
   * a few frames behind the text, finishing at the same pace when the reply ends. `true`, or the
   * time in milliseconds a burst takes to show (240 by default). Off by default.
   */
  smooth?: boolean | number
  /** The caret after streaming text; on by default while `streaming`. */
  caret?: boolean
  /**
   * Your own elements for any tag (`a`, `img`, `pre`, `table`, …) or the dialect's, and your own
   * drawing of a ```mermaid fence (`diagram`) or a ```tree fence (`tree`).
   */
  components?: MarkdownComponents
  /**
   * Your own syntax, after the dialect's: inline rules, fences by language, and passes over the
   * tree, each run on every block. A node's position counts from the start of its block. Keep the
   * list's reference stable (a module constant): a new list reads every block again.
   */
  extensions?: Extension[]
  /**
   * Give headings ids (`setup`, `setup-1`) to link to, the same ids `extractHeadings` returns.
   * Each block's headings are read once, so it costs a streaming reply only its last block.
   */
  headingIds?: boolean
  /**
   * Raw HTML in the text, parsed and sanitized. `true` (the default) fetches the parser the first
   * time a document holds HTML, and leaves the tags out until it is there; pass `@localix-ai/flowdown/html`
   * itself to have it in the first render (a server); `false` drops raw HTML.
   */
  html?: boolean | StageOption<Extension>
  /** Typeset `$…$`: `@localix-ai/flowdown/math`, or a loader for it. Off by default. */
  math?: StageOption<Extension>
  /**
   * Draw ```mermaid fences: `true` draws them with the package's own diagrams (no dependency,
   * fetched when a diagram first shows); a loader such as `() => import('mermaid')` draws them with
   * that engine instead. Off by default: they show as code.
   */
  mermaid?: boolean | MermaidLoader | null
  /**
   * Draw ```svg fences as pictures: a small schematic a model wrote by hand, kept to what draws
   * (no script, no link, nothing loaded) and shown as an image, a small one beside the text after
   * it. `true` fetches `@localix-ai/flowdown/pictures` the first time a document holds one, and
   * draws nothing in its place until then; pass `pictures` from it to have them in the first
   * render (a server). Off by default: they show as code. Teach it with
   * `answerFormatPrompt({ pictures: true })`.
   */
  pictures?: boolean | StageOption<Pictures>
  /** Highlight fenced code: `@localix-ai/flowdown/highlight`, or your own. Off by default. */
  highlight?: Highlighter | null
  /** The words the renderer adds (callout names, button labels), for a page in another language. */
  labels?: LabelOverrides
  /**
   * Rewrite or refuse a link or image URL. Omitted (or null), relative URLs and http, https,
   * mailto, irc, ircs and xmpp are kept and everything else is emptied (`javascript:`, `tel:` and
   * `data:` among them).
   */
  urlTransform?: UrlTransform | null
  className?: string
  /**
   * Leaves the `flowdown` class off the root element, so the package's stylesheet does not
   * apply: for a small surface that draws every element with `components` at its own scale.
   */
  unstyled?: boolean
}

export { draw, type BlockOptions } from './draw'

/** The package's own HTML stage, fetched as a chunk of its own the first time it is needed. */
const loadHtml = () => import('../html/index')

/** Every HTML5 named reference: ten kilobytes fetched the first time a document uses a rare one. */
const loadEntities = () =>
  import('../engine/entity-table').then((module) => {
    addEntities(module.ENTITY_TABLE)
    return module
  })

/** A page's own diagram, told whether its fence is the one still being written. */
function OwnDiagram({
  as: Page,
  source,
}: {
  as: NonNullable<MarkdownComponents['diagram']>
  source: string
}) {
  return <Page source={source} growing={useContext(GrowingFence)} />
}

/**
 * The elements a document is drawn with: the dialect's (callouts, tabs, code blocks), then the
 * page's. The fences that are not code (```mermaid, ```tree, and ```svg with `pictures`) are drawn
 * by `special`, outside both `pre` and `code`, so a page's own code block never receives a diagram.
 */
export function buildComponents(
  overrides: MarkdownComponents | undefined,
  /** What draws a ```svg fence: null draws it as code, `'loading'` nothing until it is here. */
  pictures: Pictures | 'loading' | null = null,
): {
  components: Components
  special: RenderOptions['special']
} {
  const { diagram: PageDiagram, tree: PageTree, ...elements } = overrides ?? {}
  return {
    components: {
      blockquote: Callout,
      table: Table,
      'answer-tabs': Tabs,
      'answer-tab': Tab,
      pre: CodeBlock,
      code: Code,
      ...elements,
    } as Components,
    special: (language, source) =>
      language === PICTURE_FENCE_LANGUAGE ? (
        pictures === null ? undefined : pictures === 'loading' ? null : (
          pictures.draw(react, source)
        )
      ) : language === DIAGRAM_FENCE_LANGUAGE ? (
        PageDiagram ? (
          <OwnDiagram as={PageDiagram} source={source} />
        ) : (
          <Diagram source={source} />
        )
      ) : PageTree ? (
        <PageTree source={source} />
      ) : (
        <FileTree source={source} />
      ),
  }
}

const NO_EXTENSIONS: Extension[] = []

/** A copy of a selection in the reply takes the reply's elements, not the page's styles. */
const copyFromReply = (event: { currentTarget: HTMLDivElement; nativeEvent: ClipboardEvent }) =>
  copySelection(event.currentTarget, event.nativeEvent)

/**
 * Markdown with the flowdown dialect: GitHub Markdown, callouts, steps, tabs, stats, pros and cons,
 * figures, file trees and, when the page supplies them, diagrams, formulas and highlighted code.
 *
 * The document is drawn as its top-level blocks, each remembered by its text: while a reply
 * streams, the blocks above its end do not change, and only the last one is parsed and drawn
 * again on each token.
 */
export function Markdown({
  children,
  streaming: arriving = false,
  smooth = false,
  caret: caretOption,
  components,
  extensions = NO_EXTENSIONS,
  headingIds = false,
  html = true,
  math: mathOption = null,
  mermaid = null,
  pictures = false,
  highlight = null,
  labels,
  urlTransform,
  className,
  unstyled = false,
}: MarkdownProps): ReactNode {
  // Paced, the reply is still "streaming" until all of it is shown, a moment after it ended.
  const [text, behind] = useSmoothText(
    children,
    arriving && smooth !== false,
    typeof smooth === 'number' ? smooth : DEFAULT_CATCH_UP_MS,
  )
  const streaming = arriving || behind
  const caret = caretOption ?? streaming
  // One document per `<Markdown>`: it completes the unfinished end of a streaming reply, cuts the
  // text into blocks and remembers them, so on the next token only the end of the reply is read.
  // Blocks that did not change come back as the same objects.
  const [doc] = useState(() => createDocument({ refs: true }))
  const {
    blocks,
    closer,
    growing: endsInFence,
    headingIds: ids,
  } = doc.update(text, {
    streaming,
    math: Boolean(mathOption),
    components: readsComponents(extensions),
    headingIds,
  })

  const [drawing] = useState(createDrawing)
  drawing.take(blocks)
  const [math, htmlStage, entities, pictureStage] = useStages<
    [Extension, Extension, object, Pictures]
  >([
    [mathOption, mathOption !== null && drawing.hasMath()],
    // Whether the document has HTML is decided for the whole of it, not per block: a tag still
    // being typed (`<div`) is its own block, and only the whole document says it is HTML.
    [html === true ? loadHtml : html === false ? null : html, html !== false && drawing.hasHtml()],
    // A name outside the common ones shows as written until the whole table is there.
    [loadEntities, !hasAllEntities() && drawing.hasRareEntity()],
    // What draws pictures, fetched with the first ```svg fence; until then the fence draws nothing.
    [
      pictures === true ? loadPictures : pictures === false ? null : pictures,
      pictures !== false && pictures !== null && drawing.hasPicture(),
    ],
  ])
  const labelValue = useMemo(() => mergeLabels(labels), [labels])
  const drawsPictures = Boolean(pictures)
  const pictureState = drawsPictures ? (pictureStage ?? 'loading') : null
  const options = useMemo<BlockOptions>(
    () => ({
      ...buildComponents(components, pictureState),
      pictures: drawsPictures,
      labels: labelValue,
      // Raw HTML is made into elements last, so every pass before it sees the text as written.
      extensions: [
        flowdownDialect,
        ...(math ? [math] : []),
        ...extensions,
        ...(htmlStage ? [htmlStage] : []),
      ],
      urlTransform: urlTransform ?? defaultUrlTransform,
      ownCode: Boolean(components?.pre || components?.code),
      ownTable: Boolean(
        components?.table || components?.thead || components?.tbody || extensions.length,
      ),
      ownList: extensions.length > 0,
    }),
    // `entities` is here so that blocks are read again once every name can be decoded.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [htmlStage, math, urlTransform, components, extensions, entities, labelValue, pictureState],
  )
  const context = useMemo<RenderContext>(() => {
    if (mermaid) setMermaidLoader(mermaid === true ? builtInDiagrams : mermaid)
    return { highlight, mermaid: mermaid ? 'page' : null }
  }, [highlight, mermaid])
  return (
    <LabelsContext.Provider value={labelValue}>
      <RenderContextValue.Provider value={context}>
        <div
          className={unstyled ? className : className ? `flowdown ${className}` : 'flowdown'}
          data-streaming={streaming || undefined}
          data-caret={(streaming && caret) || undefined}
          onCopy={copyFromReply}
        >
          {drawing.groupsOf(ids, closer, endsInFence, options)}
        </div>
      </RenderContextValue.Provider>
    </LabelsContext.Provider>
  )
}
