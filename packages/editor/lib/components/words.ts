import { Button, Field, Select, type Option } from '@streamline-pulse/viewkrafter-kit'
import { Bold, Italic } from 'lucide'
import { EditorPart } from '../base.ts'
import { readValue, writeValue, type Format, type Known, type Value } from '../value.ts'
import { labelOf, valuesIn, type Words as Said } from '../words.ts'

const FORMATS: Format[] = ['plain', 'date-short', 'date-long', 'date-month', 'moment', 'number', 'amount', 'capitals']

/** Words with values among them: each value is chosen in a list, with how it reads. */
export class Words extends EditorPart {
  static override piece = 'editor-words'
  static override template = 'editor.Words'
  static override uses = [Button, Field, Select]
  static override icons = { bold: Bold, italic: Italic }
  static override xml = `
  <t t-name="editor.Words">
    <div class="vk-editor-words">
      <vk-field label="props.label" hint="props.hint">
        <textarea class="vk-input vk-grows" t-att-rows="props.short ? 1 : 2" t-ref="text" t-att-value="text()" t-on-input="(ev) => typing(ev.target.value)" t-on-change="left"/>
      </vk-field>
      <div class="vk-editor-words__bar">
        <vk-select class="vk-editor-words__insert" options="choices()" value="null" placeholder="said('add-value')" label="said('add-value')" t-on-change="(ev) => insert(ev.detail)"/>
        <t t-if="!props.short">
          <vk-button variant="'ghost'" size="'sm'" icon="'bold'" label="said('bold')" title="said('bold')" t-on-pointerdown="(ev) => ev.preventDefault()" t-on-click="() => around('**')"/>
          <vk-button variant="'ghost'" size="'sm'" icon="'italic'" label="said('italic')" title="said('italic')" t-on-pointerdown="(ev) => ev.preventDefault()" t-on-click="() => around('*')"/>
        </t>
      </div>
      <div t-foreach="values()" t-as="one" t-key="one_index" class="vk-editor-words__value" role="group" t-att-aria-label="said('value-of') + ' ' + (one_index + 1)">
        <t t-if="one">
          <vk-select options="choices(one.path)" value="one.path" label="said('value-of')" t-on-change="(ev) => put(one_index, { path: ev.detail })"/>
          <vk-select options="formats(one)" value="one.how" label="said('property.format')" t-on-change="(ev) => put(one_index, { how: ev.detail })"/>
          <input t-if="one.how === 'amount'" class="vk-input" t-att-aria-label="said('currency')" t-att-title="said('currency')" t-att-value="currency(one)" t-on-change="(ev) => put(one_index, { with: coin(ev.target.value) })"/>
        </t>
        <input t-else="" class="vk-input vk-editor-code" spellcheck="false" t-att-aria-label="said('value-of') + ' · ' + said('condition-written')" t-att-value="given().values[one_index]" t-on-change="(ev) => write(one_index, ev.target.value)"/>
      </div>
    </div>
  </t>`
  static override css = `
vk-editor-words { display: block; min-width: 0; }
.vk-editor-words { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.vk-editor-words textarea { min-height: 0; max-height: 14rem; resize: none; field-sizing: content; }
.vk-editor-words__bar { display: flex; align-items: center; gap: 2px; }
.vk-editor-words__insert { flex: 1; }
.vk-editor-words__value { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; border-radius: var(--vk-radius); background: var(--vk-color-faint); }
.vk-editor-words__value > vk-select { flex: 1 1 100%; min-width: 0; }
.vk-editor-words__value > vk-select + vk-select { flex-basis: 8rem; }
.vk-editor-words__value > input { flex: 1 1 5rem; min-width: 0; }
.vk-editor-code { font-family: var(--vk-mono, ui-monospace, monospace); font-size: 0.8125rem; }
`

