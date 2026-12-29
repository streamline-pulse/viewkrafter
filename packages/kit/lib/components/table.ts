import { registry } from '@streamline-pulse/viewkrafter-templates'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide'
import { NOTHING, type Formatter } from '../formats.ts'
import { KitComponent } from '../kit.ts'
import { scaleOf, type Amount } from '../money.ts'
import { kitOnly } from '../styles.ts'
import { Empty } from './empty.ts'
import { Icon } from './icon.ts'
import { Pager } from './pager.ts'
import { Skeleton } from './skeleton.ts'
import { Status } from './status.ts'

export type Row = Record<string, unknown>

export interface Column {
  /** The value it shows: a name of the row, or a path, `client.name`. */
  key: string
  label: string
  sortable?: boolean
  align?: 'start' | 'end'
  /** How the value is written: `date`, `datetime`, `number`, `money`, `bytes`, `ago`, `span`, `status`, or a type the application added. */
  type?: string
  /** For a `status`: the kind of record it is a status of. */
  kind?: string
  /** For `money`: the name of the row that holds the currency, `currency` when not said. */
  currency?: string
  /** For `date` and `datetime`: how it is written. */
  style?: string
  decimals?: number
  /** The page draws the cell, with the slot `cell`. */
  slot?: boolean
  mono?: boolean
  width?: string
  value?: (row: Row) => unknown
  format?: (value: unknown, row: Row) => unknown
}

const mine = kitOnly('.vk-table-wrap > *')

/** Rows and columns: sorted, by pages, each row opening something when it is `clickable`. */
export class Table extends KitComponent {
  static override piece = 'table'
  static override template = 'kit.Table'
  static override uses = [Icon, Empty, Status, Pager, Skeleton]
  static override icons = { 'arrow-down': ArrowDown, 'arrow-up': ArrowUp, 'arrow-up-down': ArrowUpDown }
  static override xml = `
  <t t-name="kit.Table">
    <div class="vk-table-wrap" t-ref="wrap" t-att-tabindex="state.wide ? '0' : null" t-att-role="state.wide ? 'region' : null" t-att-aria-label="state.wide ? props.label : null">
      <table class="vk-table" t-att-aria-label="props.label" t-att-aria-busy="props.loading ? 'true' : null">
        <thead>
          <tr>
            <th t-foreach="props.columns || []" t-as="col" t-key="col.key" scope="col" t-att-class="col.align === 'end' ? 'vk-num' : ''" t-att-aria-sort="col.sortable ? order(col.key) : null" t-att-style="col.width ? 'width:' + col.width : null">
              <button t-if="col.sortable" type="button" t-on-click="() => sortBy(col.key)"><span t-esc="col.label"/><vk-icon name="sortIcon(col.key)"/></button>
              <t t-else="" t-esc="col.label"/>
            </th>
          </tr>
        </thead>
        <tbody>
          <t t-if="props.loading">
            <tr t-foreach="3" t-as="n" t-key="n"><td t-att-colspan="(props.columns || []).length"><span t-if="n_first" class="vk-sr" t-esc="said('loading')"/><span class="vk-skeleton"/></td></tr>
          </t>
          <t t-elif="!pageRows().length">
            <tr><td t-att-colspan="(props.columns || []).length"><vk-empty icon="props.emptyIcon" title="props.empty || said('nothing-here')" description="props.emptyHint"/></td></tr>
          </t>
          <t t-else="">
            <tr t-foreach="pageRows()" t-as="row" t-key="keyOf(row, row_index)" t-att-class="props.clickable ? 'vk-row--click' : ''" t-att-aria-current="props.selected !== undefined &amp;&amp; keyOf(row) === props.selected ? 'true' : null" t-att-tabindex="props.clickable ? '0' : null" t-on-click="(ev) => clicked(ev, row)" t-on-keydown="(ev) => typed(ev, row)">
              <td t-foreach="props.columns || []" t-as="col" t-key="col.key" t-att-class="col.align === 'end' ? 'vk-num' : (col.mono ? 'vk-mono' : '')">
                <t t-if="col.slot"><t t-slot="cell" t-props="{ row, column: col, value: valueOf(row, col) }"/></t>
                <vk-status t-elif="col.type === 'status' &amp;&amp; valueOf(row, col)" value="valueOf(row, col)" kind="col.kind"/>
                <t t-else="" t-out="format(row, col)"/>
              </td>
            </tr>
          </t>
        </tbody>
      </table>
    </div>
    <vk-pager t-if="pages() &gt; 1" label="props.label ? said('pages') + ' · ' + props.label : null" page="page()" pages="pages()" total="total()" t-on-page="(ev) => goTo(ev.detail)"/>
  </t>`
  static override css = `
/* In a grid or a flex of a page, it takes its width and scrolls inside, instead of widening the page. */
vk-table { display: block; min-width: 0; max-width: 100%; }
.vk-table-wrap { position: relative; overflow-x: auto; border: 1px solid var(--vk-color-border); border-radius: var(--vk-radius); background: var(--vk-color-surface); color: var(--vk-color-text); }
.vk-table-wrap:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: 2px; }
.vk-table${mine} { width: 100%; border-collapse: collapse; font-size: var(--vk-font-size); }
.vk-table${mine} :is(th, td) { box-sizing: border-box; }
.vk-table${mine} th { text-align: left; font-weight: 600; font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); height: 2.5rem; padding: 0 12px; border-bottom: 1px solid var(--vk-color-border); background: var(--vk-color-faint); white-space: nowrap; }
.vk-table${mine} th button { font: inherit; color: inherit; background: none; border: 0; border-radius: var(--vk-radius-sm); min-height: 1.75rem; padding: 0 6px; margin: 0 -6px; cursor: pointer; display: inline-flex; gap: 5px; align-items: center; --vk-icon-size: 13px; }
.vk-table${mine} th button:hover { color: var(--vk-color-text); background: var(--vk-color-subtle); }
.vk-table${mine} th button:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-table${mine} td { height: var(--vk-row-height, 2.75rem); padding: 6px 12px; border-bottom: 1px solid var(--vk-color-border); vertical-align: middle; }
.vk-table${mine} tr:last-child td { border-bottom: 0; }
.vk-table tbody tr.vk-row--click { cursor: pointer; }
.vk-table tbody tr.vk-row--click:hover td { background: var(--vk-color-hover); }
.vk-table tbody tr.vk-row--click:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-table${mine} tbody tr[aria-current='true'] td { background: var(--vk-color-selected); }
.vk-table .vk-num { text-align: right; font-variant-numeric: tabular-nums; }
.vk-table${mine} th.vk-num button { flex-direction: row-reverse; }
`

