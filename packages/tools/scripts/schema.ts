// Writes the JSON Schemas of a page and of its changes from the types of viewkrafter-core, so that an
// editor knows what a compiler knows. The words are those of the types; the French ones are beside.
import { resolve } from 'node:path'
import ts from 'typescript'
import { PAGE_FORMAT } from '@streamline-pulse/viewkrafter-core'

const root = resolve(import.meta.dir, '../../core/lib')
const program = ts.createProgram([`${root}/page.ts`, `${root}/page-changes.ts`, `${root}/types.ts`], {
  strict: true, noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true,
})
const checker = program.getTypeChecker()

export interface Schema {
  [key: string]: unknown
  $ref?: string
  type?: string
  description?: string
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  anyOf?: Schema[]
  enum?: unknown[]
  const?: unknown
  additionalProperties?: Schema | boolean
}

const words = (symbol: ts.Symbol | undefined) => ts.displayPartsToString(symbol?.getDocumentationComment(checker)).replace(/\s*\n\s*/g, ' ').trim()

export const defs: Record<string, Schema> = {}

function declared(name: string): ts.Type {
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.startsWith(root)) continue
    for (const node of file.statements) if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name.text === name) return checker.getTypeAtLocation(node)
  }
  throw new Error(`no type ${name}`)
}

/** The schema of a type; a record that has a name is written once, in `$defs`. */
function schemaOf(type: ts.Type): Schema {
  if (type.isUnion()) {
    const parts = type.types.filter((t) => !(t.flags & ts.TypeFlags.Undefined))
    const literals: ts.Type[] = parts.filter((t) => t.isStringLiteral() || t.isNumberLiteral())
    if (parts.every((t) => t.flags & ts.TypeFlags.BooleanLiteral)) return { type: 'boolean' }
    if (literals.length === parts.length) return literals.length === 1 ? { const: (literals[0] as ts.LiteralType).value } : { enum: literals.map((t) => (t as ts.LiteralType).value) }
    const others = parts.filter((t) => !literals.includes(t))
    const any = [...(literals.length ? [{ enum: literals.map((t) => (t as ts.LiteralType).value) }] : []), ...others.map((t) => schemaOf(t as ts.Type))]
    return any.length === 1 ? any[0] : { anyOf: any }
  }
  if (type.isStringLiteral() || type.isNumberLiteral()) return { const: type.value }
  if (type.flags & ts.TypeFlags.BooleanLiteral) return { type: 'boolean' }
  if (type.flags & ts.TypeFlags.String || (type.isIntersection() && type.types.some((t) => t.flags & ts.TypeFlags.String))) return { type: 'string' }
  if (type.flags & ts.TypeFlags.Number) return { type: 'number' }
  if (type.flags & ts.TypeFlags.Null) return { type: 'null' }
  if (type.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.Any)) return {}
  if (checker.isArrayType(type)) return { type: 'array', items: schemaOf(checker.getTypeArguments(type as ts.TypeReference)[0]) }
  const alias = type.aliasSymbol?.name
  const index = type.getStringIndexType()
  if (index && !type.getProperties().length) return { type: 'object', additionalProperties: index.flags & ts.TypeFlags.Unknown ? true : schemaOf(index), ...(alias === 'Label' ? { 'x-kind': 'label' } : {}) }
  const name = type.symbol?.name
  if (!name || name === '__type') return record(type)
  if (!defs[name]) {
    defs[name] = {}
    Object.assign(defs[name], record(type))
  }
  return { $ref: `#/$defs/${name}` }
}

function record(type: ts.Type): Schema {
  const properties: Record<string, Schema> = {}
  const required: string[] = []
  for (const symbol of type.getProperties()) {
    const of = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration!)
    const description = words(symbol)
    properties[symbol.name] = { ...schemaOf(of), ...(description ? { description } : {}) }
    if (!(symbol.flags & ts.SymbolFlags.Optional)) required.push(symbol.name)
  }
  const description = words(type.symbol)
  return { type: 'object', ...(description ? { description } : {}), properties, ...(required.length ? { required } : {}) }
}

const page = schemaOf(declared('PageSpec'))

