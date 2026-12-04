/**
 * The README's first picture, `tour.gif`: `scenes/tour.md` streamed on a black page and in a
 * terminal side by side, then worked, on the page by the pointer and in the terminal by keys, at the
 * moments `scenes/tour.json` names. The terminal half is recorded first (`bun run record tour` in
 * examples/tui); the page is captured to its size and on its clock, frame by frame, so the two
 * halves stream together and answer the question together.
 */
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Locator, Page } from 'playwright-core'
import { encode, POINTER, sideBySide } from './record'

const SCALE = 2
/** Frames a second: the terminal's frame is 50 ms (`examples/tui/tour.ts`). */
const RATE = 20
/** The time between two keys of one step, as the terminal presses them, unless the step names it. */
const KEY_GAP = 0.3
/** How long the pointer takes to come to what it presses. */
const REACH = 0.55
/** The room below the reply's end, in CSS pixels: the terminal's blank line and key line. */
const ROOM = 18

interface Step {
  at: number
  /** Drag the slider to this value. */
  slide?: number
  /** Press the switch, box or choice with these words. */
  press?: string
  gap?: number
  keys: string[]
}

const plan = JSON.parse(readFileSync(join(import.meta.dir, '../scenes/tour.json'), 'utf8')) as {
  characters: number
  steps: Step[]
  end: number
}

/** The terminal half: its size in CSS pixels, its length, and when it first drew the reply. */
function terminalHalf(path: string) {
  const probe = Bun.spawnSync([
    'ffprobe',
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height:format=duration:frame=pts_time',
    '-of',
    'json',
    path,
  ])
  if (probe.exitCode !== 0)
    throw new Error(
      `${path} is not there: record it first, with \`bun run record tour\` in examples/tui`,
    )
  const read = JSON.parse(probe.stdout.toString()) as {
    frames: { pts_time: string }[]
    streams: { width: number; height: number }[]
    format: { duration: string }
  }
  const { width, height } = read.streams[0]!
  return {
    width: Math.ceil(width / SCALE),
    height: Math.ceil(height / SCALE),
    seconds: Number(read.format.duration),
    // The first frame that changed: the reply's first characters, the page's time zero.
    from: Number(read.frames[1]!.pts_time),
  }
}

export async function tour(
  page: Page,
  base: string,
  out: string,
  settled: (page: Page) => Promise<void>,
) {
  const terminalPath = join(out, 'tour-terminal.gif')
  const terminal = terminalHalf(terminalPath)
  await page.setViewportSize({ width: terminal.width, height: terminal.height })
  await page.goto(`${base}?scene=tour&theme=dark&black&stream`)
  await page.waitForFunction(() => window.demo)
  await page.evaluate(POINTER)
  const reply = Array.from(await page.evaluate(() => window.demo.reply))
  const count = Math.ceil(reply.length / plan.characters)
  // The terminal draws its first characters one frame in, and the whole reply `count` frames in.
  const whole = (count - 1) / RATE

  const frames = await mkdtemp(join(tmpdir(), 'fd-tour-'))
  try {
    let index = 0
    // Where the pointer first shows: by the right edge, level with the first card's slider.
    let at = { x: 0, y: 0 }
    /** The page's time: zero when the terminal first drew the reply. */
    const now = () => index / RATE - terminal.from
    const shot = async () => {
      await page.evaluate((room) => {
        // The reply's end stays this far above the window's bottom as it grows.
        const end = document.querySelector('.reply')!.getBoundingClientRect().bottom + scrollY
        scrollTo(0, Math.max(0, end + room - innerHeight))
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      }, ROOM)
      await page.screenshot({ path: join(frames, `${String(index++).padStart(4, '0')}.png`) })
    }
    const until = async (time: number) => {
      while (now() < time) await shot()
    }
    /** The pointer goes to `to` in `seconds`, a frame at a time, eased as a hand moves. */
    const glide = async (to: { x: number; y: number }, seconds: number) => {
      const from = at
      const steps = Math.max(1, Math.round(seconds * RATE))
      for (let step = 1; step <= steps; step += 1) {
        const t = (1 - Math.cos((step / steps) * Math.PI)) / 2
        at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
        await page.mouse.move(at.x, at.y)
        await shot()
      }
    }
    const middle = async (target: Locator) => {
      const box = (await target.boundingBox())!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }

    // Nothing until the terminal's first characters, then the same characters a frame. The pointer
    // is not drawn yet: it shows only when the reader starts working the reply.
    await until(0)
    for (let frame = 1; frame <= count; frame += 1) {
      const text = reply.slice(0, frame * plan.characters).join('')
      await page.evaluate(([value, live]) => window.demo.show(value, live), [
        text,
        frame < count,
      ] as const)
      if (frame === count) await settled(page)
      await shot()
    }

    const rail = page.locator('.fd-ui-slider-rail').first()
    const start = (await rail.boundingBox())!
    at = { x: start.x + start.width - 24, y: start.y + start.height + 34 }
    await page.mouse.move(at.x, at.y)

    for (const step of plan.steps) {
      const moment = whole + step.at
      const keys = (step.keys.length - 1) * (step.gap ?? KEY_GAP)
      if (step.slide !== undefined) {
        // Pressed as the first key goes, dragged while the keys go, let go with the last.
        await until(moment - keys - REACH)
        const grip = page.locator('.fd-ui-slider-grip').first()
        await glide(await middle(grip), REACH)
        await page.mouse.down()
        const box = (await rail.boundingBox())!
        const size = (await grip.boundingBox())!.width
        const low = Number((await rail.getAttribute('aria-valuemin')) ?? 0)
        const high = Number((await rail.getAttribute('aria-valuemax')) ?? 100)
        const share = (step.slide - low) / (high - low)
        await glide({ x: box.x + size / 2 + share * (box.width - size), y: at.y }, keys)
        await page.mouse.up()
      } else if (step.press !== undefined) {
        // Comes as the keys move the focus there, presses with the last key.
        await until(moment - REACH)
        const label = page
          .locator('.fd-ui-choice, .fd-ui-switch')
          .filter({ hasText: new RegExp(`^${step.press}$`) })
        const mark = label.locator('.fd-ui-mark, input')
        await glide(await middle(mark.first()), REACH)
        await page.mouse.click(at.x, at.y)
      }
    }
    await until(whole + plan.end)

    const half = join(frames, 'page.png')
    encode(frames, index, half, Math.max(0.5, terminal.seconds - index / RATE), false)
    sideBySide(
      half,
      terminalPath,
      join(out, 'tour.gif'),
      terminal.width * SCALE,
      terminal.height * SCALE,
      // The same take for the site's first screen (`site/content/landing.ts`).
      join(out, '..', 'site', 'landing-tour.mp4'),
    )
    console.log(`  tour.gif (${index} frames of the page)`)
  } finally {
    await rm(frames, { recursive: true, force: true })
  }
}
