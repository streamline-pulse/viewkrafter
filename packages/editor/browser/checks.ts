/** What the editor does in a real browser, with the mouse and with the keyboard. */
import type { Look, Tab } from '../../kit/browser/chrome.ts'
import { Fail } from '../../kit/browser/drive.ts'

export type Open = (query: string, look?: Look) => Promise<void>
export type Point = { x: number; y: number }
interface Block {
  kind: string
  key?: string
  blocks?: Block[]
  [name: string]: unknown
}

export const same = (found: unknown, wanted: unknown, what: string) => {
  if (JSON.stringify(found) !== JSON.stringify(wanted)) throw new Fail(`${what}: ${JSON.stringify(found)}, and not ${JSON.stringify(wanted)}`)
}
export const yes = (found: unknown, what: string) => {
  if (!found) throw new Fail(what)
}
const spec = (tab: Tab) => tab.run<{ blocks: Block[]; aside?: Block[] }>('editor.composer.spec')
export const text = (tab: Tab) => tab.run<string>('editor.composer.text')
const at = (tab: Tab) => tab.run<(string | number)[]>('editor.composer.at')
const kinds = async (tab: Tab) => (await spec(tab)).blocks.map((b) => (b.blocks ? `${b.kind}(${b.blocks.map((c) => c.kind).join(' ')})` : b.kind)).join(' ')
export const quiet = (tab: Tab) => tab.run('page.quiet()')
export const add = async (tab: Tab, ...names: string[]) => {
  for (const name of names) {
    await tab.click(`.vk-editor-palette button[data-kind=${name}]`)
    await quiet(tab)
  }
}
const row = (path: string) => `.vk-editor-tree__row[data-path="${path}"]`
export const box = (tab: Tab, selector: string, i = 0) =>
  tab.run<{ x: number; y: number; w: number; h: number }>(`(() => { const b = document.querySelectorAll(${JSON.stringify(selector)})[${i}].getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } })()`)

/** Carries what is under a point to another, in a few moves as a hand does. */
export async function carry(tab: Tab, from: Point, to: Point, before?: () => Promise<void>): Promise<void> {
  await tab.mouse('mouseMoved', from)
  await tab.mouse('mousePressed', from)
  for (let i = 1; i <= 6; i++) await tab.mouse('mouseMoved', { x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 })
  await before?.()
  await tab.mouse('mouseReleased', to)
  await quiet(tab)
}

