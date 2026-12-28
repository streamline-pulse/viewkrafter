import { ChevronRight } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

export interface Crumb {
  label: string
  to?: string
}

/** The way to the page, each step a link but the last. */
export class Breadcrumb extends KitComponent {
  static override piece = 'breadcrumb'
  static override template = 'kit.Breadcrumb'
  static override uses = [Icon]
  static override icons = { 'chevron-right': ChevronRight }
  static override xml = `
  <t t-name="kit.Breadcrumb">
    <nav class="vk-crumbs" t-att-aria-label="props.label || said('breadcrumb')">
      <ol>
        <li t-foreach="props.items || []" t-as="item" t-key="item_index">
          <vk-icon t-if="!item_first" name="'chevron-right'"/>
          <a t-if="item.to &amp;&amp; !item_last" t-att-href="item.to" t-on-click="(ev) => go(ev, item.to)" t-esc="item.label"/>
          <span t-else="" t-att-aria-current="item_last ? 'page' : null" t-esc="item.label"/>
        </li>
      </ol>
    </nav>
  </t>`
  static override css = `
vk-breadcrumb { display: block; min-width: 0; }
.vk-crumbs { font-size: var(--vk-font-size); color: var(--vk-color-muted); --vk-icon-size: 14px; }
.vk-crumbs ol { display: flex; flex-wrap: wrap; gap: 4px 6px; margin: 0; padding: 0; list-style: none; }
.vk-crumbs li { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
.vk-crumbs a { color: inherit; text-decoration: none; border-radius: var(--vk-radius-sm); }
.vk-crumbs a:hover { color: var(--vk-color-text); text-decoration: underline; text-underline-offset: 3px; }
.vk-crumbs a:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-crumbs [aria-current='page'] { color: var(--vk-color-text); font-weight: 600; }
`

  go(event: MouseEvent, to: string): void {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    this.env.navigate(to)
  }
}
