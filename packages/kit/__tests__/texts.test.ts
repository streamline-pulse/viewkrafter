/** The texts of the kit: both languages complete, none asked for that is not there, all replaced by the host. */
import { afterEach, expect, test } from 'bun:test'
import { Glob } from 'bun'
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { createKitHost, messages, said } from '../lib/index.ts'
import { STATUSES } from '../lib/statuses.ts'
import { all, begin, find, show, words } from './helpers.ts'

afterEach(() => {
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
})

test('English and French have the same texts, with the same values in them', () => {
  expect(Object.keys(messages.fr)).toEqual(Object.keys(messages.en))
  const holes = (text: string) => (text.match(/\{(\w+)/g) ?? []).filter((h) => !/\{(#|item|élément)/.test(h)).sort()
  for (const key of Object.keys(messages.en)) expect([key, holes(messages.fr[key])]).toEqual([key, holes(messages.en[key])])
})

test('every text a component asks for is there, and every text is asked for', async () => {
  const asked = new Set(Object.keys(STATUSES).map((status) => `kit.status.${status}`))
  for await (const file of new Glob('**/*.ts').scan(`${import.meta.dir}/../lib`))
    for (const [, name] of (await Bun.file(`${import.meta.dir}/../lib/${file}`).text()).matchAll(/\bsaid\((?:[\w.]+, )?'([\w-]+)'/g)) asked.add(`kit.${name}`)
  expect([...asked].sort()).toEqual(Object.keys(messages.en).sort())
})

test('the language of the page, a language of the host, and one word of the host in place of ours', async () => {
  const host = createKitHost({ messages: { en: { 'kit.next': 'Onwards' }, pt: { 'kit.previous': 'Anterior' } }, fallbacks: [] })
  const of = (lang: string, name: string, vars = {}) => {
    document.documentElement.lang = lang
    return said(host, name, vars)
  }
  // Changed in English alone, it stays ours in French.
  expect(of('fr-CA', 'next')).toBe('Suivant')
  expect(createKitHost({ messages: { en: { 'kit.next': 'Onwards' } } }).t('kit.next')).toBe('Suivant')
  expect(of('en-GB', 'next')).toBe('Onwards')
  expect(of('pt', 'previous')).toBe('Anterior')
  expect(of('pt', 'next')).toBe('Next')
  expect(of('fr', 'count', { n: 2 })).toBe('2 éléments')
  expect(of('en', 'count', { n: 1 })).toBe('1 item')
})

test('a language given by a function is asked each time', () => {
  let lang = 'fr'
  const host = createKitHost({ get locale() { return lang } })
  expect(said(host, 'next')).toBe('Suivant')
  lang = 'en'
  expect(said(host, 'next')).toBe('Next')
})

test('components read them', async () => {
  begin()
  configure({ host: createKitHost({ messages: { fr: { 'kit.close': 'Refermer' } } }) })
  document.documentElement.lang = 'fr'
  const page = await show(`<div><vk-dialog open="true" title="'x'">y</vk-dialog><vk-pager page="1" pages="2"/></div>`)
  expect(find(page, 'vk-dialog button').getAttribute('aria-label')).toBe('Refermer')
  expect(all(page, 'vk-pager button').map(words)).toEqual(['', 'Suivant'])
})
