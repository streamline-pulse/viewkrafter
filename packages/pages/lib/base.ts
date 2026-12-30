/** What the pages share: what they ask of the host, and how what a page says in data is read. */

import type { DataSource, FieldMeta, HistoryEntry, ModelMeta, QueryFilter, Row } from '@streamline-pulse/viewkrafter-core'
import { formatOf, formatValue } from '@streamline-pulse/viewkrafter-core'
import { createKitHost, KitComponent, type KitHost, type KitHostOptions } from '@streamline-pulse/viewkrafter-kit'
import { registry, RequestError, toRaw, type Scope, type SimpleHost } from '@streamline-pulse/viewkrafter-templates'
import { run } from '@streamline-pulse/viewkrafter-templates/expressions'
import { said } from './messages.ts'
import { changed } from './registry.ts'

/** What the pages and the views ask of the host beyond the kit. Both may be left out. */
export interface PagesHost extends KitHost {
  /** Where records come from: what a view or a page that names a model reads and writes. */
  data?: DataSource
  /** Whether the person has this right. Those of a model are asked as `order:update`. */
  can?(right: string): boolean
}

export type PagesHostOptions = KitHostOptions & Pick<PagesHost, 'data' | 'can'>

/** `createKitHost`, with the records and the rights of the application. */
export const createPagesHost = (options: PagesHostOptions = {}): SimpleHost & PagesHost => createKitHost(options) as SimpleHost & PagesHost

const listeners = new Set<(by: Element | undefined) => void>()
let writing: Element | undefined

