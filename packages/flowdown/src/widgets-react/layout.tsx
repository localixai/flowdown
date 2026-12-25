'use client'
/**
 * The primitives that lay a reply out and say things: panels, rows, grids, titles, labels, values
 * shown in text, and the blocks of logic that repeat and choose. Each is a plain element with an
 * `fd-ui-` class: a page restyles them with CSS, or replaces any one through `components`.
 */
import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { isColor } from '../widgets/catalog'
import { show } from '../widgets/expr/evaluate'
import type { Value } from '../widgets/expr/value'
import { logicOf } from '../widgets/runtime'
import {
  LocalScope,
  useAttributes,
  useDeclare,
  useItems,
  useScope,
  valueOf,
  type UiNode,
} from './runtime'

export interface UiProps {
  node?: UiNode
  children?: ReactNode
}

const colorOf = (value: Value | undefined) => (isColor(value) ? value : undefined)

const box = (className: string) =>
  function Box({ children }: UiProps) {
    return <div className={className}>{children}</div>
  }

const word = (value: Value | undefined) => (typeof value === 'string' ? value : undefined)

/** A panel; `size=sm` keeps it as narrow as a tool (a calculator), `md` a form. */
export function Card({ node, children }: UiProps) {
  const { size } = useAttributes(node)
  return (
    <div className="fd-ui-card" data-size={word(size)}>
      {children}
    </div>
  )
}
const JUSTIFY: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
}

/** Side by side; `justify=between` pushes the first and the last apart, `align` sets them in height. */
export function Row({ node, children }: UiProps) {
  const { justify, align } = useAttributes(node)
  const style = {
    justifyContent: typeof justify === 'string' ? JUSTIFY[justify] : undefined,
    alignItems: typeof align === 'string' ? JUSTIFY[align] : undefined,
  }
  return (
    <div className="fd-ui-row" style={style} data-justify={style.justifyContent ? '' : undefined}>
      {children}
    </div>
  )
}
export const Col = box('fd-ui-col')

export function Grid({ node, children }: UiProps) {
  const { columns } = useAttributes(node)
  const count = Math.min(12, Math.max(1, Math.round(Number(columns ?? 2)) || 2))
  return (
    <div className="fd-ui-grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {children}
    </div>
  )
}

export function GridItem({ node, children }: UiProps) {
  const { span } = useAttributes(node)
  const columns = Math.min(12, Math.max(1, Math.round(Number(span ?? 1)) || 1))
  return (
    <div
      className="fd-ui-grid-item"
      style={columns > 1 ? { gridColumn: `span ${columns}` } : undefined}
    >
      {children}
    </div>
  )
}

export function Divider() {
  return <hr className="fd-ui-divider" />
}

export function Title({ node, children }: UiProps) {
  const { size, align } = useAttributes(node)
  return (
    <div
      className="fd-ui-title"
      data-size={typeof size === 'string' ? size : 'md'}
      data-align={word(align)}
    >
      {children}
    </div>
  )
}

export function Caption({ node, children }: UiProps) {
  const { align } = useAttributes(node)
  return (
    <div className="fd-ui-caption" data-align={word(align)}>
      {children}
    </div>
  )
}

export function Badge({ node, children }: UiProps) {
  const { color } = useAttributes(node)
  return (
    <span className="fd-ui-badge" data-color={colorOf(color)}>
      {children}
    </span>
  )
}

/** `{expression}` in text: its value, or nothing while it has none. */
export function ValueText({ node }: UiProps) {
  const scope = useScope()
  const source = (node?.data as { value?: string } | undefined)?.value ?? ''
  return <>{show(valueOf(source, scope))}</>
}

export function State({ node }: UiProps) {
  useDeclare('state', node)
  return null
}

export function Let({ node }: UiProps) {
  useDeclare('let', node)
  return null
}

export function Branch({ children }: UiProps) {
  return <>{children}</>
}

/** `{#each list as item, i}` repeats its branch per item; `{#if test}` draws one of two. */
export function Logic({ node, children }: UiProps) {
  const scope = useScope()
  const raw = node?.data?.logic as { kind: string; head: string } | undefined
  const [then, otherwise] = Children.toArray(children).filter(isValidElement)
  const logic = logicOf(raw?.kind ?? 'if', raw?.head ?? '', scope)
  const allowed = useItems(logic.kind === 'each' ? logic.items.length : 0)
  if (logic.kind === 'if') return (logic.on ? then : otherwise) ?? null
  if (logic.items.length === 0) return otherwise ?? null
  return (
    <>
      {logic.items.slice(0, allowed).map((item, index) => (
        <Fragment key={index}>
          <LocalScope
            names={
              logic.index ? { [logic.item]: item, [logic.index]: index } : { [logic.item]: item }
            }
          >
            {then}
          </LocalScope>
        </Fragment>
      ))}
    </>
  )
}
