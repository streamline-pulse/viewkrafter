// What the help knows is what the packages and the engine say.
import { expect, test } from 'bun:test'
import { PAGE_FORMAT } from '@streamline-pulse/viewkrafter-core'
import { blockDef, defs, PARTS } from '../scripts/schema.ts'
import { configSchema } from '../scripts/config.ts'
import { KNOWN } from '../lib/known.gen.ts'
import { DIRECTIVES, FUNCTIONS, PAPER } from '../lib/words.ts'

const rust = (path: string) => Bun.file(`${import.meta.dir}/../../../rust/src/${path}`).text()
const listed = (source: string, name: string) => [...new RegExp(`const ${name}: \\[&str; \\d+\\] = \\[([^\\]]*)\\]`).exec(source)![1].matchAll(/"([^"]+)"/g)].map(([, one]) => one).sort()

test('the schema of a page holds what its format holds, and nothing it needs is left out', () => {
  const wrong: string[] = []
  const compare = (def: string, rules: Record<string, string>) => {
    const { properties = {}, required = [] } = defs[def]
    for (const [name, rule] of Object.entries(rules)) {
      if (!properties[name]) wrong.push(`${def}.${name} is not in the schema`)
      else if (rule.endsWith('!') !== required.includes(name)) wrong.push(`${def}.${name}: ${rule}, required: ${required.includes(name)}`)
    }
  }
  for (const [part, rules] of Object.entries(PAGE_FORMAT.parts)) if (part !== 'block') compare(PARTS[part], rules)
  for (const [kind, rules] of Object.entries(PAGE_FORMAT.blocks)) compare(blockDef(kind), rules)
  expect(wrong).toEqual([])
})

test('the names of viewkrafter.json are those the check reads', async () => {
  const [, body] = /struct Config \{([\s\S]*?)\n\}/.exec(await rust('project/mod.rs'))!
  const names = [...body.matchAll(/^ {4}(\w+):/gm)].map(([, name]) => (name === '_schema' ? '$schema' : name.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())))
  expect(Object.keys(configSchema.properties!).sort()).toEqual(names.sort())
})

test('documents: their words and their functions are those of the engine', async () => {
  expect(Object.keys(FUNCTIONS).sort()).toEqual(listed(await rust('documents/functions.rs'), 'NAMES'))
  const check = await rust('documents/check.rs')
  const known = Object.entries(DIRECTIVES).filter(([, one]) => one.only !== 'screen').map(([name]) => name)
  const root = listed(check, 'ROOT')
  expect([...Object.keys(PAPER), ...known.filter((name) => root.includes(name))].sort()).toEqual(root)
  for (const word of listed(check, 'DIRECTIVES')) expect(known).toContain(word)
})

test('everything known is said in both languages', () => {
  const silent = Object.entries(KNOWN.components).flatMap(([tag, of]) => [...Object.entries(of.props), ...Object.entries(of.events), ...Object.entries(of.slots)].filter(([, one]) => !one.en || !one.fr).map(([name]) => `${tag} ${name}`))
  expect(silent).toEqual([])
})
