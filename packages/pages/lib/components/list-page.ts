import {
  columnsOf,
  exportText,
  facetOptions,
  keyOf,
  type Column,
  type FieldMeta,
  type ListAction,
  type ListBlock,
  type ModelMeta,
  type OrderTerm,
  type PageAction,
  type PageFacet,
  type Row,
} from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Create, Dialog, Empty, Icon, Pager, Search, Select, Sheet, Skeleton, Split, Status, Tabs, type Option, type Tab } from '@streamline-pulse/viewkrafter-kit'
import type { Props } from '@streamline-pulse/viewkrafter-templates'
import { Download, Search as Glass, X } from 'lucide'
import { addressOf, PagePart, refusal, sourceOf, Unfinished } from '../base.ts'
import { adoptViews } from '../views.ts'
import { DEFAULT_PAGE_SIZE, everyRow, fromRows, fromSource, pageFrom, readAddress, writeAddress, type Load, type Page, type Sought } from '../data.ts'
import { answersOf, Fields, problemsOf } from './fields.ts'
import { Actions, type Act, type Asked } from './actions.ts'
import { PageHead } from './head.ts'

/** What a list page takes: a `list` block, and what only code can give. */
export type ListPageProps = Omit<ListBlock, 'kind' | 'key' | 'address'> & {
  name?: string
  description?: unknown
  /** The model, when no data source of the host knows it. */
  meta?: ModelMeta
  /** Loads the records, instead of the data source of the host. */
  load?: Load
  /** The records themselves, sought and sorted by the page. */
  rows?: Row[]
  act?: Act
  /** The field that tells the records apart. */
  by?: string
  /** Keeps what is sought in the address: `true`, or a name when the page has several lists. */
  address?: boolean | string
  openable?: boolean
  inside?: boolean
}

/**
 * A whole page of records: its title and what can be done, a search, filters, the records page by
 * page, a menu on each, what is done to several, and a record that opens beside them, over them or
 * on its own page. Its records come from `load`, from `rows`, or from the data source of the host.
 */
