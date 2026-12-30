import type { DataSource, Row } from '@streamline-pulse/viewkrafter-core'
import { Icon } from '@streamline-pulse/viewkrafter-kit'
import type { Blocks, PagesHost } from '@streamline-pulse/viewkrafter-pages'
import { hasTemplate, prefixed, provideHost, toRaw, type Component } from '@streamline-pulse/viewkrafter-templates'
import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2 } from 'lucide'
import { under } from '../carry.ts'
import { Marks, marksXml, type Box, type CanvasTarget } from '../desk.ts'
import { Drawing } from '../drawing.ts'
import { samePath, valueAt, within, written, type Path } from '../json-text.ts'
import { HOLE } from './hole.ts'

/** What a person does to the page they compose does not reach it. */
const STOPPED = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'touchstart', 'keydown', 'keypress', 'beforeinput', 'submit', 'dragstart']
/** Near the edge of a block that holds others, one goes beside it, and not in it. */
const EDGE = 10
/** The parts shown one at a time, and what shows them. */
const TURNED = ['tabs', 'steps', 'sections']

/** The page as it is, drawn by its own components: what is pressed in it is chosen, and may be carried elsewhere. */
export class Canvas extends Marks {
  static override piece = 'editor-canvas'
  static override template = 'editor.Canvas'
  static override uses = [Icon]
  static override icons = { 'arrow-down': ArrowDown, 'arrow-up': ArrowUp, copy: Copy, 'grip-vertical': GripVertical, 'trash-2': Trash2 }
  static override xml = `
  <t t-name="editor.Canvas">
    <div class="vk-editor-canvas" t-att-data-trying="props.trying ? '' : null">
      <div class="vk-editor-canvas__view" t-ref="view" t-att-data-width="props.width" t-att-tabindex="props.trying ? null : '0'" role="group" t-att-aria-label="said('page')">
        <div class="vk-editor-canvas__sheet" t-ref="sheet"/>
        <t t-if="!props.trying">
${marksXml}
        </t>
      </div>
    </div>
  </t>`
  static override css = `
vk-editor-canvas { display: block; flex: 1 1 auto; min-height: 0; }
.vk-editor-canvas { height: 100%; padding: 20px; background: var(--vk-color-page); overflow: hidden; }
.vk-editor-canvas__view { position: relative; height: 100%; margin: 0 auto; max-width: 100%; outline: none; }
.vk-editor-canvas__view[data-width=phone] { width: 24.5rem; }
.vk-editor-canvas__sheet { height: 100%; padding: 36px 20px 20px; overflow: hidden; background: var(--vk-color-surface); border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius-lg); }
.vk-editor-canvas__view:focus-visible > .vk-editor-canvas__sheet { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-editor-canvas:not([data-trying]) .vk-editor-canvas__sheet, .vk-editor-canvas:not([data-trying]) .vk-editor-canvas__sheet * { cursor: default !important; user-select: none; -webkit-user-select: none; }
`

  private page: Component | undefined
  private drawings = { edit: this.drawing(), try: this.drawing() }
  private host: PagesHost | undefined
  /** One record of each model, for what a page shows of the record of its address. */
  private samples = new Map<string, Row | null>()
  private places = new Map<Element, Path>()
  private turning: Path | null = null
  private drawnFor = ''
  private waits = false
  private overPath: Path | undefined
  private watch: MutationObserver | undefined
  private sizes: ResizeObserver | undefined

  private drawing(): Drawing {
    return new Drawing(({ kind, code }) => ({ kind: HOLE, ...(kind ? { of: kind } : {}), ...(code ? { code } : {}) }), ({ kind, template }) => kind === 'template' && typeof template === 'string' && !hasTemplate(template))
  }

  // ---- What the page is given ----

  /** The host of the application, of which nothing is changed: what is saved here goes nowhere, and no page is left. */
  private preview(): PagesHost {
    if (this.host) return this.host
    const { env } = this
    const { data } = env
    const source: DataSource | undefined = data && {
      query: (asked) => data.query(asked),
      meta: (model) => data.meta(model),
      searches: data.searches,
      ...(data.create ? { create: async (_model: string, values: Row) => values } : {}),
      ...(data.update ? { update: async () => undefined } : {}),
      ...(data.remove ? { remove: async () => undefined } : {}),
      ...(data.history ? { history: (model: string, id: unknown) => data.history!(model, id) } : {}),
    }
    const told = (to: string) => env.notify(this.said('try-goes', { to }))
    return (this.host = Object.defineProperties(Object.create(env) as PagesHost, {
      data: { value: source },
      navigate: { value: told },
      can: { value: (right: string) => !this.props.trying || !env.can || env.can(right) },
    }))
  }

