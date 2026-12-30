/** From a template to what `lit-html` draws: read once, then run at each drawing. */

import { nothing, type ElementPart, type TemplateResult } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'
import { live } from 'lit-html/directives/live.js'
import { ref } from 'lit-html/directives/ref.js'
import { repeat } from 'lit-html/directives/repeat.js'
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js'
import { adoptionOf, given, keepAdoption, property, type Adoption } from './adopt.ts'
import { componentOf, evaluate, parse, parsePlace, refusedName, runsCode, store, type Scope } from './expressions.ts'
import { hostOf } from './host.ts'
import type { Observer } from './reactive.ts'
import { styleNonce } from './settings.ts'
import { BY, onTemplatesChanged, template, trusted } from './store.ts'

export type Draw = (scope: Scope) => TemplateResult
type Value = (scope: Scope) => unknown

// ---- HTML as is ----

const written = new WeakMap<Markup, string>()

/** HTML that `t-out` draws as is. Only code makes one, with `markup`: no expression can, nor change what it holds. */
export class Markup {
  constructor(html: string) {
    written.set(this, html)
  }
}

/** Says that `html` may be drawn as is by `t-out`: it is trusted, or was cleaned. */
export function markup(html: string): Markup {
  return new Markup(html)
}

/** What was drawn here: data that looks like it is text like any other. */
const drawn = new WeakSet<object>()

// ---- Who wrote what fails ----

const culprits = new WeakMap<object, string>()

/** Names the owner whose change made `error`, unless something closer already did. */
export function blame(error: unknown, owner: string): void {
  if (error && typeof error === 'object' && !culprits.has(error)) culprits.set(error, owner)
}

/** The owner whose change made `error`, when it is known. */
export function blamed(error: unknown): string | undefined {
  return error && typeof error === 'object' ? culprits.get(error) : undefined
}

/** The owner whose change brings what is being read. */
let author: string | null = null

function writtenBy<T>(owner: string | null | undefined, read: () => T): T {
  if (!owner) return read()
  const before = author
  author = owner
  try {
    return read()
  } catch (e) {
    blame(e, owner)
    throw e
  } finally {
    author = before
  }
}

function signed(value: Value): Value {
  const owner = author
  if (!owner) return value
  return (scope) => {
    try {
      return value(scope)
    } catch (e) {
      blame(e, owner)
      throw e
    }
  }
}

/** What an expression gives. It is read with the template: one that does not read is told then, drawn or not. */
function reading(source: string): Value {
  const node = parse(source)
  return (scope) => evaluate(node, scope)
}

// ---- Building what lit draws ----

/** The kinds of markup a fragment is read as, as lit numbers them. */
const HTML = 1
const SVG = 2
const MATH = 3
type Kind = typeof HTML | typeof SVG | typeof MATH

interface Context {
  kind: Kind
  name: string
}

/** What stands inside `el`: drawings and formulas hold their own kind of markup, and HTML again in a few places. */
function within(el: Element, kind: Kind): Kind {
  const tag = plainName(el.tagName)
  if (tag === 'svg') return SVG
  if (tag === 'math') return MATH
  if (kind === SVG && ['foreignobject', 'desc', 'title'].includes(tag)) return HTML
  if (kind === MATH && ['mi', 'mo', 'mn', 'ms', 'mtext', 'annotation-xml'].includes(tag)) return HTML
  return kind
}

class Builder {
  strings: string[] = ['']
  values: Value[] = []
  constructor(readonly kind: Kind) {}
  text(s: string): void {
    this.strings[this.strings.length - 1] += s
  }
  part(value: Value): void {
    this.values.push(signed(value))
    this.strings.push('')
  }
  done(): Draw {
    const raw = Object.freeze([...this.strings])
    const strings = Object.freeze(Object.assign([...raw], { raw })) as unknown as TemplateStringsArray
    const { values, kind } = this
    return (scope) => {
      const result = { ['_$litType$']: kind, strings, values: values.map((value) => value(scope)) } as unknown as TemplateResult
      drawn.add(result)
      return result
    }
  }
}

