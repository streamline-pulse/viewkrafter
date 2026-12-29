/** The page of the tests in a browser: every example, or the one the address names. */
import { addTemplates, compiled, Component, configure, define, prefixed, setAsides, template, type ComponentClass } from '@streamline-pulse/viewkrafter-templates'
import { parse } from '@streamline-pulse/viewkrafter-templates/expressions'
import { setRights } from '@streamline-pulse/viewkrafter-templates/store'
import { adoptStyles } from '@streamline-pulse/viewkrafter-kit'
import axe from 'axe-core'
import { setUpGallery } from '../gallery/host.ts'
import { defineSpecimen, specimens, type Lang } from '../gallery/index.ts'
import { answer, spoil, type Answer, type Spoiled } from '../gallery/shared.ts'
import kit from '../../../parity/kit.json'
import parity from '../../../parity/templates.json'

const asked = new URL(location.href).searchParams
const lang = (asked.get('lang') ?? 'en') as Lang
const only = asked.get('only')
const theme = asked.get('theme')

document.documentElement.lang = lang
if (theme) document.documentElement.dataset.vkTheme = theme
if (asked.get('prefix')) configure({ prefix: asked.get('prefix')! })
setUpGallery()
adoptStyles()
document.body.style.background = `var(--${prefixed('color-surface')})`
document.body.style.color = `var(--${prefixed('color-text')})`

const complaints: string[] = []
window.addEventListener('error', (e) => complaints.push(e.message))
window.addEventListener('unhandledrejection', (e) => complaints.push(String(e.reason)))
window.addEventListener('securitypolicyviolation', (e) => complaints.push(`refused: ${e.violatedDirective} ${e.blockedURI} ${e.sample}`))

/** Two frames; a page out of sight has none, and waits a little instead. */
const settled = () => Promise.race([new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))), new Promise<void>((done) => setTimeout(done, 250))])

async function show(): Promise<void> {
  if (asked.has('views')) await views()
  for (const name of Object.keys(specimens)) {
    if (only ? name !== only : name === 'split-tools') continue
    const section = document.createElement('section')
    section.id = name
    const title = document.createElement('h2')
    title.textContent = name
    section.append(title, document.createElement(defineSpecimen(name, lang)))
    document.getElementById('all')!.append(section)
  }
  await settled()
  // What the example of `async` loads.
  await new Promise((done) => setTimeout(done, 600))
  await settled()
}

/** The stylesheet of the views, `viewkrafter-wc`, on the same page. */
function views(): Promise<void> {
  const sheet = document.createElement('link')
  sheet.rel = 'stylesheet'
  sheet.href = '/views.css'
  document.head.append(sheet)
  return new Promise((done) => (sheet.onload = () => done()))
}

interface Fault {
  rule: string
  what: string
  where: string[]
}

