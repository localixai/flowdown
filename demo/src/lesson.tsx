/**
 * The page's own widgets for the demo's scenes: what a host writes to draw its catalog. The library
 * knows neither `case` nor `word`; it reads them because this catalog names them.
 */
import { quiz } from '@localix-ai/flowdown/quiz'
import { quizComponents } from '@localix-ai/flowdown/quiz/react'
import { widgetComponents, widgets } from '@localix-ai/flowdown/widgets'
import { useAttributes, widgetsComponents, type UiProps } from '@localix-ai/flowdown/widgets/react'

export const lessonWidgets = widgets({
  catalog: {
    case: {
      kind: 'block',
      description:
        'One grammatical case of a word: the question it answers, the word in it, examples.',
      attributes: {
        color: {
          type: 'color',
          required: true,
          description: 'the colour this case has in the reply',
        },
        word: {
          type: 'text',
          required: true,
          description: 'the word with its article in this case',
        },
        title: { type: 'text', description: 'the case and its question' },
      },
    },
    word: {
      kind: 'inline',
      description: 'A word the reader can point at to see its translation.',
      attributes: { tr: { type: 'text', required: true, description: 'the translation' } },
    },
  },
})

export const lessonExtensions = [lessonWidgets, quiz()]

function CaseCard({ node, children }: UiProps) {
  const { color, word, title } = useAttributes(node)
  return (
    <div className="case-card" data-color={String(color)}>
      <div className="case-tile">{String(word ?? '')}</div>
      <div className="case-body">
        <div className="case-title">{String(title ?? '')}</div>
        {children}
      </div>
    </div>
  )
}

function Word({ node, children }: UiProps) {
  const { tr } = useAttributes(node)
  return (
    <button type="button" className="word" data-tr={String(tr ?? '')}>
      {children}
    </button>
  )
}

export const lessonComponents = {
  ...quizComponents,
  ...widgetsComponents,
  ...widgetComponents({ case: CaseCard, word: Word }),
}
