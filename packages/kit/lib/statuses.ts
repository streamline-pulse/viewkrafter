/** How a status reads: its colour, its icon and its name. */

import { registry } from '@streamline-pulse/viewkrafter-templates'
import type { KitComponent } from './kit.ts'
import { said } from './messages.ts'

export type Tone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'outline'

export interface StatusInfo {
  tone: Tone
  /** The icon of its tone when not said. */
  icon?: string
  /** What it reads: a label, in one language or in several, `{ en, fr }`. */
  label?: string | Record<string, string>
  /** Or a text of the application, by its key. */
  key?: string
}

const TONE_ICON: Record<string, string> = { success: 'circle-check', danger: 'circle-x', warning: 'clock', info: 'info', primary: 'circle-dashed' }

/** The words most applications share; the kit names them. */
export const STATUSES: Record<string, StatusInfo> = {
  running: { tone: 'info', icon: 'loader-circle' },
  in_progress: { tone: 'info', icon: 'loader-circle' },
  open: { tone: 'primary', icon: 'circle-dashed' },
  waiting: { tone: 'warning', icon: 'clock' },
  pending: { tone: 'warning', icon: 'clock' },
  completed: { tone: 'success', icon: 'circle-check' },
  done: { tone: 'success', icon: 'circle-check' },
  rejected: { tone: 'danger', icon: 'circle-x' },
  failed: { tone: 'danger', icon: 'triangle-alert' },
  aborted: { tone: 'outline', icon: 'circle-stop' },
  cancelled: { tone: 'outline', icon: 'circle-stop' },
  skipped: { tone: 'outline', icon: 'minus' },
  paid: { tone: 'success', icon: 'circle-check' },
  draft: { tone: 'outline', icon: 'pencil' },
  active: { tone: 'success', icon: 'circle-check' },
}

/** Says how statuses read, by `<kind>:<value>` or by `<value>` alone. */
export function addStatuses(statuses: Record<string, StatusInfo>): void {
  for (const [key, info] of Object.entries(statuses)) registry<StatusInfo>('statuses').add(key, info, { replace: true }, 'kit')
}

/** How a status reads for the person: what `<kind>:<value>` says, else `<value>`, else the value itself. */
export function describeStatus(value: unknown, kind: unknown, on: KitComponent, label?: unknown): { tone: string; icon: string; label: string } {
  const known = registry<StatusInfo>('statuses')
  const name = String(value ?? '')
  const info = (kind ? known.get(`${String(kind)}:${name}`) : undefined) ?? known.get(name)
  if (!info) return { tone: 'neutral', icon: 'circle', label: String(label ?? name) }
  const own = info.key ? on.t(info.key) : info.label === undefined ? said(on.env, `status.${name}`) : on.localized(info.label)
  return { tone: info.tone, icon: info.icon ?? TONE_ICON[info.tone] ?? 'circle', label: String(label ?? own) }
}
