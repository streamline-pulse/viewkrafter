import { render } from 'lit-html'
import { compiled } from '../lib/compile.ts'
import { define, type Component, type ComponentClass, type Props } from '../lib/component.ts'
import type { Scope } from '../lib/expressions.ts'
import { addTemplates } from '../lib/store.ts'

export const tick = () => new Promise((r) => setTimeout(r, 0))

export async function ticks(n = 5): Promise<void> {
  for (let i = 0; i < n; i++) await tick()
}

let n = 0

/** Draws one template, outside of any component. */
export function draw(body: string, scope: Scope = {}): HTMLElement {
  const name = `drawn.T${n++}`
  addTemplates('drawn', `<t t-name="${name}">${body}</t>`)
  const holder = document.createElement('div')
  render(compiled(name)(scope), holder)
  return holder
}

/** Defines the component `<owner>-<name>` with its template. */
export function component<T extends new () => Component>(cls: T, xml: string): T {
  const name = (cls as unknown as { template: string }).template
  addTemplates(name.split('.')[0], `<t t-name="${name}">${xml}</t>`)
  define(name.toLowerCase().replace('.', '-'), cls as unknown as ComponentClass)
  return cls
}

/** Places a component on the page. */
export function place<C extends Component = Component>(tag: string, props?: Props): C {
  const el = document.createElement(tag) as C
  if (props) el.props = props
  document.body.append(el)
  return el
}

/** An element written the one way every implementation writes it: attributes by name, no comment, no blank text. */
export function shown(el: Element): string {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  const attributes = Array.from(el.attributes, (a) => ` ${a.name}="${escape(a.value)}"`)
    .sort()
    .join('')
  const inside = Array.from(el.childNodes, (node) => (node.nodeType === 1 ? shown(node as Element) : node.nodeType === 8 ? '' : escape((node.textContent ?? '').trim()))).join('')
  return `<${el.tagName}${attributes}>${inside}</${el.tagName}>`
}
