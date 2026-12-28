import type { DataSource, Label, ModelMeta, QueryDescriptor, QueryFilter, Row } from '@streamline-pulse/viewkrafter-core'

/** Sample orders, kept in the page: what the examples of the site show. */

export type Lang = 'en' | 'fr'

const STATUSES: { value: string; label: Label }[] = [
  { value: 'received', label: { en: 'Received', fr: 'Reçue' } },
  { value: 'packing', label: { en: 'Packing', fr: 'En préparation' } },
  { value: 'shipped', label: { en: 'Shipped', fr: 'Expédiée' } },
  { value: 'delivered', label: { en: 'Delivered', fr: 'Livrée' } },
]
const CITIES = ['Lomé', 'Accra', 'Abidjan']
const CLIENTS = ['Awa M.', 'Kodjo A.', 'Afi D.', 'Moussa T.', 'Esi K.', 'Yao S.', 'Ama B.', 'Komi L.']

export const meta: ModelMeta = {
  model: 'order',
  label: { en: 'Order', fr: 'Commande' },
  permissions: { read: true, update: true },
  fields: [
    { name: 'id', type: 'integer', readonly: true },
    { name: 'number', type: 'text', label: { en: 'Number', fr: 'Numéro' } },
    { name: 'client', type: 'text', label: { en: 'Client', fr: 'Client' } },
    { name: 'city', type: 'enum', label: { en: 'City', fr: 'Ville' }, options: CITIES },
    { name: 'status', type: 'enum', label: { en: 'Status', fr: 'État' }, options: STATUSES },
    { name: 'amount', type: 'number', label: { en: 'Amount', fr: 'Montant' } },
    { name: 'date', type: 'date', label: { en: 'Date', fr: 'Date' } },
  ],
}

/** The status of an order in the language of the page: a list shows the stored value otherwise. */
export const statusCell = (lang: Lang) => (row: Row, column: { field: string }) =>
  column.field === 'status' ? STATUSES.find(({ value }) => value === row.status)?.label[lang] : undefined

const daysAgo = (n: number) => {
  const date = new Date()
  date.setDate(date.getDate() - n)
  return date.toISOString().slice(0, 10)
}

export function sampleOrders(count = 48): Row[] {
  const cities = [0, 0, 1, 0, 2, 1, 0]
  const statuses = [0, 1, 3, 3, 2, 3, 1, 3, 0, 3, 2, 3, 3, 1, 3, 2, 3]
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    number: `C-${1048 - i}`,
    client: CLIENTS[(i * 5) % CLIENTS.length],
    city: CITIES[cities[i % cities.length]],
    status: STATUSES[statuses[(i * 5) % statuses.length]].value,
    amount: 4500 + ((i * 7919) % 93) * 500,
    date: daysAgo(i),
  }))
}

const text = (value: unknown) => String(value ?? '').toLowerCase()

function matches(row: Row, { field, operator, value }: QueryFilter): boolean {
  const own = row[field] as string | number
  const asked = value as string | number
  switch (operator) {
    case 'eq':
      return text(own) === text(asked)
    case 'ne':
      return text(own) !== text(asked)
    case 'contains':
      return text(own).includes(text(asked))
    case 'gt':
      return own > asked
    case 'gte':
      return own >= asked
    case 'lt':
      return own < asked
    case 'lte':
      return own <= asked
    case 'in':
      return Array.isArray(value) && value.map(text).includes(text(own))
    case 'is_null':
      return own === null || own === undefined
    case 'not_null':
      return own !== null && own !== undefined
  }
}

/** `sum(amount) as n`, split into what it computes, on which field, under which name. */
const AGGREGATE = /^(count|sum|avg|min|max)\((.*?)\)\s+as\s+(\w+)$/

function aggregate(kind: string, numbers: number[]): number {
  const sum = numbers.reduce((total, n) => total + n, 0)
  switch (kind) {
    case 'sum':
      return sum
    case 'avg':
      return numbers.length ? sum / numbers.length : 0
    case 'min':
      return Math.min(...numbers)
    case 'max':
      return Math.max(...numbers)
    default:
      return numbers.length
  }
}

function groups(rows: Row[], query: QueryDescriptor): Row[] {
  const by = query.group_by ?? []
  const found = new Map<string, Row[]>()
  for (const row of rows) {
    const key = JSON.stringify(by.map((field) => row[field]))
    found.set(key, [...(found.get(key) ?? []), row])
  }
  if (!by.length && !found.size) found.set('', [])
  return [...found.values()].map((group) => {
    const answer: Row = Object.fromEntries(by.map((field) => [field, group[0]?.[field]]))
    for (const term of query.select ?? []) {
      const [, kind, field, name] = AGGREGATE.exec(term) ?? []
      if (kind) answer[name] = aggregate(kind, group.map((row) => Number(row[field]) || 0))
    }
    return answer
  })
}

export interface OrdersOptions {
  rows?: Row[]
  onQuery?: (query: QueryDescriptor) => void
  onUpdate?: () => void
}

/** A data source over rows held in memory. An application would ask its server instead. */
export function ordersSource({ rows = sampleOrders(), onQuery, onUpdate }: OrdersOptions = {}): DataSource {
  return {
    async meta() {
      return meta
    },
    async query(query) {
      onQuery?.(query)
      let found = rows.filter((row) => (query.filters ?? []).every((filter) => matches(row, filter)))
      if (query.group_by?.length || query.select?.some((term) => AGGREGATE.test(term))) {
        found = groups(found, query)
      }
      for (const { field, dir } of [...(query.order_by ?? [])].reverse()) {
        const way = dir === 'desc' ? -1 : 1
        const value = (row: Row) => row[field] as string | number
        found = [...found].sort((a, b) => (value(a) > value(b) ? way : value(a) < value(b) ? -way : 0))
      }
      const start = query.offset ?? 0
      return { items: found.slice(start, start + (query.limit ?? found.length)), total: found.length }
    },
    async update(_model, id, values) {
      Object.assign(rows.find((row) => String(row.id) === String(id)) ?? {}, values)
      onUpdate?.()
    },
  }
}
