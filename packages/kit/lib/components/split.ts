import { prefixed } from '@streamline-pulse/viewkrafter-templates'
import { Maximize, Minimize, PanelRight } from 'lucide'
import { dragWidth } from '../grow.ts'
import { KitComponent } from '../kit.ts'
import { keepSize, sizeOf } from '../remember.ts'
import { Icon } from './icon.ts'

type Side = 'left' | 'right'

/** What the panes beside it leave to the middle one, as the rules below have it. */
const MAIN_LEAST = 300
/** How far an arrow moves the edge of a pane. */
const STEP = 16

const bar = (side: Side) =>
  `<div class="vk-split__bar" role="separator" tabindex="0" aria-orientation="vertical" t-att-aria-label="said('resize-panel')" t-att-aria-valuenow="state.${side}" t-att-aria-valuemin="least()" t-att-aria-valuemax="most()" t-on-pointerdown="(ev) => drag(ev, '${side}')" t-on-keydown="(ev) => nudge(ev, '${side}')"/>`

/**
 * Two or three panes side by side, whose widths the person sets. With `vk-split-tools` in the right
 * one, they also hide it or give it the whole screen. With `store-key`, the browser keeps the widths
 * and what is hidden. On a phone the panes stand one under the other.
 */
export class Split extends KitComponent {
  static override piece = 'split'
  static override template = 'kit.Split'
  static override uses = [Icon]
  static override icons = { 'panel-right': PanelRight }
  static override xml = `
  <t t-name="kit.Split">
    <div t-att-class="names('split', state.hidden ? 'folded' : '')">
      <t t-if="hasSlot('left')">
        <div class="vk-split__pane vk-split__pane--side" t-att-style="'width:' + state.left + 'px'"><t t-slot="left"/></div>
        ${bar('left')}
      </t>
      <div class="vk-split__pane vk-split__pane--main" t-ref="main"><t t-slot="default"/></div>
      <t t-if="hasSlot('right') &amp;&amp; props.right !== false">
        ${bar('right')}
        <div t-ref="right" t-attf-class="vk-split__pane vk-split__pane--side vk-split__pane--right{{state.full ? ' vk-split__pane--full' : ''}}" tabindex="-1" t-att-style="'width:' + state.right + 'px'"><t t-slot="right"/></div>
        <button t-if="state.hidden" type="button" class="vk-split__rail" t-att-aria-label="props.rightName ? said('show-panel') + ' · ' + props.rightName : said('show-panel')" t-att-title="said('show-panel')" aria-expanded="false" data-panel-show="" t-on-click="() => reveal()">
          <vk-icon name="'panel-right'"/>
          <span t-if="props.rightName" t-esc="props.rightName"/>
        </button>
      </t>
    </div>
  </t>`
  static override css = `
vk-split { display: block; height: 100%; min-height: 0; }
.vk-split { display: flex; height: 100%; min-height: 0; color: var(--vk-color-text); }
.vk-split__pane { min-width: 0; min-height: 0; overflow: auto; position: relative; }
/* A width kept from a larger window gives way: the middle pane stays, and what is in the others too. */
.vk-split__pane--main { flex: 1 1 0; min-width: min(300px, 100%); }
.vk-split__pane--side { flex: 0 1 auto; background: var(--vk-color-faint); }
.vk-split__pane--right { flex-shrink: 1000; min-width: min(220px, 100%); }
.vk-split__bar { flex: none; width: 9px; margin: 0 -2px; z-index: 1; cursor: col-resize; touch-action: none; position: relative; background: transparent; outline: none; }
.vk-split__bar::after { content: ''; position: absolute; top: 0; bottom: 0; left: 4px; width: 1px; background: var(--vk-color-border); }
.vk-split__bar:hover::after, .vk-split__bar:focus-visible::after, .vk-split__bar.is-dragging::after { background: var(--vk-color-ring); width: 3px; left: 3px; }
.vk-split__pane--right:focus { outline: 0; }
.vk-split--folded > .vk-split__pane--right, .vk-split--folded > .vk-split__bar:has(+ .vk-split__pane--right) { display: none; }
.vk-split > .vk-split__pane--full { position: fixed; inset: 0; z-index: calc(var(--vk-layer) - 5); width: auto !important; background: var(--vk-color-surface); padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); }
.vk-split__rail { flex: none; display: flex; flex-direction: column; align-items: center; gap: 12px; width: 2.75rem; padding: 14px 0; border: 0; border-left: 1px solid var(--vk-color-border); background: var(--vk-color-faint); color: var(--vk-color-text); font: inherit; font-size: var(--vk-font-size); font-weight: 600; cursor: pointer; }
.vk-split__rail > span { writing-mode: vertical-rl; }
.vk-split__rail:hover { background: var(--vk-color-subtle); }
.vk-split__rail:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -3px; }
@media (max-width: 640px) {
  vk-split { height: auto; }
  .vk-split { flex-direction: column; height: auto; }
  .vk-split > .vk-split__pane:not(.vk-split__pane--full) { flex: none; width: auto !important; min-width: 0; overflow: visible; }
  .vk-split > .vk-split__pane + .vk-split__bar { display: none; }
  .vk-split__pane--side { border-block: 1px solid var(--vk-color-border); }
  .vk-split__rail { flex-direction: row; justify-content: center; width: auto; min-height: 2.75rem; padding: 0 14px; border-left: 0; border-top: 1px solid var(--vk-color-border); }
  .vk-split__rail > span { writing-mode: horizontal-tb; }
}
`

