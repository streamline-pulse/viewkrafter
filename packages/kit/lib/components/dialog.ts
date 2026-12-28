import { X } from 'lucide'
import { Overlay, WINDOW_CSS, windowXml } from '../overlay.ts'
import { Button } from './button.ts'

/** A window in the middle of the page, for what the person must finish or leave before going on. */
export class Dialog extends Overlay {
  static override piece = 'dialog'
  static override template = 'kit.Dialog'
  static override uses = [Button]
  static override icons = { x: X }
  static override xml = windowXml('kit.Dialog', 'vk-overlay', `class="vk-dialog" t-att-style="props.width ? '--vk-dialog-width:' + props.width : null"`)
  static override css = `${WINDOW_CSS}
.vk-overlay { position: fixed; inset: 0; background: var(--vk-color-veil); z-index: var(--vk-layer); display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 16px; animation: vk-fade 120ms ease-out; }
.vk-dialog { background: var(--vk-color-surface); color: var(--vk-color-text); border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius-lg); box-shadow: var(--vk-shadow); width: min(100%, var(--vk-dialog-width, 32rem)); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; outline: none; }
`
}
