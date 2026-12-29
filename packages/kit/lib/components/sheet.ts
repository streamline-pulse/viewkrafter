import { Overlay, windowXml } from '../overlay.ts'
import { Dialog } from './dialog.ts'

/** A panel that slides over a side of the page, to read or change something without leaving the list behind it. */
export class Sheet extends Overlay {
  static override piece = 'sheet'
  static override template = 'kit.Sheet'
  // It shares the head, the body and the foot of a dialog.
  static override uses = [Dialog]
  static override xml = windowXml('kit.Sheet', 'vk-sheet-layer', `t-att-class="names('sheet', props.side === 'left' ? 'left' : '')" t-att-style="props.width ? '--vk-sheet-width:' + props.width : null"`)
  static override css = `
.vk-sheet-layer { position: fixed; inset: 0; z-index: var(--vk-layer); background: var(--vk-color-veil); animation: vk-fade 120ms ease-out; }
.vk-sheet { position: absolute; top: 0; bottom: 0; right: 0; width: min(100%, var(--vk-sheet-width, 28rem)); background: var(--vk-color-surface); color: var(--vk-color-text); border-left: 1px solid var(--vk-color-border); box-shadow: var(--vk-shadow); display: flex; flex-direction: column; outline: none; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); animation: vk-slide 160ms ease-out; }
.vk-sheet > .vk-dialog__body { flex: 1; }
.vk-sheet--left { left: 0; right: auto; border-left: 0; border-right: 1px solid var(--vk-color-border); animation-name: vk-slide-left; }
@keyframes vk-slide { from { transform: translateX(24px); opacity: 0.6; } }
@keyframes vk-slide-left { from { transform: translateX(-24px); opacity: 0.6; } }
`
}
