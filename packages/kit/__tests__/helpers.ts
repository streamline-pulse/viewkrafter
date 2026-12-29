import { addTemplates, Component, configure, define, withPrefix, type ComponentClass } from '@streamline-pulse/viewkrafter-templates'
import { createKitHost, defineKit, type KitHostOptions } from '../lib/index.ts'

export const tick = () => new Promise((r) => setTimeout(r, 0))
export const later = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Lets every waiting drawing happen. */
export async function settled(n = 6): Promise<void> {
  for (let i = 0; i < n; i++) await tick()
}

/** The kit in place, with a host. */
export function begin(options: KitHostOptions = {}): void {
  configure({ host: createKitHost(options) })
  defineKit({ styles: false })
}

let n = 0

export interface Page extends Component {
  // A test writes in it what it wants.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: Record<string, any>
}

/** Places a page that holds this template and this state, drawn and settled; `has` gives it methods. */
export async function show(xml: string, state: Record<string, unknown> = {}, has: Record<string, unknown> & ThisType<Page> = {}): Promise<Page> {
  const name = `try.T${n++}`
  addTemplates('try', withPrefix(`<t t-name="${name}">${xml}</t>`))
  const cls = class extends Component {
    static override template = name
    state = this.useState({ ...state })
    override setup() {
      Object.assign(this, has)
    }
  }
  const tag = name.toLowerCase().replace('.', '-')
  define(tag, cls as unknown as ComponentClass)
  const page = document.createElement(tag) as unknown as Page
  document.body.append(page)
  await settled()
  return page
}

export const find = <E extends HTMLElement = HTMLElement>(within: ParentNode, selector: string): E => {
  const found = within.querySelector<E>(selector)
  if (!found) throw new Error(`nothing for ${selector} in ${(within as Element).outerHTML?.slice(0, 600)}`)
  return found
}
export const all = <E extends HTMLElement = HTMLElement>(within: ParentNode, selector: string): E[] => Array.from(within.querySelectorAll<E>(selector))
/** What an element says, a blank between its parts. */
export function words(of: Node | null): string {
  if (!of || of.nodeType === 8) return ''
  if (of.nodeType === 3) return of.textContent!.replace(/\s+/g, ' ').trim()
  return Array.from(of.childNodes, words).filter(Boolean).join(' ')
}

/** Presses a key on what has the keyboard, or on `on`; false when something took it for itself. */
export async function press(key: string, on: Element = document.activeElement!, more: KeyboardEventInit = {}): Promise<boolean> {
  const kept = on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...more }))
  await settled()
  return kept
}

export async function type(field: HTMLInputElement | HTMLTextAreaElement, text: string): Promise<void> {
  field.value = text
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  await settled()
}

export async function click(on: Element, more: MouseEventInit = {}): Promise<boolean> {
  const kept = on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, ...more }))
  await settled()
  return kept
}

/** A whole press beside a window: where it begins matters. */
export async function pressBeside(layer: Element, begun: Element = layer): Promise<void> {
  begun.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
  await click(layer)
}
