/**
 * What the pages share with those who are not a browser: the reference of their components and of
 * the views templates may write, as JSON, and their templates. `bun run parity` writes the file
 * Rust reads, a test holds it to the code.
 */
import { pieces } from '../lib/index.ts'
import { VIEWS } from '../lib/views.ts'
import { reference } from './reference.ts'
import { VIEW_WORDS } from './views.ts'

type Words = { en: string; fr: string }
interface Component {
  template?: string
  props: Record<string, { type: string } & Words>
  events: Record<string, { detail: string } & Words>
  slots: Record<string, Words>
}

export const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const mapped = <A, B>(of: Record<string, A> | undefined, to: (value: A) => B): Record<string, B> => Object.fromEntries(Object.entries(of ?? {}).map(([key, value]) => [key, to(value)]))

const stencil = await Bun.file(`${import.meta.dir}/../../wc/src/components.d.ts`).text()

/** What is said of a property, an event or a place of a view. */
function words(of: 'props' | 'events' | 'slots', name: string): Words {
  const said = VIEW_WORDS[of][name]
  if (!said) throw new Error(`gallery/views.ts says nothing of ${of} ${name}`)
  return { en: said[0], fr: said[1] }
}

/** What a view takes and tells, as Stencil writes it. */
function view(tag: string): Component {
  const name = tag.replace(/(^|-)([a-z])/g, (_, _dash, letter: string) => letter.toUpperCase())
  const [, body] = new RegExp(`\\n    interface ${name} \\{\\n([\\s\\S]*?)\\n    \\}`).exec(stencil.slice(stencil.indexOf('declare namespace LocalJSX')))!
  const props: Component['props'] = {}
  const events: Component['events'] = {}
  for (const [, key, type] of body.matchAll(/^ {8}"(\w+)"\??: (.+);$/gm)) {
    if (/^onVk[A-Z]/.test(key)) {
      const name = key[2].toLowerCase() + key.slice(3)
      events[name] = { detail: /CustomEvent<(.*)>\) => void/.exec(type)?.[1] ?? 'unknown', ...words('events', name) }
    } else props[kebab(key)] = { type, ...words('props', kebab(key)) }
  }
  return { props, events, slots: Object.fromEntries(Object.keys(VIEWS[tag].slots ?? {}).map((name) => [name, words('slots', name)])) }
}

/** What `reference.json` holds: each component under its tag, with the prefix `vk`, then the views. */
export function referenceJson(): { components: Record<string, Component>; views: Record<string, Component> } {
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
  return { components: Object.fromEntries(components), views: Object.fromEntries(Object.keys(VIEWS).map((tag) => [tag, view(tag)])) }
}

const names = (of: Record<string, Component>) => mapped(of, ({ template, props, events, slots }) => ({ ...(template ? { template } : {}), props: Object.keys(props), events: Object.keys(events), slots: Object.keys(slots) }))

/** The same with the names alone, and the templates of the pages, for what only checks. */
export function referenceNames() {
  const { components, views } = referenceJson()
  return { templates: Object.fromEntries(pieces.map((piece) => [piece.template, piece.xml.trim()])), components: names(components), views: names(views) }
}
