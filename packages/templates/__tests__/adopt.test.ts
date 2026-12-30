import { beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { adopt, Component, configure, createHost } from '../lib/index.ts'
import { component, place, ticks } from './helpers.ts'

beforeEach(() => document.body.replaceChildren())

/** An element of another library: it draws its rows, each cell by `renderCell` when it has one. */
function library(tag: string) {
  return class extends HTMLElement {
    static tag = tag
    set = 0
    open = false
    private own: { rows?: unknown[]; renderCell?: (row: unknown, at: number) => Node } = {}
    connectedCallback() {
      this.draw()
    }
    get rows() {
      return this.own.rows
    }
    set rows(rows) {
      this.own.rows = rows
      this.set++
      this.draw()
    }
    get renderCell() {
      return this.own.renderCell
    }
    set renderCell(draw) {
      this.own.renderCell = draw
      this.draw()
    }
    private draw() {
      const { rows = [], renderCell } = this.own
      this.replaceChildren(...rows.map((row, i) => renderCell?.(row, i) ?? new Text(String(row))))
    }
  }
}

describe('an element of another library, adopted', () => {
  test('its attributes are expressions, given to its properties; its events and its attributes stay what they are', async () => {
    customElements.define('other-list', library('other-list'))
    adopt('other-list')
    class Page extends Component {
      static override template = 'adopting.Page'
      state = this.useState({ rows: ['a', 'b'], got: '' })
    }
    component(Page, `<other-list rows="state.rows" open="true" class="wide" data-x="1" t-att-title="state.rows[0]" t-on-picked="(ev) => state.got = ev.detail"/>`)
    const page = place<Page>('adopting-page')
    await ticks()
    const list = page.querySelector('other-list') as HTMLElement & { set: number; open: boolean }
    expect(list.textContent).toBe('ab')
    expect(list.open).toBe(true)
    expect([list.className, list.dataset.x, list.title]).toEqual(['wide', '1', 'a'])
    list.dispatchEvent(new CustomEvent('picked', { detail: 'b' }))
    await ticks()
    expect(page.state.got).toBe('b')
    // Drawn again, it is given only what changed.
    expect(list.set).toBe(1)
    page.state.rows = ['c']
    await ticks()
    expect([list.textContent, list.set]).toEqual(['c', 2])
  })

  test('the host gives what the tag does not say; its places are drawn by the template, and follow it', async () => {
    customElements.define('other-table', library('other-table'))
    adopt('other-table', {
      give: (host) => ({ language: host.locale, rows: ['from the host'] }),
      slots: { cell: { property: 'renderCell', params: (host, row: string, at: number) => ({ row, at, language: host.locale }) } },
    })
    class Table extends Component {
      static override template = 'adopting.Table'
      state = this.useState({ mark: '!' })
    }
    component(Table, `<div><other-table class="one"/><other-table class="two" rows="props.rows"><t t-set-slot="cell"><i t-on-click="() => state.mark = '?'"><t t-esc="slotProps.at"/><t t-esc="slotProps.row"/><t t-esc="state.mark"/></i></t></other-table></div>`)
    configure({ host: createHost({ locale: 'fr' }) })
    const page = place('adopting-table', { rows: ['x', 'y'] })
    await ticks()
    expect(page.querySelector('.one')!.textContent).toBe('from the host')
    expect((page.querySelector('.one') as unknown as { language: string }).language).toBe('fr')
    expect(page.querySelector('.two')!.textContent).toBe('0x!1y!')
    page.querySelector('i')!.click()
    await ticks()
    expect(page.querySelector('.two')!.textContent).toBe('0x?1y?')
  })

  test('its code loads the first time it is drawn; what it was given before is there', async () => {
    let loads = 0
    adopt('late-list', {
      load: async () => {
        loads++
        await ticks(2)
        customElements.define(
          'late-list',
          class extends library('late-list') {
            // What an element starts with is put on what it was given.
            override open = false
          },
        )
      },
    })
    class Late extends Component {
      static override template = 'adopting.Late'
    }
    component(Late, `<div><late-list rows="[1, 2]" open="true"/><late-list rows="[3]"/></div>`)
    const page = place('adopting-late')
    await ticks(10)
    expect(page.textContent).toBe('123')
    expect((page.querySelector('late-list') as unknown as { open: boolean }).open).toBe(true)
    expect(loads).toBeLessThanOrEqual(2)
  })

  test('what runs is not given: an address of code, markup, a name kept from templates', async () => {
    const told = spyOn(console, 'error').mockImplementation(() => {})
    adopt('safe-box')
    class Safe extends Component {
      static override template = 'adopting.Safe'
    }
    component(Safe, `<safe-box link="'javascript:alert(1)'" label="'ok'"/>`)
    const page = place('adopting-safe')
    await ticks()
    expect(page.querySelector('safe-box')).toMatchObject({ link: '', label: 'ok' })
    class Markup extends Component {
      static override template = 'adopting.Markup'
    }
    component(Markup, `<safe-box inner-HTML="'x'" innerHTML="'&lt;img src=x&gt;'"/>`)
    const other = place('adopting-markup')
    await ticks()
    expect(other.querySelector('img')).toBeNull()
    told.mockRestore()
  })

  test('a component cannot be adopted, nor a name that is none', () => {
    class Mine extends Component {
      static override template = 'adopting.Mine'
    }
    component(Mine, `<p/>`)
    expect(() => adopt('adopting-mine')).toThrow('a component already')
    expect(() => adopt('list')).toThrow('no name')
  })
})
