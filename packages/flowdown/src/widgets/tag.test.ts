/**
 * A component's opening tag read as written, as the Rust crate reads it (`Node::attributes`): the
 * first of a key written twice, and an escaped dollar left as it is.
 */
import { expect, test } from 'bun:test'
import { tagAttributes } from './tag'

test('attributes are read as written', () => {
  expect(tagAttributes('<card a=1 b=\'x y\' c={f({ k: "}" })} d />')).toEqual({
    a: { text: '1', bare: true },
    b: { text: 'x y' },
    c: { expr: 'f({ k: "}" })' },
    d: { flag: true },
  })
})

test('a key written twice is its first', () => {
  expect(tagAttributes('<metric a=1 label="x" a=2 />')).toEqual({
    a: { text: '1', bare: true },
    label: { text: 'x' },
  })
})

test('an escaped dollar is kept as written', () => {
  expect(tagAttributes('<metric label="a \\$5" value={"\\$"} />')).toEqual({
    label: { text: 'a \\$5' },
    value: { expr: '"\\$"' },
  })
})
