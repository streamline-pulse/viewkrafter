/** JSON as a person writes it: what is short stays on its line. */
export function compact(value: unknown, indent = '', width = 72): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const list = Array.isArray(value)
  const parts = list ? value.map((one) => ['', one] as const) : Object.entries(value).filter(([, one]) => one !== undefined).map(([key, one]) => [`${JSON.stringify(key)}: `, one] as const)
  const [open, close] = list ? ['[', ']'] : ['{ ', ' }']
  const line = parts.length ? `${open}${parts.map(([key, one]) => key + compact(one, '', Infinity)).join(', ')}${close}` : list ? '[]' : '{}'
  if (indent.length + line.length <= width) return line
  const inside = `${indent}  `
  return `${open.trim()}\n${parts.map(([key, one]) => inside + key + compact(one, inside, width)).join(',\n')}\n${indent}${close.trim()}`
}
