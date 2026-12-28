import { FileCheck, Upload, X } from 'lucide'
import { formatBytes } from '../formats.ts'
import { KitComponent, ownId } from '../kit.ts'
import { Icon } from './icon.ts'

/** Whether a file is one of those `accept` names, as the browser reads it: `.pdf`, `image/*`, `text/csv`. */
export function accepted(file: { name: string; type: string }, accept: string): boolean {
  const kinds = accept.split(',').map((kind) => kind.trim().toLowerCase()).filter(Boolean)
  if (!kinds.length) return true
  const [name, type] = [file.name.toLowerCase(), file.type.toLowerCase()]
  return kinds.some((kind) => (kind.startsWith('.') ? name.endsWith(kind) : kind.endsWith('/*') ? type.startsWith(kind.slice(0, -1)) : type === kind))
}

/** A file picked or dropped; `change` carries the `File`, or null once it is removed. */
export class FileDrop extends KitComponent {
  static override piece = 'file'
  static override template = 'kit.File'
  static override uses = [Icon]
  static override icons = { 'file-check': FileCheck, upload: Upload, x: X }
  static override xml = `
  <t t-name="kit.File">
    <div t-attf-class="vk-file{{state.over ? ' is-over' : ''}}{{state.name ? ' is-set' : ''}}" t-on-dragover.prevent="() => state.over = true" t-on-dragleave="() => state.over = false" t-on-drop.prevent="dropped">
      <label class="vk-file__label">
        <input type="file" class="vk-file__input" t-att-accept="props.accept || ''" t-att-disabled="props.disabled" t-att-aria-invalid="state.refused ? 'true' : null" t-att-aria-describedby="state.refused ? name : null" t-ref="input" t-on-change.stop="picked" t-on-cancel.stop="() => null"/>
        <span class="vk-file__icon"><vk-icon name="state.name ? 'file-check' : 'upload'"/></span>
        <span class="vk-file__text">
          <strong t-esc="state.name || props.label || said('drop-file')"/>
          <small t-esc="state.name ? state.size : (props.hint || props.accept || '')"/>
        </span>
      </label>
      <button t-if="state.name" type="button" class="vk-file__clear" t-att-aria-label="said('remove-file')" t-att-title="said('remove-file')" t-on-click="clear"><vk-icon name="'x'"/></button>
    </div>
    <p class="vk-file__refused" t-att-id="name" role="alert"><t t-esc="state.refused"/></p>
  </t>`
  static override css = `
vk-file { display: block; min-width: 0; }
.vk-file { position: relative; display: flex; align-items: center; border: 1.5px dashed var(--vk-color-control); border-radius: var(--vk-radius); background: var(--vk-color-surface); color: var(--vk-color-text); transition: border-color 0.15s, background-color 0.15s; }
.vk-file:hover, .vk-file.is-over { border-color: var(--vk-color-primary); background: var(--vk-color-hover); }
.vk-file.is-set { border-style: solid; }
.vk-file:has(.vk-file__input:focus-visible) { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-file:has(.vk-file__input:disabled) { opacity: 0.6; }
.vk-file__label { flex: 1; display: flex; align-items: center; gap: 12px; min-width: 0; padding: 14px 16px; cursor: pointer; }
.vk-file__input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.vk-file__icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--vk-radius); background: var(--vk-color-subtle); flex: none; }
.vk-file__text { display: grid; gap: 2px; min-width: 0; flex: 1; }
.vk-file__text strong { font-weight: 500; font-size: var(--vk-font-size); overflow: hidden; text-overflow: ellipsis; }
.vk-file.is-set .vk-file__text strong { white-space: nowrap; }
.vk-file__text small { color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-file__text small:empty { display: none; }
.vk-file__clear { flex: none; display: grid; place-items: center; width: var(--vk-control-sm); height: var(--vk-control-sm); margin-right: 10px; border: 0; background: none; color: var(--vk-color-muted); cursor: pointer; border-radius: var(--vk-radius-sm); }
.vk-file__clear:hover { color: var(--vk-color-text); background: var(--vk-color-subtle); }
.vk-file__clear:focus-visible { outline: 2px solid var(--vk-color-ring); }
.vk-file__refused { margin: 6px 0 0; color: var(--vk-color-danger-ink); font-size: var(--vk-font-size-sm); }
.vk-file__refused:empty { display: none; }
`

  readonly name = ownId('file')
  state = this.useState({ name: '', size: '', over: false, refused: '' })

  private take(file: File | null): void {
    const accept = String(this.props.accept ?? '')
    this.state.over = false
    // The window of the browser lets the person pick anything all the same.
    if (file && !accepted(file, accept)) {
      this.state.refused = this.said('wrong-file', { accept: this.props.hint || accept })
      this.empty()
      if (!this.state.name) return
      file = null
    } else this.state.refused = ''
    Object.assign(this.state, { name: file?.name ?? '', size: file ? formatBytes(file.size, this.env.locale) : '' })
    this.trigger('change', file)
  }

  /** The field forgets the file, so that the same one can be picked again. */
  private empty(): void {
    const input = this.refs.input as HTMLInputElement | undefined
    if (input) input.value = ''
  }

  picked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (file) this.take(file)
  }
  dropped(event: DragEvent): void {
    this.state.over = false
    // A text let go here is no file, and leaves the one already taken.
    const file = event.dataTransfer?.files?.[0]
    if (file && !this.props.disabled) this.take(file)
  }
  clear(): void {
    this.empty()
    this.take(null)
    ;(this.refs.input as HTMLElement | undefined)?.focus()
  }
}
