import type { PageBlock, PageSpec } from '@streamline-pulse/viewkrafter-core'
import { Alert, Empty } from '@streamline-pulse/viewkrafter-kit'
import { prefixed } from '@streamline-pulse/viewkrafter-templates'
import { onSaved, PagePart } from '../base.ts'
import { checkPage, pageOf, pageWith } from '../registry.ts'
import { Actions } from './actions.ts'
import { PageHead } from './head.ts'

/** What reads its records again when asked: the views, the pages, an element of the application. */
type Reads = Element & { reload?: () => unknown }

/** The blocks that fill the page by themselves, and scroll inside. */
const WHOLE = ['list', 'record', 'steps', 'settings']

/**
 * A whole page written in JSON: `page`, or the `name` of one the application added. `params` are
 * those of its address. A page that does not hold is not drawn: the console says what is wrong.
 */
export class Page extends PagePart {
  static override piece = 'page'
  static override template = 'pages.Page'
  static override uses = [Actions, Alert, Empty, PageHead]
  static override xml = `
  <t t-name="pages.Page">
    <t t-set="page" t-value="page()"/>
    <vk-alert t-if="!page" tone="'danger'" text="said('missing-page')"/>
    <vk-empty t-elif="!may(page.needs)" title="said('denied')" description="said('denied-hint')"/>
    <div t-else="" class="vk-page" t-att-data-whole="whole(page) ? '' : null">
      <vk-page-head t-if="props.titled !== false &amp;&amp; (page.label || page.description || page.actions)" title="localized(page.label)" description="localized(page.description)">
        <t t-set-slot="actions"><vk-actions t-if="page.actions" actions="page.actions" scope="around()" act="props.act" may="props.may" t-on-action="(ev) => trigger('action', ev.detail)" t-on-done="(ev) => trigger('done', ev.detail)"/></t>
      </vk-page-head>
      <div class="vk-page__body" t-att-data-aside="page.aside &amp;&amp; page.aside.length ? '' : null">
        <vk-blocks class="vk-page__main" blocks="page.blocks" inside="Boolean(page.label &amp;&amp; props.titled !== false)" scope="around()" may="props.may" act="props.act" t-on-action="(ev) => trigger('action', ev.detail)" t-on-done="(ev) => trigger('done', ev.detail)" t-on-open="(ev) => trigger('open', ev.detail)"/>
        <aside t-if="page.aside &amp;&amp; page.aside.length" class="vk-page__aside"><vk-blocks blocks="page.aside" scope="around()" may="props.may" act="props.act" t-on-action="(ev) => trigger('action', ev.detail)"/></aside>
      </div>
    </div>
  </t>`
  static override css = `
vk-page { display: block; height: 100%; min-height: 0; min-width: 0; container-type: inline-size; }
.vk-page { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--vk-color-text); }
.vk-page > vk-page-head { flex: none; }
/* The blocks scroll under the title; a list or a record alone fills the page, and scrolls inside. */
.vk-page__body { flex: 1 1 auto; min-height: 0; overflow: auto; }
.vk-page__aside { min-width: 0; margin-top: 24px; }
.vk-page[data-whole] > .vk-page__body { overflow: hidden; }
.vk-page[data-whole] .vk-page__main, .vk-page[data-whole] .vk-page__main > .vk-blocks, .vk-page[data-whole] .vk-page__main > .vk-blocks > .vk-block { height: 100%; min-height: 0; }
.vk-page[data-whole] .vk-page__main > .vk-blocks { grid-template-rows: minmax(0, 1fr); }
@container (min-width: 56rem) {
  .vk-page__body[data-aside] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem); gap: 32px; overflow: hidden; }
  .vk-page__body[data-aside] > * { min-height: 0; overflow: auto; margin-top: 0; }
}
`

  private told = new WeakSet<object>()
  private right = new WeakSet<object>()

  private stop = () => {}
  private saved: Set<Element | undefined> | undefined

  /** What one block saves, the others may show: each reads again, once, but who saved it, which does so itself. */
  override mounted(): void {
    const hear = (by?: Element) => {
      if (!this.saved) setTimeout(() => this.readAgain())
      ;(this.saved ??= new Set()).add(by)
    }
    const stop = onSaved(hear)
    // What the application saves itself, by `act`: `done` is heard first where it comes from, then again on its way up.
    let heard = false
    const done = (event: Event) => {
      if (heard || event.target === this) return
      heard = true
      queueMicrotask(() => (heard = false))
      hear(event.target as Element)
    }
    this.addEventListener('done', done, true)
    this.stop = () => {
      stop()
      this.removeEventListener('done', done, true)
    }
  }
  override willUnmount(): void {
    this.stop()
  }
  private readAgain(): void {
    const by = new Set(Array.from(this.saved ?? [], (from) => this.reader(from)))
    this.saved = undefined
    if (!this.isConnected) return
    for (const element of Array.from<Reads>(this.querySelectorAll('.vk-block *'))) if (typeof element.reload === 'function' && !by.has(element)) void element.reload()
  }
  /** The part of the page that reads again by itself what `from` saved. A form among blocks has none. */
  private reader(from: Element | undefined): Element | undefined {
    if (!from || from.matches(prefixed('blocks'))) return undefined
    for (let at: Reads | null = from; at && at !== this; at = at.parentElement) if (typeof at.reload === 'function') return at
    return undefined
  }

  /** The page with the changes of the other parts, once checked; nothing when it does not hold. */
  page(): PageSpec | undefined {
    const given = this.props.page as PageSpec | undefined
    const spec = given ? pageWith(given) : pageOf(String(this.props.name ?? ''))
    if (!spec) return undefined
    if (this.right.has(spec)) return spec
    const checked = checkPage(spec)
    if (checked.ok) {
      this.right.add(spec)
      return spec
    }
    if (!this.told.has(spec)) for (const error of checked.errors) console.error(`[viewkrafter] page ${spec.name ?? ''} ${error.path}: ${error.message}`)
    this.told.add(spec)
    return undefined
  }
  whole(page: PageSpec): boolean {
    const shown = this.seen(page.blocks as PageBlock[])
    return shown.length === 1 && WHOLE.includes(shown[0].kind) && !page.aside?.length
  }
  around(): Record<string, unknown> {
    return { ...(this.props.scope as Record<string, unknown> | undefined), params: (this.props.params as Record<string, unknown> | undefined) ?? {} }
  }
}

