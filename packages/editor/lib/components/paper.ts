import { Icon } from '@streamline-pulse/viewkrafter-kit'
import { fit, show, type Drawn, type DrawOptions } from '@streamline-pulse/viewkrafter-documents'
import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2 } from 'lucide'
import { Marks, marksXml, type Box, type CanvasTarget } from '../desk.ts'
import { NO_PICTURE, type DocumentComposer } from '../document.ts'
import { samePath, within, type Path } from '../json-text.ts'

/** Near the edge of a part that holds others, one goes beside it, and not in it. */
const EDGE = 8

/** The document as the engine draws it, on its sheet: what is pressed in it is chosen, and may be carried elsewhere. */
export class Paper extends Marks {
  static override piece = 'editor-paper'
  static override template = 'editor.Paper'
  static override uses = [Icon]
  static override icons = { 'arrow-down': ArrowDown, 'arrow-up': ArrowUp, copy: Copy, 'grip-vertical': GripVertical, 'trash-2': Trash2 }
  static override xml = `
  <t t-name="editor.Paper">
    <div class="vk-editor-paper" t-ref="scroll">
      <div class="vk-editor-paper__view" t-ref="view" tabindex="0" role="group" t-att-aria-label="said('kind.document')" t-on-pointerdown="press" t-on-pointermove="moved" t-on-pointerleave="left" t-on-dblclick="write" t-on-keydown="entered">
        <div class="vk-editor-paper__sheet"><iframe t-ref="frame" tabindex="-1" t-att-title="said('kind.document')"/></div>
${marksXml}
        <textarea t-if="writing.on" class="vk-editor-paper__type" t-ref="type" rows="1" t-att-style="typeLook()" t-att-aria-label="said('write-here')" t-att-value="typeText()" t-on-input="(ev) => typed(ev.target.value)" t-on-keydown="typeKey" t-on-blur="() => ends()" t-on-pointerdown.stop="() => null" t-on-dblclick.stop="() => null"/>
      </div>
    </div>
  </t>`
  static override css = `
vk-editor-paper { display: block; height: 100%; min-height: 0; }
.vk-editor-paper { height: 100%; padding: 34px 24px 24px; overflow: auto; background: var(--vk-color-page); box-sizing: border-box; }
.vk-editor-paper__view { position: relative; margin: 0 auto; outline: none; touch-action: pan-y; }
.vk-editor-paper__sheet { overflow: hidden; background: #fff; border-radius: 2px; box-shadow: 0 0 0 1px var(--vk-color-border), var(--vk-shadow); }
.vk-editor-paper__sheet iframe { pointer-events: none; }
.vk-editor-paper__type { position: absolute; z-index: 4; box-sizing: border-box; margin: 0; padding: 3px; border: 0; outline: 2px solid var(--vk-color-ring); border-radius: 3px; background: #fff; resize: none; overflow: hidden; field-sizing: content; }
.vk-editor-paper__view:focus-visible > .vk-editor-paper__sheet { outline: 2px solid var(--vk-color-ring); outline-offset: 3px; }
`

  /** The words being written on the sheet itself. */
  writing = this.useState({ on: false })
  private local: { text: string; read?: string } | undefined
  private heardFor: Drawn | undefined
  private drawnFor = ''
  private turn = 0
  private drawn: Drawn | undefined
  private overPath: Path | undefined
  private sizes: ResizeObserver | undefined
  private seenAt = ''
  private whole = false

  private get paper(): DocumentComposer {
    return this.props.composer as DocumentComposer
  }
  private get frame(): HTMLIFrameElement {
    return this.refs.frame as HTMLIFrameElement
  }

  // ---- Its life ----

  override mounted(): void {
    this.frame.addEventListener('load', () => this.settle())
    if (typeof ResizeObserver !== 'undefined') {
      this.sizes = new ResizeObserver(() => this.settle())
      this.sizes.observe(this.refs.scroll!)
    }
    void this.draw()
  }
  override willUnmount(): void {
    this.turn++
    this.sizes?.disconnect()
  }
  override patched(): void {
    void this.draw()
    const whole = this.props.whole === true
    if (whole !== this.whole) {
      this.whole = whole
      this.settle()
    }
    this.measure()
  }

