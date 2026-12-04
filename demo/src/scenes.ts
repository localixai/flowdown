import terminalReply from '../../examples/tui/reply.md' with { type: 'text' }
import basics from '../review/basics.md' with { type: 'text' }
import folded from '../review/folded.md' with { type: 'text' }
import forms from '../review/forms.md' with { type: 'text' }
import code from '../scenes/code.md' with { type: 'text' }
import diagram from '../scenes/diagram.md' with { type: 'text' }
import hero from '../scenes/hero.md' with { type: 'text' }
import lesson from '../scenes/lesson.md' with { type: 'text' }
import landing from '../scenes/landing.md' with { type: 'text' }
import play from '../scenes/play.md' with { type: 'text' }
import water from '../scenes/water.md' with { type: 'text' }
import form from '../scenes/form.md' with { type: 'text' }
import cards from '../scenes/cards.md' with { type: 'text' }
import a1 from '../scenes/exp-A1.md' with { type: 'text' }
import a2 from '../scenes/exp-A2.md' with { type: 'text' }
import a3 from '../scenes/exp-A3.md' with { type: 'text' }
import h1 from '../scenes/exp-H1.md' with { type: 'text' }
import h2 from '../scenes/exp-H2.md' with { type: 'text' }
import h3 from '../scenes/exp-H3.md' with { type: 'text' }
import mathScene from '../scenes/math.md' with { type: 'text' }
import sources from '../scenes/sources.md' with { type: 'text' }
import steps from '../scenes/steps.md' with { type: 'text' }
import viewer from '../scenes/viewer.md' with { type: 'text' }

/** A scene file is the question, a line `---`, then the reply. */
function scene(source: string) {
  const at = source.indexOf('\n---\n')
  return { question: source.slice(0, at).trim(), reply: source.slice(at + 5).trim() }
}

export const scenes: Record<string, { question: string; reply: string }> = {
  hero: scene(hero),
  steps: scene(steps),
  code: scene(code),
  diagram: scene(diagram),
  sources: scene(sources),
  viewer: scene(viewer),
  math: scene(mathScene),
  lesson: scene(lesson),
  water: scene(water),
  // The site's card for Generative Markdown, drawn alone (`site-landing-dark.png`).
  landing: scene(landing),
  // A reply worked by the pointer: a question answered, a slider dragged, a button pressed.
  play: scene(play),
  form: scene(form),
  cards: scene(cards),
  A1: scene(a1),
  A2: scene(a2),
  A3: scene(a3),
  H1: scene(h1),
  H2: scene(h2),
  H3: scene(h3),
  // The reply `examples/tui` streams into a terminal, shown beside that recording; no question.
  pair: { question: '', reply: terminalReply.trim() },
}

/** Every form at once, for looking at (`bun run review`); not in the README. */
export const reviewScenes: Record<string, { question: string; reply: string }> = {
  basics: scene(basics),
  forms: scene(forms),
  folded: scene(folded),
}
