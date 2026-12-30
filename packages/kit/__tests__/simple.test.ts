import { afterEach, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { addStatuses } from '../lib/index.ts'
import { all, begin, click, find, later, press, settled, show, type, words, type Page } from './helpers.ts'

const went: string[] = []
beforeAll(() => begin({ navigate: (to) => void went.push(to) }))
afterEach(() => document.body.replaceChildren())

describe('icon', () => {
  test('is silent, or says its label', async () => {
    const page = await show(`<div><vk-icon name="'x'"/><vk-icon name="'x'" size="20" label="'Late'"/></div>`)
    const [bare, named] = all(page, 'vk-icon')
    expect(find(bare, 'svg').getAttribute('aria-hidden')).toBe('true')
    expect(words(bare)).toBe('')
    expect(words(named)).toBe('Late')
    expect(named.style.getPropertyValue('--vk-icon-size')).toBe('20px')
  })

  test('an icon nobody added is a question mark, said once in the console', async () => {
    const warned = spyOn(console, 'warn').mockImplementation(() => {})
    const page = await show(`<div><vk-icon name="'nowhere'"/><vk-icon name="'nowhere'"/></div>`)
    expect(all(page, 'svg')).toHaveLength(2)
    expect(warned).toHaveBeenCalledTimes(1)
    warned.mockRestore()
  })
})

describe('button', () => {
  test('runs its action, busy meanwhile, once', async () => {
    let ran = 0
    let end = () => {}
    const page = await show(`<vk-button text="'Save'" action="save"/>`, {}, {})
    const save = page.useAction(() => new Promise<void>((done) => (ran++, (end = done))))
    Object.assign(page, { save })
    page.render()
    await settled()
    const button = find<HTMLButtonElement>(page, 'button')
    await click(button)
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    await click(button)
    end()
    await settled()
    expect(ran).toBe(1)
    expect(button.disabled).toBe(false)
    expect(button.hasAttribute('aria-busy')).toBe(false)
  })

  test('of several that share an action, only the one that runs is busy', async () => {
    const page = await show(`<div><vk-button t-foreach="[1, 2]" t-as="n" t-key="n" text="n" action="{ busy: true, pending: 2, run: null }" args="[n]"/></div>`)
    expect(all<HTMLButtonElement>(page, 'button').map((b) => b.disabled)).toEqual([false, true])
  })

  test('a link opens a page of the application in place, and leaves the browser the rest', async () => {
    const page = await show(`<div><vk-button href="'/repairs'" text="'a'"/><vk-button href="'https://example.org'" text="'b'"/><vk-button href="'//example.org'" text="'c'"/><vk-button href="'/x'" disabled="true" text="'d'"/></div>`)
    const [mine, theirs, tricky] = all(page, 'a')
    // Whether the button took the click for itself; the page here opens nothing.
    const taken: boolean[] = []
    page.addEventListener('click', (e) => (taken.push(e.defaultPrevented), e.preventDefault()))
    await click(mine, { metaKey: true })
    expect(went).toEqual([])
    await click(mine)
    await click(theirs)
    await click(tricky)
    expect(went).toEqual(['/repairs'])
    expect(taken).toEqual([false, true, false, false])
    expect(all(page, 'a')).toHaveLength(3)
    expect(find<HTMLButtonElement>(page, 'button').disabled).toBe(true)
  })

  test('its shape, its name and whether it is pressed', async () => {
    const page = await show(`<div><vk-button icon="'x'" size="'sm'" variant="'ghost'" label="'Close'"/><vk-button text="'Follow'" pressed="false" block="true"/></div>`)
    const [icon, toggle] = all(page, 'button')
    expect(icon.className).toBe('vk-btn vk-btn--ghost vk-btn--sm vk-btn--icon')
    expect(icon.getAttribute('aria-label')).toBe('Close')
    expect(icon.hasAttribute('aria-pressed')).toBe(false)
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.closest('vk-button')!.hasAttribute('block')).toBe(true)
  })
})

describe('badge and status', () => {
  test('a status reads in the language of the person, from its kind first', async () => {
    addStatuses({ 'loan:open': { tone: 'info', label: { en: 'Lent', fr: 'Prêté' } }, odd: { tone: 'danger', label: 'Odd' } })
    const page = await show(`<div><vk-status value="'open'"/><vk-status value="'open'" kind="'loan'"/><vk-status value="'open'" kind="'other'"/><vk-status value="'odd'"/><vk-status value="'unheard'"/><vk-status value="'open'" label="'Mine'"/></div>`)
    expect(all(page, 'vk-status').map(words)).toEqual(['To do', 'Lent', 'To do', 'Odd', 'unheard', 'Mine'])
    document.documentElement.lang = 'fr'
    page.render()
    all<Page>(page, 'vk-status').forEach((s) => s.render())
    await settled()
    expect(all(page, 'vk-status').map(words).slice(0, 2)).toEqual(['À traiter', 'Prêté'])
    document.documentElement.lang = 'en'
  })

  test('a badge has the class of its tone', async () => {
    const page = await show(`<vk-badge tone="'warning'" label="'Late'" title="'Two days'"/>`)
    expect(find(page, '.vk-badge--warning').title).toBe('Two days')
  })
})

