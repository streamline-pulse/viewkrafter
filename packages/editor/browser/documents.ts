/** What the editor of documents does in a real browser, with the mouse and with the keyboard. */
import type { Tab } from '../../kit/browser/chrome.ts'
import { add, box, carry, held, quiet, same, text, yes, type Open, type Point } from './checks.ts'

const paper = '(document.querySelector("#host")?.shadowRoot ?? document).querySelector(".vk-editor-paper iframe")'
/** The parts of a document, those of its page alone. */
const parts = (tab: Tab) => tab.run<string[]>('editor.composer.inside(editor.composer.main()).map((path) => editor.composer.kind(path))')
export const sheet = (tab: Tab) => tab.run<string>(`${paper}.contentDocument.body.innerText.replace(/\\s+/g, ' ')`)
/** The middle of something drawn on the sheet, on the screen. */
export const onSheet = (tab: Tab, selector: string) =>
  tab.run<Point>(`(() => { const f = ${paper}; const r = f.getBoundingClientRect(); const by = r.width / f.offsetWidth; const b = f.contentDocument.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + (b.x + Math.min(b.width / 2, 40)) * by, y: r.y + (b.y + b.height / 2) * by } })()`)
const press = async (tab: Tab, at: Point) => {
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'] as const) await tab.mouse(type, at)
  await quiet(tab)
}

