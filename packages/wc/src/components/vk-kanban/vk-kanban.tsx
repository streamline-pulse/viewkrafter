import { Component, Event, Host, Method, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  boardColumns,
  moveValue,
  shownValue,
  type DataSource,
  type KanbanSpec,
  type ModelMeta,
  type Row,
} from '@streamline-pulse/viewkrafter-core';
import { Latest, messageOf, metaOf } from '../../utils/load';

export interface KanbanMove {
  row: Row;
  value: string | null;
}

/** The records of a model in columns, one per value of `group_by`; a card dropped on a column takes its value. */
@Component({ tag: 'vk-kanban' })
export class VkKanban {
  @Prop() source?: DataSource;
  @Prop() meta?: ModelMeta;
  @Prop() spec!: KanbanSpec;
  /** Rows shown as they are: the data source is then not queried. */
  @Prop() rows?: Row[];
  @Prop() locale?: string;
  /** Cards can be dragged to another column. */
  @Prop() movable: boolean = true;
  @Prop() openable: boolean = false;
  @Prop() limit: number = 200;

  @State() private loaded?: ModelMeta;
  @State() private items?: Row[];
  @State() private error?: string;
  @State() private dragged?: string;

  @Event() vkOpen!: EventEmitter<Row>;
  /**
   * A card was dropped on another column. Cancel it to save the move yourself;
   * otherwise the data source's `update` saves it and the board reloads.
   */
  @Event({ cancelable: true }) vkMove!: EventEmitter<KanbanMove>;

  private latest = new Latest();

  componentWillLoad() {
    return this.reload();
  }

  @Watch('source')
  @Watch('meta')
  @Watch('spec')
  @Watch('rows')
  changed() {
    void this.reload();
  }

  @Method()
  async reload(): Promise<void> {
    await this.latest.run(
      async () => {
        const meta = await metaOf(this.meta, this.source, this.spec?.model);
        if (this.rows || !this.source || !this.spec) return { meta, items: this.rows ?? [] };
        const result = await this.source.query({ source: this.spec.model, limit: this.limit });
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

  private canMove(): boolean {
    return this.movable && this.loaded?.permissions?.update !== false;
  }

  private async drop(column: string) {
    const row = this.items?.find((r) => String(r.id) === this.dragged);
    this.dragged = undefined;
    if (!row) return;
    const value = moveValue(this.spec, row, column);
    if (value === undefined) return;
    const event = this.vkMove.emit({ row, value });
    if (event.defaultPrevented || !this.source?.update) return;
    try {
      await this.source.update(this.spec.model, row.id, { [this.spec.group_by]: value });
      await this.reload();
    } catch (error) {
      this.error = messageOf(error);
    }
  }

  render() {
    if (!this.loaded || !this.items) return <Host>{this.error && <p class="vk-error" role="alert">{this.error}</p>}</Host>;
    const meta = this.loaded;
    const movable = this.canMove();
    return (
      <Host>
        {this.error && <p class="vk-error error-banner" role="alert">{this.error}</p>}
        <div class="vk-kanban kanban" data-kanban={this.spec.group_by}>
          {boardColumns(meta, this.spec, this.items, this.locale).map((column) => (
            <section
              class="vk-kanban-column kanban-column"
              data-column={column.value}
              aria-label={column.label}
              onDragOver={movable ? (e: DragEvent) => e.preventDefault() : undefined}
              onDrop={movable ? () => this.drop(column.value) : undefined}
            >
              <h3>
                {column.label} <span class="vk-badge badge">{column.rows.length}</span>
              </h3>
              {column.rows.map((row) => (
                <article
                  class="vk-card kanban-card"
                  data-card={String(row.id)}
                  draggable={movable}
                  tabindex={this.openable ? 0 : undefined}
                  onDragStart={() => (this.dragged = String(row.id))}
                  onClick={this.openable ? () => this.vkOpen.emit(row) : undefined}
                  onKeyDown={
                    this.openable
                      ? (e: KeyboardEvent) => {
                          if (e.key === 'Enter') this.vkOpen.emit(row);
                        }
                      : undefined
                  }
                >
                  <strong>{shownValue(meta, row, this.spec.card.title, this.locale)}</strong>
                  {this.spec.card.subtitle && (
                    <div class="vk-muted muted">{shownValue(meta, row, this.spec.card.subtitle, this.locale)}</div>
                  )}
                </article>
              ))}
            </section>
          ))}
        </div>
      </Host>
    );
  }
}
