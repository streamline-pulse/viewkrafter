import { prefixed } from '@streamline-pulse/viewkrafter-templates'
import { Check, ChevronDown } from 'lucide'
import { KitComponent, ownId } from '../kit.ts'
import type { Field } from './field.ts'
import { Icon } from './icon.ts'

export interface Option {
  value: string
  label: string
  description?: string
}

/** How tall the list may be. */
const LIST_HEIGHT = 280
/** Past this many options the list has a search. */
const FEW = 6

/** What a search compares: neither the case nor the accents. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * One choice in a list. A long list has a search. The list lies above everything, by its button:
 * a window or a panel that scrolls around it does not cut it.
 */
export class Select extends KitComponent {
  static override piece = 'select'
  static override template = 'kit.Select'
  static override uses = [Icon]
  static override icons = { check: Check, 'chevron-down': ChevronDown }
  static override xml = `
  <t t-name="kit.Select">
    <button type="button" class="vk-input vk-combo__trigger" role="combobox" t-att-disabled="props.disabled" t-on-click="toggle" aria-haspopup="listbox" t-att-aria-label="props.label" t-att-aria-expanded="state.open ? 'true' : 'false'" t-att-aria-controls="state.open ? name : null" t-att-aria-activedescendant="state.open &amp;&amp; !searches() ? litId() : null">
      <span t-if="current()" t-esc="current().label"/>
      <span t-else="" class="vk-combo__placeholder" t-esc="props.placeholder || said('choose')"/>
      <vk-icon name="'chevron-down'"/>
    </button>
    <div class="vk-combo__panel" t-if="state.open" popover="manual" t-ref="list">
      <div class="vk-combo__search" t-if="searches()" t-on-change.stop="() => null">
        <input class="vk-input" type="text" autocomplete="off" t-model="state.query" t-att-placeholder="said('search')" t-ref="search" role="combobox" aria-expanded="true" aria-autocomplete="list" t-att-aria-label="said('search')" t-att-aria-controls="name" t-att-aria-activedescendant="litId()" t-on-change.stop="() => null"/>
      </div>
      <div role="listbox" t-att-id="name" t-att-aria-label="props.label || props.placeholder || said('choose')">
        <div t-if="empties()" class="vk-combo__option vk-combo__option--none" role="option" t-att-id="name + '-none'" aria-selected="false" t-att-data-lit="lit() === null ? '' : null" t-on-click="() => pick(null)"><span t-esc="said('none')"/></div>
        <div t-foreach="filtered()" t-as="option" t-key="option.value" class="vk-combo__option" role="option" t-att-id="name + '-' + option_index" t-att-data-lit="lit() === option.value ? '' : null" t-att-aria-selected="option.value === props.value ? 'true' : 'false'" t-on-click="() => pick(option.value)">
          <span class="vk-grow"><span t-esc="option.label"/><small t-if="option.description" t-esc="option.description"/></span>
          <vk-icon t-if="option.value === props.value" name="'check'"/>
        </div>
      </div>
      <p class="vk-combo__nothing" role="status"><t t-if="!filtered().length" t-esc="said('no-result')"/></p>
    </div>
  </t>`
  static override css = `
vk-select { display: block; position: relative; min-width: 0; }
.vk-combo__trigger { display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer; }
.vk-combo__trigger:hover:not(:disabled) { border-color: var(--vk-color-text); }
.vk-combo__trigger > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.3; }
.vk-combo__trigger > vk-icon { color: var(--vk-color-muted); }
.vk-combo__placeholder { color: var(--vk-color-muted); }
.vk-combo__panel { position: absolute; z-index: calc(var(--vk-layer) - 10); left: 0; right: 0; top: calc(100% + 4px); background: var(--vk-color-surface); color: var(--vk-color-text); border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius); box-shadow: var(--vk-shadow); max-height: ${LIST_HEIGHT}px; overflow: auto; overscroll-behavior: contain; padding: 4px; }
.vk-combo__panel:popover-open { position: fixed; right: auto; bottom: auto; height: auto; margin: 0; }
.vk-combo__search { position: sticky; top: -4px; z-index: 1; margin: -4px -4px 4px; padding: 6px; background: var(--vk-color-surface); border-bottom: 1px solid var(--vk-color-border); }
.vk-combo__option { display: flex; align-items: center; gap: 8px; width: 100%; min-height: var(--vk-control-sm); font-size: var(--vk-font-size); line-height: 1.35; padding: 5px 10px; border-radius: calc(var(--vk-radius) * 0.6); cursor: pointer; }
.vk-combo__option + .vk-combo__option { margin-top: 1px; }
.vk-combo__option span { overflow-wrap: anywhere; }
.vk-combo__option small { display: block; color: var(--vk-color-muted); font-size: var(--vk-font-size-sm); }
.vk-combo__option--none { color: var(--vk-color-muted); }
.vk-combo__option:hover { background: var(--vk-color-hover); }
.vk-combo__option[aria-selected='true'] { font-weight: 600; }
.vk-combo__option[data-lit] { background: var(--vk-color-selected); }
.vk-combo__nothing { margin: 0; padding: 8px 10px; color: var(--vk-color-muted); font-size: var(--vk-font-size); }
.vk-combo__nothing:empty { display: none; }
`

