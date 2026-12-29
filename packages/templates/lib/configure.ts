import { redraw } from './component.ts'
import { setPageHost, type Host } from './host.ts'
import { set } from './settings.ts'
import { setRights, type Rights } from './store.ts'

export interface Settings {
  /** What the names of the elements, classes, events and theme variables of the library start with; `vk` when not said. Set it first. */
  prefix?: string
  /** The services of the project, for the components that no element gives a host of its own. */
  host?: Host
  /** Who may change the templates, the components and the registry entries of whom. */
  rights?: Rights
  /** The nonce of the page, for the `<style>` elements of templates under a strict security policy. */
  nonce?: string
  /** The classes of the project that hide an element, so that a change cannot hide a protected one with them. */
  hidingClasses?: string[]
}

/** Sets what is the same for the whole page, before its first screen is drawn. */
export function configure(settings: Settings): void {
  set(settings)
  if (settings.rights) setRights(settings.rights)
  if (settings.host) {
    setPageHost(settings.host)
    redraw()
  }
}
