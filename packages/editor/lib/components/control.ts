import type { FieldMeta, FilterOperator, QueryFilter, ViewError } from '@streamline-pulse/viewkrafter-core'
import { ruleOf } from '@streamline-pulse/viewkrafter-core'
import { Button, Field, Icon, Select, Texts, type Option } from '@streamline-pulse/viewkrafter-kit'
import { registry } from '@streamline-pulse/viewkrafter-templates'
import { ChevronRight, GripVertical, LayoutDashboard, Pencil, Plus, X } from 'lucide'
import { EditorPart } from '../base.ts'
import { carry } from '../carry.ts'
import { scopeAt } from '../format.ts'
import { readPath, valueAt, within, type Path } from '../json-text.ts'
import { Condition } from './condition.ts'

type Json = Record<string, unknown>

/** What a property is asked with. */
type Sort = 'label' | 'text' | 'flag' | 'one' | 'many' | 'rows' | 'filters' | 'order' | 'size' | 'condition' | 'code' | 'options' | 'pairs' | 'json' | 'part' | 'cells'

const LONG = ['text', 'description', 'explain', 'help', 'hint']
const OPERATORS: FilterOperator[] = ['eq', 'ne', 'contains', 'gt', 'gte', 'lt', 'lte']
/** The lists of parts that are a field each: one is added by choosing it. */
const FIELDS: Record<string, string> = { column: 'field', facet: 'field', fact: 'field', entry: 'field', field: 'name' }

let lists = 0

