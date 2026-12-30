/**
 * The components in a real browser: `bun browser/run.ts`, or some of the tests by name,
 * `bun browser/run.ts keyboard contrast`. `PICTURES=<folder>` keeps what each page looks like.
 */
import type { Look, Tab } from './chrome.ts'
import { checks, example } from './checks.ts'
import { drive } from './drive.ts'
import { serve } from './server.ts'
import { serve as serveExample } from '../example/server.ts'

const [server, shop] = [await serve(), await serveExample(0)]
const opener = (tab: Tab) => async (query: string, look: Look = {}) => {
  await tab.look(look)
  await tab.open(`${server.url}?${query}`)
}
const failed = await drive({
  ...Object.fromEntries(Object.entries(checks).map(([name, check]) => [name, (tab: Tab) => check(tab, opener(tab))])),
  ...Object.fromEntries(Object.entries(example).map(([name, check]) => [name, (tab: Tab) => check(tab, String(shop.url))])),
})
await Promise.all([server.stop(true), shop.stop(true)])
process.exit(failed ? 1 : 0)
