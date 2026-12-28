// A small application made of the kit alone: a list, a window to add, a panel to read, two colours of its own.
import { addTemplates, Component, configure, define, redraw } from '@streamline-pulse/viewkrafter-templates'
import { addIcons, addStatuses, createKitHost, defineKit, formatMoment, type Column, type Row } from '@streamline-pulse/viewkrafter-kit'
import { Bike, Package, SunMoon, Wrench } from 'lucide'
import { messages } from './messages.ts'

interface Repair extends Row {
  id: number
  number: string
  bike: string
  owner: string
  mechanic: string
  status: 'running' | 'waiting' | 'ready'
  received: string
  finished?: string
}

configure({ host: createKitHost({ baseUrl: '/data', messages }) })
defineKit()
addIcons({ bike: Bike, package: Package, 'sun-moon': SunMoon, wrench: Wrench })
addStatuses({ 'repair:ready': { tone: 'success', icon: 'bike', label: { en: 'Ready to ride', fr: 'Prêt à rouler' } } })

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

class Page extends Component {
  static override template = 'shop.Page'
  state = this.useState({ tab: 'all', sought: '', opened: 0, bike: '', owner: '', mechanic: null as string | null })
  mechanics = ['Awa', 'Jonas', 'Mina'].map((name) => ({ value: name, label: name }))

  repairs = this.useResource(() => this.env.rpc<Repair[]>('GET', '/repairs'))
  take = this.useAction(
    async () => {
      const { bike, owner, mechanic } = this.state
      await this.env.rpc('POST', '/repairs', { bike, owner, mechanic })
      Object.assign(this.state, { bike: '', owner: '', mechanic: null })
    },
    { inline: true, reload: [this.repairs] },
  )
  finish = this.useAction(
    async (repair: Repair) => {
      await this.env.rpc('PUT', `/repairs/${repair.id}`, { status: 'ready' })
      return repair
    },
    { done: ({ bike }) => this.t('finished', { bike }), reload: [this.repairs] },
  )
  discard = this.useAction(
    async (repair: Repair) => {
      await this.env.rpc('DELETE', `/repairs/${repair.id}`)
      this.state.opened = 0
    },
    { confirm: ({ bike }) => ({ title: this.t('remove-named', { bike }), text: this.t('sure'), confirm: this.t('remove') }), reload: [this.repairs] },
  )

  private all(): Repair[] {
    return this.repairs.value ?? []
  }
  count(status: string): number {
    return this.all().filter((repair) => repair.status === status).length
  }
  opened(): Repair | undefined {
    return this.all().find((repair) => repair.id === this.state.opened)
  }

  tabs() {
    return [
      { key: 'all', label: this.t('all'), count: this.all().length },
      ...(['running', 'waiting', 'ready'] as const).map((key) => ({ key, label: this.t(key === 'running' ? 'under-way' : key), count: this.count(key) })),
    ]
  }
  shown(): Repair[] {
    const sought = plain(this.state.sought.trim())
    return this.all().filter((r) => (this.state.tab === 'all' || r.status === this.state.tab) && plain(`${r.bike} ${r.owner}`).includes(sought))
  }
  columns(): Column[] {
    return [
      { key: 'bike', label: this.t('bike'), sortable: true },
      { key: 'owner', label: this.t('owner'), sortable: true },
      { key: 'status', label: this.t('status'), type: 'status', kind: 'repair' },
      { key: 'due', label: this.t('due'), type: 'date', style: 'day-month', sortable: true },
      { key: 'price', label: this.t('price'), type: 'money', align: 'end', sortable: true },
    ]
  }
  story() {
    const { received, finished } = this.opened()!
    const at = (moment: string) => formatMoment(moment, this.env.locale)
    return [
      { title: this.t('received'), meta: at(received), icon: 'bike', tone: 'primary' },
      ...(finished ? [{ title: this.t('done'), meta: at(finished), icon: 'check', tone: 'success' }] : []),
    ]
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

addTemplates('shop', await (await fetch('/screens.xml')).text())
define('shop-page', Page)
