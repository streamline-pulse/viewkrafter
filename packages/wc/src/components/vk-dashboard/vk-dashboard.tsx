import { Component, Event, Host, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  cellArea,
  cellFigure,
  cellNumber,
  cellQuery,
  cellShares,
  cellTitle,
  deltaOf,
  formatLocale,
  labelOf,
  linePoints,
  periodFilters,
  pieSlices,
  radarPoints,
  ringSlices,
  wordsFor,
  type DashboardCell,
  type DashboardPeriod,
  type DashboardSpec,
  type DataSource,
  type ModelMeta,
  type Row,
  type Share,
  type Slice,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

type CellState = { rows: Row[]; previous?: Row[] } | { error: string };

const FIGURES = new Set(['count', 'sum', 'avg', 'min', 'max']);
const PERIOD_CHOICES = [7, 30, 90, 365];
const RADAR = 1.25;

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
  /** The days the person chose for the common period; the spec's until then. */
  @Prop({ mutable: true }) days?: number;

  @State() private loaded?: ModelMeta;
  @State() private cells: CellState[] = [];
  @State() private error?: string;

  @Event() vkOpen!: EventEmitter<Row>;
  @Event() vkPeriod!: EventEmitter<number>;

  private latest = new Latest();

  componentWillLoad() {
    return this.reload();
  }

  @Watch('source')
  @Watch('spec')
  @Watch('model')
  @Watch('meta')
  @Watch('days')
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
        const period = this.period();
        const now = new Date();
        const scope = [...(spec.filters ?? []), ...periodFilters(period, now)];
        const before = period?.compare ? [...(spec.filters ?? []), ...periodFilters(period, now, 1)] : undefined;
        const cells = await Promise.all(
          spec.cells.map(async (cell): Promise<CellState> => {
            if (cell.kind === 'text') return { rows: [] };
            try {
              const [current, earlier] = await Promise.all([
                this.source.query(cellQuery(model, cell, this.recentField, scope)),
                before && FIGURES.has(cell.kind)
                  ? this.source.query(cellQuery(model, cell, this.recentField, before))
                  : Promise.resolve(undefined),
              ]);
              return { rows: current.items, ...(earlier ? { previous: earlier.items } : {}) };
            } catch (error) {
              return { error: messageOf(error) };
            }
          }),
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

  /** The common period as the person sees it: the spec's, over the days they chose. */
  private period(): DashboardPeriod | undefined {
    const period = this.spec?.period;
    if (!period) return undefined;
    return this.days ? { ...period, days: this.days } : period;
  }

  private choose(days: number) {
    this.days = days;
    this.vkPeriod.emit(days);
  }

  private periodPicker() {
    const period = this.period();
    if (!period) return null;
    const words = wordsFor(this.locale);
    const choices = [...new Set([...PERIOD_CHOICES, this.spec.period!.days, period.days])].sort((a, b) => a - b);
    return (
      <label class="vk-period">
        <span class="vk-muted">{words.period}</span>
        <select data-period="" onChange={(e: Event) => this.choose(Number((e.target as HTMLSelectElement).value))}>
          {choices.map((n) => (
            <option value={String(n)} selected={n === period.days}>
              {words.lastDays.replace('{n}', n.toLocaleString(formatLocale(this.locale)))}
            </option>
          ))}
        </select>
      </label>
    );
  }

  private figure(cell: DashboardCell, rows: Row[], previous: Row[] | undefined) {
    const meta = this.loaded ?? null;
    const shown = (
      <p class="vk-figure figure" data-figure="">
        {cellFigure(meta, cell, rows, this.locale)}
      </p>
    );
    if (!previous) return shown;
    const delta = deltaOf(cellNumber(rows), cellNumber(previous), this.locale);
    const words = wordsFor(this.locale);
    return [
      shown,
      <p class="vk-delta vk-muted" data-delta={delta ? String(Math.sign(delta.part)) : ''}>
        {delta && <span class={{ 'vk-delta-up': delta.part > 0, 'vk-delta-down': delta.part < 0 }}>{delta.text}</span>}
        <span>{words.before.replace('{v}', cellFigure(meta, cell, previous, this.locale))}</span>
      </p>,
    ];
  }

  private body(cell: DashboardCell, state: CellState | undefined) {
    const meta = this.loaded ?? null;
    if (cell.kind === 'text') return <p class="vk-text" data-text="">{labelOf(cell.text ?? undefined, this.locale)}</p>;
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
    return this.figure(cell, state.rows, state.previous);
  }

  private chart(cell: DashboardCell, shares: Share[]) {
    if (shares.length === 0) return <p class="vk-empty">{wordsFor(this.locale).empty}</p>;
    switch (cell.chart) {
      case 'line':
        return this.line(shares, 'line');
      case 'area':
        return this.line(shares, 'area');
      case 'pie':
        return this.pie(shares, pieSlices(shares), 'pie');
      case 'donut':
        return this.pie(shares, ringSlices(shares), 'donut');
      case 'radar':
        return this.radar(shares);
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

  private line(shares: Share[], form: 'line' | 'area') {
    const points = linePoints(shares, LINE_WIDTH - 2 * LINE_PAD, LINE_HEIGHT - 2 * LINE_PAD).map((p) => ({
      ...p,
      x: p.x + LINE_PAD,
      y: p.y + LINE_PAD,
    }));
    const path = points.map((p) => `${p.x},${p.y}`).join(' ');
    const bottom = LINE_HEIGHT - LINE_PAD;
    const area = `${points[0].x},${bottom} ${path} ${points[points.length - 1].x},${bottom}`;
    return (
      <figure class={{ 'vk-chart': true, 'vk-line': true, 'vk-area': form === 'area' }} data-chart={form}>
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

  private pie(shares: Share[], slices: Slice[], form: 'pie' | 'donut') {
    return (
      <figure class="vk-chart vk-pie" data-chart={form}>
        <svg viewBox="-1.05 -1.05 2.1 2.1" role="img" aria-label={shares.map((s) => `${s.label}: ${s.figure}`).join(', ')}>
          {slices.map((slice, i) => (
            <path class="vk-pie-slice" d={slice.d} fill-rule="evenodd" style={{ fill: shade(i, slices.length) }} data-share={String(slice.share.value)}>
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

  private radar(shares: Share[]) {
    const points = radarPoints(shares);
    const outline = points.map((p) => `${p.x},${p.y}`).join(' ');
    const rim = points.map((p) => `${p.axisX},${p.axisY}`).join(' ');
    return (
      <figure class="vk-chart vk-radar" data-chart="radar">
        <svg viewBox={`${-RADAR} ${-RADAR} ${2 * RADAR} ${2 * RADAR}`} role="img" aria-label={shares.map((s) => `${s.label}: ${s.figure}`).join(', ')}>
          <polygon class="vk-radar-rim" points={rim} />
          <polygon class="vk-radar-rim" points={points.map((p) => `${p.axisX / 2},${p.axisY / 2}`).join(' ')} />
          {points.map((p) => (
            <line class="vk-radar-axis" x1={0} y1={0} x2={p.axisX} y2={p.axisY} />
          ))}
          <polygon class="vk-radar-shape" points={outline} />
          {points.map((p) => (
            <circle class="vk-line-point" cx={p.x} cy={p.y} r={0.04} data-share={String(p.share.value)}>
              <title>{`${p.share.label}: ${p.share.figure}`}</title>
            </circle>
          ))}
        </svg>
        <ul class="vk-legend">
          {points.map((p) => (
            <li>
              <span>{p.share.label}</span>
              <span class="vk-muted">{p.share.figure}</span>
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
        {this.periodPicker()}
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
