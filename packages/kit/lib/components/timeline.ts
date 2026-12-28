import { Circle } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'
import { Status } from './status.ts'

export interface Moment {
  key?: string
  title: string
  /** When, by whom. */
  meta?: string
  icon?: string
  tone?: string
  status?: string
  /** The kind of record its status is one of. */
  kind?: string
}

const dot = (tone: string, color: string) => `
.vk-timeline__dot--${tone} { background: var(--vk-color-${color}-soft); color: var(--vk-color-${color === 'accent' ? 'text' : `${color}-ink`}); }`

/** What happened, in order. */
export class Timeline extends KitComponent {
  static override piece = 'timeline'
  static override template = 'kit.Timeline'
  static override uses = [Icon, Status]
  static override icons = { circle: Circle }
  static override xml = `
  <t t-name="kit.Timeline">
    <ol class="vk-timeline" t-att-aria-label="props.label">
      <li class="vk-timeline__item" t-foreach="props.items || []" t-as="item" t-key="item.key || item_index">
        <span t-attf-class="vk-timeline__dot vk-timeline__dot--{{item.tone || 'neutral'}}"><vk-icon name="item.icon || 'circle'"/></span>
        <div class="vk-grow">
          <div class="vk-timeline__title"><t t-esc="item.title"/><vk-status t-if="item.status" value="item.status" kind="item.kind"/></div>
          <div class="vk-timeline__meta" t-if="item.meta" t-esc="item.meta"/>
          <t t-slot="item" t-props="item"/>
        </div>
      </li>
    </ol>
  </t>`
  static override css = `
vk-timeline { display: block; min-width: 0; }
.vk-timeline { list-style: none; margin: 0; padding: 0; display: grid; color: var(--vk-color-text); }
.vk-timeline__item { display: flex; gap: 12px; position: relative; padding-bottom: 18px; }
.vk-timeline__item::before { content: ''; position: absolute; left: 13px; top: 32px; bottom: 4px; width: 2px; background: var(--vk-color-border); }
.vk-timeline__item:last-child { padding-bottom: 0; }
.vk-timeline__item:last-child::before { display: none; }
.vk-timeline__dot { flex: none; width: 28px; height: 28px; border-radius: 999px; display: grid; place-items: center; background: var(--vk-color-subtle); --vk-icon-size: 15px; }${dot('primary', 'accent')}${dot('info', 'info')}${dot('success', 'success')}${dot('warning', 'warning')}${dot('danger', 'danger')}
.vk-timeline__title { min-height: 28px; font-weight: 600; font-size: var(--vk-font-size); line-height: 1.4; display: flex; gap: 4px 8px; align-items: center; flex-wrap: wrap; overflow-wrap: anywhere; }
.vk-timeline__meta { color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
`
}
