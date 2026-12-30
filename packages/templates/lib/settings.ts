/** What is set once for the page, before its first screen is drawn. */

const settings = { prefix: 'vk', nonce: '', hiding: ['hidden', 'visually-hidden'] }
let used = false

/** What the names of the elements, classes, events and theme variables of the library start with. */
export function prefix(): string {
  return settings.prefix
}

/** `name` under the prefix in place: `prefixed('button')` is `vk-button` when nothing else was set. */
export function prefixed(name: string): string {
  used = true
  return `${settings.prefix}-${name}`
}

// An element, a class or a theme variable: a name that starts there, not one that holds it; or its
// start alone between quotes, as in `[class^='vk-']`.
const OWN = /(^|[^\w-]|(?<![\w-])--)vk-(?=[a-z'"])([\w-]*)/g

/** The elements of other libraries: they keep their name whatever the prefix is. */
const others = new Set<string>()
export function keepName(tag: string): void {
  others.add(tag)
}

/**
 * Templates or styles written with `vk-`, under the prefix in place: `<vk-button>`, `.vk-card`
 * and `var(--vk-color-primary)` become `<pu-button>`, `.pu-card` and `var(--pu-color-primary)`.
 */
export function withPrefix(source: string): string {
  used = true
  if (settings.prefix === 'vk') return source
  return source.replace(OWN, (found, before: string, name: string) => (others.has(`vk-${name}`) ? found : `${before}${settings.prefix}-${name}`))
}

/** The value `<style>` elements of templates carry, for a page whose policy asks for one. */
export function styleNonce(): string {
  return settings.nonce
}

/** Whether a class, or an expression that gives one, names a class that hides. */
export function hides(classes: string): boolean {
  const names = [...settings.hiding, `${settings.prefix}-sr`].map((n) => n.replace(/[^\w-]/g, '\\$&'))
  return new RegExp(`(^|[^\\w-])(${names.join('|')})(?![\\w-])`).test(classes)
}

export function set(next: { prefix?: string; nonce?: string; hidingClasses?: string[] }): void {
  if (next.prefix !== undefined && next.prefix !== settings.prefix) {
    if (!/^[a-z][a-z0-9]*$/.test(next.prefix)) throw new Error(`${next.prefix} cannot start the name of an element`)
    if (used) throw new Error('the prefix is set before anything uses it')
    settings.prefix = next.prefix
  }
  if (next.nonce !== undefined) settings.nonce = next.nonce
  if (next.hidingClasses) settings.hiding = ['hidden', 'visually-hidden', ...next.hidingClasses]
}
