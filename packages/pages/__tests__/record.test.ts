import { beforeEach, describe, expect, test } from 'bun:test'
import { RequestError } from '@streamline-pulse/viewkrafter-templates'
import { all, begin, click, find, gone, later, said, show, type, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  shop = begin()
})

const FACTS = `[{ field: 'client' }, { field: 'amount' }, { field: 'date' }, { field: 'status' }, { field: 'urgent' }]`

describe('a record page', () => {
  test('its title, its status, what is known of it; a way back', async () => {
    const page = await show(`<vk-record-page model="'shop.order'" of="2" title="'{number} · {client}'" status="'status'" facts="${FACTS}" back="'/orders'"/>`)
    await until(page, 'h1')
    expect(words(find(page, 'h1'))).toBe('CMD-0002 · Papeterie du Port Sent')
    expect(all(page, '[data-fact]').map(words)).toEqual(['Client Papeterie du Port', 'Amount 46,000 XOF', 'Date 2/2/2026', 'Status Sent', 'Urgent No'])
    expect(page.querySelector('[role=tablist]')).toBeNull()
    await click(find(page, '[data-back] button'))
    expect(gone).toEqual(['/orders'])
  })

  test('a window changes it: only what was changed is saved, and its history says so', async () => {
    const saved: unknown[] = []
    const { update } = shop.data
    shop.data.update = (model, id, values) => (saved.push(values), update.call(shop.data, model, id, values))
    const page = await show(`<vk-record-page model="'shop.order'" of="2" title="'{number}'" facts="${FACTS}" edit="[{ name: 'client' }, { name: 'email' }, { name: 'amount' }]" history="true"/>`)
    await until(page, 'h1')
    expect(all(page, '[role=tab]').map(words)).toEqual(['Details', 'History'])
    await click(find(page, '[data-edit] button'))
    expect(find<HTMLButtonElement>(page, '[data-save] button').disabled).toBe(true)
    await type(find<HTMLInputElement>(page, '[data-field=email] input'), 'nobody')
    await click(find(page, '[data-save] button'))
    expect(words(find(page, '[data-field=email]'))).toContain('This is not an e-mail address.')
    expect(saved).toEqual([])
    await type(find<HTMLInputElement>(page, '[data-field=email] input'), 'new@example.com')
    await click(find(page, '[data-save] button'))
    await later(20)
    expect(saved).toEqual([{ email: 'new@example.com' }])
    expect(said).toEqual(['Saved'])
    await click(all(page, '[role=tab]')[1])
    await later(20)
    expect(words(find(page, 'vk-timeline'))).toContain('Changed')
    expect(words(find(page, '.vk-record-page__changes'))).toBe('E-mail contact2@example.com new@example.com')
  })

  test('an action asks for a reason, says why it cannot be used, and keeps what is typed when the server refuses', async () => {
    const told: unknown[] = []
    let refuses = true
    const act = (action: { key: string }, asked: { values: unknown }) => {
      if (refuses) throw new RequestError(422, { message: 'Too short', errors: { reason: 'Say more' } })
      told.push([action.key, asked.values])
    }
    const actions = [
      { key: 'cancel', label: 'Cancel the order', tone: 'danger', confirm: 'Cancel {number}?', ask: [{ name: 'reason', type: 'longtext', label: 'Reason', required: true }], done: 'Cancelled' },
      { key: 'ship', label: 'Ship', blocked: "record.status !== 'paid'", why: 'It is not paid yet.' },
    ]
    const page = await show(`<vk-record-page model="'shop.order'" of="2" title="'{number}'" actions="state.actions" act="act"/>`, { actions }, { act })
    await until(page, 'h1')
    expect(find<HTMLButtonElement>(page, '[data-action=ship] button').disabled).toBe(true)
    expect(words(find(page, '.vk-actions-why'))).toBe('It is not paid yet.')
    await click(find(page, '[data-action=cancel] button'))
    expect(words(find(page, '[role=dialog]'))).toContain('Cancel CMD-0002?')
    const send = () => find<HTMLButtonElement>(page, '[data-action-send] button')
    expect(send().disabled).toBe(true)
    await type(find<HTMLTextAreaElement>(page, 'textarea'), 'no')
    await click(send())
    expect(words(find(page, '[data-field=reason]'))).toContain('Say more')
    expect(find<HTMLTextAreaElement>(page, 'textarea').value).toBe('no')
    refuses = false
    await click(send())
    await later(20)
    expect(told).toEqual([['cancel', { reason: 'no' }]])
    expect(said).toEqual(['Cancelled'])
    expect(page.querySelector('[data-action-form]')).toBeNull()
  })

  test('a record that is not there, or may not be seen, says so', async () => {
    const page = await show(`<div><vk-record-page model="'shop.order'" of="999" back="'/orders'"/><vk-record-page load="load"/></div>`, {}, { load: async () => { throw new RequestError(403, {}) } })
    await later(20)
    expect(all(page, 'vk-empty').map((e) => words(e.querySelector('.vk-empty__title')))).toEqual(['This element is not there', 'You may not see this page.'])
  })

  test('its tabs, with a count, their conditions and blocks; the places of the application', async () => {
    const tabs = [
      { key: 'lines', label: 'Lines', count: 'record.id * 2', blocks: [{ kind: 'text', text: 'Three lines' }] },
      { key: 'secret', label: 'Secret', needs: 'secret', blocks: [] },
      { key: 'paid', label: 'Payment', when: "record.status === 'paid'", blocks: [] },
    ]
    shop = begin({ can: (right) => right !== 'secret' })
    const page = await show(`<vk-record-page model="'shop.order'" of="2" facts="${FACTS}" tabs="state.tabs"><t t-set-slot="aside"><p class="side" t-esc="slotProps.record.client"/></t><p class="mine" t-esc="slotProps.record.number"/></vk-record-page>`, { tabs })
    await until(page, 'h1')
    expect(all(page, '[role=tab]').map(words)).toEqual(['Details', 'Lines 4'])
    expect(words(find(page, '.side'))).toBe('Papeterie du Port')
    expect(words(find(page, '.mine'))).toBe('CMD-0002')
    await click(all(page, '[role=tab]')[1])
    expect(words(find(page, '[data-panel=lines]'))).toBe('Three lines')
  })

  test('deleting it goes back; a record the server works on is read again', async () => {
    let reads = 0
    const page = await show(`<vk-record-page load="load" settling="(record) => record.state === 'working'" title="'{state}'" back="'/x'" act="() => null" actions="[{ key: 'delete', label: 'Delete', remove: true }]"/>`, {}, { load: async () => ({ id: 1, state: ++reads < 2 ? 'working' : 'ready' }) })
    await until(page, 'h1')
    expect(words(find(page, 'h1'))).toBe('working')
    await later(1100)
    expect(words(find(page, 'h1'))).toBe('ready')
    await later(1200)
    expect(reads).toBe(2)
    await click(find(page, '[data-action=delete] button'))
    expect(gone).toEqual(['/x'])
  })
})
