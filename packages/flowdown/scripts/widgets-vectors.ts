/**
 * Writes the cases the Rust crate `flowdown-widgets` is held to
 * (`crates/flowdown-widgets/tests/vectors.json`) from this package's widgets: one runtime of
 * Generative Markdown, whichever language draws the reply. `src/widgets/vectors.test.ts` fails
 * when the file is not what this writes.
 *
 *     bun run widgets-vectors
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { WIDGET_VECTORS, widgetVectors } from '../test/widgets-vectors'

mkdirSync(new URL('.', WIDGET_VECTORS), { recursive: true })
writeFileSync(WIDGET_VECTORS, widgetVectors())
console.log(`wrote ${WIDGET_VECTORS.pathname}`)
