/**
 * The keys in what a terminal sends in raw mode: the escape sequences of the arrows and the rest,
 * and printable text as typed. A sequence this does not know is dropped, never typed.
 */
import type { Key } from './session'

const SEQUENCES: Record<string, Key> = {
  '\t': { name: 'tab' },
  '\x1b[Z': { name: 'backtab' },
  '\x1b[A': { name: 'up' },
  '\x1b[B': { name: 'down' },
  '\x1b[C': { name: 'right' },
  '\x1b[D': { name: 'left' },
  '\x1b[H': { name: 'home' },
  '\x1b[F': { name: 'end' },
  '\x1b[5~': { name: 'pageup' },
  '\x1b[6~': { name: 'pagedown' },
  '\r': { name: 'enter' },
  '\n': { name: 'enter' },
  ' ': { name: 'space' },
  '\x7f': { name: 'backspace' },
  '\b': { name: 'backspace' },
}

// oxlint-disable-next-line no-control-regex -- a terminal's keys are escape sequences.
const ESCAPE = /^\x1b(?:\[[0-9;]*[A-Za-z~]|O[A-Za-z]|.)?/

/** The keys in one chunk of a terminal's input. */
export function keysOf(data: string | Uint8Array): Key[] {
  let text = typeof data === 'string' ? data : new TextDecoder().decode(data)
  const keys: Key[] = []
  while (text.length > 0) {
    const known = Object.keys(SEQUENCES).find((sequence) => text.startsWith(sequence))
    if (known !== undefined) {
      keys.push(SEQUENCES[known]!)
      text = text.slice(known.length)
      continue
    }
    if (text.charCodeAt(0) === 0x1b) {
      text = text.slice(ESCAPE.exec(text)?.[0].length ?? 1)
      continue
    }
    const char = String.fromCodePoint(text.codePointAt(0)!)
    if (char >= ' ') keys.push({ name: 'text', text: char })
    text = text.slice(char.length)
  }
  return keys
}
