import { Component, Event, Host, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  CELL_KINDS,
  CHART_FORMS,
  FIGURE_FORMATS,
  FILTER_OPERATORS,
  MAX_PERIOD_DAYS,
  MEASURES,
  SpecHistory,
  addCell,
  cellArea,
  cellFilters,
  cellTitle,
  edit,
  emptyDashboard,
  fieldOf,
  fieldsFor,
  isFormatted,
  labelOf,
  moveCell,
  needsField,
  removeCell,
  setFilters,
  setPeriod,
  updateCell,
  validateView,
  wordsFor,
  type CellKind,
  type ChartForm,
  type DashboardCell,
  type DashboardPeriod,
  type DashboardSpec,
  type DataSource,
  type FieldMeta,
  type FigureFormat,
  type FilterOperator,
  type MeasureKind,
  type ModelMeta,
  type QueryFilter,
  type SpecUpdate,
} from '@streamline-pulse/viewkrafter-core';
import { messageOf, metaOf } from '../../utils/load';

const WORDS: Record<string, Record<string, string>> = {
  fr: {
    add: 'Ajouter',
    undo: 'Annuler',
    redo: 'Rétablir',
    remove: 'Retirer',
    preview: 'Aperçu',
    edit: 'Modifier',
    kind: 'Type',
    field: 'Champ',
    label: 'Titre',
    filters: 'Filtres',
    scope: 'Filtres du tableau, appliqués à chaque cellule',
    addFilter: 'Ajouter un filtre',
    operator: 'Opérateur',
    value: 'Valeur',
    measure: 'Mesure',
    measured: 'Champ mesuré',
    chart: 'Forme',
    bar: 'Barres',
    line: 'Courbe',
    area: 'Aires',
    pie: 'Secteurs',
    donut: 'Anneau',
    radar: 'Radar',
    table: 'Tableau',
    format: 'Lecture',
    number: 'Nombre',
    duration: 'Durée (secondes)',
    money: 'Montant',
    currency: 'Devise',
    text: 'Texte',
    period: 'Période commune',
    periodField: 'Date',
    periodNone: 'Aucune',
    days: 'Jours',
    compare: 'Comparer à la période précédente',
    yes: 'Oui',
    no: 'Non',
    eq: '=',
    ne: '≠',
    contains: 'contient',
    gt: '>',
    gte: '≥',
    lt: '<',
    lte: '≤',
    in: 'parmi',
    is_null: 'est vide',
    not_null: 'est renseigné',
    place: 'Place',
    empty: 'Ajoutez une première cellule.',
    hint: 'Glissez une cellule, ou déplacez-la avec les flèches ; Maj + flèches la redimensionne.',
  },
  en: {
    add: 'Add',
    undo: 'Undo',
    redo: 'Redo',
    remove: 'Remove',
    preview: 'Preview',
    edit: 'Edit',
    kind: 'Kind',
    field: 'Field',
    label: 'Title',
    filters: 'Filters',
    scope: 'Dashboard filters, applied to every cell',
    addFilter: 'Add a filter',
    operator: 'Operator',
    value: 'Value',
    measure: 'Measure',
    measured: 'Measured field',
    chart: 'Chart',
    bar: 'Bars',
    line: 'Line',
    area: 'Area',
    pie: 'Pie',
    donut: 'Donut',
    radar: 'Radar',
    table: 'Table',
    format: 'Reads as',
    number: 'Number',
    duration: 'Duration (seconds)',
    money: 'Amount',
    currency: 'Currency',
    text: 'Text',
    period: 'Common period',
    periodField: 'Date',
    periodNone: 'None',
    days: 'Days',
    compare: 'Compare with the period before',
    yes: 'Yes',
    no: 'No',
    eq: '=',
    ne: '≠',
    contains: 'contains',
    gt: '>',
    gte: '≥',
    lt: '<',
    lte: '≤',
    in: 'in',
    is_null: 'is empty',
    not_null: 'is set',
    place: 'Place',
    empty: 'Add a first cell.',
    hint: 'Drag a cell, or move it with the arrow keys; Shift + arrows resizes it.',
  },
};

