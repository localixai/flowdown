'use client'
import { useEffect, useState } from 'react'

/**
 * A stage of the pipeline that a page may load on demand: math (`@localix-ai/flowdown/math`), raw HTML
 * (`@localix-ai/flowdown/html`). Given as the module itself (it is used at once, server rendering
 * included), or as a loader that imports it (it is fetched the first time a document needs it).
 */
export type StageLoader<T> = () => Promise<T | { default: T }>
export type StageOption<T> = T | StageLoader<T> | null

/** A failed load is tried again this many times, this far apart. */
const STAGE_RETRIES = 3
const STAGE_RETRY_MS = 1_500

/** Stages already loaded on this page, by the loader that brought them. */
const loaded = new WeakMap<StageLoader<object>, object>()

const unwrap = <T extends object>(module: T | { default: T }): T =>
  'default' in module ? module.default : module

/** One stage's loading: what a render asks of it, and what is under way between renders. */
interface Load {
  /** The stage as a render draws with it: null while it is not there, or not needed. */
  take(option: StageOption<object>, needed: boolean): object | null
  /** 0 while there is nothing to fetch; else which try it is, so another one is seen as another. */
  asks(): number
  /** Asks for it, unless it is asked for already. */
  begin(): void
  /** What is under way brings nothing here any more. */
  stop(): void
}

function createLoad(retries: number, retryMs: number, changed: () => void): Load {
  let load: StageLoader<object> | null = null
  let needed = false
  let stage: object | null = null
  // Each failed load counts here, and a new count asks again: a chunk that failed to come over a
  // bad connection is there a moment later, and the reader should not have to reload the page.
  let failures = 0
  /** The try under way, or 0; and its number among all: one that was stopped is no longer it. */
  let asking = 0
  let turn = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  const asks = () => (load && needed && !stage && failures <= retries ? failures + 1 : 0)
  return {
    take(option, wanted) {
      load = typeof option === 'function' ? (option as StageLoader<object>) : null
      needed = wanted
      if (!option || !needed) return null
      if (!load) return option as object
      // A stage another document on the page already loaded is there from the first render.
      return (stage ??= loaded.get(load) ?? null)
    },
    asks,
    begin() {
      if (asking === asks()) return
      asking = asks()
      const own = (turn += 1)
      const from = load!
      from().then(
        (module) => {
          const value = unwrap(module)
          loaded.set(from, value)
          if (own !== turn) return
          stage = value
          changed()
        },
        () => {
          // The document stays readable without the stage meanwhile, and after the last try.
          if (own !== turn) return
          retry = setTimeout(() => {
            failures += 1
            changed()
          }, retryMs)
        },
      )
    },
    stop() {
      asking = 0
      turn += 1
      clearTimeout(retry)
    },
  }
}

interface Tries {
  retries?: number
  retryMs?: number
}

/**
 * The stages for a document, each null while it is not there. Each `<Markdown>` calls a stage's
 * loader once, the first time its document needs the stage, and keeps what it brought: a loader
 * written inline, a new function on every render, is not called again, and the stage does not drop
 * out while the page re-renders (on every token of a reply). The bundler fetches the module once
 * for the whole page. Until it resolves the document renders without it; a failed load is tried
 * again a few times, a second and a half apart, and after that the document stays without it (the
 * next document to mount asks again).
 *
 * Every stage is under one set of hooks: a document is drawn on every token, and each hook a
 * component calls shows in the stream's whole time. The effect runs only when there is something to
 * ask for, or no longer is: one on every render would queue a task behind every token.
 */
export function useStages<T extends readonly object[]>(
  wants: { readonly [K in keyof T]: readonly [option: StageOption<T[K]>, needed: boolean] },
  { retries = STAGE_RETRIES, retryMs = STAGE_RETRY_MS }: Tries = {},
): { [K in keyof T]: T[K] | null } {
  const [, setChanges] = useState(0)
  const [loads] = useState(() =>
    wants.map(() => createLoad(retries, retryMs, () => setChanges((count) => count + 1))),
  )
  const stages = wants.map(([option, needed], index) =>
    loads[index]!.take(option as StageOption<object>, needed),
  )
  let asks = ''
  for (const load of loads) asks += load.asks()
  // `asks` says when: what each load wants is its own to know.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    for (const load of loads)
      if (load.asks()) load.begin()
      else load.stop()
  }, [loads, asks])
  useEffect(
    () => () => {
      for (const load of loads) load.stop()
    },
    [loads],
  )
  return stages as { [K in keyof T]: T[K] | null }
}

/** One stage: `useStages` of one. */
export const useStage = <T extends object>(
  option: StageOption<T>,
  needed: boolean,
  tries?: Tries,
): T | null => useStages<[T]>([[option, needed]], tries)[0]
