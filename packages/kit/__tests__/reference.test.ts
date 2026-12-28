/** The documentation of each component says what its code reads, tells and holds: no more, no less. */
import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { reference } from '../gallery/reference.ts'
import { pieces } from '../lib/index.ts'

const docs = `${import.meta.dir}/../../../docs/src/content/docs`
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const source = async (piece: string) => {
  if (piece === 'split-tools' || piece === 'split') {
    const text = await Bun.file(`${import.meta.dir}/../lib/components/split.ts`).text()
    const at = text.indexOf('export class SplitTools')
    return piece === 'split' ? text.slice(0, at) : text.slice(at)
  }
  const own = await Bun.file(`${import.meta.dir}/../lib/components/${piece}.ts`).text()
  return ['dialog', 'sheet'].includes(piece) ? own + (await Bun.file(`${import.meta.dir}/../lib/overlay.ts`).text()) : own
}
const all = (text: string, ...patterns: RegExp[]) => patterns.flatMap((pattern) => Array.from(text.matchAll(pattern), (m) => m[1]))

test.each(pieces.map((piece) => piece.piece))('%s', async (name) => {
  const text = await source(name)
  const told = reference[name]
  const destructured = all(text, /\{([^{}]*)\}(?: = this\.props|: Props\))/g).flatMap((names) => names.split(',').map((n) => n.trim().split(/[ =]/)[0]))
  const props = new Set([...all(text, /\bprops\??\.(\w+)/g), ...destructured].map(kebab))
  expect(Object.keys(told.props ?? {}).sort()).toEqual([...props].sort())
  expect(Object.keys(told.events ?? {}).sort()).toEqual([...new Set(all(text, /trigger\('(\w+)'/g))].sort())
  // The slots it draws, not those it fills in another component.
  expect(Object.keys(told.slots ?? {}).sort()).toEqual([...new Set(all(text.replace(/t-set-slot="\w+"/g, ''), /\bt-slot="(\w+)"/g, /hasSlot\('(\w+)'\)/g))].sort())
  for (const place of ['', '/fr']) expect([place, name, existsSync(`${docs}${place}/kit/components/${name}.mdx`)]).toEqual([place, name, true])
})
