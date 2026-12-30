/** The pages of the application by name, and what its parts change of one another's. */

import { applyChanges, changedPage, validatePage, type PageChange, type PageSpec, type ValidationResult } from '@streamline-pulse/viewkrafter-core'
import { checkExpression, mayExtend, ownerOf, redraw, registry } from '@streamline-pulse/viewkrafter-templates'
import { isAside, setAside } from '@streamline-pulse/viewkrafter-templates/store'

/** A block the application draws itself, in pages written in JSON: `{ "kind": "tracking" }`. */
export interface BlockKind {
  /** The element that draws it: a component gets `block`, `scope`, `act`, and `bound`, what its `bind` gives, as props; another element, as properties. */
  tag: string
}

const kinds = () => registry<BlockKind>('block-kinds')

/** Makes kinds of blocks known, to the check and to the drawing. */
export function addBlockKinds(own: Record<string, BlockKind>): void {
  for (const [kind, block] of Object.entries(own)) kinds().add(kind, block, { replace: true }, 'pages')
}
export const kindOf = (kind: string): BlockKind | undefined => kinds().get(kind)

const options = () => ({ kinds: kinds().entries().map(([kind]) => kind), expression: checkExpression })

/** Checks a page written in JSON, its expressions and the kinds of blocks of the application included. */
export const checkPage = (spec: unknown): ValidationResult => validatePage(spec, options())

const pages = new Map<string, PageSpec>()
const changes = new Map<string, { owner: string; list: PageChange[] }[]>()
let version = 0

function told(): void {
  version++
  redraw()
}

/** Gives a page of the application its name, `<owner>.<name>`: `<vk-page name="'shop.orders'"/>` draws it. */
export function addPage(name: string, spec: PageSpec): void {
  if (!name.includes('.')) throw new Error(`${name} is written <owner>.<name>`)
  pages.set(name, spec)
  told()
}

/**
 * Changes a page, or a block that a template names, of another part of the application. Whole or not
 * at all: what does not fit is set aside and told, as for templates (`onSetAside`).
 */
export function changePage(owner: string, name: string, list: PageChange[]): void {
  changes.set(name, [...(changes.get(name) ?? []), { owner, list }])
  told()
}

const refused = new Set<string>()

/** What each part changes, one after the other; what fails is left out whole. */
function applied<T extends object>(name: string, from: T, apply: (on: T, list: PageChange[]) => T): T {
  let out = from
  for (const { owner, list } of changes.get(name) ?? []) {
    if (isAside(owner, name)) continue
    if (!mayExtend(owner, ownerOf(name))) {
      const key = `${owner} ${name}`
      if (!refused.has(key)) console.warn(`[viewkrafter] ${owner} may not change ${name}: it has no right over ${ownerOf(name)}`)
      refused.add(key)
      continue
    }
    try {
      out = apply(out, list)
    } catch (e) {
      setAside(owner, name, e instanceof Error ? e.message : String(e))
    }
  }
  return out
}

let kept = new WeakMap<object, { version: number; out: PageSpec }>()

/** A page with every change made to it. */
export function pageWith(spec: PageSpec, name = spec.name): PageSpec {
  if (!name || !changes.has(name)) return spec
  const known = kept.get(spec)
  if (known?.version === version) return known.out
  const out = applied(name, spec, (page, list) => changedPage(page, list, options()))
  kept.set(spec, { version, out })
  return out
}

/** The page of that name, with every change made to it. */
export function pageOf(name: string): PageSpec | undefined {
  const spec = pages.get(name)
  return spec && pageWith(spec, name)
}

const drawn = new WeakMap<object, { version: number; out: Record<string, unknown> }>()

/** The props of a block a template names, `name="'shop.orders'"`, with every change made to it. */
export function changed(props: Record<string, unknown>, kind: string): Record<string, unknown> {
  const { name } = props
  if (typeof name !== 'string' || !changes.has(name)) return props
  const known = drawn.get(props)
  if (known?.version === version) return known.out
  const out = applied(name, { ...props, kind, key: name.slice(name.indexOf('.') + 1) }, (block, list) => applyChanges(block, list, 'block'))
  drawn.set(props, { version, out })
  return out
}

/** Forgets every page and change: for tests. */
export function resetPages(): void {
  pages.clear()
  changes.clear()
  refused.clear()
  kept = new WeakMap()
}
