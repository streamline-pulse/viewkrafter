/**
 * JSON changed where it stands: what is not touched stays as it was written, letter for letter,
 * and what is added is written as the rest of the file is.
 */

import { readJson, type Node } from '@streamline-pulse/viewkrafter-tools/json'

export type Path = readonly (string | number)[]
type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

export const samePath = (a: Path, b: Path): boolean => a.length === b.length && a.every((step, i) => step === b[i])
export const within = (path: Path, around: Path): boolean => path.length >= around.length && around.every((step, i) => step === path[i])
/** `$.blocks[0].label`, as the check tells it. */
export const written = (path: Path): string => path.reduce<string>((out, step) => out + (typeof step === 'number' ? `[${step}]` : `.${step}`), '$')
/** The path the check tells; a name with a dot in it is not one of the format. */
export const readPath = (text: string): Path => Array.from(text.matchAll(/\[(\d+)\]|\.([^.[\]]+)/g), ([, index, name]) => (index === undefined ? name : Number(index)))

export function valueAt(value: unknown, path: Path): unknown {
  return path.reduce<unknown>((at, step) => (at === null || at === undefined ? undefined : (at as Json)[step as string]), value)
}

export function nodeAt(root: Node | undefined, path: Path): Node | undefined {
  let node = root
  for (const step of path) node = typeof step === 'number' ? node?.items?.[step] : node?.members?.findLast((m) => m.key.value === step)?.value
  return node
}

/** How a file is written. */
interface Style {
  unit: string
  /** On one line only: a file without a line break. */
  flat: boolean
  /** Nothing short is written on one line: as `JSON.stringify(…, null, 2)` does. */
  open: boolean
  /** `{ "a": 1 }`, and not `{"a":1}`. */
  roomy: boolean
}

function styleOf(text: string): Style {
  return {
    unit: /\n([ \t]+)\S/.exec(text)?.[1] ?? '  ',
    flat: !text.trim().includes('\n'),
    open: text.trim().includes('\n') && !/[{[][^\S\n]*[^\s\]}][^\n]*[\]}]/.test(text.replace(/"(?:\\.|[^"\\])*"/g, '""')),
    roomy: !/[{,]"/.test(text) || /[{,] "/.test(text),
  }
}

/** The longest value written on one line. */
const LINE = 110

function inline(value: unknown, roomy: boolean): string {
  const [colon, comma, pad] = roomy ? [': ', ', ', ' '] : [':', ',', '']
  if (Array.isArray(value)) return `[${value.map((one) => inline(one, roomy)).join(comma)}]`
  if (isObject(value)) {
    const members = Object.entries(value).filter(([, held]) => held !== undefined).map(([key, held]) => `${JSON.stringify(key)}${colon}${inline(held, roomy)}`)
    return members.length ? `{${pad}${members.join(comma)}${pad}}` : '{}'
  }
  return JSON.stringify(value) ?? 'null'
}

/** A value as the file would have it, `indent` before its last line. */
function write(value: unknown, indent: string, style: Style): string {
  if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null'
  const held = Array.isArray(value) ? value : Object.values(value).filter((one) => one !== undefined)
  const line = inline(value, style.roomy)
  // What holds lists of parts opens; a label, a column, a field stays on its line.
  const deep = held.some((one) => typeof one === 'object' && one !== null && Object.values(one).some((inner) => typeof inner === 'object' && inner !== null))
  if (!held.length || style.flat || (!style.open && !deep && indent.length + line.length <= LINE)) return line
  const next = indent + style.unit
  const lines = Array.isArray(value)
    ? value.map((one) => write(one, next, style))
    : Object.entries(value).filter(([, one]) => one !== undefined).map(([key, one]) => `${JSON.stringify(key)}: ${write(one, next, style)}`)
  const [first, last] = Array.isArray(value) ? '[]' : '{}'
  return `${first}\n${next}${lines.join(`,\n${next}`)}\n${indent}${last}`
}

