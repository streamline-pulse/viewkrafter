import type { ModelMeta, PageAction, Row } from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Dialog } from '@streamline-pulse/viewkrafter-kit'
import { addressOf, PagePart, refusedFields } from '../base.ts'
import { answersOf, Fields, problemsOf } from './fields.ts'

/** What the application is told of an action, and does when the page does not do it by itself. */
export interface Asked {
  record?: Row
  /** What the person filled in the window of the action. */
  values: Row
  /** The keys of the records ticked, when it is done to several. */
  keys?: string[]
  /** It is done to every record under the search and the filters. */
  every?: boolean
  /** What was sought, then: the search, the filters. */
  sought?: Record<string, unknown>
}
export type Act = (action: PageAction, asked: Asked) => unknown

/**
 * What can be done, as buttons: those the person may see. One that cannot be used says why. It asks
 * first when the action says so, then goes somewhere, sets values or deletes through the data source of
 * the host, or tells the application: `act` is called, else `action` is sent. `done` comes once it succeeded.
 */
export class Actions extends PagePart {
  static override piece = 'actions'
  static override template = 'pages.Actions'
  static override uses = [Button, Dialog, Alert, Fields]
  static override xml = `
  <t t-name="pages.Actions">
    <div t-if="props.hidden !== true &amp;&amp; shownActions().length" class="vk-actions-row">
      <vk-button t-foreach="shownActions()" t-as="action" t-key="action.key" t-att-data-action="action.key" variant="look(action, action_index)" size="props.size" icon="action.icon" text="localized(action.label)" disabled="stopped(action)" loading="state.busy === action.key" t-on-click="() => start(action)"/>
    </div>
    <t t-if="props.hidden !== true"><p t-foreach="reasons()" t-as="reason" t-key="reason" class="vk-actions-why" t-esc="reason"/></t>
    <vk-dialog open="!!state.asking" title="question()" description="explanation()" t-on-close="leave">
      <form class="vk-stack" t-on-submit.prevent.stop="() => send()" data-action-form="">
        <vk-alert t-if="state.error" tone="'danger'" text="state.error"/>
        <vk-fields focus-first="true" fields="state.asking ? state.asking.ask : []" values="state.values" errors="state.errors" record="state.asked.record" scope="props.scope" may="props.may" t-on-change="(ev) => fill(ev.detail)"/>
        <button type="submit" hidden="hidden" tabindex="-1" aria-hidden="true"/>
      </form>
      <t t-set-slot="footer">
        <vk-button variant="'ghost'" text="said('cancel')" t-on-click="leave"/>
        <vk-button variant="state.asking &amp;&amp; state.asking.tone === 'danger' ? 'danger' : 'primary'" text="state.asking ? localized(state.asking.label) : ''" loading="!!state.busy" disabled="lacks()" data-action-send="" t-on-click="() => send()"/>
      </t>
    </vk-dialog>
  </t>`
  static override css = `
vk-actions { display: block; min-width: 0; }
.vk-actions-row { display: flex; flex-wrap: wrap; gap: 8px; }
.vk-actions-why { margin: 6px 0 0; font-size: var(--vk-font-size-sm); line-height: 1.45; color: var(--vk-color-muted); }
`

  state = this.useState({
    busy: '',
    asking: null as PageAction | null,
    asked: { values: {} } as Asked,
    values: {} as Row,
    errors: {} as Record<string, string>,
    error: '',
  })

  private record(): Row | undefined {
    return this.props.record as Row | undefined
  }

  shownActions(): PageAction[] {
    return this.offered(this.record())
  }
  /** What the person may do to this record: to change or delete it, the right of the model is asked when the action names none. */
  offered(record?: Row): PageAction[] {
    const model = this.props.model as ModelMeta | undefined
    const own = (this.props.actions as PageAction[] | undefined) ?? []
    return this.seen(own, { record }).filter((a) => a.needs || !model || (!a.set && !a.remove) || this.may(a.remove ? 'delete' : 'update', model))
  }
  stopped(action: PageAction, record = this.record()): boolean {
    return action.blocked !== undefined && this.holds(action.blocked, { record }, true)
  }
  /** Why what shows cannot be used, each reason once. */
  reasons(): string[] {
    return [...new Set(this.shownActions().filter((a) => this.stopped(a)).map((a) => this.localized(a.why) || this.said('blocked')))]
  }
  look(action: PageAction, index: number): string {
    if (action.tone === 'danger') return 'outline'
    return action.tone === 'primary' || (this.props.first === true && index === 0) ? 'primary' : 'outline'
  }

