import type { HistoryEntry, ModelMeta, PageAction, PageField, PageTab, RecordParts, Row } from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Dialog, Empty, formatMoment, Skeleton, Tabs, Timeline, type Moment, type Tab } from '@streamline-pulse/viewkrafter-kit'
import type { Props } from '@streamline-pulse/viewkrafter-templates'
import { Pencil, X } from 'lucide'
import { PagePart, recordOf, refusal, refusedFields, sourceOf, Unfinished, valueAt } from '../base.ts'
import { Actions, type Act, type Asked } from './actions.ts'
import { Facts } from './facts.ts'
import { answersOf, completed, Fields, problemsOf } from './fields.ts'
import { PageHead } from './head.ts'

/** What a record page takes: a `record` block, and what only code can give. */
export type RecordPageProps = RecordParts & {
  name?: string
  label?: unknown
  model?: string
  meta?: ModelMeta
  /** The key of the record. */
  of?: unknown
  by?: string
  /** What is known of the record already, shown until it is loaded. */
  row?: Row
  /** Loads the record, instead of the data source of the host. */
  load?: (id: unknown) => Promise<Row>
  /** Loads what happened to it, the latest first. */
  past?: (id: unknown, record: Row) => Promise<HistoryEntry[]>
  act?: Act
  back?: string
  live?: string
  /** Whether the server still works on it: it is then read again until it is done. */
  settling?: (record: Row) => boolean
  /** Keeps the open tab in the address. */
  address?: boolean
  inside?: boolean
  /** Without its title: the window around it has one. */
  bare?: boolean
  /** With a button that closes it. */
  close?: boolean
}

/** How long before a record the server works on is read again, longer each time. */
const WAITS = [1000, 2000, 4000, 8000, 15000]

/**
 * A whole page about one record: its title, its status and what can be done with it, what is known
 * of it, other tabs, and what happened to it. Its record comes from `load`, else from the data
 * source of the host: the one whose key is `of`.
 */
