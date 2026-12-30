import type { OwnBlock, PageTab, Row } from '@streamline-pulse/viewkrafter-core'
import { Card, Tabs, type Tab } from '@streamline-pulse/viewkrafter-kit'
import { hasTemplate, prefixed, registry, type ComponentClass, define } from '@streamline-pulse/viewkrafter-templates'
import { addressOf, PagePart, sourceOf } from '../base.ts'
import { adoptViews } from '../views.ts'
import { Placed } from '../placed.ts'
import { kindOf } from '../registry.ts'

/** The blocks drawn by a component of their own, which takes what the block says as its props. */
const PAGES: Record<string, string> = { list: 'list-page', record: 'record-page', steps: 'steps-page', settings: 'settings-page' }

const drawing = new Map<string, string>()

/**
 * The element that draws a template named in a page: the component the application wrote for it, or
 * one made here, whose template reads `props`, `record`, `params` and `values`.
 */
export function tagOfTemplate(name: string): string {
  const own = registry<ComponentClass>('components').entries().find(([tag, cls]) => cls.template === name && !drawing.has(tag))
  if (own) return own[0]
  const tag = prefixed(`drawn-${name.replace(/[^A-Za-z0-9]+/g, '-').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`)
  if (!drawing.has(tag)) {
    drawing.set(tag, name)
    define(
      tag,
      class extends PagePart {
        static override template = name
        get record(): unknown {
          return this.scoped().record
        }
        get params(): unknown {
          return this.scoped().params
        }
        get values(): unknown {
          return this.scoped().values
        }
      },
    )
  }
  return tag
}

/**
 * The blocks of a page written in JSON, one under the other. `scope` holds the names their
 * expressions read: `params` of the address, `record` in the page of one, `values` in an assistant.
 */
export class Blocks extends PagePart {
  static override piece = 'blocks'
  static override template = 'pages.Blocks'
  static override uses = [Card, Placed, Tabs]
  static override xml = `
  <t t-name="pages.Blocks">
    <div t-att-class="names('blocks', props.across ? 'across' : '')">
      <div t-foreach="drawn()" t-as="block" t-key="block.key || block_index" class="vk-block" t-att-data-block="block.key" t-att-data-kind="block.kind">
        <h3 t-if="titled(block)" class="vk-block__title" t-esc="localized(block.label)"/>
        <p t-if="block.kind === 'text'" class="vk-block__text" t-esc="localized(block.text)"/>
        <a t-elif="block.kind === 'link'" class="vk-block__link" t-att-href="address(block.to)" t-on-click="(ev) => follow(ev, block.to)" t-esc="localized(block.label) || address(block.to)"/>
        <vk-blocks t-elif="block.kind === 'columns'" blocks="block.blocks" across="true" scope="props.scope" may="props.may" act="props.act" t-on-action="up" t-on-done="up"/>
        <vk-blocks t-elif="block.kind === 'zone'" blocks="block.blocks" scope="props.scope" may="props.may" act="props.act" t-on-action="up" t-on-done="up"/>
        <vk-card t-elif="block.kind === 'card'" title="localized(block.label)" description="localized(block.description)"><vk-blocks blocks="block.blocks" scope="props.scope" may="props.may" act="props.act" t-on-action="up" t-on-done="up"/></vk-card>
        <t t-elif="block.kind === 'tabs'">
          <vk-tabs class="vk-block__tabs" label="localized(block.label)" items="tabItems(block)" active="tabOf(block)" t-on-change="(ev) => show(block, ev.detail)"/>
          <t t-foreach="tabs(block)" t-as="tab" t-key="tab.key"><vk-blocks t-if="tab.key === tabOf(block)" blocks="tab.blocks" scope="props.scope" may="props.may" act="props.act" t-on-action="up" t-on-done="up"/></t>
        </t>
        <vk-kanban t-elif="block.kind === 'kanban'" spec="block.spec" openable="!!block.to" t-on-vkOpen.stop="(ev) => opened(block, ev.detail)"/>
        <vk-dashboard t-elif="block.kind === 'dashboard'" spec="block.spec" openable="!!block.to" t-on-vkOpen.stop="(ev) => opened(block, ev.detail)"/>
        <t t-elif="block.kind === 'form'"><t t-foreach="[taken(block)]" t-as="time" t-key="time"><vk-form spec="block.spec" record="recordFor(block)" error="state.errors[nameOf(block, block_index)]" cancelable="!!block.to" t-on-vkSubmit.stop="(ev) => submitted(block, ev.detail)" t-on-vkCancel.stop="() => env.navigate(address(block.to))"/></t></t>
        <vk-placed t-else="" tag="tagFor(block)" give="given(block)" t-on-tell="(ev) => trigger(ev.detail.name, ev.detail.detail)"/>
      </div>
    </div>
  </t>`
  static override css = `
vk-blocks { display: block; min-width: 0; }
.vk-blocks { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.vk-blocks--across { grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); }
.vk-block { min-width: 0; }
.vk-block:focus { outline: none; }
.vk-block__title { margin: 0 0 10px; font-size: 1rem; font-weight: 650; line-height: 1.35; color: var(--vk-color-text); }
.vk-block__text { margin: 0; max-width: 70ch; font-size: var(--vk-font-size); line-height: 1.6; white-space: pre-line; color: var(--vk-color-text); }
.vk-block__link { font-size: var(--vk-font-size); font-weight: 600; color: var(--vk-color-text); text-decoration-color: var(--vk-color-accent); text-underline-offset: 3px; }
.vk-block__link:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; border-radius: 2px; }
.vk-block__tabs { margin-bottom: 14px; }
`

