/**
 * `bun src/charts.ts`: the comparison charts, drawn from the result files, never
 * typed in: results/latest.json (`bun run bench`), results/size.json (`bun run size`) and
 * results/install.json (`bun run deps`). Writes results/charts/compare.png: every
 * measurement on one card. Drawn as SVG and rasterized at twice the size by Playwright's Chromium
 * (`bunx playwright-core install chromium-headless-shell`).
 *
 * Two sections, so a time is never read against a size: streaming speed, every panel in
 * milliseconds, then weight, each panel naming its own unit. A panel is scaled to its own longest
 * bar, and the number beside a bar is the measurement.
 *
 * And results/charts/speed.svg, the README's chart: the longest reply, fastest first. Both are dark
 * alone, as every picture in the documentation is.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const dir = join(import.meta.dir, '../results')
const size: Record<string, { atOnce: number }> = JSON.parse(
  readFileSync(join(dir, 'size.json'), 'utf8'),
)
const installed: Record<string, { packages: number }> = JSON.parse(
  readFileSync(join(dir, 'install.json'), 'utf8'),
)
const speed: {
  meta: {
    cpu: string
    runtime: string
    runs: number
    passes?: number
    budgetMs: number
    /** What the rows not measured in this run are, and in which Bun (run.ts). */
    reference?: string
  }
  rows: Array<{
    scenario: string
    pattern: string
    renderer: string
    totalMs: number
    timedOut: boolean
    drawnShare: number
  }>
} = JSON.parse(readFileSync(join(dir, 'latest.json'), 'utf8'))

/** Every chart lists the libraries in this order, so a row means the same library everywhere. */
const LIBRARIES = [
  {
    label: 'flowdown',
    size: 'flowdown',
    install: 'flowdown',
    speed: 'flowdown',
    ours: true,
  },
  { label: 'Streamdown', size: 'streamdown', install: 'streamdown', speed: 'streamdown' },
  {
    label: 'react-markdown',
    size: 'react-markdown + remark-gfm',
    install: 'react-markdown',
    speed: 'react-markdown',
  },
  {
    label: 'markdown-to-jsx',
    size: 'markdown-to-jsx',
    install: 'markdown-to-jsx',
    speed: 'markdown-to-jsx',
  },
  {
    label: 'markstream',
    size: 'markstream-react',
    install: 'markstream-react',
    speed: 'markstream',
  },
  { label: 'marked-react', size: 'marked-react', install: 'marked-react', speed: 'marked-react' },
]

type Unit = 'ms' | 'kb' | 'count' | 'times'
interface Bar {
  value: number
  /** Drawn as a full, hatched bar: the renderer ran out of time before the reply ended. */
  stopped?: string
}
interface Panel {
  title: string
  note: string
  unit: Unit
  bars: Bar[]
}
interface Section {
  title: string
  note: string
  panels: Panel[]
}

const frameRow = (scenario: string, renderer: string) => {
  const row = speed.rows.find(
    (r) => r.scenario === scenario && r.pattern === 'frame' && r.renderer === renderer,
  )
  if (!row) throw new Error(`no ${scenario} result for ${renderer}`)
  return row
}

function speedPanel(title: string, note: string, scenario: string): Panel {
  return {
    title,
    note,
    unit: 'ms',
    bars: LIBRARIES.map(({ speed: name }) => {
      const row = frameRow(scenario, name)
      return row.timedOut
        ? { value: Number.NaN, stopped: `stopped at ${Math.round(row.drawnShare)}%` }
        : { value: row.totalMs }
    }),
  }
}

const SECTIONS: Section[] = [
  {
    title: 'Streaming speed',
    note: 'main-thread milliseconds to stream one reply, start to end · shorter is better',
    panels: [
      speedPanel('Chat answer', '5k characters', 'chat-5k'),
      speedPanel('Long answer', '20k characters', 'answer-20k'),
      speedPanel('Tables', '20k characters', 'table-20k'),
      speedPanel('Code', '50k characters', 'code-50k'),
      speedPanel('Very long answer', '100k characters', 'long-100k'),
      speedPanel('A thread', '30 replies on one page', 'thread-30'),
    ],
  },
  {
    title: 'Weight',
    note: 'what a project takes on · smaller is better',
    panels: [
      {
        title: 'Download size',
        note: 'KB of gzipped JavaScript loaded with the component',
        unit: 'kb',
        bars: LIBRARIES.map(({ size: name }) => ({ value: size[name]!.atOnce })),
      },
      {
        title: 'Packages installed',
        note: 'what `npm install` adds, the library included',
        unit: 'count',
        bars: LIBRARIES.map(({ install: name }) => ({ value: installed[name]!.packages })),
      },
      {
        title: 'Cost of a 4× longer reply',
        note: 'time for 40k over 10k · 4× is linear, 16× reparses it all',
        unit: 'times',
        bars: LIBRARIES.map(({ speed: name }) => ({
          value: frameRow('answer-40k', name).totalMs / frameRow('answer-10k', name).totalMs,
        })),
      },
    ],
  },
]

