// The extension as VS Code loads it, with an editor made of what it uses of one.
import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const here = `${import.meta.dir}/..`
const built = `${here}/dist/extension.cjs`
if (!existsSync(built)) throw new Error('dist/extension.cjs is not there: `bun run build` makes it')

class Shape {
  given: unknown[]
  constructor(...given: unknown[]) {
    this.given = given
  }
}
const providers: Record<string, (document: unknown, position: object) => never> = {}
const told = new Map<string, { given: unknown[]; code: string }[]>()
const root = `${here}/../../rust/tests/project`
const folder = pathToFileURL(root).href
const text = '<t t-name="shop.Basket"><vk-button size=""/></t>'
const document = { uri: { scheme: 'file', toString: () => `${folder}/shop/basket.xml` }, getText: () => text }
const heard = () => ({ dispose() {} })
const vscode = {
  Range: Shape, Diagnostic: Shape, SnippetString: Shape, MarkdownString: Shape, Hover: Shape, Location: Shape, CompletionItem: Shape,
  Uri: { parse: (uri: string) => ({ toString: () => uri }) },
  env: { language: 'fr' },
  workspace: { workspaceFolders: [{ uri: { toString: () => folder } }], textDocuments: [document], createFileSystemWatcher: () => ({ onDidCreate: heard, onDidChange: heard, onDidDelete: heard, dispose() {} }), onDidOpenTextDocument: heard, onDidChangeTextDocument: heard, onDidCloseTextDocument: heard },
  languages: {
    match: () => 10,
    createDiagnosticCollection: () => ({ set: (uri: object, list: never[]) => told.set(String(uri), list), dispose() {} }),
    registerCompletionItemProvider: (_: unknown, one: { provideCompletionItems: never }) => ((providers.items = one.provideCompletionItems), heard()),
    registerHoverProvider: (_: unknown, one: { provideHover: never }) => ((providers.hover = one.provideHover), heard()),
    registerDefinitionProvider: (_: unknown, one: { provideDefinition: never }) => ((providers.definition = one.provideDefinition), heard()),
  },
}

test('it helps in a file, and tells the mistakes of the project', async () => {
  const load = new Function('require', 'module', 'exports', '__filename', '__dirname', await Bun.file(built).text())
  const real = createRequire(built)
  const module = { exports: {} as { activate(context: object): void } }
  load((name: string) => (name === 'vscode' ? vscode : real(name)), module, module.exports, built, `${here}/dist`)
  const subscriptions: { dispose(): void }[] = []
  module.exports.activate({ subscriptions, asAbsolutePath: () => `${here}/../../packages/tools/check.wasm` })

  const position = { line: 0, character: text.indexOf('""') + 1 }
  const [first] = providers.items(document, position) as unknown as { given: unknown[]; insertText: Shape }[]
  expect(first.given[0]).toBe('sm')
  expect(first.insertText.given[0]).toBe("'sm'")
  expect(JSON.stringify(providers.hover(document, { line: 0, character: text.indexOf('vk-') + 2 }))).toContain('Propriétés')
  while (!told.has(`${folder}/gifts/basket.xml`)) await Bun.sleep(20)
  expect(told.get(`${folder}/gifts/basket.xml`)!.some((one) => one.code === 'no_match')).toBe(true)
  for (const one of subscriptions) one.dispose()
}, 10_000)