  /** Draws the text once it changed; what is asked meanwhile wins. */
  private async draw(): Promise<void> {
    const { paper } = this
    const now = `${String(this.props.given)} ${this.env.locale} ${paper.text}`
    if (now === this.drawnFor || paper.broken) return
    this.drawnFor = now
    const turn = ++this.turn
    const { engine, files } = paper.known
    const options: DrawOptions = { locale: this.env.locale, ...(this.props.options as DrawOptions | undefined) }
    // A picture that is not there yet has a place all the same.
    const { picture } = options
    options.picture = async (asked) => (await picture?.(asked)) ?? NO_PICTURE
    const [owner, ...rest] = paper.id().split('.')
    let failure: { message: string } | undefined
    const drawing = async (xml: string, more: DrawOptions = {}): Promise<Drawn> => {
      const library = engine.open({ files: [...files, { owner, file: `${rest.join('.')}.xml`, xml }] })
      try {
        return await library.draw(paper.id(), paper.data, { ...options, ...more })
      } finally {
        library.close()
      }
    }
    let drawn: Drawn | undefined
    try {
      drawn = await drawing(paper.marked(this.said('drop-part')))
    } catch {
      // Told of the text as it is written; what can be drawn is, with what is missing left out.
      failure = await drawing(paper.text).then(() => undefined, (e: Error) => e)
      drawn = await drawing(paper.marked(this.said('drop-part')), { strict: false }).catch(() => undefined)
    }
    if (turn !== this.turn || !this.isConnected) return
    this.trigger('drawn', paper.known.data === undefined && drawn ? undefined : failure)
    if (!drawn) return
    this.drawn = drawn
    show(this.frame, drawn, { readable: true })
    this.settle()
  }

  /** The sheet is as tall as what is on it: the pane scrolls, and not the sheet. */
  private settle(): void {
    const { drawn, frame } = this
    if (!drawn) return
    const view = this.refs.view as HTMLElement
    const [wide, high] = [(drawn.page.width * 96) / 25.4, (drawn.page.height * 96) / 25.4]
    const scroll = this.refs.scroll as HTMLElement
    const scale = this.whole ? Math.min(1, (scroll.clientHeight - 60) / high, (scroll.clientWidth - 48) / wide) : 'fit'
    view.style.maxWidth = `${wide * (scale === 'fit' ? 1 : scale)}px`
    fit(frame, drawn.page, { scale })
    const inner = frame.contentDocument
    if (!inner?.body) return
    const tall = Math.max(frame.offsetHeight, inner.documentElement.scrollHeight)
    frame.style.height = `${tall}px`
    frame.style.marginBottom = `${tall * (this.scale() - 1)}px`
    for (const picture of Array.from(inner.images)) if (!picture.complete) picture.addEventListener('load', () => this.settle(), { once: true })
    this.hear(inner)
    this.measure()
  }
  /** What the sheet reads gives the parts their names. */
  private hear(inner: Document): void {
    if (this.heardFor === this.drawn || inner.URL !== 'about:srcdoc') return
    this.heardFor = this.drawn
    const texts = new Map<string, string>()
    for (const one of Array.from(inner.querySelectorAll<HTMLElement>('[data-vk-at]'))) {
      const text = one.textContent.replace(/\s+/g, ' ').trim()
      if (text && !texts.has(one.dataset.vkAt!)) texts.set(one.dataset.vkAt!, text)
    }
    this.trigger('heard', texts)
  }
  private scale(): number {
    return this.frame.offsetWidth ? this.frame.getBoundingClientRect().width / this.frame.offsetWidth : 1
  }

  // ---- What the person does in it ----