/** The blanks before the line `at` is on. */
const indentAt = (text: string, at: number): string => /^[^\S\n]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0]
/** Each line after the first moved to another depth: a text of JSON holds no line break. */
const shift = (source: string, from: string, to: string): string =>
  from === to ? source : source.split('\n').map((line, i) => (i && line.startsWith(from) ? to + line.slice(from.length) : line)).join('\n')

interface Part {
  start: number
  end: number
}
const partsOf = (node: Node): Part[] =>
  node.kind === 'array' ? node.items! : node.members!.map(({ key, value }) => ({ start: key.start, end: (value ?? key).end }))

const spliced = (text: string, start: number, end: number, by: string): string => text.slice(0, start) + by + text.slice(end)

/** Puts a member or an item, `make` its text at a depth, before the one at `index`. */
function put(text: string, holder: Node, index: number, make: (indent: string, style: Style) => string): string {
  const style = styleOf(text)
  const parts = partsOf(holder)
  const around = indentAt(text, holder.start)
  if (!parts.length) {
    const [first, last] = holder.kind === 'array' ? '[]' : '{}'
    const pad = holder.kind === 'object' && style.roomy ? ' ' : ''
    const flat = make(around, style)
    const short = style.flat || (holder.kind === 'object' && !style.open && !flat.includes('\n') && around.length + flat.length < LINE)
    const next = around + style.unit
    return spliced(text, holder.start, holder.end, short ? `${first}${pad}${flat}${pad}${last}` : `${first}\n${next}${make(next, style)}\n${around}${last}`)
  }
  const lines = text.slice(holder.start, parts[0].start).includes('\n')
  if (!lines && !style.flat) {
    // A list on one line stays on it while it is short; else each of its items goes on its own.
    const one = make(around, style)
    const from = text.lastIndexOf('\n', holder.start) + 1
    const to = text.indexOf('\n', holder.end)
    if (one.includes('\n') || (to < 0 ? text.length : to) - from + one.length > LINE + 20) {
      const next = around + style.unit
      const all = parts.map((part) => shift(text.slice(part.start, part.end), around, next))
      all.splice(index, 0, make(next, style))
      const [first, last] = holder.kind === 'array' ? '[]' : '{}'
      return spliced(text, holder.start, holder.end, `${first}\n${next}${all.join(`,\n${next}`)}\n${around}${last}`)
    }
  }
  const indent = lines ? indentAt(text, parts[0].start) : around
  const gap = lines ? `,\n${indent}` : style.roomy ? ', ' : ','
  const made = make(indent, style)
  if (index >= parts.length) return spliced(text, parts.at(-1)!.end, parts.at(-1)!.end, gap + made)
  return spliced(text, parts[index].start, parts[index].start, made + gap)
}

/** Takes a member or an item away, with its comma. */
function take(text: string, holder: Node, index: number): string {
  const parts = partsOf(holder)
  if (parts.length === 1) return spliced(text, holder.start, holder.end, holder.kind === 'array' ? '[]' : '{}')
  return index === 0 ? spliced(text, parts[0].start, parts[1].start, '') : spliced(text, parts[index - 1].end, parts[index].end, '')
}

const holderOf = (text: string, path: Path): Node => {
  const node = nodeAt(readJson(text), path)
  if (!node || (node.kind !== 'array' && node.kind !== 'object')) throw new Error(`nothing holds ${written(path)}`)
  return node
}

/**
 * Gives a value to what `path` names; `undefined` takes it away. Only what differs is written.
 * A new member goes after those that `order` puts before it, else at the end.
 */
