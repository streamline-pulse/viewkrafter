import type { DashboardSpec, ModelMeta, ViewError } from '@streamline-pulse/viewkrafter-core'
import { Button, Dialog, Icon } from '@streamline-pulse/viewkrafter-kit'
import { checkPage, Page } from '@streamline-pulse/viewkrafter-pages'
import { registry, toRaw } from '@streamline-pulse/viewkrafter-templates'
import { Monitor, Play, Plus, Smartphone, SquarePen } from 'lucide'
import type { OwnKind } from '../base.ts'
import { Composer, type Known } from '../composer.ts'
import { Desk, DESK_CSS, DESK_ICONS, DESK_USES, deskXml } from '../desk.ts'
import { valueAt, type Path } from '../json-text.ts'
import { KIND_ICONS } from '../kind-icons.ts'
import { Canvas } from './canvas.ts'
import { Hole, HOLE } from './hole.ts'
import type { Offered } from './palette.ts'
import { Settings } from './settings.ts'

const GROUPS: [name: string, kinds: string[]][] = [
  ['data', ['list', 'kanban', 'dashboard', 'form', 'record', 'steps', 'settings']],
  ['content', ['text', 'link', 'document']],
  ['layout', ['columns', 'card', 'tabs', 'zone']],
]

/** What an application gives the editor; `source` alone is enough. */
export interface PageEditorProps {
  /** The page, as its file has it. */
  source?: string
  /** The models a page may show, by name; `{ value, label }` when they are called something else. */
  models?: (string | { value: string; label?: unknown })[]
  /** The pages a link may open. */
  pages?: { to: string; label?: unknown }[]
  /** The rights a block may ask for. */
  rights?: string[]
  /** The templates, the elements, the documents a block may draw. */
  templates?: string[]
  elements?: string[]
  documents?: string[]
  /** How the blocks of the application are called, and what they ask. */
  kinds?: Record<string, OwnKind>
  /** The languages its texts are written in; those of the host without them. */
  languages?: string[]
  /** A button that saves, `save`. */
  savable?: boolean
  /** The name the browser keeps the widths of the panes under. */
  storeKey?: string
}

/** What `change` and `save` tell. */
export interface PageChanged {
  source: string
  /** The page it reads as. */
  spec: unknown
  errors: ViewError[]
}

/**
 * Composes a page without writing it: blocks are added, carried, set, and the page is drawn as it
 * will be. It reads and writes the JSON of the pages written by hand, and leaves what it does not
 * touch letter for letter. `change` tells the new text at each step, `save` when the person asks.
 */
export class PageEditor extends Desk<Composer> {
  static override piece = 'page-editor'
  static override template = 'editor.PageEditor'
  static override uses = [...DESK_USES, Button, Canvas, Dialog, Hole, Icon, Page, Settings]
  static override icons = { ...KIND_ICONS, ...DESK_ICONS, monitor: Monitor, play: Play, plus: Plus, smartphone: Smartphone, 'square-pen': SquarePen }
  static override xml = deskXml('editor.PageEditor', {
    tools: `<span class="vk-editor__widths" role="group" t-att-aria-label="said('zoom')">
          <vk-button variant="'ghost'" size="'sm'" icon="'monitor'" label="said('desktop')" title="said('desktop')" pressed="state.width === 'wide'" t-on-click="() => state.width = 'wide'"/>
          <vk-button variant="'ghost'" size="'sm'" icon="'smartphone'" label="said('phone')" title="said('phone')" pressed="state.width === 'phone'" t-on-click="() => state.width = 'phone'"/>
        </span>
        <vk-button variant="'outline'" size="'sm'" icon="state.trying ? 'square-pen' : 'play'" text="said(state.trying ? 'edit' : 'try')" title="said('try-hint')" disabled="composer.broken" t-on-click="() => state.trying = !state.trying"/>`,
    middle: `<div class="vk-editor__middle">
          <p t-if="composer.scene().length &amp;&amp; !state.trying" class="vk-editor__note"><span t-esc="said('record-of')"/><vk-button variant="'link'" size="'sm'" text="said('see-page')" t-on-click="() => choose(composer.scene().slice(0, -1))"/></p>
          <vk-editor-canvas composer="composer" turn="state.turn" kinds="props.kinds" trying="state.trying" width="state.width" edit="edit" t-on-carry="carried" t-on-choose="(ev) => choose(ev.detail)" t-on-shift="(ev) => shift(ev.detail)" t-on-duplicate="double" t-on-take="take" t-on-settle="() => settle(true)"/>
        </div>`,
    right: `<vk-editor-settings composer="composer" turn="state.turn" kinds="props.kinds" pages="props.pages" rights="props.rights" faults="state.faults" edit="edit" t-on-choose="(ev) => choose(ev.detail)" t-on-duplicate="double" t-on-take="take" t-on-dashboard="(ev) => figures.at = ev.detail"/>`,
    after: `<vk-dialog open="!!figures.at" title="said('edit-dashboard')" description="said('edit-dashboard-hint')" width="'76rem'" t-on-close="() => figures.at = null">
        <vk-dashboard-builder t-if="figures.at" spec="arrangement()" meta="arrangedMeta()" t-on-vkChange="(ev) => arranged(ev.detail.spec)"/>
      </vk-dialog>`,
  })
  static override css = DESK_CSS

