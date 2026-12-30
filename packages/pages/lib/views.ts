/** The views of `viewkrafter-wc`, written in a template as a component is: `<vk-list spec="props.spec"/>`. */

import { fieldOf, formatOf, formatValue, type Column, type ModelMeta, type Row } from '@streamline-pulse/viewkrafter-core'
import { addRules } from '@streamline-pulse/viewkrafter-kit'
import { adopt, prefixed, type Adoption, type Host } from '@streamline-pulse/viewkrafter-templates'
import { sourceOf, type PagesHost } from './base.ts'

const about = (host: Host) => ({ source: sourceOf(host as PagesHost), locale: host.locale })

const cell = (host: Host, row: Row, column: Column) => ({ row, column, value: row[column.field], text: formatValue(row[column.field], column.format, host.locale) })

/** The renderers of forms the host was asked for. */
const sought = new Set<string>()

/** What each view gets from the host, how it is loaded, and what a template may draw in it. */
export const VIEWS: Record<string, Adoption> = {
  'vk-list': {
    load: () => import('@streamline-pulse/viewkrafter-wc/components/vk-list'),
    give: about,
    slots: {
      cell: { property: 'renderCell', params: cell },
      empty: { property: 'renderEmpty', params: (_host: Host, filtered: boolean) => ({ filtered }) },
      icon: { property: 'renderIcon', params: (_host: Host, name: string) => ({ name }) },
    },
  },
  'vk-kanban': { load: () => import('@streamline-pulse/viewkrafter-wc/components/vk-kanban'), give: about },
  'vk-dashboard': { load: () => import('@streamline-pulse/viewkrafter-wc/components/vk-dashboard'), give: about },
  'vk-dashboard-builder': { load: () => import('@streamline-pulse/viewkrafter-wc/components/vk-dashboard-builder'), give: about },
  'vk-form': {
    load: () => import('@streamline-pulse/viewkrafter-wc/components/vk-form'),
    // The form that FormKrafter draws comes from the application, through `component` of the host.
    give: (host, props) => {
      const tag = String(props.renderer ?? 'fk-form-render')
      if (!customElements.get(tag) && !sought.has(tag)) {
        sought.add(tag)
        host.component(tag).catch(() => console.warn(`[viewkrafter] <vk-form> needs <${tag}>: load @streamline-pulse/formkrafter-wc, or give it to \`components\` of the host`))
      }
      return about(host)
    },
  },
}

/** The variables of the theme a view reads. */
const THEMED = ['color-primary', 'color-on-primary', 'color-surface', 'color-border', 'color-text', 'color-muted', 'color-danger', 'color-hover', 'radius']

let ready = false

/**
 * Lets templates write the views as components: their attributes are expressions, the host gives the
 * records, the rights and the language, and their code loads the first time one is drawn. The page
 * loads their styles, `@streamline-pulse/viewkrafter-wc/styles.css`.
 */
export function adoptViews(): void {
  if (ready) return
  ready = true
  for (const [tag, adoption] of Object.entries(VIEWS)) adopt(tag, adoption)
  // Their tags and their variables keep `vk-` whatever the prefix of the application is: the theme
  // goes over to them. `\76 k` is a `vk` that no prefix replaces.
  if (prefixed('x') !== 'vk-x') addRules(`\n${Object.keys(VIEWS).join(', ')} { ${THEMED.map((name) => `--\\76 k-${name}: var(--vk-${name});`).join(' ')} }`, 'views')
}

/** The field of a column, for a cell drawn by hand. */
export const fieldFor = (meta: ModelMeta, column: Column) => fieldOf(meta, column.field) ?? { name: column.field, type: formatOf(column.format) }
