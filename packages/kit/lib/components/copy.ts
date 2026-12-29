import { Check, Copy as Sheets } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Button } from './button.ts'

/** A value with the button that copies it: a number, a link, a key. */
export class Copy extends KitComponent {
  static override piece = 'copy'
  static override template = 'kit.Copy'
  static override uses = [Button]
  static override icons = { check: Check, copy: Sheets }
  static override xml = `
  <t t-name="kit.Copy">
    <span class="vk-copy">
      <span t-att-class="props.mono === false ? 'vk-copy__value' : 'vk-copy__value vk-mono'" t-esc="props.value"/>
      <vk-button variant="'ghost'" size="'sm'" icon="state.done ? 'check' : 'copy'" label="said('copy') + ' ' + (props.label || props.value)" t-on-click="copy"/>
      <span class="vk-sr" role="status" t-esc="state.done ? said('copied') : ''"/>
    </span>
  </t>`
  static override css = `
vk-copy { display: inline-flex; max-width: 100%; }
.vk-copy { position: relative; display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: var(--vk-font-size); }
.vk-copy__value { min-width: 0; overflow-wrap: anywhere; }
`

  state = this.useState({ done: false })
  private timer: ReturnType<typeof setTimeout> | undefined

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(String(this.props.value ?? ''))
    } catch {
      this.env.notify(this.said('cannot-copy'))
      return
    }
    this.state.done = true
    clearTimeout(this.timer)
    this.timer = setTimeout(() => (this.state.done = false), 1500)
  }

  override willUnmount(): void {
    clearTimeout(this.timer)
  }
}
