import type { ModelMeta, PageField, PageSection, Row, SettingsBlock } from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Card, Empty, Skeleton } from '@streamline-pulse/viewkrafter-kit'
import { RequestError } from '@streamline-pulse/viewkrafter-templates'
import { guard, PagePart, recordOf, refusal, refusedFields, sourceOf, Unfinished } from '../base.ts'
import type { Act } from './actions.ts'
import { completed, Fields, problemsOf, type Origin } from './fields.ts'
import { PageHead } from './head.ts'
import { same } from './record-page.ts'

/** What a settings page loads. */
export interface Settings {
  /** The values set here; `null` or nothing where another gives it. */
  values: Row
  /** Who else gives a value, by field. */
  origins?: Record<string, Origin>
  /** The secrets that are set: their value never comes. */
  stored?: string[]
}

/** What a settings page takes: a `settings` block, and what only code can give. */
export type SettingsPageProps = Omit<SettingsBlock, 'kind' | 'key' | 'model'> & {
  name?: string
  description?: unknown
  model?: string
  meta?: ModelMeta
  /** The key of the record that holds them; the only one there is without it. */
  of?: unknown
  /** Loads the settings, instead of the data source of the host. */
  load?: () => Promise<Settings>
  act?: Act
  back?: string
  inside?: boolean
}

/**
 * A page of settings, part by part. Only what was changed is saved, all at once; a value another
 * gives, the group for a company, says so, and can be taken back.
 */
export class SettingsPage extends PagePart {
  static override piece = 'settings-page'
  static override template = 'pages.SettingsPage'
  static override uses = [Alert, Button, Card, Empty, Fields, PageHead, Skeleton]
  static override xml = `
  <t t-name="pages.SettingsPage">
    <t t-set="view" t-value="view()"/>
    <section class="vk-settings-page">
      <vk-page-head back="!!view.back" title="localized(view.label)" description="localized(view.description)" inside="props.inside" t-on-back="() => go(view.back)">
        <t t-set-slot="actions"><t t-slot="actions" t-props="told()"/></t>
      </vk-page-head>
      <vk-empty t-if="state.refusal" title="said(state.refusal === 'denied' ? 'denied' : 'not-found')" description="said(state.refusal === 'denied' ? 'denied-hint' : 'not-found-hint')"/>
      <vk-skeleton t-elif="!settings.value &amp;&amp; !settings.error" lines="6"/>
      <vk-alert t-elif="!settings.value" tone="'danger'" text="settings.error"><t t-set-slot="actions"><vk-button variant="'outline'" size="'sm'" text="said('retry')" loading="settings.loading" t-on-click="() => settings.reload()"/></t></vk-alert>
      <div t-else="" class="vk-settings-page__body">
        <nav t-if="sections().length &gt; 2" class="vk-settings-page__index" t-att-aria-label="said('sections')">
          <button t-foreach="sections()" t-as="section" t-key="section.key" type="button" t-att-aria-current="section.key === state.at ? 'true' : null" t-on-click="() => show(section.key)" t-esc="localized(section.label)"/>
        </nav>
        <form class="vk-settings-page__parts" t-on-submit.prevent.stop="() => count() &amp;&amp; saving.run()">
          <t t-slot="before" t-props="told()"/>
          <vk-card t-foreach="sections()" t-as="section" t-key="section.key" t-att-data-section="section.key">
            <t t-set-slot="header"><div><h2 class="vk-settings-page__title" t-esc="localized(section.label)"/><p t-if="section.description" class="vk-settings-page__text" t-esc="localized(section.description)"/></div></t>
            <div class="vk-stack">
              <vk-fields fields="section.fields" model="meta.value" values="values()" errors="state.errors" origins="settings.value.origins" stored="settings.value.stored" disabled="!editable()" scope="props.scope" may="props.may" t-on-change="(ev) => fill(ev.detail)"/>
              <t t-slot="section" t-props="{ section: section, values: values(), set: (name, value) => put(name, value) }"/>
            </div>
          </vk-card>
          <t t-slot="after" t-props="told()"/>
          <button type="submit" hidden="hidden" tabindex="-1" aria-hidden="true"/>
        </form>
      </div>
      <footer t-if="count() || saving.error" class="vk-settings-page__foot">
        <vk-alert t-if="saving.error" tone="'danger'" text="saving.error"/>
        <div class="vk-row">
          <span role="status" t-esc="said('unsaved', { n: count() })"/>
          <vk-button variant="'ghost'" text="said('cancel')" disabled="saving.busy" data-undo="" t-on-click="undo"/>
          <vk-button text="said('save')" loading="saving.busy" disabled="!count()" data-save="" t-on-click="() => saving.run()"/>
        </div>
      </footer>
    </section>
  </t>`
  static override css = `
vk-settings-page { display: block; height: 100%; min-height: 0; min-width: 0; container-type: inline-size; }
.vk-settings-page { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--vk-color-text); }
.vk-settings-page > :not(.vk-settings-page__body) { flex: none; }
/* The parts scroll; the title, the index and what saves stay. */
.vk-settings-page__body { flex: 1 1 auto; min-height: 0; overflow: auto; }
.vk-settings-page__parts { display: grid; gap: 16px; max-width: 52rem; padding-bottom: 16px; }
.vk-settings-page__title { margin: 0; font-size: 1rem; font-weight: 650; }
.vk-settings-page__text { margin: 2px 0 0; font-size: var(--vk-font-size-sm); line-height: 1.5; color: var(--vk-color-muted); font-weight: 400; }
.vk-settings-page__index { display: flex; gap: 4px; overflow-x: auto; padding-bottom: 10px; position: sticky; top: 0; z-index: 1; background: var(--vk-color-surface); }
.vk-settings-page__index button { font: inherit; font-size: var(--vk-font-size); flex: none; padding: 7px 10px; border: 0; border-radius: var(--vk-radius); background: none; color: var(--vk-color-muted); text-align: left; cursor: pointer; }
.vk-settings-page__index button:hover { background: var(--vk-color-hover); }
.vk-settings-page__index button[aria-current] { background: var(--vk-color-selected); color: var(--vk-color-text); font-weight: 600; }
.vk-settings-page__index button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-settings-page__foot { display: grid; gap: 8px; padding-top: 12px; border-top: 1px solid var(--vk-color-border); }
.vk-settings-page__foot > .vk-row { justify-content: flex-end; font-size: var(--vk-font-size); }
.vk-settings-page__foot span[role] { margin-right: auto; color: var(--vk-color-muted); }
@container (min-width: 52rem) {
  .vk-settings-page__body:has(> .vk-settings-page__index) { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: 28px; overflow: hidden; }
  .vk-settings-page__body:has(> .vk-settings-page__index) > * { min-height: 0; overflow: auto; }
  .vk-settings-page__index { flex-direction: column; align-items: stretch; position: static; }
}
`

