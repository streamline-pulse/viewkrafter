/** Runs checks in the Chrome of the machine; `PICTURES=<folder>` keeps what each page looks like at its end. */
import { startChrome, type Tab } from './chrome.ts'

/** What a check finds wrong: said as it is, without where the code was. */
export class Fail extends Error {}

/** Those whose names hold one of the words of the command, or all; gives how many failed. */
export async function drive(checks: Record<string, (tab: Tab) => Promise<void>>, wanted = process.argv.slice(2)): Promise<number> {
  const chosen = Object.entries(checks).filter(([name]) => !wanted.length || wanted.some((w) => name.includes(w)))
  const chrome = await startChrome()
  const waiting = [...chosen]
  let failed = 0
  // Four pages at a time: enough to go fast, few enough for the machine.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [name, check] = next
        const tab = await chrome.tab()
        const start = performance.now()
        try {
          await Promise.race([check(tab), new Promise((_, late) => setTimeout(() => late(new Fail('it did not end in 40 seconds')), 40_000))])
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
  console.log(failed ? `${failed} of ${chosen.length} failed` : `${chosen.length} passed`)
  return failed
}