  /** The part drawn at a point of the screen. */
  private pathAt(x: number, y: number): Path {
    const { left, top } = this.frame.getBoundingClientRect()
    const by = this.scale()
    const at = this.frame.contentDocument?.elementFromPoint((x - left) / by, (y - top) / by)
    const place = at?.closest<HTMLElement>('[data-vk-at]')?.dataset.vkAt ?? at?.closest<HTMLElement>('[data-vk-hole]')?.dataset.vkHole
    return place ? this.paper.row(place.split('.').map(Number)) : []
  }
  press(event: PointerEvent): void {
    if (this.refs.tools?.contains(event.target as Node)) return
    const path = this.pathAt(event.clientX, event.clientY)
    this.trigger('carry', { event, path, click: () => this.trigger('choose', path) })
  }
  moved(event: PointerEvent): void {
    const path = this.refs.tools?.contains(event.target as Node) ? undefined : this.pathAt(event.clientX, event.clientY)
    if (JSON.stringify(path) === JSON.stringify(this.overPath)) return
    this.overPath = path
    this.measure()
  }
  left(): void {
    this.overPath = undefined
    this.put('over', null)
  }

  // ---- What is written on the sheet itself ----

  /** Opens the words of what is chosen where they stand; what has none is changed in its settings. */
  write(): void {
    const { paper } = this
    if (!paper.at.length || !paper.words(paper.at) || paper.kind(paper.at) === 'code') return void this.trigger('settle')
    paper.pause()
    this.local = undefined
    this.writing.on = true
    setTimeout(() => {
      const area = this.refs.type as HTMLTextAreaElement | undefined
      area?.focus({ preventScroll: true })
      // The words a new part comes with are there to be replaced.
      if (area && [this.said('start.text'), this.said('start.title')].includes(area.value)) area.select()
      else area?.setSelectionRange(area.value.length, area.value.length)
    })
  }
  entered(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.target !== this.refs.view) return
    event.preventDefault()
    this.write()
  }
  typeText(): string {
    const text = this.paper.words(this.paper.at)?.text ?? ''
    if (!this.local) return text
    this.local.read ??= text
    return this.local.read === text ? this.local.text : text
  }
  typed(text: string): void {
    this.local = { text }
    this.edit((composer) => (composer as unknown as DocumentComposer).say(composer.at, text))
  }
  typeKey(event: KeyboardEvent): void {
    if (event.isComposing || (event.key !== 'Escape' && (event.key !== 'Enter' || event.shiftKey))) return
    event.preventDefault()
    event.stopPropagation()
    this.ends()
    ;(this.refs.view as HTMLElement).focus({ preventScroll: true })
  }
  ends(): void {
    this.local = undefined
    this.paper.pause()
    this.writing.on = false
  }
  /** Where the words stand, and as they look there. */
  typeLook(): string {
    const box = this.state.chosen
    const at = this.frame.contentDocument?.querySelector(`[data-vk-at="${this.paper.at.join('.')}"]`)
    if (!box || !at) return 'left:0;top:0'
    const look = getComputedStyle(at)
    const by = this.scale()
    return `left:${box.x}px;top:${box.y}px;width:${Math.max(box.w, 140)}px;min-height:${box.h}px;font:${look.fontStyle} ${look.fontWeight} ${parseFloat(look.fontSize) * by}px/${look.lineHeight === 'normal' ? 'normal' : `${parseFloat(look.lineHeight) * by}px`} ${look.fontFamily.replace(/"/g, "'")};text-align:${look.textAlign};color:${look.color}`
  }

  // ---- Where each part is ----

  /** Where a part stands on the screen: a condition or a repetition is where what it holds is. */
  private rectOf(path: Path): { left: number; top: number; right: number; bottom: number } | null {
    const inner = this.frame.contentDocument
    if (!inner || !path.length) return null
    const name = path.join('.')
    const own = Array.from(inner.querySelectorAll(`[data-vk-at="${name}"], [data-vk-hole="${name}"]`))
    const found = own.length ? own : Array.from(inner.querySelectorAll(`[data-vk-at^="${name}."], [data-vk-hole^="${name}."]`))
    const rects = found.flatMap((one) => (one.getClientRects().length || !one.children.length ? [one] : Array.from(one.children))).map((one) => one.getBoundingClientRect()).filter((one) => one.width || one.height)
    if (!rects.length) return null
    const { left, top } = this.frame.getBoundingClientRect()
    const by = this.scale()
    return {
      left: left + Math.min(...rects.map((r) => r.left)) * by,
      top: top + Math.min(...rects.map((r) => r.top)) * by,
      right: left + Math.max(...rects.map((r) => r.right)) * by,
      bottom: top + Math.max(...rects.map((r) => r.bottom)) * by,
    }
  }
  private boxOf(path: Path | undefined): Box | null {
    const rect = path && this.rectOf(path)
    if (!rect) return null
    const view = this.refs.view!.getBoundingClientRect()
    return { x: rect.left - view.left - 3, y: rect.top - view.top - 3, w: rect.right - rect.left + 6, h: Math.max(rect.bottom - rect.top, 2) + 6 }
  }
  private measure(): void {
    if (!this.refs.view) return
    const { at } = this.paper
    const chosen = this.boxOf(at)
    this.put('chosen', chosen)
    this.put('over', this.overPath && !samePath(this.overPath, at) ? this.boxOf(this.overPath) : null)
    const name = at.join('.')
    if (chosen && name !== this.seenAt) {
      const scroll = this.refs.scroll as HTMLElement
      const top = chosen.y + (this.refs.view as HTMLElement).offsetTop - scroll.offsetTop
      if (top < scroll.scrollTop || top + Math.min(chosen.h, scroll.clientHeight / 2) > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = Math.max(0, top - 60)
    }
    if (chosen || !at.length) this.seenAt = name
  }

  tools(): boolean {
    return this.paper.at.length > 0 && !this.state.line && !this.writing.on
  }
  chosenName(): string {
    return this.said(`doc.${this.paper.kind(this.paper.at)}`)
  }

  // ---- What is carried over it ----

  where(x: number, y: number, _what: string, from?: Path): CanvasTarget | null {
    const { paper } = this
    const main = paper.main()
    const sheet = this.frame.getBoundingClientRect()
    const holders = paper
      .holders(from)
      .map((list) => ({ list, rect: samePath(list, main) ? sheet : this.rectOf(list) }))
      .filter(({ list, rect }) => rect && (from && samePath(list, from.slice(0, -1)) ? y >= rect.top - EDGE && y <= rect.bottom + EDGE : y > rect.top + (samePath(list, main) ? -Infinity : EDGE) && y < rect.bottom - (samePath(list, main) ? -Infinity : EDGE)) && x >= rect.left - EDGE && x <= rect.right + EDGE)
      .sort((a, b) => b.list.length - a.list.length)
    const list = holders[0]?.list ?? (paper.holders(from).some((one) => samePath(one, main)) ? main : undefined)
    if (!list || (from && within(list, from))) return null
    const view = this.refs.view!.getBoundingClientRect()
    const box = (left: number, top: number, w: number, h: number): Box => ({ x: left - view.left, y: top - view.top, w, h })
    const items = paper.inside(list).flatMap((path) => {
      const rect = this.rectOf(path)
      return rect ? [{ index: Number(path.at(-1)), rect }] : []
    })
    if (!items.length) {
      const rect = this.rectOf(list) ?? sheet
      return { list, index: 0, box: box(rect.left, rect.top, rect.right - rect.left, Math.min(rect.bottom - rect.top, 60)) }
    }
    const [one, two] = items
    const across = Boolean(two) && two.rect.left >= one.rect.right - 2 && two.rect.top < one.rect.bottom
    const n = items.findIndex(({ rect }) => (across ? x < (rect.left + rect.right) / 2 : y < (rect.top + rect.bottom) / 2))
    const next = items[n]
    const { rect } = next ?? items[items.length - 1]
    const index = next ? next.index : items[items.length - 1].index + 1
    if (across) return { list, index, box: box(next ? rect.left - 3 : rect.right, rect.top, 3, rect.bottom - rect.top) }
    return { list, index, box: box(rect.left, next ? rect.top - 5 : rect.bottom + 3, Math.max(rect.right - rect.left, 60), 3) }
  }
}
