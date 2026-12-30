import { Icon } from '@streamline-pulse/viewkrafter-kit'
import { CirclePlus } from 'lucide'
import { EditorPart } from '../base.ts'

/** The kind of block the editor draws where one is not finished, or not there. */
export const HOLE = 'editor-hole'

/** A place to fill: nothing is there yet, or what is there is not finished. */
export class Hole extends EditorPart {
  static override piece = 'editor-hole'
  static override template = 'editor.Hole'
  static override uses = [Icon]
  static override icons = { 'circle-plus': CirclePlus }
  static override xml = `
  <t t-name="editor.Hole">
    <div class="vk-editor-hole" t-att-data-wrong="props.block.code ? '' : null">
      <vk-icon name="props.block.code ? iconName({ part: 'block', value: { kind: props.block.of } }) : 'circle-plus'"/>
      <span t-if="props.block.code"><strong t-if="props.block.of" t-esc="kindName({ part: 'block', value: { kind: props.block.of } })"/> <t t-esc="sentence({ code: props.block.code, message: '' })"/></span>
      <span t-else="" t-esc="said('drop')"/>
    </div>
  </t>`
  static override css = `
vk-editor-hole { display: block; }
.vk-editor-hole { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 4.5rem; padding: 14px; border: 1px dashed var(--vk-color-control); border-radius: var(--vk-radius); color: var(--vk-color-muted); font-size: var(--vk-font-size); line-height: 1.4; }
.vk-editor-hole[data-wrong] { background: var(--vk-color-faint); color: var(--vk-color-text); }
.vk-editor-hole strong { display: block; font-weight: 600; }
.vk-editor-hole > vk-icon { flex: none; --vk-icon-size: 20px; }
`
}
