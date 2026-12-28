import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { registry } from '@streamline-pulse/viewkrafter-templates'
import type { Formatter, Row } from '../lib/index.ts'
import { all, begin, click, find, press, settled, show, words, type Page } from './helpers.ts'

beforeAll(() => begin())
afterEach(() => document.body.replaceChildren())

const columns = [
  { key: 'bike', label: 'Bike', sortable: true },
  { key: 'owner.name', label: 'Owner' },
  { key: 'price', label: 'Price', type: 'money', align: 'end', sortable: true },
]
const rows = [
  { id: 1, bike: 'Tandem', owner: { name: 'Awa' }, price: { amount_minor: 900, currency: 'EUR' } },
  { id: 2, bike: 'élan', owner: null, price: { amount_minor: 1000, currency: 'JPY' } },
  { id: 3, bike: 'Cargo', owner: { name: 'Mina' }, price: null },
]
const cells = (page: Page, n = 1) => all(page, `tbody td:nth-child(${n})`).map(words)
const start = (props = '', more = {}) =>
  show(`<vk-table label="'Repairs'" columns="state.columns" rows="state.rows" ${props} t-on-open="(ev) => state.opened = ev.detail.id" t-on-page="(ev) => state.page = ev.detail" t-on-sort="(ev) => state.sort = ev.detail"><t t-set-slot="cell"><button t-esc="slotProps.column.key + slotProps.value"/></t></vk-table>`, { columns, rows, opened: 0, page: 1, sort: '', ...more })

describe('table', () => {
  test('draws values and paths, written by their type, a dash for nothing', async () => {
    const page = await start()
    expect(find(page, 'table').getAttribute('aria-label')).toBe('Repairs')
    expect(all(page, 'tbody tr').map(words)).toEqual(['Tandem Awa 9.00 EUR', 'élan — 1,000 JPY', 'Cargo Mina —'])
  })

  test('sorts as the language does, amounts by their worth, nothing last both ways', async () => {
    const page = await start()
    const [bike, price] = all(page, 'th button')
    await click(bike)
    expect(cells(page)).toEqual(['Cargo', 'élan', 'Tandem'])
    expect(find(page, 'th').getAttribute('aria-sort')).toBe('ascending')
    await click(bike)
    expect(cells(page)).toEqual(['Tandem', 'élan', 'Cargo'])
    expect(find(page, 'th').getAttribute('aria-sort')).toBe('descending')
    await click(price)
    expect(cells(page)).toEqual(['Tandem', 'élan', 'Cargo'])
    await click(price)
    expect(cells(page)).toEqual(['élan', 'Tandem', 'Cargo'])
    expect(all(page, 'th').map((th) => th.getAttribute('aria-sort'))).toEqual(['none', null, 'descending'])
  })

  test('the server may sort and cut the pages', async () => {
    const page = await start(`sortable="'server'" sort="'bike'" desc="true" page-size="3" total="7" page="state.page"`)
    expect(find(page, 'th').getAttribute('aria-sort')).toBe('descending')
    await click(find(page, 'th button'))
    expect(page.state.sort).toBe('bike')
    expect(cells(page)).toEqual(['Tandem', 'élan', 'Cargo'])
    expect(words(find(page, 'vk-pager [role=status]'))).toBe('Page 1 of 3 · 7 items')
    await click(all(page, 'vk-pager button')[1])
    expect(page.state.page).toBe(2)
    expect(cells(page)).toHaveLength(3)
  })

  test('cuts its own pages, and never stays past the last', async () => {
    const page = await start('page-size="2"')
    await click(all(page, 'vk-pager button')[1])
    expect(cells(page)).toEqual(['Cargo'])
    page.state.rows = rows.slice(0, 1)
    await settled()
    expect(cells(page)).toEqual(['Tandem'])
    expect(page.querySelector('vk-pager')).toBeNull()
  })

  test('a row opens by a click or by the keyboard, not by the button it holds', async () => {
    const page = await start(`clickable="true" selected="state.opened"`, { columns: [{ key: 'bike', label: 'Bike', slot: true }, ...columns.slice(1)] })
    const [first, second] = all(page, 'tbody tr')
    await click(find(first, 'button'))
    expect(page.state.opened).toBe(0)
    await click(first)
    expect(page.state.opened).toBe(1)
    expect([first, second].map((r) => r.getAttribute('aria-current'))).toEqual(['true', null])
    second.focus()
    await press('Enter')
    expect(page.state.opened).toBe(2)
    await press(' ', first)
    expect(page.state.opened).toBe(1)
    await press('Enter', find(second, 'button'))
    expect(page.state.opened).toBe(1)
  })

  test('a row that opens nothing takes no focus', async () => {
    const page = await start()
    expect(page.querySelector('tr[tabindex]')).toBeNull()
    await click(find(page, 'tbody tr'))
    expect(page.state.opened).toBe(0)
  })

  test('while it loads, when it is empty, a cell of the page, a type of the application', async () => {
    registry<Formatter>('fields').add('stars', (v) => '*'.repeat(Number(v)), {}, 'shop')
    const page = await start('loading="state.loading" empty="\'None\'" empty-hint="\'Yet\'"', { loading: true, rows: [] })
    expect(find(page, 'table').getAttribute('aria-busy')).toBe('true')
    expect(words(find(page, 'tbody'))).toBe('Loading…')
    page.state.loading = false
    await settled()
    expect(words(find(page, 'tbody'))).toBe('None Yet')
    page.state.columns = [{ key: 'id', label: 'n', slot: true }, { key: 'id2', label: 's', type: 'stars', value: (r: Row) => r.id }, { key: 'state', label: 'st', type: 'status' }]
    page.state.rows = [{ id: 3, state: 'done' }]
    await settled()
    expect(words(find(page, 'tbody'))).toBe('id3 *** Done')
  })
})

