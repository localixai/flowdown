/**
 * What a run of `*`, `_` or `~` may do where it stands: the specification's flanking rule, asked
 * by the parser and by the healer (`core/heal-inline.ts`), so the two never disagree about a run.
 */
import { isEscapable } from './entities'

const reUnicodeSpace = /\p{Zs}/u
const reUnicodePunctuation = /[\p{P}\p{S}]/u

export const isWhitespace = (code: number): boolean =>
  code === 32 ||
  code === 10 ||
  code === 9 ||
  code === 13 ||
  code === 12 ||
  (code >= 128 && reUnicodeSpace.test(String.fromCodePoint(code)))

const isPunctuation = (code: number): boolean =>
  code < 128 ? isEscapable(code) : reUnicodePunctuation.test(String.fromCodePoint(code))

/**
 * A letter of Chinese, Japanese or Korean, written with no space around it: beside `*`, `**` and
 * `~~` it parts a phrase as a space does, where the phrase ends or begins with a mark
 * (`这是**重点：**内容`). The specification does not say so (`spec/forms/inlines.txt`).
 */
const reUnspaced =
  /[\u1100-\u11ff\u3005-\u9fff\uac00-\ud7ff\uf900-\ufaff\uff66-\uffdc\u{20000}-\u{3ffff}]/u
/** Marks no phrase begins with, and marks none ends with. */
const CLOSING = ')]},:;!?’”»…、。，．：；！？）］｝〉》」』】〕〗〙〛｠｣'
const OPENING = '([{‘“«（［｛〈《「『【〔〖〘〚｟｢'
const parts = (outer: number, inner: number, never: string): boolean =>
  reUnspaced.test(String.fromCodePoint(outer)) && !never.includes(String.fromCodePoint(inner))

export const CAN_OPEN = 1
export const CAN_CLOSE = 2

/** Whether the run of `cc` from `start` to `stop` can open (`CAN_OPEN`) and close (`CAN_CLOSE`). */
export const flanking = (
  text: string,
  start: number,
  stop: number,
  end: number,
  cc: number,
): number => {
  let before = 10
  if (start > 0) {
    before = text.charCodeAt(start - 1)
    if (before >= 0xdc00 && before <= 0xdfff && start > 1)
      before = text.codePointAt(start - 2) ?? before
  }
  const after = stop < end ? (text.codePointAt(stop) ?? 10) : 10
  const afterIsWhitespace = isWhitespace(after)
  const afterIsPunctuation = isPunctuation(after)
  const beforeIsWhitespace = isWhitespace(before)
  const beforeIsPunctuation = isPunctuation(before)
  // `_` inside a word is a character of the word, and one `~` the sign of a range (`10~20`).
  const word = cc === 95 || (cc === 126 && stop - start === 1)
  const left =
    !afterIsWhitespace &&
    (!afterIsPunctuation ||
      beforeIsWhitespace ||
      beforeIsPunctuation ||
      (!word && parts(before, after, CLOSING)))
  const right =
    !beforeIsWhitespace &&
    (!beforeIsPunctuation ||
      afterIsWhitespace ||
      afterIsPunctuation ||
      (!word && parts(after, before, OPENING)))
  return (
    (left && (!word || !right || beforeIsPunctuation) ? CAN_OPEN : 0) |
    (right && (!word || !left || afterIsPunctuation) ? CAN_CLOSE : 0)
  )
}
