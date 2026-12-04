/**
 * Exam (protected). The prepared chat of the demo (`demo/chat.ts`) and its terminal twin are in
 * English, hold every kind of reply Generative Markdown is for, and each reply draws with none of
 * its source showing, on a page and in a terminal. The package's shipped source is English too.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { catalogOf, drawPage, drawTerminal, leaks, pageLeaks } from '../../test/exam/draw'
import { widgets } from '../widgets'

const repo = join(import.meta.dir, '..', '..', '..', '..')
const CYRILLIC = /[Ѐ-ӿ]/

interface Turn {
  question: string
  reply: string
}

async function turns(): Promise<Turn[]> {
  const chat = (await import(join(repo, 'demo', 'chat.ts'))) as { chat: Turn[] }
  return chat.chat
}

/** The files the chat is made of: its module, what it imports, its page and its terminal. */
function chatFiles(): string[] {
  const module = join(repo, 'demo', 'chat.ts')
  const imported = [...readFileSync(module, 'utf8').matchAll(/from '(\.\/[^']+\.md)'/g)].map(
    (hit) => join(repo, 'demo', hit[1]!),
  )
  return [
    module,
    ...imported,
    join(repo, 'demo', 'src', 'chat.tsx'),
    join(repo, 'demo', 'src', 'lesson.tsx'),
    join(repo, 'examples', 'tui', 'chat.ts'),
    join(repo, 'examples', 'tui', 'widgets.ts'),
  ]
}

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0

/** Each kind of reply the chat must hold, told by what it writes. */
const KINDS: Record<string, (turn: Turn) => boolean> = {
  'lesson with coloured words': ({ reply }) =>
    count(reply, /\]\{\.?[a-z]+/g) >= 4 &&
    new Set([...reply.matchAll(/\]\{\.?([a-z]+)/g)].map((hit) => hit[1])).size >= 2,
  quiz: ({ reply }) =>
    (/<radio-group/.test(reply) || /```quiz/.test(reply)) &&
    /\{#if/.test(reply) &&
    !/<form/.test(reply),
  questionnaire: ({ reply }) =>
    /<form[^>]*onsubmit=\{send\(/.test(reply) &&
    /<button submit/.test(reply) &&
    /<(radio-group|checkbox)/.test(reply),
  'flash cards': ({ reply }) => /<pressable/.test(reply) && /<let [a-z]+=\{\[/i.test(reply),
  'water calculator': ({ question, reply }) =>
    count(reply, /<slider/g) >= 2 && /<metric/.test(reply) && /water/i.test(question + reply),
  'keypad calculator': ({ reply }) => count(reply, /<button/g) >= 12,
  showcase: ({ reply }) =>
    new Set([...reply.matchAll(/<([a-z][a-z-]*)[\s/>]/g)].map((hit) => hit[1])).size >= 10,
}

function drawnClean(turn: Turn): string[] {
  const extensions = [widgets({ catalog: catalogOf(turn.reply) })]
  return [
    ...pageLeaks(drawPage(turn.reply, { extensions })).map((leak) => `page: ${leak}`),
    ...leaks(drawTerminal(turn.reply, { extensions }).text).map((leak) => `terminal: ${leak}`),
  ]
}

describe('demo', () => {
  test('demo: the chat, its page and its terminal are in English', () => {
    const foreign = chatFiles().filter((path) => CYRILLIC.test(readFileSync(path, 'utf8')))
    expect(foreign.map((path) => relative(repo, path))).toEqual([])
  })

  for (const [kind, is] of Object.entries(KINDS))
    test(`demo: the chat has a ${kind}, in English, that draws with no source showing`, async () => {
      const found = (await turns()).filter(is)
      expect(found.length).toBeGreaterThanOrEqual(1)
      const turn = found.find((t) => !CYRILLIC.test(t.question + t.reply))
      expect(turn, 'one in English').toBeDefined()
      expect(drawnClean(turn!)).toEqual([])
    })

  test('demo: every turn of the chat draws with no source showing', async () => {
    const all = await turns()
    expect(all.length).toBeGreaterThanOrEqual(7)
    const problems = all.flatMap((turn, index) =>
      drawnClean(turn).map((leak) => `turn ${index + 1}: ${leak}`),
    )
    expect(problems).toEqual([])
  })

  test("demo: the package's shipped source is in English", () => {
    const shipped = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) return shipped(path)
        return /\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
      })
    const pkg = join(repo, 'packages', 'flowdown')
    const foreign = [...shipped(join(pkg, 'src')), ...shipped(join(pkg, 'styles'))]
      // The table of HTML's named characters holds Cyrillic letters as data.
      .filter((path) => !path.endsWith(join('engine', 'entity-table.ts')))
      .filter((path) => CYRILLIC.test(readFileSync(path, 'utf8')))
    expect(foreign.map((path) => relative(repo, path))).toEqual([])
  })
})
