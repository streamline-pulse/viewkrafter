/** Every component has an example, and every example draws, in both languages, with nothing to report. */
import { afterEach, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { defineSpecimen, specimens } from '../gallery/index.ts'
import { setUpGallery } from '../gallery/host.ts'
import { pieces } from '../lib/index.ts'
import { settled } from './helpers.ts'

beforeAll(() => setUpGallery())
afterEach(() => {
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
})

test('every component has its example', () => {
  expect(Object.keys(specimens).sort()).toEqual(pieces.map((piece) => piece.piece).sort())
})

describe.each(pieces.map((piece) => piece.piece))('%s', (name) => {
  test.each(['en', 'fr'] as const)('draws in %s', async (lang) => {
    const said = [spyOn(console, 'error'), spyOn(console, 'warn')]
    document.documentElement.lang = lang
    document.body.append(document.createElement(defineSpecimen(name, lang)))
    await settled(12)
    const text = document.body.textContent!
    for (const spy of said) {
      expect(spy.mock.calls).toEqual([])
      spy.mockRestore()
    }
    expect(document.body.querySelector(`vk-${name === 'confirm' ? 'button' : name}`)).not.toBeNull()
    expect(text).not.toMatch(/undefined|\[object|NaN|kit\./)
  })
})