test('a card is named by its title and draws only the parts it has', async () => {
  const page = await show(`<div><vk-card title="'Repair'" description="'Today'"><t t-set-slot="footer">end</t>body</vk-card><vk-card>alone</vk-card></div>`)
  const [full, bare] = all(page, 'section')
  expect(words(document.getElementById(full.getAttribute('aria-labelledby')!))).toBe('Repair')
  expect(words(find(full, '.vk-card__foot'))).toBe('end')
  expect(words(bare)).toBe('alone')
  expect(bare.querySelector('header, footer')).toBeNull()
  expect(bare.hasAttribute('aria-labelledby')).toBe(false)
})

describe('tabs', () => {
  const xml = `<vk-tabs label="'Repair'" items="[{key:'a',label:'A',panel:'p'},{key:'b',label:'B',count:0},{key:'c',label:'C'}]" active="state.at" t-on-change="(ev) => state.at = ev.detail"/>`

  test('a click chooses; Tab reaches the chosen one only', async () => {
    const page = await show(xml, { at: 'a' })
    const tabs = all(page, '[role=tab]')
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    expect(tabs[0].getAttribute('aria-controls')).toBe('p')
    expect(words(tabs[1])).toBe('B 0')
    await click(tabs[1])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
  })

  test('the arrows, Home and End go from one to the other', async () => {
    const page = await show(xml, { at: 'a' })
    find(page, '[role=tab]').focus()
    const seen: string[] = []
    for (const key of ['ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home']) {
      await press(key)
      expect((document.activeElement as HTMLElement).dataset.tab).toBe(page.state.at)
      seen.push(page.state.at)
    }
    expect(seen).toEqual(['b', 'c', 'a', 'c', 'a'])
  })

  test('with nothing chosen, Tab reaches the first', async () => {
    const page = await show(xml, { at: 'gone' })
    expect(all(page, '[tabindex="0"]').map(words)).toEqual(['A'])
  })
})

describe('pager', () => {
  test('goes to the page before and after, never past an end', async () => {
    const page = await show(`<vk-pager page="state.page" pages="2" total="1" t-on-page="(ev) => state.page = ev.detail"/>`, { page: 1 })
    const [before, after] = all<HTMLButtonElement>(page, 'button')
    expect(words(find(page, '[role=status]'))).toBe('Page 1 of 2 · 1 item')
    expect([before.disabled, after.disabled]).toEqual([true, false])
    await click(after)
    expect(page.state.page).toBe(2)
    expect([before.disabled, after.disabled]).toEqual([false, true])
  })
})

describe('search', () => {
  test('tells what is typed once the person stops, at once on Enter, and once', async () => {
    const page = await show(`<form t-on-submit="() => state.sent = true"><vk-search value="state.q" delay="300" t-on-search="(ev) => heard(ev.detail)"/></form>`, { q: '', sent: false }, { heard: (q: string) => heard.push(q) })
    const field = find<HTMLInputElement>(page, 'input')
    await type(field, 'ch')
    await type(field, 'chain')
    expect(heard).toEqual([])
    await later(360)
    expect(heard).toEqual(['chain'])
    await type(field, 'saddle')
    expect(await press('Enter', field)).toBe(false)
    await later(360)
    expect(heard).toEqual(['chain', 'saddle'])
    // What browsers send by themselves stays inside.
    field.dispatchEvent(new Event('search', { bubbles: true }))
    expect(heard).toHaveLength(2)
    expect(page.state.sent).toBe(false)
    expect(field.getAttribute('aria-label')).toBe('Search…')
  })
  const heard: string[] = []
})

test('a breadcrumb: links, and the page itself', async () => {
  went.length = 0
  const page = await show(`<vk-breadcrumb items="[{label:'Workshop',to:'/w'},{label:'Repairs'},{label:'Tandem',to:'/t'}]"/>`)
  expect(all(page, 'a').map(words)).toEqual(['Workshop'])
  expect(words(find(page, '[aria-current=page]'))).toBe('Tandem')
  expect(find(page, 'nav').getAttribute('aria-label')).toBe('Breadcrumb')
  await click(find(page, 'a'))
  expect(went).toEqual(['/w'])
})

