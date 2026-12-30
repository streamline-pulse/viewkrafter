/** What the parts of the editor share. */

import type { ViewError } from '@streamline-pulse/viewkrafter-core'
import { PagePart } from '@streamline-pulse/viewkrafter-pages'
import type { Composer } from './composer.ts'
import type { Spot } from './format.ts'
import { readPath, type Path } from './json-text.ts'
import { KINDS, said, tells } from './messages.ts'

type Json = Record<string, unknown>

/** The icon of each kind of block and of each part. */
export const ICONS: Record<string, string> = {
  list: 'editor-list', kanban: 'editor-board', dashboard: 'editor-figures', form: 'editor-form', record: 'editor-record', steps: 'editor-steps', settings: 'editor-settings',
  text: 'editor-text', link: 'editor-link', document: 'editor-document', columns: 'editor-columns', card: 'editor-card', tabs: 'editor-tabs', zone: 'editor-zone',
  element: 'editor-element', template: 'editor-template', page: 'editor-page', tab: 'editor-tab', step: 'editor-step', section: 'editor-section',
}

/** How the application calls a block of its own, and what draws its icon. */
export interface OwnKind {
  label?: unknown
  description?: unknown
  icon?: string
  /** What its settings ask, in the words of the format: `{ order: 'text!', live: 'flag' }`. */
  properties?: Record<string, string>
  /** What it holds when it is added. */
  start?: Json
}

export class EditorPart extends PagePart {
  override said(name: string, vars?: Record<string, unknown>): string {
    return said(this.env, name, vars)
  }
  protected get composer(): Composer {
    return this.props.composer as Composer
  }
  /** Changes what is composed, then has everything follow. */
  protected edit(change: (composer: Composer) => unknown): void {
    ;(this.props.edit as (change: (composer: Composer) => unknown) => void)(change)
  }

  /** What a kind of block, or a part, is called. */
  kindName({ part, value }: Pick<Spot, 'part' | 'value'>): string {
    if (part !== 'block') return tells(`one.${part}`) ? this.said(`one.${part}`) : ''
    const kind = String(value.kind ?? '')
    const own = (this.props.kinds as Record<string, OwnKind> | undefined)?.[kind]
    return this.localized(own?.label) || (KINDS[kind] ? this.said(`kind.${kind}`) : kind)
  }
  iconName({ part, value }: Pick<Spot, 'part' | 'value'>): string {
    const kind = part === 'block' ? String(value.kind ?? '') : part
    return (this.props.kinds as Record<string, OwnKind> | undefined)?.[kind]?.icon ?? ICONS[kind] ?? 'editor-element'
  }
  /** The name of a field, as the model calls it. */
  fieldName(name: unknown, path: Path): string {
    const field = this.composer.meta(path)?.fields.find((f) => f.name === name)
    return this.localized(field?.label) || String(name ?? '')
  }
  /** What a person calls a part: its title, its words, the records it shows, else what it is. */
  titleOf(spot: Pick<Spot, 'part' | 'value' | 'path'>): string {
    const { part, value, path } = spot
    const own = this.localized(value.label) || (value.kind === 'text' ? this.localized(value.text) : '') || (part === 'record' || value.kind === 'record' ? '' : this.localized(value.title))
    if (own) return own.length > 60 ? `${own.slice(0, 58)}…` : own
    const field = value.field ?? (part === 'field' ? value.name : undefined)
    if (field) return this.fieldName(field, path)
    if (part === 'block' && value.kind !== 'text') {
      const model = (value.spec as Json | undefined)?.model ?? value.model
      const known = typeof model === 'string' ? this.composer.metas.get(model) : undefined
      const name = this.localized(known?.label) || String(value.document ?? value.template ?? value.tag ?? '')
      if (name) return `${this.kindName(spot)} · ${name}`
    }
    return this.kindName(spot)
  }

  /** What a property is called, by the part it is in. */
  property(name: string, { part, value }: Pick<Spot, 'part' | 'value'>, more = false): string {
    const kind = part === 'block' ? String(value.kind ?? '') : part
    const base = more ? 'property-says' : 'property'
    const own = [`${base}.${kind}.${name}`, `${base}.${name}`].find(tells)
    // The words of `label` do not explain that of a column.
    if (more && tells(`property.${kind}.${name}`) && own === `${base}.${name}`) return ''
    return own ? this.said(own) : more ? '' : name
  }

  /** What is wrong, in a sentence. */
  sentence(error: ViewError): string {
    const known = tells(`wrong.${error.code}`)
    return this.said(known ? `wrong.${error.code}` : 'wrong.other', { name: error.message })
  }
  /** The same, with the property it is about. */
  told(error: ViewError): { path: Path; where: string; what: string } {
    const path = readPath(error.path)
    const spot = this.composer.spot(path)
    const name = path.slice(spot?.path.length ?? 0).find((step) => typeof step === 'string' && !['spec', 'card'].includes(step))
    return { path, where: spot ? this.titleOf(spot) : '', what: `${name && spot && name !== 'kind' ? `${this.property(String(name), spot)}${this.env.locale.startsWith('fr') ? ' : ' : ': '}` : ''}${this.sentence(error)}` }
  }
}
