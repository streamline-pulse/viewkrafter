import { KitComponent, ownId } from './kit.ts'

/** What the keyboard reaches with Tab. */
const REACHED =
  'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable=true], [tabindex]:not([tabindex="-1"])'

/** The longest a double click takes on the systems people use. */
const DOUBLE_CLICK_MS = 500

/**
 * A window over the page. As it opens the keyboard moves into it, Tab turns inside it, and as it
 * closes the keyboard goes back to where it was. The page says when it is open, and hears `close`.
 */
export class Overlay extends KitComponent {
  readonly name = ownId('window')
  /** Where the keyboard was as the window opened; undefined while it is closed. */
  private from: HTMLElement | null | undefined
  private since = 0
  /** Whether what is being pressed began beside the window. */
  private pressed = false

  private panel(): HTMLElement | null {
    return this.querySelector('[role=dialog], [role=alertdialog]')
  }

  private focused(near: Element = this): HTMLElement | null {
    const at = (near.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null | undefined
    return at && at !== document.body ? at : null
  }

  close(): void {
    this.trigger('close')
  }

  press(event: Event): void {
    this.pressed = event.target === event.currentTarget
  }

  /**
   * A click beside the window closes it: not the second one of the double click that opened it, nor
   * a text selected in the window with the mouse let go outside.
   */
  aside(): void {
    if (this.pressed && performance.now() - this.since > DOUBLE_CLICK_MS) this.close()
  }

  key(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.isComposing) return
    // The window under this one stays open.
    event.stopPropagation()
    this.close()
  }

  /** The keyboard left the window by its start or its end: it comes in by the other. */
  turn(start: boolean): void {
    const panel = this.panel()
    const reached = Array.from(panel?.querySelectorAll<HTMLElement>(REACHED) ?? []).filter((e) => !e.closest('[hidden]') && (e.checkVisibility?.() ?? true))
    ;((start ? reached.at(-1) : reached[0]) ?? panel)?.focus()
  }

  override patched(): void {
    if (!this.props.open) return this.leave()
    const panel = this.panel()
    const at = this.focused()
    if (this.from === undefined) {
      this.from = at && !panel?.contains(at) ? at : null
      this.since = performance.now()
      if (!at || !panel?.contains(at)) (panel?.querySelector<HTMLElement>('[autofocus]') ?? panel)?.focus()
      return
    }
    // What had the keyboard is no longer drawn.
    if (!at) panel?.focus()
  }

  override willUnmount(): void {
    this.leave()
  }

  private leave(): void {
    const { from } = this
    this.from = undefined
    if (from?.isConnected && !this.focused(from)) from.focus()
  }
}

const guard = (start: boolean) => `<span class="vk-guard" tabindex="0" aria-hidden="true" t-on-focus="() => turn(${start})"/>`

/** The template of a window: what surrounds the panel, and the panel itself. */
export const windowXml = (name: string, layer: string, panel: string): string => `
  <t t-name="${name}">
    <div t-if="props.open" class="${layer}" t-on-pointerdown="press" t-on-click.self="aside" t-on-keydown="key">
      ${guard(true)}
      <div ${panel} t-att-role="props.role || 'dialog'" aria-modal="true" tabindex="-1" t-att-aria-label="props.title ? null : props.label" t-att-aria-labelledby="props.title ? name + '-title' : null" t-att-aria-describedby="props.description ? name + '-text' : null">
        <header class="vk-dialog__head">
          <div class="vk-grow">
            <h2 class="vk-dialog__title" t-if="props.title" t-att-id="name + '-title'" t-esc="props.title"/>
            <p class="vk-dialog__description" t-if="props.description" t-att-id="name + '-text'" t-esc="props.description"/>
          </div>
          <vk-button variant="'ghost'" size="'sm'" icon="'x'" label="said('close')" t-on-click="close"/>
        </header>
        <div class="vk-dialog__body" t-if="hasSlot('default')"><t t-slot="default"/></div>
        <footer class="vk-dialog__foot" t-if="hasSlot('footer')"><t t-slot="footer"/></footer>
      </div>
      ${guard(false)}
    </div>
  </t>`

/** What windows and panels share. */
export const WINDOW_CSS = `
.vk-guard { position: fixed; width: 1px; height: 1px; overflow: hidden; outline: none; opacity: 0; }
@keyframes vk-fade { from { opacity: 0; } }
:root:has(.vk-overlay, .vk-sheet-layer) { overflow: hidden; }
.vk-dialog__head { padding: 20px 22px 6px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.vk-dialog__title { margin: 0; font-size: 1.125rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.vk-dialog__description { margin: 4px 0 0; color: var(--vk-color-muted); font-size: var(--vk-font-size); line-height: 1.5; }
.vk-dialog__body { padding: 12px 22px; overflow: auto; overscroll-behavior: contain; }
.vk-dialog__foot { padding: 14px 22px 20px; display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
@media (max-width: 640px) {
  .vk-dialog__head { padding: 16px 16px 4px; }
  .vk-dialog__body { padding: 12px 16px; }
  .vk-dialog__foot { padding: 12px 16px 16px; }
}
`
