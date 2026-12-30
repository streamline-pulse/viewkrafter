/**
 * The help of an editor: what may be written at a place, what a word means, and where it is
 * written. It reads texts and touches nothing else: an editor, a server or a page may hold it.
 */

import { readJson, spotAt, textOf, type Node, type Spot } from './json.ts'
import { KNOWN } from './known.gen.ts'
import type { Component, Schema } from './known.ts'
import { alone, writtenIn } from './program.ts'
import type { Named, Project } from './project.ts'
import { DIRECTIVES, FUNCTIONS, GIVEN, LABELS, PAGE_SCOPE, PAPER, SLOT_PROPS, type Lang, type Words } from './words.ts'
import { above, readable, readXml, valueOf, type Tag } from './xml.ts'

export type ItemKind = 'component' | 'element' | 'property' | 'event' | 'slot' | 'directive' | 'value' | 'variable' | 'function' | 'template' | 'member'

export interface Item {
  label: string
  kind: ItemKind
  /** What it is, in a few words: its type. */
  detail?: string
  /** What it is for, in Markdown. */
  says?: string
  /** What is written, from `start` to `end` of the text; `$1` and `${1:x}` are places to fill. */
  insert: string
  start: number
  end: number
  /** Asks for proposals again once it is written. */
  more?: boolean
}

export interface Hover {
  says: string
  start: number
  end: number
}

export type FileKind = 'xml' | 'program' | 'page' | 'changes' | 'viewkrafter'

/** What a file is, by its name; undefined for one that holds nothing of ViewKrafter. */
export function kindOfFile(path: string): FileKind | undefined {
  const name = path.slice(path.lastIndexOf('/') + 1)
  if (name === 'viewkrafter.json') return 'viewkrafter'
  if (name.endsWith('.page.json')) return 'page'
  if (name.endsWith('.changes.json')) return 'changes'
  if (name.endsWith('.xml')) return 'xml'
  return /\.[mc]?[jt]sx?$/.test(name) && !name.endsWith('.d.ts') ? 'program' : undefined
}

const HTML = ['a', 'article', 'aside', 'button', 'div', 'footer', 'form', 'h1', 'h2', 'h3', 'header', 'img', 'input', 'label', 'li', 'main', 'nav', 'ol', 'option', 'p', 'section', 'select', 'small', 'span', 'strong', 'table', 'tbody', 'td', 'textarea', 'th', 'thead', 'tr', 'ul']
const ATTRIBUTES = ['class', 'id', 'style', 'title', 'href', 'src', 'alt', 'type', 'name', 'value', 'placeholder', 'disabled', 'aria-label', 'role']
const EVENTS = ['click', 'input', 'change', 'submit', 'keydown', 'focus', 'blur']
const GLOBALS = ['Math', 'JSON', 'Number', 'String', 'Boolean', 'Array', 'Object', 'Date']
const PLAIN = /^(class|style|id|slot|aria-.+|data-.+)$/

export class Service {
  constructor(
    readonly project: Project,
    readonly lang: Lang = 'en',
  ) {}

