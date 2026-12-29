import { Search as Glass } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

/** A search: `search` tells what is typed once the person stops, and at once on Enter. */
export class Search extends KitComponent {
  static override piece = 'search'
  static override template = 'kit.Search'
  static override uses = [Icon]
  static override icons = { search: Glass }
  // Browsers send a `search` of their own on Enter: it stays inside.
  static override xml = `
  <t t-name="kit.Search">
    <div class="vk-input-wrap" role="search">
      <vk-icon name="'search'"/>
      <input class="vk-input" type="search" t-att-value="props.value || ''" t-att-placeholder="props.placeholder || said('search')" t-att-aria-label="props.label || props.placeholder || said('search')" t-att-disabled="props.disabled" t-on-input="typed" t-on-keydown="key" t-on-search.stop="() => null" t-on-change.stop="() => null"/>
    </div>
  </t>`
  static override css = `
vk-search { display: block; min-width: 0; }
`

  private timer: ReturnType<typeof setTimeout> | undefined

  typed(event: Event): void {
    const { value } = event.target as HTMLInputElement
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.trigger('search', value), Number(this.props.delay ?? 250))
  }

  key(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing) return
    // It searches: it does not send the form around it.
    event.preventDefault()
    event.stopPropagation()
    clearTimeout(this.timer)
    this.trigger('search', (event.target as HTMLInputElement).value)
  }

  override willUnmount(): void {
    clearTimeout(this.timer)
  }
}