function fragment(nodes: Node[], cx: Context): Draw {
  const b = new Builder(cx.kind)
  emitChildren(b, nodes, cx)
  return b.done()
}

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttribute = (s: string) => escapeText(s).replace(/"/g, '&quot;')

/**
 * The text of a `<style>`: HTML reads it as it is written, a drawing reads it as markup. So no
 * tag may start in it, in either reading: `<` is written by its code inside quotes, and set
 * apart from what follows elsewhere.
 */
const styleText = (s: string) =>
  s.replace(/"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|<(?=[a-z/!?])/gi, (found) => (found === '<' ? '< ' : found.replace(/<(?=[a-z/!?])/gi, '\\3c ')))

const text = (value: unknown): string => (value === null || value === undefined || value === false ? '' : String(value))

function content(value: unknown): unknown {
  if (value === null || value === undefined || value === false) return nothing
  if (value instanceof Markup) return unsafeHTML(written.get(value) ?? '')
  if (typeof value === 'object' && drawn.has(value)) return value
  if (Array.isArray(value)) return value.map(content)
  return String(value)
}

function attribute(value: unknown): unknown {
  if (value === null || value === undefined || value === false) return nothing
  if (value === true) return ''
  return runsCode(String(value)) ? nothing : String(value)
}

/** Sets the style through the object of the element: a strict security policy refuses the attribute, not this. */
const styled = directive(
  class extends Directive {
    last = ''
    render(_css: string): unknown {
      return nothing
    }
    override update(part: ElementPart, [css]: [string]): unknown {
      if (css !== this.last) (part.element as HTMLElement).style.cssText = css
      this.last = css
      return nothing
    }
  },
)

/** Elements that run code or change what the page means: no template writes them. */
const REFUSED_TAGS = new Set(['script', 'object', 'embed', 'applet', 'base', 'meta', 'frame', 'frameset'])
const VOID = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'source', 'track', 'wbr'])
const PROPERTIES: Record<string, string[]> = {
  value: ['input', 'select', 'textarea', 'option'],
  checked: ['input'],
  indeterminate: ['input'],
  selected: ['option'],
}

function plainName(name: string): string {
  return name.slice(name.lastIndexOf(':') + 1).toLowerCase()
}

/** Refuses what a template may not write on an element, whatever way it writes it. */
function check(el: Element, cx: Context): void {
  const tag = plainName(el.tagName)
  const refuse = (what: string, name = ''): never => {
    const error = new Error(`${cx.name}: a template cannot write ${what}`)
    const by = el.getAttribute(`${BY}-${name}`)
    if (by) blame(error, by)
    throw error
  }
  if (REFUSED_TAGS.has(tag)) refuse(`<${el.tagName}>`)
  let page = false
  for (const { name, value } of Array.from(el.attributes)) {
    if (name.startsWith('t-') && !/^t-(attf?|prop)-/.test(name)) continue
    const computed = name.startsWith('t-')
    const prop = !computed && !PLAIN.test(name)
    // The props of a component are its own: they reach no element.
    if (prop && componentTags.has(el.tagName)) continue
    // Those of an element of another library are properties of it, computed.
    if (prop && adoptionOf(el.tagName)) {
      if (refusedName(plainName(name)) || name === 'srcdoc') refuse(name, name)
      continue
    }
    const set = plainName(computed ? name.replace(/^t-(attf?|prop)-/, '') : name)
    if (refusedName(set)) refuse(name, name)
    if (!computed && runsCode(value)) refuse('a javascript: address', name)
    // An animation sets the attribute it names, an address or a handler too.
    if (set === 'attributename' && (computed || /href|^on/i.test(value))) refuse(`${name}="${value}"`, name)
    if (set === 'sandbox' && computed) refuse(`${name}: a sandbox is written as it is`, name)
    if (set === 'srcdoc' && tag === 'iframe') page = true
  }
  const sandbox = el.getAttribute('sandbox')?.toLowerCase()
  if (page && (sandbox === undefined || (sandbox.includes('allow-scripts') && sandbox.includes('allow-same-origin'))))
    refuse('srcdoc without a sandbox that keeps its page apart')
}

