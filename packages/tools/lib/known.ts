/** What the packages say of themselves, gathered when this one is built. */

import type { Words } from './words.ts'

export interface Schema {
  $ref?: string
  type?: string
  description?: string
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  anyOf?: Schema[]
  enum?: unknown[]
  const?: unknown
  additionalProperties?: Schema | boolean
  $defs?: Record<string, Schema>
  /** What a text names: `expression`, `template`, `document`, `page`, `tag`, `kind`, `address`, `path`; a `label` in several languages. */
  'x-kind'?: string
  /** The part of a page whose properties a change sets. */
  'x-part'?: string
}

export interface Component {
  template?: string
  props: Record<string, { type?: string } & Partial<Words>>
  events: Record<string, { detail?: string } & Partial<Words>>
  slots: Record<string, Partial<Words>>
}

export interface Known {
  components: Record<string, Component>
  icons: string[]
  schemas: Record<'page' | 'changes' | 'viewkrafter', Schema>
  /** The sentences of the schemas, in French. */
  fr: Record<string, string>
}
