import { DocumentError, type Drawn, type DrawOptions, type Library } from './engine.ts'
import { fit, show } from './show.ts'

/** What a block `document` asks for, as it is drawn. */
export interface DocumentAsked {
  /** The name of the document. */
  document: string
  /** The block as the page writes it. */
  block: Record<string, unknown>
  /** What its `bind` gives now. */
  bound: Record<string, unknown>
  /** What the page around it reads: `params`, `record`, `values`. */
  scope: Record<string, unknown>
  locale: string
}

export interface DocumentBlockOptions {
  /** The templates: what opens them is called once, the first time a document shows. */
  library: Library | (() => Library | Promise<Library>)
  /** What the document prints; what `bind` gives, without it. */
  data?: (asked: DocumentAsked) => unknown
  /** How it is drawn: its currency, its pictures. */
  draw?: DrawOptions | ((asked: DocumentAsked) => DrawOptions)
  /** The name of the element that draws the block. */
  tag?: string
}

const WORDS = {
  en: { missing: 'This document cannot be shown yet: some information is missing.', failed: 'This document cannot be shown.', loading: 'The document is being prepared' },
  fr: { missing: 'Ce document ne peut pas encore être montré : il manque des informations.', failed: 'Ce document ne peut pas être montré.', loading: 'Le document se prépare' },
}

const kinds = new Map<string, DocumentBlockOptions>()
const libraries = new Map<DocumentBlockOptions, Promise<Library>>()

function libraryOf(options: DocumentBlockOptions): Promise<Library> {
  let library = libraries.get(options)
  if (!library) {
    library = Promise.resolve(typeof options.library === 'function' ? options.library() : options.library)
    libraries.set(options, library)
    // What did not come is asked for again the next time.
    library.catch(() => libraries.delete(options))
  }
  return library
}

const localeOf = (element: Element): string => element.closest<HTMLElement>('[lang]')?.lang || document.documentElement.lang || 'en'

/**
 * A block of `viewkrafter-pages` that shows a document, as the server draws it:
 *
 * ```ts
 * addBlockKinds({ document: documentBlock({ library: openTemplates }) })
 * ```
 * ```json
 * { "kind": "document", "document": "shop.receipt", "bind": { "order": "record" } }
 * ```
 */
export function documentBlock(options: DocumentBlockOptions): { tag: string } {
  const { tag = 'vk-document' } = options
  kinds.set(tag, options)
  if (customElements.get(tag)) return { tag }

  customElements.define(
    tag,
    class extends HTMLElement {
      #given: Partial<Record<'block' | 'bound' | 'scope', Record<string, unknown>>> = {}
      #frame: HTMLIFrameElement | undefined
      #drawn: Drawn | undefined
      /** What the last drawing was made of; `undefined` before the first. */
      #key: string | undefined
      #turn = 0
      #waits = false
      #size: ResizeObserver | undefined

      set block(block: Record<string, unknown>) {
        this.#give('block', block)
      }
      set bound(bound: Record<string, unknown>) {
        this.#give('bound', bound)
      }
      set scope(scope: Record<string, unknown>) {
        this.#give('scope', scope)
      }

      connectedCallback(): void {
        this.style.display = 'block'
        this.style.minWidth = '0'
        this.#size = new ResizeObserver(() => this.#frame && this.#drawn && fit(this.#frame, this.#drawn.page))
        this.#size.observe(this)
        this.#soon()
      }
      disconnectedCallback(): void {
        this.#size?.disconnect()
      }

      /** Draws it again: the page asks for it when another block saved something. */
      async reload(): Promise<void> {
        await this.#draw(true)
      }

      #give(name: 'block' | 'bound' | 'scope', value: Record<string, unknown>): void {
        this.#given[name] = value
        this.#soon()
      }
      #soon(): void {
        if (this.#waits) return
        this.#waits = true
        queueMicrotask(() => {
          this.#waits = false
          if (this.isConnected) void this.#draw(false)
        })
      }

      async #draw(again: boolean): Promise<void> {
        const { block, bound = {}, scope = {} } = this.#given
        if (!block) return
        const own = kinds.get(this.localName)!
        const locale = localeOf(this)
        const asked: DocumentAsked = { document: String(block.document ?? ''), block, bound, scope, locale }
        const key = JSON.stringify([asked.document, bound, own.data ? scope.params : null, locale])
        if (!again && key === this.#key) return
        this.#key = key
        const turn = ++this.#turn
        const words = locale.startsWith('fr') ? WORDS.fr : WORDS.en
        this.setAttribute('aria-busy', 'true')
        if (!this.#frame) this.#say(words.loading, 'status')
        try {
          const [library, data] = await Promise.all([libraryOf(own), own.data ? own.data(asked) : bound])
          const given = typeof own.draw === 'function' ? own.draw(asked) : own.draw
          const drawn = await library.draw(asked.document, data, { locale, ...given })
          if (turn === this.#turn) this.#show(drawn, asked.document)
        } catch (error) {
          if (turn !== this.#turn) return
          // The person reads a sentence; who writes the document reads why.
          console.warn(`[viewkrafter] ${asked.document}:`, error instanceof Error ? error.message : error)
          this.#say(error instanceof DocumentError && error.missing ? words.missing : words.failed, 'alert')
        }
        this.removeAttribute('aria-busy')
      }

      #show(drawn: Drawn, name: string): void {
        const frame = this.#frame ?? document.createElement('iframe')
        frame.title = drawn.filename || name
        if (!this.#frame) {
          const sheet = document.createElement('div')
          Object.assign(sheet.style, { overflow: 'auto', border: '1px solid var(--vk-color-border, #d5dde3)', borderRadius: 'var(--vk-radius, 6px)', background: '#fff' })
          sheet.append(frame)
          this.replaceChildren(sheet)
        }
        this.#frame = frame
        this.#drawn = drawn
        show(frame, drawn)
      }

      #say(text: string, role: 'status' | 'alert'): void {
        const said = document.createElement('p')
        said.setAttribute('role', role)
        said.textContent = text
        Object.assign(said.style, { margin: '0', color: 'var(--vk-color-muted, #5b6b76)', fontSize: 'var(--vk-font-size, 0.875rem)' })
        this.#frame = this.#drawn = undefined
        this.replaceChildren(said)
      }
    },
  )
  return { tag }
}
