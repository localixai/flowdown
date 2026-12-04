/**
 * The README's pictures, into docs/assets/readme: the scenes in light and dark
 * (`<scene>-<theme>.png`; `math` in dark alone), the hero reply streaming (`stream-<theme>.png`, animated) and a diagram
 * enlarged, zoomed and panned in its viewer (`viewer-<theme>.png`, animated). Each of those
 * animations also gets an `.mp4` and a `.gif` beside it, for sites that do not play APNG.
 *
 * `pair.gif` is the README's first picture: the reply of `examples/tui` streaming on a black page,
 * and beside it the same reply streaming in a terminal (`pair-terminal.gif`, recorded by that
 * example). The page is captured to the recording's size, length and pace, and the two are joined
 * into one animation, so the halves cannot drift apart.
 *
 * Needs Playwright's Chromium (`bunx playwright-core install chromium-headless-shell`), ffmpeg for
 * the animations and gifsicle for the pair.
 *
 *   bun run shots              everything
 *   bun run shots steps viewer   those pictures only (`stream`, `viewer` and `pair` are the animations)
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { play } from './play'
import { encode, POINTER } from './record'
import { scenes } from './scenes'
import { serve } from './serve'

const OUT = join(import.meta.dir, '../../docs/assets/readme')
const THEMES = ['light', 'dark'] as const
const SCALE = 2

/** Scenes drawn in dark alone: every picture added since 2026-11-22 is (the owner's rule). */
const DARK_ONLY = ['math']

/** The scenes that are animations, each with its own capture, not stills. */
const ANIMATED = ['hero', 'viewer', 'pair', 'landing', 'play']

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

async function still(page: Page, base: string, scene: string, theme: string) {
  await page.goto(`${base}?scene=${scene}&theme=${theme}`)
  await settled(page)
  // A diagram's toolbar shows under the pointer: the picture has it.
  const diagram = page.locator('.fd-diagram').first()
  if ((await diagram.count()) > 0) await diagram.hover()
  const path = join(OUT, `${scene}-${theme}.png`)
  await page.locator('[data-scene]').screenshot({ path, animations: 'disabled' })
  console.log(`  ${scene}-${theme}.png`)
}

/**
 * The site's card for Generative Markdown (`site/content/landing.ts`): the `landing` scene's
 * component alone, on the terminal panels' black and at their width, with its own frame left to
 * the site, so the picture keeps the panels' geometry: 674 px wide, the same padding inside.
 */
async function site(page: Page, base: string) {
  await page.goto(`${base}?scene=landing&theme=dark&black`)
  await settled(page)
  await page.addStyleTag({
    content:
      '.flowdown .fd-ui-card{width:674px;box-sizing:border-box;margin:0;border-color:#000;background:#000}',
  })
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 250))),
  )
  const path = join(OUT, '..', 'site', 'landing-widgets.png')
  await mkdir(join(OUT, '..', 'site'), { recursive: true })
  await page.locator('.fd-ui-card').first().screenshot({ path, animations: 'disabled' })
  console.log('  site/landing-widgets.png')
}

/** The hero reply typed in 5-character steps at 20 frames a second, as a model streams it, then held finished. */
async function stream(page: Page, base: string, theme: string) {
  await page.goto(`${base}?scene=hero&theme=${theme}`)
  await settled(page)
  const height = await page.locator('[data-scene]').evaluate((node) => node.scrollHeight)
  await page.setViewportSize({ width: 760, height })
  await page.goto(`${base}?scene=hero&theme=${theme}&stream`)
  await page.waitForFunction(() => window.demo)
  const reply = await page.evaluate(() => window.demo.reply)

  const frames = await mkdtemp(join(tmpdir(), 'fd-demo-'))
  try {
    let index = 0
    const shoot = async (text: string, streaming: boolean) => {
      await page.evaluate(([value, live]) => window.demo.show(value, live), [
        text,
        streaming,
      ] as const)
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      await page.screenshot({ path: join(frames, `${String(index++).padStart(4, '0')}.png`) })
    }
    await shoot('', true)
    for (let end = 5; end < reply.length; end += 5) await shoot(reply.slice(0, end), true)
    await shoot(reply, false)
    encode(frames, index, join(OUT, `stream-${theme}.png`), 3)
    console.log(`  stream-${theme}.png (${index} frames)`)
  } finally {
    await rm(frames, { recursive: true, force: true })
  }
}

