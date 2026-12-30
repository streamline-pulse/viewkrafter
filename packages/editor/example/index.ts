// The editor over the pages of the shop, whose records live in the page. Nothing is sent anywhere.
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { addIcons, addStatuses, defineKit, pieces as kit, stylesOf } from '@streamline-pulse/viewkrafter-kit'
import { createPagesHost } from '@streamline-pulse/viewkrafter-pages'
import { loadEngine } from '@streamline-pulse/viewkrafter-documents'
import { defineEditor, DocumentEditor, PageEditor, pieces as parts } from '../lib/index.ts'
import { Trash2 } from 'lucide'
import { shop } from '../../pages/example/shop.ts'

const asked = new URLSearchParams(location.search)
const language = asked.get('lang')
if (language) document.documentElement.lang = language
const theme = asked.get('theme')
if (theme) document.documentElement.dataset.vkTheme = theme

const LANGUAGES = [{ code: 'en', native: 'English' }, { code: 'fr', native: 'Français' }]
configure({ host: createPagesHost({ data: shop(57, 'Awa'), languages: () => LANGUAGES }) })
defineKit()
defineEditor()
addIcons({ 'trash-2': Trash2 })
addStatuses({ 'shop.order:draft': { tone: 'neutral' }, 'shop.order:sent': { tone: 'info' }, 'shop.order:paid': { tone: 'success' }, 'shop.order:cancelled': { tone: 'danger' } })

/** An invoice as its data has it: nobody real. */
const INVOICE = {
  seller: { name: 'La Réserve', address: '12 rue des Lilas' },
  order: { number: 'CMD-0042', client: 'Studio Nord', date: '2026-07-14', gift: true, amount: 56500, currency: 'XOF', note: 'Livraison le matin' },
  lines: [{ label: 'Carnet ligné', count: 12, price: 2500 }, { label: 'Stylo plume', count: 4, price: 5000 }, { label: 'Encre bleue', count: 1, price: 6500 }],
  words: { receipt: 'Reçu', client: 'Reçu de', date: 'Jour', gift: 'En paquet cadeau', amount: 'Montant' },
}
/** Alone in the page, or in a shadow root, as a widget is: `&shadow`. */
function place(editor: HTMLElement): void {
  if (!asked.has('shadow')) return document.body.append(editor)
  const host = document.createElement('div')
  host.id = 'host'
  host.style.height = '100%'
  document.body.append(host)
  // The styles of the page stay out of it: it has its own.
  const styles = document.createElement('style')
  styles.textContent = stylesOf([...kit, ...parts])
  host.attachShadow({ mode: 'open' }).append(styles, editor)
}
const sheet = asked.get('document')
if (sheet !== null) {
  const editor = document.createElement(DocumentEditor.tag) as DocumentEditor
  editor.props = {
    engine: await loadEngine('/engine.wasm'),
    source: sheet ? await (await fetch(`/documents/${sheet}.xml`)).text() : '',
    name: 'shop.letter',
    ...(asked.has('bare') ? {} : { data: INVOICE }),
    names: Object.fromEntries(Object.entries({
      'seller.name': ['Shop', 'Boutique'], 'seller.address': ['Address of the shop', 'Adresse de la boutique'], 'order.number': ['Order number', 'Numéro de commande'], 'order.client': ['Client', 'Client'],
      'order.date': ['Day of the order', 'Date de la commande'], 'order.gift': ['Is a gift', 'Est un cadeau'], 'order.amount': ['Total', 'Total'], 'order.currency': ['Currency', 'Devise'], 'order.note': ['Note', 'Remarque'],
      lines: ['Articles', 'Articles'], 'lines.label': ['Article', 'Article'], 'lines.count': ['Quantity', 'Quantité'], 'lines.price': ['Price', 'Prix'],
    }).map(([name, [en, fr]]) => [name, { en, fr }])),
    savable: true,
  }
  place(editor)
  Object.assign(window, { editor })
} else await pages()

async function pages() {
  const page = asked.get('page') ?? 'orders'
  const editor = document.createElement(PageEditor.tag) as PageEditor
  editor.props = {
    source: page === 'none' ? '' : await (await fetch(`/pages/${page}.page.json`)).text(),
    models: ['shop.order', 'shop.client', 'shop.settings'],
    pages: [{ to: '/orders', label: { en: 'Orders', fr: 'Commandes' } }, { to: '/orders/new', label: { en: 'New order', fr: 'Nouvelle commande' } }, { to: '/clients', label: { en: 'Clients', fr: 'Clients' } }],
    rights: ['shop.order:update', 'shop.settings:update'],
    savable: true,
  }
  document.body.append(editor)
  Object.assign(window, { editor })
}
