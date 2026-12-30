/** A document being composed: its template, what is selected in it, and every change a person can make. Nothing here draws. */

import type { ViewError } from '@streamline-pulse/viewkrafter-core'
import type { Edit, Engine, Library, Piece, TemplateFile } from '@streamline-pulse/viewkrafter-documents'
import type { Composing, Target, TreeRow } from './composer.ts'
import { Draft } from './draft.ts'
import { samePath, within, written, type Path } from './json-text.ts'
import { formatFor, readValue, sampleAt, valuesOf, writeValue, type Known as KnownValue } from './value.ts'
import { labelOf, readWords, valuesIn, writeWords, type Words } from './words.ts'
import { escapeText, filled, isElement, placed, sourceOf, spansOf, without, type Element, type Span } from './xml-text.ts'

export type Place = readonly number[]
/** What a part of a document is, for a person. */
export type DocumentKind = 'document' | 'title' | 'paragraph' | 'table' | 'row' | 'cell' | 'list' | 'item' | 'details' | 'term' | 'picture' | 'code' | 'line' | 'columns' | 'group' | 'condition' | 'repeat' | 'value' | 'part' | 'drawing'

export interface DocumentKnown {
  engine: Engine
  /** `shop.receipt`: what the document is called when its template does not say. */
  name: string
  /** The other templates: the frames it calls, the parts of others. */
  files: readonly TemplateFile[]
  /** An example of what it is made from; without it, one is made of what the document prints. */
  data?: unknown
  /** The words a new part is written with, and what each kind is called. */
  said(name: string): string
  /** What a person calls a value, by its path: that of a line by `lines.label`. */
  named?(path: string): string
}

const NUMERIC = /^-?\d+(\.\d+)?$/
/** Drawn where a picture will be. */
export const NO_PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect x=".5" y=".5" width="89" height="59" rx="3" fill="#eef1f0" stroke="#8a949b" stroke-dasharray="3 2"/><path d="M26 44l13-15 9 10 6-6 10 11z" fill="#a5afab"/><circle cx="56" cy="21" r="4" fill="#a5afab"/></svg>')}`
const TITLES = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
const TEXTS = [...TITLES, 'p', 'li', 'td', 'th', 'dt', 'dd', 'caption', 'figcaption', 'blockquote', 'pre', 'address']
const INLINE = ['b', 'strong', 'i', 'em', 'u', 's', 'small', 'sub', 'sup', 'span', 'a', 'br', 'code', 'mark', 'abbr', 'time']
const HIDDEN = ['head', 'style', 'title', 'meta', 'link', 'script']
const FLOWS = ['document', 'body', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 't']
/** Those a person does not see: what they hold stands in their place. */
const THROUGH = ['html', 'body', 'thead', 'tbody', 'tfoot', 'colgroup']

