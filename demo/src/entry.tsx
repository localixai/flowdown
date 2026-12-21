/**
 * One scene of the demo: `?scene=hero&theme=dark`. With `&stream`, the reply starts empty and
 * `window.demo.show(text, streaming)` sets it, so the capture script can stream it frame by frame.
 * With `&black`, the page is black, as a terminal beside it is. `?chat` is the demo chat instead, `?tile=steps`
 * a tile of the README's gallery and `?midstream` replies stopped mid-syntax.
 */
import '@localix-ai/flowdown/math.css'
import '@localix-ai/flowdown/styles.css'
import '@localix-ai/flowdown/quiz.css'
import '@localix-ai/flowdown/widgets.css'
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { lessonComponents, lessonExtensions } from './lesson'
import { QuizProvider } from '@localix-ai/flowdown/quiz/react'
import { WidgetsProvider } from '@localix-ai/flowdown/widgets/react'
import { reviewScenes, scenes, tiles } from './scenes'
import { Chat } from './chat'
import { Midstream } from './midstream'

declare global {
  interface Window {
    demo: { show: (text: string, streaming: boolean) => void; reply: string }
  }
}

const params = new URLSearchParams(location.search)
const scene =
  tiles[params.get('tile') ?? ''] ??
  reviewScenes[params.get('review') ?? ''] ??
  scenes[params.get('scene') ?? 'hero'] ??
  scenes.hero!
document.documentElement.dataset.theme = params.get('theme') === 'dark' ? 'dark' : 'light'
if (params.has('black')) document.documentElement.dataset.backdrop = 'black'
if (params.has('tile')) document.documentElement.dataset.tile = ''
const streamed = params.has('stream')
const lesson = true

const math = () => import('@localix-ai/flowdown/math')
const html = () => import('@localix-ai/flowdown/html')

function Scene() {
  const [reply, setReply] = useState({ text: streamed ? '' : scene.reply, streaming: false })
  useEffect(() => {
    window.demo = { show: (text, streaming) => setReply({ text, streaming }), reply: scene.reply }
  }, [])
  return (
    <main className="chat" data-scene>
      {scene.question && <div className="question">{scene.question}</div>}
      <div className="reply">
        <WidgetsProvider onSend={(text) => console.log('send:', text)}>
          <QuizProvider>
            <Markdown
              streaming={reply.streaming}
              math={math}
              html={html}
              mermaid
              pictures
              highlight={highlight}
              {...(lesson ? { extensions: lessonExtensions, components: lessonComponents } : {})}
            >
              {reply.text}
            </Markdown>
          </QuizProvider>
        </WidgetsProvider>
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  params.has('chat') ? <Chat /> : params.has('midstream') ? <Midstream /> : <Scene />,
)
