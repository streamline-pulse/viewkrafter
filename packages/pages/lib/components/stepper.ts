import { Check } from 'lucide'
import { Icon } from '@streamline-pulse/viewkrafter-kit'
import { PagePart } from '../base.ts'

/** One stage of a work. */
export interface Stage {
  key: string
  label: string
  /** Where it stands: `done`, `todo`, or `stopped` when something is wrong there. */
  state?: 'done' | 'todo' | 'stopped'
  /** A word under its label: who, when. */
  hint?: string
}

/**
 * The stages of a work, and the one that is shown. By itself, it follows an assistant: what is done
 * can be opened again, what comes next cannot. With `free`, every stage opens: a work that several
 * people carry on over days.
 */
export class Stepper extends PagePart {
  static override piece = 'stepper'
  static override template = 'pages.Stepper'
  static override uses = [Icon]
  static override icons = { check: Check }
  static override xml = `
  <t t-name="pages.Stepper">
    <nav class="vk-stepper" t-att-aria-label="props.label || said('steps')">
      <ol>
        <li t-foreach="props.items || []" t-as="item" t-key="item.key" t-att-data-stage="item.key" t-att-data-state="item.key === props.active ? 'current' : (item.state || 'todo')">
          <button type="button" t-att-disabled="!opens(item)" t-att-aria-current="item.key === props.active ? 'step' : null" t-on-click="() => trigger('change', item.key)">
            <span class="vk-stepper__dot" aria-hidden="true"><vk-icon t-if="item.state === 'done' &amp;&amp; item.key !== props.active" name="'check'"/><t t-else="" t-esc="item_index + 1"/></span>
            <span class="vk-stepper__words"><span t-esc="item.label"/><small t-if="item.hint" t-esc="item.hint"/></span>
          </button>
        </li>
      </ol>
    </nav>
  </t>`
  static override css = `
vk-stepper { display: block; flex: none; min-width: 0; }
.vk-stepper ol { list-style: none; margin: 0; padding: 0; display: flex; gap: 4px; overflow-x: auto; }
.vk-stepper li { flex: 1 1 0; min-width: max-content; }
.vk-stepper button { font: inherit; font-size: var(--vk-font-size); width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 0; border-radius: var(--vk-radius); background: none; color: var(--vk-color-muted); text-align: left; cursor: pointer; }
.vk-stepper button:disabled { cursor: default; }
.vk-stepper button:not(:disabled):hover { background: var(--vk-color-hover); }
.vk-stepper button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-stepper__dot { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 999px; border: 1px solid var(--vk-color-control); font-size: var(--vk-font-size-sm); font-weight: 600; font-variant-numeric: tabular-nums; --vk-icon-size: 14px; }
.vk-stepper__words { display: grid; line-height: 1.35; }
.vk-stepper__words small { font-size: var(--vk-font-size-sm); font-weight: 400; }
.vk-stepper [data-state='current'] button { background: var(--vk-color-selected); color: var(--vk-color-text); font-weight: 600; }
.vk-stepper [data-state='current'] .vk-stepper__dot { background: var(--vk-color-primary); border-color: var(--vk-color-primary); color: var(--vk-color-on-primary); }
.vk-stepper [data-state='done'] button { color: var(--vk-color-text); }
.vk-stepper [data-state='done'] .vk-stepper__dot { background: var(--vk-color-subtle); border-color: transparent; }
.vk-stepper [data-state='stopped'] .vk-stepper__dot { background: var(--vk-color-danger-soft); border-color: transparent; color: var(--vk-color-danger-ink); }
@media (max-width: 640px) {
  .vk-stepper li { flex: none; }
  .vk-stepper li:not([data-state='current']) .vk-stepper__words { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
`

  opens(item: Stage): boolean {
    return item.key !== this.props.active && (this.props.free === true || item.state === 'done' || item.state === 'stopped')
  }
}
