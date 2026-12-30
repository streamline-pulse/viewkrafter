/** A value a document prints, as a person chooses it: which one, and how it reads. */

export type Format = 'plain' | 'date-short' | 'date-long' | 'date-month' | 'moment' | 'number' | 'amount' | 'capitals'

export interface Value {
  path: string
  how: Format
  /** What goes with it: the currency of an amount, a path or a text. */
  with?: string
}

const PATH = String.raw`[A-Za-z_]\w*(?:\??\.\w+)*`
const PLAIN = new RegExp(`^${PATH}$`)
const CALL = new RegExp(`^(date|datetime|number|currency|upper)\\(\\s*(${PATH})\\s*(?:,\\s*(${PATH}|'[^']*'|\\d+)\\s*)?\\)$`)

/** What an expression prints, or null when it computes something else. */
export function readValue(expression: string): Value | null {
  const source = expression.trim()
  if (PLAIN.test(source)) return { path: source, how: 'plain' }
  const [, name, path, more] = CALL.exec(source) ?? []
  if (!name) return null
  if (name === 'date') {
    const how = `date-${more ? more.slice(1, -1) : 'short'}`
    return ['date-short', 'date-long', 'date-month'].includes(how) ? { path, how: how as Format } : null
  }
  const how = ({ datetime: 'moment', number: 'number', currency: 'amount', upper: 'capitals' } as const)[name as 'number']
  return { path, how, ...(more ? { with: more } : {}) }
}

export function writeValue({ path, how, with: more }: Value): string {
  switch (how) {
    case 'date-short':
      return `date(${path})`
    case 'date-long':
    case 'date-month':
      return `date(${path}, '${how.slice(5)}')`
    case 'moment':
      return `datetime(${path})`
    case 'number':
      return more ? `number(${path}, ${more})` : `number(${path})`
    case 'amount':
      return more ? `currency(${path}, ${more})` : `currency(${path})`
    case 'capitals':
      return `upper(${path})`
    default:
      return path
  }
}

export interface Known {
  path: string
  /** What the example has there. */
  sample: string
  list: boolean
}

/** Every value of the data, by its path; those of a list by the name its lines have. */
export function valuesOf(data: unknown, base = ''): Known[] {
  if (Array.isArray(data)) return [{ path: base, sample: String(data.length), list: true }]
  if (data && typeof data === 'object') return Object.entries(data).flatMap(([name, value]) => (/^[A-Za-z_]\w*$/.test(name) ? valuesOf(value, base ? `${base}.${name}` : name) : []))
  return base ? [{ path: base, sample: data === null || data === undefined ? '' : String(data), list: false }] : []
}

/** What the data has at a path. */
export const sampleAt = (data: unknown, path: string): unknown => path.split(/\??\./).reduce<unknown>((at, step) => (at as Record<string, unknown> | null | undefined)?.[step], data)

/** How a value most likely reads. */
export function formatFor(sample: string, path: string): Format {
  if (/^\d{4}-\d\d-\d\d$/.test(sample)) return 'date-long'
  if (/^\d{4}-\d\d-\d\dT/.test(sample)) return 'moment'
  if (/amount|total|price|montant|prix/i.test(path) && /^-?\d+(\.\d+)?$/.test(sample)) return 'amount'
  return 'plain'
}