/** Keys with others held: `Ctrl+z`, `Alt+ArrowUp`. */
export async function held(tab: Tab, pressed: string): Promise<void> {
  const parts = pressed.split('+')
  const key = parts.pop()!
  const modifiers = parts.reduce((sum, one) => sum + { Alt: 1, Ctrl: 2, Shift: 8 }[one as 'Alt'], 0)
  const code = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Delete: 46 }[key] ?? key.toUpperCase().charCodeAt(0)
  for (const type of ['rawKeyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key, code: key.length > 1 ? key : `Key${key.toUpperCase()}`, windowsVirtualKeyCode: code, modifiers })
  await quiet(tab)
}

export const checks: Record<string, (tab: Tab, open: Open) => Promise<void>> = {
  'every page of the shop is drawn, and none of its letters changes': async (tab, open) => {
    for (const page of ['orders', 'new-order', 'board', 'figures', 'settings']) {
      await open(`page=${page}`)
      const before = await text(tab)
      const rows = await tab.run<number>('document.querySelectorAll(".vk-editor-tree__row").length')
      for (let i = 0; i < rows; i++) {
        await tab.click(`.vk-editor-tree__row:nth-child(${i + 1})`)
        await quiet(tab)
      }
      same(await text(tab), before, page)
      same(await tab.run('document.querySelectorAll(".vk-failure").length'), 0, `${page} fails`)
      yes(await tab.run('page.fixed()'), `${page}: the window scrolls`)
    }
  },
  'a page is composed with the mouse, block by block': async (tab, open) => {
    await open('page=none')
    await add(tab, 'text', 'card', 'link')
    same(await kinds(tab), 'text card(link)', 'pressed')
    // Carried from the palette to the top of the page.
    const first = await box(tab, '.vk-editor-canvas__sheet .vk-block')
    await carry(tab, await tab.place('.vk-editor-palette button[data-kind=list]'), { x: first.x + 80, y: first.y + 3 }, async () => {
      yes(await tab.run('document.querySelector(".vk-editor-mark[data-mark=line]")'), 'no line says where it goes')
      yes(await tab.run('document.querySelector(".vk-editor-carried")'), 'nothing follows the pointer')
    })
    same(await kinds(tab), 'list text card(link)', 'carried')
    // Then the text into the card, in the page itself.
    await tab.click(row('$.blocks[2]'))
    await quiet(tab)
    const words = await tab.place('.vk-editor-canvas__sheet .vk-block__text')
    const link = await box(tab, '.vk-editor-canvas__sheet .vk-block__link')
    await carry(tab, words, { x: link.x + 60, y: link.y + link.h - 2 })
    same(await kinds(tab), 'list card(link text)', 'into the card')
    yes(!(await tab.run('document.querySelector(".vk-editor-carried, .vk-editor-mark[data-mark=line], [data-carrying]")')), 'something stays after the drag')
    // The link was not followed.
    yes(String(await tab.run('location.search')).includes('page=none'), 'the page left')
  },
  'Escape puts back what is carried': async (tab, open) => {
    await open('page=figures')
    const before = await text(tab)
    const from = await tab.place(row('$.blocks[0]'))
    await tab.mouse('mousePressed', from)
    await tab.mouse('mouseMoved', { x: from.x, y: from.y + 60 })
    yes(await tab.run('document.querySelector("[data-drop]")'), 'the tree shows no place')
    await held(tab, 'Escape')
    await tab.mouse('mouseReleased', { x: from.x, y: from.y + 60 })
    await quiet(tab)
    same(await text(tab), before, 'it moved')
  },
  'blocks and tabs are carried in the tree': async (tab, open) => {
    await open('page=none')
    await add(tab, 'tabs', 'text')
    await tab.click(row('$.blocks[0].tabs[0]'))
    const second = await box(tab, row('$.blocks[0].tabs[1]'))
    // A tab goes among the tabs.
    await carry(tab, await tab.place(row('$.blocks[0].tabs[0]')), { x: second.x + 80, y: second.y + second.h - 3 })
    same(((await spec(tab)).blocks[0].tabs as { key: string }[]).map((t) => t.key), ['tab-2', 'tab-1'], 'the tabs')
    // And not the page among them.
    const before = await text(tab)
    await carry(tab, await tab.place(row('$')), { x: second.x + 80, y: second.y + 5 })
    same(await text(tab), before, 'the page moved')
  },
  'everything is done from the keyboard': async (tab, open) => {
    await open('page=none')
    await tab.run('document.querySelector(".vk-editor-palette button[data-kind=text]").focus()')
    await tab.press('Enter')
    await quiet(tab)
    await tab.run('document.querySelector(".vk-editor-palette button[data-kind=card]").focus()')
    await tab.press('Enter')
    await quiet(tab)
    same(await kinds(tab), 'text card()', 'added')
    await tab.run('document.querySelector(".vk-editor-tree__row[tabindex=\\"0\\"]").focus()')
    await held(tab, 'Alt+ArrowUp')
    same(await kinds(tab), 'card() text', 'up')
    await tab.press('ArrowDown')
    await quiet(tab)
    same(await at(tab), ['blocks', 1], 'the arrows')
    await held(tab, 'Alt+ArrowRight')
    same(await kinds(tab), 'card(text)', 'in')
    yes(await tab.run('document.activeElement.matches(".vk-editor-tree__row[aria-selected=true]")'), 'the keyboard lost the tree')
    await held(tab, 'Ctrl+d')
    same(await kinds(tab), 'card(text text)', 'a copy')
    await held(tab, 'Delete')
    await held(tab, 'Alt+ArrowLeft')
    same(await kinds(tab), 'card() text', 'out')
    for (let i = 0; i < 7; i++) await held(tab, 'Ctrl+z')
    same(await kinds(tab), '', 'undone')
    for (let i = 0; i < 7; i++) await held(tab, 'Ctrl+y')
    same(await kinds(tab), 'card() text', 'done again')
    // Enter goes to the settings, where a word is typed.
    await tab.run('document.querySelector(".vk-editor-tree__row[aria-selected=true]").focus()')
    await tab.press('Enter')
    await quiet(tab)
    yes(await tab.run('document.activeElement.matches(".vk-editor-settings h2")'), 'the settings do not take the keyboard')
  },
  'what is typed is drawn at once, and comes back in one step': async (tab, open) => {
    await open('page=none')
    await add(tab, 'text')
    const field = '.vk-editor-settings vk-texts textarea[lang=en]'
    await tab.run(`(() => { const f = document.querySelector('${field}'); f.focus(); f.select() })()`)
    for (const letter of 'Hello') await tab.type(letter)
    await quiet(tab)
    same(await tab.run('document.querySelector(".vk-editor-canvas__sheet .vk-block__text").textContent'), 'Hello', 'the page')
    yes(await tab.run(`document.activeElement.matches('${field}')`), 'the field lost the keyboard')
    await held(tab, 'Ctrl+z')
    same(await tab.run('document.querySelector(".vk-editor-canvas__sheet .vk-block__text").textContent'), 'Write your text here.', 'one step back')
  },
  'a mistake is told where it is, and one press goes there': async (tab, open) => {
    await open('page=orders&lang=fr')
    await tab.run('editor.edit((c) => c.set(["blocks", 0, "spec", "columns", 1, "field"], "clent"))')
    await quiet(tab)
    yes(await tab.run(`document.querySelector('${row('$.blocks[0]')} .vk-editor-tree__wrong')`), 'the tree says nothing')
    await tab.click('.vk-editor__faults button')
    await quiet(tab)
    same(await tab.run('document.querySelector(".vk-editor__problems").innerText'), 'clent\nChamp : clent n’est pas un champ de ces données.', 'the words')
    await tab.click('.vk-editor__problems button')
    await quiet(tab)
    same(await at(tab), ['blocks', 0, 'spec', 'columns', 1], 'the place')
    yes(await tab.run('document.querySelector(".vk-editor-control .vk-field__error, vk-editor-control .vk-field__error")'), 'the field says nothing')
  },
  'a tab pressed in the page is chosen, and shown': async (tab, open) => {
    await open('page=none')
    await add(tab, 'tabs')
    await tab.click('.vk-editor-canvas__sheet [data-tab=tab-2]')
    await quiet(tab)
    same(await at(tab), ['blocks', 0, 'tabs', 1], 'the tab')
    same(await tab.run('document.querySelector(".vk-editor-canvas__sheet [aria-selected=true]").dataset.tab'), 'tab-2', 'shown')
    await add(tab, 'text')
    same(await at(tab), ['blocks', 0, 'tabs', 1, 'blocks', 0], 'in it')
  },
  'the page is tried: it answers, and nothing is kept': async (tab, open) => {
    await open('page=orders')
    const before = await text(tab)
    await tab.run('Array.from(document.querySelectorAll(".vk-editor__bar button")).find((b) => b.textContent.trim() === "Try").click()')
    await quiet(tab)
    await tab.click('.vk-editor-canvas__sheet [data-tab=draft]')
    await quiet(tab)
    yes(String(await tab.run('document.querySelector(".vk-editor-canvas__sheet").innerText')).includes('10 elements'), 'the list does not answer')
    same(await tab.run('document.querySelectorAll(".vk-editor-mark[data-mark=chosen]").length'), 0, 'a frame stays')
    same(await text(tab), before, 'the text')
    yes(!String(await tab.run('location.href')).includes('draft'), 'the address changed')
  },
  'the panes are put away, brought back, and made wider': async (tab, open) => {
    await open('page=orders')
    await tab.click('[data-side=right] [data-hide] button')
    await quiet(tab)
    yes(await tab.run('document.activeElement.matches(".vk-editor-frame__rail[data-side=right]")'), 'the keyboard is lost')
    const wide = (await box(tab, '.vk-editor-canvas')).w
    await tab.press('Enter')
    await quiet(tab)
    yes((await box(tab, '.vk-editor-canvas')).w < wide - 200, 'the pane is not back')
    const edge = await box(tab, '.vk-editor-frame__bar')
    const before = (await box(tab, '.vk-editor-frame__pane')).w
    await carry(tab, { x: edge.x + 4, y: 400 }, { x: edge.x + 84, y: 400 })
    same(Math.round((await box(tab, '.vk-editor-frame__pane')).w - before), 80, 'the width')
    yes(await tab.run('page.fixed()'), 'the window scrolls')
  },
  'it reads well to everyone, light and dark, in both languages': async (tab, open) => {
    for (const query of ['page=orders&lang=fr', 'page=figures&theme=dark', 'page=new-order&lang=fr&theme=dark', 'page=none']) {
      await open(query, { width: 1280, height: 800 })
      await tab.click('.vk-editor-tree__row:last-child')
      await tab.run('document.querySelectorAll(".vk-editor-settings__fold button[aria-expanded=false]").forEach((b) => b.click())')
      await quiet(tab)
      same(await tab.run('page.faults()'), [], query)
      const raw = await tab.run<string>('document.querySelector(".vk-editor").innerText')
      yes(!/editor\.|pages\.|kit\.|undefined|\[object/.test(raw), `${query}: a text without its words ${/.{0,30}(editor\.|pages\.|kit\.|undefined|\[object).{0,30}/.exec(raw)?.[0]}`)
    }
  },
}
