/**
 * `@localix-ai/flowdown/prompt`: the instructions that teach a model to write the dialect.
 *
 * A model writes the forms it was told about and no others: without these lines, a renderer's
 * steps, tabs and callouts go unused, and a reply's shape is whatever the model defaults to
 * (headings on a two-line answer, bullet lists where a comparison belonged, a warning buried
 * mid-paragraph). Every marker and example here is read from `dialect.ts`, the file the renderer
 * reads too, and the tests render each example: the prompt cannot teach a form that would print as
 * raw text.
 *
 * Plain text, no dependencies, safe on a server. Every character rides every request's prompt, so
 * a rule is one line, and only the forms a model cannot know are shown in full.
 */
import {
  ANSWER_FORM_EXAMPLES,
  CALLOUT_KINDS,
  DIAGRAM_FENCE_LANGUAGE,
  DIAGRAM_KINDS,
  PICTURE_FENCE_LANGUAGE,
  TREE_FENCE_LANGUAGE,
} from '../dialect'

// The names a prompt of your own builds its lines from, the same ones the renderer reads.
export {
  ANSWER_FORM_EXAMPLES,
  CALLOUT_KINDS,
  DIAGRAM_FENCE_LANGUAGE,
  DIAGRAM_KINDS,
  PICTURE_FENCE_LANGUAGE,
  TREE_FENCE_LANGUAGE,
  type CalloutKind,
} from '../dialect'

export interface AnswerFormatOptions {
  /** The section's heading line. */
  header?: string
  /** Mention `$…$` math. Off by default, like `<Markdown math>`: turn both on together. */
  math?: boolean
  /** Teach ```mermaid diagrams. Off by default, like `<Markdown mermaid>`: turn both on together. */
  diagrams?: boolean
  /** Teach ```svg pictures. Off by default, like `<Markdown pictures>`: turn both on together. */
  pictures?: boolean
}

export const ANSWER_FORMAT_HEADER = '# Answer formatting'

/** An example under its rule line, two spaces in, blank lines kept blank. */
const shown = (lines: readonly string[]) =>
  lines.map((line) => (line ? `  ${line}` : '')).join('\n')

/**
 * One line for the rules at the top of a system prompt. Described only in a section further down,
 * the forms read as an optional reference: a model still answered "plan by day" with a numbered
 * list and "worth it?" with prose. Stated among the leading rules, they are part of answering.
 */
export function answerFormsPrinciple(header = ANSWER_FORMAT_HEADER): string {
  return `- Shape every reply with the forms in "${header.replace(/^#+\s*/, '')}": the reader sees them drawn, and a plain list or table where a form fits is a formatting defect.`
}

/** The section that teaches the dialect, ready to place in a system prompt. */
export function answerFormatPrompt({
  header = ANSWER_FORMAT_HEADER,
  math = false,
  diagrams = false,
  pictures = false,
}: AnswerFormatOptions = {}): string {
  const markers = CALLOUT_KINDS.map((kind) => `[!${kind.toUpperCase()}]`).join(' ')
  const { comparison, verdict, steps, stats, details, sources } = ANSWER_FORM_EXAMPLES
  const lines = [
    header,
    answerFormsPrinciple(header),
    // Word for word the line the widgets' prompt opens with: composed, the two say it once.
    'Replies render as GitHub Markdown.',
    `${math ? 'Math is written $…$. ' : ''}The forms below come on top of it; the user's style preferences override them.`,
    // A decision list, read top-down, first match wins. A catalogue of forms made "compare options
    // in a table" the only rule a "compare X and Y" request matched, and every comparison a table.
    'Match the content to the first form that fits; a table or list is the fallback. Write a marker as its own quote line, the content unquoted after it.',
    '- Lead with the answer. Short replies use prose; long ones use `##` per thread, short paragraphs and selective bold.',
    `- Options compared (X vs Y, which to use) or variants (per OS, language): a tab per option, \`#### Label\`; a compared option holds its sides. After them a \`---\`, then one line on when to pick which:\n${shown(comparison)}`,
    `- One option weighed (should I, is it worth it): its sides, then the verdict:\n${shown(verdict)}`,
    `- Stages in order (a plan, recovery, schedule, by day, a procedure): steps, never a numbered list:\n${shown(steps)}`,
    `- Headline figures (speedups, sizes, key numbers): stats:\n${shown(stats)}`,
    '- Exact values across options (specs, prices, limits): a table.',
    `- A risk or key aside: one or two callouts, quotes starting \`> [!KIND]\` (${markers}); text after the marker titles it.`,
    `- Long secondary material (a full log, raw output, a derivation): folded, its content quoted:\n${shown(details)}`,
    `- Pages the reply draws on: sources, last:\n${shown(sources)}`,
    `- A directory layout: a \`\`\`${TREE_FENCE_LANGUAGE} fence of \`├──\`/\`└──\` lines. Things to do: \`- [ ] item\`.`,
    '- Code for a file names it: ```ts title="src/app.ts". A change to code: a ```diff fence.',
  ]
  if (diagrams) {
    lines.push(
      `- Draw what a picture explains better in a \`\`\`${DIAGRAM_FENCE_LANGUAGE} fence (${DIAGRAM_KINDS.join(', ')}); quote labels with punctuation.`,
      '- Draw proactively for branching flows, structure and data; prefer one useful picture over ASCII art. Use supplied data; label illustrative data. Never claim an unsupported chart type.',
    )
  }
  if (pictures) {
    lines.push(
      `- Where something is or what shape it has (an organ or muscle, a part of a device, a layout): a small schematic in a \`\`\`${PICTURE_FENCE_LANGUAGE} fence right before the text about it: hand-written SVG under 2 KB, a viewBox, under 160px wide. The thing's real outline in curves (shoulders and waist, not a box), a few landmarks in thin muted strokes, the part in question in one accent colour at its true place and side (seen from behind, the person's left is on the left), text in currentColor, a label of at most three words below, inside the viewBox.`,
      '- Never a picture for decoration, a photo, or a chart another form draws.',
    )
  }
  lines.push('- Quote attribution: `> — Author`. Image caption: `![alt](url "Caption")`.')
  return lines.join('\n')
}

/**
 * Sections of a system prompt joined into one, in order: this package's `answerFormatPrompt()`,
 * a widgets extension's `prompt()`, any of the host's own. A part left out (`false`, `null`,
 * `undefined`, `''`) is skipped, so a host builds the list from its settings; a line one part
 * already said is not said again (the base line both prompts open with). A part alone comes back
 * as it is, trimmed.
 */
export function composePrompt(...parts: (string | false | null | undefined)[]): string {
  const said = new Set<string>()
  const out: string[] = []
  for (const part of parts) {
    if (typeof part !== 'string' || part.trim() === '') continue
    const lines = part.trim().split('\n')
    const kept = lines.filter((line) => line.trim() === '' || !said.has(line))
    for (const line of lines) said.add(line)
    out.push(
      kept
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    )
  }
  return out.join('\n\n')
}
