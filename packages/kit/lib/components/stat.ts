import { Circle } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

/** One figure and what it counts. */
export class Stat extends KitComponent {
  static override piece = 'stat'
  static override template = 'kit.Stat'
  static override uses = [Icon]
  static override icons = { circle: Circle }
  static override xml = `
  <t t-name="kit.Stat">
    <div t-att-class="names('stat', props.tone || 'neutral')">
      <div class="vk-stat__icon" t-if="props.icon"><vk-icon name="props.icon"/></div>
      <div>
        <div class="vk-stat__label" t-esc="props.label"/>
        <div class="vk-stat__value" t-esc="props.value"/>
      </div>
    </div>
  </t>`
  static override css = `
vk-stat { display: block; min-width: 0; }
.vk-stat { display: flex; flex-direction: row-reverse; justify-content: space-between; gap: 12px; align-items: flex-start; height: 100%; padding: 14px 16px; border-radius: var(--vk-radius); border: 1px solid var(--vk-color-border); background: var(--vk-color-surface); color: var(--vk-color-text); }
.vk-stat__icon { display: grid; color: var(--vk-color-muted); --vk-icon-size: 18px; }
.vk-stat__label { font-size: var(--vk-font-size); color: var(--vk-color-muted); }
.vk-stat__value { margin-top: 2px; font-size: 1.75rem; font-weight: 650; line-height: 1.15; letter-spacing: -0.015em; font-variant-numeric: tabular-nums; }
.vk-stat--primary .vk-stat__icon { color: var(--vk-color-accent); }
.vk-stat--success .vk-stat__icon { color: var(--vk-color-success); }
.vk-stat--warning .vk-stat__icon { color: var(--vk-color-warning); }
.vk-stat--danger .vk-stat__icon { color: var(--vk-color-danger); }
.vk-stat--info .vk-stat__icon { color: var(--vk-color-info); }
`
}