  given(): Said {
    return this.props.value as Said
  }
  /** What is being typed, a space at its end, a star not closed yet; and what it was read as. */
  private local: { text: string; read?: string } | undefined
  text(): string {
    const { text } = this.given()
    if (!this.local) return text
    this.local.read ??= text
    return this.local.read === text ? this.local.text : text
  }
  typing(text: string): void {
    this.local = { text }
    this.typed(text)
  }
  left(): void {
    this.local = undefined
    this.trigger('rest')
  }
  private known(): Known[] {
    return this.props.known as Known[]
  }
  private named = (path: string): string => (this.props.named as (path: string) => string)(path)
  private begin(path: string): string {
    return (this.props.begin as (path: string) => string)(path)
  }
  values(): (Value | null)[] {
    return this.given().values.map(readValue)
  }
  choices(own?: string): Option[] {
    const all = this.known().filter((one) => !one.list).map(({ path, sample }) => ({ value: path, label: this.named(path), ...(sample ? { description: sample.slice(0, 60) } : {}) }))
    return own === undefined || all.some((one) => one.value === own) ? all : [{ value: own, label: own }, ...all]
  }
  /** The ways that suit what the example has there. */
  formats({ path, how }: Value): Option[] {
    const sample = this.known().find((one) => one.path === path)?.sample ?? ''
    const fits: Format[] = /^\d{4}-\d\d-\d\dT/.test(sample) ? ['moment', 'date-short', 'date-long', 'date-month'] : /^\d{4}-\d\d-\d\d$/.test(sample) ? ['date-short', 'date-long', 'date-month'] : /^-?\d+(\.\d+)?$/.test(sample) ? ['plain', 'number', 'amount'] : sample ? ['plain', 'capitals'] : FORMATS
    return FORMATS.filter((one) => one === how || fits.includes(one)).map((how) => ({ value: how, label: this.said(`format.${how}`) }))
  }

  private tell(text: string, values: string[]): void {
    this.trigger('worded', { text, values })
  }
  typed(text: string): void {
    this.tell(text, valuesIn(text, this.given().values, (label) => this.begin(label), this.named))
  }
  insert(path: string | null): void {
    if (!path) return
    this.local = undefined
    const area = this.refs.text as HTMLTextAreaElement
    const [from, to] = [area.selectionStart, area.selectionEnd]
    const name = labelOf(path, this.named)
    this.typed(`${area.value.slice(0, from)}{${name}}${area.value.slice(to)}`)
    this.caret(from + name.length + 2)
  }
  around(mark: string): void {
    const area = this.refs.text as HTMLTextAreaElement
    const [from, to] = [area.selectionStart, area.selectionEnd]
    if (from === to) return
    this.local = undefined
    this.typed(`${area.value.slice(0, from)}${mark}${area.value.slice(from, to)}${mark}${area.value.slice(to)}`)
    this.caret(to + mark.length * 2)
  }
  private caret(at: number): void {
    setTimeout(() => {
      const area = this.refs.text as HTMLTextAreaElement | undefined
      area?.focus()
      area?.setSelectionRange(at, at)
    })
  }
  put(index: number, change: Partial<Value>): void {
    const next = { ...this.values()[index]!, ...change }
    if (change.path) return this.write(index, this.begin(change.path))
    if (change.how) delete next.with
    if (next.how === 'amount') next.with ??= this.known().find((one) => /currency|devise/i.test(one.path) && !one.list)?.path ?? "'EUR'"
    this.write(index, writeValue(next))
  }
  /** Each `{…}` says the name of its value: another value, another name. */
  write(index: number, expression: string): void {
    this.local = undefined
    const { text, values } = this.given()
    const label = labelOf(expression, this.named)
    let n = 0
    const next = text.replace(/\\.|\{(?:\\.|[^{}\\])*\}/gs, (one) => (one.startsWith('{') && n++ === index ? `{${label}}` : one))
    this.tell(next, values.with(index, expression))
    this.trigger('rest')
  }
  currency({ with: more = '' }: Value): string {
    return more.replace(/^'|'$/g, '')
  }
  coin(typed: string): string {
    const word = typed.trim()
    return this.known().some((one) => one.path === word) ? word : `'${word.toUpperCase().replace(/[^A-Z]/g, '')}'`
  }
}
