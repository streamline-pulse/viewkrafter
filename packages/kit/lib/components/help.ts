import type { Props } from '@streamline-pulse/viewkrafter-templates'
import { ExternalLink } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

/**
 * The help of a page: one short sentence, and the page of the documentation that says the rest. The
 * host says where that page opens; the sentence stands alone when it does not. The page opens beside
 * the work, never over it.
 */
export class Help extends KitComponent {
  static override piece = 'help'
  static override template = 'kit.Help'
  static override uses = [Icon]
  static override icons = { 'external-link': ExternalLink }
  static override xml = `
  <t t-name="kit.Help">
    <p class="vk-help">
      <t t-esc="props.text"/>
      <a t-if="state.to" class="vk-help__link" target="_blank" rel="noopener" t-att-href="state.to"><t t-esc="props.link || said('learn-more')"/><vk-icon name="'external-link'"/></a>
    </p>
  </t>`
  static override css = `
vk-help { display: block; }
.vk-help { margin: 0; font-size: var(--vk-font-size); line-height: 1.5; color: var(--vk-color-muted); }
.vk-help__link { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; color: var(--vk-color-text); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; --vk-icon-size: 13px; }
.vk-help__link:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; border-radius: var(--vk-radius-sm); }
`

  state = this.useState({ to: null as string | null })
  private asked = 0

  override setup(): void {
    void this.locate(this.props)
  }
  override willUpdateProps(next: Props): void {
    if (next.page !== this.props.page || next.href !== this.props.href) void this.locate(next)
  }

  private async locate({ href, page }: Props): Promise<void> {
    const mine = ++this.asked
    let to = href ? String(href) : null
    if (!to && page) to = (await Promise.resolve(this.env.help?.(String(page))).catch(() => null)) ?? null
    if (mine === this.asked) this.state.to = to
  }
}
