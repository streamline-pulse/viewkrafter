import { Component, Event, Host, Listen, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  DEFAULT_PAGE_SIZE,
  actionsFor,
  allRows,
  columnsOf,
  countOf,
  countQuery,
  exportText,
  facetOptions,
  formatValue,
  isSortable,
  keyOf,
  labelOf,
  lastPage,
  listQuery,
  matchesFacets,
  matchesSearch,
  searchedQuery,
  nextOrder,
  rangeText,
  sameOrder,
  selectionState,
  sortDirOf,
  sortRows,
  toggleAll,
  toggleSelection,
  totalText,
  wordsFor,
  type Column,
  type DataSource,
  type ExportFormat,
  type ListAction,
  type ListDensity,
  type ListFacet,
  type ListLayout,
  type ListSpec,
  type ModelMeta,
  type OrderTerm,
  type QueryFilter,
  type Row,
  type RowKey,
  type Selectable,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

/** What the host draws in a cell: a node, a text, or `undefined` for the formatted value. */
export type CellRenderer = (row: Row, column: Column) => Node | string | null | undefined;

export type IconRenderer = (name: string) => Node | null | undefined;

export interface ListSelection {
  keys: string[];
  /** The selected records the list has shown, on this page or an earlier one. */
  rows: Row[];
}

export interface ListExport {
  format: ExportFormat;
  count: number;
}

export interface ListFilterEvent {
  search: string;
  facets: Record<string, string>;
}

export type EmptyRenderer = (filtered: boolean) => Node | null | undefined;

export interface ListActionEvent {
  action: string;
  row: Row;
}

const NO_OPEN_MENU = '';

/** A table or a grid of records: the given rows, or a page the data source returns. */
@Component({ tag: 'vk-list' })
export class VkList {
  /** Where the rows and the model come from; not needed when `rows` and `meta` are given. */
  @Prop() source?: DataSource;
  @Prop() model?: string;
  @Prop() meta?: ModelMeta;
  @Prop() spec?: ListSpec | null;
  /** Rows shown as they are: the data source is then not queried, and a header sorts them in place. */
  @Prop() rows?: Row[];
  /** Filters added to the spec's, from a search box of the host for instance. */
  @Prop() filters?: QueryFilter[];
  @Prop() maxColumns?: number;
  @Prop() locale?: string;
  /** Rows can be opened: they react to a click and to Enter. */
  @Prop() openable: boolean = false;
  @Prop() selectable: Selectable = 'none';
  /** The field telling the records apart, or a function giving the key of a record. */
  @Prop() rowKey: RowKey = 'id';
  /** The keys of the selected records, kept across pages. */
  @Prop({ mutable: true }) selected: string[] = [];
  /** Every column header sorts the list, unless the column says otherwise. */
  @Prop() sortable: boolean = false;
  /** The order the person chose; the spec's `default_order` until then. */
  @Prop({ mutable: true }) order?: OrderTerm[];
  /** The given rows already come in `order`, sorted by the host: a header only changes `order` and emits `vkSort`. */
  @Prop() presorted: boolean = false;
  @Prop() renderCell?: CellRenderer;
  @Prop() renderIcon?: IconRenderer;
  /** The menu of each record. */
  @Prop() actions?: ListAction[];
  /** The number of records under the filters, below the list. */
  @Prop() showTotal: boolean = false;
  /** Records per page; the spec's `pagination.size` when absent. */
  @Prop() pageSize?: number;
  @Prop({ mutable: true }) layout: ListLayout = 'table';
  @Prop({ mutable: true }) density: ListDensity = 'comfortable';
  /** Buttons letting the person switch between the table and the grid. */
  @Prop() layoutToggle: boolean = false;
  /** A button letting the person tighten the rows. */
  @Prop() densityToggle: boolean = false;
  /** Buttons saving every record under the filters as a file, CSV or JSON. */
  @Prop() exportable: boolean = false;
  /**
   * The fields a search box looks into: all of them in given rows; through a data
   * source, the first one, as its filters cannot say "one field or another".
   */
  @Prop() searchable?: string[];
  /** Filters the person chooses, a list of values per field, counted in given rows. */
  @Prop() facets?: ListFacet[];
  /** A menu showing or hiding the columns. */
  @Prop() columnMenu: boolean = false;
  /** The page sizes the person chooses from; given rows are then shown a page at a time. */
  @Prop() pageSizes?: number[];
  /** What the list shows without a record, `filtered` when the search or the filters left none. */
  @Prop() renderEmpty?: EmptyRenderer;

  @State() private loaded?: ModelMeta;
  @State() private items?: Row[];
  @State() private page = 0;
  @State() private total?: number;
  @State() private error?: string;
  @State() private menu = NO_OPEN_MENU;
  @State() private exporting = false;
  @State() private search = '';
  @State() private chosen: Record<string, string> = {};
  @State() private hidden: string[] = [];
  @State() private chosenSize?: number;
  @State() private columnsOpen = false;

  @Event() vkOpen!: EventEmitter<Row>;
  @Event() vkSelect!: EventEmitter<ListSelection>;
  @Event() vkSort!: EventEmitter<OrderTerm[]>;
  @Event() vkAction!: EventEmitter<ListActionEvent>;
  @Event() vkLayout!: EventEmitter<ListLayout>;
  @Event() vkDensity!: EventEmitter<ListDensity>;
  @Event() vkExport!: EventEmitter<ListExport>;
  @Event() vkFilter!: EventEmitter<ListFilterEvent>;

  private latest = new Latest();
  private seen = new Map<string, Row>();
  private cells = new WeakMap<Row, Map<string, Node | string | null | undefined>>();
  private counted?: { key: string; total: number };
  private searching?: ReturnType<typeof setTimeout>;

  componentWillLoad() {
    void this.reload();
  }

  @Watch('source')
  @Watch('model')
  @Watch('meta')
  @Watch('spec')
  @Watch('filters')
  @Watch('rows')
  @Watch('pageSize')
  changed() {
    this.page = 0;
    this.counted = undefined;
    this.cells = new WeakMap();
    void this.reload();
  }

  @Watch('renderCell')
  redraw() {
    this.cells = new WeakMap();
  }

  @Watch('order')
  reordered(order: OrderTerm[] | undefined, before: OrderTerm[] | undefined) {
    if (sameOrder(order, before)) return;
    this.page = 0;
    if (!this.rows) void this.reload();
  }

  @Listen('click', { target: 'document' })
  outside(event: MouseEvent) {
    const path = event.composedPath();
    const within = (name: string) => path.some((n) => n instanceof Element && n.classList.contains(name));
    if (this.menu !== NO_OPEN_MENU && !within('vk-row-menu')) this.menu = NO_OPEN_MENU;
    if (this.columnsOpen && !within('vk-columns')) this.columnsOpen = false;
  }

  @Listen('keydown', { target: 'document' })
  escape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (this.menu !== NO_OPEN_MENU) this.menu = NO_OPEN_MENU;
    if (this.columnsOpen) this.columnsOpen = false;
  }

  /** Queries the current page again, and the total when it is shown. */
  @Method()
  async reload(): Promise<void> {
    const model = this.model ?? this.spec?.model ?? this.meta?.model;
    await this.latest.run(
      async () => {
        const meta = await metaOf(this.meta, this.source, model);
        if (this.rows || !this.source || !meta) {
          const items = this.rows ?? [];
          return { meta, items, total: items.length };
        }
        const source = this.source;
        const filters = this.activeFilters();
        const query = listQuery(meta.model, this.spec, {
          page: this.page,
          size: this.size(),
          filters,
          order: this.order,
        });
        const counting = this.showTotal || this.pageSizes?.length ? this.countKey(meta.model) : undefined;
        const [result, counted] = await Promise.all([
          source.query(searchedQuery(query, source, this.searchable, this.search)),
          counting !== undefined && this.counted?.key !== counting
            ? source.query(searchedQuery(countQuery(meta.model, this.spec, filters), source, this.searchable, this.search)).then(countOf)
            : Promise.resolve(this.counted?.total),
        ]);
        const total = result.total ?? counted;
        if (counting !== undefined && total !== undefined) this.counted = { key: counting, total };
        return { meta, items: result.items, total };
      },
      ({ meta, items, total }) => {
        this.loaded = meta;
        this.items = items;
        this.total = total;
        this.error = undefined;
        for (const row of items) this.seen.set(keyOf(row, this.rowKey), row);
      },
      (error) => (this.error = messageOf(error)),
    );
  }

  private countKey(model: string): string {
    return JSON.stringify([model, this.spec?.filters ?? [], this.activeFilters() ?? [], this.searchable, this.search.trim()]);
  }

  private size(): number {
    return this.chosenSize ?? this.pageSize ?? this.spec?.pagination?.size ?? this.pageSizes?.[0] ?? DEFAULT_PAGE_SIZE;
  }

  /** The host's filters, then the facets the person chose, for a data source. */
  private activeFilters(): QueryFilter[] | undefined {
    const own: QueryFilter[] = [];
    for (const [field, value] of Object.entries(this.chosen)) if (value !== '') own.push({ field, operator: 'eq', value });
    return own.length ? [...(this.filters ?? []), ...own] : this.filters;
  }

  private filtered(): boolean {
    return this.search.trim() !== '' || Object.values(this.chosen).some((v) => v !== '');
  }

  private allColumns(): Column[] {
    if (!this.loaded) return [];
    const columns = columnsOf(this.loaded, this.spec, this.locale);
    return this.maxColumns ? columns.slice(0, this.maxColumns) : columns;
  }

  private columns(): Column[] {
    return this.allColumns().filter((c) => !this.hidden.includes(c.field));
  }

  /** Given rows come a page at a time only when the host sets a page size. */
  private localPaging(): boolean {
    return this.pageSize !== undefined || Boolean(this.pageSizes?.length);
  }

  private currentOrder(): OrderTerm[] | undefined {
    return this.order ?? this.spec?.default_order;
  }

  /** The given rows under the search and the facets, in order; a page of the data source as it came. */
  private filteredRows(): Row[] {
    const items = this.items ?? [];
    if (!this.rows) return items;
    const fields = this.searchable ?? [];
    const kept = items.filter((r) => (!fields.length || matchesSearch(r, fields, this.search)) && matchesFacets(r, this.chosen));
    return this.presorted ? kept : sortRows(kept, this.order, this.locale);
  }

  private shownRows(): Row[] {
    const rows = this.filteredRows();
    if (!this.rows || !this.localPaging()) return rows;
    const size = this.size();
    return rows.slice(this.page * size, this.page * size + size);
  }

  private refilter(debounce = false) {
    this.page = 0;
    this.vkFilter.emit({ search: this.search, facets: { ...this.chosen } });
    if (this.rows) return;
    clearTimeout(this.searching);
    if (debounce) this.searching = setTimeout(() => void this.reload(), 250);
    else void this.reload();
  }

  private searchFor(text: string) {
    this.search = text;
    this.refilter(true);
  }

  private choose(field: string, value: string) {
    this.chosen = { ...this.chosen, [field]: value };
    this.refilter();
  }

  /** Clears the search and the facets the person chose. */
  @Method()
  async clearFilters(): Promise<void> {
    if (!this.filtered()) return;
    this.search = '';
    this.chosen = {};
    this.refilter();
  }

  private resize(size: number) {
    this.chosenSize = size;
    this.page = 0;
    this.counted = undefined;
    if (!this.rows) void this.reload();
  }

  private toggleColumn(field: string) {
    this.hidden = this.hidden.includes(field) ? this.hidden.filter((f) => f !== field) : [...this.hidden, field];
  }

  private turn(page: number) {
    this.page = page;
    void this.reload();
  }

  private sortBy(field: string) {
    this.order = nextOrder(this.currentOrder(), field);
    this.vkSort.emit(this.order);
  }

  private select(keys: string[]) {
    this.selected = keys;
    const rows = keys.map((k) => this.seen.get(k)).filter((r): r is Row => r !== undefined);
    this.vkSelect.emit({ keys, rows });
  }

  private toggleRow(row: Row) {
    this.select(toggleSelection(this.selected, keyOf(row, this.rowKey), this.selectable));
  }

  private activate(row: Row) {
    if (this.openable) this.vkOpen.emit(row);
    else if (this.selectable !== 'none') this.toggleRow(row);
  }

  private setLayout(layout: ListLayout) {
    if (layout === this.layout) return;
    this.layout = layout;
    this.vkLayout.emit(layout);
  }

  private toggleDensity() {
    this.density = this.density === 'compact' ? 'comfortable' : 'compact';
    this.vkDensity.emit(this.density);
  }

  /** Saves every record under the filters, in the order shown, as a file in `format`. */
  @Method()
  async exportAs(format: ExportFormat): Promise<void> {
    const meta = this.loaded;
    if (!meta || this.exporting) return;
    this.exporting = true;
    try {
      const rows =
        this.rows || !this.source
          ? this.filteredRows()
          : await allRows(this.source, meta.model, this.spec, { filters: this.activeFilters(), order: this.currentOrder() });
      const text = exportText(rows, this.columns(), format, this.locale);
      const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json';
      const url = URL.createObjectURL(new Blob([text], { type }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${meta.model}-${new Date().toISOString().slice(0, 10)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      this.vkExport.emit({ format, count: rows.length });
    } catch (error) {
      this.error = messageOf(error);
    } finally {
      this.exporting = false;
    }
  }

  private act(action: ListAction, row: Row) {
    this.menu = NO_OPEN_MENU;
    this.vkAction.emit({ action: action.id, row });
  }

  private place(node: Node | null | undefined, className: string) {
    if (!node) return null;
    return <span class={className} ref={(el) => el && el.firstChild !== node && el.replaceChildren(node)} />;
  }

  private drawn(row: Row, column: Column): Node | string | null | undefined {
    if (!this.renderCell) return undefined;
    let own = this.cells.get(row);
    if (!own) this.cells.set(row, (own = new Map()));
    if (!own.has(column.field)) {
      let node = this.renderCell(row, column);
      if (node && typeof node !== 'string' && node.nodeType === 11) {
        const wrap = document.createElement('span');
        wrap.append(node);
        node = wrap;
      }
      own.set(column.field, node);
    }
    return own.get(column.field);
  }

  private cell(row: Row, column: Column) {
    const drawn = this.drawn(row, column);
    if (drawn === undefined) return formatValue(row[column.field], column.format, this.locale);
    if (drawn === null || typeof drawn === 'string') return drawn ?? '';
    return this.place(drawn, 'vk-drawn');
  }

  private checkbox(row: Row) {
    const key = keyOf(row, this.rowKey);
    return (
      <input
        type="checkbox"
        class="vk-check"
        checked={this.selected.includes(key)}
        aria-label={wordsFor(this.locale).selectRow}
        data-select={key}
        onClick={(e: MouseEvent) => e.stopPropagation()}
        onChange={() => this.toggleRow(row)}
      />
    );
  }

  private selectAll(keys: string[]) {
    const state = selectionState(this.selected, keys);
    return (
      <input
        type="checkbox"
        class="vk-check"
        checked={state === 'all'}
        ref={(el) => el && (el.indeterminate = state === 'some')}
        aria-label={wordsFor(this.locale).selectAll}
        data-select-all=""
        disabled={keys.length === 0}
        onChange={() => this.select(toggleAll(this.selected, keys))}
      />
    );
  }

  private actionsMenu(row: Row) {
    const actions = actionsFor(this.actions, row);
    if (actions.length === 0) return null;
    const key = keyOf(row, this.rowKey);
    const open = this.menu === key;
    const words = wordsFor(this.locale);
    return (
      <div
        class="vk-row-menu"
        onClick={(e: MouseEvent) => e.stopPropagation()}
        onKeyDown={(e: KeyboardEvent) => {
          e.stopPropagation();
          if (e.key === 'Escape') this.menu = NO_OPEN_MENU;
        }}
      >
        <button
          type="button"
          class="vk-more"
          aria-label={words.actions}
          aria-haspopup="menu"
          aria-expanded={open ? 'true' : 'false'}
          data-more={key}
          onClick={() => (this.menu = open ? NO_OPEN_MENU : key)}
        >
          ⋯
        </button>
        {open && (
          <div class="vk-menu" role="menu" data-menu={key}>
            {actions.map((action, i) => {
              const label = typeof action.label === 'string' ? action.label : labelOf(action.label, this.locale, action.id);
              const icon = action.icon ? this.place(this.renderIcon?.(action.icon), 'vk-icon') : null;
              const parted = action.danger && i > 0 && !actions[i - 1].danger;
              const href = action.href?.(row);
              const cls = { 'vk-menu-item': true, 'vk-danger': Boolean(action.danger) };
              return [
                parted ? <hr /> : null,
                href ? (
                  <a role="menuitem" class={cls} href={href} target="_blank" rel="noopener" data-action={action.id} onClick={() => this.act(action, row)}>
                    {icon}
                    {label}
                  </a>
                ) : (
                  <button type="button" role="menuitem" class={cls} data-action={action.id} onClick={() => this.act(action, row)}>
                    {icon}
                    {label}
                  </button>
                ),
              ];
            })}
          </div>
        )}
      </div>
    );
  }

  private header(column: Column) {
    if (!isSortable(column, this.sortable)) return <th scope="col" data-field={column.field} data-format={column.format}>{column.label}</th>;
    const dir = sortDirOf(this.currentOrder(), column.field);
    return (
      <th scope="col" data-field={column.field} data-format={column.format} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
        <button type="button" class="vk-sort" data-sort={column.field} onClick={() => this.sortBy(column.field)}>
          {column.label}
          <span class={{ 'vk-sort-dir': true, 'vk-sorted': Boolean(dir) }} aria-hidden="true">
            {dir === 'desc' ? '↓' : '↑'}
          </span>
        </button>
      </th>
    );
  }

  private rowProps(row: Row) {
    const key = keyOf(row, this.rowKey);
    const active = this.openable || this.selectable !== 'none';
    return {
      'data-row': key,
      'aria-selected': this.selectable === 'none' ? undefined : this.selected.includes(key) ? 'true' : 'false',
      tabindex: active ? 0 : undefined,
      onClick: active ? () => this.activate(row) : undefined,
      onKeyDown: active
        ? (e: KeyboardEvent) => {
            if (e.key === 'Enter' && e.target === e.currentTarget) this.activate(row);
          }
        : undefined,
    };
  }

  private table(rows: Row[], columns: Column[]) {
    const checks = this.selectable !== 'none';
    const menus = Boolean(this.actions?.length);
    const keys = rows.map((r) => keyOf(r, this.rowKey));
    return (
      <table class={{ 'vk-table': true, records: true, clickable: this.openable || checks }}>
        <thead>
          <tr>
            {checks && <th class="vk-narrow">{this.selectable === 'multiple' ? this.selectAll(keys) : null}</th>}
            {columns.map((c) => this.header(c))}
            {menus && (
              <th class="vk-narrow">
                <span class="vk-unseen">{wordsFor(this.locale).actions}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr {...this.rowProps(row)}>
              {checks && <td class="vk-narrow">{this.checkbox(row)}</td>}
              {columns.map((c) => (
                <td data-field={c.field} data-format={c.format}>{this.cell(row, c)}</td>
              ))}
              {menus && <td class="vk-narrow">{this.actionsMenu(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  private grid(rows: Row[], columns: Column[]) {
    const checks = this.selectable !== 'none';
    const [first, ...rest] = columns;
    return (
      <div class={{ 'vk-grid': true, records: true, clickable: this.openable || checks }} role="list">
        {rows.map((row) => (
          <article class="vk-tile" role="listitem" {...this.rowProps(row)}>
            {(checks || this.actions?.length) && (
              <div class="vk-tile-bar">
                {checks ? this.checkbox(row) : <span />}
                {this.actionsMenu(row)}
              </div>
            )}
            {first && (
              <strong class="vk-tile-title" data-field={first.field}>
                {this.cell(row, first)}
              </strong>
            )}
            {rest.map((c) => (
              <div class="vk-tile-line" data-field={c.field}>
                <span class="vk-muted">{c.label}</span>
                <span>{this.cell(row, c)}</span>
              </div>
            ))}
          </article>
        ))}
      </div>
    );
  }

  private facetChoices(facet: ListFacet) {
    if (!this.rows) {
      const options = facetOptions(facet, facet.options ? undefined : this.items, this.locale);
      return options.map((o) => ({ ...o, count: undefined }));
    }
    const others = { ...this.chosen, [facet.field]: '' };
    const fields = this.searchable ?? [];
    const base = (this.items ?? []).filter((r) => (!fields.length || matchesSearch(r, fields, this.search)) && matchesFacets(r, others));
    return facetOptions(facet, base, this.locale, this.items);
  }

  private facetSelect(facet: ListFacet) {
    const words = wordsFor(this.locale);
    const name = typeof facet.label === 'string' ? facet.label : facet.label ? labelOf(facet.label, this.locale, facet.field) : this.allColumns().find((c) => c.field === facet.field)?.label ?? facet.field;
    const value = this.chosen[facet.field] ?? '';
    return (
      <select class={{ 'vk-facet': true, 'vk-chosen': value !== '' }} aria-label={name} data-facet={facet.field} onChange={(e: Event) => this.choose(facet.field, (e.target as HTMLSelectElement).value)}>
        <option value="" selected={value === ''}>{`${name} · ${words.allValues}`}</option>
        {this.facetChoices(facet).map((o) => (
          <option value={o.value} selected={o.value === value}>
            {o.count === undefined ? o.label : `${o.label} (${o.count})`}
          </option>
        ))}
      </select>
    );
  }

  private columnsMenu() {
    const words = wordsFor(this.locale);
    const all = this.allColumns();
    const shown = all.length - this.hidden.filter((f) => all.some((c) => c.field === f)).length;
    return (
      <div class="vk-columns">
        <button type="button" class="vk-toggle" aria-haspopup="true" aria-expanded={this.columnsOpen ? 'true' : 'false'} data-columns="" onClick={() => (this.columnsOpen = !this.columnsOpen)}>
          {words.columns}
        </button>
        {this.columnsOpen && (
          <div class="vk-menu" data-columns-menu="">
            {all.map((c) => {
              const visible = !this.hidden.includes(c.field);
              return (
                <label class="vk-menu-item">
                  <input type="checkbox" class="vk-check" checked={visible} disabled={visible && shown <= 1} data-column={c.field} onChange={() => this.toggleColumn(c.field)} />
                  {c.label}
                </label>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  private toolbar() {
    const finds = Boolean(this.searchable?.length || this.facets?.length);
    if (!finds && !this.columnMenu && !this.layoutToggle && !this.densityToggle && !this.exportable) return null;
    const words = wordsFor(this.locale);
    return (
      <div class="vk-list-tools">
        {finds && (
          <div class="vk-list-finds">
            {Boolean(this.searchable?.length) && (
              <input
                type="search"
                class="vk-search"
                placeholder={words.search}
                aria-label={words.search}
                value={this.search}
                data-search=""
                onInput={(e: Event) => this.searchFor((e.target as HTMLInputElement).value)}
              />
            )}
            {(this.facets ?? []).map((f) => this.facetSelect(f))}
            {this.filtered() && (
              <button type="button" class="vk-toggle vk-clear" data-clear-filters="" onClick={() => void this.clearFilters()}>
                {words.clearFilters}
              </button>
            )}
          </div>
        )}
        {this.columnMenu && this.columnsMenu()}
        {this.exportable && (
          <span class="vk-toggles" role="group" aria-label={words.export} aria-busy={this.exporting ? 'true' : 'false'}>
            {(['csv', 'json'] as const).map((format) => (
              <button
                type="button"
                class="vk-toggle"
                disabled={this.exporting}
                title={`${words.export} (${format.toUpperCase()})`}
                data-export={format}
                onClick={() => void this.exportAs(format)}
              >
                {format.toUpperCase()}
              </button>
            ))}
          </span>
        )}
        {this.densityToggle && (
          <button
            type="button"
            class="vk-toggle"
            aria-pressed={this.density === 'compact' ? 'true' : 'false'}
            data-density=""
            onClick={() => this.toggleDensity()}
          >
            {words.compact}
          </button>
        )}
        {this.layoutToggle && (
          <span class="vk-toggles" role="group">
            {(['table', 'grid'] as const).map((layout) => (
              <button
                type="button"
                class="vk-toggle"
                aria-pressed={this.layout === layout ? 'true' : 'false'}
                data-layout={layout}
                onClick={() => this.setLayout(layout)}
              >
                {words[layout]}
              </button>
            ))}
          </span>
        )}
      </div>
    );
  }

  private footer(count: number) {
    const words = wordsFor(this.locale);
    const size = this.size();
    const total = this.rows ? this.filteredRows().length : this.total;
    const last = total === undefined ? undefined : lastPage(total, size);
    const pages = this.rows ? this.localPaging() : Boolean(this.source);
    const paged = pages && (this.page > 0 || (last === undefined ? count >= size : last > 0));
    const counted = this.showTotal && total !== undefined;
    const sizes = this.pageSizes ?? [];
    if (!paged && !counted && !sizes.length) return null;
    const range = (paged || sizes.length) && count > 0 ? rangeText(this.page, size, count, total, this.locale) : undefined;
    const turn = (page: number, label: string, mark: string, disabled: boolean, key: string) => (
      <button type="button" aria-label={label} title={label} disabled={disabled} data-page-turn={key} onClick={() => this.turnTo(page)}>
        {mark}
      </button>
    );
    const end = last === undefined ? count < size : this.page >= last;
    return (
      <div class="vk-list-foot">
        {counted ? (
          <span class="vk-muted" data-total={String(total)}>
            {totalText(total!, this.locale)}
          </span>
        ) : (
          <span />
        )}
        <div class="vk-list-paging">
          {sizes.length > 0 && (
            <label class="vk-muted vk-page-size">
              {words.perPage}
              <select data-page-size="" onChange={(e: Event) => this.resize(Number((e.target as HTMLSelectElement).value))}>
                {(sizes.includes(size) ? sizes : [...sizes, size].sort((a, b) => a - b)).map((n) => (
                  <option value={String(n)} selected={n === size}>
                    {String(n)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {range && (
            <span class="vk-muted" data-range="">
              {range}
            </span>
          )}
          {paged && (
            <nav class="vk-pager">
              {last !== undefined && turn(0, words.first, '«', this.page === 0, 'first')}
              {turn(this.page - 1, words.previous, '‹', this.page === 0, 'previous')}
              <span class="vk-muted" data-page={String(this.page + 1)}>
                {last === undefined ? this.page + 1 : `${this.page + 1} / ${last + 1}`}
              </span>
              {turn(this.page + 1, words.next, '›', end, 'next')}
              {last !== undefined && turn(last, words.last, '»', end, 'last')}
            </nav>
          )}
        </div>
      </div>
    );
  }

  private turnTo(page: number) {
    if (this.rows) this.page = page;
    else this.turn(page);
  }

  private skeleton() {
    const count = Math.max(1, Math.min(this.spec?.columns?.length ?? 4, this.maxColumns ?? 8));
    const cells = Array.from({ length: count });
    return (
      <table class="vk-table records vk-loading" aria-busy="true">
        <thead>
          <tr>
            {cells.map(() => (
              <th>
                <span class="vk-skeleton" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }).map(() => (
            <tr>
              {cells.map(() => (
                <td>
                  <span class="vk-skeleton" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  private empty() {
    const words = wordsFor(this.locale);
    const filtered = this.filtered();
    const own = this.renderEmpty?.(filtered);
    return (
      <div class="vk-empty empty-state" data-empty={filtered ? 'filtered' : ''}>
        {own ? this.place(own, 'vk-drawn') : <p>{filtered ? words.emptyFiltered : words.empty}</p>}
        {filtered && (
          <button type="button" class="vk-toggle" data-clear-filters="" onClick={() => void this.clearFilters()}>
            {words.clearFilters}
          </button>
        )}
      </div>
    );
  }

  render() {
    const words = wordsFor(this.locale);
    if (this.error) {
      return (
        <Host>
          <div class="vk-error" role="alert">
            <p>{this.error}</p>
            <button type="button" class="vk-toggle" data-retry="" onClick={() => void this.reload()}>
              {words.retry}
            </button>
          </div>
        </Host>
      );
    }
    if (!this.items) return <Host>{this.skeleton()}</Host>;
    const columns = this.columns();
    const rows = this.shownRows();
    return (
      <Host class={{ 'vk-compact': this.density === 'compact' }}>
        {this.toolbar()}
        {rows.length === 0 ? (
          this.empty()
        ) : this.layout === 'grid' ? (
          this.grid(rows, columns)
        ) : (
          this.table(rows, columns)
        )}
        {this.footer(this.rows ? rows.length : this.items.length)}
      </Host>
    );
  }
}
