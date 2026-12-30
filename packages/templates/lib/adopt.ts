/**
 * Elements of other libraries, written in a template as the components are: their attributes are
 * expressions, given to their properties as they are, and what the host gives comes by itself.
 */

import { nothing, render, type ElementPart } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'
import { FORBIDDEN_NAMES, FORBIDDEN_ON_ELEMENTS, refusedName, runsCode } from './expressions.ts'
import { hostOf, type Host } from './host.ts'
import { follow, toRaw, type Observer } from './reactive.ts'
import { keepName } from './settings.ts'

export interface Adoption {
  /** Loads its code, when the page does not know it as it is drawn; else `component` of the host does. */
  load?: () => Promise<unknown>
  /** The properties it gets from the host at each drawing, those its tag gives left as they are. */
  give?: (host: Host, props: Record<string, unknown>) => Record<string, unknown>
  /** What its places are for it: the property that takes a function drawing one, and what `slotProps` holds of its arguments. */
  slots?: Record<string, { property: string; params?: (host: Host, ...args: never[]) => unknown }>
}

const adopted = new Map<string, Adoption>()

/** What an adopted element was told to be, when it is one. */
export const adoptionOf = (tag: string): Adoption | undefined => adopted.get(tag)

/** Keeps what is known of `tag`; true the first time. */
export function keepAdoption(tag: string, adoption: Adoption): boolean {
  const first = !adopted.has(tag)
  adopted.set(tag, adoption)
  keepName(tag)
  return first
}

/** A value given to a property as it is; never an address that runs, nor what lit takes for an order. */
export function property(value: unknown): unknown {
  if (typeof value === 'string') return runsCode(value) ? '' : value
  // Asked of the record behind it, so that asking does not follow it.
  return value && typeof value === 'object' && '_$litDirective$' in toRaw(value) ? undefined : value
}

/** Whether a template may set the property `name` of an element that is no component. */
const settable = (name: string) => !refusedName(name) && !FORBIDDEN_NAMES.has(name) && !FORBIDDEN_ON_ELEMENTS.has(name) && name.toLowerCase() !== 'srcdoc'

/** Gives an element its properties by name, as a template may: none that takes markup, code or an address that runs. */
export function giveProperties(element: Element, props: Record<string, unknown>): void {
  for (const [name, value] of Object.entries(props)) if (settable(name)) (element as unknown as Record<string, unknown>)[name] = property(value)
}

/** One place of an element, drawn as many times as it asks: each drawing follows those of the template. */
class Place {
  draw: (params: unknown) => unknown = () => nothing
  /** The component whose template draws it: what is read here draws it again, whenever the element asks. */
  owner: Observer | undefined
  private drawn = new Map<HTMLElement, { args: unknown[]; seen: boolean }>()

  constructor(
    private readonly on: Element,
    private readonly params: ((host: Host, ...args: never[]) => unknown) | undefined,
  ) {}

  readonly give = (...args: unknown[]): HTMLElement => {
    const at = document.createElement('span')
    at.style.display = 'contents'
    this.drawn.set(at, { args, seen: false })
    this.fill(at, args)
    return at
  }

  again(): void {
    for (const [at, known] of this.drawn) {
      // It was on the page and is no more: the element drew something else there.
      if (known.seen && !at.isConnected) this.drawn.delete(at)
      else {
        known.seen ||= at.isConnected
        this.fill(at, known.args)
      }
    }
  }

  private fill(at: HTMLElement, args: unknown[]): void {
    follow(this.owner, () => render(this.draw(this.params ? this.params(hostOf(this.on), ...(args as never[])) : args[0]), at))
  }
}

type Fill = (params?: unknown) => unknown

/** Gives an element its properties: those of its tag over those of the host, only what changed. */
class Given extends Directive {
  private last: Record<string, unknown> = {}
  private places = new Map<string, Place>()

  render(_tag: string, _props: Record<string, unknown>, _fills: Record<string, Fill>, _owner?: Observer): unknown {
    return nothing
  }

  override update(part: ElementPart, [tag, props, fills, owner]: [string, Record<string, unknown>, Record<string, Fill>, Observer?]): unknown {
    // lit sets it while the new nodes are away from the page: the host is asked once they are there.
    const first = !part.element.isConnected
    const set = () => this.set(part.element as unknown as Record<string, unknown> & Element, tag, props, fills, owner)
    if (first) queueMicrotask(set)
    else set()
    return nothing
  }

  private set(element: Record<string, unknown> & Element, tag: string, props: Record<string, unknown>, fills: Record<string, Fill>, owner?: Observer): void {
    const { give, slots = {} } = adoptionOf(tag) ?? {}
    const next: Record<string, unknown> = {}
    const own = Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined))
    for (const [name, value] of Object.entries({ ...give?.(hostOf(element), own), ...own })) if (settable(name)) next[name] = property(value)
    for (const [name, fill] of Object.entries(fills)) {
      const asked = slots[name]
      if (!asked) continue
      let place = this.places.get(name)
      if (!place) this.places.set(name, (place = new Place(element, asked.params)))
      place.draw = fill
      place.owner = owner
      next[asked.property] = place.give
    }
    const known = Boolean(customElements.get(tag))
    for (const name of new Set([...Object.keys(this.last), ...Object.keys(next)])) {
      if (name in this.last && Object.is(this.last[name], next[name])) continue
      element[name] = next[name]
    }
    this.last = next
    // What was given before the element was known hides what it does with it, or was put back to what the element starts with.
    if (!known) void customElements.whenDefined(tag).then(() => this.regive(element))
    for (const place of this.places.values()) place.again()
  }

  private regive(element: Record<string, unknown>): void {
    for (const name of Object.keys(this.last)) {
      if (Object.hasOwn(element, name)) delete element[name]
      if (!Object.is(element[name], this.last[name])) element[name] = this.last[name]
    }
  }
}

export const given = directive(Given)
