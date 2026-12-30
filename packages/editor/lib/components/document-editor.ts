import type { ViewError } from '@streamline-pulse/viewkrafter-core'
import type { DrawOptions, Engine, TemplateFile } from '@streamline-pulse/viewkrafter-documents'
import { toRaw } from '@streamline-pulse/viewkrafter-templates'
import { File, MoveHorizontal, Plus } from 'lucide'
import type { Target } from '../composer.ts'
import { Desk, DESK_CSS, DESK_ICONS, DESK_USES, deskXml } from '../desk.ts'
import { DocumentComposer, type DocumentKnown } from '../document.ts'
import { readPath, type Path } from '../json-text.ts'
import { DOCUMENT_ICONS } from '../kind-icons.ts'
import { DocumentSettings } from './document-settings.ts'
import type { Offered } from './palette.ts'
import { Paper } from './paper.ts'
import { Settings } from './settings.ts'
import { Control } from './control.ts'

const GROUPS: [name: string, kinds: string[]][] = [
  ['content', ['title', 'paragraph', 'details', 'picture', 'code', 'line']],
  ['data', ['table', 'repeat', 'condition']],
  ['layout', ['columns', 'group']],
]

/** What an application gives the editor of documents; `engine` and `source` are enough. */
export interface DocumentEditorProps {
  /** The engine of documents, as `loadEngine` gives it. */
  engine: Engine
  /** The template, as its file has it. */
  source?: string
  /** What the document is called when its template does not say: `shop.receipt`. */
  name?: string
  /** The other templates: the frame it stands in, the parts it calls. */
  files?: TemplateFile[]
  /** An example of what it is made from. Without it, each value says its own name. */
  data?: unknown
  /** What a person calls each value: `{ 'order.client': { en: 'Client', fr: 'Client' } }`. */
  names?: Record<string, unknown>
  /** How it is drawn: the pictures, the currency, the language. */
  options?: DrawOptions
  /** A button that saves, `save`. */
  savable?: boolean
  /** The name the browser keeps the widths of the panes under. */
  storeKey?: string
}

/** What `change` and `save` tell. */
export interface DocumentChanged {
  source: string
  errors: ViewError[]
}

/**
 * Composes a document without writing it: the sheet is drawn by the engine that makes it, and what
 * is pressed on it is changed. It reads and writes the templates written by hand, and leaves what
 * it does not touch letter for letter. `change` tells the new text at each step, `save` when asked.
 */
export class DocumentEditor extends Desk<DocumentComposer> {
  static override piece = 'document-editor'
  static override template = 'editor.DocumentEditor'
  static override uses = [...DESK_USES, Control, DocumentSettings, Paper, Settings]
  static override icons = { ...DOCUMENT_ICONS, ...DESK_ICONS, file: File, 'move-horizontal': MoveHorizontal, plus: Plus }
  static override xml = deskXml('editor.DocumentEditor', {
    tools: `<span class="vk-editor__widths" role="group" t-att-aria-label="said('zoom')">
          <vk-button variant="'ghost'" size="'sm'" icon="'move-horizontal'" label="said('fit-width')" title="said('fit-width')" pressed="!sheet.whole" t-on-click="() => sheet.whole = false"/>
          <vk-button variant="'ghost'" size="'sm'" icon="'file'" label="said('fit-page')" title="said('fit-page')" pressed="sheet.whole" t-on-click="() => sheet.whole = true"/>
        </span>`,
    middle: `<vk-editor-paper composer="composer" turn="state.turn" given="given" whole="sheet.whole" edit="edit" options="props.options" t-on-carry="carried" t-on-choose="(ev) => choose(ev.detail)" t-on-shift="(ev) => shift(ev.detail)" t-on-duplicate="double" t-on-take="take" t-on-settle="() => settle(true)" t-on-heard="(ev) => heard(ev.detail)" t-on-drawn="(ev) => drawn(ev.detail)"/>`,
    right: `<vk-editor-document-settings composer="composer" turn="state.turn" faults="state.faults" edit="edit" t-on-choose="(ev) => choose(ev.detail)" t-on-duplicate="double" t-on-take="take"/>`,
  })
  static override css = DESK_CSS

  protected readonly canvas = 'vk-editor-paper'
  readonly storeName = 'document'
  sheet = this.useState({ whole: false })
  /** Another example, other templates: the sheet is drawn again. */
  given = 0

  private knownOf(given: Record<string, unknown>): DocumentKnown {
    const { engine, name, files, data } = given as unknown as DocumentEditorProps
    return { engine: toRaw(engine), name: name && name.includes('.') ? name : `document.${name || 'new'}`, files: toRaw(files) ?? [], ...(data === undefined ? {} : { data: toRaw(data) }), said: (word) => this.said(word), named: (path) => this.localized((this.props.names as Record<string, unknown> | undefined)?.[path]) }
  }
  protected begin(text: string): DocumentComposer {
    return new DocumentComposer(text, this.knownOf(this.props))
  }
  protected renew(given: Record<string, unknown>): void {
    const next = this.knownOf(given)
    const { known } = this.composing
    if (next.engine === known.engine && next.name === known.name && next.data === known.data && (next.files === known.files || (!next.files.length && !known.files.length))) return
    this.composing.renew(next)
    this.given++
  }
  protected telling(): DocumentChanged {
    return { source: this.composing.text, errors: toRaw(this.state.faults) }
  }

  named(): string {
    return this.said('editor-of-document')
  }
  heading(): string {
    return this.composing.broken ? '' : this.composing.id()
  }
  brokenText(): string {
    return this.said('cannot-read-xml')
  }
  protected calls(path: Path): string {
    return this.said(`doc.${this.composing.kind(path)}`)
  }
  protected callsKind(kind: string): string {
    return this.said(`doc.${kind}`)
  }
  protected sort(path: Path): string {
    return path.length ? 'part' : ''
  }
  goes(): string {
    const { composing } = this
    const { list }: Target = composing.target()
    if (!composing.at.length || (list.length === composing.main().length && !composing.at.length)) return this.said('add-end-document')
    return this.said(list.length >= composing.at.length ? 'add-in' : 'add-after', { what: composing.title(composing.at) })
  }
  groups(): Offered[] {
    return GROUPS.map(([name, kinds]) => ({
      name,
      label: this.said(`group-${name === 'data' ? 'values' : name}`),
      kinds: kinds.map((kind) => ({ name: kind, label: this.said(`doc.${kind}`), icon: `editor-doc-${kind}`, says: this.said(`doc-says.${kind}`) })),
    }))
  }
  override told(error: ViewError): { path: Path; where: string; what: string } {
    const path = this.composing.row(readPath(error.path))
    return { path, where: this.composing.title(path), what: this.sentence(error) }
  }
  /** The parts are called as the sheet reads. */
  heard(texts: ReadonlyMap<string, string>): void {
    if (this.composing.heard(texts)) this.follow()
  }
  /** What the drawing lacked: said beside what the text has wrong. */
  drawn(failure: { message: string; line?: number; column?: number; missing?: string } | undefined): void {
    if (this.composing.fail(failure)) this.follow()
  }
}
