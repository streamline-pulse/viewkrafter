// In a file of its own: the prefix is set before anything uses it.
import { expect, spyOn, test } from 'bun:test'
import { configure } from '../lib/configure.ts'
import { Component } from '../lib/component.ts'
import { createHost } from '../lib/host.ts'
import { prefixed, withPrefix } from '../lib/settings.ts'
import { component, place } from './helpers.ts'

test('the names of the library start with what the project chooses, templates unchanged', () => {
  expect(() => configure({ prefix: 'Not-one' })).toThrow('cannot start the name')
  configure({ prefix: 'acme' })
  expect(prefixed('button')).toBe('acme-button')

  const xml = `<vk-card class="vk-card my-vk-card" t-attf-class="vk-card--{{ tone }}"><vk-icon name="'vk'"/></vk-card>`
  expect(withPrefix(xml)).toBe(`<acme-card class="acme-card my-vk-card" t-attf-class="acme-card--{{ tone }}"><acme-icon name="'vk'"/></acme-card>`)
  expect(withPrefix('.vk-card { color: var(--vk-color-text); --my--vk-x: 1 } .a-vk-b { }')).toBe('.acme-card { color: var(--acme-color-text); --my--vk-x: 1 } .a-vk-b { }')
  expect(withPrefix(`[class^='vk-'], [class*=" vk-"] { }`)).toBe(`[class^='acme-'], [class*=" acme-"] { }`)

  const quiet = spyOn(console, 'error').mockImplementation(() => undefined)
  const failed: unknown[] = []
  document.addEventListener('acme-failed', (e) => failed.push((e as CustomEvent).detail))
  component(class extends Component { static override template = 'shop.Fails' }, '<p t-esc="missing.thing()"/>')
  const el = place('shop-fails')
  quiet.mockRestore()
  expect(el.querySelector('.acme-failure')).not.toBeNull()
  expect(failed).toEqual([{ template: 'shop.Fails', reason: 'missing.thing is not a function' }])

  createHost().notify('Saved')
  const said = document.querySelector<HTMLElement>('.acme-notices .acme-notice')!
  expect(said.textContent).toBe('Saved')

  expect(() => configure({ prefix: 'other' })).toThrow('before anything uses it')
  expect(() => configure({ prefix: 'acme' })).not.toThrow()
})
