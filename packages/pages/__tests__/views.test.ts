import { beforeEach, describe, expect, test } from 'bun:test'
import { redraw } from '@streamline-pulse/viewkrafter-templates'
import { all, begin, click, find, later, listed, show, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  shop = begin()
})
const list = { model: 'shop.order', columns: [{ field: 'number' }, { field: 'client' }] }

describe('the views, written in a template', () => {
  test('a list with the records and the language of the host; its cells and its empty state drawn by the template', async () => {
    let locale = 'en'
    const { data } = shop
    begin({
      data,
      get locale() {
        return locale
      },
    })
    const page = await show(
      `<vk-list spec="state.spec" page-size="4" openable="true" t-on-vkOpen="(ev) => state.open = ev.detail.number"><t t-set-slot="cell"><em t-if="slotProps.column.field === 'client'" t-on-click.stop="() => state.asked = slotProps.value"><t t-esc="slotProps.value"/><t t-esc="state.mark"/></em><t t-else="" t-esc="slotProps.text"/></t></vk-list>`,
      { spec: list, open: '', asked: '', mark: '!' },
    )
    await listed(page)
    expect(words(find(page, 'tbody tr'))).toBe('CMD-0001 Atelier des Lilas !')
    expect(all(page, 'thead th').map((th) => words(th))).toEqual(['Number', 'Client'])
    await click(find(page, 'tbody tr'))
    expect(page.state.open).toBe('CMD-0001')
    await click(find(page, 'tbody em'))
    expect(page.state.asked).toBe('Atelier des Lilas')
    // What the cells read of the page draws them again.
    page.state.mark = '?'
    await later(20)
    expect(words(find(page, 'tbody em'))).toBe('Atelier des Lilas ?')
    locale = 'fr'
    redraw()
    await later(60)
    expect(all(page, 'thead th').map((th) => words(th))).toEqual(['Numéro', 'Client'])
  })

  test('a board only moves what the person may change', async () => {
    const board = { model: 'shop.order', group_by: 'status', card: { title: 'number', subtitle: 'client' } }
    const draggable = async (can: (right: string) => boolean) => {
      begin({ data: shop.data, can })
      const page = await show(`<vk-kanban spec="state.board"/>`, { board })
      await until(page, 'vk-kanban [draggable]')
      const free = all(page, 'vk-kanban [draggable=true]').length > 0
      page.remove()
      return free
    }
    expect(await draggable(() => true)).toBe(true)
    expect(await draggable((right) => right === 'shop.order:read')).toBe(false)
  })

  test('its own data, language or rights, given on its tag, come first', async () => {
    const own = { meta: async () => ({ model: 'x', fields: [{ name: 'a', type: 'text' }] }), query: async () => ({ items: [{ id: 1, a: 'mine' }] }) }
    const page = await show(`<vk-list spec="{ model: 'x', columns: [{ field: 'a' }] }" source="state.own"/>`, { own })
    await listed(page)
    expect(words(find(page, 'tbody'))).toBe('mine')
    expect(shop.data.asked).toEqual([])
  })
})
