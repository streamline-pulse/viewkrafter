/** A page being composed: its text, what is selected in it, and every change a person can make. Nothing here draws. */

import { PLACES, ruleOf, type ModelMeta, type ValidationResult, type ViewError } from '@streamline-pulse/viewkrafter-core'
import { Draft } from './draft.ts'
import { freeKey, isPlace, keysOf, orderOf, partAt, rulesFor, wayTo, modelAt, type OwnRules, type Spot } from './format.ts'
import { insertAt, moveAt, readPath, removeAt, samePath, setAt, valueAt, within, written, type Path } from './json-text.ts'
import { partOf, startOf, type Around } from './starts.ts'

type Json = Record<string, unknown>

/** What the application has, for the editor to propose. */
export interface Known {
  languages: readonly string[]
  /** The models by name; none when the application does not say. */
  models: readonly { value: string; label?: unknown }[]
  names: Around['names']
  own: OwnRules
  /** What the blocks of the application hold when they are added. */
  starts?: Record<string, Json | undefined>
  check(spec: unknown): ValidationResult
}

/** A place in a list: before its item `index`. */
export interface Target {
  list: Path
  index: number
}

/** What an editor asks of what it composes, a page or a document. */
export interface Composing {
  readonly text: string
  /** What is selected. */
  readonly at: Path
  readonly undoable: boolean
  readonly redoable: boolean
  /** The text does not read: nothing is changed until it does. */
  readonly broken: boolean
  /** The place chosen for the next one. */
  readonly into?: Path
  replace(text: string): void
  undo(): boolean
  redo(): boolean
  pause(): void
  select(path: Path): void
  aim?(list: Path): void
  add(kind: string, to?: Target): void
  duplicate(): void
  take(): void
  move(from: Path, to: Target): boolean
  further(way: 'up' | 'down' | 'in' | 'out'): Target | undefined
  faults(): ViewError[]
  rows(closed?: ReadonlySet<string>): TreeRow[]
  /** The row of the tree what is selected is in. */
  row(path: Path): Path
  /** Where what is carried goes when it is let go over a row, `share` of its height from the top. */
  drop(row: TreeRow, share: number, what: string, from?: Path): (Target & { how: 'before' | 'after' | 'in' }) | null
}

export interface TreeRow {
  path: Path
  part: string
  value: Json
  /** What it is called and its icon, when what composes it says so. */
  title?: string
  icon?: string
  depth: number
  /** Whether it holds others, shown or not. */
  holds: boolean
  open: boolean
  /** What is wrong in it, or below when it is closed. */
  wrong: number
  /** A list with a name of its own, `aside`, and not a part. */
  list?: string
}

/** The blocks aimed at by their name, or that keep something under it. */
const NAMED = ['list', 'kanban', 'dashboard', 'form', 'record', 'steps', 'settings', 'tabs', 'zone']
const EMPTY = '{\n  "v": 1,\n  "blocks": []\n}\n'

export class Composer implements Composing {
  spec: unknown = {}
  errors: ViewError[] = []
  /** The text does not read as a page: nothing is changed until it does. */
  broken = false
  /** What was read of each model: null while it is on its way, or when there is none. */
  readonly metas = new Map<string, ModelMeta | null>()
  #draft: Draft<Path>
  /** The list the next block goes in, when the person chose one. */
  #into: Path | undefined

  constructor(text: string, public known: Known) {
    this.#draft = new Draft(text.trim() ? text : EMPTY, [])
    this.#read()
  }

  get text(): string {
    return this.#draft.text
  }
  get at(): Path {
    return this.#draft.at
  }
  get into(): Path | undefined {
    return this.#into
  }
  get undoable(): boolean {
    return this.#draft.undoable
  }
  get redoable(): boolean {
    return this.#draft.redoable
  }

  /** Another text, from outside: a step back brings the one before. */
  replace(text: string): void {
    this.#change(text.trim() ? text : EMPTY, [])
  }

