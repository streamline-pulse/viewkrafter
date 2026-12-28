/**
 * Templates are data: XML an owner gives, each named `<owner>.<name>`. An owner is a part of the
 * application: a feature, a plug-in, a library. Other owners change its templates with
 * `t-inherit` and `<xpath>`, when they have the right to.
 *
 * What one owner changes of one component (its changes of the template and its patches of the
 * class) stands or falls as a whole: when a part of it does not apply or makes the component
 * fail, all of it is set aside, the changes of the others stay, and those who listen are told.
 *
 * What decides here whether a change applies has its cases in `parity/templates.json`, for every
 * implementation.
 */

import { changedBy, TemplateError } from './inherit.ts'
import { hides } from './settings.ts'

export { BY, locate, TemplateError } from './inherit.ts'

interface Entry {
  element: Element
  /** The template this one is a copy of (`t-inherit-mode="primary"`). */
  from?: string
}

/** What an owner changes of one component, set aside, and why. */
export interface SetAside {
  owner: string
  template: string
  reason: string
}

/** What changes may not take away: the elements `keep` stay reachable from the templates `roots`. */
export interface Protection {
  roots: string[]
  keep: string[]
}

/** Who may change what: by owner, the owners whose templates it may change; or an answer to the question. */
export type Rights = Record<string, string[]> | ((owner: string, target: string) => boolean)

const entries = new Map<string, Entry>()
const changes = new Map<string, { owner: string; element: Element }[]>()
/** The owners that change templates, in the order they came. */
const arrivals = new Set<string>()
const built = new Map<string, Element>()
const listeners = new Set<(trying: boolean) => void>()
const aside = new Map<string, SetAside>()
const told = new Set<string>()
const watchers = new Set<(what: SetAside) => void>()
const protections = new Map<string, Protection>()
const refused = new Set<string>()
let settling: string | null = null
let rights: Rights = {}

/** The owner of a template: what comes before its first dot. */
export function ownerOf(name: string): string {
  return name.slice(0, Math.max(0, name.indexOf('.')))
}

/** Says who may change what. Until it is said, an owner only changes its own templates. */
export function setRights(next: Rights): void {
  rights = next
  changed()
}

export function mayExtend(owner: string, target: string): boolean {
  if (owner === target) return true
  if (typeof rights === 'function') return rights(owner, target)
  return Object.hasOwn(rights, owner) && rights[owner].includes(target)
}

interface Policy {
  createHTML(source: string): string
}
let policy: Policy | null | undefined

/**
 * A source as a page that asks for trusted types takes it. Given to what runs nothing of it: a
 * document of data, or the page of a frame kept apart by its sandbox.
 */
export function trusted(source: string): string {
  if (policy === undefined) {
    const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: Policy): Policy } }).trustedTypes
    policy = types ? types.createPolicy('viewkrafter', { createHTML: (given) => given }) : null
  }
  return policy ? policy.createHTML(source) : source
}

/** Adds the templates of `owner`, from the XML of one of its files: one template, or several in `<templates>`. */
export function addTemplates(owner: string, xml: string): void {
  if (protections.has(owner)) throw new TemplateError(`the templates of ${owner} are closed: extend them`)
  put(owner, xml)
}

function put(owner: string, xml: string): void {
  const doc = new DOMParser().parseFromString(trusted(xml), 'text/xml')
  const error = doc.getElementsByTagName('parsererror')[0]
  if (error) throw new TemplateError(`${owner}: ${error.textContent?.trim().split('\n')[0] || 'invalid XML'}`)
  if (doc.doctype) throw new TemplateError(`${owner}: a document type has no place in templates`)
  const root = doc.documentElement
  try {
    for (const element of root.tagName === 'templates' ? Array.from(root.children) : [root]) place(owner, element)
  } finally {
    changed()
  }
}

