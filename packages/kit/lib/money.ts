/**
 * Money on the screens. An amount is a whole number of the smallest denomination of its
 * currency (`amount_minor`), read at the scale its record keeps; no float is ever involved.
 */

/** The currencies that do not have two decimals. */
const SCALES: Record<string, number> = {}
for (const code of 'BIF CLP DJF GNF JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' ')) SCALES[code] = 0
for (const code of 'BHD IQD JOD KWD LYD OMR TND'.split(' ')) SCALES[code] = 3

/** An amount as a record keeps it. */
export interface Amount {
  amount_minor?: number | string | null
  /** Its decimals when it was kept; those of its currency when not said. */
  scale?: number
  currency?: string
}

/** Digits after the decimal point of a currency today; a record keeps its own. */
export function scaleOf(currency: unknown): number {
  return SCALES[String(currency ?? '').trim().toUpperCase()] ?? 2
}

/**
 * What a person typed, as whole units of the smallest denomination: 0 for nothing, null for
 * what is no amount or has more digits than the scale. Never rounded.
 */
export function toMinor(text: unknown, scale: number): number | null {
  const raw = String(text ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  if (raw === '') return 0
  const m = /^(\d+)(?:\.(\d*))?$/.exec(raw)
  if (!m) return null
  const decimals = m[2] ?? ''
  if (/[^0]/.test(decimals.slice(scale))) return null
  const whole = BigInt(m[1] + decimals.slice(0, scale).padEnd(scale, '0'))
  return whole > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(whole)
}

/** As `toMinor`, for an amount that may be negative; null for nothing at all too. */
export function signedMinor(text: unknown, scale: number): number | null {
  const raw = String(text ?? '').trim()
  if (!raw) return null
  const value = toMinor(raw.replace(/^[-\u2212+]\s*/, ''), scale)
  return value !== null && /^[-\u2212]/.test(raw) ? -value : value
}

/** How a language groups and marks the digits of a number. */
function marks(locale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 }).formatToParts(1234567.5)
  const of = (type: string, other: string) => parts.find((p) => p.type === type)?.value ?? other
  return { group: of('group', ''), decimal: of('decimal', '.') }
}

/** What a person reads of an amount in whole units of the smallest denomination. */
export function fromMinor(minor: number | bigint | string | null | undefined, scale: number, locale: string): string {
  const { group, decimal } = marks(locale)
  const n = BigInt(minor ?? 0)
  const digits = (n < 0n ? -n : n).toString().padStart(scale + 1, '0')
  const at = digits.length - scale
  const whole = digits.slice(0, at).replace(/\B(?=(\d{3})+(?!\d))/g, group)
  return `${n < 0n ? '-' : ''}${whole}${scale ? decimal + digits.slice(at) : ''}`
}

/** An amount to type again: the figures and the mark, without groups. */
export function typedMinor(minor: number, scale: number, locale: string): string {
  const { group } = marks(locale)
  const text = fromMinor(minor, scale, locale)
  return group ? text.replaceAll(group, '') : text
}

/** An amount given as a number (`2500.5`), with the decimals of its currency, or all it has when it was kept with more. */
export function amountText(value: number, currency: unknown, locale: string): string {
  const scale = scaleOf(currency)
  return `${value.toLocaleString(locale, { minimumFractionDigits: scale, maximumFractionDigits: Math.max(scale, 6) })} ${String(currency)}`
}