  question(): string {
    const { asking, asked } = this.state
    return asking ? this.filled(asking.confirm ?? asking.label, asked.record) : ''
  }
  explanation(): string {
    const { asking, asked } = this.state
    return asking?.explain ? this.filled(asking.explain, asked.record) : ''
  }

  /** Begins an action: also called for the menu of a row, or for several records. */
  async start(action: PageAction, asked: Partial<Asked> = {}): Promise<void> {
    if (this.state.busy) return
    if (this.stopped(action, asked.record)) return this.env.notify(this.localized(action.why) || this.said('blocked'))
    const about: Asked = { record: this.record(), values: {}, ...(this.props.asked as Partial<Asked> | undefined), ...asked }
    if (action.ask?.length) {
      Object.assign(this.state, { asking: action, asked: about, values: {}, errors: {}, error: '' })
      return
    }
    if (action.confirm || action.explain) {
      const yes = await this.env.confirm({
        title: this.filled(action.confirm ?? action.label, about.record),
        text: this.filled(action.explain, about.record),
        confirm: this.localized(action.label),
        tone: action.tone === 'danger' || action.remove ? 'danger' : 'primary',
      })
      if (!yes) return
    }
    await this.perform(action, about, (e) => this.env.notify(this.failure(e)))
  }

  fill({ name, values }: { name: string; values: Row }): void {
    this.state.values = values
    this.state.errors = { ...this.state.errors, [name]: '' }
  }
  /** What must be filled is not yet. */
  lacks(): boolean {
    const { asking, values } = this.state
    return Boolean(asking && Object.keys(problemsOf(this, (asking.ask ?? []).filter((f) => f.required), values)).length)
  }
  async send(): Promise<void> {
    const { asking, asked, values } = this.state
    if (!asking || this.state.busy) return
    this.state.errors = problemsOf(this, asking.ask ?? [], values)
    if (Object.keys(this.state.errors).length) return
    this.state.error = ''
    const done = await this.perform(asking, { ...asked, values: answersOf(this, asking.ask ?? [], values) }, (e) => {
      this.state.errors = refusedFields(e)
      this.state.error = this.failure(e)
    })
    if (done) this.state.asking = null
  }
  leave(): void {
    if (!this.state.busy) this.state.asking = null
  }

  private async perform(action: PageAction, asked: Asked, failed: (e: unknown) => void): Promise<boolean> {
    this.state.busy = action.key
    try {
      const result = await this.effect(action, asked)
      if (action.done) this.env.notify(this.filled(action.done, asked.record))
      this.trigger('done', { action, asked, result })
      if (action.to) this.env.navigate(addressOf(action.to, asked.record ?? this.scoped().params))
      return true
    } catch (e) {
      failed(e)
      return false
    } finally {
      this.state.busy = ''
    }
  }

  private async effect(action: PageAction, asked: Asked): Promise<unknown> {
    const model = this.props.model as ModelMeta | undefined
    const by = String(this.props.by ?? 'id')
    const ids = asked.keys ?? (asked.record ? [asked.record[by]] : [])
    const own = this.props.own === true || !model || asked.every === true
    const deletes = action.remove ? this.writer('remove', own) : undefined
    const changes = action.set ? this.writer('update', own) : undefined
    if (deletes || changes) {
      for (const id of ids) await (deletes ? deletes.remove(model!.model, id) : changes!.update(model!.model, id, { ...action.set, ...asked.values }))
      return undefined
    }
    const act = this.props.act as Act | undefined
    if (act) return act(action, asked)
    if (!action.to) this.trigger('action', { action, ...asked })
    return undefined
  }
}
