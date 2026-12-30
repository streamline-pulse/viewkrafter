// Records kept in the page, asked as those of a server are. Replace it by a source of your own: https://viewkrafter.com/guides/data-source/
import { matchesSearch } from '@streamline-pulse/viewkrafter-core'
import type { DataSource, HistoryEntry, ModelMeta, QueryDescriptor, QueryFilter, QueryResult, Row } from '@streamline-pulse/viewkrafter-core'

const text = (value: unknown) => String(value ?? '').toLowerCase()

function holds(row: Row, { field, operator, value }: QueryFilter): boolean {
  const own = row[field]
  const [a, b] = [own as number, value as number]
  switch (operator) {
    case 'eq':
      return String(own) === String(value)
    case 'ne':
      return String(own) !== String(value)
    case 'contains':
      return text(own).includes(text(value))
    case 'in':
      return (value as unknown[]).map(String).includes(String(own))
    case 'gt':
      return a > b
    case 'gte':
      return a >= b
    case 'lt':
      return a < b
    case 'lte':
      return a <= b
    case 'is_null':
      return own === null || own === undefined
    case 'not_null':
      return own !== null && own !== undefined
    default:
      return true
  }
}

export class Memory implements DataSource {
  readonly searches = true
  /** What was asked, to look at. */
  readonly asked: QueryDescriptor[] = []
  private past = new Map<string, HistoryEntry[]>()

  constructor(
    readonly models: Record<string, ModelMeta>,
    readonly records: Record<string, Row[]>,
    /** Who does what is done here. */
    private readonly me = 'You',
  ) {}

  meta(model: string): Promise<ModelMeta> {
    const meta = this.models[model]
    return meta ? Promise.resolve(meta) : Promise.reject(new Error(`no model ${model}`))
  }

  async query(asked: QueryDescriptor): Promise<QueryResult> {
    this.asked.push(asked)
    const rows = (this.records[asked.source] ?? []).filter((row) => (asked.filters ?? []).every((f) => holds(row, f)) && (!asked.search || matchesSearch(row, asked.search.fields, asked.search.text)))
    const figure = /^(count|sum|avg|min|max)\((\*|\w+)\) as (\w+)$/
    const figures = (asked.select ?? []).map((s) => figure.exec(s)).filter((m) => m !== null)
    const reckon = (of: Row[]) =>
      Object.fromEntries(
        figures.map(([, how, field, as]) => {
          const values = of.map((r) => Number(r[field] ?? 0))
          const sum = values.reduce((a, b) => a + b, 0)
          return [as, { count: of.length, sum, avg: values.length ? sum / values.length : 0, min: Math.min(...values), max: Math.max(...values) }[how as 'sum']]
        }),
      )
    if (asked.group_by?.length) {
      const groups = new Map<string, Row[]>()
      for (const row of rows) {
        const key = JSON.stringify(asked.group_by.map((f) => row[f] ?? null))
        groups.set(key, [...(groups.get(key) ?? []), row])
      }
      return { items: Array.from(groups, ([key, of]) => ({ ...Object.fromEntries((JSON.parse(key) as unknown[]).map((v, i) => [asked.group_by![i], v])), ...reckon(of) })) }
    }
    if (figures.length) return { items: [reckon(rows)] }
    const order = asked.order_by ?? []
    const sorted = rows.slice().sort((a, b) => {
      for (const { field, dir } of order) {
        const [x, y] = [a[field], b[field]] as [string, string]
        if (x !== y) return (x > y ? 1 : -1) * (dir === 'desc' ? -1 : 1)
      }
      return 0
    })
    const from = asked.offset ?? 0
    return { items: sorted.slice(from, from + (asked.limit ?? 50)).map((row) => ({ ...row })) }
  }

  private told(model: string, id: unknown, entry: HistoryEntry): void {
    const key = `${model}/${String(id)}`
    this.past.set(key, [{ at: new Date().toISOString(), by: this.me, ...entry }, ...(this.past.get(key) ?? [])])
  }

  async update(model: string, id: unknown, values: Row): Promise<void> {
    const row = this.records[model].find((r) => String(r.id) === String(id))
    if (!row) throw new Error('it is not there')
    const fields = this.models[model].fields
    const changes = Object.entries(values)
      .filter(([name, value]) => row[name] !== value)
      .map(([name, after]) => ({ label: fields.find((f) => f.name === name)?.label ?? name, before: row[name], after }))
    Object.assign(row, values)
    this.told(model, id, { title: { en: 'Changed', fr: 'Modifié' }, changes })
  }

  async create(model: string, values: Row): Promise<Row> {
    const rows = this.records[model]
    const row: Row = { ...values, id: Math.max(0, ...rows.map((r) => Number(r.id))) + 1 }
    rows.unshift(row)
    this.told(model, row.id, { title: { en: 'Created', fr: 'Créé' }, tone: 'success' })
    return { ...row }
  }

  async remove(model: string, id: unknown): Promise<void> {
    this.records[model] = this.records[model].filter((r) => String(r.id) !== String(id))
  }

  async history(model: string, id: unknown): Promise<HistoryEntry[]> {
    return this.past.get(`${model}/${String(id)}`) ?? []
  }
}
