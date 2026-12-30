/**
 * The words of a document as a person types them: a value stands between braces, `**` is around what
 * is bold, `*` around what leans, and a new line is one. What it cannot say stays written by hand.
 */

import type { Piece } from '@streamline-pulse/viewkrafter-documents'
import { readValue, type Value } from './value.ts'
import { escapeText, isElement, type Element } from './xml-text.ts'

export interface Words {
  text: string
  /** What each `{…}` prints, in their order. */
  values: string[]
}

const BOLD = ['b', 'strong']
const LEANS = ['i', 'em']
const literal = (text: string): string => text.replace(/[\\*{}]/g, '\\$&')
const quoted = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const printed = (piece: Element): string | undefined => {
  const [one, ...others] = piece.attributes
  return piece.tag === 't' && one && !others.length && !piece.children.length && (one.name === 't-esc' || one.name === 't-out') ? one.value : undefined
}
/** What a person calls a value, by its path. */
export type Name = (path: string) => string
const same: Name = (path) => path
/** What stands between the braces: the name of the value when that is all it says. */
export function labelOf(expression: string, name: Name = same): string {
  const known = readValue(expression)
  return (known ? name(known.path) : expression).replace(/[\\{}]/g, '\\$&')
}

/** What a list of pieces says, or null when it holds something else than words. */
export function readWords(pieces: readonly Piece[], name?: Name): Words | null {
  const values: string[] = []
  const say = (all: readonly Piece[]): string | null => {
    let text = ''
    for (const piece of all) {
      let next: string | null = null
      if (piece.kind === 'text') next = literal(piece.text.replace(/[^\S\u00a0]+/g, ' '))
      else if (!isElement(piece)) return null
      else if (piece.tag === 'br' && !piece.attributes.length) next = '\n'
      else {
        const value = printed(piece)
        if (value !== undefined) {
          values.push(value)
          next = `{${labelOf(value, name)}}`
        } else if (!piece.attributes.length && [...BOLD, ...LEANS].includes(piece.tag)) {
          const inner = say(piece.children)
          const mark = BOLD.includes(piece.tag) ? '**' : '*'
          next = inner ? `${mark}${inner}${mark}` : inner
        }
      }
      if (next === null) return null
      text += next
    }
    return text
  }
  const text = say(pieces)
  return text === null ? null : { text: text.replace(/ *\n */g, '\n').trim(), values }
}

/** Each `{…}` with what it prints: that of before with the same name, else a new one. */
export function valuesIn(text: string, before: readonly string[], begin: (label: string) => string, name?: Name): string[] {
  const left = [...before]
  return Array.from(text.matchAll(/\\.|\{((?:\\.|[^{}\\])*)\}/gs)).flatMap(([, label]) => {
    if (label === undefined) return []
    const at = left.findIndex((one) => labelOf(one, name) === label)
    return [at >= 0 ? left.splice(at, 1)[0] : begin(label.replace(/\\(.)/g, '$1').trim())]
  })
}

/** The words as the template writes them. */
export function writeWords(text: string, values: readonly string[]): string {
  let n = 0
  let out = ''
  const open: string[] = []
  const turn = (tag: string): void => {
    if (open.at(-1) === tag) out += `</${open.pop()}>`
    // One closed inside the other is only a star.
    else if (open.includes(tag)) out += tag === 'b' ? '**' : '*'
    else out += `<${open[open.push(tag) - 1]}>`
  }
  // A mark that is never closed is a star the person is typing.
  const stars = Array.from(text.matchAll(/\\.|\*\*|\*/gs), ([one]) => one)
  const lone = (mark: string): number => (stars.filter((one) => one === mark).length % 2 ? stars.filter((one) => one === mark).length : 0)
  const seen: Record<string, number> = { '*': 0, '**': 0 }
  const last: Record<string, number> = { '*': lone('*'), '**': lone('**') }
  for (const [one] of text.matchAll(/\\.|\*\*|\*|\{(?:\\.|[^{}\\])*\}|\n|[^\\*{}\n]+|[\s\S]/gs)) {
    if (one === '*' || one === '**') {
      if (++seen[one] === last[one]) out += one
      else turn(one === '**' ? 'b' : 'i')
    } else if (one === '\n') out += '<br/>'
    else if (one.length > 1 && one.startsWith('{') && one.endsWith('}')) out += `<t t-esc="${quoted(values[n++] ?? one.slice(1, -1))}"/>`
    else out += escapeText(one.length === 2 && one.startsWith('\\') ? one[1] : one)
  }
  while (open.length) out += `</${open.pop()}>`
  return out
}

const PART = /\s*(?:'((?:[^'\\]|\\.)*)'|"([^"\\]*)"|([^'"+]+(?:'[^']*'[^'"+]*)*))\s*(\+|$)/y

/** The name of the file, the foot of the page: texts and values put end to end, `'Receipt ' + number`. */
export function readSum(source: string, name?: Name): Words | null {
  const values: string[] = []
  let text = ''
  PART.lastIndex = 0
  while (PART.lastIndex < source.length) {
    const [, one, two, value, more] = PART.exec(source) ?? []
    if (more === undefined) return null
    if (value !== undefined) {
      if (!readValue(value)) return null
      values.push(value.trim())
      text += `{${labelOf(value.trim(), name)}}`
    } else text += literal((one ?? two).replace(/\\(.)/g, '$1'))
    if (!more) break
  }
  return { text, values }
}
export function writeSum(text: string, values: readonly string[]): string {
  let n = 0
  const parts: string[] = []
  let words = ''
  const close = () => {
    if (words) parts.push(`'${words.replace(/['\\]/g, '\\$&')}'`)
    words = ''
  }
  for (const [one] of text.matchAll(/\\.|\{(?:\\.|[^{}\\])*\}|[^\\{}]+|[\s\S]/gs)) {
    if (one.length > 1 && one.startsWith('{')) {
      close()
      // Two values side by side are a text, and not their sum.
      if (parts.length && !parts.at(-1)!.startsWith("'")) parts.push("''")
      parts.push(values[n++] ?? one.slice(1, -1))
    } else words += one.length === 2 && one.startsWith('\\') ? one[1] : one
  }
  close()
  return parts.join(' + ')
}

export type { Value }
