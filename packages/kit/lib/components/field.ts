import { prefixed, withPrefix } from '@streamline-pulse/viewkrafter-templates'
import { KitComponent, ownId } from '../kit.ts'

const CONTROLS = 'input:not([type=hidden]), select, textarea, button.vk-combo__trigger, [contenteditable=true]'

/**
 * The label, the hint and the error of what is typed in its slot. They are tied to the control:
 * a click on the label reaches it, and a screen reader says them with it.
 */
export class Field extends KitComponent {
  static override piece = 'field'
  static override template = 'kit.Field'
  static override xml = `
  <t t-name="kit.Field">
    <div class="vk-field">
      <label class="vk-field__label" t-if="props.label" t-att-id="name + '-label'"><t t-esc="props.label"/><span t-if="props.required" class="vk-field__required" aria-hidden="true"> *</span></label>
      <t t-slot="default"/>
      <span class="vk-field__hint" t-if="props.hint" t-att-id="name + '-hint'" t-esc="props.hint"/>
      <span class="vk-field__error" t-if="props.error" t-att-id="name + '-error'" role="alert" t-esc="props.error"/>
    </div>
  </t>`
  static override css = `
vk-field { display: block; min-width: 0; }
.vk-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.vk-field :is([type=checkbox], [type=radio]) { accent-color: var(--vk-color-primary); }
.vk-field__label { font-size: var(--vk-font-size); font-weight: 600; color: var(--vk-color-text); }
.vk-field__required { color: var(--vk-color-danger-ink); }
.vk-field__hint { font-size: var(--vk-font-size-sm); line-height: 1.45; color: var(--vk-color-muted); }
.vk-field__error { font-size: var(--vk-font-size-sm); line-height: 1.45; color: var(--vk-color-danger-ink); }
`

  readonly name = ownId('field')

  override patched(): void {
    this.link()
  }

  /** Ties the words to the control; what draws its control later asks for it again. */
  link(): void {
    const controls = Array.from(this.querySelectorAll<HTMLInputElement>(withPrefix(CONTROLS))).filter((c) => c.closest(prefixed('field')) === this && !c.closest('[popover]'))
    const box = this.firstElementChild
    const label = box?.querySelector<HTMLLabelElement>(`:scope > .${prefixed('field__label')}`)
    const [first] = controls
    if (!first || !box) return
    // Several boxes to tick are one question: the label names them together, and ticks none.
    const several = controls.length > 1 && (first.type === 'radio' || first.type === 'checkbox')
    const target: Element = several ? box : first
    if (label && several) {
      box.setAttribute('role', 'group')
      box.setAttribute('aria-labelledby', label.id)
      label.removeAttribute('for')
    } else if (label) {
      if (!first.id) first.id = `${this.name}-control`
      label.htmlFor = first.id
    }
    const words = [this.props.error ? `${this.name}-error` : '', this.props.hint ? `${this.name}-hint` : ''].filter(Boolean)
    if (words.length) target.setAttribute('aria-describedby', words.join(' '))
    else if (target.getAttribute('aria-describedby')?.startsWith(this.name)) target.removeAttribute('aria-describedby')
    for (const control of controls) {
      if (this.props.error) control.setAttribute('aria-invalid', 'true')
      else control.removeAttribute('aria-invalid')
      // A box of several is not required by itself.
      if (this.props.required && !several) control.setAttribute('aria-required', 'true')
      else control.removeAttribute('aria-required')
    }
  }
}
