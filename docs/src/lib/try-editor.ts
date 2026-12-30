import { addTemplates, Component, configure, define } from '@streamline-pulse/viewkrafter-templates'
import { addIcons, addStatuses, defineKit, type Column } from '@streamline-pulse/viewkrafter-kit'
import { createPagesHost } from '@streamline-pulse/viewkrafter-pages'
import { defineEditor, DocumentEditor, PageEditor } from '@streamline-pulse/viewkrafter-editor'
import { Trash2 } from 'lucide'
import { messages } from '../../../packages/pages/example/messages.ts'
import { linesOf, shop } from '../../../packages/pages/example/shop.ts'
import './kit-theme'

/** The two editors, over the records of a shop that does not exist: they are in the page, and nothing is asked of anyone. */

const fr = document.documentElement.lang === 'fr'
const say = (en: string, french: string) => (fr ? french : en)

configure({
  host: createPagesHost({
    data: shop(57, 'Awa'),
    messages,
    languages: () => [{ code: 'en', native: 'English' }, { code: 'fr', native: 'Français' }],
    components: {
      'fk-form-render': async () => {
        await Promise.all([import('@streamline-pulse/formkrafter-wc/components/fk-form-render'), import('@streamline-pulse/formkrafter-wc/styles.css')])
      },
    },
  }),
})
defineKit()
defineEditor()
addIcons({ 'trash-2': Trash2 })
addStatuses({
  'shop.order:draft': { tone: 'neutral' },
  'shop.order:sent': { tone: 'info' },
  'shop.order:paid': { tone: 'success' },
  'shop.order:cancelled': { tone: 'danger' },
})

/** A template of the application, which the page of the orders names: the editor draws it as it is. */
class Lines extends Component {
  static override template = 'shop.Lines'
  lines() {
    return linesOf(Number(this.props.order)).map((line) => ({ ...line, goods: fr ? line.goods.fr : line.goods.en }))
  }
  columns(): Column[] {
    return [
      { key: 'goods', label: this.t('goods') },
      { key: 'quantity', label: this.t('quantity'), type: 'number', align: 'end' },
      { key: 'price', label: this.t('price'), type: 'number', align: 'end' },
    ]
  }
}
addTemplates('shop', '<t t-name="shop.Lines"><vk-table label="t(\'goods\')" columns="columns()" rows="lines()"/></t>')
define('shop-lines', Lines)

const files = import.meta.glob<string>(['../../../packages/pages/example/shop/*.page.json', '../../../packages/pages/example/documents/receipt.xml'], { query: '?raw', import: 'default' })

/** What a receipt is made from: nobody real. */
const ORDER = {
  seller: { name: 'La Réserve', address: '12 rue des Lilas' },
  order: { number: 'CMD-0042', client: 'Studio Nord', date: '2026-07-14', gift: true, amount: 56500, currency: 'XOF', note: say('Delivery in the morning', 'Livraison le matin') },
  lines: [
    { label: say('Lined notebook', 'Carnet ligné'), count: 12, price: 2500 },
    { label: say('Fountain pen', 'Stylo plume'), count: 4, price: 5000 },
    { label: say('Blue ink', 'Encre bleue'), count: 1, price: 6500 },
  ],
  words: { receipt: say('Receipt', 'Reçu'), client: say('Received from', 'Reçu de'), date: say('Day', 'Jour'), gift: say('Wrapped as a gift', 'En paquet cadeau'), amount: say('Amount', 'Montant') },
}
const NAMES = {
  'seller.name': say('Shop', 'Boutique'),
  'seller.address': say('Address of the shop', 'Adresse de la boutique'),
  'order.number': say('Order number', 'Numéro de commande'),
  'order.client': 'Client',
  'order.date': say('Day of the order', 'Date de la commande'),
  'order.gift': say('Is a gift', 'Est un cadeau'),
  'order.amount': 'Total',
  'order.currency': say('Currency', 'Devise'),
  'order.note': say('Note', 'Remarque'),
  lines: 'Articles',
  'lines.label': 'Article',
  'lines.count': say('Quantity', 'Quantité'),
  'lines.price': say('Price', 'Prix'),
  'words.receipt': say('Word: receipt', 'Mot : reçu'),
  'words.client': say('Word: received from', 'Mot : reçu de'),
  'words.date': say('Word: day', 'Mot : jour'),
  'words.gift': say('Word: gift', 'Mot : cadeau'),
  'words.amount': say('Word: amount', 'Mot : montant'),
}

export interface Trial {
  element: HTMLElement
  /** What it starts from. */
  first: string
  text(): string
  write(text: string): void
}

/** One of the editors, over what it starts from, or what was left of it. */
export async function compose(what: 'page' | 'document', start: string, left: string | null, keep: (text: string) => void): Promise<Trial> {
  const file = Object.keys(files).find((path) => path.endsWith(what === 'page' ? `/shop/${start}.page.json` : `/${start}.xml`))
  const first = start && file ? await files[file]() : ''
  let now = left ?? first
  let props: Record<string, unknown>
  if (what === 'page')
    props = {
      models: ['shop.order', 'shop.client', 'shop.settings'],
      pages: [
        { to: '/orders', label: { en: 'Orders', fr: 'Commandes' } },
        { to: '/orders/new', label: { en: 'New order', fr: 'Nouvelle commande' } },
        { to: '/clients', label: { en: 'Clients', fr: 'Clients' } },
      ],
      rights: ['shop.order:update', 'shop.settings:update'],
      templates: ['shop.Lines'],
    }
  else {
    const { loadEngine } = await import('@streamline-pulse/viewkrafter-documents')
    props = { engine: await loadEngine(), name: 'shop.letter', data: ORDER, names: NAMES }
  }
  const element = document.createElement((what === 'page' ? PageEditor : DocumentEditor).tag) as Component
  // Props that are the same are not given again: the text of the start may well be, once it was changed in the editor.
  let turn = 0
  const give = () => (element.props = { ...props, source: now, storeKey: `try-${what}`, turn: turn++ })
  give()
  element.addEventListener('change', (event) => {
    now = (event as CustomEvent<{ source: string }>).detail.source
    keep(now)
  })
  return {
    element,
    first,
    text: () => now,
    write(text) {
      now = text
      give()
    },
  }
}