const ROW_HEIGHT = 64;
const DATES = new Set(['date', 'datetime']);
const NUMERIC = new Set(['integer', 'float', 'number', 'money']);
const VALUELESS = new Set(['is_null', 'not_null']);

/** The value of a filter from what its input holds, typed after its field. */
function typedValue(field: FieldMeta | undefined, operator: string, raw: string): unknown {
  const one = (text: string): unknown => {
    if (field && NUMERIC.has(field.type) && text.trim() !== '' && !Number.isNaN(Number(text))) return Number(text);
    if (field?.type === 'boolean') return text === 'true';
    return text;
  };
  if (operator === 'in')
    return raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .map(one);
  return one(raw);
}

const optionsOf = (field: FieldMeta | undefined) =>
  (field?.options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: undefined } : o));

/** Authoring of a dashboard: its filters, cells placed on the grid, their kind, field, measure, chart, title and filters; every change undoable. */
@Component({ tag: 'vk-dashboard-builder' })
export class VkDashboardBuilder {
  @Prop({ mutable: true }) spec?: DashboardSpec;
  @Prop() source?: DataSource;
  @Prop() model?: string;
  @Prop() meta?: ModelMeta;
  @Prop() locale?: string;

  @State() private loaded?: ModelMeta;
  @State() private selected = -1;
  @State() private previewing = false;
  @State() private failure?: string;
  @State() private revision = 0;

  /** Every change, with the RFC 6902 patches that lead to the new spec and back. */
  @Event() vkChange!: EventEmitter<SpecUpdate<DashboardSpec>>;

  private history = new SpecHistory<DashboardSpec>();
  private grid?: HTMLElement;
  private dragged = -1;

  async componentWillLoad() {
    await this.load();
  }

  @Watch('source')
  @Watch('model')
  @Watch('meta')
  async reload() {
    await this.load();
  }

  private async load() {
    try {
      this.loaded = await metaOf(this.meta, this.source, this.current().model ?? this.model);
      this.failure = undefined;
    } catch (error) {
      this.failure = messageOf(error);
    }
  }

  private current(): DashboardSpec {
    return this.spec ?? emptyDashboard(this.model ?? this.meta?.model);
  }

  private words() {
    const language = (this.locale ?? 'fr').split(/[-_]/)[0];
    return WORDS[language] ?? WORDS.en;
  }

  private apply(update: SpecUpdate<DashboardSpec>) {
    if (update.patches.length === 0) return;
    this.history.record(update);
    this.commit(update);
  }

  private commit(update: SpecUpdate<DashboardSpec>) {
    this.spec = update.spec;
    this.revision++;
    this.vkChange.emit(update);
  }

  /** The update from the current spec to another one, with its patches. */
  private towards(spec: DashboardSpec): SpecUpdate<DashboardSpec> {
    return edit(this.current(), (draft) => {
      for (const key of Object.keys(draft)) delete (draft as unknown as Record<string, unknown>)[key];
      Object.assign(draft, spec);
    });
  }

  private undo() {
    const spec = this.history.undo(this.current());
    if (!spec) return;
    this.commit(this.towards(spec));
    this.selected = Math.min(this.selected, spec.cells.length - 1);
  }

  private redo() {
    const spec = this.history.redo(this.current());
    if (spec) this.commit(this.towards(spec));
  }

  private add(kind: CellKind) {
    this.apply(addCell(this.current(), kind, this.loaded));
    this.selected = this.current().cells.length - 1;
  }

  private change(change: Partial<DashboardCell>) {
    if (this.selected < 0) return;
    this.apply(updateCell(this.current(), this.selected, change, this.loaded));
  }