  /** The parameters of its address: those of the first record of what it shows. */
  private params(): Record<string, unknown> {
    const { composer } = this
    const names = Array.from(String((composer.spec as Row).route ?? '').matchAll(/\{([\w.]+)\}/g), ([, name]) => name)
    const scene = this.scene()
    const model = scene.length ? composer.model(scene) : this.recordModel(composer.spec)
    if (!model) return {}
    if (!this.samples.has(model)) {
      this.samples.set(model, null)
      this.preview()
        .data?.query({ source: model, limit: 1 })
        .then(({ items }) => {
          this.samples.set(model, items[0] ?? null)
          this.show()
        })
        .catch(() => undefined)
    }
    const row = this.samples.get(model)
    return row ? Object.fromEntries([['id', row.id], ...names.map((name) => [name, valueAt(row, name.split('.')) ?? row.id])]) : {}
  }
  /** The model of the block that shows the record of the address. */
  private recordModel(value: unknown): string {
    if (Array.isArray(value)) return value.reduce<string>((found, one) => found || this.recordModel(one), '')
    if (!value || typeof value !== 'object') return ''
    const { kind, model, spec } = value as { kind?: string; model?: string; spec?: { model?: string } }
    if ((kind === 'record' || kind === 'settings') && model) return model
    if (kind === 'form' && 'of' in value && spec?.model) return spec.model
    return Object.values(value).reduce<string>((found, one) => found || (typeof one === 'object' ? this.recordModel(one) : ''), '')
  }
  private scene(): Path {
    return this.props.trying ? [] : this.composer.scene()
  }

  private show(): void {
    const { composer, page } = this
    if (!page || composer.broken) return
    const drawn = this.drawings[this.props.trying ? 'try' : 'edit'].draw(composer.text, composer.spec, composer.errors, composer.known.own, this.scene(), Boolean(this.props.trying))
    const params = this.params()
    const same = JSON.stringify(params) === JSON.stringify(page.props.params)
    page.props = { page: drawn, params: same ? page.props.params : params }
    this.later()
  }

  // ---- Its life ----

  override mounted(): void {
    const sheet = this.refs.sheet as HTMLElement
    provideHost(sheet, this.preview())
    this.page = document.createElement(prefixed('page')) as Component
    const view = this.refs.view as HTMLElement
    for (const name of STOPPED) view.addEventListener(name, this.stopped, { capture: true, passive: false })
    view.addEventListener('pointerenter', this.moved)
    view.addEventListener('pointermove', this.moved)
    view.addEventListener('pointerleave', this.left)
    view.addEventListener('scroll', this.later, true)
    this.getRootNode().addEventListener('keydown', this.tabbed, true)
    this.watch = new MutationObserver(this.later)
    this.watch.observe(sheet, { childList: true, subtree: true })
    if (typeof ResizeObserver !== 'undefined') {
      this.sizes = new ResizeObserver(this.later)
      this.sizes.observe(sheet)
    }
    this.show()
    sheet.append(this.page)
    this.reach(false)
  }
  override willUnmount(): void {
    this.watch?.disconnect()
    this.sizes?.disconnect()
    this.getRootNode().removeEventListener('keydown', this.tabbed, true)
  }
  override patched(): void {
    if (!this.page) return
    const { composer } = this
    const at = `${written(composer.at)} ${String(this.props.turn)}`
    const now = `${at} ${String(this.props.trying)} ${String(this.props.width)}`
    if (now === this.drawnFor) return
    this.drawnFor = now
    this.turning = this.props.trying ? null : composer.at
    this.show()
    if (this.props.trying) this.reach(true)
  }

  // ---- What the person does in it ----