describe('split', () => {
  const xml = `<vk-split store-key="'shop'" left-width="200" right-width="300" min="150" max="400" right-name="'Customer'"><t t-set-slot="left">L</t><t t-set-slot="default">M</t><t t-set-slot="right"><vk-split-tools/><p>R</p></t></vk-split>`
  const start = () => show(xml)
  const width = (page: Page, side: 'left' | 'right') => all(page, '.vk-split__pane--side')[side === 'left' ? 0 : 1].style.width

  test('the arrows set the widths, within their limits, and the browser keeps them', async () => {
    localStorage.clear()
    const page = await start()
    const [left, right] = all(page, '[role=separator]')
    expect([left.getAttribute('aria-valuenow'), left.getAttribute('aria-valuemin'), left.getAttribute('aria-valuemax')]).toEqual(['200', '150', '400'])
    await press('ArrowRight', left)
    await press('ArrowRight', right)
    expect([width(page, 'left'), width(page, 'right')]).toEqual(['216px', '284px'])
    await press('Home', left)
    await press('End', right)
    expect([width(page, 'left'), width(page, 'right')]).toEqual(['150px', '400px'])
    page.remove()
    const again = await start()
    expect([width(again, 'left'), width(again, 'right')]).toEqual(['150px', '400px'])
  })

  test('the right pane hides, comes back, takes the whole screen; the keyboard follows', async () => {
    localStorage.clear()
    const page = await start()
    await click(find(page, '[data-panel-hide]'))
    expect((document.activeElement as HTMLElement).hasAttribute('data-panel-show')).toBe(true)
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Show the panel · Customer')
    await click(find(page, '[data-panel-show]'))
    expect((document.activeElement as HTMLElement).hasAttribute('data-panel-hide')).toBe(true)
    await click(find(page, '[data-panel-full]'))
    expect(page.querySelector('.vk-split__pane--full')).not.toBeNull()
    expect(find(page, '[data-panel-full]').getAttribute('aria-pressed')).toBe('true')
    expect(page.querySelector('[data-panel-hide]')).toBeNull()
    await press('Escape', document.body)
    expect(page.querySelector('.vk-split__pane--full')).toBeNull()
    expect(find(page, '[data-panel-full]').getAttribute('aria-pressed')).toBe('false')
  })
})
