/** Named lists that the parts of an application add to: menu entries, columns, icons, whatever it decides. */

import { mayExtend, ownerOf } from './store.ts'

export class RegistryError extends Error {}

export interface AddOptions {
  /** Takes the place of an entry that is there; of another owner's, only with the right to change it. */
  replace?: boolean
  /** Where it stands: entries go by `order`, then by key. 100 when not said. */
  order?: number
}

interface Entry<T> {
  value: T
  order: number
  owner: string
}

/** The entries of one registry, by key. */
export class Registry<T = unknown> {
  #entries = new Map<string, Entry<T>>()
  #listeners = new Set<() => void>()

  constructor(readonly name: string) {}

  add(key: string, value: T, options: AddOptions = {}, owner = ''): this {
    const known = this.#entries.get(key)
    if (known && !options.replace) throw new RegistryError(`${this.name} has ${key} already; say replace to take its place`)
    if (known) this.#check(key, known, owner, 'replace')
    this.#entries.set(key, { value, order: options.order ?? known?.order ?? 100, owner })
    this.#tell()
    return this
  }

  get(key: string): T | undefined {
    return this.#entries.get(key)?.value
  }

  has(key: string): boolean {
    return this.#entries.has(key)
  }

  /** The keys and their values, in order. */
  entries(): [string, T][] {
    return Array.from(this.#entries)
      .sort(([a, x], [b, y]) => x.order - y.order || a.localeCompare(b))
      .map(([key, { value }]) => [key, value])
  }

  values(): T[] {
    return this.entries().map(([, value]) => value)
  }

  delete(key: string, owner = ''): void {
    const known = this.#entries.get(key)
    if (!known) return
    this.#check(key, known, owner, 'delete')
    this.#entries.delete(key)
    this.#tell()
  }

  /** Called at each change; gives how to stop. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #check(key: string, known: Entry<T>, owner: string, what: string): void {
    const target = known.owner || ownerOf(this.name)
    if (!mayExtend(owner, target)) throw new RegistryError(`${owner || 'nobody'} may not ${what} ${key} of ${this.name}: it has no right over ${target}`)
  }

  #tell(): void {
    for (const listener of this.#listeners) listener()
  }
}

const registries = new Map<string, Registry<never>>()

/** The registry `name`, made the first time it is asked for. */
export function registry<T = unknown>(name: string): Registry<T> {
  let known = registries.get(name) as Registry<T> | undefined
  if (!known) registries.set(name, (known = new Registry<T>(name)) as Registry<never>)
  return known
}