/**
 * The terminal half of the pair, as `examples/tui` recorded it: its size in the page's pixels, how
 * long one loop of it takes, and when its reply starts and ends arriving, in seconds. The recording
 * has a frame for each change of the screen: an empty one, the reply growing, the reply finished.
 */
function terminalHalf() {
  const path = join(OUT, 'pair-terminal.gif')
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
      `${path} is not there: record it first, with \`bun run record pair\` in examples/tui`,
    )
  const read = JSON.parse(probe.stdout.toString()) as {
    frames: { pts_time: string }[]
    streams: { width: number; height: number }[]
    format: { duration: string }
  }
  const times = read.frames.map((frame) => Number(frame.pts_time))
  const { width, height } = read.streams[0]!
  // Rounded up: the page is never the smaller half, and the recording is padded to it.
  return {
    path,
    width: Math.ceil(width / SCALE),
    height: Math.ceil(height / SCALE),
    seconds: Number(read.format.duration),
    from: times[1]!,
    to: times.at(-1)!,
  }
}

/** The picture the terminal example's reply names, on a site that does not have it. */
const FIGURE = 'https://example.com/latency.png'

/**
 * The README's first picture: the reply of `examples/tui` streaming on a black page, and beside it
 * the recording of the same reply streaming in a terminal. The page follows the recording: it is
 * the terminal's size, each frame shows as much of the reply as the terminal had by then, and it
 * stays scrolled to its end, as a chat does and as the terminal is.
 */
async function pair(page: Page, base: string) {
  const terminal = terminalHalf()
  await page.setViewportSize({ width: terminal.width, height: terminal.height })
  await page.route(FIGURE, (route) =>
    route.fulfill({
      path: join(import.meta.dir, '../scenes/latency.svg'),
      contentType: 'image/svg+xml',
    }),
  )
  await page.goto(`${base}?scene=pair&theme=dark&black&stream`)
  await page.waitForFunction(() => window.demo)
  const reply = Array.from(await page.evaluate(() => window.demo.reply))

  const show = async (end: number) => {
    await page.evaluate(([value, live]) => window.demo.show(value, live), [
      reply.slice(0, end).join(''),
      end < reply.length,
    ] as const)
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    // A diagram and a picture are drawn a moment after their text: the frame waits for them.
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('figure.fd-diagram')].every((node) =>
            node.querySelector('.fd-diagram-canvas svg'),
          ) && [...document.images].every((image) => image.complete),
        undefined,
        { timeout: 1500 },
      )
      .catch(() => {})
    await page.evaluate(() => {
      scrollTo(0, document.documentElement.scrollHeight)
      return new Promise((done) => requestAnimationFrame(done))
    })
  }
  // Drawn whole once, so what a formula, a diagram and code load is there before the first frame.
  await show(reply.length)
  await settled(page)

  const frames = await mkdtemp(join(tmpdir(), 'fd-demo-'))
  try {
    const count = Math.ceil(terminal.to * 20) + 1
    for (let index = 0; index < count; index++) {
      const done = (index / 20 - terminal.from) / (terminal.to - terminal.from)
      await show(Math.round(Math.min(1, Math.max(0, done)) * reply.length))
      await page.screenshot({ path: join(frames, `${String(index).padStart(4, '0')}.png`) })
    }
    const half = join(frames, 'page.png')
    encode(frames, count, half, Math.max(0.5, terminal.seconds - count / 20), false)
    sideBySide(
      half,
      terminal.path,
      join(OUT, 'pair.gif'),
      terminal.width * SCALE,
      terminal.height * SCALE,
    )
    console.log(`  pair.gif (${count} frames of the page)`)
  } finally {
    await rm(frames, { recursive: true, force: true })
  }
}

/**
 * Two animations as one GIF, `left` beside `right` with a line between them, as long as `left`,
 * which is `width` by `height` pixels. `right` is redrawn at 20 frames a second, padded with black
 * to that size and held on its last frame.
 *
 * A GIF, where the other animations are animated PNGs: both halves scroll, so most frames are new
 * from edge to edge, and that costs a lossless PNG four times the bytes. On black, with a
 * terminal's few colours beside the page's, 96 colours keep the letters' edges smooth.
 */
