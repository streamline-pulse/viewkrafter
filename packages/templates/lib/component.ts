import { html, render as draw } from 'lit-html'
import type { Adoption } from './adopt.ts'
import { rebuilt, recover, type Failure } from './changes.ts'
import { compiled, markAdopted, markComponentTag, SLOT_OWNER, SLOTS, type Slots } from './compile.ts'
import { COMPONENT, type Scope } from './expressions.ts'
import { hostOf, provideHost, RequestError, type Confirmation, type Host } from './host.ts'
import { forget, observe, reactive } from './reactive.ts'
import { registry } from './registry.ts'
import { prefixed } from './settings.ts'
import { hasTemplate, onTemplatesChanged, ownerOf, template } from './store.ts'

export type Props = Record<string, unknown> & { [SLOTS]?: Slots; [SLOT_OWNER]?: Component }

/** Data a component loads: `loading` until it is there, loaded again by `reload()`. */
export interface Resource<T = unknown> {
  value: T | undefined
  loading: boolean
  /** What to tell the person when it could not be loaded; empty otherwise. */
  error: string
  reload(): Promise<void>
}

export interface ResourceOptions {
  /** Live topics that load it again. */
  live?: string | string[]
  /** Loaded only once `reload()` is called. */
  lazy?: boolean
}

/** Something a component does: `busy` while it runs, its failure told to the person. */
export interface Action<A extends unknown[] = unknown[], R = unknown> {
  busy: boolean
  /** The first argument of the run under way, so that the button of one row is busy alone. */
  pending: unknown
  error: string
  run(...args: A): Promise<R | undefined>
}

export interface ActionOptions<A extends unknown[], R> {
  /** Asked before it runs; a refusal runs nothing. */
  confirm?: Confirmation | ((...args: A) => Confirmation)
  /** Told once it succeeded, or called with its result. */
  done?: string | ((result: R) => string | void)
  /** Loaded again once it succeeded. */
  reload?: Pick<Resource, 'reload'>[]
  /** Its failure stays in `error`, shown beside the form that sent it, instead of being told. */
  inline?: boolean
}

/** What the library keeps of a component, out of the way of the names its class gives. */
interface Inner {
  props: Props
  /** Its `setup` ran. */
  started: boolean
  /** Its first drawing may be made. */
  ready: boolean
  /** It left the page, and what it had started was stopped. */
  left: boolean
  drawing: boolean
  /** Drawings in a row, each asked for by the one before. */
  turns: number
  /** Which start this is: what an earlier one still waits for is left. */
  run: number
  scope: Scope | null
  resources: { resource: Resource; options: ResourceOptions }[]
  /** How many of them its class declares: they stay when it starts over, where `setup` makes the others again. */
  declared: number
  stops: (() => void)[]
}

const INNER: unique symbol = Symbol('inner')

/** The components on the page: drawn again when a template changes, started again when their class does. */
export const onPage = new Set<Component>()

const queue = new Set<Component>()

function schedule(c: Component): void {
  if (!queue.size)
    queueMicrotask(() => {
      const batch = Array.from(queue)
      queue.clear()
      for (const item of batch) item.renderNow()
    })
  queue.add(c)
}

/** Draws every component of the page again: the language changed, or texts arrived. */
export function redraw(): void {
  for (const c of onPage) c.render()
}

/** Past this many drawings in a row, a component that changes its own state as it draws never ends. */
const TURNS = 100

function sameProps(a: Props, b: Props): boolean {
  const names = Object.keys(a)
  // Slots are new at each drawing of the parent, and what they draw may have changed.
  return !a[SLOTS] && !b[SLOTS] && names.length === Object.keys(b).length && names.every((k) => k in b && a[k] === b[k])
}

/** The template of the class of a component. */
export const templateOf = (c: Component): string => (c.constructor as typeof Component).template

// Without a page (a server, a build), classes may still be read.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement

/**
 * A component draws its template into itself, without a shadow root of its own: the styles of
 * the page apply. In order: `setup`, `willStart` (awaited before the first drawing), `mounted`,
 * then `patched` after each drawing, `willUpdateProps`, `willUnmount`.
 */