// ---- Tags of components ----

const componentTags = new Set<string>()

/** Makes `tag` a component; true when a template already drew it as a plain element. */
export function markComponentTag(tag: string): boolean {
  if (componentTags.has(tag)) return false
  componentTags.add(tag)
  return forgetDrawings(tag)
}

/** Reads again the templates that draw `tag`; true when there are. */
function forgetDrawings(tag: string): boolean {
  const before = Array.from(compiledCache).filter(([, known]) => known.xml.includes(`<${tag}`))
  for (const [name] of before) compiledCache.delete(name)
  return before.length > 0
}

/** Makes `tag` an element written as a component is; true when a template already drew it as a plain one. */
export function markAdopted(tag: string, adoption: Adoption): boolean {
  return keepAdoption(tag, adoption) && forgetDrawings(tag)
}

export type Slots = Record<string, (params?: unknown) => unknown>
/** What the parent wrote inside the tag of a component, by the name of its place. */
export const SLOTS: unique symbol = Symbol('slots')
/** The component whose template wrote the slots: its `patched` follows the drawings of their content. */
export const SLOT_OWNER: unique symbol = Symbol('slot owner')

// ---- Reading a template ----

const isBlank = (node: Node) => node.nodeType === 8 || (node.nodeType === 3 && !(node.textContent ?? '').trim())
/** The blanks between lines are for who writes the template; those inside a line are drawn. */
const isLayout = (node: Node) => isBlank(node) && (node.nodeType === 8 || (node.textContent ?? '').includes('\n'))

function emitChildren(b: Builder, nodes: ArrayLike<Node>, cx: Context): void {
  const list = Array.from(nodes)
  for (let i = 0; i < list.length; i++) {
    const node = list[i]
    if (isLayout(node)) continue
    if (node.nodeType === 3 || node.nodeType === 4) {
      const said = node.textContent ?? ''
      b.text(node.parentNode && plainName(node.parentNode.nodeName) === 'style' ? styleText(said) : escapeText(said))
    } else if (node.nodeType === 1) {
      const el = node as Element
      i = writtenBy(el.getAttribute(BY) ?? el.getAttribute(`${BY}-t-if`), () => emitNode(b, list, i, cx))
    }
  }
}

/** Writes the element at `at` with the branches that follow it, and gives the place of the last one. */
function emitNode(b: Builder, list: Node[], at: number, cx: Context): number {
  const el = list[at] as Element
  if (el.hasAttribute('t-if') && !el.hasAttribute('t-foreach')) {
    const branches: { test: Value | null; draw: Draw }[] = []
    const branch = (of: Element, name: string) =>
      writtenBy(of.getAttribute(BY), () => branches.push({ test: name === 't-else' ? null : reading(of.getAttribute(name)!), draw: fragment([without(of, name)], cx) }))
    branch(el, 't-if')
    let last = at
    for (let i = at + 1; i < list.length && branches[branches.length - 1].test !== null; i++) {
      const next = list[i]
      if (isBlank(next)) continue
      const name = next.nodeType === 1 && ['t-elif', 't-else'].find((n) => (next as Element).hasAttribute(n))
      if (!name) break
      branch(next as Element, name)
      last = i
    }
    b.part((scope) => branches.find(({ test }) => test === null || test(scope))?.draw(scope) ?? nothing)
    return last
  }
  if (el.hasAttribute('t-elif') || el.hasAttribute('t-else')) throw new Error(`${cx.name}: t-elif or t-else without a t-if before it`)
  const by = STRUCTURE.map((name) => el.getAttribute(`${BY}-${name}`)).find(Boolean)
  writtenBy(by, () => emitElement(b, el, cx))
  return at
}

