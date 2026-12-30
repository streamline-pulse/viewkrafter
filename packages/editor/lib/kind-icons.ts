/** The icons of the blocks, under names of their own: an application may have others for `list` or `link`. */

import type { IconNode } from '@streamline-pulse/viewkrafter-kit'
import { AppWindow, Braces, Group, Heading, Image, ListTree, Minus, Pilcrow, QrCode, Repeat, Shapes, Split, Square, Table, BoxSelect, ChartColumn, CodeXml, Columns2, ContactRound, FileText, Footprints, FormInput, Frame, Link, List, Puzzle, Rows3, SlidersHorizontal, SquareKanban, Tag, TextInitial } from 'lucide'

export const KIND_ICONS: Record<string, IconNode> = {
  'editor-list': List, 'editor-board': SquareKanban, 'editor-figures': ChartColumn, 'editor-form': FormInput, 'editor-record': ContactRound, 'editor-steps': Footprints, 'editor-settings': SlidersHorizontal,
  'editor-text': TextInitial, 'editor-link': Link, 'editor-document': FileText, 'editor-columns': Columns2, 'editor-card': Frame, 'editor-tabs': AppWindow, 'editor-zone': BoxSelect,
  'editor-element': Puzzle, 'editor-template': CodeXml, 'editor-page': AppWindow, 'editor-tab': Tag, 'editor-step': Tag, 'editor-section': Rows3,
}

/** Those of the parts of a document. */
export const DOCUMENT_ICONS: Record<string, IconNode> = Object.fromEntries(
  Object.entries({ document: FileText, title: Heading, paragraph: Pilcrow, table: Table, row: Rows3, cell: Square, list: List, item: Pilcrow, details: ListTree, term: Tag, picture: Image, code: QrCode, line: Minus, columns: Columns2, group: Group, condition: Split, repeat: Repeat, value: Braces, part: Puzzle, drawing: Shapes }).map(([name, icon]) => [`editor-doc-${name}`, icon]),
)
