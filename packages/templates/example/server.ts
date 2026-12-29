// The example, on http://localhost:4321, under the strictest security policy a page can ask for.
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types lit-html viewkrafter',
].join('; ')

let last = 4
let tools = [
  { id: 1, name: 'Cordless drill', lentTo: '', deposit: 60 },
  { id: 2, name: 'Extension ladder', lentTo: 'Awa', deposit: 90 },
  { id: 3, name: 'Wallpaper steamer', lentTo: '', deposit: 40 },
  { id: 4, name: 'Orbital sander', lentTo: 'Jonas', deposit: 50 },
]

const refused = (status: number, message: string) => Response.json({ error: { code: 'refused', message } }, { status })

async function data(request: Request, id: number): Promise<Response> {
  if (request.method === 'GET') return Response.json(tools)
  if (request.method === 'DELETE') {
    tools = tools.filter((tool) => tool.id !== id)
    return new Response(null, { status: 204 })
  }
  const body = (await request.json()) as { name?: string; lentTo?: string }
  if (request.method === 'PUT') {
    tools = tools.map((tool) => (tool.id === id ? { ...tool, lentTo: String(body.lentTo ?? '') } : tool))
    return new Response(null, { status: 204 })
  }
  const name = String(body.name ?? '')
  if (tools.some((tool) => tool.name.toLowerCase() === name.toLowerCase())) return refused(409, `${name} is in the library already.`)
  tools = [...tools, { id: ++last, name, lentTo: '', deposit: 30 }]
  return Response.json({ id: last }, { status: 201 })
}

async function app(): Promise<Response> {
  const built = await Bun.build({ entrypoints: [`${here}app.ts`], format: 'esm' })
  return new Response(built.outputs[0], { headers: { 'content-type': 'text/javascript' } })
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4321),
  hostname: 'localhost',
  async fetch(request) {
    const { pathname } = new URL(request.url)
    const [, first, , id] = pathname.split('/')
    const reply = first === 'data' ? await data(request, Number(id)) : pathname === '/app.js' ? await app() : await file(pathname)
    reply.headers.set('content-security-policy', POLICY)
    return reply
  },
})

async function file(pathname: string): Promise<Response> {
  const name = pathname === '/' ? 'index.html' : pathname.slice(1)
  if (!['index.html', 'style.css', 'tools.xml', 'deposits.xml', 'broken.xml'].includes(name)) return new Response('Not found', { status: 404 })
  return new Response(Bun.file(here + name))
}

console.log(`The example is on ${server.url}`)
