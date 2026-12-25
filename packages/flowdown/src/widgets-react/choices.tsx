'use client'
/**
 * A questionnaire's parts: a form whose submit sends what the reader filled in, a longer field,
 * one choice of several (`<radio-group bind>` with `<radio value>`), and boxes to tick (`<checkbox
 * bind value>` keeps a list of the ticked values; without `value`, a yes or no). The model fills
 * what it already knows into `<state>`, so a reader corrects instead of typing from nothing.
 */
import { createContext, useContext, useId, useState, type FormEvent } from 'react'
import { show } from '../widgets/expr/evaluate'
import type { Value } from '../widgets/expr/value'
import type { UiProps } from './layout'
import { bindingOf as nameOf } from '../widgets/runtime'
import { useActions, useAttributes, useScope } from './runtime'

const SubmittedContext = createContext(false)

/** A form: its `onsubmit` action runs once on submit (`send(…)` writes the reader's message). */
export function Form({ node, children }: UiProps) {
  const { run } = useActions(node)
  const [sent, setSent] = useState(false)
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (sent) return
    run('onsubmit')
    setSent(true)
  }
  return (
    <form className="fd-ui-form" onSubmit={onSubmit} data-sent={sent ? '' : undefined}>
      <SubmittedContext.Provider value={sent}>
        <fieldset disabled={sent}>{children}</fieldset>
      </SubmittedContext.Provider>
    </form>
  )
}

/** Whether the form around has been sent: its button says so. */
export const useSent = () => useContext(SubmittedContext)

export function Textarea({ node }: UiProps) {
  const id = useId()
  const { bind, label, placeholder, rows } = useAttributes(node)
  const scope = useScope()
  const { set } = useActions()
  const name = nameOf(bind)
  return (
    <div className="fd-ui-input">
      {label !== undefined && <label htmlFor={id}>{show(label)}</label>}
      <textarea
        id={id}
        rows={Math.min(12, Math.max(1, Number(rows ?? 3) || 3))}
        value={show(name ? (scope(name) ?? '') : '')}
        placeholder={typeof placeholder === 'string' ? placeholder : undefined}
        onChange={(event) => name && set(name, event.currentTarget.value)}
      />
    </div>
  )
}

const GroupContext = createContext<{ name: string | undefined; id: string }>({
  name: undefined,
  id: '',
})

export function RadioGroup({ node, children }: UiProps) {
  const id = useId()
  const { bind, label } = useAttributes(node)
  return (
    <div
      className="fd-ui-choices"
      role="radiogroup"
      aria-label={label === undefined ? undefined : show(label)}
    >
      <GroupContext.Provider value={{ name: nameOf(bind), id }}>{children}</GroupContext.Provider>
    </div>
  )
}

export function Radio({ node, children }: UiProps) {
  const { value } = useAttributes(node)
  const group = useContext(GroupContext)
  const scope = useScope()
  const { set } = useActions()
  const own = value ?? null
  const on = group.name !== undefined && scope(group.name) === own
  return (
    <label className="fd-ui-choice" data-on={on ? '' : undefined}>
      <input
        type="radio"
        name={group.id}
        checked={on}
        onChange={() => group.name && set(group.name, own)}
      />
      <span className="fd-ui-mark" data-kind="radio" aria-hidden />
      <span>{children}</span>
    </label>
  )
}

export function Checkbox({ node, children }: UiProps) {
  const { bind, value } = useAttributes(node)
  const scope = useScope()
  const { set } = useActions()
  const name = nameOf(bind)
  const current = name ? scope(name) : undefined
  const list = Array.isArray(current) ? current : []
  const own = value ?? null
  const on = value === undefined ? !!current : list.includes(own)
  const toggle = () => {
    if (!name) return
    if (value === undefined) set(name, !on)
    else set(name, on ? list.filter((item: Value) => item !== own) : [...list, own])
  }
  return (
    <label className="fd-ui-choice" data-on={on ? '' : undefined}>
      <input type="checkbox" checked={on} onChange={toggle} />
      <span className="fd-ui-mark" data-kind="check" aria-hidden />
      <span>{children}</span>
    </label>
  )
}
