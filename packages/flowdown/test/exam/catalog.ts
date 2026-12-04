/**
 * Exam (protected): the page's own widgets the shared widget cases of `spec/forms/spec.txt` are
 * read with, beside flowdown's primitives: `case`, a block, and `word`, inside a line.
 */
export const SPEC_CATALOG = {
  case: { kind: 'block', description: 'A case of a noun: its word on a coloured bar.' },
  word: { kind: 'inline', description: 'A word of the lesson.' },
} as const
