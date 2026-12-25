/**
 * Exam (protected). Size: every entry of the package has a budget in `scripts/size.ts` (held by
 * `bun run size`), and the entries a page without widgets loads grow by little over what they
 * were held to before Generative Markdown.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..', '..')

/** The budgets as `scripts/size.ts` writes them, in KB. */
function budgets(): Record<string, number> {
  const source = readFileSync(join(root, 'scripts', 'size.ts'), 'utf8')
  const table = /const BUDGET[^=]*=\s*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const out: Record<string, number> = {}
  for (const hit of table.matchAll(/^\s*'([^']+)':\s*([\d.]+),/gm)) out[hit[1]!] = Number(hit[2])
  return out
}

/** The budgets before Generative Markdown (commit 0b704f8), in KB. */
const BEFORE: Record<string, number> = {
  '.': 38.4,
  './static': 33.5,
  './dom': 35.7,
  './element': 35.8,
  './tui': 47.3,
  './tui/diagram': 51,
  './document': 23.2,
  './engine': 13,
  './remark': 20.9,
  './stream': 5.7,
  './prompt': 2,
  './html': 16.5,
  './math': 11.3,
  './highlight': 12.3,
  './styles.css': 5.5,
  './quiz': 14,
  './quiz/react': 3.5,
  './quiz.css': 1.5,
}

/**
 * What each may grow by: reading components and healing their tags costs every entry a little.
 * The terminal 0.3 KB more (owner, 2026-12-04): a long component streamed in pieces keeps each
 * finished row's fitting and merging, which a smaller entry would have given up.
 * The entries that heal a reply as it is written up to 2.4 KB more (owner, 2026-12-24): what is not
 * closed yet no longer hides the text after it, a bold price or a table's rows among them.
 * Every entry that parses 1.2 to 1.9 KB more (owner, 2026-12-25), 0.4 KB of it used: a reply parses
 * and streams faster (`scripts/size.ts`), and the rest is room to spare.
 */
const GROWTH: Record<string, number> = {
  './prompt': 1,
  './styles.css': 0.3,
  './quiz.css': 0,
  '.': 6.1,
  './static': 5.5,
  './dom': 5.3,
  './element': 5.7,
  './tui': 6.7,
  './document': 5.8,
  './engine': 3,
  './remark': 3.6,
  './quiz': 3,
  './stream': 4.8,
}

describe('size', () => {
  test('size: every entry of the package has a budget', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      exports: Record<string, string>
    }
    const missing = Object.keys(manifest.exports).filter(
      (path) => path !== './package.json' && path !== './react' && !(path in budgets()),
    )
    expect(missing).toEqual([])
    for (const path of ['./widgets', './widgets/react', './widgets/tui', './widgets.css'])
      expect(budgets()[path], path).toBeGreaterThan(0)
  })

  test('size: the entries a page without widgets loads grow by no more than was agreed', () => {
    const now = budgets()
    const grown: string[] = []
    for (const [path, before] of Object.entries(BEFORE)) {
      const budget = now[path]
      const room = GROWTH[path] ?? 2.5
      if (budget === undefined || budget > before + room + 1e-9)
        grown.push(`${path}: ${budget} KB, was ${before} KB`)
    }
    expect(grown).toEqual([])
  })
})