const theme = {
  page: '#0b0b0b',
  text: '#f4f4f2',
  muted: '#b0b0ad',
  bar: '#4a4a47',
  ours: '#f4f4f2',
  rule: '#2e2e2c',
}

/** One unit to a panel, and milliseconds everywhere in the speed section: 37 ms reads against 2,773 ms. */
const format = (value: number, unit: Unit) => {
  // To a tenth, as size.md has it: a whole number would round a figure already rounded.
  if (unit === 'kb') return `${value.toFixed(1)} KB`
  if (unit === 'count') return `${value}`
  if (unit === 'times') return `${value.toFixed(1)}×`
  return `${Math.round(value).toLocaleString('en-US')} ms`
}
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const COLUMNS = 3
const PANEL_W = 372
const GAP_X = 42
const ROW_H = 26
const HEAD_H = 54
const GAP_Y = 30
const SECTION_H = 58
const SECTION_GAP = 26
const LABEL_W = 116
const VALUE_W = 76
/** The shortest bar drawn, so the fastest row is a bar and not a hairline beside a slow one. */
const MIN_BAR = 6
const PANEL_H = HEAD_H + LIBRARIES.length * ROW_H
const WIDTH = COLUMNS * PANEL_W + (COLUMNS - 1) * GAP_X
/** White space around the chart, inside the card. */
const PAD = 36
const CORNER = 16
/** Pixels to a unit: sharp on a high-density screen and when zoomed. */
const SCALE = 2