export class ListPage extends PagePart {
  static override piece = 'list-page'
  static override template = 'pages.ListPage'
  static override uses = [Actions, Alert, Button, Create, Dialog, Empty, Fields, Icon, PageHead, Pager, Search, Select, Sheet, Skeleton, Split, Status, Tabs]
  static override icons = { download: Download, search: Glass, x: X }
  static override xml = `
  <templates>
  <t t-name="pages.ListPage">
    <t t-set="view" t-value="view()"/>
    <section class="vk-list-page" t-att-data-open="state.open ? '' : null" t-att-aria-label="localized(view.label) || null">
      <vk-split t-if="mode() === 'split'" right="!!state.open" right-width="props.detailWidth || 440" max="960" store-key="props.name" right-name="said('details')">
        <t t-call="pages.ListPageMain"/>
        <t t-set-slot="right"><div class="vk-list-page__detail"><t t-if="state.open" t-call="pages.ListPageDetail"/></div></t>
      </vk-split>
      <t t-else=""><t t-call="pages.ListPageMain"/></t>
      <vk-sheet t-if="mode() === 'sheet'" open="!!state.open" title="detailTitle()" width="props.detailWidth ? props.detailWidth + 'px' : '34rem'" t-on-close="shut"><t t-if="state.open" t-call="pages.ListPageDetail"/></vk-sheet>
      <vk-dialog t-if="mode() === 'window'" open="!!state.open" title="detailTitle()" width="props.detailWidth ? props.detailWidth + 'px' : '44rem'" t-on-close="shut"><t t-if="state.open" t-call="pages.ListPageDetail"/></vk-dialog>
      <vk-actions hidden="true" actions="view.menu" model="meta.value" by="by()" own="!!(props.load || props.rows)" act="props.act" may="props.may" scope="props.scope" t-ref="menu" t-on-done="changedThere" t-on-action="(ev) => trigger('action', ev.detail)"/>
    </section>
  </t>
  <t t-name="pages.ListPageMain">
    <div class="vk-list-page__main">
      <vk-page-head t-if="view.label || view.description || hasSlot('head') || hasHead()" title="localized(view.label)" description="localized(view.description)" inside="props.inside">
        <t t-slot="head" t-props="told()"/>
        <t t-set-slot="actions">
          <div class="vk-row vk-list-page__can">
            <t t-slot="actions" t-props="told()"/>
            <vk-button t-if="view.export" variant="'outline'" icon="'download'" text="said('export')" loading="state.exporting" data-export="" t-on-click="save"/>
            <vk-actions t-if="view.actions" actions="view.actions" act="props.act" may="props.may" scope="props.scope" t-on-done="changedThere" t-on-action="(ev) => trigger('action', ev.detail)"/>
            <vk-create t-if="creates()" href="view.create.to ? address(view.create.to) : null" text="localized(view.create.label) || said('new')" action="creation" t-on-done="(ev) => created(ev.detail)" t-on-open="() => fresh()">
              <vk-fields focus-first="true" fields="view.create.fields || []" model="meta.value" values="state.creating" errors="state.errors" scope="props.scope" may="props.may" t-on-change="(ev) => fill(ev.detail)"/>
            </vk-create>
          </div>
        </t>
      </vk-page-head>
      <t t-slot="before" t-props="told()"/>
      <vk-blocks t-if="view.before" blocks="view.before" scope="props.scope" may="props.may" act="props.act"/>
      <vk-tabs t-foreach="tabbed()" t-as="facet" t-key="facet.field" class="vk-list-page__tabs" label="facetLabel(facet)" items="facetTabs(facet)" active="state.filters[facet.field] || ''" t-att-data-facet="facet.field" t-on-change="(ev) => choose(facet.field, ev.detail)"/>
      <div t-if="searches() || chosen().length || hasSlot('tools')" class="vk-list-page__tools">
        <vk-search t-if="searches()" value="state.search" label="said('search')" t-on-search="(ev) => seek(ev.detail)"/>
        <vk-select t-foreach="chosen()" t-as="facet" t-key="facet.field" clearable="true" placeholder="facetLabel(facet)" label="facetLabel(facet)" options="facetChoices(facet)" value="state.filters[facet.field] || null" t-att-data-facet="facet.field" t-on-change="(ev) => choose(facet.field, ev.detail)"/>
        <t t-slot="tools" t-props="told()"/>
        <vk-button t-if="sought()" variant="'ghost'" size="'sm'" icon="'x'" text="said('clear')" data-clear="" t-on-click="clear"/>
        <span t-if="total() !== undefined" class="vk-list-page__total" role="status" t-esc="said('total', { n: total() })"/>
      </div>
      <div t-if="state.picked.length" class="vk-list-page__bulk" role="status">
        <strong t-esc="said('picked', { n: state.every ? total() : state.picked.length })"/>
        <vk-button t-if="couldEvery()" variant="'link'" size="'sm'" text="said('pick-all', { n: total() })" data-every="" t-on-click="() => state.every = true"/>
        <vk-button variant="'link'" size="'sm'" text="said('clear-picked')" data-unpick="" t-on-click="unpick"/>
        <vk-actions actions="view.bulk" model="meta.value" by="by()" own="!!(props.load || props.rows)" size="'sm'" act="props.act" may="props.may" scope="props.scope" asked="bulkAsked()" t-on-done="changedThere" t-on-action="(ev) => trigger('action', ev.detail)"/>
      </div>
      <vk-alert t-if="page.error &amp;&amp; !state.refusal" class="vk-list-page__told" tone="'danger'" text="page.error">
        <t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="said('retry')" loading="page.loading" t-on-click="() => again()"/></t>
      </vk-alert>
      <vk-alert t-if="page.value &amp;&amp; page.value.notice" class="vk-list-page__told" tone="'warning'" text="localized(page.value.notice)"/>
      <div class="vk-list-page__rows" t-ref="rows" t-att-aria-busy="page.loading ? 'true' : null">
        <vk-empty t-if="state.refusal === 'denied'" title="said('denied')" description="said('denied-hint')"/>
        <vk-skeleton t-elif="page.value === undefined &amp;&amp; !page.error" lines="6"/>
        <t t-elif="page.value !== undefined">
          <t t-if="!rows().length">
            <t t-if="hasSlot('empty')" t-slot="empty" t-props="{ filtered: sought(), clear: () => clear() }"/>
            <vk-empty t-elif="sought()" icon="'search'" title="said('no-match')" description="said('no-match-hint')"><vk-button variant="'outline'" text="said('clear')" t-on-click="clear"/></vk-empty>
            <vk-empty t-else="" title="localized(view.empty) || said('nothing-here')" description="localized(view.hint)"/>
          </t>
          <ul t-elif="hasSlot('row')" class="vk-list-page__cards">
            <li t-foreach="rows()" t-as="row" t-key="keyIn(row)" t-att-data-row="keyIn(row)" t-att-data-current="keyIn(row) === state.open ? '' : null">
              <t t-slot="row" t-props="{ row: row, open: () => open(row), current: keyIn(row) === state.open, picked: state.picked.includes(keyIn(row)), pick: () => pick(row) }"/>
            </li>
          </ul>
          <vk-list t-else="" meta="meta.value" spec="view.spec" rows="rows()" presorted="true" row-key="by()" order="state.order" sortable="props.sortable !== false" openable="opens()" selectable="view.bulk || view.select ? (view.select || 'multiple') : 'none'" selected="state.picked" layout="view.layout || 'table'" actions="menu()" t-on-vkOpen.stop="(ev) => open(ev.detail)" t-on-vkSort.stop="(ev) => sort(ev.detail)" t-on-vkSelect.stop="(ev) => picked(ev.detail.keys)" t-on-vkAction.stop="(ev) => menuAsked(ev.detail)">
            <t t-set-slot="cell">
              <t t-if="hasSlot('cell') &amp;&amp; drawnHere(slotProps.column)" t-slot="cell" t-props="slotProps"/>
              <vk-status t-elif="kind(slotProps.column) === 'status' &amp;&amp; slotProps.value" value="slotProps.value" kind="view.spec.model" label="choice(slotProps.value, fieldOf(slotProps.column))"/>
              <t t-else="" t-out="shownCell(slotProps.row, slotProps.column)"/>
            </t>
            <t t-set-slot="icon"><vk-icon name="slotProps.name"/></t>
          </vk-list>
        </t>
      </div>
      <div t-if="paged()" class="vk-list-page__pages">
        <vk-pager t-if="total() !== undefined" page="state.page + 1" pages="pages()" t-on-page="(ev) => turn(ev.detail - 1)"/>
        <nav t-else="" class="vk-row" t-att-aria-label="said('pages')">
          <vk-button variant="'outline'" size="'sm'" text="said('previous')" disabled="!state.page" data-previous="" t-on-click="() => turn(state.page - 1)"/>
          <span role="status" t-esc="said('more-pages', { page: state.page + 1 })"/>
          <vk-button variant="'outline'" size="'sm'" text="said('next')" disabled="!page.value || !page.value.more" data-next="" t-on-click="() => turn(state.page + 1)"/>
        </nav>
      </div>
      <t t-slot="after" t-props="told()"/>
      <vk-blocks t-if="view.after" blocks="view.after" scope="props.scope" may="props.may" act="props.act"/>
    </div>
  </t>
  <t t-name="pages.ListPageDetail">
    <t t-if="hasSlot('detail')" t-slot="detail" t-props="{ record: opened(), id: state.open, close: () => shut(), reload: () => again() }"/>
    <vk-record-page t-else="" inside="true" bare="mode() !== 'split'" close="mode() === 'split'" of="state.open" by="by()" model="view.spec.model" meta="props.meta" row="opened()" title="view.record.title" status="view.record.status" facts="view.record.facts" actions="view.record.actions" tabs="view.record.tabs" edit="view.record.edit" history="view.record.history" before="view.record.before" aside="view.record.aside" after="view.record.after" act="props.act" may="props.may" scope="props.scope" t-on-close="shut" t-on-done="changedThere" t-on-action="(ev) => trigger('action', ev.detail)"/>
  </t>
  </templates>`
  static override css = `
vk-list-page { display: block; height: 100%; min-height: 0; min-width: 0; }
.vk-list-page { height: 100%; min-height: 0; }
.vk-list-page__main { display: flex; flex-direction: column; height: 100%; min-height: 0; min-width: 0; color: var(--vk-color-text); }
.vk-list-page__main > :not(.vk-list-page__rows) { flex: none; }
.vk-split:not(.vk-split--folded) .vk-list-page__main { padding-right: 16px; }
.vk-list-page__can { justify-content: flex-end; }
.vk-list-page__tabs { margin-bottom: 10px; }
.vk-list-page__tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-bottom: 12px; }
.vk-list-page__tools > vk-search { flex: 1 1 14rem; max-width: 24rem; }
.vk-list-page__tools > vk-select { flex: 0 1 12rem; }
.vk-list-page__total { margin-left: auto; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-list-page__bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin-bottom: 10px; padding: 8px 12px; border-radius: var(--vk-radius); background: var(--vk-color-selected); font-size: var(--vk-font-size); }
.vk-list-page__bulk > vk-actions { margin-left: auto; }
.vk-list-page__told { margin-bottom: 10px; }
/* The records alone scroll: what is sought and what can be done stay in sight. */
.vk-list-page__rows { flex: 1 1 auto; min-height: 0; overflow: auto; }
.vk-list-page__rows[aria-busy] { opacity: 0.65; transition: opacity 120ms 200ms; }
.vk-list-page__cards { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.vk-list-page__cards > [data-current] { background: var(--vk-color-selected); border-radius: var(--vk-radius); }
.vk-list-page__pages { padding-top: 8px; }
.vk-list-page__pages > .vk-row { justify-content: flex-end; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-list-page__detail { height: 100%; min-height: 0; padding: 12px 16px 0; }
/* On a phone: the list, or the record. */
@media (max-width: 640px) {
  .vk-list-page__detail { padding: 0; }
  .vk-split:not(.vk-split--folded) .vk-list-page__main { padding-right: 0; }
  /* One at a time, so the pane there is keeps the height of the page instead of adding to it. */
  .vk-list-page > vk-split, .vk-list-page > vk-split > .vk-split { height: 100%; }
  .vk-list-page > vk-split > .vk-split > .vk-split__pane:not(.vk-split__pane--full) { flex: 1 1 0; min-height: 0; overflow: auto; border: 0; background: none; }
  .vk-list-page[data-open] > vk-split > .vk-split:not(.vk-split--folded) > .vk-split__pane--main { display: none; }
}
`