  state = this.useState({ left: 320, right: 340, hidden: false, full: false })

  override setup(): void {
    const kept = this.props.storeKey ? sizeOf(`split:${String(this.props.storeKey)}`) : null
    this.state.left = kept?.left ?? Number(this.props.leftWidth ?? 320)
    this.state.right = kept?.right ?? Number(this.props.rightWidth ?? 340)
    this.state.hidden = kept?.hidden === 1
  }

  least(): number {
    return Number(this.props.min ?? 220)
  }
  most(): number {
    return Number(this.props.max ?? 720)
  }

  private keep(): void {
    const { left, right, hidden } = this.state
    if (this.props.storeKey) keepSize(`split:${String(this.props.storeKey)}`, { left, right, hidden: hidden ? 1 : 0 })
  }

  /** The keyboard follows what the person did: to what shows now in place of the button they pressed. */
  private focusOn(selector: string): void {
    queueMicrotask(() => this.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }))
  }

  /** Hides the right pane: its content stays as it is, a strip at the edge brings it back. */
  hide(): void {
    this.fill(false)
    this.state.hidden = true
    this.keep()
    this.focusOn('[data-panel-show]')
  }

  /** Shows the right pane again. */
  reveal(): void {
    if (!this.state.hidden) return
    this.state.hidden = false
    this.keep()
    this.focusOn('[data-panel-hide]')
  }

  /** Gives the right pane the whole screen, or puts it back in its place. */
  fill(full = !this.state.full): void {
    if (full === this.state.full) return
    this.state.full = full
    const listen = full ? 'addEventListener' : 'removeEventListener'
    document[listen]('keydown', this.escaped as EventListener)
    document[listen]('focusin', this.hold as EventListener)
    this.dispatchEvent(new CustomEvent(prefixed('split-full')))
  }

  /** Whether a window lies over the pane: Escape and the keyboard are then its own. */
  private covered(): boolean {
    const over = `.${prefixed('overlay')}, .${prefixed('sheet-layer')}, dialog[open]`
    return Boolean((this.getRootNode() as ParentNode).querySelector(over) ?? document.querySelector(over))
  }

  private escaped = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !this.covered()) this.fill(false)
  }

  /** What the pane covers takes no focus while it has the whole screen. */
  private hold = (event: FocusEvent) => {
    const pane = this.refs.right as HTMLElement | undefined
    if (pane && !event.composedPath().includes(pane) && !this.covered()) pane.focus({ preventScroll: true })
  }

  override patched(): void {
    if (this.state.full && !this.refs.right) this.fill(false)
  }

  override willUnmount(): void {
    this.fill(false)
  }

  /** The pane of a handle, its width on screen, which the window may have cut, and how far it can go. */
  private around(handle: HTMLElement, side: Side): { from: number; max: number } {
    const pane = (side === 'left' ? handle.previousElementSibling : handle.nextElementSibling) as HTMLElement
    const main = this.refs.main as HTMLElement | undefined
    const from = pane.offsetWidth || this.state[side]
    return { from, max: Math.min(this.most(), from + (main?.offsetWidth ? main.offsetWidth - MAIN_LEAST : Infinity)) }
  }

  drag(event: PointerEvent, side: Side): void {
    const handle = event.currentTarget as HTMLElement
    handle.classList.add('is-dragging')
    dragWidth(event, {
      ...this.around(handle, side),
      min: this.least(),
      edge: side === 'left' ? 'right' : 'left',
      set: (width) => (this.state[side] = width),
      done: () => {
        handle.classList.remove('is-dragging')
        this.keep()
      },
    })
  }

  /** The same from the keyboard. */
  nudge(event: KeyboardEvent, side: Side): void {
    const { from, max } = this.around(event.currentTarget as HTMLElement, side)
    const out = side === 'left' ? 1 : -1
    const to = { ArrowRight: from + STEP * out, ArrowLeft: from - STEP * out, Home: this.least(), End: max }[event.key]
    if (to === undefined) return
    event.preventDefault()
    this.state[side] = Math.round(Math.max(this.least(), Math.min(max, to)))
    this.keep()
  }
}

