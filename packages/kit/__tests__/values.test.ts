/** How values are written, and what the browser remembers. */
import documents from '../../../parity/documents.json'
import { describe, expect, test } from 'bun:test'
import {
  amountText, choiceOf, formatAgo, formatBytes, formatDate, formatMoment, formatMoney, formatNumber, formatSpan, fromMinor, grow, keepChoice, keepSize,
  renderMarkdown, scaleOf, signedMinor, sizeOf, toMinor, typedMinor,
} from '../lib/index.ts'

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ')

describe('money', () => {
  test('each currency has its own decimals', () => {
    expect(['XOF', 'xaf', 'GNF', 'EUR', 'TND', 'KWD', 'unknown'].map(scaleOf)).toEqual([0, 0, 0, 2, 3, 3, 2])
    // A document writes the same amounts: the Rust engine reads these too.
    for (const [code, scale] of Object.entries(documents.currencies)) expect([code, scaleOf(code)]).toEqual([code, scale])
  })
  test('what is typed is kept to the digit, or refused', () => {
    expect(['1 250,5', '1250.50', '1250,505', '', '-3', '1.'].map((text) => toMinor(text, 2))).toEqual([125050, 125050, null, 0, null, 100])
    expect([toMinor('1250,00', 0), toMinor('0,1', 3)]).toEqual([1250, 100])
    expect([signedMinor('-3', 2), signedMinor('\u2212 3', 2), signedMinor('+3', 2), signedMinor('', 2), signedMinor('a', 2)]).toEqual([-300, -300, 300, null, null])
  })
  test('no float is involved, whatever the size', () => {
    expect(toMinor('90071992547409,91', 2)).toBe(Number.MAX_SAFE_INTEGER)
    expect(toMinor('90071992547409,92', 2)).toBeNull()
    expect(fromMinor('9007199254740993', 2, 'en')).toBe('90,071,992,547,409.93')
  })
  test('it is read in the language of the person, and typed again without groups', () => {
    expect(fromMinor(125050, 2, 'fr')).toBe('1\u202f250,50')
    expect([fromMinor(-5, 2, 'en'), fromMinor(5000, 0, 'en'), fromMinor(null, 2, 'en')]).toEqual(['-0.05', '5,000', '0.00'])
    expect(typedMinor(125050, 2, 'fr')).toBe('1250,50')
    expect([formatMoney(12.5, 'en', 'eur'), formatMoney({ amount_minor: 5000, currency: 'XOF' }, 'en'), formatMoney(null, 'en')]).toEqual(['12.50 EUR', '5,000 XOF', '—'])
    expect(amountText(2500.125, 'EUR', 'en')).toBe('2,500.125 EUR')
  })
})

describe('dates, numbers, sizes', () => {
  test('a day alone is that day wherever it is read', () => {
    expect(formatDate('2027-03-12', 'en', 'long')).toBe('March 12, 2027')
    expect(formatDate('2027-03-12', 'fr', 'day-month')).toBe('12 mars')
    expect(formatDate('2027-03', 'fr', 'month')).toBe('mars 2027')
    expect([formatDate('soon', 'en'), formatDate(null, 'en'), formatMoment('soon', 'en'), formatMoment('', 'en')]).toEqual(['soon', '—', 'soon', '—'])
    expect(formatMoment('2027-03-12T09:05:00', 'en', 'clock')).toBe('09:05')
  })
  test('numbers, lengths, how long ago', () => {
    expect([formatNumber(1234.567, 'en', 1), formatNumber(0, 'en'), formatNumber(undefined, 'en')]).toEqual(['1,234.6', '0', '—'])
    // Below a kilobyte the browser picks the word: `o` or `octet`.
    expect(plain(formatBytes(512, 'fr'))).toMatch(/^512 o/)
    expect([14_300, 3_355_443].map((n) => plain(formatBytes(n, 'fr')))).toEqual(['14 ko', '3,2 Mo'])
    expect([20_000, 7_200_000, 259_200_000].map((ms) => formatSpan(ms, 'en'))).toEqual(['1 minute', '2 hours', '3 days'])
    const now = Date.UTC(2027, 2, 12, 12)
    expect([-3 * 3_600_000, 86_400_000, -400 * 86_400_000].map((ms) => formatAgo(new Date(now + ms), 'en', now))).toEqual(['3 hours ago', 'tomorrow', 'last year'])
  })
})

describe('markdown', () => {
  test('headings, lists, tables, code and quotes', () => {
    const html = renderMarkdown('# Parts\n\n- a **chain**\n  - new\n1. step\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> to know\n\n```\n<b>\n```\n---')
    for (const part of [
      '<h2>Parts</h2>', '<ul><li>a <strong>chain</strong><ul><li>new</li></ul></li></ul>', '<ol><li>step</li></ol>',
      '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>',
      '<blockquote><p>to know</p></blockquote>', '<pre><code>&lt;b&gt;</code></pre>', '<hr>',
    ]) expect(html).toContain(part)
  })
  test('raw HTML stays text and links stay safe', () => {
    const html = renderMarkdown('<img src=x onerror=a()> [here](javascript:alert(1)) [out](//evil.example) [site](https://example.org/?a=1&b="2) [page](/x)')
    expect(html).not.toMatch(/<img|javascript:|href="\/\//)
    expect(html).toContain('<a href="https://example.org/?a=1&amp;b=&quot;2" target="_blank" rel="noopener">site</a>')
    expect(html).toContain('<a href="/x">page</a>')
  })
})

describe('what the browser remembers', () => {
  test('sizes are numbers, choices are ids, and anything else is forgotten', () => {
    keepSize('a', { left: 200, right: Number.NaN })
    expect(sizeOf('a')).toEqual({ left: 200 })
    keepSize('a', null)
    expect(sizeOf('a')).toBeNull()
    localStorage.setItem('vk-size:b', '{broken')
    expect(sizeOf('b')).toBeNull()
    keepChoice('c', 'by-day')
    expect(choiceOf('c')).toBe('by-day')
    keepChoice('c', 'A text someone wrote')
    expect(choiceOf('c')).toBeNull()
  })
  test('a page without storage works all the same', () => {
    const kept = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new Error('refused') } })
    expect(() => keepSize('a', { left: 1 })).not.toThrow()
    expect(sizeOf('a')).toBeNull()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: kept })
  })
})

test('a text box takes the height of its text', () => {
  const box = document.createElement('textarea')
  Object.defineProperties(box, { scrollHeight: { value: 80 }, offsetHeight: { value: 52 }, clientHeight: { value: 50 } })
  grow(box)
  expect(box.style.height).toBe('82px')
  expect(() => grow(null)).not.toThrow()
})
