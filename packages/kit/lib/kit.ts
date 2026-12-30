/** What every component of the kit is made of, and how the ones a page asks for are put in place. */

import { addTemplates, Component, define, ownerOf, prefixed, withPrefix, type ComponentClass, type Host } from '@streamline-pulse/viewkrafter-templates'
import { setUp } from './defaults.ts'
import type { IconNode } from './icons.ts'
import { said } from './messages.ts'
import { addRules } from './styles.ts'

/** A language the application speaks: one field each where a name is typed. */
export interface Language {
  code: string
  /** Its name in the language itself: `Français`. */
  native: string
  dir?: 'ltr' | 'rtl'
}

/** What the kit asks of the host beyond the services of `viewkrafter-templates`. Both may be left out. */
export interface KitHost extends Host {
  /** The languages of the application, that of the data without a language first: read by `vk-texts`. */
  languages?(): Language[]
  /** Where the help page `page` opens for this person; null when they have none, and then no link shows. */
  help?(page: string): string | null | Promise<string | null>
}

/** A component of the kit: its template, its rules and what it is drawn with stand in its class. */
export class KitComponent extends Component<KitHost> {
  /** Its name, without the prefix. */
  static piece = ''
  static xml = ''
  static css = ''
  /** The icons it draws by itself. */
  static icons: Record<string, IconNode> = {}
  /** The components its template draws. */
  static uses: Piece[] = []

  /** A text of the kit, in the language of the person. */
  said(name: string, vars?: Record<string, unknown>): string {
    return said(this.env, name, vars)
  }

  /** The class `block` and its variants: `names('btn', 'primary', 'sm')` is `vk-btn vk-btn--primary vk-btn--sm`. */
  names(block: string, ...variants: string[]): string {
    const base = prefixed(block)
    return [base, ...variants.filter(Boolean).map((variant) => `${base}--${variant}`)].join(' ')
  }

  /** The first element of this component a selector written with `vk-` finds. */
  protected found<E extends HTMLElement>(selector: string): E | null {
    return this.querySelector<E>(withPrefix(selector))
  }
}

export type Piece = ComponentClass & Pick<typeof KitComponent, 'piece' | 'xml' | 'css' | 'icons' | 'uses'>

let ids = 0
/** An id no other element of the page has, to name one by another. */
export const ownId = (what: string): string => `${prefixed(what)}-${++ids}`

const placed = new Set<Piece>()

export interface KitOptions {
  /** `false` leaves the styles out: the page loads `styles.css` itself. */
  styles?: boolean
}

/** Defines these components and those they are drawn with, so that templates can use them. */
export function definePieces(pieces: readonly Piece[], options: KitOptions = {}): void {
  setUp()
  for (const piece of pieces) {
    if (placed.has(piece)) continue
    placed.add(piece)
    definePieces(piece.uses, options)
    setUp(piece.icons)
    if (options.styles !== false) addRules(piece.css, prefixed(piece.piece))
    addTemplates(ownerOf(piece.template), withPrefix(piece.xml))
    define(prefixed(piece.piece), piece)
  }
}
