// The example, on http://localhost:4322. `bun run engine` first: it compiles the engine.
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
// WebAssembly is compiled by 'wasm-unsafe-eval' alone; the styles are those of the document, which
// the frame of the preview reads under the policy of this page.
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const files: Record<string, string> = {
  '/': `${here}index.html`,
  '/style.css': `${here}style.css`,
  '/engine.wasm': `${here}../engine.wasm`,
}

async function app(): Promise<Response> {
  const built = await Bun.build({ entrypoints: [`${here}app.ts`], format: 'esm' })
  return new Response(built.outputs[0], { headers: { 'content-type': 'text/javascript' } })
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4322),
  hostname: 'localhost',
  async fetch(request) {
    const { pathname } = new URL(request.url)
    const known = files[pathname]
    const reply = pathname === '/app.js' ? await app() : known ? new Response(Bun.file(known)) : new Response('Nothing here', { status: 404 })
    reply.headers.set('content-security-policy', POLICY)
    return reply
  },
})

console.log(`http://localhost:${server.port}`)
