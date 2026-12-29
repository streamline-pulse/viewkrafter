import { validateView, type DataSource, type KanbanSpec, type ListSpec } from '@streamline-pulse/viewkrafter-core'
import '@streamline-pulse/viewkrafter-wc/components/vk-list'
import '@streamline-pulse/viewkrafter-wc/components/vk-kanban'
import '@streamline-pulse/viewkrafter-wc/components/vk-dashboard'
import '@streamline-pulse/viewkrafter-wc/components/vk-dashboard-builder'
import { meta, ordersSource, sampleOrders, statusCell, type Lang } from './orders'
import { sampleSpecs } from './specs'

/** The living part of the home page: the example to change, the two linked views, the question, the editor. */

type Kind = 'list' | 'kanban' | 'dashboard'
type View = HTMLElement & { spec?: unknown; reload?: () => Promise<void> }

const lang: Lang = document.documentElement.lang === 'fr' ? 'fr' : 'en'
const say = (en: string, fr: string) => (lang === 'fr' ? fr : en)
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const place = (name: string) => document.querySelector<HTMLElement>(`[data-view="${name}"]`)!
const specs = sampleSpecs(lang)

function show(kind: Kind | 'dashboard-builder', props: { spec: unknown; source: DataSource } & Record<string, unknown>, host: HTMLElement): View {
  const view = document.createElement(`vk-${kind}`) as View
  Object.assign(view, { locale: lang }, props)
  host.replaceChildren(view)
  return view
}

/** JSON with its short objects on one line, as one writes it by hand. */
const written = (spec: unknown) =>
  JSON.stringify(spec, null, 2).replace(/\{\s+("[^{}[\]]*?)\s+\}/g, (whole, inside: string) => {
    const line = `{ ${inside.replace(/\s*\n\s*/g, ' ')} }`
    return line.length < 58 ? line : whole
  })

/** Tabs that answer to the mouse and to the arrow keys. */
function tabs(attribute: string, choose: (value: string) => void) {
  const buttons = [...document.querySelectorAll<HTMLElement>(`[data-${attribute}]`)]
  const go = (chosen: number, focus = false) => {
    buttons.forEach((button, i) => {
      button.setAttribute('aria-selected', String(i === chosen))
      button.tabIndex = i === chosen ? 0 : -1
    })
    choose(buttons[chosen].dataset[attribute]!)
    if (focus) buttons[chosen].focus()
  }
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => go(i))
    button.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (step) go((i + step + buttons.length) % buttons.length, true)
    })
  })
  go(0)
}

// The example to change.
const field = byId<HTMLTextAreaElement>('spec')
const state = byId('state')
const texts: Record<Kind, string> = {
  list: written(specs.list),
  kanban: written(specs.kanban),
  dashboard: written(specs.dashboard),
}
const source = ordersSource()
let kind: Kind = 'list'
let view: View | undefined

function read(fresh = false) {
  const refuse = (why: string) => {
    state.className = 'state wrong'
    state.textContent = why
  }
  let spec: unknown
  try {
    spec = JSON.parse(field.value)
  } catch {
    return refuse(say('The JSON is not complete.', 'Le JSON n’est pas complet.'))
  }
  const verdict = validateView(kind, spec)
  if (!verdict.ok) return refuse(verdict.errors.slice(0, 2).map((error) => `${error.code} ${error.path}`).join(', '))
  state.className = 'state'
  state.textContent = say('The description is correct.', 'La description est correcte.')
  if (fresh || !view) {
    view = show(kind, { source, spec, movable: true, sortable: true, showTotal: true, limit: 24, renderCell: statusCell(lang) }, place('try'))
  } else {
    view.spec = spec
  }
}

let waiting: ReturnType<typeof setTimeout>
field.addEventListener('input', () => {
  texts[kind] = field.value
  clearTimeout(waiting)
  waiting = setTimeout(read, 250)
})
tabs('kind', (chosen) => {
  kind = chosen as Kind
  field.value = texts[kind]
  field.scrollTop = 0
  read(true)
})

// Two views over the same twelve orders.
const chartSpec = {
  model: 'order',
  grid: { cols: 12 },
  cells: [
    { kind: 'breakdown', field: 'status', chart: 'bar', label: { en: 'Orders by status', fr: 'Commandes par état' }, x: 0, y: 0, w: 12, h: 3 },
    {
      kind: 'breakdown',
      field: 'status',
      chart: 'table',
      measure: { agg: 'sum', field: 'amount' },
      label: { en: 'Amount by status', fr: 'Montant par état' },
      x: 0,
      y: 3,
      w: 12,
      h: 3,
    },
  ],
}
const shared = ordersSource({ rows: sampleOrders(12), onUpdate: () => void chart.reload?.() })
const chart = show('dashboard', { source: shared, spec: chartSpec }, place('chart'))
show('kanban', { source: shared, spec: specs.kanban satisfies KanbanSpec, movable: true, limit: 24 }, place('board'))

// The question the list asks.
const askingSpec: ListSpec = {
  model: 'order',
  columns: [{ field: 'number' }, { field: 'client' }, { field: 'amount', format: 'number' }],
  pagination: { size: 4 },
}
const asking = ordersSource({
  onQuery: (query) => {
    if (!query.select) byId('question').textContent = JSON.stringify(query, null, 2)
  },
})
show('list', { source: asking, spec: askingSpec, sortable: true, searchable: ['client'] }, place('asking'))

// The editor.
const builder = show('dashboard-builder', { source: ordersSource(), meta, spec: specs.dashboard }, place('builder'))
// A cell is chosen from the start, so that its settings show.
const choose = new MutationObserver(() => {
  const cells = builder.querySelectorAll<HTMLElement>('.vk-builder-cell')
  if (!cells.length) return
  choose.disconnect()
  cells[2]?.click()
})
choose.observe(builder, { childList: true, subtree: true })

// The components, brought when the page comes near them.
const parts = byId('parts')
const near = new IntersectionObserver(
  async ([seen]) => {
    if (!seen.isIntersecting) return
    near.disconnect()
    const [{ setUpGallery }, { defineSpecimen }] = await Promise.all([import('../../../packages/kit/gallery/host.ts'), import('../../../packages/kit/gallery/index.ts'), import('./kit-theme')])
    setUpGallery()
    for (const part of parts.querySelectorAll<HTMLElement>('[data-part]')) part.replaceChildren(document.createElement(defineSpecimen(part.dataset.part!, lang)))
  },
  { rootMargin: '600px' },
)
near.observe(parts)

tabs('install', (chosen) => {
  for (const panel of document.querySelectorAll<HTMLElement>('[data-panel]')) panel.hidden = panel.dataset.panel !== chosen
})

document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('starlight-theme', theme)
  } catch {
    // Without storage, the choice holds for this page only.
  }
})
