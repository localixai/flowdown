/**
 * The columns a text takes, and that a glyph composed of several characters is never cut: counted
 * and wrapped whole.
 */
import { expect, test } from 'bun:test'
import { PLAIN, lineText } from './style'
import { glyphs, width } from './width'
import { fit, wrap } from './wrap'

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}'
const COMPOSED: Array<[string, string]> = [
  ['a family joined', FAMILY],
  ['a skin tone', '\u{1f44d}\u{1f3fd}'],
  ['a skin tone and a joined sign', '\u{1f937}\u{1f3fd}\u200d\u2640\ufe0f'],
  ['a heart shown as an emoji', '\u2764\ufe0f'],
  ['a heart joined to a flame', '\u2764\ufe0f\u200d\u{1f525}'],
  ['a keycap', '1\ufe0f\u20e3'],
  ['a flag of two letters', '\u{1f1e8}\u{1f1fe}'],
  ['a flag of tags', '\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}'],
]

test.each(COMPOSED)('%s takes two columns', (_, text) => {
  expect(width(text)).toBe(2)
  expect(width(`a${text}${text}b`)).toBe(6)
})

test('what composes nothing is counted a character at a time', () => {
  expect(width('\u2764')).toBe(1)
  expect(width('1\ufe0f')).toBe(1)
  expect(width('e\u0301')).toBe(1)
  expect(width('\u0915\u094d\u200d\u0937')).toBe(2)
  expect(width('\u6f22\u5b57')).toBe(4)
  expect(width('\ud83d')).toBe(1)
  expect([...glyphs('a\u{1f525}\u{1f525}')]).toEqual(['a', '\u{1f525}', '\u{1f525}'])
})

test.each(COMPOSED.slice(0, -1))('%s is not cut between two rows', (_, text) => {
  const line = [{ text: text.repeat(5), style: PLAIN }]
  const rows = [text.repeat(2), text.repeat(2), text]
  expect(wrap(line, 5, [], []).map(lineText)).toEqual(rows)
  expect(fit(line, 5).map(lineText)).toEqual(rows)
})
