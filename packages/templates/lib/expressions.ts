/**
 * The expressions of templates: a small language read and evaluated here, never handed to `eval`
 * or `Function`. It has paths, calls, operators, arrows, lists, records and assignments, and
 * refuses the names that lead out of the screen or write HTML. Documents are written in the same
 * language (`rust/src/templates/expressions.rs`): what reads here reads there, and says the same.
 */

/** An expression, once read. */
export type Expression =
  | { k: 'lit'; v: unknown }
  | { k: 'id'; name: string }
  | { k: 'mem'; obj: Expression; prop: Expression; optional: boolean }
  | { k: 'call'; callee: Expression; args: Expression[]; optional: boolean }
  | { k: 'un'; op: string; arg: Expression }
  | { k: 'bin'; op: string; left: Expression; right: Expression }
  | { k: 'cond'; test: Expression; yes: Expression; no: Expression }
  | { k: 'arr'; items: Expression[] }
  | { k: 'obj'; entries: [Expression, Expression][] }
  | { k: 'text'; parts: Expression[] }
  | { k: 'arrow'; params: string[]; body: Expression }
  | { k: 'assign'; target: Expression; value: Expression }
  | { k: 'seq'; items: Expression[] }

type Token = { t: 'num' | 'str' | 'id' | 'op'; v: string } | { t: 'text'; v: string; parts: Expression[] }

const OPERATORS = [
  '===', '!==', '...', '?.', '??', '=>', '==', '!=', '<=', '>=', '&&', '||',
  '+', '-', '*', '/', '%', '<', '>', '!', '?', ':', '.', ',', '(', ')', '[', ']', '{', '}', '=', ';',
]

/**
 * Names no expression reads or sets: they lead to code made of text, out of the screen of the
 * component, or write HTML as is. The last two are how the renderer tells its own values.
 */
export const FORBIDDEN_NAMES: ReadonlySet<string> = new Set([
  'constructor', '__proto__', 'prototype', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
  'ownerDocument', 'defaultView', 'getRootNode', 'composedPath', 'contentWindow', 'contentDocument',
  'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'setHTMLUnsafe', 'parseHTMLUnsafe', 'createContextualFragment', 'srcdoc',
  'setAttribute', 'setAttributeNS', 'setAttributeNode', 'setAttributeNodeNS', 'execCommand',
  '_$litType$', '_$litDirective$',
])

/**
 * Names no expression reads on an element of the page: they open its attributes, its sandbox or
 * the page of a frame. A record may well have a field of that name.
 */
export const FORBIDDEN_ON_ELEMENTS: ReadonlySet<string> = new Set([
  'attributes', 'getAttributeNode', 'getAttributeNodeNS', 'removeAttribute', 'removeAttributeNS', 'removeAttributeNode',
  'toggleAttribute', 'sandbox', 'getSVGDocument', 'setHTML', 'nonce',
])

/** What an expression sets on an element: the state of a field, never an address nor a content. */
const SET_ON_ELEMENTS = new Set(['value', 'checked', 'indeterminate', 'selectedIndex', 'open', 'scrollTop', 'scrollLeft'])

const REFUSED = new Set(Array.from(FORBIDDEN_NAMES, (name) => name.toLowerCase()))

/** Whether a template may not write the attribute or the property `name` of an element. */
export function refusedName(name: string): boolean {
  const plain = name.replace(/-/g, '').toLowerCase()
  return /^on[a-z]+$/i.test(name) || (plain !== 'srcdoc' && REFUSED.has(plain))
}

/** Whether a browser would run the address, as it reads it: spaces and control characters aside. */
// eslint-disable-next-line no-control-regex
export const runsCode = (address: string): boolean => /^javascript:/i.test(address.replace(/[\u0000-\u0020]/g, ''))

export class ExpressionError extends Error {}

/** Deeper than anyone writes: what goes past it was made to exhaust who reads it. */
const DEEPEST = 100
let depth = 0

function deeper<T>(source: string, read: () => T): T {
  if (depth >= DEEPEST) throw new ExpressionError(`it nests too deep: ${source.slice(0, 80)}`)
  depth++
  try {
    return read()
  } finally {
    depth--
  }
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '0': '\0' }

/** The character written at `at`, after its backslash, and where the text goes on. */
function escaped(source: string, at: number): [string, number] {
  const coded = /^(?:u([0-9a-f]{4})|u\{([0-9a-f]{1,5})\}|x([0-9a-f]{2}))/i.exec(source.slice(at, at + 9))
  if (coded) return [String.fromCodePoint(parseInt(coded[1] ?? coded[2] ?? coded[3], 16)), at + coded[0].length]
  const c = source[at] ?? ''
  return [ESCAPES[c] ?? c, at + 1]
}

