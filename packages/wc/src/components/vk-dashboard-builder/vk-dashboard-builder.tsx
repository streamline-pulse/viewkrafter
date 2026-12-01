import { Component, Event, Host, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  CELL_KINDS,
  SpecHistory,
  addCell,
  cellArea,
  cellTitle,
  edit,
  emptyDashboard,
  fieldsFor,
  labelOf,
  moveCell,
  needsField,
  removeCell,
  updateCell,
  validateView,
  wordsFor,
  type CellKind,
  type DashboardCell,
  type DashboardSpec,
  type DataSource,
  type ModelMeta,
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
    filter: 'Filtre',
    value: 'Valeur',
    none: '—',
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
    filter: 'Filter',
    value: 'Value',
    none: '—',
    place: 'Place',
    empty: 'Add a first cell.',
    hint: 'Drag a cell, or move it with the arrow keys; Shift + arrows resizes it.',
  },
};

const ROW_HEIGHT = 64;

/** Authoring of a dashboard: cells placed on the grid, their kind, field, title and filter; every change undoable. */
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
        <fieldset>
          <legend>{words.filter}</legend>
          <select
            onChange={(e: Event) => {
              const field = (e.target as HTMLSelectElement).value;
              this.change({ filter: field ? { field, value: cell.filter?.value ?? '' } : undefined });
            }}
          >
            <option value="" selected={!cell.filter}>
              {words.none}
            </option>
            {(meta?.fields ?? [])
              .filter((f) => !f.sensitive)
              .map((f) => (
                <option value={f.name} selected={cell.filter?.field === f.name}>
                  {labelOf(f.label, this.locale, f.name)}
                </option>
              ))}
          </select>
          {cell.filter && (
            <input
              type="text"
              aria-label={words.value}
              value={String(cell.filter.value ?? '')}
              onChange={(e: Event) =>
                this.change({ filter: { field: cell.filter!.field, value: (e.target as HTMLInputElement).value } })
              }
            />
          )}
        </fieldset>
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
              {!verdict.ok && 'errors' in verdict && spec.cells.length > 0 && (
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
