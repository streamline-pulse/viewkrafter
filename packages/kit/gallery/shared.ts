/**
 * What the kit shares with those who are not a browser: the reference of its components as JSON,
 * its templates and those of the gallery, and the same ones spoiled, each with the answer of a
 * browser. `bun run parity` writes the files, a test holds them to the code.
 */
import { addTemplates, compiled } from '@streamline-pulse/viewkrafter-templates'
import { pieces } from '../lib/index.ts'
import { specimens, xmlOf, type Lang } from './index.ts'
import { reference } from './reference.ts'

type Words = { en: string; fr: string }
interface Component {
  /** The template it draws. */
  template: string
  props: Record<string, { type: string } & Words>
  events: Record<string, { detail: string } & Words>
  slots: Record<string, Words>
}

const mapped = <A, B>(of: Record<string, A> | undefined, to: (value: A) => B): Record<string, B> => Object.fromEntries(Object.entries(of ?? {}).map(([key, value]) => [key, to(value)]))

/** What `reference.json` holds: each component under its tag, with the prefix `vk`. */
export function referenceJson(): { components: Record<string, Component> } {
  const components = pieces.map(({ piece, template }) => {
    const { props, events, slots } = reference[piece]
    return [
      `vk-${piece}`,
      {
        template,
        props: mapped(props, ([type, en, fr]) => ({ type, en, fr })),
        events: mapped(events, ([detail, en, fr]) => ({ detail, en, fr })),
        slots: mapped(slots, ([en, fr]) => ({ en, fr })),
      },
    ] as const
  })
  return { components: Object.fromEntries(components) }
}

/** The same with the names alone, and the templates of the kit, for what only checks. */
export const referenceNames = () => ({
  templates: Object.fromEntries(pieces.map((piece) => [piece.template, piece.xml.trim()])),
  components: mapped(referenceJson().components, ({ template, props, events, slots }) => ({ template, props: Object.keys(props), events: Object.keys(events), slots: Object.keys(slots) })),
})

/** The templates of the kit and of the gallery, by name. */
export function sources(): Record<string, string> {
  const examples = Object.keys(specimens).flatMap((name) =>
    (['en', 'fr'] as Lang[]).map((lang) => [`example.${name}-${lang}`, `<t t-name="example.${name}-${lang}">\n${xmlOf(name, lang)}\n</t>`]),
  )
  return Object.fromEntries([...pieces.map((piece) => [piece.template, piece.xml.trim()]), ...examples])
}

/** What a browser says of a template: `file` when it is not read, `template` when it is not drawn. */
export type Answer = 'file' | 'template' | null
export function answer(name: string, xml: string): Answer {
  try {
    addTemplates(name.slice(0, name.indexOf('.')), xml)
  } catch {
    return 'file'
  }
  try {
    compiled(name)
    return null
  } catch {
    return 'template'
  }
}

/** A source spoiled: `cut` characters taken out at `at`, `put` in their place. */
export type Spoiled = [name: string, at: number, cut: number, put: string]
export const spoil = (all: Record<string, string>, [name, at, cut, put]: Spoiled): string => all[name].slice(0, at) + put + all[name].slice(at + cut)

const MARKS = [...`"'\`(){}[]<>&=.,;:?!|+-*/$#@ `]
const SWAPS: [RegExp, string[]][] = [
  [/ t-if=/g, [' t-elif=', ' t-att=', ' t-key=', ' t-foreach=']],
  [/ t-else=/g, [' t-if=', ' t-nothing=']],
  [/ t-elif=/g, [' t-if=', ' onclick=']],
  [/ (?:class|title|label|text)=/g, [' onclick=', ' t-att-onerror=', ' t-prop-innerHTML=', ' t-model=', ' t-if=', ' t-attf-title=', ' t-on-click=']],
  [/ t-(?:esc|att-[\w-]+|on-[\w-]+)=/g, [' t-model=', ' t-foreach=', ' t-else=', ' t-out=', ' t-props=']],
  [/<(?=[a-z])/g, ['<script/><', '</t><', '&nbsp;<', '<my:tag/><', '<!-- a -- b --><']],
  [/="(?=[a-z])/g, ['="new ', '="a.constructor;', '="{', '="typeof ', '="`${', '="() => ', '="!']],
]

/** Ways to spoil each source, the same at every run. */
export function spoiled(all: Record<string, string>, each = 14): Spoiled[] {
  let seed = 7
  const pick = (n: number) => {
    seed = (seed * 48271) % 2147483647
    return seed % n
  }
  const out: Spoiled[] = []
  for (const [name, xml] of Object.entries(all)) {
    if (name.endsWith('-fr')) continue
    // The name of the template stays.
    const from = xml.indexOf('>') + 1
    const places = (of: RegExp) => Array.from(xml.matchAll(of), (m) => [m.index, m[0].length] as const).filter(([at]) => at >= from)
    // Where expressions are written.
    const inside = places(/="[^"]+"/g).flatMap(([at, length]) => Array.from({ length: length - 3 }, (_, i) => at + 2 + i))
    if (!inside.length) continue
    for (let i = 0; i < each; i++) {
      const at = i % 5 === 4 ? from + pick(xml.length - from) : inside[pick(inside.length)]
      if (i % 2) out.push([name, at, i % 4 === 1 ? 1 : 0, MARKS[pick(MARKS.length)]])
      else if (i % 4) out.push([name, at, 1, ''])
      else {
        const [of, puts] = SWAPS[pick(SWAPS.length)]
        const found = places(of)
        if (found.length) out.push([name, ...found[pick(found.length)], puts[pick(puts.length)]])
      }
    }
  }
  return out
}
