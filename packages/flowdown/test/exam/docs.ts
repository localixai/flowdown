/**
 * Exam (protected): replies with widgets, as a model writes them, for the streaming, limits and
 * speed checks. They hold no `<`, `{` or `]{` of their own outside the forms they write, so any
 * that shows on a page leaked from the source.
 */
import { seeded } from '../random'

export const LESSON = `How does Greek mark the case of a word? Look at **o filos**, a friend: the article and the ending change together. Here [green]{.green} is the nominative, [blue]{.blue} the accusative, [orange]{.orange .mark} the genitive.

<card>
<title size=lg>The friend</title>
<row justify=between>
<badge color=green>nominative</badge> <badge color=blue>accusative</badge>
</row>

- [o]{.green} fil[os]{.green}: the friend comes.
- [ton]{.blue} fil[o]{.blue}: I see the friend.
- [tou]{.orange} fil[ou]{.orange}: the friend's house.

<caption>The article tells the case before the ending does.</caption>
</card>

Say each one aloud, then write your own sentence.
`

export const WATER = `Your boiler runs the tap for a while before the water is hot. Move the sliders: everything below follows.

<state flow={10} minutes={15} tariff={2} />
<let litres={flow * minutes} />
<let cost={litres * tariff / 1000} />

<card title="Water before it is hot">
<slider bind="flow" min=2 max=20 step=1 label="Flow, litres a minute" />
<slider bind="minutes" min=1 max=30 label="Minutes" />
<grid columns=2>
<metric label="Litres" value={litres} unit="l" />
<metric label="Cost" value={cost.toFixed(2)} unit="EUR" />
</grid>
<progress value={minutes} max={30} />
{#if cost > 0.5}
That is [a lot]{.orange} for one shower.
{:else}
That is [fine]{.green}.
{/if}
</card>
`

export const KEYPAD = `A calculator you can press.

<state shown="0" />
<let press={(k) => shown === "0" ? k : shown + k} />

<card size=sm>
<title size=2xl align=end>{shown}</title>
<row>
<button size=lg onpress={set(shown, press("7"))}>7</button><button size=lg onpress={set(shown, press("8"))}>8</button><button size=lg onpress={set(shown, press("9"))}>9</button>
</row>
<row>
<button size=lg onpress={set(shown, press("4"))}>4</button><button size=lg onpress={set(shown, press("5"))}>5</button><button size=lg onpress={set(shown, press("6"))}>6</button>
</row>
<row>
<button size=lg variant=ghost onpress={set(shown, "0")}>C</button><button size=lg onpress={set(shown, press("0"))}>0</button><button size=lg variant=solid onpress={send(\`What is \${shown}?\`)}>Ask</button>
</row>
</card>
`

export const FORM = `Answer a few questions and I will write your text for the exam.

<state name="Ann" age={29} family="" reasons={["I live here"]} />

<form onsubmit={send("My answers", { name, age, family, reasons })}>
<input bind="name" label="Name" />
<input bind="age" label="Age" />
<radio-group bind="family">
<radio value="single">Single</radio>
<radio value="married">Married</radio>
</radio-group>
<checkbox bind="reasons" value="I live here">I live here</checkbox>
<checkbox bind="reasons" value="work">For work</checkbox>
<textarea bind="more" rows=3 placeholder="Anything else" />
<button submit>Send</button>
</form>
`

export const QUIZ = `Pick the word that fits after **vlepo**, I see.

<state answer="" />

<card>
<title>I see ___ brother.</title>
<radio-group bind="answer">
{#each ["o adelfos", "ton adelfo", "tou adelfou"] as option, i}
<radio value={option}>{i + 1}. {option}</radio>
{/each}
</radio-group>
{#if answer === "ton adelfo"}
[Right.]{.green} After vlepo comes the accusative.
{:else}
{#if answer !== ""}
[Not quite.]{.orange} Who do I see? [ton]{.blue} adelfo.
{/if}
{/if}
</card>
`

