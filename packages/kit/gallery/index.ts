import Alert from './alert.ts'
import Async from './async.ts'
import Avatar from './avatar.ts'
import Badge from './badge.ts'
import Breadcrumb from './breadcrumb.ts'
import Button from './button.ts'
import Card from './card.ts'
import Confirm from './confirm.ts'
import Copy from './copy.ts'
import Create from './create.ts'
import Dialog from './dialog.ts'
import Empty from './empty.ts'
import Field from './field.ts'
import File from './file.ts'
import Help from './help.ts'
import Icon from './icon.ts'
import Pager from './pager.ts'
import Search from './search.ts'
import Select from './select.ts'
import Setting from './setting.ts'
import Sheet from './sheet.ts'
import Skeleton from './skeleton.ts'
import Split from './split.ts'
import Stat from './stat.ts'
import Status from './status.ts'
import Table from './table.ts'
import Tabs from './tabs.ts'
import Texts from './texts.ts'
import Timeline from './timeline.ts'
import { addTemplates, Component, define, withPrefix, type ComponentClass } from '@streamline-pulse/viewkrafter-templates'
import { dedent, type Lang, type Make } from './specimen.ts'

export { codeOf } from './specimen.ts'
export type { Lang } from './specimen.ts'

export const specimens: Record<string, Make> = {
  alert: Alert,
  async: Async,
  avatar: Avatar,
  badge: Badge,
  breadcrumb: Breadcrumb,
  button: Button,
  card: Card,
  confirm: Confirm,
  copy: Copy,
  create: Create,
  dialog: Dialog,
  empty: Empty,
  field: Field,
  file: File,
  help: Help,
  icon: Icon,
  pager: Pager,
  search: Search,
  select: Select,
  setting: Setting,
  sheet: Sheet,
  skeleton: Skeleton,
  split: Split,
  'split-tools': Split,
  stat: Stat,
  status: Status,
  table: Table,
  tabs: Tabs,
  texts: Texts,
  timeline: Timeline,
}

const made = (name: string, lang: Lang) => specimens[name]((en, fr) => (lang === 'fr' ? fr : en))

/** The template of an example, as it is written. */
export const xmlOf = (name: string, lang: Lang): string => dedent(made(name, lang).xml)

/** Defines the example as an element, and gives its tag. */
export function defineSpecimen(name: string, lang: Lang): string {
  const tag = `example-${name}-${lang}`
  if (customElements.get(tag)) return tag
  const { xml, code } = made(name, lang)
  const template = `example.${name}-${lang}`
  const cls = class extends (code ?? Component) {
    static template = template
  }
  addTemplates('example', withPrefix(`<t t-name="${template}">${xml}</t>`))
  define(tag, cls as unknown as ComponentClass)
  return tag
}
