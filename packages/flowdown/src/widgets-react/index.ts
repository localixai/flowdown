/**
 * `@localix-ai/flowdown/widgets/react`: Generative Markdown drawn in React. Pass the extension, the
 * components, and wrap the reply in `<WidgetsProvider>`, which keeps its state:
 *
 * ```tsx
 * const extensions = [widgets({ catalog })]
 * const components = { ...widgetsComponents, ...widgetComponents({ case: CaseCard }) }
 * <WidgetsProvider onSend={send}>
 *   <Markdown extensions={extensions} components={components}>{reply}</Markdown>
 * </WidgetsProvider>
 * ```
 */
import type { ComponentType } from 'react'
import { widgetTag } from '../widgets/catalog'
import { Checkbox, Form, Radio, RadioGroup, Textarea } from './choices'
import { Chart, Metric, Progress } from './figures'
import { Button, Input, Pressable, Slider, Switch } from './inputs'
import {
  Badge,
  Branch,
  Caption,
  Card,
  Col,
  Divider,
  Grid,
  GridItem,
  Let,
  Logic,
  Row,
  State,
  Title,
  ValueText,
  type UiProps,
} from './layout'

export {
  WidgetsProvider,
  useAttributes,
  useScope,
  type WidgetEvent,
  type WidgetHost,
  type WidgetPolicy,
  type WidgetVerdict,
  type WidgetsProviderProps,
} from './runtime'
export type { UiProps } from './layout'

const primitives: Record<string, ComponentType<UiProps>> = {
  state: State,
  let: Let,
  card: Card,
  row: Row,
  col: Col,
  grid: Grid,
  'grid-item': GridItem,
  divider: Divider,
  title: Title,
  caption: Caption,
  badge: Badge,
  metric: Metric,
  progress: Progress,
  chart: Chart,
  slider: Slider,
  input: Input,
  switch: Switch,
  button: Button,
  pressable: Pressable,
  form: Form,
  textarea: Textarea,
  'radio-group': RadioGroup,
  radio: Radio,
  checkbox: Checkbox,
}

/** flowdown's primitives, the values in text and the blocks of logic, by the keys `<Markdown>` reads. */
export const widgetsComponents: Record<string, ComponentType<UiProps>> = {
  ...Object.fromEntries(
    Object.entries(primitives).map(([name, component]) => [widgetTag(name), component]),
  ),
  'fd-ui-value': ValueText,
  'fd-ui-logic': Logic,
  'fd-ui-branch': Branch,
}
