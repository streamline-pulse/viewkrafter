import { afterEach, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { ask } from '../lib/index.ts'
import { all, begin, click, find, later, press, pressBeside, settled, show, words, type Page } from './helpers.ts'

beforeAll(() => begin())
afterEach(() => document.body.replaceChildren())

const at = () => document.activeElement as HTMLElement

describe.each([
  ['dialog', '.vk-overlay'],
  ['sheet', '.vk-sheet-layer'],
])('%s', (tag, layer) => {
  const xml = `<div><button id="opener" t-on-click="() => state.open = true">Open</button>
    <vk-${tag} open="state.open" title="'Return'" description="'The bike'" t-on-close="shut"><input id="word"/><input type="hidden"/><t t-set-slot="footer"><button id="last">Go</button></t></vk-${tag}></div>`

  const opened = async (): Promise<Page> => {
    const page = await show(xml, { open: false, closed: 0 }, { shut() { this.state.open = false; this.state.closed++ } })
    find(page, '#opener').focus()
    await click(find(page, '#opener'))
    return page
  }

  test('is named, takes the keyboard, and gives it back', async () => {
    const page = await opened()
    const panel = find(page, '[role=dialog]')
    expect(panel.getAttribute('aria-modal')).toBe('true')
    expect(words(document.getElementById(panel.getAttribute('aria-labelledby')!))).toBe('Return')
    expect(words(document.getElementById(panel.getAttribute('aria-describedby')!))).toBe('The bike')
    expect(at()).toBe(panel)
    await press('Escape')
    expect(page.state.open).toBe(false)
    expect(page.querySelector('[role=dialog]')).toBeNull()
    expect(at().id).toBe('opener')
  })

  test('Tab turns inside it', async () => {
    const page = await opened()
    const [start, end] = all(page, '.vk-guard')
    end.focus()
    expect(at().getAttribute('aria-label')).toBe('Close')
    start.focus()
    expect(at().id).toBe('last')
  })

  test('a click beside it closes it: not the second of a double click, nor a selection let go outside', async () => {
    const page = await opened()
    await pressBeside(find(page, layer))
    expect(page.state.open).toBe(true)
    await later(510)
    await pressBeside(find(page, layer), find(page, '#word'))
    expect(page.state.open).toBe(true)
    await click(find(page, '#word'))
    expect(page.state.open).toBe(true)
    await pressBeside(find(page, layer))
    expect(page.state.open).toBe(false)
    expect(page.state.closed).toBe(1)
  })
})

test('Escape closes the window above, not the one under it', async () => {
  const page = await show(
    `<vk-dialog open="state.low" title="'Low'" t-on-close="() => state.low = false"><vk-dialog open="state.high" title="'High'" t-on-close="() => state.high = false">x</vk-dialog></vk-dialog>`,
    { low: true, high: true },
  )
  await press('Escape', all(page, '[role=dialog]')[1])
  expect([page.state.low, page.state.high]).toEqual([true, false])
})

test('a field that asks for it has the keyboard first', async () => {
  await show(`<vk-dialog open="true" title="'x'"><input id="a"/><input id="b" autofocus=""/></vk-dialog>`)
  expect(at().id).toBe('b')
})

describe('create', () => {
  const xml = `<div><vk-create text="'New'" action="make" disabled="!state.name" t-on-done="(ev) => state.done = ev.detail" t-on-cancel="() => state.cancelled = true"><input id="name" t-model="state.name" autofocus=""/><input id="file" type="file"/></vk-create></div>`
  const page = async (make: () => Promise<unknown>, state = {}) => {
    const shown = await show(xml, { name: 'tandem', done: null, cancelled: false, ...state })
    Object.assign(shown, { make: shown.useAction(make, { inline: true }) })
    shown.render()
    await settled()
    await click(find(shown, '[data-create-open] button'))
    return shown
  }

  test('Enter creates, then the window closes and says what was made', async () => {
    const shown = await page(async () => 214)
    expect(at().id).toBe('name')
    await press('Enter')
    expect(shown.state.done).toBe(214)
    expect(shown.querySelector('[role=dialog]')).toBeNull()
  })

  test('a failure shows in the window, which stays', async () => {
    const told = spyOn(console, 'error').mockImplementation(() => {})
    const shown = await page(async () => Promise.reject(new Error('full')))
    await click(find(shown, '[data-create-submit] button'))
    expect(find(shown, '[data-create-error]').textContent).toContain('does not answer')
    expect(shown.state.done).toBeNull()
    // Open again, it starts anew.
    await click(find(shown, '[data-create-cancel] button'))
    expect(shown.state.cancelled).toBe(true)
    await click(find(shown, '[data-create-open] button'))
    expect(shown.querySelector('[data-create-error]')).toBeNull()
    told.mockRestore()
  })

  test('nothing is sent while it is not ready, nor by the keys of a file field; giving up a file keeps it open', async () => {
    let made = 0
    const shown = await page(async () => void made++, { name: '' })
    await press('Enter')
    shown.state.name = 'x'
    await settled()
    await press('Enter', find(shown, '#file'))
    expect(made).toBe(0)
    find(shown, '#file').dispatchEvent(new Event('cancel', { bubbles: true }))
    await settled()
    expect(shown.querySelector('[role=dialog]')).not.toBeNull()
    expect(shown.state.cancelled).toBe(false)
  })

  test('with an address it is a link; opened by the page it has no button', async () => {
    const shown = await show(`<div><vk-create href="'/new'" text="'New'"/><vk-create text="'New'" open="true" button="false">x</vk-create></div>`)
    expect(find(shown, 'a').getAttribute('href')).toBe('/new')
    expect(all(shown, '[data-create-open]')).toHaveLength(1)
    expect(all(shown, '[role=dialog]')).toHaveLength(1)
  })
})

describe('the question before something is done', () => {
  const question = () => find(document.body, '[role=alertdialog]')

  test('is answered by its buttons, once, and leaves nothing behind', async () => {
    const asked = ask({ title: 'Remove?', text: 'For good.', confirm: 'Remove' })
    await settled()
    expect(words(question())).toBe('Remove? For good. Cancel Remove')
    expect(find(question(), '[data-confirm] button').className).toContain('danger')
    find(question(), '[data-confirm] button').click()
    expect(await asked).toBe(true)
    expect(document.querySelector('vk-confirm')).toBeNull()
  })

  test('Escape says no; a sentence alone is no danger', async () => {
    const asked = ask('Go on?')
    await settled()
    expect(find(question(), '[data-confirm] button').className).toContain('primary')
    await press('Escape')
    expect(await asked).toBe(false)
  })

  test('an action asks it', async () => {
    let ran = false
    const page = await show(`<vk-button text="'Remove'" action="act"/>`)
    Object.assign(page, { act: page.useAction(async () => void (ran = true), { confirm: 'Sure?' }) })
    page.render()
    await settled()
    await click(find(page, 'button'))
    expect(ran).toBe(false)
    await click(find(question(), '[data-confirm] button'))
    expect(ran).toBe(true)
  })
})
