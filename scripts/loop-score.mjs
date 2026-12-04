#!/usr/bin/env node
/**
 * The scorekeeper of the Generative Markdown loop (protected): every gate of the repository and
 * every case of the exam, counted one by one, then `score: <passed> / <total>`.
 *
 *     node scripts/loop-score.mjs
 *
 * A gate weighs 3, a case 1. The exam's cases are listed in `scripts/loop-score.cases.json` (the
 * TypeScript ones, by file) and counted from each file's JUnit report; the Rust crate's from the
 * report `crates/flowdown/tests/widgets_exam.rs` writes. A case that is missing from its report
 * (a file that did not load, a run cut short) counts as failed. Every command runs with TZ=UTC
 * and a time limit; nothing runs side by side. Exits 0 only when everything passes.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PKG = join(ROOT, 'packages', 'flowdown')
const TMP = mkdtempSync(join(tmpdir(), 'flowdown-score-'))
const ENV = { ...process.env, TZ: 'UTC', NO_COLOR: '1', FORCE_COLOR: '0' }
const GATE = 3

/** Every item counted: its feature, its name, its weight, whether it passed, and why not. */
const items = []
/** How long each command took, for the slowest to be named. */
const timings = []
const add = (feature, name, ok, weight = 1, why = '') =>
  items.push({ feature, name, ok: Boolean(ok), weight, why })

/** Runs a command to its end or its time limit: whether it passed, and the end of its output. */
function run(command, args, { cwd = ROOT, minutes = 3, env = {} } = {}) {
  const begun = Date.now()
  const result = spawnSync(command, args, {
    cwd,
    env: { ...ENV, ...env },
    encoding: 'utf8',
    timeout: minutes * 60_000,
    killSignal: 'SIGKILL',
    maxBuffer: 256 * 1024 * 1024,
  })
  timings.push([`${command} ${args.join(' ')}`.slice(0, 90), Date.now() - begun])
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const timedOut = result.error?.code === 'ETIMEDOUT' || result.signal === 'SIGKILL'
  return {
    ok: result.status === 0 && !timedOut,
    tail: timedOut
      ? `timed out after ${minutes} min`
      : output.trim().split('\n').slice(-6).join(' | '),
  }
}

function gate(name, steps) {
  for (const [command, args, options] of steps) {
    const result = run(command, args, options)
    if (!result.ok) return add('gates', name, false, GATE, result.tail)
  }
  add('gates', name, true, GATE)
}

const unescape = (text) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/** The cases of a JUnit report that passed, by name. */
function passedIn(report) {
  const passed = new Set()
  if (!existsSync(report)) return passed
  const xml = readFileSync(report, 'utf8')
  for (const hit of xml.matchAll(/<testcase name="([^"]*)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const body = hit[3] ?? ''
    if (hit[2] === '/>' || !/<(failure|error|skipped)\b/.test(body)) passed.add(unescape(hit[1]))
  }
  return passed
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Files whose cases may hang a whole run: each case is run on its own. */
const ONE_BY_ONE = new Set([
  'packages/flowdown/src/exam/bounds.exam.test.tsx',
  'packages/flowdown/src/exam/each.exam.test.tsx',
])

function examFile(file, names) {
  const feature = file.replace(/^.*\/([^/]+)\.exam\.test\.tsx?$/, '$1')
  const relative = file.replace('packages/flowdown/', './')
  const batches = ONE_BY_ONE.has(file) ? names.map((name) => [name]) : [names]
  for (const [index, batch] of batches.entries()) {
    const report = join(TMP, `${feature}-${index}.xml`)
    const filter = ONE_BY_ONE.has(file) ? ['-t', escapeRegex(batch[0])] : []
    const result = run(
      'bun',
      [
        'test',
        relative,
        ...filter,
        '--timeout',
        '60000',
        '--reporter=junit',
        `--reporter-outfile=${report}`,
      ],
      { cwd: PKG, minutes: ONE_BY_ONE.has(file) ? 0.75 : 2.5 },
    )
    const passed = passedIn(report)
    for (const name of batch)
      add(feature, name, passed.has(name), 1, passed.has(name) ? '' : result.tail.slice(0, 300))
  }
}