export const documents: Record<string, (tab: Tab, open: Open) => Promise<void>> = {
  'a document is composed with the mouse, and comes back to its first letter': async (tab, open) => {
    await open('document=&lang=en')
    const first = await text(tab)
    await add(tab, 'title', 'paragraph', 'table', 'columns')
    same(await parts(tab), ['title', 'paragraph', 'table', 'columns'], 'added')
    yes((await sheet(tab)).includes('Encre bleue'), 'the lines of the example are not drawn')
    // The text goes in the first column, from the sheet itself.
    const to = await onSheet(tab, '[style*=grid] > div:first-child p')
    await carry(tab, await onSheet(tab, 'body > p'), { x: to.x, y: to.y + 6 })
    same(await parts(tab), ['title', 'table', 'columns'], 'carried')
    same(await tab.run('editor.composer.inside(editor.composer.at.slice(0, -1)).length'), 2, 'the column holds two')
    // The table above the title, in the tree.
    await tab.run('document.querySelector(".vk-editor-tree").parentElement.parentElement.scrollTo(0, 0)')
    const row = await box(tab, '[role=treeitem]', 2)
    const top = await box(tab, '[role=treeitem]', 1)
    await carry(tab, { x: row.x + 80, y: row.y + 12 }, { x: top.x + 80, y: top.y + 3 })
    same(await parts(tab), ['table', 'title', 'columns'], 'moved in the tree')
    for (let i = 0; i < 6; i++) await tab.click('.vk-editor__bar vk-button:first-child button')
    same(await text(tab), first, 'undone')
  },
  'the words of a document are typed, with values chosen in a list': async (tab, open) => {
    await open('document=receipt&lang=en')
    const before = await text(tab)
    await press(tab, await onSheet(tab, 'h1'))
    same(await tab.run('editor.composer.kind(editor.composer.at)'), 'title', 'pressed on the sheet')
    await tab.run('(() => { const t = document.querySelector(".vk-editor-words textarea"); t.focus(); t.setSelectionRange(t.value.length, t.value.length) })()')
    await tab.type(' for *you* ')
    await quiet(tab)
    same(await tab.run('document.querySelector(".vk-editor-words textarea").value'), '{words.receipt} {Order number} for *you* ', 'the field keeps what is typed')
    yes((await sheet(tab)).includes('CMD-0042 for you'), 'the sheet does not follow')
    await tab.click('.vk-editor-words__insert button')
    await tab.type('studio')
    await tab.press('Enter')
    await quiet(tab)
    yes((await text(tab)).includes('for <i>you</i> <t t-esc="order.client"/></h1>'), `the value is not inserted: ${/<h1>.*/.exec(await text(tab))?.[0]}`)
    yes((await sheet(tab)).includes('for you Studio Nord'), 'the value is not drawn')
    const rest = (all: string) => all.replace(/<h1>.*<\/h1>/, '')
    same(rest(await text(tab)), rest(before), 'the rest')
  },
  'words are written on the sheet itself': async (tab, open) => {
    await open('document=receipt&lang=en')
    const first = await text(tab)
    const at = await onSheet(tab, 'h1')
    await press(tab, at)
    for (const type of ['mousePressed', 'mouseReleased'] as const) await tab.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 2 })
    await quiet(tab)
    same(await tab.run('document.activeElement.className'), 'vk-editor-paper__type', 'the words are not open')
    await tab.type(' of today')
    await quiet(tab)
    yes((await sheet(tab)).includes('CMD-0042 of today'), 'the sheet does not follow')
    same(await tab.run('page.faults()'), [], 'while it is written')
    await tab.press('Enter')
    await quiet(tab)
    same(await tab.run('document.querySelectorAll(".vk-editor-paper__type").length'), 0, 'the words stay open')
    yes((await tab.run<string>('document.querySelector("[role=treeitem]:nth-child(2)").textContent')).includes('CMD-0042 of today'), 'the tree does not say it')
    await held(tab, 'Ctrl+z')
    same(await text(tab), first, 'one step back')
    // From the keyboard, the same.
    await tab.press('Enter')
    await quiet(tab)
    same(await tab.run('document.activeElement.className'), 'vk-editor-paper__type', 'Enter does not open the words')
    await tab.press('Escape')
  },
  'the whole sheet is seen, and the keys are told': async (tab, open) => {
    await open('document=&lang=en')
    await add(tab, 'picture')
    yes(await tab.run(`${paper}.contentDocument.images[0].getBoundingClientRect().width > 20`), 'an empty picture has no place')
    await tab.click('.vk-editor__widths vk-button:nth-child(2) button')
    yes(await tab.run('(() => { const s = document.querySelector(".vk-editor-paper"); return s.scrollHeight <= s.clientHeight + 1 })()'), 'the sheet is cut')
    await tab.click('.vk-editor__bar button[aria-label="Keyboard shortcuts"]')
    await quiet(tab)
    yes((await tab.run<number>('document.querySelectorAll(".vk-editor__keys dt").length')) >= 9, 'the keys are not told')
    same(await tab.run('page.faults()'), [], 'the window of the keys')
    await tab.press('Escape')
    await quiet(tab)
    same(await tab.run('document.querySelectorAll(".vk-editor__keys").length'), 0, 'it stays open')
  },
  'a document is composed from the keyboard alone': async (tab, open) => {
    await open('document=&lang=en')
    const first = await text(tab)
    for (const kind of ['title', 'line']) {
      await tab.run(`document.querySelector('.vk-editor-palette button[data-kind=${kind}]').focus()`)
      await tab.press('Enter')
      await quiet(tab)
    }
    await tab.run(`document.querySelector('.vk-editor-tree__row[tabindex="0"]').focus()`)
    await held(tab, 'Alt+ArrowUp')
    same(await parts(tab), ['line', 'title'], 'moved up')
    await held(tab, 'Ctrl+d')
    same(await parts(tab), ['line', 'line', 'title'], 'one more')
    await held(tab, 'Delete')
    same(await parts(tab), ['line', 'title'], 'one less')
    for (let i = 0; i < 5; i++) await held(tab, 'Ctrl+z')
    same(await text(tab), first, 'undone')
    await held(tab, 'Ctrl+y')
    same(await parts(tab), ['title'], 'redone')
  },
  'a value that is not in the example is told on its part': async (tab, open) => {
    await open('document=receipt&lang=en')
    await tab.click('[role=treeitem]:nth-child(2)')
    await tab.run('(() => { const t = document.querySelector(".vk-editor-words textarea"); t.focus(); t.select() })()')
    await tab.type('Hello {order.nobody}')
    await quiet(tab)
    yes((await sheet(tab)).includes('Hello'), 'the sheet stopped')
    yes((await tab.run<string>('document.querySelector(".vk-editor-settings__wrong")?.textContent ?? ""')).includes('order.nobody'), 'it is not said')
    same(await tab.run('document.querySelectorAll(".vk-editor-tree__wrong").length'), 1, 'told once in the tree')
  },
  'the editor of documents reads well to everyone, light and dark': async (tab, open) => {
    for (const [query, dark] of [['document=receipt&lang=fr', false], ['document=&lang=en', true]] as const) {
      await open(`${query}${dark ? '&theme=dark' : ''}`, { width: 1440, height: 900, dark })
      if (dark) await add(tab, 'table')
      else await tab.click('[role=treeitem]:nth-child(2)')
      same(await tab.run('page.faults()'), [], query)
      yes(await tab.run('page.fixed()'), 'the window scrolls')
    }
  },
  'things are carried inside a shadow root': async (tab, open) => {
    await open('document=&lang=en&shadow')
    const at = (selector: string) => tab.run<Point>(`(() => { const b = document.querySelector('#host').shadowRoot.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`)
    const middle = await at('iframe')
    await carry(tab, await at('button[data-kind=title]'), { x: middle.x, y: 300 })
    await carry(tab, await at('button[data-kind=paragraph]'), { x: middle.x, y: 500 })
    same(await parts(tab), ['title', 'paragraph'], 'from the palette')
    const top = await at('[role=treeitem]:nth-child(2)')
    await carry(tab, await at('[role=treeitem]:nth-child(3)'), { x: top.x, y: top.y - 12 })
    same(await parts(tab), ['paragraph', 'title'], 'in the tree')
  },
}
