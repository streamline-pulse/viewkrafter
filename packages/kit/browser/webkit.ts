/** The page in the engine of Safari, on a Mac: `bun browser/webkit.ts`. */
import { serve } from './server.ts'

const server = await serve()
const pages = ['lang=en&theme=light', 'lang=fr&theme=dark', 'lang=en&theme=light&look=phone', 'only=none&shared=1'].map((query) => `${server.url}?${query}`)
const run = Bun.spawn(['swift', `${import.meta.dir}/webkit.swift`, ...pages], { stdout: 'inherit', stderr: 'inherit' })
const code = await run.exited
await server.stop(true)
process.exit(code)
