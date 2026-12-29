/** How dates, numbers, sizes and amounts are written in the language of the person. */

import type { Component } from '@streamline-pulse/viewkrafter-templates'
import { fromMinor, scaleOf, type Amount } from './money.ts'

/** What is drawn when there is nothing to write. */
export const NOTHING = '—'

/**
 * `medium` is `Nov 29, 2026`; `long` `November 29, 2026`; `month` `November 2026`; `weekday`
 * `Sunday, November 29`; `day-month` `November 29`; `day` and `short-month` are the two lines of
 * a small calendar leaf.
 */
const DAYS: Record<string, Intl.DateTimeFormatOptions> = {
  medium: { dateStyle: 'medium' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  weekday: { weekday: 'long', day: 'numeric', month: 'long' },
  'day-month': { day: 'numeric', month: 'long' },
  day: { day: 'numeric' },
  'short-month': { month: 'short' },
}

/** `time` as the language writes it; `clock` always on 24 hours, where there is little room. */
const MOMENTS: Record<string, Intl.DateTimeFormatOptions> = {
  time: { hour: '2-digit', minute: '2-digit' },
  clock: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
}

const isNothing = (value: unknown) => value === null || value === undefined || value === ''

/** A day alone is that day wherever it is read: only a moment changes with the time zone. */
function dayOf(value: unknown): Date {
  if (value instanceof Date) return value
  const raw = String(value)
  if (/^\d{4}-\d{2}$/.test(raw)) return new Date(`${raw}-01T00:00:00`)
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw)
}

const momentOf = (value: unknown) => (value instanceof Date ? value : new Date(typeof value === 'number' ? value : String(value)))

/** `29/11/2026` when no style is said. What is no date is written as it is. */
export function formatDate(value: unknown, locale: string, style?: string): string {
  if (isNothing(value)) return NOTHING
  const day = dayOf(value)
  return Number.isNaN(day.getTime()) ? String(value) : day.toLocaleDateString(locale, DAYS[String(style)])
}

export function formatMoment(value: unknown, locale: string, style?: string): string {
  if (isNothing(value)) return NOTHING
  const moment = momentOf(value)
  return Number.isNaN(moment.getTime()) ? String(value) : moment.toLocaleString(locale, MOMENTS[String(style)] ?? { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatNumber(value: unknown, locale: string, decimals?: number): string {
  if (isNothing(value)) return NOTHING
  return Number(value).toLocaleString(locale, decimals === undefined ? undefined : { maximumFractionDigits: decimals })
}

/**
 * An amount with as many decimals as its currency has: `5 000 XOF`, `12.50 EUR`. Given as a
 * record keeps it, `{ amount_minor, scale, currency }`, it is written from its digits.
 */
export function formatMoney(amount: unknown, locale: string, currency?: unknown): string {
  if (isNothing(amount)) return NOTHING
  const kept = typeof amount === 'object' ? (amount as Amount) : null
  const code = String(kept?.currency ?? currency ?? '').toUpperCase()
  const scale = kept?.scale ?? scaleOf(code)
  const figures = kept ? fromMinor(kept.amount_minor, scale, locale) : Number(amount).toLocaleString(locale, { minimumFractionDigits: scale, maximumFractionDigits: scale })
  return `${figures} ${code}`.trim()
}

const SIZES = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte']

/** A size in bytes, in the unit that reads best: `512 byte`, `14 kB`, `3.2 MB`. */
export function formatBytes(size: unknown, locale: string): string {
  if (isNothing(size)) return NOTHING
  let n = Number(size)
  let unit = 0
  while (n >= 1024 && unit < SIZES.length - 1) {
    n /= 1024
    unit++
  }
  return n.toLocaleString(locale, { style: 'unit', unit: SIZES[unit], unitDisplay: 'short', maximumFractionDigits: unit > 1 ? 1 : 0 })
}

/** A length of time, in milliseconds, in its largest unit, never less than a minute: `2 hours`, `3 days`. */
export function formatSpan(ms: number, locale: string): string {
  const hours = Math.abs(ms) / 3_600_000
  const [count, unit] = hours < 1 ? [Math.max(1, hours * 60), 'minute'] : hours < 24 ? [hours, 'hour'] : [hours / 24, 'day']
  return Math.round(count).toLocaleString(locale, { style: 'unit', unit, unitDisplay: 'long' })
}

const STEPS: [limit: number, unit: Intl.RelativeTimeFormatUnit, seconds: number][] = [
  [60, 'second', 1],
  [3600, 'minute', 60],
  [86400, 'hour', 3600],
  [604800, 'day', 86400],
  [2629800, 'week', 604800],
  [31557600, 'month', 2629800],
  [Infinity, 'year', 31557600],
]

/** How long ago, or in how long: `3 hours ago`, `tomorrow`. */
export function formatAgo(value: unknown, locale: string, now: number = Date.now()): string {
  if (isNothing(value)) return NOTHING
  const seconds = (momentOf(value).getTime() - now) / 1000
  if (Number.isNaN(seconds)) return String(value)
  const [, unit, size] = STEPS.find(([limit]) => Math.abs(seconds) < limit)!
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(seconds / size), unit)
}

/** Writes a value of a column; the row and the column come along for what is read with another value. */
export type Formatter = (value: unknown, on: Component, row?: Record<string, unknown>, column?: Record<string, unknown>) => unknown

/** The types a column may have; an application adds its own to the registry `fields`. */
export const formatters: Record<string, Formatter> = {
  date: (v, on, _row, column) => formatDate(v, on.env.locale, column?.style as string),
  datetime: (v, on, _row, column) => formatMoment(v, on.env.locale, column?.style as string),
  number: (v, on, _row, column) => formatNumber(v, on.env.locale, column?.decimals === undefined ? undefined : Number(column.decimals)),
  ago: (v, on) => formatAgo(v, on.env.locale),
  span: (v, on) => (isNothing(v) ? NOTHING : formatSpan(Number(v), on.env.locale)),
  money: (v, on, row, column) => formatMoney(v, on.env.locale, row?.[String(column?.currency ?? 'currency')]),
  bytes: (v, on) => formatBytes(v, on.env.locale),
}