function draw() {
  const parts: string[] = []
  let top = 0
  for (const section of SECTIONS) {
    if (top > 0) top += SECTION_GAP
    parts.push(
      `<text x="0" y="${top + 16}" class="section">${escape(section.title)}</text>`,
      `<text x="0" y="${top + 35}" class="note">${escape(section.note)}</text>`,
      `<line x1="0" y1="${top + 46}" x2="${WIDTH}" y2="${top + 46}" stroke="${theme.rule}"/>`,
    )
    top += SECTION_H
    section.panels.forEach((panel, index) => {
      const x = (index % COLUMNS) * (PANEL_W + GAP_X)
      const y = top + Math.floor(index / COLUMNS) * (PANEL_H + GAP_Y)
      const longest = Math.max(...panel.bars.map((b) => (b.stopped ? 0 : b.value)))
      const track = PANEL_W - LABEL_W - VALUE_W
      parts.push(
        `<text x="${x}" y="${y + 18}" class="title">${escape(panel.title)}</text>`,
        `<text x="${x}" y="${y + 37}" class="note">${escape(panel.note)}</text>`,
      )
      panel.bars.forEach((bar, row) => {
        const ours = LIBRARIES[row]!.ours
        const rowTop = y + HEAD_H + row * ROW_H
        const mid = rowTop + ROW_H / 2
        const width = bar.stopped ? track : Math.max(MIN_BAR, (bar.value / longest) * track)
        const fill = bar.stopped ? 'url(#stopped)' : ours ? theme.ours : theme.bar
        parts.push(
          `<text x="${x + LABEL_W - 10}" y="${mid + 4}" text-anchor="end" class="${ours ? 'ours' : 'label'}">${LIBRARIES[row]!.label}</text>`,
          `<rect x="${x + LABEL_W}" y="${rowTop + 5}" width="${width.toFixed(1)}" height="${ROW_H - 10}" rx="3" fill="${fill}"/>`,
          bar.stopped
            ? `<text x="${x + LABEL_W + 8}" y="${mid + 4}" class="inside">${bar.stopped}</text>`
            : `<text x="${x + LABEL_W + width + 8}" y="${mid + 4}" class="${ours ? 'ours' : 'value'}">${format(bar.value, panel.unit)}</text>`,
        )
      })
    })
    const rows = Math.ceil(section.panels.length / COLUMNS)
    top += rows * PANEL_H + (rows - 1) * GAP_Y
  }
  const footY = top + 34
  const { cpu, runtime, runs, passes = 1, reference = '' } = speed.meta
  const earlier = /, in (bun [\d.]+), which holds in /.exec(reference)?.[1]
  const where = earlier ? `flowdown in ${runtime}, the others in ${earlier}` : runtime
  const sampled =
    passes > 1 ? `median of ${passes} passes of ${runs} runs` : `median of ${runs} runs`
  parts.push(
    `<line x1="0" y1="${footY - 18}" x2="${WIDTH}" y2="${footY - 18}" stroke="${theme.rule}"/>`,
    `<text x="0" y="${footY}" class="note">Each panel has its own scale; the number beside a bar is the measurement. Every figure comes from a script in bench/.</text>`,
    `<text x="0" y="${footY + 18}" class="note">Speed: one update per animation frame, ${sampled}, ${escape(where)}, with happy-dom on an ${escape(cpu)}.</text>`,
  )
  const width = WIDTH + PAD * 2
  const height = footY + 26 + PAD * 2
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>
<pattern id="stopped" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${theme.bar}"/><rect width="3" height="8" fill="${theme.muted}" opacity="0.35"/></pattern>
<style>
text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; fill: ${theme.text}; }
.section { font-size: 17px; font-weight: 700; }
.title { font-size: 15px; font-weight: 600; }
.note { font-size: 12px; fill: ${theme.muted}; }
.label, .value { font-size: 12.5px; }
.value { fill: ${theme.muted}; font-variant-numeric: tabular-nums; }
.ours { font-size: 12.5px; font-weight: 600; fill: ${theme.ours}; font-variant-numeric: tabular-nums; }
.inside { font-size: 11.5px; fill: ${theme.text}; }
</style>
</defs>
<rect width="${width}" height="${height}" rx="${CORNER}" fill="${theme.page}"/>
<g transform="translate(${PAD} ${PAD})">
${parts.join('\n')}
</g>
</svg>
`,
  }
}

const { svg, width, height } = draw()
const path = join(dir, 'charts', 'compare.png')
mkdirSync(join(dir, 'charts'), { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE })
  await page.setContent(`<body style="margin:0">${svg}</body>`)
  // The card's rounded corners stay transparent, so it sits on any page colour.
  await page.locator('svg').screenshot({ path, omitBackground: true })
} finally {
  await browser.close()
}
console.log(`wrote results/charts/compare.png (${width * SCALE}×${height * SCALE})`)

/**
 * The longest reply alone, for the README: a bar a library, fastest first, and what each one
 * brings to the page beside it.
 */
function drawSpeed(): string {
  const rows = LIBRARIES.map((library) => ({ ...library, row: frameRow('long-100k', library.speed) }))
  const time = ({ row }: (typeof rows)[number]) => (row.timedOut ? Infinity : row.totalMs)
  rows.sort((a, b) => time(a) - time(b))
  const longest = Math.max(...rows.map(time).filter(Number.isFinite))
  const [width, left, room, step, top] = [880, 168, 330, 34, 74]
  const [kilobytes, packages] = [742, width - 28]
  const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`
  const cell = (x: number, y: number, kind: string, text: string | number, end = true) =>
    `<text x="${x}" y="${y}" class="${kind}"${end ? ' text-anchor="end"' : ''}>${text}</text>`
  const bars = rows.map((own, at) => {
    const y = top + at * step
    const ran = Number.isFinite(time(own))
    // One that never finished is drawn past the slowest that did.
    const wide = ran ? Math.max(3, (time(own) / longest) * room * 0.8) : room
    const said = ran ? seconds(time(own)) : `over ${speed.meta.budgetMs / 1000} s`
    const kind = own.ours ? 'ours' : 'value'
    return [
      cell(left - 14, y + 15, own.ours ? 'ours' : 'label', own.label),
      `<rect x="${left}" y="${y + 2}" width="${wide.toFixed(1)}" height="16" rx="3" fill="${own.ours ? theme.ours : theme.bar}"/>`,
      // Its length is cut: a break in the bar says so.
      ran ? '' : `<path d="M${left + room - 44} ${y + 20}l8 -20h7l-8 20z" fill="${theme.page}"/>`,
      cell(left + wide + 10, y + 15, kind, said, false),
      cell(kilobytes, y + 15, kind, `${Math.round(size[own.size]!.atOnce)} KB`),
      cell(packages, y + 15, kind, installed[own.install]!.packages),
    ].join('\n')
  })
  const height = top + rows.length * step + 14
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>
text { font: 14px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; fill: ${theme.text}; }
.value, .head { fill: ${theme.muted}; }
.head { font-size: 13px; }
.ours { font-weight: 600; }
</style>
<rect width="${width}" height="${height}" rx="12" fill="${theme.page}"/>
${cell(left, 38, 'head', 'Streaming a 100k-character reply', false)}
${cell(kilobytes, 38, 'head', 'Download, gzip')}
${cell(packages, 38, 'head', 'Packages')}
<line x1="28" y1="56" x2="${width - 28}" y2="56" stroke="${theme.rule}"/>
${bars.join('\n')}
</svg>
`
}

writeFileSync(join(dir, 'charts', 'speed.svg'), drawSpeed())
console.log('wrote results/charts/speed.svg')
