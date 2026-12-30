import { Component, Element, Event, Host, Prop, State, Watch, h } from '@stencil/core';
import type { EventEmitter } from '@stencil/core';
import {
  formData,
  formSpecOf,
  recordOf,
  wordsFor,
  type DataSource,
  type FormSpec,
  type ModelMeta,
  type Row,
} from '@streamline-pulse/viewkrafter-core';
import { messageOf, metaOf } from '../../utils/load';

interface RenderedForm extends HTMLElement {
  spec: unknown;
  data: Row;
  locale?: string;
  showSubmit: boolean;
  submitLabel?: string;
  readOnly: boolean;
}

/**
 * The record form of a model, drawn by FormKrafter: the page loads the
 * `<fk-form-render>` element, ViewKrafter only hands it the spec it builds.
 */
@Component({ tag: 'vk-form' })
export class VkForm {
  @Element() host!: HTMLElement;

  @Prop() source?: DataSource;
  @Prop() model?: string;
  @Prop() meta?: ModelMeta;
  @Prop() spec?: FormSpec | null;
  /** The record being edited; none for a new one. */
  @Prop() record?: Row | null;
  @Prop() locale?: string;
  @Prop() submitLabel?: string;
  @Prop() cancelable: boolean = false;
  @Prop() readOnly: boolean = false;
  /** An error to show above the form, a refusal of the server for instance. */
  @Prop() error?: string;
  /** The tag of the FormKrafter renderer. */
  @Prop() renderer: string = 'fk-form-render';

  @State() private loaded?: ModelMeta;
  @State() private failure?: string;

  /** The record to save, with the shown fields only, their values typed. */
  @Event() vkSubmit!: EventEmitter<Row>;
  @Event() vkCancel!: EventEmitter<void>;

  private holder?: HTMLDivElement;
  private form?: RenderedForm;

  async componentWillLoad() {
    await this.load();
  }

  @Watch('source')
  @Watch('model')
  @Watch('meta')
  async reloadMeta() {
    await this.load();
  }

  @Watch('spec')
  @Watch('record')
  @Watch('locale')
  @Watch('submitLabel')
  @Watch('readOnly')
  refresh() {
    this.fill();
  }

  private async load() {
    try {
      this.loaded = await metaOf(this.meta, this.source, this.model ?? this.spec?.model);
      this.failure = undefined;
    } catch (error) {
      this.failure = messageOf(error);
    }
  }

  componentDidRender() {
    void this.mount();
  }

  private async mount() {
    if (!this.holder || !this.loaded) return;
    if (!this.form || this.form.tagName.toLowerCase() !== this.renderer) {
      const { renderer } = this;
      // Given to an element its code does not know yet, `readOnly` and `showSubmit` are lost as it starts.
      if (!customElements.get(renderer)) {
        await customElements.whenDefined(renderer);
        // Another drawing did it, asks for another renderer, or the view is gone.
        if (renderer !== this.renderer || !this.holder || this.form?.tagName.toLowerCase() === renderer) return;
      }
      const form = document.createElement(renderer) as RenderedForm;
      form.addEventListener('formSubmit', (event) => {
        event.stopPropagation();
        const detail = (event as CustomEvent<{ data?: Row; isValid?: boolean }>).detail ?? {};
        if (detail.isValid === false || !this.loaded) return;
        this.vkSubmit.emit(recordOf(this.loaded, detail.data ?? {}, this.spec));
      });
      this.form = form;
      this.fill();
    }
    if (this.form.parentElement !== this.holder) this.holder.replaceChildren(this.form);
  }

  private fill() {
    if (!this.form || !this.loaded) return;
    this.form.spec = formSpecOf(this.loaded, this.spec, this.locale);
    this.form.data = formData(this.loaded, this.record);
    this.form.locale = this.locale;
    this.form.showSubmit = !this.readOnly;
    this.form.submitLabel = this.submitLabel ?? wordsFor(this.locale).save;
    this.form.readOnly = this.readOnly;
  }

  render() {
    const error = this.error ?? this.failure;
    return (
      <Host>
        {error && (
          <p class="vk-error error-banner" role="alert">
            {error}
          </p>
        )}
        <div class="vk-form-body" ref={(el) => (this.holder = el)} />
        {this.cancelable && (
          <div class="vk-actions actions">
            <button type="button" onClick={() => this.vkCancel.emit()}>
              {wordsFor(this.locale).cancel}
            </button>
          </div>
        )}
      </Host>
    );
  }
}
