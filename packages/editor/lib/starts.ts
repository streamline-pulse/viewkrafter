/** What each block is when it comes into a page: enough to be drawn at once, from what the model says. */

import type { FieldMeta, ModelMeta } from '@streamline-pulse/viewkrafter-core'

type Json = Record<string, unknown>

export interface Around {
  /** The languages the texts are written in. */
  languages: readonly string[]
  /** The records it shows at first. */
  model: string
  meta?: ModelMeta
  /** What the application has: names of templates, elements, documents. */
  names: { templates: readonly string[]; elements: readonly string[]; documents: readonly string[] }
}

const WORDS = {
  text: { en: 'Write your text here.', fr: 'Écrivez votre texte ici.' },
  link: { en: 'See more', fr: 'Voir plus' },
  card: { en: 'Title', fr: 'Titre' },
  tab: { en: 'Tab', fr: 'Onglet' },
  step: { en: 'Step', fr: 'Étape' },
  section: { en: 'Section', fr: 'Section' },
  action: { en: 'Action', fr: 'Action' },
}

/** A text in the languages of the application; English where the editor has none. */
export function wording(what: keyof typeof WORDS, languages: readonly string[], number?: number): Record<string, string> {
  const words: Record<string, string> = WORDS[what]
  return Object.fromEntries(languages.map((code) => [code, (words[code.split('-')[0]] ?? words.en) + (number ? ` ${number}` : '')]))
}

const shown = (meta?: ModelMeta): FieldMeta[] => (meta?.fields ?? []).filter((f) => !f.sensitive && f.name !== 'id')
const typed = (meta?: ModelMeta): FieldMeta[] => shown(meta).filter((f) => !f.readonly)
const names = (fields: FieldMeta[], most: number): string[] => fields.slice(0, most).map((f) => f.name)
const firstText = (meta?: ModelMeta): string => (shown(meta).find((f) => f.type === 'text') ?? shown(meta)[0])?.name ?? ''

const BLOCKS: Record<string, (around: Around) => Json> = {
  list: ({ model, meta }) => ({
    spec: { model, columns: names(shown(meta), 5).map((field) => ({ field })) },
    ...(firstText(meta) ? { search: [firstText(meta)] } : {}),
  }),
  kanban: ({ model, meta }) => ({
    spec: { model, group_by: shown(meta).find((f) => f.options?.length)?.name ?? '', card: { title: firstText(meta) } },
  }),
  dashboard: ({ model, meta }) => {
    const amount = shown(meta).find((f) => ['money', 'number', 'integer', 'float'].includes(f.type) && !f.readonly)
    const choice = shown(meta).find((f) => f.options?.length)
    return {
      spec: {
        model,
        grid: { cols: 12 },
        cells: [
          { kind: 'count', x: 0, y: 0, w: 4, h: 2 },
          ...(amount ? [{ kind: 'sum', field: amount.name, x: 4, y: 0, w: 8, h: 2 }] : []),
          ...(choice ? [{ kind: 'breakdown', field: choice.name, x: 0, y: 2, w: 12, h: 4 }] : []),
        ],
      },
    }
  },
  form: ({ model, meta }) => ({ spec: { model, layout: names(typed(meta), 6).map((field) => ({ field })) } }),
  record: ({ model, meta }) => ({ model, facts: names(shown(meta), 4).map((field) => ({ field })) }),
  steps: ({ model, meta, languages }) => ({ model, steps: [1, 2].map((n) => ({ key: `step-${n}`, label: wording('step', languages, n), fields: names(typed(meta), 6).slice((n - 1) * 3, n * 3).map((name) => ({ name })) })), summary: true }),
  settings: ({ model, meta, languages }) => ({ model, sections: [{ key: 'general', label: wording('section', languages, 1), fields: names(typed(meta), 4).map((name) => ({ name })) }] }),
  text: ({ languages }) => ({ text: wording('text', languages) }),
  link: ({ languages }) => ({ to: '/', label: wording('link', languages) }),
  document: ({ names: { documents } }) => ({ document: documents[0] ?? '' }),
  columns: () => ({ blocks: [] }),
  card: ({ languages }) => ({ label: wording('card', languages), blocks: [] }),
  tabs: ({ languages }) => ({ tabs: [1, 2].map((n) => ({ key: `tab-${n}`, label: wording('tab', languages, n), blocks: [] })) }),
  zone: () => ({}),
  element: ({ names: { elements } }) => ({ tag: elements[0] ?? '' }),
  template: ({ names: { templates } }) => ({ template: templates[0] ?? '' }),
}

/** A new block, all but its key. */
export const startOf = (kind: string, around: Around): Json => ({ kind, ...BLOCKS[kind]?.(around) })

/** A new part of a list: the next field nobody has taken, a tab with its name. */
export function partOf(part: string, around: Around, siblings: readonly unknown[]): Json {
  const { meta, languages } = around
  const number = siblings.length + 1
  const by = part === 'field' ? 'name' : 'field'
  const taken = new Set(siblings.map((one) => (one as Json)?.[by]))
  const next = ((part === 'field' ? typed(meta) : shown(meta)).find((f) => !taken.has(f.name) && (part !== 'facet' || f.options?.length || f.type === 'boolean')) ?? shown(meta).find((f) => !taken.has(f.name)))?.name ?? ''
  switch (part) {
    case 'tab':
      return { key: `tab-${number}`, label: wording('tab', languages, number), blocks: [] }
    case 'step':
      return { key: `step-${number}`, label: wording('step', languages, number), fields: [] }
    case 'section':
      return { key: `section-${number}`, label: wording('section', languages, number), fields: names(typed(meta), 1).map((name) => ({ name })) }
    case 'action':
      return { key: `action-${number}`, label: wording('action', languages, number) }
    default:
      return { [by]: next }
  }
}
