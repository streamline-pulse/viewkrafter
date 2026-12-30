/** The example, with what the tests ask of a page: what is wrong for a person who cannot see it, what goes past the edge, what scrolls. */
import axe from 'axe-core'

const complaints: string[] = []
window.addEventListener('error', (e) => complaints.push(e.message))
window.addEventListener('unhandledrejection', (e) => complaints.push(String(e.reason)))
window.addEventListener('securitypolicyviolation', (e) => complaints.push(`refused: ${e.violatedDirective} ${e.blockedURI} ${e.sample}`))

const asked = new URL(location.href).searchParams
if (asked.get('lang')) document.documentElement.lang = asked.get('lang')!
if (asked.get('theme')) document.documentElement.dataset.vkTheme = asked.get('theme')!

const settled = () => Promise.race([new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))), new Promise<void>((done) => setTimeout(done, 250))])

/** Until nothing is on its way any more: views load the first time, then their records. */
async function ready(): Promise<void> {
  for (let n = 0; n < 200; n++) {
    await settled()
    const waits = document.querySelector('.vk-skeleton, [aria-busy=true], shop-app:not(:has(main > *))')
    const unknown = Array.from(document.querySelectorAll('*')).some((e) => e.localName.includes('-') && !customElements.get(e.localName))
    if (!waits && !unknown && n > 2) return
    await new Promise((done) => setTimeout(done, 20))
  }
  complaints.push('the page is not ready after a while')
}

async function faults(within = 'body'): Promise<{ rule: string; what: string; where: string[] }[]> {
  const { violations } = await axe.run(within, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    resultTypes: ['violations'],
  })
  return violations.map(({ id, help, nodes }) => ({ rule: id, what: help, where: nodes.map((n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`) }))
}

/** What goes past the right edge of the page, unless it scrolls by itself. */
function wide(): string[] {
  const edge = document.documentElement.clientWidth
  const scrolls = (e: Element | null): boolean => Boolean(e && (getComputedStyle(e).overflowX !== 'visible' || scrolls(e.parentElement)))
  return Array.from(document.querySelectorAll('body *')).filter((e) => e.getBoundingClientRect().right > edge + 1 && !scrolls(e.parentElement)).map((e) => `${e.tagName.toLowerCase()}.${e.className}`).slice(0, 8)
}

/** Whether the page keeps the size of the window: the window itself never scrolls. */
const fixed = () => document.scrollingElement!.scrollHeight <= innerHeight + 1

/** What the page checks by itself, for a browser that nothing drives. */
async function tour(): Promise<string[]> {
  await started
  const wrong = (await faults()).map((f) => `${f.rule} ${f.where[0]}`)
  if (wide().length) wrong.push(`past the edge ${wide().join(', ')}`)
  if (!fixed()) wrong.push(`the window scrolls: ${document.scrollingElement!.scrollHeight} of ${innerHeight}`)
  return [...wrong, ...complaints]
}

// Once the page listens to what goes wrong, and has its language and its theme.
const started = import('../example/index.ts').then(({ started }) => started).then(ready)
Object.assign(window, { ready: started, page: { ready, faults, wide, fixed, tour, settled } })
