import { expect, test } from 'bun:test'
import { insertAt, moveAt, readPath, removeAt, setAt, written } from '../lib/json-text.ts'

const PAGE = `{
  "v": 1,
  "label": { "en": "Figures",   "fr": "Chiffres" },
  "blocks": [
    { "kind": "text", "key": "a", "text": { "en": "One" } },
    {
      "kind": "card",
      "own": [1,2,   3],
      "blocks": [
        { "kind": "link", "to": "/x" }
      ]
    }
  ]
}
`

test('one value changes, and every other letter stays', () => {
  const out = setAt(PAGE, ['label', 'fr'], 'Les chiffres')
  expect(out).toBe(PAGE.replace('"Chiffres"', '"Les chiffres"'))
  // The same value writes nothing; an object is compared by what it holds.
  expect(setAt(PAGE, ['label'], { en: 'Figures', fr: 'Chiffres' })).toBe(PAGE)
  expect(setAt(PAGE, ['label'], { en: 'Figures', fr: 'X' })).toBe(PAGE.replace('Chiffres', 'X'))
})

test('a new property goes where the format has it, and leaves with its comma', () => {
  const order = ['name', 'label', 'needs', 'blocks']
  const out = setAt(PAGE, ['needs'], 'shop.read', order)
  expect(out).toBe(PAGE.replace('  "blocks": [\n    {', '  "needs": "shop.read",\n  "blocks": [\n    {'))
  expect(setAt(out, ['needs'], undefined)).toBe(PAGE)
  // The first of the order still comes after what the format does not order.
  expect(setAt(PAGE, ['name'], 'a.b', order)).toBe(PAGE.replace('  "v": 1,\n', '  "v": 1,\n  "name": "a.b",\n'))
  expect(setAt(PAGE, ['blocks', 1, 'show', 'deep'], true)).toContain('      ],\n      "show": { "deep": true }\n    }')
})

test('items come, go and move as they are written', () => {
  const block = { kind: 'text', text: { en: 'Two' } }
  const more = insertAt(PAGE, ['blocks'], 1, block)
  expect(more).toBe(PAGE.replace('"One" } },\n', '"One" } },\n    { "kind": "text", "text": { "en": "Two" } },\n'))
  expect(removeAt(more, ['blocks', 1])).toBe(PAGE)
  expect(JSON.parse(removeAt(PAGE, ['blocks', 0])).blocks).toHaveLength(1)

  // Out of the card, then back: the same file.
  const out = moveAt(PAGE, ['blocks', 1, 'blocks', 0], ['blocks'], 0)
  expect(out.path).toEqual(['blocks', 0])
  expect(out.text).toContain('  "blocks": [\n    { "kind": "link", "to": "/x" },\n    { "kind": "text"')
  expect(out.text).toContain('"own": [1,2,   3],\n      "blocks": []')
  const back = moveAt(out.text, ['blocks', 0], ['blocks', 2, 'blocks'], 0)
  expect(back.path).toEqual(['blocks', 1, 'blocks', 0])
  expect(back.text).toBe(PAGE)

  // Its lines follow the depth it goes to; what it holds is not written again.
  const first = moveAt(PAGE, ['blocks', 1], ['blocks'], 0)
  expect(first.text).toContain('    {\n      "kind": "card",\n      "own": [1,2,   3],')
  expect(moveAt(first.text, ['blocks', 0], ['blocks'], 2).text).toBe(PAGE)
  expect(() => moveAt(PAGE, ['blocks', 1], ['blocks', 1, 'blocks'], 0)).toThrow()
})

test('a file keeps its way of writing: on one line, all open, or with tabs', () => {
  const value = { v: 1, blocks: [{ kind: 'text', text: { en: 'One' } }] }
  const block = { kind: 'text', text: { en: 'Two' } }
  const both = { v: 1, blocks: [...value.blocks, block] }
  for (const indent of [undefined, 2, 4, '\t'] as const) expect(insertAt(JSON.stringify(value, null, indent), ['blocks'], 1, block)).toBe(JSON.stringify(both, null, indent))
  for (const indent of [undefined, 2, '\t'] as const) expect(setAt(JSON.stringify(value, null, indent), ['blocks'], both.blocks)).toBe(JSON.stringify(both, null, indent))
})

test('a short list stays on its line, a long one opens', () => {
  const list = '{\n  "columns": [{ "field": "a" }, { "field": "b" }]\n}'
  expect(insertAt(list, ['columns'], 1, { field: 'c' })).toBe('{\n  "columns": [{ "field": "a" }, { "field": "c" }, { "field": "b" }]\n}')
  const long = insertAt(list, ['columns'], 2, { field: 'c', label: { en: 'A label that takes some room', fr: 'Un nom qui prend de la place' } })
  expect(long).toStartWith('{\n  "columns": [\n    { "field": "a" },\n    { "field": "b" },\n')
})

test('whatever is changed, the text reads as the value does', () => {
  // A walk by chance, the same each time.
  let seed = 7
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  let text = PAGE
  for (let i = 0; i < 400; i++) {
    const value = JSON.parse(text) as { blocks: { blocks?: object[] }[] }
    const blocks = value.blocks
    const at = blocks.length ? next(blocks.length) : 0
    const how = blocks.length < 3 ? 0 : next(4)
    if (how === 0) {
      const one = next(2) ? { kind: 'card', key: `k${i}`, blocks: [{ kind: 'text', text: { en: `t${i}` } }] } : { kind: 'text', key: `k${i}` }
      text = insertAt(text, ['blocks'], at, one)
      blocks.splice(at, 0, one)
    } else if (how === 1) {
      text = removeAt(text, ['blocks', at])
      blocks.splice(at, 1)
    } else if (how === 2) {
      const to = next(blocks.length + 1)
      text = moveAt(text, ['blocks', at], ['blocks'], to).text
      const [one] = blocks.splice(at, 1)
      blocks.splice(to > at ? to - 1 : to, 0, one)
    } else {
      text = setAt(text, ['blocks', at, 'label'], { en: `n${i}` })
      Object.assign(blocks[at], { label: { en: `n${i}` } })
    }
    expect(JSON.parse(text)).toEqual(value)
  }
  expect(text).not.toMatch(/,\s*[\]}]|[^\S\n]\n/)
})

test('paths are read as the check tells them', () => {
  const path = ['blocks', 0, 'spec', 'columns', 12, 'field']
  expect(written(path)).toBe('$.blocks[0].spec.columns[12].field')
  expect(readPath(written(path))).toEqual(path)
  expect(readPath('$')).toEqual([])
})
