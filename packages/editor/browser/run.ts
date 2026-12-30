/** The editor in a real browser: `bun browser/run.ts`, or some of the checks by name. `PICTURES=<folder>` keeps what each page looks like. */
import type { Look, Tab } from '../../kit/browser/chrome.ts'
import { drive } from '../../kit/browser/drive.ts'
import { serve } from '../example/server.ts'
import { checks } from './checks.ts'
import { documents } from './documents.ts'
import { phone } from './phone.ts'

const server = await serve(0, `${import.meta.dir}/page.ts`)
const failed = await drive(
  Object.fromEntries(
    Object.entries({ ...checks, ...documents, ...phone }).map(([name, check]) => [
      name,
      (tab: Tab) =>
        check(tab, async (query: string, look: Look = {}) => {
          await tab.look({ width: 1440, height: 900, ...look })
          await tab.open(`${server.url}?lang=en&${query}`.replace(/lang=en&(.*lang=)/, '$1'))
          tab.complaints.push(...(await tab.run<string[]>('page.complaints')))
        }),
    ]),
  ),
)
await server.stop(true)
process.exit(failed ? 1 : 0)