  state = this.useState({
    search: '',
    filters: {} as Record<string, string>,
    order: [] as OrderTerm[],
    page: 0,
    /** The key of the record that is open here. */
    open: null as string | null,
    picked: [] as string[],
    /** Everything under the search and the filters is picked, on every page. */
    every: false,
    creating: {} as Row,
    errors: {} as Record<string, string>,
    exporting: false,
    refusal: '' as ReturnType<typeof refusal>,
  })

  /** Where each page starts, for a server that counts by cursors. */
  private cursors: (string | undefined)[] = []
  private shownBefore = ''

  meta = this.useResource(async (): Promise<ModelMeta> => {
    const { meta, spec } = this.view()
    if (meta) return meta
    const source = sourceOf(this.env)
    if (source && !this.props.load && !this.props.rows) return source.meta(spec.model)
    // What the columns say is enough to draw them.
    return { model: spec.model, fields: spec.columns.map((c) => ({ name: c.field, type: c.format ?? 'text', label: c.label })) }
  })

  page = this.useResource(async (): Promise<Page> => {
    const asked = this.asked()
    try {
      const page = pageFrom(await this.loader()(asked), asked)
      this.state.refusal = ''
      this.cursors[asked.page + 1] = page.next
      // Records were deleted since: the last page is the one before.
      if (!page.items.length && asked.page > 0 && page.total !== undefined) {
        this.state.page = Math.max(0, Math.ceil(page.total / asked.size) - 1)
        const last = this.asked()
        return pageFrom(await this.loader()(last), last)
      }
      return page
    } catch (e) {
      this.state.refusal = refusal(e)
      throw e
    }
  })

