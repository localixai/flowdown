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
import { widgetPrompt, type WidgetPromptOptions } from './prompt'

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
export { evaluate, isAction, show, type Action, type Scope, type Value } from './expr/evaluate'
export { ExprError, parseExpr, type Expr } from './expr/parse'
export { PRIMITIVES } from './primitives'
export { widgetPrompt, type WidgetPromptOptions } from './prompt'
export type { RawAttribute } from '../engine/component'

export interface WidgetsOptions {
  /** The page's own widgets by name, beside flowdown's primitives. */
  catalog?: Catalog
  /** `[text]{.blue}` spans. On by default. */
  colors?: boolean
}

export interface WidgetsExtension extends Extension {
  /** Every component a reply may write: the primitives and the page's own. */
  catalog: Catalog
  colors: boolean
  /** The section of a system prompt that teaches the colours and the catalog. */
  prompt: (options?: Omit<WidgetPromptOptions, 'colors'>) => string
}

/** A component or a block of logic made the element it is drawn as, through the whole tree. */
function lower(node: Node): void {
  const component = node.data?.component as { name: string } | undefined
  if (node.type === 'component' && component)
    node.data = {
      ...node.data,
      hName: widgetTag(component.name),
      hProperties: { className: ['fd-ui'], dataUi: component.name },
    }
  else if (node.type === 'logic') node.data = { ...node.data, hName: 'fd-ui-logic' }
  else if (node.type === 'branch') node.data = { hName: 'fd-ui-branch' }
  for (const child of node.children ?? []) lower(child)
}

/**
 * The extension. Make it once (a module constant) and pass the same object on every render: a new
 * one reads every block again.
 */
export function widgets(options: WidgetsOptions = {}): WidgetsExtension {
  const own = checkCatalog(options.catalog ?? {}, PRIMITIVES)
  const catalog: Catalog = { ...PRIMITIVES, ...own }
  const colors = options.colors !== false
  const names = (kind: WidgetSpec['kind']) =>
    Object.entries(catalog)
      .filter(([, spec]) => spec.kind === kind)
      .map(([name]) => name)
  const inline = new Set(names('inline'))
  return {
    name: 'widgets',
    catalog,
    colors,
    tags: { block: names('block'), inline: [...inline] },
    logic: true,
    inline: [...(colors ? [spanRule] : []), valueRule, inlineTagRule(inline)],
    transform: (root) => lower(root),
    prompt: (prompt = {}) => widgetPrompt(own, { ...prompt, colors }),
  }
}

/** A page's components by widget name, as the keys `<Markdown components>` looks them up by. */
export function widgetComponents<C>(byName: Record<string, C>): Record<string, C> {
  const out: Record<string, C> = {}
  for (const [name, component] of Object.entries(byName)) out[widgetTag(name)] = component
  return out
}
