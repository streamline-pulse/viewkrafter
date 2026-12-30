/** A template as it is being written: what is not closed, or not finished, is read as far as it goes. */

export interface Attribute {
  name: string
  /** Where its name starts and ends. */
  start: number
  end: number
  /** Where its value stands, without the quotes; undefined before one is written. */
  value?: { start: number; end: number; text: string }
}

export interface Tag {
  name: string
  /** Where `<` stands, and what follows its `>`. */
  start: number
  end: number
  /** Whether its `>` is written. */
  whole: boolean
  attributes: Attribute[]
  parent?: Tag
}

export type Around =
  | { in: 'tag'; start: number; end: number; parent?: Tag }
  | { in: 'attribute'; tag: Tag; attribute?: Attribute; start: number; end: number }
  | { in: 'value'; tag: Tag; attribute: Attribute; start: number; end: number }
  | { in: 'close'; parent?: Tag; start: number; end: number }
  | { in: 'text'; parent?: Tag; start: number }
  | { in: 'nothing' }

/** Changes `&lt;` for `<`, letter for letter: the length does not matter to who asks. */
export const readable = (text: string): string => text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[name]!)

const NAME = /[^\s/>"'=<]*/y
const nameAt = (text: string, at: number): string => {
  NAME.lastIndex = at
  return NAME.exec(text)![0]
}

/** The tags of a text in the order they open, and where an offset stands, when one is asked about. */
export function readXml(text: string, offset = -1): { tags: Tag[]; around: Around } {
  const tags: Tag[] = []
  let parent: Tag | undefined
  let around: Around = { in: 'nothing' }
  const holds = (start: number, end: number) => offset >= start && offset <= end
  let at = 0
  while (at < text.length) {
    const open = text.indexOf('<', at)
    if (around.in === 'nothing' && holds(at, open < 0 ? text.length : open)) around = { in: 'text', parent, start: at }
    if (open < 0) break
    const aside = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>'], ['<!', '>']].find(([from]) => text.startsWith(from, open))
    if (aside) {
      const end = text.indexOf(aside[1], open + aside[0].length)
      at = end < 0 ? text.length : end + aside[1].length
      if (offset > open && (offset < at || end < 0)) around = { in: 'nothing' }
      continue
    }
    if (text[open + 1] === '/') {
      const start = open + 2
      const name = nameAt(text, start)
      if (holds(start, start + name.length)) around = { in: 'close', parent, start, end: start + name.length }
      let closed: Tag | undefined = parent
      while (closed && closed.name !== name) closed = closed.parent
      if (closed) parent = closed.parent
      const end = text.indexOf('>', start)
      const next = text.indexOf('<', start)
      at = end >= 0 && (next < 0 || end < next) ? end + 1 : start + name.length
      continue
    }
    const start = open + 1
    const name = nameAt(text, start)
    const tag: Tag = { name, start: open, end: text.length, whole: false, attributes: [], parent }
    if (holds(start, start + name.length)) around = { in: 'tag', start, end: start + name.length, parent }
    if (name) tags.push(tag)
    at = start + name.length
    let alone = false
    while (at < text.length) {
      const from = at
      while (/\s/.test(text[at] ?? '')) at++
      // The blank after an attribute is a place for the next one.
      if (name && at > from && holds(from + 1, at)) around = { in: 'attribute', tag, start: offset, end: offset }
      if (text[at] === '>' || text.startsWith('/>', at)) {
        alone = text[at] === '/'
        at += alone ? 2 : 1
        tag.whole = true
        break
      }
      // Another tag starts: this one is still being written.
      if (at >= text.length || text[at] === '<') break
      const key = nameAt(text, at)
      if (!key) {
        at++
        continue
      }
      const attribute: Attribute = { name: key, start: at, end: at + key.length }
      tag.attributes.push(attribute)
      if (holds(attribute.start, attribute.end)) around = { in: 'attribute', tag, attribute, start: attribute.start, end: attribute.end }
      at = attribute.end
      const equal = /\s*=\s*/y
      equal.lastIndex = at
      if (!equal.test(text)) continue
      at = equal.lastIndex
      const quote = text[at]
      if (quote !== '"' && quote !== "'") continue
      const end = text.indexOf(quote, at + 1)
      const till = end < 0 ? text.length : end
      attribute.value = { start: at + 1, end: till, text: text.slice(at + 1, till) }
      if (holds(at + 1, till)) around = { in: 'value', tag, attribute, start: at + 1, end: till }
      at = end < 0 ? text.length : end + 1
    }
    tag.end = at
    if (name && tag.whole && !alone) parent = tag
  }
  return { tags, around }
}

export const valueOf = (tag: Tag | undefined, name: string): string | undefined => tag?.attributes.find((a) => a.name === name)?.value?.text

/** The tags that hold this one, the closest first. */
export function* above(tag: Tag | undefined): Generator<Tag> {
  for (let one = tag; one; one = one.parent) yield one
}
