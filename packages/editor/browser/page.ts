/** The example, with what the tests ask of a page. */
import axe from 'axe-core'

const complaints: string[] = []
window.addEventListener('error', (e) => complaints.push(e.message))
window.addEventListener('unhandledrejection', (e) => complaints.push(String(e.reason)))
window.addEventListener('securitypolicyviolation', (e) => complaints.push(`refused: ${e.violatedDirective} ${e.blockedURI} ${e.sample}`))

const settled = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 40))))

/** Until nothing is on its way any more. */
async function quiet(): Promise<void> {
  for (let n = 0; n < 200; n++) {
    await settled()
    const waits = document.querySelector('.vk-skeleton, [aria-busy=true]')
    const unknown = Array.from(document.querySelectorAll('*')).some((e) => e.localName.includes('-') && !customElements.get(e.localName))
    if (!waits && !unknown && n > 2) return
    await new Promise((done) => setTimeout(done, 20))
  }
  complaints.push('the page is not ready after a while')
}

async function faults(within = 'body'): Promise<string[]> {
  const { violations } = await axe.run(within, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] })
  return violations.flatMap(({ id, nodes }) => nodes.slice(0, 3).map((n) => `${id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`))
}

/** Whether the page keeps the size of the window: the window itself never scrolls. */
const fixed = () => document.scrollingElement!.scrollHeight <= innerHeight + 1 && document.scrollingElement!.scrollWidth <= innerWidth + 1

const started = import('../example/index.ts').then(quiet)
Object.assign(window, { ready: started, page: { quiet, faults, fixed, complaints } })
