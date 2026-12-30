import { definePieces, type KitOptions, type Piece } from '@streamline-pulse/viewkrafter-kit'
import { Actions } from './components/actions.ts'
import { Blocks } from './components/blocks.ts'
import { Facts } from './components/facts.ts'
import { Fields } from './components/fields.ts'
import { PageHead } from './components/head.ts'
import { ListPage } from './components/list-page.ts'
import { Page } from './components/page.ts'
import { RecordPage } from './components/record-page.ts'
import { SettingsPage } from './components/settings-page.ts'
import { Stepper } from './components/stepper.ts'
import { StepsPage } from './components/steps-page.ts'
import { Placed } from './placed.ts'
import { adoptViews } from './views.ts'

/** Every component of the pages. */
export const pieces: readonly Piece[] = /* @__PURE__ */ [
  Page, ListPage, RecordPage, StepsPage, SettingsPage, Blocks, PageHead, Actions, Fields, Facts, Stepper, Placed,
]

/** Defines the pages, the components of the kit they are drawn with, and the views in templates. */
export function definePages(options?: KitOptions): void {
  adoptViews()
  definePieces(pieces, options)
}

export { Actions, Blocks, Facts, Fields, ListPage, Page, PageHead, RecordPage, SettingsPage, Stepper, StepsPage }
export type { Act, Asked } from './components/actions.ts'
export type { Origin } from './components/fields.ts'
export type { ListPageProps } from './components/list-page.ts'
export type { RecordPageProps } from './components/record-page.ts'
export type { Settings, SettingsPageProps } from './components/settings-page.ts'
export type { Stage } from './components/stepper.ts'
export type { StepsPageProps } from './components/steps-page.ts'

export { createPagesHost, PagePart, sourceOf } from './base.ts'
export type { May, PagesHost, PagesHostOptions } from './base.ts'
export { everyRow, pageFrom } from './data.ts'
export type { Load, Page as RecordsPage, Sought } from './data.ts'
export { messages, said } from './messages.ts'
export { addBlockKinds, addPage, changePage, checkPage, pageOf, resetPages } from './registry.ts'
export type { BlockKind } from './registry.ts'
export { adoptViews } from './views.ts'
