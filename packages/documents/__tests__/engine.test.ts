// The engine in WebAssembly answers what the Rust tests ask: `parity/documents.json` is read by both.
import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'

import parity from '../../../parity/documents.json'
import { DocumentError, loadEngine, type DrawOptions, type Templates } from '../lib/index.ts'

const file = new URL('../engine.wasm', import.meta.url)
if (!existsSync(file)) throw new Error('engine.wasm is not there: `bun run engine` compiles it')
const engine = await loadEngine(readFileSync(file))

const now = '2026-03-01T09:30:00Z'
const one = (xml: string) => engine.open({ files: [{ owner: 'shop', file: 'shop/a.xml', xml }] })
const inside = (html: string) => html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'))
const draw = (xml: string, locale = 'en') => one(xml).draw('shop.a', parity.scope, { locale, now, currency: 'XOF' })
const printed = (expr: string) => `<document><t t-out="html(${expr.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')})"/></document>`

test('expressions', async () => {
  for (const [expr, wanted] of parity.alike as [string, unknown][]) {
    expect([expr, JSON.parse(inside((await draw(printed(`json(${expr})`))).html))]).toEqual([expr, wanted])
  }
  for (const [expr, , wanted] of parity.apart as [string, unknown, unknown, string][]) {
    expect([expr, JSON.parse(inside((await draw(printed(`json(${expr})`))).html))]).toEqual([expr, wanted])
  }
  for (const [expr, locale, wanted] of parity.gives as [string, string, string][]) {
    expect([expr, inside((await draw(printed(expr), locale)).html)]).toEqual([expr, wanted])
  }
  for (const [expr, missing] of parity.fails as [string, string | null][]) {
    const why = await draw(printed(expr)).catch((error) => error)
    expect(why).toBeInstanceOf(DocumentError)
    expect([expr, why.missing ?? null]).toEqual([expr, missing])
  }
})

interface Case extends Templates {
  name: string
  draw: string
  data: unknown
  locale?: string
  html?: string
  body?: string
  fails?: string
  missing?: string | null
  at?: number[]
  filename?: string | null
  aside?: string[]
}

for (const one of parity.documents as unknown as Case[]) {
  test(one.name, async () => {
    const library = engine.open({ files: one.files, versions: one.versions })
    const asked: DrawOptions = { locale: one.locale ?? 'en', now, currency: 'XOF' }
    if (one.fails) {
      const why = await library.draw(one.draw, one.data, asked).catch((error) => error)
      expect(why.message).toStartWith(one.fails)
      expect([why.missing ?? null, why.line ?? 0, why.column ?? 0]).toEqual([one.missing ?? null, ...(one.at ?? [])])
      return
    }
    const drawn = await library.draw(one.draw, one.data, asked)
    if (one.html) expect(drawn.html).toBe(one.html)
    if (one.body) expect(inside(drawn.html)).toBe(one.body)
    expect(drawn.filename).toBe(one.filename ?? null)
    expect(drawn.set_aside.map((f) => f.message)).toEqual(one.aside ?? [])
    library.close()
    expect(() => library.names()).toThrow('closed')
  })
}

test('checks', () => {
  for (const [xml, code, part] of parity.checks as [string, string, string][]) {
    const { findings } = one(xml).check()
    expect([xml, findings.length, findings[0]?.code]).toEqual([xml, 1, code])
    expect(findings[0]?.message).toContain(part)
  }
})

test('a picture is given its address, and one without is told', async () => {
  const library = one(`<document><img t-att-src="image(photo)"/><img t-att-src="image({ 'b': 1, 'a': logo })"/></document>`)
  const asked: unknown[] = []
  const data = { photo: 'me.png', logo: 2 }
  const drawn = await library.draw('shop.a', data, { picture: (value) => (asked.push(value), value === 'me.png' ? 'data:me' : undefined) })
  expect(asked).toEqual(['me.png', { a: 2, b: 1 }])
  expect(drawn.html).toContain('<img src="data:me">')
  expect(drawn.pictures).toEqual([{ a: 2, b: 1 }])
  expect((await library.draw('shop.a', data)).pictures).toEqual(asked)
  expect(library.pictures('shop.a')).toHaveLength(2)
})

test('a template is changed where it is, and nowhere else', () => {
  const xml = `<document  page='A5'>\n  <p class = "a">&eacute; x</p>\n</document>`
  expect(engine.edit(xml).xml).toBe(xml)
  const { xml: made, tree } = engine.edit(xml, [
    { do: 'set_attribute', at: [1], name: 'class', value: 'b' },
    { do: 'insert', into: [], before: 1, xml: '<h1>T</h1>' },
    { do: 'move', from: [1], into: [2], before: 1 },
  ])
  expect(made).toBe(`<document  page='A5'>\n  <p class = "b">&eacute; x<h1>T</h1></p>\n</document>`)
  expect(tree).toMatchObject({ kind: 'element', tag: 'document', children: [{ kind: 'text' }, { tag: 'p' }, { kind: 'text' }] })
  expect(() => engine.edit(xml, [{ do: 'insert', into: [1], before: 0, xml: '</p><p>' }])).toThrow(DocumentError)
})

test('what is nested without end is refused, and the engine goes on', async () => {
  const deep = `<document>${'<b>'.repeat(5000)}${'</b>'.repeat(5000)}</document>`
  const library = one('<document><p t-out="name"/></document>')
  expect(one(deep).check().findings[0]?.level).toBe('error')
  expect(one(`<document><p t-out="${'('.repeat(3000)}1${')'.repeat(3000)}"/></document>`).check().findings).toHaveLength(1)
  // Called parts count too.
  const parts = Array.from({ length: 300 }, (_, i) => ({ owner: 'shop', file: `shop/p${i}.xml`, xml: `<t><i><t t-call="shop.p${i + 1}"/></i></t>` }))
  const chain = engine.open({ files: [{ owner: 'shop', file: 'shop/a.xml', xml: '<document><t t-call="shop.p0"/></document>' }, ...parts, { owner: 'shop', file: 'shop/p300.xml', xml: '<t>end</t>' }] })
  await expect(chain.draw('shop.a', {})).rejects.toThrow(DocumentError)
  expect((await library.draw('shop.a', { name: 'Awa' })).html).toContain('<p>Awa</p>')
})

test('the day is the one of these clocks', async () => {
  const at = new Date(2026, 2, 1, 0, 5)
  expect((await one('<document><p t-out="today()"/></document>').draw('shop.a', {}, { now: at })).html).toContain('<p>2026-03-01</p>')
})
