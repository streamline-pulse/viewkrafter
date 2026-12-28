/**
 * What the browser of a person remembers from one visit to the next: the sizes they gave panels,
 * numbers only, and what they chose in a list, by its id. Nothing of a record goes there.
 */

import { prefixed } from '@streamline-pulse/viewkrafter-templates'

/** The id of a choice, never a text someone wrote. */
const ID = /^[a-z0-9_-]{1,48}$/

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // A convenience: without storage it lasts until the page closes.
  }
}

const sizes = (key: string) => `${prefixed('size')}:${key}`
const choices = (key: string) => `${prefixed('choice')}:${key}`
const finite = (from: object) => Object.entries(from).filter(([, v]) => Number.isFinite(v)) as [string, number][]

/** The sizes kept under `key`, or null. */
export function sizeOf(key: string): Record<string, number> | null {
  let kept: unknown
  try {
    kept = JSON.parse(read(sizes(key)) ?? 'null')
  } catch {
    return null
  }
  const sides = kept && typeof kept === 'object' ? finite(kept) : []
  return sides.length ? Object.fromEntries(sides) : null
}

/** Keeps sizes under `key`; null forgets them. */
export function keepSize(key: string, size: Record<string, number> | null): void {
  write(sizes(key), size && JSON.stringify(Object.fromEntries(finite(size))))
}

/** What the person last chose under `key`, or null. */
export function choiceOf(key: string): string | null {
  const kept = read(choices(key))
  return kept && ID.test(kept) ? kept : null
}

/** Keeps the id of a choice under `key`; null, or what is not an id, forgets it. */
export function keepChoice(key: string, id: string | null): void {
  write(choices(key), id && ID.test(id) ? id : null)
}