  private remove() {
    if (this.selected < 0) return;
    this.apply(removeCell(this.current(), this.selected));
    this.selected = -1;
  }

  private filterRows(filters: QueryFilter[], onChange: (filters: QueryFilter[]) => void, scope: string) {
    const words = this.words();
    const fields = (this.loaded?.fields ?? []).filter((f) => !f.sensitive);
    const set = (i: number, change: Partial<QueryFilter>) => {
      const next = filters.map((f, j) => (j === i ? { ...f, ...change } : f));
      const row = next[i];
      if (VALUELESS.has(row.operator)) delete row.value;
      onChange(next);
    };
    const valueInput = (filter: QueryFilter, i: number) => {
      if (VALUELESS.has(filter.operator)) return null;
      const field = this.loaded ? fieldOf(this.loaded, filter.field) : undefined;
      const changed = (raw: string) => set(i, { value: typedValue(field, filter.operator, raw) });
      const options = optionsOf(field);
      if (options.length && filter.operator !== 'in' && filter.operator !== 'contains') {
        return (
          <select aria-label={words.value} onChange={(e: Event) => changed((e.target as HTMLSelectElement).value)}>
            <option value="" selected={filter.value === undefined || filter.value === ''}>
              {words.none}
            </option>
            {options.map((o) => (
              <option value={o.value} selected={filter.value === o.value}>
                {labelOf(o.label, this.locale, o.value)}
              </option>
            ))}
          </select>
        );
      }
      if (field?.type === 'boolean') {
        return (
          <select aria-label={words.value} onChange={(e: Event) => changed((e.target as HTMLSelectElement).value)}>
            <option value="true" selected={filter.value === true}>
              {words.yes}
            </option>
            <option value="false" selected={filter.value === false}>
              {words.no}
            </option>
          </select>
        );
      }
      const type =
        filter.operator === 'in'
          ? 'text'
          : field?.type === 'date' || field?.type === 'datetime'
            ? 'date'
            : field && NUMERIC.has(field.type)
              ? 'number'
              : 'text';
      const shown = Array.isArray(filter.value) ? filter.value.join(', ') : String(filter.value ?? '');
      return (
        <input
          type={type}
          aria-label={words.value}
          value={type === 'date' ? shown.slice(0, 10) : shown}
          onChange={(e: Event) => changed((e.target as HTMLInputElement).value)}
        />
      );
    };
    return (
      <div class="vk-builder-filters" data-filters={scope}>
        {filters.map((filter, i) => (
          <div class="vk-builder-filter" data-filter={i}>
            <select
              aria-label={words.field}
              onChange={(e: Event) => set(i, { field: (e.target as HTMLSelectElement).value, value: undefined })}
            >
              {!fields.some((f) => f.name === filter.field) && (
                <option value={filter.field} selected>
                  {filter.field}
                </option>
              )}
              {fields.map((f) => (
                <option value={f.name} selected={filter.field === f.name}>
                  {labelOf(f.label, this.locale, f.name)}
                </option>
              ))}
            </select>
            <select
              aria-label={words.operator}
              onChange={(e: Event) => set(i, { operator: (e.target as HTMLSelectElement).value as FilterOperator })}
            >
              {FILTER_OPERATORS.map((op) => (
                <option value={op} selected={filter.operator === op}>
                  {words[op] ?? op}
                </option>
              ))}
            </select>
            {valueInput(filter, i)}
            <button
              type="button"
              class="vk-builder-remove"
              aria-label={words.remove}
              onClick={() => onChange(filters.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          data-add-filter={scope}
          disabled={fields.length === 0}
          onClick={() => onChange([...filters, { field: fields[0].name, operator: 'eq', value: '' }])}
        >
          {words.addFilter}
        </button>
      </div>
    );
  }

  private dropAt(event: DragEvent) {
    event.preventDefault();
    if (this.dragged < 0 || !this.grid) return;
    const cols = this.current().grid?.cols ?? 12;
    const box = this.grid.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / Math.max(box.width, 1)) * cols);
    const y = Math.floor((event.clientY - box.top) / ROW_HEIGHT);
    this.apply(moveCell(this.current(), this.dragged, x, y));
    this.selected = this.dragged;
    this.dragged = -1;
  }

  private nudge(index: number, event: KeyboardEvent) {
    const cell = this.current().cells[index];
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.selected = index;
      this.remove();
      return;
    }
    const move = step[event.key];
    if (!move) return;
    event.preventDefault();
    const [dx, dy] = move;
    const change = event.shiftKey ? { w: cell.w + dx, h: cell.h + dy } : { x: cell.x + dx, y: cell.y + dy };
    this.selected = index;
    this.apply(updateCell(this.current(), index, change, this.loaded));
  }

  private breakdownFields(cell: DashboardCell) {
    const words = this.words();
    const kinds = wordsFor(this.locale).kinds;
    const agg = cell.measure?.agg ?? 'count';
    const measured = this.loaded && agg !== 'count' ? fieldsFor(this.loaded, agg) : [];
    return [
      <label>
        {words.measure}
        <select
          data-measure=""
          onChange={(e: Event) => {
            const agg = (e.target as HTMLSelectElement).value as MeasureKind;
            this.change({ measure: agg === 'count' ? undefined : { agg, field: cell.measure?.field } });
          }}
        >
          {MEASURES.map((m) => (
            <option value={m} selected={agg === m}>
              {kinds[m] ?? m}
            </option>
          ))}
        </select>
      </label>,
      agg !== 'count' && (
        <label>
          {words.measured}
          <select
            data-measured=""
            onChange={(e: Event) => this.change({ measure: { agg, field: (e.target as HTMLSelectElement).value } })}
          >
            {measured.map((f) => (
              <option value={f.name} selected={cell.measure?.field === f.name}>
                {labelOf(f.label, this.locale, f.name)}
              </option>
            ))}
          </select>
        </label>
      ),
      <label>
        {words.chart}
        <select
          data-chart=""
          onChange={(e: Event) => {
            const chart = (e.target as HTMLSelectElement).value as ChartForm;
            this.change({ chart: chart === 'bar' ? undefined : chart });
          }}
        >
          {CHART_FORMS.map((form) => (
            <option value={form} selected={(cell.chart ?? 'bar') === form}>
              {words[form]}
            </option>
          ))}
        </select>
      </label>,
    ];
  }

  private formatFields(cell: DashboardCell) {
    const words = this.words();
    const format = cell.format ?? 'number';
    return [
      <label>
        {words.format}
        <select
          data-format=""
          onChange={(e: Event) => {
            const chosen = (e.target as HTMLSelectElement).value as FigureFormat;
            this.change({ format: chosen === 'number' ? undefined : chosen });
          }}
        >
          {FIGURE_FORMATS.map((f) => (
            <option value={f} selected={format === f}>
              {words[f]}
            </option>
          ))}
        </select>
      </label>,
      format === 'money' && (
        <label>
          {words.currency}
          <input
            type="text"
            data-currency=""
            maxLength={3}
            value={cell.currency ?? ''}
            placeholder="XOF"
            onChange={(e: Event) => {
              const code = (e.target as HTMLInputElement).value.trim().toUpperCase();
              this.change({ currency: code || undefined });
            }}
          />
        </label>
      ),
    ];
  }

  private textField(cell: DashboardCell, locale: string) {
    const words = this.words();
    return (
      <label>
        {words.text}
        <textarea
          data-text=""
          rows={4}
          onChange={(e: Event) => {
            const said = (e.target as HTMLTextAreaElement).value;
            const text = { ...(cell.text ?? {}) };
            if (said.trim()) text[locale] = said;
            else delete text[locale];
            this.change({ text });
          }}
        >
          {cell.text?.[locale] ?? ''}
        </textarea>
      </label>
    );
  }

  private periodFields(spec: DashboardSpec) {
    const words = this.words();
    const dates = (this.loaded?.fields ?? []).filter((f) => DATES.has(f.type) && !f.sensitive);
    const period = spec.period;
    const set = (next: DashboardPeriod | undefined) => this.apply(setPeriod(this.current(), next));
    return (
      <fieldset class="vk-builder-period">
        <legend>{words.period}</legend>
        <label>
          {words.periodField}
          <select
            data-period-field=""
            onChange={(e: Event) => {
              const field = (e.target as HTMLSelectElement).value;
              set(field ? { days: period?.days ?? 30, ...(period?.compare ? { compare: true } : {}), field } : undefined);
            }}
          >
            <option value="" selected={!period}>
              {words.periodNone}
            </option>
            {dates.map((f) => (
              <option value={f.name} selected={period?.field === f.name}>
                {labelOf(f.label, this.locale, f.name)}
              </option>
            ))}
          </select>
        </label>
        {period && (
          <label class="vk-builder-number">
            {words.days}
            <input
              type="number"
              data-period-days=""
              min={1}
              max={MAX_PERIOD_DAYS}
              value={period.days}
              onChange={(e: Event) => {
                const days = Math.trunc(Number((e.target as HTMLInputElement).value));
                set({ ...period, days: Math.max(1, Math.min(MAX_PERIOD_DAYS, days || 1)) });
              }}
            />
          </label>
        )}
        {period && (
          <label>
            <input
              type="checkbox"
              data-period-compare=""
              checked={Boolean(period.compare)}
              onChange={(e: Event) => {
                const { compare: _, ...rest } = period;
                set((e.target as HTMLInputElement).checked ? { ...rest, compare: true } : rest);
              }}
            />
            {words.compare}
          </label>
        )}
      </fieldset>
    );
  }

  private panel(cell: DashboardCell) {
    const words = this.words();
    const meta = this.loaded;
    const fields = meta ? fieldsFor(meta, cell.kind) : [];
    const kinds = wordsFor(this.locale).kinds;
    const locale = (this.locale ?? 'fr').split(/[-_]/)[0];
    const number = (key: 'x' | 'y' | 'w' | 'h') => (
      <label class="vk-builder-number">
        {key}
        <input
          type="number"
          min={key === 'w' || key === 'h' ? 1 : 0}
          value={cell[key]}
          onChange={(e: Event) => this.change({ [key]: Number((e.target as HTMLInputElement).value) })}
        />
      </label>
    );
    return (
      <aside class="vk-builder-panel" aria-label={cellTitle(meta ?? null, cell, this.locale)}>
        <label>
          {words.kind}
          <select onChange={(e: Event) => this.change({ kind: (e.target as HTMLSelectElement).value as CellKind })}>
            {CELL_KINDS.map((kind) => (
              <option value={kind} selected={cell.kind === kind}>
                {kinds[kind] ?? kind}
              </option>
            ))}
          </select>
        </label>
        {needsField(cell.kind) && (
          <label>
            {words.field}
            <select onChange={(e: Event) => this.change({ field: (e.target as HTMLSelectElement).value })}>
              {fields.map((f) => (
                <option value={f.name} selected={cell.field === f.name}>
                  {labelOf(f.label, this.locale, f.name)}
                </option>
              ))}
            </select>
          </label>
        )}
        {cell.kind === 'breakdown' && this.breakdownFields(cell)}
        {isFormatted(cell.kind) && this.formatFields(cell)}
        {cell.kind === 'text' && this.textField(cell, locale)}
        <label>
          {words.label}
          <input
            type="text"
            value={cell.label?.[locale] ?? ''}
            placeholder={cellTitle(meta ?? null, { ...cell, label: undefined }, this.locale)}
            onChange={(e: Event) => {
              const text = (e.target as HTMLInputElement).value.trim();
              const label = { ...(cell.label ?? {}) };
              if (text) label[locale] = text;
              else delete label[locale];
              this.change({ label: Object.keys(label).length ? label : undefined });
            }}
          />
        </label>
        {cell.kind !== 'text' && (
          <fieldset>
            <legend>{words.filters}</legend>
            {this.filterRows(cellFilters(cell), (filters) => this.change({ filter: undefined, filters }), 'cell')}
          </fieldset>
        )}
        <fieldset class="vk-builder-geometry">
          <legend>{words.place}</legend>
          {number('x')}
          {number('y')}
          {number('w')}
          {number('h')}
        </fieldset>
        <button type="button" class="vk-builder-remove" onClick={() => this.remove()}>
          {words.remove}
        </button>
      </aside>
    );
  }

  render() {
    const words = this.words();
    const spec = this.current();
    const cols = spec.grid?.cols ?? 12;
    const verdict = validateView('dashboard', spec);
    const selected = spec.cells[this.selected];
    const kinds = wordsFor(this.locale).kinds;
    return (
      <Host data-revision={this.revision}>
        {this.failure && (
          <p class="vk-error" role="alert">
            {this.failure}
          </p>
        )}
        <div class="vk-builder-toolbar" role="toolbar">
          {CELL_KINDS.map((kind) => (
            <button type="button" data-add={kind} onClick={() => this.add(kind)}>
              {words.add} · {kinds[kind] ?? kind}
            </button>
          ))}
          <span class="vk-builder-spacer" />
          <button type="button" disabled={!this.history.canUndo} onClick={() => this.undo()}>
            {words.undo}
          </button>
          <button type="button" disabled={!this.history.canRedo} onClick={() => this.redo()}>
            {words.redo}
          </button>
          <button
            type="button"
            aria-pressed={this.previewing ? 'true' : 'false'}
            disabled={!this.source || !verdict.ok}
            onClick={() => (this.previewing = !this.previewing)}
          >
            {this.previewing ? words.edit : words.preview}
          </button>
        </div>
        <fieldset class="vk-builder-scope">
          <legend>{words.scope}</legend>
          {this.filterRows(spec.filters ?? [], (filters) => this.apply(setFilters(this.current(), filters)), 'dashboard')}
        </fieldset>
        {this.periodFields(spec)}
        {this.previewing && this.source && verdict.ok ? (
          <vk-dashboard source={this.source} spec={spec} model={this.model} meta={this.loaded} locale={this.locale} />
        ) : (
          <div class="vk-builder">
            <div>
              <p class="vk-muted">{spec.cells.length ? words.hint : words.empty}</p>
              <div
                class="vk-builder-grid"
                ref={(el) => (this.grid = el)}
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: `${ROW_HEIGHT}px` }}
                onDragOver={(e: DragEvent) => e.preventDefault()}
                onDrop={(e: DragEvent) => this.dropAt(e)}
              >
                {spec.cells.map((cell, i) => (
                  <button
                    type="button"
                    class={{ 'vk-builder-cell': true, selected: i === this.selected }}
                    data-cell={cell.kind}
                    aria-pressed={i === this.selected ? 'true' : 'false'}
                    draggable={true}
                    style={cellArea(cell)}
                    onDragStart={() => (this.dragged = i)}
                    onClick={() => (this.selected = i)}
                    onKeyDown={(e: KeyboardEvent) => this.nudge(i, e)}
                  >
                    <strong>{cellTitle(this.loaded ?? null, cell, this.locale)}</strong>
                    <span class="vk-muted">
                      {cell.x},{cell.y} · {cell.w}×{cell.h}
                    </span>
                  </button>
                ))}
              </div>
              {!verdict.ok && 'errors' in verdict && (
                <ul class="vk-error vk-builder-issues">
                  {verdict.errors.map((e) => (
                    <li data-code={e.code}>
                      {e.path}: {e.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {selected && this.panel(selected)}
          </div>
        )}
      </Host>
    );
  }
}
