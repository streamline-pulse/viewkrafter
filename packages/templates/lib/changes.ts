/**
 * Patches of the classes of components, and what happens when a change makes a component fail:
 * the one to blame is found, set aside, and the component starts over without it.
 */

import { blame, blamed, SLOT_OWNER } from './compile.ts'
import { abandon, asksAgain, EndlessError, isDrawing, onPage, redraw, templateOf, type Component } from './component.ts'
import { registry, type AddOptions } from './registry.ts'
import {
  addTemplates,
  changesOf,
  extendedBy,
  hasTemplate,
  isAside,
  isProtected,
  mayExtend,
  onTemplatesChanged,
  ownerOf,
  setAside,
  toggle,
} from './store.ts'

/** What the event `vk-failed` says of a component that shows its failure. */
export interface Failure {
  template: string
  reason: string
}

type Extension = Record<string, unknown>
type ClassOf<C extends Component> = (new () => C) & { template: string }

interface Patched {
  template: string
  /** What the class had of its own under the names that were patched. */
  own: Map<string, PropertyDescriptor | undefined>
  patches: { owner: string; extension: Extension }[]
  /** Which patches are laid, as last done. */
  laid: string
}

const patchedClasses = new Map<object, Patched>()

/**
 * Changes the methods of a component; `super` reaches the ones before. `owner` needs the right
 * to change the owner of the component. Gives how to take it back.
 */
export function patch<C extends Component>(cls: ClassOf<C>, extension: Extension & ThisType<C>, owner: string): () => void {
  const { template } = cls
  const target = ownerOf(template)
  if (!mayExtend(owner, target)) throw new Error(`${owner} may not patch ${template}: it has no right over ${target}`)
  if (owner !== target && isProtected(template)) throw new Error(`${owner} may not patch ${template}: it is protected`)
  const proto = cls.prototype as object
  const known = patchedClasses.get(proto) ?? { template, own: new Map<string, PropertyDescriptor | undefined>(), patches: [], laid: '' }
  patchedClasses.set(proto, known)
  for (const key of Object.keys(extension)) if (!known.own.has(key)) known.own.set(key, Object.getOwnPropertyDescriptor(proto, key))
  const mine = { owner, extension }
  known.patches.push(mine)
  const again = () => {
    lay(proto, known)
    startOver(proto)
  }
  again()
  return () => {
    if (!known.patches.includes(mine)) return
    known.patches = known.patches.filter((p) => p !== mine)
    again()
  }
}

/** Gives a class back what it had, then each patch in place, in the order they came. */
function lay(proto: object, known: Patched): void {
  for (const [key, own] of known.own) {
    if (own) Object.defineProperty(proto, key, own)
    else Reflect.deleteProperty(proto, key)
  }
  const inPlace = known.patches.filter((p) => !isAside(p.owner, known.template))
  for (const { owner, extension } of inPlace) {
    // In a method written in a record, `super` is what the record inherits: what the class did until here.
    const before = Object.create(Object.getPrototypeOf(proto) as object) as object
    const names = Object.keys(extension)
    for (const name of names) {
      const found = inherited(proto, name)
      if (found) Object.defineProperty(before, name, found)
    }
    Object.setPrototypeOf(extension, before)
    for (const name of names) Object.defineProperty(proto, name, signed(Object.getOwnPropertyDescriptor(extension, name)!, inherited(before, name), owner))
  }
  known.laid = stateOf(known)
}

const stateOf = (known: Patched) => known.patches.map((p) => Number(!isAside(p.owner, known.template))).join('')

function inherited(from: object, name: string): PropertyDescriptor | undefined {
  for (let at: object | null = from; at; at = Object.getPrototypeOf(at) as object | null) {
    const found = Object.getOwnPropertyDescriptor(at, name)
    if (found) return found
  }
  return undefined
}

type Method = (this: unknown, ...args: unknown[]) => unknown

/** The same property, its failures signed with the owner that wrote it. */
function signed(d: PropertyDescriptor, before: PropertyDescriptor | undefined, owner: string): PropertyDescriptor {
  const guard = (method: Method): Method =>
    function (...args) {
      const failed = (e: unknown): never => {
        blame(e, owner)
        throw e
      }
      try {
        const result = method.apply(this, args)
        return result instanceof Promise ? result.catch(failed) : result
      } catch (e) {
        return failed(e)
      }
    }
  if (d.get || d.set) {
    // Who writes one of the two keeps the other as it was.
    const get = d.get ? (guard(d.get) as () => unknown) : before?.get
    const set = d.set ? (guard(d.set) as (v: unknown) => void) : before?.set
    return { get, set, enumerable: false, configurable: true }
  }
  const value: unknown = typeof d.value === 'function' ? guard(d.value as Method) : d.value
  return { value, writable: true, enumerable: false, configurable: true }
}

function startOver(proto: object, but?: Component): void {
  for (const c of Array.from(onPage)) if (c !== but && Object.prototype.isPrototypeOf.call(proto, c)) c.restart()
}

/**
 * Sets aside everything `owner` changes of the components of `target`: its code failed half-way.
 * With `quiet`, those who listen are not told: they know why already.
 */
