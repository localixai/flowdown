/**
 * `@localix-ai/flowdown/widgets`: Generative Markdown. A reply colours words, lays out
 * components, computes values, keeps state and reacts to the reader, in one stream of text that
 * any target draws: a page, a terminal, a native view. Nothing in it runs as code.
 *
 * - `[τον]{.blue}`: words in a hue of the palette, which the page's theme defines.
 * - `<card>…</card>`, `<slider bind="flow" min=2 max=20 />`: flowdown's primitives and the page's
 *   own widgets, from one catalog; a component holds Markdown up to its closing tag.
 * - `<state flow={10} />`, `<let cost={flow * 15 / 1000} />`, `{cost.toFixed(2)}`: values, kept
 *   current as the reader changes them.
 * - `{#each list as item}…{/each}`, `{#if test}…{:else}…{/if}`: repetition and choice.
 *
 * This entry knows no framework: it is the extension any target parses with, and the prompt that
 * teaches a model the catalog. The values are computed by `./expr` (also here); drawing them
 * with state is `@localix-ai/flowdown/widgets/react`.
 */
import type { Extension, Node } from '../engine/types'
import { checkCatalog, widgetTag, type Catalog, type WidgetSpec } from './catalog'
import { inlineTagRule, spanRule, valueRule } from './inline'
import { PRIMITIVES } from './primitives'
import { createComponentReader } from './pieces'
import { assignmentEnd, tagAttributes, type RawAttribute } from './tag'
import { widgetPrompt, type WidgetPromptOptions } from './prompt'
import { chosen, SECTION_PRIMITIVES, type WidgetSection } from './sections'

export { readAttributes, type Attributes } from './attributes'
export {
  PALETTE,
  isColor,
  widgetTag,
  type AttributeSpec,
  type AttributeType,
  type Catalog,
  type PaletteColor,
  type WidgetKind,
  type WidgetSpec,
} from './catalog'
export { evaluate, show } from './expr/evaluate'
export { isAction, type Action, type Scope, type Value } from './expr/value'
export { ExprError, parseExpr, type Expr } from './expr/parse'
export type { WidgetEvent, WidgetHost, WidgetPolicy, WidgetVerdict } from './host'
export { PRIMITIVES } from './primitives'
export { widgetPrompt, type WidgetPromptOptions } from './prompt'
export { WIDGET_SECTIONS, type WidgetSection } from './sections'
export type { RawAttribute } from './tag'

export interface WidgetsOptions {
  /** The page's own widgets by name, beside flowdown's primitives. */
  catalog?: Catalog
  /**
   * The parts of Generative Markdown read and taught (`WIDGET_SECTIONS`); all when not given. A
   * primitive is read only with a section that teaches it; the page's own catalog always.
   */
  sections?: readonly WidgetSection[]
  /** `[text]{.blue}` spans. On by default; false leaves the `colors` section out. */
  colors?: boolean
}

export interface WidgetsExtension extends Extension {
  /** Every component a reply may write: the primitives chosen and the page's own. */
  catalog: Catalog
  colors: boolean
  /** The sections chosen, in the prompt's order. */
  sections: readonly WidgetSection[]
  /** The section of a system prompt that teaches what this extension reads. */
  prompt: (options?: Pick<WidgetPromptOptions, 'header'>) => string
}

/**
 * A component or a block of logic made the element it is drawn as, through the whole tree; a
 * component's opening tag read into its attributes.
 */
function lower(node: Node): void {
  const component = node.data?.component as
    | { name: string; tag?: string; closed?: boolean; attributes?: Record<string, RawAttribute> }
    | undefined
  if (node.type === 'component' && component) {
    const { name, tag, closed } = component
    node.data = {
      ...node.data,
      // Made anew, not its tag deleted from it: an engine reads an object that lost a key slowly.
      component: tag === undefined ? component : { name, closed, attributes: tagAttributes(tag) },
      hName: widgetTag(name),
      hProperties: { className: ['fd-ui'], dataUi: name },
    }
  } else if (node.type === 'logic') node.data = { ...node.data, hName: 'fd-ui-logic' }
  else if (node.type === 'branch') node.data = { hName: 'fd-ui-branch' }
  if (node.children) for (const child of node.children) lower(child)
}

/**
 * The extension. Make it once (a module constant) and pass the same object on every render: a new
 * one reads every block again.
 */
export function widgets(options: WidgetsOptions = {}): WidgetsExtension {
  const own = checkCatalog(options.catalog ?? {}, PRIMITIVES)
  const sections = chosen(options.sections)
  if (options.colors === false) sections.delete('colors')
  const primitives = new Set([...sections].flatMap((section) => SECTION_PRIMITIVES[section]))
  const catalog: Catalog = {
    ...Object.fromEntries(Object.entries(PRIMITIVES).filter(([name]) => primitives.has(name))),
    ...own,
  }
  const colors = sections.has('colors')
  // `{value}` shows what `<state>` and `{#each}` name; without either it has nothing to show.
  const values = sections.has('state') || sections.has('logic')
  const names = (kind: WidgetSpec['kind']) =>
    Object.entries(catalog)
      .filter(([, spec]) => spec.kind === kind)
      .map(([name]) => name)
  const inline = new Set(names('inline'))
  // What holds nothing ends where its tag ends: one left unclosed never takes the rest of a reply.
  const empty = Object.entries(catalog)
    .filter(([, spec]) => spec.kind === 'block' && spec.empty === true)
    .map(([name]) => name)
  return {
    name: 'widgets',
    catalog,
    colors,
    tags: { block: names('block'), inline: [...inline], empty, assignment: assignmentEnd },
    sections: [...sections],
    logic: sections.has('logic'),
    inline: [...(colors ? [spanRule] : []), ...(values ? [valueRule] : []), inlineTagRule(inline)],
    transform: (root) => lower(root),
    reader: () => createComponentReader(empty),
    prompt: (prompt = {}) => widgetPrompt(own, { ...prompt, sections: [...sections] }),
  }
}

/** A page's components by widget name, as the keys `<Markdown components>` looks them up by. */
export function widgetComponents<C>(byName: Record<string, C>): Record<string, C> {
  const out: Record<string, C> = {}
  for (const [name, component] of Object.entries(byName)) out[widgetTag(name)] = component
  return out
}
