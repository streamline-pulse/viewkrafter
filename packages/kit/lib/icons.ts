/** Icons are data: the shapes of a 24 by 24 drawing, as the `lucide` package gives them. */

import { registry } from '@streamline-pulse/viewkrafter-templates'

export type IconNode = [tag: string, attributes: Record<string, string | number | undefined>][]

/** Makes icons known by name: `addIcons({ truck: Truck })`, with `Truck` from `lucide`. */
export function addIcons(icons: Record<string, IconNode>): void {
  for (const [name, node] of Object.entries(icons)) registry<IconNode>('icons').add(name, node, { replace: true }, 'kit')
}

const missing = new Set<string>()
const escape = (value: unknown) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** The SVG of a known icon, for code that draws outside a template; a question mark for one nobody added. */
export function svgIcon(name: string, size = 16, stroke = 2): string {
  const icons = registry<IconNode>('icons')
  let node = icons.get(name)
  if (!node && name) {
    if (!missing.has(name)) console.warn(`[viewkrafter] no icon named ${name}: add it with addIcons`)
    missing.add(name)
    node = icons.get('circle-question-mark')
  }
  if (!node) return ''
  const shapes = node.map(([tag, attributes]) => `<${tag} ${Object.entries(attributes).map(([k, v]) => `${k}="${escape(v)}"`).join(' ')}/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`
}
