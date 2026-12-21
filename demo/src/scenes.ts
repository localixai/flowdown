import basics from '../review/basics.md' with { type: 'text' }
import folded from '../review/folded.md' with { type: 'text' }
import forms from '../review/forms.md' with { type: 'text' }
import stress from '../review/stress.md' with { type: 'text' }
import code from '../scenes/code.md' with { type: 'text' }
import diagram from '../scenes/diagram.md' with { type: 'text' }
import hero from '../scenes/hero.md' with { type: 'text' }
import lesson from '../scenes/lesson.md' with { type: 'text' }
import play from '../scenes/play.md' with { type: 'text' }
import tour from '../scenes/tour.md' with { type: 'text' }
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
import tileScenes from '../scenes/tiles.md' with { type: 'text' }
import picture from '../scenes/picture.md' with { type: 'text' }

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
  // A real model's answer with a schematic it drew itself in a ```svg fence.
  picture: scene(picture),
  lesson: scene(lesson),
  water: scene(water),
  // A reply worked by the pointer: a question answered, a slider dragged, a button pressed.
  play: scene(play),
  // The README's first picture, streamed and worked on a page and in a terminal at once.
  tour: scene(tour),
  form: scene(form),
  cards: scene(cards),
  A1: scene(a1),
  A2: scene(a2),
  A3: scene(a3),
  H1: scene(h1),
  H2: scene(h2),
  H3: scene(h3),
}

/** The README's gallery (`src/tiles.ts`): a reply each, with no question, under `=== name`. */
export const tiles = Object.fromEntries(
  tileScenes
    .split(/^=== /m)
    .slice(1)
    .map((part) => {
      const at = part.indexOf('\n')
      return [part.slice(0, at), { question: '', reply: part.slice(at + 1).trim() }]
    }),
)

/** Every form at once, for looking at (`bun run review`); not in the README. */
export const reviewScenes: Record<string, { question: string; reply: string }> = {
  basics: scene(basics),
  forms: scene(forms),
  // Long words, wide tables, deep lists: what breaks a layout.
  stress: scene(stress),
  folded: scene(folded),
}