  /** The keyboard goes past the page, which it cannot change; the pointer has to find what is in it. */
  private reach(on: boolean): void {
    ;(this.refs.sheet as HTMLElement).inert = !on
  }
  private tabbed = (event: Event): void => {
    if ((event as KeyboardEvent).key === 'Tab' && !this.props.trying) this.reach(false)
  }
  private stopped = (event: Event): void => {
    // The buttons of what is chosen are of the editor.
    if (this.props.trying || this.refs.tools?.contains(event.target as Node) || (event.type.startsWith('key') && event.target === this.refs.view)) return
    event.stopPropagation()
    // A finger scrolls what is long in the page.
    if (event.cancelable && event.type !== 'touchstart') event.preventDefault()
    if (event.type === 'pointerdown') this.press(event as PointerEvent)
    if (event.type === 'dblclick') this.trigger('settle')
  }
  private press(event: PointerEvent): void {
    ;(this.refs.view as HTMLElement).focus({ preventScroll: true })
    // A finger comes without having moved over it.
    this.reach(true)
    const path = this.pathOf(under(this, event.clientX, event.clientY)[0]) ?? this.scene()
    this.trigger('carry', { event, path, click: () => this.trigger('choose', this.turned(event.clientX, event.clientY, path)) })
  }
  /** A tab, a step pressed in the page is the one chosen. */
  private turned(x: number, y: number, path: Path): Path {
    const value = valueAt(this.composer.spec, path) as Row | undefined
    const pressed = under(this, x, y)[0]
    const tab = pressed?.closest<HTMLElement>('[data-tab]')?.dataset.tab
    const button = pressed?.closest('button')
    for (const name of TURNED) {
      const parts = value?.[name] as { key: string }[] | undefined
      if (!parts) continue
      const beside = button && !tab ? Array.from(button.closest('nav, ol, ul, [role=tablist]')?.querySelectorAll('button') ?? []) : []
      const i = tab ? parts.findIndex((one) => one.key === tab) : beside.length === parts.length ? beside.indexOf(button!) : -1
      if (i >= 0) return [...path, name, i]
      const section = pressed?.closest<HTMLElement>('[data-section]')?.dataset.section
      const j = parts.findIndex((one) => one.key === section)
      if (j >= 0) return [...path, name, j]
    }
    return path
  }
  private moved = (event: PointerEvent): void => {
    if (this.props.trying) return
    this.reach(true)
    const path = this.pathOf(under(this, event.clientX, event.clientY)[0])
    if (path && this.overPath && samePath(path, this.overPath)) return
    this.overPath = path
    this.measure()
  }
  private left = (): void => {
    this.overPath = undefined
    this.state.over = null
  }

  // ---- Where each block is ----

  /** Each list of blocks drawn, with where it stands in the page. */
  private lists(): { host: Blocks; list: Path; items: Element[] }[] {
    const { places } = this.drawings[this.props.trying ? 'try' : 'edit']
    this.places.clear()
    const found: { host: Blocks; list: Path; items: Element[] }[] = []
    for (const host of Array.from(this.refs.sheet!.querySelectorAll<Blocks>(prefixed('blocks')))) {
      const blocks = toRaw(host.props.blocks as object | undefined)
      if (!blocks) continue
      const items = Array.from(host.firstElementChild?.children ?? [])
      host.drawn().forEach((block, i) => {
        const path = places.get(toRaw(block))
        if (path && items[i]) this.places.set(items[i], path)
      })
      const list = places.get(blocks)
      if (list) found.push({ host, list, items })
    }
    return found
  }
  private pathOf(element: Element | undefined): Path | undefined {
    this.lists()
    for (let at: Node | null | undefined = element; at && at !== this; at = at.parentNode ?? (at as ShadowRoot).host) {
      const path = this.places.get(at as Element)
      if (path) return path
    }
    return undefined
  }

  /** Shows the tab, the step, the section what is chosen stands in. */
  private turn(): boolean {
    const { turning } = this
    if (!turning) return false
    const { composer } = this
    let done = true
    turning.forEach((step, i) => {
      if (!TURNED.includes(String(step)) || typeof turning[i + 1] !== 'number') return
      const holder = turning.slice(0, i)
      const key = (valueAt(composer.spec, turning.slice(0, i + 2)) as { key?: string } | undefined)?.key
      const place = Array.from(this.places).find(([, path]) => samePath(path, holder))?.[0]
      if (!place || !key) return void (done = false)
      const page = (name: string) => place.querySelector<Component & { state: Record<string, unknown>; show(key: string): void }>(`:scope > ${prefixed('placed')} ${prefixed(name)}`)
      if (step === 'steps') {
        const steps = page('steps-page')
        if (steps?.state) steps.state.at = key
        else done = false
      } else if (step === 'sections') {
        const settings = page('settings-page')
        if (settings?.querySelector('[data-section]')) settings.show(key)
        else done = false
      } else if (composer.spot(holder)?.value.kind === 'tabs') {
        const host = place.parentElement?.parentElement as Blocks
        const block = host.drawn()[Array.from(place.parentElement!.children).indexOf(place)]
        if (host.tabOf(block) !== key) host.show(block, key)
      } else {
        const record = page('record-page')
        if (record?.state) record.state.tab = key
        else done = false
      }
    })
    if (done) this.turning = null
    return done
  }

