import type { FieldMeta } from '@streamline-pulse/viewkrafter-core'
import { Button, Select, type Option } from '@streamline-pulse/viewkrafter-kit'
import { Plus, X } from 'lucide'
import { EditorPart } from '../base.ts'
import { readCondition, writeCondition, type Clause, type Compare } from '../condition.ts'

const NUMBERS = ['integer', 'float', 'number', 'money', 'percent']

/** When something shows: fields, how each is compared, and a value. A condition it cannot say so is changed as it is written. */
export class Condition extends EditorPart {
  static override piece = 'editor-condition'
  static override template = 'editor.Condition'
  static override uses = [Button, Select]
  static override icons = { plus: Plus, x: X }
  static override xml = `
  <t t-name="editor.Condition">
    <div class="vk-editor-condition" role="group" t-att-aria-label="props.label">
      <t t-if="clauses()">
        <div t-foreach="clauses()" t-as="one" t-key="one_index" class="vk-editor-condition__one">
          <div class="vk-editor-condition__row">
            <vk-select t-if="fields().length" options="fields()" value="one.field" label="said('field')" t-on-change="(ev) => put(one_index, { field: ev.detail })"/>
            <input t-else="" class="vk-input" t-att-value="one.field" t-att-aria-label="said('field')" t-on-input="(ev) => put(one_index, { field: ev.target.value })"/>
            <vk-button variant="'ghost'" size="'sm'" icon="'x'" label="said('remove')" t-on-click="() => leave(one_index)"/>
          </div>
          <div class="vk-editor-condition__row">
            <vk-select options="ways(one)" value="one.how" label="said('condition')" t-on-change="(ev) => put(one_index, { how: ev.detail })"/>
            <t t-if="!['full', 'empty'].includes(one.how)">
              <vk-select t-if="choices(one).length" options="choices(one)" value="String(one.value)" label="said('value-of')" t-on-change="(ev) => put(one_index, { value: ev.detail })"/>
              <input t-else="" class="vk-input" t-att-type="numeric(one) ? 'number' : 'text'" t-att-value="one.value" t-att-aria-label="said('value-of')" t-on-input="(ev) => put(one_index, { value: ev.target.value })"/>
            </t>
          </div>
        </div>
        <vk-button variant="'outline'" size="'sm'" icon="'plus'" text="said('condition-add')" t-on-click="more"/>
      </t>
      <textarea t-else="" class="vk-input vk-grows vk-editor-code" rows="2" spellcheck="false" t-att-aria-label="props.label + ' · ' + said('condition-written')" t-att-value="props.value" t-on-input="(ev) => trigger('stated', ev.target.value.trim() ? ev.target.value : undefined)"/>
    </div>
  </t>`
  static override css = `
vk-editor-condition { display: block; }
.vk-editor-condition { display: grid; gap: 8px; justify-items: start; }
.vk-editor-condition__one { display: grid; gap: 6px; width: 100%; padding: 8px; border-radius: var(--vk-radius); background: var(--vk-color-faint); }
.vk-editor-condition__row { display: flex; align-items: center; gap: 6px; }
.vk-editor-condition__row > :is(vk-select, input) { flex: 1 1 0; min-width: 0; }
.vk-editor-code { font-family: var(--vk-mono, ui-monospace, monospace); font-size: 0.8125rem; }
`

  private get scope(): string {
    return String(this.props.scope)
  }
  private get metas(): FieldMeta[] {
    return this.scope === 'params' ? [] : ((this.props.fields as FieldMeta[] | undefined) ?? [])
  }
  clauses(): Clause[] | null {
    return readCondition(String(this.props.value ?? ''), this.scope)
  }
  fields(): Option[] {
    return this.metas.map((f) => ({ value: f.name, label: this.localized(f.label) || f.name }))
  }
  private field(clause: Clause): FieldMeta | undefined {
    return this.metas.find((f) => f.name === clause.field)
  }
  numeric(clause: Clause): boolean {
    return NUMBERS.includes(this.field(clause)?.type ?? '')
  }
  ways(clause: Clause): Option[] {
    const field = this.field(clause)
    const all: Compare[] = ['full', 'empty', 'eq', 'ne', ...((!field || this.numeric(clause) || ['date', 'datetime'].includes(field.type) ? ['gt', 'gte', 'lt', 'lte'] : []) as Compare[])]
    return all.map((how) => ({ value: how, label: field?.type === 'boolean' && (how === 'full' || how === 'empty') ? this.said(how === 'full' ? 'yes' : 'no') : this.said(`op_${how}`) }))
  }
  choices(clause: Clause): Option[] {
    return (this.field(clause)?.options ?? []).map((one) => (typeof one === 'string' ? { value: one, label: one } : { value: one.value, label: this.localized(one.label) || one.value }))
  }

  private tell(clauses: Clause[]): void {
    this.trigger('stated', clauses.length ? writeCondition(clauses, this.scope) : undefined)
  }
  put(index: number, change: Partial<Clause>): void {
    this.tell(
      this.clauses()!.map((one, i) => {
        if (i !== index) return one
        const next = { ...one, ...change }
        if (change.field !== undefined && change.field !== one.field) delete next.value
        if (next.how === 'full' || next.how === 'empty') delete next.value
        else if (this.numeric(next)) next.value = Number(next.value ?? 0) || 0
        else next.value = String(next.value ?? this.choices(next)[0]?.value ?? '')
        return next
      }),
    )
  }
  leave(index: number): void {
    this.tell(this.clauses()!.filter((_, i) => i !== index))
  }
  more(): void {
    this.tell([...this.clauses()!, { field: this.metas.find((f) => f.name !== 'id')?.name ?? 'id', how: 'full' }])
  }
}
