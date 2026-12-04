/**
 * The expressions a reply computes with: the part of JavaScript's expression grammar models write
 * without being taught (arithmetic, comparisons, `?:`, `??`, member access, arrays, records,
 * template strings, arrow functions as arguments), read into a tree and nothing else. No
 * statements, no assignment, no `new`, no globals: reading one runs nothing.
 */

export type Expr =
  | { k: 'lit'; v: unknown }
  | { k: 'id'; name: string }
  | { k: 'list'; items: (Expr | Spread)[] }
  | { k: 'rec'; entries: ([string, Expr] | Spread)[] }
  | { k: 'tpl'; parts: (string | Expr)[] }
  | { k: 'un'; op: string; a: Expr }
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'cond'; test: Expr; yes: Expr; no: Expr }
  | { k: 'get'; obj: Expr; key: Expr }
  | { k: 'call'; fn: Expr; args: Expr[] }
  | { k: 'fn'; params: string[]; body: Expr }

/** `...list` inside a list, `...record` inside a record: the one way to add without assigning. */
export type Spread = { k: 'spread'; a: Expr }

export class ExprError extends Error {}

/** The longest expression read: an attribute, not a program. */
const MAX_SOURCE = 4000
const MAX_DEPTH = 64

type Token = { t: 'num' | 'str' | 'id' | 'op' | 'tpl'; v: string; parts?: (string | string)[] }

const PUNCT = ['===', '!==', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '...']

const ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  b: '\b',
  f: '\f',
  v: '\v',
  '0': '\0',
}

/** The character a backslash at `at` writes, as JavaScript reads it, and where reading goes on. */
function escaped(src: string, at: number): [string, number] {
  const c = src[at + 1] ?? ''
  if (c === 'u') {
    const braced = /^\{([0-9a-fA-F]{1,6})\}/.exec(src.slice(at + 2))
    const plain = braced ? null : /^[0-9a-fA-F]{4}/.exec(src.slice(at + 2))
    const hex = braced?.[1] ?? plain?.[0]
    const code = hex === undefined ? NaN : parseInt(hex, 16)
    if (Number.isFinite(code) && code <= 0x10ffff)
      return [String.fromCodePoint(code), at + 2 + (braced ? braced[0].length : 4)]
  }
  if (c === 'x') {
    const hex = /^[0-9a-fA-F]{2}/.exec(src.slice(at + 2))?.[0]
    if (hex) return [String.fromCharCode(parseInt(hex, 16)), at + 4]
  }
  return [ESCAPES[c] ?? c, at + 2]
}

function tokenize(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]!
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i))!
      out.push({ t: 'num', v: m[0] })
      i += m[0].length
      continue
    }
    if (/[A-Za-z_$À-￿]/.test(c)) {
      const m = /^[\w$À-￿]+/.exec(src.slice(i))!
      out.push({ t: 'id', v: m[0] })
      i += m[0].length
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1
      let s = ''
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') {
          const [char, next] = escaped(src, j)
          s += char
          j = next
        } else s += src[j++]
      }
      if (j >= src.length) throw new ExprError('unclosed string')
      out.push({ t: 'str', v: s })
      i = j + 1
      continue
    }
    if (c === '`') {
      // A template string: its text and the source of each `${…}`, read again later.
      const parts: string[] = []
      let j = i + 1
      let s = ''
      while (j < src.length && src[j] !== '`') {
        if (src[j] === '\\') {
          const [char, next] = escaped(src, j)
          s += char
          j = next
        } else if (src[j] === '$' && src[j + 1] === '{') {
          let depth = 1
          let k = j + 2
          while (k < src.length && depth > 0) {
            if (src[k] === '{') depth++
            else if (src[k] === '}') depth--
            k++
          }
          parts.push(s, `\u0000${src.slice(j + 2, k - 1)}`)
          s = ''
          j = k
        } else s += src[j++]
      }
      if (j >= src.length) throw new ExprError('unclosed template')
      parts.push(s)
      out.push({ t: 'tpl', v: '', parts })
      i = j + 1
      continue
    }
    const p = PUNCT.find((op) => src.startsWith(op, i))
    out.push({ t: 'op', v: p ?? c })
    i += p?.length ?? 1
  }
  return out
}

const BINARY: Record<string, number> = {
  '??': 1,
  '||': 2,
  '&&': 3,
  '==': 4,
  '!=': 4,
  '===': 4,
  '!==': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '+': 6,
  '-': 6,
  '*': 7,
  '/': 7,
  '%': 7,
}

