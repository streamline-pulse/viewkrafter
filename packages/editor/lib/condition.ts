/** A condition read as a person says it: a field, how it is compared, a value. What it cannot say stays written by hand. */

export type Compare = 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'full' | 'empty'

export interface Clause {
  field: string
  how: Compare
  value?: string | number | boolean
}

const SIGNS: Record<string, Compare> = { '===': 'eq', '!==': 'ne', '==': 'eq', '!=': 'ne', '>=': 'gte', '<=': 'lte', '>': 'gt', '<': 'lt' }
const WRITTEN: Partial<Record<Compare, string>> = { eq: '===', ne: '!==', gt: '>', lt: '<', gte: '>=', lte: '<=' }
const CLAUSE = /^(!?)(record|values|params)((?:\??\.[A-Za-z_]\w*)+)(?:\s*(===|!==|==|!=|>=|<=|>|<)\s*('(?:[^'\\]|\\['\\])*'|"[^"\\]*"|-?\d+(?:\.\d+)?|true|false))?$/

/** The same, on values that have no name before them, in a document; `and` may be written as a word there. */
const FREE = new RegExp(CLAUSE.source.replace(String.raw`(record|values|params)((?:\??\.[A-Za-z_]\w*)+)`, String.raw`()([A-Za-z_]\w*(?:\??\.\w+)*)`))

/** The clauses of `source`, all of which hold; null when it says something else. */
export function readCondition(source: string, scope: string): Clause[] | null {
  if (!source.trim()) return []
  const clauses: Clause[] = []
  // `&&` inside a text is not one: what it cuts does not read, and stays written by hand.
  for (const part of source.split(scope ? '&&' : /&&|\band\b/)) {
    const [, not, from, path, sign, value] = (scope ? CLAUSE : FREE).exec(part.trim()) ?? []
    if (from !== scope || (not && sign)) return null
    const field = path.replace(/^\??\./, '').replace(/\?\./g, '.')
    if (!sign) clauses.push({ field, how: not ? 'empty' : 'full' })
    else clauses.push({ field, how: SIGNS[sign], value: /^['"]/.test(value) ? value.slice(1, -1).replace(/\\(['\\])/g, '$1') : value === 'true' || value === 'false' ? value === 'true' : Number(value) })
  }
  return clauses
}

export function writeCondition(clauses: readonly Clause[], scope: string): string {
  return clauses
    .map(({ field, how, value }) => {
      const name = scope ? `${scope}.${field}` : field
      if (how === 'full') return name
      if (how === 'empty') return `!${name}`
      return `${name} ${WRITTEN[how]} ${typeof value === 'string' ? `'${value.replace(/['\\]/g, '\\$&')}'` : String(value ?? "''")}`
    })
    .join(' && ')
}
