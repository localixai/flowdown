import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { WIDGET_VECTORS, widgetVectors } from '../../test/widgets-vectors'

test('the Rust crate is held to what this package computes (bun run widgets-vectors)', () => {
  expect(readFileSync(WIDGET_VECTORS, 'utf8')).toBe(widgetVectors())
})
