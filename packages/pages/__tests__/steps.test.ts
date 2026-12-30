import { beforeEach, describe, expect, test } from 'bun:test'
import { RequestError } from '@streamline-pulse/viewkrafter-templates'
import { all, begin, click, find, gone, later, said, show, type, until, words } from './helpers.ts'

let shop: ReturnType<typeof begin>
beforeEach(() => {
  document.body.replaceChildren()
  sessionStorage.clear()
  shop = begin()
})

const steps = [
  { key: 'who', label: 'Who', fields: [{ name: 'client' }, { name: 'email' }] },
  { key: 'what', label: 'What', fields: [{ name: 'amount' }, { name: 'urgent' }] },
  { key: 'why', label: 'Why it is urgent', when: 'values.urgent', fields: [{ name: 'note', required: true }] },
]
const next = (page: ParentNode) => click(find(page, '[data-next] button'))
const field = (page: ParentNode, name: string) => find<HTMLInputElement>(page, `[data-field=${name}] input`)

describe('a steps page', () => {
  test('each step opens the next once it is right; what was filled is shown, then sent', async () => {
    const page = await show(`<vk-steps-page model="'shop.order'" steps="state.steps" summary="true" done="'Order {number} sent'" to="'/orders/{id}'"/>`, { steps })
    await until(page, '[data-field]')
    expect(all(page, '[data-stage]').map(words)).toEqual(['1 Who', '2 What', '3 Check and send'])
    await next(page)
    expect(words(find(page, '[data-field=client]'))).toContain('This answer is needed.')
    await type(field(page, 'client'), 'Studio Sud')
    await next(page)
    expect(words(find(page, 'h2'))).toBe('What')
    await type(field(page, 'amount'), '2000')
    field(page, 'urgent').checked = true
    field(page, 'urgent').dispatchEvent(new Event('change', { bubbles: true }))
    await later(5)
    expect(all(page, '[data-stage]')).toHaveLength(4)
    await next(page)
    expect(words(find(page, 'h2'))).toBe('Why it is urgent')
    await type(find<HTMLTextAreaElement>(page, 'textarea'), 'A fair')
    await next(page)
    expect(words(find(page, '[data-sum=what]'))).toBe('What Change Amount 2,000.00 Urgent Yes')
    // A step that was done opens again, and what it holds is still there.
    await click(find(page, '[data-stage=who] button'))
    expect(field(page, 'client').value).toBe('Studio Sud')
    await click(find(page, '[data-stage=what] button'))
    await next(page)
    await next(page)
    await next(page)
    await later(20)
    expect(shop.data.records['shop.order'][0]).toMatchObject({ client: 'Studio Sud', amount: 2000, urgent: true, note: 'A fair' })
    expect(gone).toEqual(['/orders/58'])
    expect(said).toHaveLength(1)
  })

  test('what the server refuses brings back to the step at fault', async () => {
    const act = () => {
      throw new RequestError(422, { message: 'Not accepted', errors: [{ field: 'client', message: 'Unknown client' }] })
    }
    const page = await show(`<vk-steps-page steps="state.steps" values="{ client: 'X', amount: 1 }" act="act"/>`, { steps }, { act })
    await until(page, '[data-field]')
    await next(page)
    await next(page)
    expect(words(find(page, 'h2'))).toBe('Who')
    expect(words(find(page, '[data-field=client]'))).toContain('Unknown client')
    expect(words(find(page, '[role=alert]'))).toContain('Not accepted')
    expect(find(page, '[data-stage=who]').dataset.state).toBe('current')
  })

  test('the application checks a step; what is filled is kept until it is sent, secrets excepted', async () => {
    const own = [{ key: 'one', label: 'One', fields: [{ name: 'code', type: 'text' }, { name: 'pin', type: 'text', sensitive: true }] }]
    const check = async (_step: string, values: Record<string, unknown>) => (values.code === 'good' ? undefined : { code: 'Unknown code' })
    const xml = `<vk-steps-page steps="state.own" draft="'code'" check="check" act="() => null"/>`
    let page = await show(xml, { own }, { check })
    await type(field(page, 'code'), 'bad')
    await type(field(page, 'pin'), '1234')
    await next(page)
    expect(words(find(page, '[data-field=code]'))).toContain('Unknown code')
    expect(sessionStorage.getItem('viewkrafter:draft:code')).toBe('{"code":"bad"}')
    page.remove()
    page = await show(xml, { own }, { check })
    expect(field(page, 'code').value).toBe('bad')
    expect(field(page, 'pin').value).toBe('')
    await type(field(page, 'code'), 'good')
    await next(page)
    expect(said).toEqual(['Sent'])
    expect(sessionStorage.getItem('viewkrafter:draft:code')).toBeNull()
  })
})