export class Component<H extends Host = Host> extends Base {
  /** The name of its template, `<owner>.<name>`. */
  static template = ''
  /** The element it is defined as, given by `define`. */
  static tag = ''

  /** The elements its template names with `t-ref`. */
  refs: Record<string, Element | undefined> = {}
  /** The services of the project, there from `setup` on. */
  env!: H
  /** @internal */
  readonly [INNER]: Inner = {
    props: {},
    started: false,
    ready: false,
    left: false,
    drawing: false,
    turns: 0,
    run: 0,
    scope: null,
    resources: [],
    declared: 0,
    stops: [],
  }

  /** What the parent gives it. */
  get props(): Props {
    return this[INNER].props
  }
  set props(next: Props) {
    const inner = this[INNER]
    const value = next ?? {}
    if (inner.ready && sameProps(inner.props, value)) return
    if (inner.ready) this.willUpdateProps(value)
    inner.props = value
    this.render()
  }

  /** State that draws this component again when it changes. */
  useState<T extends object>(value: T): T {
    return reactive(value)
  }

  /** Data loaded when the component starts, again on `reload()` and on its live topics. */
  useResource<T>(load: () => Promise<T>, options: ResourceOptions = {}): Resource<T> {
    let latest = 0
    const resource: Resource<T> = reactive({
      value: undefined as T | undefined,
      loading: !options.lazy,
      error: '',
      reload: async () => {
        const mine = ++latest
        resource.loading = true
        try {
          const value = await load()
          if (mine !== latest) return
          resource.value = value
          resource.error = ''
        } catch (e) {
          if (mine === latest) resource.error = this.failure(e)
        } finally {
          if (mine === latest) resource.loading = false
        }
      },
    })
    this[INNER].resources.push({ resource: resource as Resource, options })
    return resource
  }

  /** Something the person does: one run at a time, confirmed if asked, its failure told. */
  useAction<A extends unknown[], R>(run: (...args: A) => Promise<R>, options: ActionOptions<A, R> = {}): Action<A, R> {
    // From the question on: a second click does not ask it twice.
    let taken = false
    const action: Action<A, R> = reactive({
      busy: false,
      pending: undefined as unknown,
      error: '',
      run: async (...args: A) => {
        if (taken) return undefined
        taken = true
        try {
          const asked = typeof options.confirm === 'function' ? options.confirm(...args) : options.confirm
          if (asked && !(await this.env.confirm(asked))) return undefined
          action.busy = true
          action.pending = args[0]
          action.error = ''
          const result = await run(...args)
          await Promise.all((options.reload ?? []).map((r) => r.reload()))
          const said = typeof options.done === 'function' ? options.done(result) : options.done
          if (said) this.env.notify(said)
          return result
        } catch (e) {
          action.error = this.failure(e)
          if (!options.inline) this.env.notify(action.error)
          return undefined
        } finally {
          taken = false
          action.busy = false
          action.pending = undefined
        }
      },
    })
    return action
  }

  /** What to tell the person when something failed; what is no answer of the server is a fault, and goes to the console too. */
  failure(e: unknown): string {
    if (!(e instanceof RequestError)) console.error(`[viewkrafter] ${templateOf(this)}:`, e)
    return this.env.failure(e)
  }

  setup(): void {}
  willStart(): void | Promise<void> {}
  mounted(): void {}
  patched(): void {}
  willUnmount(): void {}
  willUpdateProps(_next: Props): void {}

  /** A text of the application in the language of the person, its `{name}` replaced by `vars`. */
  t(key: string, vars?: Record<string, unknown>): string {
    return this.env.t(key, vars)
  }

  /** A label the data holds in several languages, `{ en, fr, … }`, in the language of the person. */
  localized(value: unknown): string {
    return this.env.localized(value)
  }

  /** Whether the parent gave content for the slot `name`. */
  hasSlot(name: string): boolean {
    return Boolean(this.props[SLOTS]?.[name])
  }