/** Reads the text that opens at `at`, and gives its pieces and where it ends. */
function readText(source: string, at: number): [Expression[], number] {
  const quote = source[at]
  const parts: Expression[] = []
  let text = ''
  let i = at + 1
  while (i < source.length && source[i] !== quote) {
    if (source[i] === '\\') {
      const [c, next] = escaped(source, i + 1)
      text += c
      i = next
    } else if (quote === '`' && source.startsWith('${', i)) {
      const end = closing(source, i + 2)
      parts.push({ k: 'lit', v: text }, parse(source.slice(i + 2, end)))
      text = ''
      i = end + 1
    } else text += source[i++]
  }
  if (i >= source.length) throw new ExpressionError(`unterminated string in ${source}`)
  parts.push({ k: 'lit', v: text })
  return [parts, i + 1]
}

/** Where the brace opened before `at` closes. */
function closing(source: string, at: number): number {
  let open = 1
  for (let i = at; i < source.length; i++) {
    const c = source[i]
    if (c === '"' || c === "'" || c === '`') i = deeper(source, () => textEnd(source, i))
    else if (c === '{') open++
    else if (c === '}' && --open === 0) return i
  }
  throw new ExpressionError(`unterminated string in ${source}`)
}

/** Where the text that opens at `at` closes, what it holds left unread. */
function textEnd(source: string, at: number): number {
  for (let i = at + 1; i < source.length; i++) {
    if (source[i] === source[at]) return i
    if (source[i] === '\\') i++
    else if (source[at] === '`' && source.startsWith('${', i)) i = closing(source, i + 2)
  }
  throw new ExpressionError(`unterminated string in ${source}`)
}

function tokenize(source: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < source.length) {
    const c = source[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    const rest = source.slice(i)
    const number = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(rest)
    if (number) {
      out.push({ t: 'num', v: number[0] })
      i += number[0].length
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      const [parts, end] = readText(source, i)
      const only = parts[0]
      out.push(parts.length === 1 && only.k === 'lit' ? { t: 'str', v: String(only.v) } : { t: 'text', v: '`', parts })
      i = end
      continue
    }
    const name = NAME.exec(rest)
    if (name) {
      out.push({ t: 'id', v: name[0] })
      i += name[0].length
      continue
    }
    const op = OPERATORS.find((o) => rest.startsWith(o))
    if (!op) throw new ExpressionError(`unexpected ${c} in ${source}`)
    out.push({ t: 'op', v: op })
    i += op.length
  }
  return out
}

/** What starts and what goes on in a name, accents included. */
const NAME = /^[\p{Alphabetic}_$][\p{Alphabetic}\p{N}_$]*/u

/** Words that are operators between two values: XML takes them without escaping. Elsewhere they are names. */
const WORD_OPERATORS: Record<string, string> = { or: '||', and: '&&', lt: '<', lte: '<=', gt: '>', gte: '>=' }

const PRECEDENCE: Record<string, number> = {
  '??': 1, '||': 2, '&&': 3,
  '==': 4, '!=': 4, '===': 4, '!==': 4,
  '<': 5, '>': 5, '<=': 5, '>=': 5,
  '+': 6, '-': 6, '*': 7, '/': 7, '%': 7,
}

const WORDS: Record<string, unknown> = { true: true, false: false, null: null, undefined: undefined }

class Reader {
  i = 0
  constructor(
    readonly tokens: Token[],
    readonly source: string,
  ) {}

  /** Whether the operator `v` stands `ahead` tokens from here. */
  sees(v: string, ahead = 0): boolean {
    const t = this.tokens[this.i + ahead]
    return t?.t === 'op' && t.v === v
  }
  eat(v: string): boolean {
    if (!this.sees(v)) return false
    this.i++
    return true
  }
  expect(v: string): void {
    if (!this.eat(v)) throw new ExpressionError(`expected ${v} in ${this.source}`)
  }
  next(): Token {
    const t = this.tokens[this.i++]
    if (!t) throw new ExpressionError(`unexpected end of ${this.source}`)
    return t
  }

  sequence(): Expression {
    const items = [this.assignment()]
    while (this.eat(';') || this.eat(',')) {
      if (this.i >= this.tokens.length) break
      items.push(this.assignment())
    }
    return items.length === 1 ? items[0] : { k: 'seq', items }
  }

  assignment(): Expression {
    return deeper(this.source, () => this.assigned())
  }

