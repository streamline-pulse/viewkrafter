/** What the editors of a page and of a document share: the bar, the panes, the keyboard, what is carried, the way back. */

import type { ViewError } from '@streamline-pulse/viewkrafter-core'
import { Alert, Button, Dialog, Icon } from '@streamline-pulse/viewkrafter-kit'
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, Keyboard, PanelLeft, PanelRight, Redo2, Save, Undo2 } from 'lucide'
import { EditorPart } from './base.ts'
import { carry } from './carry.ts'
import type { Composing, Target } from './composer.ts'
import { Frame } from './components/frame.ts'
import { Palette } from './components/palette.ts'
import { Tree, type TreeTarget } from './components/tree.ts'
import type { Path } from './json-text.ts'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface CanvasTarget extends Target {
  /** Where it is shown, on the screen: a line, or the whole place when it is empty. */
  box: Box
}
/** What draws what is composed, in the middle. */
export interface Drawer {
  covers(x: number, y: number): boolean
  where(x: number, y: number, what: string, from?: Path): CanvasTarget | null
  mark(target: CanvasTarget | null): void
}

export const DESK_USES = [Alert, Button, Dialog, Frame, Icon, Palette, Tree]
export const DESK_ICONS = { 'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'circle-alert': CircleAlert, 'circle-check': CircleCheck, keyboard: Keyboard, 'panel-left': PanelLeft, 'panel-right': PanelRight, 'redo-2': Redo2, save: Save, 'undo-2': Undo2 }

/** The screen of an editor: `tools` in its bar, `middle` between the panes, `right` in the right one, `after` over it all. */
export const deskXml = (name: string, { tools, middle, right, after = '' }: { tools: string; middle: string; right: string; after?: string }): string => `
  <t t-name="${name}">
    <div class="vk-editor" t-ref="root" t-on-keydown="key">
      <div class="vk-editor__bar" role="toolbar" t-att-aria-label="named()">
        <vk-button variant="'ghost'" size="'sm'" icon="'undo-2'" label="said('undo')" title="said('undo') + ' (Ctrl Z)'" disabled="!composer.undoable" t-on-click="() => back()"/>
        <vk-button variant="'ghost'" size="'sm'" icon="'redo-2'" label="said('redo')" title="said('redo') + ' (Ctrl Y)'" disabled="!composer.redoable" t-on-click="() => forth()"/>
        <span class="vk-editor__name" t-esc="heading()"/>
        <vk-button class="vk-editor__faults" t-att-data-n="state.faults.length || null" variant="'ghost'" size="'sm'" icon="state.faults.length ? 'circle-alert' : 'circle-check'" text="state.faults.length ? said('problems', { n: state.faults.length }) : said('nothing-wrong')" disabled="!state.faults.length" pressed="state.problems" t-on-click="problems"/>
        <vk-button class="vk-editor__help" variant="'ghost'" size="'sm'" icon="'keyboard'" label="said('shortcuts')" title="said('shortcuts')" t-on-click="() => state.help = true"/>
        ${tools}
        <t t-slot="actions"/>
        <vk-button t-if="props.savable" size="'sm'" icon="'save'" text="said('save')" t-on-click="save"/>
      </div>
      <vk-alert t-if="composer.broken" tone="'danger'" text="brokenText()"/>
      <vk-editor-frame t-else="" leftName="said('contents')" middleName="said(storeName === 'document' ? 'kind.document' : 'page')" rightName="said('settings')" storeKey="props.storeKey || storeName">
        <t t-set-slot="left">
          <div class="vk-editor__part" t-att-data-open="state.palette ? '' : null" data-part="palette">
            <h2><button type="button" t-att-aria-expanded="state.palette ? 'true' : 'false'" t-on-click="() => state.palette = !state.palette"><vk-icon name="state.palette ? 'chevron-down' : 'chevron-right'"/><span t-esc="said('palette')"/></button>
              <vk-button variant="'ghost'" size="'sm'" icon="'panel-left'" label="said('hide-panel') + ' · ' + said('contents')" title="said('hide-panel')" data-hide="" t-on-click="() => side('left')"/></h2>
            <div t-if="state.palette" class="vk-editor__scroll"><vk-editor-palette turn="state.turn" where="goes()" groups="groups()" t-on-carry="carried" t-on-add="(ev) => add(ev.detail)"/></div>
          </div>
          <div class="vk-editor__part" data-open="" data-part="tree">
            <h2><span t-esc="said('contents')"/></h2>
            <div class="vk-editor__scroll"><vk-editor-tree composer="composer" turn="state.turn" kinds="props.kinds" edit="edit" t-on-carry="carried" t-on-choose="(ev) => choose(ev.detail, true)" t-on-settle="() => settle()"/></div>
          </div>
        </t>
        ${middle}
        <t t-set-slot="right">
          <div class="vk-editor__part" data-open="" data-part="settings">
            <h2><span t-esc="said(state.problems ? 'finish' : 'settings')"/><vk-button variant="'ghost'" size="'sm'" icon="'panel-right'" label="said('hide-panel') + ' · ' + said('settings')" title="said('hide-panel')" data-hide="" t-on-click="() => side('right')"/></h2>
            <div class="vk-editor__scroll">
              <ul t-if="state.problems" class="vk-editor__problems">
                <li t-foreach="state.faults" t-as="fault" t-key="fault_index"><button type="button" t-on-click="() => correct(fault)"><strong t-esc="told(fault).where"/><span t-esc="told(fault).what"/></button></li>
              </ul>
              <t t-else="">${right}</t>
            </div>
          </div>
        </t>
      </vk-editor-frame>
      <p class="vk-sr" role="status" t-esc="state.told"/>
      <vk-dialog open="state.help" title="said('shortcuts')" width="'30rem'" t-on-close="() => state.help = false">
        <dl class="vk-editor__keys"><t t-foreach="shortcuts()" t-as="one" t-key="one.says"><dt><kbd t-foreach="one.keys" t-as="key" t-key="key" t-esc="key"/></dt><dd t-esc="one.says"/></t></dl>
      </vk-dialog>
      ${after}
    </div>
  </t>`

export const DESK_CSS = `
vk-page-editor, vk-document-editor { display: block; height: 100%; min-height: 0; min-width: 0; }
.vk-editor { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--vk-color-surface); color: var(--vk-color-text); font-size: var(--vk-font-size); }
.vk-editor__bar { container-type: inline-size; flex: none; display: flex; align-items: center; gap: 4px; min-height: 3rem; padding: 6px 12px; border-bottom: 1px solid var(--vk-color-border); }
.vk-editor__bar > vk-button { flex: none; }
.vk-editor__name { flex: 1; min-width: 0; padding: 0 8px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vk-editor__widths { display: flex; gap: 2px; margin: 0 6px; }
/* Where there is little room, what a finger or a small sheet does without goes. */
@container (max-width: 44rem) {
  .vk-editor__bar :is(.vk-editor__help, .vk-editor__widths) { display: none; }
  .vk-editor__bar .vk-editor__name { padding: 0 2px; }
  .vk-editor__faults .vk-btn { gap: 4px; padding: 0 8px; font-size: 0; }
  .vk-editor__faults[data-n] .vk-btn::after { content: attr(data-n); font-size: var(--vk-font-size-sm); }
}
@container (max-width: 26rem) {
  .vk-editor__bar .vk-editor__name { visibility: hidden; }
}
@media (pointer: coarse) {
  .vk-editor :is(input:not([type=checkbox], [type=radio]), textarea, select) { font-size: max(1rem, 16px); }
}
.vk-editor__part { display: flex; flex-direction: column; flex: none; min-height: 0; }
.vk-editor__part[data-open] { flex: 1 1 0; }
.vk-editor__part[data-part=palette][data-open] { flex: 0 1 auto; max-height: 58%; }
.vk-editor__part + .vk-editor__part { border-top: 1px solid var(--vk-color-border); }
.vk-editor__part > h2 { flex: none; display: flex; align-items: center; justify-content: space-between; margin: 0; padding: 6px 8px 4px 14px; min-height: 2.5rem; font-size: var(--vk-font-size); font-weight: 650; }
.vk-editor__part > h2 > button { display: flex; align-items: center; gap: 6px; min-height: 1.75rem; margin-inline-start: -4px; padding: 0 4px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; --vk-icon-size: 15px; }
.vk-editor__part > h2 > button:focus-visible { outline: 2px solid var(--vk-color-ring); border-radius: var(--vk-radius); }
.vk-editor__scroll { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.vk-editor__middle { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.vk-editor__note { flex: none; display: flex; align-items: center; gap: 12px; margin: 0; padding: 8px 20px; background: var(--vk-color-subtle); font-size: var(--vk-font-size-sm); }
.vk-editor__problems { margin: 0; padding: 0 8px 12px; list-style: none; }
.vk-editor__problems button { display: grid; gap: 2px; width: 100%; padding: 8px; border: 0; border-radius: var(--vk-radius); background: none; color: inherit; font: inherit; font-size: var(--vk-font-size-sm); line-height: 1.4; text-align: start; cursor: pointer; }
.vk-editor__problems button:hover { background: var(--vk-color-hover); }
.vk-editor__problems button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-editor__problems strong { font-weight: 600; }
.vk-editor__keys { display: grid; grid-template-columns: auto 1fr; gap: 10px 20px; margin: 0; font-size: var(--vk-font-size); }
.vk-editor__keys dt { display: flex; gap: 4px; }
.vk-editor__keys dd { margin: 0; }
.vk-editor__keys kbd { min-width: 1.5rem; padding: 1px 6px; border: 1px solid var(--vk-color-border-strong); border-radius: 4px; background: var(--vk-color-faint); font: inherit; font-size: var(--vk-font-size-sm); font-weight: 600; text-align: center; }
.vk-editor[data-carrying], .vk-editor[data-carrying] * { cursor: grabbing !important; user-select: none; -webkit-user-select: none; }
.vk-editor-carried { position: fixed; top: 0; left: 0; z-index: calc(var(--vk-layer) + 1); pointer-events: none; max-width: 16rem; padding: 6px 10px; border-radius: var(--vk-radius); background: var(--vk-color-primary); color: var(--vk-color-on-primary); font-size: var(--vk-font-size-sm); font-weight: 600; box-shadow: var(--vk-shadow); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vk-editor-carried[data-nowhere] { opacity: 0.6; }
/* What is chosen and where something goes, over the page or the document. */
.vk-editor-mark { position: absolute; z-index: 2; pointer-events: none; border-radius: calc(var(--vk-radius) * 0.75); }
.vk-editor-mark[data-mark=over] { border: 1px solid var(--vk-color-control); }
.vk-editor-mark[data-mark=chosen] { border: 2px solid var(--vk-color-ring); }
.vk-editor-mark[data-mark=line] { background: var(--vk-color-ring); }
.vk-editor-mark[data-mark=line][data-whole] { background: color-mix(in srgb, var(--vk-color-ring) 16%, transparent); border: 2px solid var(--vk-color-ring); }
.vk-editor-tools { position: absolute; z-index: 3; display: flex; align-items: stretch; height: 1.75rem; max-width: 100%; border-radius: var(--vk-radius); overflow: hidden; background: var(--vk-color-primary); color: var(--vk-color-on-primary); font-size: var(--vk-font-size-sm); font-weight: 600; box-shadow: var(--vk-shadow); --vk-icon-size: 14px; }
@media (pointer: coarse) {
  .vk-editor-tools { height: 2.25rem; }
  .vk-editor-tools button { width: 2.25rem; }
}
.vk-editor-tools__grip { display: flex; align-items: center; gap: 5px; min-width: 0; padding: 0 10px 0 6px; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.vk-editor-tools__grip > span { max-width: 16rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vk-editor-tools button { display: grid; place-items: center; width: 1.75rem; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }
.vk-editor-tools button:hover:not(:disabled) { background: color-mix(in srgb, currentColor 18%, transparent); }
.vk-editor-tools button:disabled { opacity: 0.45; }
.vk-editor-tools button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
`

/** The frame of what is chosen, that of what is under the pointer, the line where something goes. */
export const marksXml = `
          <div t-if="state.over" class="vk-editor-mark" data-mark="over" t-att-style="at(state.over)"/>
          <div t-if="state.chosen" class="vk-editor-mark" data-mark="chosen" t-att-style="at(state.chosen)"/>
          <div t-if="state.chosen &amp;&amp; tools()" class="vk-editor-tools" t-ref="tools" role="toolbar" t-att-aria-label="chosenName()" t-att-style="toolsAt()">
            <span class="vk-editor-tools__grip" t-on-pointerdown="(ev) => trigger('carry', { event: ev, path: composer.at })"><vk-icon name="'grip-vertical'"/><span t-esc="chosenName()"/></span>
            <button type="button" t-att-disabled="!composer.further('up')" t-att-aria-label="said('move-up')" t-att-title="said('move-up')" t-on-click="() => trigger('shift', 'up')"><vk-icon name="'arrow-up'"/></button>
            <button type="button" t-att-disabled="!composer.further('down')" t-att-aria-label="said('move-down')" t-att-title="said('move-down')" t-on-click="() => trigger('shift', 'down')"><vk-icon name="'arrow-down'"/></button>
            <button type="button" t-att-aria-label="said('duplicate')" t-att-title="said('duplicate')" t-on-click="() => trigger('duplicate')"><vk-icon name="'copy'"/></button>
            <button type="button" t-att-aria-label="said('remove')" t-att-title="said('remove')" t-on-click="() => trigger('take')"><vk-icon name="'trash-2'"/></button>
          </div>
          <div t-if="state.line" class="vk-editor-mark" data-mark="line" t-att-data-whole="state.line.w &gt; 8 &amp;&amp; state.line.h &gt; 8 ? '' : null" t-att-style="at(state.line)"/>`

/** What lies over a page or a document as it is composed. */
export class Marks extends EditorPart {
  state = this.useState({ over: null as Box | null, chosen: null as Box | null, line: null as Box | null })

  protected put(name: 'over' | 'chosen' | 'line', box: Box | null): void {
    const shown = box && box.w > 0 && box.h > 0 ? box : null
    if (JSON.stringify(shown) !== JSON.stringify(this.state[name])) this.state[name] = shown
  }
  at({ x, y, w, h }: Box): string {
    return `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
  }
  /** Above what is chosen, or at its top when there is no room: to the right, where less is read. */
  toolsAt(): string {
    const { x, y, w } = this.state.chosen!
    const tall = (this.refs.tools as HTMLElement | undefined)?.offsetHeight || 28
    return `right:calc(100% - ${x + w}px);top:${y >= tall - 4 ? y - tall + 2 : y + 2}px`
  }
  covers(x: number, y: number): boolean {
    const { left, right, top, bottom } = this.getBoundingClientRect()
    return x >= left && x <= right && y >= top && y <= bottom
  }
  mark(target: CanvasTarget | null): void {
    this.put('line', target?.box ?? null)
  }
}

export abstract class Desk<C extends Composing = Composing> extends EditorPart {
  /** The tag of what draws in the middle, and the name the widths are kept under. */
  protected abstract readonly canvas: string
  abstract readonly storeName: string

  state = this.useState({ turn: 0, faults: [] as ViewError[], problems: false, trying: false, width: 'wide' as 'wide' | 'phone', palette: true, help: false, told: '' })
  protected composing!: C
  /** The last text told, or given: another from outside is a change, its own coming back is not. */
  private known = ''

  /** What composes this text. */
  protected abstract begin(text: string): C
  /** The application gives something else than a text. */
  protected abstract renew(given: Record<string, unknown>): void
  /** What `change` and `save` tell. */
  protected abstract telling(): object
  /** What is asked once something changed. */
  protected learn(): void {}
  abstract named(): string
  abstract heading(): string
  abstract brokenText(): string
  /** Where the next one goes, in words. */
  abstract goes(): string
  abstract groups(): unknown[]
  /** What a part is called: that of a path, or one that is not there yet. */
  protected abstract calls(path: Path): string
  protected abstract callsKind(kind: string): string
  /** What is carried: a list takes some, and not others. */
  protected abstract sort(path: Path): string

  protected override get composer(): never {
    return this.composing as never
  }

  override setup(): void {
    this.known = String(this.props.source ?? '')
    this.composing = this.begin(this.known)
    this.state.faults = this.composing.faults()
    this.learn()
  }
  override willUpdateProps(next: Record<string, unknown>): void {
    this.renew(next)
    const source = String(next.source ?? '')
    if (next.source !== undefined && source !== this.known && source !== this.composing.text) {
      this.composing.replace(source)
      this.known = source
      this.learn()
    }
    this.follow()
  }

  protected follow(): void {
    this.state.faults = this.composing.faults()
    if (!this.state.faults.length) this.state.problems = false
    this.state.turn++
  }

  /** Changes what is composed, has every part of the editor follow, and tells the new text. */
  override edit = (change: (composer: never) => unknown): void => {
    const { composing } = this
    const before = composing.text
    change(composing as never)
    this.learn()
    this.follow()
    if (composing.text === before) return
    this.known = composing.text
    this.trigger('change', this.telling())
  }
  protected do(change: (composer: C) => unknown): void {
    this.edit(change as (composer: never) => unknown)
  }
  save(): void {
    this.trigger('save', this.telling())
  }
  /** Says what was done to those who do not see it. */
  protected say(name: string, what: string): void {
    this.state.told = this.said(name, { what })
  }
  protected reveal(): void {
    this.found<Tree>('vk-editor-tree')?.reveal(this.composing.at)
  }

  back(): void {
    this.do((composer) => composer.undo())
    this.reveal()
  }
  forth(): void {
    this.do((composer) => composer.redo())
    this.reveal()
  }
  choose(path: Path, from = false): void {
    this.state.problems = false
    this.do((composer) => composer.select(path))
    if (!from) this.reveal()
  }
  add(kind: string, to?: Target): void {
    this.do((composer) => composer.add(kind, to))
    this.say('added', this.calls(this.composing.at))
    this.reveal()
    this.frame()?.show('middle')
  }
  double(): void {
    this.do((composer) => composer.duplicate())
    this.say('duplicated', this.calls(this.composing.at))
    this.reveal()
  }
  take(): void {
    const what = this.calls(this.composing.at)
    this.do((composer) => composer.take())
    this.say('removed', what)
    this.reveal()
  }
  shift(way: 'up' | 'down' | 'in' | 'out'): boolean {
    const to = this.composing.further(way)
    if (!to) return false
    this.do((composer) => composer.move(composer.at, to))
    this.say('moved', this.calls(this.composing.at))
    this.reveal()
    return true
  }
  protected frame(): Frame | null {
    return this.found<Frame>('vk-editor-frame')
  }
  /** What is wrong, in place of the settings; and back. */
  problems(): void {
    this.state.problems = !this.state.problems
    if (this.state.problems) this.frame()?.toggle('right', false)
  }
  correct(fault: ViewError): void {
    this.choose(this.told(fault).path)
    this.settle()
  }
  /** The keyboard goes to the settings of what is chosen: to the first thing to write, when that is asked. */
  settle(first = false): void {
    this.frame()?.toggle('right', false)
    setTimeout(() => {
      const field = first ? this.found<HTMLInputElement>('.vk-editor-settings__group :is(input[type=text], input:not([type]), textarea)') : undefined
      field?.select()
      ;(field ?? this.found<HTMLElement>('.vk-editor-settings h2'))?.focus()
    })
  }
  side(side: 'left' | 'right'): void {
    this.frame()?.toggle(side, true)
  }

  // ---- What is carried ----

  carried(event: CustomEvent<{ event: PointerEvent; path?: Path; kind?: string; click?: () => void }>): void {
    const { event: pointer, path, kind, click } = event.detail
    const canvas = this.found(this.canvas) as unknown as Drawer
    const tree = this.found<Tree>('vk-editor-tree')
    const what = kind ? 'block' : this.sort(path!)
    // The page, or the record a list opens, stays where it is.
    const moves = Boolean(kind) || (what !== '' && typeof path!.at(-1) === 'number')
    carry<CanvasTarget | TreeTarget>(pointer, {
      label: kind ? this.callsKind(kind) : this.calls(path!),
      holder: this.refs.root as HTMLElement,
      over: (x, y) => (!moves ? null : canvas.covers(x, y) ? canvas.where(x, y, what, path) : (tree?.where(x, y, what, path) ?? null)),
      mark: (at) => {
        canvas.mark(at && 'box' in at ? at : null)
        tree?.mark(at && 'row' in at ? at : null)
      },
      drop: (at) => {
        if (kind) return this.add(kind, at)
        this.do((composer) => composer.move(path!, at))
        this.say('moved', this.calls(this.composing.at))
        this.reveal()
      },
      // One from the palette goes to the page, which it hides on a narrow screen.
      begin: () => kind && this.frame()?.show('middle'),
      click: () => (kind ? this.add(kind) : click?.()),
    })
  }

  // ---- The keyboard ----

  /** Another window has the keyboard. */
  protected covered(): boolean {
    return this.state.help
  }
  /** What the keys do, as this machine writes them. */
  shortcuts(): { keys: string[]; says: string }[] {
    const mac = /Mac|iPhone|iPad/.test(navigator.userAgent)
    const [ctrl, alt] = mac ? ['⌘', '⌥'] : ['Ctrl', 'Alt']
    const all: [string[], string][] = [
      [[ctrl, 'Z'], 'undo'], [[ctrl, 'Y'], 'redo'], [[ctrl, 'S'], 'save'], [[ctrl, 'D'], 'duplicate'], [[this.said('key-delete')], 'remove'],
      [['↑', '↓'], 'key-walk'], [[alt, '↑', '↓'], 'key-move'], [[alt, '→', '←'], 'key-into'], [[this.said('key-enter')], 'key-settle'], [[this.said('key-escape')], 'key-cancel'],
    ]
    return all.filter(([, name]) => name !== 'save' || this.props.savable).map(([keys, name]) => ({ keys, says: this.said(name) }))
  }
  key(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || this.covered()) return
    const command = event.ctrlKey || event.metaKey
    const letter = event.key.toLowerCase()
    const at = event.target as HTMLElement
    const done = (): void => {
      event.preventDefault()
      event.stopPropagation()
    }
    if (command && !event.altKey && letter === 's') {
      done()
      return this.save()
    }
    if (command && !event.altKey && (letter === 'z' || letter === 'y')) {
      done()
      if (letter === 'y' || event.shiftKey) this.forth()
      else this.back()
      return this.stay(at)
    }
    // What follows is typed, or moves, in a field, in a list of the settings.
    if (this.state.trying || !at.closest('.vk-editor-tree, .vk-editor-canvas, .vk-editor-paper') || at.closest('input, textarea, select')) return
    if (command && letter === 'd') {
      done()
      this.double()
      return this.stay(at)
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.composing.at.length && !at.closest('button')) {
      done()
      this.take()
      return this.stay(at)
    }
    const way = event.altKey ? ({ ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' } as const)[event.key] : undefined
    if (!way) return
    done()
    if (this.shift(way)) this.stay(at)
  }
  /** The keyboard stays on what moved, in the tree; and never falls out of the editor with what is no longer drawn. */
  private stay(at: HTMLElement): void {
    const tree = at.closest('.vk-editor-tree')
    setTimeout(() => {
      if (tree || !at.isConnected) this.found<HTMLElement>('.vk-editor-tree__row[tabindex="0"]')?.focus()
    })
  }
}
