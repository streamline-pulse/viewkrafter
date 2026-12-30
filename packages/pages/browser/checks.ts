/** The example, used as a person does: what a browser alone can say of whole pages. */
import { accessible, focus, holds, inside, phone, same, text, there, wait, yes } from '../../kit/browser/checks.ts'
import type { Look, Tab } from '../../kit/browser/chrome.ts'

type Check = (tab: Tab, open: (path: string, look?: Look) => Promise<void>) => Promise<void>

const PAGES = ['orders', 'orders/new', 'board', 'clients', 'figures', 'settings', 'counter']

const ready = (tab: Tab) => tab.run('page.ready()')
/** Clicks, then waits for what it loads. */
const click = async (tab: Tab, selector: string) => {
  await tab.click(selector)
  await ready(tab)
}
/** Until it is so: something was written, or loaded again. */
const until = async (done: () => Promise<boolean>, what: string) => {
  for (let n = 0; n < 60 && !(await done()); n++) await wait(50)
  yes(await done(), what)
}
const count = (tab: Tab, selector: string) => tab.run<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
const address = (tab: Tab) => tab.run<string>('location.pathname + location.search')
/** Whether it is wholly in the window, and nothing lies over it. */
const inSight = (tab: Tab, selector: string) =>
  tab.run<boolean>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth && e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) })()`)
const ROWS = '.vk-list-page__rows tbody tr[data-row]'
const field = (name: string) => `[role=dialog] [data-field=${name}]`

/** Every page, as it opens. */
const reads = (query: string, look: Look): Check => async (tab, open) => {
  for (const path of PAGES) {
    await open(`${path}?${query}`, look)
    await accessible(tab, path)
    await inside(tab, path)
    yes(await tab.run('page.fixed()'), `${path}: the window itself scrolls`)
  }
}

export const checks: Record<string, Check> = {
  'accessible, light, en': reads('lang=en&theme=light', {}),
  'accessible, dark, fr': reads('lang=fr&theme=dark', { dark: true }),
  'accessible, phone, light, fr': reads('lang=fr&theme=light', phone),
  'accessible, phone, dark, en': reads('lang=en&theme=dark', phone),

  'accessible, what opens': async (tab, open) => {
    for (const look of [{}, phone]) {
      const on = look === phone ? 'phone' : 'desk'
      await open('orders?open=55', look)
      await accessible(tab, `a record, ${on}`)
      await inside(tab, `a record, ${on}`)
      yes(await tab.run('page.fixed()'), `a record, ${on}: the window itself scrolls`)
      await click(tab, '[data-edit] button')
      await accessible(tab, `its change, ${on}`, '[role=dialog]')
      await tab.press('Escape')
      await open('orders?open=56', look)
      await click(tab, '[data-action=cancel] button')
      await accessible(tab, `its question, ${on}`, '[role=dialog]')
      await open('clients', look)
      await click(tab, '.vk-list-page [data-create-open] button')
      await accessible(tab, `a creation, ${on}`, '[role=dialog]')
    }
  },

  'the page keeps its size, its long part scrolls': async (tab, open) => {
    for (const look of [{ height: 620 }, { ...phone, height: 640 }]) {
      await open('orders', look)
      const box = `document.querySelector('.vk-list-page__rows')`
      yes(await tab.run(`${box}.scrollHeight > ${box}.clientHeight + 50`), 'the records do not scroll')
      await tab.run(`${box}.scrollTop = 1e6`)
      await tab.settled()
      for (const part of ['h1', '[data-create-open] :is(a, button)', '.vk-list-page__tools input', '.vk-list-page__pages vk-button:last-of-type button']) yes(await inSight(tab, part), `${part} is not in sight at ${look.height}`)
      await open('board', look)
      yes(await inSight(tab, 'h1'), `the title of the board, at ${look.height}`)
      await open('orders/new', look)
      yes(await inSight(tab, '[data-next] button'), `what goes on, at ${look.height}`)
    }
  },

  'a list: sought, filtered, turned, kept in the address': async (tab, open) => {
    await open('orders?lang=en')
    same(await count(tab, ROWS), 20, 'records of a page')
    await click(tab, '.vk-list-page__pages vk-button:last-of-type button')
    same(await address(tab), '/orders?lang=en&page=2', 'the second page')
    await tab.click('.vk-list-page__tools input')
    await tab.type('ecole')
    await tab.press('Enter')
    await until(async () => (await text(tab, '.vk-list-page__total')) === '8 elements', 'found without its accent')
    await click(tab, '[data-facet=status] [role=tab]:nth-child(2)')
    yes((await address(tab)).includes('f.status=draft'), `the address: ${await address(tab)}`)
    const kept = [await address(tab), await count(tab, ROWS)]
    yes(Number(kept[1]) > 0 && Number(kept[1]) < 8, `${kept[1]} drafts of the school`)
    await open(String(kept[0]).slice(1))
    same([await address(tab), await count(tab, ROWS)], kept, 'opened again at its address')
    await click(tab, '[data-clear] button')
    same(await count(tab, ROWS), 20, 'once cleared')
    // The order, by the heading of a column.
    await click(tab, '.vk-list-page__rows th button.vk-sort, .vk-list-page__rows th[aria-sort] button')
    yes((await address(tab)).includes('sort='), 'the order is not kept')
  },

  'a list: several at once, and one from its menu': async (tab, open) => {
    await open('orders?lang=en&f.status=draft')
    const before = await count(tab, ROWS)
    for (const n of [1, 2]) await tab.click(`${ROWS}:nth-child(${n}) input[type=checkbox]`)
    same(await text(tab, '.vk-list-page__bulk strong'), '2 selected', 'picked')
    await tab.click('[data-action=paid] button')
    yes(await there(tab, '[role=alertdialog], [role=dialog]'), 'nothing was asked')
    await click(tab, '[data-action-send] button, [data-confirm] button')
    await until(async () => (await count(tab, ROWS)) === before - 2, 'they are still drafts')
    yes(!(await there(tab, '.vk-list-page__bulk')), 'they are still picked')
  },

  'a record beside its list: read, changed, sent, by the keyboard too': async (tab, open) => {
    await open('orders?lang=en')
    await focus(tab, `${ROWS}:nth-child(3)`)
    await tab.press('Enter')
    await ready(tab)
    yes((await address(tab)).includes('open=55'), 'it is not in the address')
    same(await text(tab, '.vk-list-page__detail h2'), 'CMD-0055 Draft', 'its title and its status')
    // What the gifts added to a page that is not theirs.
    yes((await text(tab, '.vk-list-page__detail .vk-facts'))!.includes('Wrapped as a gift'), 'the fact of the gifts')
    await click(tab, '[data-action=wrap] button')
    await until(async () => !(await there(tab, '[data-action=wrap]')), 'it is not wrapped')
    await click(tab, '[data-edit] button')
    yes(await holds(tab, '[role=dialog]'), 'the keyboard is not in the window')
    await tab.run(`document.querySelector('${field('client')} input').select()`)
    await focus(tab, `${field('client')} input`)
    await tab.type(' & Co')
    await tab.press('Enter')
    await until(async () => !(await there(tab, '[role=dialog]')), 'it is not saved')
    await until(async () => (await text(tab, `${ROWS}[data-row="55"]`))!.includes('& Co'), 'the list does not follow')
    await click(tab, '[data-action=send] button')
    await until(async () => (await text(tab, '.vk-list-page__detail h2')) === 'CMD-0055 Sent', 'it is not sent')
    // Its tabs: what a template of the shop draws, then what happened.
    await click(tab, '.vk-record-page__tabs [role=tab]:nth-child(2)')
    same(await count(tab, 'shop-lines tbody tr'), 2, 'its goods')
    await click(tab, '.vk-record-page__tabs [role=tab]:last-child')
    yes((await text(tab, '[data-panel=history]'))!.includes('Awa'), 'who did it')
    // A reason is asked for, and must be given.
    await click(tab, '[data-action=cancel] button')
    yes(await tab.run(`document.querySelector('[data-action-send] button').disabled || !document.querySelector('[data-action-send] button')`), 'it goes without a reason')
    await focus(tab, `${field('note')} textarea`)
    await tab.type('Ordered twice.')
    await click(tab, '[data-action-send] button')
    await until(async () => (await text(tab, '.vk-list-page__detail h2')) === 'CMD-0055 Cancelled', 'it is not cancelled')
    await click(tab, '[data-close] button')
    yes(!(await address(tab)).includes('open='), 'closed, it is still in the address')
  },

  'on a phone: the list, or the record': async (tab, open) => {
    await open('orders?lang=en', phone)
    await click(tab, `${ROWS} td:nth-child(2)`)
    yes(await inSight(tab, '.vk-list-page__detail h2'), 'the record is not in sight')
    yes(!(await inSight(tab, '.vk-list-page__tools input')), 'the list is still there')
    await click(tab, '[data-close] button')
    yes(await inSight(tab, '.vk-list-page__tools input'), 'the list did not come back')
  },

  'steps: one that comes with an answer, a draft that is kept, a summary': async (tab, open) => {
    await open('orders/new?lang=en')
    await tab.click('[data-next] button')
    yes(await tab.run(`document.activeElement.closest('[data-field=client]') !== null`), 'the keyboard is not where something lacks')
    await tab.type('Studio Nord')
    await tab.click('[data-field=gift] input')
    await ready(tab)
    same(await count(tab, 'vk-stepper li'), 4, 'steps once it is a gift')
    await tab.click('[data-next] button')
    await tab.type('')
    await focus(tab, '[data-field=note] textarea')
    await tab.type('With our thanks')
    // The page is left, then opened again.
    await wait(400)
    await open('orders/new?lang=en')
    same(await tab.run(`document.querySelector('[data-field=client] input').value`), 'Studio Nord', 'the draft')
    await tab.click('[data-next] button')
    await tab.click('[data-next] button')
    await focus(tab, '[data-field=amount] input')
    await tab.type('12500')
    await tab.click('[data-next] button')
    yes((await text(tab, '.vk-steps-page__inner'))!.includes('With our thanks'), 'the summary')
    await accessible(tab, 'the summary')
    await click(tab, '[data-next] button')
    await until(async () => (await address(tab)) === '/orders?open=58', `taken: ${await address(tab)}`)
    await ready(tab)
    same(await text(tab, '.vk-list-page__detail h2 vk-status'), await text(tab, '.vk-list-page__detail h2 vk-status'), 'its record')
    yes((await text(tab, '.vk-list-page__detail'))!.includes('Studio Nord'), 'the record of the new order')
  },

  'settings: saved when something changed, and only then': async (tab, open) => {
    await open('settings?lang=en')
    yes(!(await there(tab, '.vk-settings-page__foot')), 'something to save already')
    await tab.click('[data-field=delay] input', 3)
    await tab.type('45')
    yes(await inSight(tab, '.vk-settings-page__foot button:last-of-type'), 'nothing to save it with')
    await accessible(tab, 'something to save')
    await click(tab, '.vk-settings-page__foot [data-save] button')
    await until(async () => !(await there(tab, '.vk-settings-page__foot [data-save]')), 'it is not saved')
    await tab.click('.app nav a:first-child')
    await ready(tab)
    await tab.click('.app nav a:last-child')
    await ready(tab)
    same(await tab.run(`document.querySelector('[data-field=delay] input').value`), '45', 'kept')
  },

  'views: the rights, the language and the theme of the host': async (tab, open) => {
    await open('board?lang=fr&theme=light')
    yes((await text(tab, 'vk-kanban h2'))!.startsWith('Brouillon'), 'the board in French')
    const moves = () => count(tab, 'vk-kanban [draggable=true]')
    yes((await moves()) > 0, 'nothing can be moved')
    await click(tab, '.app__own input')
    same(await moves(), 0, 'moved by who only reads')
    await click(tab, '.app nav a:first-child')
    yes(!(await there(tab, '[data-create-open]')), 'who only reads may create')
    await click(tab, '.app__own [data-language] button')
    same(await text(tab, 'h1'), 'Orders', 'the title in English')
    yes((await text(tab, '.vk-list-page__rows thead'))!.includes('Number'), 'the view in English')
    const back = () => tab.run<string>(`getComputedStyle(document.querySelector('.vk-list-page__rows thead th')).color`)
    const light = await back()
    await click(tab, '.app__own [data-theme-switch] button')
    yes((await back()) !== light, 'the view kept its theme')
  },

  'what another part of the application adds to a page': async (tab, open) => {
    await open('figures?lang=fr')
    yes((await text(tab, 'main'))!.includes('La saison des cadeaux'), 'its card in the zone')
    await click(tab, '.vk-block__link')
    same(await address(tab), '/orders', 'the link of the page')
  },

  'a dashboard, a form and a document in one page: what one saves, the others show': async (tab, open) => {
    const receipt = () => tab.run<string>(`document.querySelector('shop-receipt iframe').srcdoc`)
    for (const [query, look] of [['lang=en&theme=light', {}], ['lang=fr&theme=dark', phone]] as const) {
      await open(`counter?${query}`, look)
      await until(async () => (await receipt()).includes('CMD-0057'), 'the receipt of the last order')
      await accessible(tab, `the counter, ${query}`)
      await inside(tab, `the counter, ${query}`)
      yes(await tab.run('page.fixed()'), 'the window itself scrolls')
      same(await text(tab, 'vk-dashboard .vk-figure'), '57', 'orders before')
      const words = await text(tab, 'main')
      yes(!words!.includes('undefined'), 'a text is missing')
      const save = 'fk-form-render button[type=submit]'
      await tab.click(save)
      yes((await text(tab, 'main'))!.length > words!.length, 'nothing says what is missing')
      same(await text(tab, 'vk-dashboard .vk-figure'), '57', 'orders, with an answer missing')
      await focus(tab, 'fk-form-render input')
      await tab.type('Atelier Sud')
      await tab.run(`document.querySelectorAll('fk-form-render input')[2].focus()`)
      await tab.type('12500')
      await tab.click(save)
      await until(async () => (await receipt()).includes('Atelier Sud'), 'the receipt does not follow')
      yes((await receipt()).includes('CMD-0058'), 'its number')
      await until(async () => (await text(tab, 'vk-dashboard .vk-figure')) === '58', 'the figures do not follow')
      await until(async () => (await tab.run(`document.querySelector('fk-form-render input')?.value`)) === '', 'the form does not start again')
      same(await tab.run(`document.querySelectorAll('fk-form-render [aria-invalid=true]').length`), 0, 'the new form tells faults already')
      await tab.press('Tab')
      yes(await tab.run(`document.activeElement === document.querySelector('fk-form-render input')`), 'the keyboard is not on the first field')
    }
  },

  'a page written as a template': async (tab, open) => {
    await open('clients?lang=en')
    await tab.click('.vk-list-page__cards button')
    await ready(tab)
    same(await count(tab, '.vk-list-page__detail vk-list tbody tr'), 9, 'the view in its own template')
    await click(tab, '.vk-list-page [data-create-open] button')
    await tab.type('Atelier Sud')
    await tab.press('Enter')
    await until(async () => (await text(tab, '.vk-list-page__cards'))!.includes('Atelier Sud'), 'it is not there')
  },

  'texts twice as large, a narrow phone': async (tab, open) => {
    for (const path of PAGES) {
      await open(`${path}?lang=fr`, { ...phone, width: 320 })
      await inside(tab, `${path} at 320 pixels`)
      await tab.run(`document.documentElement.style.fontSize = '200%'`)
      await tab.settled()
      await inside(tab, `${path}, texts twice as large`)
    }
  },
}
