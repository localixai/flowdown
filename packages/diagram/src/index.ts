/**
 * `@localix-ai/diagram`: Mermaid diagrams as agents write them, every kind Mermaid has, for a page
 * and for a terminal, from one layout.
 *
 * - `toSVG(source, { columns, title })`: an SVG document for a page, or null when the source is
 *   not a diagram this reads (the caller shows the source).
 * - `drawDiagram(source, columns)` (also `@localix-ai/diagram/terminal`): terminal rows.
 *
 * Reads any text and never throws; every construct read has a bound.
 */
import { drawDiagram } from './terminal/index'
import { cellsToSVG, COLOUR_NAMES } from './svg'
import { pieSVG, SLICE_NAMES } from './pie-svg'

export interface SVGOptions {
  /**
   * The widest the drawing may run, in cells of a label's letter (8.4 px each): past it a graph is
   * laid out tighter, and one that cannot fit is written as an outline. 120 by default.
   */
  columns?: number
  /** The diagram's accessible name. */
  title?: string
  /**
   * What a colour of the drawing is written as: called with its name, the class it goes by without
   * `fd-diagram-` (`c0`, `cyan`, `bar`), and the colour itself. `var(--brand, #3e63dd)` lets a page
   * choose it. The colour itself by default.
   */
  colour?: (name: string, value: string) => string
}

/** `svg` with each colour as `colour` writes it. No text reads as one: its quotes are escaped. */
const recoloured = (
  svg: string,
  names: ReadonlyMap<string, string>,
  colour: SVGOptions['colour'],
): string =>
  colour
    ? svg.replace(
        / (fill|stroke|color)="(#[\da-f]{6})"/g,
        (_, attribute: string, value: string) => {
          const name = names.get(value)
          return ` ${attribute}="${name === undefined ? value : colour(name, value)}"`
        },
      )
    : svg

/** `source` as an SVG document, or null when it is not a diagram this reads. */
export function toSVG(source: string, options: SVGOptions = {}): string | null {
  const pie = pieSVG(source, options.title ?? '')
  if (pie !== undefined) return pie && recoloured(pie, SLICE_NAMES, options.colour)
  const lines = drawDiagram(source, options.columns ?? 120)
  return lines && recoloured(cellsToSVG(lines, options.title ?? ''), COLOUR_NAMES, options.colour)
}

export { drawDiagram } from './terminal/index'
export type { Line, Span, Style } from './style'