/** One property of what is chosen, asked in the way that suits it. What it is not is left to the page as it is written. */
export class Control extends EditorPart {
  static override piece = 'editor-control'
  static override template = 'editor.Control'
  static override uses = [Button, Condition, Field, Icon, Select, Texts]
  static override icons = { 'chevron-right': ChevronRight, 'grip-vertical': GripVertical, 'layout-dashboard': LayoutDashboard, pencil: Pencil, plus: Plus, x: X }
  static override xml = `
  <templates>
  <t t-name="editor.Control">
    <t t-set="sort" t-value="sort()"/>
    <label t-if="sort === 'flag'" class="vk-editor-control__flag"><input type="checkbox" t-att-checked="value() === true" t-on-change="(ev) => set(ev.target.checked || undefined)"/><span t-esc="label()"/></label>
    <div t-elif="['rows', 'many', 'filters', 'order', 'options', 'pairs', 'condition', 'cells', 'part'].includes(sort)" class="vk-editor-control" role="group" t-att-aria-label="label()">
      <span class="vk-field__label"><t t-esc="label()"/><span t-if="required()" class="vk-field__required" aria-hidden="true"> *</span></span>
      <t t-call="editor.ControlBody"/>
      <span t-if="hint()" class="vk-field__hint" t-esc="hint()"/>
      <span t-if="wrong()" class="vk-field__error" t-esc="wrong()"/>
    </div>
    <vk-field t-else="" label="label()" hint="hint()" error="wrong()" required="required()">
      <vk-texts t-if="sort === 'label'" value="value()" label="label()" languages="languages()" multiline="long()" rows="2" t-on-change="(ev) => set(worded(ev.detail))" t-on-commit="rest"/>
      <div t-elif="sort === 'one'" class="vk-editor-control__pick"><vk-icon t-if="rule().kind === 'icon' &amp;&amp; value()" name="value()"/><vk-select options="options()" value="value()" clearable="!required()" t-on-change="(ev) => set(ev.detail || undefined)"/></div>
      <input t-elif="sort === 'size'" class="vk-input" type="number" min="1" t-att-value="value() ? value().size : ''" t-on-input="(ev) => set(Number(ev.target.value) &gt; 0 ? { size: Math.round(Number(ev.target.value)) } : undefined)" t-on-change="rest"/>
      <textarea t-elif="sort === 'json'" class="vk-input vk-grows vk-editor-code" rows="2" spellcheck="false" t-att-value="raw()" t-on-change="(ev) => json(ev.target.value)"/>
      <t t-else="">
        <input t-att-class="sort === 'code' ? 'vk-input vk-editor-code' : 'vk-input'" type="text" autocomplete="off" t-att-spellcheck="sort === 'code' ? 'false' : null" t-att-list="offers().length ? listId : null" t-att-value="value() === undefined ? '' : value()" t-on-input="(ev) => set(ev.target.value || undefined)" t-on-change="rest"/>
        <datalist t-if="offers().length" t-att-id="listId"><option t-foreach="offers()" t-as="offer" t-key="offer.value" t-att-value="offer.value" t-esc="offer.label"/></datalist>
      </t>
    </vk-field>
  </t>
  <t t-name="editor.ControlBody">
    <t t-if="sort === 'rows' || sort === 'many'">
      <ol t-if="items().length" class="vk-editor-rows" t-ref="rows">
        <li t-foreach="items()" t-as="item" t-key="item_index" t-att-data-drop="state.line === item_index ? 'before' : (state.line === items().length &amp;&amp; item_last ? 'after' : null)" t-on-keydown="(ev) => key(ev, item_index)">
          <span class="vk-editor-rows__grip" t-on-pointerdown="(ev) => grab(ev, item_index)"><vk-icon name="'grip-vertical'"/></span>
          <button t-if="sort === 'rows'" type="button" class="vk-editor-rows__open" t-att-data-wrong="itemWrong(item_index) ? '' : null" t-on-click="() => open(item_index)"><span t-esc="itemName(item)"/><vk-icon name="'chevron-right'"/></button>
          <button t-else="" type="button" class="vk-editor-rows__open" t-att-data-wrong="itemWrong(item_index) ? '' : null"><span t-esc="itemName(item)"/></button>
          <vk-button variant="'ghost'" size="'sm'" icon="'x'" label="said('remove') + ' · ' + itemName(item)" t-on-click="() => drop(item_index)"/>
        </li>
      </ol>
      <vk-select t-if="byField()" class="vk-editor-control__add" options="left()" value="null" placeholder="said('add-item')" label="said('part-add', { what: label() })" t-on-change="(ev) => addField(ev.detail)"/>
      <vk-button t-else="" variant="'outline'" size="'sm'" icon="'plus'" text="said('add-item')" label="said('part-add', { what: label() })" t-on-click="addItem"/>
    </t>
    <vk-editor-condition t-elif="sort === 'condition'" label="label()" value="value()" scope="scope()" fields="fields()" t-on-stated="(ev) => set(ev.detail)"/>
    <vk-button t-elif="sort === 'cells'" variant="'outline'" size="'sm'" icon="'layout-dashboard'" text="said('edit-dashboard')" t-on-click="() => trigger('dashboard', props.path.slice(0, -1))"/>
    <t t-elif="sort === 'part'">
      <vk-button t-if="value()" variant="'outline'" size="'sm'" icon="'pencil'" text="said('edit')" label="said('edit') + ' · ' + label()" t-on-click="() => trigger('choose', props.path)"/>
      <vk-button t-else="" variant="'outline'" size="'sm'" icon="'plus'" text="said(rule().of === 'record' ? 'record-open' : 'describe')" t-on-click="begin"/>
    </t>
    <t t-else="">
      <div t-foreach="items()" t-as="item" t-key="item_index" class="vk-editor-rows__free" t-att-data-sort="sort">
        <t t-if="sort === 'order' || sort === 'filters'">
          <vk-select t-if="fieldOptions().length" options="fieldOptions()" value="item.field" label="said('field')" t-on-change="(ev) => put(item_index, { field: ev.detail })"/>
          <input t-else="" class="vk-input" t-att-value="item.field" t-att-aria-label="said('field')" t-on-input="(ev) => put(item_index, { field: ev.target.value })"/>
          <vk-select t-if="sort === 'order'" options="directions()" value="item.dir || 'asc'" label="said('sort-by')" t-on-change="(ev) => put(item_index, { dir: ev.detail })"/>
          <t t-else="">
            <vk-select options="operators()" value="item.operator" label="said('condition')" t-on-change="(ev) => put(item_index, { operator: ev.detail })"/>
            <vk-select t-if="choicesOf(item.field).length" options="choicesOf(item.field)" value="item.value" label="said('value-of')" t-on-change="(ev) => put(item_index, { value: ev.detail })"/>
            <input t-else="" class="vk-input" t-att-value="item.value" t-att-aria-label="said('value-of')" t-on-input="(ev) => put(item_index, { value: typed(item.field, ev.target.value) })"/>
          </t>
        </t>
        <t t-elif="sort === 'options'">
          <input class="vk-input vk-editor-code" t-att-value="item.value" t-att-aria-label="said('value-of')" t-on-change="(ev) => put(item_index, { value: ev.target.value })"/>
          <vk-texts value="item.label" label="said('property.label')" languages="languages()" t-on-change="(ev) => put(item_index, { label: ev.detail })"/>
        </t>
        <t t-else="">
          <vk-select t-if="fieldOptions().length &amp;&amp; props.name === 'set'" options="fieldOptions()" value="item.name" label="said('field')" t-on-change="(ev) => pair(item_index, { name: ev.detail })"/>
          <input t-else="" class="vk-input" t-att-value="item.name" t-att-aria-label="said('key-name')" t-on-change="(ev) => pair(item_index, { name: ev.target.value })"/>
          <vk-select t-if="props.name === 'set' &amp;&amp; choicesOf(item.name).length" options="choicesOf(item.name)" value="item.value" label="said('to-value')" t-on-change="(ev) => pair(item_index, { value: ev.detail })"/>
          <input t-else="" class="vk-input" t-att-value="item.value" t-att-aria-label="said('to-value')" t-on-change="(ev) => pair(item_index, { value: props.name === 'set' ? typed(item.name, ev.target.value) : ev.target.value })"/>
        </t>
        <vk-button variant="'ghost'" size="'sm'" icon="'x'" label="said('remove')" t-on-click="() => drop(item_index)"/>
      </div>
      <vk-button variant="'outline'" size="'sm'" icon="'plus'" text="said('add-item')" label="said('part-add', { what: label() })" t-on-click="addFree"/>
    </t>
  </t>
  </templates>`
  static override css = `
vk-editor-control { display: block; min-width: 0; }
.vk-editor-control { display: grid; gap: 6px; justify-items: start; min-width: 0; }
.vk-editor-control > * { max-width: 100%; }
.vk-editor-control > :is(ol, .vk-editor-rows__free, vk-select, vk-editor-condition) { width: 100%; }
.vk-editor-control__flag { display: flex; align-items: flex-start; gap: 9px; font-size: var(--vk-font-size); line-height: 1.4; cursor: pointer; }
.vk-editor-control__flag input { flex: none; width: 1.1rem; height: 1.1rem; margin: 1px 0 0; accent-color: var(--vk-color-primary); }
.vk-editor-control__flag input:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-editor-control__pick { display: flex; align-items: center; gap: 8px; }
.vk-editor-control__pick > vk-select { flex: 1; }
.vk-editor-rows { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.vk-editor-rows > li { position: relative; display: flex; align-items: center; min-width: 0; border-radius: var(--vk-radius); background: var(--vk-color-faint); }
.vk-editor-rows > li:hover { background: var(--vk-color-subtle); }
.vk-editor-rows > li[data-drop]::after { content: ''; position: absolute; left: 0; right: 0; height: 3px; border-radius: 2px; background: var(--vk-color-ring); }
.vk-editor-rows > li[data-drop=before]::after { top: -2.5px; }
.vk-editor-rows > li[data-drop=after]::after { bottom: -2.5px; }
.vk-editor-rows__grip { flex: none; display: grid; place-items: center; width: 24px; align-self: stretch; color: var(--vk-color-muted); cursor: grab; touch-action: none; --vk-icon-size: 14px; }
.vk-editor-rows__open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; min-height: 2rem; padding: 4px 6px 4px 2px; border: 0; background: none; color: var(--vk-color-text); font: inherit; font-size: var(--vk-font-size); text-align: start; cursor: pointer; --vk-icon-size: 14px; }
.vk-editor-rows__open > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vk-editor-rows__open > vk-icon { flex: none; color: var(--vk-color-muted); }
.vk-editor-rows__open[data-wrong] { color: var(--vk-color-danger-ink); }
.vk-editor-rows__open:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; border-radius: var(--vk-radius); }
.vk-editor-rows__free { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px; border-radius: var(--vk-radius); background: var(--vk-color-faint); }
.vk-editor-rows__free > :is(vk-select, input) { flex: 1 1 7.5rem; min-width: 0; }
.vk-editor-rows__free > vk-select:first-child { flex-basis: calc(100% - 2.6rem); }
.vk-editor-rows__free > vk-texts { flex: 1 1 100%; order: 1; }
`