export function setAt(text: string, path: Path, value: unknown, order: readonly string[] = []): string {
  const node = nodeAt(readJson(text), path)
  if (!path.length || node) {
    if (value === undefined) {
      const holder = holderOf(text, path.slice(0, -1))
      const last = path.at(-1)!
      return take(text, holder, typeof last === 'number' ? last : holder.members!.findLastIndex((m) => m.key.value === last))
    }
    return settle(text, path, node, value, order)
  }
  if (value === undefined) return text
  const above = path.slice(0, -1)
  const name = path.at(-1)!
  if (!nodeAt(readJson(text), above)) return setAt(text, above, typeof name === 'number' ? [value] : { [name]: value }, order)
  const holder = holderOf(text, above)
  if (typeof name === 'number') return put(text, holder, name, (indent, style) => write(value, indent, style))
  const rank = order.indexOf(name)
  const after = rank < 0 ? -1 : holder.members!.findLastIndex((m) => order.indexOf(String(m.key.value)) >= 0 && order.indexOf(String(m.key.value)) < rank)
  // What the format does not order, the kind first, stays before.
  const at = rank < 0 ? holder.members!.length : after >= 0 ? after + 1 : holder.members!.findLastIndex((m) => order.indexOf(String(m.key.value)) < 0) + 1
  return put(text, holder, at, (indent, style) => `${JSON.stringify(name)}${style.flat && !style.roomy ? ':' : ': '}${write(value, indent, style)}`)
}

const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const read = (text: string, node: Node): unknown => JSON.parse(text.slice(node.start, node.end))

/** Writes what differs between what stands at `path` and `value`, and nothing else. */
function settle(text: string, path: Path, node: Node | undefined, value: unknown, order: readonly string[]): string {
  if (!node) return write(value, '', styleOf(text))
  const now = read(text, node)
  if (equal(now, value)) return text
  if (isObject(now) && isObject(value)) {
    let out = text
    for (const name of Object.keys(now)) if (value[name] === undefined) out = setAt(out, [...path, name], undefined)
    for (const [name, one] of Object.entries(value)) if (one !== undefined && !equal(now[name], one)) out = setAt(out, [...path, name], one, order)
    return out
  }
  if (Array.isArray(now) && Array.isArray(value) && now.length && value.length) {
    if (now.length === value.length) return value.reduce<string>((out, one, i) => (equal(now[i], one) ? out : setAt(out, [...path, i], one, order)), text)
    let same = 0
    while (same < Math.min(now.length, value.length) && equal(now[same], value[same])) same++
    let end = 0
    while (end < Math.min(now.length, value.length) - same && equal(now[now.length - 1 - end], value[value.length - 1 - end])) end++
    let out = text
    for (let i = now.length - end - 1; i >= same; i--) out = removeAt(out, [...path, i])
    for (let i = same; i < value.length - end; i++) out = insertAt(out, path, i, value[i])
    return out
  }
  return spliced(text, node.start, node.end, write(value, indentAt(text, node.start), styleOf(text)))
}

/** Puts a value in the list at `path`, before its item `index`. */
export const insertAt = (text: string, path: Path, index: number, value: unknown): string =>
  put(text, holderOf(text, path), index, (indent, style) => write(value, indent, style))

export const removeAt = (text: string, path: Path): string => setAt(text, path, undefined)

/** Moves an item, as it is written, into the list at `into`, before its item `index` as the lists are now. */
export function moveAt(text: string, from: Path, into: Path, index: number): { text: string; path: Path } {
  if (within(into, from)) throw new Error(`${written(from)} does not go into itself`)
  const root = readJson(text)
  const node = nodeAt(root, from)!
  const source = text.slice(node.start, node.end)
  const depth = indentAt(text, node.start)
  const list = from.slice(0, -1)
  const place = Number(from.at(-1))
  const same = samePath(list, into)
  if (same && (index === place || index === place + 1)) return { text, path: from }
  // The way to the other list, once the item is gone.
  const path = !same && within(into, list) && Number(into[list.length]) > place ? into.map((step, i) => (i === list.length ? Number(step) - 1 : step)) : into
  const at = same && index > place ? index - 1 : index
  const without = removeAt(text, from)
  const holder = nodeAt(readJson(without), path)
  const out = holder ? put(without, holder, at, (indent) => shift(source, depth, indent)) : setAt(without, path, [JSON.parse(source)])
  return { text: out, path: [...path, at] }
}
