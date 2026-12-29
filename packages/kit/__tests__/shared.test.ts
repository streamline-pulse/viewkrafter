/** The files the kit gives to those who are not a browser: `bun run parity` writes them again. */
import { expect, test } from 'bun:test'
import { answer, referenceNames, sources, spoil, spoiled, type Answer, type Spoiled } from '../gallery/shared.ts'
import { begin } from './helpers.ts'

const root = `${import.meta.dir}/../../..`
const written = (of: Record<string, unknown>): string => {
  const lines = (value: unknown): string =>
    Array.isArray(value)
      ? `[\n${value.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]`
      : value && typeof value === 'object'
        ? `{\n${Object.entries(value).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`
        : JSON.stringify(value)
  return `{\n${Object.entries(of).map(([key, value]) => `  ${JSON.stringify(key)}: ${lines(value)}`).join(',\n')}\n}\n`
}

begin()
const all = sources()
const ways = spoiled(all)
const files: Record<string, string> = {
  'rust/src/templates/kit.json': written(referenceNames()),
  'parity/kit.json': written({
    about: 'Written by `bun run parity` in `packages/kit`. `sources`: the templates of the kit and of its gallery, all accepted. `spoiled`: the same ones, `[name, at, cut, put, answer]`: at the place `at`, `cut` characters are replaced by `put`; `file` when a browser does not read what comes out, `template` when it does not draw it, null when it does.',
    sources: all,
    spoiled: ways.map((way): [...Spoiled, Answer] => [...way, answer(way[0], spoil(all, way))]),
  }),
}

test('a browser draws every template of the kit and of the gallery', () => {
  for (const [name, xml] of Object.entries(all)) expect([name, answer(name, xml)]).toEqual([name, null])
})

test.each(Object.keys(files))('%s follows the code', async (path) => {
  if (process.env.WRITE) await Bun.write(`${root}/${path}`, files[path])
  expect(await Bun.file(`${root}/${path}`).text()).toBe(files[path])
})