  state = this.useState({ sort: '', desc: false, page: 1, wide: false })

  override willUpdateProps(next: Record<string, unknown>): void {
    if (next.rows !== this.props.rows && next.page === undefined) this.state.page = 1
  }

  // Wider than its place, it scrolls: the keyboard has to reach it for that.
  private sizes: ResizeObserver | undefined
  private measure = () => {
    const wrap = this.refs.wrap as HTMLElement | undefined
    if (wrap) this.state.wide = wrap.scrollWidth > wrap.clientWidth + 1
  }
  override mounted(): void {
    this.sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(this.measure)
    this.sizes?.observe(this)
  }
  override patched(): void {
    this.measure()
  }
  override willUnmount(): void {
    this.sizes?.disconnect()
  }

  private columns(): Column[] {
    return (this.props.columns as Column[] | undefined) ?? []
  }
  private rows(): Row[] {
    return (this.props.rows as Row[] | undefined) ?? []
  }

  keyOf(row: Row, index?: number): unknown {
    return row[String(this.props.rowKey ?? 'id')] ?? index
  }

  valueOf(row: Row, column: Column): unknown {
    if (column.value) return column.value(row)
    return column.key.split('.').reduce<unknown>((value, part) => (value as Row | null | undefined)?.[part], row)
  }

  format(row: Row, column: Column): unknown {
    const value = this.valueOf(row, column)
    if (column.format) return column.format(value, row)
    const write = column.type ? registry<Formatter>('fields').get(column.type) : undefined
    if (write) return write(value, this, row, column as unknown as Row)
    if (value === null || value === undefined || value === '') return NOTHING
    return typeof value === 'object' ? this.localized(value) : value
  }

  // ---- Its order ----

  sortBy(key: string): void {
    if (this.props.sortable === 'server') return this.trigger('sort', key)
    if (this.state.sort === key) this.state.desc = !this.state.desc
    else Object.assign(this.state, { sort: key, desc: false })
  }

  /** What a screen reader says of the order of a column. */
  order(key: string): 'none' | 'ascending' | 'descending' {
    if (((this.props.sort as string | undefined) ?? this.state.sort) !== key) return 'none'
    return ((this.props.desc as boolean | undefined) ?? this.state.desc) ? 'descending' : 'ascending'
  }

  sortIcon(key: string): string {
    return { none: 'arrow-up-down', ascending: 'arrow-up', descending: 'arrow-down' }[this.order(key)]
  }

  /** What a value is ordered by: texts as the language orders them, amounts by their value; nothing comes last. */
  private rank(value: unknown): string | number | null {
    if (value === undefined || value === null || value === '') return null
    if (value instanceof Date) return value.getTime()
    if (typeof value === 'object') {
      const { amount_minor: minor, scale, currency } = value as Amount
      return minor === undefined || minor === null ? this.localized(value) : Number(minor) / 10 ** (scale ?? scaleOf(currency))
    }
    return typeof value === 'number' ? value : String(value)
  }

  private sorted(): Row[] {
    const { sort, desc } = this.state
    const rows = this.rows().slice()
    const column = this.columns().find((c) => c.key === sort)
    if (!column || this.props.sortable === 'server') return rows
    const words = new Intl.Collator(this.env.locale, { numeric: true, sensitivity: 'base' })
    return rows.sort((a, b) => {
      const [x, y] = [this.rank(this.valueOf(a, column)), this.rank(this.valueOf(b, column))]
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : words.compare(String(x), String(y))
      return desc ? -order : order
    })
  }

  // ---- Its pages ----

  total(): number {
    return this.props.total === undefined ? this.rows().length : Number(this.props.total)
  }
  pages(): number {
    const size = Number(this.props.pageSize ?? 0)
    return size ? Math.max(1, Math.ceil(this.total() / size)) : 1
  }
  page(): number {
    return this.props.page === undefined ? Math.min(this.state.page, this.pages()) : Number(this.props.page)
  }
  /** The rows of the page: all that were given when the server cuts the pages itself. */
  pageRows(): Row[] {
    const size = Number(this.props.pageSize ?? 0)
    const rows = this.sorted()
    return !size || this.props.total !== undefined ? rows : rows.slice((this.page() - 1) * size, this.page() * size)
  }
  goTo(page: number): void {
    if (this.props.page === undefined) this.state.page = page
    this.trigger('page', page)
  }

  // ---- A row that opens ----

  /** A click on a button or a link of a cell is for it alone. */
  clicked(event: MouseEvent, row: Row): void {
    const on = (event.target as Element).closest('a, button, input, select, textarea, label, summary')
    if (this.props.clickable && !(on && (event.currentTarget as Element).contains(on))) this.trigger('open', row)
  }
  typed(event: KeyboardEvent, row: Row): void {
    if (!this.props.clickable || event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    this.trigger('open', row)
  }
}
