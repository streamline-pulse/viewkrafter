import { Component, Event, Host, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  columnsOf,
  formatValue,
  listQuery,
  wordsFor,
  type Column,
  type DataSource,
  type ListSpec,
  type ModelMeta,
  type QueryFilter,
  type Row,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

/** A table of records: the given rows, or a page the data source returns. */
@Component({ tag: 'vk-list' })
export class VkList {
  /** Where the rows and the model come from; not needed when `rows` and `meta` are given. */
  @Prop() source?: DataSource;
  @Prop() model?: string;
  @Prop() meta?: ModelMeta;
  @Prop() spec?: ListSpec | null;
  /** Rows shown as they are: the data source is then not queried. */
  @Prop() rows?: Row[];
  /** Filters added to the spec's, from a search box of the host for instance. */
  @Prop() filters?: QueryFilter[];
  @Prop() maxColumns?: number;
  @Prop() locale?: string;
  /** Rows can be opened: they react to a click and to Enter. */
  @Prop() openable: boolean = false;

  @State() private loaded?: ModelMeta;
  @State() private items?: Row[];
  @State() private page = 0;
  @State() private error?: string;

  @Event() vkOpen!: EventEmitter<Row>;

  private latest = new Latest();

  componentWillLoad() {
    return this.reload();
  }

  @Watch('source')
  @Watch('model')
  @Watch('meta')
  @Watch('spec')
  @Watch('filters')
  @Watch('rows')
  changed() {
    this.page = 0;
    void this.reload();
  }

  /** Queries the current page again. */
  @Method()
  async reload(): Promise<void> {
    const model = this.model ?? this.spec?.model ?? this.meta?.model;
    await this.latest.run(
      async () => {
        const meta = await metaOf(this.meta, this.source, model);
        if (this.rows || !this.source || !meta) return { meta, items: this.rows ?? [] };
        const result = await this.source.query(listQuery(meta.model, this.spec, { page: this.page, filters: this.filters }));
        return { meta, items: result.items };
      },
      ({ meta, items }) => {
        this.loaded = meta;
        this.items = items;
        this.error = undefined;
      },
      (error) => (this.error = messageOf(error)),
    );
  }

  private columns(): Column[] {
    if (!this.loaded) return [];
    const columns = columnsOf(this.loaded, this.spec, this.locale);
    return this.maxColumns ? columns.slice(0, this.maxColumns) : columns;
  }

  private turn(page: number) {
    this.page = page;
    void this.reload();
  }

  render() {
    const words = wordsFor(this.locale);
    if (this.error) return <Host><p class="vk-error" role="alert">{this.error}</p></Host>;
    if (!this.items) return <Host><p class="vk-muted" aria-busy="true">{words.loading}</p></Host>;
    const columns = this.columns();
    const size = this.spec?.pagination?.size ?? 50;
    const paged = !this.rows && Boolean(this.source) && (this.page > 0 || this.items.length >= size);
    return (
      <Host>
        {this.items.length === 0 ? (
          <p class="vk-empty empty-state">{words.empty}</p>
        ) : (
          <table class={{ 'vk-table': true, records: true, clickable: this.openable }}>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th scope="col">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {this.items.map((row) => (
                <tr
                  data-row={String(row.id ?? '')}
                  tabindex={this.openable ? 0 : undefined}
                  onClick={this.openable ? () => this.vkOpen.emit(row) : undefined}
                  onKeyDown={
                    this.openable
                      ? (e: KeyboardEvent) => {
                          if (e.key === 'Enter') this.vkOpen.emit(row);
                        }
                      : undefined
                  }
                >
                  {columns.map((c) => (
                    <td data-field={c.field}>{formatValue(row[c.field], c.format, this.locale)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {paged && (
          <nav class="vk-pager">
            <button type="button" disabled={this.page === 0} onClick={() => this.turn(this.page - 1)}>
              {words.previous}
            </button>
            <span class="vk-muted">{this.page + 1}</span>
            <button type="button" disabled={this.items.length < size} onClick={() => this.turn(this.page + 1)}>
              {words.next}
            </button>
          </nav>
        )}
      </Host>
    );
  }
}