  #said = (words: Partial<Words> | undefined): string => words?.[this.lang] ?? words?.en ?? ''
  #schemaSaid = (schema: Schema | undefined): string => {
    const said = schema?.description ?? ''
    return this.lang === 'fr' ? (KNOWN.fr[said] ?? said) : said
  }

  complete(path: string, text: string, offset: number): Item[] {
    const kind = kindOfFile(path)
    if (!kind) return []
    if (kind === 'xml' || kind === 'program') {
      const template = kind === 'xml' ? text : around(text, offset)
      return template === undefined ? [] : this.#inXml(template, offset)
    }
    return this.#inJson(kind, text, offset)
  }

  hover(path: string, text: string, offset: number): Hover | undefined {
    const kind = kindOfFile(path)
    if (!kind) return undefined
    if (kind === 'xml' || kind === 'program') {
      const template = kind === 'xml' ? text : around(text, offset)
      return template === undefined ? undefined : this.#hoverXml(template, offset)
    }
    return this.#hoverJson(kind, text, offset)
  }

  /** Where what is named there is written. */
  definition(path: string, text: string, offset: number): Named[] {
    const { templates, documents, pages, components } = this.project
    const kind = kindOfFile(path)
    if (kind === 'xml' || kind === 'program') {
      const template = kind === 'xml' ? text : around(text, offset)
      if (template === undefined) return []
      const { tags, around: at } = readXml(template, offset)
      if (at.in === 'tag' || at.in === 'close') {
        const drawn = components[template.slice(at.start, at.end)]?.template
        return drawn ? templates.filter((one) => one.name === drawn) : []
      }
      if (at.in !== 'value') return []
      if (at.attribute.name === 't-call' || at.attribute.name === 't-inherit') return [...templates, ...documents].filter((one) => one.name === at.attribute.value!.text)
      const word = wordAt(template, offset, at.start, at.end)
      if (word.before.endsWith('.') && !/\b(state|this)\.$/.test(word.before)) return []
      const name = this.#templateAt(tags, offset)
      const written = this.project.classes.find((one) => one.template === name)
      const start = (/\bstate\.$/.test(word.before) ? written?.state : written?.members)?.[word.text]
      return written && start !== undefined ? [{ name: word.text, file: written.file, start, end: start + word.text.length }] : []
    }
    if (!kind) return []
    const spot = spotAt(text, readJson(text), offset)
    const said = textOf(spot.node)
    if (spot.role !== 'value' || !said) return []
    const names = new Set(this.#schemasAt(kind, spot).map((schema) => schema['x-kind']))
    const drawn = names.has('tag') ? components[said]?.template : names.has('template') ? said : undefined
    const list = names.has('page') ? pages : names.has('document') ? documents : templates
    return list.filter((one) => one.name === (drawn ?? said))
  }

  // Templates and documents.

  #component(tag: string): Component | undefined {
    const { prefix, components } = this.project
    if (Object.hasOwn(components, tag)) return components[tag]
    const known = prefix !== 'vk' && tag.startsWith(`${prefix}-`) ? `vk-${tag.slice(prefix.length + 1)}` : tag
    return this.project.kit && Object.hasOwn(KNOWN.components, known) ? KNOWN.components[known] : undefined
  }

  /** Every component a template may write, by its tag. */
  #components(): [string, Component][] {
    const { prefix, components, kit } = this.project
    const known = kit ? Object.entries(KNOWN.components).map(([tag, of]) => [tag.replace(/^vk-/, `${prefix}-`), of] as [string, Component]) : []
    return [...Object.entries(components), ...known.filter(([tag]) => !Object.hasOwn(components, tag))]
  }

  /** The template an offset stands in. */
  #templateAt(tags: Tag[], offset: number): string | undefined {
    const root = tags.filter((tag) => tag.start < offset && (valueOf(tag, 't-name') ?? valueOf(tag, 't-inherit'))).pop()
    return root && (valueOf(root, 't-name') ?? valueOf(root, 't-inherit'))
  }

  #inXml(text: string, offset: number): Item[] {
    const { tags, around: at } = readXml(text, offset)
    const document = tags.some((tag) => tag.name === 'document') || this.#isDocument(tags)
    if (at.in === 'nothing' || at.in === 'text') return []
    const { start, end } = at
    if (at.in === 'close') {
      const open = at.parent?.name
      return open ? [{ label: open, kind: 'element', insert: text[end] === '>' ? open : `${open}>`, start, end }] : []
    }
    if (at.in === 'tag') {
      const items: Item[] = [
        { label: 't', kind: 'directive', says: this.#said({ en: 'Draws nothing: it holds a condition, a loop or a value.', fr: 'Ne dessine rien : il porte une condition, une boucle ou une valeur.' }), insert: 't', start, end },
      ]
      if (document && !tags.some((tag) => tag.name === 'document')) items.push({ label: 'document', kind: 'element', insert: 'document', start, end })
      if (!document) for (const [tag, of] of this.#components()) items.push({ label: tag, kind: 'component', detail: of.template, says: this.#aboutComponent(of), insert: tag, start, end })
      return [...items, ...HTML.map((tag): Item => ({ label: tag, kind: 'element', insert: tag, start, end }))]
    }
    if (at.in === 'attribute') return this.#attributes(text, at.tag, at.attribute?.name, start, end, document)
    return this.#values(text, tags, at.tag, at.attribute.name, offset, start, end, document)
  }

  /** Whether a file of parts is one of documents: a part of a document says nothing of it itself. */
  #isDocument(tags: Tag[]): boolean {
    const names = new Set(this.project.documents.map((one) => one.name))
    return tags.some((tag) => names.has(valueOf(tag, 't-name') ?? '') || names.has(valueOf(tag, 't-inherit') ?? ''))
  }

  #attributes(text: string, tag: Tag, written: string | undefined, start: number, end: number, document: boolean): Item[] {
    const component = document ? undefined : this.#component(tag.name)
    const there = new Set(tag.attributes.map((a) => a.name).filter((name) => name !== written))
    const valued = /^\s*=/.test(text.slice(end))
    const items: Item[] = []
    const add = (label: string, kind: ItemKind, detail: string | undefined, says: string, value = '$1') => {
      if (!there.has(label)) items.push({ label, kind, detail, says, insert: valued ? label : `${label}="${value}"`, start, end, more: true })
    }
    for (const [name, prop] of Object.entries(component?.props ?? {})) add(name, 'property', prop.type, this.#said(prop), choices(prop.type).length || prop.type !== 'string' ? '$1' : "'$1'")
    const events = Object.entries(component?.events ?? {})
    for (const [name, event] of events) add(`t-on-${name}`, 'event', event.detail, this.#said(event))
    if (tag.name === 'document') for (const [name, words] of Object.entries(PAPER)) add(name, 'property', undefined, this.#said(words))
    for (const [name, directive] of Object.entries(DIRECTIVES)) {
      if (directive.only && directive.only !== (document ? 'document' : 'screen')) continue
      if (!directive.open) add(name, 'directive', undefined, this.#said(directive), directive.value === 'none' ? '' : '$1')
      else if (name === 't-on-') for (const event of EVENTS) add(`t-on-${event}`, 'event', undefined, this.#said(directive))
      else {
        // `t-att-` is only a beginning: the name of an attribute follows.
        const typed = written?.startsWith(name) ? ATTRIBUTES.map((a) => `${name}${a}`) : []
        if (typed.length) for (const one of typed) add(one, 'directive', undefined, this.#said(directive))
        else items.push({ label: name, kind: 'directive', says: this.#said(directive), insert: name, start, end, more: true })
      }
    }
    for (const name of ATTRIBUTES) if (!component || PLAIN.test(name)) add(name, 'property', undefined, '')
    return items
  }

  #values(text: string, tags: Tag[], tag: Tag, name: string, offset: number, start: number, end: number, document: boolean): Item[] {
    const component = document ? undefined : this.#component(tag.name)
    if (name === 't-call' || name === 't-inherit') {
      const { templates, documents } = this.project
      return (document ? documents : [...templates, ...(name === 't-inherit' ? documents : [])]).map((one) => ({ label: one.name, kind: 'template', detail: one.file, insert: one.name, start, end }))
    }
    if (name === 't-set-slot') {
      for (const one of above(tag.parent)) {
        const slots = this.#component(one.name)?.slots
        if (slots) return Object.entries(slots).map(([slot, words]) => ({ label: slot, kind: 'slot', says: this.#said(words), insert: slot, start, end }))
      }
      return []
    }
    const directive = DIRECTIVES[name] ?? DIRECTIVES[Object.keys(DIRECTIVES).find((open) => DIRECTIVES[open].open && name.startsWith(open)) ?? '']
    const prop = component?.props[name]
    const isExpression = directive ? directive.value === 'expression' || directive.value === 'place' : component ? !PLAIN.test(name) : false
    const inside = directive?.value === 'text' && /\{\{[^}]*$/.test(text.slice(start, offset))
    if (!isExpression && !inside) return []
    const items: Item[] = []
    const written = text.slice(start, end)
    // A value among a few: written as a text, quotes included.
    const isIcon = prop?.type === 'string' && (/(^|-)icon(-|$)/.test(name) || (name === 'name' && tag.name.endsWith('-icon')))
    const texts = isIcon ? KNOWN.icons : choices(prop?.type)
    if (texts.length && !/[\w$.(\s]/.test(written.replace(/'[^']*'?/g, ''))) {
      for (const one of texts) items.push({ label: one, kind: 'value', says: this.#said(prop), insert: `'${one}'`, start, end })
      if (written) return items
    }
    if (prop?.type === 'boolean') for (const one of ['true', 'false']) items.push({ label: one, kind: 'value', insert: one, ...wordAt(text, offset, start, end) })
    return [...items, ...this.#names(text, tags, tag, offset, start, end, document)]
  }

  /** What an expression may read there. */
  #names(text: string, tags: Tag[], tag: Tag, offset: number, start: number, end: number, document: boolean): Item[] {
    const word = wordAt(text, offset, start, end)
    if (inQuotes(readable(text.slice(start, offset)))) return []
    const owner = this.#templateAt(tags, offset)
    const written = this.project.classes.find((one) => one.template === owner)
    const place = { start: word.start, end: word.end }
    const items: Item[] = []
    if (/\.\s*$/.test(word.before)) {
      const from = /([\w$]+)\??\.\s*$/.exec(word.before)?.[1]
      if (from === 'state') for (const name of Object.keys(written?.state ?? {})) items.push({ label: name, kind: 'member', says: this.#said(LABELS.written), insert: name, ...place })
      return items
    }
    const add = (label: string, kind: ItemKind, says: string, insert = label, detail?: string) => {
      if (!items.some((item) => item.label === label)) items.push({ label, kind, detail, says, insert, ...place })
    }
    for (const one of above(tag)) {
      const list = valueOf(one, 't-foreach')
      const as = valueOf(one, 't-as') ?? (list === undefined ? undefined : 'item')
      if (as && (one !== tag || start > one.attributes.find((a) => a.name === 't-foreach')!.start)) {
        add(as, 'variable', this.#said(LABELS.repeated), as, list && readable(list))
        for (const more of ['index', 'first', 'last']) add(`${as}_${more}`, 'variable', this.#said(LABELS.repeated))
      }
      if (valueOf(one, 't-set-slot') !== undefined) add('slotProps', 'variable', this.#said(SLOT_PROPS))
    }
    const root = tags.filter((one) => one.start < offset && valueOf(one, 't-name')).pop()
    for (const one of tags) {
      const name = valueOf(one, 't-set')
      if (name && one.start < tag.start && one.start >= (root?.start ?? 0)) add(name, 'variable', this.#said(LABELS.named))
    }
    if (document) {
      for (const [name, { use, ...words }] of Object.entries(FUNCTIONS)) add(name, 'function', this.#said(words), name === 'today' || name === 'now' ? `${name}()` : `${name}($1)`, use)
      return items
    }
    for (const name of Object.keys(written?.members ?? {})) if (name !== 'state') add(name, 'member', this.#said(LABELS.written))
    for (const [name, words] of Object.entries(GIVEN)) add(name, name === 'props' || name === 'state' || name === 'env' ? 'variable' : 'function', this.#said(words))
    for (const name of GLOBALS) add(name, 'variable', '')
    return items
  }

  #aboutComponent(of: Component): string {
    const list = (title: Words, entries: Record<string, Partial<Words> & { type?: string; detail?: string }>) => {
      const lines = Object.entries(entries).map(([name, one]) => `- \`${name}\`${one.type ? ` *${one.type}*` : ''}${this.#said(one) ? ` — ${this.#said(one)}` : ''}`)
      return lines.length ? [`**${this.#said(title)}**`, lines.join('\n')] : []
    }
    return [...list(LABELS.properties, of.props), ...list(LABELS.events, of.events), ...list(LABELS.slots, of.slots)].join('\n\n')
  }

  #hoverXml(text: string, offset: number): Hover | undefined {
    const { tags, around: at } = readXml(text, offset)
    if (at.in === 'nothing' || at.in === 'text') return undefined
    const { start, end } = at
    if (at.in === 'tag' || at.in === 'close') {
      const name = text.slice(start, end)
      const component = this.#component(name)
      return component && { says: [`\`<${name}>\`${component.template ? ` · ${component.template}` : ''}`, this.#aboutComponent(component)].filter(Boolean).join('\n\n'), start, end }
    }
    const component = this.#component(at.tag.name)
    if (at.in === 'attribute') {
      if (!at.attribute) return undefined
      const { name } = at.attribute
      const event = name.startsWith('t-on-') ? component?.events[name.slice(5).split('.')[0]] : undefined
      const prop = component?.props[name]
      const of = event ?? prop ?? (at.tag.name === 'document' ? PAPER[name] : undefined) ?? DIRECTIVES[name] ?? DIRECTIVES[Object.keys(DIRECTIVES).find((open) => DIRECTIVES[open].open && name.startsWith(open)) ?? '']
      if (!of) return undefined
      const type = event?.detail ?? prop?.type
      return { says: [`\`${name}\`${type ? ` *${type}*` : ''}`, this.#said(of)].join('\n\n'), start, end }
    }
    const { name } = at.attribute
    if (name === 't-call' || name === 't-inherit') {
      const found = [...this.project.templates, ...this.project.documents].find((one) => one.name === at.attribute.value!.text)
      return found && { says: `\`${found.name}\` · ${found.file}`, start, end }
    }
    const word = wordAt(text, offset, start, end)
    if (word.before.endsWith('.') || !word.text || inQuotes(readable(text.slice(start, word.start)))) return undefined
    const document = tags.some((tag) => tag.name === 'document') || this.#isDocument(tags)
    if (document) {
      const said = Object.hasOwn(FUNCTIONS, word.text) ? FUNCTIONS[word.text] : undefined
      return said && { says: `\`${said.use}\`\n\n${this.#said(said)}`, start: word.start, end: word.end }
    }
    const item = this.#names(text, tags, at.tag, offset, start, end, false).find((one) => one.label === word.text)
    return item?.says ? { says: `\`${item.label}\`${item.detail ? ` · \`${item.detail}\`` : ''}\n\n${item.says}`, start: word.start, end: word.end } : undefined
  }

  // Pages, changes and `viewkrafter.json`.

  /** The schemas a value of this place may follow: those that what is written already does not exclude. */
  #schemasAt(kind: 'page' | 'changes' | 'viewkrafter', spot: Spot): Schema[] {
    let schemas: Schema[] = [KNOWN.schemas[kind]]
    for (const [i, { node, step }] of spot.way.entries()) {
      // What is being written there does not choose yet.
      const being = i === spot.way.length - 1 ? step : undefined
      schemas = schemas.flatMap((schema) => options(schema, node, being)).flatMap((schema) => {
        if (typeof step === 'number') return schema.items ?? []
        return schema.properties?.[step] ?? (typeof schema.additionalProperties === 'object' ? schema.additionalProperties : [])
      })
    }
    return schemas.flatMap((schema) => options(schema, spot.role === 'name' ? spot.node : undefined))
  }

  #inJson(kind: 'page' | 'changes' | 'viewkrafter', text: string, offset: number): Item[] {
    const spot = spotAt(text, readJson(text), offset)
    const schemas = this.#schemasAt(kind, spot)
    const items: Item[] = []
    const add = (item: Item) => {
      if (!items.some((one) => one.label === item.label)) items.push(item)
    }
    if (spot.role === 'name') {
      const there = new Set(spot.node?.members?.map((m) => m.key).filter((key) => key !== spot.key).map((key) => key.value))
      const typed = spot.key ? undefined : /[\w$-]*$/.exec(text.slice(0, offset))![0]
      const start = spot.key?.start ?? offset - typed!.length
      const end = spot.key?.end ?? offset
      const valued = /^\s*:/.test(text.slice(end))
      const next = /^\s*"/.test(text.slice(end)) ? ',' : ''
      for (const schema of schemas)
        for (const [name, held] of Object.entries(schema.properties ?? {})) {
          if (there.has(name)) continue
          const needed = schema.required?.includes(name) ? this.#said(LABELS.required) : undefined
          add({ label: name, kind: 'property', detail: needed, says: this.#schemaSaid(held), insert: valued ? JSON.stringify(name) : `${JSON.stringify(name)}: ${filled(held)}${next}`, start, end, more: true })
        }
      return items
    }
    const inside = spot.node?.kind === 'string'
    const typed = spot.node ? undefined : /[\w$-]*$/.exec(text.slice(0, offset))![0]
    const start = spot.node?.start ?? offset - typed!.length
    const end = spot.node?.end ?? offset
    if (spot.node && spot.node.kind !== 'string' && spot.node.kind !== 'other') return []
    const value = (said: unknown, says: string, itemKind: ItemKind = 'value', detail?: string) => add({ label: String(said), kind: itemKind, detail, says, insert: JSON.stringify(said), start, end })
    for (const schema of schemas) {
      const says = this.#schemaSaid(schema)
      for (const one of schema.enum ?? []) value(one, says)
      if (schema.const !== undefined) value(schema.const, says)
      if (schema.type === 'boolean' && !inside) for (const one of [true, false]) value(one, says)
      this.#named(schema['x-kind'], value)
      if (schema['x-kind'] === 'expression' && inside) this.#inExpression(text, offset, spot.node!, add)
      if (schema.properties && !spot.node) {
        const { const: name } = schema.properties.kind ?? {}
        if (typeof name === 'string') add({ label: name, kind: 'value', says: this.#schemaSaid(schema.properties.kind), insert: written(schema), start, end })
      }
    }
    return items
  }

  /** The names a text of a page may say. */
  #named(kind: string | undefined, value: (said: unknown, says: string, kind?: ItemKind, detail?: string) => void): void {
    const { templates, documents, pages, kinds } = this.project
    const lists: Record<string, [Named[], Words]> = { template: [templates, LABELS.template], document: [documents, LABELS.document], page: [pages, LABELS.page] }
    if (kind && lists[kind]) for (const one of lists[kind][0]) value(one.name, this.#said(lists[kind][1]), 'template', one.file)
    if (kind === 'tag') for (const [tag, of] of this.#components()) value(tag, this.#aboutComponent(of), 'component', of.template)
    if (kind === 'kind') for (const name of kinds) if (name !== 'document') value(name, this.#said(LABELS.own))
  }

  #inExpression(text: string, offset: number, node: Node, add: (item: Item) => void): void {
    const word = wordAt(text, offset, node.start + 1, node.end - 1)
    if (word.before.endsWith('.') || inQuotes(text.slice(node.start + 1, offset))) return
    for (const [name, words] of Object.entries(PAGE_SCOPE)) add({ label: name, kind: name === 'can' ? 'function' : 'variable', says: this.#said(words), insert: name === 'can' ? "can('$1')" : name, start: word.start, end: word.end })
  }

  #hoverJson(kind: 'page' | 'changes' | 'viewkrafter', text: string, offset: number): Hover | undefined {
    const spot = spotAt(text, readJson(text), offset)
    const at = spot.role === 'name' ? spot.key : spot.node
    if (!at || (at.kind !== 'string' && at.kind !== 'other')) return undefined
    const { start, end } = at
    const schemas = this.#schemasAt(kind, spot)
    if (spot.role === 'name') {
      const held = schemas.map((schema) => schema.properties?.[String(at.value)]).find((schema) => schema?.description)
      return held && { says: `\`${String(at.value)}\`\n\n${this.#schemaSaid(held)}`, start, end }
    }
    const kinds = new Set(schemas.map((schema) => schema['x-kind']))
    const said = String(at.value)
    if (kinds.has('tag')) {
      const component = this.#component(said)
      if (component) return { says: `\`<${said}>\`\n\n${this.#aboutComponent(component)}`, start, end }
    }
    const named = (kinds.has('template') ? this.project.templates : kinds.has('document') ? this.project.documents : kinds.has('page') ? this.project.pages : []).find((one) => one.name === said)
    if (named) return { says: `\`${named.name}\` · ${named.file}`, start, end }
    const one = schemas.find((schema) => schema.const === at.value && schema.description)
    return one && { says: `\`${said}\`\n\n${this.#schemaSaid(one)}`, start, end }
  }
}

/** The template a program writes around an offset. */
function around(program: string, offset: number): string | undefined {
  const found = writtenIn(program).find(({ start, end }) => offset >= start && offset <= end)
  return found && alone(program, found)
}

/** The word at an offset, in a value that starts and ends there, and what comes before it. */
function wordAt(text: string, offset: number, start: number, end: number): { text: string; before: string; start: number; end: number } {
  let from = offset
  let to = offset
  while (from > start && /[\w$]/.test(text[from - 1])) from--
  while (to < end && /[\w$]/.test(text[to])) to++
  return { text: text.slice(from, to), before: text.slice(start, from), start: from, end: to }
}

/** Whether an expression stops in the middle of a text. */
const inQuotes = (expression: string): boolean => /['"`]/.test(expression.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, ''))

/** The texts a type allows: `'sm' | 'lg'`. */
const choices = (type: string | undefined): string[] => (type && /^\s*'[^']*'(\s*\|\s*'[^']*')*\s*$/.test(type) ? [...type.matchAll(/'([^']*)'/g)].map(([, one]) => one) : [])

/** What a schema stands for: what it refers to, and those of its choices that `node` does not exclude; `being` is the member being written. */
function options(schema: Schema, node?: Node, being?: string | number): Schema[] {
  if (schema.$ref) {
    const [file, path] = schema.$ref.split('.json#/')
    const held = path.split('/').reduce<unknown>((at, step) => (at as Record<string, unknown>)[step], KNOWN.schemas[file as 'page']) as Schema
    return options(held, node, being)
  }
  if (schema['x-part']) {
    // What a change sets is what it could add, and nothing of it is needed.
    const add = KNOWN.schemas.changes.$defs!.Change.anyOf!.find((one) => one.properties?.add?.const === schema['x-part'])
    return options(add!.properties!.value, node, being).map((held) => ({ ...held, required: [] }))
  }
  if (!schema.anyOf) return [schema]
  const every = schema.anyOf.flatMap((one) => options(one, node, being))
  const said = (one: Schema) =>
    Object.entries(one.properties ?? {})
      .filter(([name, held]) => held.const !== undefined && name !== being)
      .map(([name, held]) => [held.const, node?.members?.find((m) => m.key.value === name)?.value?.value])
  // What `kind` says chooses alone; without it, all may still be written.
  const exact = every.filter((one) => said(one).some(([wanted, given]) => wanted === given))
  const open = every.filter((one) => said(one).every(([, given]) => given === undefined))
  const chosen = exact.length ? exact : open
  return schema.properties ? [{ properties: schema.properties }, ...chosen] : chosen
}

/** What a member starts with, by what it holds. */
function filled(schema: Schema): string {
  const [held = schema] = options(schema)
  if (schema['x-kind'] === 'label' || held['x-kind'] === 'label' || schema.anyOf?.some((one) => one['x-kind'] === 'label')) return '{ "en": "$1", "fr": "$2" }'
  if (held.const !== undefined) return JSON.stringify(held.const)
  if (held.enum) return '$1'
  if (held.type === 'string') return '"$1"'
  if (held.type === 'array') return '[$1]'
  if (held.type === 'boolean') return 'true'
  return held.type === 'object' ? '{ $1 }' : '$1'
}

/** A block of a kind, with what it cannot do without. */
function written(schema: Schema): string {
  let place = 0
  const members = (schema.required ?? []).map((name) => `${JSON.stringify(name)}: ${filled(schema.properties![name]).replace(/\$\d/g, () => `$${++place}`)}`)
  return `{ ${members.join(', ')} }`
}