  private later = (): void => {
    if (this.waits) return
    this.waits = true
    setTimeout(() => {
      this.waits = false
      if (this.isConnected) this.measure()
    }, 16)
  }

  private boxOf(element: Element): Box {
    const view = this.refs.view!.getBoundingClientRect()
    const { left, top, right, bottom } = element.getBoundingClientRect()
    const x = Math.max(left - view.left - 5, 3)
    const y = Math.max(top - view.top - 5, 3)
    return { x, y, w: Math.min(right - view.left + 5, view.width - 3) - x, h: Math.min(bottom - view.top + 5, view.height - 3) - y }
  }
  private measure(): void {
    this.lists()
    const turned = this.turning !== null && this.turn()
    // The block itself, or the closest one drawn around what is chosen.
    const { at } = this.composer
    const near = (path: Path | undefined): Element | undefined => {
      if (!path?.length) return undefined
      return Array.from(this.places).filter(([, one]) => within(path, one)).sort(([, a], [, b]) => b.length - a.length)[0]?.[0]
    }
    const chosen = near(at)
    if (turned && chosen) {
      const view = this.refs.view!.getBoundingClientRect()
      const box = chosen.getBoundingClientRect()
      if (box.bottom > view.bottom || box.top < view.top) chosen.scrollIntoView({ block: box.height > view.height ? 'start' : 'nearest' })
    }
    const over = near(this.overPath)
    const next = { chosen: chosen ? this.boxOf(chosen) : null, over: over && over !== chosen ? this.boxOf(over) : null }
    this.put('chosen', next.chosen)
    this.put('over', next.over)
  }

  /** Only a part of a list moves: the record a list opens does not. */
  tools(): boolean {
    return typeof this.composer.at.at(-1) === 'number' && this.composer.place(this.composer.at).path.length === this.composer.at.length && !this.state.line
  }
  chosenName(): string {
    const spot = this.composer.spot(this.composer.at)
    return spot ? this.kindName(spot) : ''
  }

  // ---- What is carried over it ----

  where(x: number, y: number, part: string, from?: Path): CanvasTarget | null {
    if (part !== 'block') return null
    const lists = this.lists().filter(({ list }) => !(from && within(list, from)))
    const inside = lists
      .filter(({ host }) => {
        const { left, right, top, bottom } = host.getBoundingClientRect()
        return x >= left && x <= right && y >= top && y <= bottom
      })
      .sort((a, b) => a.list.length - b.list.length)
    while (inside.length > 1) {
      const holder = inside.at(-1)!.host.closest(`.${prefixed('block')}`)?.getBoundingClientRect()
      if (!holder || (y > holder.top + EDGE && y < holder.bottom - EDGE)) break
      inside.pop()
    }
    const one = inside.at(-1) ?? lists[0]
    if (!one) return null
    const { host, list, items } = one
    const held = (valueAt(this.composer.spec, list) as unknown[] | undefined) ?? []
    const rect = (element: Element) => element.getBoundingClientRect()
    const view = rect(this.refs.view!)
    const box = (left: number, top: number, w: number, h: number): Box => ({ x: left - view.left, y: top - view.top, w, h })
    if (!held.length || !items.length) {
      const { left, top, width, height } = rect(items[0] ?? host)
      return { list, index: 0, box: box(left, top, width, height) }
    }
    const across = host.props.across === true
    const at = items.findIndex((item) => {
      const { left, top, width, height } = rect(item)
      return across ? y < top || (y < top + height && x < left + width / 2) : y < top + height / 2
    })
    const index = at < 0 ? items.length : at
    const next = items[index]
    const { left, top, right, bottom, width, height } = rect(next ?? items[items.length - 1])
    if (across) return { list, index, box: box((next ? left : right) + (next ? -8 : 4), top, 4, height) }
    return { list, index, box: box(left, Math.min((next ? top - 12 : bottom + 8), view.bottom - 8), width, 4) }
  }
}
