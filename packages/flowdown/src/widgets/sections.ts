/**
 * The parts of Generative Markdown a host may choose, each a section of the prompt and the forms
 * the parser reads for it: a page that only wants coloured words teaches and reads only those, and
 * a reply cannot use a form its model was never told of.
 */

/** The sections, in the order the prompt teaches them. */
export const WIDGET_SECTIONS = [
  'colors',
  'layout',
  'figures',
  'input',
  'forms',
  'state',
  'logic',
  'actions',
  'practice',
] as const

/** One part of Generative Markdown a host may choose. */
export type WidgetSection = (typeof WIDGET_SECTIONS)[number]

/**
 * The primitives each section reads: exactly the tags its lines of the prompt show, so a tag a
 * prompt teaches is a tag the parser of the same choice reads (`prompt.test.ts` holds them alike).
 */
export const SECTION_PRIMITIVES: Readonly<Record<WidgetSection, readonly string[]>> = {
  colors: [],
  layout: ['card', 'row', 'col', 'grid', 'grid-item', 'divider', 'title', 'caption', 'badge'],
  figures: ['metric', 'progress', 'chart'],
  input: ['slider', 'input', 'textarea', 'switch', 'button', 'pressable'],
  forms: ['form', 'input', 'textarea', 'button', 'radio-group', 'radio', 'checkbox'],
  state: ['state', 'let'],
  logic: [],
  actions: [],
  practice: [],
}

/** The sections a host chose, in the prompt's order, each once; all when it chose none. */
export function chosen(sections: readonly WidgetSection[] | undefined): Set<WidgetSection> {
  if (sections === undefined) return new Set(WIDGET_SECTIONS)
  return new Set(WIDGET_SECTIONS.filter((section) => sections.includes(section)))
}