export const attribute = (piece: Element, name: string): string | undefined => piece.attributes.find((one) => one.name === name)?.value
const printed = (piece: Element): string | undefined => attribute(piece, 't-esc') ?? attribute(piece, 't-out')
const elements = (piece: Element): [Element, number][] => piece.children.flatMap((child, i): [Element, number][] => (isElement(child) ? [[child, i]] : []))
const inline = (piece: Element): boolean => INLINE.includes(piece.tag) || (piece.tag === 't' && (printed(piece) !== undefined ? !isCode(piece) : piece.children.length > 0 && elements(piece).every(([one]) => inline(one)) && attribute(piece, 't-foreach') === undefined && attribute(piece, 't-call') === undefined))
const isCode = (piece: Element): boolean => /^\s*qr\(/.test(printed(piece) ?? '')
/** Whether it holds words, and nothing that stands by itself. */
export const isText = (piece: Element): boolean =>
  piece.tag !== 'document' && piece.tag !== 't' && elements(piece).every(([one]) => inline(one)) && (TEXTS.includes(piece.tag) || (FLOWS.includes(piece.tag) && piece.children.some((one) => one.kind === 'text' && one.text.trim())))

/** One property of a `style`. */
export const styleOf = (piece: Element, name: string): string => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]*)`).exec(attribute(piece, 'style') ?? '')?.[1].trim() ?? ''

export function kindOf(piece: Element): DocumentKind {
  const { tag } = piece
  if (tag === 'document') return 'document'
  if (TITLES.includes(tag)) return 'title'
  if (tag === 't') {
    if (attribute(piece, 't-call') !== undefined) return 'part'
    if (attribute(piece, 't-foreach') !== undefined) return 'repeat'
    if (printed(piece) !== undefined) return isCode(piece) ? 'code' : 'value'
    return ['t-if', 't-elif', 't-else'].some((name) => attribute(piece, name) !== undefined) ? 'condition' : 'group'
  }
  const known = ({ table: 'table', tr: 'row', td: 'cell', th: 'cell', ul: 'list', ol: 'list', li: 'item', dl: 'details', dt: 'term', dd: 'term', img: 'picture', svg: 'drawing', hr: 'line' } as Record<string, DocumentKind>)[tag]
  if (known) return known
  if (isText(piece)) return 'paragraph'
  return /grid|flex/.test(styleOf(piece, 'display')) ? 'columns' : FLOWS.includes(tag) ? 'group' : 'paragraph'
}

/** What a document starts from: a page to write on, and a look that suits most. */
const EMPTY = `<document page="A4" margin="20mm">
  <html>
    <head>
      <style>
        body { margin: 0; font: 11pt/1.5 Georgia, serif; color: #1d2420; }
        h1, h2, h3, h4 { margin: 0 0 4mm; line-height: 1.25; }
        p, dl, table { margin: 0 0 5mm; }
        dt { color: #55605a; }
        dd { margin: 0; }
        th, td { padding: 1.5mm 3mm 1.5mm 0; border-bottom: 0.2mm solid #c9d0cc; vertical-align: top; }
        hr { margin: 5mm 0; border: 0; border-top: 0.2mm solid #8a949b; }
      </style>
    </head>
    <body>
    </body>
  </html>
</document>
`
const key = (path: Path): string => path.join('.')

export class DocumentComposer implements Composing {
  broken = false
  /** Why it does not read. */
  why = ''
  root!: Element
  /** What went wrong as it was drawn: a value the example does not have. */
  failure: ViewError | undefined
  #draft: Draft<Path>
  #spans = new Map<string, Span>()
  #library: Library | undefined

  constructor(text: string, public known: DocumentKnown) {
    this.#draft = new Draft(text.trim() ? text : EMPTY, [])
    this.#read()
  }

  get text(): string {
    return this.#draft.text
  }
  get at(): Path {
    return this.#draft.at
  }
  get undoable(): boolean {
    return this.#draft.undoable
  }
  get redoable(): boolean {
    return this.#draft.redoable
  }
  replace(text: string): void {
    this.#change(text.trim() ? text : EMPTY, () => [])
  }

  #read(): void {
    this.#library?.close()
    this.#library = undefined
    this.failure = undefined
    try {
      const { tree } = this.known.engine.edit(this.text)
      if (!isElement(tree)) throw new Error('no element')
      this.root = tree
      this.#spans = spansOf(this.text, tree)
      this.broken = false
    } catch (e) {
      this.broken = true
      this.why = e instanceof Error ? e.message : String(e)
    }
    if (!this.broken && !this.piece(this.at)) this.#draft.select([])
  }
  #change(text: string, at: () => Path, about = ''): boolean {
    const changed = this.#draft.change(text, this.at, about)
    if (!changed) return false
    this.#read()
    if (!this.broken) {
      const next = at()
      // The step holds where it left the person.
      this.#draft.settle(this.piece(next) ? next : [])
    }
    return true
  }
  undo(): boolean {
    const done = this.#draft.undo()
    if (done) this.#read()
    return done
  }
  redo(): boolean {
    const done = this.#draft.redo()
    if (done) this.#read()
    return done
  }
  pause(): void {
    this.#draft.pause()
  }

  // ---- Reading ----

  piece(path: Path): Element | undefined {
    let at: Piece | undefined = this.root
    for (const step of path) at = isElement(at) ? at.children[Number(step)] : undefined
    return isElement(at) ? at : undefined
  }
  kind(path: Path): DocumentKind {
    const piece = this.piece(path)
    return piece ? kindOf(piece) : 'document'
  }
  /** The part a person chooses when they press there: what is only its frame, and words inside a text, are not one. */
  row(path: Path): Path {
    let found: Path = []
    for (let i = 1; i <= path.length; i++) {
      const at = path.slice(0, i)
      const piece = this.piece(at)
      if (!piece || HIDDEN.includes(piece.tag)) break
      if (!THROUGH.includes(piece.tag)) found = at
      if (isText(piece)) break
    }
    return found
  }
  title(path: Path): string {
    const piece = this.piece(path)
    if (!piece || !path.length) return this.known.said('kind.document')
    const kind = kindOf(piece)
    const name = this.known.said(`doc.${kind}`)
    if (isText(piece) || kind === 'value') {
      const words = (this.#drawn.get(this.#words(path)) || this.reads(piece, path)).replace(/\s+/g, ' ').trim()
      return words ? (words.length > 46 ? `${words.slice(0, 44)}…` : words) : name
    }
    const more = kind === 'table' ? this.repeated(path)?.list : (attribute(piece, 't-foreach') ?? attribute(piece, 't-if') ?? attribute(piece, 't-call'))
    return more ? `${name} · ${this.named(more, path) || more}` : name
  }

  /** A text as the example makes it: `Receipt CMD-0042`, and the name of a value it has not. */
  private reads(piece: Element, path: Path): string {
    const value = printed(piece)
    if (value === undefined) return piece.children.map((one) => (one.kind === 'text' ? one.text : isElement(one) ? this.reads(one, path) : '')).join('')
    const known = readValue(value)
    const sample = known && this.values(path).find((one) => one.path === known.path)?.sample
    return sample || `{${known?.path ?? value}}`
  }

  rows(closed: ReadonlySet<string> = new Set()): TreeRow[] {
    if (this.broken) return []
    const wrong = this.faults().map((error) => this.row(places(error.path)))
    const rows: TreeRow[] = []
    const add = (piece: Element, path: Path, depth: number): void => {
      if (HIDDEN.includes(piece.tag) || attribute(piece, 't-set') !== undefined) return
      const through = path.length > 0 && THROUGH.includes(piece.tag)
      const inner = isText(piece) ? [] : elements(piece).filter(([one]) => !HIDDEN.includes(one.tag) && attribute(one, 't-set') === undefined)
      const open = !closed.has(written(path))
      if (!through) {
        const kind = kindOf(piece)
        rows.push({ path, part: 'block', value: {}, title: this.title(path), icon: `editor-doc-${kind}`, depth, holds: inner.length > 0, open, wrong: wrong.filter((at) => (open ? samePath(at, path) : within(at, path))).length })
        if (!open) return
      }
      for (const [one, i] of inner) add(one, [...path, i], through ? depth : depth + 1)
    }
    add(this.root, [], 0)
    return rows
  }

  /** The application gives another example, other templates. */
  renew(known: DocumentKnown): void {
    this.known = known
    this.#made = undefined
    this.#read()
  }

  /** The document among the templates it may call. */
  library(): Library {
    if (this.#library) return this.#library
    const [owner, ...rest] = this.id().split('.')
    return (this.#library = this.known.engine.open({ files: [...this.known.files, { owner, file: `${rest.join('.')}.xml`, xml: this.text }] }))
  }
  id(): string {
    return attribute(this.root, 't-name') ?? this.known.name
  }

  faults(): ViewError[] {
    if (this.broken) return []
    let found: ViewError[]
    try {
      found = this.library()
        .check()
        .findings.filter(({ level, owner }) => level === 'error' && this.id().startsWith(`${owner}.`))
        .map(({ code, line, column, message, expr }) => ({ code: `doc.${code}`, path: written(this.placeOf(line, column)), message: expr ?? /in "(.*)": /.exec(message)?.[1] ?? message }))
    } catch (e) {
      found = [{ code: 'doc.bad_template', path: '$', message: e instanceof Error ? e.message : '' }]
    }
    const look = (piece: Element, path: Path): void => {
      if (attribute(piece, 't-att-src') === "image('')") found.push({ code: 'doc.no_picture', path: written(path), message: '' })
      for (const [one, i] of elements(piece)) look(one, [...path, i])
    }
    look(this.root, [])
    return this.failure && !found.length ? [this.failure] : found
  }
  /** What the drawing said it lacks. */
  fail(error: { message: string; line?: number; column?: number; missing?: string } | undefined): boolean {
    const next = error && { code: error.missing ? 'doc.missing' : 'doc.other', path: written(this.placeOf(error.line ?? 1, error.column ?? 1)), message: error.missing ?? error.message }
    const changed = JSON.stringify(next) !== JSON.stringify(this.failure)
    this.failure = next
    return changed
  }
  /** The element a line and a column are in. */
  placeOf(line: number, column: number): Path {
    const lines = this.text.split('\n')
    const at = lines.slice(0, line - 1).reduce((sum, one) => sum + one.length + 1, 0) + Array.from(lines[line - 1] ?? '').slice(0, column - 1).join('').length
    let found: Path = []
    for (const [name, { start, end }] of this.#spans) {
      const path = name ? name.split('.').map(Number) : []
      if (at >= start && at < end && path.length >= found.length) found = path
    }
    return found
  }

  // ---- What it is made from ----

  #drawn = new Map<string, string>()
  /** The same words in the same place read the same. */
  #words(path: Path): string {
    const { start, end } = this.#span(path)
    return `${this.loops(path).map((one) => one.list).join(' ')} ${this.text.slice(start, end)}`
  }
  /** What the sheet reads, part by part: a date as it is written there. Whether that changes a title. */
  heard(texts: ReadonlyMap<string, string>): boolean {
    let changed = false
    for (const [name, text] of texts) {
      const path = name.split('.').map(Number)
      if (!this.piece(path)) continue
      const words = this.#words(path)
      if (this.#drawn.get(words) === text) continue
      this.#drawn.set(words, text)
      changed = true
    }
    return changed
  }
  #made: { text: string; data: unknown } | undefined
  /** The example: that of the application, else one made of the names the document reads. */
  get data(): unknown {
    if (this.known.data !== undefined) return this.known.data
    if (this.#made?.text !== this.text && !this.broken) this.#made = { text: this.text, data: exampleOf(this.root) }
    return this.#made?.data
  }
  /** The lines a part is repeated over, and what each is called. */
  loops(path: Path): { list: string; as: string }[] {
    return Array.from({ length: path.length + 1 }, (_, i) => this.piece(path.slice(0, i))).flatMap((piece) => {
      const list = piece && attribute(piece, 't-foreach')
      return list ? [{ list, as: attribute(piece, 't-as') ?? 'item' }] : []
    })
  }
  /** The values a part may print: those of the data, and those of the line it is in. */
  values(path: Path): KnownValue[] {
    let data = this.data
    const lines: KnownValue[] = []
    for (const { list, as } of this.loops(path)) {
      const items = sampleAt(data, list)
      const first: unknown = Array.isArray(items) ? items[0] : undefined
      data = { ...(data as object), [as]: first }
      lines.unshift(...valuesOf(first, as))
    }
    return [...lines, ...valuesOf(this.data)]
  }
  /** What a person calls a value. */
  named(path: string, at: Path): string {
    const loop = this.loops(at).find((one) => path.startsWith(`${one.as}.`))
    return this.known.named?.(path) || (loop && this.known.named?.(`${loop.list}.${path.slice(loop.as.length + 1)}`)) || ''
  }
  /** Its name when no other value has the same, else its path. */
  called(path: string, at: Path): string {
    const name = this.named(path, at)
    return name && this.values(at).filter((one) => this.named(one.path, at) === name).length < 2 ? name : path
  }
  /** What prints a value a person named, or typed. */
  begin(label: string, at: Path): string {
    const known = this.values(at)
    return this.prints(known.find((one) => one.path === label || this.called(one.path, at) === label) ?? { path: label, sample: '', list: false }, known)
  }
  /** The same for a heading: without a name, the last word of its path. */
  private heads(path: string, at: Path): string {
    return escapeText(this.named(path, at) || path.split('.').at(-1)!.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()))
  }
  lists(path: Path): string[] {
    return this.values(path).filter((one) => one.list).map((one) => one.path)
  }

  // ---- Selecting ----

  select(path: Path): void {
    this.#draft.select(this.piece(path) ? path : [])
  }
  /** The frame the text of the document stands in, whatever is around it. */
  main(): Path {
    let at: Path = []
    for (;;) {
      const inside = elements(this.piece(at)!).filter(([one]) => one.tag !== 'head' && attribute(one, 't-set') === undefined)
      const [only] = inside
      if (inside.length !== 1 || !(['html', 'body', 'main'].includes(only[0].tag) || (attribute(only[0], 't-call') !== undefined && only[0].children.length))) return at
      at = [...at, only[1]]
    }
  }
  private flows(path: Path): boolean {
    const piece = this.piece(path)
    return Boolean(piece) && FLOWS.includes(piece!.tag) && !isText(piece!) && printed(piece!) === undefined
  }
  target(): Target {
    const { at } = this
    const end = (list: Path): Target => ({ list, index: this.piece(list)!.children.length })
    if (!at.length) return end(this.main())
    if (this.flows(at) && !elements(this.piece(at)!).length) return end(at)
    for (let i = at.length - 1; i >= 0; i--) if (this.flows(at.slice(0, i))) return { list: at.slice(0, i), index: Number(at[i]) + 1 }
    return end(this.main())
  }

  // ---- Changing ----

  #span(path: Path): Span {
    return this.#spans.get(key(path))!
  }
  /** Puts `xml` in a list: gives the text, and how many elements stand before it. */
  #put(text: string, spans: (path: Path) => Span, list: Path, index: number, xml: string): { text: string; before: number } {
    const all = elements(this.piece(list)!)
    const before = all.filter(([, i]) => i < index)
    const after = all.find(([, i]) => i >= index)
    const [last] = before.slice(-1)
    return { text: placed(text, xml, spans(list), last && spans([...list, last[1]]), after && spans([...list, after[1]])), before: before.length }
  }
  /** The place of the element that has so many before it. */
  #nth(list: Path, before: number): Path {
    const one = elements(this.piece(list) ?? this.root)[before]
    return one ? [...list, one[1]] : list
  }
  #insert({ list, index }: Target, xml: string): void {
    const { text, before } = this.#put(this.text, (path) => this.#span(path), list, index, xml)
    this.#change(text, () => this.#nth(list, before))
  }

  add(kind: string, to: Target = this.target()): void {
    this.#insert(to, this.start(kind, to.list))
  }

  /** How a value is printed at first: an amount with the currency the example has beside it. */
  prints({ path, sample }: KnownValue, among: readonly KnownValue[]): string {
    const how = formatFor(sample, path)
    if (how !== 'amount') return writeValue({ path, how })
    const currency = among.find((one) => /(^|[._])(currency|devise)$/i.test(one.path) && !one.list)?.path
    return writeValue(currency ? { path, how, with: currency } : { path, how: 'number' })
  }

  /** A new part, from what the example holds. */
  start(kind: string, at: Path): string {
    const { said } = this.known
    const values = this.values(at)
    const plain = values.filter((one) => !one.list)
    const print = (one: KnownValue) => this.prints(one, values)
    const words = (name: string) => escapeText(said(name))
    const list = values.find((one) => one.list)
    const text = `<p>${words('start.text')}</p>`
    const name = (path: string) => this.heads(path, at)
    const as = list ? (/s$/.test(list.path) ? list.path.split('.').at(-1)!.replace(/s$/, '') : 'line') : 'line'
    const fields = list ? valuesOf((sampleAt(this.data, list.path) as unknown[] | undefined)?.[0], as).filter((one) => !one.list).slice(0, 4) : []
    switch (kind) {
      case 'title':
        return `<h2>${words('start.title')}</h2>`
      case 'table': {
        const cells = fields
        const side = (one: KnownValue) => (NUMERIC.test(one.sample) ? ' style="text-align: right"' : '')
        const head = cells.length ? cells.map((one) => `<th${side(one)}>${this.known.named?.(`${list!.path}${one.path.slice(as.length)}`) ? escapeText(this.known.named(`${list!.path}${one.path.slice(as.length)}`)) : name(one.path)}</th>`) : [1, 2].map((n) => `<th>${words('start.title')} ${n}</th>`)
        const body = cells.length ? cells.map((one) => `<td${side(one)} t-esc="${print(one)}"/>`) : ['<td>…</td>', '<td>…</td>']
        return `<table style="width: 100%; border-collapse: collapse; text-align: left">\n  <thead>\n    <tr>${head.join('')}</tr>\n  </thead>\n  <tbody>\n    <tr${cells.length ? ` t-foreach="${list!.path}" t-as="${as}"` : ''}>${body.join('')}</tr>\n  </tbody>\n</table>`
      }
      case 'details':
        return `<dl style="display: grid; grid-template-columns: auto 1fr; gap: 1mm 8mm">\n${(plain.length ? plain.slice(0, 3) : [{ path: 'value', sample: '', list: false }]).map((one) => `  <dt>${name(one.path)}</dt><dd${plain.length ? ` t-esc="${print(one)}"/>` : '>…</dd>'}`).join('\n')}\n</dl>`
      case 'picture':
        return `<img alt="" style="height: 20mm" t-att-src="image(${plain.find((one) => /logo|photo|picture|image|signature/i.test(one.path))?.path ?? "''"})"/>`
      case 'code':
        return `<t t-out="qr(${plain[0]?.path ?? "'https://example.com'"})"/>`
      case 'line':
        return '<hr/>'
      case 'columns':
        return `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8mm">\n  <div>\n    ${text}\n  </div>\n  <div>\n    ${text}\n  </div>\n</div>`
      case 'group':
        return `<div>\n  ${text}\n</div>`
      case 'condition':
        return `<t t-if="${plain[0]?.path ?? 'true'}">\n  ${text}\n</t>`
      case 'repeat':
        return list ? `<t t-foreach="${list.path}" t-as="${as}">\n  ${fields[0] ? `<p t-esc="${print(fields[0])}"/>` : text}\n</t>` : text
      default:
        return text
    }
  }

  duplicate(): void {
    const { at } = this
    if (!at.length) return
    this.#insert({ list: at.slice(0, -1), index: Number(at.at(-1)) + 1 }, sourceOf(this.text, this.#span(at)))
  }
  take(path: Path = this.at): void {
    if (!path.length) return
    const list = path.slice(0, -1)
    const before = elements(this.piece(list)!).filter(([, i]) => i < Number(path.at(-1))).length
    const left = elements(this.piece(list)!).length - 1
    // The room of a column goes with it.
    const tracks = kindOf(this.piece(list)!) === 'columns' ? styleOf(this.piece(list)!, 'grid-template-columns').split(/\s+/) : []
    const text = without(this.text, this.#span(path))
    this.#change(left > 0 && tracks.length === left + 1 ? this.#tracks(text, list, tracks.toSpliced(before, 1).join(' ')) : text, () => (left ? this.#nth(list, Math.min(before, left - 1)) : this.row(list)))
  }
  /** Whether a part goes in a list: lines among lines, cells in a line, the others in what holds text. */
  #takes(list: Path, path: Path | undefined): boolean {
    const holder = this.piece(list)
    if (!holder) return false
    const tag = path && this.piece(path)?.tag
    if (tag && ['tr', 'td', 'th', 'li', 'dt', 'dd'].includes(tag)) return samePath(list, path.slice(0, -1))
    return this.flows(list)
  }
  /** What may hold a part: that being moved, or a new one. */
  holders(from?: Path): Path[] {
    const main = this.main()
    const found: Path[] = []
    const look = (path: Path): void => {
      const piece = this.piece(path)!
      if (HIDDEN.includes(piece.tag) || (from && samePath(path, from))) return
      if (within(path, main) && this.#takes(path, from)) found.push(path)
      if (!isText(piece)) for (const [, i] of elements(piece)) look([...path, i])
    }
    look([])
    return found
  }
  /** What stands in a part, in order, as the document draws it. */
  inside(path: Path): Path[] {
    return elements(this.piece(path)!).filter(([one]) => !HIDDEN.includes(one.tag) && attribute(one, 't-set') === undefined).map(([, i]) => [...path, i])
  }
  move(from: Path, { list, index }: Target): boolean {
    if (!from.length || within(list, from) || !this.#takes(list, from)) return false
    const home = from.slice(0, -1)
    const place = Number(from.at(-1))
    const source = sourceOf(this.text, this.#span(from))
    const all = elements(this.piece(list)!)
    const same = samePath(home, list)
    const before = all.filter(([, i]) => i < index && !(same && i === place))
    if (same && before.length === all.filter(([, i]) => i < place).length) return false
    // Put first, then taken from where it was: what is further in the text goes first.
    const span = this.#span(from)
    const put = this.#put(this.text, (path) => this.#span(path), list, index, source).text
    const grown = put.length - this.text.length
    const at = this.#putAt(list, index)
    const moved = at <= span.start ? { ...span, start: span.start + grown, end: span.end + grown } : span
    // Its new place, once the old one is gone from what is before it.
    const ordinals = this.#ordinals(list).map((n, i, whole) => (within(list.slice(0, home.length), home) && i === home.length && whole.length > home.length && elements(this.piece(home)!).filter(([, k]) => k < place).length < n ? n - 1 : n))
    return this.#change(without(put, moved), () => this.#byOrdinals([...ordinals, before.length]))
  }
  /** Where in the text `#put` puts something. */
  #putAt(list: Path, index: number): number {
    const all = elements(this.piece(list)!)
    const [last] = all.filter(([, i]) => i < index).slice(-1)
    const after = all.find(([, i]) => i >= index)
    return last ? this.#span([...list, last[1]]).end : after ? this.#span([...list, after[1]]).start : this.#span(list).inner
  }
  /** A place told by the elements alone: the blanks between them come and go. */
  #ordinals(path: Path): number[] {
    return path.map((step, i) => elements(this.piece(path.slice(0, i))!).filter(([, k]) => k < Number(step)).length)
  }
  #byOrdinals(ordinals: readonly number[]): Path {
    return ordinals.reduce<Path>((path, n) => this.#nth(path, n), [])
  }

  further(way: 'up' | 'down' | 'in' | 'out'): Target | undefined {
    const { at } = this
    if (!at.length) return undefined
    const list = at.slice(0, -1)
    const all = elements(this.piece(list)!).filter(([one]) => !HIDDEN.includes(one.tag)).map(([, i]) => i)
    const n = all.indexOf(Number(at.at(-1)))
    if (way === 'up') return n > 0 ? { list, index: all[n - 1] } : undefined
    if (way === 'down') return n < all.length - 1 ? { list, index: all[n + 1] + 1 } : undefined
    if (way === 'in') {
      const above = n > 0 ? [...list, all[n - 1]] : undefined
      return above && this.#takes(above, at) ? { list: above, index: Number.MAX_SAFE_INTEGER } : undefined
    }
    for (let i = list.length - 1; i >= 0; i--) if (!THROUGH.includes(this.piece(list.slice(0, i + 1))!.tag) && this.#takes(list.slice(0, i), at)) return { list: list.slice(0, i), index: Number(list[i]) + 1 }
    return undefined
  }
  drop(row: TreeRow, share: number, _what: string, from?: Path): (Target & { how: 'before' | 'after' | 'in' }) | null {
    const { path } = row
    const goes = (list: Path) => this.#takes(list, from) && !(from && within(list, from))
    const inner = path.length ? path : this.main()
    const inside = goes(inner)
    const beside = path.length > 0 && goes(path.slice(0, -1))
    const index = Number(path.at(-1))
    if (beside && share < (inside ? 0.3 : 0.5)) return { list: path.slice(0, -1), index, how: 'before' }
    if (inside && (share < 0.7 || !beside || (row.open && row.holds))) return { list: inner, index: share >= 0.7 ? 0 : Number.MAX_SAFE_INTEGER, how: 'in' }
    return beside ? { list: path.slice(0, -1), index: index + 1, how: 'after' } : null
  }

  // ---- Its settings ----

  /** Changes attributes of an element; null takes one away. */
  give(path: Path, values: Record<string, string | null>, about = ''): void {
    const edits: Edit[] = Object.entries(values).map(([name, value]) => ({ do: 'set_attribute', at: path as Place, name, value }))
    this.#change(this.known.engine.edit(this.text, edits).xml, () => path, about || `${key(path)} ${Object.keys(values).join(' ')}`)
  }
  /** Changes one property of its style; the others stay as they are written. */
  dress(path: Path, name: string, value: string): void {
    const now = attribute(this.piece(path)!, 'style') ?? ''
    const others = now.split(';').map((one) => one.trim()).filter((one) => one && one.split(':')[0].trim() !== name)
    const next = [...others, ...(value ? [`${name}: ${value}`] : [])].join('; ')
    this.give(path, { style: next || null })
  }
  /** The words of a text, or null when they are written by hand. */
  words(path: Path): Words | null {
    const piece = this.piece(path)
    if (!piece) return null
    const value = printed(piece)
    return value === undefined ? readWords(piece.children, (one) => this.called(one, path)) : { text: `{${labelOf(value, (one) => this.called(one, path))}}`, values: [value] }
  }
  /** Changes them; a value typed between braces is printed as the example suggests. */
  say(path: Path, text: string, given?: readonly string[]): void {
    const values = given ?? valuesIn(text, this.words(path)?.values ?? [], (label) => this.begin(label, path), (one) => this.called(one, path))
    const piece = this.piece(path)!
    const name = piece.attributes.find((one) => one.name === 't-esc' || one.name === 't-out')?.name
    if (name && values.length === 1 && /^\s*\{(?:\\.|[^{}\\])*\}\s*$/.test(text)) this.give(path, { [name]: values[0] }, `${key(path)} words`)
    else this.word(path, writeWords(text, values))
  }
  /** Changes what is in a text, as the template writes it. */
  word(path: Path, inner: string): void {
    let { text } = this
    let span = this.#span(path)
    const name = this.piece(path)!.attributes.find((one) => one.name === 't-esc' || one.name === 't-out')?.name
    if (name) {
      // What printed one value becomes words, with it among them.
      text = this.known.engine.edit(text, [{ do: 'set_attribute', at: path as Place, name, value: null }]).xml
      span = spansOf(text, this.root).get(key(path))!
    }
    this.#change(filled(text, span, inner), () => path, `${key(path)} words`)
  }
  inner(path: Path): string {
    const { inner, outer } = this.#span(path)
    return this.text.slice(inner, outer).trim()
  }
  /** Makes a title of a paragraph, or the other way round. */
  retag(path: Path, tag: string): void {
    const { start, inner, outer, end, closed } = this.#span(path)
    const { tag: now } = this.piece(path)!
    const { text } = this
    const close = closed ? '' : text.slice(outer, end).replace(now, tag)
    this.#change(text.slice(0, start) + text.slice(start, inner).replace(now, tag) + (closed ? '' : text.slice(inner, outer)) + close + text.slice(end), () => path)
  }
  /** One more column, as wide as the others. */
  widen(path: Path): void {
    const tracks = styleOf(this.piece(path)!, 'grid-template-columns')
    const holder = this.#span(path)
    const all = elements(this.piece(path)!)
    const last = all.length ? this.#span([...path, all[all.length - 1][1]]) : undefined
    const text = placed(this.text, `<div>\n  <p>${escapeText(this.known.said('start.text'))}</p>\n</div>`, holder, last)
    this.#change(this.#tracks(text, path, tracks ? `${tracks} 1fr` : ''), () => path)
  }
  #tracks(text: string, path: Path, tracks: string): string {
    if (!tracks) return text
    const style = (attribute(this.piece(path)!, 'style') ?? '').replace(/(^|;)(\s*grid-template-columns\s*:\s*)[^;]*/, `$1$2${tracks}`)
    return this.known.engine.edit(text, [{ do: 'set_attribute', at: path as Place, name: 'style', value: style }]).xml
  }

  // ---- Tables ----

  /** The line of a table that is repeated. */
  repeated(table: Path): { path: Path; list: string; as: string } | undefined {
    return this.lines(table).flatMap((path) => {
      const piece = this.piece(path)!
      const list = attribute(piece, 't-foreach')
      return list === undefined ? [] : [{ path, list, as: attribute(piece, 't-as') ?? 'item' }]
    })[0]
  }
  lines(table: Path): Path[] {
    const found: Path[] = []
    const look = (path: Path): void => {
      for (const [one, i] of elements(this.piece(path)!)) {
        if (one.tag === 'tr') found.push([...path, i])
        else if (one.tag !== 'table') look([...path, i])
      }
    }
    look(table)
    return found
  }
  #cells(line: Path): Path[] {
    return elements(this.piece(line)!).filter(([one]) => one.tag === 'td' || one.tag === 'th').map(([, i]) => [...line, i])
  }
  /** Its columns: the cell that names each, and the one that shows it. */
  columns(table: Path): { title: string; head?: Path; body?: Path }[] {
    const lines = this.lines(table)
    const body = this.repeated(table)?.path ?? lines.find((line) => this.#cells(line).some((cell) => this.piece(cell)!.tag === 'td'))
    const head = lines.find((line) => line !== body && this.#cells(line).some((cell) => this.piece(cell)!.tag === 'th'))
    const heads = head ? this.#cells(head) : []
    const bodies = body ? this.#cells(body) : []
    return Array.from({ length: Math.max(heads.length, bodies.length) }, (_, i) => ({
      title: (heads[i] ? this.title(heads[i]) : '') || (bodies[i] ? this.title(bodies[i]) : ''),
      ...(heads[i] ? { head: heads[i] } : {}),
      ...(bodies[i] ? { body: bodies[i] } : {}),
    }))
  }
  /** The lines that have a cell in each column. */
  #whole(table: Path): Path[][] {
    const cells = this.lines(table).map((line) => this.#cells(line))
    const count = this.columns(table).length
    return cells.filter((line) => line.length === count)
  }
  /** Adds a column at the end, that shows this value. */
  addColumn(table: Path, value?: KnownValue): void {
    const body = this.repeated(table)?.path
    let { text } = this
    // From the end, so that what is before stays where it is.
    for (const line of this.#whole(table).reverse()) {
      const last = line.at(-1)!
      const { tag } = this.piece(last)!
      const holder = last.slice(0, -1)
      const side = value && NUMERIC.test(value.sample) ? ' style="text-align: right"' : ''
      const title = value ? this.heads(value.path, body ?? last) : escapeText(this.known.said('start.title'))
      const xml = tag === 'th' ? `<th${side}>${title}</th>` : value && body && samePath(holder, body) ? `<td${side} t-esc="${this.prints(value, this.values(last))}"/>` : '<td>…</td>'
      const { end } = this.#span(last)
      text = text.slice(0, end) + xml + text.slice(end)
    }
    this.#change(text, () => table)
  }
  takeColumn(table: Path, index: number): void {
    let { text } = this
    for (const line of this.#whole(table).reverse()) text = without(text, this.#span(line[index]))
    this.#change(text, () => table)
  }
  moveColumn(table: Path, from: number, to: number): void {
    if (to === from || to === from + 1) return
    let { text } = this
    for (const line of this.#whole(table).reverse()) {
      const sources = line.map((cell) => this.text.slice(this.#span(cell).start, this.#span(cell).end))
      const [moved] = sources.splice(from, 1)
      sources.splice(to > from ? to - 1 : to, 0, moved)
      // Each takes the place of another: the blanks between them stay.
      line.toReversed().forEach((cell, n) => {
        const { start, end } = this.#span(cell)
        text = text.slice(0, start) + sources[line.length - 1 - n] + text.slice(end)
      })
    }
    this.#change(text, () => table)
  }

  // ---- What is drawn ----

  /** The template with the place of each element said in it, and an empty group given something to see. */
  marked(empty: string): string {
    const marks: Edit[] = []
    const holes: Edit[] = []
    const look = (piece: Element, path: number[], own = true, next?: Element): void => {
      if (HIDDEN.includes(piece.tag)) return
      if (path.length && piece.tag !== 't') marks.push({ do: 'set_attribute', at: path, name: 'data-vk-at', value: path.join('.') })
      if (attribute(piece, 't-att-src') === "image('')") marks.push({ do: 'set_attribute', at: path, name: 't-att-src', value: null }, { do: 'set_attribute', at: path, name: 'src', value: NO_PICTURE })
      const inner = elements(piece)
      const chained = [piece, next].some((one) => one && ['t-elif', 't-else'].some((name) => attribute(one, name) !== undefined))
      // What a value draws has no place of its own: it is given one that takes no room.
      if (path.length && piece.tag === 't' && !inner.length && !chained && (isCode(piece) || attribute(piece, 't-call') !== undefined || (own && printed(piece) !== undefined)))
        return void holes.push({ do: 'replace', at: path, xml: `<span data-vk-at="${path.join('.')}" style="display: contents">${sourceOf(this.text, this.#span(path))}</span>` })
      if (!inner.length && this.flows(path) && !piece.children.some((one) => one.kind === 'text' && one.text.trim()))
        holes.push({ do: 'insert', into: path, before: 0, xml: `<div data-vk-hole="${path.join('.')}" style="border: 1px dashed #8a949b; color: #57646d; font: 10pt system-ui, sans-serif; text-align: center; padding: 6mm">${escapeText(empty)}</div>` })
      inner.forEach(([one, i], n) => look(one, [...path, i], !isText(piece), inner[n + 1]?.[0]))
    }
    look(this.root, [])
    return this.known.engine.edit(this.text, [...marks, ...holes.reverse()]).xml
  }
}

/** `$[0][2]`, as an error of a document tells it. */
const places = (text: string): Path => Array.from(text.matchAll(/\[(\d+)\]/g), ([, index]) => Number(index))

const NAME = /[A-Za-z_]\w*(?:\??\.\w+)*(?!\w*\s*\()/g
const WORDS = ['and', 'or', 'not', 'lt', 'lte', 'gt', 'gte', 'true', 'false', 'null']

/** An example of what a document reads, each value saying its own name. */
export function exampleOf(root: Element): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  const put = (path: string, value: unknown, names: Record<string, string>): void => {
    const [first, ...rest] = path.split(/\??\./)
    if (first === '') return
    const steps = [...(names[first] ?? first).split('.'), ...rest]
    let at = data as Record<string, unknown>
    steps.forEach((step, i) => {
      const last = i === steps.length - 1
      if (Array.isArray(at)) at = at[0] as Record<string, unknown>
      if (last) at[step] ??= value
      else at = (typeof at[step] === 'object' && at[step] ? at[step] : (at[step] = {})) as Record<string, unknown>
    })
  }
  const look = (piece: Element, names: Record<string, string>): void => {
    const list = attribute(piece, 't-foreach')
    const as = attribute(piece, 't-as') ?? 'item'
    if (list && /^[\w.?]+$/.test(list)) {
      put(list, [{}], names)
      const [first, ...rest] = list.split('.')
      names = { ...names, [as]: [names[first] ?? first, ...rest].join('.') }
    }
    const set = Object.fromEntries(piece.children.flatMap((one) => (isElement(one) && attribute(one, 't-set') ? [[attribute(one, 't-set')!, '']] : [])))
    names = { ...names, ...set }
    for (const { name, value } of piece.attributes) {
      if (!name.startsWith('t-') || ['t-foreach', 't-as', 't-name', 't-set', 't-call', 't-inherit'].includes(name)) continue
      const source = value.replace(/'[^']*'|"[^"]*"/g, '')
      for (const [path] of source.matchAll(NAME)) {
        if (WORDS.includes(path) || path.startsWith(`${as}_`) || new RegExp(`${path}\\s*\\(`).test(source)) continue
        const leaf = path.split('.').at(-1)!
        put(path, new RegExp(`date(time)?\\(\\s*${path}`).test(source) ? '2026-01-15' : new RegExp(`(currency|number|round)\\(\\s*${path}`).test(source) ? 1250 : /currency/i.test(leaf) ? 'EUR' : leaf, names)
      }
    }
    for (const [one] of elements(piece)) look(one, names)
  }
  look(root, {})
  return data
}
