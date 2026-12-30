import { Component, redraw } from '@streamline-pulse/viewkrafter-templates'

/** The page at each address. Add yours here once `addPage` knows it. */
const PAGES: Record<string, string> = { '/orders': 'shop.orders', '/orders/new': 'shop.new-order' }

const moved = new EventTarget()

/** Opens a page of the application. */
export function go(to: string): void {
  history.pushState(null, '', to)
  moved.dispatchEvent(new Event('moved'))
}

/** What stands around every page: drawn by `shop.App`, in `screens/app.xml`. */
export class App extends Component {
  static override template = 'shop.App'
  state = this.useState({ path: location.pathname, visit: 0 })
  private follow = () => Object.assign(this.state, { path: location.pathname, visit: this.state.visit + 1 })

  override mounted(): void {
    moved.addEventListener('moved', this.follow)
    addEventListener('popstate', this.follow)
    if (!PAGES[location.pathname]) go('/orders')
  }

  /** Another visit draws the page from its beginning. */
  page() {
    const name = PAGES[this.state.path] ?? ''
    return { name, key: `${name} ${this.state.visit}` }
  }

  switchLanguage(): void {
    document.documentElement.lang = this.env.locale === 'fr' ? 'en' : 'fr'
    redraw()
  }
}
