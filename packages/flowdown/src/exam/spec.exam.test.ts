/**
 * Exam (protected). One dialect, two parsers: every widget case of `spec/forms/spec.txt` (marked
 * `example widgets`) reads, in the npm package, into the outline the file prints. The Rust crate
 * is held to the same cases by `crates/flowdown/tests/widgets_exam.rs`.
 */
import { describe, expect, test } from 'bun:test'
import { forms as examples } from '../../test/spec/load'
import { SPEC_CATALOG } from '../../test/exam/catalog'
import { outline } from '../../test/exam/print'
import { parse } from '../engine'
import * as W from '../widgets'

const cases = examples().filter((example) => example.extension === 'widgets')

describe('spec', () => {
  test('spec: the file holds the widget cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(38)
  })
  for (const example of cases)
    test(`spec: #${example.number} ${example.section}`, () => {
      const extension = W.widgets({ catalog: SPEC_CATALOG })
      expect(outline(parse(example.markdown, { extensions: [extension] }))).toBe(example.html)
    })
})