function place(owner: string, element: Element): void {
  const from = element.getAttribute('t-inherit') ?? undefined
  const name = element.getAttribute('t-name')
  if (from && element.getAttribute('t-inherit-mode') !== 'primary') {
    arrivals.add(owner)
    changes.set(from, [...(changes.get(from) ?? []), { owner, element }])
    return
  }
  if (!name) throw new TemplateError(`${owner}: ${from ? `a copy of ${from}` : 'a template'} needs a t-name`)
  if (ownerOf(name) !== owner) throw new TemplateError(`${owner} cannot name a template ${name}: it belongs to ${ownerOf(name) || 'nobody'}`)
  entries.set(name, { element, from })
}

/** `trying`: only to find what fails, or to put it back; what is on the page is not drawn again for that. */
function changed(trying = false): void {
  built.clear()
  for (const listener of listeners) listener(trying)
}

/** Called whenever templates change, so that what was drawn with them is drawn again; `trying` says that they change to find what fails. */
export function onTemplatesChanged(listener: (trying: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function hasTemplate(name: string): boolean {
  return entries.has(name)
}

// ---- What is set aside ----

const unitOf = (owner: string, name: string) => `${owner}|${name}`

export function isAside(owner: string, name: string): boolean {
  return aside.has(unitOf(owner, name))
}

/** Everything set aside on this page. */
export function setAsides(): SetAside[] {
  return Array.from(told, (key) => aside.get(key)!)
}

/** Hears what is set aside, what already was included. */
export function onSetAside(listener: (what: SetAside) => void): () => void {
  setAsides().forEach(listener)
  watchers.add(listener)
  return () => watchers.delete(listener)
}

/** Takes out or puts back, without telling anyone, what `owner` changes of `name`: to find what fails. */
export function toggle(owner: string, name: string, out: boolean): void {
  const key = unitOf(owner, name)
  if (out === aside.has(key)) return
  if (out) aside.set(key, { owner, template: name, reason: '' })
  else aside.delete(key)
  changed(true)
}

/** Sets aside for good what `owner` changes of `name`. */
export function setAside(owner: string, name: string, reason: string): void {
  const key = unitOf(owner, name)
  if (told.has(key)) return
  const known = aside.has(key)
  const what = { owner, template: name, reason: reason.slice(0, 300) }
  aside.set(key, what)
  told.add(key)
  console.error(`[viewkrafter] what ${owner} changes of ${name} is set aside: ${reason}`)
  if (!known) changed()
  for (const watcher of watchers) watcher(what)
}

/** The templates of `target` that `owner` changes. */
export function extendedBy(owner: string, target: string): string[] {
  return Array.from(changes).flatMap(([name, list]) => (ownerOf(name) === target && list.some((c) => c.owner === owner) ? [name] : []))
}

/** The changes in place in `name`, in the templates it is a copy of and in those it calls. */
export function changesOf(name: string, seen = new Set<string>()): { owner: string; template: string }[] {
  const entry = entries.get(name)
  if (!entry || seen.has(name)) return []
  seen.add(name)
  const own = Array.from(changers(name).keys(), (owner) => ({ owner, template: name }))
  const called = Array.from(template(name).getElementsByTagName('*')).flatMap((el) => el.getAttribute('t-call') ?? [])
  return [...(entry.from ? changesOf(entry.from, seen) : []), ...own, ...called.flatMap((c) => changesOf(c, seen))]
}

// ---- Building ----

/** The template `name` with every change applied. It is shared: read it, never write it. */
export function template(name: string): Element {
  const known = built.get(name)
  if (known) return known
  const target = ownerOf(name)
  if (protections.has(target) && entries.has(name)) {
    // A template of another owner copied from this one, met on the way: read as it was given.
    if (settling === target) return pristine(name, new Set())
    const before = new Set(built.keys())
    settling = target
    try {
      settle(target)
    } finally {
      settling = null
      for (const key of Array.from(built.keys())) if (!before.has(key) && ownerOf(key) !== target) built.delete(key)
    }
    const settled = built.get(name)
    if (settled) return settled
  }
  const element = build(name, new Set())
  built.set(name, element)
  return element
}

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

function build(name: string, seen: Set<string>): Element {
  if (seen.has(name)) throw new TemplateError(`templates inherit in a loop through ${name}`)
  seen.add(name)
  if (!entries.has(name)) throw new TemplateError(`no template ${name}`)
  if (protections.has(ownerOf(name))) return template(name)
  let element = pristine(name, seen)
  for (const [owner, list] of changers(name)) {
    try {
      element = changedBy(owner, name, element, list)
    } catch (e) {
      setAside(owner, name, reasonOf(e))
    }
  }
  return named(element, name)
}

/** The template as its owner gives it, before any other changes it. */
function pristine(name: string, seen: Set<string>): Element {
  const { element, from } = entries.get(name)!
  if (!from) return element.cloneNode(true) as Element
  const origin = build(from, seen).cloneNode(true) as Element
  const owner = ownerOf(name)
  if (isAside(owner, name)) return origin
  try {
    return changedBy(owner, name, origin, [element])
  } catch (e) {
    // A copy that does not fit its original any more shows the original.
    setAside(owner, name, reasonOf(e))
    return origin
  }
}

/** The changes to apply to `name`, by owner, in the order the owners came to it. */
function changers(name: string): Map<string, Element[]> {
  const by = new Map<string, Element[]>()
  for (const { owner, element } of changes.get(name) ?? []) {
    if (isAside(owner, name)) continue
    if (!mayExtend(owner, ownerOf(name))) {
      const key = unitOf(owner, name)
      if (!refused.has(key)) console.warn(`[viewkrafter] ${owner} may not change ${name}: it has no right over ${ownerOf(name)}`)
      refused.add(key)
      continue
    }
    by.set(owner, [...(by.get(owner) ?? []), element])
  }
  return by
}

function named(element: Element, name: string): Element {
  element.setAttribute('t-name', name)
  element.removeAttribute('t-inherit')
  element.removeAttribute('t-inherit-mode')
  return element
}

// ---- Protected elements ----

/** What the first to close the templates of an owner may still do, and nobody else. */
export interface Keeper {
  /** Adds templates of the owner, read later than the others. */
  add(xml: string): void
  /** Keeps the protected elements reachable from one more root, of any owner; gives those it does not lead to, and is then left out. */
  root(name: string): string[]
}

/**
 * Closes the templates of `target` to anything but changes, and keeps the elements `keep`
 * reachable from each of `roots`: a change that removes one, or hides it, is set aside. The
 * components behind those elements change for nobody. Null when they are closed already.
 */
export function protect(target: string, protection: Protection): Keeper | null {
  if (protections.has(target)) return null
  const held = { roots: [...protection.roots], keep: [...protection.keep] }
  protections.set(target, held)
  changed()
  return {
    add: (xml) => put(target, xml),
    root(name) {
      const reached = leads(name, held.keep, givenBy(target))
      const lacks = held.keep.filter((tag) => !reached.has(tag))
      if (!lacks.length && !held.roots.includes(name)) {
        held.roots.push(name)
        changed()
      }
      return lacks
    },
  }
}

/** The templates of an owner as it gives them. */
function givenBy(target: string): Map<string, Element> {
  const names = Array.from(entries.keys()).filter((name) => ownerOf(name) === target)
  return new Map(names.map((name) => [name, pristine(name, new Set())]))
}

/** Whether the component behind `name` is one nobody changes. */
export function isProtected(name: string): boolean {
  return protections.get(ownerOf(name))?.keep.some((tag) => templateOf(tag) === name) ?? false
}

function templateOf(tag: string): string | undefined {
  return (customElements.get(tag) as { template?: string } | undefined)?.template
}

// What may keep an element, or what it holds, from being drawn.
const CONDITIONS = new Set(['t-if', 't-elif', 't-else', 't-foreach', 't-set', 't-set-slot', 't-slot', 't-esc', 't-out'])
const HIDING = new Set(['hidden', 'inert', 'ariahidden', 'popover'])
const HIDING_STYLE = /display|visibility|opacity|clip|mask|filter|transform|scale|zoom|position|inset|overflow|width|height|size|content/
const HIDING_TAGS = new Set(['template', 'noscript', 'select', 'details', 'dialog', 'script', 'style', 'svg'])

/** What an element puts over what it holds; `own` leaves out that it is a component. */
function conditions(el: Element, own = false): string[] {
  const out = Array.from(el.attributes).flatMap(({ name, value }) => {
    const [, computed, set] = /^(t-(?:attf?|prop)-)?(.*)$/.exec(name)!
    const plain = set.replace(/-/g, '').toLowerCase()
    const style = plain === 'style' && (computed || HIDING_STYLE.test(value))
    const kind = (plain === 'class' || plain === 'classname') && hides(value)
    return CONDITIONS.has(name) || HIDING.has(plain) || style || kind ? [`${name}=${value}`] : []
  })
  if (!own && (HIDING_TAGS.has(el.tagName) || el.tagName.includes('-'))) out.push(`in=${el.tagName}`)
  return out
}

interface Way {
  /** The component, or the template called, met on the way. */
  to: string
  under: string[]
}

/** The components and called templates of a template, each with what it is drawn under. */
function ways(el: Element, under: string[] = []): Way[] {
  const call = el.getAttribute('t-call')
  const component = el.tagName.includes('-')
  const here = [...under, ...conditions(el, component)]
  const inside = [...under, ...conditions(el), ...(call ? [`in=${call}`] : [])]
  return [
    ...(call ? [{ to: `call:${call}`, under: here }] : []),
    ...(component ? [{ to: el.tagName, under: here }] : []),
    ...Array.from(el.children).flatMap((child) => ways(child, inside)),
  ]
}

/** Which of the elements `keep` the template `root` leads to, through the templates in `current`, then through those of the others. */
function leads(root: string, keep: string[], current: Map<string, Element>): Set<string> {
  const found = new Set<string>()
  const walk = (name: string, seen: string[]) => {
    const own = current.get(name)
    const element = own ?? (entries.has(name) ? template(name) : undefined)
    if (!element || seen.includes(name)) return
    // The conditions another owner puts in a template of its own excuse nothing.
    const given = own ? ways(entries.get(name)!.element) : []
    for (const { to, under } of ways(element)) {
      // Drawn under nothing more than the template itself puts over it.
      const shown = under.length === 0 || given.some((way) => way.to === to && under.every((u) => way.under.includes(u)))
      if (!shown) continue
      if (keep.includes(to)) found.add(to)
      else {
        const next = to.startsWith('call:') ? to.slice(5) : templateOf(to)
        if (next) walk(next, [...seen, name])
      }
    }
  }
  walk(root, [])
  return found
}

/** Builds every template of a protected owner, one owner of changes after the other, setting aside what takes a protected element away. */
function settle(target: string): void {
  const { roots, keep } = protections.get(target)!
  const current = givenBy(target)
  const reached = (state: Map<string, Element>) => roots.flatMap((root) => Array.from(leads(root, keep, state), (tag) => ({ root, tag })))
  const due = reached(current)
  const missing = (state: Map<string, Element>) => {
    const now = reached(state)
    return due.filter((d) => !now.some((n) => n.root === d.root && n.tag === d.tag)).map((d) => `<${d.tag}>`)
  }
  for (const owner of arrivals) {
    const next = new Map<string, Element>()
    for (const [name, element] of current) {
      const list = changers(name).get(owner)
      if (!list) continue
      if (isProtected(name)) {
        setAside(owner, name, `${owner} changes ${name}, which is protected`)
        continue
      }
      try {
        next.set(name, changedBy(owner, name, element, list))
      } catch (e) {
        setAside(owner, name, reasonOf(e))
      }
    }
    const together = !missing(new Map([...current, ...next])).length
    for (const [name, element] of next) {
      // Taken together they take nothing away; else each is judged alone.
      const lost = together ? [] : missing(new Map(current).set(name, element))
      if (lost.length) setAside(owner, name, `${owner} changes ${name}: it removes or hides ${lost.join(', ')}, which is protected`)
      else current.set(name, element)
    }
  }
  for (const [name, element] of current) built.set(name, named(element, name))
}

/** Forgets every template, change and right: for tests. */
export function resetTemplates(): void {
  for (const kept of [entries, changes, arrivals, aside, told, protections, refused]) kept.clear()
  rights = {}
  changed()
}
