/**
 * The catalog: every component a reply may write, flowdown's primitives and the page's own, each
 * with the attributes it takes. The parser reads only names in it, the prompt that teaches a model
 * is written from it, and a renderer draws each name its own way.
 */

/**
 * The named hues a reply may colour text with. Names, never values: the page's theme says what
 * `blue` is in light and in dark (`--fd-blue`), so a reply cannot pick a colour that is unreadable
 * on the page.
 */
export const PALETTE = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'gray',
] as const
export type PaletteColor = (typeof PALETTE)[number]

export const isColor = (value: unknown): value is PaletteColor =>
  typeof value === 'string' && (PALETTE as readonly string[]).includes(value)

/**
 * What an attribute's value is: text, a number, a hue, one of a list, a variable it binds to, an
 * action run on an event, or any value (a list of data).
 */
export type AttributeType =
  | 'text'
  | 'number'
  | 'boolean'
  | 'color'
  | 'bind'
  | 'action'
  | 'any'
  | readonly string[]

export interface AttributeSpec {
  type: AttributeType
  required?: boolean
  /** A few words for the prompt. */
  description?: string
}

/**
 * - `block`: a line opens it, and it holds Markdown and other components up to its closing tag.
 * - `inline`: it stands inside a line of text, `<badge color=green>A2</badge>`.
 */
export type WidgetKind = 'block' | 'inline'

export interface WidgetSpec {
  kind: WidgetKind
  /** One line for the prompt: what it is for, when a model should write it. */
  description: string
  attributes?: Record<string, AttributeSpec>
  /** It holds nothing and is written `<name … />`. */
  empty?: boolean
  /** The component as a model should write it, shown in the prompt. */
  example?: string
}

export type Catalog = Record<string, WidgetSpec>

const WIDGET_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/** Names React and the DOM give their own meaning to: no attribute may be one. */
const RESERVED = new Set([
  'children',
  'key',
  'ref',
  'node',
  'style',
  'class',
  'classname',
  'innerhtml',
  'dangerouslysetinnerhtml',
])

/** The catalog as given, every name checked once: a mistake is the host's, said at once. */
export function checkCatalog(catalog: Catalog, primitives: Catalog): Catalog {
  for (const [name, spec] of Object.entries(catalog)) {
    if (!WIDGET_NAME.test(name)) throw new Error(`flowdown widgets: "${name}" is not a widget name`)
    if (Object.hasOwn(primitives, name))
      throw new Error(`flowdown widgets: "${name}" is a primitive of flowdown`)
    for (const key of Object.keys(spec.attributes ?? {}))
      if (RESERVED.has(key.toLowerCase()) || !/^[a-z][\w-]*$/i.test(key))
        throw new Error(`flowdown widgets: "${name}" cannot take an attribute "${key}"`)
  }
  return catalog
}

/** The element a component is drawn as, and the key of its component in `components`. */
export const widgetTag = (name: string) => `fd-ui-${name}`
