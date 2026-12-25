/**
 * `docs/api.md` promises every export of every entry point: each name an entry exports, a value
 * or a type, stands in that entry's section.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import pkg from '../package.json'

const page = readFileSync(new URL('../../../docs/api.md', import.meta.url), 'utf8')

/** The entries by import path (`/tui`, '' for the main one), each with its source file. */
const entries = Object.entries(pkg.exports)
  .filter(([path, file]) => file.endsWith('.js') && path !== './react')
  .map(([path, file]): [string, string] => [
    path.slice(1),
    join(import.meta.dir, file.replace('./dist/', '').replace(/\.js$/, '.ts')),
  ])

/** The names a module exports, read from its source: types leave no trace at run time. */
function exportsOf(file: string): string[] {
  const code = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
  const listed = [...code.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap(([, names]) =>
    names!
      .split(',')
      .map((name) =>
        name
          .trim()
          .replace(/^type /, '')
          .split(' as ')
          .at(-1)!,
      )
      .filter(Boolean),
  )
  const declared = [
    ...code.matchAll(/^export (?:async )?(?:const|function|class|interface|type) (\w+)/gm),
  ].map(([, name]) => name!)
  const passedOn = [...code.matchAll(/^export \* from '([^']+)'/gm)].flatMap(([, from]) => {
    const path = join(dirname(file), from!)
    return exportsOf(existsSync(`${path}.ts`) ? `${path}.ts` : join(path, 'index.ts'))
  })
  return [...listed, ...declared, ...passedOn]
}

/**
 * What the page says of one entry: the section whose heading names it. Where a heading names
 * several, only the lines that name this one: `DEFAULT_LABELS` of `/static` does not stand for
 * the one of `/tui`.
 */
function said(entry: string): string {
  const own = `\`@localix-ai/flowdown${entry}\``
  for (const section of page.split(/^## /m).slice(1)) {
    const [heading = '', ...lines] = section.split('\n')
    const names = heading.split(', ')
    if (names.length === 1 && heading === own) return lines.join('\n')
    if (names.length > 1 && (names.includes(own) || names.includes(`\`${entry}\``)))
      return lines.filter((line) => line.includes(`\`${entry}\``)).join('\n')
  }
  return ''
}

describe('docs/api.md names every export', () => {
  test.each(entries)('@localix-ai/flowdown%s', async (entry, file) => {
    const running = Object.keys(await import(file)).filter((name) => name !== 'default')
    const names = new Set([...exportsOf(file), ...running])
    const words = new Set(said(entry).match(/\w+/g))
    expect(names.size).toBeGreaterThan(0)
    expect([...names].filter((name) => !words.has(name))).toEqual([])
  })
})
