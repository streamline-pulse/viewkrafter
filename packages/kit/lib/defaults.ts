/** What the kit gives the registries the first time a component is placed; the application adds its own beside it. */

import { registry } from '@streamline-pulse/viewkrafter-templates'
import { formatters } from './formats.ts'
import type { IconNode } from './icons.ts'
import { STATUSES } from './statuses.ts'

/** Adds what is not there yet: what the application said first stays. */
function fill<T>(name: string, values: Record<string, T>): void {
  const known = registry<T>(name)
  for (const [key, value] of Object.entries(values)) if (!known.has(key)) known.add(key, value, {}, 'kit')
}

let done = false

export function setUp(icons: Record<string, IconNode> = {}): void {
  fill('icons', icons)
  if (done) return
  done = true
  fill('statuses', STATUSES)
  fill('fields', formatters)
}
