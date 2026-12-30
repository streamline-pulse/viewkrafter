import { expect, test } from 'bun:test'
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { definePieces } from '@streamline-pulse/viewkrafter-kit'
import { shop } from '../example/shop.ts'
import { createPagesHost, ListPage } from '../lib/index.ts'
import { all, listed, show } from './helpers.ts'

// In a file of its own: nothing here called `definePages`.
test('one page alone brings the view it draws', async () => {
  configure({ host: createPagesHost({ data: shop(), locale: 'en' }) })
  definePieces([ListPage], { styles: false })
  const page = await show(`<vk-list-page label="'Orders'" spec="state.spec"/>`, { spec: { model: 'shop.order', columns: [{ field: 'number' }], pagination: { size: 5 } } })
  await listed(page)
  expect(all(page, 'tbody tr')).toHaveLength(5)
})
