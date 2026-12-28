import { KitComponent } from '../kit.ts'
import { Field } from './field.ts'
import { Select, type Option } from './select.ts'
import { Texts } from './texts.ts'

/** What a part of the application says of one of its settings. */
export interface SettingDeclaration {
  /** `text` when not said. */
  type?: 'text' | 'longtext' | 'integer' | 'float' | 'boolean' | 'enum' | 'secret'
  /** In one language, or in several. */
  label?: string | Record<string, string>
  help?: string | Record<string, string>
  /** The choices of an `enum`. */
  options?: (string | { value: string; label: string | Record<string, string> })[]
  /** The text is written in each language of the application. */
  localized?: boolean
  value?: unknown
  /** A secret never shows: whether one is stored. */
  set?: boolean
}

/**
 * One setting, drawn from what declares it. `value` is what the page holds until it saves;
 * `change` gives the new one: a number as a number, an emptied field as null.
 */
export class Setting extends KitComponent {
  static override piece = 'setting'
  static override template = 'kit.Setting'
  static override uses = [Field, Texts, Select]
  static override xml = `
  <t t-name="kit.Setting">
    <label t-if="kind() === 'boolean'" class="vk-setting--check" t-att-data-setting="props.name">
      <input type="checkbox" t-att-checked="shown() === true" t-att-disabled="props.disabled" t-on-change.stop="(ev) => change(ev.target.checked)"/>
      <span><strong t-esc="label()"/><small t-if="hint()" t-esc="hint()"/></span>
    </label>
    <vk-field t-else="" label="label()" hint="hint()" error="props.error" t-att-data-setting="props.name" t-on-change.stop="() => null">
      <vk-texts t-if="kind() === 'texts'" value="shown()" name="props.name" label="label()" multiline="declared().type === 'longtext'" disabled="props.disabled" t-on-change="(ev) => change(ev.detail)"/>
      <vk-select t-elif="kind() === 'enum'" options="options()" value="input()" disabled="props.disabled" t-on-change="(ev) => change(ev.detail)"/>
      <textarea t-elif="kind() === 'longtext'" class="vk-input" rows="3" t-att-disabled="props.disabled" t-att-value="input()" t-on-input="(ev) => change(ev.target.value)"/>
      <input t-elif="kind() === 'secret'" class="vk-input" type="password" autocomplete="new-password" t-att-placeholder="declared().set ? '••••••••' : ''" t-att-disabled="props.disabled" t-att-value="props.value || ''" t-on-input="(ev) => change(ev.target.value)"/>
      <input t-elif="kind() === 'number'" class="vk-input" type="text" t-att-inputmode="declared().type === 'integer' ? 'numeric' : 'decimal'" t-att-value="input()" t-att-disabled="props.disabled" t-on-input="(ev) => change(ev.target.value)"/>
      <input t-else="" class="vk-input" type="text" t-att-value="input()" t-att-disabled="props.disabled" t-on-input="(ev) => change(ev.target.value)"/>
    </vk-field>
  </t>`
  static override css = `
vk-setting { display: block; min-width: 0; }
.vk-setting--check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; color: var(--vk-color-text); }
.vk-setting--check input { flex: none; width: 1.1rem; height: 1.1rem; margin: 1px 0 0; accent-color: var(--vk-color-primary); }
.vk-setting--check input:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-setting--check span { display: grid; gap: 2px; font-size: var(--vk-font-size); line-height: 1.4; }
.vk-setting--check small { color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
`

  declared(): SettingDeclaration {
    return (this.props.setting as SettingDeclaration | undefined) ?? {}
  }
  shown(): unknown {
    return this.props.value === undefined ? this.declared().value : this.props.value
  }

  kind(): string {
    const { type = 'text', localized } = this.declared()
    if (localized) return 'texts'
    return type === 'integer' || type === 'float' ? 'number' : type
  }

  label(): string {
    return this.localized(this.props.label ?? this.declared().label) || String(this.props.name ?? '')
  }
  hint(): string {
    const help = this.localized(this.props.hint ?? this.declared().help)
    return this.kind() === 'secret' && this.declared().set ? `${help} ${this.said('value-stored')}`.trim() : help
  }
  options(): Option[] {
    return (this.declared().options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: this.localized(o.label) }))
  }

  /** What was typed last and is no number yet, `3.`, stays as it is typed. */
  private raw: { text: string; value: unknown } | null = null
  input(): string {
    const value = this.shown()
    if (this.raw && Object.is(this.raw.value, value)) return this.raw.text
    return value === null || value === undefined ? '' : String(value)
  }

  change(raw: unknown): void {
    const value = this.read(raw)
    this.raw = this.kind() === 'number' ? { text: String(raw), value } : null
    this.trigger('change', value)
  }

  private read(raw: unknown): unknown {
    const kind = this.kind()
    if (kind === 'boolean') return raw === true
    if (kind === 'texts') return Object.keys(raw as object).length ? raw : null
    const text = String(raw ?? '')
    if (text.trim() === '') return null
    if (kind !== 'number') return text
    const n = Number(text.replace(/[\s\u202f]/g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : text.trim()
  }
}
