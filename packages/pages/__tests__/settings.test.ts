import { beforeEach, describe, expect, test } from 'bun:test'
import { all, begin, click, find, later, said, show, type, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  shop = begin()
})
const field = (page: ParentNode, name: string) => find<HTMLInputElement>(page, `[data-field=${name}] input`)

describe('a settings page', () => {
  test('only what was changed is saved; what comes back to what it was is no change', async () => {
    const saved: unknown[] = []
    const { update } = shop.data
    shop.data.update = (model, id, values) => (saved.push([id, values]), update.call(shop.data, model, id, values))
    const sections = [{ key: 'shop', label: 'Shop', fields: [{ name: 'name' }, { name: 'email' }] }, { key: 'pay', label: 'Payment', fields: [{ name: 'delay' }, { name: 'reminders' }] }]
    const page = await show(`<vk-settings-page label="'Settings'" model="'shop.settings'" sections="state.sections"/>`, { sections })
    await until(page, '[data-field]')
    expect(page.querySelector('[data-save]')).toBeNull()
    await type(field(page, 'delay'), '45')
    await type(field(page, 'name'), 'Other')
    expect(words(find(page, 'footer [role=status]'))).toBe('2 changes not saved')
    await type(field(page, 'name'), 'La Réserve')
    expect(words(find(page, 'footer [role=status]'))).toBe('1 change not saved')
    await click(find(page, '[data-save] button'))
    await later(20)
    expect(saved).toEqual([[1, { delay: 45 }]])
    expect(said).toEqual(['Saved'])
    expect(page.querySelector('[data-save]')).toBeNull()
  })

  test('a value given by another says so, can be taken back, or cannot be changed', async () => {
    const told: unknown[] = []
    const load = async () => ({ values: { color: null, limit: 5, code: null }, origins: { color: { from: 'the group', value: 'green' }, limit: { from: 'the group', value: 10 }, code: { from: 'the law', value: 'A', locked: true } }, stored: ['token'] })
    const sections = [{ key: 'a', label: 'A', fields: [{ name: 'color', required: true }, { name: 'limit', type: 'integer' }, { name: 'code' }, { name: 'token', sensitive: true, required: true }] }]
    const page = await show(`<vk-settings-page load="load" act="act" sections="state.sections"/>`, { sections }, { load, act: (_a: unknown, asked: { values: unknown }) => void told.push(asked.values) })
    await until(page, '[data-field]')
    expect(all(page, '.vk-fields__origin').map(words)).toEqual(['Taken from the group', 'Changed here Take the value of the group back', 'Set by the law'])
    expect(field(page, 'color').value).toBe('green')
    expect(field(page, 'code').disabled).toBe(true)
    expect(field(page, 'token').placeholder).toBe('••••••••')
    await click(find(page, '[data-release] button'))
    expect(field(page, 'limit').value).toBe('10')
    await click(find(page, '[data-save] button'))
    await later(20)
    expect(told).toEqual([{ limit: null }])
  })

  test('who may not change reads', async () => {
    begin({ data: shop.data, can: (right) => right.endsWith(':read') })
    const page = await show(`<vk-settings-page model="'shop.settings'" sections="[{ key: 'a', label: 'A', fields: [{ name: 'name' }] }]"/>`)
    await until(page, '[data-field]')
    expect(field(page, 'name').disabled).toBe(true)
  })
})
