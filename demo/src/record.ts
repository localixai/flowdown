/**
 * What the animated captures share: frames into an animated PNG and its shareable copies, and a
 * pointer drawn on the page.
 */
import { join } from 'node:path'

/**
 * The numbered frames of `frames` as an animated PNG, not a GIF: lossless and in full colour at the
 * captured 2× size, where a GIF's 256 colours smear the anti-aliased text and lose the small
 * coloured marks. 20 frames a second, then the last frame held for `hold` seconds.
 */
export function encode(
  frames: string,
  count: number,
  path: string,
  hold: number,
  share = true,
  /** The frames cut to this many pixels from their top, when the page left room under it. */
  height?: number,
) {
  const last = join(frames, `${String(count - 1).padStart(4, '0')}.png`)
  const ffmpeg = Bun.spawnSync([
    'ffmpeg',
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    '20',
    '-i',
    join(frames, '%04d.png'),
    '-loop',
    '1',
    '-t',
    String(hold),
    '-framerate',
    '20',
    '-i',
    last,
    '-filter_complex',
    `[0:v][1:v]concat=n=2:v=1${height ? `,crop=iw:${height}:0:0` : ''},format=rgb24`,
    '-f',
    'apng',
    '-plays',
    '0',
    path,
  ])
  if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString())
  if (share) shareable(path)
}

/**
 * Copies of an animated PNG for places that do not play one, such as Reddit, which shows APNG still
 * or not at all: an MP4 at full size, and a GIF 1000 pixels wide whose palette is fitted to the
 * frames, written next to it with the same name.
 */
function shareable(apng: string) {
  const base = apng.replace(/\.png$/, '')
  const runs = [
    [
      '-vf',
      'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '20',
      '-movflags',
      '+faststart',
      `${base}.mp4`,
    ],
    [
      '-vf',
      'scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
      '-loop',
      '0',
      `${base}.gif`,
    ],
  ]
  for (const args of runs) {
    const ffmpeg = Bun.spawnSync(['ffmpeg', '-y', '-loglevel', 'error', '-i', apng, ...args])
    if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString())
  }
}

/**
 * A pointer drawn on the page (a headless browser has none), in whatever layer is on top. It is
 * not there until the pointer first moves, and then fades in rather than blinking on.
 */
export const POINTER = `
  const pointer = document.createElement('div')
  pointer.style.cssText =
    'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:22px;height:22px;' +
    'margin:-3px 0 0 -5px;filter:drop-shadow(0 1px 2px rgb(0 0 0 / .45));opacity:0;' +
    'transition:opacity .25s ease-out'
  pointer.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 3l14 8.5-6.2 1.3 3.6 6.7-2.6 1.4-3.6-6.8L5 18.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>'
  addEventListener('pointermove', (event) => {
    const layer = document.querySelector('dialog[open]') ?? document.body
    if (pointer.parentNode !== layer) {
      layer.append(pointer)
      requestAnimationFrame(() => { pointer.style.opacity = '1' })
    }
    pointer.style.transform = 'translate(' + event.clientX + 'px,' + event.clientY + 'px)'
  }, true)
`

/**
 * Two animations as one GIF, `left` beside `right` with a line between them, as long as `left`,
 * which is `width` by `height` pixels. `right` is redrawn at 20 frames a second, padded with black
 * to that size and held on its last frame.
 *
 * A GIF, where the other animations are animated PNGs: both halves scroll, so most frames are new
 * from edge to edge, and that costs a lossless PNG four times the bytes. On black, with a
 * terminal's few colours beside the page's, 96 colours keep the letters' edges smooth.
 *
 * With `clip`, the same two halves are also written as an MP4 there, in full colour, for a page
 * that plays video, and its last frame as a still beside it (`-still.png`): the poster, and what
 * stands with motion turned down.
 */
export function sideBySide(
  left: string,
  right: string,
  path: string,
  width: number,
  height: number,
  clip?: string,
) {
  const joined =
    `[1:v]fps=20,pad=${width}:${height}:0:0:black,tpad=stop_mode=clone:stop=-1[r];` +
    `[0:v][r]hstack=shortest=1,drawbox=x=${width - 1}:y=0:w=2:h=ih:color=0x2e2e2c:t=fill`
  const run = (args: string[]) => {
    const ffmpeg = Bun.spawnSync(['ffmpeg', '-y', '-loglevel', 'error', ...args])
    if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString())
  }
  const drawn = `${left}.gif`
  run([
    '-i',
    left,
    '-i',
    right,
    '-filter_complex',
    `${joined},split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none`,
    '-loop',
    '0',
    drawn,
  ])
  const gifsicle = Bun.spawnSync(['gifsicle', '-O3', drawn, '-o', path])
  if (gifsicle.exitCode !== 0) throw new Error(gifsicle.stderr.toString())
  if (!clip) return
  run([
    '-i',
    left,
    '-i',
    right,
    '-filter_complex',
    `${joined},format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '24',
    '-tune',
    'animation',
    '-movflags',
    '+faststart',
    '-an',
    clip,
  ])
  run([
    '-sseof',
    '-0.2',
    '-i',
    clip,
    // A poster loads with its page: 128 colours, with no dithering, keep the letters' edges at half
    // the bytes.
    '-filter_complex',
    'split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none',
    '-frames:v',
    '1',
    '-update',
    '1',
    clip.replace(/\.mp4$/, '-still.png'),
  ])
}
