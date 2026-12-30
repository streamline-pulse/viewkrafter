// The block `document` of `viewkrafter-documents`, in a page: what it is given, and what the person reads.
import './setup.ts'
import { expect, spyOn, test } from 'bun:test'
import { DocumentError, type Library } from '@streamline-pulse/viewkrafter-documents'
import { documentBlock } from '@streamline-pulse/viewkrafter-documents/block'

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

const drawn = (html: string) => ({ html, filename: 'R-7', page: { size: 'A5', margin: null, foot: null, width: 148, height: 210 }, set_aside: [], used: [], pictures: [] })
const settle = () => new Promise((done) => setTimeout(done, 10))

test('it draws what is bound, again when that changes, and tells the person when something is missing', async () => {
  let opened = 0
  const asked: unknown[] = []
  const library = { draw: async (name: string, data: { order?: { id: number } }, options: object) => {
    asked.push([name, data, options])
    if (!data.order) throw new DocumentError({ message: 'order is absent', missing: 'order' })
    return drawn(`<p>${data.order.id}</p>`)
  } } as unknown as Library
  const { tag } = documentBlock({ tag: 'x-paper', library: () => (opened++, library), draw: { currency: 'XOF' } })
  const paper = document.createElement(tag) as HTMLElement & { block: object; bound: object; reload(): Promise<void> }
  document.documentElement.lang = 'fr'
  Object.assign(paper, { block: { kind: 'document', document: 'shop.receipt' }, bound: { order: { id: 7 } } })
  document.body.append(paper)
  await settle()
  expect(asked).toEqual([['shop.receipt', { order: { id: 7 } }, { locale: 'fr', currency: 'XOF' }]])
  expect(paper.querySelector('iframe')!.title).toBe('R-7')

  // The same again draws nothing; a change, or what another block saved, does.
  paper.bound = { order: { id: 7 } }
  await settle()
  expect(asked).toHaveLength(1)
  await paper.reload()
  expect(asked).toHaveLength(2)

  const told = spyOn(console, 'warn').mockImplementation(() => {})
  paper.bound = { order: undefined }
  await settle()
  expect(paper.textContent).toBe('Ce document ne peut pas encore être montré : il manque des informations.')
  expect(String(told.mock.calls[0])).toContain('order is absent')
  told.mockRestore()
  paper.bound = { order: { id: 8 } }
  await settle()
  expect(paper.querySelector('iframe')).not.toBeNull()
  expect(opened).toBe(1)
  paper.remove()
})
