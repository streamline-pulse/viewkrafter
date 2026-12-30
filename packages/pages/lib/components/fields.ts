import type { ModelMeta, PageField, Row } from '@streamline-pulse/viewkrafter-core'
import { Button, Field, FileDrop, Select, Texts, type Option } from '@streamline-pulse/viewkrafter-kit'
import { RotateCcw } from 'lucide'
import { PagePart } from '../base.ts'
import { Placed } from '../placed.ts'

/** Where the value of a setting comes from, when it is not from here. */
export interface Origin {
  /** Who gives it: the group, the organisation. */
  from: unknown
  /** Its value there. */
  value?: unknown
  /** It is decided there: nothing is changed here. */
  locked?: boolean
}

const NUMBERS = ['integer', 'float', 'number', 'money']
const TYPED: Record<string, string> = { date: 'date', datetime: 'datetime-local', time: 'time', email: 'email', url: 'url', tel: 'tel' }

/** A field, its type known. */
type Asked = PageField & { type: string }

/** A field as a person fills it, from what the model says and what the page adds. */
export function completed(field: PageField | string, model?: ModelMeta): Asked {
  const own = typeof field === 'string' ? ({ name: field } as PageField) : field
  const known = model?.fields.find((f) => f.name === own.name)
  return { type: 'text', ...known, ...Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined)) } as Asked
}

/**
 * The fields a person fills, drawn from what describes them. The page holds `values`, and hears
 * `change`: `{ name, value, values }`, a number as a number, an emptied field as `null`.
 */
export class Fields extends PagePart {
  static override piece = 'fields'
  static override template = 'pages.Fields'
  static override uses = [Field, Select, Texts, FileDrop, Button, Placed]
  static override icons = { 'rotate-ccw': RotateCcw }
  static override xml = `
  <t t-name="pages.Fields">
    <div class="vk-fields" t-att-data-columns="props.columns">
      <div t-foreach="asked()" t-as="field" t-key="field.name" class="vk-fields__one" t-att-data-field="field.name" t-att-data-wide="wide(field) ? '' : null">
        <label t-if="field.type === 'boolean'" class="vk-fields__check">
          <input type="checkbox" t-att-checked="value(field) === true" t-att-disabled="closed(field)" t-att-aria-invalid="error(field) ? 'true' : null" t-on-change.stop="(ev) => set(field, ev.target.checked)"/>
          <span><strong><t t-esc="label(field)"/><span t-if="field.required" class="vk-fields__star" aria-hidden="true"> *</span></strong><small t-if="field.help" t-esc="localized(field.help)"/><small t-if="error(field)" class="vk-fields__error" role="alert" t-esc="error(field)"/></span>
        </label>
        <vk-field t-else="" label="label(field)" hint="localized(field.help)" error="error(field)" required="field.required" t-on-change.stop="() => null">
          <vk-placed t-if="field.tag" tag="field.tag" give="{ value: value(field), field: field, disabled: closed(field), record: props.record, error: error(field) }" t-on-change="(ev) => set(field, ev.detail)"/>
          <vk-texts t-elif="field.type === 'texts'" value="value(field)" name="field.name" label="label(field)" disabled="closed(field)" t-on-change="(ev) => set(field, ev.detail)"/>
          <vk-select t-elif="options(field).length" options="options(field)" value="chosen(field)" clearable="!field.required" disabled="closed(field)" t-on-change="(ev) => pick(field, ev.detail)"/>
          <vk-file t-elif="field.type === 'file'" disabled="closed(field)" t-on-change="(ev) => set(field, ev.detail)"/>
          <textarea t-elif="field.type === 'longtext'" class="vk-input vk-grows" rows="3" t-att-required="field.required" t-att-disabled="closed(field)" t-att-value="text(field)" t-on-input="(ev) => type(field, ev.target.value)"/>
          <input t-elif="field.sensitive" class="vk-input" type="password" autocomplete="new-password" t-att-required="field.required" t-att-placeholder="props.stored &amp;&amp; props.stored.includes(field.name) ? '••••••••' : ''" t-att-disabled="closed(field)" t-att-value="text(field)" t-on-input="(ev) => type(field, ev.target.value)"/>
          <input t-else="" class="vk-input" t-att-type="kind(field)" t-att-inputmode="mode(field)" t-att-required="field.required" t-att-disabled="closed(field)" t-att-value="text(field)" t-on-input="(ev) => type(field, ev.target.value)"/>
        </vk-field>
        <p t-if="origin(field)" class="vk-fields__origin">
          <span t-esc="told(field)"/>
          <vk-button t-if="released(field)" variant="'link'" size="'sm'" icon="'rotate-ccw'" text="said('release', { from: localized(origin(field).from) })" data-release="" t-on-click="() => set(field, null)"/>
        </p>
      </div>
      <t t-slot="default"/>
    </div>
  </t>`
  static override css = `
vk-fields { display: block; min-width: 0; container-type: inline-size; }
.vk-fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.vk-fields__one { min-width: 0; }
.vk-fields__check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; color: var(--vk-color-text); }
.vk-fields__check input { flex: none; width: 1.1rem; height: 1.1rem; margin: 1px 0 0; accent-color: var(--vk-color-primary); }
.vk-fields__check input:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-fields__check span { display: grid; gap: 2px; font-size: var(--vk-font-size); line-height: 1.4; }
.vk-fields__check strong span { display: inline; }
.vk-fields__check small { color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-fields__star { color: var(--vk-color-danger-ink); }
.vk-fields__check .vk-fields__error { color: var(--vk-color-danger-ink); }
.vk-fields__origin { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 6px 0 0; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
@container (min-width: 36rem) {
  .vk-fields[data-columns='2'] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .vk-fields[data-columns='2'] > [data-wide] { grid-column: 1 / -1; }
}
`

