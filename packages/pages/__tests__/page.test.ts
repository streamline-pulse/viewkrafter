import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { addTemplates, Component, define } from '@streamline-pulse/viewkrafter-templates'
import { onSetAside, setRights } from '@streamline-pulse/viewkrafter-templates/store'
import { changedPage, type PageSpec } from '@streamline-pulse/viewkrafter-core'
import { addBlockKinds, addPage, changePage, checkPage, resetPages } from '../lib/index.ts'
import { all, begin, click, find, gone, later, listed, said, show, type, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  resetPages()
  shop = begin()
})
afterEach(() => setRights({}))

const L = (en: string, fr = en) => ({ en, fr })
const list = { kind: 'list' as const, key: 'orders', spec: { model: 'shop.order', columns: [{ field: 'number' }, { field: 'client' }], pagination: { size: 5 } } }
const page = (blocks: PageSpec['blocks'], more: Partial<PageSpec> = {}): PageSpec => ({ v: 1, name: 'shop.home', route: '/home', label: L('Home', 'Accueil'), blocks, ...more })

describe('a page written in JSON', () => {
  test('an editor changes one thing and loses nothing, not even what it does not know', async () => {
    for (const name of ['orders', 'new-order', 'board', 'figures', 'settings']) {
      const spec = await Bun.file(`${import.meta.dir}/../example/shop/${name}.page.json`).json()
      Object.assign(spec, { later: { from: 'a newer version' } })
      const [block] = spec.blocks
      block.note = 'mine'
      const before = JSON.stringify(spec)
      const there = changedPage(spec, [{ set: 'block', key: block.key, value: { needs: 'another' } }])
      expect(JSON.stringify(there)).not.toBe(before)
      const back = changedPage(there, [{ set: 'block', key: block.key, value: { needs: block.needs ?? null } }])
      expect([name, JSON.stringify(back), JSON.stringify(spec)]).toEqual([name, before, before])
    }
  })

  test('texts, links, cards, columns, tabs and zones; rights and conditions', async () => {
    const spec = page([
      { kind: 'text', key: 'hello', text: L('Hello', 'Bonjour') },
      { kind: 'link', to: '/orders/{id}', label: L('The order') },
      { kind: 'text', text: L('For the boss'), needs: 'boss' },
      { kind: 'text', text: L('For order 8'), when: "params.id === '8'" },
      { kind: 'columns', blocks: [{ kind: 'card', label: L('One'), blocks: [{ kind: 'text', text: L('In one') }] }, { kind: 'zone', key: 'more' }] },
      { kind: 'tabs', tabs: [{ key: 'a', label: L('A'), blocks: [{ kind: 'text', text: L('In A') }] }, { key: 'b', label: L('B'), count: '1 + 1', blocks: [{ kind: 'text', text: L('In B') }] }] },
    ])
    expect(checkPage(spec)).toEqual({ ok: true })
    shop = begin({ can: (right) => right !== 'boss' })
    const at = await show(`<vk-page page="state.spec" params="{ id: 7 }"/>`, { spec })
    expect(words(find(at, 'h1'))).toBe('Home')
    expect(all(at, '.vk-block__text').map(words)).toEqual(['Hello', 'In one', 'In A'])
    await click(find(at, '.vk-block__link'))
    expect(gone).toEqual(['/orders/7'])
    await click(all(at, '[role=tab]')[1])
    expect(all(at, '.vk-block__text').map(words)).toEqual(['Hello', 'In one', 'In B'])
  })

  test('a list, a board, a dashboard and a form, with the records of the host', async () => {
    if (!customElements.get('fk-form-render')) customElements.define('fk-form-render', class extends HTMLElement {})
    const spec = page([
      list,
      { kind: 'kanban', spec: { model: 'shop.order', group_by: 'status', card: { title: 'number' } }, to: '/orders/{id}' },
      { kind: 'dashboard', spec: { model: 'shop.order', cells: [{ kind: 'count', label: L('Orders'), x: 0, y: 0, w: 3, h: 1 }] } as never },
      { kind: 'form', key: 'edit', spec: { model: 'shop.order', layout: [{ field: 'client' }] }, of: 'params.id', to: '/orders' },
    ])
    expect(checkPage(spec)).toEqual({ ok: true })
    const at = await show(`<vk-page page="state.spec" params="{ id: 3 }"/>`, { spec })
    await listed(at)
    await until(at, 'vk-kanban .vk-card, vk-kanban [data-value]')
    await until(at, 'fk-form-render')
    await later(80)
    expect(all(at, 'vk-list tbody tr')).toHaveLength(5)
    expect(words(find(at, 'vk-dashboard'))).toContain('57')
    expect((find(at, 'vk-form') as unknown as { record: { number: string } }).record.number).toBe('CMD-0003')
    find(at, 'vk-form').dispatchEvent(new CustomEvent('vkSubmit', { detail: { client: 'Changed' }, bubbles: true }))
    await later(20)
    expect(shop.data.records['shop.order'][2].client).toBe('Changed')
    expect(said).toEqual(['Saved'])
    expect(gone).toEqual(['/orders'])
  })

  test('a list alone fills the page and scrolls inside', async () => {
    const at = await show(`<vk-page page="state.spec"/>`, { spec: page([list], { label: null }) })
    await listed(at)
    expect(find(at, '.vk-page').dataset.whole).toBe('')
  })

  test('a template it names, given what the page knows; the component of the application when there is one', async () => {
    addTemplates('shop', `<templates><t t-name="shop.Summary"><p class="sum"><t t-esc="props.title"/>: <t t-esc="props.total"/> <t t-esc="params.id"/></p></t><t t-name="shop.Own"><b t-esc="twice()"/></t></templates>`)
    class Own extends Component {
      static override template = 'shop.Own'
      twice() {
        return Number(this.props.n) * 2
      }
    }
    if (!customElements.get('shop-own')) define('shop-own', Own)
    const spec = page([
      { kind: 'template', template: 'shop.Summary', props: { title: 'Total' }, bind: { total: 'params.id * 10' } },
      { kind: 'template', template: 'shop.Own', props: { n: 21 } },
      { kind: 'element', tag: 'x-figure', props: { label: 'Speed' }, bind: { value: 'params.id + 1' } },
    ])
    const at = await show(`<vk-page page="state.spec" params="{ id: 4 }"/>`, { spec })
    expect(words(find(at, '.sum'))).toBe('Total : 40 4')
    expect(words(find(at, 'b'))).toBe('42')
    expect(find(at, 'x-figure')).toMatchObject({ label: 'Speed', value: 5 })
  })

  test('kinds of the application are drawn by its element, and known to the check', async () => {
    const spec = page([{ kind: 'tracking', number: 12 }])
    expect(checkPage(spec)).toMatchObject({ ok: false, errors: [{ code: 'vk.unknown_block_kind' }] })
    addBlockKinds({ tracking: { tag: 'x-tracking' } })
    expect(checkPage(spec)).toEqual({ ok: true })
    const at = await show(`<vk-page page="state.spec"/>`, { spec })
    expect(find(at, 'x-tracking')).toMatchObject({ block: { kind: 'tracking', number: 12 } })
    // What it binds is read where it stands.
    const bound = await show(`<vk-page page="state.spec" params="{ id: 7 }"/>`, { spec: page([{ kind: 'tracking', bind: { order: 'params.id', twice: 'params.id * 2' } }]) })
    expect(find(bound, 'x-tracking')).toMatchObject({ bound: { order: 7, twice: 14 } })
  })

  test('a page that does not hold is not drawn; the console says what is wrong', async () => {
    const told = spyOn(console, 'error').mockImplementation(() => {})
    const at = await show(`<vk-page page="state.spec"/>`, { spec: page([{ kind: 'link' } as never, { kind: 'text', text: L('x'), when: 'a +' }]) })
    expect(words(at)).toBe('This page cannot be shown.')
    expect(told.mock.calls.map(([m]) => String(m))).toEqual([expect.stringContaining('$.blocks[0]'), expect.stringContaining('$.blocks[1]')])
    told.mockRestore()
  })

  test('other parts of the application change a page by name; what does not fit is left out whole, and told', async () => {
    setRights({ stock: ['shop'], pay: ['shop'] })
    addPage('shop.home', page([{ kind: 'text', key: 'hello', text: L('Hello') }, { kind: 'zone', key: 'more', blocks: [] }]))
    const aside: unknown[] = []
    const stop = onSetAside((what) => void aside.push([what.owner, what.template]))
    const at = await show(`<vk-page name="'shop.home'"/>`)
    changePage('stock', 'shop.home', [{ add: 'block', into: 'more', value: { kind: 'text', key: 'stock', text: L('12 left') } }])
    changePage('pay', 'shop.home', [{ remove: 'block', key: 'hello' }, { remove: 'block', key: 'absent' }])
    await later(10)
    expect(all(at, '.vk-block__text').map(words)).toEqual(['Hello', '12 left'])
    expect(aside).toEqual([['pay', 'shop.home']])
    stop()
  })

  test('the page of a record opens the one of its address', async () => {
    const spec = page([{ kind: 'record', model: 'shop.order', title: L('Order {number}'), facts: [{ field: 'client' }], after: [{ kind: 'text', key: 'who', text: L('Known'), when: "record.client === 'Studio Nord'" }] }], { label: null })
    const at = await show(`<vk-page page="state.spec" params="{ id: '3' }"/>`, { spec })
    await until(at, 'h1')
    expect(words(find(at, 'h1'))).toBe('Order CMD-0003')
    expect(words(find(at, '[data-block=who]'))).toBe('Known')
  })
})