  readonly listId = `vk-editor-offers-${++lists}`
  state = this.useState({ line: -1 })

  // ---- What is asked ----

  private get path(): Path {
    return this.props.path as Path
  }
  private get name(): string {
    return String(this.props.name)
  }
  rule(): { kind: string; of: string; required: boolean } {
    return ruleOf(String(this.props.rule))
  }
  required(): boolean {
    return this.rule().required
  }
  value(): unknown {
    return valueAt(this.composer.spec, this.path)
  }
  private owner() {
    const { composer } = this
    return composer.spot(this.path.slice(0, -1)) ?? { part: 'page', value: {}, path: [] }
  }
  /** The part the words of a property are looked for in: the block, for what its view holds. */
  private speaks() {
    const spot = this.owner()
    return spot
  }
  label(): string {
    return this.property(this.name, this.speaks())
  }
  hint(): string {
    return this.property(this.name, this.speaks(), true)
  }

  sort(): Sort {
    const { kind, of } = this.rule()
    switch (kind) {
      case 'label':
        return 'label'
      case 'flag':
        return 'flag'
      case 'one':
        return 'one'
      case 'one-of':
        return this.composer.known.names[of as 'templates']?.length ? 'one' : 'text'
      case 'model':
        return this.composer.known.models.length ? 'one' : 'text'
      case 'fieldname':
        return this.fields().length ? 'one' : 'text'
      case 'icon':
        return 'one'
      case 'fieldnames':
      case 'texts':
        return 'many'
      case 'list':
        return 'rows'
      case 'part':
        return 'part'
      case 'filters':
      case 'order':
      case 'size':
      case 'cells':
      case 'options':
        return kind
      case 'expression':
        return ['when', 'blocked'].includes(this.name) ? 'condition' : 'code'
      case 'bind':
        return 'pairs'
      case 'object':
        return 'pairs'
      case 'props':
        return 'json'
      default:
        return 'text'
    }
  }

