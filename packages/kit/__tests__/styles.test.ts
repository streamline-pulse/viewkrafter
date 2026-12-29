/** What the rules keep to, whatever is added to them. */
import { expect, test } from 'bun:test'
import { pieces } from '../lib/index.ts'
import { BASE, CARE, rulesOf, THEME } from '../lib/styles.ts'

const own = rulesOf(new Map(pieces.map((piece) => [`vk-${piece.piece}`, piece.css])))
const set = new Set(Array.from(THEME.matchAll(/(--vk-[\w-]+):/g), (m) => m[1]))

test('every variable that is read is given, or has a value of its own', () => {
  // Given by the element itself, or by the page when it wants to.
  const local = ['--vk-icon-size', '--vk-row-height', '--vk-mono', '--vk-display', '--vk-font', '--vk-dialog-width', '--vk-sheet-width']
  for (const [, name, after] of `${THEME}${own}`.matchAll(/var\((--vk-[\w-]+)\s*([,)])/g))
    if (!set.has(name)) expect([name, local.includes(name), after]).toEqual([name, true, ','])
})

test('components have no colour of their own: a theme changes them all', () => {
  const rules = own.replace(/rgb\(0 0 0 \/ 0\.12\)/g, '')
  expect(rules.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\([^)]*\)/gi)).toBeNull()
})

test('the theme weighs nothing: any rule of the page has the last word', () => {
  for (const [, selector] of THEME.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)) expect(selector).toMatch(/^:where\(.*\)$/s)
})

test('what is chosen is told by its background, never by a line on its side', () => {
  for (const [rule] of own.matchAll(/[^{}]*(?:aria-selected|aria-current|aria-pressed|data-lit|is-active)[^{}]*\{[^}]*\}/g)) expect(rule).not.toMatch(/border-(left|right|top|bottom|inline|block)|inset \d/)
})

test('every keyframe and every class with a movement is stopped for who asks for less', () => {
  expect(CARE).toContain('prefers-reduced-motion')
  expect(BASE).not.toMatch(/animation|transition/)
  for (const piece of pieces) for (const [, name] of piece.css.matchAll(/@keyframes ([\w-]+)/g)) expect(name).toStartWith('vk-')
})
