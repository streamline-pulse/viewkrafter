import type { ModelMeta, PageFact, Row } from '@streamline-pulse/viewkrafter-core'
import { Status } from '@streamline-pulse/viewkrafter-kit'
import { PagePart, valueAt } from '../base.ts'

/** What is known of a record: names and values, as many side by side as there is room for. */
export class Facts extends PagePart {
  static override piece = 'facts'
  static override template = 'pages.Facts'
  static override uses = [Status]
  static override xml = `
  <t t-name="pages.Facts">
    <dl class="vk-facts">
      <div t-foreach="known()" t-as="fact" t-key="fact.field" t-att-data-fact="fact.field">
        <dt t-esc="fact.label"/>
        <dd><vk-status t-if="fact.format === 'status' &amp;&amp; fact.value" value="fact.value" kind="fact.kind" label="fact.named"/><t t-else="" t-out="fact.text"/></dd>
      </div>
      <t t-slot="default"/>
    </dl>
  </t>`
  static override css = `
vk-facts { display: block; min-width: 0; }
.vk-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 12rem), 1fr)); gap: 14px 24px; margin: 0; }
.vk-facts > div { min-width: 0; }
.vk-facts dt { font-size: var(--vk-font-size-sm); color: var(--vk-color-muted); }
.vk-facts dd { margin: 2px 0 0; font-size: var(--vk-font-size); font-weight: 500; line-height: 1.45; color: var(--vk-color-text); overflow-wrap: anywhere; }
`

  known(): Record<string, unknown>[] {
    const record = this.props.record as Row | undefined
    const model = this.props.model as ModelMeta | undefined
    return this.seen(this.props.facts as PageFact[] | undefined, { record })
      .filter((fact) => !model?.fields.find((f) => f.name === fact.field)?.sensitive)
      .map((fact) => {
        const field = model?.fields.find((f) => f.name === fact.field)
        const value = valueAt(record, fact.field)
        const format = fact.format ?? (field?.type === 'status' ? 'status' : undefined)
        return { field: fact.field, format, value, kind: model?.model, named: this.choice(value, field), label: this.labelled(fact.label, field, fact.field), text: format === 'status' ? '' : this.written(value, field, format, record) }
      })
  }
}
