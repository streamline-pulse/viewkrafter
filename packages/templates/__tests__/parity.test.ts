// The answers every implementation of the templates gives alike: `parity/templates.json`.
import { beforeEach, describe, expect, test } from 'bun:test'
import { Component, define } from '../lib/component.ts'
import { ExpressionError, parse, run } from '../lib/expressions.ts'
import { addTemplates, onSetAside, protect, resetTemplates, setRights, template, type Keeper, type SetAside } from '../lib/store.ts'
import parity from '../../../parity/templates.json'
import { draw, shown } from './helpers.ts'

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
  const { gives, invalid, refused } = parity.expressions
  const scope = () => structuredClone(parity.expressions.scope) as Record<string, unknown>

  test.each(gives as [string, unknown][])('%s gives %p', (source, value) => {
    expect(run(source, scope()) ?? null).toEqual(value as never)
  })
  test.each(invalid)('%p does not read', (source) => {
    expect(() => parse(source)).toThrow(ExpressionError)
  })
  test.each(refused)('%s is stopped', (source) => {
    parse(source)
    expect(() => run(source, scope())).toThrow(ExpressionError)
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
})
