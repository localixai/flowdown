/**
 * The documentation's pictures, into docs/assets/readme. Dark alone, each of them: one file is the
 * same picture on a light page and a dark one (the owner's rule).
 *
 * `tiles` are the README's gallery and its picture of a reply mid-stream (`src/tiles.ts`). `tour`
 * is the README's first picture (`src/tour.ts`): one reply streamed and then worked, on a black
 * page by the pointer and beside it in a terminal by keys (`tour-terminal.gif`, recorded by
 * `examples/tui`). `play` is the site's card of the same kind (`src/play.ts`), and `math` the
 * picture in docs/math.md.
 *
 * Needs Playwright's Chromium (`bunx playwright-core install chromium-headless-shell`), ffmpeg for
 * the animations and gifsicle for the pair.
 *
 *   bun run shots              everything
 *   bun run shots tiles math   those pictures only
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { play, SITE_TAKE } from './play'
import { gallery } from './tiles'
import { tour } from './tour'
import { serve } from './serve'

const OUT = join(import.meta.dir, '../../docs/assets/readme')
const SCALE = 2

const asked = process.argv.slice(2)
const wanted = (name: string) => asked.length === 0 || asked.includes(name)

/** Everything the scene loads is drawn: formulas, diagrams, fonts, and a frame after that. */
async function settled(page: Page) {
  await page.waitForSelector('.flowdown')
  await page.waitForFunction(() => {
    const reply = document.querySelector('.reply')!
    // The reply's source, not its text: a drawn diagram's own styles are text too. A `${` is a
    // component's template, not a formula.
    const mathDone = !/\$(?!\{)/.test(window.demo?.reply ?? '') || reply.querySelector('.fd-math')
    const diagrams = reply.querySelectorAll('figure.fd-diagram')
    const drawn = [...diagrams].every((node) => node.querySelector('.fd-diagram-canvas svg'))
    return mathDone && drawn
  })
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 250))),
  )
}

async function still(page: Page, base: string, scene: string) {
  await page.goto(`${base}?scene=${scene}&theme=dark`)
  await settled(page)
  // A diagram's toolbar shows under the pointer: the picture has it.
  const diagram = page.locator('.fd-diagram').first()
  if ((await diagram.count()) > 0) await diagram.hover()
  const path = join(OUT, `${scene}-dark.png`)
  await page.locator('[data-scene]').screenshot({ path, animations: 'disabled' })
  console.log(`  ${scene}-dark.png`)
}

await mkdir(OUT, { recursive: true })
const server = serve()
const browser = await chromium.launch()
try {
  if (wanted('math') || wanted('play')) {
    const page = await browser.newPage({
      viewport: { width: 760, height: 900 },
      deviceScaleFactor: SCALE,
      colorScheme: 'dark',
    })
    if (wanted('math')) await still(page, server.url.href, 'math')
    if (wanted('play')) await play(page, server.url.href, SITE_TAKE(OUT), settled)
    await page.close()
  }
  if (wanted('tiles')) {
    const page = await browser.newPage({ deviceScaleFactor: 3, colorScheme: 'dark' })
    await gallery(page, server.url.href, OUT, settled)
    await page.close()
  }
  if (wanted('tour')) {
    const page = await browser.newPage({ deviceScaleFactor: SCALE, colorScheme: 'dark' })
    await tour(page, server.url.href, OUT, settled)
    await page.close()
  }
} finally {
  await browser.close()
  server.stop(true)
}
