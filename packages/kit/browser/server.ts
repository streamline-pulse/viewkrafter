/** The page of the browser tests, under the strictest security policy a page can ask for. */
const here = import.meta.dir
const POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", 'img-src data:', "connect-src 'self'", "base-uri 'none'", "form-action 'none'",
  "require-trusted-types-for 'script'", 'trusted-types lit-html viewkrafter',
].join('; ')

export async function serve(port = 0) {
  const built = await Bun.build({ entrypoints: [`${here}/page.ts`], format: 'esm', conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"' } })
  const script = await built.outputs[0].text()
  const files: Record<string, string> = { '/': `${here}/page.html`, '/page.css': `${here}/page.css`, '/views.css': `${here}/../../wc/src/global/viewkrafter.css` }
  return Bun.serve({
    port,
    hostname: 'localhost',
    fetch(request) {
      const { pathname } = new URL(request.url)
      const headers = { 'content-security-policy': POLICY }
      if (pathname === '/page.js') return new Response(script, { headers: { ...headers, 'content-type': 'text/javascript' } })
      return files[pathname] ? new Response(Bun.file(files[pathname]), { headers }) : new Response('', { status: 204 })
    },
  })
}

if (import.meta.main) console.log(`The components are on ${(await serve(Number(process.env.PORT ?? 4391))).url}`)
