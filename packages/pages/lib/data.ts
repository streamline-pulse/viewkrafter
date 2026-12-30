/** The pages of records a list shows, whatever the server calls them. */

import {
  countOf,
  countQuery,
  DEFAULT_PAGE_SIZE,
  listQuery,
  matchesFacets,
  matchesSearch,
  sortRows,
  type DataSource,
  type ListSpec,
  type OrderTerm,
  type QueryFilter,
  type Row,
} from '@streamline-pulse/viewkrafter-core'

/** What the person asks of a list. */
export interface Sought {
  search: string
  /** The value chosen for each filter; those left open are not there. */
  filters: Record<string, string>
  order: OrderTerm[]
  /** From 0. */
  page: number
  size: number
  /** `page * size`, for who counts that way. */
  offset: number
  /** What the page before gave to go on from, for who counts that way. */
  cursor?: string
}

/** A page of records, as a list understands it. */
export interface Page {
  items: Row[]
  total?: number
  /** There are others after. */
  more: boolean
  next?: string
  /** How many records each choice of a filter has: `{ status: { open: 12 } }`. */
  counts?: Record<string, Record<string, number>>
  /** Something to tell about them: a part of the data that did not answer. */
  notice?: unknown
}

/** Loads a page of records: any of the answers `pageFrom` reads. */
export type Load = (sought: Sought) => Promise<unknown>

const first = (from: Record<string, unknown>, ...names: string[]) => names.map((name) => from[name]).find((value) => value !== undefined && value !== null)

/**
 * A page from what a server answers: a list of records, or `items`, `rows`, `data` or `results` with
 * `total` or `count`, `more` or `has_more`, `next` or `next_cursor`.
 */
export function pageFrom(answer: unknown, sought: Pick<Sought, 'offset' | 'size'>): Page {
  if (Array.isArray(answer)) return { items: answer as Row[], total: sought.offset + answer.length, more: false }
  const from = (answer ?? {}) as Record<string, unknown>
  const items = (first(from, 'items', 'rows', 'data', 'results') as Row[] | undefined) ?? []
  const counted = Number(first(from, 'total', 'count') ?? NaN)
  const total = Number.isFinite(counted) ? counted : undefined
  const next = first(from, 'next', 'next_cursor')
  const told = first(from, 'more', 'has_more')
  // Nothing says whether others follow: a full page may have.
  const more = told !== undefined ? Boolean(told) : next !== undefined ? true : total !== undefined ? sought.offset + items.length < total : items.length >= sought.size
  return { items, total, more, ...(next === undefined ? {} : { next: String(next) }), ...(from.notice ? { notice: from.notice } : {}), ...(from.counts ? { counts: from.counts as Page['counts'] } : {}) }
}

/** The filters a data source gets: those of the search on its first field, as it cannot say « one field or another ». */
export function filtersOf(sought: Sought, search: readonly string[] | undefined, more: QueryFilter[] = []): QueryFilter[] {
  const text = sought.search.trim()
  return [
    ...more,
    ...(text && search?.length ? [{ field: search[0], operator: 'contains' as const, value: text }] : []),
    ...Object.entries(sought.filters).map(([field, value]) => ({ field, operator: 'eq' as const, value })),
  ]
}

/** Pages from the records of a model; the total is asked once for the same filters. */
export function fromSource(source: () => DataSource, model: () => string, spec: () => ListSpec | undefined, search: () => readonly string[] | undefined): Load {
  let counted: { key: string; total: number | undefined } | undefined
  return async (sought) => {
    const filters = filtersOf(sought, search())
    const query = listQuery(model(), spec(), { page: sought.page, size: sought.size, filters, order: sought.order.length ? sought.order : undefined })
    const key = JSON.stringify([model(), spec()?.filters, filters])
    if (sought.page === 0) counted = undefined
    const [answer, total] = await Promise.all([source().query(query), counted?.key === key ? counted.total : undefined])
    const all = answer.total ?? total ?? countOf(await source().query(countQuery(model(), spec(), filters)))
    counted = { key, total: all }
    return { items: answer.items, total: all }
  }
}

/** Pages from records the page has already, sought and sorted here. */
export function fromRows(rows: () => readonly Row[], search: () => readonly string[] | undefined, locale: () => string): Load {
  return async (sought) => {
    const fields = search()
    const kept = rows().filter((row) => (!fields?.length || matchesSearch(row, [...fields], sought.search)) && matchesFacets(row, sought.filters))
    const sorted = sortRows(kept, sought.order, locale())
    return { items: sorted.slice(sought.offset, sought.offset + sought.size), total: kept.length }
  }
}

/** The most records an export reads. */
const EXPORTED = 10_000

/** Every record under the search and the filters, page after page, at most ten thousand. */
export async function everyRow(load: Load, sought: Sought): Promise<Row[]> {
  const rows: Row[] = []
  const size = Math.max(sought.size, 200)
  let cursor: string | undefined
  for (let page = 0; rows.length < EXPORTED; page++) {
    const asked = { ...sought, page, size, offset: page * size, cursor }
    const answer = pageFrom(await load(asked), asked)
    rows.push(...answer.items)
    if (!answer.more || !answer.items.length) break
    cursor = answer.next
  }
  return rows.slice(0, EXPORTED)
}

export { DEFAULT_PAGE_SIZE }

// ---- What is sought, kept in the address ----

const name = (prefix: string, key: string) => (prefix ? `${prefix}.${key}` : key)

/** What the address says of a list: `?q=paper&f.status=open&sort=-date&page=2&open=42`. */
export function readAddress(search: string, prefix = ''): { search: string; filters: Record<string, string>; order: OrderTerm[]; page: number; open: string | null } {
  const params = new URLSearchParams(search)
  const filters: Record<string, string> = {}
  const start = name(prefix, 'f.')
  for (const [key, value] of params) if (key.startsWith(start) && value) filters[key.slice(start.length)] = value
  const sort = params.get(name(prefix, 'sort')) ?? ''
  const order: OrderTerm[] = sort ? [{ field: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? 'desc' : 'asc' }] : []
  const page = Math.max(1, Math.floor(Number(params.get(name(prefix, 'page')) ?? 1)) || 1) - 1
  return { search: params.get(name(prefix, 'q')) ?? '', filters, order, page, open: params.get(name(prefix, 'open')) }
}

/** The same address with what is sought now; what it holds beside stays. */
export function writeAddress(search: string, prefix: string, now: { search: string; filters: Record<string, string>; order: OrderTerm[]; page: number; open: string | null }): string {
  const params = new URLSearchParams(search)
  const start = name(prefix, 'f.')
  for (const key of Array.from(params.keys())) if (key.startsWith(start)) params.delete(key)
  const put = (key: string, value: string) => (value ? params.set(name(prefix, key), value) : params.delete(name(prefix, key)))
  put('q', now.search)
  for (const [field, value] of Object.entries(now.filters)) params.set(start + field, value)
  put('sort', now.order[0] ? `${now.order[0].dir === 'desc' ? '-' : ''}${now.order[0].field}` : '')
  put('page', now.page > 0 ? String(now.page + 1) : '')
  put('open', now.open ?? '')
  const text = params.toString()
  return text ? `?${text}` : ''
}
