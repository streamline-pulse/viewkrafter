import { dragWidth, Icon, keepSize, sizeOf } from '@streamline-pulse/viewkrafter-kit'
import { PanelLeft, PanelRight } from 'lucide'
import { EditorPart } from '../base.ts'

type Side = 'left' | 'right'

const STEP = 16
const LEAST = 200
const MOST = 560
/** What the panes leave to the page. */
const MIDDLE = 320

const bar = (side: Side) =>
  `<div t-if="!state.${side}Hidden" class="vk-editor-frame__bar" role="separator" tabindex="0" aria-orientation="vertical" t-att-aria-label="said('resize-panel') + ' · ' + props.${side}Name" t-att-aria-valuenow="state.${side}" aria-valuemin="${LEAST}" aria-valuemax="${MOST}" t-on-pointerdown="(ev) => drag(ev, '${side}')" t-on-keydown="(ev) => nudge(ev, '${side}')"/>`
const pane = (side: Side) =>
  `<section t-if="!state.${side}Hidden" class="vk-editor-frame__pane" data-side="${side}" t-att-aria-label="props.${side}Name" t-att-style="'width:' + state.${side} + 'px'"><t t-slot="${side}"/></section>
      <button t-else="" type="button" class="vk-editor-frame__rail" data-side="${side}" aria-expanded="false" t-att-title="said('show-panel')" t-att-aria-label="said('show-panel') + ' · ' + props.${side}Name" t-on-click="() => toggle('${side}')"><vk-icon name="'panel-${side}'"/><span t-esc="props.${side}Name"/></button>`

/** The work screen: the page in the middle keeps its size, a pane on each side scrolls by itself, is as wide as the person wants, and may be put away. */
export class Frame extends EditorPart {
  static override piece = 'editor-frame'
  static override template = 'editor.Frame'
  static override uses = [Icon]
  static override icons = { 'panel-left': PanelLeft, 'panel-right': PanelRight }
  static override xml = `
  <t t-name="editor.Frame">
    <div class="vk-editor-frame">
      ${pane('left')}
      ${bar('left')}
      <div class="vk-editor-frame__middle" t-ref="middle"><t t-slot="default"/></div>
      ${bar('right')}
      ${pane('right')}
    </div>
  </t>`
  static override css = `
vk-editor-frame { display: block; flex: 1 1 auto; min-height: 0; min-width: 0; }
.vk-editor-frame { display: flex; height: 100%; min-height: 0; }
.vk-editor-frame__middle { flex: 1 1 0; min-width: 0; min-height: 0; }
.vk-editor-frame__pane { flex: 0 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--vk-color-surface); }
.vk-editor-frame__bar { flex: none; width: 9px; margin: 0 -4px; z-index: 3; cursor: col-resize; touch-action: none; position: relative; outline: none; }
.vk-editor-frame__bar::after { content: ''; position: absolute; top: 0; bottom: 0; left: 4px; width: 1px; background: var(--vk-color-border); }
.vk-editor-frame__bar:hover::after, .vk-editor-frame__bar:focus-visible::after, .vk-editor-frame__bar.is-dragging::after { background: var(--vk-color-ring); width: 3px; left: 3px; }
.vk-editor-frame__rail { flex: none; display: flex; flex-direction: column; align-items: center; gap: 12px; width: 2.5rem; padding: 12px 0; border: 0; border-inline-start: 1px solid var(--vk-color-border); background: var(--vk-color-surface); color: var(--vk-color-text); font: inherit; font-size: var(--vk-font-size-sm); font-weight: 600; cursor: pointer; }
.vk-editor-frame__rail[data-side=left] { border-inline-start: 0; border-inline-end: 1px solid var(--vk-color-border); }
.vk-editor-frame__rail > span { writing-mode: vertical-rl; }
.vk-editor-frame__rail:hover { background: var(--vk-color-subtle); }
.vk-editor-frame__rail:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -3px; }
`

  state = this.useState({ left: 300, right: 336, leftHidden: false, rightHidden: false })

  private get key(): string {
    return `editor:${String(this.props.storeKey ?? 'page')}`
  }
  override setup(): void {
    const kept = sizeOf(this.key)
    if (kept) Object.assign(this.state, { left: kept.left ?? 300, right: kept.right ?? 336, leftHidden: kept.leftHidden === 1, rightHidden: kept.rightHidden === 1 })
  }
  private keep(): void {
    const { left, right, leftHidden, rightHidden } = this.state
    keepSize(this.key, { left, right, leftHidden: Number(leftHidden), rightHidden: Number(rightHidden) })
  }

  toggle(side: Side, hidden = !this.state[`${side}Hidden`]): void {
    if (this.state[`${side}Hidden`] === hidden) return
    this.state[`${side}Hidden`] = hidden
    this.keep()
    // The keyboard goes to what stands in place of the button pressed.
    queueMicrotask(() => this.found<HTMLElement>(hidden ? `.vk-editor-frame__rail[data-side=${side}]` : `[data-side=${side}] [data-hide]`)?.focus({ preventScroll: true }))
  }

  private room(side: Side): number {
    return Math.min(MOST, Math.max(LEAST, this.state[side] + ((this.refs.middle as HTMLElement).offsetWidth || Infinity) - MIDDLE))
  }
  drag(event: PointerEvent, side: Side): void {
    const handle = event.currentTarget as HTMLElement
    handle.classList.add('is-dragging')
    dragWidth(event, {
      from: this.state[side],
      min: LEAST,
      max: this.room(side),
      edge: side === 'left' ? 'right' : 'left',
      set: (width) => (this.state[side] = width),
      done: () => {
        handle.classList.remove('is-dragging')
        this.keep()
      },
    })
  }
  nudge(event: KeyboardEvent, side: Side): void {
    const out = side === 'left' ? STEP : -STEP
    const from = this.state[side]
    const to = { ArrowRight: from + out, ArrowLeft: from - out, Home: LEAST, End: this.room(side) }[event.key]
    if (to === undefined || event.altKey) return
    event.preventDefault()
    this.state[side] = Math.max(LEAST, Math.min(this.room(side), to))
    this.keep()
  }
}
