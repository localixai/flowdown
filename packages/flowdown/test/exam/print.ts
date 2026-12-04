/**
 * Exam (protected): the outline of a document as `spec/forms/spec.txt` prints its widget cases,
 * read from the npm package's tree. `crates/flowdown/tests/widgets_exam.rs` prints the crate's
 * tree the same way, so both parsers are held to one text.
 */
import type { Node } from '../../src/engine'

/** A run of text, quoted as JSON quotes it. */
const quoted = (text: string) => JSON.stringify(text)

type RawAttribute = { text: string; bare?: true } | { expr: string } | { flag: true }

const attribute = (key: string, raw: RawAttribute): string =>
  'flag' in raw
    ? key
    : 'expr' in raw
      ? `${key}={${raw.expr}}`
      : raw.bare
        ? `${key}=${raw.text}`
        : `${key}=${quoted(raw.text)}`

function head(node: Node): string | null {
  const data = (node.data ?? {}) as Record<string, unknown>
  switch (node.type) {
    case 'paragraph':
      return 'paragraph'
    case 'heading':
      return `heading ${node.depth}`
    case 'list':
      return node.ordered ? 'list ordered' : 'list'
    case 'listItem':
      return 'item'
    case 'blockquote':
      return 'quote'
    case 'code':
      return 'code block'
    case 'html':
      return `html ${quoted((node.value ?? '').trimEnd())}`
    case 'thematicBreak':
      return 'rule'
    case 'break':
      return 'break'
    case 'strong':
      return 'strong'
    case 'emphasis':
      return 'emphasis'
    case 'inlineCode':
      return `code ${quoted(node.value ?? '')}`
    case 'link':
      return `link ${quoted(String(node.url ?? ''))}`
    case 'component': {
      const component = data.component as { name: string; attributes: Record<string, RawAttribute> }
      const attributes = Object.entries(component.attributes).map(([key, raw]) =>
        attribute(key, raw),
      )
      return ['component', component.name, ...attributes].join(' ')
    }
    case 'logic': {
      const logic = data.logic as { kind: string; head: string }
      return `${logic.kind} ${logic.head}`
    }
    case 'value':
      return `value {${String(data.value)}}`
    case 'span': {
      const props = (data.hProperties ?? {}) as Record<string, unknown>
      const color = typeof props.dataColor === 'string' ? props.dataColor : ''
      const mark = props.dataMark !== undefined
      return color ? `color ${color}${mark ? ' mark' : ''}` : 'mark'
    }
    default:
      return node.type
  }
}

function walk(nodes: readonly Node[], depth: number, out: string[]): void {
  let text: string | null = null
  const flush = () => {
    if (text !== null) out.push(`${'  '.repeat(depth)}text ${quoted(text)}`)
    text = null
  }
  for (const node of nodes) {
    if (node.type === 'text') {
      text = (text ?? '') + (node.value ?? '')
      continue
    }
    flush()
    if (node.type === 'logic') {
      out.push(`${'  '.repeat(depth)}${head(node)}`)
      const [then, other] = node.children ?? []
      out.push(`${'  '.repeat(depth + 1)}then`)
      walk(then?.children ?? [], depth + 2, out)
      if ((other?.children ?? []).length > 0) {
        out.push(`${'  '.repeat(depth + 1)}else`)
        walk(other?.children ?? [], depth + 2, out)
      }
      continue
    }
    const line = head(node)
    if (line !== null) out.push(`${'  '.repeat(depth)}${line}`)
    if (node.type !== 'code' && node.type !== 'inlineCode' && node.type !== 'html')
      walk(node.children ?? [], depth + 1, out)
  }
  flush()
}

/** The outline of a document: a line per node, two spaces deeper per level, then a newline. */
export function outline(root: Node): string {
  const out: string[] = []
  walk(root.children ?? [], 0, out)
  return out.length ? `${out.join('\n')}\n` : '(empty)\n'
}
