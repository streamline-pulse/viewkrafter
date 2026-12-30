import type { FieldMeta, ViewError } from '@streamline-pulse/viewkrafter-core'
import { Button, Field, Icon, Select, type Option } from '@streamline-pulse/viewkrafter-kit'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, CircleAlert, Copy, Plus, Trash2, X } from 'lucide'
import { EditorPart } from '../base.ts'
import { attribute, isText, styleOf, type DocumentComposer, type DocumentKind } from '../document.ts'
import { readPath, samePath, type Path } from '../json-text.ts'
import type { Known } from '../value.ts'
import { readSum, writeSum, type Words as Said } from '../words.ts'
import type { Element } from '../xml-text.ts'
import { Condition } from './condition.ts'
import { Words } from './words.ts'

const PAPERS = ['A3', 'A4', 'A5', 'Letter', 'Legal', 'Tabloid']
const SIZES = ['8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '18pt', '24pt', '32pt']
const TYPES: Record<string, string> = { number: 'number', boolean: 'boolean' }

/** What is chosen in a document, and what may be said of it. */
export class DocumentSettings extends EditorPart {
  static override piece = 'editor-document-settings'
  static override template = 'editor.DocumentSettings'
  static override uses = [Button, Condition, Field, Icon, Select, Words]
  static override icons = { 'arrow-down': ArrowDown, 'arrow-up': ArrowUp, 'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'circle-alert': CircleAlert, copy: Copy, plus: Plus, 'trash-2': Trash2, x: X }
  static override xml = `
  <t t-name="editor.DocumentSettings">
    <t t-set="kind" t-value="kind()"/>
    <div class="vk-editor-settings">
      <nav t-if="trail().length" class="vk-editor-settings__trail" t-att-aria-label="said('contents')">
        <button t-foreach="trail()" t-as="one" t-key="one_index" type="button" t-on-click="() => trigger('choose', one.path)" t-esc="one.name"/>
      </nav>
      <header class="vk-editor-settings__head">
        <vk-icon name="'editor-doc-' + kind"/>
        <h2 tabindex="-1" t-esc="said('doc.' + kind)"/>
        <t t-if="kind !== 'document'">
          <vk-button variant="'ghost'" size="'sm'" icon="'copy'" label="said('duplicate')" title="said('duplicate')" t-on-click="() => trigger('duplicate')"/>
          <vk-button variant="'ghost'" size="'sm'" icon="'trash-2'" label="said('remove')" title="said('remove')" t-on-click="() => trigger('take')"/>
        </t>
      </header>
      <p t-foreach="wrongs()" t-as="wrong" t-key="wrong_index" class="vk-editor-settings__wrong" role="alert"><vk-icon name="'circle-alert'"/><span t-esc="wrong"/></p>
      <div class="vk-editor-settings__group" t-key="written()">
        <t t-if="kind === 'document'">
          <vk-field label="said('paper')"><vk-select options="papers()" value="paper().size" t-on-change="(ev) => page({ size: ev.detail })"/></vk-field>
          <vk-field label="said('orientation')"><vk-select options="ways()" value="paper().way" t-on-change="(ev) => page({ way: ev.detail })"/></vk-field>
          <vk-field label="said('margin')" hint="said('margin-hint')"><input class="vk-input" t-att-value="own('margin')" placeholder="20mm" t-on-change="(ev) => give('margin', ev.target.value)"/></vk-field>
          <t t-foreach="['t-filename', 't-foot']" t-as="name" t-key="name">
            <vk-editor-words t-if="sum(name)" short="true" label="said(name)" value="sum(name)" known="known()" begin="begin" named="named" t-on-worded="(ev) => add(name, ev.detail)" t-on-rest="rest"/>
            <vk-field t-else="" label="said(name)" hint="said('condition-written')"><textarea class="vk-input vk-grows vk-editor-code" rows="1" spellcheck="false" t-att-value="own(name)" t-on-change="(ev) => give(name, ev.target.value)"/></vk-field>
          </t>
        </t>
        <t t-if="texts()">
          <vk-editor-words t-if="words()" label="said('property.text')" value="words()" known="known()" begin="begin" named="named" t-on-worded="(ev) => say(ev.detail)" t-on-rest="rest"/>
          <vk-field t-else="" label="said('property.text')" hint="said('condition-written')"><textarea class="vk-input vk-grows vk-editor-code" rows="4" spellcheck="false" t-att-value="composing.inner(composing.at)" t-on-change="(ev) => edit((composer) => composer.word(composer.at, ev.target.value))"/></vk-field>
        </t>
        <vk-field t-if="kind === 'title' || kind === 'paragraph' &amp;&amp; tag() === 'p'" label="said('text-kind')"><vk-select options="tags()" value="tag()" t-on-change="(ev) => edit((composer) => composer.retag(composer.at, ev.detail))"/></vk-field>
        <div t-if="kind === 'table'" class="vk-editor-control" role="group" t-att-aria-label="said('many.column')">
          <span class="vk-field__label" t-esc="said('many.column')"/>
          <ol class="vk-editor-rows">
            <li t-foreach="columns()" t-as="one" t-key="one_index">
              <button type="button" class="vk-editor-rows__open" t-on-click="() => trigger('choose', one.body || one.head)"><span t-esc="one.title"/></button>
              <vk-button variant="'ghost'" size="'sm'" icon="'arrow-up'" disabled="one_first" label="said('move-up') + ' · ' + one.title" t-on-click="() => edit((composer) => composer.moveColumn(composer.at, one_index, one_index - 1))"/>
              <vk-button variant="'ghost'" size="'sm'" icon="'arrow-down'" disabled="one_last" label="said('move-down') + ' · ' + one.title" t-on-click="() => edit((composer) => composer.moveColumn(composer.at, one_index, one_index + 2))"/>
              <vk-button variant="'ghost'" size="'sm'" icon="'x'" disabled="columns().length === 1" label="said('remove') + ' · ' + one.title" t-on-click="() => edit((composer) => composer.takeColumn(composer.at, one_index))"/>
            </li>
          </ol>
          <vk-select options="ofLines()" value="null" placeholder="said('add-column')" label="said('add-column')" t-on-change="(ev) => column(ev.detail)"/>
        </div>
        <vk-field t-if="repeats()" label="said('one-for-each')"><vk-select options="lists()" value="own('t-foreach', repeats()) || null" clearable="kind !== 'repeat'" t-on-change="(ev) => repeat(ev.detail)"/></vk-field>
        <vk-button t-if="kind === 'columns'" variant="'outline'" size="'sm'" icon="'plus'" text="said('add-column')" t-on-click="() => edit((composer) => composer.widen(composer.at))"/>
        <vk-field t-if="kind === 'code' || kind === 'picture'" label="said(kind === 'code' ? 'code-of' : 'picture-of')"><vk-select options="plain(drawnOf())" value="drawnOf()" t-on-change="(ev) => draws(ev.detail)"/></vk-field>
        <t t-if="kind === 'picture'">
          <vk-field label="said('height')"><input class="vk-input" t-att-value="dressed('height')" placeholder="20mm" t-on-change="(ev) => dress('height', ev.target.value)"/></vk-field>
          <vk-field label="said('described')" hint="said('described-hint')"><input class="vk-input" t-att-value="own('alt')" t-on-change="(ev) => give('alt', ev.target.value, true)"/></vk-field>
        </t>
        <vk-field t-if="kind === 'part'" label="said('doc.part')"><vk-select options="parts()" value="own('t-call')" t-on-change="(ev) => give('t-call', ev.detail)"/></vk-field>
        <div t-if="kind === 'condition' &amp;&amp; !otherwise()" class="vk-editor-control"><span class="vk-field__label" t-esc="said('property.when')"/><vk-editor-condition label="said('property.when')" value="own('t-if') || own('t-elif')" scope="''" fields="fields()" t-on-stated="(ev) => give(own('t-if') ? 't-if' : 't-elif', ev.detail || 'true')"/></div>
        <p t-if="otherwise()" class="vk-editor-settings__note" t-esc="said('otherwise')"/>
      </div>
      <t t-foreach="folds()" t-as="group" t-key="group">
        <section class="vk-editor-settings__fold">
          <h3><button type="button" t-att-aria-expanded="state.open.includes(group) ? 'true' : 'false'" t-on-click="() => toggle(group)"><span t-esc="said(group)"/><small t-if="count(group)" t-esc="count(group)"/><vk-icon name="state.open.includes(group) ? 'chevron-down' : 'chevron-right'"/></button></h3>
          <div t-if="state.open.includes(group)" class="vk-editor-settings__group" t-key="written()">
            <vk-editor-condition t-if="group === 'shown-when'" label="said('shown-when')" value="own('t-if')" scope="''" fields="fields()" t-on-stated="(ev) => give('t-if', ev.detail || '')"/>
            <t t-elif="group === 'look'">
              <vk-field label="said('align')"><vk-select options="aligns()" value="dressed('text-align') || null" clearable="true" placeholder="said('as-document')" t-on-change="(ev) => dress('text-align', ev.detail)"/></vk-field>
              <vk-field label="said('text-size')"><vk-select options="sizes()" value="dressed('font-size') || null" clearable="true" placeholder="said('as-document')" t-on-change="(ev) => dress('font-size', ev.detail)"/></vk-field>
              <label class="vk-editor-control__flag"><input type="checkbox" t-att-checked="['bold', '600', '700'].includes(dressed('font-weight'))" t-on-change="(ev) => dress('font-weight', ev.target.checked ? 'bold' : '')"/><span t-esc="said('bold')"/></label>
              <vk-field label="said('color')"><div class="vk-editor-color"><input type="color" t-att-value="hex()" t-on-change="(ev) => dress('color', ev.target.value)"/><vk-button t-if="dressed('color')" variant="'ghost'" size="'sm'" text="said('as-document')" t-on-click="() => dress('color', '')"/></div></vk-field>
              <vk-field label="said('space-before')"><input class="vk-input" t-att-value="dressed('margin-top')" placeholder="0" t-on-change="(ev) => dress('margin-top', ev.target.value)"/></vk-field>
            </t>
            <t t-else="">
              <vk-field label="said('style')"><textarea class="vk-input vk-grows vk-editor-code" rows="2" spellcheck="false" t-att-value="own('style')" t-on-change="(ev) => give('style', ev.target.value)"/></vk-field>
              <vk-field label="said('class')"><input class="vk-input vk-editor-code" spellcheck="false" t-att-value="own('class')" t-on-change="(ev) => give('class', ev.target.value)"/></vk-field>
            </t>
          </div>
        </section>
      </t>
    </div>
  </t>`
  static override css = `
vk-editor-document-settings { display: block; }
.vk-editor-settings__note { margin: 0; color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-editor-color { display: flex; align-items: center; gap: 8px; }
.vk-editor-color input { width: 3rem; height: var(--vk-control-sm); padding: 2px; border: 1px solid var(--vk-color-control); border-radius: var(--vk-radius); background: var(--vk-color-surface); cursor: pointer; }
.vk-editor-color input:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 1px; }
`

  state = this.useState({ open: ['look'] as string[] })

  get composing(): DocumentComposer {
    return this.props.composer as DocumentComposer
  }
  private piece(path: Path = this.composing.at): Element {
    return this.composing.piece(path) ?? this.composing.root
  }
  private do(change: (composer: DocumentComposer) => unknown): void {
    ;(this.props.edit as (change: (composer: never) => unknown) => void)(change as (composer: never) => unknown)
  }
  written(): string {
    return this.composing.at.join('.')
  }
  kind(): DocumentKind {
    return this.composing.kind(this.composing.at)
  }
  tag(): string {
    return this.piece().tag
  }
  trail(): { name: string; path: Path }[] {
    const { composing } = this
    return composing.at.length ? Array.from(composing.at, (_, i) => composing.at.slice(0, i)).filter((path) => !path.length || samePath(composing.row(path), path)).map((path) => ({ path, name: this.said(`doc.${composing.kind(path)}`) })) : []
  }
  wrongs(): string[] {
    return ((this.props.faults as ViewError[] | undefined) ?? []).filter((one) => samePath(this.composing.row(readPath(one.path)), this.composing.at)).map((one) => this.sentence(one))
  }
  rest(): void {
    this.composing.pause()
  }

  // ---- What is asked ----

  own(name: string, path?: Path): string {
    return attribute(this.piece(path), name) ?? ''
  }
  give(name: string, value: string, empty = false): void {
    this.do((composer) => composer.give(composer.at, { [name]: value.trim() || empty ? value.trim() : null }))
  }
  dressed(name: string): string {
    return styleOf(this.piece(), name)
  }
  dress(name: string, value: string | null): void {
    this.do((composer) => composer.dress(composer.at, name, (value ?? '').replace(/[;"]/g, '').trim()))
  }
  hex(): string {
    return /^#[0-9a-f]{6}$/i.test(this.dressed('color')) ? this.dressed('color') : '#1d2420'
  }

  known(): Known[] {
    return this.composing.values(this.composing.at)
  }
  named = (path: string): string => this.composing.named(path, this.composing.at) || path
  begin = (path: string): string => {
    const known = this.known()
    return this.composing.prints(known.find((one) => one.path === path) ?? { path, sample: '', list: false }, known)
  }
  plain(own?: string): Option[] {
    const all = this.known().filter((one) => !one.list).map(({ path, sample }) => ({ value: path, label: this.named(path), ...(sample ? { description: sample.slice(0, 60) } : {}) }))
    return !own || all.some((one) => one.value === own) ? all : [{ value: own, label: own }, ...all]
  }
  lists(): Option[] {
    const now = this.repeats() && this.own('t-foreach', this.repeats())
    const all = this.composing.lists(this.composing.at)
    return [...new Set([...(now ? [now] : []), ...all])].map((path) => ({ value: path, label: this.named(path) }))
  }
  /** A value of the example, as a condition compares it. */
  fields(): FieldMeta[] {
    return this.known().map(({ path, sample, list }) => ({ name: path, label: this.named(path), type: list ? 'boolean' : (TYPES[typeof asRead(sample)] ?? 'string') }) as unknown as FieldMeta)
  }

  texts(): boolean {
    const piece = this.piece()
    return isText(piece) || this.kind() === 'value'
  }
  words(): Said | null {
    return this.composing.words(this.composing.at)
  }
  say({ text, values }: Said): void {
    this.do((composer) => composer.say(composer.at, text, values))
  }
  tags(): Option[] {
    return ['h1', 'h2', 'h3', 'h4', 'p'].map((tag) => ({ value: tag, label: this.said(`tag.${tag}`) }))
  }

  paper(): { size: string; way: string } {
    const [first = 'A4', second] = this.own('page').split(/\s+/)
    const size = PAPERS.find((one) => one.toLowerCase() === first.toLowerCase()) ?? this.own('page')
    return { size: size || 'A4', way: this.own('orientation') || (second === 'landscape' ? 'landscape' : 'portrait') }
  }
  papers(): Option[] {
    const { size } = this.paper()
    return (PAPERS.includes(size) ? PAPERS : [size, ...PAPERS]).map((one) => ({ value: one, label: one }))
  }
  ways(): Option[] {
    return ['portrait', 'landscape'].map((way) => ({ value: way, label: this.said(way) }))
  }
  page(change: { size?: string; way?: string }): void {
    const { size, way } = { ...this.paper(), ...change }
    this.do((composer) => composer.give([], { page: size, orientation: way === 'landscape' ? way : null }))
  }
  sum(name: string): Said | null {
    return readSum(this.own(name))
  }
  add(name: string, { text, values }: Said): void {
    this.do((composer) => composer.give([], { [name]: writeSum(text.replace(/\n/g, ' '), values) || null }))
  }

  columns(): { title: string; head?: Path; body?: Path }[] {
    return this.composing.columns(this.composing.at)
  }
  private line(): Path | undefined {
    return this.composing.repeated(this.composing.at)?.path
  }
  /** The values of its lines first: a column shows one. */
  private lineValues(): Known[] {
    const line = this.line()
    return this.composing.values(line ?? this.composing.at).filter((one) => !one.list)
  }
  ofLines(): Option[] {
    return this.lineValues().map(({ path, sample }) => ({ value: path, label: this.named(path), ...(sample ? { description: sample.slice(0, 60) } : {}) }))
  }
  column(path: string | null): void {
    const value = this.lineValues().find((one) => one.path === path)
    if (value) this.do((composer) => composer.addColumn(composer.at, value))
  }
  /** What is written once for each: a line, a part, the lines of a table. */
  repeats(): Path | undefined {
    const { at } = this.composing
    if (this.kind() === 'table') return this.line()
    return ['row', 'repeat', 'item'].includes(this.kind()) || this.own('t-foreach') ? at : undefined
  }
  repeat(list: string | null): void {
    const at = this.repeats()!
    const as = this.own('t-as', at) || (list && /s$/.test(list) ? list.split('.').at(-1)!.replace(/s$/, '') : 'line')
    this.do((composer) => composer.give(at, { 't-foreach': list, 't-as': list ? as : null }))
  }

  drawnOf(): string {
    const source = this.kind() === 'code' ? this.own('t-out') || this.own('t-esc') : this.own('t-att-src')
    return (/^\s*(?:qr|image)\((.*)\)\s*$/.exec(source)?.[1] ?? source).trim()
  }
  draws(path: string): void {
    if (this.kind() === 'code') this.give(this.own('t-out') ? 't-out' : 't-esc', `qr(${path})`)
    else this.give('t-att-src', `image(${path})`)
  }
  parts(): Option[] {
    const own = this.composing.id()
    return this.composing.library().names().filter((name) => name !== own).map((name) => ({ value: name, label: name }))
  }
  otherwise(): boolean {
    return attribute(this.piece(), 't-else') !== undefined
  }

  // ---- What most leave as it is ----

  folds(): string[] {
    const kind = this.kind()
    if (kind === 'document') return []
    const plain = this.piece().tag !== 't'
    const chained = ['t-elif', 't-else'].some((name) => attribute(this.piece(), name) !== undefined)
    return [...(plain && kind !== 'picture' && kind !== 'line' ? ['look'] : []), ...(kind === 'condition' || chained ? [] : ['shown-when']), ...(plain ? ['by-hand'] : [])]
  }
  toggle(group: string): void {
    this.state.open = this.state.open.includes(group) ? this.state.open.filter((one) => one !== group) : [...this.state.open, group]
  }
  count(group: string): number {
    if (group === 'shown-when') return this.own('t-if') ? 1 : 0
    if (group === 'by-hand') return ['style', 'class'].filter((name) => this.own(name)).length
    return ['text-align', 'font-size', 'font-weight', 'color', 'margin-top'].filter((name) => this.dressed(name)).length
  }
  aligns(): Option[] {
    return ['left', 'center', 'right', 'justify'].map((at) => ({ value: at, label: this.said(`align.${at}`) }))
  }
  sizes(): Option[] {
    const now = this.dressed('font-size')
    return [...new Set([...(now ? [now] : []), ...SIZES])].map((size) => ({ value: size, label: size.replace(/pt$/, ' pt') }))
  }
}

/** A sample, told as text, read again as what it is. */
function asRead(sample: string): unknown {
  return sample === 'true' || sample === 'false' ? sample === 'true' : /^-?\d+(\.\d+)?$/.test(sample) ? Number(sample) : sample
}
