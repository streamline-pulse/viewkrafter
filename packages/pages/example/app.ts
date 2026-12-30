// A small application made of pages: most are written in JSON, one is a template, and another part,
// the gifts, changes two of them. Its records live in the page: nothing is sent anywhere.
import type { PageChange, PageSpec } from '@streamline-pulse/viewkrafter-core'
import { addIcons, addStatuses, defineKit, type Column } from '@streamline-pulse/viewkrafter-kit'
import { addPage, changePage, createPagesHost, definePages } from '@streamline-pulse/viewkrafter-pages'
import { addTemplates, Component, configure, define, redraw } from '@streamline-pulse/viewkrafter-templates'
import { setRights } from '@streamline-pulse/viewkrafter-templates/store'
import { Pencil, SunMoon, Trash2 } from 'lucide'
import figuresWithGifts from './gifts/figures.changes.json'
import ordersWithGifts from './gifts/orders.changes.json'
import { messages } from './messages.ts'
import { linesOf, shop } from './shop.ts'
import board from './shop/board.page.json'
import figures from './shop/figures.page.json'
import newOrder from './shop/new-order.page.json'
import orders from './shop/orders.page.json'
import settings from './shop/settings.page.json'

const pages = [orders, newOrder, board, figures, settings] as unknown as (PageSpec & { name: string; route: string })[]
const MENU = ['/orders', '/board', '/clients', '/figures', '/settings']

/** The person looks, and changes nothing: what the host says, every page and every view follows. */
let reads = false
const changes = /:(create|update|delete)$/

configure({
  host: createPagesHost({
    data: shop(57, 'Awa'),
    messages,
    can: (right) => !(reads && changes.test(right)),
    navigate: (to) => go(to),
  }),
})
// The pages bring the components they are made of; the templates of the shop use others.
defineKit()
definePages()
addIcons({ pencil: Pencil, 'sun-moon': SunMoon, 'trash-2': Trash2 })
addStatuses({
  'shop.order:draft': { tone: 'neutral' },
  'shop.order:sent': { tone: 'info' },
  'shop.order:paid': { tone: 'success' },
  'shop.order:cancelled': { tone: 'danger' },
})
// As `viewkrafter.json` says it, for the check.
setRights({ gifts: ['shop'] })
for (const page of pages) addPage(page.name, page)
for (const { page, changes } of [ordersWithGifts, figuresWithGifts]) changePage('gifts', page, changes as PageChange[])

const moved = new EventTarget()
function go(to: string): void {
  history.pushState(null, '', to)
  moved.dispatchEvent(new Event('moved'))
}

class App extends Component {
  static override template = 'shop.App'
  state = this.useState({ path: location.pathname, visit: 0, reads: false })
  private follows = () => Object.assign(this.state, { path: location.pathname, visit: this.state.visit + 1 })

  override mounted(): void {
    moved.addEventListener('moved', this.follows)
    window.addEventListener('popstate', this.follows)
    if (location.pathname === '/') go('/orders')
  }

  /** The page of the address, and what names it: another address draws another page from its beginning. */
  page() {
    const { path, visit, reads } = this.state
    const known = pages.find((page) => page.route === path)
    const name = path === '/clients' ? 'shop.clients' : (known?.name ?? '')
    return { name, params: {}, key: `${name} ${visit} ${reads}` }
  }
  places() {
    return MENU.map((to) => ({ to, label: this.t(to), here: this.state.path.startsWith(to) }))
  }
  follow(event: MouseEvent, to: string): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    go(to)
  }
  read(only: boolean): void {
    reads = only
    this.state.reads = only
  }
  switchLanguage(): void {
    document.documentElement.lang = this.env.locale === 'fr' ? 'en' : 'fr'
    redraw()
  }
  switchTheme(): void {
    const { dataset } = document.documentElement
    const dark = dataset.vkTheme === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : dataset.vkTheme === 'dark'
    dataset.vkTheme = dark ? 'light' : 'dark'
  }
}

class Clients extends Component {
  static override template = 'shop.Clients'
  spec = { model: 'shop.client', columns: [{ field: 'name' }, { field: 'email' }], default_order: [{ field: 'name', dir: 'asc' }] }
  ordersOf(client: string) {
    return { model: 'shop.order', columns: [{ field: 'number' }, { field: 'status' }, { field: 'amount' }], filters: [{ field: 'client', operator: 'eq', value: client }], pagination: { size: 10 } }
  }
}

class Lines extends Component {
  static override template = 'shop.Lines'
  lines() {
    return linesOf(Number(this.props.order)).map((line) => ({ ...line, goods: this.env.locale === 'fr' ? line.goods.fr : line.goods.en }))
  }
  columns(): Column[] {
    return [
      { key: 'goods', label: this.t('goods') },
      { key: 'quantity', label: this.t('quantity'), type: 'number', align: 'end' },
      { key: 'price', label: this.t('price'), type: 'number', align: 'end' },
    ]
  }
}

addTemplates('shop', await (await fetch('/shop/screens.xml')).text())
define('shop-lines', Lines)
define('shop-clients', Clients)
define('shop-app', App)
