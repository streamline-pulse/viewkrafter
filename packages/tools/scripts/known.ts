// Writes what the help knows: the components, the icons, and the schemas of the files in JSON.
import '../../kit/__tests__/setup.ts'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import fr from '../lib/fr.json'
import { DIRECTIVES, FUNCTIONS } from '../lib/words.ts'
import { configSchema } from './config.ts'
import { changesSchema, pageSchema, type Schema } from './schema.ts'

const { defineKit } = await import('@streamline-pulse/viewkrafter-kit')
const { registry } = await import('@streamline-pulse/viewkrafter-templates')
const { definePages } = await import('@streamline-pulse/viewkrafter-pages')
defineKit()
definePages()

const read = (path: string) => JSON.parse(readFileSync(fileURLToPath(import.meta.resolve(path)), 'utf8'))
const kit = read('@streamline-pulse/viewkrafter-kit/reference.json')
const pages = read('@streamline-pulse/viewkrafter-pages/reference.json')
const icons = registry('icons').entries().map(([name]) => name).sort()

/** Every sentence of a schema. */
export function* sentences(schema: unknown): Generator<string> {
  if (!schema || typeof schema !== 'object') return
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'description' && typeof value === 'string') yield value
    else yield* sentences(value)
  }
}
export const schemas: Record<string, Schema> = { page: pageSchema, changes: changesSchema, viewkrafter: configSchema }
export const untranslated = [...new Set([...sentences(Object.values(schemas))])].filter((said) => !(said in fr))
if (untranslated.length) throw new Error(`lib/fr.json lacks:\n${untranslated.join('\n')}`)

const folder = `${import.meta.dir}/..`
for (const [name, schema] of Object.entries(schemas)) await Bun.write(`${folder}/schemas/${name}.json`, `${JSON.stringify(schema, null, 2)}\n`)
/** The same schema, each reference with the name of its file: they are read together. */
const together = (name: string) => JSON.parse(JSON.stringify(schemas[name]).replaceAll('"$ref":"#/', `"$ref":"${name}.json#/`))
const known = { components: { ...kit.components, ...pages.components, ...pages.views }, icons, schemas: Object.fromEntries(Object.keys(schemas).map((name) => [name, together(name)])), fr }
await Bun.write(`${folder}/lib/known.gen.ts`, `// Written by scripts/known.ts.\nimport type { Known } from './known.ts'\n\nexport const KNOWN: Known = JSON.parse(${JSON.stringify(JSON.stringify(known))})\n`)
console.log(Object.keys(known.components).length, 'components,', icons.length, 'icons,', Object.keys(DIRECTIVES).length, 'directives,', Object.keys(FUNCTIONS).length, 'functions')
