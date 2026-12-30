// The editor, on http://localhost:4324, under a strict security policy: `?page=orders&lang=fr&theme=dark`.
import { fileURLToPath } from 'node:url'

const here = import.meta.dir
const POLICY = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "connect-src 'self'", 'img-src data:', "frame-src 'self'", "base-uri 'none'", "form-action 'none'",
  "require-trusted-types-for 'script'", 'trusted-types lit-html viewkrafter viewkrafter-documents',
].join('; ')
const files: Record<string, string> = {
  '/style.css': `${here}/style.css`,
  '/documents/receipt.xml': `${here}/../../pages/example/documents/receipt.xml`,
  '/engine.wasm': `${here}/../../documents/engine.wasm`,
  '/forms.css': fileURLToPath(import.meta.resolve('@streamline-pulse/formkrafter-wc/styles.css')),
  '/views.css': `${here}/../../wc/dist/viewkrafter-wc/viewkrafter-wc.css`,
}

/** `entry` is the application, or what drives it for the tests. */
export async function serve(port: number, entry = `${here}/index.ts`) {
  const built = await Bun.build({ entrypoints: [entry], format: 'esm', splitting: true, naming: { entry: 'app.js', chunk: '[name]-[hash].js' }, conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"' } })
  if (!built.success) throw new AggregateError(built.logs, 'the application is not built')
  const scripts = new Map(built.outputs.map((one) => [one.path.replace(/^\.?\/?/, '/'), one]))
  return Bun.serve({
    port,
    hostname: 'localhost',
    fetch(request) {
      const { pathname } = new URL(request.url)
      const headers = { 'content-security-policy': POLICY }
      const script = scripts.get(pathname)
      if (script) return new Response(script, { headers: { ...headers, 'content-type': 'text/javascript' } })
      const page = /^\/pages\/([a-z-]+\.page\.json)$/.exec(pathname)?.[1]
      return new Response(Bun.file(page ? `${here}/../../pages/example/shop/${page}` : (files[pathname] ?? `${here}/index.html`)), { headers })
    },
  })
}

if (import.meta.main) console.log(`The editor is on ${(await serve(Number(process.env.PORT ?? 4324))).url}`)
