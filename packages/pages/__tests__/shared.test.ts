/** The documentation of the pages says what their code reads, tells and holds; the file Rust reads follows it. */
import { expect, test } from 'bun:test'
import ts from 'typescript'
import { reference } from '../gallery/reference.ts'
import { kebab, referenceNames } from '../gallery/shared.ts'
import { pieces } from '../lib/index.ts'

const lib = `${import.meta.dir}/../lib/components`
const FILES: Record<string, string> = { 'page-head': 'head' }
const all = (text: string, ...patterns: RegExp[]) => patterns.flatMap((pattern) => Array.from(text.matchAll(pattern), (m) => m[1]))

/** The names a type of properties declares, what it extends included. */
const TYPES: Record<string, string> = { 'list-page': 'ListPageProps', 'record-page': 'RecordPageProps', 'steps-page': 'StepsPageProps', 'settings-page': 'SettingsPageProps' }
const program = ts.createProgram(Object.keys(TYPES).map((piece) => `${lib}/${piece}.ts`), { strict: true, noEmit: true, allowImportingTsExtensions: true, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, skipLibCheck: true })
const checker = program.getTypeChecker()
function declared(piece: string): string[] {
  const file = program.getSourceFile(`${lib}/${piece}.ts`)
  const alias = file?.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === TYPES[piece])
  return alias ? checker.getPropertiesOfType(checker.getTypeAtLocation(alias.name)).map((p) => p.name) : []
}

test.each(pieces.map((piece) => piece.piece))('%s', async (name) => {
  const own = name === 'placed' ? `${lib}/../placed.ts` : `${lib}/${FILES[name] ?? name}.ts`
  const text = await Bun.file(own).text()
  const told = reference[name]
  const props = new Set([...all(text, /\bprops\??\.(\w+)/g), ...declared(name)].map(kebab))
  // Every component of a page may be asked what the person may do, and reads the scope.
  expect(Object.keys(told.props ?? {}).filter((p) => !['may', 'scope'].includes(p)).sort()).toEqual([...props].filter((p) => !['may', 'scope'].includes(p)).sort())
  const events = new Set(all(text, /trigger\('(\w+)'/g))
  if (name === 'blocks') for (const event of ['action', 'close']) events.add(event)
  expect(Object.keys(told.events ?? {}).sort()).toEqual([...events].sort())
  expect(Object.keys(told.slots ?? {}).sort()).toEqual([...new Set(all(text.replace(/t-set-slot="\w+"/g, ''), /\bt-slot="(\w+)"/g, /hasSlot\('(\w+)'\)/g))].sort())
})

test('the file Rust reads follows the code', async () => {
  const path = `${import.meta.dir}/../../../rust/src/templates/pages.json`
  const lines = (of: Record<string, unknown>) => `{\n${Object.entries(of).map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(',\n')}\n  }`
  const written = `{\n${Object.entries(referenceNames()).map(([key, value]) => `  ${JSON.stringify(key)}: ${lines(value)}`).join(',\n')}\n}\n`
  if (process.env.WRITE) await Bun.write(path, written)
  expect(await Bun.file(path).text()).toBe(written)
})
