import { describe, expect, test } from 'bun:test'
import { ANSWER_FORM_EXAMPLES } from '../dialect'
import { parse } from '../engine'
import { toText } from '../engine/visit'
import { mathSyntax } from './math-syntax'
import { closePartialMarkdown, type HealOptions } from './heal'
import { escapeLiteralDollars } from './dollars'
import { flowdownDialect } from './remark-answer-blocks'

/** The words a reader sees of a text, on a page that typesets math. */
const words = (markdown: string): string =>
  toText(
    parse(escapeLiteralDollars(markdown), { extensions: [flowdownDialect, mathSyntax] }),
  ).trim()

/** Every prefix of `text` from `from` characters on. */
const prefixes = (text: string, from = 1): string[] =>
  Array.from({ length: text.length - from + 1 }, (_, i) => text.slice(0, from + i))

/** Every prefix past `closed`, where the construct has just closed, heals to itself. */
const staysAsWritten = (text: string, closed: string, options?: HealOptions) => {
  const from = text.indexOf(closed) + closed.length
  expect(from).toBeGreaterThanOrEqual(closed.length)
  for (const prefix of prefixes(text, from))
    expect(closePartialMarkdown(prefix, options)).toBe(prefix)
}

describe('every frame of a sentence shows the words of the finished one', () => {
  // What is drawn only grows: no marker shows that the finished text does not, no word is taken
  // back. A price, a glob and a brace in code are words like any other.
  const CORPUS = [
    'Some **bold words** and *italic ones* and ~~struck~~ too.',
    '**Important: *read this* first** and go on.',
    '***Both at once*** and then **bold _nested_ words**.',
    '**a *b*** and after it',
    '*Note:* this also works when *Really?* is asked.',
    '*"quoted" words* text and _Note:_ text',
    '*\u043a\u0443\u0440\u0441\u0438\u0432* and *API \u043a\u043b\u044e\u0447* \u0442\u0435\u043a\u0441\u0442',
    'Run `npm i` or use `` a`b `` and now **`both`** of them.',
    'See [Rust](https://en.wikipedia.org/wiki/Rust_(programming_language)) for more.',
    'See [docs](https://x.dev/_next/a "The guide") and **[bold](<https://x.dev/a b>)** too.',
    'The plan costs **$20** per month and includes **$5bn** or $20+ of them.',
    'We made $5M+ a year, then $2T and $100USD.',
    'The `{` character opens a block and `function run() {` a body.',
    'Here `![` opens a picture and `[^` a note, as `$x` a formula.',
    'In code: use `**` twice, 2 ** 3 is 8, a*b too.',
    'A name snake\\_case is escaped, src/**/*.ts matches, *.ts files too.',
    'Edit **/etc/hosts** or ~~/tmp/a~~ now.',
  ]
  for (const text of CORPUS)
    test(text, () => {
      const whole = words(text)
      let shown = ''
      for (const prefix of prefixes(text)) {
        const now = words(closePartialMarkdown(prefix))
        // The bracket of a link's words shows until its address begins, and a `*`, a `~` or a
        // backslash at the very end until the character after it says what it is.
        if (!whole.startsWith(now) && /[*_~\\]$|\[[^\]]*\]?$/.test(prefix)) continue
        expect(
          whole.startsWith(now),
          `${JSON.stringify(prefix)} draws ${JSON.stringify(now)}`,
        ).toBe(true)
        // A dollar, an address or a marker being typed may wait for one more character.
        expect(now.length, JSON.stringify(prefix)).toBeGreaterThanOrEqual(shown.length - 2)
        shown = now
      }
      expect(shown).toBe(whole)
    })
})

describe('a dollar that is a price hides nothing', () => {
  test('a bold price keeps the text after it', () => {
    staysAsWritten('The plan costs **$20** per month and includes', '$20**')
    staysAsWritten('We make $5M+ a year', '$5M+')
    staysAsWritten('It is $20+ a month', '$20+')
  })

  test('a table with one bold price keeps its rows', () => {
    const table = '| Plan | Price |\n| --- | --- |\n'
    for (const cell of ['**$20**', '$20+', '$user', '$this->name'])
      staysAsWritten(`${table}| One | ${cell} |\n`, `${cell} |\n`)
    expect(closePartialMarkdown(`${table}| One | **$20** |\n| Two | $3`)).toBe(
      `${table}| One | **$20** |`,
    )
  })

  test('a variable in prose is text from its second word on', () => {
    staysAsWritten('Here $user logs in and goes on', '$user lo')
    staysAsWritten('Then $this->name holds the', '->name ho')
  })

  test('a formula is still withheld, and one that starts with a number from its first sign', () => {
    expect(closePartialMarkdown('So $2x + 3')).toBe('So $2x + 3')
    expect(closePartialMarkdown('So $2x + 3 =')).toBe('So')
    expect(closePartialMarkdown('**So $\\text{if it is even } x')).toBe('**So**')
  })

  test('where no math is typeset, no dollar is waited for', () => {
    staysAsWritten('Energy is $E = mc and $$x', 'is ', { math: false })
  })
})

