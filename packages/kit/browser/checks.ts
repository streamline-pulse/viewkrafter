/** What a browser alone can say: contrasts, sizes, the real keyboard, what lies over what. */
import type { Look, Tab } from './chrome.ts'
import { Fail } from './drive.ts'

type Open = (query: string, look?: Look) => Promise<void>
type Check = (tab: Tab, open: Open) => Promise<void>

export const same = (got: unknown, wanted: unknown, what: string) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(wanted)]
  if (a !== b) throw new Fail(`${what}: ${a}, not ${b}`)
}
export const yes = (got: unknown, what: string) => {
  if (!got) throw new Fail(what)
}

interface Fault {
  rule: string
  what: string
  where: string[]
}
export async function accessible(tab: Tab, when: string, within = 'body'): Promise<void> {
  const faults = await tab.run<Fault[]>(`page.faults(${JSON.stringify(within)})`)
  if (faults.length) throw new Fail(`${when}\n${faults.map((f) => `  ${f.rule}: ${f.what}\n${f.where.slice(0, 6).map((w) => `    ${w}`).join('\n')}`).join('\n')}`)
}
export const inside = async (tab: Tab, when: string) => same(await tab.run('page.wide()'), [], `${when}, past the edge`)

export const text = (tab: Tab, selector: string) => tab.run<string>(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`)
export const there = (tab: Tab, selector: string) => tab.run<boolean>(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
export const focus = (tab: Tab, selector: string) => tab.run(`document.querySelector(${JSON.stringify(selector)}).focus()`)
export const holds = (tab: Tab, selector: string) => tab.run<boolean>(`Boolean(document.querySelector(${JSON.stringify(selector)})?.contains(document.activeElement))`)
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const phone: Look = { width: 375, height: 760, phone: true }

/** Every example, then those that open something, opened. */
const reads = (lang: string, look: Look, theme: string): Check => async (tab, open) => {
  await open(`lang=${lang}&theme=${theme}`, look)
  await accessible(tab, 'closed')
  await inside(tab, 'closed')
  for (const name of ['dialog', 'sheet', 'create', 'confirm']) {
    await tab.click(`#${name} button`)
    yes(await there(tab, '[role=dialog], [role=alertdialog]'), `${name} did not open`)
    await accessible(tab, `${name}, opened`, `#${name === 'confirm' ? 'all, vk-confirm' : name}`.replace('#all, ', ''))
    await inside(tab, `${name}, opened`)
    await tab.press('Escape')
    yes(!(await there(tab, '[role=dialog], [role=alertdialog]')), `${name} did not close`)
  }
  for (const n of [1, 2]) {
    await tab.click(`#select .vk-grid-2 > :nth-child(${n}) button`)
    await accessible(tab, `select ${n}, opened`, '#select')
    await inside(tab, `select ${n}, opened`)
    await tab.press('Escape')
  }
  await tab.click('#split [data-panel-hide]')
  await accessible(tab, 'split, right pane hidden', '#split')
  await tab.click('#split [data-panel-show]')
}

