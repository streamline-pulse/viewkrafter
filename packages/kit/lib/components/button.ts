import type { Action } from '@streamline-pulse/viewkrafter-templates'
import { LoaderCircle } from 'lucide'
import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

/** A button, or a link that looks like one. With `action`, it runs it and is busy as long as it is. */
export class Button extends KitComponent {
  static override piece = 'button'
  static override template = 'kit.Button'
  static override uses = [Icon]
  static override icons = { 'loader-circle': LoaderCircle }
  static override xml = `
  <templates>
  <t t-name="kit.Button">
    <a t-if="props.href &amp;&amp; !props.disabled" t-att-href="props.href" t-att-class="classes()" t-att-title="props.title" t-att-aria-label="props.label" t-att-target="props.target" t-att-rel="props.target ? 'noopener' : null" t-on-click="go"><t t-call="kit.ButtonContent"/></a>
    <button t-else="" t-att-type="props.type || 'button'" t-att-class="classes()" t-att-disabled="props.disabled || busy()" t-att-title="props.title" t-att-aria-label="props.label" t-att-aria-busy="busy() ? 'true' : null" t-att-aria-pressed="props.pressed === undefined ? null : (props.pressed ? 'true' : 'false')" t-on-click="act"><t t-call="kit.ButtonContent"/></button>
  </t>
  <t t-name="kit.ButtonContent">
    <vk-icon t-if="busy()" name="'loader-circle'" class="vk-spin"/>
    <vk-icon t-elif="props.icon" name="props.icon"/>
    <t t-slot="default"><t t-esc="props.text"/></t>
    <vk-icon t-if="props.iconEnd" name="props.iconEnd"/>
  </t>
  </templates>`
  static override css = `
vk-button { display: inline-flex; max-width: 100%; }
vk-button[block] { display: flex; }
.vk-btn {
  font: inherit; font-weight: 600; font-size: var(--vk-font-size); line-height: 1.2;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%;
  height: var(--vk-control); padding: 0 14px; white-space: nowrap; text-decoration: none;
  border-radius: var(--vk-radius); border: 1px solid transparent; cursor: pointer;
  transition: background-color 120ms, border-color 120ms, color 120ms;
}
.vk-btn:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.vk-btn--primary { background: var(--vk-color-primary); color: var(--vk-color-on-primary); }
.vk-btn--primary:hover:not(:disabled) { background: var(--vk-color-primary-hover); }
.vk-btn--secondary { background: var(--vk-color-subtle); color: var(--vk-color-text); }
.vk-btn--secondary:hover:not(:disabled) { background: color-mix(in srgb, var(--vk-color-text) 13%, var(--vk-color-surface)); }
.vk-btn--outline { background: var(--vk-color-surface); color: var(--vk-color-text); border-color: var(--vk-color-border-strong); }
.vk-btn--ghost { background: transparent; color: var(--vk-color-text); }
.vk-btn--outline:hover:not(:disabled), .vk-btn--ghost:hover:not(:disabled) { background: var(--vk-color-subtle); }
.vk-btn--outline[aria-pressed='true'], .vk-btn--ghost[aria-pressed='true'] { background: var(--vk-color-selected); }
.vk-btn--danger { background: var(--vk-color-danger); color: var(--vk-color-on-danger); }
.vk-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--vk-color-danger) 88%, var(--vk-color-text)); }
.vk-btn--link { background: none; color: var(--vk-color-text); padding: 0; height: auto; min-height: 1.5rem; text-decoration: underline; text-decoration-color: var(--vk-color-accent); text-underline-offset: 3px; }
.vk-btn--link:hover { text-decoration-thickness: 2px; }
.vk-btn--sm { height: var(--vk-control-sm); padding: 0 10px; font-size: var(--vk-font-size-sm); }
.vk-btn--lg { height: 2.875rem; padding: 0 20px; }
.vk-btn--icon { width: var(--vk-control); padding: 0; }
.vk-btn--sm.vk-btn--icon { width: var(--vk-control-sm); }
`

  classes(): string {
    const { variant = 'primary', size, icon, text } = this.props
    const only = icon && !text && !this.hasSlot('default')
    return this.names('btn', String(variant), size === 'sm' || size === 'lg' ? size : '', only ? 'icon' : '')
  }

  private action(): Action | undefined {
    return this.props.action as Action | undefined
  }

  private args(): unknown[] {
    return (this.props.args as unknown[] | undefined) ?? []
  }

  /** Several buttons share an action, one per row: only the one of the run under way is busy. */
  busy(): boolean {
    const action = this.action()
    const args = this.args()
    return Boolean(this.props.loading || (action?.busy && (!args.length || action.pending === args[0])))
  }

  act(): void {
    void this.action()?.run(...this.args())
  }

  /** A page of the application opens in place; a click that asks for another tab stays the browser's. */
  go(event: MouseEvent): void {
    const href = String(this.props.href)
    if (!href.startsWith('/') || href.startsWith('//') || this.props.target) return
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    this.env.navigate(href)
  }

  override patched(): void {
    this.toggleAttribute('block', Boolean(this.props.block))
  }
}
