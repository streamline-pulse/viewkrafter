// The example, on http://localhost:4322, under the strictest security policy a page can ask for.
const here = import.meta.dir
const POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", 'img-src data:', "base-uri 'none'", "form-action 'none'",
  "require-trusted-types-for 'script'", 'trusted-types lit-html viewkrafter',
].join('; ')

interface Repair {
  id: number
  number: string
  bike: string
  owner: string
  mechanic: string
  status: string
  received: string
  finished?: string
  due?: string
  price?: { amount_minor: number; currency: string }
}

let last = 0
const repair = (bike: string, owner: string, mechanic = '', status = 'running', due?: string, cents?: number): Repair => ({
  id: ++last,
  number: `R-2027-${String(last).padStart(4, '0')}`,
  bike, owner, mechanic, status, due,
  received: `2027-03-0${(last % 8) + 1}T09:${10 + last}:00`,
  finished: status === 'ready' ? '2027-03-10T16:20:00' : undefined,
  price: cents ? { amount_minor: cents, currency: 'EUR' } : undefined,
})
let repairs = [
  repair('Tandem', 'Lou', 'Awa', 'running', '2027-03-12', 8450),
  repair('Cargo', 'Noa', 'Jonas', 'waiting', '2027-03-15', 21000),
  repair('Pliant', 'Élie', 'Mina', 'ready', '2027-03-09', 1800),
  repair('Gravel', 'Sam', '', 'running', '2027-03-18'),
  repair('Mixte', 'Ana', 'Awa', 'waiting', '2027-03-20', 6290),
  repair('Fixie', 'Tom', 'Mina', 'running', '2027-03-23', 12000),
  repair('Randonneuse', 'Ève', 'Jonas', 'ready', '2027-03-11', 4300),
]

const refused = (status: number, message: string) => Response.json({ error: { code: 'refused', message } }, { status })
const done = () => new Response(null, { status: 204 })

async function data(request: Request, id: number): Promise<Response> {
  if (request.method === 'GET') return Response.json(repairs)
  if (request.method === 'DELETE') {
    repairs = repairs.filter((one) => one.id !== id)
    return done()
  }
  const body = (await request.json()) as Partial<Repair>
  if (request.method === 'PUT') {
    repairs = repairs.map((one) => (one.id === id ? { ...one, status: String(body.status), finished: new Date().toISOString() } : one))
    return done()
  }
  const [bike, owner] = [String(body.bike ?? '').trim(), String(body.owner ?? '').trim()]
  if (repairs.some((one) => one.bike === bike && one.owner === owner)) return refused(409, `${bike} · ${owner}: already here / déjà là.`)
  repairs = [repair(bike, owner, body.mechanic ?? ''), ...repairs]
  return Response.json({ id: last }, { status: 201 })
}

const files = ['index.html', 'style.css', 'screens.xml']

export function serve(port: number) {
  return Bun.serve({
    port,
    hostname: 'localhost',
    async fetch(request) {
      const { pathname } = new URL(request.url)
      const [, first, , id] = pathname.split('/')
      let reply = new Response('Not found', { status: 404 })
      if (first === 'data') reply = await data(request, Number(id))
      else if (pathname === '/app.js') {
        const built = await Bun.build({ entrypoints: [`${here}/app.ts`], format: 'esm', conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"' } })
        reply = new Response(built.outputs[0], { headers: { 'content-type': 'text/javascript' } })
      } else if (pathname === '/' || files.includes(pathname.slice(1))) reply = new Response(Bun.file(`${here}/${pathname.slice(1) || 'index.html'}`))
      reply.headers.set('content-security-policy', POLICY)
      return reply
    },
  })
}

if (import.meta.main) console.log(`The example is on ${serve(Number(process.env.PORT ?? 4322)).url}`)
