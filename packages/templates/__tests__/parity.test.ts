// The answers every implementation of the templates gives alike: `parity/templates.json`.
import { beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Failure } from '../lib/changes.ts'
import { blamed, compiled, markComponentTag } from '../lib/compile.ts'
import { Component, define, templateOf } from '../lib/component.ts'
import { ExpressionError, parse, run } from '../lib/expressions.ts'
import { addTemplates, onSetAside, protect, resetTemplates, setRights, template, type Keeper, type SetAside } from '../lib/store.ts'
import documents from '../../../parity/documents.json'
import parity from '../../../parity/templates.json'
import { draw, place, shown, ticks } from './helpers.ts'

interface Case {
  name: string
  house?: boolean
  owners: { owner: string; files: string[] }[]
  aside: SetAside[]
  root?: string
  lacks?: string[]
  refused?: { owner: string; reason: string }[]
  templates: Record<string, string>
}

let told: SetAside[] = []
let stop = () => {}

beforeEach(() => {
  stop()
  resetTemplates()
  told = []
  stop = onSetAside((what) => told.push(what))
  setRights(parity.rights)
})

const { house } = parity
for (const [tag, name] of Object.entries(house.protection.components)) define(tag, class extends Component { static override template = name })

describe('changes', () => {
  test.each((parity.cases as unknown as Case[]).map((c) => [c.name, c] as const))('%s', (_, c) => {
    let keeper: Keeper | null = null
    if (c.house) {
      addTemplates('house', house.templates)
      keeper = protect(house.protection.owner, house.protection)
    }
    const refused: { owner: string; reason: string }[] = []
    for (const { owner, files } of c.owners) {
      for (const xml of files) {
        try {
          addTemplates(owner, xml)
        } catch (e) {
          refused.push({ owner, reason: (e as Error).message })
        }
      }
    }
    if (c.root) expect(keeper!.root(c.root)).toEqual(c.lacks!)
    expect(Object.fromEntries(Object.keys(c.templates).map((name) => [name, shown(template(name))]))).toEqual(c.templates)
    const key = (w: { owner: string; template?: string }) => `${w.owner} ${w.template ?? ''}`
    expect(told.map(key).sort()).toEqual(c.aside.map(key).sort())
    for (const want of c.aside) expect(told.find((t) => key(t) === key(want))!.reason).toContain(want.reason)
    expect(refused.map((r) => r.owner)).toEqual((c.refused ?? []).map((r) => r.owner))
    for (const [i, want] of (c.refused ?? []).entries()) expect(refused[i].reason).toContain(want.reason)
  })
})

describe('changes that fit and cannot be drawn', () => {
  interface Fault {
    name: string
    owners: { owner: string; files: string[] }[]
    aside: SetAside[]
    fails: Record<string, string>
  }
  test.each((parity.faults as unknown as Fault[]).map((c) => [c.name, c] as const))('%s', async (_, c) => {
    for (const { owner, files } of c.owners) for (const xml of files) addTemplates(owner, xml)
    const names = c.owners.flatMap(({ files }) => files.flatMap((xml) => /t-name="([^"]+)"/.exec(xml)?.[1] ?? []))
    const quiet = spyOn(console, 'error').mockImplementation(() => undefined)
    const fails: Record<string, string> = {}
    const failed = (e: Event) => (fails[templateOf(e.target as Component)] = (e as CustomEvent<Failure>).detail.reason)
    document.addEventListener('vk-failed', failed)
    for (const name of names) {
      const tag = name.toLowerCase().replace('.', '-')
      define(tag, class extends Component { static override template = name })
      place(tag)
      await ticks()
    }
    quiet.mockRestore()
    document.removeEventListener('vk-failed', failed)
    document.body.replaceChildren()
    const key = (w: SetAside) => `${w.owner} ${w.template}`
    expect(told.map(key).sort()).toEqual(c.aside.map(key).sort())
    for (const want of c.aside) expect(told.find((t) => key(t) === key(want))!.reason).toContain(want.reason)
    expect(Object.keys(fails)).toEqual(Object.keys(c.fails))
    for (const [name, reason] of Object.entries(c.fails)) expect(fails[name]).toContain(reason)
  })
})