describe('emphasis is closed as the parser pairs it', () => {
  test('inside emphasis, last opened first', () => {
    expect(closePartialMarkdown('**a *b')).toBe('**a *b***')
    expect(closePartialMarkdown('***a')).toBe('***a***')
    expect(closePartialMarkdown('**a _b')).toBe('**a _b_**')
    expect(closePartialMarkdown('~~a **b `c')).toBe('~~a **b `c`**~~')
    expect(closePartialMarkdown('**a *b***')).toBe('**a *b***')
  })

  test('half of a closing run is the whole of it', () => {
    expect(closePartialMarkdown('**bold*')).toBe('**bold**')
    expect(closePartialMarkdown('~~gone~')).toBe('~~gone~~')
    expect(closePartialMarkdown('**a *b**')).toBe('**a *b***')
  })

  test('bold that starts with a slash is bold from its first letter', () => {
    expect(closePartialMarkdown('Run **/compact')).toBe('Run **/compact**')
    expect(closePartialMarkdown('- **/help**: shows\n- **/comp')).toBe(
      '- **/help**: shows\n- **/comp**',
    )
    expect(closePartialMarkdown('| **/help')).toBe('| **/help**')
    expect(closePartialMarkdown('~~/a')).toBe('~~/a~~')
  })

  test('a construct that closed adds nothing to the text after it', () => {
    staysAsWritten('*Note:* this works', 'Note:* ')
    staysAsWritten('_Note:_ text', 'Note:_ ')
    staysAsWritten('*"quoted" words* text', 'words* ')
    staysAsWritten('a snake\\_case name', 'snake\\_c')
    staysAsWritten('at https://x.dev/_next/a and on', '_next/a')
  })

  test('what is no emphasis is not completed', () => {
    for (const text of ['2 ** 3 is', '2*3 now', 'a*b now', '~5 items'])
      expect(closePartialMarkdown(text)).toBe(text)
    for (const text of ['a src/**/*.ts file', 'all **/*.ts files', 'src/**/a.ts file', 'end */ of'])
      expect(closePartialMarkdown(text)).toBe(text)
    // The bold run was meant to close, and cannot where it stands: both are text to the end.
    for (const text of ['**Note: ** text', '**\u91cd\u8981\uff1a**\u8fd9'])
      expect(closePartialMarkdown(text)).toBe(text)
    // A line of three stars, ended, is a rule.
    expect(closePartialMarkdown('Before\n\n***\n')).toBe('Before\n\n***\n')
  })

  test('a backslash still waiting for its character does not escape the closer', () => {
    expect(closePartialMarkdown('**a\\')).toBe('**a**')
  })
})

describe('a code span is paired by the length of its run', () => {
  test('a backtick inside a longer run is the code', () => {
    expect(closePartialMarkdown('use `` a`b')).toBe('use `` a`b ``')
    expect(closePartialMarkdown('use `` a`b `')).toBe('use `` a`b ``')
    staysAsWritten('use `` a`b `` and now', 'b ``')
  })

  test('a closed fence above is no span of the text under it', () => {
    staysAsWritten('```ts\na\n\nb\n```\nThen', '```\n')
  })
})

describe('a link shows its words alone while its address is written', () => {
  for (const link of [
    '[Rust](https://en.wikipedia.org/wiki/Rust_(programming_language))',
    '[Rust](https://x.dev "The guide")',
    "[Rust](https://x.dev 'The (guide)')",
    '[Rust](<https://x.dev/a b>)',
  ])
    test(link, () => {
      for (const prefix of prefixes(link, '[Rust]('.length))
        expect(words(closePartialMarkdown(prefix)), prefix).toBe('Rust')
    })
})

describe('what is held back', () => {
  test('a brace in code hides nothing, a component being written is hidden', () => {
    staysAsWritten('The `{` character opens a block', '`{`')
    staysAsWritten('Then `function run() {` opens', '{`')
    expect(closePartialMarkdown('Total {pri')).toBe('Total ')
    expect(closePartialMarkdown('if a <b then we')).toBe('if a ')
  })

  test('where no components are read, a brace is text and a tag is HTML', () => {
    const page = { components: false }
    staysAsWritten('An object {a: 1, b', '{', page)
    staysAsWritten('if a <b then we', 'then ', page)
    for (const partial of ['<', '<kb', '</kb', '<a href="x', '<a href="x y" ti', '<https://x.d'])
      expect(closePartialMarkdown(`Press ${partial}`, page), partial).toBe('Press ')
  })

  test('no prefix of a form shows its marker', () => {
    for (const example of [ANSWER_FORM_EXAMPLES.steps, ANSWER_FORM_EXAMPLES.stats])
      for (const prefix of prefixes(example.join('\n')))
        expect(words(closePartialMarkdown(prefix)), JSON.stringify(prefix)).not.toContain('[!')
  })
})

test('a paragraph built to be read again and again is read once', () => {
  // Work that grew with the square of the text would take minutes here, not milliseconds.
  for (const unit of ['$5+ ', '$20 ', '<a b="c" ', '*a ', '`a``b ', '[a](( ', '[^a '])
    closePartialMarkdown(unit.repeat(100_000), { components: false })
}, 20_000)
