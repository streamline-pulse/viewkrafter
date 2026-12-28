import { KitComponent } from '../kit.ts'
import { Icon } from './icon.ts'

export interface Tab {
  key: string
  label: string
  icon?: string
  count?: number | string | null
  /** The id of what this tab shows, for screen readers. */
  panel?: string
}

/** Parts of a page, one shown at a time. The page keeps which one: it gives `active` and hears `change`. */
export class Tabs extends KitComponent {
  static override piece = 'tabs'
  static override template = 'kit.Tabs'
  static override uses = [Icon]
  static override xml = `
  <t t-name="kit.Tabs">
    <div t-att-class="names('tabs', props.variant === 'pill' ? 'pill' : '')" role="tablist" t-att-aria-label="props.label" t-on-keydown="key">
      <button t-foreach="props.items || []" t-as="tab" t-key="tab.key" type="button" class="vk-tab" role="tab" t-att-aria-selected="tab.key === props.active ? 'true' : 'false'" t-att-aria-controls="tab.panel" t-att-tabindex="reached(tab) ? '0' : '-1'" t-att-data-tab="tab.key" t-on-click="() => select(tab.key)">
        <vk-icon t-if="tab.icon" name="tab.icon"/>
        <span t-esc="tab.label"/>
        <span class="vk-tab__count" t-if="tab.count !== undefined &amp;&amp; tab.count !== null" t-esc="tab.count"/>
      </button>
    </div>
  </t>`
  static override css = `
vk-tabs { display: block; min-width: 0; }
.vk-tabs { position: relative; display: flex; gap: 4px; padding-bottom: 8px; border-bottom: 1px solid var(--vk-color-border); overflow-x: auto; scrollbar-width: none; }
.vk-tabs--pill { border: 0; background: var(--vk-color-subtle); padding: 4px; border-radius: var(--vk-radius); display: inline-flex; max-width: 100%; }
.vk-tab {
  font: inherit; font-size: var(--vk-font-size); font-weight: 600; color: var(--vk-color-muted); background: none; border: 0;
  border-radius: calc(var(--vk-radius) * 0.75); min-height: var(--vk-control-sm); padding: 0 12px; cursor: pointer; flex: none;
  display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; --vk-icon-size: 15px;
}
.vk-tab:hover { color: var(--vk-color-text); background: var(--vk-color-hover); }
.vk-tab[aria-selected='true'] { color: var(--vk-color-text); background: var(--vk-color-selected); }
.vk-tabs--pill .vk-tab { color: var(--vk-color-text); }
.vk-tabs--pill .vk-tab[aria-selected='true'] { background: var(--vk-color-surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.12); }
.vk-tab:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-tab__count { font-size: 0.85em; font-variant-numeric: tabular-nums; }
.vk-tab__count::before { content: '('; }
.vk-tab__count::after { content: ')'; }
`

  private items(): Tab[] {
    return (this.props.items as Tab[] | undefined) ?? []
  }

  /** Tab reaches the chosen one, the arrows the others. */
  reached(tab: Tab): boolean {
    const items = this.items()
    return tab.key === (items.find((t) => t.key === this.props.active) ?? items[0])?.key
  }

  select(key: string): void {
    this.trigger('change', key)
  }

  key(event: KeyboardEvent): void {
    const tabs = Array.from(this.querySelectorAll<HTMLElement>('[role=tab]'))
    const at = tabs.indexOf((event.target as Element).closest('[role=tab]') as HTMLElement)
    const rtl = getComputedStyle(this).direction === 'rtl' ? -1 : 1
    const to = { ArrowRight: at + rtl, ArrowLeft: at - rtl, Home: 0, End: tabs.length - 1 }[event.key]
    if (at < 0 || to === undefined) return
    event.preventDefault()
    const next = tabs[(to + tabs.length) % tabs.length]
    next.focus()
    this.select(String(next.dataset.tab))
  }

  /** The chosen tab is in sight, on a phone where the others go past the edge. */
  private shown: unknown
  override patched(): void {
    if (this.props.active === this.shown) return
    this.shown = this.props.active
    const list = this.firstElementChild
    const chosen = this.querySelector<HTMLElement>('[aria-selected=true]')
    if (!list || !chosen || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft = chosen.offsetLeft - list.clientWidth / 2 + chosen.offsetWidth / 2
  }
}