  /** What was typed last and is no number yet, `3.`, stays as it is typed. */
  private raw = this.useState({ name: '', text: '', value: undefined as unknown })

  private values(): Row {
    return (this.props.values as Row | undefined) ?? {}
  }
  private origins(): Record<string, Origin> {
    return (this.props.origins as Record<string, Origin> | undefined) ?? {}
  }

  /** In a window that opens, the keyboard goes to the first field, once each is drawn. */
  override mounted(): void {
    if (!this.props.focusFirst) return
    setTimeout(() => {
      const at = (this.getRootNode() as Document | ShadowRoot).activeElement
      if (!at || !this.contains(at)) this.querySelector<HTMLElement>(':is(input, textarea, button):enabled')?.focus()
    })
  }

  asked(): Asked[] {
    const model = this.props.model as ModelMeta | undefined
    return ((this.props.fields as (PageField | string)[] | undefined) ?? []).map((f) => completed(f, model)).filter((f) => this.holds(f.when, { values: this.values(), record: this.props.record }))
  }

  label(field: Asked): string {
    return this.localized(field.label) || field.name
  }
  value(field: Asked): unknown {
    const own = this.values()[field.name]
    return own === undefined || own === null ? (this.origin(field)?.value ?? own) : own
  }
  error(field: Asked): string {
    return ((this.props.errors as Record<string, string> | undefined) ?? {})[field.name] ?? ''
  }
  closed(field: Asked): boolean {
    return Boolean(this.props.disabled || field.readonly || this.origin(field)?.locked)
  }
  wide(field: Asked): boolean {
    return ['longtext', 'texts', 'file', 'boolean'].includes(field.type)
  }

  origin(field: Asked): Origin | undefined {
    return this.origins()[field.name]
  }
  /** Changed here, although another gives it a value. */
  private own(field: Asked): boolean {
    const own = this.values()[field.name]
    return own !== undefined && own !== null
  }
  told(field: Asked): string {
    const origin = this.origin(field)!
    if (!origin.locked && this.own(field)) return this.said('own-value')
    return this.said(origin.locked ? 'locked' : 'taken-from', { from: this.localized(origin.from) })
  }
  released(field: Asked): boolean {
    return this.own(field) && !this.origin(field)?.locked && !this.props.disabled
  }

  options(field: Asked): Option[] {
    return (field.options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: this.localized(o.label) || o.value }))
  }
  chosen(field: Asked): string | null {
    const value = this.value(field)
    return value === undefined || value === null ? null : String(value)
  }
  pick(field: Asked, value: string | null): void {
    this.set(field, value !== null && NUMBERS.includes(field.type) ? Number(value) : value)
  }

  kind(field: Asked): string {
    return TYPED[field.type] ?? 'text'
  }
  mode(field: Asked): string | null {
    return field.type === 'integer' ? 'numeric' : NUMBERS.includes(field.type) ? 'decimal' : null
  }

  text(field: Asked): string {
    const value = this.value(field)
    if (this.raw.name === field.name && Object.is(this.raw.value, value)) return this.raw.text
    if (value === undefined || value === null) return ''
    // What a browser takes in these fields: no zone, no seconds.
    if (field.type === 'datetime') return String(value).slice(0, 16)
    return field.type === 'date' ? String(value).slice(0, 10) : String(value)
  }
  type(field: Asked, text: string): void {
    let value: unknown = text === '' ? null : text
    if (value !== null && NUMBERS.includes(field.type)) {
      const n = Number(text.replace(/[\s\u202f]/g, '').replace(',', '.'))
      value = text.trim() === '' ? null : Number.isFinite(n) ? n : text
    }
    Object.assign(this.raw, { name: field.name, text, value })
    this.set(field, value)
  }

  set(field: Asked, value: unknown): void {
    this.trigger('change', { name: field.name, value, values: { ...this.values(), [field.name]: value } })
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** What is missing or wrong in what was filled, by field, in the language of the person. */
export function problemsOf(part: PagePart, fields: readonly (PageField | string)[], values: Row, model?: ModelMeta): Record<string, string> {
  const out: Record<string, string> = {}
  for (const field of fields.map((f) => completed(f, model))) {
    if (field.readonly || !part.holds(field.when, { values, record: part.props.record })) continue
    const value = values[field.name]
    const empty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && !value.length)
    if (empty || (field.type === 'boolean' && value === false)) {
      if (field.required) out[field.name] = part.said('required')
    } else if (NUMBERS.includes(field.type) && typeof value !== 'number') out[field.name] = part.said('wrong-number')
    else if (field.type === 'integer' && !Number.isInteger(value)) out[field.name] = part.said('wrong-number')
    else if (field.type === 'email' && !EMAIL.test(String(value))) out[field.name] = part.said('wrong-email')
    else if (field.type === 'url' && !URL.canParse(String(value))) out[field.name] = part.said('wrong-url')
  }
  return out
}

/** What was filled in the fields that show: those a condition hides are left out. */
export function answersOf(part: PagePart, fields: readonly (PageField | string)[], values: Row, model?: ModelMeta): Row {
  const shown = fields.map((f) => completed(f, model)).filter((f) => !f.readonly && part.holds(f.when, { values, record: part.props.record }))
  return Object.fromEntries(shown.flatMap((f) => (values[f.name] === undefined ? [] : [[f.name, values[f.name]]])))
}
