/** The example in a real browser: `bun browser/run.ts`, or some of the tests by name. `PICTURES=<folder>` keeps what each page looks like. */
import type { Look, Tab } from '../../kit/browser/chrome.ts'
import { drive } from '../../kit/browser/drive.ts'
import { serve } from '../example/server.ts'
import { checks } from './checks.ts'

const server = await serve(0, `${import.meta.dir}/page.ts`)
const failed = await drive(
  Object.fromEntries(
    Object.entries(checks).map(([name, check]) => [
      name,
      (tab: Tab) =>
        check(tab, async (path: string, look: Look = {}) => {
          await tab.look(look)
          await tab.open(`${server.url}${path}`)
        }),
    ]),
  ),
)
await server.stop(true)
process.exit(failed ? 1 : 0)
