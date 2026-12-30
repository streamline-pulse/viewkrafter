/**
 * The page where the editors are tried, as a person uses it: `bun run build`, then `bun browser/try.ts`.
 * `SITE=https://viewkrafter.com` looks at the site that is online; `PICTURES=<folder>` keeps what is seen.
 */
import { join, normalize } from 'node:path'
import type { Look, Tab } from '../../packages/kit/browser/chrome.ts'
import { drive, Fail } from '../../packages/kit/browser/drive.ts'

const dist = `${import.meta.dir}/../dist`
const server = process.env.SITE
  ? undefined
  : Bun.serve({
      port: 0,
      hostname: 'localhost',
      async fetch(request) {
        const path = normalize(decodeURIComponent(new URL(request.url).pathname))
        const file = Bun.file(join(dist, path.endsWith('/') ? `${path}index.html` : path))
        return (await file.exists()) ? new Response(file) : new Response('', { status: 404 })
      },
    })
const site = process.env.SITE ?? `http://localhost:${server!.port}`
const axe = await Bun.file(Bun.resolveSync('axe-core/axe.min.js', `${import.meta.dir}/../../packages/editor`)).text()
const PHONE = { width: 375, height: 740, phone: true }

const yes = (found: unknown, what: string) => {
  if (!found) throw new Fail(what)
}
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms))
async function until(tab: Tab, what: string, expression: string): Promise<void> {
  for (let n = 0; n < 200; n++) {
    if (await tab.run(`Boolean(${expression})`).catch(() => false)) return
    await rest(50)
  }
  throw new Fail(`${what}: not after 10 seconds`)
}
async function open(tab: Tab, path: string, look: Look = {}): Promise<void> {
  await tab.look({ width: 1440, height: 900, ...look })
  await tab.send('Page.navigate', { url: site + path })
  await until(tab, path, `location.pathname === ${JSON.stringify(path)} && document.querySelector('#editor .vk-editor-tree__row')`)
  await drawn(tab)
}
const drawn = async (tab: Tab) => {
  await until(tab, 'the editor', `document.querySelector('#editor .vk-editor-tree__row') && !document.querySelector('.vk-skeleton, #editor[aria-busy]')`)
  await rest(200)
}
const TEXT = 'document.querySelector("#code").value'
const code = async (tab: Tab): Promise<string> => {
  await tab.click('[data-act=code]')
  const text = await tab.run<string>(TEXT)
  await tab.click('[data-act=code]')
  return text
}
const composed = `document.querySelector('#editor > *').composer.text`
const fixed = (width = 1440) => `document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1 && innerWidth === ${width} && document.querySelector(".top").getBoundingClientRect().top === 0`
async function faults(tab: Tab, where: string): Promise<void> {
  await tab.run(`${axe}; 1`)
  const found = await tab.run<string[]>(`axe.run('body', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }).then((r) => r.violations.flatMap((v) => v.nodes.slice(0, 3).map((n) => v.id + ' ' + n.target.join(' ') + ' ' + n.failureSummary)))`)
  yes(!found.length, `${where}: ${found.join('\n')}`)
}
const picture = async (tab: Tab, name: string) => {
  if (process.env.PICTURES) await tab.picture(`${process.env.PICTURES}/${name}.png`)
}