/** Reads an expression; throws `ExprError` when the text is not one. */
export function parseExpr(src: string, outer = 0): Expr {
  if (src.length > MAX_SOURCE) throw new ExprError('too long')
  const toks = tokenize(src)
  let pos = 0
  // How deep the reading is, the template strings around this one counted too.
  let depth = outer
  const deeper = () => {
    if (++depth > MAX_DEPTH) throw new ExprError('too deep')
  }
  const peek = (o = 0) => toks[pos + o]
  const isOp = (v: string, o = 0) => peek(o)?.t === 'op' && peek(o)?.v === v
  const eat = (v: string) => {
    if (!isOp(v)) throw new ExprError(`expected ${v}`)
    pos++
  }

  const arrowAhead = (): boolean => {
    if (peek()?.t === 'id' && isOp('=>', 1)) return true
    if (!isOp('(')) return false
    let d = 0
    for (let j = pos; j < toks.length; j++) {
      const t = toks[j]!
      if (t.t === 'op' && t.v === '(') d++
      else if (t.t === 'op' && t.v === ')' && --d === 0)
        return toks[j + 1]?.t === 'op' && toks[j + 1]?.v === '=>'
    }
    return false
  }

  const expr = (): Expr => {
    deeper()
    try {
      if (arrowAhead()) return arrow()
      const test = binary(0)
      if (!isOp('?')) return test
      pos++
      const yes = expr()
      eat(':')
      return { k: 'cond', test, yes, no: expr() }
    } finally {
      depth--
    }
  }

  const arrow = (): Expr => {
    const params: string[] = []
    if (peek()?.t === 'id') params.push(toks[pos++]!.v)
    else {
      eat('(')
      while (!isOp(')')) {
        const t = toks[pos++]
        if (t?.t !== 'id') throw new ExprError('bad parameter')
        params.push(t.v)
        if (isOp(',')) pos++
      }
      eat(')')
    }
    eat('=>')
    // `t => {x: t}` is a record, as a model means it, not a block.
    return { k: 'fn', params, body: expr() }
  }

  const binary = (min: number): Expr => {
    let a = unary()
    for (;;) {
      const t = peek()
      const prec = t?.t === 'op' ? BINARY[t.v] : undefined
      if (prec === undefined || prec <= min) return a
      pos++
      a = { k: 'bin', op: t!.v, a, b: binary(prec) }
    }
  }

  const unary = (): Expr => {
    if (isOp('!') || isOp('-') || isOp('+')) {
      const op = toks[pos++]!.v
      deeper()
      try {
        return { k: 'un', op, a: unary() }
      } finally {
        depth--
      }
    }
    return postfix(primary())
  }

  const args = (): Expr[] => {
    const out: Expr[] = []
    eat('(')
    while (!isOp(')')) {
      out.push(expr())
      if (isOp(',')) pos++
      else if (!isOp(')')) throw new ExprError('expected , or )')
    }
    eat(')')
    return out
  }

  const postfix = (e: Expr): Expr => {
    for (;;) {
      if (isOp('.') || isOp('?.')) {
        pos++
        const t = toks[pos++]
        if (t?.t !== 'id') throw new ExprError('expected a name')
        e = { k: 'get', obj: e, key: { k: 'lit', v: t.v } }
      } else if (isOp('[')) {
        pos++
        const key = expr()
        eat(']')
        e = { k: 'get', obj: e, key }
      } else if (isOp('(')) e = { k: 'call', fn: e, args: args() }
      else return e
    }
  }

  const primary = (): Expr => {
    const t = toks[pos++]
    if (t === undefined) throw new ExprError('unexpected end')
    if (t.t === 'num') return { k: 'lit', v: Number(t.v) }
    if (t.t === 'str') return { k: 'lit', v: t.v }
    if (t.t === 'tpl')
      return {
        k: 'tpl',
        parts: t.parts!.map((part) =>
          part.startsWith('\u0000') ? parseExpr(part.slice(1), depth + 1) : part,
        ),
      }
    if (t.t === 'id') {
      if (t.v === 'true') return { k: 'lit', v: true }
      if (t.v === 'false') return { k: 'lit', v: false }
      if (t.v === 'null' || t.v === 'undefined') return { k: 'lit', v: null }
      return { k: 'id', name: t.v }
    }
    if (t.v === '(') {
      const e = expr()
      eat(')')
      return e
    }
    if (t.v === '[') {
      const items: (Expr | Spread)[] = []
      while (!isOp(']')) {
        items.push(spread() ?? expr())
        if (isOp(',')) pos++
        else if (!isOp(']')) throw new ExprError('expected , or ]')
      }
      eat(']')
      return { k: 'list', items }
    }
    if (t.v === '{') {
      const entries: ([string, Expr] | Spread)[] = []
      while (!isOp('}')) {
        const rest = spread()
        if (rest) {
          entries.push(rest)
          if (isOp(',')) pos++
          else if (!isOp('}')) throw new ExprError('expected , or }')
          continue
        }
        const key = toks[pos++]
        if (key?.t !== 'id' && key?.t !== 'str') throw new ExprError('bad key')
        if (isOp(':')) {
          pos++
          entries.push([key.v, expr()])
        } else entries.push([key.v, { k: 'id', name: key.v }])
        if (isOp(',')) pos++
        else if (!isOp('}')) throw new ExprError('expected , or }')
      }
      eat('}')
      return { k: 'rec', entries }
    }
    throw new ExprError(`unexpected ${t.v}`)
  }

  function spread(): Spread | undefined {
    if (!isOp('...')) return undefined
    pos++
    return { k: 'spread', a: expr() }
  }

  const e = expr()
  if (pos < toks.length) throw new ExprError(`unexpected ${toks[pos]!.v}`)
  return e
}