  private source: Load | undefined
  private rowsHere = fromRows(() => (this.props.rows as Row[] | undefined) ?? [], () => this.view().search, () => this.env.locale)

  override setup(): void {
    adoptViews()
    if (this.props.address) this.fromAddress()
  }

  override mounted(): void {
    if (this.props.address) window.addEventListener('popstate', this.moved)
    const { live } = this.view()
    if (live) this.stop = this.env.onLive((topic) => (topic === '*' || topic === live) && void this.again())
    this.shownBefore = this.wanted(this.props)
  }
  private stop: (() => void) | undefined
  override willUnmount(): void {
    window.removeEventListener('popstate', this.moved)
    this.stop?.()
  }

  /** What makes the records others: not how they are drawn. */
  private wanted(props: Props): string {
    const { spec } = props as unknown as ListPageProps
    return JSON.stringify([spec?.model, spec?.filters, spec?.default_order, spec?.pagination])
  }
  override willUpdateProps(next: Props): void {
    const other = this.wanted(next) !== this.shownBefore
    if (!other && next.rows === this.props.rows && next.meta === this.props.meta) return
    this.shownBefore = this.wanted(next)
    queueMicrotask(() => {
      if (other || next.meta !== this.props.meta) void this.meta.reload()
      void this.again()
    })
  }

