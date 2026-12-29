import { markup, prefixed, type Markup } from '@streamline-pulse/viewkrafter-templates'
import { CircleQuestionMark } from 'lucide'
import { svgIcon } from '../icons.ts'
import { KitComponent } from '../kit.ts'

/** An icon known by its name. It says nothing to a screen reader unless it has a `label`. */
export class Icon extends KitComponent {
  static override piece = 'icon'
  static override template = 'kit.Icon'
  static override icons = { 'circle-question-mark': CircleQuestionMark }
  static override xml = `
  <t t-name="kit.Icon"><t t-out="svg()"/><span t-if="props.label" class="vk-sr" t-esc="props.label"/></t>`
  static override css = `
vk-icon { display: inline-flex; position: relative; flex: none; line-height: 0; }
vk-icon svg { width: var(--vk-icon-size, 16px); height: var(--vk-icon-size, 16px); }
.vk-spin { animation: vk-spin 0.8s linear infinite; }
@keyframes vk-spin { to { transform: rotate(360deg); } }
`

  svg(): Markup {
    return markup(svgIcon(String(this.props.name ?? ''), Number(this.props.size ?? 16)))
  }

  /** A size given to one icon wins over that of what holds it. */
  override patched(): void {
    if (this.props.size !== undefined) this.style.setProperty(`--${prefixed('icon-size')}`, `${Number(this.props.size)}px`)
  }
}