const STRUCTURE = ['t-if', 't-foreach', 't-key', 't-esc', 't-out', 't-call', 't-slot', 't-set', 't-value', 't-props']

function without(el: Element, ...names: string[]): Element {
  const copy = el.cloneNode(true) as Element
  for (const n of names) copy.removeAttribute(n)
  return copy
}

/** What `t-foreach` goes through: a list, a number of times, or the `{ key, value }` of a record. */
function toItems(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value === 'number') return Array.from({ length: value }, (_, i) => i)
  if (!value || typeof value !== 'object') return []
  if (Symbol.iterator in value) return Array.from(value as Iterable<unknown>)
  return Object.entries(value).map(([key, v]) => ({ key, value: v }))
}

function emitElement(b: Builder, el: Element, cx: Context): void {
  const tag = el.tagName
  const given = (name: string) => el.getAttribute(name)
  const children = () => fragment(Array.from(el.childNodes), cx)

  const each = given('t-foreach')
  if (each !== null) return emitLoop(b, el, each, cx)

  const set = given('t-set')
  if (set !== null) {
    const expr = given('t-value')
    const value = expr === null ? children() : reading(expr)
    b.part((scope) => {
      scope[set] = value(scope)
      return nothing
    })
    return
  }

  const called = given('t-call')
  if (called !== null) {
    const body = children()
    b.part((scope) => {
      const inner: Scope = Object.create(scope)
      inner[BODY] = body(inner)
      return compiled(called)(inner)
    })
    return
  }

  if (tag === 't') {
    const slot = given('t-slot')
    if (slot !== null) {
      const fallback = children()
      const asked = given('t-props')
      const params = asked ? reading(asked) : null
      b.part((scope) => {
        const slots = (componentOf(scope)?.props as { [SLOTS]?: Slots } | undefined)?.[SLOTS]
        const fill = slots && Object.hasOwn(slots, slot) ? slots[slot] : undefined
        return fill ? fill(params?.(scope)) : fallback(scope)
      })
    } else if (!emitContent(b, el)) emitChildren(b, el.childNodes, cx)
    return
  }

  check(el, cx)
  if (componentTags.has(tag)) return emitComponent(b, el, cx)
  if (adoptionOf(tag)) return emitAdopted(b, el, cx)
  b.text(`<${tag}`)
  for (const attr of Array.from(el.attributes)) emitAttribute(b, el, attr, cx)
  if (tag.includes('-')) {
    b.text(' ')
    b.part(() => ref(provided))
  }
  if (plainName(tag) === 'style' && styleNonce()) b.text(` nonce="${escapeAttribute(styleNonce())}"`)
  b.text('>')
  if (!emitContent(b, el)) emitChildren(b, el.childNodes, { ...cx, kind: within(el, cx.kind) })
  if (!VOID.has(tag)) b.text(`</${tag}>`)
}

/** What a called template draws where it says `t-out="0"`: what the tag that calls it holds. */
const BODY = '0'

/** Writes what `t-esc` or `t-out` gives; false when the element has neither. */
function emitContent(b: Builder, el: Element): boolean {
  const escaped = el.getAttribute('t-esc')
  const out = el.getAttribute('t-out')
  if (escaped === null && out === null) return false
  if (escaped === null && out!.trim() === BODY) b.part((scope) => content(BODY in scope ? scope[BODY] : 0))
  else {
    const value = reading(escaped ?? out!)
    b.part((scope) => (escaped === null ? content : text)(value(scope)))
  }
  return true
}

function emitLoop(b: Builder, el: Element, each: string, cx: Context): void {
  const as = el.getAttribute('t-as') ?? 'item'
  const named = el.getAttribute('t-key')
  const list = reading(each)
  const key = named ? reading(named) : null
  const draw = fragment([without(el, 't-foreach', 't-as', 't-key')], cx)
  b.part((scope) => {
    const items = toItems(list(scope))
    const scoped = (item: unknown, index: number) => {
      const s: Scope = Object.create(scope)
      s[as] = item
      s[`${as}_index`] = index
      s[`${as}_first`] = index === 0
      s[`${as}_last`] = index === items.length - 1
      return s
    }
    if (!key) return items.map((item, index) => draw(scoped(item, index)))
    return repeat(
      items,
      (item, index) => key(scoped(item, index)),
      (item, index) => draw(scoped(item, index)),
    )
  })
}