/** What does not follow the rules of accessibility, WCAG 2.2 AA and the good practices of ARIA. */
async function faults(within = 'body'): Promise<Fault[]> {
  const { violations } = await axe.run(within, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    // The titles of this page, not of the components.
    rules: { 'heading-order': { enabled: false }, 'page-has-heading-one': { enabled: false } },
    resultTypes: ['violations'],
  })
  return violations.map(({ id, help, nodes }) => ({ rule: id, what: help, where: nodes.map((n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`) }))
}

/** What goes past the right edge of the page. */
function wide(): string[] {
  const edge = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth <= edge) return []
  const scrolls = (e: Element | null): boolean => Boolean(e && (getComputedStyle(e).overflowX !== 'visible' || scrolls(e.parentElement)))
  return Array.from(document.querySelectorAll('main *')).filter((e) => e.getBoundingClientRect().right > edge + 1 && !scrolls(e.parentElement)).map((e) => `${e.tagName.toLowerCase()}.${e.className}`).slice(0, 8)
}

/** Where everything lies and how it is written, to compare two pages; `colors` too when they have one theme. */
function drawn(of: string, colors = false): string[] {
  const names = ['display', 'position', 'padding', 'margin', 'borderWidth', 'borderRadius', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'gap', 'width', 'height', 'animationDuration', 'verticalAlign', ...(colors ? ['color', 'backgroundColor', 'borderColor'] : [])] as const
  return Array.from(document.querySelectorAll(of), (e) => {
    const style = getComputedStyle(e) as unknown as Record<string, string>
    return `${e.tagName.toLowerCase().replace(/^(vk|pu)-/, '')} ${names.map((n) => `${n}:${style[n]}`).join(';')}`
  })
}

/** What has the keyboard, and whether it shows. */
function focused(): { what: string; seen: boolean; hidden: boolean } {
  const at = document.activeElement!
  let seen = false
  // Some show it on what surrounds them: the place of a file, the line of a pane.
  for (let e: Element | null = at, n = 0; e && n < 3; e = e.parentElement, n++) {
    const style = getComputedStyle(e)
    if (style.outlineStyle === 'auto' || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2)) seen = true
  }
  if (at.getAttribute('role') === 'separator' && getComputedStyle(at, '::after').width === '3px') seen = true
  return { what: `${at.tagName.toLowerCase()}${at.id ? `#${at.id}` : ''}.${at.className} ${at.getAttribute('aria-label') ?? at.textContent?.trim().slice(0, 30)}`, seen, hidden: at === document.body }
}

/** What a page can check by itself, for a browser that nothing drives: gives what is wrong. */
async function tour(): Promise<string[]> {
  if (asked.has('shared')) return shared()
  const wrong: string[] = []
  const look = async (when: string, within = 'body') => {
    await settled()
    for (const f of await faults(within)) wrong.push(`${when}: ${f.rule} ${f.where[0]}`)
    if (wide().length) wrong.push(`${when}: past the edge ${wide().join(', ')}`)
  }
  const one = <E extends HTMLElement>(selector: string) => document.querySelector<E>(selector)
  const key = (name: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, composed: true }))
  await look('closed')
  for (const name of ['dialog', 'sheet', 'create']) {
    const button = one(`#${name} button`)!
    button.focus()
    button.click()
    await look(`${name}, opened`, `#${name}`)
    if (!one('[role=dialog]')?.contains(document.activeElement)) wrong.push(`${name}: the keyboard is not in it`)
    key('Escape')
    await settled()
    if (one('[role=dialog]')) wrong.push(`${name}: Escape does not close it`)
    if (document.activeElement !== button) wrong.push(`${name}: the keyboard did not come back`)
  }
  const choice = one('#select button')!
  choice.scrollIntoView({ block: 'center' })
  choice.focus()
  key('ArrowDown')
  await look('select, opened', '#select')
  const last = Array.from(document.querySelectorAll('#select [role=option]')).at(-1)!.getBoundingClientRect()
  if (!document.elementFromPoint(last.x + last.width / 2, last.y + last.height / 2)?.closest('[role=option]')) wrong.push('select: its last option is covered')
  if (!one('#select [popover]')!.matches(':popover-open')) wrong.push('select: its list is not on top')
  key('End')
  await settled()
  key('Enter')
  await settled()
  if (choice.textContent!.trim() !== 'Mina') wrong.push(`select: ${choice.textContent} chosen`)
  const style = getComputedStyle(one('.vk-btn--primary')!)
  if (style.color === style.backgroundColor || /rgba\(0, 0, 0, 0\)/.test(style.backgroundColor)) wrong.push(`button: ${style.color} on ${style.backgroundColor}`)
  return [...wrong, ...complaints]
}

/** What this browser answers otherwise than the files every implementation is held to. */
function shared(): string[] {
  const wrong: string[] = []
  const quiet = [console.error, console.warn] as const
  console.error = console.warn = () => undefined
  const same = (what: string, got: unknown, wanted: unknown) => {
    if (got !== wanted) wrong.push(`${what}: ${String(got)}, not ${String(wanted)}`)
  }
  const fails = (act: () => unknown): string | null => {
    try {
      act()
      return null
    } catch (e) {
      return (e as Error).message
    }
  }
  for (const [name, xml] of Object.entries(kit.sources)) same(name, answer(name, xml), null)
  for (const [name, at, cut, put, wanted] of kit.spoiled as [...Spoiled, Answer][]) {
    const xml = spoil(kit.sources, [name, at, cut, put])
    same(`${name} spoiled at ${at} with ${put || 'nothing'}: ${xml.slice(at - 30, at + 30)}`, answer(name, xml), wanted)
  }
  for (const xml of parity.files.refused) same(xml, fails(() => addTemplates('shop', xml)) === null, false)
  for (const xml of parity.files.accepted) same(xml, fails(() => addTemplates('shop', xml)), null)
  for (const tag of parity.read.components) define(tag, class extends Component { static template = 'shop.Row' } as unknown as ComponentClass)
  for (const [body, reason] of parity.read.refused) same(body, answer('shop.X', `<t t-name="shop.X">${body}</t>`) === 'template' && fails(() => compiled('shop.X'))!.includes(reason), true)
  for (const body of parity.read.accepted) same(body, answer('shop.X', `<t t-name="shop.X">${body}</t>`), null)
  for (const body of parity.written.refused) same(body, answer('shop.X', `<t t-name="shop.X">${body}</t>`), 'template')
  for (const body of parity.written.accepted) same(body, answer('shop.X', `<t t-name="shop.X">${body}</t>`), null)
  for (const source of [...parity.expressions.invalid, ...parity.expressions.refused]) same(source, fails(() => parse(source)) === null, false)
  for (const [source] of parity.expressions.gives as [string][]) same(source, fails(() => parse(source)), null)
  setRights({ alpha: ['shop'] })
  for (const [i, [expr, wanted]] of (parity.xpath.finds as [string, string | null][]).entries()) {
    // One template each: what is set aside stays so.
    const name = `shop.Doc${i}`
    addTemplates('shop', parity.xpath.template.replace('<t ', `<t t-name="${name}" `))
    const written = expr.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
    addTemplates('alpha', `<t t-inherit="${name}"><xpath expr="${written}" position="attributes"><attribute name="hit">1</attribute></xpath></t>`)
    const drawn = template(name)
    const hit = [drawn, ...Array.from(drawn.getElementsByTagName('*'))].find((e) => e.getAttribute('hit'))
    const aside = setAsides().find((what) => what.template === name)
    same(expr, hit ? hit.getAttribute('id') : aside!.reason.includes('invalid xpath') ? 'invalid' : null, wanted)
  }
  ;[console.error, console.warn] = quiet
  return wrong
}

const page = { shared, tour, faults, wide, drawn, focused, settled }
export type Page = typeof page
Object.assign(window, { ready: show(), page })