const checks: Record<string, (tab: Tab) => Promise<void>> = {
  'a page is composed, seen in JSON, changed there, and put back': async (tab) => {
    await open(tab, '/try/')
    await picture(tab, 'try-page-light')
    const first = await code(tab)
    yes(JSON.parse(first).name === 'shop.orders', 'the page of the orders')
    await tab.click('.vk-editor-palette button[data-kind=text]')
    await drawn(tab)
    const more = JSON.parse(await code(tab))
    yes(more.blocks.length === 2, 'the text is not in the JSON')
    await tab.click('[data-act=reset]')
    await drawn(tab)
    yes((await code(tab)) === first && (await tab.run(composed)) === first, 'it is not put back')
    await tab.click('.vk-editor-palette button[data-kind=text]')
    await drawn(tab)
    // It is there after a reload, and in the other language.
    await open(tab, '/fr/try/')
    yes(JSON.parse(await code(tab)).blocks.length === 2, 'what was composed is lost')
    // What is written there is drawn.
    await tab.click('[data-act=code]')
    await tab.run(`(() => { const t = document.querySelector('#code'); t.value = t.value.replace('"Commandes"', '"Ventes"'); t.dispatchEvent(new Event('input')) })()`)
    await rest(400)
    await tab.click('[data-act=code]')
    await drawn(tab)
    yes(await tab.run(`document.querySelector('.vk-editor-canvas').textContent.includes('Ventes')`), 'the editor does not follow')
    await tab.click('[data-act=reset]')
    await drawn(tab)
    yes((await code(tab)) === first, 'it is not as at the start')
    yes(await tab.run(fixed()), 'the page scrolls')
  },
  'a document is composed, and copied': async (tab) => {
    await open(tab, '/fr/try/', { dark: true })
    await tab.click('[data-what=document]')
    await until(tab, 'the sheet', `document.querySelector('.vk-editor-paper iframe').contentDocument.body.innerText.includes('CMD-0042')`)
    await drawn(tab)
    await picture(tab, 'try-document-dark')
    yes((await tab.run<string>('document.querySelector("[data-act=code]").textContent')) === 'Voir le gabarit', 'the button says something else')
    await tab.click('.vk-editor-palette button[data-kind=table]')
    await drawn(tab)
    await tab.run(`navigator.clipboard.writeText = async (text) => void (window.copied = text)`)
    await tab.click('[data-act=copy]')
    yes(await tab.run(`window.copied === ${composed} && window.copied.includes('t-foreach="lines"')`), 'not what was composed')
    await faults(tab, 'a document, dark')
    yes(await tab.run(fixed()), 'the page scrolls')
  },
  'every start is drawn': async (tab) => {
    await open(tab, '/try/')
    for (const what of ['page', 'document']) {
      await tab.click(`[data-what=${what}]`)
      await drawn(tab)
      for (const start of await tab.run<string[]>(`[...document.querySelectorAll('[data-start=${what}] option')].map((o) => o.value)`)) {
        await tab.run(`(() => { const s = document.querySelector('[data-start=${what}]'); s.value = ${JSON.stringify(start)}; s.dispatchEvent(new Event('change')) })()`)
        await rest(300)
        await drawn(tab)
        // An empty page has still to be given something: the editor says so.
        yes(!start || await tab.run(`!document.querySelector('.vk-editor__faults[data-n]') && !document.querySelector('#editor .vk-alert')`), `${what} ${start} has something wrong`)
      }
    }
    await faults(tab, 'light')
  },
  'on a phone, everything is within reach': async (tab) => {
    await open(tab, '/fr/try/', PHONE)
    await picture(tab, 'try-phone-1')
    yes(await tab.run(fixed(375)), 'the page is larger than the screen')
    await faults(tab, 'on a phone')
    await tab.click('.vk-editor-frame__places button:nth-child(1)')
    await picture(tab, 'try-phone-2')
    await tab.click('.vk-editor-palette button[data-kind=text]')
    await drawn(tab)
    await tab.click('.vk-editor-frame__places button:nth-child(3)')
    await picture(tab, 'try-phone-3')
    yes(JSON.parse(await code(tab)).blocks.length === 2, 'nothing was added')
    await tab.click('[data-act=code]')
    await picture(tab, 'try-phone-4')
    yes(await tab.run(fixed(375)), 'the JSON is larger than the screen')
  },
  'the page is reached from the home, the menu and the guide': async (tab) => {
    await tab.look({ width: 1440, height: 900 })
    for (const [from, to] of [['/', '/try/'], ['/fr/', '/fr/try/'], ['/guides/visual-editor/', '/try/'], ['/fr/guides/visual-editor/', '/fr/try/']]) {
      await tab.send('Page.navigate', { url: site + from })
      await until(tab, from, `location.pathname === ${JSON.stringify(from)} && document.readyState === 'complete'`)
      const links = await tab.run<number>(`[...document.links].filter((a) => a.pathname === ${JSON.stringify(to)}).length`)
      yes(links >= 2, `${from} has ${links} links to it`)
    }
    await tab.send('Page.navigate', { url: `${site}/fr/` })
    await rest(1500)
    await picture(tab, 'home')
    await tab.look(PHONE)
    await rest(300)
    await picture(tab, 'home-phone')
    yes((await tab.run<number>('document.documentElement.scrollWidth')) <= 375, `the home is wider than a phone: ${await tab.run("[...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > 376).slice(0, 8).map((e) => e.tagName + '.' + e.className).join(' ')")}`)
  },
}
const failed = await drive(checks)
await server?.stop(true)
process.exit(failed ? 1 : 0)
