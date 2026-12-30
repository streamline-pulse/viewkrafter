// A page that brings everything together: a dashboard, a form drawn by FormKrafter, and a document
// drawn by the Rust engine. The three are blocks of one page in JSON; what the form saves, the two others show.
import type { PageSpec } from '@streamline-pulse/viewkrafter-core'
import { loadEngine } from '@streamline-pulse/viewkrafter-documents'
import { documentBlock } from '@streamline-pulse/viewkrafter-documents/block'
import { defineKit } from '@streamline-pulse/viewkrafter-kit'
import { addBlockKinds, addPage, createPagesHost, definePages } from '@streamline-pulse/viewkrafter-pages'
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

const data = new Counter(models, records)

/** The documents of the shop: the engine loads the first time one is drawn. */
async function documents() {
  const [engine, xml] = await Promise.all([loadEngine('/engine.wasm'), fetch('/documents/receipt.xml').then((r) => r.text())])
  return engine.open({ files: [{ owner: 'shop', file: 'documents/receipt.xml', xml }] })
}

const WORDS = {
  en: { receipt: 'Receipt', client: 'Received from', date: 'Day', gift: 'Wrapped as a gift', amount: 'Amount' },
  fr: { receipt: 'Reçu', client: 'Reçu de', date: 'Jour', gift: 'En paquet cadeau', amount: 'Montant' },
}

configure({
  host: createPagesHost({
    data,
    components: { 'fk-form-render': () => import('@streamline-pulse/formkrafter-wc/components/fk-form-render') },
  }),
})
defineKit()
definePages()
addBlockKinds({
  document: documentBlock({
    library: documents,
    // The receipt of the last order.
    data: async ({ locale }) => {
      const { items } = await data.query({ source: 'shop.order', order_by: [{ field: 'id', dir: 'desc' }], limit: 1 })
      return { order: items[0], words: WORDS[locale.startsWith('fr') ? 'fr' : 'en'] }
    },
  }),
})
addPage('shop.counter', counter as unknown as PageSpec)

addTemplates('counter', `<t t-name="counter.App"><main class="alone"><vk-page name="'shop.counter'"/></main></t>`)
define('shop-app', class extends Component { static override template = 'counter.App' })