/** Which record of `$defs` a part of the format is. */
export const PARTS: Record<string, string> = {
  page: 'PageSpec', action: 'PageAction', field: 'PageField', fact: 'PageFact', facet: 'PageFacet', tab: 'PageTab', step: 'PageStep', section: 'PageSection', creation: 'PageCreation', record: 'RecordParts', block: 'OwnBlock',
}
export const blockDef = (kind: string): string => `${kind[0].toUpperCase()}${kind.slice(1)}Block`

/** What a text is, which its type does not say: an expression, the name of a template. */
function kinds(def: string, rules: Record<string, string>): void {
  for (const [name, rule] of Object.entries(rules)) {
    const kind = rule.replace(/!$/, '')
    const held = defs[def]?.properties?.[name]
    if (!held) throw new Error(`${def} has no ${name}: the type and the format of a page differ`)
    if (['expression', 'template', 'tag', 'address'].includes(kind) && name !== 'name') held['x-kind'] = kind
    if (kind === 'bind') (held.additionalProperties as Schema)['x-kind'] = 'expression'
  }
}
for (const [part, rules] of Object.entries(PAGE_FORMAT.parts)) kinds(PARTS[part], rules)
for (const [kind, rules] of Object.entries(PAGE_FORMAT.blocks)) kinds(blockDef(kind), { ...PAGE_FORMAT.parts.block, ...rules })

// The block `viewkrafter-documents` brings, once the application adds it.
defs.OwnBlock.properties!.kind['x-kind'] = 'kind'
defs.DocumentBlock = {
  type: 'object',
  properties: {
    kind: { const: 'document', description: 'A document, drawn as the server draws it: the application adds this block with `documentBlock`.' },
    document: { type: 'string', 'x-kind': 'document', description: 'The name of the document: `shop.receipt`.' },
    bind: defs.ElementBlock.properties!.bind,
    ...Object.fromEntries(['key', 'label', 'needs', 'when'].map((name) => [name, defs.ElementBlock.properties![name]])),
  },
  required: ['kind', 'document'],
}
for (const { properties = {} } of Object.values(defs))
  for (const { items } of Object.values(properties)) if (items?.anyOf?.some((one) => one.$ref === '#/$defs/OwnBlock')) items.anyOf.splice(-1, 0, { $ref: '#/$defs/DocumentBlock' })

const base = 'https://viewkrafter.com/schemas'
const DIALECT = 'https://json-schema.org/draft/2020-12/schema'
export const pageSchema: Schema = { $schema: DIALECT, $id: `${base}/page.json`, title: 'A page of ViewKrafter', ...page, $defs: defs }

// A change names the part it adds or sets: what `value` holds follows from it.
const change = record(declared('PageChange'))
const DEFS: Record<string, Schema> = { ...Object.fromEntries(Object.keys(PAGE_FORMAT.names).map((part) => [part, { $ref: `page.json#/$defs/${PARTS[part]}` }])), block: { $ref: 'page.json#/$defs/PageSpec/properties/blocks/items' }, column: { $ref: 'page.json#/$defs/ListColumn' }, cell: { $ref: 'page.json#/$defs/DashboardCell' } }
for (const verb of ['add', 'remove', 'move', 'set']) change.properties![verb] = { ...change.properties![verb], type: undefined, enum: Object.keys(PAGE_FORMAT.names) }
delete change.properties!.value
const words_of_value = 'The part it adds, or the properties it sets; `null` takes a property away.'
export const changesSchema: Schema = {
  $schema: DIALECT,
  $id: `${base}/changes.json`,
  title: 'What one part of an application changes of the page of another',
  type: 'object',
  required: ['page', 'changes'],
  properties: {
    page: { type: 'string', 'x-kind': 'page', description: 'The page it changes, by its name: `shop.orders`.' },
    changes: { type: 'array', description: 'The changes, made one after the other: whole or not at all.', items: { $ref: '#/$defs/Change' } },
  },
  $defs: {
    Change: {
      ...change,
      anyOf: [
        ...Object.entries(DEFS).map(([part, value]) => ({ properties: { add: { const: part }, value: { ...value, description: words_of_value } }, required: ['add', 'value'] })),
        ...Object.keys(DEFS).map((part) => ({ properties: { set: { const: part }, value: { type: 'object', 'x-part': part, description: words_of_value } }, required: ['set', 'value'] })),
        { required: ['remove'] },
        { required: ['move'] },
      ],
    },
  },
}