function listener(expr: string, modifiers: string[]): Value {
  // Nothing is written when only a modifier counts: `t-on-submit.prevent=""`.
  const act = expr.trim() ? reading(expr) : null
  return (scope) => (event: Event) => {
    if (modifiers.includes('prevent')) event.preventDefault()
    if (modifiers.includes('stop')) event.stopPropagation()
    if (modifiers.includes('self') && event.target !== event.currentTarget) return
    const s: Scope = Object.create(scope)
    s.ev = event
    const result = act?.(s)
    if (typeof result === 'function') (result as (e: Event) => unknown)(event)
  }
}

/** What each list of choices shows, once its options are drawn. */
const chosen = new WeakMap<HTMLSelectElement, string>()

/**
 * The value of a `select`. Its options are drawn after its attributes, and a value none of them
 * has yet is lost: it is set again once they are there.
 */
function emitChoice(b: Builder, given: Value): void {
  b.text(' ')
  b.part((scope) => {
    const value = text(given(scope))
    return ref((element) => {
      if (!element) return
      const select = element as HTMLSelectElement
      if (select.value !== value) select.value = value
      chosen.set(select, value)
      queueMicrotask(() => {
        if (chosen.get(select) !== value || select.value === value) return
        if (Array.from(select.options).some((option) => option.value === value)) select.value = value
      })
    })
  })
}

const FORMAT = /(\{\{[\s\S]*?\}\})/

function interpolate(format: string): (scope: Scope) => string {
  const parts = format.split(FORMAT).map((p, i) => (i % 2 ? reading(p.slice(2, -2)) : p))
  return (scope) => parts.map((p) => (typeof p === 'string' ? p : text(p(scope)))).join('')
}

/** What an attribute reads once computed: `class` and `style` add to what the element has written, the others take its place. */
function emitComputed(b: Builder, el: Element, name: string, value: Value): void {
  const own = el.getAttribute(name)
  if (name === 'style') {
    b.text(' ')
    b.part((scope) => styled(`${own ? `${own};` : ''}${text(value(scope))}`))
    return
  }
  b.text(` ${name}=`)
  if (name === 'class' && own) b.part((scope) => `${own} ${text(value(scope))}`.trim())
  // `check` made sure that a sandbox keeps the page of the frame apart.
  else if (name === 'srcdoc') b.part((scope) => trusted(text(value(scope))))
  else b.part((scope) => attribute(value(scope)))
}

function emitAttribute(b: Builder, el: Element, attr: Attr, cx: Context): void {
  writtenBy(el.getAttribute(`${BY}-${attr.name}`), () => emitOwnAttribute(b, el, attr, cx))
}

