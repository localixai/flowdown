/**
 * The README's picture of a reply a reader works (`play-dark.png`, animated, with its MP4 and GIF):
 * the `play` scene streams in, then the pointer answers its question wrong and then right, drags
 * the goal up, and presses "+ lesson" until the goal is reached. Everything moving in it is the
 * reply's own state, drawn by `@localix-ai/flowdown/widgets/react`.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { encode, POINTER } from './record'

/** Room under the scene for the line a right answer adds. */
const ROOM = 48

/** Where a recording goes and how its page looks. */
export interface Take {
  /** The animated PNG's path; its MP4 and GIF are written beside it. */
  path: string
  /** The page's width, in CSS pixels. */
  width: number
  /** Styles over the demo page's: the site's take draws the cards alone, on a panel's black. */
  css?: string
}

/** The README's take: the demo page as it is, with the question. */
export const README_TAKE = (out: string): Take => ({ path: join(out, 'play-dark.png'), width: 760 })

/**
 * The site's take (`site/content/landing.ts`): the cards alone, at a panel's width inside its
 * frame (672 pixels), on its black and with its padding, so it lines up with the panels beside it.
 */
export const SITE_TAKE = (out: string): Take => ({
  path: join(out, '..', 'site', 'landing-play.png'),
  width: 672,
  css:
    '.chat{width:672px;padding:20px 21px 6px}.question{display:none}' +
    '.reply .flowdown > p:first-child{display:none}.reply .fd-ui-card{margin-top:0}',
})

export async function play(
  page: Page,
  base: string,
  take: Take,
  settled: (page: Page) => Promise<void>,
) {
  const open = async (stream: boolean) => {
    await page.goto(
      `${base}?scene=play&theme=dark${take.css ? '&black' : ''}${stream ? '&stream' : ''}`,
    )
    if (take.css) await page.addStyleTag({ content: take.css })
  }
  await page.setViewportSize({ width: take.width, height: 900 })
  await open(false)
  await settled(page)
  const height = await page.locator('[data-scene]').evaluate((node) => node.scrollHeight)
  await page.setViewportSize({ width: take.width, height: height + ROOM })
  await open(true)
  await page.waitForFunction(() => window.demo)
  await page.evaluate(POINTER)
  const reply = Array.from(await page.evaluate(() => window.demo.reply))

  const frames = await mkdtemp(join(tmpdir(), 'fd-play-'))
  try {
    let index = 0
    let at = { x: take.width - 40, y: height }
    const shot = () =>
      page.screenshot({ path: join(frames, `${String(index++).padStart(4, '0')}.png`) })
    /** `count` frames, a twentieth of a second apart, so transitions are seen running. */
    const hold = async (count: number) => {
      for (let frame = 0; frame < count; frame += 1) {
        await shot()
        await page.waitForTimeout(30)
      }
    }
    /** The pointer moves to `to`, eased in and out as a hand moves. */
    const glide = async (to: { x: number; y: number }, steps = 12) => {
      const from = at
      for (let step = 1; step <= steps; step += 1) {
        const t = (1 - Math.cos((step / steps) * Math.PI)) / 2
        at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
        await page.mouse.move(at.x, at.y)
        await hold(1)
      }
    }
    const middle = async (target: ReturnType<Page['locator']>) => {
      const box = (await target.boundingBox())!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const press = async (target: ReturnType<Page['locator']>, after = 12) => {
      await glide(await middle(target))
      await page.mouse.click(at.x, at.y)
      await hold(after)
    }

    // The reply streams in, 12 characters a frame, as a model sends it.
    await page.mouse.move(at.x, at.y)
    for (let end = 0; end < reply.length; end += 12) {
      await page.evaluate(([text]) => window.demo.show(text, true), [reply.slice(0, end).join('')])
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      await shot()
    }
    await page.evaluate(([text]) => window.demo.show(text, false), [reply.join('')])
    await settled(page)
    await hold(14)

    // A wrong answer, then the right one.
    const choice = (word: string) =>
      page
        .locator('.fd-ui-choice')
        .filter({ hasText: new RegExp(`^${word}$`) })
        .locator('.fd-ui-mark')
    await press(choice('gone'), 22)
    await press(choice('went'), 26)

    // The goal dragged from 5 to 7 lessons: the badge and the bar follow it.
    const rail = (await page.locator('.fd-ui-slider-rail').boundingBox())!
    const grip = await middle(page.locator('.fd-ui-slider-grip'))
    await glide(grip)
    await page.mouse.down()
    await glide({ x: rail.x + rail.width * (4 / 7), y: grip.y }, 16)
    await page.mouse.up()
    await hold(14)

    // Lessons added until the goal is reached.
    const lesson = page.getByRole('button', { name: '+ lesson' })
    for (let count = 0; count < 4; count += 1) await press(lesson, count === 3 ? 30 : 10)

    // The room left for the line a right answer adds is cut away once it is there.
    const tall = await page.locator('[data-scene]').evaluate((node) => node.scrollHeight)
    encode(frames, index, take.path, 2, true, take.css ? tall * 2 : undefined)
    // The still a page shows where motion is turned down: the reply as the pointer left it.
    if (take.css)
      await page.screenshot({
        path: take.path.replace(/\.png$/, '-still.png'),
        clip: { x: 0, y: 0, width: take.width, height: tall },
      })
    console.log(`  ${take.path} (${index} frames)`)
  } finally {
    await rm(frames, { recursive: true, force: true })
  }
}
