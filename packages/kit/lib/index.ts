import { Alert } from './components/alert.ts'
import { Async } from './components/async.ts'
import { Avatar } from './components/avatar.ts'
import { Badge } from './components/badge.ts'
import { Breadcrumb } from './components/breadcrumb.ts'
import { Button } from './components/button.ts'
import { Card } from './components/card.ts'
import { Confirm } from './components/confirm.ts'
import { Copy } from './components/copy.ts'
import { Create } from './components/create.ts'
import { Dialog } from './components/dialog.ts'
import { Empty } from './components/empty.ts'
import { Field } from './components/field.ts'
import { FileDrop } from './components/file.ts'
import { Help } from './components/help.ts'
import { Icon } from './components/icon.ts'
import { Pager } from './components/pager.ts'
import { Search } from './components/search.ts'
import { Select } from './components/select.ts'
import { Setting } from './components/setting.ts'
import { Sheet } from './components/sheet.ts'
import { Skeleton } from './components/skeleton.ts'
import { Split, SplitTools } from './components/split.ts'
import { Stat } from './components/stat.ts'
import { Status } from './components/status.ts'
import { Table } from './components/table.ts'
import { Tabs } from './components/tabs.ts'
import { Texts } from './components/texts.ts'
import { Timeline } from './components/timeline.ts'
import { definePieces, type KitOptions, type Piece } from './kit.ts'

/** Every component of the kit. */
export const pieces: readonly Piece[] = /* @__PURE__ */ [
  Icon, Button, Badge, Status, Card, Tabs, Table, Pager, Dialog, Sheet, Create, Split, SplitTools, Select, Search,
  Field, Setting, Texts, FileDrop, Breadcrumb, Empty, Skeleton, Alert, Async, Confirm, Stat, Timeline, Copy, Avatar, Help,
]

/** Defines the whole kit; `definePieces([Button, Table])` defines only some of it. */
export function defineKit(options?: KitOptions): void {
  definePieces(pieces, options)
}

export {
  Alert, Async, Avatar, Badge, Breadcrumb, Button, Card, Confirm, Copy, Create, Dialog, Empty, Field, FileDrop, Help, Icon, Pager, Search,
  Select, Setting, Sheet, Skeleton, Split, SplitTools, Stat, Status, Table, Tabs, Texts, Timeline,
}
export type { Crumb } from './components/breadcrumb.ts'
export type { Option } from './components/select.ts'
export type { SettingDeclaration } from './components/setting.ts'
export type { Column, Row } from './components/table.ts'
export type { Tab } from './components/tabs.ts'
export type { Moment } from './components/timeline.ts'

export { definePieces, KitComponent } from './kit.ts'
export type { KitHost, KitOptions, Language, Piece } from './kit.ts'
export { ask, createKitHost } from './host.ts'
export type { KitHostOptions } from './host.ts'
export { messages, said } from './messages.ts'
export { addIcons, svgIcon } from './icons.ts'
export type { IconNode } from './icons.ts'
export { addStatuses, describeStatus } from './statuses.ts'
export type { StatusInfo, Tone } from './statuses.ts'
export { addRules, adoptStyles, stylesOf } from './styles.ts'

export { formatAgo, formatBytes, formatDate, formatMoment, formatMoney, formatNumber, formatSpan } from './formats.ts'
export type { Formatter } from './formats.ts'
export { amountText, fromMinor, scaleOf, signedMinor, toMinor, typedMinor } from './money.ts'
export type { Amount } from './money.ts'
export { markdown, renderMarkdown } from './markdown.ts'
export { choiceOf, keepChoice, keepSize, sizeOf } from './remember.ts'
export { dragWidth, grow } from './grow.ts'
export type { Dragged } from './grow.ts'
