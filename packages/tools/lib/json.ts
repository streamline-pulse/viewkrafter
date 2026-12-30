/** JSON as it is being written: every value with its place, and what is missing left out. */

export interface Node {
  kind: 'object' | 'array' | 'string' | 'other'
  start: number
  end: number
  /** What a text, a number or a word says. */
  value?: unknown
  members?: { key: Node; value?: Node }[]
  items?: Node[]
}

export function readJson(text: string): Node | undefined {
  let at = 0
  const blank = () => {
    while (/[\s,]/.test(text[at] ?? '')) at++
  }
  const string = (): Node => {
    const start = at++
    while (at < text.length && text[at] !== '"' && text[at] !== '\n') at += text[at] === '\\' ? 2 : 1
    if (text[at] === '"') at++
    at = Math.min(at, text.length)
    let value: unknown
    try {
      value = JSON.parse(text.slice(start, at))
    } catch {
      value = text.slice(start + 1, at)
    }
    return { kind: 'string', start, end: at, value }
  }
  const read = (): Node | undefined => {
    blank()
    const start = at
    const first = text[at]
    if (first === '"') return string()
    if (first === '{') {
      at++
      const members: Node['members'] = []
      for (;;) {
        blank()
        if (at >= text.length || text[at] === '}' || text[at] === ']') break
        if (text[at] !== '"') {
          at++
          continue
        }
        const key = string()
        while (/\s/.test(text[at] ?? '')) at++
        if (text[at] !== ':') {
          members.push({ key })
          continue
        }
        at++
        while (/\s/.test(text[at] ?? '')) at++
        members.push({ key, value: /[,}\]]/.test(text[at] ?? ',') ? undefined : read() })
      }
      if (text[at] === '}') at++
      return { kind: 'object', start, end: at, members }
    }
    if (first === '[') {
      at++
      const items: Node[] = []
      for (;;) {
        blank()
        if (at >= text.length || text[at] === ']' || text[at] === '}') break
        const item = read()
        if (item) items.push(item)
        else at++
      }
      if (text[at] === ']') at++
      return { kind: 'array', start, end: at, items }
    }
    while (at < text.length && !/[\s,:{}[\]"]/.test(text[at])) at++
    if (at === start) return undefined
    const word = text.slice(start, at)
    let value: unknown = word
    try {
      value = JSON.parse(word)
    } catch {
      // A word that is not finished.
    }
    return { kind: 'other', start, end: at, value }
  }
  return read()
}

export const member = (node: Node | undefined, name: string): Node | undefined => node?.members?.find((m) => m.key.value === name)?.value
export const textOf = (node: Node | undefined): string | undefined => (typeof node?.value === 'string' ? node.value : undefined)

export interface Spot {
  /** The values that hold the place, the whole file first, each with the name or the index that leads to the next. */
  way: { node: Node; step: string | number }[]
  /** The value there; undefined where one is to be written. */
  node?: Node
  /** What is written there: the name of a member of `node`, or a value. */
  role: 'name' | 'value'
  /** The name there, when it is one. */
  key?: Node
}

/** Where an offset stands. */
export function spotAt(text: string, root: Node | undefined, offset: number): Spot {
  const way: Spot['way'] = []
  let node = root
  const within = (n: Node) => offset > n.start && (offset < n.end || !closed(text, n))
  while (node) {
    if (node.kind === 'object' && within(node)) {
      const held = node.members!.find(({ key, value }, i) => {
        const next = node!.members![i + 1]?.key.start ?? node!.end
        const comma = text.indexOf(',', value ? value.end : key.end)
        return offset >= key.start && offset <= (value ? value.end : comma >= 0 && comma < next ? comma : next)
      })
      if (!held) return { way, node, role: 'name' }
      if (offset <= held.key.end) return { way, node, role: 'name', key: held.key }
      const colon = text.indexOf(':', held.key.end)
      if (colon < 0 || offset <= colon) return { way, node, role: 'name' }
      // A blank line below a name without a value is a place for another name.
      if (!held.value && text.slice(colon, offset).includes('\n')) return { way, node, role: 'name' }
      way.push({ node, step: String(held.key.value) })
      if (!held.value || offset < held.value.start) return { way, role: 'value' }
      node = held.value
      continue
    }
    if (node.kind === 'array' && within(node)) {
      const index = node.items!.findIndex((item) => offset >= item.start && offset <= item.end)
      if (index < 0) {
        way.push({ node, step: node.items!.filter((item) => item.end < offset).length })
        return { way, role: 'value' }
      }
      way.push({ node, step: index })
      node = node.items![index]
      continue
    }
    return { way, node, role: 'value' }
  }
  return { way, role: 'value' }
}

const closed = (text: string, node: Node) => node.end - node.start > 1 && text[node.end - 1] === (node.kind === 'object' ? '}' : ']')
