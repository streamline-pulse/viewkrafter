import { configure } from '@streamline-pulse/viewkrafter-templates'
import { createPagesHost, definePages, type PagesHostOptions } from '../lib/index.ts'
import { shop } from '../example/shop.ts'
import { find, later, settled } from '../../kit/__tests__/helpers.ts'

export { all, click, find, later, press, settled, show, tick, type, words } from '../../kit/__tests__/helpers.ts'

export const said: string[] = []
export const gone: string[] = []

/** The pages in place, with the shop as records; what is told and opened is kept. */
export function begin(options: PagesHostOptions = {}) {
  const data = shop()
  said.length = gone.length = 0
  const usual: PagesHostOptions = { data, locale: 'en', notify: (m) => void said.push(m), navigate: (to) => void gone.push(to), confirm: async () => true, failure: (e) => (e as Error).message }
  // Property by property: a language given as a getter stays one.
  const host = createPagesHost(Object.defineProperties(usual, Object.getOwnPropertyDescriptors(options)) as PagesHostOptions)
  configure({ host })
  definePages({ styles: false })
  return { data, host }
}

/** Until `selector` is there: the views load the first time they are drawn. */
export async function until(within: ParentNode, selector: string): Promise<HTMLElement> {
  for (let i = 0; i < 100 && !within.querySelector(selector); i++) await later(10)
  await settled()
  return find(within, selector)
}

/** Until the list has records, not the place they will take. */
export async function listed(within: ParentNode): Promise<void> {
  await until(within, 'tbody tr[data-row]')
}