/** The buttons of the right pane of the split around it: hide it, or give it the whole screen. */
export class SplitTools extends KitComponent {
  static override piece = 'split-tools'
  static override template = 'kit.SplitTools'
  static override uses = [Icon]
  static override icons = { maximize: Maximize, minimize: Minimize, 'panel-right': PanelRight }
  static override xml = `
  <t t-name="kit.SplitTools">
    <div class="vk-split-tools">
      <button type="button" class="vk-split-tool" t-att-aria-label="full() ? said('leave-full-screen') : said('full-screen')" t-att-title="full() ? said('leave-full-screen') : said('full-screen')" t-att-aria-pressed="full() ? 'true' : 'false'" data-panel-full="" t-on-click="() => split()?.fill()"><vk-icon name="full() ? 'minimize' : 'maximize'"/></button>
      <button t-if="!full()" type="button" class="vk-split-tool" t-att-aria-label="said('hide-panel')" t-att-title="said('hide-panel')" data-panel-hide="" t-on-click="() => split()?.hide()"><vk-icon name="'panel-right'"/></button>
    </div>
  </t>`
  static override css = `
vk-split-tools { display: contents; }
.vk-split-tools { display: flex; flex: none; gap: 2px; margin-left: auto; }
.vk-split-tool { display: grid; place-items: center; width: var(--vk-control-sm); height: var(--vk-control-sm); padding: 0; border: 0; border-radius: var(--vk-radius); background: none; color: var(--vk-color-text); cursor: pointer; }
.vk-split-tool:hover { background: var(--vk-color-subtle); }
.vk-split-tool:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
`

  private around: Split | null = null
  private follow = () => this.render()

  override mounted(): void {
    this.around = this.split()
    this.around?.addEventListener(prefixed('split-full'), this.follow)
  }
  override willUnmount(): void {
    this.around?.removeEventListener(prefixed('split-full'), this.follow)
  }

  split(): Split | null {
    return this.closest<Split>(prefixed('split'))
  }
  full(): boolean {
    return Boolean(this.split()?.state?.full)
  }
}