  // ---- What is proposed ----

  fields(): FieldMeta[] {
    return (this.composer.meta(this.path)?.fields ?? []).filter((f) => !f.sensitive)
  }
  fieldOptions(): Option[] {
    return this.fields().map((f) => ({ value: f.name, label: this.localized(f.label) || f.name }))
  }
  choicesOf(name: unknown): Option[] {
    return (this.fields().find((f) => f.name === name)?.options ?? []).map((one) => (typeof one === 'string' ? { value: one, label: one } : { value: one.value, label: this.localized(one.label) || one.value }))
  }
  options(): Option[] {
    const { kind, of } = this.rule()
    const now = this.value()
    // What the page says and the application does not is still there to read.
    const withOwn = (all: Option[]) => (typeof now === 'string' && now && !all.some((one) => one.value === now) ? [{ value: now, label: now }, ...all] : all)
    if (kind === 'one') return withOwn(of.split('|').map((value) => ({ value, label: this.said(`choice.${value}`) })))
    if (kind === 'model') return withOwn(this.composer.known.models.map(({ value, label }) => ({ value, label: this.localized(label) || this.localized(this.composer.metas.get(value)?.label) || value })))
    if (kind === 'one-of') return withOwn(this.composer.known.names[of as 'templates'].map((value) => ({ value, label: value })))
    if (kind === 'icon') return withOwn(registry('icons').entries().map(([value]) => value).filter((value) => !value.startsWith('editor-')).sort().map((value) => ({ value, label: value })))
    return withOwn(this.fieldOptions())
  }
  /** What a text may be, for the browser to propose as it is typed. */
  offers(): Option[] {
    const { kind } = this.rule()
    if (kind === 'address') return ((this.props.pages as { to: string; label?: unknown }[] | undefined) ?? []).map(({ to, label }) => ({ value: to, label: this.localized(label) || to }))
    if (this.name === 'needs') return ((this.props.rights as string[] | undefined) ?? []).map((value) => ({ value, label: value }))
    return []
  }
  languages(): unknown {
    const own = this.env.languages?.()
    return own?.length ? own : this.composer.known.languages.map((code) => ({ code, native: new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code }))
  }
  long(): boolean {
    return LONG.includes(this.name)
  }
  scope(): string {
    const { part } = this.owner()
    if (part === 'field') return 'values'
    return part === 'fact' ? 'record' : scopeAt(this.composer.spec, this.path.slice(0, -1), this.composer.known.own)
  }
  directions(): Option[] {
    return ['asc', 'desc'].map((value) => ({ value, label: this.said(`order_${value}`) }))
  }
  operators(): Option[] {
    return OPERATORS.map((value) => ({ value, label: this.said(`op_${value}`) }))
  }

