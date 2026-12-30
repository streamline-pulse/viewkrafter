/** The example in the engine of Safari, on a Mac: `bun browser/webkit.ts`. */
import { serve } from '../example/server.ts'

const server = await serve(0, `${import.meta.dir}/page.ts`)
const looks = ['lang=en&theme=light', 'lang=fr&theme=dark', 'lang=fr&theme=light&look=phone']
const pages = ['orders', 'orders/new', 'board', 'clients', 'figures', 'settings', 'counter'].flatMap((path) => looks.map((look) => `${server.url}${path}?${look}`))
const run = Bun.spawn(['swift', `${import.meta.dir}/../../kit/browser/webkit.swift`, ...pages], { stdout: 'inherit', stderr: 'inherit' })
const code = await run.exited
await server.stop(true)
process.exit(code)
