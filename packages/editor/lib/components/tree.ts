import { Icon } from '@streamline-pulse/viewkrafter-kit'
import { ChevronDown, ChevronRight, CircleAlert } from 'lucide'
import { EditorPart } from '../base.ts'
import type { Composing, Target, TreeRow } from '../composer.ts'
import { samePath, within, written, type Path } from '../json-text.ts'

export interface TreeTarget extends Target {
  row: string
  how: 'before' | 'after' | 'in'
}

/** What the page holds, part by part: chosen, moved and folded with the pointer or the keyboard. */
export class Tree extends EditorPart {
  static override piece = 'editor-tree'
  static override template = 'editor.Tree'
  static override uses = [Icon]
  static override icons = { 'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'circle-alert': CircleAlert }
  static override xml = `
  <t t-name="editor.Tree">
    <div class="vk-editor-tree" role="tree" t-att-aria-label="said('contents')" t-on-keydown="key">
      <div t-foreach="rows()" t-as="row" t-key="nameOf(row)" class="vk-editor-tree__row" role="treeitem" t-att-tabindex="reached(row) ? '0' : '-1'" t-att-aria-level="row.depth + 1" t-att-aria-selected="chosen(row) ? 'true' : 'false'" t-att-aria-expanded="row.holds ? (row.open ? 'true' : 'false') : null" t-att-data-path="nameOf(row)" t-att-data-drop="state.line &amp;&amp; state.line.row === nameOf(row) ? state.line.how : null" t-att-style="'--depth:' + row.depth" t-on-pointerdown="(ev) => press(ev, row)" t-on-click="(ev) => choose(ev, row)">
        <span class="vk-editor-tree__fold" aria-hidden="true" t-on-pointerdown.stop="() => null" t-on-click.stop="() => fold(row)"><vk-icon t-if="row.holds &amp;&amp; row.path.length" name="row.open ? 'chevron-down' : 'chevron-right'"/></span>
        <vk-icon t-if="!row.list" name="row.icon || iconName(row)"/>
        <span class="vk-editor-tree__name" t-att-data-list="row.list ? '' : null" t-esc="name(row)"/>
        <span t-if="row.wrong" class="vk-editor-tree__wrong" t-att-title="said('problems', { n: row.wrong })"><vk-icon name="'circle-alert'"/><span class="vk-sr" t-esc="said('problems', { n: row.wrong })"/></span>
      </div>
    </div>
  </t>`
  static override css = `
vk-editor-tree { display: block; }
.vk-editor-tree { padding: 0 8px 12px; }
.vk-editor-tree__row { position: relative; display: flex; align-items: center; gap: 7px; min-height: 2rem; padding: 3px 8px 3px calc(2px + var(--depth) * 14px); border-radius: var(--vk-radius); color: var(--vk-color-text); font-size: var(--vk-font-size-sm); line-height: 1.3; cursor: default; user-select: none; -webkit-user-select: none; touch-action: pan-y; --vk-icon-size: 15px; }
.vk-editor-tree__row > vk-icon { flex: none; color: var(--vk-color-muted); }
.vk-editor-tree__row:hover { background: var(--vk-color-hover); }
.vk-editor-tree__row[aria-selected=true] { background: var(--vk-color-selected); font-weight: 600; }
.vk-editor-tree__row[aria-selected=true] > vk-icon { color: inherit; }
.vk-editor-tree__row:focus-visible { outline: 2px solid var(--vk-color-ring); outline-offset: -2px; }
.vk-editor-tree__fold { flex: none; display: grid; place-items: center; width: 18px; height: 24px; color: var(--vk-color-muted); cursor: pointer; }
.vk-editor-tree__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vk-editor-tree__name[data-list] { color: var(--vk-color-muted); }
.vk-editor-tree__wrong { flex: none; display: inline-flex; color: var(--vk-color-danger-ink); }
@media (pointer: coarse) { .vk-editor-tree__row { min-height: 2.75rem; } .vk-editor-tree__fold { width: 28px; height: 2.75rem; } }
.vk-editor-tree__row[data-drop=in] { box-shadow: inset 0 0 0 2px var(--vk-color-ring); }
.vk-editor-tree__row:is([data-drop=before], [data-drop=after])::after { content: ''; position: absolute; left: calc(20px + var(--depth) * 14px); right: 4px; height: 3px; border-radius: 2px; background: var(--vk-color-ring); }
.vk-editor-tree__row[data-drop=before]::after { top: -2px; }
.vk-editor-tree__row[data-drop=after]::after { bottom: -2px; }
`

  state = this.useState({ closed: [] as string[], line: null as TreeTarget | null })

  private get composing(): Composing {
    return this.props.composer as Composing
  }
  rows(): TreeRow[] {
    return this.composing.rows(new Set(this.state.closed))
  }
  nameOf(row: TreeRow): string {
    return written(row.path)
  }
  name(row: TreeRow): string {
    if (row.title !== undefined) return row.title
    return row.list ? this.property(row.list, row) : row.part === 'page' ? this.localized(row.value.label) || this.said('page') : this.titleOf(row)
  }
  /** What is selected in the tree: the list aimed at, else the closest part of the selection. */
  private current(): Path {
    return this.composing.into ?? this.composing.row(this.composing.at)
  }
  chosen(row: TreeRow): boolean {
    return samePath(row.path, this.current())
  }
  /** Tab reaches the chosen row, or what holds it when it is folded. */
  reached(row: TreeRow): boolean {
    const rows = this.rows()
    const at = rows.find((one) => this.chosen(one)) ?? rows.findLast((one) => within(this.current(), one.path)) ?? rows[0]
    return samePath(at.path, row.path)
  }

  fold(row: TreeRow, open = !row.open): void {
    const name = this.nameOf(row)
    this.state.closed = open ? this.state.closed.filter((one) => one !== name) : [...this.state.closed, name]
  }
  /** What is selected elsewhere is seen here. */
  reveal(path: Path): void {
    const closed = this.state.closed.filter((one) => !Array.from(path, (_, i) => written(path.slice(0, i))).includes(one))
    if (closed.length !== this.state.closed.length) this.state.closed = closed
    setTimeout(() => this.found<HTMLElement>('.vk-editor-tree__row[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }))
  }

  press(event: PointerEvent, row: TreeRow): void {
    if (row.path.length && !row.list && typeof row.path.at(-1) === 'number') this.trigger('carry', { event, path: row.path })
  }
  choose(event: MouseEvent, row: TreeRow): void {
    ;(event.currentTarget as HTMLElement).focus()
    this.pick(row)
  }
  private pick(row: TreeRow): void {
    if (row.list) this.edit((composer) => composer.aim?.(row.path))
    else this.trigger('choose', row.path)
  }

  key(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const rows = this.rows()
    const at = rows.findIndex((row) => this.reached(row))
    const row = rows[at]
    const go = (to: TreeRow | undefined) => {
      if (!to) return
      this.pick(to)
      setTimeout(() => this.found<HTMLElement>('.vk-editor-tree__row[tabindex="0"]')?.focus())
    }
    const above = rows.findLast((one, i) => i < at && one.depth < row.depth)
    if (event.key === 'ArrowDown') go(rows[at + 1])
    else if (event.key === 'ArrowUp') go(rows[at - 1])
    else if (event.key === 'Home') go(rows[0])
    else if (event.key === 'End') go(rows.at(-1))
    else if (event.key === 'ArrowRight') {
      if (row.holds && !row.open) this.fold(row, true)
      else if (row.holds) go(rows[at + 1])
    } else if (event.key === 'ArrowLeft') {
      if (row.holds && row.open && row.path.length) this.fold(row, false)
      else go(above)
    } else if (event.key === 'Enter') this.trigger('settle')
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  // ---- What is carried over it ----

  where(x: number, y: number, what: string, from?: Path): TreeTarget | null {
    for (const [i, element] of Array.from(this.querySelectorAll<HTMLElement>('[role=treeitem]')).entries()) {
      const { top, bottom, left, right, height } = element.getBoundingClientRect()
      if (y < top || y > bottom || x < left || x > right) continue
      const row = this.rows()[i]
      const to = this.composing.drop(row, (y - top) / height, what, from)
      return to && { ...to, row: this.nameOf(row) }
    }
    return null
  }
  mark(line: TreeTarget | null): void {
    if (JSON.stringify(line) !== JSON.stringify(this.state.line)) this.state.line = line
  }
}
