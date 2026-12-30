import { expect, test } from 'bun:test'
import { validatePage, type ModelMeta } from '@streamline-pulse/viewkrafter-core'
import { Composer } from '../lib/composer.ts'
import { readCondition, writeCondition } from '../lib/condition.ts'
import { KINDS } from '../lib/messages.ts'

const ORDER: ModelMeta = {
  model: 'shop.order',
  fields: [
    { name: 'id', type: 'integer' },
    { name: 'number', type: 'text', readonly: true },
    { name: 'client', type: 'text' },
    { name: 'amount', type: 'money' },
    { name: 'status', type: 'status', options: ['draft', 'sent'] },
  ],
}
const known = {
  languages: ['en', 'fr'],
  models: [{ value: 'shop.order' }],
  names: { templates: ['shop.Lines'], elements: ['shop-map'], documents: ['shop.Receipt'] },
  own: {},
  check: (spec: unknown) => validatePage(spec, { kinds: ['document'] }),
}
function composing(text = '') {
  const one = new Composer(text, known)
  one.metas.set('shop.order', ORDER)
  return one
}
const blocks = (one: Composer) => (one.spec as { blocks: Record<string, unknown>[] }).blocks

test('every kind of block starts with nothing to correct, or a place to fill', () => {
  for (const kind of Object.keys(KINDS)) {
    const one = composing()
    one.add(kind)
    expect(one.at).toEqual(['blocks', 0])
    const holds = ['columns', 'card', 'tabs'].includes(kind)
    expect(one.faults().filter((e) => e.code !== 'vk.missing_blocks').map((e) => `${kind} ${e.path} ${e.message}`)).toEqual([])
    if (!holds) expect(one.errors).toEqual([])
  }
})

test('a page is composed, then undone to its first letter', () => {
  const one = composing()
  const first = one.text
  one.add('list')
  one.add('card')
  expect(blocks(one).map((b) => b.kind)).toEqual(['list', 'card'])
  // The card is empty: the next one goes in it, the one after beside it.
  one.add('text')
  expect(one.at).toEqual(['blocks', 1, 'blocks', 0])
  one.add('text')
  expect(one.at).toEqual(['blocks', 1, 'blocks', 1])
  one.set(['blocks', 1, 'blocks', 1, 'text', 'en'], 'H')
  one.set(['blocks', 1, 'blocks', 1, 'text', 'en'], 'Hi')
  const last = one.text
  one.undo()
  expect(one.text).not.toContain('"H"')
  one.redo()
  expect(one.text).toBe(last)
  while (one.undo());
  expect(one.text).toBe(first)
})

test('blocks move with the arrows, in and out of what holds them', () => {
  const one = composing('{ "blocks": [{ "kind": "card", "blocks": [] }, { "kind": "text", "text": { "en": "Hi" } }] }')
  one.select(['blocks', 1])
  expect(one.move(one.at, one.further('in')!)).toBe(true)
  expect(one.at).toEqual(['blocks', 0, 'blocks', 0])
  expect(one.further('up')).toBeUndefined()
  one.move(one.at, one.further('out')!)
  expect(one.at).toEqual(['blocks', 1])
  one.move(one.at, one.further('up')!)
  expect(blocks(one).map((b) => b.kind)).toEqual(['text', 'card'])
  // A card does not go into itself, nor a block among tabs.
  expect(one.move(['blocks', 1], { list: ['blocks', 1, 'blocks'], index: 0 })).toBe(false)
  one.add('tabs')
  const [tabs] = [one.at]
  expect(one.move(['blocks', 0], { list: [...tabs, 'tabs'], index: 0 })).toBe(false)
})

test('a place that is not written yet takes a block, and an empty one goes', () => {
  const one = composing('{ "blocks": [{ "kind": "text", "text": { "en": "Hi" } }, { "kind": "text", "text": { "en": "You" } }] }')
  expect(one.move(['blocks', 1], { list: ['aside'], index: 0 })).toBe(true)
  expect(one.at).toEqual(['aside', 0])
  expect(one.errors).toEqual([])
  one.move(['aside', 0], { list: ['blocks'], index: 0 })
  expect(one.spec).not.toHaveProperty('aside')
  one.aim(['aside'])
  one.add('text')
  expect(one.at).toEqual(['aside', 0])
  one.take()
  expect(one.spec).not.toHaveProperty('aside')
  expect(one.at).toEqual([])
})

test('a copy has names of its own', () => {
  const one = composing()
  one.add('tabs')
  one.duplicate()
  expect(blocks(one).map((b) => [b.key, (b.tabs as { key: string }[]).map((t) => t.key)])).toEqual([['tabs', ['tab-1', 'tab-2']], ['tabs-2', ['tab-3', 'tab-4']]])
  expect(one.errors.map((e) => e.code)).not.toContain('vk.duplicate_key')
})

test('parts of a list come from the model, and what it does not have is told', () => {
  const one = composing()
  one.add('list')
  one.set(['blocks', 0, 'spec', 'columns'], [{ field: 'number' }])
  one.addPart(['blocks', 0, 'spec', 'columns'], 'column')
  expect(one.spot(one.at)).toMatchObject({ part: 'column', value: { field: 'client' } })
  one.set([...one.at, 'field'], 'clent')
  expect(one.faults()).toEqual([{ code: 'unknown_field', path: '$.blocks[0].spec.columns[1].field', message: 'clent' }])
  expect(one.rows().map((row) => [row.part, row.depth, row.wrong])).toEqual([['page', 0, 0], ['block', 1, 1]])
  one.addPart(['blocks', 0, 'facets'], 'facet')
  expect(one.spot(one.at)?.value).toEqual({ field: 'status' })
  // The last one goes with its list.
  one.take()
  expect(blocks(one)[0]).not.toHaveProperty('facets')
})

test('a text that does not read is left as it is', () => {
  const one = composing('{ "blocks": [')
  expect(one.broken).toBe(true)
  expect(one.rows()).toEqual([])
  one.replace('{ "blocks": [] }')
  expect(one.broken).toBe(false)
})

test('a condition is read as it is said, or left as it is written', () => {
  const said = "record.status === 'draft' && !record.email && record.amount > 10"
  const read = readCondition(said, 'record')
  expect(read).toEqual([{ field: 'status', how: 'eq', value: 'draft' }, { field: 'email', how: 'empty' }, { field: 'amount', how: 'gt', value: 10 }])
  expect(writeCondition(read!, 'record')).toBe(said)
  expect(writeCondition([{ field: 'name', how: 'eq', value: "l'an" }], 'record')).toBe("record.name === 'l\\'an'")
  expect(readCondition("record.name === 'l\\'an'", 'record')).toEqual([{ field: 'name', how: 'eq', value: "l'an" }])
  for (const other of ["can('x')", 'record.a || record.b', "record.a === 'x && y'", 'values.a']) expect(readCondition(other, 'record')).toBeNull()
  expect(readCondition('', 'record')).toEqual([])
})
