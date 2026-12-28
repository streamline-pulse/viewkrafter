/**
 * The components in a real browser: `bun browser/run.ts`, or some of the tests by name,
 * `bun browser/run.ts keyboard contrast`. `PICTURES=<folder>` keeps what each page looks like.
 */
import { startChrome, type Look, type Tab } from './chrome.ts'
import { serve } from './server.ts'
import { checks, example, Fail } from './checks.ts'
import { serve as serveExample } from '../example/server.ts'

const wanted = process.argv.slice(2)
const shop = serveExample(0)
const every = { ...checks, ...Object.fromEntries(Object.entries(example).map(([name, check]) => [name, (tab: Tab) => check(tab, String(shop.url))])) }
const chosen = Object.entries(every).filter(([name]) => !wanted.length || wanted.some((w) => name.includes(w)))
const [server, chrome] = await Promise.all([serve(), startChrome()])
let failed = 0

/** Four pages at a time: enough to go fast, few enough for the machine. */
const waiting = [...chosen]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [name, check] = next
      const tab = await chrome.tab()
      const start = performance.now()
      const open = async (query: string, look: Look = {}) => {
        await tab.look(look)
        await tab.open(`${server.url}?${query}`)
      }
      try {
        await Promise.race([check(tab, open), new Promise((_, late) => setTimeout(() => late(new Fail('it did not end in 40 seconds')), 40_000))])
        if (tab.complaints.length) throw new Fail(`the page complained:\n${[...new Set(tab.complaints)].join('\n')}`)
        console.log(`✓ ${name} (${Math.round(performance.now() - start)} ms)`)
      } catch (e) {
        failed++
        console.log(`✗ ${name}\n${e instanceof Fail ? e.message : ((e as Error).stack ?? e)}\n`)
      }
      if (process.env.PICTURES) await tab.picture(`${process.env.PICTURES}/${name.replace(/\W+/g, '-')}.png`)
      await tab.send('Page.close')
    }
  }),
)
await chrome.close()
await Promise.all([server.stop(true), shop.stop(true)])
console.log(failed ? `${failed} of ${chosen.length} failed` : `${chosen.length} passed`)
process.exit(failed ? 1 : 0)