export class RecordPage extends PagePart {
  static override piece = 'record-page'
  static override template = 'pages.RecordPage'
  static override uses = [Actions, Alert, Button, Dialog, Empty, Facts, Fields, PageHead, Skeleton, Tabs, Timeline]
  static override icons = { pencil: Pencil, x: X }
  static override xml = `
  <t t-name="pages.RecordPage">
    <t t-set="view" t-value="view()"/>
    <t t-set="record" t-value="current()"/>
    <article class="vk-record-page" t-att-aria-busy="record.loading ? 'true' : null">
      <vk-empty t-if="state.refusal" title="said(state.refusal === 'denied' ? 'denied' : 'not-found')" description="said(state.refusal === 'denied' ? 'denied-hint' : 'not-found-hint')">
        <vk-button t-if="view.back" variant="'outline'" text="said('back-to-list')" t-on-click="() => go(view.back)"/>
      </vk-empty>
      <vk-skeleton t-elif="!record.value &amp;&amp; !record.error" lines="6"/>
      <vk-alert t-elif="!record.value" tone="'danger'" text="record.error"><t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="said('retry')" loading="record.loading" t-on-click="() => again()"/></t></vk-alert>
      <t t-else="">
        <vk-page-head back="!!view.back" back-text="said('back-to-list')" title="props.bare ? '' : titleText()" status="status()" status-label="statusLabel()" kind="view.model" inside="props.inside" t-on-back="() => go(view.back)">
          <t t-slot="head" t-props="told()"/>
          <t t-set-slot="actions">
            <div class="vk-row vk-record-page__can">
              <t t-slot="actions" t-props="told()"/>
              <vk-actions actions="view.actions" model="meta.value" by="by()" own="!!view.load" record="record.value" act="props.act" may="props.may" scope="props.scope" t-on-done="(ev) => done(ev.detail)" t-on-action="(ev) => trigger('action', ev.detail)"/>
              <vk-button t-if="edits()" variant="'outline'" icon="'pencil'" text="said('edit')" data-edit="" t-on-click="edit"/>
              <vk-button t-if="props.close" variant="'ghost'" icon="'x'" label="said('close')" data-close="" t-on-click="() => trigger('close')"/>
            </div>
          </t>
        </vk-page-head>
        <vk-alert t-if="record.error" tone="'warning'" text="record.error"><t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="said('retry')" loading="record.loading" t-on-click="() => again()"/></t></vk-alert>
        <t t-slot="before" t-props="told()"/>
        <vk-blocks t-if="view.before" blocks="view.before" scope="around()" may="props.may" act="props.act"/>
        <vk-tabs t-if="tabs().length &gt; 1" class="vk-record-page__tabs" items="tabs()" active="tab()" label="titleText()" t-on-change="(ev) => show(ev.detail)"/>
        <div class="vk-record-page__body" t-att-data-aside="sided() ? '' : null">
          <div class="vk-record-page__main">
            <div class="vk-stack" t-if="tab() === 'details'" data-panel="details">
              <vk-facts t-if="view.facts" facts="view.facts" record="record.value" model="meta.value" scope="props.scope" may="props.may"/>
              <t t-slot="default" t-props="told()"/>
              <vk-blocks t-if="view.after" blocks="view.after" scope="around()" may="props.may" act="props.act"/>
            </div>
            <div t-elif="tab() === 'history'" data-panel="history">
              <vk-skeleton t-if="history.loading &amp;&amp; !history.value"/>
              <vk-alert t-elif="history.error" tone="'danger'" text="history.error"><t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="said('retry')" t-on-click="() => history.reload()"/></t></vk-alert>
              <vk-empty t-elif="!history.value || !history.value.length" title="said('no-history')"/>
              <vk-timeline t-else="" label="said('history')" items="moments()">
                <t t-set-slot="item">
                  <p t-if="slotProps.entry.text" class="vk-record-page__said" t-esc="localized(slotProps.entry.text)"/>
                  <ul t-if="slotProps.entry.changes" class="vk-record-page__changes">
                    <li t-foreach="slotProps.entry.changes" t-as="change" t-key="change_index"><strong t-esc="localized(change.label)"/> <s t-if="change.before !== undefined &amp;&amp; change.before !== null" t-esc="written(change.before)"/> <span t-esc="written(change.after)"/></li>
                  </ul>
                </t>
              </vk-timeline>
            </div>
            <t t-foreach="ownTabs()" t-as="one" t-key="one.key">
              <div t-if="tab() === one.key" t-att-data-panel="one.key">
                <vk-blocks t-if="one.blocks" blocks="one.blocks" scope="around()" may="props.may" act="props.act"/>
                <t t-slot="tab" t-props="{ tab: one, record: record.value, reload: () => again() }"/>
              </div>
            </t>
          </div>
          <aside t-if="sided()" class="vk-record-page__aside"><t t-slot="aside" t-props="told()"/><vk-blocks t-if="view.aside" blocks="view.aside" scope="around()" may="props.may" act="props.act"/></aside>
        </div>
        <vk-dialog open="state.editing" title="said('edit')" description="props.bare ? '' : titleText()" t-on-close="leave">
          <form class="vk-stack" t-on-submit.prevent.stop="() => changedCount() &amp;&amp; saving.run()">
            <vk-alert t-if="saving.error" tone="'danger'" text="saving.error"/>
            <vk-fields focus-first="true" fields="view.edit || []" model="meta.value" values="state.values" errors="state.errors" record="record.value" scope="props.scope" may="props.may" t-on-change="(ev) => fill(ev.detail)"/>
            <button type="submit" hidden="hidden" tabindex="-1" aria-hidden="true"/>
          </form>
          <t t-set-slot="footer">
            <vk-button variant="'ghost'" text="said('cancel')" t-on-click="leave"/>
            <vk-button text="said('save')" loading="saving.busy" disabled="!changedCount()" data-save="" t-on-click="() => saving.run()"/>
          </t>
        </vk-dialog>
      </t>
    </article>
  </t>`
  static override css = `
vk-record-page { display: block; height: 100%; min-height: 0; min-width: 0; container-type: inline-size; }
.vk-record-page { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--vk-color-text); }
.vk-record-page > :not(.vk-record-page__body) { flex: none; }
.vk-record-page__can { justify-content: flex-end; align-items: flex-start; }
.vk-record-page__tabs { margin-bottom: 14px; }
/* What is known scrolls under the title, the status and the tabs, which stay. */
.vk-record-page__body { flex: 1 1 auto; min-height: 0; overflow: auto; padding-bottom: 4px; }
.vk-record-page__main { min-width: 0; }
.vk-record-page__aside { min-width: 0; margin-top: 24px; }
.vk-record-page__said { margin: 4px 0 0; font-size: var(--vk-font-size); line-height: 1.5; }
.vk-record-page__changes { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-record-page__changes strong { font-weight: 600; }
.vk-record-page__changes span { color: var(--vk-color-text); }
@container (min-width: 56rem) {
  .vk-record-page__body[data-aside] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem); gap: 32px; overflow: hidden; }
  .vk-record-page__body[data-aside] > * { min-height: 0; overflow: auto; margin-top: 0; }
}
`

