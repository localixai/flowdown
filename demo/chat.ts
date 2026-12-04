/**
 * The demo's prepared chat: every kind of reply Generative Markdown draws, one turn after another.
 * The web page (`?chat`) and the terminal (`examples/tui/chat.ts`) open the same turns.
 */
import cards from './scenes/cards.md' with { type: 'text' }
import form from './scenes/form.md' with { type: 'text' }
import lesson from './scenes/lesson.md' with { type: 'text' }
import water from './scenes/water.md' with { type: 'text' }
import calculator from './chat/calculator.md' with { type: 'text' }
import quiz from './chat/quiz.md' with { type: 'text' }
import showcase from './chat/showcase.md' with { type: 'text' }

export interface Turn {
  question: string
  reply: string
}

/** A scene file is the question, a line `---`, then the reply. */
function turn(source: string): Turn {
  const at = source.indexOf('\n---\n')
  return { question: source.slice(0, at).trim(), reply: source.slice(at + 5).trim() }
}

/** The lesson without its quiz fence: the chat asks for the quiz as a turn of its own. */
const withoutQuiz = (t: Turn): Turn => ({
  ...t,
  reply: t.reply.replace(/```quiz[\s\S]*?```\s*/g, '').trim(),
})

export const chat: Turn[] = [
  withoutQuiz(turn(lesson)),
  turn(quiz),
  turn(form),
  turn(cards),
  turn(water),
  turn(calculator),
  turn(showcase),
]

/** What the chat answers a message a reply sent: the demo has no model behind it. */
export const NO_MODEL =
  '_No model is connected in the demo: a chat would send this message to it here, and it would answer._'
