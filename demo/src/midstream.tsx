/**
 * `?midstream`: replies stopped in the middle of their syntax, as the model has sent them and as
 * `<Markdown streaming>` draws them at that moment. Nothing here is staged but where they stop.
 */
import { Markdown } from '@localix-ai/flowdown'
import { highlight } from '@localix-ai/flowdown/highlight'

const CUTS = [
  'It is **safe to repeat**: see [the guide](https',
  '| Plan | Seats | Price |\n| --- | ---: | ---: |\n| Free | 1 | $0 |\n| Team | 10 | $4',
  '```ts\nconst port = Number(env.PORT)\nserve({ port, fetch',
]

export function Midstream() {
  return (
    <main className="midstream" data-scene>
      <p>The model has sent</p>
      <p>The reader sees</p>
      {CUTS.map((text) => (
        <div className="midstream-cut" key={text}>
          <pre>{text}</pre>
          <Markdown streaming highlight={highlight}>
            {text}
          </Markdown>
        </div>
      ))}
    </main>
  )
}