  state = this.useState({ tabs: {} as Record<string, string>, errors: {} as Record<string, string | undefined>, records: {} as Record<string, Row | null>, taken: {} as Record<string, number> })

  /** Its blocks may be views, whatever else of the pages is in place. */
  override setup(): void {
    adoptViews()
  }

  private blocks(): OwnBlock[] {
    return (this.props.blocks as OwnBlock[] | undefined) ?? []
  }
  drawn(): OwnBlock[] {
    return this.seen(this.blocks())
  }
  /** These say their label themselves. */
  titled(block: OwnBlock): boolean {
    return Boolean(block.label) && !['link', 'card', 'list', 'record', 'steps', 'settings'].includes(block.kind) && !kindOf(block.kind)
  }
  address(to: string): string {
    return addressOf(to, this.around())
  }
  /** What an address may name: the record, else the parameters of the page. */
  private around(): Record<string, unknown> {
    const { params, record } = this.scoped() as { params?: Record<string, unknown>; record?: Record<string, unknown> }
    return { ...params, ...record }
  }
  follow(event: MouseEvent, to: string): void {
    // A new tab, asked for with a key or another button, is the affair of the browser.
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    this.env.navigate(this.address(to))
  }
  up(event: CustomEvent): void {
    this.trigger(event.type, event.detail)
  }

  // ---- Tabs ----

  nameOf(block: OwnBlock, index: number): string {
    return block.key ?? String(index)
  }
  tabs(block: OwnBlock): PageTab[] {
    return this.seen(block.tabs as PageTab[])
  }
  tabItems(block: OwnBlock): Tab[] {
    return this.tabs(block).map((tab) => ({ key: tab.key, label: this.localized(tab.label), count: this.computed(tab.count) as number | undefined }))
  }
  show(block: OwnBlock, tab: string): void {
    this.state.tabs[this.nameOf(block, this.drawn().indexOf(block))] = tab
  }
  tabOf(block: OwnBlock): string {
    const tabs = this.tabs(block)
    const asked = this.state.tabs[this.nameOf(block, this.drawn().indexOf(block))]
    return tabs.some((tab) => tab.key === asked) ? asked : (tabs[0]?.key ?? '')
  }

  // ---- What another element draws ----