export const checks: Record<string, Check> = {
  'accessible, light, en': reads('en', {}, 'light'),
  'accessible, dark, fr': reads('fr', { dark: true }, 'auto'),
  'accessible, phone, light, fr': reads('fr', phone, 'light'),
  'accessible, phone, dark, en': reads('en', phone, 'dark'),

  'what every implementation answers alike': async (tab, open) => {
    await open('only=none')
    same(await tab.run('page.shared()'), [], 'answered otherwise')
  },

  'a narrow phone and large texts': async (tab, open) => {
    await open('lang=fr', { ...phone, width: 320 })
    await inside(tab, 'at 320 pixels')
    // Texts twice as large, as WCAG 1.4.4 has it.
    await tab.run(`document.documentElement.style.fontSize = '200%'`)
    await tab.settled()
    await inside(tab, 'at 320 pixels, texts twice as large')
  },

  'contrast with colours of a project': async (tab, open) => {
    for (const theme of ['light', 'dark']) {
      await open(`only=button&theme=${theme}`)
      for (const color of ['#f5c518', '#1f5d3a', '#7a1fa2', '#00a3c4', '#000000', '#ffffff', '#767676']) {
        await tab.run(`document.documentElement.style.setProperty('--vk-color-primary', '${color}')`)
        const [ratio] = await tab.run<number[]>(`(() => {
          const lum = (c) => { const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const [r, g, b] = Array.from(canvas.getImageData(0, 0, 1, 1).data, (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
          const style = getComputedStyle(document.querySelector('.vk-btn--primary')); const [a, b] = [lum(style.color), lum(style.backgroundColor)]; return [(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)] })()`)
        yes(ratio >= 4.5, `${color} on ${theme}: ${ratio.toFixed(2)}`)
      }
    }
  },

  'the keyboard shows where it is, everywhere': async (tab, open) => {
    await open('')
    const seen = new Set<string>()
    for (let n = 0; n < 120; n++) {
      await tab.press('Tab')
      const at = await tab.run<{ what: string; seen: boolean; hidden: boolean }>('page.focused()')
      if (at.hidden) break
      yes(at.seen, `nothing shows on ${at.what}`)
      seen.add(at.what)
    }
    yes(seen.size > 45, `only ${seen.size} reached`)
  },

  'windows: keyboard inside, back where it was': async (tab, open) => {
    for (const name of ['dialog', 'sheet']) {
      await open(`only=${name}`)
      await focus(tab, `#${name} button`)
      await tab.press('Enter')
      yes(await there(tab, '[role=dialog]'), `${name}: Enter did not open it`)
      for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await tab.press(key)
        yes(await holds(tab, '[role=dialog]'), `${name}: ${key} left it for ${JSON.stringify(await tab.run('page.focused()'))}`)
      }
      await tab.press('Escape')
      yes(!(await there(tab, '[role=dialog]')), `${name}: Escape did not close it`)
      yes(await holds(tab, `#${name} vk-button`), `${name}: the keyboard did not come back`)
    }
  },

  'windows: a double click, a selection, a click beside': async (tab, open) => {
    await open('only=dialog')
    const beside = { x: 8, y: 8 }
    // The button lies where the veil will be.
    await tab.click('#dialog button', 2)
    await tab.settled()
    yes(await there(tab, '[role=dialog]'), 'the second click of the double click closed it')
    await wait(550)
    const at = await tab.place('.vk-dialog__title')
    await tab.mouse('mousePressed', at)
    await tab.mouse('mouseMoved', beside)
    await tab.mouse('mouseReleased', beside)
    await tab.settled()
    yes(await there(tab, '[role=dialog]'), 'a text selected in it closed it')
    await tab.click(beside)
    yes(!(await there(tab, '[role=dialog]')), 'a click beside did not close it')
  },

  'create: Enter creates, once': async (tab, open) => {
    await open('only=create')
    await tab.click('#create button')
    await tab.type('Cargo')
    await tab.press('Enter', 'Enter')
    yes(await tab.run(`document.querySelector('[data-create-submit] button').disabled`), 'it is not busy')
    await wait(700)
    await tab.settled()
    same(await tab.run(`Array.from(document.querySelectorAll('#create li'), (li) => li.textContent)`), ['Blue tandem', 'Cargo'], 'made')
    yes(!(await there(tab, '[role=dialog]')), 'it did not close')
  },

  'select: keyboard, search, over a window': async (tab, open) => {
    await open('only=select')
    await focus(tab, '#select button')
    await tab.press('ArrowDown', 'ArrowDown', 'Enter')
    same(await text(tab, '#select button'), 'Jonas', 'chosen by the arrows')
    await tab.press(' ', 'm', 'Enter')
    same(await text(tab, '#select button'), 'Mina', 'chosen by a letter')
    await tab.press('Tab')
    // Past « nothing chosen », the second list, which has a search.
    await tab.press('ArrowDown')
    await tab.type('tand')
    await tab.press('Enter')
    same(await text(tab, '#select .vk-grid-2 > :nth-child(2) button'), 'Tandem', 'chosen by the search')
    // At the bottom of a window that scrolls, the list is whole and on top.
    await tab.run(`(() => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:40px;bottom:0;width:360px;height:120px;overflow:hidden;z-index:50'; const select = document.querySelector('#select vk-select'); box.append(select); document.body.append(box) })()`)
    await tab.settled()
    await tab.click('body > div vk-select button')
    same(
      await tab.run(`Array.from(document.querySelectorAll('body > div [role=option]'), (o) => { const b = o.getBoundingClientRect(); return o.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) })`),
      [true, true, true, true],
      'options in sight',
    )
    await tab.click('body > div [role=option]:nth-child(2)')
    same(await text(tab, 'body > div button'), 'Awa', 'chosen in the window')
  },

  'search: Enter, the cross and the form around': async (tab, open) => {
    await open('only=search')
    await tab.click('#search input')
    await tab.type('ch')
    await tab.press('Enter')
    same(await tab.run(`document.querySelectorAll('#search li').length`), 1, 'found')
    await tab.press('Escape')
    await wait(300)
    same(await tab.run(`document.querySelectorAll('#search li').length`), 4, 'found once emptied')
  },

  'table: rows, order, a wide one scrolls inside': async (tab, open) => {
    await open('only=table')
    await focus(tab, '#table tbody tr')
    await tab.press('Tab', 'Enter')
    same(await text(tab, '#table p[role=status]'), 'Opened: R-215', 'opened')
    await tab.click('#table th button')
    same(await text(tab, '#table tbody td'), 'Blue tandem', 'first once sorted')
    await tab.look(phone)
    await tab.settled()
    same(await tab.run(`document.querySelector('.vk-table-wrap').tabIndex`), 0, 'the keyboard scrolls it')
    await inside(tab, 'on a phone')
  },

  'tabs and split: arrows and mouse': async (tab, open) => {
    await open('only=tabs')
    await focus(tab, '#tabs [role=tab]')
    await tab.press('ArrowRight')
    same(await text(tab, '#tab-shown'), 'A chain, two brake pads.', 'the second tab')
    await open('only=split')
    const width = () => tab.run<number>(`document.querySelector('.vk-split__pane--side').offsetWidth`)
    const at = await tab.place('.vk-split__bar')
    same(await width(), 180, 'to begin with')
    await tab.mouse('mousePressed', at)
    await tab.mouse('mouseMoved', { x: at.x + 40, y: at.y })
    await tab.mouse('mouseReleased', { x: at.x + 40, y: at.y })
    await tab.settled()
    same(await width(), 220, 'dragged')
    await focus(tab, '.vk-split__bar')
    await tab.press('ArrowLeft')
    same(await width(), 204, 'with an arrow')
    await tab.click('[data-panel-full]')
    same(await tab.run(`document.querySelector('.vk-split__pane--full').offsetWidth === innerWidth`), true, 'the whole screen')
    await tab.press('Tab', 'Tab', 'Tab')
    yes(await holds(tab, '.vk-split__pane--full'), 'the keyboard went under the pane')
    await tab.press('Escape')
    yes(!(await there(tab, '.vk-split__pane--full')), 'Escape did not put it back')
    await open('only=split')
    same(await width(), 204, 'kept for the next visit')
  },

  'who asks for less movement has none': async (tab, open) => {
    const moving = `document.getAnimations().length`
    await open('only=skeleton', { still: false })
    yes((await tab.run<number>(moving)) > 0, 'nothing moves at all')
    await open('', { still: true })
    await tab.click('#dialog button')
    await tab.press('Escape')
    await tab.click('#button button')
    same(await tab.run(moving), 0, 'movements')
  },

  'beside the views, neither changes the other': async (tab, open) => {
    await open('lang=en')
    const alone = await tab.run<string[]>(`page.drawn('main section *')`)
    await open('lang=en&views=1')
    const beside = await tab.run<string[]>(`page.drawn('main section *')`)
    same(beside.length, alone.length, 'elements')
    const changed = alone.flatMap((one, n) => (one === beside[n] ? [] : [`${one}\n  → ${beside[n]}`]))
    if (changed.length) throw new Fail(`${changed.length} changed\n${changed.slice(0, 5).join('\n')}`)
    // The other way: what a view draws, with the kit and without.
    const views = `(async () => {
      const view = document.createElement('vk-list')
      const make = (tag, name, text, ...inside) => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; e.append(...inside); return e }
      view.append(make('table', 'vk-table clickable', '', make('thead', '', '', make('tr', '', '', make('th', '', 'A'))), make('tbody', '', '', make('tr', '', '', make('td', '', 'b')))), make('span', 'vk-badge', '3'), make('div', 'vk-pager', '', make('button', '', '2')), make('div', 'vk-empty', 'none'), make('span', 'vk-skeleton'), make('input', 'vk-search'), make('div', 'vk-card', 'c'))
      document.body.append(view)
      const read = () => page.drawn('vk-list, vk-list *', true)
      const both = read()
      // The theme stays: the views take it, by design. The rules of the components go.
      document.adoptedStyleSheets = document.adoptedStyleSheets.slice(0, 1)
      const without = read()
      return both.flatMap((one, n) => (one === without[n] ? [] : [one + '\\n  → without the kit ' + without[n]]))
    })()`
    const theirs = await tab.run<string[]>(views)
    if (theirs.length) throw new Fail(`the kit changes the views\n${theirs.join('\n')}`)
  },

  'another prefix draws the same': async (tab, open) => {
    const drawn = `page.drawn('main section *', true)`
    await open('')
    const vk = await tab.run<string[]>(drawn)
    await open('prefix=pu')
    // The page of the tests is written for \`vk\`.
    same(await tab.run(`document.querySelectorAll('[class*=vk-], [class^=vk-]').length`), 0, 'classes under the first prefix')
    const pu = await tab.run<string[]>(drawn)
    const changed = vk.flatMap((one, n) => (one === pu[n] ? [] : [`${one}\n  → ${pu[n]}`]))
    if (changed.length || vk.length !== pu.length) throw new Fail(`${changed.length} changed\n${changed.slice(0, 5).join('\n')}`)
  },
}

