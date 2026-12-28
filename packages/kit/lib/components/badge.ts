import { KitComponent } from '../kit.ts'
import { kitOnly } from '../styles.ts'
import { Icon } from './icon.ts'

const mine = kitOnly('vk-badge > *')

/** A few words that qualify something: a state, a number, a version. */
export class Badge extends KitComponent {
  static override piece = 'badge'
  static override template = 'kit.Badge'
  static override uses = [Icon]
  static override xml = `
  <t t-name="kit.Badge">
    <span t-att-class="names('badge', props.tone || 'neutral')" t-att-title="props.title"><vk-icon t-if="props.icon" name="props.icon"/><t t-esc="props.label"/><t t-slot="default"/></span>
  </t>`
  static override css = `
vk-badge, vk-status { display: inline-flex; max-width: 100%; }
.vk-badge${mine} {
  display: inline-flex; align-items: center; gap: 5px; min-height: 1.5rem; padding: 0 8px; max-width: 100%;
  border-radius: var(--vk-radius-sm); font-size: var(--vk-font-size-sm); font-weight: 600; line-height: 1.2; white-space: nowrap;
  background: var(--vk-color-subtle); color: var(--vk-color-text); border: 1px solid transparent;
  --vk-icon-size: 13px;
}
.vk-badge--primary { background: var(--vk-color-accent-soft); }
.vk-badge--success { background: var(--vk-color-success-soft); color: var(--vk-color-success-ink); }
.vk-badge--warning { background: var(--vk-color-warning-soft); color: var(--vk-color-warning-ink); }
.vk-badge--danger { background: var(--vk-color-danger-soft); color: var(--vk-color-danger-ink); }
.vk-badge--info { background: var(--vk-color-info-soft); color: var(--vk-color-info-ink); }
.vk-badge--outline { background: transparent; border-color: var(--vk-color-border-strong); color: var(--vk-color-muted); }
`
}
