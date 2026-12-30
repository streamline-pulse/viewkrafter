// A page that brings everything together: a dashboard, a form drawn by FormKrafter, and a document
// drawn by the Rust engine. The three are blocks of one page in JSON; what the form saves, the two others show.
import type { PageSpec } from '@streamline-pulse/viewkrafter-core'
import { DocumentError, loadEngine, show, type Drawn, type Library } from '@streamline-pulse/viewkrafter-documents'
import { defineKit } from '@streamline-pulse/viewkrafter-kit'
import { addBlockKinds, addPage, createPagesHost, definePages, type PagesHost } from '@streamline-pulse/viewkrafter-pages'
import { addTemplates, Component, configure, define } from '@streamline-pulse/viewkrafter-templates'
import { Memory } from './memory.ts'
import { shop } from './shop.ts'
import counter from './shop/counter.page.json'

/** What a server does as it takes an order: its number, its day, its currency. */
class Counter extends Memory {
  override create(model: string, values: Record<string, unknown>) {
    const next = this.records[model].length + 1
    return super.create(model, { number: `CMD-${String(next).padStart(4, '0')}`, date: new Date().toISOString().slice(0, 10), currency: 'XOF', status: 'paid', ...values })
  }
}
const { models, records } = shop(57)

let library: Promise<Library> | undefined
/** The documents of the shop: the engine loads the first time one is drawn. */
const documents = () =>
  (library ??= Promise.all([loadEngine('/engine.wasm'), fetch('/documents/receipt.xml').then((r) => r.text())]).then(([engine, xml]) =>
    engine.open({ files: [{ owner: 'shop', file: 'documents/receipt.xml', xml }] }),
  ))

const WORDS = {
  en: { receipt: 'Receipt', client: 'Received from', date: 'Day', gift: 'Wrapped as a gift', amount: 'Amount' },
  fr: { receipt: 'Reçu', client: 'Reçu de', date: 'Jour', gift: 'En paquet cadeau', amount: 'Montant' },
}

/** The block `receipt`: the document of the last order. `reload` is all the page asks of it to follow. */
class Receipt extends Component {
  static override template = 'counter.Receipt'
  declare env: PagesHost
  state = this.useState({ name: '', wrong: '' })

  override mounted(): void {
    void this.reload()
  }
  async reload(): Promise<void> {
    const { document } = this.props.block as { document: string }
    try {
      const [{ items }, papers] = await Promise.all([this.env.data!.query({ source: 'shop.order', order_by: [{ field: 'id', dir: 'desc' }], limit: 1 }), documents()])
      const drawn: Drawn = await papers.draw(document, { order: items[0], words: WORDS[this.env.locale === 'fr' ? 'fr' : 'en'] }, { locale: this.env.locale })
      show(this.refs.sheet as HTMLIFrameElement, drawn)
      Object.assign(this.state, { name: drawn.filename, wrong: '' })
    } catch (e) {
      if (!(e instanceof DocumentError)) throw e
      this.state.wrong = e.message
    }
  }
}

configure({
  host: createPagesHost({
    data: new Counter(models, records),
    components: { 'fk-form-render': () => import('@streamline-pulse/formkrafter-wc/components/fk-form-render') },
  }),
})
defineKit()
definePages()
addTemplates(
  'counter',
  `<t t-name="counter.Receipt">
    <vk-alert t-if="state.wrong" tone="'danger'" text="state.wrong"/>
    <div class="sheet"><iframe t-ref="sheet" t-att-title="state.name || props.block.document"/></div>
  </t>`,
)
define('shop-receipt', Receipt)
addBlockKinds({ receipt: { tag: 'shop-receipt' } })
addPage('shop.counter', counter as unknown as PageSpec)

addTemplates('counter', `<t t-name="counter.App"><main class="alone"><vk-page name="'shop.counter'"/></main></t>`)
define('shop-app', class extends Component { static override template = 'counter.App' })
