import { Component, Event, Host, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  cellArea,
  cellFigure,
  cellQuery,
  cellShares,
  cellTitle,
  formatLocale,
  labelOf,
  linePoints,
  pieSlices,
  wordsFor,
  type DashboardCell,
  type DashboardSpec,
  type DataSource,
  type ModelMeta,
  type Row,
  type Share,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

type CellState = { rows: Row[] } | { error: string };

const LINE_WIDTH = 300;
const LINE_HEIGHT = 120;
const LINE_PAD = 6;

const shade = (i: number, n: number) =>
  `color-mix(in srgb, var(--vk-color-primary) ${Math.round(100 - (i * 70) / Math.max(n - 1, 1))}%, var(--vk-color-surface))`;

const percent = (part: number, locale?: string) =>
  part.toLocaleString(formatLocale(locale), { style: 'percent', maximumFractionDigits: 1 });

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
        const spec = this.spec ?? { cells: [] };
        if (spec.cells.length === 0) return { meta: this.meta, cells: [] };
        if (!model || !this.source) throw new Error('vk-dashboard needs a data source and a model');
        const meta = await metaOf(this.meta, this.source, model);
        const cells = await Promise.all(
          spec.cells.map((cell) =>
            this.source.query(cellQuery(model, cell, this.recentField, spec.filters ?? [])).then(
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
    if (cell.kind === 'breakdown') return this.chart(cell, cellShares(meta, cell, state.rows, this.locale));
    return (
      <p class="vk-figure figure" data-figure="">
        {cellFigure(meta, cell, state.rows, this.locale)}
      </p>
    );
  }

  private chart(cell: DashboardCell, shares: Share[]) {
    if (shares.length === 0) return <p class="vk-empty">{wordsFor(this.locale).empty}</p>;
    switch (cell.chart) {
      case 'line':
        return this.line(shares);
      case 'pie':
        return this.pie(shares);
      case 'table':
        return this.table(shares);
      default: {
        const additive = !cell.measure || cell.measure.agg === 'count' || cell.measure.agg === 'sum';
        return (
          <ul class="vk-breakdown breakdown" data-chart="bar">
            {shares.map((share) => (
              <li data-share={String(share.value)}>
                <span>{share.label}</span>
                <span class="vk-bar bar" style={{ width: `${(additive ? share.part : share.scale) * 100}%` }} />
                <span class="vk-badge badge">{share.figure}</span>
              </li>
            ))}
          </ul>
        );
      }
    }
  }

  private line(shares: Share[]) {
    const points = linePoints(shares, LINE_WIDTH - 2 * LINE_PAD, LINE_HEIGHT - 2 * LINE_PAD).map((p) => ({
      ...p,
      x: p.x + LINE_PAD,
      y: p.y + LINE_PAD,
    }));
    const path = points.map((p) => `${p.x},${p.y}`).join(' ');
    const bottom = LINE_HEIGHT - LINE_PAD;
    const area = `${points[0].x},${bottom} ${path} ${points[points.length - 1].x},${bottom}`;
    return (
      <figure class="vk-chart vk-line" data-chart="line">
        <svg viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`} role="img" aria-label={shares.map((s) => `${s.label}: ${s.figure}`).join(', ')}>
          <polygon class="vk-line-area" points={area} />
          <polyline class="vk-line-path" points={path} />
          {points.map((p) => (
            <circle class="vk-line-point" cx={p.x} cy={p.y} r={3} data-share={String(p.share.value)}>
              <title>{`${p.share.label}: ${p.share.figure}`}</title>
            </circle>
          ))}
        </svg>
        <figcaption class="vk-line-axis vk-muted">
          <span>{shares[0].label}</span>
          {shares.length > 1 && <span>{shares[shares.length - 1].label}</span>}
        </figcaption>
      </figure>
    );
  }

  private pie(shares: Share[]) {
    const slices = pieSlices(shares);
    return (
      <figure class="vk-chart vk-pie" data-chart="pie">
        <svg viewBox="-1.05 -1.05 2.1 2.1" role="img" aria-label={shares.map((s) => `${s.label}: ${s.figure}`).join(', ')}>
          {slices.map((slice, i) => (
            <path class="vk-pie-slice" d={slice.d} style={{ fill: shade(i, slices.length) }} data-share={String(slice.share.value)}>
              <title>{`${slice.share.label}: ${slice.share.figure}`}</title>
            </path>
          ))}
        </svg>
        <ul class="vk-legend">
          {slices.map((slice, i) => (
            <li>
              <span class="vk-swatch" style={{ background: shade(i, slices.length) }} />
              <span>{slice.share.label}</span>
              <span class="vk-muted">{slice.share.figure} · {percent(slice.share.part, this.locale)}</span>
            </li>
          ))}
        </ul>
      </figure>
    );
  }

  private table(shares: Share[]) {
    return (
      <table class="vk-table vk-chart-table" data-chart="table">
        <tbody>
          {shares.map((share) => (
            <tr data-share={String(share.value)}>
              <th scope="row">{share.label}</th>
              <td>{share.figure}</td>
              <td class="vk-muted">{percent(share.part, this.locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  render() {
    if (this.error) return <Host><p class="vk-error" role="alert">{this.error}</p></Host>;
    const cols = this.spec.grid?.cols ?? 12;
    if (this.spec.cells.length === 0) {
      return (
        <Host>
          {this.spec.title && <h2 class="vk-dashboard-title">{labelOf(this.spec.title, this.locale)}</h2>}
          <p class="vk-empty" data-empty="">{wordsFor(this.locale).noCells}</p>
        </Host>
      );
    }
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
