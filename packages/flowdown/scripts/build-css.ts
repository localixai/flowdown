/**
 * `dist/styles.css`: the six stylesheets in the order they depend on each other (tokens first),
 * as one file a page imports once. Comments stay: they say why a rule is what it is, and a
 * page's bundler minifies.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const parts = ['tokens.css', 'markdown.css', 'forms.css', 'code.css', 'diagram.css', 'picture.css']
const header = '/* flowdown styles. Import once: `import "@localix-ai/flowdown/styles.css"`. */\n'
const css = parts
  .map((name) => `/* ${name} */\n${readFileSync(join(root, 'styles', name), 'utf8').trim()}\n`)
  .join('\n')
writeFileSync(join(root, 'dist', 'styles.css'), header + css)
console.log(`dist/styles.css: ${(css.length / 1024).toFixed(1)} KB`)

// `dist/quiz.css`: the questions of `@localix-ai/flowdown/quiz`, for a page that draws them.
writeFileSync(
  join(root, 'dist', 'quiz.css'),
  '/* flowdown quiz: questions, choices and cards. Import once: `import "@localix-ai/flowdown/quiz.css"`. */\n' +
    readFileSync(join(root, 'styles', 'quiz.css'), 'utf8'),
)

// `dist/widgets.css`: the palette and the widgets' fallbacks of `@localix-ai/flowdown/widgets`.
writeFileSync(
  join(root, 'dist', 'widgets.css'),
  '/* flowdown widgets: colours and widgets. Import once: `import "@localix-ai/flowdown/widgets.css"`. */\n' +
    readFileSync(join(root, 'styles', 'widgets.css'), 'utf8'),
)

// `dist/math.css`: the math font and its rules, from `@localix-ai/math`, with the font files beside
// it (the stylesheet names them relative to itself) and their license.
const math = join(root, '..', 'math')
writeFileSync(
  join(root, 'dist', 'math.css'),
  '/* flowdown math: the font formulas are set in. Import once: `import "@localix-ai/flowdown/math.css"`. */\n' +
    readFileSync(join(math, 'src', 'styles.css'), 'utf8'),
)
for (const file of ['math.woff2', 'math-letters.woff2', 'OFL.txt'])
  writeFileSync(
    join(root, 'dist', file === 'OFL.txt' ? 'math-font-OFL.txt' : file),
    readFileSync(join(math, 'fonts', file)),
  )
console.log('dist/math.css, with its fonts')