  assigned(): Expression {
    const params = this.params()
    if (params) return { k: 'arrow', params, body: this.assignment() }
    const left = this.conditional()
    if (!this.eat('=')) return left
    if (left.k !== 'id' && left.k !== 'mem') throw new ExpressionError(`cannot assign in ${this.source}`)
    return { k: 'assign', target: left, value: this.assignment() }
  }

  /** The names an arrow takes, its `=>` read; null, and nothing read, when no arrow starts here. */
  params(): string[] | null {
    const first = this.tokens[this.i]
    if (first?.t === 'id' && this.sees('=>', 1)) {
      this.i += 2
      return [String(key(first.v))]
    }
    if (!this.sees('(')) return null
    const names: string[] = []
    let ahead = 1
    for (let t = this.tokens[this.i + ahead]; t?.t === 'id'; t = this.tokens[this.i + ahead]) {
      names.push(String(key(t.v)))
      ahead++
      if (!this.sees(',', ahead)) break
      ahead++
    }
    if (!this.sees(')', ahead) || !this.sees('=>', ahead + 1)) return null
    this.i += ahead + 2
    return names
  }

  conditional(): Expression {
    const test = this.binary(1)
    if (!this.eat('?')) return test
    const yes = this.assignment()
    this.expect(':')
    return { k: 'cond', test, yes, no: this.assignment() }
  }

  binary(least: number): Expression {
    let left = this.unary()
    for (;;) {
      const t = this.tokens[this.i]
      const op = t?.t === 'op' ? t.v : t?.t === 'id' && Object.hasOwn(WORD_OPERATORS, t.v) ? WORD_OPERATORS[t.v] : ''
      const rank = PRECEDENCE[op]
      if (rank === undefined || rank < least) return left
      this.i++
      left = { k: 'bin', op, left, right: this.binary(rank + 1) }
    }
  }

  unary(): Expression {
    const t = this.tokens[this.i]
    const op = (t?.t === 'op' && ['!', '-', '+'].includes(t.v)) || (t?.t === 'id' && ['typeof', 'not'].includes(t.v))
    if (!op) return this.postfix(this.primary())
    this.i++
    return { k: 'un', op: t.v === 'not' ? '!' : t.v, arg: deeper(this.source, () => this.unary()) }
  }

  postfix(node: Expression): Expression {
    for (;;) {
      const optional = this.eat('?.')
      if (this.eat('(')) node = { k: 'call', callee: node, args: this.list(')'), optional }
      else if (this.eat('[')) {
        const prop = named(this.assignment())
        this.expect(']')
        node = { k: 'mem', obj: node, prop, optional }
      } else if (optional || this.eat('.')) {
        const name = this.next()
        if (name.t !== 'id') throw new ExpressionError(`expected a name in ${this.source}`)
        node = { k: 'mem', obj: node, prop: named({ k: 'lit', v: name.v }), optional }
      } else return node
    }
  }

  /** What stands between commas, up to `end`. */
  list(end: string): Expression[] {
    const out: Expression[] = []
    while (!this.eat(end)) {
      out.push(this.assignment())
      if (this.eat(',')) continue
      this.expect(end)
      break
    }
    return out
  }

  primary(): Expression {
    const t = this.next()
    if (t.t === 'num') return { k: 'lit', v: Number(t.v) }
    if (t.t === 'str') return { k: 'lit', v: t.v }
    if (t.t === 'text') return { k: 'text', parts: t.parts }
    if (t.t === 'id') return Object.hasOwn(WORDS, t.v) ? { k: 'lit', v: WORDS[t.v] } : { k: 'id', name: String(key(t.v)) }
    if (t.v === '(') {
      const inner = this.sequence()
      this.expect(')')
      return inner
    }
    if (t.v === '[') return { k: 'arr', items: this.list(']') }
    if (t.v === '{') return this.record()
    throw new ExpressionError(`unexpected ${t.v} in ${this.source}`)
  }

  record(): Expression {
    const entries: [Expression, Expression][] = []
    while (!this.eat('}')) {
      if (this.eat('[')) {
        const computed = named(this.assignment())
        this.expect(']')
        this.expect(':')
        entries.push([computed, this.assignment()])
      } else {
        const word = this.next()
        if (word.t === 'op' || word.t === 'text') throw new ExpressionError(`bad key in ${this.source}`)
        const name = named({ k: 'lit', v: word.v })
        if (this.eat(':')) entries.push([name, this.assignment()])
        else if (word.t === 'id') entries.push([name, { k: 'id', name: word.v }])
        else throw new ExpressionError(`expected : in ${this.source}`)
      }
      if (this.eat(',')) continue
      this.expect('}')
      break
    }
    return { k: 'obj', entries }
  }
}

