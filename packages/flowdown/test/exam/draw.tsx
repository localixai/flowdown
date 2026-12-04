/**
 * Exam (protected): a reply with widgets drawn on a page (React's static markup, the HTML stage
 * given) and in a terminal, and what of its source would show if it leaked: a tag, a marker of
 * logic, a value's braces, a colour's span.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import type { Extension } from '../../src/engine'
import { html } from '../../src/html'
import { Markdown } from '../../src/index'
import { createTerminalView, lineText, type Line } from '../../src/tui'
import { PRIMITIVES, widgets, type Catalog } from '../../src/widgets'
import { widgetsComponents } from '../../src/widgets-react'
import { createTerminal, Provider, type Host } from './contract'

const HTML_ELEMENTS = new Set(
  'a abbr b blockquote br code del details div em h1 h2 h3 h4 h5 h6 hr i img kbd li ol p pre s small span strong sub summary sup table tbody td th thead tr u ul'.split(
    ' ',
  ),
)

/**
 * A catalog of the page's own widgets for a reply of the demo or the docs: every tag it writes
 * that is neither a primitive nor HTML, as a block (a lowercase name inside a line as one inline).
 */
export function catalogOf(markdown: string, inline: readonly string[] = ['word']): Catalog {
  const own: Catalog = {}
  for (const hit of markdown.matchAll(/<([a-z][a-z0-9]*(?:-[a-z0-9]+)*)[\s/>]/g)) {
    const name = hit[1]!
    if (Object.hasOwn(PRIMITIVES, name) || HTML_ELEMENTS.has(name)) continue
    own[name] = {
      kind: inline.includes(name) ? 'inline' : 'block',
      description: `The page's own ${name}.`,
    }
  }
  return own
}

export interface DrawOptions {
  extensions?: Extension[]
  streaming?: boolean
  host?: Host
  width?: number
}

const extensionsFor = (markdown: string, options: DrawOptions): Extension[] =>
  options.extensions ?? [widgets({ catalog: catalogOf(markdown) })]

/** The reply as a page's static markup, inside a provider. */
export function drawPage(markdown: string, options: DrawOptions = {}): string {
  return renderToStaticMarkup(
    <Provider {...options.host}>
      <Markdown
        html={html}
        streaming={options.streaming ?? false}
        extensions={extensionsFor(markdown, options)}
        components={widgetsComponents}
      >
        {markdown}
      </Markdown>
    </Provider>,
  )
}

/** The reply drawn in a terminal: its rows, and their text. */
export function drawTerminal(
  markdown: string,
  options: DrawOptions = {},
): { rows: Line[]; text: string } {
  const ui = createTerminal(options.host ?? {})
  const view = createTerminalView({
    width: options.width ?? 80,
    extensions: extensionsFor(markdown, options),
    components: ui.components,
  })
  const rows = ui.frame(() => view.render(markdown, { streaming: options.streaming ?? false }))
  return { rows, text: rows.map(lineText).join('\n') }
}

/** The text a page shows: its markup without tags, its references read back. */
export const shownText = (markup: string): string =>
  markup
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&')

/** What of the source shows as text: a tag, a marker of logic, a value, a colour's span. */
export function leaks(text: string): string[] {
  const found: string[] = []
  for (const pattern of [
    /<\/?[a-z][a-z0-9-]*/g,
    /\{[#/:][a-z]*/g,
    /\]\{/g,
    /\{\.[a-z]*/g,
    /\{[A-Za-z_$][\w$.]*(?:\(|\}|$)/g,
  ])
    for (const hit of text.matchAll(pattern)) found.push(hit[0])
  return found
}

/** Leaks of a page's markup. */
export const pageLeaks = (markup: string): string[] => leaks(shownText(markup))