  // ---- What is wrong ----

  private faults(): Path[] {
    return ((this.props.faults as ViewError[] | undefined) ?? []).map((error) => readPath(error.path))
  }
  wrong(): string {
    const { path } = this
    const deep = this.sort() === 'rows'
    const error = ((this.props.faults as ViewError[] | undefined) ?? []).find((one) => {
      const at = readPath(one.path)
      return within(at, path) && (!deep || at.length === path.length)
    })
    return error ? this.sentence(error) : ''
  }
  itemWrong(index: number): boolean {
    return this.faults().some((path) => within(path, [...this.path, index]))
  }

  // ---- What is changed ----

  /** A text with nothing in any language is no text. */
  worded(value: unknown): unknown {
    return value && Object.keys(value).length ? value : undefined
  }
  set(value: unknown): void {
    this.edit((composer) => composer.set(this.path, value))
  }
  rest = (): void => {
    this.composer.pause()
  }
  raw(): string {
    const value = this.value()
    return value === undefined ? '' : JSON.stringify(value, null, 2)
  }
  json(text: string): void {
    try {
      this.set(text.trim() ? JSON.parse(text) : undefined)
    } catch {
      this.env.notify(this.said('cannot-read'))
    }
  }
  /** What is typed for a field, as the field holds it. */
  typed(name: unknown, text: string): unknown {
    const type = this.fields().find((f) => f.name === name)?.type ?? ''
    if (['integer', 'float', 'number', 'money'].includes(type) && text.trim() && Number.isFinite(Number(text))) return Number(text)
    if (type === 'boolean') return text === 'true'
    return text
  }