test('empty, skeleton, stat and avatar say what they are', async () => {
  const page = await show(`<div><vk-empty title="'None'" description="'Yet'"/><vk-skeleton lines="3"/><vk-stat label="'Late'" value="2"/><vk-avatar name="'awa martin junior'"/><vk-avatar/></div>`)
  expect(words(find(page, 'vk-empty'))).toBe('None Yet')
  expect(find(page, 'vk-empty').querySelector('.vk-empty__actions')).toBeNull()
  expect(all(page, '.vk-skeleton')).toHaveLength(3)
  expect(words(find(page, 'vk-skeleton [role=status]'))).toBe('Loading…')
  expect(words(find(page, 'vk-stat'))).toBe('Late 2')
  expect(find(page, 'vk-stat').querySelector('svg')).toBeNull()
  const [known, unknown] = all(page, '.vk-avatar')
  expect([words(known), known.getAttribute('aria-label')]).toEqual(['AM', 'awa martin junior'])
  expect(words(unknown)).toBe('?')
})

test('an alert interrupts only for a failure', async () => {
  const page = await show(`<div><vk-alert text="'a'"/><vk-alert tone="'danger'" title="'b'" text="'c'"><t t-set-slot="actions">d</t></vk-alert></div>`)
  expect(all(page, '.vk-alert').map((a) => a.getAttribute('role'))).toEqual(['status', 'alert'])
  expect(words(all(page, '.vk-alert')[1])).toBe('b c d')
})

describe('async', () => {
  test('its place, its failure with a way to try again, nothing, then the data', async () => {
    let again = 0
    const of = { loading: true, value: undefined as unknown, error: '', reload: () => void again++ }
    const page = await show(`<vk-async of="state.of" empty="state.of.value === 0" empty-title="'None'">Here</vk-async>`, { of })
    const change = async (next: object) => {
      page.state.of = { ...of, loading: false, ...next }
      await settled()
    }
    expect(all(page, '.vk-skeleton')).toHaveLength(3)
    await change({ error: 'No answer' })
    expect(words(find(page, '[role=alert]'))).toBe('No answer Try again')
    await click(find(page, 'button'))
    expect(again).toBe(1)
    await change({ value: 0 })
    expect(words(page)).toBe('None')
    await change({ value: 1 })
    expect(words(page)).toBe('Here')
    // What was loaded stays under a later failure, and while it loads again.
    await change({ value: 1, error: 'No answer' })
    expect(words(page)).toBe('No answer Try again Here')
    await change({ value: 1, loading: true })
    expect(words(page)).toBe('Here')
  })
})

test('a timeline tells its moments in order, with their statuses', async () => {
  const page = await show(`<vk-timeline label="'Story'" items="[{title:'In',meta:'Monday'},{title:'Out',status:'done'}]"><t t-set-slot="item"><em t-esc="slotProps.title"/></t></vk-timeline>`)
  expect(find(page, 'ol').getAttribute('aria-label')).toBe('Story')
  expect(all(page, 'li').map(words)).toEqual(['In Monday In', 'Out Done Out'])
})

describe('copy', () => {
  test('copies, says so, and tells when it could not', async () => {
    const told = spyOn(console, 'error').mockImplementation(() => {})
    let kept = ''
    const clipboard = { writeText: async (text: string) => void (kept = text) }
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard })
    const page = await show(`<vk-copy value="'R-214'" label="'the number'"/>`)
    expect(find(page, 'button').getAttribute('aria-label')).toBe('Copy the number')
    await click(find(page, 'button'))
    expect(kept).toBe('R-214')
    expect(words(find(page, '[role=status]'))).toBe('Copied')
    clipboard.writeText = async () => Promise.reject(new Error('refused'))
    await click(find(page, 'button'))
    expect(words(find(document.body, '.vk-notice'))).toBe('It could not be copied.')
    told.mockRestore()
  })
})

describe('help', () => {
  test('the host says where a page opens; without it the sentence stands alone', async () => {
    const page = await show(`<div><vk-help text="'Late?'" page="'late'"/><vk-help text="'Late?'" href="'/doc'" link="'Read'"/></div>`)
    const [bare, linked] = all(page, 'vk-help')
    expect(bare.querySelector('a')).toBeNull()
    expect(find<HTMLAnchorElement>(linked, 'a').getAttribute('href')).toBe('/doc')
    expect(words(linked)).toBe('Late? Read')
  })
})