function emitOwnAttribute(b: Builder, el: Element, { name, value }: Attr, cx: Context): void {
  const tag = el.tagName
  const [, way, set] = /^(t-on-|t-att-|t-attf-|t-prop-)(.+)$/.exec(name) ?? ['', '', name]
  switch (way) {
    case 't-attf-':
      return emitComputed(b, el, set, interpolate(value))
    case 't-on-': {
      const [event, ...modifiers] = set.split('.')
      b.text(` @${event}=`)
      b.part(listener(value, modifiers))
      return
    }
    // The property itself (camelCased), so that records and lists reach a custom element as they are.
    case 't-prop-': {
      const given = reading(value)
      b.text(` .${camel(set)}=`)
      b.part((scope) => property(given(scope)))
      return
    }
    case 't-att-': {
      const given = reading(value)
      if (set === 'value' && tag === 'select') emitChoice(b, given)
      else if (PROPERTIES[set]?.includes(tag)) {
        b.text(` .${set}=`)
        b.part((scope) => live(set === 'value' ? text(given(scope)) : given(scope)))
      } else emitComputed(b, el, set, given)
      return
    }
  }
  if (name === 't-model') return emitModel(b, el, value)
  if (name === 't-ref') {
    b.text(' ')
    b.part((scope) => {
      const refs = componentOf(scope)?.refs as Record<string, unknown> | undefined
      return ref((element) => {
        if (refs) refs[value] = element
      })
    })
    return
  }
  if (name === 't-att') throw new Error(`${cx.name}: t-att takes one name; write t-att-<name>`)
  if (name.startsWith('t-')) return known(name, el, cx)
  if (el.hasAttribute(`t-att-${name}`) || el.hasAttribute(`t-attf-${name}`)) return
  if (name === 'style') {
    b.text(' ')
    b.part(() => styled(value))
    return
  }
  b.text(` ${name}="${escapeAttribute(value)}"`)
}

const READ_ELSEWHERE = new Set([...STRUCTURE, 't-name', 't-as', 't-set-slot'])
const warned = new Set<string>()

/** Says it, once, when a template has a `t-` word nothing reads. */
function known(name: string, el: Element, cx: Context): void {
  if (READ_ELSEWHERE.has(name) || name === BY || name.startsWith(`${BY}-`)) return
  const what = `${cx.name}: ${name} does nothing on <${el.tagName}>`
  if (!warned.has(what)) console.warn(`[viewkrafter] ${what}`)
  warned.add(what)
}

function emitModel(b: Builder, el: Element, place: string): void {
  const tag = el.tagName
  const type = tag === 'input' ? (el.getAttribute('type') ?? '').toLowerCase() : ''
  const box = type === 'checkbox'
  const radio = type === 'radio'
  const own = el.getAttribute('value') ?? ''
  const node = parsePlace(place)
  const held: Value = (scope) => evaluate(node, scope)
  if (tag === 'select') emitChoice(b, held)
  else {
    b.text(box || radio ? ' .checked=' : ' .value=')
    b.part((scope) => {
      const value = held(scope)
      return live(radio ? value === own : box ? Boolean(value) : text(value))
    })
  }
  b.text(tag === 'select' || box || radio ? ' @change=' : ' @input=')
  b.part((scope) => (event: Event) => {
    const field = event.target as HTMLInputElement
    const number = type === 'number' || type === 'range'
    store(place, scope, radio ? own : box ? field.checked : number ? (field.value === '' ? null : Number(field.value)) : field.value)
  })
}

/** Attributes a component keeps on its tag as they are written; the others are its props, as expressions. */
const PLAIN = /^(class|style|id|slot|aria-.+|data-.+|xmlns(:.+)?)$/

/** What the tag of a component gives: its props, as expressions, and what it holds, by place. */
function emitTag(b: Builder, el: Element, cx: Context): { props: (scope: Scope) => Record<string, unknown>; slots: Record<string, Draw>; rest: Node[] } {
  const tag = el.tagName
  const props: [string, Value][] = []
  b.text(`<${tag}`)
  for (const attr of Array.from(el.attributes)) {
    const { name, value } = attr
    if (PLAIN.test(name) || name === 't-ref' || /^t-(on|attf?)-/.test(name) || (name.startsWith('t-prop-') && adoptionOf(tag))) emitAttribute(b, el, attr, cx)
    else if (name === 't-props' || !name.startsWith('t-'))
      writtenBy(el.getAttribute(`${BY}-${name}`), () => props.push([name, signed(reading(value))]))
    else known(name, el, cx)
  }
  const fills = new Map<string, Draw[]>()
  const rest: Node[] = []
  for (const child of Array.from(el.childNodes)) {
    const slot = child.nodeType === 1 ? (child as Element).getAttribute('t-set-slot') : null
    if (slot === null) rest.push(child)
    else fills.set(slot, [...(fills.get(slot) ?? []), writtenBy((child as Element).getAttribute(BY), () => fragment([without(child as Element, 't-set-slot')], cx))])
  }
  // Several fill one place, each owner its own: they follow each other.
  const slots = Object.fromEntries(Array.from(fills, ([name, draws]) => [name, draws.length > 1 ? together(draws, cx) : draws[0]]))
  return {
    slots,
    rest,
    props(scope) {
      const out: Record<string, unknown> = {}
      for (const [name, value] of props) {
        if (name === 't-props') Object.assign(out, value(scope))
        else out[camel(name)] = value(scope)
      }
      delete out['_$litDirective$']
      return out
    },
  }
}

