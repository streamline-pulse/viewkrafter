// A small application: one screen, one component, and an extension that changes them.
import { addTemplates, Component, configure, createHost, define, extension, onSetAside, redraw, type SetAside } from '@streamline-pulse/viewkrafter-templates'
import { ask } from './ask.ts'
import { messages } from './messages.ts'

interface Tool {
  id: number
  name: string
  lentTo: string
  deposit: number
}

const xml = async (file: string) => (await fetch(file)).text()

// ---- What the project gives ----

const host = createHost({
  baseUrl: '/data',
  messages,
  confirm: ask,
})
configure({ host, rights: { deposits: ['tools'], broken: ['tools'] } })

// ---- The application ----

class Row extends Component {
  static override template = 'tools.Row'
  state = this.useState({ lending: false, who: '' })

  override patched(): void {
    const field = this.refs.who as HTMLInputElement | undefined
    if (field && !this.state.who) field.focus()
  }

  give(): void {
    this.trigger('lend', this.state.who.trim())
    Object.assign(this.state, { lending: false, who: '' })
  }
}

class Screen extends Component {
  static override template = 'tools.Screen'
  state = this.useState({ name: '', broken: false, aside: [] as SetAside[] })
  tools = this.useResource(() => this.env.rpc<Tool[]>('GET', '/tools'), { live: 'tools' })
  add = this.useAction(
    async () => {
      await this.env.rpc('POST', '/tools', { name: this.state.name.trim() })
      this.state.name = ''
    },
    { inline: true, reload: [this.tools] },
  )
  lend = this.useAction((tool: Tool, who: string) => this.change(tool, who), { done: () => this.t('lent') })
  back = this.useAction((tool: Tool) => this.change(tool, ''), { done: () => this.t('returned') })
  discard = this.useAction((tool: Tool) => this.env.rpc('DELETE', `/tools/${tool.id}`), {
    confirm: (tool: Tool) => ({ title: this.t('removeNamed', { name: tool.name }), text: this.t('sure'), confirm: this.t('remove'), tone: 'danger' }),
    reload: [this.tools],
  })

  stop = () => {}

  override setup(): void {
    this.state.aside = []
    this.stop = onSetAside((what) => this.state.aside.push(what))
  }

  override willUnmount(): void {
    this.stop()
  }

  async change(tool: Tool, lentTo: string): Promise<void> {
    await this.env.rpc('PUT', `/tools/${tool.id}`, { lentTo })
    // Everything that follows the topic loads again, here and in any other screen.
    host.publish('tools')
  }

  summary(): string {
    const all = this.tools.value ?? []
    return this.t('summary', { n: all.length, out: all.filter((tool) => tool.lentTo).length })
  }

  switchLanguage(): void {
    document.documentElement.lang = this.env.locale === 'fr' ? 'en' : 'fr'
    redraw()
  }

  switchTheme(): void {
    const { dataset } = document.documentElement
    const dark = dataset.vkTheme ? dataset.vkTheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    dataset.vkTheme = dark ? 'light' : 'dark'
  }

  async breakSomething(): Promise<void> {
    this.state.broken = true
    extension('broken').templates(await xml('/broken.xml'))
  }
}

addTemplates('tools', await xml('/tools.xml'))
define('tools-row', Row)

// ---- The extension: it knows the application, the application does not know it ----

const euros = (on: Component, value: number) => new Intl.NumberFormat(on.env.locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value)

const deposits = extension('deposits')
deposits.templates(await xml('/deposits.xml'))
deposits.patch('tools-row', {
  amount(value: number): string {
    return euros(this, value)
  },
})

define('tools-screen', Screen)
deposits.patch(Screen, {
  summary(): string {
    const held = (this.tools.value ?? []).filter((tool) => tool.lentTo).reduce((sum, tool) => sum + tool.deposit, 0)
    return `${super.summary()} ${this.t('held', { amount: euros(this, held) })}`
  },
})