export const CARDS = `Turn a card to see the word; mark the ones you know.

<let cards={[["me lene", "my name is"], ["ime", "I am"], ["meno", "I live"]]} />
<state i={0} flip={false} known={[]} />

<card>
<pressable onpress={toggle(flip)}>
{#if flip}
<title>{cards[i][1]}</title>
{:else}
<title>{cards[i][0]}</title>
{/if}
</pressable>
<progress value={known.length} max={cards.length} />
<row justify=between><button onpress={seq(set(known, [...known, i]), set(i, (i + 1) % cards.length), set(flip, false))}>I know it</button><button onpress={seq(set(i, (i + 1) % cards.length), set(flip, false))}>Again</button></row>
</card>
`

/** The replies by name. */
export const REPLIES: Record<string, string> = {
  lesson: LESSON,
  water: WATER,
  keypad: KEYPAD,
  form: FORM,
  quiz: QUIZ,
  cards: CARDS,
}

/** A reply of widgets about `bytes` long: the replies above, numbered so no two are alike. */
export function widgetReply(bytes: number): string {
  const parts: string[] = []
  let size = 0
  for (let n = 0; size < bytes; n++) {
    const source = Object.values(REPLIES)[n % 6]!
    const part = source
      .replace(
        /\b(flow|minutes|tariff|litres|cost|shown|press|answer|cards|known|flip|name|age|family|reasons)\b/g,
        `$1${n}`,
      )
      .replace(/\bi\b(?=[ }=,)\]%+])/g, `i${n}`)
    parts.push(`## Part ${n + 1}\n\n${part}`)
    size += part.length + 12
  }
  return parts.join('\n')
}

const PLAIN = `## Notes on the plan

The migration runs **at night**, when the writers are stopped. It takes about an hour, and the
table is locked while it runs. Check the [runbook](https://example.com/runbook) first.

- Stop the writers and wait for the queue to drain.
- Run the migration with \`--dry-run\`, then for real.
- Start the writers again and watch the error rate.

1. Back up the database.
2. Migrate.
3. Verify the row counts match.

> Keep a terminal open on the logs: a stuck lock shows there first.

| Step | Time | Who |
| --- | --- | --- |
| Backup | 10 min | ops |
| Migrate | 40 min | ops |
| Verify | 10 min | dev |

\`\`\`sql
select count(*) from orders where created_at > now() - interval '1 day';
\`\`\`

`

/** A reply of plain Markdown about `bytes` long. */
export function plainReply(bytes: number): string {
  const parts: string[] = []
  let size = 0
  while (size < bytes) {
    parts.push(PLAIN)
    size += PLAIN.length
  }
  return parts.join('\n')
}

/** Pieces a model's text may break into anywhere: tags, markers, values, colours, Markdown. */
const PIECES = [
  '<card>',
  '</card>',
  '<card title="a" ',
  '<slider bind="x" min=1 max=9 />',
  '<button onpress={set(n, n + 1)}>',
  '<button onpress={send("hi", { n })}>',
  '</button>',
  '<row>',
  '</row>',
  '<badge>',
  '</badge>',
  '<metric value={x * 2} />',
  '<state n={1} xs={[1, 2]} />',
  '<let y={xs.map(v => v * n)} />',
  '{#each xs as x, i}',
  '{#each range(0, 2000) as k}',
  '{#if n > 1}',
  '{:else}',
  '{/each}',
  '{/if}',
  '{x.y}',
  '{n + 1}',
  '{',
  '}',
  '[word]{.blue}',
  '[w]{.',
  ']{',
  '\n',
  '\n\n',
  '    ',
  'text ',
  '**b** ',
  '```\n',
  '<div>',
  '<script>',
  '"',
  "'",
  '=',
  'τον ',
  '😀',
  '> ',
  '- ',
  '1. ',
  '| a | b |\n| - | - |\n',
]

/** `count` texts of widget pieces, seeded: the same on every run. */
export function fuzzTexts(seed: number, count: number, longest = 60): string[] {
  const random = seeded(seed)
  const out: string[] = []
  for (let n = 0; n < count; n++) {
    let text = ''
    const length = random.int(1, longest)
    for (let k = 0; k < length; k++) text += random.pick(PIECES)
    out.push(text)
  }
  return out
}