/** The example, a whole application: `run.ts` serves it beside the page of the components. */
export const example: Record<string, (tab: Tab, address: string) => Promise<void>> = {
  'the example: take a bike in, read it, finish it, remove it': async (tab, address) => {
    const ready = async () => {
      for (let n = 0; n < 100 && !(await there(tab, 'shop-page tbody tr[tabindex]')); n++) await wait(50)
    }
    const rows = () => tab.run<number>(`document.querySelectorAll('shop-page tbody tr[tabindex]').length`)
    const row = (n: number) => text(tab, `shop-page tbody tr:nth-child(${n}) td`)
    const loaded = async (done: () => Promise<boolean>, what: string) => {
      for (let n = 0; n < 60 && !(await done()); n++) await wait(50)
      yes(await done(), what)
    }
    await tab.look({})
    await tab.send('Page.navigate', { url: address })
    await ready()
    same(await rows(), 6, 'rows of the first page')
    await tab.click('[data-create-open] button')
    await tab.type('Triporteur')
    await tab.press('Tab')
    await tab.type('Zoé')
    await tab.press('Enter')
    await loaded(async () => (await row(1)) === 'Triporteur', 'the new repair is not first')
    yes(!(await there(tab, '[role=dialog]')), 'the window stayed')
    // A search, then the panel of what it finds.
    await tab.click('shop-page input[type=search]')
    await tab.type('zoe')
    await tab.press('Enter')
    same(await rows(), 1, 'found without its accent')
    await tab.click('shop-page tbody tr')
    same(await text(tab, '[role=dialog] h2'), 'Triporteur', 'the panel')
    await tab.click('.vk-dialog__foot vk-button:last-of-type button')
    await loaded(async () => (await text(tab, '[role=dialog] vk-status')) === 'Ready to ride', 'it is not finished')
    await tab.click('.vk-dialog__foot button')
    yes(await there(tab, '[role=alertdialog]'), 'nothing was asked')
    await tab.click('[data-confirm] button')
    await loaded(async () => (await text(tab, 'shop-page tbody'))!.startsWith('No repair here'), 'it is still there')
    yes(!(await there(tab, '[role=dialog]')), 'the panel stayed')
    await tab.click('.top button')
    same(await text(tab, 'h1'), 'Atelier vélo', 'in French')
    same(await text(tab, '[data-create-open] button'), 'Nouvelle réparation', 'the button in French')
  },
}