  protected readonly canvas = 'vk-editor-canvas'
  readonly storeName = 'page'
  /** The dashboard arranged in its own window. */
  figures = this.useState({ at: null as Path | null })

  protected begin(text: string): Composer {
    return new Composer(text, this.knownOf(this.props))
  }
  protected renew(given: Record<string, unknown>): void {
    this.composing.known = this.knownOf(given)
    this.composing.again()
  }
  private knownOf(given: Record<string, unknown>): Known {
    const props = given as PageEditorProps
    const kinds = props.kinds ?? {}
    const { env } = this
    return {
      languages: props.languages ?? env.languages?.().map(({ code }) => code) ?? Array.from(new Set([env.locale.split('-')[0], 'en'])),
      models: (props.models ?? []).map((one) => (typeof one === 'string' ? { value: one } : one)),
      names: { templates: props.templates ?? [], elements: props.elements ?? [], documents: props.documents ?? [] },
      own: Object.fromEntries(Object.entries(kinds).map(([kind, { properties }]) => [kind, properties])),
      starts: Object.fromEntries(Object.entries(kinds).map(([kind, { start }]) => [kind, start])),
      check: checkPage,
    }
  }

  protected telling(): PageChanged {
    return { source: this.composing.text, spec: this.composing.spec, errors: toRaw(this.state.faults) }
  }

  /** Reads what is said of the models the page names, and of the first a new block may show. */
  protected override learn(): void {
    const composer = this.composing
    const { data } = this.env
    if (!data) return
    for (const model of new Set([...composer.models(), ...composer.known.models.map((one) => one.value).slice(0, 40)])) {
      if (composer.metas.has(model)) continue
      composer.metas.set(model, null)
      data.meta(model).then(
        (meta) => {
          composer.metas.set(model, meta)
          this.follow()
        },
        () => undefined,
      )
    }
  }

  named(): string {
    return this.said('editor-of')
  }
  heading(): string {
    const { label, name } = (this.composing.spec ?? {}) as Record<string, unknown>
    return this.localized(label) || String(name ?? '') || this.said('page')
  }
  brokenText(): string {
    return this.said('cannot-read')
  }
  protected calls(path: Path): string {
    const spot = this.composing.spot(path)
    return spot ? this.titleOf(spot) : ''
  }
  protected callsKind(kind: string): string {
    return this.kindName({ part: 'block', value: { kind } })
  }
  protected sort(path: Path): string {
    return this.composing.spot(path)?.part ?? ''
  }

  groups(): Offered[] {
    const own = (this.props.kinds as Record<string, OwnKind> | undefined) ?? {}
    const { names } = this.composing.known
    const added = registry('block-kinds').entries().map(([kind]) => kind).filter((kind) => kind !== HOLE && kind !== 'document')
    const more = [...(names.templates.length ? ['template'] : []), ...(names.elements.length ? ['element'] : []), ...added]
    const all: [string, string[]][] = [...GROUPS.map(([name, kinds]): [string, string[]] => [name, kinds.filter((kind) => kind !== 'document' || names.documents.length)]), ['own', more]]
    return all.filter(([, kinds]) => kinds.length).map(([name, kinds]) => ({
      name,
      label: this.said(`group-${name}`),
      kinds: kinds.map((kind) => {
        const spot = { part: 'block', value: { kind }, path: [] }
        return { name: kind, label: this.kindName(spot), icon: this.iconName(spot), says: this.localized(own[kind]?.description) || (own[kind] || added.includes(kind) ? '' : this.said(`kind-says.${kind}`)) }
      }),
    }))
  }

  /** Where the next one goes. */
  goes(): string {
    const { composing: composer } = this
    const { list, index } = composer.target()
    const holder = composer.spot(list.slice(0, -1))
    const before = index > 0 ? composer.spot([...list, index - 1]) : undefined
    if (composer.into || !before) return holder?.path.length ? this.said('add-in', { what: `${this.titleOf(holder)}${composer.into ? ` · ${this.property(String(list.at(-1)), holder)}` : ''}` }) : this.said(list[0] === 'aside' ? 'add-aside' : 'add-end')
    return composer.at.length ? this.said('add-after', { what: this.titleOf(before) }) : this.said('add-end')
  }

  // ---- The figures, arranged in their own window ----

  protected override covered(): boolean {
    return this.figures.at !== null || super.covered()
  }
  arrangement(): DashboardSpec {
    return valueAt(this.composing.spec, this.figures.at!) as DashboardSpec
  }
  arrangedMeta(): ModelMeta | undefined {
    return this.composing.meta(this.figures.at!)
  }
  arranged(spec: DashboardSpec): void {
    const path = toRaw(this.figures.at!)
    this.do((composer) => composer.set(path, spec))
  }
}
