import { pick } from '@streamline-pulse/viewkrafter-templates'
import { KitComponent, type Language } from '../kit.ts'

type Written = Record<string, string>

/**
 * A text of the data in the languages of the application, such as the name of a product: one field
 * per language, that of the person first. `value` is the record `{ en, fr, … }`; `change` gives the
 * new one at each key typed, `commit` once a field is left, for what saves at once. Neither has its
 * empty languages, and what a language no longer offered reads is kept.
 */
export class Texts extends KitComponent {
  static override piece = 'texts'
  static override template = 'kit.Texts'
  static override xml = `
  <t t-name="kit.Texts">
    <div class="vk-texts" role="group" t-att-aria-label="props.label" t-on-change.stop="() => commit()">
      <label t-foreach="languages()" t-as="l" t-key="l.code" class="vk-texts__row">
        <span class="vk-texts__code" t-if="languages().length > 1" t-att-title="l.native" t-esc="l.code"/>
        <textarea t-if="props.multiline" class="vk-input" t-att-rows="props.rows || 3" t-att-lang="l.code" t-att-dir="l.dir" t-att-placeholder="instead(l.code)" t-att-maxlength="props.maxlength" t-att-disabled="props.disabled" t-att-aria-label="named(l)" t-att-data-text="mark(l.code)" t-att-value="input(l.code)" t-on-input="(ev) => type(l.code, ev.target.value)"/>
        <input t-else="" class="vk-input" type="text" t-att-lang="l.code" t-att-dir="l.dir" t-att-value="input(l.code)" t-att-placeholder="instead(l.code)" t-att-maxlength="props.maxlength" t-att-disabled="props.disabled" t-att-aria-label="named(l)" t-att-data-text="mark(l.code)" t-on-input="(ev) => type(l.code, ev.target.value)"/>
      </label>
    </div>
  </t>`
  static override css = `
vk-texts { display: block; min-width: 0; }
.vk-texts { display: grid; gap: 6px; }
.vk-texts__row { display: flex; align-items: center; gap: 8px; }
.vk-texts__row:has(textarea) { align-items: flex-start; }
.vk-texts__code { flex: none; min-width: 2.25rem; padding: 3px 6px; border-radius: var(--vk-radius-sm); background: var(--vk-color-subtle); color: var(--vk-color-text); font-size: 0.75rem; font-weight: 600; text-align: center; text-transform: uppercase; }
`

  /** What is typed since the page gave its value. */
  private draft: Written | null = null
  /** Whether something was typed since the last `commit`. */
  private touched = false

  override willUpdateProps(next: Record<string, unknown>): void {
    if (JSON.stringify(next.value) !== JSON.stringify(this.props.value)) this.draft = null
  }

  private offered(): Language[] {
    const all = (this.props.languages as Language[] | undefined) ?? this.env.languages?.() ?? []
    if (all.length) return all
    // Nobody said which: that of the person, and those the text has.
    const codes = new Set([this.env.locale.split('-')[0], ...Object.keys(this.texts())])
    return Array.from(codes, (code) => ({ code, native: new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code }))
  }

  languages(): Language[] {
    const { locale } = this.env
    const all = this.offered()
    const first = all.find((l) => l.code === locale) ?? all.find((l) => l.code === locale.split('-')[0])
    return first ? [first, ...all.filter((l) => l !== first)] : all
  }

  /** What is typed; a text the data holds without its language is in the first one of the application. */
  private texts(): Written {
    if (this.draft) return this.draft
    const { value } = this.props
    if (value && typeof value === 'object') return value as Written
    const first = (this.props.languages as Language[] | undefined)?.[0] ?? this.env.languages?.()[0]
    return typeof value === 'string' && value ? { [first?.code ?? this.env.locale.split('-')[0]]: value } : {}
  }

  input(code: string): string {
    return this.texts()[code] ?? ''
  }

  /** The hint of an empty language: what is shown in its place. */
  instead(code: string): string {
    return this.languages()[0]?.code === code ? String(this.props.placeholder ?? '') : pick(code, this.texts())
  }

  named(language: Language): string {
    return this.props.label ? `${String(this.props.label)} · ${language.native}` : language.native
  }
  mark(code: string): string {
    return `${String(this.props.name ?? 'text')}:${code}`
  }

  type(code: string, text: string): void {
    const next = { ...this.texts() }
    if (text.trim()) next[code] = text
    else delete next[code]
    this.draft = next
    this.touched = true
    this.render()
    this.trigger('change', next)
  }

  commit(): void {
    if (!this.touched) return
    this.touched = false
    this.trigger('commit', this.texts())
  }
}
