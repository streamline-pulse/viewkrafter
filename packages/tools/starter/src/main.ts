// Where the application starts: its records, its pages, its screens and its documents come together.
import type { PageSpec } from '@streamline-pulse/viewkrafter-core'
import { loadEngine } from '@streamline-pulse/viewkrafter-documents'
import { documentBlock } from '@streamline-pulse/viewkrafter-documents/block'
import engineUrl from '@streamline-pulse/viewkrafter-documents/engine.wasm?url'
import { addStatuses, defineKit } from '@streamline-pulse/viewkrafter-kit'
import { addBlockKinds, addPage, createPagesHost, definePages } from '@streamline-pulse/viewkrafter-pages'
import { addTemplates, configure, define } from '@streamline-pulse/viewkrafter-templates'
import '@streamline-pulse/viewkrafter-wc/styles.css'
import { App, go } from './app.ts'
import { data } from './data.ts'
import receipt from './documents/receipt.xml?raw'
import { messages } from './messages.ts'
import newOrder from './pages/new-order.page.json'
import orders from './pages/orders.page.json'
import screens from './screens/app.xml?raw'
import './style.css'

document.documentElement.lang = navigator.language.startsWith('fr') ? 'fr' : 'en'

// What the pages ask of the application: its records, its texts, and how another page opens.
configure({ host: createPagesHost({ data, messages, navigate: go }) })
defineKit()
definePages()
addStatuses({
  'shop.order:draft': { tone: 'neutral' },
  'shop.order:sent': { tone: 'info' },
  'shop.order:paid': { tone: 'success' },
})

// The block `document` of the pages. A server draws the same templates, and makes the PDF of them.
addBlockKinds({
  document: documentBlock({
    library: async () => (await loadEngine(engineUrl)).open({ files: [{ owner: 'shop', file: 'receipt.xml', xml: receipt }] }),
  }),
})

for (const page of [orders, newOrder] as unknown as (PageSpec & { name: string })[]) addPage(page.name, page)
addTemplates('shop', screens)
define('shop-app', App)