describe('what one block saves, the others show', () => {
  const figures = { kind: 'dashboard', key: 'figures', spec: { model: 'shop.order', grid: { cols: 12 }, cells: [{ kind: 'count', label: 'Orders', x: 0, y: 0, w: 4, h: 2 }] } }
  const list = { kind: 'list', key: 'orders', spec: { model: 'shop.order', columns: [{ field: 'number' }, { field: 'client' }] }, create: { fields: [{ name: 'client' }, { name: 'amount' }] } }
  const asks = (data: ReturnType<typeof begin>['data'], how: (asked: (typeof data.asked)[number]) => boolean) => data.asked.filter(how).length
  const counts = (asked: { select?: string[]; group_by?: string[] }) => Boolean(asked.select?.length)

  test('a creation in the list counts in the figures, and each reads again once', async () => {
    const { data } = begin()
    const page = await show(`<vk-page page="state.page"/>`, { page: { v: 1, blocks: [figures, list] } })
    await listed(page)
    await later(80)
    expect(words(find(page, 'vk-dashboard'))).toContain('57')
    const [before, rows] = [asks(data, counts), asks(data, (a) => !counts(a))]
    await click(find(page, '[data-create-open] button'))
    await type(find<HTMLInputElement>(page, '[data-field=client] input'), 'Atelier Sud')
    await type(find<HTMLInputElement>(page, '[data-field=amount] input'), '900')
    await click(find(page, '[data-create-submit] button'))
    await later(80)
    expect(words(find(page, 'vk-dashboard'))).toContain('58')
    // The figure and the total of the list, then its records.
    expect([asks(data, counts) - before, asks(data, (a) => !counts(a)) - rows]).toEqual([2, 1])
  })

  test('an element of the application reads again by its own `reload`; one gone is left alone', async () => {
    begin()
    let read = 0
    customElements.define('own-receipt', class extends HTMLElement { reload() { read++ } })
    addBlockKinds({ receipt: { tag: 'own-receipt' } })
    const page = await show(`<vk-page page="state.page"/>`, { page: { v: 1, blocks: [{ kind: 'receipt', key: 'receipt' }, { kind: 'kanban', key: 'board', spec: { model: 'shop.order', group_by: 'status', card: { title: 'number' } } }] } })
    const board = (await until(page, 'vk-kanban [draggable]')).closest('vk-kanban')!
    await board.source!.update!('shop.order', 3, { status: 'paid' })
    await later(30)
    expect(read).toBe(1)
    page.remove()
    await board.source!.update!('shop.order', 3, { status: 'sent' })
    await later(30)
    expect(read).toBe(1)
  })
})
