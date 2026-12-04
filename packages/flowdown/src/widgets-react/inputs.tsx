'use client'
/**
 * The primitives a reader acts through: a slider, a field, a switch, a button. A bound one writes
 * its variable in the reply's state; a button runs the action its `onpress` computes.
 */
import { useId, useRef, useState, type CSSProperties } from 'react'
import { isColor } from '../widgets/catalog'
import { show } from '../widgets/expr/evaluate'
import type { UiProps } from './layout'
import { useSent } from './choices'
import { Rolling } from './rolling'
import { bindingOf as nameOf } from '../widgets/runtime'
import { useActions, useAttributes, useScope } from './runtime'

/** The step's decimals: a value moved by 0.1 is shown as 0.3, not 0.30000000000000004. */
const decimals = (step: number) => (String(step).split('.')[1] ?? '').length

/**
 * A number the reader drags: a rail with its fill and a grip that swells while held. A press on the
 * rail glides the grip there; while dragging it follows the pointer. The arrow keys step it, Page
 * keys by a tenth, Home and End to the ends. A focus ring shows for the keyboard only.
 */
export function Slider({ node }: UiProps) {
  const id = useId()
  const { bind, min, max, step, label, unit } = useAttributes(node)
  const scope = useScope()
  const { set } = useActions()
  const rail = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(false)
  const name = nameOf(bind)
  const low = Number(min ?? 0)
  const high = Math.max(low + Number.EPSILON, Number(max ?? 100))
  const by = Number(step ?? 1) || 1
  const raw = Number(name ? (scope(name) ?? low) : low)
  const value = Number.isFinite(raw) ? Math.min(high, Math.max(low, raw)) : low
  const share = (value - low) / (high - low)
  const put = (next: number) => {
    const snapped = Math.min(high, Math.max(low, low + Math.round((next - low) / by) * by))
    if (name) set(name, Number(snapped.toFixed(decimals(by))))
  }
  const fromPointer = (x: number) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box) return
    // The grip's centre runs a half-grip in from each end, so it never hangs over.
    put(
      low +
        Math.min(1, Math.max(0, (x - box.left - GRIP / 2) / Math.max(1, box.width - GRIP))) *
          (high - low),
    )
  }
  const keys: Record<string, number> = {
    ArrowRight: by,
    ArrowUp: by,
    ArrowLeft: -by,
    ArrowDown: -by,
    PageUp: (high - low) / 10,
    PageDown: -(high - low) / 10,
  }
  const shown = `${Number(value.toFixed(decimals(by)))}${unit ? ` ${show(unit)}` : ''}`
  return (
    <div className="fd-ui-slider">
      <div className="fd-ui-field-head">
        <span id={id}>{show(label ?? null)}</span>
        <output aria-hidden>
          <Rolling text={shown} />
        </output>
      </div>
      <div
        ref={rail}
        className="fd-ui-slider-rail"
        role="slider"
        tabIndex={0}
        aria-labelledby={id}
        aria-valuemin={low}
        aria-valuemax={high}
        aria-valuenow={value}
        aria-valuetext={shown}
        data-held={held ? '' : undefined}
        style={{ '--fd-share': share } as CSSProperties}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          // Focus for the keys, without the ring a pointer does not need.
          event.currentTarget.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
          fromPointer(event.clientX)
          setHeld(true)
          event.preventDefault()
        }}
        onPointerMove={(event) => held && fromPointer(event.clientX)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onKeyDown={(event) => {
          const move = keys[event.key]
          if (move !== undefined) put(value + move)
          else if (event.key === 'Home') put(low)
          else if (event.key === 'End') put(high)
          else return
          event.preventDefault()
        }}
      >
        <span className="fd-ui-slider-track">
          <span className="fd-ui-slider-fill" />
        </span>
        <span className="fd-ui-slider-grip">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}

/** The grip's width in pixels, as styles/widgets.css draws it. */
const GRIP = 44

export function Input({ node }: UiProps) {
  const id = useId()
  const { bind, label, placeholder } = useAttributes(node)
  const scope = useScope()
  const { set } = useActions()
  const name = nameOf(bind)
  const current = name ? scope(name) : undefined
  return (
    <div className="fd-ui-input">
      {label !== undefined && <label htmlFor={id}>{show(label)}</label>}
      <input
        id={id}
        value={show(current ?? '')}
        placeholder={typeof placeholder === 'string' ? placeholder : undefined}
        onChange={(event) => {
          const text = event.currentTarget.value
          // A field that started as a number stays one, so arithmetic on it keeps working.
          if (name)
            set(
              name,
              typeof current === 'number' && text.trim() !== '' && Number.isFinite(Number(text))
                ? Number(text)
                : text,
            )
        }}
      />
    </div>
  )
}

export function Switch({ node }: UiProps) {
  const { bind, label } = useAttributes(node)
  const scope = useScope()
  const { set } = useActions()
  const name = nameOf(bind)
  const on = name ? !!scope(name) : false
  return (
    <label className="fd-ui-switch">
      <input
        type="checkbox"
        role="switch"
        aria-checked={on}
        checked={on}
        onChange={() => name && set(name, !on)}
      />
      <span>{show(label ?? null)}</span>
    </label>
  )
}

export function Button({ node, children }: UiProps) {
  const { color, submit, size, variant } = useAttributes(node)
  const { run } = useActions(node)
  const sent = useSent()
  return (
    <button
      type={submit ? 'submit' : 'button'}
      className="fd-ui-button"
      data-color={isColor(color) ? color : undefined}
      data-size={typeof size === 'string' ? size : undefined}
      data-variant={typeof variant === 'string' ? variant : undefined}
      data-sent={submit && sent ? '' : undefined}
      onClick={submit ? undefined : () => run('onpress')}
    >
      {children}
    </button>
  )
}

/**
 * An area pressed as a whole (a card that turns over, a tile that picks): any content, the action
 * in `onpress`. A `div` with the button's role, since a `<button>` may not hold blocks.
 */
export function Pressable({ node, children }: UiProps) {
  const { run } = useActions(node)
  const fire = () => run('onpress')
  return (
    <div
      role="button"
      tabIndex={0}
      className="fd-ui-pressable"
      onClick={fire}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        fire()
      }}
    >
      {children}
    </div>
  )
}