/** The widget cases of `spec/forms/spec.txt`, by number. */
function rustSpecCases() {
  const text = readFileSync(join(ROOT, 'spec', 'forms', 'spec.txt'), 'utf8')
  const numbers = []
  let number = 0
  for (const line of text.split('\n')) {
    const hit = /^`{32} example(.*)$/.exec(line)
    if (!hit) continue
    number++
    if (hit[1].trim() === 'widgets') numbers.push(number)
  }
  return numbers.map((n) => `spec #${n}`)
}

const RUST_CHECKS = [
  'any text is a document',
  'deep nesting is bounded',
  'time grows with the text',
  'colours are read only when asked',
  'only the names given are components',
  'a reply without widgets reads as parse does',
]

function rustExam() {
  const report = join(TMP, 'rust.txt')
  const result = run(
    'cargo',
    ['test', '--locked', '--test', 'widgets_exam', '--', '--test-threads=1'],
    { minutes: 4, env: { FLOWDOWN_EXAM_REPORT: report } },
  )
  const lines = existsSync(report) ? readFileSync(report, 'utf8').split('\n') : []
  const passed = new Set(lines.filter((l) => l.startsWith('ok ')).map((l) => l.slice(3)))
  for (const name of [...rustSpecCases(), ...RUST_CHECKS])
    add('rust', name, passed.has(name), 1, passed.has(name) ? '' : result.tail.slice(0, 300))
}

const started = Date.now()
try {
  // The fast gates first, then the build the size check reads, then the suites.
  gate('typecheck', [['bun', ['run', 'typecheck']]])
  gate('lint', [['bun', ['run', 'lint']]])
  gate('format', [['bun', ['run', 'format:check']]])
  gate('build and package check', [
    ['bun', ['run', 'build']],
    ['bun', ['run', 'check']],
  ])
  gate('size', [['bun', ['run', 'size']]])
  gate("the package's tests, the exam's aside", [
    [
      'bun',
      ['test', '--randomize', '--timeout', '60000', '--path-ignore-patterns=src/exam/**'],
      { cwd: PKG, minutes: 4 },
    ],
  ])
  gate("the repository's and the other packages' tests", [
    ['bun', ['test', 'scripts']],
    ['bun', ['run', 'test'], { cwd: join(ROOT, 'packages', 'highlight') }],
    ['bun', ['run', 'test'], { cwd: join(ROOT, 'packages', 'math') }],
    ['bun', ['run', 'test'], { cwd: join(ROOT, 'packages', 'diagram') }],
  ])
  const cases = JSON.parse(readFileSync(join(ROOT, 'scripts', 'loop-score.cases.json'), 'utf8'))
  for (const [file, names] of Object.entries(cases)) examFile(file, names)
  rustExam()
  gate("the crate's check", [['sh', ['crates/flowdown/scripts/check'], { minutes: 5 }]])
} finally {
  rmSync(TMP, { recursive: true, force: true })
}

const failed = items.filter((item) => !item.ok)
const byFeature = new Map()
for (const item of failed)
  byFeature.set(item.feature, [...(byFeature.get(item.feature) ?? []), item])
for (const [feature, list] of byFeature) {
  console.log(`\n${feature}: ${list.length} failing`)
  for (const item of list) console.log(`  ✗ ${item.name}${item.why ? `\n      ${item.why}` : ''}`)
}
const total = items.reduce((sum, item) => sum + item.weight, 0)
const passed = items.reduce((sum, item) => sum + (item.ok ? item.weight : 0), 0)
const slowest = timings.toSorted((a, b) => b[1] - a[1]).slice(0, 5)
console.log(`\n${items.length} items in ${Math.round((Date.now() - started) / 1000)} s; slowest:`)
for (const [what, ms] of slowest) console.log(`  ${Math.round(ms / 1000)} s  ${what}`)
console.log(`score: ${passed} / ${total}`)
process.exit(passed === total ? 0 : 1)
