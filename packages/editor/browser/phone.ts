/** What the editors do on a phone, with a finger: Chrome is asked to touch, and not to press. */
import type { Tab } from '../../kit/browser/chrome.ts'
import { box, quiet, same, text, yes, type Open, type Point } from './checks.ts'
import { onSheet, sheet } from './documents.ts'

const PHONE = { width: 375, height: 740, phone: true }
const touch = (tab: Tab, type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: Point[]) => tab.send('Input.dispatchTouchEvent', { type, touchPoints: points })
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms))
const middle = async (tab: Tab, selector: string): Promise<Point> => {
  await tab.run(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'nearest' })`)
  const { x, y, w, h } = await box(tab, selector)
  return { x: x + w / 2, y: y + h / 2 }
}
const tap = async (tab: Tab, at: string | Point) => {
  await touch(tab, 'touchStart', typeof at === 'string' ? await middle(tab, at) : at)
  await touch(tab, 'touchEnd')
  await quiet(tab)
}
/** A finger that goes from one point to another, after it rested, or at once. */
async function slide(tab: Tab, from: Point, to: Point, still = 0): Promise<void> {
  await touch(tab, 'touchStart', from)
  if (still) await rest(still)
  for (let i = 1; i <= 8; i++) {
    await touch(tab, 'touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 })
    await rest(16)
  }
  await touch(tab, 'touchEnd')
  await rest(60)
  await quiet(tab)
}
const show = (tab: Tab, which: 1 | 2 | 3) => tap(tab, `.vk-editor-frame__places button:nth-child(${which})`)
const shown = (tab: Tab) => tab.run<string>('document.querySelector(".vk-editor-frame__places [aria-pressed=true]").textContent')
const kinds = (tab: Tab) => tab.run<string[]>('editor.composer.spec.blocks.map((b) => b.kind)')

export const phone: Record<string, (tab: Tab, open: Open) => Promise<void>> = {
  'a page is composed on a phone, with a finger': async (tab, open) => {
    await open('page=none&lang=en', PHONE)
    same(await shown(tab), 'The page', 'what is seen first')
    for (const kind of ['text', 'link']) {
      await show(tab, 1)
      await tap(tab, `.vk-editor-palette button[data-kind=${kind}]`)
      same(await shown(tab), 'The page', 'one that is added is seen')
    }
    same(await kinds(tab), ['text', 'link'], 'added')
    // The grip takes it at once.
    const grip = await middle(tab, '.vk-editor-tools__grip')
    const first = await box(tab, '.vk-editor-canvas [data-block], .vk-editor-canvas .vk-block')
    await slide(tab, grip, { x: grip.x, y: first.y + 2 })
    same(await kinds(tab), ['link', 'text'], 'carried by its grip')
    // From the palette, after a rest: the page comes from under it.
    await show(tab, 1)
    await slide(tab, await middle(tab, '.vk-editor-palette button[data-kind=card]'), { x: 180, y: first.y + 2 }, 500)
    same((await kinds(tab)).length, 3, 'carried from the palette')
    same(await kinds(tab), ['card', 'link', 'text'], 'where it was left')
    await show(tab, 3)
    same(await shown(tab), 'Settings', 'the settings')
    yes(await tab.run('page.fixed()'), 'the page is wider or taller than the screen')
    same(await tab.run('page.faults()'), [], 'the settings of a phone')
    await tap(tab, '.vk-editor__bar vk-button:first-child button')
    same(await kinds(tab), ['link', 'text'], 'undone')
  },
  'a finger scrolls what is long, and moves nothing': async (tab, open) => {
    await open('page=orders&lang=en', PHONE)
    const before = await text(tab)
    const down = (selector: string) => tab.run<number>(`(() => { let most = 0; for (const e of document.querySelectorAll(${JSON.stringify(`${selector}, ${selector} *`)})) most = Math.max(most, e.scrollTop); return most })()`)
    await slide(tab, { x: 180, y: 560 }, { x: 180, y: 300 })
    yes((await down('.vk-editor-canvas')) > 50, 'the page does not scroll')
    await show(tab, 1)
    const scroll = await box(tab, '.vk-editor__part[data-part=palette] .vk-editor__scroll')
    await slide(tab, { x: scroll.x + 60, y: scroll.y + scroll.h - 20 }, { x: scroll.x + 60, y: scroll.y + 20 })
    yes((await down('.vk-editor__part[data-part=palette]')) > 20, 'what may be added does not scroll')
    same(await text(tab), before, 'something moved')
    same(await tab.run('page.faults()'), [], 'what may be added, on a phone')
  },
  'a document is composed on a phone, with a finger': async (tab, open) => {
    await open('document=receipt&lang=fr&theme=dark', { ...PHONE, dark: true })
    const at = await onSheet(tab, 'h1')
    await tap(tab, at)
    same(await tab.run('editor.composer.kind(editor.composer.at)'), 'title', 'pressed with a finger')
    // Twice opens its words, on the sheet; a third at once would choose them all, as everywhere.
    await rest(600)
    for (let n = 0; n < 2; n++) {
      await touch(tab, 'touchStart', at)
      await touch(tab, 'touchEnd')
      await rest(60)
    }
    await quiet(tab)
    same(await tab.run('document.activeElement.className'), 'vk-editor-paper__type', 'the words are not open')
    await tab.type(' du jour')
    await quiet(tab)
    yes((await sheet(tab)).includes('CMD-0042 du jour'), 'the sheet does not follow')
    await tab.press('Enter')
    yes(await tab.run('page.fixed()'), 'the page is wider or taller than the screen')
    same(await tab.run('page.faults()'), [], 'the sheet, on a phone')
  },
}
