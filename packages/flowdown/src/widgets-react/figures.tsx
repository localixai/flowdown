'use client'
/**
 * The primitives that show figures: a headline value, a bar filled to a share, a chart drawn from
 * data. A chart is data, never a drawing a model made: its line follows the values as they change.
 */
import { isColor, PALETTE } from '../widgets/catalog'
import { show } from '../widgets/expr/evaluate'
import type { Value } from '../widgets/expr/value'
import type { UiProps } from './layout'
import { Rolling } from './rolling'
import { useAttributes } from './runtime'

const number = (value: Value | undefined) =>
  typeof value === 'number' ? value : Number(value ?? NaN)

/** A figure as a reader reads it: at most two decimals unless it is small. */
const figure = (value: Value | undefined): string => {
  const n = number(value)
  if (typeof value === 'string' && !Number.isFinite(n)) return value
  if (!Number.isFinite(n)) return show(value ?? null)
  if (typeof value === 'string') return value
  const digits = Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 1 ? 2 : 3
  return Number(n.toFixed(digits))
    .toLocaleString('en-US', { maximumFractionDigits: digits })
    .replace(/,/g, ' ')
}

export function Metric({ node }: UiProps) {
  const { label, value, unit, color, align } = useAttributes(node)
  return (
    <div
      className="fd-ui-metric"
      data-color={isColor(color) ? color : undefined}
      data-align={typeof align === 'string' ? align : undefined}
    >
      {label !== undefined && <div className="fd-ui-metric-label">{show(label)}</div>}
      <div className="fd-ui-metric-value">
        {value === undefined ? '…' : <Rolling text={figure(value)} />}
        {unit !== undefined && <span className="fd-ui-metric-unit"> {show(unit)}</span>}
      </div>
    </div>
  )
}

export function Progress({ node }: UiProps) {
  const { value, max, label, color } = useAttributes(node)
  const share = Math.min(1, Math.max(0, number(value) / (number(max ?? 100) || 100))) || 0
  return (
    <div className="fd-ui-progress" data-color={isColor(color) ? color : undefined}>
      {label !== undefined && <div className="fd-ui-progress-label">{show(label)}</div>}
      <div
        className="fd-ui-progress-track"
        role="progressbar"
        aria-valuenow={Math.round(share * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="fd-ui-progress-fill" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  )
}

const W = 560
const H = 200
const PAD = { left: 44, right: 28, top: 12, bottom: 26 }

/** Round steps for an axis: 1, 2 or 5 times a power of ten. */
function ticks(high: number): number[] {
  if (!(high > 0)) return [0]
  const raw = high / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let t = 0; out.length < 9; t += step) {
    out.push(Number(t.toPrecision(10)))
    if (t >= high) break
  }
  return out
}

export function Chart({ node }: UiProps) {
  const { type, data, x, y, unit, color } = useAttributes(node)
  const rows = Array.isArray(data) ? (data.slice(0, 200) as Record<string, Value>[]) : []
  const xKey = typeof x === 'string' ? x : 'x'
  const keys = (typeof y === 'string' ? y : 'y')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
    .slice(0, 6)
  if (rows.length === 0) return <div className="fd-ui-chart" data-empty="" />
  const values = rows.flatMap((row) =>
    keys.map((key) => number(row?.[key])).filter(Number.isFinite),
  )
  const axis = ticks(Math.max(0, ...values))
  const top = axis[axis.length - 1] || 1
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const bar = type === 'bar'
  const slot = innerW / rows.length
  const px = (index: number) =>
    PAD.left +
    (bar
      ? slot * index + slot / 2
      : rows.length === 1
        ? innerW / 2
        : (innerW * index) / (rows.length - 1))
  const py = (value: number) => PAD.top + innerH - (Math.max(0, value) / top) * innerH
  const hues = isColor(color)
    ? [color, ...PALETTE.filter((hue) => hue !== color)]
    : ['blue', 'orange', 'green', 'purple', 'teal', 'pink']
  const every = Math.ceil(rows.length / 8)
  return (
    <figure className="fd-ui-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={keys.join(', ')}>
        {axis.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={py(t)}
              y2={py(t)}
              className="fd-ui-chart-grid"
            />
            <text x={PAD.left - 6} y={py(t) + 4} textAnchor="end" className="fd-ui-chart-tick">
              {figure(t)}
            </text>
          </g>
        ))}
        {rows.map((row, index) =>
          index % every === 0 ? (
            <text
              key={index}
              x={px(index)}
              y={H - 8}
              textAnchor="middle"
              className="fd-ui-chart-tick"
            >
              {show(row?.[xKey] ?? null)}
            </text>
          ) : null,
        )}
        {keys.map((key, series) => {
          const hue = `var(--fd-${hues[series % hues.length]})`
          if (bar) {
            const width = (slot * 0.7) / keys.length
            return rows.map((row, index) => {
              const v = number(row?.[key])
              return Number.isFinite(v) ? (
                <rect
                  key={`${key}${index}`}
                  x={px(index) - (slot * 0.7) / 2 + width * series}
                  y={py(v)}
                  width={width}
                  height={py(0) - py(v)}
                  rx={3}
                  fill={hue}
                />
              ) : null
            })
          }
          const points = rows
            .map((row, index) => [px(index), py(number(row?.[key]))] as const)
            .filter(([, v]) => Number.isFinite(v))
          const d = points
            .map(([px1, py1], i) => `${i === 0 ? 'M' : 'L'}${px1.toFixed(1)} ${py1.toFixed(1)}`)
            .join(' ')
          return (
            <g key={key}>
              <path
                d={`${d} L${points[points.length - 1]![0].toFixed(1)} ${py(0)} L${points[0]![0].toFixed(1)} ${py(0)} Z`}
                fill={hue}
                opacity={0.12}
              />
              <path d={d} fill="none" stroke={hue} strokeWidth={2.5} strokeLinejoin="round" />
              {points.map(([cx, cy], i) => (
                <circle key={i} cx={cx} cy={cy} r={3} fill={hue} />
              ))}
            </g>
          )
        })}
      </svg>
      {(keys.length > 1 || unit !== undefined) && (
        <figcaption className="fd-ui-chart-legend">
          {keys.length > 1 &&
            keys.map((key, series) => (
              <span key={key} data-color={hues[series % hues.length]}>
                {key}
              </span>
            ))}
          {unit !== undefined && <span>{show(unit)}</span>}
        </figcaption>
      )}
    </figure>
  )
}