  #read(): void {
    try {
      const spec: unknown = JSON.parse(this.text)
      this.broken = typeof spec !== 'object' || spec === null || Array.isArray(spec)
      if (!this.broken) this.spec = spec
    } catch {
      this.broken = true
    }
    if (!this.broken) {
      const checked = this.known.check(this.spec)
      this.errors = checked.ok ? [] : checked.errors
      if (!this.spot(this.at) || !samePath(this.spot(this.at)!.path, this.at)) this.#draft.select(this.spot(this.at)?.path ?? [])
    }
  }
  /** Checks again: a model was read, the application knows something more. */
  again(): void {
    this.#read()
  }

  #change(text: string, at: Path, about = ''): boolean {
    this.#into = undefined
    const changed = this.#draft.change(text, at, about)
    if (changed) this.#read()
    return changed
  }
  undo(): boolean {
    const done = this.#draft.undo()
    if (done) this.#read()
    return done
  }
  redo(): boolean {
    const done = this.#draft.redo()
    if (done) this.#read()
    return done
  }
  /** What is typed next is another step back. */
  pause(): void {
    this.#draft.pause()
  }

  // ---- Reading ----

  spot(path: Path): Spot | undefined {
    return partAt(this.spec, path, this.known.own)
  }
  way(path: Path): Spot[] {
    return wayTo(this.spec, path, this.known.own)
  }
  /** The closest part of the tree. */
  place(path: Path): Spot {
    return this.way(path).findLast(({ part }) => isPlace(part)) ?? { part: 'page', value: this.spec as Json, path: [] }
  }
  row(path: Path): Path {
    return this.place(path).path
  }
  /** The record of a list the selection is in, which is shown alone. */
  scene(path: Path = this.at): Path {
    return this.way(path).findLast(({ part }) => part === 'record')?.path ?? []
  }
  model(path: Path): string {
    return modelAt(this.spec, path, this.known.own)
  }
  meta(path: Path): ModelMeta | undefined {
    return this.metas.get(this.model(path)) ?? undefined
  }
  /** Every model the page names. */
  models(): string[] {
    const found = new Set<string>()
    const look = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(look)
      else if (value && typeof value === 'object') {
        const { model } = value as Json
        if (typeof model === 'string' && model) found.add(model)
        Object.values(value).forEach(look)
      }
    }
    look(this.spec)
    return Array.from(found)
  }

  /** What is wrong, and what names something the application does not have. */
  faults(): ViewError[] {
    const out = [...this.errors]
    const said = new Set(out.map((error) => error.path))
    const tell = (code: string, path: Path, name: string) => {
      const at = written(path)
      if (!said.has(at)) out.push({ code, path: at, message: name })
      said.add(at)
    }
    const look = (part: string, value: Json, path: Path): void => {
      const meta = this.meta(path)
      const field = (name: unknown, at: Path) => {
        if (meta && typeof name === 'string' && name && !meta.fields.some((f) => f.name === name.split('.')[0])) tell('unknown_field', at, name)
      }
      for (const [name, rule] of Object.entries(rulesFor(part, value, this.known.own))) {
        const held = value[name]
        if (held === undefined || held === null) continue
        const { kind, of } = ruleOf(rule)
        const at = [...path, name]
        // The fields of a setting, or of a question, may be of the page alone.
        if (kind === 'fieldname' && !(part === 'field' && value.type)) field(held, at)
        else if (kind === 'fieldnames' && Array.isArray(held)) held.forEach((one, i) => field(one, [...at, i]))
        else if ((kind === 'filters' || kind === 'order') && Array.isArray(held)) held.forEach((one, i) => field((one as Json)?.field, [...at, i, 'field']))
        else if (kind === 'model' && typeof held === 'string' && held && this.known.models.length && !this.known.models.some((one) => one.value === held)) tell('unknown_model', at, held)
        else if (kind === 'one-of' && typeof held === 'string' && held) {
          const names = this.known.names[of as keyof Around['names']]
          if (names.length && !names.includes(held)) tell('unknown_name', at, held)
        } else if (kind === 'part' && typeof held === 'object') look(of, held as Json, at)
        else if (kind === 'list' && Array.isArray(held)) held.forEach((one, i) => typeof one === 'object' && one !== null && look(of, one as Json, [...at, i]))
      }
    }
    if (!this.broken) look('page', this.spec as Json, [])
    return out
  }

  /** The tree: the page, then what it holds, those in `closed` with nothing under them. */
  rows(closed: ReadonlySet<string> = new Set()): TreeRow[] {
    const wrong = this.faults().map((error) => readPath(error.path))
    const rows: TreeRow[] = []
    const add = (part: string, value: Json, path: Path, depth: number): void => {
      const inside: [name: string, of: string, held: unknown[]][] = []
      let record: Json | undefined
      for (const [name, rule] of Object.entries(rulesFor(part, value, this.known.own))) {
        const { kind, of } = ruleOf(rule)
        if (kind === 'list' && PLACES.includes(of) && Array.isArray(value[name])) inside.push([name, of, value[name]])
        if (kind === 'part' && of === 'record' && value[name]) record = value[name] as Json
      }
      const shown = inside.filter(([name, , held]) => held.length || name === 'blocks')
      const open = !closed.has(written(path))
      const holds = shown.some(([, , held]) => held.length > 0) || Boolean(record)
      const of = wrong.filter((error) => within(error, path) && (!open || samePath(this.place(error).path, path)))
      rows.push({ part, value, path, depth, holds, open, wrong: of.length })
      if (!open) return
      // The main list alone needs no name; `before` and `aside` do.
      const main = ['blocks', 'tabs', 'steps', 'sections']
      for (const [name, part, held] of shown.sort(([a], [b]) => Number(b === 'before') - Number(a === 'before'))) {
        const named = !main.includes(name)
        const list = [...path, name]
        const listOpen = !closed.has(written(list))
        if (named) rows.push({ part, value, path: list, depth: depth + 1, holds: true, open: listOpen, wrong: 0, list: name })
        if (!named || listOpen) held.forEach((one, i) => typeof one === 'object' && one !== null && add(part, one as Json, [...list, i], depth + (named ? 2 : 1)))
      }
      if (record) add('record', record, [...path, 'record'], depth + 1)
    }
    if (!this.broken) add('page', this.spec as Json, [], 0)
    return rows
  }

  // ---- Selecting ----

  select(path: Path): void {
    this.#into = undefined
    this.#draft.select(this.spot(path)?.path ?? [])
  }
  /** The next block goes at the end of this list. */
  aim(list: Path): void {
    this.#into = list
  }

  /** Where a block added now goes: the chosen place, the empty part selected, else after what is selected. */
  target(): Target {
    if (this.#into) return { list: this.#into, index: this.#length(this.#into) }
    const spot = this.place(this.at)
    const inner = this.inner(spot)
    if (inner && (spot.part !== 'block' || !this.#length(inner))) return { list: inner, index: this.#length(inner) }
    const block = this.way(this.at).findLast(({ part }) => part === 'block')
    if (block) return { list: block.path.slice(0, -1), index: Number(block.path.at(-1)) + 1 }
    return { list: ['blocks'], index: this.#length(['blocks']) }
  }
  #length(list: Path): number {
    const held = valueAt(this.spec, list)
    return Array.isArray(held) ? held.length : 0
  }
  /** The list a block goes in when it is put in that part. */
  inner({ part, value, path }: Spot): Path | undefined {
    const rules = rulesFor(part, value, this.known.own)
    if (rules.blocks) return [...path, 'blocks']
    if (rules.tabs && (value.tabs as unknown[] | undefined)?.length) return [...path, 'tabs', 0, 'blocks']
    return part === 'record' || value.kind === 'record' ? [...path, 'after'] : undefined
  }
  /** Whether a list takes that part: blocks among blocks, a tab among tabs. */
  takes(list: Path, part: string): boolean {
    const holder = this.spot(list.slice(0, -1))
    const rule = holder && samePath(holder.path, list.slice(0, -1)) ? rulesFor(holder.part, holder.value, this.known.own)[String(list.at(-1))] : undefined
    return rule !== undefined && ruleOf(rule).kind === 'list' && ruleOf(rule).of === part
  }

  // ---- Changing ----

  #order(path: Path): string[] {
    const spot = this.spot(path)
    return spot && samePath(spot.path, path) ? orderOf(spot.part, spot.value, this.known.own) : []
  }
  /** The text with a value at `path`, what is above it made when it is not there. */
  #set(path: Path, value: unknown): string {
    const above = path.slice(0, -1)
    if (value !== undefined && above.length && valueAt(this.spec, above) === undefined) return this.#set(above, typeof path.at(-1) === 'number' ? [value] : { [path.at(-1)!]: value })
    return setAt(this.text, path, value, this.#order(above))
  }

  /** Gives a value to a property; `undefined` takes it away. */
  set(path: Path, value: unknown): boolean {
    return this.#change(this.#set(path, value), this.at, written(path))
  }

  #around(model: string): Around {
    return { languages: this.known.languages, names: this.known.names, model, meta: this.metas.get(model) ?? undefined }
  }

  #insert(list: Path, index: number, value: Json): void {
    const held = Array.isArray(valueAt(this.spec, list))
    this.#change(held ? insertAt(this.text, list, index, value) : this.#set(list, [value]), [...list, held ? index : 0])
  }

  /** Adds a block of that kind, and selects it. */
  add(kind: string, to: Target = this.target()): void {
    const model = this.model(to.list) || this.known.models[0]?.value || this.models()[0] || ''
    const start = { ...startOf(kind, this.#around(model)), ...structuredClone(this.known.starts?.[kind] ?? {}) }
    const { kind: _, ...rest } = start
    const keys = keysOf(this.spec)
    this.#insert(to.list, Math.min(to.index, this.#length(to.list)), renamed({ kind, ...(NAMED.includes(kind) ? { key: kind } : {}), ...rest }, keys))
  }

  /** Adds an item to a list of parts: a column, a tab, an action. */
  addPart(list: Path, part: string): void {
    const held = valueAt(this.spec, list)
    const all = Array.isArray(held) ? (held as unknown[]) : []
    this.#insert(list, all.length, renamed(partOf(part, this.#around(this.model(list)), all), keysOf(PLACES.includes(part) ? this.spec : all)))
  }

  duplicate(path: Path = this.at): void {
    const { path: from, value, part } = this.spot(path) ?? {}
    if (!from?.length || typeof from.at(-1) !== 'number' || !value) return
    const list = from.slice(0, -1)
    const taken = keysOf(PLACES.includes(part!) ? this.spec : valueAt(this.spec, list))
    this.#insert(list, Number(from.at(-1)) + 1, renamed(structuredClone(value), taken))
  }

  /** Takes a part away, and selects the one beside it, else the one it was in. */
  take(path: Path = this.at): void {
    const spot = this.spot(path)
    if (!spot?.path.length) return
    const list = spot.path.slice(0, -1)
    const last = spot.path.at(-1)!
    const left = typeof last === 'number' ? this.#length(list) - 1 : 0
    const at = left ? [...list, Math.min(Number(last), left - 1)] : typeof last === 'number' ? list.slice(0, -1) : list
    // A list that may be left out goes with its last item.
    const alone = typeof last === 'number' && !left && !this.#needed(list)
    const inside = within(this.at, spot.path) ? at : this.at
    this.#change(removeAt(this.text, alone ? list : spot.path), inside)
  }
  #needed(list: Path): boolean {
    const holder = this.spot(list.slice(0, -1))
    const rule = holder && rulesFor(holder.part, holder.value, this.known.own)[String(list.at(-1))]
    return !rule || ruleOf(rule).required
  }

  /** Moves a part as it is written; false when it does not go there. */
  move(from: Path, { list, index }: Target): boolean {
    const part = this.spot(from)?.part
    if (!part || within(list, from) || !this.takes(list, part)) return false
    const home = from.slice(0, -1)
    if (valueAt(this.spec, list) === undefined) {
      // Its list is not written yet: it is, empty, in the same step.
      const ready = this.#set(list, [])
      const { text, path } = moveAt(ready, from, list, 0)
      return this.#change(text, path)
    }
    const { text, path } = moveAt(this.text, from, list, Math.min(index, this.#length(list)))
    const left = !samePath(home, list) && this.#length(home) === 1 && !this.#needed(home)
    const inside = within(path, home)
    return this.#change(left && !inside ? removeAt(text, home) : text, path)
  }

  /** Moves an item of a list that is a setting: what is selected stays. */
  reorder(list: Path, from: number, to: number): void {
    this.#change(moveAt(this.text, [...list, from], list, to).text, this.at)
  }

  drop(row: TreeRow, share: number, part: string, from?: Path): (Target & { how: 'before' | 'after' | 'in' }) | null {
    const goes = (target: Target | undefined) => (target && this.takes(target.list, part) && !(from && within(target.list, from)) ? target : undefined)
    const last = row.path.at(-1)
    const list = row.path.slice(0, -1)
    const own = part === 'block' ? this.inner(row) : ['tab', 'step', 'section'].includes(part) ? [...row.path, `${part}s`] : undefined
    const inside = goes(row.list ? { list: row.path, index: 0 } : own && { list: own, index: row.open && share > 0.7 ? 0 : Number.MAX_SAFE_INTEGER })
    const beside = typeof last === 'number' && !row.list
    const before = beside ? goes({ list, index: last }) : undefined
    const after = beside ? goes({ list, index: last + 1 }) : undefined
    if (before && share < (inside ? 0.3 : 0.5)) return { ...before, how: 'before' }
    if (inside && (share < 0.7 || !after || (row.open && row.holds))) return { ...inside, how: 'in' }
    return after ? { ...after, how: 'after' } : null
  }

  /** The place one step further that way, for what is moved from the keyboard. */
  further(way: 'up' | 'down' | 'in' | 'out', path: Path = this.at): Target | undefined {
    const spot = this.spot(path)
    const index = spot?.path.at(-1)
    if (!spot || typeof index !== 'number') return undefined
    const list = spot.path.slice(0, -1)
    if (way === 'up') return index > 0 ? { list, index: index - 1 } : undefined
    if (way === 'down') return index < this.#length(list) - 1 ? { list, index: index + 2 } : undefined
    if (way === 'in') {
      const above = index > 0 ? this.spot([...list, index - 1]) : undefined
      const inner = above && this.inner(above)
      return inner && this.takes(inner, spot.part) ? { list: inner, index: this.#length(inner) } : undefined
    }
    const outer = this.way(list).findLast(({ path }) => typeof path.at(-1) === 'number' && this.takes(path.slice(0, -1), spot.part))
    return outer ? { list: outer.path.slice(0, -1), index: Number(outer.path.at(-1)) + 1 } : undefined
  }
}

/** The same part, each of its keys one that nobody has. */
function renamed(value: Json, taken: Set<string>): Json {
  const give = (one: unknown): unknown => {
    if (Array.isArray(one)) return one.map(give)
    if (!one || typeof one !== 'object') return one
    const out: Json = {}
    for (const [name, held] of Object.entries(one)) {
      if (name === 'key' && typeof held === 'string') taken.add((out.key = freeKey(held, taken)) as string)
      // Actions and values have names of their own.
      else out[name] = ['blocks', 'tabs', 'steps', 'sections', 'before', 'after', 'aside', 'record'].includes(name) ? give(held) : held
    }
    return out
  }
  return give(value) as Json
}
