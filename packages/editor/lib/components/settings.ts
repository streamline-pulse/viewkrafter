import { PLACES, ruleOf, type ViewError } from '@streamline-pulse/viewkrafter-core'
import { Button, Icon } from '@streamline-pulse/viewkrafter-kit'
import { ChevronDown, ChevronRight, CircleAlert, Copy, Plus, Trash2 } from 'lucide'
import { EditorPart } from '../base.ts'
import { rulesFor, type Spot } from '../format.ts'
import { samePath, valueAt, within, readPath, type Path } from '../json-text.ts'
import { Control } from './control.ts'

type Json = Record<string, unknown>

/** What most pages leave as it is. */
const LATER = ['key', 'address', 'bind', 'live', 'draft', 'count', 'name', 'of', 'back', 'tag', 'sensitive', 'readonly', 'select', 'explain', 'done', 'props', 'filters', 'hint', 'blocked', 'why', 'layout']
const WHO = ['needs', 'when']
/** The part whose `name`, or whose fields, are what it is. */
const FIRST: Record<string, string[]> = { field: ['name'], template: ['props', 'bind'], element: ['props', 'bind'], document: ['bind'], zone: ['key'], 'form-spec': ['layout'], action: ['blocked', 'why'] }

interface Asked {
  name: string
  rule: string
  path: Path
  key: string
}

