import { CircleAlert, CircleCheck, Info, Sparkles, TriangleAlert } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

const ICONS: Record<string, string> = { success: 'circle-check', warning: 'triangle-alert', danger: 'circle-alert', ai: 'sparkles' }
const tone = (name: string, color: string) => `
.vk-alert--${name} { background: var(--vk-color-${color}-soft); border-color: color-mix(in srgb, var(--vk-color-${color}) 30%, var(--vk-color-surface)); }
.vk-alert--${name} > vk-icon { color: var(--vk-color-${color}); }`

/** Something the person has to know, where it matters. A failure is said at once by a screen reader. */
export class Alert extends KitComponent {
  static override piece = 'alert'
  static override template = 'kit.Alert'
  static override uses = [Icon]
  static override icons = { 'circle-alert': CircleAlert, 'circle-check': CircleCheck, info: Info, sparkles: Sparkles, 'triangle-alert': TriangleAlert }
  static override xml = `
  <t t-name="kit.Alert">
    <div t-att-class="names('alert', props.tone || 'info')" t-att-role="props.tone === 'danger' ? 'alert' : 'status'">
      <vk-icon name="props.icon || iconOf(props.tone)"/>
      <div>
        <p class="vk-alert__title" t-if="props.title" t-esc="props.title"/>
        <t t-slot="default"><t t-esc="props.text"/></t>
      </div>
      <div class="vk-row" t-if="hasSlot('actions')"><t t-slot="actions"/></div>
    </div>
  </t>`
  static override css = `
vk-alert { display: block; }
.vk-alert { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--vk-radius); border: 1px solid var(--vk-color-border); background: var(--vk-color-faint); color: var(--vk-color-text); font-size: var(--vk-font-size); line-height: 1.5; --vk-icon-size: 17px; }
.vk-alert > vk-icon { margin-top: 2px; }
.vk-alert__title { font-weight: 600; margin: 0 0 2px; }
.vk-alert > div { min-width: 0; flex: 1 1 min(12rem, calc(100% - 40px)); overflow-wrap: anywhere; }
.vk-alert > .vk-row { flex: none; max-width: 100%; }${tone('info', 'info')}${tone('success', 'success')}${tone('warning', 'warning')}${tone('danger', 'danger')}${tone('ai', 'accent')}
`

  iconOf(tone: unknown): string {
    return ICONS[String(tone)] ?? 'info'
  }
}
