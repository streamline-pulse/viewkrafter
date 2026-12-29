import { KitComponent } from '../kit.ts'

/** The first letters of a person's name, where a name would take too much room. */
export class Avatar extends KitComponent {
  static override piece = 'avatar'
  static override template = 'kit.Avatar'
  static override xml = `
  <t t-name="kit.Avatar"><span class="vk-avatar" role="img" t-att-aria-label="props.name" t-att-title="props.name" t-esc="initials()"/></t>`
  static override css = `
vk-avatar { display: inline-flex; flex: none; }
.vk-avatar { width: 2rem; height: 2rem; border-radius: 999px; display: inline-grid; place-items: center; font-size: 0.75rem; font-weight: 700; line-height: 1; background: var(--vk-color-subtle); color: var(--vk-color-text); }
`

  initials(): string {
    const words = String(this.props.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
    return words.map((word) => Array.from(word)[0].toLocaleUpperCase(this.env.locale)).join('') || '?'
  }
}
