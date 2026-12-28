import type { Action } from '@streamline-pulse/viewkrafter-templates'
import { Plus } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Alert } from './alert.ts'
import { Button } from './button.ts'
import { Dialog } from './dialog.ts'

/** Fields that do something else than hold a text when Enter is typed. */
const NOT_TYPED = ['button', 'submit', 'reset', 'file', 'image']

/**
 * How a page creates: its main button. With `href`, it opens the page of a long creation; else a
 * window holds the few fields of a short one, and closes once `action` succeeded. With `open`, the
 * page opens it itself and hears `done` and `cancel`; `button="false"` then leaves the button out.
 */
export class Create extends KitComponent {
  static override piece = 'create'
  static override template = 'kit.Create'
  static override uses = [Button, Dialog, Alert]
  static override icons = { plus: Plus }
  static override xml = `
  <t t-name="kit.Create">
    <vk-button t-if="props.href" href="props.href" variant="props.variant" size="props.size" icon="props.icon || 'plus'" text="props.text" data-create-open=""/>
    <t t-else="">
      <vk-button t-if="props.button !== false" variant="props.variant" size="props.size" icon="props.icon || 'plus'" text="props.text" t-on-click="show" data-create-open=""/>
      <vk-dialog open="isOpen()" title="props.title || props.text" description="props.description" width="props.width" t-on-close="hide">
        <form class="vk-stack" t-on-submit.prevent.stop="submit" t-on-keydown="key" t-on-cancel.stop="() => null" data-create-form="">
          <vk-alert t-if="error()" tone="'danger'" text="error()" data-create-error=""/>
          <t t-slot="default"/>
        </form>
        <t t-set-slot="footer">
          <vk-button variant="'ghost'" text="said('cancel')" t-on-click="hide" data-create-cancel=""/>
          <vk-button icon="props.submitIcon" text="props.submit || said('create')" disabled="props.disabled" loading="busy()" t-on-click="submit" data-create-submit=""/>
        </t>
      </vk-dialog>
    </t>
  </t>`
  static override css = `
vk-create { display: inline-flex; }
`

  state = this.useState({ open: false })

  private action(): Action | undefined {
    return this.props.action as Action | undefined
  }

  isOpen(): boolean {
    return this.props.open === undefined ? this.state.open : Boolean(this.props.open)
  }
  busy(): boolean {
    return Boolean(this.action()?.busy)
  }
  error(): string {
    return this.action()?.error ?? ''
  }

  show(): void {
    const action = this.action()
    if (action) action.error = ''
    this.state.open = true
    this.trigger('open')
  }

  hide(): void {
    this.state.open = false
    this.trigger('cancel')
  }

  async submit(): Promise<void> {
    const action = this.action()
    if (this.props.disabled || !action || action.busy) return
    const result = await action.run(...((this.props.args as unknown[] | undefined) ?? []))
    if (action.error) return
    this.state.open = false
    this.trigger('done', result)
  }

  /** Enter in a one-line field creates, as in a form. */
  key(event: KeyboardEvent): void {
    const field = event.target as HTMLInputElement
    if (event.key !== 'Enter' || event.isComposing || field.tagName !== 'INPUT' || NOT_TYPED.includes(field.type)) return
    event.preventDefault()
    void this.submit()
  }
}
