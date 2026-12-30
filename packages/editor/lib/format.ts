/** What each part of a page takes, as the editor asks for it: the format of the pages, and that of the views they hold. */

import { PAGE_FORMAT, PLACES, ruleOf } from '@streamline-pulse/viewkrafter-core'
import { valueAt, type Path } from './json-text.ts'

type Json = Record<string, unknown>
export type Rules = Record<string, string>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

const FIELD_TYPES = 'one:text|longtext|integer|number|money|date|datetime|time|boolean|email|url|tel|texts|file'

/** What the views hold: their own check reads it, the format of the pages names them alone. */
const VIEWS: Record<string, Rules> = {
  'list-spec': { model: 'model!', columns: 'list:column!', filters: 'filters', default_order: 'order', pagination: 'size' },
  column: { field: 'fieldname!', label: 'label', format: 'one:text|date|datetime|number|boolean', sortable: 'flag' },
  'kanban-spec': { model: 'model!', group_by: 'fieldname!', card: 'part:face!' },
  face: { title: 'fieldname!', subtitle: 'fieldname' },
  'form-spec': { model: 'model!', layout: 'list:entry!' },
  entry: { field: 'fieldname', group: 'label', fields: 'fieldnames' },
  'dashboard-spec': { model: 'model', cells: 'cells' },
}

/** Where a text of the format names something the editor can propose. */
const NAMED: Record<string, string> = {
  model: 'model',
  'record.status': 'fieldname',
  'fact.field': 'fieldname',
  'facet.field': 'fieldname',
  'field.name': 'fieldname',
  'list.search': 'fieldnames',
  'action.icon': 'icon',
  'field.type': FIELD_TYPES,
  'fact.format': 'one:text|date|datetime|ago|number|money|percent|boolean|email|url',
  'template.template': 'one-of:templates',
  'element.tag': 'one-of:elements',
}

/** The block of `viewkrafter-documents`, when the application has it. */
const DOCUMENT: Rules = { document: 'one-of:documents!', bind: 'bind' }

/** What the application says of a block of its own, in the words of the format: `{ order: 'text!', bind: 'bind' }`. */
export type OwnRules = Record<string, Rules | undefined>

/** The rules of a part, each property in its order. */
export function rulesFor(part: string, value: unknown, own: OwnRules = {}): Rules {
  if (VIEWS[part]) return VIEWS[part]
  const kind = part === 'block' && isObject(value) ? String(value.kind ?? '') : ''
  const rules: Rules = part === 'block' ? { ...PAGE_FORMAT.parts.block, ...(PAGE_FORMAT.blocks[kind] ?? own[kind] ?? (kind === 'document' ? DOCUMENT : { bind: 'bind' })) } : (PAGE_FORMAT.parts[part] ?? {})
  return Object.fromEntries(
    Object.entries(rules).map(([name, rule]) => {
      const { kind: how, of, required } = ruleOf(rule)
      if (how === 'view') return [name, `part:${of}-spec${required ? '!' : ''}`]
      // A record says the same whether it is a block or the one a list opens.
      const named = NAMED[`${kind || part}.${name}`] ?? (kind === 'record' ? NAMED[`record.${name}`] : undefined) ?? (name === 'model' ? NAMED.model : undefined)
      return [name, named ? named + (required ? '!' : '') : rule]
    }),
  )
}

export interface Spot {
  part: string
  value: Json
  path: Path
}

/** The parts on the way to `path`, the page first; empty when the path leads nowhere. */
export function wayTo(spec: unknown, path: Path, own: OwnRules = {}): Spot[] {
  if (!isObject(spec)) return []
  const way: Spot[] = [{ part: 'page', value: spec, path: [] }]
  let at = 0
  while (at < path.length) {
    const { part, value } = way.at(-1)!
    const rule = rulesFor(part, value, own)[String(path[at])]
    const { kind, of } = rule ? ruleOf(rule) : { kind: '', of: '' }
    const steps = kind === 'list' ? 2 : kind === 'part' ? 1 : 0
    if (!steps || at + steps > path.length) break
    at += steps
    const next = valueAt(spec, path.slice(0, at))
    if (!isObject(next)) return []
    way.push({ part: of, value: next, path: path.slice(0, at) })
  }
  return way
}

/** The part at `path`, or the closest one that holds it. */
export const partAt = (spec: unknown, path: Path, own?: OwnRules): Spot | undefined => wayTo(spec, path, own).at(-1)

/** The model whose records the part at `path` shows. */
export function modelAt(spec: unknown, path: Path, own?: OwnRules): string {
  for (const { value } of wayTo(spec, path, own).reverse()) {
    const model = value.model ?? (value.spec as Json | undefined)?.model
    if (typeof model === 'string' && model) return model
  }
  return ''
}

/** What an expression of that part reads: a record, what was typed, or the parameters of the address. */
export function scopeAt(spec: unknown, path: Path, own?: OwnRules): 'record' | 'values' | 'params' {
  // What a part is in, not what it is: the condition of a list is not about its records.
  for (const { part, value, path: at } of wayTo(spec, path, own).slice(0, -1).reverse()) {
    const kind = part === 'block' ? value.kind : part
    if (kind === 'steps' || kind === 'settings') return 'values'
    if (kind === 'record' || (kind === 'list' && ['menu', 'bulk'].includes(String(path[at.length])))) return 'record'
  }
  return 'params'
}

/** Whether a part stands in the tree of the page: the others are settings of one that does. */
export const isPlace = (part: string): boolean => PLACES.includes(part) || part === 'page' || part === 'record'

/** The properties of a part, in the order they are written. */
export const orderOf = (part: string, value: unknown, own?: OwnRules): string[] => Object.keys(rulesFor(part, value, own))

/** Every key of blocks, tabs, steps and sections of a page. */
export function keysOf(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const one of value) keysOf(one, out)
  else if (isObject(value)) {
    if (typeof value.key === 'string') out.add(value.key)
    for (const one of Object.values(value)) if (typeof one === 'object') keysOf(one, out)
  }
  return out
}

/** `text`, else `text-2`, `text-3`… */
export function freeKey(wanted: string, taken: ReadonlySet<string>): string {
  if (!taken.has(wanted)) return wanted
  const base = wanted.replace(/-\d+$/, '')
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`
}