  tagFor(block: OwnBlock): string {
    const page = PAGES[block.kind]
    if (page) return prefixed(page)
    if (block.kind === 'element') return String(block.tag)
    if (block.kind === 'template') return hasTemplate(String(block.template)) ? tagOfTemplate(String(block.template)) : ''
    return kindOf(block.kind)?.tag ?? ''
  }
  given(block: OwnBlock): Record<string, unknown> {
    const shared = { scope: this.props.scope, may: this.props.may, act: this.props.act }
    const bound = () => Object.fromEntries(Object.entries((block.bind as Record<string, string> | undefined) ?? {}).map(([name, expression]) => [name, this.computed(expression)]))
    if (block.kind === 'element' || block.kind === 'template') return { ...(block.kind === 'template' ? shared : {}), ...(block.props as object | undefined), ...bound() }
    if (!PAGES[block.kind]) return { block, ...(block.bind ? { bound: bound() } : {}), ...shared }
    const { kind: _kind, key: _key, needs: _needs, when: _when, of, ...own } = block as OwnBlock & { of?: string }
    const asked = of === undefined ? undefined : this.computed(of)
    // The page of a record without `of` shows that of the address.
    // Two lists of one place would keep the same names in the address.
    const kept = this.blocks().filter((other) => other.address === true)
    const address = own.address === true && block.kind === 'list' && kept.length > 1 ? (block.key ?? true) : own.address
    return { ...own, ...shared, address, inside: this.props.inside !== false, ...(asked === undefined ? (block.kind === 'record' ? { of: (this.scoped().params as Row).id } : {}) : { of: asked }) }
  }

  // ---- The views ----

  opened(block: OwnBlock, detail: unknown): void {
    if (block.to) this.go(String(block.to), (detail as { row?: Row } | undefined)?.row ?? detail)
    this.trigger('open', { block: block.key, row: detail })
  }

  /** The record a form changes, loaded the first time the form is drawn. */
  recordFor(block: OwnBlock): Row | undefined {
    const id = this.computed(block.of as string | undefined)
    if (id === undefined || id === null) return undefined
    const { model } = block.spec as { model: string }
    const place = JSON.stringify([model, id])
    const known = this.state.records[place]
    if (known === undefined) {
      const source = sourceOf(this.env)
      queueMicrotask(() => {
        if (this.state.records[place] !== undefined) return
        this.state.records[place] = null
        source?.query({ source: model, filters: [{ field: 'id', operator: 'eq', value: id }], limit: 1 }).then(
          ({ items }) => (this.state.records[place] = items[0] ?? null),
          (e: unknown) => this.wrong(block, this.failure(e)),
        )
      })
    }
    return known ?? undefined
  }
  /** How many were created here. Each has a form of its own: no answer, and no fault told, is left of the one before. */
  taken(block: OwnBlock): number {
    return this.state.taken[this.nameOf(block, this.drawn().indexOf(block))] ?? 0
  }
  private startAgain(block: OwnBlock): void {
    const index = this.drawn().indexOf(block)
    const place = this.firstElementChild?.children[index] as HTMLElement | undefined
    // The button that had the focus goes with its form: the next Tab is on the first field.
    if (place?.contains(document.activeElement)) {
      place.tabIndex = -1
      place.focus({ preventScroll: true })
    }
    this.state.taken[this.nameOf(block, index)] = this.taken(block) + 1
  }
  private wrong(block: OwnBlock, words?: string): void {
    this.state.errors[this.nameOf(block, this.drawn().indexOf(block))] = words
  }
  async submitted(block: OwnBlock, values: Row): Promise<void> {
    const { model } = block.spec as { model: string }
    const id = this.computed(block.of as string | undefined)
    const changes = id !== undefined && id !== null
    this.wrong(block)
    try {
      const act = this.props.act as ((action: unknown, asked: unknown) => unknown) | undefined
      let result: unknown
      const update = changes ? this.writer('update') : undefined
      const create = changes ? undefined : this.writer('create')
      if (update) await update.update(model, id, values)
      else if (create) result = await create.create(model, values)
      else if (act) result = await act({ key: block.key ?? 'form', label: {} }, { values, record: this.recordFor(block) })
      else throw new Error('nothing saves: give act, or a data source that creates')
      this.env.notify(this.localized(block.done) || this.said('saved'))
      this.trigger('done', result)
      if (!changes) this.startAgain(block)
      if (block.to) this.go(String(block.to), { ...values, ...(typeof result === 'object' ? result : { id: result ?? id }) })
    } catch (e) {
      this.wrong(block, this.failure(e))
    }
  }
}

