import { beforeEach, describe, expect, test } from 'bun:test'
import { setRights } from '@streamline-pulse/viewkrafter-templates/store'
import { changePage } from '../lib/index.ts'
import { all, begin, click, find, gone, later, listed, said, show, type, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  history.replaceState(null, '', '/orders')
  shop = begin()
})

const spec = { model: 'shop.order', columns: [{ field: 'number' }, { field: 'client' }, { field: 'amount' }, { field: 'status' }], pagination: { size: 10 } }

describe('a list page', () => {
  test('the records of the host, written as a person reads them, page by page', async () => {
    const page = await show(`<vk-list-page label="{ en: 'Orders' }" spec="state.spec" to="'/orders/{id}'"/>`, { spec })
    await listed(page)
    expect(words(find(page, 'h1'))).toBe('Orders')
    expect(all(page, 'tbody tr')).toHaveLength(10)
    expect(words(all(page, 'tbody tr')[1])).toContain('Papeterie du Port')
    expect(words(all(page, 'tbody tr')[1])).toContain('Sent')
    expect(words(find(page, 'vk-pager [role=status]'))).toBe('Page 1 of 6')
    await click(all(page, 'vk-pager button')[1])
    await later(20)
    expect(words(all(page, 'tbody tr')[0])).toContain('CMD-0011')
    await click(all(page, 'tbody tr')[0])
    expect(gone).toEqual(['/orders/11'])
  })

  test('a source that does not search is asked for the first field', async () => {
    Object.assign(shop.data, { searches: false })
    const page = await show(`<vk-list-page label="'Orders'" spec="state.spec" search="['client', 'number']"/>`, { spec })
    await listed(page)
    await type(find<HTMLInputElement>(page, 'vk-search input'), 'port')
    await later(300)
    expect(shop.data.asked.at(-1)?.search).toBeUndefined()
    expect(shop.data.asked.at(-1)?.filters).toEqual([{ field: 'client', operator: 'contains', value: 'port' }])
  })

  test('a search and filters are sought by the server, kept in the address, and cleared at once', async () => {
    const page = await show(
      `<vk-list-page label="'Orders'" spec="state.spec" search="['client']" facets="[{ field: 'status', as: 'tabs' }, { field: 'urgent', options: [{ value: 'true', label: 'Urgent' }] }]" address="true"/>`,
      { spec },
    )
    await listed(page)
    expect(all(page, '[data-facet=status] [role=tab]').map(words)).toEqual(['All', 'Draft', 'Sent', 'Paid', 'Cancelled'])
    await click(all(page, '[data-facet=status] [role=tab]')[2])
    await type(find<HTMLInputElement>(page, 'vk-search input'), 'port')
    await later(300)
    expect(shop.data.asked.at(-2)).toMatchObject({ search: { text: 'port', fields: ['client'] }, filters: [{ field: 'status', operator: 'eq', value: 'sent' }] })
    expect(location.search).toBe('?q=port&f.status=sent')
    expect(words(find(page, '.vk-list-page__total'))).toBe(`${shop.data.records['shop.order'].filter((r) => r.status === 'sent' && r.client === 'Papeterie du Port').length} elements`)
    await type(find<HTMLInputElement>(page, 'vk-search input'), 'nobody')
    await later(300)
    expect(words(page)).toContain('Nothing matches')
    await click(find(page, '[data-clear] button'))
    await later(20)
    expect(all(page, 'tbody tr')).toHaveLength(10)
    expect(location.search).toBe('')
  })

  test('it opens as its address says', async () => {
    history.replaceState(null, '', '/orders?f.status=paid&sort=-number&page=2&keep=1')
    const page = await show(`<vk-list-page spec="state.spec" facets="[{ field: 'status' }]" address="true"/>`, { spec })
    await listed(page)
    const asked = shop.data.asked.find((q) => !q.select)
    expect(asked).toMatchObject({ offset: 10, limit: 10, order_by: [{ field: 'number', dir: 'desc' }], filters: [{ field: 'status', operator: 'eq', value: 'paid' }] })
    await click(all(page, 'vk-pager button')[0])
    expect(location.search).toBe('?sort=-number&keep=1&f.status=paid')
  })

  test('a header sorts through the server, from the first page', async () => {
    const page = await show(`<vk-list-page spec="state.spec"/>`, { spec })
    await listed(page)
    await click(all(page, 'vk-pager button')[1])
    await click(find(page, 'thead .vk-sort'))
    await later(20)
    expect(shop.data.asked.at(-2)?.order_by).toEqual([{ field: 'number', dir: 'asc' }])
    expect(shop.data.asked.at(-2)?.offset).toBeUndefined()
  })

  test('a record opens beside the list, is changed there, and the list follows', async () => {
    const record = { title: '{number} · {client}', status: 'status', facts: [{ field: 'amount' }], actions: [{ key: 'pay', label: 'Mark as paid', when: "record.status !== 'paid'", set: { status: 'paid' }, done: 'Paid: {number}' }] }
    const page = await show(`<vk-list-page spec="state.spec" record="state.record"/>`, { spec, record })
    await listed(page)
    await click(all(page, 'tbody tr')[1])
    await until(page, 'vk-record-page h2')
    expect(words(find(page, 'vk-record-page h2'))).toBe('CMD-0002 · Papeterie du Port Sent')
    await click(find(page, 'vk-record-page [data-action=pay] button'))
    await later(30)
    expect(said).toEqual(['Paid: CMD-0002'])
    expect(words(find(page, 'vk-record-page h2'))).toContain('Paid')
    expect(words(all(page, 'tbody tr')[1])).toContain('Paid')
    expect(find(page, 'vk-record-page').querySelector('[data-action=pay]')).toBeNull()
    await click(find(page, 'vk-record-page [data-close] button'))
    expect(page.querySelector('vk-record-page')).toBeNull()
  })

  test('a short creation opens in a window; what is missing is said, then the list follows', async () => {
    const create = { label: 'New order', fields: [{ name: 'client' }, { name: 'amount' }], done: 'Order created' }
    const page = await show(`<vk-list-page label="'Orders'" spec="state.spec" create="state.create"/>`, { spec, create })
    await listed(page)
    await click(find(page, '[data-create-open] button'))
    await click(find(page, '[data-create-submit] button'))
    expect(words(find(page, '[data-field=client]'))).toContain('This answer is needed.')
    await type(find<HTMLInputElement>(page, '[data-field=client] input'), 'Studio Sud')
    await type(find<HTMLInputElement>(page, '[data-field=amount] input'), '12 500')
    await click(find(page, '[data-create-submit] button'))
    await later(30)
    expect(said).toEqual(['Order created'])
    expect(shop.data.records['shop.order'][0]).toMatchObject({ client: 'Studio Sud', amount: 12500 })
    expect(words(all(page, 'tbody tr')[0])).toContain('Studio Sud')
  })

  test('who may not create or delete is not offered to', async () => {
    shop = begin({ can: (right) => right === 'shop.order:read' })
    const page = await show(`<vk-list-page label="'Orders'" spec="state.spec" create="{ label: 'New', fields: [] }" menu="[{ key: 'delete', label: 'Delete', remove: true }]"/>`, { spec })
    await listed(page)
    expect(page.querySelector('[data-create-open]')).toBeNull()
    expect(page.querySelector('[data-more]')).toBeNull()
  })

  test('the menu of a record asks before it deletes', async () => {
    const asked: unknown[] = []
    shop = begin({ confirm: async (what) => asked.push(what) > 0 })
    const page = await show(`<vk-list-page spec="state.spec" menu="[{ key: 'delete', label: 'Delete', tone: 'danger', remove: true, confirm: 'Delete {number}?' }]"/>`, { spec })
    await listed(page)
    await click(find(page, '[data-more="1"]'))
    await later(30)
    await click(find(page, '[data-action=delete]'))
    await later(30)
    expect(asked).toEqual([{ title: 'Delete CMD-0001?', text: '', confirm: 'Delete', tone: 'danger' }])
    expect(shop.data.records['shop.order'].some((r) => r.id === 1)).toBe(false)
    expect(words(all(page, 'tbody tr')[0])).toContain('CMD-0002')
  })

  test('something done to several, or to all that is sought', async () => {
    const told: Record<string, unknown>[] = []
    const page = await show(`<vk-list-page spec="state.spec" bulk="[{ key: 'remind', label: 'Remind' }]" act="act"/>`, { spec }, { act: (action: { key: string }, asked: object) => void told.push({ key: action.key, ...asked }) })
    await listed(page)
    await click(all(page, 'tbody .vk-check')[0])
    expect(words(find(page, '.vk-list-page__bulk'))).toStartWith('1 selected')
    expect(page.querySelector('[data-every]')).toBeNull()
    await click(find(page, 'thead .vk-check'))
    await click(find(page, '[data-every] button'))
    expect(words(find(page, '.vk-list-page__bulk'))).toStartWith('57 selected')
    await click(find(page, '[data-action=remind] button'))
    expect(told[0]).toMatchObject({ key: 'remind', every: true, sought: { search: '', filters: {} } })
    expect(page.querySelector('.vk-list-page__bulk')).toBeNull()
  })

  test('records of the application, whatever its server calls them; rows drawn by hand', async () => {
    const asked: number[] = []
    const load = async ({ offset, size, cursor }: { offset: number; size: number; cursor?: string }) => {
      asked.push(offset)
      return { results: Array.from({ length: size }, (_, i) => ({ code: `${cursor ?? 'a'}${i}` })), next_cursor: offset ? undefined : 'b', has_more: !offset }
    }
    const page = await show(
      `<vk-list-page spec="{ model: 'x', columns: [{ field: 'code' }], pagination: { size: 3 } }" by="'code'" load="load"><t t-set-slot="row"><button t-on-click="slotProps.open" t-esc="slotProps.row.code"/></t></vk-list-page>`,
      {},
      { load },
    )
    await later(20)
    expect(all(page, 'li button').map(words)).toEqual(['a0', 'a1', 'a2'])
    await click(find(page, '[data-next] button'))
    await later(20)
    expect(all(page, 'li button').map(words)).toEqual(['b0', 'b1', 'b2'])
    expect(find<HTMLButtonElement>(page, '[data-next] button').disabled).toBe(true)
    expect(asked).toEqual([0, 3])
  })

  test('a server that fails is told, with a way to try again; what was there stays', async () => {
    let fails = true
    const load = async () => {
      if (fails) throw new Error('No answer')
      return [{ id: 1, name: 'Lamp' }]
    }
    const page = await show(`<vk-list-page spec="{ model: 'x', columns: [{ field: 'name' }] }" load="load"/>`, {}, { load })
    expect(words(find(page, '[role=alert]'))).toContain('No answer')
    fails = false
    await click(find(page, '[role=alert] button'))
    await listed(page)
    expect(page.querySelector('[role=alert]')).toBeNull()
  })

  test('another part of the application adds a column, a filter and an action to a list it names', async () => {
    setRights({ stock: ['shop'] })
    changePage('stock', 'shop.orders', [
      { add: 'column', value: { field: 'date', label: 'Day' }, after: 'number' },
      { add: 'facet', value: { field: 'status' } },
      { remove: 'column', key: 'client' },
    ])
    const page = await show(`<vk-list-page name="'shop.orders'" spec="state.spec"/>`, { spec })
    await listed(page)
    expect(all(page, 'thead th').map(words).map((w) => w.replace(/ .$/, ''))).toEqual(['Number', 'Day', 'Amount', 'Status'])
    expect(all(page, 'vk-select')).toHaveLength(1)
    setRights({})
  })
})
