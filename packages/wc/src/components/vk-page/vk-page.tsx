import { Component, Event, Host, Prop, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import { labelOf, type DataSource, type PageBlock, type PortalPageSpec } from '@streamline-pulse/viewkrafter-core';

/** Draws a block the page does not know, or returns nothing to leave it out. */
export type BlockRenderer = (block: PageBlock, index: number) => HTMLElement | null | undefined;

/** A page made of blocks: texts, links and record lists it draws itself, the others the host draws. */
@Component({ tag: 'vk-page' })
export class VkPage {
  @Prop() spec!: PortalPageSpec;
  @Prop() source?: DataSource;
  @Prop() locale?: string;
  /** The page title is shown. */
  @Prop() titled: boolean = true;
  @Prop() renderBlock?: BlockRenderer;

  /** A link of the page was followed: cancel it to navigate without reloading. */
  @Event({ cancelable: true }) vkNavigate!: EventEmitter<string>;

  private drawn = new Map<number, HTMLElement | null>();

  @Watch('spec')
  @Watch('renderBlock')
  forget() {
    this.drawn.clear();
  }

  private follow(event: MouseEvent, to: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (this.vkNavigate.emit(to).defaultPrevented) event.preventDefault();
  }

  private block(block: PageBlock, index: number) {
    switch (block.kind) {
      case 'text':
        return (
          <p class="vk-block-text portal-block-text" data-block="text">
            {labelOf(block.text, this.locale)}
          </p>
        );
      case 'link':
        return block.to ? (
          <p data-block="link">
            <a href={block.to} onClick={(e: MouseEvent) => this.follow(e, block.to!)}>
              {labelOf(block.label, this.locale, block.to)}
            </a>
          </p>
        ) : null;
      case 'records':
        if (block.model && this.source && !this.renderBlock) {
          return (
            <section class="vk-block slot-card" data-block="records">
              {block.label && <h2>{labelOf(block.label, this.locale)}</h2>}
              <vk-list source={this.source} model={block.model} maxColumns={5} locale={this.locale} />
            </section>
          );
        }
        return this.custom(block, index);
      default:
        return this.custom(block, index);
    }
  }

  private custom(block: PageBlock, index: number) {
    if (!this.drawn.has(index)) this.drawn.set(index, this.renderBlock?.(block, index) ?? null);
    const element = this.drawn.get(index);
    if (!element) return null;
    return (
      <div
        class="vk-block-host"
        data-vk-block={block.kind}
        ref={(el) => el && el.firstChild !== element && el.replaceChildren(element)}
      />
    );
  }

  render() {
    return (
      <Host>
        <article class="vk-page portal-page">
          {this.titled && this.spec.label && <h1>{labelOf(this.spec.label, this.locale, this.spec.route)}</h1>}
          {this.spec.blocks.map((block, i) => this.block(block, i))}
        </article>
      </Host>
    );
  }
}