  readonly name = ownId('list')
  /** `at`: the option the arrows went to, null being the one that chooses nothing. */
  state = this.useState({ open: false, query: '', at: undefined as string | null | undefined })

  private outside = (event: Event) => {
    if (!event.composedPath().includes(this)) this.state.open = false
  }

  override mounted(): void {
    document.addEventListener('pointerdown', this.outside, true)
    this.addEventListener('keydown', this.key)
    this.addEventListener('focusout', this.left)
  }
  override willUnmount(): void {
    document.removeEventListener('pointerdown', this.outside, true)
    this.removeEventListener('keydown', this.key)
    this.removeEventListener('focusout', this.left)
    this.state.open = false
    this.follow(false)
  }

  // ---- What is offered ----

  private options(): Option[] {
    return (this.props.options as Option[] | undefined) ?? []
  }
  current(): Option | undefined {
    return this.options().find((option) => option.value === this.props.value)
  }
  searches(): boolean {
    return this.props.searchable !== false && this.options().length > FEW
  }
  filtered(): Option[] {
    const sought = plain(this.state.query.trim())
    if (!sought) return this.options()
    return this.options().filter((option) => plain(`${option.label} ${option.description ?? ''} ${option.value}`).includes(sought))
  }
  /** Whether « none » is offered: not among the results of a search. */
  empties(): boolean {
    return Boolean(this.props.clearable) && !this.state.query.trim()
  }

  // ---- Opening and choosing ----

  toggle(): void {
    Object.assign(this.state, { open: !this.state.open, query: '', at: undefined })
  }
  pick(value: string | null): void {
    this.state.open = false
    this.button()?.focus({ preventScroll: true })
    this.trigger('change', value)
  }
  private button(): HTMLElement | null {
    return this.found('.vk-combo__trigger')
  }

  // ---- From the keyboard ----

  /** The option Enter takes: where the arrows went, else the first one found, else the one chosen. */
  lit(): string | null | undefined {
    const { at, query } = this.state
    const found = this.filtered()
    if ((at === null && this.empties()) || found.some((option) => option.value === at)) return at
    return query.trim() ? found[0]?.value : this.current()?.value
  }
  litId(): string | null {
    const lit = this.lit()
    if (lit === undefined) return null
    return `${this.name}-${lit === null ? 'none' : this.filtered().findIndex((option) => option.value === lit)}`
  }

