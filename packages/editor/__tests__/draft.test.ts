import { expect, test } from 'bun:test'
import { validatePage } from '@streamline-pulse/viewkrafter-core'
import { Draft } from '../lib/draft.ts'
import { Drawing } from '../lib/drawing.ts'
import { freeKey, keysOf, modelAt, partAt, scopeAt, wayTo } from '../lib/format.ts'
import { setAt } from '../lib/json-text.ts'

test('what is typed in one place comes back in one step, a move in its own', () => {
  const draft = new Draft('a', 1)
  draft.change('ab', 1, 'label')
  draft.change('abc', 1, 'label')
  draft.change('abd', 2)
  expect(draft.undo()).toBe(true)
  expect([draft.text, draft.at]).toEqual(['abc', 1])
  draft.undo()
  expect([draft.text, draft.undoable, draft.redoable]).toEqual(['a', false, true])
  draft.redo()
  expect(draft.text).toBe('abc')
  // Something else selected in between: another step.
  draft.change('abce', 1, 'label')
  draft.select(3)
  draft.change('abcef', 1, 'label')
  draft.undo()
  expect(draft.text).toBe('abce')
  expect(draft.redoable).toBe(true)
  draft.change('new', 1)
  expect(draft.redoable).toBe(false)
  expect(draft.change('new', 1)).toBe(false)
})

const PAGE = {
  name: 'shop.orders',
  blocks: [
    { kind: 'list', key: 'orders', when: 'params.all', address: true, spec: { model: 'shop.order', columns: [{ field: 'number' }] }, record: { facts: [{ field: 'client' }], tabs: [{ key: 'more', label: { en: 'More' }, blocks: [{ kind: 'text', text: { en: 'Hi' } }] }] }, menu: [{ key: 'pay', label: { en: 'Pay' } }] },
    { kind: 'card', key: 'side', blocks: [{ kind: 'text', text: { en: 'Hi' } }] },
    { kind: 'text', text: { en: 'Hi' } },
  ],
}

test('a path is read part by part, with its model and what its expressions read', () => {
  expect(wayTo(PAGE, ['blocks', 0, 'spec', 'columns', 0]).map((one) => one.part)).toEqual(['page', 'block', 'list-spec', 'column'])
  expect(partAt(PAGE, ['blocks', 0, 'record', 'facts', 0, 'field'])).toMatchObject({ part: 'fact', path: ['blocks', 0, 'record', 'facts', 0] })
  expect(modelAt(PAGE, ['blocks', 0, 'record', 'facts', 0])).toBe('shop.order')
  expect(scopeAt(PAGE, ['blocks', 0, 'menu', 0])).toBe('record')
  expect(scopeAt(PAGE, ['blocks', 0, 'record', 'tabs', 0])).toBe('record')
  expect(scopeAt(PAGE, ['blocks', 1])).toBe('params')
  expect(freeKey('side', keysOf(PAGE))).toBe('side-2')
})

const drawing = () => new Drawing(({ code }) => ({ kind: 'hole', ...(code ? { code } : {}) }))
const drawn = (one: Drawing, text: string, scene?: (string | number)[]) => {
  const spec: unknown = JSON.parse(text)
  const read = validatePage(spec)
  return one.draw(text, spec, read.ok ? [] : read.errors, {}, scene) as { blocks: Record<string, unknown>[] }
}

test('what hides a block is left out, and what did not change stays the same object', () => {
  const one = drawing()
  const text = JSON.stringify(PAGE, null, 2)
  const first = drawn(one, text)
  expect(first.blocks[0]).not.toHaveProperty('when')
  expect(first.blocks[0]).not.toHaveProperty('address')
  const next = drawn(one, setAt(text, ['blocks', 1, 'label'], { en: 'Side' }))
  expect(next.blocks[0]).toBe(first.blocks[0])
  expect(next.blocks[1]).not.toBe(first.blocks[1])
  // Three texts are the same letters, and three places.
  const texts = [(next.blocks[0].record as { tabs: { blocks: object[] }[] }).tabs[0].blocks[0], (next.blocks[1].blocks as object[])[0], next.blocks[2]]
  expect(new Set(texts).size).toBe(3)
  expect(texts.map((t) => one.places.get(t))).toEqual([['blocks', 0, 'record', 'tabs', 0, 'blocks', 0], ['blocks', 1, 'blocks', 0], ['blocks', 2]])
  expect(one.places.get(next.blocks[1].blocks as object)).toEqual(['blocks', 1, 'blocks'])
})

test('a block that is not finished leaves a place to fill, and the others are drawn', () => {
  const one = drawing()
  const spec = structuredClone(PAGE) as { blocks: Record<string, unknown>[] }
  delete spec.blocks[2].text
  spec.blocks[1].blocks = []
  const out = drawn(one, JSON.stringify(spec))
  expect(out.blocks[2]).toEqual({ kind: 'hole', code: 'vk.missing_property' })
  expect(out.blocks[1]).toMatchObject({ kind: 'card', blocks: [{ kind: 'hole' }] })
  expect(one.places.get((out.blocks[1].blocks as object[])[0])).toEqual(['blocks', 1, 'blocks', 0])
  expect(validatePage(out, { kinds: ['hole'] })).toEqual({ ok: true })
  expect(drawn(drawing(), '{ "blocks": [] }').blocks).toHaveLength(1)
  expect(drawn(drawing(), '{}').blocks).toHaveLength(1)
})

test('the record a list opens is drawn alone', () => {
  const one = drawing()
  const out = drawn(one, JSON.stringify(PAGE), ['blocks', 0, 'record'])
  expect(out.blocks).toHaveLength(1)
  expect(out.blocks[0]).toMatchObject({ kind: 'record', model: 'shop.order', facts: [{ field: 'client' }] })
  expect(one.places.get(out.blocks[0])).toEqual(['blocks', 0, 'record'])
})
