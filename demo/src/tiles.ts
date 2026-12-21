/**
 * The README's gallery and its picture of a reply mid-stream, into docs/assets/readme, dark alone.
 * A tile is captured at the width the README shows it (two to a row), so its text is read at its
 * own size, and every tile is as tall as the next, so the rows of the gallery line up.
 */
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { tiles } from './scenes'

const TILE = { width: 430, height: 384 }

export async function gallery(
  page: Page,
  base: string,
  out: string,
  settled: (page: Page) => Promise<void>,
) {
  await page.setViewportSize(TILE)
  for (const name of Object.keys(tiles)) {
    await page.goto(`${base}?tile=${name}&theme=dark`)
    await settled(page)
    const over = await page.locator('.reply').evaluate((node) => {
      const box = node.getBoundingClientRect()
      return Math.max(box.bottom - innerHeight, -box.top)
    })
    if (over > 0) throw new Error(`the tile ${name} is ${Math.ceil(over)}px too tall`)
    await page.screenshot({ path: join(out, `tile-${name}.png`), animations: 'disabled' })
    console.log(`  tile-${name}.png`)
  }
  await page.setViewportSize({ width: 880, height: 700 })
  await page.goto(`${base}?midstream&theme=dark`)
  await page.waitForSelector('.midstream .fd-code span')
  await page.evaluate(() => document.fonts.ready)
  await page
    .locator('[data-scene]')
    .screenshot({ path: join(out, 'midstream.png'), animations: 'disabled' })
  console.log('  midstream.png')
}
