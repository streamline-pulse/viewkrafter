import { Component, Event, Host, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  cellArea,
  cellFigure,
  cellQuery,
  cellShares,
  cellTitle,
  labelOf,
  wordsFor,
  type DashboardCell,
  type DashboardSpec,
  type DataSource,
  type ModelMeta,
  type Row,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

type CellState = { rows: Row[] } | { error: string };

/** Cells on a grid, each one computed from its own query. */
@Component({ tag: 'vk-dashboard' })
export class VkDashboard {
  @Prop() source!: DataSource;
  @Prop() spec!: DashboardSpec;
  /** The model of the cells when the spec does not name one. */
  @Prop() model?: string;
  @Prop() meta?: ModelMeta;
  @Prop() locale?: string;
  /** The field the `records` cells sort on, newest first. */
  @Prop() recentField: string = 'created_at';
  @Prop() openable: boolean = false;

  @State() private loaded?: ModelMeta;
  @State() private cells: CellState[] = [];
  @State() private error?: string;

  @Event() vkOpen!: EventEmitter<Row>;

  private latest = new Latest();

  componentWillLoad() {
    return this.reload();
  }

  @Watch('source')
  @Watch('spec')
  @Watch('model')
  @Watch('meta')
  changed() {
    void this.reload();
  }

  /** Computes every cell again. */
  @Method()
  async reload(): Promise<void> {
    const model = this.spec?.model ?? this.model ?? this.meta?.model;
    await this.latest.run(
      async () => {
        if (!model || !this.source) throw new Error('vk-dashboard needs a data source and a model');
        const meta = await metaOf(this.meta, this.source, model);
        const cells = await Promise.all(
          this.spec.cells.map((cell) =>
            this.source.query(cellQuery(model, cell, this.recentField)).then(
              (result): CellState => ({ rows: result.items }),
              (error): CellState => ({ error: messageOf(error) }),
            ),
          ),
        );
        return { meta, cells };
      },
      ({ meta, cells }) => {
        this.loaded = meta;
        this.cells = cells;
        this.error = undefined;
      },
      (error) => (this.error = messageOf(error)),
    );
  }

  private body(cell: DashboardCell, state: CellState | undefined) {
    const meta = this.loaded ?? null;
    if (!state) return <p class="vk-muted">{wordsFor(this.locale).loading}</p>;
    if ('error' in state) return <p class="vk-error error-banner">{state.error}</p>;
    if (cell.kind === 'records') {
      return (
        <vk-list
          meta={this.loaded}
          rows={state.rows}
          maxColumns={4}
          locale={this.locale}
          openable={this.openable}
          onVkOpen={(e: CustomEvent<Row>) => {
            e.stopPropagation();
            this.vkOpen.emit(e.detail);
          }}
        />
      );
    }
    if (cell.kind === 'breakdown') {
      return (
        <ul class="vk-breakdown breakdown">
          {cellShares(meta, cell, state.rows, this.locale).map((share) => (
            <li data-share={String(share.value)}>
              <span>{share.label}</span>
              <span class="vk-bar bar" style={{ width: `${share.part * 100}%` }} />
              <span class="vk-badge badge">{String(share.count)}</span>
            </li>
          ))}
        </ul>
      );
    }
    return (
      <p class="vk-figure figure" data-figure="">
        {cellFigure(meta, cell, state.rows, this.locale)}
      </p>
    );
  }

  render() {
    if (this.error) return <Host><p class="vk-error" role="alert">{this.error}</p></Host>;
    const cols = this.spec.grid?.cols ?? 12;
    return (
      <Host>
        {this.spec.title && <h2 class="vk-dashboard-title">{labelOf(this.spec.title, this.locale)}</h2>}
        <div class="vk-dashboard dashboard" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {this.spec.cells.map((cell, i) => (
            <section class="vk-cell slot-card dashboard-cell" data-cell={cell.kind} style={cellArea(cell)}>
              <h2>{cellTitle(this.loaded ?? null, cell, this.locale)}</h2>
              {this.body(cell, this.cells[i])}
            </section>
          ))}
        </div>
      </Host>
    );
  }
}
