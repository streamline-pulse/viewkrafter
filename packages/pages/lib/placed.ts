import { Component, giveProperties } from '@streamline-pulse/viewkrafter-templates'
import { PagePart } from './base.ts'

/**
 * An element whose tag is known as the page is drawn: `tag`, and what it is given, `give`. A
 * component gets it as its props, another element as its properties. What it tells goes up as is.
 */
export class Placed extends PagePart {
  static override piece = 'placed'
  static override template = 'pages.Placed'
  static override xml = `<t t-name="pages.Placed"><div class="vk-placed" t-ref="place"/></t>`
  static override css = `
vk-placed, .vk-placed { display: contents; }
`

  private element: HTMLElement | undefined

  override patched(): void {
    const tag = String(this.props.tag ?? '')
    if (!/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/.test(tag)) return
    if (this.element?.localName !== tag) {
      this.element = document.createElement(tag)
      const { element } = this
      element.addEventListener('change', (event) => {
        // The control inside tells its own `change`: only that of the element is an answer.
        if (event.target !== element || !(event instanceof CustomEvent)) return
        event.stopPropagation()
        this.trigger('change', event.detail)
      })
      for (const name of ['action', 'done', 'open', 'close'])
        element.addEventListener(name, (event) => event.target === element && event instanceof CustomEvent && this.trigger('tell', { name, detail: event.detail }))
      this.give()
      this.refs.place?.replaceChildren(element)
      if (!customElements.get(tag))
        this.env.component(tag).then(
          () => this.give(),
          (e: unknown) => console.warn(`[viewkrafter] <${tag}>:`, e instanceof Error ? e.message : e),
        )
    } else this.give()
  }

  private give(): void {
    const { element } = this
    if (!element) return
    const given = (this.props.give as Record<string, unknown> | undefined) ?? {}
    if (element instanceof Component) element.props = given
    else giveProperties(element, given)
  }
}