  /** Sends an event out of this component, for `t-on-<name>` on its tag. */
  trigger(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail }))
  }

  connectedCallback(): void {
    const inner = this[INNER]
    // Props given before the class was known hide those of the class.
    if (Object.hasOwn(this, 'props')) {
      const own = this.props
      delete (this as { props?: Props }).props
      this.props = own
    }
    onPage.add(this)
    if (!inner.started) {
      inner.started = true
      inner.declared = inner.resources.length
      this.#start()
    } else if (inner.left) {
      // It comes back after it was stopped: it follows again, and loads what it may have missed.
      inner.left = false
      this.#follow(true)
      if (inner.ready) this.#begin()
    } else this.render()
  }

  disconnectedCallback(): void {
    // Only once it is known not to be moved.
    queueMicrotask(() => {
      const inner = this[INNER]
      if (this.isConnected || inner.left) return
      inner.left = true
      onPage.delete(this)
      this.#stop()
    })
  }

  /** Starts over, as if just placed: its class changed, or a change of it was set aside. */
  restart(): void {
    const inner = this[INNER]
    if (!inner.started || !this.isConnected) return
    inner.run++
    try {
      this.#stop()
    } catch (e) {
      console.error('[viewkrafter]', e)
    }
    Object.assign(inner, { ready: false, scope: null, resources: inner.resources.slice(0, inner.declared), turns: 0 })
    this.refs = {}
    this.replaceChildren()
    // Where lit keeps what it drew here.
    delete (this as unknown as Record<string, unknown>)['_$litPart$']
    this.#start()
  }

  #stop(): void {
    const inner = this[INNER]
    forget(this)
    for (const stop of inner.stops.splice(0)) stop()
    if (inner.ready) this.willUnmount()
  }

  #start(): void {
    const { run } = this[INNER]
    const name = templateOf(this)
    const still = () => run === this[INNER].run
    const host = hostOf(this.parentNode)
    this.env = (host.of?.(ownerOf(name)) ?? host) as H
    try {
      // A change that does not fit is out before anything of the component runs.
      if (hasTemplate(name)) template(name)
      this.setup()
      const hidden = Object.keys(this).filter((n) => RESERVED.has(n))
      if (hidden.length) throw new Error(hiding(hidden))
      this.#follow(false)
      const started = this.willStart()
      if (started instanceof Promise)
        started.then(
          () => still() && this.#begin(),
          (e: unknown) => still() && this.#fail(e),
        )
      else this.#begin()
    } catch (e) {
      this.#fail(e)
    }
  }

  /** Loads the resources and hears their topics; `again` leaves those nobody asked for yet. */
  #follow(again: boolean): void {
    const inner = this[INNER]
    for (const { resource, options } of inner.resources) {
      const topics = [options.live ?? []].flat()
      if (!options.lazy && (!again || topics.length)) void resource.reload()
      if (!topics.length) continue
      inner.stops.push(
        this.env.onLive((topic) => {
          if (topic === '*' || topics.includes(topic)) void resource.reload()
        }),
      )
    }
  }

  #begin(): void {
    const inner = this[INNER]
    const { run } = inner
    inner.ready = true
    this.renderNow()
    if (run !== inner.run) return
    try {
      this.mounted()
    } catch (e) {
      this.#fail(e)
    }
  }

  #fail(e: unknown): void {
    const inner = this[INNER]
    const { run } = inner
    const later = () => queueMicrotask(() => run === inner.run && this.isConnected && this.#fail(e))
    if (recover(this, e, later)) return
    const name = templateOf(this)
    const reason = e instanceof Error ? e.message : String(e)
    console.error(`[viewkrafter] ${name}:`, e)
    const detail: Failure = { template: name, reason }
    this.dispatchEvent(new CustomEvent(prefixed('failed'), { detail, bubbles: true, composed: true }))
    draw(html`<div class=${prefixed('failure')} role="alert">${reason}</div>`, this)
  }

  /** @internal What it read changed. */
  invalidate(): void {
    this.render()
  }

  /** Draws again, once what is running is done. */
  render(): void {
    const inner = this[INNER]
    if (!inner.ready) return
    if (inner.drawing) inner.turns++
    schedule(this)
  }

  /** @internal */
  renderNow(): void {
    const inner = this[INNER]
    if (!inner.ready || !this.isConnected) return
    const { turns } = inner
    try {
      if (turns > TURNS) throw new EndlessError('it changes its own state each time it is drawn')
      inner.drawing = true
      // Loops with a key build their items while lit writes the page: that is followed too.
      observe(this, () => draw(compiled(templateOf(this))(this.#scope()), this))
    } catch (e) {
      this.#fail(e)
      return
    } finally {
      inner.drawing = false
    }
    if (inner.turns === turns) inner.turns = 0
    rebuilt(this)
    try {
      this.patched()
    } catch (e) {
      if (recover(this, e)) return
      throw e
    }
    const parent = this.props[SLOT_OWNER]
    if (parent && parent !== this && parent[INNER].ready) parent.patched()
  }

  #scope(): Scope {
    const inner = this[INNER]
    if (!inner.scope) {
      const scope = Object.create(null) as Scope & { [COMPONENT]?: unknown }
      scope[COMPONENT] = this
      scope.this = this
      inner.scope = scope
    }
    // What `t-set` gives lasts one drawing.
    return Object.create(inner.scope) as Scope
  }
}

/** A component that never stops drawing. */
export class EndlessError extends Error {}

/** Whether a component is being drawn just now, and has asked to be drawn again meanwhile. */
export const isDrawing = (c: Component): boolean => c[INNER].drawing
export const asksAgain = (c: Component): boolean => c[INNER].turns > 0

/** Leaves what a component still waits for. */
export function abandon(c: Component): void {
  c[INNER].run++
}

/** The class of a component, with its template and, once defined, its tag. */
export type ComponentClass = (new () => Component) & { template: string; tag: string }

/** The element's own, that the renderer and the page call: a component that hides one breaks as it leaves the page. */
const RESERVED = new Set([
  'remove', 'append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren',
  'appendChild', 'insertBefore', 'removeChild', 'replaceChild', 'cloneNode', 'contains', 'getRootNode',
  'focus', 'blur', 'click', 'dispatchEvent', 'addEventListener', 'removeEventListener', 'attachShadow',
  'setAttribute', 'getAttribute', 'removeAttribute', 'hasAttribute', 'toggleAttribute',
  'querySelector', 'querySelectorAll', 'closest', 'matches',
])

const hiding = (names: string[]) => `${names.join(', ')} hide${names.length > 1 ? '' : 's'} the element's own`

/** Defines a component as the element `tag`, so that templates can draw it. */
export function define(tag: string, cls: ComponentClass): ComponentClass {
  if (!cls.template) throw new Error(`${tag} has no template`)
  const hidden = Object.getOwnPropertyNames(cls.prototype).filter((n) => RESERVED.has(n))
  if (hidden.length) throw new Error(`${tag}: ${hiding(hidden)}`)
  registry('components').add(tag, cls, { replace: true }, ownerOf(cls.template))
  cls.tag = tag
  const known = customElements.get(tag)
  if (!known) customElements.define(tag, cls)
  else if (known !== cls) console.warn(`[viewkrafter] <${tag}> is defined already: the page keeps the first one`)
  // Templates that used the tag before it was known took it for a plain element.
  if (markComponentTag(tag)) redraw()
  return cls
}

/**
 * Lets templates write an element of another library as they write a component: its attributes are
 * expressions, given to its properties. The page, or `component` of the host, loads its code.
 */
export function adopt(tag: string, adoption: Adoption = {}): void {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)+$/.test(tag)) throw new Error(`${tag} is no name of an element of a library`)
  if (registry('components').has(tag)) throw new Error(`<${tag}> is a component already`)
  if (markAdopted(tag, adoption)) redraw()
}

export interface Mounted<C extends Component = Component> {
  element: C
  /** Gives it other props. */
  update(props: Props): void
  destroy(): void
}

/** Places a component in an element of the page, with its props and, when it needs one of its own, its host. */
export function mount<C extends Component>(cls: (new () => C) & { tag: string }, target: Element, props: Props = {}, host?: Host): Mounted<C> {
  if (!cls.tag) throw new Error('a component is defined before it is mounted')
  if (host) provideHost(target, host)
  const element = document.createElement(cls.tag) as C
  element.props = props
  target.append(element)
  return {
    element,
    update: (next) => {
      element.props = next
    },
    destroy: () => element.remove(),
  }
}

onTemplatesChanged((trying) => trying || redraw())