export function setAsideAll(owner: string, target: string, reason: string, quiet = false): void {
  const names = new Set(extendedBy(owner, target))
  for (const known of patchedClasses.values()) {
    if (ownerOf(known.template) === target && known.patches.some((p) => p.owner === owner)) names.add(known.template)
  }
  if (quiet) console.error(`[viewkrafter] what ${owner} changes of ${target} is set aside: ${reason}`)
  for (const name of names) {
    if (quiet) toggle(owner, name, true)
    else setAside(owner, name, reason)
  }
  for (const [proto, known] of patchedClasses) if (names.has(known.template)) startOver(proto)
  redraw()
}

// What is set aside leaves the template and the class together.
onTemplatesChanged(() => {
  for (const [proto, known] of patchedClasses) if (stateOf(known) !== known.laid) lay(proto, known)
})

// ---- Finding what fails ----

interface Change {
  owner: string
  template: string
}

/** What other owners change of a component: of its template, of its class, and of those whose slots it draws. */
function changesTo(c: Component): Change[] {
  const out = new Map<string, Change>()
  const add = (change: Change) => {
    if (ownerOf(change.template) !== change.owner) out.set(`${change.owner}|${change.template}`, change)
  }
  for (const at of around(c)) {
    const name = templateOf(at)
    if (hasTemplate(name)) changesOf(name).forEach(add)
    for (let proto = Object.getPrototypeOf(at) as object | null; proto; proto = Object.getPrototypeOf(proto) as object | null) {
      const known = patchedClasses.get(proto)
      for (const { owner } of known?.patches ?? []) if (!isAside(owner, known!.template)) add({ owner, template: known!.template })
    }
  }
  return Array.from(out.values())
}

/** A component, then those whose slots it is drawn in, one in the other. */
function around(c: Component): Component[] {
  const out = [c]
  for (let next = c.props[SLOT_OWNER]; next && !out.includes(next); next = next.props[SLOT_OWNER]) out.push(next)
  return out
}

/** While changes are tried without one of them: whether the component that failed fails again. */
let trial: { template: string; endless: boolean; failed: boolean; drawn: boolean } | null = null

/** A component was drawn: what a trial waits for. */
export function rebuilt(c: Component): void {
  if (trial?.template !== templateOf(c)) return
  if (trial.endless && asksAgain(c)) trial.failed = true
  else trial.drawn = true
}

/** Components that drew again on a second try with nothing set aside: only once each. */
const retried = new WeakSet<Component>()
/** Templates that fail inside the slots of another component whatever is set aside. */
const hopeless = new Set<string>()

/**
 * A component failed: finds the changes of other owners without which it draws, sets them aside
 * and draws it again. False when it fails on its own. `later` runs once those around it are
 * drawn: a component being drawn cannot start over under its own feet.
 */
export function recover(c: Component, e: unknown, later?: () => void): boolean {
  const name = templateOf(c)
  if (trial) {
    if (trial.template === name) trial.failed = true
    return true
  }
  const root = around(c).at(-1)!
  if (later && root !== c && isDrawing(root)) {
    later()
    return true
  }
  const changes = hopeless.has(name) ? [] : changesTo(c)
  if (!changes.length) return false

  /** Whether it draws with the changes now in place; undefined while it still loads. */
  const works = (): boolean | undefined => {
    const mine = (trial = { template: name, endless: e instanceof EndlessError, failed: false, drawn: false })
    try {
      root.restart()
    } finally {
      trial = null
    }
    return mine.failed ? false : mine.drawn || undefined
  }
  const move = (list: Change[], out: boolean) => list.forEach((g) => toggle(g.owner, g.template, out))
  const finish = (guilty: Change[]): true => {
    for (const g of guilty) setAside(g.owner, g.template, e instanceof Error ? e.message : String(e))
    root.restart()
    for (const [proto, known] of patchedClasses) if (guilty.some((g) => g.template === known.template)) startOver(proto, root)
    redraw()
    return true
  }

  // First the one whose expression or method failed, when it is known.
  const suspects = changes.filter((g) => g.owner === blamed(e))
  if (suspects.length) {
    move(suspects, true)
    if (works() !== false) return finish(suspects)
    move(suspects, false)
  }
  move(changes, true)
  if (!works()) {
    move(changes, false)
    if (root === c) {
      abandon(c)
      return false
    }
    hopeless.add(name)
    root.restart()
    return true
  }
  // Without any it draws: each is put back in turn, and stays out when it fails with it.
  const guilty = changes.filter((g) => {
    toggle(g.owner, g.template, false)
    if (works() !== false) return false
    toggle(g.owner, g.template, true)
    return true
  })
  if (!guilty.length) {
    // It draws with everything in place: what failed has passed.
    if (retried.has(root)) return false
    retried.add(root)
  }
  return finish(guilty)
}

/**
 * What one owner uses to add to the screens and change those of the others: its templates, its
 * patches, its entries in the registries, each checked against its rights.
 */
export function extension(owner: string) {
  if (!owner) throw new Error('an extension has an owner')
  return {
    templates: (xml: string): void => addTemplates(owner, xml),
    /** Changes the methods of a component, given by its class or its tag. */
    patch<C extends Component = Component>(component: ClassOf<C> | string, methods: Extension & ThisType<C>): () => void {
      const cls = typeof component === 'string' ? registry<ClassOf<C>>('components').get(component) : component
      if (!cls) throw new Error(`no component <${String(component)}>`)
      return patch(cls, methods, owner)
    },
    add<T>(to: string, key: string, value: T, options?: AddOptions): void {
      registry<T>(to).add(key, value, options, owner)
    },
    delete(from: string, key: string): void {
      registry(from).delete(key, owner)
    },
  }
}