describe('files', () => {
  test.each(parity.files.refused)('not %j', (xml) => {
    expect(() => addTemplates('shop', xml)).toThrow()
  })
  test.each(parity.files.accepted)('%j', (xml) => {
    addTemplates('shop', xml)
  })
})

describe('what stands in a template', () => {
  for (const tag of parity.read.components) markComponentTag(tag)
  const read = (body: string) => {
    addTemplates('shop', `<t t-name="shop.X">${body}</t>`)
    return compiled('shop.X')
  }
  test.each(parity.read.refused as [string, string][])('not %s', (body, reason) => {
    expect(() => read(body)).toThrow(reason)
  })
  test.each(parity.read.accepted)('%s', (body) => {
    read(body)
  })
})

describe('xpath', () => {
  // A row with a third word is right in browsers, where jsdom answers something else.
  const finds = (parity.xpath.finds as [string, string | null, string?][]).filter((row) => row.length === 2) as [string, string | null][]
  test.each(finds)('%s finds %p', (expr, found) => {
    addTemplates('shop', parity.xpath.template.replace('<t ', '<t t-name="shop.Doc" '))
    const escaped = expr.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
    addTemplates('alpha', `<t t-inherit="shop.Doc"><xpath expr="${escaped}" position="attributes"><attribute name="hit">1</attribute></xpath></t>`)
    const drawn = template('shop.Doc')
    const hit = [drawn, ...Array.from(drawn.getElementsByTagName('*'))].find((e) => e.getAttribute('hit'))
    expect(hit ? hit.getAttribute('id') : told[0].reason.includes('invalid xpath') ? 'invalid' : null).toBe(found)
  })
})

describe('expressions', () => {
  const { gives, invalid, refused, stopped } = parity.expressions
  const scope = () => structuredClone(parity.expressions.scope) as Record<string, unknown>

  test.each(gives as [string, unknown][])('%s gives %p', (source, value) => {
    expect(run(source, scope()) ?? null).toEqual(value as never)
  })
  test.each(invalid)('%p does not read', (source) => {
    expect(() => parse(source)).toThrow(ExpressionError)
  })
  test.each(refused)('%p is refused', (source) => {
    expect(() => parse(source)).toThrow(/is not readable|nests too deep/)
  })
  test.each(stopped)('%s is stopped', (source) => {
    parse(source)
    expect(() => run(source, scope())).toThrow(ExpressionError)
  })
})

describe('expressions of documents, read by a page', () => {
  const given = (source: string) => run(source, structuredClone(documents.scope) as Record<string, unknown>)

  test.each(documents.alike as [string, unknown][])('%s gives the same', (source, value) => {
    expect(given(source)).toEqual(value as never)
  })
  test.each(documents.apart as [string, unknown, unknown, string][])('%s gives %p here, and %p on a document', (source, page, document) => {
    const value = given(source)
    expect(typeof value === 'number' && !Number.isFinite(value) ? String(value) : (value ?? null)).toEqual(page as never)
    expect(page).not.toEqual(document)
  })
  test.each(documents.refused as [string, string][])('%s reads, and a document refuses it', (source) => {
    expect(() => parse(source)).not.toThrow()
  })
})

describe('what a template may write', () => {
  const scope = { code: 'x()', go: () => undefined }
  test.each(parity.written.refused)('not %s', (body) => {
    expect(() => draw(body, scope)).toThrow('cannot write')
  })
  test.each(parity.written.accepted)('%s', (body) => {
    expect(draw(body, scope).children.length).toBe(1)
  })
  test.each(parity.written.given)('not by a change: %s', (attribute) => {
    const tag = attribute.includes('sandbox') ? '<iframe sandbox="" src="/x"/>' : '<a href="">x</a>'
    addTemplates('shop', `<t t-name="shop.X">${tag}</t>`)
    addTemplates('alpha', `<t t-inherit="shop.X"><xpath expr="/*/*" position="attributes">${attribute}</xpath></t>`)
    let by: string | undefined
    try {
      compiled('shop.X')
    } catch (e) {
      by = blamed(e)
    }
    expect(by ?? told[0]?.owner).toBe('alpha')
  })
})
