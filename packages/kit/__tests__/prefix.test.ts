/** Another prefix: the same templates, the same styles, other names. */
import { expect, test } from 'bun:test'
import { configure, withPrefix } from '@streamline-pulse/viewkrafter-templates'
import { createKitHost, defineKit, keepSize, pieces } from '../lib/index.ts'
import { BASE, CARE, THEME } from '../lib/styles.ts'
import { all, click, find, press, settled, show, words } from './helpers.ts'

test('everything is under `pu-`', async () => {
  configure({ prefix: 'pu', host: createKitHost() })
  defineKit({ styles: false })
  for (const piece of pieces) {
    expect(customElements.get(`pu-${piece.piece}`)).toBeDefined()
    expect(customElements.get(`vk-${piece.piece}`)).toBeUndefined()
    expect(withPrefix(piece.css)).not.toMatch(/vk-/)
  }
  // The attribute that sets a theme on a part of the page keeps its name.
  expect(/vk-/.test(withPrefix(THEME + BASE + CARE).replaceAll('data-vk-theme', ''))).toBe(false)
  expect(withPrefix(THEME)).toContain('--pu-color-primary:')

  // The template of the page is written with either.
  const page = await show(
    `<div><vk-card title="'Repair'"><vk-field label="'Who'"><pu-select options="[{value:'a',label:'Awa'}]" value="state.who" t-on-change="(ev) => state.who = ev.detail"/></vk-field></vk-card><vk-dialog open="state.open" title="'x'" t-on-close="() => state.open = false">y</vk-dialog><vk-table columns="[{key:'a',label:'A',sortable:true}]" rows="[{a:1}]" page-size="1" total="2"/><vk-split><t t-set-slot="right"><vk-split-tools/></t></vk-split></div>`,
    { who: null, open: true },
  )
  expect(page.outerHTML).not.toMatch(/vk-/)
  await press('Escape', find(page, '[role=dialog]'))
  expect(page.state.open).toBe(false)
  const button = find(page, '.pu-combo__trigger')
  expect(find<HTMLLabelElement>(page, '.pu-field label').htmlFor).toBe(button.id)
  await click(button)
  await click(all(page, '[role=option]')[0])
  expect(words(button)).toBe('Awa')
  await click(find(page, '[data-panel-full]'))
  expect(find(page, '[data-panel-full]').getAttribute('aria-pressed')).toBe('true')
  await settled()
  keepSize('x', { left: 1 })
  expect(localStorage.getItem('pu-size:x')).toBe('{"left":1}')
})