/** What is chosen, and all that may be said of it. */
export class Settings extends EditorPart {
  static override piece = 'editor-settings'
  static override template = 'editor.Settings'
  static override uses = [Button, Control, Icon]
  static override icons = { 'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'circle-alert': CircleAlert, copy: Copy, plus: Plus, 'trash-2': Trash2 }
  static override xml = `
  <t t-name="editor.Settings">
    <t t-set="spot" t-value="spot()"/>
    <div class="vk-editor-settings">
      <nav t-if="trail().length" class="vk-editor-settings__trail" t-att-aria-label="said('contents')">
        <button t-foreach="trail()" t-as="one" t-key="one_index" type="button" t-on-click="() => trigger('choose', one.path)" t-esc="one.name"/>
      </nav>
      <header class="vk-editor-settings__head">
        <vk-icon name="iconName(spot)"/>
        <h2 tabindex="-1" t-ref="title" t-esc="heading(spot)"/>
        <t t-if="removable()">
          <vk-button variant="'ghost'" size="'sm'" icon="'copy'" label="said('duplicate')" title="said('duplicate')" t-on-click="() => trigger('duplicate')"/>
          <vk-button variant="'ghost'" size="'sm'" icon="'trash-2'" label="said('remove')" title="said('remove')" t-on-click="() => trigger('take')"/>
        </t>
      </header>
      <p t-if="alone()" class="vk-editor-settings__wrong" role="alert"><vk-icon name="'circle-alert'"/><span t-esc="alone()"/></p>
      <div class="vk-editor-settings__group">
        <vk-editor-control t-foreach="asked('main')" t-as="one" t-key="one.key" composer="composer" turn="props.turn" kinds="props.kinds" pages="props.pages" rights="props.rights" faults="props.faults" edit="props.edit" name="one.name" rule="one.rule" path="one.path" t-on-choose="up" t-on-dashboard="up"/>
      </div>
      <section t-if="places().length" class="vk-editor-settings__places">
        <h3 t-esc="said('places')"/>
        <p t-esc="said('places-hint')"/>
        <div class="vk-row"><vk-button t-foreach="places()" t-as="one" t-key="one.name" variant="'outline'" size="'sm'" icon="'plus'" text="one.label" pressed="one.chosen" t-on-click="() => edit((composer) => composer.aim(one.path))"/></div>
      </section>
      <t t-foreach="['who', 'more']" t-as="group" t-key="group">
        <section t-if="asked(group).length" class="vk-editor-settings__fold">
          <h3><button type="button" t-att-aria-expanded="opened(group) ? 'true' : 'false'" t-on-click="() => toggle(group)"><span t-esc="said(group === 'who' ? 'who-sees' : 'more-settings')"/><small t-if="given(group)" t-esc="given(group)"/><vk-icon name="opened(group) ? 'chevron-down' : 'chevron-right'"/></button></h3>
          <div t-if="opened(group)" class="vk-editor-settings__group">
            <vk-editor-control t-foreach="asked(group)" t-as="one" t-key="one.key" composer="composer" turn="props.turn" kinds="props.kinds" pages="props.pages" rights="props.rights" faults="props.faults" edit="props.edit" name="one.name" rule="one.rule" path="one.path" t-on-choose="up"/>
          </div>
        </section>
      </t>
    </div>
  </t>`
  static override css = `
vk-editor-settings { display: block; }
.vk-editor-settings { padding: 0 14px 20px; }
.vk-editor-settings__trail { display: flex; flex-wrap: wrap; gap: 0 4px; margin-bottom: 4px; }
.vk-editor-settings__trail button { max-width: 11rem; min-height: 1.5rem; padding: 0; border: 0; background: none; color: var(--vk-color-muted); font: inherit; font-size: var(--vk-font-size-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.vk-editor-settings__trail button::after { content: ' /'; }
.vk-editor-settings__trail button:hover { color: var(--vk-color-text); text-decoration: underline; }
.vk-editor-settings__trail button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -1px; border-radius: 3px; }
.vk-editor-settings__head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; min-height: var(--vk-control-sm); }
.vk-editor-settings__head > vk-icon { flex: none; color: var(--vk-color-muted); --vk-icon-size: 18px; }
.vk-editor-settings__head h2 { flex: 1; min-width: 0; margin: 0; font-size: 1rem; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; outline: none; }
.vk-editor-settings__wrong { display: flex; gap: 8px; margin: 0 0 14px; padding: 9px 11px; border-radius: var(--vk-radius); background: var(--vk-color-danger-soft); color: var(--vk-color-danger-ink); font-size: var(--vk-font-size-sm); line-height: 1.45; }
.vk-editor-settings__wrong > vk-icon { flex: none; margin-top: 1px; --vk-icon-size: 16px; }
.vk-editor-settings__group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.vk-editor-settings textarea.vk-input { min-height: 0; max-height: 12rem; resize: none; field-sizing: content; }
.vk-editor-settings__fold + .vk-editor-settings__fold { margin-top: 6px; }
.vk-editor-settings__places { margin-top: 20px; }
.vk-editor-settings__places h3 { margin: 0; font-size: var(--vk-font-size); font-weight: 600; }
.vk-editor-settings__places p { margin: 2px 0 8px; color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-editor-settings__fold { margin-top: 18px; border-top: 1px solid var(--vk-color-border); }
.vk-editor-settings__fold h3 { margin: 0; font: inherit; }
.vk-editor-settings__fold h3 button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 2.5rem; padding: 0; border: 0; background: none; color: var(--vk-color-text); font: inherit; font-size: var(--vk-font-size); font-weight: 600; text-align: start; cursor: pointer; --vk-icon-size: 16px; }
.vk-editor-settings__fold h3 span { flex: 1; }
.vk-editor-settings__fold h3 small { min-width: 1.25rem; padding: 1px 6px; border-radius: 1rem; background: var(--vk-color-subtle); font-size: 0.75rem; text-align: center; }
.vk-editor-settings__fold h3 button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; border-radius: var(--vk-radius); }
`

  state = this.useState({ open: [] as string[] })

  spot(): Spot {
    return this.composer.spot(this.composer.at) ?? { part: 'page', value: this.composer.spec as Json, path: [] }
  }
  up(event: CustomEvent): void {
    this.trigger(event.type, event.detail)
  }
  /** What it is, then what it is called when that is something else. */
  heading(spot: Spot): string {
    const [kind, title] = [this.kindName(spot), this.titleOf(spot)]
    return ['column', 'fact', 'facet', 'field', 'entry'].includes(spot.part) ? `${kind} · ${title}` : kind
  }
  trail(): { name: string; path: Path }[] {
    return this.composer.way(this.composer.at).slice(0, -1).filter(({ part }) => !part.endsWith('-spec') && part !== 'face').map((spot) => ({ name: spot.part === 'page' ? this.said('page') : this.titleOf(spot), path: spot.path }))
  }
  removable(): boolean {
    return typeof this.composer.at.at(-1) === 'number'
  }

  /** What may be said, in its order; what a view holds is asked as if the block said it. */
  private all(part: string, value: Json, path: Path): Asked[] {
    return Object.entries(rulesFor(part, value, this.composer.known.own)).flatMap(([name, rule]): Asked[] => {
      const { kind, of } = ruleOf(rule)
      const at = [...path, name]
      if (kind === 'list' && PLACES.includes(of)) return []
      if (kind === 'part' && (of.endsWith('-spec') || of === 'face')) return this.all(of, (value[name] as Json | undefined) ?? {}, at)
      return [{ name, rule, path: at, key: at.join('.') }]
    })
  }
  asked(group: string): Asked[] {
    const { part, value, path } = this.spot()
    const kind = part === 'block' ? String(value.kind) : part
    const first = [...(FIRST[kind] ?? []), ...(FIRST[`${kind}-spec`] ?? [])]
    return this.all(part, value, path).filter(({ name, path: at }) => {
      const own = at.length === path.length + 1
      if (own && WHO.includes(name)) return group === 'who'
      const later = LATER.includes(name) && !first.includes(name)
      return group === (later ? 'more' : 'main')
    })
  }
  /** Open once the person asked, or when something is wrong there. */
  opened(group: string): boolean {
    return this.state.open.includes(group) || this.asked(group).some(({ path }) => this.wrongs().some((at) => within(at, path)))
  }
  toggle(group: string): void {
    this.state.open = this.state.open.includes(group) ? this.state.open.filter((one) => one !== group) : [...this.state.open, group]
  }
  /** How many of them are said. */
  given(group: string): number {
    return this.asked(group).filter(({ name, path }) => name !== 'key' && valueAt(this.composer.spec, path) !== undefined).length
  }

  private wrongs(): Path[] {
    return ((this.props.faults as ViewError[] | undefined) ?? []).map((error) => readPath(error.path))
  }
  /** What is wrong in it that no property below says: nothing is in it yet, its kind is not known. */
  alone(): string {
    const { path, part, value } = this.spot()
    const said = this.all(part, value, path).map((one) => one.path)
    const error = ((this.props.faults as ViewError[] | undefined) ?? []).find((one) => {
      const at = readPath(one.path)
      return at.length <= path.length + 1 && within(at, path) && !said.some((known) => within(at, known))
    })
    return error ? this.sentence(error) : ''
  }

  /** The places it has beside its main one. */
  places(): { name: string; label: string; path: Path; chosen: boolean }[] {
    const { part, value, path } = this.spot()
    return Object.entries(rulesFor(part, value, this.composer.known.own))
      .filter(([name, rule]) => rule.startsWith('list:block') && name !== 'blocks')
      .map(([name]) => ({ name, label: this.property(name, { part, value }), path: [...path, name], chosen: samePath(this.composer.into ?? [], [...path, name]) }))
  }
}
