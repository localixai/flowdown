/**
 * The demo chat on a page (`?chat`): the turns of `demo/chat.ts`, streamed in one after another
 * as a model sends them, each reply with its own state. A message a reply sends appears as the
 * reader's, with a note where a model would answer. A click while they stream shows them whole.
 */
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'
import { WidgetsProvider } from '@localix-ai/flowdown/widgets/react'
import { useEffect, useRef, useState } from 'react'
import { chat, NO_MODEL } from '../chat'
import { lessonComponents, lessonExtensions } from './lesson'

interface Message {
  role: 'user' | 'reply'
  text: string
  shown: number
}

const start = (): Message[] =>
  chat.flatMap((turn) => [
    { role: 'user' as const, text: turn.question, shown: turn.question.length },
    { role: 'reply' as const, text: turn.reply, shown: 0 },
  ])

/** How near the end the reader must be for the page to keep following it. */
const NEAR = 120

const distanceToEnd = () =>
  document.documentElement.scrollHeight - window.innerHeight - window.scrollY

/**
 * While replies arrive, the page follows the end, once a frame, as a chat does; but only while
 * the reader is there. Scrolling up (wheel, touch, keys) leaves them where they read; scrolling
 * back down to the end follows again. The page never pulls against the reader.
 */
function useFollow(active: boolean) {
  const following = useRef(true)
  useEffect(() => {
    const check = () => requestAnimationFrame(() => (following.current = distanceToEnd() < NEAR))
    const up = (event: WheelEvent) => {
      if (event.deltaY < 0) following.current = false
      else check()
    }
    const key = (event: KeyboardEvent) => {
      if (['ArrowUp', 'PageUp', 'Home'].includes(event.key)) following.current = false
      else if (['ArrowDown', 'PageDown', 'End', ' '].includes(event.key)) check()
    }
    window.addEventListener('wheel', up, { passive: true })
    window.addEventListener('touchmove', check, { passive: true })
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('wheel', up)
      window.removeEventListener('touchmove', check)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    if (!active) return
    let frame = requestAnimationFrame(function follow() {
      if (following.current && distanceToEnd() > 1)
        window.scrollTo(0, document.documentElement.scrollHeight)
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [active])
}

export function Chat() {
  const [messages, setMessages] = useState(start)
  const streaming = messages.some(
    (message) => message.role === 'reply' && message.shown < message.text.length,
  )

  useEffect(() => {
    if (!streaming) return
    const timer = setInterval(() => {
      setMessages((now) => {
        const at = now.findIndex(
          (message) => message.role === 'reply' && message.shown < message.text.length,
        )
        if (at === -1) return now
        const next = [...now]
        next[at] = { ...now[at]!, shown: Math.min(now[at]!.text.length, now[at]!.shown + 9) }
        return next
      })
    }, 12)
    return () => clearInterval(timer)
  }, [streaming])

  useFollow(streaming)

  // While replies arrive, a click or a key anywhere shows them whole.
  useEffect(() => {
    if (!streaming) return
    const whole = () =>
      setMessages((now) => now.map((message) => ({ ...message, shown: message.text.length })))
    window.addEventListener('pointerdown', whole)
    window.addEventListener('keydown', whole)
    return () => {
      window.removeEventListener('pointerdown', whole)
      window.removeEventListener('keydown', whole)
    }
  }, [streaming])
  const send = (text: string) =>
    setMessages((now) => [
      ...now,
      { role: 'user', text, shown: text.length },
      { role: 'reply', text: NO_MODEL, shown: 0 },
    ])

  // Replies after the one still arriving are not drawn yet.
  const until = messages.findIndex(
    (message) => message.role === 'reply' && message.shown < message.text.length,
  )
  const visible = until === -1 ? messages : messages.slice(0, until + 1)

  return (
    <main className="chat chat-page">
      <header className="chat-head">
        <strong>flowdown · Generative Markdown</strong> <span>demo chat</span>
      </header>
      {visible.map((message, index) =>
        message.role === 'user' ? (
          <div className="question" key={index}>
            {message.text}
          </div>
        ) : (
          <div className="reply" key={index}>
            <WidgetsProvider reply={`m${index}`} onSend={send}>
              <Markdown
                streaming={message.shown < message.text.length}
                highlight={highlight}
                extensions={lessonExtensions}
                components={lessonComponents}
              >
                {message.text.slice(0, message.shown)}
              </Markdown>
            </WidgetsProvider>
          </div>
        ),
      )}
      {streaming && (
        <div className="chat-hint">replies are arriving… a click or a key shows them whole</div>
      )}
    </main>
  )
}
