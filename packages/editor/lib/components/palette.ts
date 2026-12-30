import { Icon } from '@streamline-pulse/viewkrafter-kit'
import { EditorPart } from '../base.ts'

/** What the palette offers, group by group. */
export interface Offered {
  name: string
  label: string
  kinds: { name: string; label: string; icon: string; says: string }[]
}

/** What may be added. One is pressed, or carried to its place. */
export class Palette extends EditorPart {
  static override piece = 'editor-palette'
  static override template = 'editor.Palette'
  static override uses = [Icon]
  static override xml = `
  <t t-name="editor.Palette">
    <div class="vk-editor-palette">
      <p class="vk-editor-palette__where" t-esc="props.where"/>
      <div t-foreach="groups()" t-as="group" t-key="group.name" role="group" t-att-aria-label="group.label">
        <h3 t-esc="group.label"/>
        <div class="vk-editor-palette__kinds">
          <button t-foreach="group.kinds" t-as="kind" t-key="kind.name" type="button" t-att-title="kind.says" t-att-data-kind="kind.name" t-on-pointerdown="(ev) => trigger('carry', { event: ev, kind: kind.name })" t-on-click="(ev) => press(ev, kind.name)">
            <vk-icon name="kind.icon"/><span t-esc="kind.label"/>
          </button>
        </div>
      </div>
    </div>
  </t>`
  static override css = `
vk-editor-palette { display: block; }
.vk-editor-palette { display: grid; gap: 12px; padding: 0 12px 14px; }
.vk-editor-palette__where { margin: 0; color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); line-height: 1.4; overflow-wrap: anywhere; }
.vk-editor-palette h3 { margin: 0 0 6px; font-size: var(--vk-font-size-sm); font-weight: 600; color: var(--vk-color-muted); }
.vk-editor-palette__kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 4px; }
.vk-editor-palette__kinds button { display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 2.125rem; padding: 4px 7px; border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius); background: var(--vk-color-surface); color: var(--vk-color-text); font: inherit; font-size: var(--vk-font-size-sm); font-weight: 500; line-height: 1.2; text-align: start; cursor: grab; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; --vk-icon-size: 16px; }
.vk-editor-palette__kinds button > span { min-width: 0; overflow-wrap: anywhere; }
.vk-editor-palette__kinds button > vk-icon { flex: none; color: var(--vk-color-muted); }
.vk-editor-palette__kinds button:hover { background: var(--vk-color-subtle); border-color: var(--vk-color-border-strong); }
@media (pointer: coarse) { .vk-editor-palette__kinds { grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); } .vk-editor-palette__kinds button { min-height: 2.75rem; } }
.vk-editor-palette__kinds button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 1px; }
`

  groups(): Offered[] {
    return this.props.groups as Offered[]
  }

  /** From the keyboard: the pointer says it as it is let go. */
  press(event: MouseEvent, kind: string): void {
    if (event.detail === 0) this.trigger('add', kind)
  }
}