function together(draws: Draw[], cx: Context): Draw {
  const b = new Builder(cx.kind)
  for (const draw of draws) b.part((scope) => draw(scope))
  return b.done()
}

function bound(slots: Record<string, Draw>, scope: Scope): Slots {
  const out: Slots = {}
  for (const name of Object.keys(slots)) {
    out[name] = (params) => {
      const s: Scope = Object.create(scope)
      if (params !== undefined) s.slotProps = params
      return slots[name](s)
    }
  }
  return out
}

function emitComponent(b: Builder, el: Element, cx: Context): void {
  const { props, slots, rest } = emitTag(b, el, cx)
  if (!rest.every(isBlank)) slots.default = fragment(rest, cx)
  const filled = Object.keys(slots).length > 0
  b.text(' .props=')
  b.part((scope) => {
    const out = props(scope) as Record<string | symbol, unknown>
    if (!filled) return out
    out[SLOTS] = bound(slots, scope)
    out[SLOT_OWNER] = componentOf(scope)
    return out
  })
  b.text(`></${el.tagName}>`)
}

/** An element of another library: its props are its properties, its places functions that draw. */
function emitAdopted(b: Builder, el: Element, cx: Context): void {
  const { props, slots, rest } = emitTag(b, el, cx)
  b.text(' ')
  b.part((scope) => given(el.tagName, props(scope), bound(slots, scope), componentOf(scope) as Observer | undefined))
  b.text(' ')
  b.part(() => ref(provided))
  b.text('>')
  if (!rest.every(isBlank)) emitChildren(b, rest, cx)
  b.text(`</${el.tagName}>`)
}

const asked = new Set<string>()

/** A custom element the page does not know yet: the host is asked for the code that defines it. */
function provided(element: Element | undefined): void {
  if (!element || customElements.get(element.localName)) return
  // lit sets refs while the new nodes are still in a fragment, away from the page.
  queueMicrotask(() => {
    const tag = element.localName
    if (customElements.get(tag)) return
    const load = adoptionOf(tag)?.load
    Promise.resolve(load ? load() : hostOf(element).component(tag)).catch((e: unknown) => {
      if (!asked.has(tag)) console.warn(`[viewkrafter] <${tag}>:`, (e as Error)?.message ?? e)
      asked.add(tag)
    })
  })
}

function camel(name: string): string {
  return name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
}

// ---- Keeping what was read ----

interface Compiled {
  draw: Draw
  xml: string
  /** The templates changed since: the source is read again, the form kept when it says the same. */
  stale: boolean
}

const compiledCache = new Map<string, Compiled>()
onTemplatesChanged(() => {
  for (const known of compiledCache.values()) known.stale = true
})

/** The drawing of the template `name`; the same as long as the template is. */
export function compiled(name: string): Draw {
  const known = compiledCache.get(name)
  if (known && !known.stale) return known.draw
  const root = template(name)
  const xml = root.outerHTML
  if (known?.xml === xml) {
    known.stale = false
    return known.draw
  }
  const cx: Context = { kind: HTML, name }
  const draw = root.tagName === 't' ? fragment(Array.from(root.childNodes), cx) : fragment([without(root, 't-name')], cx)
  compiledCache.set(name, { draw, xml, stale: false })
  return draw
}
