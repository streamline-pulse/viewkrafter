/**
 * The page the editor draws. It is the one of the text, with a place to fill where a block is not
 * finished, and without what hides a block or writes in the address. What did not change stays the
 * same object, so that a view does not read its records again at each letter.
 */

import type { PageSpec, ViewError } from '@streamline-pulse/viewkrafter-core'
import { PLACES, ruleOf } from '@streamline-pulse/viewkrafter-core'
import { readJson, type Node } from '@streamline-pulse/viewkrafter-tools/json'
import { rulesFor, type OwnRules } from './format.ts'
import { readPath, valueAt, within, written, type Path } from './json-text.ts'

type Json = Record<string, unknown>

/** What the drawing leaves out of a part. */
const HIDDEN: Record<string, string[]> = { block: ['needs', 'when', 'address', 'draft'], tab: ['needs', 'when'], step: ['when'], section: ['needs', 'when'], page: ['name', 'route', 'needs', 'v'], record: [] }
/** The same for a page that is tried: its conditions and its rights hold. */
const TRIED: Record<string, string[]> = { ...HIDDEN, block: ['address', 'draft'], tab: [], step: [], section: [], page: ['name', 'route', 'v'] }

export interface Hole {
  kind: string
  /** What is wrong there; none for a place where nothing is yet. */
  code?: string
}

export class Drawing {
  /** Where each block, and each list of blocks, that is drawn stands in the page. */
  places = new WeakMap<object, Path>()
  #kept = new Map<string, Json>()

  /** `absent` says which blocks this page cannot draw, though they are right. */
  constructor(
    private readonly hole: (what: Hole) => Json,
    private readonly absent: (block: Json) => boolean = () => false,
  ) {}

  /** What to draw of `text`, whose check gave `errors`: the page, or the part of it at `scene`. */
  draw(text: string, spec: unknown, errors: readonly ViewError[], own: OwnRules, scene: Path = [], tried = false): Json {
    this.places = new WeakMap()
    const wrong = errors.map(({ path, code }) => ({ path: readPath(path), code }))
    const kept = new Map<string, Json>()
    const used = new Set<object>()

    const build = (node: Node, value: Json, part: string, path: Path): Json => {
      const mine = wrong.filter((error) => within(error.path, path))
      const source = `${part} ${text.slice(node.start, node.end)}${mine.map((e) => `\n${e.code} ${written(e.path.slice(path.length))}`).join('')}`
      const known = this.#kept.get(source)
      const rules = rulesFor(part, value, own)
      const lists = Object.entries(rules).flatMap(([name, rule]) => {
        const { kind, of } = ruleOf(rule)
        return kind === 'list' && PLACES.includes(of) && Array.isArray(value[name]) ? [{ name, of }] : kind === 'part' && of === 'record' && value[name] ? [{ name, of }] : []
      })
      const inner = (name: string, i: number): Path => [...path, name, i]
      const items = (name: string) => node.members!.findLast((m) => m.key.value === name)!.value!
      const shown: Json = { ...value }
      for (const { name, of } of lists) {
        if (of === 'record') shown[name] = build(items(name), value[name] as Json, of, [...path, name])
        else {
          const all = (value[name] as unknown[]).map((one, i) =>
            typeof one === 'object' && one !== null && !Array.isArray(one) ? build(items(name).items![i], one as Json, of, inner(name, i)) : this.#hole({ kind: '', code: 'vk.not_object' }, inner(name, i)),
          )
          shown[name] = of === 'block' && !all.length ? [this.#hole({ kind: '' }, inner(name, 0))] : all
        }
      }
      // What is wrong in the part itself, and not in one that it holds.
      const here = mine.find((error) => !lists.some(({ name }) => error.path[path.length] === name && (error.path.length > path.length + 1 || (value[name] as unknown[]).length === 0)))
      if (here && part === 'block') return this.#hole({ kind: String(value.kind ?? ''), code: here.code }, path)
      if (part === 'block' && this.absent(value)) return this.#hole({ kind: String(value.kind), code: 'elsewhere' }, path)
      for (const name of (tried ? TRIED : HIDDEN)[part] ?? []) delete shown[name]
      if (here) for (const error of mine) if (!lists.some(({ name }) => error.path[path.length] === name)) delete shown[String(error.path[path.length])]

      const same = known && !used.has(known) && Object.keys(shown).length === Object.keys(known).length && lists.every(({ name }) => alike(shown[name], known[name]))
      const out = same ? known : shown
      used.add(out)
      kept.set(source, out)
      this.places.set(out, path)
      for (const { name, of } of lists) if (of === 'block') this.places.set(out[name] as object, [...path, name])
      return out
    }

    const root = readJson(text)
    if (!root || typeof spec !== 'object' || spec === null || Array.isArray(spec)) return {}
    const page = build(root, spec as Json, 'page', [])
    this.#kept = kept
    if (!page.blocks) {
      page.blocks = [this.#hole({ kind: '' }, ['blocks', 0])]
      this.places.set(page.blocks as object, ['blocks'])
    }
    if (!scene.length) return page
    // One record of a list, as the list opens it.
    const { model } = (valueAt(spec, scene.slice(0, -1)) as { spec?: Json }).spec ?? {}
    const record = { kind: 'record', model, ...(valueAt(page, scene) as Json) }
    this.places.set(record, scene)
    return { blocks: [record] } satisfies Partial<PageSpec>
  }

  #hole(what: Hole, path: Path): Json {
    const source = `hole ${JSON.stringify([what, path])}`
    const out = this.#kept.get(source) ?? this.hole(what)
    this.#kept.set(source, out)
    this.places.set(out, path)
    return out
  }
}

/** Two lists of the same objects, or the same object. */
const alike = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((one, i) => one === b[i]) : a === b)
