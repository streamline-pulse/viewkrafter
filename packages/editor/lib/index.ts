import type { KitOptions, Piece } from '@streamline-pulse/viewkrafter-kit'
import { definePieces } from '@streamline-pulse/viewkrafter-kit'
import { addBlockKinds, definePages } from '@streamline-pulse/viewkrafter-pages'
import { prefixed } from '@streamline-pulse/viewkrafter-templates'
import { Canvas } from './components/canvas.ts'
import { Condition } from './components/condition.ts'
import { Control } from './components/control.ts'
import { DocumentEditor } from './components/document-editor.ts'
import { DocumentSettings } from './components/document-settings.ts'
import { Frame } from './components/frame.ts'
import { Hole, HOLE } from './components/hole.ts'
import { PageEditor } from './components/page-editor.ts'
import { Palette } from './components/palette.ts'
import { Paper } from './components/paper.ts'
import { Settings } from './components/settings.ts'
import { Tree } from './components/tree.ts'
import { Words } from './components/words.ts'

/** Every component of the editor. */
export const pieces: readonly Piece[] = /* @__PURE__ */ [PageEditor, DocumentEditor, Frame, Palette, Tree, Canvas, Hole, Settings, Control, Condition, Paper, DocumentSettings, Words]

/** Defines the editors, the pages it draws and the kit they are made of. */
export function defineEditor(options?: KitOptions): void {
  definePages(options)
  addBlockKinds({ [HOLE]: { tag: prefixed('editor-hole') } })
  definePieces(pieces, options)
}

export { DocumentEditor, PageEditor }
export type { DocumentChanged, DocumentEditorProps } from './components/document-editor.ts'
export type { PageChanged, PageEditorProps } from './components/page-editor.ts'
export type { OwnKind } from './base.ts'
export { messages, said } from './messages.ts'
export { insertAt, moveAt, readPath, removeAt, setAt, written } from './json-text.ts'
export type { Path } from './json-text.ts'
