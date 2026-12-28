import { ChevronLeft, ChevronRight } from 'lucide'
import { KitComponent } from '../kit.ts'
import { kitOnly } from '../styles.ts'
import { Button } from './button.ts'

const mine = kitOnly('vk-pager > *')

/** From one page of a list to the next. */
export class Pager extends KitComponent {
  static override piece = 'pager'
  static override template = 'kit.Pager'
  static override uses = [Button]
  static override icons = { 'chevron-left': ChevronLeft, 'chevron-right': ChevronRight }
  static override xml = `
  <t t-name="kit.Pager">
    <nav class="vk-pager" t-att-aria-label="props.label || said('pages')">
      <span role="status"><t t-esc="said('page', { page: props.page, pages: props.pages })"/><t t-if="props.total !== undefined"> · <t t-esc="said('count', { n: props.total })"/></t></span>
      <span class="vk-pager__nav">
        <vk-button variant="'outline'" size="'sm'" icon="'chevron-left'" disabled="props.page &lt;= 1" label="said('previous')" t-on-click="() => go(props.page - 1)"/>
        <vk-button variant="'outline'" size="'sm'" icon-end="'chevron-right'" disabled="props.page &gt;= props.pages" text="said('next')" t-on-click="() => go(props.page + 1)"/>
      </span>
    </nav>
  </t>`
  static override css = `
vk-pager { display: block; }
.vk-pager${mine} { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 10px 2px 0; color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-pager__nav { display: flex; gap: 6px; }
`

  go(page: number): void {
    if (page >= 1 && page <= Number(this.props.pages)) this.trigger('page', page)
  }
}
