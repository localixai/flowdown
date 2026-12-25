import { describe, expect, test } from 'bun:test'
import { render } from '../../test/render'
import { math } from '../math'
import { hasMathSyntax } from './syntax'
import { escapeLiteralDollars, isLiteralDollar } from './dollars'

describe('isLiteralDollar', () => {
  test('currency amounts and shell variables are dollar signs', () => {
    for (const text of ['$5 and', '$10,', '$1.5M today', '$HOME/bin', '$PATH,', '$PATH before']) {
      expect(isLiteralDollar(text, 0)).toBe(true)
    }
  })

  test('formulas, display math and escaped dollars are not', () => {
    for (const text of ['$E = mc^2$', '$10^6$', '$2x$', '$AB$', '$AB = CD$', '$$', '$x_i$']) {
      expect(isLiteralDollar(text, 0)).toBe(false)
    }
    expect(isLiteralDollar('\\$5', 1)).toBe(false)
  })
})

describe('escapeLiteralDollars', () => {
  test('an address in angle brackets reads the same with formulas on and off', () => {
    // The Rust crate reads the same texts (`inline/math_tests.rs`).
    for (const address of ['https://a.b/users?$filter=name', 'a$b@c.d']) {
      const reply = `See <${address}>, for $5.`
      expect(escapeLiteralDollars(reply)).toBe(`See <${address}>, for \\$5.`)
      expect(render(reply, { math })).toBe(render(reply))
      expect(render(reply)).toContain(`${address}"`)
    }
    // An escaped angle bracket starts none, so its dollar is prose.
    expect(escapeLiteralDollars('\\<https://a.b?$c> and $5')).toBe('\\<https://a.b?\\$c> and \\$5')
  })

  test('a formula may start with a number: it closes and holds a sign only math writes', () => {
    expect(render('Sum: $2 + 2 = 4$.', { math }).match(/class="fd-math"/g)).toHaveLength(1)
    expect(render('A step: $3 \\cdot 4$ here.', { math }).match(/class="fd-math"/g)).toHaveLength(1)
    // A price stays one: no closing dollar of its own look, or no sign only math writes.
    expect(escapeLiteralDollars('$5 and $10 = cheap')).toBe('\\$5 and \\$10 = cheap')
    expect(escapeLiteralDollars('pay $5 now and 7$ later')).toBe('pay \\$5 now and 7\\$ later')
    expect(escapeLiteralDollars('From $5 for $n^2$ rows')).toBe('From \\$5 for $n^2$ rows')
  })

  test('a price per unit is a price, not a formula', () => {
    expect(escapeLiteralDollars('$50/month or $500/year')).toBe('\\$50/month or \\$500/year')
    expect(escapeLiteralDollars('$5/GB')).toBe('\\$5/GB')
  })

  test('escapes literal dollars in prose, including at the very start', () => {
    expect(escapeLiteralDollars('$5 and $10')).toBe('\\$5 and \\$10')
    expect(escapeLiteralDollars('Formula $x$ costs $5')).toBe('Formula $x$ costs \\$5')
  })

  test('leaves code untouched and returns the same string when nothing changes', () => {
    const code = 'Run `echo $HOME` and\n```sh\nexport $PATH\n```'
    expect(escapeLiteralDollars(code)).toBe(code)
    const plain = 'No dollars here'
    expect(escapeLiteralDollars(plain)).toBe(plain)
  })

  test('a reply with one real formula no longer typesets its prices and variables', () => {
    // The shape of the reported reply: `$5 and $` paired into a formula, and `$HOME/bin and $PATH`
    // became italic math that swallowed the code span after it.
    const reply =
      'Formula $a*b$, price $5 and $10, variables $HOME/bin and $PATH, command `echo $USER`.'
    const html = render(reply, { math })
    expect(html.match(/class="fd-math"/g)).toHaveLength(1)
    expect(html).toContain('price $5 and $10, variables $HOME/bin and $PATH, command')
    expect(html).toContain('<code>echo $USER</code>')
  })
})

describe('single dollars pair by the pandoc rule', () => {
  const shell = 'for i in $(seq 1 12); do printf "line %s" $i; done'

  test('a shell line is text, not a formula', () => {
    const html = render(shell, { math })
    expect(html).not.toContain('fd-math')
    expect(html).toContain('$(seq 1 12); do printf &quot;line %s&quot; $i; done')
    expect(hasMathSyntax(shell)).toBe(false)
  })

  test('the opening dollar has no space after it, the closing one none before and no digit after', () => {
    const formulas = (markdown: string) =>
      render(markdown, { math }).match(/class="fd-math"/g)?.length ?? 0
    expect(formulas('$x$')).toBe(1)
    expect(formulas('a $b$, c')).toBe(1)
    expect(formulas('$ x $')).toBe(0)
    expect(formulas('$x $')).toBe(0)
    expect(formulas('$a$5')).toBe(0)
    expect(formulas('costs $5 and $10')).toBe(0)
    expect(render('$ x $', { math })).toContain('$ x $')
    expect(render('$a$5', { math })).toContain('$a$5')
  })

  test('an escaped dollar closes nothing', () => {
    expect(render('$a + \\$b$', { math }).match(/class="fd-math"/g)).toHaveLength(1)
  })

  test('hasMathSyntax agrees with the parser', () => {
    for (const text of ['$x$', 'a $b$, c', '$$\nx\n$$', 'Formula $a*b$ costs $5']) {
      expect(hasMathSyntax(text)).toBe(true)
    }
    for (const text of [shell, '$ x $', '$a$5', 'costs $5 and $10', '$HOME/$PATH', '`$x$`']) {
      expect(hasMathSyntax(text)).toBe(false)
    }
  })

  test('escapeLiteralDollars escapes every dollar that pairs with nothing', () => {
    // So remark-math, which pairs any two, reads what <Markdown> reads.
    expect(escapeLiteralDollars(shell)).toBe(
      'for i in \\$(seq 1 12); do printf "line %s" \\$i; done',
    )
    expect(escapeLiteralDollars('$ x $')).toBe('\\$ x \\$')
    expect(escapeLiteralDollars('$a$5')).toBe('\\$a\\$5')
    expect(escapeLiteralDollars('a $b$, c')).toBe('a $b$, c')
    // A formula does not reach across a blank line.
    expect(escapeLiteralDollars('$a\n\nb$')).toBe('\\$a\n\nb\\$')
  })

  test('a tag is not prose: its dollars are left as written and pair with none outside it', () => {
    expect(escapeLiteralDollars('Costs $5 <metric value="$5" label="a $x" />')).toBe(
      'Costs \\$5 <metric value="$5" label="a $x" />',
    )
    expect(escapeLiteralDollars('<a title="$5">x</a> and $y')).toBe('<a title="$5">x</a> and \\$y')
    // A `>` in braces does not end the tag.
    expect(escapeLiteralDollars('<metric value={a > 1 ? "$1" : "$2"} />')).toBe(
      '<metric value={a > 1 ? "$1" : "$2"} />',
    )
    // A tag still being written ends nothing: what follows it is prose.
    expect(escapeLiteralDollars('<metric value="$5')).toBe('<metric value="\\$5')
  })

  test('a run of dollars with no closer is text, all of it, as a code span is', () => {
    const html = render('a $$x$ b', { math })
    expect(html).not.toContain('fd-math')
    expect(html).toContain('a $$x$ b')
  })
})
