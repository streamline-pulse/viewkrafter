/** Where each element of a template stands in its text, to move and take it as it is written. */

import type { Piece } from '@streamline-pulse/viewkrafter-documents'

export type Element = Extract<Piece, { kind: 'element' }>
export const isElement = (piece: Piece | undefined): piece is Element => piece?.kind === 'element'

export interface Span {
  start: number
  /** After the `>` of its opening tag. */
  inner: number
  /** Before its closing tag; that of `inner` when it closes at once, `<p/>`. */
  outer: number
  end: number
  /** Written `<p/>`. */
  closed: boolean
}

/** The end of a tag that opens at `at`: a `>` in a value is not one. */
function tagEnd(text: string, at: number): number {
  let quote = ''
  for (let i = at; i < text.length; i++) {
    const c = text[i]
    if (quote) quote = c === quote ? '' : quote
    else if (c === '"' || c === "'") quote = c
    else if (c === '>') return i + 1
  }
  return text.length
}

/** Every element of a text that reads, by its place: `''` the root, `0.2` an element in its first one. */
export function spansOf(text: string, root: Element): Map<string, Span> {
  const spans = new Map<string, Span>()
  // The tags one after the other are the elements in their order: the tree names them.
  const tags: Omit<Span, 'end' | 'outer'>[] = []
  const open: (Span & { at: number })[] = []
  const all: Span[] = []
  for (let i = text.indexOf('<'); i >= 0; i = text.indexOf('<', i)) {
    if (text.startsWith('<!--', i)) i = text.indexOf('-->', i) + 3
    else if (text.startsWith('<![CDATA[', i)) i = text.indexOf(']]>', i) + 3
    else if (text.startsWith('<?', i)) i = text.indexOf('?>', i) + 2
    else if (text.startsWith('<!', i)) i = tagEnd(text, i)
    else if (text[i + 1] === '/') {
      const end = tagEnd(text, i)
      const one = open.pop()
      if (one) Object.assign(all[one.at], { outer: i, end })
      i = end
    } else {
      const inner = tagEnd(text, i)
      const closed = text[inner - 2] === '/'
      const span: Span = { start: i, inner, outer: inner, end: inner, closed }
      all.push(span)
      if (!closed) open.push({ ...span, at: all.length - 1 })
      i = inner
    }
    if (tags.length > 100_000) break
  }
  let next = 0
  const name = (piece: Element, path: string): void => {
    spans.set(path, all[next++])
    piece.children.forEach((child, i) => isElement(child) && name(child, path ? `${path}.${i}` : String(i)))
  }
  name(root, '')
  return spans
}

/** The blanks before the line `at` is on. */
export const indentAt = (text: string, at: number): string => /^[^\S\n]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0]

/** Whether `at` begins its line. */
const alone = (text: string, at: number): boolean => /(^|\n)[^\S\n]*$/.test(text.slice(0, at))

const shift = (source: string, from: string, to: string): string => source.split('\n').map((line, i) => (i && line.startsWith(from) ? to + line.slice(from.length) : line)).join('\n')

/** Takes an element away with the line it is on. */
export function without(text: string, { start, end }: Span): string {
  let from = start
  if (alone(text, start)) from = Math.max(0, text.lastIndexOf('\n', start - 1))
  return text.slice(0, from) + text.slice(end)
}

/** An element as it is written, its lines as if it stood at the start of one. */
export const sourceOf = (text: string, { start, end }: Span): string => shift(text.slice(start, end), indentAt(text, start), '')

/** Puts `xml`, written at the start of a line, in `holder`: after `before`, else ahead of `after`, else alone. */
export function placed(text: string, xml: string, holder: Span, before?: Span, after?: Span): string {
  const put = (at: number, what: string, to = at) => text.slice(0, at) + what + text.slice(to)
  if (before) return alone(text, before.start) ? put(before.end, `\n${indentAt(text, before.start)}${shift(xml, '', indentAt(text, before.start))}`) : put(before.end, xml)
  if (after) return alone(text, after.start) ? put(after.start, `${shift(xml, '', indentAt(text, after.start))}\n${indentAt(text, after.start)}`) : put(after.start, xml)
  const around = indentAt(text, holder.start)
  const inside = text.includes('\n') ? `\n${around}  ${shift(xml, '', `${around}  `)}\n${around}` : xml
  if (!holder.closed) return put(holder.inner, inside, text.slice(holder.inner, holder.outer).trim() ? holder.inner : holder.outer)
  const tag = /^<([^\s/>]+)/.exec(text.slice(holder.start))![1]
  return put(text.lastIndexOf('/', holder.end), `>${inside}</${tag}>`, holder.end)
}

/** What an element holds, replaced. */
export function filled(text: string, span: Span, inner: string): string {
  if (!span.closed) return text.slice(0, span.inner) + inner + text.slice(span.outer)
  const tag = /^<([^\s/>]+)/.exec(text.slice(span.start))![1]
  return `${text.slice(0, text.lastIndexOf('/', span.end)).trimEnd()}>${inner}</${tag}>${text.slice(span.end)}`
}

export const escapeText = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&#160;')
const escapeAttribute = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

export const openTag = ({ tag, attributes }: Pick<Element, 'tag' | 'attributes'>): string => `<${tag}${attributes.map(({ name, value }) => ` ${name}="${escapeAttribute(value)}"`).join('')}`
/** A piece written anew. */
export function write(piece: Piece): string {
  if (piece.kind === 'text') return escapeText(piece.text)
  if (piece.kind !== 'element') return piece.kind === 'comment' ? `<!--${piece.text}-->` : ''
  return piece.children.length ? `${openTag(piece)}>${piece.children.map(write).join('')}</${piece.tag}>` : `${openTag(piece)}/>`
}
