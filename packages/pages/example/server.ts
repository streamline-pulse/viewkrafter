// The example, on http://localhost:4323, under the strictest security policy a page can ask for.
const here = import.meta.dir
const POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", 'img-src data:', "base-uri 'none'", "form-action 'none'",
  "require-trusted-types-for 'script'", 'trusted-types lit-html viewkrafter',
].join('; ')

const files: Record<string, string> = {
  '/style.css': `${here}/style.css`,
  '/shop/screens.xml': `${here}/shop/screens.xml`,
  // The styles of the views: `@streamline-pulse/viewkrafter-wc/styles.css`.
  '/views.css': `${here}/../../wc/dist/viewkrafter-wc/viewkrafter-wc.css`,
}

/** `entry` is the application, or what drives it for the tests. */
export async function serve(port: number, entry = `${here}/app.ts`) {
  // In several files: the code of a view comes the first time one is drawn.
  const built = await Bun.build({ entrypoints: [entry], format: 'esm', splitting: true, naming: { entry: 'app.js', chunk: '[name]-[hash].js' }, conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"' } })
  if (!built.success) throw new AggregateError(built.logs, 'the application is not built')
  const scripts = new Map(built.outputs.map((one) => [one.path.replace(/^\.?\/?/, '/'), one]))
  return Bun.serve({
    port,
    hostname: 'localhost',
    fetch(request) {
      const { pathname } = new URL(request.url)
      const script = scripts.get(pathname)
      const headers: Record<string, string> = { 'content-security-policy': POLICY }
      if (script) return new Response(script, { headers: { ...headers, 'content-type': 'text/javascript' } })
      // Every other address is one of the application.
      return new Response(Bun.file(files[pathname] ?? `${here}/index.html`), { headers })
    },
  })
}

if (import.meta.main) console.log(`The example is on ${(await serve(Number(process.env.PORT ?? 4323))).url}`)
