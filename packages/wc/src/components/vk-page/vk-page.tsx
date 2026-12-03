import { Component, Event, Host, Prop, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import { labelOf, type DataSource, type PageBlock, type PortalPageSpec } from '@streamline-pulse/viewkrafter-core';

/**
 * Draws a block in the host: an element to show it, `null` to leave it out,
 * `undefined` to let the page draw it when it knows its kind.
 */
export type BlockRenderer = (block: PageBlock, index: number) => HTMLElement | null | undefined;

/**
 * A page made of blocks: texts, links, record lists and custom elements it draws
 * itself, the others the host draws. A host may draw an `element` block its own way.
 */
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

  private drawn = new Map<number, HTMLElement | null | undefined>();

  @Watch('spec')
  @Watch('renderBlock')
  forget() {
    this.drawn.clear();
  }

  private follow(event: MouseEvent, to: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (this.vkNavigate.emit(to).defaultPrevented) event.preventDefault();
  }

  /** An `element` block the host leaves to the page: the custom element, given its props as properties. */
  private element(block: PageBlock): HTMLElement | null {
    if (!block.tag || !/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/.test(block.tag)) return null;
    const element = document.createElement(block.tag);
    Object.assign(element, block.props ?? {});
    return element;
  }

  private block(block: PageBlock, index: number) {
    if (!this.drawn.has(index)) {
      const drawn = this.renderBlock?.(block, index);
      this.drawn.set(index, drawn === undefined && block.kind === 'element' ? this.element(block) : drawn);
    }
    const drawn = this.drawn.get(index);
    if (drawn === null) return null;
    if (drawn) {
      return (
        <div
          class="vk-block-host"
          data-vk-block={block.kind}
          ref={(el) => el && el.firstChild !== drawn && el.replaceChildren(drawn)}
        />
      );
    }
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
        return block.model && this.source ? (
          <section class="vk-block slot-card" data-block="records">
            {block.label && <h2>{labelOf(block.label, this.locale)}</h2>}
            <vk-list source={this.source} model={block.model} maxColumns={5} locale={this.locale} />
          </section>
        ) : null;
      default:
        return null;
    }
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