/** Hears what is saved through the records of the host, and by which component when a page did it. */
export function onSaved(listener: (by: Element | undefined) => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function savedBy<T>(who: Element, save: () => T): T {
  writing = who
  try {
    return save()
  } finally {
    writing = undefined
  }
}

const ACTS = ['read', 'create', 'update', 'delete'] as const
const narrowed = new WeakMap<DataSource, WeakMap<object, DataSource>>()

/** The records of the host; what a model allows is what its source says, and what the person has the right to. What it saves is told to `onSaved`. */
export function sourceOf(host: PagesHost): DataSource | undefined {
  const { data } = host
  if (!data) return data
  let known = narrowed.get(data)
  if (!known) narrowed.set(data, (known = new WeakMap()))
  let own = known.get(host)
  if (!own) {
    own = Object.create(data) as DataSource
    // Called on the source itself: it may be an object with fields of its own.
    for (const name of ['query', 'update', 'create', 'remove', 'history', 'subscribe'] as const) {
      const method = data[name] as ((...args: unknown[]) => unknown) | undefined
      if (!method) continue
      const saves = name === 'create' || name === 'update' || name === 'remove'
      const value = async (...args: unknown[]) => {
        const by = writing
        const answer = await method.apply(data, args)
        for (const listener of Array.from(listeners)) listener(by)
        return answer
      }
      Object.defineProperty(own, name, { value: saves ? value : method.bind(data) })
    }
    if (!host.can) own.meta = data.meta.bind(data)
    else own.meta = async (model) => {
      const meta = await data.meta(model)
      const permissions = Object.fromEntries(ACTS.map((act) => [act, meta.permissions?.[act] !== false && host.can!(`${model}:${act}`)]))
      return { ...meta, permissions }
    }
    known.set(host, own)
  }
  return own
}

/** What the server says the person may do: names that are true, a list of names, or a function. */
export type May = Record<string, unknown> | string[] | ((name: string) => boolean)

/** A value read by a name or a path: `client.name`. */
export const valueAt = (row: unknown, path: string): unknown => path.split('.').reduce<unknown>((value, part) => (value as Row | null | undefined)?.[part], row)

/** An address with what it names of the record: `/orders/{id}`. */
export const addressOf = (to: string, row: unknown): string => to.replace(/\{([\w.]+)\}/g, (_, path: string) => encodeURIComponent(String(valueAt(row, path) ?? '')))

/** What stops before anything is sent: said as it is, and no fault of the application. */
export class Unfinished extends Error {}

/** A component of a page: what the kit gives, the texts of the pages, and how conditions and rights are read. */
export class PagePart extends KitComponent {
  declare env: PagesHost

  override said(name: string, vars?: Record<string, unknown>): string {
    return said(this.env, name, vars)
  }

  override failure(e: unknown): string {
    return e instanceof Unfinished ? e.message : super.failure(e)
  }

  /** The props once the other parts of the application made their changes: what is drawn follows them. */
  shown<P = Record<string, unknown>>(kind: string): P {
    return changed(this.props, kind) as P
  }

  /** The names expressions read: what surrounds this part, then its own. */
  scoped(more: Record<string, unknown> = {}): Scope {
    const around = (this.props.scope as Scope | undefined) ?? {}
    return { params: {}, ...around, env: this.env, can: (right: string) => this.may(right), ...more }
  }

  /** Whether a condition holds: a function, an expression, or a plain answer; `failed` when it cannot be read. */
  holds(rule: unknown, more: Record<string, unknown> = {}, failed = false): boolean {
    if (rule === undefined || rule === null) return true
    try {
      if (typeof rule === 'function') return Boolean((rule as (of: unknown) => unknown)(more.record ?? more.values))
      return Boolean(typeof rule === 'string' ? run(rule, this.scoped(more)) : rule)
    } catch (e) {
      console.error(`[viewkrafter] a condition does not hold: ${String(rule)}`, e)
      return failed
    }
  }

  /** What an expression gives, or undefined when it cannot be read. */
  computed(expression: string | undefined, more: Record<string, unknown> = {}): unknown {
    if (!expression) return undefined
    try {
      return run(expression, this.scoped(more))
    } catch (e) {
      console.error(`[viewkrafter] ${expression}`, e)
      return undefined
    }
  }

  /** Whether the person may: what the page was told, then what the host says. */
  may(name: string | undefined, model?: ModelMeta): boolean {
    if (!name) return true
    const told = this.props.may as May | undefined
    if (typeof told === 'function') return Boolean(told(name))
    if (Array.isArray(told)) {
      if (told.includes(name)) return true
      // A list says all that is allowed.
      return false
    }
    if (told && Object.hasOwn(toRaw(told), name)) return Boolean(told[name])
    const allowed = model?.permissions?.[name as 'read']
    if (allowed !== undefined) return allowed
    if (model) return this.env.can ? this.env.can(`${model.model}:${name}`) : true
    return this.env.can ? this.env.can(name) : true
  }

  /** What may be seen of parts that say `needs` and `when`. */
  seen<T extends { needs?: string; when?: unknown }>(parts: readonly T[] | undefined, more: Record<string, unknown> = {}): T[] {
    return (parts ?? []).filter((part) => this.may(part.needs) && this.holds(part.when, more))
  }

  /**
   * Where something is written: the data source of the host for its records; nothing when the page
   * loads its own, or when the source does not write that, and the application does it, by `act`.
   */
  writer<M extends 'create' | 'update' | 'remove'>(how: M, own = false): (DataSource & Required<Pick<DataSource, M>>) | undefined {
    const source = own ? undefined : sourceOf(this.env)
    const save = source?.[how] as ((...args: unknown[]) => Promise<unknown>) | undefined
    if (!save) return undefined
    // Called and named at once: what is saved next is another's.
    const value = (...args: unknown[]) => savedBy(this, () => save(...args))
    return Object.create(source!, { [how]: { value } })
  }

  /** The page of the application at `to`, what it names taken from the record. */
  go(to: string, row?: unknown): void {
    this.env.navigate(addressOf(to, row ?? this.scoped().params))
  }

  /** A label with what it names of the record: `{number} · {client.name}`. */
  filled(label: unknown, row: unknown, meta?: ModelMeta): string {
    return this.localized(label).replace(/\{([\w.]+)\}/g, (_, path: string) => String(this.written(valueAt(row, path), meta?.fields.find((f) => f.name === path), undefined, row as Row, '')))
  }

  /** A value as the person reads it: the name of a choice, a date, an amount. */
  written(value: unknown, field?: FieldMeta, format?: string, row?: Row, nothing = '—'): unknown {
    if (value === null || value === undefined || value === '') return nothing
    if (Array.isArray(value)) return value.map((one) => this.written(one, field, format, row, nothing)).join(', ')
    const named = this.choice(value, field)
    if (named !== undefined) return named
    const type = format ?? field?.type ?? ''
    if (type === 'boolean') return this.said(value ? 'yes' : 'no')
    const write = registry<(...args: unknown[]) => unknown>('fields').get(type === 'integer' || type === 'float' ? 'number' : type)
    if (write) return write(value, this, row ?? {}, {})
    return typeof value === 'object' ? this.localized(value) || JSON.stringify(value) : formatValue(value, formatOf(type), this.env.locale)
  }

  /** What the model calls a choice; undefined when it says nothing of it. */
  choice(value: unknown, field?: FieldMeta): string | undefined {
    const option = field?.options?.find((o) => typeof o === 'object' && o.value === String(value))
    return typeof option === 'object' && option.label ? this.localized(option.label) : undefined
  }

  /** The label of a field: its own, else that of the model, else its name. */
  labelled(label: unknown, field: FieldMeta | undefined, name: string): string {
    return this.localized(label) || this.localized(field?.label) || name
  }
}

/** What went wrong field by field, when the answer of the server says it: `{ errors: { email: '…' } }`, or a list of `{ field, message }`. */
export function refusedFields(error: unknown): Record<string, string> {
  if (!(error instanceof RequestError)) return {}
  const body = (error.body ?? {}) as Record<string, unknown>
  const inner = (typeof body.error === 'object' && body.error ? body.error : {}) as Record<string, unknown>
  const told = inner.fields ?? inner.errors ?? body.fields ?? body.errors
  if (Array.isArray(told))
    return Object.fromEntries(told.flatMap((one: Record<string, unknown>) => {
      const name = one?.field ?? one?.name ?? one?.path
      return typeof name === 'string' ? [[name, String(one.message ?? '')]] : []
    }))
  if (!told || typeof told !== 'object') return {}
  return Object.fromEntries(Object.entries(told).map(([name, words]) => [name, String(Array.isArray(words) ? words[0] : words)]))
}

/** What a server means by an error status the person can do nothing about here: not allowed, not there. */
export function refusal(error: unknown): 'denied' | 'missing' | '' {
  if (!(error instanceof RequestError)) return ''
  return error.status === 403 || error.status === 401 ? 'denied' : error.status === 404 || error.status === 410 ? 'missing' : ''
}

/** Asks before the page is left while something typed is not saved; gives how to stop. */
export function guard(unsaved: () => boolean): () => void {
  const leaving = (event: BeforeUnloadEvent) => {
    if (unsaved()) event.preventDefault()
  }
  window.addEventListener('beforeunload', leaving)
  return () => window.removeEventListener('beforeunload', leaving)
}

/** One record of a source, or undefined when it has none of that key. */
export async function recordOf(source: DataSource, model: string, id: unknown, by = 'id'): Promise<Row | undefined> {
  const filters: QueryFilter[] = [{ field: by, operator: 'eq', value: id }]
  return (await source.query({ source: model, filters, limit: 1 })).items[0]
}

export type { HistoryEntry }