  state = this.useState({
    tab: '',
    editing: false,
    values: {} as Row,
    errors: {} as Record<string, string>,
    refusal: '' as ReturnType<typeof refusal>,
  })

  meta = this.useResource(async (): Promise<ModelMeta> => {
    const { meta, model = '' } = this.view()
    if (meta) return meta
    const source = this.props.load ? undefined : sourceOf(this.env)
    return source && model ? source.meta(model) : { model, fields: [] }
  })

  private reading = this.useResource(
    async (): Promise<Row> => {
      const { load, of: id, model, row } = this.view()
      try {
        const source = sourceOf(this.env)
        const found = load ? await load(id) : source && model ? await recordOf(source, model, id, this.by()) : row
        this.state.refusal = found ? '' : 'missing'
        if (!found) throw new Unfinished(this.said('not-found'))
        return found
      } catch (e) {
        this.state.refusal ||= refusal(e)
        throw e
      }
    },
  )

  history = this.useResource(
    async (): Promise<HistoryEntry[]> => {
      const { past, of: id, model } = this.view()
      if (past) return past(id, this.reading.value!)
      return (await sourceOf(this.env)?.history?.(model!, id)) ?? []
    },
    { lazy: true },
  )

  private waits = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private stop: (() => void) | undefined

  override setup(): void {
    if (this.props.address) this.state.tab = new URLSearchParams(location.search).get('tab') ?? ''
  }
  override mounted(): void {
    const { live } = this.view()
    if (live) this.stop = this.env.onLive((topic) => (topic === '*' || topic === live) && void this.again())
  }
  override willUnmount(): void {
    this.stop?.()
    clearTimeout(this.timer)
  }
  override willUpdateProps(next: Props): void {
    if (Object.is(next.of, this.props.of) && next.model === this.props.model && next.meta === this.props.meta) return
    queueMicrotask(() => {
      Object.assign(this.state, { refusal: '', editing: false })
      this.reading.value = undefined
      this.history.value = undefined
      void this.meta.reload()
      void this.again()
    })
  }