  view(): ListPageProps {
    return this.shown<ListPageProps>('list')
  }
  by(): string {
    return String(this.props.by ?? 'id')
  }
  keyIn(row: Row): string {
    return keyOf(row, this.by())
  }

  // ---- What is sought ----

  private size(): number {
    return this.view().spec.pagination?.size ?? DEFAULT_PAGE_SIZE
  }
  private asked(): Sought {
    const { search, filters, order, page } = this.state
    const size = this.size()
    const chosen = order.length ? order : (this.view().spec.default_order ?? [])
    return { search, filters: { ...filters }, order: chosen.map((o) => ({ ...o })), page, size, offset: page * size, cursor: this.cursors[page] }
  }
  private loader(): Load {
    const { load, rows } = this.props as unknown as ListPageProps
    if (load) return load
    if (rows) return this.rowsHere
    this.source ??= fromSource(
      () => {
        const source = sourceOf(this.env)
        if (!source) throw new Error('a list needs load, rows, or the data of the host')
        return source
      },
      () => this.view().spec.model,
      () => this.view().spec,
      () => this.view().search,
    )
    return this.source
  }
  /** For the page it is in: another block saved something. */
  reload(): Promise<void> {
    return this.again()
  }
  /** Loads the page again, as it is. */
  again(): Promise<void> {
    return this.page.reload()
  }
  /** Something else is sought: from the first page, with nothing picked. */
  private seekAgain(): void {
    this.cursors = []
    Object.assign(this.state, { page: 0, picked: [], every: false })
    this.keepAddress()
    void this.again()
    ;(this.refs.rows as HTMLElement | undefined)?.scrollTo?.({ top: 0 })
  }
  seek(text: string): void {
    if (text === this.state.search) return
    this.state.search = text
    this.seekAgain()
  }
  choose(field: string, value: string | null): void {
    const { [field]: _, ...others } = this.state.filters
    this.state.filters = value ? { ...others, [field]: value } : others
    this.seekAgain()
  }
  sort(order: OrderTerm[]): void {
    this.state.order = order
    this.seekAgain()
  }
  clear(): void {
    Object.assign(this.state, { search: '', filters: {} })
    this.seekAgain()
  }
  turn(page: number): void {
    this.state.page = Math.max(0, page)
    this.keepAddress()
    void this.again()
    ;(this.refs.rows as HTMLElement | undefined)?.scrollTo?.({ top: 0 })
  }
  sought(): boolean {
    return Boolean(this.state.search.trim() || Object.keys(this.state.filters).length)
  }

  // ---- In the address ----

  private inAddress(): string {
    return typeof this.props.address === 'string' ? this.props.address : ''
  }
  private fromAddress(): void {
    Object.assign(this.state, readAddress(location.search, this.inAddress()))
  }
  private moved = () => {
    this.fromAddress()
    void this.again()
  }
  private keepAddress(): void {
    if (!this.props.address) return
    const { search, filters, order, page, open } = this.state
    history.replaceState(history.state, '', `${location.pathname}${writeAddress(location.search, this.inAddress(), { search, filters, order, page, open })}${location.hash}`)
  }

  // ---- What is drawn ----

