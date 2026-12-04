'use client'
/**
 * A figure whose digits roll like an odometer when it changes: each digit is a column of 0–9
 * moved to its value by a CSS transition, so nothing runs per frame. Signs, separators and units
 * stay put. Read aloud as the whole text; the columns are hidden from assistive technology.
 * `prefers-reduced-motion` turns the roll into a plain change (styles/widgets.css).
 */
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

export function Rolling({ text }: { text: string }) {
  const chars = Array.from(text)
  return (
    <span className="fd-roll">
      <span className="sr-only">{text}</span>
      {chars.map((char, index) => {
        // Keyed from the right: a column keeps its place as the number grows a digit.
        const key = chars.length - index
        return /\d/.test(char) ? (
          <span key={key} className="fd-roll-digit" aria-hidden>
            <span
              className="fd-roll-column"
              style={{ transform: `translateY(${-Number(char) * 10}%)` }}
            >
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={`${key}${char}`} aria-hidden>
            {char}
          </span>
        )
      })}
    </span>
  )
}
