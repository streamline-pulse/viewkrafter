import { Inbox } from 'lucide'
import { KitComponent } from '../kit.ts'
import { kitOnly } from '../styles.ts'
import { Icon } from './icon.ts'

const mine = kitOnly('vk-empty > *')

/** What a list says when it has nothing: why, and what to do about it. */
export class Empty extends KitComponent {
  static override piece = 'empty'
  static override template = 'kit.Empty'
  static override uses = [Icon]
  static override icons = { inbox: Inbox }
  static override xml = `
  <t t-name="kit.Empty">
    <div class="vk-empty">
      <div class="vk-empty__icon"><vk-icon name="props.icon || 'inbox'"/></div>
      <p class="vk-empty__title" t-if="props.title" t-esc="props.title"/>
      <p class="vk-empty__description" t-if="props.description" t-esc="props.description"/>
      <div class="vk-row vk-empty__actions" t-if="hasSlot('default')"><t t-slot="default"/></div>
    </div>
  </t>`
  static override css = `
vk-empty { display: block; }
.vk-empty${mine} { display: grid; justify-items: start; text-align: left; gap: 6px; padding: 22px 4px; color: var(--vk-color-muted); }
.vk-empty__icon { display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 4px; border-radius: var(--vk-radius); background: var(--vk-color-subtle); color: var(--vk-color-text); --vk-icon-size: 20px; }
.vk-empty__title { margin: 0; color: var(--vk-color-text); font-size: 0.9375rem; font-weight: 600; }
.vk-empty__description { margin: 0; font-size: var(--vk-font-size); line-height: 1.5; max-width: 26rem; }
.vk-empty__actions { margin-top: 8px; }
`
}