  items(): Json[] {
    const value = this.value()
    if (this.sort() === 'pairs') return Object.entries((value as Json | undefined) ?? {}).map(([name, one]) => ({ name, value: one }))
    if (this.sort() === 'options') return ((value as unknown[] | undefined) ?? []).map((one) => (typeof one === 'string' ? { value: one } : (one as Json)))
    return Array.isArray(value) ? (value as Json[]) : []
  }
  itemName(item: unknown): string {
    if (typeof item === 'string') return this.fieldName(item, this.path)
    const { of } = this.rule()
    const one = item as Json
    if (of === 'entry' && one.group) return this.localized(one.group)
    return this.titleOf({ part: of, value: one, path: this.path })
  }
  byField(): boolean {
    return (this.sort() === 'many' || Boolean(FIELDS[this.rule().of])) && this.fields().length > 0
  }
  /** The fields nobody took yet. */
  left(): Option[] {
    const by = FIELDS[this.rule().of]
    const taken = new Set(this.items().flatMap((one) => (typeof one === 'string' ? [one] : [one?.[by], ...((one?.fields as string[] | undefined) ?? [])])))
    return this.fieldOptions().filter((one) => !taken.has(one.value))
  }
  addField(name: string): void {
    const by = FIELDS[this.rule().of]
    this.set([...this.items(), by ? { [by]: name } : name])
    this.rest()
  }
  addItem(): void {
    if (this.sort() === 'many') this.set([...this.items(), ''])
    else this.edit((composer) => composer.addPart(this.path, this.rule().of))
  }
  begin(): void {
    const { of } = this.rule()
    const facts = this.fields().filter((f) => f.name !== 'id').slice(0, 4).map((f) => ({ field: f.name }))
    this.edit((composer) => {
      composer.set(this.path, of === 'record' ? { facts } : { fields: this.fields().filter((f) => !f.readonly).slice(0, 3).map((f) => ({ name: f.name })) })
      composer.select(this.path)
    })
  }
  open(index: number): void {
    this.trigger('choose', [...this.path, index])
  }
  drop(index: number): void {
    const rest = this.items().filter((_, i) => i !== index)
    if (this.sort() === 'pairs') this.set(rest.length ? Object.fromEntries(rest.map((one) => [one.name, one.value])) : undefined)
    else this.set(rest.length || this.required() ? (this.value() as unknown[]).filter((_, i) => i !== index) : undefined)
    this.rest()
  }
  private shift(from: number, to: number): void {
    if (to < 0 || to > this.items().length || to === from || to === from + 1) return
    this.edit((composer) => composer.reorder(this.path, from, to))
  }
  key(event: KeyboardEvent, index: number): void {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
    event.preventDefault()
    event.stopPropagation()
    const up = event.key === 'ArrowUp'
    const to = up ? index - 1 : index + 1
    if (to < 0 || to >= this.items().length) return
    this.shift(index, up ? to : to + 1)
    setTimeout(() => this.refs.rows?.children[to]?.querySelector<HTMLElement>('button')?.focus())
  }
  grab(event: PointerEvent, index: number): void {
    event.preventDefault()
    carry<number>(event, {
      label: this.itemName(this.items()[index]),
      holder: this.closest<HTMLElement>('.vk-editor') ?? this,
      over: (x, y) => {
        const rows = Array.from(this.refs.rows?.children ?? [], (row) => row.getBoundingClientRect())
        if (!rows.length || x < rows[0].left - 40 || x > rows[0].right + 40) return null
        const at = rows.findIndex(({ top, height }) => y < top + height / 2)
        return at < 0 ? rows.length : at
      },
      mark: (at) => (this.state.line = at ?? -1),
      drop: (at) => this.shift(index, at),
    })
  }

  // ---- What has no window of its own: filters, order, choices, values ----

  put(index: number, change: Json): void {
    const { path } = this
    const now = this.items()[index]
    this.edit((composer) => {
      if (typeof valueAt(composer.spec, [...path, index]) === 'string') return composer.set([...path, index], { ...now, ...change })
      // Another field has other values.
      if (change.field !== undefined && change.field !== now.field && 'value' in now) return composer.set([...path, index], { ...now, ...change, value: this.choicesOf(change.field)[0]?.value ?? '' })
      const [name, value] = Object.entries(change)[0]
      return composer.set([...path, index, name], value)
    })
  }
  pair(index: number, change: Partial<{ name: string; value: unknown }>): void {
    const all = this.items() as { name: string; value: unknown }[]
    if (change.name === '') return
    if (change.name && change.name !== all[index].name) this.set(Object.fromEntries(all.map((one, i) => (i === index ? [change.name, this.choicesOf(change.name)[0]?.value ?? one.value] : [one.name, one.value]))))
    else this.edit((composer) => composer.set([...this.path, all[index].name], change.value))
  }
  addFree(): void {
    const sort = this.sort()
    const items = this.items()
    const free = this.fields().find((f) => f.name !== 'id' && !items.some((one) => one.field === f.name || one.name === f.name))?.name
    if (sort === 'pairs') this.edit((composer) => composer.set([...this.path, free && this.name === 'set' ? free : `value${items.length + 1}`], this.name === 'set' ? (this.choicesOf(free)[0]?.value ?? '') : 'params.id'))
    else {
      // A list is sorted by one of its columns.
      const columns = (this.owner().value.columns as Json[] | undefined)?.map((one) => one.field)
      const sorted = columns?.find((name) => !items.some((one) => one.field === name)) ?? free ?? ''
      const field = free ?? ''
      const start: Json | QueryFilter = sort === 'order' ? { field: sorted, dir: 'asc' } : sort === 'filters' ? { field, operator: 'eq', value: this.choicesOf(field)[0]?.value ?? '' } : { value: `choice-${items.length + 1}` }
      this.set([...((this.value() as unknown[] | undefined) ?? []), start])
    }
    this.rest()
  }
}