/** The same name of a member: one that is written and refused is told as it is read, wherever it would be used. */
function named(name: Expression): Expression {
  if (name.k === 'lit' && typeof name.v === 'string') key(name.v)
  return name
}

const cache = new Map<string, Expression>()

/** Reads an expression, or says why it does not read. */
export function parse(source: string): Expression {
  let node = cache.get(source)
  if (!node) {
    const reader = new Reader(tokenize(source), source)
    node = reader.sequence()
    if (reader.i < reader.tokens.length) throw new ExpressionError(`unexpected ${reader.tokens[reader.i].v} in ${source}`)
    cache.set(source, node)
  }
  return node
}

/** What is wrong in an expression, or null when it reads: nothing is evaluated. */
export function checkExpression(source: string): string | null {
  try {
    parse(source)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

/** Where names are read: the locals of the template first, then the component. */
export interface Scope {
  [name: string]: unknown
}

/** The key under which a scope holds the component its names are read from. */
export const COMPONENT: unique symbol = Symbol('component')

export function componentOf(scope: Scope): Record<string, unknown> | undefined {
  return (scope as Record<symbol, Record<string, unknown> | undefined>)[COMPONENT]
}

const GLOBALS: Record<string, unknown> = {
  Math,
  JSON,
  Number,
  String,
  Boolean,
  Array,
  // Not `assign`: it writes any key on anything, without the check made here.
  Object: Object.freeze({ keys: Object.keys, values: Object.values, entries: Object.entries }),
  Date,
  encodeURIComponent,
  parseInt,
  parseFloat,
  isNaN,
}

function lookup(scope: Scope, name: string): unknown {
  key(name)
  if (name in scope) return inside(scope[name], name)
  const component = componentOf(scope)
  if (component && name in component) {
    const value = component[name]
    // A method read from the component comes bound to it.
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(component) : inside(value, name)
  }
  return Object.hasOwn(GLOBALS, name) ? GLOBALS[name] : undefined
}

function key(prop: unknown): string | number {
  const k = typeof prop === 'number' ? prop : String(prop)
  if (typeof k === 'string' && FORBIDDEN_NAMES.has(k)) throw new ExpressionError(`${k} is not readable`)
  return k
}

const isElement = (obj: unknown): boolean => typeof Node !== 'undefined' && obj instanceof Node

/** Whether `value` is a window or a document, of this page or of a frame. */
function isPage(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  if (value === globalThis || value === globalThis.document) return true
  // Records and lists are told apart first: asking them anything would follow them.
  const proto = Object.getPrototypeOf(value) as unknown
  if (proto === Object.prototype || proto === Array.prototype) return false
  try {
    const it = value as { window?: unknown; nodeType?: unknown; createElement?: unknown }
    return it.window === value || (it.nodeType === 9 && typeof it.createElement === 'function')
  } catch {
    // The window of another site lets nothing be read.
    return true
  }
}

/** An event gives the window it happened in, and what listens on the page gives the page: neither is for a template. */
function inside(value: unknown, what: string): unknown {
  if (isPage(value)) throw new ExpressionError(`${what} is not readable`)
  return value
}

function member(obj: unknown, prop: unknown): unknown {
  if (obj === null || obj === undefined) return undefined
  const k = key(prop)
  if (typeof k === 'string' && FORBIDDEN_ON_ELEMENTS.has(k) && isElement(obj)) throw new ExpressionError(`${k} is not readable`)
  return inside((obj as Record<string | number, unknown>)[k], String(k))
}

/** What a path gives once a `?.` in it met nothing: the rest of the path is not read. */
const NOTHING = Symbol('nothing')
const missing = (value: unknown) => value === null || value === undefined

function follow(node: Expression, scope: Scope): unknown {
  if (node.k === 'mem') {
    const obj = follow(node.obj, scope)
    if (obj === NOTHING || (node.optional && missing(obj))) return NOTHING
    return member(obj, evaluate(node.prop, scope))
  }
  if (node.k !== 'call') return evaluate(node, scope)
  let self: unknown
  let fn: unknown
  if (node.callee.k === 'mem') {
    self = follow(node.callee.obj, scope)
    if (self === NOTHING || (node.callee.optional && missing(self))) return NOTHING
    fn = member(self, evaluate(node.callee.prop, scope))
  } else fn = follow(node.callee, scope)
  if (fn === NOTHING || (node.optional && missing(fn))) return NOTHING
  if (typeof fn !== 'function') throw new ExpressionError(`${describe(node.callee)} is not a function`)
  if (fn === Function || fn === eval) throw new ExpressionError('not callable')
  const args = node.args.map((a) => evaluate(a, scope))
  return inside((fn as (...a: unknown[]) => unknown).apply(self, args), describe(node.callee))
}

export function evaluate(node: Expression, scope: Scope): unknown {
  switch (node.k) {
    case 'lit':
      return node.v
    case 'id':
      return lookup(scope, node.name)
    case 'mem':
    case 'call': {
      const value = follow(node, scope)
      return value === NOTHING ? undefined : value
    }
    case 'un': {
      const v = evaluate(node.arg, scope)
      return node.op === '!' ? !v : node.op === '-' ? -(v as number) : node.op === '+' ? +(v as number) : typeof v
    }
    case 'bin':
      return combine(node.op, node.left, node.right, scope)
    case 'cond':
      return evaluate(evaluate(node.test, scope) ? node.yes : node.no, scope)
    case 'arr':
      return node.items.map((i) => evaluate(i, scope))
    case 'obj': {
      const out: Record<string, unknown> = {}
      for (const [k, v] of node.entries) out[key(evaluate(k, scope))] = evaluate(v, scope)
      return out
    }
    case 'text':
      return node.parts.map((p) => String(evaluate(p, scope))).join('')
    case 'arrow':
      return (...args: unknown[]) => {
        const inner: Scope = Object.create(scope)
        node.params.forEach((p, i) => (inner[p] = args[i]))
        return evaluate(node.body, inner)
      }
    case 'assign': {
      const value = evaluate(node.value, scope)
      assign(node.target, scope, value)
      return value
    }
    case 'seq':
      return node.items.reduce<unknown>((_, item) => evaluate(item, scope), undefined)
  }
}

function combine(op: string, left: Expression, right: Expression, scope: Scope): unknown {
  const a = evaluate(left, scope) as never
  if (op === '&&') return a && evaluate(right, scope)
  if (op === '||') return a || evaluate(right, scope)
  if (op === '??') return a ?? evaluate(right, scope)
  const b = evaluate(right, scope) as never
  switch (op) {
    case '+':
      return (a as number) + (b as number)
    case '-':
      return a - b
    case '*':
      return a * b
    case '/':
      return a / b
    case '%':
      return a % b
    case '<':
      return a < b
    case '>':
      return a > b
    case '<=':
      return a <= b
    case '>=':
      return a >= b
    case '==':
      return a == b
    case '!=':
      return a != b
    case '===':
      return a === b
    default:
      return a !== b
  }
}

function assign(target: Expression, scope: Scope, value: unknown): void {
  if (target.k === 'id') {
    const name = String(key(target.name))
    for (let s: Scope | null = scope; s; s = Object.getPrototypeOf(s) as Scope | null) {
      if (!Object.hasOwn(s, name)) continue
      s[name] = value
      return
    }
    ;(componentOf(scope) ?? scope)[name] = value
    return
  }
  if (target.k !== 'mem') return
  const obj = evaluate(target.obj, scope) as Record<string | number, unknown>
  const k = key(evaluate(target.prop, scope))
  if (missing(obj) || (obj !== componentOf(scope) && !writable(obj, k))) throw new ExpressionError(`cannot assign to ${describe(target)}`)
  obj[k] = value
}

/** Whether an expression may set `k` of `obj`: a record, or the state of a field; never what the whole page shares. */
function writable(obj: unknown, k: string | number): boolean {
  if (typeof obj === 'function' || obj === Math || obj === JSON) return false
  // The address of a link in a drawing is set through this name.
  if (k === 'baseVal') return false
  return !isElement(obj) || (obj instanceof Element && SET_ON_ELEMENTS.has(String(k)))
}

function describe(node: Expression): string {
  if (node.k === 'id') return node.name
  if (node.k === 'mem' && node.prop.k === 'lit') return `${describe(node.obj)}.${String(node.prop.v)}`
  return 'expression'
}

/** Reads the name of a place (`state.name`, `item.amount`), or says why nothing can be kept there. */
export function parsePlace(source: string): Expression {
  const node = parse(source)
  if (node.k !== 'id' && node.k !== 'mem') throw new ExpressionError(`cannot assign in ${source}`)
  return node
}

/** Evaluates `source` in `scope`. */
export function run(source: string, scope: Scope): unknown {
  return evaluate(parse(source), scope)
}

/** Assigns `value` to the place `source` names. */
export function store(source: string, scope: Scope, value: unknown): void {
  assign(parsePlace(source), scope, value)
}