  rows(): Row[] {
    return this.page.value?.items ?? []
  }
  total(): number | undefined {
    return this.page.value?.total
  }
  pages(): number {
    return Math.max(1, Math.ceil((this.total() ?? 0) / this.size()))
  }
  paged(): boolean {
    return Boolean(this.page.value && (this.state.page > 0 || this.page.value.more || this.pages() > 1))
  }
  searches(): boolean {
    return Boolean(this.view().search?.length || this.props.load && this.view().search)
  }
  hasHead(): boolean {
    const view = this.view()
    return Boolean(view.export || view.actions || this.creates() || this.hasSlot('actions'))
  }
  /** What a place of the page gets to know: what is sought, and how to load again. */
  told(): Record<string, unknown> {
    const { search, filters, order, page, picked } = this.state
    return { search, filters, order, page, picked, total: this.total(), rows: this.rows(), reload: () => this.again(), choose: (field: string, value: string | null) => this.choose(field, value) }
  }

  private facets(): PageFacet[] {
    return this.view().facets ?? []
  }
  tabbed(): PageFacet[] {
    return this.facets().filter((f) => f.as === 'tabs')
  }
  chosen(): PageFacet[] {
    return this.facets().filter((f) => f.as !== 'tabs')
  }
  facetLabel(facet: PageFacet): string {
    return this.labelled(facet.label, this.meta.value?.fields.find((f) => f.name === facet.field), facet.field)
  }
  facetChoices(facet: PageFacet): (Option & { count?: number })[] {
    const own = facet.options ?? this.meta.value?.fields.find((f) => f.name === facet.field)?.options
    const all = this.props.rows as Row[] | undefined
    // What the records hold, when nothing says the choices.
    const held = facetOptions({ field: facet.field }, all ?? this.rows(), this.env.locale)
    const counts = this.page.value?.counts?.[facet.field] ?? (all && Object.fromEntries(held.map((o) => [o.value, o.count ?? 0])))
    const choices = own ? own.map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: this.localized(o.label) || o.value })) : held.map(({ value, label }) => ({ value, label }))
    return choices.map((o) => ({ ...o, count: counts ? (counts[o.value] ?? 0) : undefined }))
  }
  facetTabs(facet: PageFacet): Tab[] {
    return [{ key: '', label: this.said('all') }, ...this.facetChoices(facet).map(({ value, label, count }) => ({ key: value, label, count }))]
  }

  fieldOf(column: Column): FieldMeta | undefined {
    return this.meta.value?.fields.find((f) => f.name === column.field)
  }
  kind(column: Column): string {
    return this.fieldOf(column)?.type ?? column.format
  }
  /** Whether the application draws the cells of this column: all of them, unless it says which in `cells`. */
  drawnHere(column: Column): boolean {
    const own = this.props.cells as string[] | undefined
    return !own || own.includes(column.field)
  }
  shownCell(row: Row, column: Column): unknown {
    const field = this.fieldOf(column)
    const asked = this.view().spec.columns.find((c) => c.field === column.field)?.format
    return this.written(row[column.field], field, asked, row)
  }

  // ---- A record that opens ----

  /** Where a record opens: on its page, beside the list, over it, or nowhere. */
  mode(): 'page' | 'split' | 'sheet' | 'window' | '' {
    const { open, to, record } = this.view()
    if (record || this.hasSlot('detail')) return open && open !== 'page' ? open : 'split'
    return to ? 'page' : ''
  }
  opens(): boolean {
    return Boolean(this.mode() || this.props.openable)
  }
  opened(): Row | undefined {
    return this.rows().find((row) => this.keyIn(row) === this.state.open)
  }
  detailTitle(): string {
    const row = this.opened()
    const { record } = this.view()
    return (row && record?.title && this.filled(record.title, row, this.meta.value)) || this.said('details')
  }
  open(row: Row): void {
    this.trigger('open', row)
    const mode = this.mode()
    if (mode === 'page') return this.go(this.view().to!, row)
    if (!mode) return
    this.state.open = this.keyIn(row)
    this.keepAddress()
  }
  shut(): void {
    this.state.open = null
    this.keepAddress()
  }
  address(to: string): string {
    return addressOf(to, this.scoped().params)
  }

  // ---- Several at once ----

  pick(row: Row): void {
    const key = this.keyIn(row)
    this.picked(this.state.picked.includes(key) ? this.state.picked.filter((k) => k !== key) : [...this.state.picked, key])
  }
  picked(keys: string[]): void {
    Object.assign(this.state, { picked: keys, every: false })
    this.trigger('pick', keys)
  }
  unpick(): void {
    this.picked([])
  }
  /** Every record of the page is picked, and there are others. */
  couldEvery(): boolean {
    const total = this.total()
    if (this.state.every || total === undefined || total <= this.state.picked.length) return false
    return this.rows().every((row) => this.state.picked.includes(this.keyIn(row)))
  }
  bulkAsked(): Partial<Asked> {
    const { search, filters } = this.state
    return { keys: [...this.state.picked], every: this.state.every, sought: { search, filters: { ...filters } } }
  }

  // ---- What is done ----

  menu(): ListAction[] | undefined {
    const { menu } = this.view()
    if (!menu?.length) return undefined
    const known = this.kept.get(menu)
    if (known) return known
    const made = menu.map((action) => ({
      id: action.key,
      label: action.label,
      icon: action.icon,
      danger: action.tone === 'danger',
      when: (row: Row) => this.menuActions(row).includes(action),
    }))
    this.kept.set(menu, made)
    return made
  }
  /** The same menu as long as what it is made of is the same: the list draws again when it changes. */
  private kept = new WeakMap<PageAction[], ListAction[]>()
  private menuActions(row: Row): PageAction[] {
    return (this.refs.menu as Actions | undefined)?.offered?.(row) ?? []
  }
  menuAsked({ action, row }: { action: string; row: Row }): void {
    const asked = this.view().menu?.find((a) => a.key === action)
    if (asked) void (this.refs.menu as Actions).start(asked, { record: row })
  }

  /** Something was done to a record, here or in its page: the list follows. */
  changedThere(event?: CustomEvent): void {
    const done = event?.detail as { action?: PageAction; asked?: Asked } | undefined
    if (done?.asked?.keys) Object.assign(this.state, { picked: [], every: false })
    if (done?.action?.remove && done.asked?.record && this.keyIn(done.asked.record) === this.state.open) this.shut()
    void this.again()
  }

  creates(): boolean {
    const { create } = this.view()
    return Boolean(create && this.may('create', this.meta.value))
  }
  fresh(): void {
    Object.assign(this.state, { creating: {}, errors: {} })
  }
  fill({ name, values }: { name: string; values: Row }): void {
    this.state.creating = values
    this.state.errors = { ...this.state.errors, [name]: '' }
  }
  creation = this.useAction(
    async () => {
      const { create, spec } = this.view()
      const fields = create?.fields ?? []
      const wrong = problemsOf(this, fields, this.state.creating, this.meta.value)
      this.state.errors = wrong
      if (Object.keys(wrong).length) throw new Unfinished(this.said('failed-check'))
      const values = answersOf(this, fields, this.state.creating, this.meta.value)
      const act = this.props.act as Act | undefined
      const source = this.writer('create', Boolean(this.props.load || this.props.rows))
      if (source) return source.create(spec.model, values)
      if (!act) throw new Error('nothing creates: give act, or a data source that creates')
      return act({ key: 'create', label: create?.label ?? {} }, { values })
    },
    { inline: true },
  )
  async created(result: unknown): Promise<void> {
    this.env.notify(this.localized(this.view().create?.done) || this.said('created'))
    this.trigger('created', result)
    await this.again()
    const mode = this.mode()
    const key = typeof result === 'object' && result ? (result as Row)[this.by()] : result
    if (key !== undefined && key !== null && mode && mode !== 'page') {
      this.state.open = String(key)
      this.keepAddress()
    }
  }

  /** Saves every record under the search and the filters, for a spreadsheet. */
  async save(): Promise<void> {
    const model = this.meta.value
    if (!model || this.state.exporting) return
    this.state.exporting = true
    try {
      const { spec, label } = this.view()
      const columns = columnsOf(model, spec, this.env.locale)
      const rows = await everyRow(this.loader(), this.asked())
      // The names of the choices, as the page shows them.
      const written = rows.map((row) => Object.fromEntries(columns.map((c) => [c.field, this.kind(c) === 'enum' || this.kind(c) === 'status' ? this.written(row[c.field], model.fields.find((f) => f.name === c.field), undefined, row, '') : row[c.field]])))
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([exportText(written, columns, 'csv', this.env.locale)], { type: 'text/csv;charset=utf-8' }))
      link.download = `${(this.localized(label) || spec.model).replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 0)
    } catch (e) {
      this.env.notify(this.failure(e))
    } finally {
      this.state.exporting = false
    }
  }
}