function sideBySide(left: string, right: string, path: string, width: number, height: number) {
  const drawn = `${left}.gif`
  const ffmpeg = Bun.spawnSync([
    'ffmpeg',
    '-y',
    '-loglevel',
    'error',
    '-i',
    left,
    '-i',
    right,
    '-filter_complex',
    `[1:v]fps=20,pad=${width}:${height}:0:0:black,tpad=stop_mode=clone:stop=-1[r];` +
      `[0:v][r]hstack=shortest=1,drawbox=x=${width - 1}:y=0:w=2:h=ih:color=0x2e2e2c:t=fill,` +
      'split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none',
    '-loop',
    '0',
    drawn,
  ])
  if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString())
  const gifsicle = Bun.spawnSync(['gifsicle', '-O3', drawn, '-o', path])
  if (gifsicle.exitCode !== 0) throw new Error(gifsicle.stderr.toString())
}

/**
 * A diagram's toolbar and viewer, as a person uses them: the pointer comes to the diagram, Enlarge
 * opens the viewer, the wheel zooms in, a drag pans, Fit shows it whole again and Close returns.
 */
async function viewer(page: Page, base: string, theme: string) {
  await page.goto(`${base}?scene=viewer&theme=${theme}`)
  await settled(page)
  const height = await page.locator('[data-scene]').evaluate((node) => node.scrollHeight)
  await page.setViewportSize({ width: 760, height: Math.max(height, 620) })
  await page.evaluate(POINTER)

  const frames = await mkdtemp(join(tmpdir(), 'fd-demo-'))
  try {
    let index = 0
    let at = { x: 700, y: 40 }
    /** `count` frames, a twentieth of a second apart, so transitions are seen running. */
    const hold = async (count: number) => {
      for (let frame = 0; frame < count; frame += 1) {
        await page.screenshot({ path: join(frames, `${String(index++).padStart(4, '0')}.png`) })
        await page.waitForTimeout(30)
      }
    }
    const glide = async (to: { x: number; y: number }, steps = 10) => {
      const from = at
      for (let step = 1; step <= steps; step += 1) {
        // Ease in and out, as a hand does.
        const t = (1 - Math.cos((step / steps) * Math.PI)) / 2
        at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
        await page.mouse.move(at.x, at.y)
        await hold(1)
      }
    }
    const middle = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const button = (label: string) => `button[aria-label^="${label}"]`

    await page.mouse.move(at.x, at.y)
    await hold(8)
    await glide(await middle(`.fd-diagram ${button('Enlarge')}`), 14)
    await hold(6)
    await page.mouse.click(at.x, at.y)
    await page.waitForSelector('dialog[open] svg')
    await hold(10)

    const stage = await middle('dialog[open] .fd-diagram-viewer-canvas')
    await glide({ x: stage.x - 60, y: stage.y - 40 }, 10)
    for (let notch = 0; notch < 9; notch += 1) {
      await page.mouse.wheel(0, -70)
      await hold(1)
    }
    await hold(6)
    await page.mouse.down()
    await glide({ x: at.x + 190, y: at.y + 110 }, 12)
    await page.mouse.up()
    await hold(8)

    await glide(await middle(`dialog[open] ${button('Fit')}`), 12)
    await page.mouse.click(at.x, at.y)
    await hold(12)
    await glide(await middle(`dialog[open] ${button('Close')}`), 10)
    await hold(4)
    await page.mouse.click(at.x, at.y)
    await hold(10)

    encode(frames, index, join(OUT, `viewer-${theme}.png`), 1.5)
    console.log(`  viewer-${theme}.png (${index} frames)`)
  } finally {
    await rm(frames, { recursive: true, force: true })
  }
}

await mkdir(OUT, { recursive: true })
const server = serve()
const browser = await chromium.launch()
try {
  for (const theme of THEMES) {
    const page = await browser.newPage({
      viewport: { width: 760, height: 900 },
      deviceScaleFactor: SCALE,
      colorScheme: theme,
    })
    for (const scene of Object.keys(scenes).filter((name) => !ANIMATED.includes(name)))
      if (wanted(scene) && !(theme === 'light' && DARK_ONLY.includes(scene)))
        await still(page, server.url.href, scene, theme)
    if (wanted('stream')) await stream(page, server.url.href, theme)
    if (wanted('landing') && theme === 'dark') await site(page, server.url.href)
    if (wanted('play') && theme === 'dark') await play(page, server.url.href, OUT, settled)
    if (wanted('viewer')) await viewer(page, server.url.href, theme)
    await page.close()
  }
  if (wanted('pair')) {
    const page = await browser.newPage({ deviceScaleFactor: SCALE, colorScheme: 'dark' })
    await pair(page, server.url.href)
    await page.close()
  }
} finally {
  await browser.close()
  server.stop(true)
}