  /** What the keyboard does in the open list is for it alone: the form or the window around it hears nothing. */
  private key = (event: KeyboardEvent) => {
    if (event.isComposing || event.metaKey || event.ctrlKey || (event.altKey && !event.key.startsWith('Arrow'))) return
    const { key } = event
    const onButton = event.target === this.button()
    if (!this.state.open) {
      if (!onButton || (this.props.disabled as boolean) || (key !== 'ArrowDown' && key !== 'ArrowUp')) return
      this.toggle()
    } else if (key === 'Escape') {
      this.state.open = false
      this.button()?.focus()
    } else if (key === 'ArrowDown' || key === 'ArrowUp') this.move(key === 'ArrowDown' ? 1 : -1)
    else if (onButton && (key === 'Home' || key === 'End')) this.move(key === 'Home' ? 1 : -1, true)
    else if (key === 'Enter' || (key === ' ' && onButton && !this.typed)) {
      const lit = this.lit()
      if (lit !== undefined) this.pick(lit)
    } else if (onButton && key.length === 1) this.seek(key)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  /** One option further, or from an end. */
  private move(step: number, fromEnd = false): void {
    const all: (string | null)[] = [...(this.empties() ? [null] : []), ...this.filtered().map((option) => option.value)]
    if (!all.length) return
    const lit = this.lit()
    const from = fromEnd || lit === undefined ? (step > 0 ? -1 : 0) : all.indexOf(lit)
    this.state.at = all[(from + step + all.length) % all.length]
  }

  /** In a short list, the first letters of an option go to it. */
  private typed = ''
  private forgetting: ReturnType<typeof setTimeout> | undefined
  private seek(letter: string): void {
    this.typed += plain(letter)
    clearTimeout(this.forgetting)
    this.forgetting = setTimeout(() => (this.typed = ''), 700)
    const found = this.options().find((option) => plain(option.label).startsWith(this.typed))
    if (found) this.state.at = found.value
  }

  /** The keyboard went elsewhere: nothing stays open behind it. */
  private left = (event: FocusEvent) => {
    const to = event.relatedTarget as Node | null
    if (to && !this.contains(to)) this.state.open = false
  }

  // ---- Where the list lies ----

  /** Where the button may be moved from: a scroll says so in its own tree only. */
  private followed: EventTarget[] = []
  private follow(on: boolean): void {
    if (on === this.followed.length > 0) return
    for (const at of this.followed.splice(0)) for (const said of ['scroll', 'resize']) at.removeEventListener(said, this.moved, true)
    if (!on) return
    this.followed.push(window)
    for (let root = this.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) this.followed.push(root)
    for (const at of this.followed) for (const said of ['scroll', 'resize']) at.addEventListener(said, this.moved, true)
  }
  private moved = (event: Event) => {
    const list = this.refs.list as HTMLElement | undefined
    const button = this.button()?.getBoundingClientRect()
    if (!list || !button || event.target === list) return
    const held = event.target instanceof Element && event.target.contains(this) ? event.target.getBoundingClientRect() : null
    if (held && (button.bottom <= held.top || button.top >= held.bottom)) this.state.open = false
    else this.place()
  }

  private lifted = new WeakSet<HTMLElement>()
  /** Under its button, or over it when there is more room there. */
  private place(): void {
    const list = this.refs.list as HTMLElement | undefined
    const button = this.button()?.getBoundingClientRect()
    // A browser that does not know how leaves it under its button, as the rules have it.
    if (!this.state.open || !list?.showPopover || !button) return
    if (!this.lifted.has(list)) list.showPopover()
    this.lifted.add(list)
    const [gap, edge] = [4, 8]
    const below = window.innerHeight - button.bottom - gap - edge
    const above = button.top - gap - edge
    const up = above > below && below < Math.min(list.scrollHeight, LIST_HEIGHT)
    list.style.width = `${button.width}px`
    list.style.maxHeight = `${Math.max(80, Math.min(LIST_HEIGHT, up ? above : below))}px`
    list.style.top = up ? 'auto' : `${button.bottom + gap}px`
    list.style.bottom = up ? `${window.innerHeight - button.top + gap}px` : 'auto'
    list.style.right = 'auto'
    list.style.left = `${Math.max(edge, Math.min(button.left, window.innerWidth - list.offsetWidth - edge))}px`
  }

  private sought = ''
  private shown: string | null = null
  override patched(): void {
    const { open, query } = this.state
    this.follow(open)
    this.place()
    if (open && query !== this.sought) this.state.at = undefined
    this.sought = query
    const lit = open ? this.litId() : null
    if (open) (this.refs.search as HTMLInputElement | undefined)?.focus({ preventScroll: true })
    // Only when it moved: a list the person scrolls stays where they left it.
    if (lit !== this.shown) this.querySelector('[data-lit]')?.scrollIntoView?.({ block: 'nearest' })
    this.shown = lit
    // Its button is drawn after the field around it.
    this.closest<Field>(prefixed('field'))?.link?.()
  }
}