  /** The record is read again while the server works on it. */
  override patched(): void {
    const { settling } = this.props as unknown as RecordPageProps
    const { value, loading } = this.reading
    if (!settling || !value || loading || this.timer) return
    if (!settling(value)) {
      this.waits = 0
      return
    }
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.reading.reload()
    }, WAITS[Math.min(this.waits++, WAITS.length - 1)])
  }

  view(): RecordPageProps {
    return this.shown<RecordPageProps>('record')
  }
  by(): string {
    return String(this.props.by ?? 'id')
  }

  /** The record as it was read, or what the page knew of it before. */
  current(): { value: Row | undefined; loading: boolean; error: string } {
    const { value, loading, error } = this.reading
    return { value: value ?? (this.state.refusal ? undefined : (this.props.row as Row | undefined)), loading, error }
  }
  /** For the page it is in: another block saved something. */
  reload(): Promise<void> {
    return this.again()
  }
  async again(): Promise<void> {
    await this.reading.reload()
    if (this.history.value || this.tab() === 'history') await this.history.reload()
  }

  // ---- What is drawn ----

  titleText(): string {
    const { title, label, model } = this.view()
    const record = this.current().value
    return this.filled(title ?? label, record, this.meta.value) || this.localized(this.meta.value?.label) || String(model ?? '')
  }
  status(): string {
    const { status } = this.view()
    const value = status ? valueAt(this.current().value, status) : undefined
    return value === undefined || value === null ? '' : String(value)
  }
  statusLabel(): string | undefined {
    const { status } = this.view()
    return this.choice(this.status(), this.meta.value?.fields.find((f) => f.name === status))
  }
  around(): Record<string, unknown> {
    return { ...(this.props.scope as Record<string, unknown> | undefined), record: this.current().value, reload: () => this.again() }
  }
  /** What a place of the page gets to know. */
  told(): Record<string, unknown> {
    return { record: this.current().value, model: this.meta.value, reload: () => this.again(), show: (tab: string) => this.show(tab) }
  }
  sided(): boolean {
    return this.hasSlot('aside') || Boolean(this.view().aside?.length)
  }

  ownTabs(): PageTab[] {
    return this.seen(this.view().tabs, { record: this.current().value })
  }
  private past(): boolean {
    const { history, past } = this.view()
    return Boolean(past || (history && sourceOf(this.env)?.history))
  }
  tabs(): Tab[] {
    const { facts, after } = this.view()
    const record = this.current().value
    return [
      ...(facts?.length || after?.length || this.hasSlot('default') ? [{ key: 'details', label: this.said('details') }] : []),
      ...this.ownTabs().map((tab) => ({ key: tab.key, label: this.localized(tab.label), count: this.counted(tab.count, record) })),
      ...(this.past() ? [{ key: 'history', label: this.said('history') }] : []),
    ]
  }
  private counted(count: string | undefined, record: Row | undefined): number | string | null {
    const value = this.computed(count, { record })
    return typeof value === 'number' || typeof value === 'string' ? value : null
  }
  tab(): string {
    const tabs = this.tabs()
    return tabs.some((tab) => tab.key === this.state.tab) ? this.state.tab : (tabs[0]?.key ?? 'details')
  }
  show(tab: string): void {
    this.state.tab = tab
    if (tab === 'history' && !this.history.value) void this.history.reload()
    if (!this.props.address) return
    const params = new URLSearchParams(location.search)
    params.set('tab', tab)
    window.history.replaceState(window.history.state, '', `${location.pathname}?${params.toString()}${location.hash}`)
  }

  moments(): (Moment & { entry: HistoryEntry })[] {
    return (this.history.value ?? []).map((entry, index) => ({
      key: entry.key ?? String(index),
      title: this.localized(entry.title),
      meta: [entry.at ? formatMoment(entry.at, this.env.locale) : '', entry.by].filter(Boolean).join(' · '),
      icon: entry.icon,
      tone: entry.tone,
      status: entry.status,
      entry,
    }))
  }

  // ---- What is changed ----

  /** Something was done to it: deleted, it is left; else it is read again. */
  done(detail: { action: PageAction; asked: Asked }): void {
    this.trigger('done', detail)
    const { back } = this.view()
    if (!detail.action.remove) return void this.again()
    if (this.props.close || this.props.bare) this.trigger('close')
    else if (back && !detail.action.to) this.go(back)
  }

  private fields(): PageField[] {
    return (this.view().edit ?? []).map((field) => completed(field, this.meta.value))
  }
  edits(): boolean {
    return Boolean(this.fields().length && this.may('update', this.meta.value))
  }
  edit(): void {
    const record = this.current().value ?? {}
    // A secret is not read back: it is typed again, or left as it is.
    const values = Object.fromEntries(this.fields().flatMap((f) => (f.sensitive ? [] : [[f.name, record[f.name]]])))
    this.saving.error = ''
    Object.assign(this.state, { editing: true, values, errors: {} })
  }
  leave(): void {
    if (!this.saving.busy) this.state.editing = false
  }
  fill({ name, values }: { name: string; values: Row }): void {
    this.state.values = values
    this.state.errors = { ...this.state.errors, [name]: '' }
  }
  /** What was changed, and that alone: what another person changed meanwhile stays. */
  private changes(): Row {
    const record = this.current().value ?? {}
    const answers = answersOf(this, this.fields(), this.state.values, this.meta.value)
    return Object.fromEntries(Object.entries(answers).filter(([name, value]) => !same(value, record[name])))
  }
  changedCount(): number {
    return this.state.editing ? Object.keys(this.changes()).length : 0
  }
  saving = this.useAction(
    async () => {
      const record = this.current().value ?? {}
      const changes = this.changes()
      const wrong = problemsOf(
        this,
        this.fields().filter((f) => !f.sensitive || f.name in changes),
        this.state.values,
        this.meta.value,
      )
      this.state.errors = wrong
      if (Object.keys(wrong).length) throw new Unfinished(this.said('failed-check'))
      const act = this.props.act as Act | undefined
      const { model, of: id, load } = this.view()
      const source = model ? this.writer('update', Boolean(load)) : undefined
      try {
        if (source) await source.update(model!, id ?? record[this.by()], changes)
        else if (act) await act({ key: 'edit', label: {} }, { record, values: changes })
        else throw new Error('nothing saves: give act, or a data source that updates')
      } catch (e) {
        this.state.errors = refusedFields(e)
        throw e
      }
      this.state.editing = false
      this.trigger('done', { action: { key: 'edit', label: {} }, asked: { record, values: changes } })
      await this.again()
      this.env.notify(this.said('saved'))
    },
    { inline: true },
  )
}

/** Whether two values are the same answer: nothing typed and nothing known are. */
export const same = (a: unknown, b: unknown): boolean => {
  const none = (value: unknown) => value === undefined || value === null || value === ''
  return Object.is(a, b) || (none(a) && none(b)) || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))
}