  state = this.useState({
    at: '',
    /** What was changed and is not saved. */
    changed: {} as Row,
    errors: {} as Record<string, string>,
    refusal: '' as ReturnType<typeof refusal>,
  })

  meta = this.useResource(async (): Promise<ModelMeta> => {
    const { meta, model = '' } = this.view()
    if (meta) return meta
    const source = this.props.load ? undefined : sourceOf(this.env)
    return source && model ? source.meta(model) : { model, fields: [] }
  })

  settings = this.useResource(async (): Promise<Settings> => {
    const { load, model, of: id } = this.view()
    try {
      const source = sourceOf(this.env)
      const loaded = load ? await load() : undefined
      const record = !load && source && model ? (id === undefined ? (await source.query({ source: model, limit: 1 })).items[0] : await recordOf(source, model, id)) : undefined
      const settings = loaded ?? (record && { values: record })
      this.state.refusal = settings ? '' : 'missing'
      if (!settings) throw new Unfinished(this.said('not-found'))
      return settings
    } catch (e) {
      this.state.refusal ||= refusal(e)
      throw e
    }
  })

  private unguard: (() => void) | undefined
  override mounted(): void {
    this.unguard = guard(() => this.count() > 0)
  }
  override willUnmount(): void {
    this.unguard?.()
  }

  view(): SettingsPageProps {
    return this.shown<SettingsPageProps>('settings')
  }
  sections(): PageSection[] {
    return this.seen(this.view().sections, { values: this.values() })
  }
  told(): Record<string, unknown> {
    return { values: this.values(), changed: this.count(), reload: () => this.settings.reload(), set: (name: string, value: unknown) => this.put(name, value) }
  }
  /** Whether the person may change something here. */
  editable(): boolean {
    return this.may('update', this.meta.value)
  }
  values(): Row {
    return { ...this.settings.value?.values, ...this.state.changed }
  }
  count(): number {
    return Object.keys(this.state.changed).length
  }

  show(key: string): void {
    this.state.at = key
    Array.from(this.querySelectorAll<HTMLElement>('[data-section]')).find((part) => part.dataset.section === key)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }

  fill({ name, value }: { name: string; value: unknown }): void {
    this.put(name, value)
  }
  /** What comes back to what it was is no change. */
  put(name: string, value: unknown): void {
    const before = this.settings.value?.values[name]
    const { [name]: _, ...others } = this.state.changed
    this.state.changed = same(before, value) ? others : { ...others, [name]: value }
    this.state.errors = { ...this.state.errors, [name]: '' }
  }
  undo(): void {
    this.saving.error = ''
    Object.assign(this.state, { changed: {}, errors: {} })
  }

  private fields(): PageField[] {
    return this.sections().flatMap((s) => s.fields.map((f) => completed(f, this.meta.value)))
  }

  saving = this.useAction(
    async () => {
      const { origins = {}, stored = [] } = this.settings.value ?? { values: {} }
      const { changed } = this.state
      if (!this.count()) return
      // Given by another, or kept secret: it is not missing.
      const given = (f: PageField) => origins[f.name] !== undefined || (f.sensitive && stored.includes(f.name) && !(f.name in changed))
      const wrong = problemsOf(this, this.fields().map((f) => (given(f) ? { ...f, required: false } : f)), this.values(), this.meta.value)
      this.state.errors = wrong
      const first = this.sections().find((s) => s.fields.some((f) => wrong[f.name]))
      if (first) {
        this.show(first.key)
        throw new Unfinished(this.said('failed-check'))
      }
      const { act, of: id, model, load } = this.view()
      const source = model ? this.writer('update', Boolean(load)) : undefined
      try {
        if (source) await source.update(model!, id ?? this.settings.value?.values.id, changed)
        else if (act) await act({ key: 'save', label: {} }, { record: this.settings.value?.values, values: changed })
        else throw new Error('nothing saves: give act, or a data source that updates')
      } catch (e) {
        if (e instanceof RequestError) this.state.errors = refusedFields(e)
        throw e
      }
      // What was typed while it was saved is still to save.
      this.state.changed = Object.fromEntries(Object.entries(this.state.changed).filter(([name, value]) => !same(value, changed[name])))
      this.trigger('done', changed)
      await this.settings.reload()
      this.env.notify(this.said('saved'))
    },
    { inline: true },
  )
}
